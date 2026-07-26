import {
  addDecision,
  addEvidence,
  getLocalDateInputValue,
  recordActivity,
  type BusinessLoopCanvas,
  type CommercialSignal,
  type CommercializationGate,
  type LaunchExperiment,
  type LaunchExperimentResult,
  type LaunchPlan,
  type MainProject,
} from "../../domain";
import { addOutcomeCheckpoint } from "../outcomes/outcome-model";

export type BusinessLoopInput = Omit<BusinessLoopCanvas, "updatedAt">;
export type LaunchPlanInput = Omit<LaunchPlan, "updatedAt">;

export interface LaunchExperimentInput {
  title: string;
  hypothesis: string;
  audience: string;
  channel: string;
  action: string;
  successCriterion: string;
  plannedStart: string;
  plannedEnd: string;
}

export interface LaunchExperimentConclusion {
  result: Exclude<LaunchExperimentResult, "pending">;
  exposureCount: number;
  responseCount: number;
  activationCount: number;
  repeatCount: number;
  observation: string;
  outcomeMetricId?: string;
  metricValue?: number;
  metricSource?: string;
  metricNote?: string;
}

export interface LaunchReadiness {
  loopComplete: boolean;
  planComplete: boolean;
  backlogCount: number;
  runningCount: number;
  concludedCount: number;
  supportedCommercialSignals: number;
}

export type CommercializationVerdict = "not-ready" | "conditions-forming" | "offer-test-ready";

const trimLoop = (input: BusinessLoopInput): BusinessLoopInput => ({
  targetUser: input.targetUser.trim(),
  trigger: input.trigger.trim(),
  coreAction: input.coreAction.trim(),
  valueMoment: input.valueMoment.trim(),
  repeatSignal: input.repeatSignal.trim(),
  biggestRisk: input.biggestRisk.trim(),
});

export function saveBusinessLoop(project: MainProject, input: BusinessLoopInput): BusinessLoopCanvas {
  const next = trimLoop(input);
  if (
    next.targetUser.length < 2 ||
    next.trigger.length < 4 ||
    next.coreAction.length < 4 ||
    next.valueMoment.length < 6 ||
    next.repeatSignal.length < 4 ||
    next.biggestRisk.length < 4
  ) {
    throw new Error("业务闭环需要具体用户、触发、核心动作、价值时刻、重复信号和最大风险");
  }
  const updatedAt = new Date().toISOString();
  project.businessLoop = { ...next, updatedAt };
  recordActivity(project, {
    type: "experiment",
    label: "校准业务闭环画布",
    detail: `${next.targetUser} · ${next.coreAction} → ${next.valueMoment}`,
    gateId: "release",
    taskId: "release-story",
    createdAt: updatedAt,
  });
  return project.businessLoop;
}

export function saveLaunchPlan(project: MainProject, input: LaunchPlanInput): LaunchPlan {
  const weeks = input.weeks
    .filter((item) => item.week >= 1 && item.week <= 4)
    .sort((a, b) => a.week - b.week)
    .map((item) => ({
      week: item.week,
      objective: item.objective.trim(),
      actions: item.actions.trim(),
      successSignal: item.successSignal.trim(),
    }));
  if (
    input.goal.trim().length < 6 ||
    input.audienceSource.trim().length < 4 ||
    input.channelRationale.trim().length < 6 ||
    input.constraints.trim().length < 4 ||
    weeks.length !== 4 ||
    weeks.some((item) => item.objective.length < 4 || item.actions.length < 6 || item.successSignal.length < 4)
  ) {
    throw new Error("30 天计划需要总目标、用户来源、渠道依据、约束，以及四周的目标、动作和成功信号");
  }
  const updatedAt = new Date().toISOString();
  project.launchPlan = {
    goal: input.goal.trim(),
    audienceSource: input.audienceSource.trim(),
    channelRationale: input.channelRationale.trim(),
    constraints: input.constraints.trim(),
    weeks,
    updatedAt,
  };
  recordActivity(project, {
    type: "experiment",
    label: "锁定 30 天冷启动计划",
    detail: `${project.launchPlan.goal} · 4 周行动`,
    gateId: "release",
    taskId: "release-story",
    createdAt: updatedAt,
  });
  return project.launchPlan;
}

function assertExperimentInput(input: LaunchExperimentInput): void {
  if (
    input.title.trim().length < 2 ||
    input.hypothesis.trim().length < 10 ||
    input.audience.trim().length < 2 ||
    input.channel.trim().length < 2 ||
    input.action.trim().length < 6 ||
    input.successCriterion.trim().length < 6 ||
    !input.plannedStart ||
    !input.plannedEnd
  ) {
    throw new Error("实验需要名称、可证伪假设、受众、渠道、动作、成功标准和计划日期");
  }
  if (input.plannedEnd < input.plannedStart) throw new Error("实验结束日期不能早于开始日期");
}

export function createLaunchExperiment(project: MainProject, input: LaunchExperimentInput): LaunchExperiment {
  assertExperimentInput(input);
  const now = new Date().toISOString();
  const experiment: LaunchExperiment = {
    id: crypto.randomUUID(),
    title: input.title.trim(),
    hypothesis: input.hypothesis.trim(),
    audience: input.audience.trim(),
    channel: input.channel.trim(),
    action: input.action.trim(),
    successCriterion: input.successCriterion.trim(),
    plannedStart: input.plannedStart,
    plannedEnd: input.plannedEnd,
    status: "backlog",
    result: "pending",
    exposureCount: 0,
    responseCount: 0,
    activationCount: 0,
    repeatCount: 0,
    observation: "",
    evidenceId: "",
    decisionId: "",
    outcomeMetricId: "",
    outcomeMeasurementId: "",
    createdAt: now,
    updatedAt: now,
  };
  project.launchExperiments.unshift(experiment);
  recordActivity(project, {
    type: "experiment",
    label: `加入实验积压池：${experiment.title}`,
    detail: `${experiment.channel} · ${experiment.successCriterion}`,
    gateId: "release",
    taskId: "release-story",
    createdAt: now,
  });
  return experiment;
}

export function startLaunchExperiment(project: MainProject, experimentId: string): LaunchExperiment {
  if (project.launchExperiments.some((item) => item.status === "running")) {
    throw new Error("同一时间只运行一个冷启动实验，先结束当前实验");
  }
  const experiment = project.launchExperiments.find((item) => item.id === experimentId);
  if (!experiment || experiment.status !== "backlog") throw new Error("只有积压池中的实验可以开始");
  experiment.status = "running";
  experiment.updatedAt = new Date().toISOString();
  recordActivity(project, {
    type: "experiment",
    label: `开始冷启动实验：${experiment.title}`,
    detail: `${experiment.audience} · ${experiment.channel}`,
    gateId: "release",
    taskId: "release-story",
    createdAt: experiment.updatedAt,
  });
  return experiment;
}

function assertCounts(input: LaunchExperimentConclusion): void {
  const counts = [input.exposureCount, input.responseCount, input.activationCount, input.repeatCount];
  if (counts.some((value) => !Number.isFinite(value) || value < 0 || !Number.isInteger(value))) {
    throw new Error("实验漏斗数量必须是非负整数");
  }
  if (
    input.responseCount > input.exposureCount ||
    input.activationCount > input.responseCount ||
    input.repeatCount > input.activationCount
  ) {
    throw new Error("实验漏斗应满足触达 ≥ 响应 ≥ 激活 ≥ 重复使用");
  }
}

export function concludeLaunchExperiment(
  project: MainProject,
  experimentId: string,
  input: LaunchExperimentConclusion,
): LaunchExperiment {
  const experiment = project.launchExperiments.find((item) => item.id === experimentId);
  if (!experiment || experiment.status !== "running") throw new Error("只有运行中的实验可以形成结论");
  assertCounts(input);
  if (input.observation.trim().length < 15) throw new Error("实验结论至少需要 15 字事实观察");

  const metricId = input.outcomeMetricId?.trim() ?? "";
  if (metricId) {
    const metric = project.outcomeMetrics.find((item) => item.id === metricId);
    if (!metric) throw new Error("结果指标不存在");
    if (!Number.isFinite(input.metricValue)) throw new Error("同步结果指标时需要填写有限数值");
    const baseline = metric.measurements.find((item) => item.id === metric.baselineMeasurementId);
    if (!baseline) throw new Error("结果指标缺少基线");
    if (getLocalDateInputValue() < baseline.date) throw new Error("结果检查点日期不能早于基线日期");
  }

  const now = new Date().toISOString();
  const evidence = addEvidence(project, {
    title: `冷启动实验 · ${experiment.title}`,
    type: "test",
    url: "",
    note: [
      `假设：${experiment.hypothesis}`,
      `实际动作：${experiment.action}`,
      `漏斗：触达 ${input.exposureCount} → 响应 ${input.responseCount} → 激活 ${input.activationCount} → 重复使用 ${input.repeatCount}。`,
      `事实观察：${input.observation.trim()}`,
      `实验判断：${input.result === "continue" ? "继续" : input.result === "adjust" ? "调整" : "停止"}。`,
    ].join("\n"),
    source: `${experiment.channel} · ${getLocalDateInputValue()}`,
    linkedGateId: "release",
    linkedTaskId: "release-story",
    tags: ["冷启动", "运营实验", experiment.channel, input.result],
    stance: input.result === "continue" ? "support" : input.result === "stop" ? "contradict" : "neutral",
    strength: input.exposureCount >= 3 ? "strong" : "medium",
    createdAt: now,
  });
  const decision = addDecision(project, {
    gateId: "release",
    taskId: "release-story",
    question: `完成“${experiment.title}”后，下一步继续、调整还是停止？`,
    options: "继续 / 调整 / 停止",
    choice: input.result === "continue" ? "继续" : input.result === "adjust" ? "调整" : "停止",
    rationale: `${input.observation.trim()}；漏斗为 ${input.exposureCount}/${input.responseCount}/${input.activationCount}/${input.repeatCount}。`,
    evidenceIds: [evidence.id],
    outcome: input.result === "stop" ? "停止该路径并保留反向证据" : "进入下一轮冷启动验证",
    status: "active",
    createdAt: now,
  });

  let outcomeMeasurementId = "";
  if (metricId) {
    const measurement = addOutcomeCheckpoint(project, metricId, {
      date: getLocalDateInputValue(),
      value: input.metricValue!,
      sampleSize: Math.max(1, input.exposureCount),
      source: input.metricSource?.trim() || `冷启动实验：${experiment.title}`,
      note: input.metricNote?.trim() || `${input.observation.trim()}；实验漏斗口径与该指标保持一致。`,
    });
    outcomeMeasurementId = measurement.id;
  }

  Object.assign(experiment, {
    status: "concluded" as const,
    result: input.result,
    exposureCount: input.exposureCount,
    responseCount: input.responseCount,
    activationCount: input.activationCount,
    repeatCount: input.repeatCount,
    observation: input.observation.trim(),
    evidenceId: evidence.id,
    decisionId: decision.id,
    outcomeMetricId: metricId,
    outcomeMeasurementId,
    updatedAt: now,
  });
  project.published = false;
  recordActivity(project, {
    type: "experiment",
    label: `形成实验结论：${experiment.title}`,
    detail: `${decision.choice} · 触达 ${input.exposureCount} / 激活 ${input.activationCount}`,
    gateId: "release",
    taskId: "release-story",
    createdAt: now,
  });
  return experiment;
}

export function removeBacklogExperiment(project: MainProject, experimentId: string): void {
  const experiment = project.launchExperiments.find((item) => item.id === experimentId);
  if (!experiment || experiment.status !== "backlog") throw new Error("只能移除尚未开始的实验");
  project.launchExperiments = project.launchExperiments.filter((item) => item.id !== experimentId);
}

export function saveCommercializationGate(
  project: MainProject,
  signals: CommercialSignal[],
  nextTest: string,
): CommercializationGate {
  const expected = new Set(["repeat-use", "willingness-to-pay", "cost-to-serve", "repeatable-delivery"]);
  if (signals.length !== 4 || signals.some((signal) => !expected.has(signal.id))) {
    throw new Error("商业化条件门需要四类完整信号");
  }
  const evidenceById = new Map(project.evidence.map((item) => [item.id, item]));
  const normalized = signals.map((signal) => {
    const evidenceIds = [...new Set(signal.evidenceIds)].filter((id) => evidenceById.has(id));
    if (signal.status !== "untested" && (signal.claim.trim().length < 10 || !evidenceIds.length)) {
      throw new Error("已判断的商业化信号需要至少 10 字结论和一条证据");
    }
    if (
      signal.status === "supported" &&
      !evidenceIds.some((id) => evidenceById.get(id)?.strength === "strong")
    ) {
      throw new Error("标记为已支持的商业化信号至少需要一条强证据");
    }
    return {
      id: signal.id,
      status: signal.status,
      claim: signal.claim.trim(),
      evidenceIds,
    };
  });
  if (nextTest.trim().length < 6) throw new Error("请写清商业化前的下一项验证");
  const updatedAt = new Date().toISOString();
  project.commercializationGate = { signals: normalized, nextTest: nextTest.trim(), updatedAt };
  const verdict = getCommercializationVerdict(project.commercializationGate);
  recordActivity(project, {
    type: "experiment",
    label: "更新商业化条件门",
    detail: `${verdict === "offer-test-ready" ? "可测试报价" : verdict === "conditions-forming" ? "条件形成中" : "尚不具备条件"} · 下一项：${nextTest.trim()}`,
    gateId: "release",
    taskId: "release-story",
    createdAt: updatedAt,
  });
  return project.commercializationGate;
}

export function getCommercializationVerdict(gate: CommercializationGate): CommercializationVerdict {
  const supported = gate.signals.filter((signal) => signal.status === "supported").length;
  const assessed = gate.signals.filter((signal) => signal.status !== "untested").length;
  if (supported === 4) return "offer-test-ready";
  if (supported >= 2 && assessed === 4) return "conditions-forming";
  return "not-ready";
}

export function getLaunchReadiness(project: MainProject): LaunchReadiness {
  const loop = project.businessLoop;
  const loopComplete = [
    loop.targetUser,
    loop.trigger,
    loop.coreAction,
    loop.valueMoment,
    loop.repeatSignal,
    loop.biggestRisk,
  ].every((value) => value.trim().length >= 4);
  const plan = project.launchPlan;
  const planComplete =
    plan.goal.trim().length >= 6 &&
    plan.audienceSource.trim().length >= 4 &&
    plan.channelRationale.trim().length >= 6 &&
    plan.weeks.length === 4 &&
    plan.weeks.every((week) => week.objective.trim() && week.actions.trim() && week.successSignal.trim());
  return {
    loopComplete,
    planComplete,
    backlogCount: project.launchExperiments.filter((item) => item.status === "backlog").length,
    runningCount: project.launchExperiments.filter((item) => item.status === "running").length,
    concludedCount: project.launchExperiments.filter((item) => item.status === "concluded").length,
    supportedCommercialSignals: project.commercializationGate.signals.filter((item) => item.status === "supported").length,
  };
}

export function buildLaunchReportMarkdown(project: MainProject): string {
  const verdict = getCommercializationVerdict(project.commercializationGate);
  const resultLabel = { continue: "继续", adjust: "调整", stop: "停止", pending: "待判断" } as const;
  const statusLabel = { untested: "待验证", insufficient: "证据不足", supported: "已有支持" } as const;
  return [
    `# ${project.title} · 冷启动实验报告`,
    "",
    "## 业务闭环",
    `- 目标用户：${project.businessLoop.targetUser || "待补充"}`,
    `- 触发场景：${project.businessLoop.trigger || "待补充"}`,
    `- 核心动作：${project.businessLoop.coreAction || "待补充"}`,
    `- 价值时刻：${project.businessLoop.valueMoment || "待补充"}`,
    `- 重复信号：${project.businessLoop.repeatSignal || "待补充"}`,
    `- 最大风险：${project.businessLoop.biggestRisk || "待补充"}`,
    "",
    "## 30 天计划",
    `目标：${project.launchPlan.goal || "待补充"}`,
    ...project.launchPlan.weeks.map((week) => (
      `- 第 ${week.week} 周：${week.objective || "待补充"}；动作：${week.actions || "待补充"}；信号：${week.successSignal || "待补充"}`
    )),
    "",
    "## 运营实验",
    ...(project.launchExperiments.length
      ? project.launchExperiments.map((experiment) => (
          `- ${experiment.title}｜${experiment.status === "concluded" ? resultLabel[experiment.result] : experiment.status === "running" ? "运行中" : "积压"}｜触达/响应/激活/重复使用 ${experiment.exposureCount}/${experiment.responseCount}/${experiment.activationCount}/${experiment.repeatCount}｜${experiment.observation || experiment.hypothesis}`
        ))
      : ["- 尚未建立实验"]),
    "",
    "## 商业化条件门",
    ...project.commercializationGate.signals.map((signal) => (
      `- ${signal.id}：${statusLabel[signal.status]}；${signal.claim || "尚无结论"}；证据 ${signal.evidenceIds.length} 条`
    )),
    `- 当前判断：${verdict === "offer-test-ready" ? "四项条件均有强证据，可进行小范围报价测试；不等同于已商业化" : verdict === "conditions-forming" ? "部分条件形成，继续补证据" : "尚不具备商业化条件"}`,
    `- 下一项验证：${project.commercializationGate.nextTest || "待补充"}`,
    "",
    "> 所有结论来自项目内证据与决策；没有证据的内容保持待验证。",
  ].join("\n");
}
