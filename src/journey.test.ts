import { describe, expect, it } from "vitest";
import {
  abilityDimensions,
  addDecision,
  addEvidence,
  buildGateSubmission,
  completeTask,
  createInitialState,
  createProject,
  defaultProjectPlan,
  gateOrder,
  getGateAccess,
  getNextAction,
  getTaskCompletion,
  runGateCheck,
  snapshotSubmission,
  type AppState,
  type GateId,
} from "./domain";
import { buildFullstackCapability } from "./features/ability/ability-model";
import {
  buildCaseStudy,
  buildPortfolioMarkdown,
  getCaseReadiness,
  markCaseReady,
} from "./features/portfolio/portfolio-model";
import { migrateState } from "./storage";
import {
  concludeIterationCycle,
  createIterationCycle,
  createValidationDecisionDraft,
  saveValidationSession,
} from "./features/validation/validation-model";
import { addOutcomeCheckpoint, createOutcomeMetric } from "./features/outcomes/outcome-model";

function completeOnboarding(state: AppState) {
  state.profile = {
    name: "完整通关验收者",
    responsibilityAccepted: true,
    diagnosis: {
      careerStage: "3–5 年产品经理",
      goal: "完成一份能证明全链路交付的独立项目",
      weeklyHours: "每周 8 小时",
      scores: Object.fromEntries(abilityDimensions.map((dimension) => [dimension, 1])) as Record<(typeof abilityDimensions)[number], number>,
      domainBaselines: { product: 1, design: 1, build: 1, quality: 1, operate: 1 },
      anchorDomain: "product",
      completedAt: "2026-07-26T00:00:00.000Z",
    },
  };
  state.warmup.forEach((day) => {
    day.submission = {
      ...day.submission,
      artifact: `${day.title}已经完成真实成果、核心流程与验证记录。`.repeat(5),
      rationale: "根据用户任务和三天时间边界，只保留最短价值路径并记录取舍。",
      aiContribution: "AI 用于发散和检查，事实、选择及验收由我负责。",
      evidence: "热身测试记录可以定位到具体任务与修改。",
      reflection: "本日交付形成了下一日可继续使用的输入。",
    };
    day.completed = true;
  });
}

function fillAndCompleteGate(state: AppState, gateId: GateId) {
  const project = state.project!;
  const gate = project.gates[gateId];
  expect(getGateAccess(project, gateId)).toBe("active");

  gate.tasks.forEach((task, index) => {
    task.submission = {
      ...task.submission,
      artifact: `${task.title}的实际成果：记录用户场景、关键取舍、可观察结果和本轮不做范围。`.repeat(4),
      rationale: "这一取舍来自真实用户行为、当前项目约束和最小闭环目标，并明确放弃了非核心能力。",
      aiContribution: "AI 用于整理候选结构和检查遗漏，原始证据、优先级判断与最终验收由我完成。",
      evidence: `关联 ${gate.title} 第 ${index + 1} 项原始记录，可回到访谈或测试过程。`,
      reflection: "本任务最重要的学习是把事实、解释和下一步验证分开。",
    };
    task.actualMinutes = task.durationMinutes;
    task.completionNote = `已完成${task.title}并保存可回查成果`;
    task.submission.versions.unshift(snapshotSubmission(task.submission, "完成任务验收版"));
    const result = completeTask(project, gateId, task.id);
    expect(result).toEqual({ completed: true, issues: [] });
  });

  expect(getNextAction(state).label).toBe(`完成${gate.title}证据预检`);

  const evidence = gateId === "release"
    ? (() => {
        project.validationPlan = {
          hypothesis: "用户离开项目后无法快速恢复上下文并继续唯一下一步。",
          task: "从首页找到未完成任务，保存成果并刷新后继续。",
          successCriteria: "两分钟内不经讲解完成保存并在刷新后恢复。",
          observe: "观察首次点击、犹豫、回退、求助和刷新后行为。",
          nonIntervention: "测试者保持沉默，只有隐私或数据风险时中止。",
        };
        const sessions = [1, 2, 3].map((index) => saveValidationSession(project, {
          participantAlias: `U0${index}`,
          segment: "3–5 年产品经理",
          date: `2026-07-${20 + index}`,
          outcome: index === 1 ? "blocked" : index === 2 ? "partial" : "success",
          durationMinutes: 7 - index,
          observedBehavior: `参与者 ${index} 在无讲解条件下完成核心任务，记录点击、犹豫、回退和刷新后的恢复行为。`,
          blocker: index < 3 ? "找不到上次任务入口" : "",
          quote: "我希望回来时直接知道上次做到哪里。",
          consentConfirmed: true,
        }));
        const draft = createValidationDecisionDraft(project);
        expect(draft.evidenceIds).toHaveLength(3);
        return sessions.map((session) => project.evidence.find((item) => item.id === session.evidenceId)!);
      })()
    : [1, 2, 3].map((index) =>
        addEvidence(project, {
          title: `${gate.title}证据 ${index}`,
          type: "interview",
          url: "",
          note: `第 ${index} 名目标用户在无讲解条件下留下的可定位行为记录，包含完成情况和实际障碍。`,
          source: `目标用户 ${index}`,
          linkedGateId: gateId,
          linkedTaskId: gate.tasks[Math.min(index - 1, gate.tasks.length - 1)].id,
          tags: ["完整通关", gateId],
          stance: "support",
          strength: "strong",
        }),
      );
  addDecision(project, {
    gateId,
    taskId: gate.tasks[gate.tasks.length - 1].id,
    question: `${gate.title}是否进入下一阶段？`,
    options: "继续 / 修改 / 停止",
    choice: "基于当前证据继续，同时保留已知限制",
    rationale: "三份独立行为证据支持核心判断，且本轮材料满足约束；仍保留反向验证空间。",
    evidenceIds: evidence.map((item) => item.id),
    outcome: "进入下一阶段后，核心材料被后续任务继续使用，没有重新录入。",
  });

  buildGateSubmission(project, gateId);
  gate.submission.reflection = "本关通过不代表结论永久正确；后续若出现反向证据，将重新检查并保留历史。";
  gate.submission.versions.unshift(snapshotSubmission(gate.submission, `${gate.title}通过版`));
  const check = runGateCheck(project, gateId);
  expect(check.status).toBe("pass");
  expect(check.completedTaskIds).toHaveLength(4);
  expect(check.linkedEvidenceIds).toHaveLength(3);
}

describe("complete single-user journey", () => {
  it("travels from empty state to a verified, exportable and restorable case without bypassing gates", () => {
    const state = createInitialState();
    expect(getNextAction(state).label).toBe("完成能力诊断");

    completeOnboarding(state);
    expect(getNextAction(state).label).toBe("创建个人主项目");
    state.project = createProject({
      title: "上下文恢复助手",
      summary: "帮助独立产品构建者在碎片时间后快速恢复项目上下文并继续唯一下一步。",
      plan: {
        ...defaultProjectPlan(),
        startDate: "2026-07-26",
        targetUser: "有本职工作、利用碎片时间做独立项目的产品经理",
        targetOutcome: "重新打开项目后 2 分钟内恢复上下文并继续一项明确任务",
        successSignal: "3 名目标用户无需讲解完成保存、刷新和继续推进",
        constraints: "单人开发、每周 8 小时、本地优先、不能依赖运营人员",
        nonGoals: "本轮不做账号、多用户、社区、支付、官网和运营后台",
      },
    });

    const lockedAttempt = state.project.gates.solution.tasks[0];
    lockedAttempt.submission.artifact = "未来关卡材料不能因为写得足够长就绕过前置关卡。".repeat(4);
    lockedAttempt.actualMinutes = 60;
    lockedAttempt.completionNote = "尝试提前完成方案任务";
    expect(completeTask(state.project, "solution", lockedAttempt.id).completed).toBe(false);

    gateOrder.forEach((gateId) => fillAndCompleteGate(state, gateId));

    const validationDecision = state.project.decisions.find(
      (decision) => decision.question === "验证结果应触发哪一项实质迭代？",
    )!;
    validationDecision.choice = "把上次任务和唯一继续动作提升到首页首屏";
    validationDecision.rationale = "两场基线测试出现同一入口阻碍，因此只修改上下文恢复入口，不改其他流程。";
    validationDecision.status = "active";
    const baselineSessions = state.project.validationSessions.filter((session) => session.phase === "baseline");
    const cycle = createIterationCycle(state.project, {
      title: "上下文入口改版复测",
      decisionId: validationDecision.id,
      baselineSessionIds: baselineSessions.map((session) => session.id),
      changeSummary: "把上次任务和唯一继续动作提升到首页首屏，保留原有保存与恢复逻辑。",
      targetDelta: 20,
    });
    [4, 5, 6].forEach((index) => saveValidationSession(state.project!, {
      participantAlias: `U0${index}`,
      segment: "3–5 年产品经理",
      date: `2026-07-${20 + index}`,
      outcome: "success",
      durationMinutes: 2,
      observedBehavior: `参与者 ${index} 打开首页后直接识别上次任务，在无讲解条件下保存并刷新后继续推进。`,
      blocker: "",
      quote: "现在我不用回忆上次做到哪里。",
      consentConfirmed: true,
      iterationCycleId: cycle.id,
    }));
    concludeIterationCycle(
      state.project,
      cycle.id,
      "复测完成率达到预设阈值，但样本仍集中在同一经验阶段；下一轮应扩大样本并观察两周重复使用。",
    );
    const outcomeMetric = createOutcomeMetric(state.project, {
      name: "独立恢复任务完成率",
      unit: "%",
      direction: "increase",
      targetValue: 80,
      targetRationale: "至少八成目标用户独立完成，才值得继续扩大试用范围。",
      observationWindow: "核心流程改版后 14 天",
      baseline: {
        date: "2026-07-23",
        value: 33,
        sampleSize: 3,
        source: "首轮行为测试",
        note: "三名基线参与者按同一任务与成功标准完成测试。",
      },
    });
    addOutcomeCheckpoint(state.project, outcomeMetric.id, {
      date: "2026-08-06",
      value: 100,
      sampleSize: 3,
      source: "改版后行为复测",
      note: "三名复测参与者均按同一任务与成功标准独立完成。",
    });
    expect(runGateCheck(state.project, "release").status).toBe("pass");

    expect(getTaskCompletion(state.project)).toEqual({ done: 16, total: 16, percent: 100 });
    expect(state.project.status).toBe("completed");
    expect(gateOrder.every((gateId) => state.project!.gates[gateId].status === "pass")).toBe(true);

    state.project.portfolioIntro = "这是一次从真实问题、证据化决策、可运行交付到用户验证的完整独立产品实践。";
    state.project.caseStudy.personalContribution = "独立完成研究、范围取舍、体验设计、前端构建、真实测试、缺陷回归和项目复盘，并对所有最终判断负责。";
    state.project.caseStudy.verifiedOutcome = "3 名目标用户均能在刷新后恢复到下一项任务，其中 2 名在 90 秒内继续推进。";
    state.project.caseStudy.limitations = "当前只有 3 名同类产品经理样本，尚未验证不同经验阶段、长期留存和团队场景。";
    state.project.caseStudy.next30Days = "扩大到 5 名目标用户，追踪两周重复使用，补充一条反向证据并完成一次证据触发的实质迭代。";
    state.project.caseStudy.commercializationPath = "只有连续两轮出现重复使用和主动推荐后，才测试小规模陪跑服务的付费意愿。";

    expect(getCaseReadiness(state)).toMatchObject({ percent: 100 });
    expect(markCaseReady(state)).toEqual({ ready: true, missing: [] });
    expect(buildCaseStudy(state)?.resultLabel).toBe("已验证结果");
    expect(buildPortfolioMarkdown(state, "brief")).toContain("3 分钟项目速览");
    expect(buildPortfolioMarkdown(state, "full")).toContain("## 10 反思、限制与下一步");
    expect(buildPortfolioMarkdown(state, "retro")).toContain("商业化机会（条件式假设）");
    expect(buildPortfolioMarkdown(state, "defense")).toContain("用户产品如何形成业务闭环");
    const capability = buildFullstackCapability(state);
    expect(capability.domains.filter((domain) => ["d1", "d2-signal"].includes(domain.level))).toHaveLength(4);
    expect(capability.domains.find((domain) => domain.id === "operate")?.level).toBe("forming");
    expect(capability.stage.id).toBe("L0");

    const restored = migrateState(JSON.parse(JSON.stringify(state)));
    expect(restored.project?.published).toBe(true);
    expect(restored.project?.status).toBe("completed");
    expect(getTaskCompletion(restored.project!)).toEqual({ done: 16, total: 16, percent: 100 });
    expect(restored.project?.evidence).toHaveLength(18);
    expect(restored.project?.decisions).toHaveLength(5);
    expect(restored.project?.validationSessions).toHaveLength(6);
    expect(restored.project?.iterationCycles).toHaveLength(1);
    expect(restored.project?.iterationCycles[0]).toMatchObject({ status: "concluded", result: "improved" });
    expect(restored.project?.outcomeMetrics).toHaveLength(1);
    expect(restored.project?.outcomeMetrics[0].measurements).toHaveLength(2);
    expect(restored.project?.decisions.some((decision) => decision.question === "验证结果应触发哪一项实质迭代？")).toBe(true);
    expect(restored.project?.gates.release.checkHistory[0].status).toBe("pass");
    expect(buildCaseStudy(restored)?.resultLabel).toBe("已验证结果");
  });

  it("invalidates downstream completion and portfolio readiness when an earlier gate regresses", () => {
    const state = createInitialState();
    completeOnboarding(state);
    state.project = createProject({
      title: "回归保护",
      summary: "验证早期证据变化后，下游结论不会继续伪装成完整通过。",
      plan: { ...defaultProjectPlan(), targetUser: "独立产品经理", targetOutcome: "恢复项目上下文" },
    });
    gateOrder.forEach((gateId) => fillAndCompleteGate(state, gateId));
    state.project.caseStudy.personalContribution = "独立完成全链路研究、设计、构建、验证和验收工作。";
    state.project.caseStudy.verifiedOutcome = "完整通关验证结果";
    state.project.caseStudy.limitations = "当前样本数量有限，结论不外推到其他用户。";
    markCaseReady(state);

    state.project.evidence = state.project.evidence.filter((item) => item.linkedGateId !== "topic").concat(
      state.project.evidence.find((item) => item.linkedGateId === "topic")!,
    );
    const regressed = runGateCheck(state.project, "topic");

    expect(regressed.status).toBe("revise");
    expect(state.project.published).toBe(false);
    expect(state.project.status).toBe("active");
    expect(gateOrder.slice(1).every((gateId) => state.project!.gates[gateId].status === "revise")).toBe(true);
    expect(buildCaseStudy(state)?.resultLabel).toBe("目标结果 · 待验证");
  });
});
