import {
  addDecision,
  addEvidence,
  completeTask,
  gateOrder,
  getCurrentTask,
  getGateAccess,
  getTaskScheduleStatus,
  getTasksForWeek,
  getWeeklyLoad,
  recordActivity,
  type AppState,
  type GateId,
  type MainProject,
  type ViewId,
  type WeeklyMission,
  type WeeklyReview,
  type WorkSession,
} from "../../domain";

export interface WeeklyMissionInput {
  outcome: string;
  priorityTaskIds: string[];
  evidenceTarget: string;
  risk: string;
}

export interface WorkSessionInput {
  gateId: GateId;
  taskId: string;
  goal: string;
  doneDefinition: string;
  plannedMinutes: number;
}

export interface WorkSessionFinishInput {
  actualMinutes: number;
  outcome: string;
  blocker: string;
  nextAction: string;
  captureEvidence?: {
    title: string;
    source: string;
  };
  decision?: {
    question: string;
    choice: string;
    rationale: string;
  };
  completeTask?: boolean;
}

export interface CockpitRisk {
  id: string;
  severity: "high" | "medium" | "low";
  label: string;
  detail: string;
  view: ViewId;
}

export interface PreflightItem {
  id: string;
  label: string;
  detail: string;
  ready: boolean;
  blocking: boolean;
  view: ViewId;
}

export interface GatePreflight {
  gateId: GateId;
  gateTitle: string;
  ready: boolean;
  completed: number;
  total: number;
  items: PreflightItem[];
}

function taskEntries(project: MainProject) {
  return gateOrder.flatMap((gateId) =>
    project.gates[gateId].tasks.map((task) => ({ gateId, gate: project.gates[gateId], task })),
  );
}

export function getWeeklyMission(project: MainProject, week: number): WeeklyMission | undefined {
  return project.weeklyMissions.find((mission) => mission.week === week);
}

export function suggestWeeklyMission(project: MainProject, week: number): WeeklyMissionInput {
  const current = getCurrentTask(project);
  const candidates = [
    ...getTasksForWeek(project, week),
    { gate: current.gate, task: current.task },
  ].filter(({ gate, task }) => getGateAccess(project, gate.id) !== "locked" && task.status !== "done");
  const seen = new Set<string>();
  const priority = candidates.filter(({ task }) => {
    if (seen.has(task.id)) return false;
    seen.add(task.id);
    return true;
  }).slice(0, 3);
  const currentGate = priority[0]?.gate ?? current.gate;
  const evidenceCount = project.evidence.filter((item) => item.linkedGateId === currentGate.id).length;
  const overdueCount = priority.filter(({ task }) => getTaskScheduleStatus(task) === "overdue").length;
  return {
    outcome: priority.length
      ? `完成${priority.map(({ task }) => `“${task.title}”`).join("、")}并留下可检查成果`
      : `完成${currentGate.title}材料预检并处理所有阻断缺口`,
    priorityTaskIds: priority.map(({ task }) => task.id),
    evidenceTarget: `为${currentGate.title}补齐至少 ${Math.max(1, 3 - evidenceCount)} 条可定位证据`,
    risk: overdueCount
      ? `${overdueCount} 项优先任务已逾期，需要调整范围或日期`
      : project.plan.nonGoals.trim()
        ? `守住本轮非目标：${project.plan.nonGoals}`
        : "尚未写清本轮不做范围，容易在执行中扩张",
  };
}

export function upsertWeeklyMission(
  project: MainProject,
  week: number,
  input: WeeklyMissionInput,
  now = new Date().toISOString(),
): WeeklyMission {
  const allTasks = new Set(taskEntries(project).map(({ task }) => task.id));
  const priorityTaskIds = [...new Set(input.priorityTaskIds)].filter((id) => allTasks.has(id)).slice(0, 3);
  if (input.outcome.trim().length < 8 || !priorityTaskIds.length || input.evidenceTarget.trim().length < 6) {
    throw new Error("本周战役需要明确结果、至少一项优先任务和证据目标");
  }
  const existing = getWeeklyMission(project, week);
  if (existing) {
    Object.assign(existing, {
      outcome: input.outcome.trim(),
      priorityTaskIds,
      evidenceTarget: input.evidenceTarget.trim(),
      risk: input.risk.trim(),
      updatedAt: now,
    });
    return existing;
  }
  const mission: WeeklyMission = {
    id: crypto.randomUUID(),
    week,
    outcome: input.outcome.trim(),
    priorityTaskIds,
    evidenceTarget: input.evidenceTarget.trim(),
    risk: input.risk.trim(),
    createdAt: now,
    updatedAt: now,
  };
  project.weeklyMissions.unshift(mission);
  recordActivity(project, {
    type: "session",
    label: `确定第 ${week} 周战役`,
    detail: `${priorityTaskIds.length} 项优先任务 · ${mission.evidenceTarget}`,
    createdAt: now,
  });
  return mission;
}

export function startWorkSession(
  project: MainProject,
  week: number,
  input: WorkSessionInput,
  now = new Date().toISOString(),
): WorkSession {
  if (project.status === "paused") throw new Error("先恢复项目，再开始工作会话");
  if (project.workSessions.some((session) => session.status === "active")) {
    throw new Error("已有进行中的工作会话，请先完成或结束它");
  }
  const gate = project.gates[input.gateId];
  const task = gate.tasks.find((item) => item.id === input.taskId);
  if (!task || getGateAccess(project, input.gateId) === "locked") throw new Error("所选任务当前不可推进");
  if (input.goal.trim().length < 6 || input.doneDefinition.trim().length < 6) {
    throw new Error("工作会话需要明确目标和完成定义");
  }
  const plannedMinutes = Math.round(input.plannedMinutes);
  if (plannedMinutes < 15 || plannedMinutes > 180) throw new Error("单次工作会话应控制在 15–180 分钟");
  if (task.status === "todo") task.status = "doing";
  gate.activeTaskId = task.id;
  const session: WorkSession = {
    id: crypto.randomUUID(),
    week,
    gateId: input.gateId,
    taskId: task.id,
    goal: input.goal.trim(),
    doneDefinition: input.doneDefinition.trim(),
    plannedMinutes,
    actualMinutes: 0,
    outcome: "",
    blocker: "",
    nextAction: "",
    status: "active",
    evidenceIds: [],
    decisionIds: [],
    startedAt: now,
  };
  project.workSessions.unshift(session);
  recordActivity(project, {
    type: "session",
    label: `开始工作会话：${task.title}`,
    detail: `${plannedMinutes} 分钟 · ${session.goal}`,
    gateId: input.gateId,
    taskId: task.id,
    createdAt: now,
  });
  return session;
}

export function finishWorkSession(
  project: MainProject,
  sessionId: string,
  input: WorkSessionFinishInput,
  now = new Date().toISOString(),
): { session: WorkSession; taskCompleted: boolean; completionIssues: string[] } {
  const session = project.workSessions.find((item) => item.id === sessionId);
  if (!session || session.status !== "active") throw new Error("工作会话不存在或已经结束");
  if (input.actualMinutes < 1 || input.actualMinutes > 720) throw new Error("请记录本次实际投入时间");
  if (input.outcome.trim().length < 10 || input.nextAction.trim().length < 4) {
    throw new Error("结束会话前需要写清实际产出和下一动作");
  }
  const task = project.gates[session.gateId].tasks.find((item) => item.id === session.taskId)!;
  const outcome = input.outcome.trim();
  const section = `【工作会话 · ${now.slice(0, 10)}】\n${outcome}`;
  if (!task.submission.artifact.includes(outcome)) {
    task.submission.artifact = [task.submission.artifact.trim(), section].filter(Boolean).join("\n\n");
  }
  task.submission.updatedAt = now;
  task.actualMinutes += Math.round(input.actualMinutes);
  task.completionNote = outcome.slice(0, 120);
  task.blocker = input.blocker.trim();
  task.lastWorkedAt = now;

  if (input.captureEvidence) {
    const evidence = addEvidence(project, {
      title: input.captureEvidence.title.trim() || `${task.title}工作会话成果`,
      type: "text",
      url: "",
      note: `${outcome}${input.blocker.trim() ? `\n当前阻碍：${input.blocker.trim()}` : ""}`,
      source: input.captureEvidence.source.trim() || "专注工作会话",
      linkedGateId: session.gateId,
      linkedTaskId: session.taskId,
      tags: ["工作会话", `W${session.week}`],
      stance: "neutral",
      strength: "medium",
    });
    session.evidenceIds.push(evidence.id);
  }

  if (input.decision && (input.decision.question.trim() || input.decision.choice.trim() || input.decision.rationale.trim())) {
    const evidenceId = session.evidenceIds[0]
      ?? project.evidence.find((item) => item.linkedTaskId === session.taskId)?.id;
    if (!evidenceId) throw new Error("记录决策前需要同步一条会话证据，或先为该任务补充证据");
    const decision = addDecision(project, {
      gateId: session.gateId,
      taskId: session.taskId,
      question: input.decision.question,
      options: "继续 / 调整 / 停止",
      choice: input.decision.choice,
      rationale: input.decision.rationale,
      evidenceIds: [evidenceId],
      outcome: "",
    });
    session.decisionIds.push(decision.id);
  }

  session.actualMinutes = Math.round(input.actualMinutes);
  session.outcome = outcome;
  session.blocker = input.blocker.trim();
  session.nextAction = input.nextAction.trim();
  session.status = "completed";
  session.endedAt = now;
  recordActivity(project, {
    type: "session",
    label: `完成工作会话：${task.title}`,
    detail: `${session.actualMinutes} 分钟 · ${session.evidenceIds.length} 条证据 · ${session.decisionIds.length} 个决策`,
    gateId: session.gateId,
    taskId: session.taskId,
    createdAt: now,
  });

  let taskCompleted = false;
  let completionIssues: string[] = [];
  if (input.completeTask) {
    const result = completeTask(project, session.gateId, session.taskId, {
      actualMinutes: task.actualMinutes,
      completionNote: task.completionNote,
    });
    taskCompleted = result.completed;
    completionIssues = result.issues;
  }
  return { session, taskCompleted, completionIssues };
}

export function abandonWorkSession(
  project: MainProject,
  sessionId: string,
  reason: string,
  now = new Date().toISOString(),
): WorkSession {
  const session = project.workSessions.find((item) => item.id === sessionId);
  if (!session || session.status !== "active") throw new Error("工作会话不存在或已经结束");
  if (reason.trim().length < 4) throw new Error("请说明为什么结束本次会话");
  session.status = "abandoned";
  session.blocker = reason.trim();
  session.endedAt = now;
  recordActivity(project, {
    type: "session",
    label: "结束未完成工作会话",
    detail: session.blocker,
    gateId: session.gateId,
    taskId: session.taskId,
    createdAt: now,
  });
  return session;
}

export function getCockpitRisks(state: AppState, now = new Date()): CockpitRisk[] {
  const project = state.project;
  if (!project) return [];
  const entries = taskEntries(project);
  const week = Math.max(1, Math.min(project.plan.durationWeeks, Math.floor(
    Math.max(0, now.getTime() - new Date(`${project.plan.startDate}T00:00:00.000Z`).getTime()) / 604_800_000,
  ) + 1));
  const risks: CockpitRisk[] = [];
  const overdue = entries.filter(({ task }) => getTaskScheduleStatus(task, now) === "overdue");
  const blocked = entries.filter(({ task }) => task.status !== "done" && task.blocker.trim());
  const load = getWeeklyLoad(project, week);
  const currentGateId = gateOrder.find((id) => project.gates[id].status !== "pass") ?? "release";
  const evidenceCount = project.evidence.filter((item) => item.linkedGateId === currentGateId).length;
  if (!getWeeklyMission(project, week)) {
    risks.push({ id: "mission", severity: "high", label: "本周结果尚未锁定", detail: "没有唯一结果和优先任务，执行容易重新变成浏览清单。", view: "home" });
  }
  if (overdue.length) {
    risks.push({ id: "overdue", severity: "high", label: `${overdue.length} 项任务已逾期`, detail: "调整日期、缩小范围或明确放弃，不让旧计划持续制造噪音。", view: "project" });
  }
  if (blocked.length) {
    risks.push({ id: "blocked", severity: "high", label: `${blocked.length} 项任务存在阻碍`, detail: blocked.slice(0, 2).map(({ task }) => task.blocker).join("；"), view: "project" });
  }
  if (load.percent > 100) {
    risks.push({ id: "capacity", severity: "medium", label: `本周计划超过容量 ${load.percent - 100}%`, detail: "优先保证一项可验证结果，而不是同时启动更多任务。", view: "project" });
  }
  if (evidenceCount < 3) {
    risks.push({ id: "evidence", severity: "medium", label: `${project.gates[currentGateId].title}证据仍不足`, detail: `当前 ${evidenceCount} 条，至少准备 3 条独立材料再做关卡判断。`, view: "evidence" });
  }
  const unreviewedAi = state.coachLogs.filter((log) => log.adopted && !log.decisionId).length;
  if (unreviewedAi) {
    risks.push({ id: "ai", severity: "medium", label: `${unreviewedAi} 条 AI 建议已采纳但未形成决策`, detail: "补充人工选择和事实证据，避免 AI 建议变成隐形产品判断。", view: "evidence" });
  }
  if (!project.plan.nonGoals.trim()) {
    risks.push({ id: "scope", severity: "low", label: "项目非目标为空", detail: "写清本轮不做什么，用边界保护交付周期。", view: "project" });
  }
  return risks.slice(0, 6);
}

export function getGatePreflight(project: MainProject, gateId: GateId): GatePreflight {
  const gate = project.gates[gateId];
  const evidence = project.evidence.filter((item) => item.linkedGateId === gateId);
  const requiredEvidenceCount = gate.rubric.some((item) => item.includes("至少 3")) ? 3 : 1;
  const items: PreflightItem[] = [
    {
      id: "access",
      label: "前置关卡",
      detail: getGateAccess(project, gateId) === "locked" ? "上一关尚未通过" : "当前关卡可以正式检查",
      ready: getGateAccess(project, gateId) !== "locked",
      blocking: true,
      view: "project",
    },
    {
      id: "tasks",
      label: "任务交付",
      detail: `${gate.tasks.filter((task) => task.status === "done").length}/${gate.tasks.length} 项任务完成`,
      ready: gate.tasks.every((task) => task.status === "done"),
      blocking: true,
      view: "project",
    },
    {
      id: "artifact",
      label: "阶段成果",
      detail: gate.submission.artifact.trim().length >= 80 ? "成果汇总可检查" : "先汇总任务成果，至少形成 80 字阶段材料",
      ready: gate.submission.artifact.trim().length >= 80,
      blocking: true,
      view: "project",
    },
    {
      id: "rationale",
      label: "判断与人机边界",
      detail: "说明关键依据，并写清 AI 做了什么、你检查了什么",
      ready: gate.submission.rationale.trim().length >= 30 && gate.submission.aiContribution.trim().length >= 15,
      blocking: true,
      view: "project",
    },
    {
      id: "evidence",
      label: "可定位证据",
      detail: `${evidence.length}/${requiredEvidenceCount} 条当前关卡证据`,
      ready: evidence.length >= requiredEvidenceCount,
      blocking: true,
      view: "evidence",
    },
    {
      id: "reflection",
      label: "阶段复盘",
      detail: gate.submission.reflection.trim().length >= 20 ? "已说明限制和下一步" : "至少用 20 字说明限制、变化和下一步",
      ready: gate.submission.reflection.trim().length >= 20,
      blocking: true,
      view: "project",
    },
    {
      id: "decision",
      label: "证据化决策",
      detail: `${project.decisions.filter((item) => item.gateId === gateId && item.status === "active").length} 条当前有效决策`,
      ready: project.decisions.some((item) => item.gateId === gateId && item.status === "active"),
      blocking: false,
      view: "evidence",
    },
  ];
  if (gateId === "release") {
    items.push(
      {
        id: "validation",
        label: "真实行为验证",
        detail: `${project.validationSessions.filter((item) => !item.excluded && item.phase === "baseline").length}/3 场有效初始测试`,
        ready: project.validationSessions.filter((item) => !item.excluded && item.phase === "baseline").length >= 3,
        blocking: false,
        view: "evidence",
      },
      {
        id: "iteration",
        label: "改版复测",
        detail: `${project.iterationCycles.filter((item) => item.status === "concluded").length} 轮已有结论`,
        ready: project.iterationCycles.some((item) => item.status === "concluded"),
        blocking: false,
        view: "evidence",
      },
      {
        id: "outcome",
        label: "结果追踪",
        detail: `${project.outcomeMetrics.filter((metric) => metric.measurements.some((item) => item.kind === "checkpoint" && !item.excluded)).length} 项指标已有检查点`,
        ready: project.outcomeMetrics.some((metric) => metric.measurements.some((item) => item.kind === "checkpoint" && !item.excluded)),
        blocking: false,
        view: "evidence",
      },
    );
  }
  return {
    gateId,
    gateTitle: gate.title,
    ready: items.filter((item) => item.blocking).every((item) => item.ready),
    completed: items.filter((item) => item.ready).length,
    total: items.length,
    items,
  };
}

export function buildWeeklyReviewDraft(project: MainProject, week: number): Omit<WeeklyReview, "id" | "createdAt" | "updatedAt"> {
  const mission = getWeeklyMission(project, week);
  const sessions = project.workSessions.filter((session) => session.week === week && session.status === "completed");
  const taskIds = [...new Set(sessions.map((session) => session.taskId))];
  const evidenceIds = [...new Set(sessions.flatMap((session) => session.evidenceIds))];
  const decisionIds = [...new Set(sessions.flatMap((session) => session.decisionIds))];
  const doneTasks = getTasksForWeek(project, week).filter(({ task }) => task.status === "done");
  return {
    week,
    accomplished: sessions.length
      ? sessions.map((session) => session.outcome).join("\n")
      : doneTasks.length
        ? `完成：${doneTasks.map(({ task }) => task.title).join("、")}`
        : "本周尚未形成可验证交付。",
    blocker: [...new Set(sessions.map((session) => session.blocker).filter(Boolean))].join("；") || mission?.risk || "暂无明确阻碍。",
    nextFocus: sessions.find((session) => session.nextAction)?.nextAction
      || mission?.outcome
      || getCurrentTask(project).task.objective,
    taskIds: taskIds.length ? taskIds : doneTasks.map(({ task }) => task.id),
    evidenceIds,
    decisionIds,
  };
}

export function buildGatePreflightMarkdown(project: MainProject, gateId: GateId): string {
  const report = getGatePreflight(project, gateId);
  return [
    `# ${project.title} · ${report.gateTitle}预演`,
    "",
    `状态：${report.ready ? "可以进入正式检查" : "仍有阻断缺口"}`,
    `完成：${report.completed}/${report.total}`,
    "",
    ...report.items.map((item) => `- [${item.ready ? "x" : " "}] ${item.label}${item.blocking ? "（必过）" : "（增强证明）"}：${item.detail}`),
    "",
    "> 本报告只说明材料完整性；事实真实性仍由项目作者负责。",
  ].join("\n");
}
