import {
  gateOrder,
  type AppState,
  type FullstackDomainId,
  type ViewId,
} from "../../domain";

export type FullstackDomainLevel = "unproven" | "forming" | "d1" | "d2-signal" | "conflicted";
export type FullstackSpineId = "outcome" | "evidence" | "ai" | "risk" | "collaboration" | "transfer";
export type FullstackStageId = "L0" | "L1" | "L2" | "L3";

export interface FullstackDomainProfile {
  id: FullstackDomainId;
  label: string;
  level: FullstackDomainLevel;
  levelLabel: string;
  baseline: number;
  isAnchor: boolean;
  evidence: string[];
  gap: string;
}

export interface FullstackSpineProfile {
  id: FullstackSpineId;
  label: string;
  status: "unproven" | "forming" | "supported";
  detail: string;
}

export interface FullstackStage {
  id: FullstackStageId;
  title: string;
  status: "forming" | "supported" | "future";
}

export interface GrowthAction {
  id: string;
  domain: string;
  title: string;
  detail: string;
  view: ViewId;
}

export interface FullstackCapability {
  stage: FullstackStage;
  nextStage: FullstackStage;
  stageEvidence: string[];
  stageGaps: string[];
  domains: FullstackDomainProfile[];
  spines: FullstackSpineProfile[];
  anchorLabel: string;
  growthPlan: GrowthAction[];
}

const domainDefinitions: Array<Pick<FullstackDomainProfile, "id" | "label">> = [
  { id: "product", label: "产品判断" },
  { id: "design", label: "体验设计" },
  { id: "build", label: "构建开发" },
  { id: "quality", label: "质量验证" },
  { id: "operate", label: "发布运营" },
];

const spineDefinitions: Array<Pick<FullstackSpineProfile, "id" | "label">> = [
  { id: "outcome", label: "结果责任与系统思维" },
  { id: "evidence", label: "证据化决策" },
  { id: "ai", label: "AI 协作" },
  { id: "risk", label: "风险与伦理" },
  { id: "collaboration", label: "沟通与专业协作" },
  { id: "transfer", label: "学习与迁移" },
];

const stageDefinitions: Record<FullstackStageId, Omit<FullstackStage, "status">> = {
  L0: { id: "L0", title: "AI 工具使用者" },
  L1: { id: "L1", title: "闭环执行者" },
  L2: { id: "L2", title: "独立责任人" },
  L3: { id: "L3", title: "系统引领者" },
};

const domainViews: Record<FullstackDomainId, ViewId> = {
  product: "project",
  design: "project",
  build: "project",
  quality: "evidence",
  operate: "launch",
};

function getBaseline(state: AppState, domain: FullstackDomainId): number {
  const domainBaseline = state.profile?.diagnosis.domainBaselines?.[domain];
  if (typeof domainBaseline === "number") return domainBaseline;
  const scores = state.profile?.diagnosis.scores;
  if (!scores) return 0;
  const value = {
    product: Math.min(scores["问题发现"], scores["产品方案"]),
    design: scores["体验设计"],
    build: scores["Demo 开发"],
    quality: Math.min(scores["Demo 开发"], scores["用户验证"]),
    operate: Math.min(scores["用户验证"], scores["成果表达"]),
  }[domain];
  return Math.max(0, Math.min(3, value));
}

function getDomainLevel(
  state: AppState,
  domain: FullstackDomainId,
): Pick<FullstackDomainProfile, "level" | "levelLabel" | "evidence" | "gap"> {
  const project = state.project;
  if (!project) {
    return {
      level: "unproven",
      levelLabel: "等待项目证据",
      evidence: [],
      gap: "尚未形成可回查的项目证据",
    };
  }

  const relevantGateIds = {
    product: ["topic", "solution"],
    design: ["solution", "demo"],
    build: ["demo"],
    quality: ["demo", "release"],
    operate: ["release"],
  }[domain] as Array<(typeof gateOrder)[number]>;
  const relevantEvidence = project.evidence.filter((item) => relevantGateIds.includes(item.linkedGateId));
  const supportingStrong = relevantEvidence.filter((item) => item.strength === "strong" && item.stance === "support");
  const contradictingStrong = relevantEvidence.filter((item) => item.strength === "strong" && item.stance === "contradict");
  const activeDecisions = project.decisions.filter(
    (item) => item.status === "active" && relevantGateIds.includes(item.gateId),
  );
  const passed = relevantGateIds.filter((gateId) => project.gates[gateId].status === "pass");
  const versions = relevantGateIds.reduce(
    (total, gateId) =>
      total +
      project.gates[gateId].submission.versions.length +
      project.gates[gateId].tasks.reduce((sum, task) => sum + task.submission.versions.length, 0),
    0,
  );
  const validSessions = project.validationSessions.filter((session) => !session.excluded && session.consentConfirmed);
  const concludedExperiment = project.launchExperiments.find((experiment) => experiment.status === "concluded");
  const hasOutcomeCheckpoint = project.outcomeMetrics.some(
    (metric) => metric.measurements.some((measurement) => measurement.kind === "checkpoint" && !measurement.excluded),
  );
  const hasActivity =
    relevantGateIds.some((gateId) => project.gates[gateId].tasks.some((task) => task.status !== "todo")) ||
    relevantEvidence.length > 0 ||
    activeDecisions.length > 0;

  if (contradictingStrong.length > 0 && contradictingStrong.length >= supportingStrong.length) {
    return {
      level: "conflicted",
      levelLabel: "存在未解释的强反向证据",
      evidence: contradictingStrong.slice(0, 3).map((item) => item.title),
      gap: "先解释反向证据并重新判断，不能用支持材料覆盖冲突",
    };
  }

  const d1Supported = {
    product: passed.includes("topic") && passed.includes("solution"),
    design: passed.includes("solution") && passed.includes("demo"),
    build: passed.includes("demo"),
    quality: passed.includes("release") && validSessions.length > 0,
    operate: Boolean(concludedExperiment),
  }[domain];
  const d2Signal = {
    product:
      passed.includes("topic") &&
      passed.includes("solution") &&
      ["topic", "solution"].every((gateId) =>
        supportingStrong.some((item) => item.linkedGateId === gateId) &&
        activeDecisions.some((item) => item.gateId === gateId)),
    design:
      passed.includes("solution") &&
      passed.includes("demo") &&
      versions >= 2 &&
      validSessions.length > 0,
    build:
      passed.includes("demo") &&
      versions > 0 &&
      activeDecisions.some((item) => item.gateId === "demo"),
    quality:
      passed.includes("release") &&
      project.iterationCycles.some((cycle) => cycle.status === "concluded") &&
      validSessions.length >= 2,
    operate:
      Boolean(
        concludedExperiment &&
        concludedExperiment.evidenceId &&
        concludedExperiment.decisionId &&
        (concludedExperiment.repeatCount > 0 || hasOutcomeCheckpoint),
      ),
  }[domain];

  const evidence = [
    ...passed.map((gateId) => `${project.gates[gateId].title}已通过`),
    ...supportingStrong.slice(0, 2).map((item) => item.title),
    ...(domain === "quality" && validSessions.length ? [`${validSessions.length} 场有效行为测试`] : []),
    ...(domain === "operate" && concludedExperiment ? [`已结论实验：${concludedExperiment.title}`] : []),
  ].slice(0, 4);

  if (d2Signal) {
    return {
      level: "d2-signal",
      levelLabel: "出现 D2 独立判断信号",
      evidence,
      gap: "单个项目不能正式证明 D2，需要在第二场景复现关键判断",
    };
  }
  if (d1Supported) {
    return {
      level: "d1",
      levelLabel: "D1 协作线有证据",
      evidence,
      gap: {
        product: "补充冲突证据下的范围或价值取舍",
        design: "补充复杂状态、用户行为与实现成本之间的取舍",
        build: "补充一次可恢复变更和非功能约束判断",
        quality: "完成一次改版复测或故障回归闭环",
        operate: "用实验结果和结果指标形成一次运营取舍",
      }[domain],
    };
  }
  return {
    level: hasActivity ? "forming" : "unproven",
    levelLabel: hasActivity ? "证据正在形成" : "等待项目证据",
    evidence,
    gap: {
      product: "通过选题关和方案关，证明问题、价值与范围判断",
      design: "通过方案关和 Demo 关，证明体验可以被用户理解和完成",
      build: "通过 Demo 关，证明核心流程可运行、可继续和可验收",
      quality: "完成发布关与至少一场有效行为测试",
      operate: "完成一个有结论的冷启动实验",
    }[domain],
  };
}

function getSpines(state: AppState): FullstackSpineProfile[] {
  const project = state.project;
  const support = (id: FullstackSpineId, evidence: string[], gap: string, forming = false): FullstackSpineProfile => ({
    id,
    label: spineDefinitions.find((item) => item.id === id)!.label,
    status: evidence.length ? "supported" : forming ? "forming" : "unproven",
    detail: evidence.join("；") || gap,
  });
  if (!project) {
    return spineDefinitions.map((spine) => ({
      ...spine,
      status: "unproven",
      detail: "需要在真实项目的跨域行为中形成证据",
    }));
  }

  const allGatesPassed = gateOrder.every((gateId) => project.gates[gateId].status === "pass");
  const concludedExperiment = project.launchExperiments.find((experiment) => experiment.status === "concluded");
  const strongEvidence = project.evidence.filter((item) => item.strength === "strong");
  const activeDecisions = project.decisions.filter((item) => item.status === "active");
  const aiContributions = gateOrder.flatMap((gateId) => project.gates[gateId].tasks)
    .filter((task) => task.submission.aiContribution.trim());
  const validSessions = project.validationSessions.filter((session) => !session.excluded && session.consentConfirmed);
  const hasLimits = Boolean(project.plan.nonGoals.trim() && project.caseStudy.limitations.trim());
  const hasTransferReflection = Boolean(
    project.caseStudy.next30Days.trim() ||
    project.weeklyReviews.some((review) => review.nextFocus.trim()),
  );

  return [
    support(
      "outcome",
      allGatesPassed && concludedExperiment ? ["四个硬关卡已通过", `运营实验已结论：${concludedExperiment.title}`] : [],
      "连接四个关卡和发布后的真实结果",
      gateOrder.some((gateId) => project.gates[gateId].status === "pass"),
    ),
    support(
      "evidence",
      strongEvidence.length >= 3 && activeDecisions.length >= 2
        ? [`${strongEvidence.length} 条强证据`, `${activeDecisions.length} 个有效决策`]
        : [],
      "让重要决策同时引用强证据和反向证据",
      strongEvidence.length > 0 || activeDecisions.length > 0,
    ),
    support(
      "ai",
      aiContributions.length ? ["已记录 AI 贡献与人工验收边界"] : [],
      "至少记录一次 AI 建议的人工检查、修改或拒绝",
      state.coachLogs.length > 0,
    ),
    support(
      "risk",
      hasLimits ? ["已声明非目标和当前证据限制"] : [],
      "写清非目标、已知限制和需要专业升级的风险",
      Boolean(project.plan.nonGoals.trim() || project.caseStudy.limitations.trim()),
    ),
    support(
      "collaboration",
      validSessions.length ? [`${validSessions.length} 场经同意的真实用户测试`] : [],
      "让真实用户或专业人员参与并保留可回查反馈",
    ),
    support(
      "transfer",
      hasTransferReflection ? ["已记录下一场景的迁移计划"] : [],
      "总结可迁移原则、不可迁移部分和下一场景",
      project.weeklyReviews.length > 0,
    ),
  ];
}

export function buildFullstackCapability(state: AppState): FullstackCapability {
  const domainResults = domainDefinitions.map((domain) => ({
    ...domain,
    ...getDomainLevel(state, domain.id),
    baseline: getBaseline(state, domain.id),
    isAnchor: false,
  }));
  const chosenAnchor = state.profile?.diagnosis.anchorDomain;
  const anchor =
    domainResults.find((domain) => domain.id === chosenAnchor) ??
    domainResults
      .map((domain, index) => ({
        domain,
        score: (domain.level === "d2-signal" ? 20 : domain.level === "d1" ? 10 : 0) + domain.baseline - index / 10,
      }))
      .sort((a, b) => b.score - a.score)[0]?.domain ?? domainResults[0];
  const domains = domainResults.map((domain) => ({ ...domain, isAnchor: domain.id === anchor.id }));
  const spines = getSpines(state);
  const closesL1 =
    domains.every((domain) => domain.level === "d1" || domain.level === "d2-signal") &&
    domains.some((domain) => domain.level === "d2-signal") &&
    spines.every((spine) => spine.status === "supported");
  const stage: FullstackStage = closesL1
    ? { ...stageDefinitions.L1, status: "supported" }
    : { ...stageDefinitions.L0, status: "forming" };
  const nextStage: FullstackStage = {
    ...stageDefinitions[closesL1 ? "L2" : "L1"],
    status: "future",
  };
  const gap = domains.find((domain) => !["d1", "d2-signal"].includes(domain.level));
  const growthPlan: GrowthAction[] = [];

  if (!state.project) {
    growthPlan.push({
      id: "start-real-problem",
      domain: "产品判断",
      title: "建立第一条真实问题证据",
      detail: "完成能力诊断后，用一个低风险项目连接问题、方案、构建、验证和运营。",
      view: "home",
    });
  } else if (closesL1) {
    growthPlan.push(
      {
        id: "transfer-second-context",
        domain: "学习与迁移",
        title: "在第二场景复现闭环",
        detail: "更换用户、问题或关键约束，在第二场景验证哪些原则仍然成立。",
        view: "portfolio",
      },
      {
        id: "deepen-anchor",
        domain: anchor.label,
        title: `深化${anchor.label}锚点`,
        detail: anchor.gap,
        view: domainViews[anchor.id],
      },
    );
  } else if (gap) {
    growthPlan.push({
      id: `close-${gap.id}`,
      domain: gap.label,
      title: `补齐${gap.label}断点`,
      detail: gap.gap,
      view: domainViews[gap.id],
    });
  }

  const unsupportedSpine = spines.find((spine) => spine.status !== "supported");
  const stageEvidence = closesL1
    ? [
        "五域均跨过 D1 协作线",
        `${domains.filter((domain) => domain.level === "d2-signal").length} 个领域出现 D2 独立判断信号`,
        "六项共同脊柱均形成项目证据",
      ]
    : [
        `${domains.filter((domain) => ["d1", "d2-signal"].includes(domain.level)).length} / 5 个领域跨过 D1 协作线`,
        `${spines.filter((spine) => spine.status === "supported").length} / 6 项共同脊柱已有证据`,
      ];
  const stageGaps = [
    ...(domains.some((domain) => domain.level === "conflicted") ? ["存在未解释的强反向证据"] : []),
    ...domains
      .filter((domain) => !["d1", "d2-signal"].includes(domain.level))
      .map((domain) => `${domain.label}：${domain.gap}`),
    ...spines
      .filter((spine) => spine.status !== "supported")
      .map((spine) => `${spine.label}：${spine.detail}`),
  ];
  if (unsupportedSpine && state.project) {
    growthPlan.push({
      id: `spine-${unsupportedSpine.id}`,
      domain: unsupportedSpine.label,
      title: `形成${unsupportedSpine.label}证据`,
      detail: unsupportedSpine.detail,
      view: unsupportedSpine.id === "collaboration" ? "evidence" : "project",
    });
  }

  return {
    stage,
    nextStage,
    stageEvidence,
    stageGaps,
    domains,
    spines,
    anchorLabel: anchor.label,
    growthPlan: growthPlan.slice(0, 3),
  };
}

export function buildAbilityMarkdown(state: AppState): string {
  const capability = buildFullstackCapability(state);
  return `# Stack Trail 能力成长摘要

当前阶段：${capability.stage.id} ${capability.stage.title}
锚点长板：${capability.anchorLabel}
判定依据：${capability.stageEvidence.join("；")}
主要缺口：${capability.stageGaps.slice(0, 3).join("；") || "L1 最低证据链已闭合"}

## 五域画像

${capability.domains.map((domain) => `- ${domain.label}${domain.isAnchor ? "（锚点）" : ""}：${domain.levelLabel}；起点 D${domain.baseline}；${domain.evidence.join("、") || domain.gap}`).join("\n")}

## 共同脊柱

${capability.spines.map((spine) => `- ${spine.label}：${spine.detail}`).join("\n")}

## 下一步成长计划

${capability.growthPlan.map((action, index) => `${index + 1}. ${action.title}：${action.detail}`).join("\n")}

## 评价边界

阶段来自项目证据，不是自评、材料数量或 AI 认证；单项目最高证明 L1；D2 信号不等于 L2；反向证据不会被覆盖；高风险事项仍需专业升级。`;
}
