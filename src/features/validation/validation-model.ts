import {
  addEvidence,
  invalidateGateAndDownstream,
  recordActivity,
  type DecisionRecord,
  type IterationCycle,
  type IterationResult,
  type MainProject,
  type ValidationOutcome,
  type ValidationSession,
} from "../../domain";

export interface ValidationSessionInput {
  participantAlias: string;
  segment: string;
  date: string;
  outcome: ValidationOutcome;
  durationMinutes: number;
  observedBehavior: string;
  blocker: string;
  quote: string;
  consentConfirmed: boolean;
  iterationCycleId?: string;
}

export interface IterationCycleInput {
  title: string;
  decisionId: string;
  baselineSessionIds: string[];
  changeSummary: string;
  targetDelta: number;
}

export interface IterationComparison {
  baselineCount: number;
  followupCount: number;
  baselineCompletionRate: number;
  followupCompletionRate: number;
  delta: number;
  suggestedResult: IterationResult;
  readyToConclude: boolean;
}

export interface ValidationInsights {
  validCount: number;
  success: number;
  partial: number;
  blocked: number;
  completionRate: number;
  repeatedBlockers: Array<{ label: string; count: number; evidenceIds: string[] }>;
  readyForSynthesis: boolean;
  missing: string[];
}

const outcomeLabels: Record<ValidationOutcome, string> = {
  success: "独立完成",
  partial: "部分完成",
  blocked: "未完成",
};

function evidenceNote(input: ValidationSessionInput): string {
  return [
    `任务结果：${outcomeLabels[input.outcome]}，耗时 ${input.durationMinutes} 分钟。`,
    `观察行为：${input.observedBehavior.trim()}`,
    input.blocker.trim() ? `主要阻碍：${input.blocker.trim()}` : "主要阻碍：未观察到阻断。",
    input.quote.trim() ? `参与者原话：${input.quote.trim()}` : "",
  ].filter(Boolean).join("\n");
}

function sessionEvidenceTags(input: ValidationSessionInput, cycle?: IterationCycle): string[] {
  return [
    cycle ? "迭代复测" : "初始验证",
    "用户测试",
    outcomeLabels[input.outcome],
    input.segment.trim(),
    cycle?.title ?? "",
  ].filter(Boolean);
}

export function getValidationInsights(project: MainProject): ValidationInsights {
  const valid = project.validationSessions.filter((session) => !session.excluded && session.phase === "baseline");
  const success = valid.filter((session) => session.outcome === "success").length;
  const partial = valid.filter((session) => session.outcome === "partial").length;
  const blocked = valid.filter((session) => session.outcome === "blocked").length;
  const blockerGroups = new Map<string, { label: string; count: number; evidenceIds: string[] }>();
  valid.filter((session) => session.blocker.trim()).forEach((session) => {
    const normalized = session.blocker.trim().toLocaleLowerCase();
    const existing = blockerGroups.get(normalized);
    if (existing) {
      existing.count += 1;
      existing.evidenceIds.push(session.evidenceId);
    } else {
      blockerGroups.set(normalized, { label: session.blocker.trim(), count: 1, evidenceIds: [session.evidenceId] });
    }
  });
  const repeatedBlockers = [...blockerGroups.values()].filter((item) => item.count >= 2).sort((a, b) => b.count - a.count);
  const plan = project.validationPlan;
  const missing = [
    plan.hypothesis.trim().length < 10 ? "待验证假设" : "",
    plan.task.trim().length < 10 ? "真实测试任务" : "",
    plan.successCriteria.trim().length < 10 ? "可观察成功标准" : "",
    plan.observe.trim().length < 10 ? "观察重点" : "",
    plan.nonIntervention.trim().length < 10 ? "不干预规则" : "",
    valid.length < 3 ? `还需 ${3 - valid.length} 场有效测试` : "",
  ].filter(Boolean);
  return {
    validCount: valid.length,
    success,
    partial,
    blocked,
    completionRate: valid.length ? Math.round((success / valid.length) * 100) : 0,
    repeatedBlockers,
    readyForSynthesis: missing.length === 0,
    missing,
  };
}

function completionRate(sessions: ValidationSession[]): number {
  if (!sessions.length) return 0;
  return Math.round((sessions.filter((session) => session.outcome === "success").length / sessions.length) * 100);
}

export function getIterationComparison(project: MainProject, cycle: IterationCycle): IterationComparison {
  const baseline = cycle.baselineSessionIds
    .map((id) => project.validationSessions.find((session) => session.id === id))
    .filter((session): session is ValidationSession => Boolean(session && !session.excluded));
  const followup = cycle.followupSessionIds
    .map((id) => project.validationSessions.find((session) => session.id === id))
    .filter((session): session is ValidationSession => Boolean(session && !session.excluded));
  const baselineCompletionRate = completionRate(baseline);
  const followupCompletionRate = completionRate(followup);
  const delta = followupCompletionRate - baselineCompletionRate;
  const suggestedResult: IterationResult =
    followup.length < 3
      ? "pending"
      : delta >= cycle.targetDelta
        ? "improved"
        : delta <= -cycle.targetDelta
          ? "regressed"
          : "unchanged";
  return {
    baselineCount: baseline.length,
    followupCount: followup.length,
    baselineCompletionRate,
    followupCompletionRate,
    delta,
    suggestedResult,
    readyToConclude: baseline.length >= 3 && followup.length >= 3,
  };
}

function reopenCyclesForSession(project: MainProject, sessionId: string): void {
  project.iterationCycles
    .filter(
      (cycle) =>
        cycle.status === "concluded" &&
        (cycle.baselineSessionIds.includes(sessionId) || cycle.followupSessionIds.includes(sessionId)),
    )
    .forEach((cycle) => {
      const conclusionEvidenceId = cycle.conclusionEvidenceId;
      if (conclusionEvidenceId) {
        project.evidence = project.evidence.filter((item) => item.id !== conclusionEvidenceId);
        project.decisions.forEach((decision) => {
          decision.evidenceIds = decision.evidenceIds.filter((id) => id !== conclusionEvidenceId);
        });
      }
      const decision = project.decisions.find((item) => item.id === cycle.decisionId);
      if (decision) decision.outcome = "";
      Object.assign(cycle, {
        status: "retesting",
        result: "pending",
        reflection: "",
        conclusionEvidenceId: "",
        updatedAt: new Date().toISOString(),
      });
      recordActivity(project, {
        type: "iteration",
        label: `复测结论失效：${cycle.title}`,
        detail: "关联场次已更新或排除，需要按最新样本重新形成结论",
        gateId: "release",
        taskId: "release-iterate",
      });
    });
}

export function createIterationCycle(project: MainProject, input: IterationCycleInput): IterationCycle {
  const decision = project.decisions.find((item) => item.id === input.decisionId);
  const baselineSessionIds = [...new Set(input.baselineSessionIds)].filter((id) =>
    project.validationSessions.some((session) => session.id === id && session.phase === "baseline" && !session.excluded),
  );
  if (!decision || decision.status !== "active" || decision.choice.trim() === "待判断") {
    throw new Error("先在决策日志中完成本轮迭代选择");
  }
  if (input.title.trim().length < 4 || input.changeSummary.trim().length < 15) {
    throw new Error("迭代实验需要明确标题和至少 15 字的实质改动说明");
  }
  if (baselineSessionIds.length < 3) {
    throw new Error("至少选择 3 场有效初始测试作为改版前基线");
  }
  if (input.targetDelta < 1 || input.targetDelta > 100) {
    throw new Error("成功阈值应为 1–100 个百分点");
  }
  const now = new Date().toISOString();
  const cycle: IterationCycle = {
    id: crypto.randomUUID(),
    title: input.title.trim(),
    decisionId: decision.id,
    baselineSessionIds,
    followupSessionIds: [],
    changeSummary: input.changeSummary.trim(),
    targetDelta: Math.round(input.targetDelta),
    status: "retesting",
    result: "pending",
    reflection: "",
    conclusionEvidenceId: "",
    createdAt: now,
    updatedAt: now,
  };
  project.iterationCycles.unshift(cycle);
  project.published = false;
  recordActivity(project, {
    type: "iteration",
    label: `开始复测：${cycle.title}`,
    detail: `以 ${baselineSessionIds.length} 场初始测试为基线，目标提升 ${cycle.targetDelta} 个百分点`,
    gateId: "release",
    taskId: "release-iterate",
    createdAt: now,
  });
  return cycle;
}

export function saveValidationSession(
  project: MainProject,
  input: ValidationSessionInput,
  existingId?: string,
): ValidationSession {
  if (
    input.participantAlias.trim().length < 2 ||
    input.observedBehavior.trim().length < 15 ||
    input.durationMinutes <= 0 ||
    !input.consentConfirmed
  ) {
    throw new Error("测试记录需要匿名编号、至少 15 字行为观察、实际耗时和材料使用确认");
  }

  const now = new Date().toISOString();
  const existing = existingId ? project.validationSessions.find((session) => session.id === existingId) : undefined;
  if (existing) reopenCyclesForSession(project, existing.id);
  const requestedCycleId = input.iterationCycleId ?? existing?.iterationCycleId ?? "";
  const targetCycle = requestedCycleId
    ? project.iterationCycles.find((cycle) => cycle.id === requestedCycleId)
    : undefined;
  if (requestedCycleId && (!targetCycle || targetCycle.status !== "retesting")) {
    throw new Error("所选迭代轮次不存在或已经形成结论");
  }
  if (existing) {
    const previousCycleId = existing.iterationCycleId;
    Object.assign(existing, input, {
      participantAlias: input.participantAlias.trim(),
      segment: input.segment.trim(),
      observedBehavior: input.observedBehavior.trim(),
      blocker: input.blocker.trim(),
      quote: input.quote.trim(),
      iterationCycleId: targetCycle?.id ?? "",
      phase: targetCycle ? "followup" : "baseline",
      updatedAt: now,
    });
    if (previousCycleId !== existing.iterationCycleId) {
      const previousCycle = project.iterationCycles.find((cycle) => cycle.id === previousCycleId);
      if (previousCycle) {
        previousCycle.followupSessionIds = previousCycle.followupSessionIds.filter((id) => id !== existing.id);
        previousCycle.updatedAt = now;
      }
      if (targetCycle && !targetCycle.followupSessionIds.includes(existing.id)) {
        targetCycle.followupSessionIds.push(existing.id);
        targetCycle.updatedAt = now;
      }
    }
    const evidence = project.evidence.find((item) => item.id === existing.evidenceId);
    if (evidence) {
      Object.assign(evidence, {
        title: `${targetCycle ? "迭代复测" : "可用性测试"} · ${input.participantAlias.trim()}`,
        note: evidenceNote(input),
        source: input.participantAlias.trim(),
        stance: input.outcome === "success" ? "support" : input.outcome === "blocked" ? "contradict" : "neutral",
        linkedTaskId: targetCycle ? "release-iterate" : "release-test",
        tags: sessionEvidenceTags(input, targetCycle),
      });
    }
    if (project.gates.release.status === "pass") invalidateGateAndDownstream(project, "release");
    recordActivity(project, {
      type: "evidence",
      label: `更新验证场次：${input.participantAlias.trim()}`,
      detail: `${outcomeLabels[input.outcome]} · ${input.durationMinutes} 分钟`,
      gateId: "release",
      taskId: "release-test",
      createdAt: now,
    });
    return existing;
  }

  const evidence = addEvidence(project, {
    title: `${targetCycle ? "迭代复测" : "可用性测试"} · ${input.participantAlias.trim()}`,
    type: "test",
    url: "",
    note: evidenceNote(input),
    source: input.participantAlias.trim(),
    linkedGateId: "release",
    linkedTaskId: targetCycle ? "release-iterate" : "release-test",
    tags: sessionEvidenceTags(input, targetCycle),
    stance: input.outcome === "success" ? "support" : input.outcome === "blocked" ? "contradict" : "neutral",
    strength: "strong",
    createdAt: now,
  });
  const session: ValidationSession = {
    ...input,
    id: crypto.randomUUID(),
    participantAlias: input.participantAlias.trim(),
    segment: input.segment.trim(),
    observedBehavior: input.observedBehavior.trim(),
    blocker: input.blocker.trim(),
    quote: input.quote.trim(),
    excluded: false,
    exclusionReason: "",
    evidenceId: evidence.id,
    iterationCycleId: targetCycle?.id ?? "",
    phase: targetCycle ? "followup" : "baseline",
    createdAt: now,
    updatedAt: now,
  };
  project.validationSessions.unshift(session);
  if (targetCycle) {
    targetCycle.followupSessionIds.push(session.id);
    targetCycle.updatedAt = now;
  }
  return session;
}

export function setValidationSessionExcluded(
  project: MainProject,
  sessionId: string,
  excluded: boolean,
  reason = "",
): void {
  const session = project.validationSessions.find((item) => item.id === sessionId);
  if (!session) return;
  reopenCyclesForSession(project, session.id);
  session.excluded = excluded;
  session.exclusionReason = excluded ? reason.trim() || "样本不符合本轮测试条件" : "";
  session.updatedAt = new Date().toISOString();
  const evidence = project.evidence.find((item) => item.id === session.evidenceId);
  if (evidence) {
    evidence.strength = excluded ? "weak" : "strong";
    evidence.tags = excluded
      ? [...new Set([...evidence.tags, "已排除"])]
      : evidence.tags.filter((tag) => tag !== "已排除");
  }
  if (project.gates.release.status === "pass") invalidateGateAndDownstream(project, "release");
  recordActivity(project, {
    type: "evidence",
    label: `${excluded ? "排除" : "恢复"}验证场次：${session.participantAlias}`,
    detail: excluded ? session.exclusionReason : "重新计入验证汇总",
    gateId: "release",
    taskId: "release-test",
  });
}

export function createValidationDecisionDraft(project: MainProject): DecisionRecord {
  const insights = getValidationInsights(project);
  if (!insights.readyForSynthesis) throw new Error(`验证尚未可综合：${insights.missing.join("；")}`);
  const existing = project.decisions.find((decision) => decision.status === "draft" && decision.question === "验证结果应触发哪一项实质迭代？");
  if (existing) return existing;
  const validSessions = project.validationSessions.filter((session) => !session.excluded);
  const decision: DecisionRecord = {
    id: crypto.randomUUID(),
    gateId: "release",
    taskId: "release-iterate",
    question: "验证结果应触发哪一项实质迭代？",
    options: insights.repeatedBlockers.map((item) => item.label).join(" / ") || "保持现状 / 修改核心流程 / 调整目标用户",
    choice: "待判断",
    rationale: `${validSessions.length} 场有效测试中，${insights.success} 场独立完成、${insights.partial} 场部分完成、${insights.blocked} 场未完成。请结合证据选择一项实质修改。`,
    evidenceIds: validSessions.map((session) => session.evidenceId),
    status: "draft",
    outcome: "",
    createdAt: new Date().toISOString(),
  };
  project.decisions.unshift(decision);
  recordActivity(project, {
    type: "decision",
    label: "生成验证迭代决策草稿",
    detail: `引用 ${decision.evidenceIds.length} 场有效测试，等待人工选择`,
    gateId: "release",
    taskId: "release-iterate",
    createdAt: decision.createdAt,
  });
  return decision;
}

export function concludeIterationCycle(project: MainProject, cycleId: string, reflection: string): IterationCycle {
  const cycle = project.iterationCycles.find((item) => item.id === cycleId);
  if (!cycle) throw new Error("迭代轮次不存在");
  if (cycle.status === "concluded") return cycle;
  const comparison = getIterationComparison(project, cycle);
  if (!comparison.readyToConclude) throw new Error("改版前后都需要至少 3 场有效测试");
  if (reflection.trim().length < 20) throw new Error("请用至少 20 字说明结果、限制和下一步判断");
  const decision = project.decisions.find((item) => item.id === cycle.decisionId);
  if (!decision) throw new Error("关联决策已不存在，无法形成可追溯结论");

  const resultLabels: Record<Exclude<IterationResult, "pending">, string> = {
    improved: "达到改进阈值",
    unchanged: "未形成显著变化",
    regressed: "结果出现回退",
  };
  const result = comparison.suggestedResult;
  if (result === "pending") throw new Error("复测样本仍不足");
  const now = new Date().toISOString();
  const note = [
    `实质改动：${cycle.changeSummary}`,
    `独立完成率：${comparison.baselineCompletionRate}% → ${comparison.followupCompletionRate}%（${comparison.delta >= 0 ? "+" : ""}${comparison.delta} 个百分点）。`,
    `判定：${resultLabels[result]}；预设阈值为 ${cycle.targetDelta} 个百分点。`,
    `复盘：${reflection.trim()}`,
  ].join("\n");
  const evidence = addEvidence(project, {
    title: `迭代复测结论 · ${cycle.title}`,
    type: "test",
    url: "",
    note,
    source: `${comparison.baselineCount} 场基线 + ${comparison.followupCount} 场复测`,
    linkedGateId: "release",
    linkedTaskId: "release-iterate",
    tags: ["迭代结论", resultLabels[result], `变化${comparison.delta >= 0 ? "+" : ""}${comparison.delta}pp`],
    stance: result === "improved" ? "support" : result === "regressed" ? "contradict" : "neutral",
    strength: "strong",
    createdAt: now,
  });
  Object.assign(cycle, {
    status: "concluded",
    result,
    reflection: reflection.trim(),
    conclusionEvidenceId: evidence.id,
    updatedAt: now,
  });
  decision.outcome = `${cycle.title}：独立完成率 ${comparison.baselineCompletionRate}% → ${comparison.followupCompletionRate}%（${comparison.delta >= 0 ? "+" : ""}${comparison.delta}pp），${resultLabels[result]}。`;
  recordActivity(project, {
    type: "iteration",
    label: `形成复测结论：${cycle.title}`,
    detail: decision.outcome,
    gateId: "release",
    taskId: "release-iterate",
    createdAt: now,
  });
  return cycle;
}

export function resetValidationLab(project: MainProject): void {
  const sessionEvidenceIds = project.validationSessions.map((session) => session.evidenceId);
  const conclusionEvidenceIds = project.iterationCycles
    .map((cycle) => cycle.conclusionEvidenceId)
    .filter(Boolean);
  const removedEvidenceIds = new Set([...sessionEvidenceIds, ...conclusionEvidenceIds]);
  const sessionCount = project.validationSessions.length;
  const cycleCount = project.iterationCycles.length;

  project.evidence = project.evidence.filter((item) => !removedEvidenceIds.has(item.id));
  project.decisions = project.decisions
    .filter((decision) => decision.question !== "验证结果应触发哪一项实质迭代？")
    .map((decision) => {
      const evidenceIds = decision.evidenceIds.filter((id) => !removedEvidenceIds.has(id));
      return {
        ...decision,
        evidenceIds,
        status: decision.status === "active" && !evidenceIds.length ? "draft" as const : decision.status,
      };
    });
  project.validationPlan = {
    hypothesis: "",
    task: "",
    successCriteria: "",
    observe: "",
    nonIntervention: "",
  };
  project.validationSessions = [];
  project.iterationCycles = [];
  if (project.gates.release.status === "pass") invalidateGateAndDownstream(project, "release");
  else project.published = false;
  recordActivity(project, {
    type: "iteration",
    label: "重置验证实验",
    detail: `移除 ${sessionCount} 场测试和 ${cycleCount} 轮复测；重置前状态已由数据安全机制保留`,
    gateId: "release",
    taskId: "release-test",
  });
}

export function buildValidationMarkdown(project: MainProject): string {
  const insights = getValidationInsights(project);
  const sessions = project.validationSessions.map((session) => `### ${session.participantAlias}${session.excluded ? "（已排除）" : ""}

- 用户分组：${session.segment || "未标记"}
- 日期：${session.date}
- 结果：${outcomeLabels[session.outcome]}
- 实际耗时：${session.durationMinutes} 分钟
- 行为观察：${session.observedBehavior}
- 主要阻碍：${session.blocker || "未观察到阻断"}
- 原话：${session.quote || "未记录"}
${session.iterationCycleId ? `- 轮次：${project.iterationCycles.find((cycle) => cycle.id === session.iterationCycleId)?.title ?? "已移除的迭代"}（改版后复测）` : "- 轮次：初始验证"}
${session.excluded ? `- 排除原因：${session.exclusionReason}` : ""}`).join("\n\n");
  const cycles = project.iterationCycles.map((cycle) => {
    const comparison = getIterationComparison(project, cycle);
    return `### ${cycle.title}

- 实质改动：${cycle.changeSummary}
- 基线：${comparison.baselineCount} 场，独立完成率 ${comparison.baselineCompletionRate}%
- 复测：${comparison.followupCount} 场，独立完成率 ${comparison.followupCompletionRate}%
- 变化：${comparison.delta >= 0 ? "+" : ""}${comparison.delta} 个百分点
- 预设阈值：${cycle.targetDelta} 个百分点
- 状态：${cycle.status === "concluded" ? "已形成结论" : "复测中"}
- 复盘：${cycle.reflection || "待补充"}`;
  }).join("\n\n");
  return `# ${project.title}｜用户验证记录

## 测试协议

- 待验证假设：${project.validationPlan.hypothesis || "待补充"}
- 用户任务：${project.validationPlan.task || "待补充"}
- 成功标准：${project.validationPlan.successCriteria || "待补充"}
- 观察重点：${project.validationPlan.observe || "待补充"}
- 不干预规则：${project.validationPlan.nonIntervention || "待补充"}

## 汇总结论

- 有效测试：${insights.validCount} 场
- 独立完成：${insights.success} 场
- 部分完成：${insights.partial} 场
- 未完成：${insights.blocked} 场
- 独立完成率：${insights.completionRate}%
- 重复阻碍：${insights.repeatedBlockers.map((item) => `${item.label}（${item.count} 次）`).join("；") || "尚未形成"}

## 迭代复测

${cycles || "尚未建立改版复测轮次"}

## 逐场记录

${sessions || "尚未记录测试场次"}`;
}
