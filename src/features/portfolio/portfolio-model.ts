import {
  gateOrder,
  getCurrentTask,
  getTaskCompletion,
  type AppState,
  type EvidenceItem,
  type Gate,
  type MainProject,
} from "../../domain";
import { getIterationComparison, getValidationInsights } from "../validation/validation-model";
import { getOutcomeMetricSummary } from "../outcomes/outcome-model";
import { getCommercializationVerdict } from "../launch/launch-model";

export type PortfolioMode = "brief" | "full" | "retro" | "defense";

export interface CaseReadinessItem {
  label: string;
  ready: boolean;
  detail: string;
}

export interface CaseStudyView {
  title: string;
  intro: string;
  role: string;
  status: "draft" | "evidence-ready" | "verified";
  statusLabel: string;
  progress: ReturnType<typeof getTaskCompletion>;
  background: string;
  problem: string;
  constraints: string;
  deliveryScope: string;
  businessLoop: string;
  solution: string;
  build: string;
  validation: string;
  iteration: string;
  result: string;
  resultLabel: "已验证结果" | "目标结果 · 待验证";
  reflection: string;
  personalContribution: string;
  aiContribution: string;
  limitations: string;
  next30Days: string;
  commercializationPath: string;
  evidence: EvidenceItem[];
  decisions: MainProject["decisions"];
  versionCount: number;
  coachSummary: string;
}

function stageArtifact(gate: Gate): string {
  if (gate.submission.artifact.trim()) return gate.submission.artifact.trim();
  const taskArtifacts = gate.tasks
    .filter((task) => task.submission.artifact.trim())
    .map((task) => `【${task.title}】${task.submission.artifact.trim()}`);
  return taskArtifacts.join("\n\n") || "该阶段尚未形成可展示成果。";
}

function compactLines(lines: Array<string | undefined>): string {
  return lines.map((line) => line?.trim()).filter(Boolean).join("\n\n");
}

export function getCaseReadiness(state: AppState): { percent: number; items: CaseReadinessItem[] } {
  if (!state.project) return { percent: 0, items: [] };
  const project = state.project;
  const activeDecisions = project.decisions.filter((item) => item.status === "active");
  const strongEvidence = project.evidence.filter((item) => item.strength === "strong");
  const measuredMetrics = project.outcomeMetrics.filter(
    (metric) => getOutcomeMetricSummary(metric).validCheckpointCount > 0,
  );
  const items: CaseReadinessItem[] = [
    { label: "问题与目标", ready: Boolean(project.plan.targetUser && project.plan.targetOutcome), detail: "目标用户与可观察结果" },
    { label: "过程成果", ready: gateOrder.some((id) => project.gates[id].tasks.some((task) => task.submission.artifact.trim())), detail: "至少一项任务成果" },
    { label: "强证据", ready: strongEvidence.length > 0, detail: `${strongEvidence.length} 条强证据` },
    { label: "证据化决策", ready: activeDecisions.some((item) => item.evidenceIds.length > 0), detail: `${activeDecisions.length} 条当前决策` },
    { label: "行为验证", ready: project.validationSessions.filter((session) => !session.excluded).length >= 3, detail: `${project.validationSessions.filter((session) => !session.excluded).length} 场有效测试` },
    { label: "闭环迭代", ready: project.iterationCycles.some((cycle) => cycle.status === "concluded"), detail: `${project.iterationCycles.filter((cycle) => cycle.status === "concluded").length} 轮改版前后复测` },
    { label: "结果量化", ready: measuredMetrics.length > 0, detail: `${measuredMetrics.length} 项有基线和检查点的结果指标` },
    { label: "个人贡献", ready: project.caseStudy.personalContribution.trim().length >= 20, detail: "说明你具体承担了什么" },
    { label: "结果与限制", ready: Boolean(project.caseStudy.verifiedOutcome.trim() && project.caseStudy.limitations.trim()), detail: "区分结果、目标和限制" },
    { label: "四关完成", ready: gateOrder.every((id) => project.gates[id].status === "pass"), detail: "全部硬关卡通过" },
  ];
  return { percent: Math.round((items.filter((item) => item.ready).length / items.length) * 100), items };
}

export function markCaseReady(state: AppState): { ready: boolean; missing: string[] } {
  if (!state.project) return { ready: false, missing: ["个人主项目"] };
  const readiness = getCaseReadiness(state);
  const missing = readiness.items.filter((item) => !item.ready).map((item) => item.label);
  if (missing.length) {
    state.project.published = false;
    return { ready: false, missing };
  }
  state.project.published = true;
  return { ready: true, missing: [] };
}

export function buildCaseStudy(state: AppState): CaseStudyView | null {
  if (!state.project) return null;
  const project = state.project;
  const progress = getTaskCompletion(project);
  const activeDecisions = project.decisions.filter((item) => item.status === "active");
  const strongSupporting = project.evidence.filter((item) => item.strength === "strong" && item.stance === "support");
  const contradictions = project.evidence.filter((item) => item.stance === "contradict");
  const versionCount = gateOrder.reduce(
    (total, id) =>
      total +
      project.gates[id].submission.versions.length +
      project.gates[id].tasks.reduce((sum, task) => sum + task.submission.versions.length, 0),
    0,
  );
  const allPassed = gateOrder.every((id) => project.gates[id].status === "pass");
  const measuredOutcomes = project.outcomeMetrics
    .map((metric) => ({ metric, summary: getOutcomeMetricSummary(metric) }))
    .filter(({ summary }) => summary.validCheckpointCount > 0);
  const hasVerifiedOutcome =
    allPassed &&
    project.caseStudy.verifiedOutcome.trim().length > 0 &&
    measuredOutcomes.length > 0;
  const current = getCurrentTask(project);
  const openIssues = state.tuningIssues.filter((item) => !item.resolved);
  const validationInsights = getValidationInsights(project);
  const concludedCycles = project.iterationCycles.filter((cycle) => cycle.status === "concluded");
  const adoptedCoach = state.coachLogs.filter((item) => item.adopted);
  const rejectedCoach = state.coachLogs.filter((item) => item.helpful === false);
  const concludedLaunchExperiments = project.launchExperiments.filter((item) => item.status === "concluded");
  const launchExperimentStory = concludedLaunchExperiments
    .map((experiment) => (
      `- ${experiment.title}：${experiment.result === "continue" ? "继续" : experiment.result === "adjust" ? "调整" : "停止"}；触达/响应/激活/重复使用 ${experiment.exposureCount}/${experiment.responseCount}/${experiment.activationCount}/${experiment.repeatCount}；${experiment.observation}`
    ))
    .join("\n");
  const commercializationVerdict = getCommercializationVerdict(project.commercializationGate);
  const commercializationStory = compactLines([
    `当前条件：${commercializationVerdict === "offer-test-ready" ? "四项条件已有强证据，可进行小范围报价测试；不等同于已商业化" : commercializationVerdict === "conditions-forming" ? "部分条件形成，仍需补证据" : "尚不具备商业化条件"}。`,
    ...project.commercializationGate.signals.map((signal) => {
      const label = {
        "repeat-use": "重复使用",
        "willingness-to-pay": "付费意愿",
        "cost-to-serve": "服务成本",
        "repeatable-delivery": "可重复交付",
      }[signal.id];
      return `${label}：${signal.status === "supported" ? "已有支持" : signal.status === "insufficient" ? "证据不足" : "待验证"}${signal.claim ? `；${signal.claim}` : ""}`;
    }),
    project.commercializationGate.nextTest ? `下一项验证：${project.commercializationGate.nextTest}` : undefined,
  ]);

  const validationEvidence = project.evidence
    .filter((item) => item.linkedGateId === "release" || item.type === "test" || item.type === "interview")
    .slice(0, 6)
    .map((item) => `- ${item.title}（${item.strength === "strong" ? "强" : item.strength === "medium" ? "中" : "弱"}证据，${item.stance === "support" ? "支持" : item.stance === "contradict" ? "反驳" : "中性"}）`)
    .join("\n");
  const decisionStory = activeDecisions
    .slice(0, 6)
    .map((item) => `- ${item.question} → ${item.choice}${item.outcome ? `；结果：${item.outcome}` : ""}`)
    .join("\n");
  const reviewStory = project.weeklyReviews
    .slice(0, 4)
    .map((item) => `- 第 ${item.week} 周：${item.accomplished}；下一步：${item.nextFocus}`)
    .join("\n");
  const iterationStory = concludedCycles
    .map((cycle) => {
      const comparison = getIterationComparison(project, cycle);
      return `- ${cycle.title}：${cycle.changeSummary}；独立完成率 ${comparison.baselineCompletionRate}% → ${comparison.followupCompletionRate}%（${comparison.delta >= 0 ? "+" : ""}${comparison.delta}pp）；${cycle.reflection}`;
    })
    .join("\n");
  const outcomeStory = measuredOutcomes
    .map(({ metric, summary }) =>
      `- ${metric.name}：${summary.baseline.value}${metric.unit} → ${summary.latest.value}${metric.unit}（${summary.change >= 0 ? "+" : ""}${summary.change}${metric.unit}），目标 ${metric.targetValue}${metric.unit}，n=${summary.latest.sampleSize}，来源：${summary.latest.source}`,
    )
    .join("\n");
  const deliveryScope = gateOrder
    .map((gateId) => {
      const gate = project.gates[gateId];
      const completed = gate.tasks.filter((task) => task.status === "done").length;
      const taskTitles = gate.tasks.map((task) => task.title).join("、");
      return `- ${gate.title}（${completed}/${gate.tasks.length}）：${taskTitles}`;
    })
    .join("\n");
  const businessLoop = compactLines([
    `目标用户：${project.businessLoop.targetUser || project.plan.targetUser || "待补充"}。`,
    `触发时刻：${project.businessLoop.trigger || project.summary || "待补充项目问题"}`,
    `核心动作：${project.businessLoop.coreAction || project.validationPlan.task || "目标用户独立完成核心任务"}。`,
    `价值时刻：${project.businessLoop.valueMoment || project.plan.targetOutcome || "待补充"}。`,
    `重复信号：${project.businessLoop.repeatSignal || project.plan.successSignal || "待验证"}。`,
    validationInsights.validCount
      ? `验证反馈：已记录 ${validationInsights.validCount} 场有效行为测试，以 ${validationInsights.completionRate}% 独立完成率和重复阻碍决定下一轮。`
      : `验证反馈：以“${project.plan.successSignal || "目标用户独立完成核心任务"}”作为成功信号，记录行为而非满意度。`,
    concludedCycles.length
      ? `迭代回路：已有 ${concludedCycles.length} 轮“基线 → 实质改动 → 复测 → 结论”，结果继续回写证据和决策。`
      : "迭代回路：测试证据触发决策，锁定基线和实质改动后复测；未形成复测结论前不宣称闭环有效。",
    measuredOutcomes.length
      ? `交付之后：用 ${measuredOutcomes.map(({ metric }) => metric.name).join("、")} 继续追踪用户结果。`
      : "交付之后：建立带来源的结果指标，再判断产品是否真正改变用户结果。",
    launchExperimentStory
      ? `冷启动实验：\n${launchExperimentStory}`
      : "冷启动实验：尚未形成继续、调整或停止结论。",
  ]);

  return {
    title: project.title,
    intro: project.portfolioIntro.trim() || project.summary,
    role: project.caseStudy.role || "独立产品构建者",
    status: hasVerifiedOutcome ? "verified" : strongSupporting.length && activeDecisions.length ? "evidence-ready" : "draft",
    statusLabel: hasVerifiedOutcome ? "已有验证结果" : strongSupporting.length && activeDecisions.length ? "证据持续积累" : "案例草稿",
    progress,
    background: compactLines([
      project.summary,
      `目标用户：${project.plan.targetUser || "待补充"}`,
      `希望改变的结果：${project.plan.targetOutcome || "待补充"}`,
    ]),
    problem: stageArtifact(project.gates.topic),
    constraints: compactLines([
      `时间与投入：${project.plan.durationWeeks} 周，每周约 ${project.plan.weeklyHours} 小时。`,
      project.plan.constraints ? `已知约束：${project.plan.constraints}` : undefined,
      project.plan.nonGoals ? `本轮不做：${project.plan.nonGoals}` : undefined,
    ]),
    deliveryScope,
    businessLoop,
    solution: stageArtifact(project.gates.solution),
    build: stageArtifact(project.gates.demo),
    validation: compactLines([
      stageArtifact(project.gates.release),
      project.validationPlan.task ? `测试任务：${project.validationPlan.task}` : undefined,
      validationInsights.validCount
        ? `结构化行为测试：${validationInsights.validCount} 场有效记录；${validationInsights.success} 场独立完成、${validationInsights.partial} 场部分完成、${validationInsights.blocked} 场未完成，独立完成率 ${validationInsights.completionRate}%。`
        : undefined,
      validationInsights.repeatedBlockers.length
        ? `重复阻碍：${validationInsights.repeatedBlockers.map((item) => `${item.label}（${item.count} 次）`).join("；")}`
        : undefined,
      validationEvidence ? `验证资产：\n${validationEvidence}` : "尚未形成访谈或测试证据。",
      launchExperimentStory ? `发布后运营实验：\n${launchExperimentStory}` : undefined,
    ]),
    iteration: compactLines([
      iterationStory ? `改版前后复测：\n${iterationStory}` : "尚未完成改版前后复测。",
      decisionStory ? `关键取舍：\n${decisionStory}` : "尚未记录有效决策。",
      `已保存 ${versionCount} 个成果版本，${project.gates.topic.checkHistory.length + project.gates.solution.checkHistory.length + project.gates.demo.checkHistory.length + project.gates.release.checkHistory.length} 次关卡检查。`,
    ]),
    result: compactLines([
      project.caseStudy.verifiedOutcome.trim() || project.plan.targetOutcome || "结果仍待真实验证。",
      outcomeStory ? `结果指标：\n${outcomeStory}` : undefined,
    ]),
    resultLabel: hasVerifiedOutcome ? "已验证结果" : "目标结果 · 待验证",
    reflection: compactLines([
      reviewStory || gateOrder.map((id) => project.gates[id].submission.reflection).filter(Boolean).join("\n\n"),
      `当前路线：${current.gate.title} / ${current.task.title}。`,
    ]),
    personalContribution:
      project.caseStudy.personalContribution.trim() ||
      "独立负责问题定义、范围取舍、体验方案、Demo 交付、用户验证和案例表达；具体贡献仍待补充证据。",
    aiContribution: compactLines([
      `共保存 ${state.coachLogs.length} 条 AI 陪练记录，其中 ${adoptedCoach.length} 条采纳、${rejectedCoach.length} 条明确标记无帮助。`,
      gateOrder
        .map((id) => project.gates[id].submission.aiContribution)
        .filter(Boolean)
        .join("\n"),
      "AI 用于追问、示例、材料检查和行动拆解；事实核验、用户接触、范围判断和最终验收由作者负责。",
    ]),
    limitations: compactLines([
      project.caseStudy.limitations.trim() || (!allPassed ? `项目仍有 ${4 - gateOrder.filter((id) => project.gates[id].status === "pass").length} 个硬关卡未通过。` : undefined),
      contradictions.length ? `存在 ${contradictions.length} 条反向证据，结论仍需继续验证。` : undefined,
      !project.caseStudy.verifiedOutcome.trim() ? "当前结果描述主要是目标，不应表述为已实现业务效果。" : undefined,
      !measuredOutcomes.length ? "尚无同时包含基线和结果检查点的量化指标，结果仍需补充可定位测量。" : undefined,
      !concludedLaunchExperiments.length ? "发布后的冷启动路径尚未形成运营实验结论。" : undefined,
    ]),
    next30Days:
      project.caseStudy.next30Days.trim() ||
      (
        project.launchPlan.weeks.every((week) => week.objective.trim() && week.actions.trim())
          ? project.launchPlan.weeks
              .map((week) => `第 ${week.week} 周：${week.objective}；${week.actions}；成功信号：${week.successSignal}`)
              .join("\n\n")
          : compactLines([
              `第 1 周：完成 ${current.task.title}，处理 ${openIssues.length} 条待解决调优问题。`,
              "第 2 周：补齐至少两条独立强证据，并复查当前关键决策。",
              "第 3 周：让目标用户完成一次不经讲解的核心任务，记录行为而非满意度。",
              "第 4 周：完成一次证据触发的实质迭代，更新结果、限制和作品集。",
            ])
      ),
    commercializationPath:
      project.caseStudy.commercializationPath.trim() ||
      commercializationStory ||
      `当前不进入商业化建设。只有连续多轮验证达到“${project.plan.successSignal || "目标用户独立完成核心任务"}”，才先邀请 3–5 名同类用户试用；确认重复使用与付费意愿后，再评估服务化交付、订阅或团队方案。`,
    evidence: project.evidence,
    decisions: project.decisions,
    versionCount,
    coachSummary: `${state.coachLogs.length} 条记录 · ${adoptedCoach.length} 条采纳 · ${rejectedCoach.length} 条拒绝`,
  };
}

function evidenceMarkdown(evidence: EvidenceItem[]): string {
  return evidence.length
    ? evidence
        .map((item) => `- **${item.title}**｜${item.strength === "strong" ? "强" : item.strength === "medium" ? "中" : "弱"}证据｜${item.stance === "support" ? "支持" : item.stance === "contradict" ? "反驳" : "中性"}｜${item.note}${item.url ? `｜${item.url}` : ""}`)
        .join("\n")
    : "- 尚未记录结构化证据";
}

export function buildPortfolioMarkdown(state: AppState, mode: PortfolioMode): string {
  const view = buildCaseStudy(state);
  if (!view) return "";
  const boundary = `> 结果状态：${view.resultLabel}。本案例明确区分事实、推断与目标；AI 不承担事实核验和最终决策。`;

  if (mode === "brief") {
    return `# ${view.title}｜3 分钟项目速览

${view.intro}

${boundary}

## 一句话问题

${view.background}

## 最重要的产品判断

${view.decisions.filter((item) => item.status === "active").slice(0, 3).map((item) => `- ${item.question} → ${item.choice}`).join("\n") || "- 待补充"}

## 结果

${view.result}

## 我的贡献

${view.personalContribution}

## 已知限制

${view.limitations}`;
  }

  if (mode === "retro") {
    return `# ${view.title}｜项目复盘

${boundary}

## 做对了什么

${view.reflection}

## 判断如何变化

${view.iteration}

## AI 协作复盘

${view.aiContribution}

## 仍未解决

${view.limitations}

## 未来 30 天

${view.next30Days}

## 商业化机会（条件式假设）

${view.commercializationPath}`;
  }

  if (mode === "defense") {
    return `# ${view.title}｜项目答辩提纲

${view.intro}

${boundary}

## 01 一分钟项目主张

${view.background}

**当前结果状态：** ${view.result}

## 02 用户产品如何形成业务闭环

${view.businessLoop}

## 03 功能范围与交付深度

${view.deliveryScope}

### 本轮约束与非目标

${view.constraints}

## 04 哪些判断被证据改变

${view.iteration}

## 05 如何验证功能不是“做出来就算完成”

${view.validation}

### 结果与测量

${view.result}

## 06 我完成了哪些全链路工作

${view.personalContribution}

### AI 如何参与、我如何验收

${view.aiContribution}

## 07 下一轮迭代与运营计划

${view.next30Days}

## 08 如果有机会，如何推进商业化

${view.commercializationPath}

## 09 当前不能宣称什么

${view.limitations}

## 10 可回查证据

${evidenceMarkdown(view.evidence)}`;
  }

  return `# ${view.title}

${view.intro}

${boundary}

## 01 背景与目标

${view.background}

## 02 问题证据

${view.problem}

${evidenceMarkdown(view.evidence)}

## 03 约束与范围

${view.constraints}

## 04 方案与核心流程

${view.solution}

## 05 构建与交付

${view.build}

## 06 验证

${view.validation}

## 07 迭代与决策

${view.iteration}

## 08 结果

**${view.resultLabel}：** ${view.result}

## 09 个人与 AI 贡献

### 个人贡献

${view.personalContribution}

### AI 贡献与人工验收

${view.aiContribution}

## 10 反思、限制与下一步

${view.reflection}

### 已知限制

${view.limitations}

### 未来 30 天

${view.next30Days}

### 商业化机会（条件式假设）

${view.commercializationPath}`;
}
