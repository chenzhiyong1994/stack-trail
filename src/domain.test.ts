import { describe, expect, it, vi } from "vitest";
import {
  completeTask,
  createInitialState,
  createProject,
  defaultProjectPlan,
  emptySubmission,
  getCurrentTask,
  getNextAction,
  getLocalDateInputValue,
  getProgress,
  getTaskCompletion,
  getTaskScheduleStatus,
  getTasksForWeek,
  getWeeklyLoad,
  reviewSubmission,
  runGateCheck,
  snapshotSubmission,
} from "./domain";
import { migrateState } from "./storage";

describe("Stack Trail domain", () => {
  it("uses the browser's local day for date input defaults", () => {
    const earlyUtcMorning = new Date("2026-07-25T16:30:00.000Z");
    vi.spyOn(earlyUtcMorning, "getTimezoneOffset").mockReturnValue(-480);

    expect(getLocalDateInputValue(earlyUtcMorning)).toBe("2026-07-26");
  });

  it("starts with diagnosis as the only next action", () => {
    const state = createInitialState();
    expect(getNextAction(state).label).toBe("完成能力诊断");
    expect(getProgress(state)).toBe(0);
  });

  it("creates a structured eight-week project with sixteen ordered tasks", () => {
    const project = createProject({
      title: "测试项目",
      summary: "解决一个真实问题",
      plan: { ...defaultProjectPlan(), targetUser: "独立开发者" },
    });

    expect(Object.keys(project.gates)).toEqual(["topic", "solution", "demo", "release"]);
    expect(getTaskCompletion(project)).toEqual({ done: 0, total: 16, percent: 0 });
    expect(getCurrentTask(project).task.id).toBe("topic-user");
    expect(project.gates.topic.tasks[0].status).toBe("doing");
  });

  it("builds a dated route that stays inside the selected project duration", () => {
    const project = createProject({
      title: "六周项目",
      summary: "验证压缩周期的排程",
      plan: { ...defaultProjectPlan(), startDate: "2026-07-01", durationWeeks: 6, weeklyHours: 4 },
    });
    const tasks = Object.values(project.gates).flatMap((gate) => gate.tasks);

    expect(tasks[0].plannedDate).toBe("2026-07-01");
    expect(tasks.every((task) => task.plannedWeek >= 1 && task.plannedWeek <= 6)).toBe(true);
    expect(tasks.every((task) => task.plannedDate >= "2026-07-01" && task.plannedDate <= "2026-08-11")).toBe(true);
    expect(getTasksForWeek(project, 1).length).toBeGreaterThan(0);
  });

  it("reports weekly capacity and task timing", () => {
    const project = createProject({
      title: "节奏测试",
      summary: "检查每周负载",
      plan: { ...defaultProjectPlan(), startDate: "2026-07-20", weeklyHours: 2 },
    });
    const task = project.gates.topic.tasks[0];
    task.actualMinutes = 30;

    expect(getTaskScheduleStatus(task, new Date("2026-07-20T12:00:00.000Z"))).toBe("today");
    expect(getTaskScheduleStatus(task, new Date("2026-07-21T12:00:00.000Z"))).toBe("overdue");
    expect(getWeeklyLoad(project, 1)).toMatchObject({ capacityMinutes: 120, actualMinutes: 30 });
  });

  it("moves to the next task when one is completed", () => {
    const project = createProject({ title: "测试", summary: "测试", plan: defaultProjectPlan() });
    project.gates.topic.tasks[0].submission.artifact = "已经圈定可直接接触的独立产品经理，并写清包含与排除条件。".repeat(3);
    const result = completeTask(project, "topic", "topic-user", { actualMinutes: 35, completionNote: "完成用户边界草案" });

    expect(result.completed).toBe(true);
    expect(project.gates.topic.tasks[0].status).toBe("done");
    expect(project.gates.topic.tasks[0].actualMinutes).toBe(35);
    expect(getCurrentTask(project).task.id).toBe("topic-scene");
    expect(getTaskCompletion(project).done).toBe(1);
    expect(project.activity[0].label).toContain("完成任务");
  });

  it("prevents skipping locked gates, unfinished tasks and completion evidence", () => {
    const project = createProject({ title: "顺序保护", summary: "验证不能绕过任务顺序", plan: defaultProjectPlan() });
    const futureTask = project.gates.solution.tasks[0];
    futureTask.submission.artifact = "这是一份看似完整但属于未来关卡的成果。".repeat(4);
    futureTask.actualMinutes = 45;
    futureTask.completionNote = "提前填写未来任务";

    expect(completeTask(project, "solution", futureTask.id)).toMatchObject({
      completed: false,
      issues: expect.arrayContaining(["先通过上一关，再完成本关任务"]),
    });
    expect(completeTask(project, "topic", "topic-user")).toMatchObject({
      completed: false,
      issues: expect.arrayContaining(["成果正文至少写 40 字", "记录实际投入分钟数"]),
    });
    expect(project.activity).toEqual([]);
  });

  it("creates immutable submission snapshots", () => {
    const submission = { ...emptySubmission(), artifact: "第一版成果" };
    const version = snapshotSubmission(submission, "初稿");
    submission.artifact = "第二版成果";

    expect(version.artifact).toBe("第一版成果");
    expect(version.version).toBe(1);
    expect(version.note).toBe("初稿");
  });

  it("does not pass rubric without traceable material", () => {
    const results = reviewSubmission(
      { ...emptySubmission(), artifact: "太短" },
      ["目标用户具体"],
    );
    expect(results[0].status).toBe("revise");
    expect(results[0].evidence).toContain("尚未提供");
  });

  it("accepts complete material with linked evidence", () => {
    const results = reviewSubmission(
      {
        ...emptySubmission(),
        artifact: "这是一份足够完整的成果材料。".repeat(10),
        rationale: "基于目标用户的现有流程和三次访谈，我们优先解决最高频的阻断问题。",
        aiContribution: "AI 用于发散候选表达，最终范围、证据判断和验收由我完成。",
      },
      ["目标用户具体", "场景可观察"],
      2,
    );
    expect(results.every((item) => item.status === "pass")).toBe(true);
  });

  it("enforces explicit evidence counts in gate rubric", () => {
    const submission = {
      ...emptySubmission(),
      artifact: "完整成果与用户场景。".repeat(12),
      rationale: "基于可接触性、发生频率和用户现有替代方案，我们保留这个问题并继续验证。",
      aiContribution: "AI 参与整理，证据真实性、范围取舍和最终判断由我负责。",
      evidence: "已在证据库关联访谈记录。",
    };

    expect(reviewSubmission(submission, ["至少 3 份独立问题证据"], 2)[0].status).toBe("revise");
    expect(reviewSubmission(submission, ["至少 3 份独立问题证据"], 3)[0].status).toBe("pass");
  });

  it("keeps immutable gate-check history instead of overwriting prior conclusions", () => {
    const project = createProject({ title: "检查历史", summary: "保留每次检查", plan: defaultProjectPlan() });
    const gate = project.gates.topic;
    gate.tasks.forEach((task) => { task.status = "done"; });
    gate.submission = {
      ...emptySubmission(),
      artifact: "完整的项目挑战书、用户边界、场景、替代方案和目标结果。".repeat(8),
      rationale: "基于三次独立访谈和一条反向观察，我们选择继续验证高频交接遗漏场景。",
      aiContribution: "AI 负责整理表达，我检查原始记录、冲突证据和最终范围。",
      evidence: "E1、E2、E3 均可定位到访谈记录。",
      reflection: "第一次检查后继续保留反例，并在下一轮验证中确认目标用户边界。",
    };
    project.evidence = [1, 2, 3].map((index) => ({
      id: `e${index}`,
      title: `访谈 ${index}`,
      type: "interview",
      url: "",
      note: "可定位的原始观察",
      source: `用户 ${index}`,
      linkedGateId: "topic",
      linkedTaskId: "topic-evidence",
      tags: [],
      stance: "support",
      strength: "strong",
      createdAt: `2026-07-0${index}T00:00:00.000Z`,
    }));

    const passed = runGateCheck(project, "topic");
    project.evidence = project.evidence.slice(0, 1);
    const revised = runGateCheck(project, "topic");

    expect(passed.status).toBe("pass");
    expect(revised.status).toBe("revise");
    expect(gate.checkHistory).toHaveLength(2);
    expect(gate.checkHistory[1].status).toBe("pass");
    expect(gate.checkHistory[1].linkedEvidenceIds).toHaveLength(3);
  });

  it("migrates v1 project progress without losing submitted material", () => {
    const migrated = migrateState({
      schemaVersion: 1,
      profile: null,
      warmup: createInitialState().warmup.map((day) => ({
        ...day,
        submission: { artifact: "旧热身成果" },
      })),
      project: {
        title: "旧项目",
        summary: "旧项目摘要",
        createdAt: "2026-01-01T00:00:00.000Z",
        gates: {
          topic: {
            status: "pass",
            submission: { artifact: "旧选题成果", evidence: "访谈记录" },
            results: [],
            passedAt: "2026-01-02T00:00:00.000Z",
          },
        },
        portfolioIntro: "旧作品集介绍",
        published: false,
      },
      coachLogs: [],
      tuningIssues: [],
    });

    expect(migrated.schemaVersion).toBe(10);
    expect(migrated.project?.title).toBe("旧项目");
    expect(migrated.project?.gates.topic.submission.artifact).toBe("旧选题成果");
    expect(migrated.project?.gates.topic.tasks.every((task) => task.status === "done")).toBe(true);
    expect(migrated.project?.gates.solution.tasks[0].status).toBe("doing");
    expect(migrated.warmup[0].submission.versions).toEqual([]);
  });

  it("migrates v2 execution data and adds durable project-memory defaults", () => {
    const legacy = createInitialState() as unknown as Record<string, unknown>;
    legacy.schemaVersion = 2;
    legacy.project = {
      ...createProject({
        title: "v2 项目",
        summary: "保留旧数据",
        plan: { ...defaultProjectPlan(), startDate: "2026-01-01" },
      }),
      activity: undefined,
      evidence: [{
        id: "e1",
        title: "旧访谈",
        type: "interview",
        url: "",
        note: "原始观察",
        source: "用户 A",
        linkedGateId: "topic",
        linkedTaskId: "topic-evidence",
        tags: ["访谈"],
        createdAt: "2026-01-02T00:00:00.000Z",
      }],
      decisions: [{
        id: "d1",
        gateId: "topic",
        taskId: "topic-challenge",
        question: "是否继续",
        options: "继续 / 停止",
        choice: "继续",
        rationale: "已有问题证据",
        evidenceIds: ["e1"],
        createdAt: "2026-01-03T00:00:00.000Z",
      }],
    };

    const migrated = migrateState(legacy);
    expect(migrated.schemaVersion).toBe(10);
    expect(migrated.project?.evidence[0]).toMatchObject({ stance: "support", strength: "medium" });
    expect(migrated.project?.decisions[0]).toMatchObject({ status: "active", outcome: "" });
    expect(migrated.project?.activity).toEqual([]);
    expect(migrated.project?.gates.topic.tasks[0].plannedDate).toBe("2026-01-01");
  });

  it("repairs incomplete v3 backups instead of trusting missing nested fields", () => {
    const repaired = migrateState({
      schemaVersion: 3,
      profile: null,
      warmup: [],
      project: { title: "损坏但可恢复", plan: { startDate: "2026-07-01" }, gates: {} },
      coachLogs: [],
      tuningIssues: [],
    });

    expect(repaired.project?.gates.topic.tasks).toHaveLength(4);
    expect(repaired.project?.gates.topic.tasks[0].submission.versions).toEqual([]);
    expect(repaired.project?.plan.durationWeeks).toBe(8);
    expect(repaired.project?.caseStudy.role).toBe("独立产品构建者");
    expect(repaired.project?.validationPlan.task).toBe("");
    expect(repaired.project?.validationSessions).toEqual([]);
    expect(repaired.project?.iterationCycles).toEqual([]);
    expect(repaired.project?.outcomeMetrics).toEqual([]);
  });

  it("preserves v0.4 decision drafts, gate history and explicit AI feedback", () => {
    const state = createInitialState();
    state.project = createProject({ title: "项目记忆", summary: "迁移项目记忆字段", plan: defaultProjectPlan() });
    state.project.decisions.push({
      id: "draft-1",
      gateId: "topic",
      taskId: "topic-scene",
      question: "如何处理 AI 建议？",
      options: "采纳 / 拒绝",
      choice: "待判断",
      rationale: "AI 建议正文",
      evidenceIds: [],
      aiLogId: "coach-1",
      status: "draft",
      outcome: "",
      createdAt: "2026-07-26T00:00:00.000Z",
    });
    state.coachLogs.push({
      id: "coach-1",
      mode: "next",
      stage: "选题关",
      taskId: "topic-scene",
      content: "补一条证据",
      source: "fallback",
      helpful: false,
      feedbackNote: "没有引用现有证据",
      decisionId: "draft-1",
      createdAt: "2026-07-26T00:00:00.000Z",
    });

    const migrated = migrateState(state);
    expect(migrated.project?.decisions[0].status).toBe("draft");
    expect(migrated.coachLogs[0]).toMatchObject({
      helpful: false,
      feedbackNote: "没有引用现有证据",
      decisionId: "draft-1",
    });
    expect(migrated.project?.gates.topic.checkHistory).toEqual([]);
  });

  it("repairs dangling v7 references without discarding recoverable user records", () => {
    const state = createInitialState();
    state.project = createProject({ title: "引用修复", summary: "恢复跨功能关联", plan: defaultProjectPlan() });
    state.project.validationSessions.push({
      id: "session-1",
      participantAlias: "U01",
      segment: "产品经理",
      date: "2026-07-26",
      outcome: "blocked",
      durationMinutes: 5,
      observedBehavior: "参与者反复浏览导航但没有找到上次未完成任务。",
      blocker: "入口不清楚",
      quote: "",
      consentConfirmed: true,
      excluded: false,
      exclusionReason: "",
      evidenceId: "missing-session-evidence",
      iterationCycleId: "cycle-1",
      phase: "followup",
      createdAt: "2026-07-26T00:00:00.000Z",
      updatedAt: "2026-07-26T00:00:00.000Z",
    });
    state.project.iterationCycles.push({
      id: "cycle-1",
      title: "损坏的已结论轮次",
      decisionId: "decision-1",
      baselineSessionIds: ["missing-baseline"],
      followupSessionIds: ["session-1"],
      changeSummary: "调整入口",
      targetDelta: 20,
      status: "concluded",
      result: "improved",
      reflection: "旧结论",
      conclusionEvidenceId: "missing-conclusion",
      createdAt: "2026-07-26T00:00:00.000Z",
      updatedAt: "2026-07-26T00:00:00.000Z",
    });
    state.project.outcomeMetrics.push({
      id: "metric-1",
      name: "恢复完成率",
      unit: "%",
      direction: "increase",
      targetValue: 80,
      targetRationale: "达到八成",
      observationWindow: "两周",
      baselineMeasurementId: "measurement-1",
      measurements: [{
        id: "measurement-1",
        kind: "baseline",
        date: "2026-07-26",
        value: 33,
        sampleSize: 3,
        source: "测试记录",
        note: "迁移前基线",
        evidenceId: "missing-metric-evidence",
        excluded: false,
        exclusionReason: "",
        createdAt: "2026-07-26T00:00:00.000Z",
      }],
      createdAt: "2026-07-26T00:00:00.000Z",
      updatedAt: "2026-07-26T00:00:00.000Z",
    });
    state.project.decisions.push({
      id: "decision-1",
      gateId: "release",
      taskId: "missing-task",
      question: "是否继续",
      options: "继续 / 停止",
      choice: "继续",
      rationale: "旧依据",
      evidenceIds: ["missing-reference"],
      status: "active",
      outcome: "过期结论",
      createdAt: "2026-07-26T00:00:00.000Z",
    });
    state.project.activity.push({
      id: "activity-1",
      type: "outcome",
      label: "记录结果",
      detail: "保留活动类型",
      createdAt: "2026-07-26T00:00:00.000Z",
    });
    state.project.gates.release.status = "pass";
    state.project.gates.release.passedAt = "2026-07-26T00:00:00.000Z";
    state.project.status = "completed";
    state.project.published = true;

    const migrated = migrateState(JSON.parse(JSON.stringify(state)));
    expect(migrated.project?.evidence.map((item) => item.id)).toEqual(
      expect.arrayContaining(["missing-session-evidence", "missing-metric-evidence"]),
    );
    expect(migrated.project?.iterationCycles[0]).toMatchObject({
      status: "retesting",
      result: "pending",
      conclusionEvidenceId: "",
    });
    expect(migrated.project?.decisions[0]).toMatchObject({
      taskId: "release-plan",
      evidenceIds: [],
      status: "draft",
      outcome: "",
    });
    expect(migrated.project?.activity[0].type).toBe("outcome");
    expect(migrated.project).toMatchObject({ status: "active", published: false });
    expect(migrated.project?.gates.release.status).toBe("revise");
  });
});
