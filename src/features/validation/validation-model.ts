import {
  addEvidence,
  invalidateGateAndDownstream,
  recordActivity,
  type DecisionRecord,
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

export function getValidationInsights(project: MainProject): ValidationInsights {
  const valid = project.validationSessions.filter((session) => !session.excluded);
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
  if (existing) {
    Object.assign(existing, input, { updatedAt: now });
    const evidence = project.evidence.find((item) => item.id === existing.evidenceId);
    if (evidence) {
      Object.assign(evidence, {
        title: `可用性测试 · ${input.participantAlias.trim()}`,
        note: evidenceNote(input),
        source: input.participantAlias.trim(),
        stance: input.outcome === "success" ? "support" : input.outcome === "blocked" ? "contradict" : "neutral",
        tags: ["用户测试", outcomeLabels[input.outcome], input.segment.trim()].filter(Boolean),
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
    title: `可用性测试 · ${input.participantAlias.trim()}`,
    type: "test",
    url: "",
    note: evidenceNote(input),
    source: input.participantAlias.trim(),
    linkedGateId: "release",
    linkedTaskId: "release-test",
    tags: ["用户测试", outcomeLabels[input.outcome], input.segment.trim()].filter(Boolean),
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
    createdAt: now,
    updatedAt: now,
  };
  project.validationSessions.unshift(session);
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
${session.excluded ? `- 排除原因：${session.exclusionReason}` : ""}`).join("\n\n");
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

## 逐场记录

${sessions || "尚未记录测试场次"}`;
}
