export const abilityDimensions = [
  "问题发现",
  "产品方案",
  "体验设计",
  "Demo 开发",
  "用户验证",
  "AI 协作",
  "成果表达",
] as const;

export type AbilityDimension = (typeof abilityDimensions)[number];
export const fullstackDomainIds = ["product", "design", "build", "quality", "operate"] as const;
export type FullstackDomainId = (typeof fullstackDomainIds)[number];
export type DomainBaselineLevel = 0 | 1 | 2 | 3;

export const fullstackDomainLabels: Record<FullstackDomainId, string> = {
  product: "产品判断",
  design: "体验设计",
  build: "构建开发",
  quality: "质量验证",
  operate: "发布运营",
};

export type GateId = "topic" | "solution" | "demo" | "release";
export type ViewId = "home" | "warmup" | "project" | "launch" | "evidence" | "ability" | "portfolio" | "career" | "tuning";
export type ReviewStatus = "pending" | "pass" | "revise";
export type TaskStatus = "todo" | "doing" | "review" | "done";
export type EvidenceType = "text" | "link" | "image" | "file" | "interview" | "test";
export type EvidenceStance = "support" | "contradict" | "neutral";
export type EvidenceStrength = "weak" | "medium" | "strong";
export type TaskScheduleStatus = "done" | "overdue" | "today" | "upcoming";
export type ActivityType = "task" | "evidence" | "decision" | "review" | "gate" | "coach" | "iteration" | "outcome" | "session" | "experiment" | "career";
export type GateAccess = "locked" | "active" | "passed";
export type ValidationOutcome = "success" | "partial" | "blocked";
export type ValidationPhase = "baseline" | "followup";
export type IterationResult = "pending" | "improved" | "unchanged" | "regressed";
export type OutcomeDirection = "increase" | "decrease";
export type LaunchExperimentStatus = "backlog" | "running" | "concluded";
export type LaunchExperimentResult = "pending" | "continue" | "adjust" | "stop";
export type CommercialSignalId = "repeat-use" | "willingness-to-pay" | "cost-to-serve" | "repeatable-delivery";
export type CommercialSignalStatus = "untested" | "insufficient" | "supported";
export type DefenseConfidence = "draft" | "needs-proof" | "supported";

export interface Diagnosis {
  careerStage: string;
  goal: string;
  weeklyHours: string;
  scores: Record<AbilityDimension, number>;
  domainBaselines: Record<FullstackDomainId, DomainBaselineLevel>;
  anchorDomain: FullstackDomainId;
  completedAt: string;
}

export interface Profile {
  name: string;
  responsibilityAccepted: boolean;
  diagnosis: Diagnosis;
}

export interface SubmissionSnapshot {
  artifact: string;
  rationale: string;
  aiContribution: string;
  evidence: string;
  reflection: string;
}

export interface SubmissionVersion extends SubmissionSnapshot {
  id: string;
  version: number;
  note: string;
  createdAt: string;
}

export interface Submission extends SubmissionSnapshot {
  updatedAt?: string;
  versions: SubmissionVersion[];
}

export interface RubricResult {
  item: string;
  status: ReviewStatus;
  reason: string;
  evidence: string;
  next: string;
}

export interface WarmupDay {
  id: 1 | 2 | 3;
  title: string;
  objective: string;
  deliverables: string[];
  submission: Submission;
  completed: boolean;
}

export interface ProjectTask {
  id: string;
  title: string;
  objective: string;
  durationMinutes: number;
  inputs: string[];
  steps: string[];
  deliverables: string[];
  commonMistakes: string[];
  rubric: string[];
  status: TaskStatus;
  submission: Submission;
  plannedDate: string;
  plannedWeek: number;
  actualMinutes: number;
  blocker: string;
  completionNote: string;
  lastWorkedAt?: string;
}

export interface Gate {
  id: GateId;
  title: string;
  question: string;
  duration: string;
  rubric: string[];
  abilities: AbilityDimension[];
  tasks: ProjectTask[];
  activeTaskId: string;
  submission: Submission;
  results: RubricResult[];
  checkHistory: GateCheckSnapshot[];
  status: ReviewStatus;
  passedAt?: string;
}

export interface GateCheckSnapshot {
  id: string;
  status: ReviewStatus;
  results: RubricResult[];
  linkedEvidenceIds: string[];
  completedTaskIds: string[];
  reflection: string;
  createdAt: string;
}

export interface ProjectPlan {
  targetUser: string;
  targetOutcome: string;
  startDate: string;
  durationWeeks: number;
  weeklyHours: number;
  constraints: string;
  nonGoals: string;
  successSignal: string;
}

export interface EvidenceItem {
  id: string;
  title: string;
  type: EvidenceType;
  url: string;
  note: string;
  source: string;
  linkedGateId: GateId;
  linkedTaskId: string;
  tags: string[];
  stance: EvidenceStance;
  strength: EvidenceStrength;
  createdAt: string;
}

export interface DecisionRecord {
  id: string;
  gateId: GateId;
  taskId: string;
  question: string;
  options: string;
  choice: string;
  rationale: string;
  evidenceIds: string[];
  aiLogId?: string;
  status: "draft" | "active" | "reversed";
  outcome: string;
  createdAt: string;
}

export interface WeeklyReview {
  id: string;
  week: number;
  accomplished: string;
  blocker: string;
  nextFocus: string;
  taskIds: string[];
  evidenceIds: string[];
  decisionIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface WeeklyMission {
  id: string;
  week: number;
  outcome: string;
  priorityTaskIds: string[];
  evidenceTarget: string;
  risk: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkSession {
  id: string;
  week: number;
  gateId: GateId;
  taskId: string;
  goal: string;
  doneDefinition: string;
  plannedMinutes: number;
  actualMinutes: number;
  outcome: string;
  blocker: string;
  nextAction: string;
  status: "active" | "completed" | "abandoned";
  evidenceIds: string[];
  decisionIds: string[];
  startedAt: string;
  endedAt?: string;
}

export interface BusinessLoopCanvas {
  targetUser: string;
  trigger: string;
  coreAction: string;
  valueMoment: string;
  repeatSignal: string;
  biggestRisk: string;
  updatedAt: string;
}

export interface LaunchPlanWeek {
  week: 1 | 2 | 3 | 4;
  objective: string;
  actions: string;
  successSignal: string;
}

export interface LaunchPlan {
  goal: string;
  audienceSource: string;
  channelRationale: string;
  constraints: string;
  weeks: LaunchPlanWeek[];
  updatedAt: string;
}

export interface LaunchExperiment {
  id: string;
  title: string;
  hypothesis: string;
  audience: string;
  channel: string;
  action: string;
  successCriterion: string;
  plannedStart: string;
  plannedEnd: string;
  status: LaunchExperimentStatus;
  result: LaunchExperimentResult;
  exposureCount: number;
  responseCount: number;
  activationCount: number;
  repeatCount: number;
  observation: string;
  evidenceId: string;
  decisionId: string;
  outcomeMetricId: string;
  outcomeMeasurementId: string;
  createdAt: string;
  updatedAt: string;
}

export interface CommercialSignal {
  id: CommercialSignalId;
  status: CommercialSignalStatus;
  claim: string;
  evidenceIds: string[];
}

export interface CommercializationGate {
  signals: CommercialSignal[];
  nextTest: string;
  updatedAt: string;
}

export interface CareerTarget {
  roleTitle: string;
  companyStage: string;
  productDomain: string;
  roleFocus: string[];
  jobDescription: string;
  proofPriority: string;
  updatedAt: string;
}

export interface DefensePractice {
  id: string;
  promptId: string;
  question: string;
  answer: string;
  evidenceIds: string[];
  confidence: DefenseConfidence;
  reflection: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityEvent {
  id: string;
  type: ActivityType;
  label: string;
  detail: string;
  gateId?: GateId;
  taskId?: string;
  createdAt: string;
}

export interface CaseStudyProfile {
  role: string;
  personalContribution: string;
  verifiedOutcome: string;
  limitations: string;
  next30Days: string;
  commercializationPath: string;
}

export interface ValidationPlan {
  hypothesis: string;
  task: string;
  successCriteria: string;
  observe: string;
  nonIntervention: string;
}

export interface ValidationSession {
  id: string;
  participantAlias: string;
  segment: string;
  date: string;
  outcome: ValidationOutcome;
  durationMinutes: number;
  observedBehavior: string;
  blocker: string;
  quote: string;
  consentConfirmed: boolean;
  excluded: boolean;
  exclusionReason: string;
  evidenceId: string;
  iterationCycleId: string;
  phase: ValidationPhase;
  createdAt: string;
  updatedAt: string;
}

export interface IterationCycle {
  id: string;
  title: string;
  decisionId: string;
  baselineSessionIds: string[];
  followupSessionIds: string[];
  changeSummary: string;
  targetDelta: number;
  status: "retesting" | "concluded";
  result: IterationResult;
  reflection: string;
  conclusionEvidenceId: string;
  createdAt: string;
  updatedAt: string;
}

export interface OutcomeMeasurement {
  id: string;
  kind: "baseline" | "checkpoint";
  date: string;
  value: number;
  sampleSize: number;
  source: string;
  note: string;
  evidenceId: string;
  excluded: boolean;
  exclusionReason: string;
  createdAt: string;
}

export interface OutcomeMetric {
  id: string;
  name: string;
  unit: string;
  direction: OutcomeDirection;
  targetValue: number;
  targetRationale: string;
  observationWindow: string;
  baselineMeasurementId: string;
  measurements: OutcomeMeasurement[];
  createdAt: string;
  updatedAt: string;
}

export interface MainProject {
  id: string;
  title: string;
  summary: string;
  createdAt: string;
  updatedAt: string;
  status: "active" | "paused" | "completed";
  plan: ProjectPlan;
  gates: Record<GateId, Gate>;
  evidence: EvidenceItem[];
  decisions: DecisionRecord[];
  weeklyMissions: WeeklyMission[];
  workSessions: WorkSession[];
  businessLoop: BusinessLoopCanvas;
  launchPlan: LaunchPlan;
  launchExperiments: LaunchExperiment[];
  commercializationGate: CommercializationGate;
  careerTarget: CareerTarget;
  defensePractices: DefensePractice[];
  weeklyReviews: WeeklyReview[];
  activity: ActivityEvent[];
  portfolioIntro: string;
  caseStudy: CaseStudyProfile;
  validationPlan: ValidationPlan;
  validationSessions: ValidationSession[];
  iterationCycles: IterationCycle[];
  outcomeMetrics: OutcomeMetric[];
  published: boolean;
}

export interface CoachLog {
  id: string;
  mode: "question" | "example" | "rubric" | "next";
  stage: string;
  taskId?: string;
  content: string;
  source: "model" | "fallback";
  model?: string;
  latencyMs?: number;
  inputTokens?: number;
  outputTokens?: number;
  helpful?: boolean;
  adopted?: boolean;
  feedbackNote?: string;
  adoptedAt?: string;
  decisionId?: string;
  createdAt: string;
}

export interface TuningIssue {
  id: string;
  location: string;
  impact: "阻断" | "摩擦" | "误判" | "建议";
  problem: string;
  workaround: string;
  expected: string;
  resolved: boolean;
  createdAt: string;
}

export interface AppState {
  schemaVersion: 11;
  profile: Profile | null;
  warmup: WarmupDay[];
  project: MainProject | null;
  coachLogs: CoachLog[];
  tuningIssues: TuningIssue[];
}

export interface CreateProjectInput {
  title: string;
  summary: string;
  plan: ProjectPlan;
}

export type EvidenceInput = Omit<EvidenceItem, "id" | "createdAt"> & { id?: string; createdAt?: string };
export type DecisionInput = Omit<DecisionRecord, "id" | "createdAt" | "status"> & {
  id?: string;
  createdAt?: string;
  status?: DecisionRecord["status"];
};

export const gateOrder: GateId[] = ["topic", "solution", "demo", "release"];

export const emptySubmission = (): Submission => ({
  artifact: "",
  rationale: "",
  aiContribution: "",
  evidence: "",
  reflection: "",
  versions: [],
});

type TaskBlueprint = Omit<
  ProjectTask,
  "status" | "submission" | "plannedDate" | "plannedWeek" | "actualMinutes" | "blocker" | "completionNote" | "lastWorkedAt"
>;
type GateBlueprint = Omit<Gate, "tasks" | "activeTaskId" | "submission" | "results" | "checkHistory" | "status"> & {
  tasks: TaskBlueprint[];
};

const task = (
  id: string,
  title: string,
  objective: string,
  durationMinutes: number,
  deliverables: string[],
  rubric: string[],
  inputs: string[],
  steps: string[],
  commonMistakes: string[],
): TaskBlueprint => ({ id, title, objective, durationMinutes, deliverables, rubric, inputs, steps, commonMistakes });

export const gateBlueprints: GateBlueprint[] = [
  {
    id: "topic",
    title: "选题关",
    question: "这个问题真实、具体并值得继续吗？",
    duration: "第 1 周",
    rubric: ["目标用户具体", "场景可观察", "至少 3 份独立问题证据", "当前替代方案清楚", "目标结果不是上线功能"],
    abilities: ["问题发现", "AI 协作"],
    tasks: [
      task("topic-user", "圈定目标用户", "把“所有人”收敛为一类可以实际接触、具有共同特征的用户。", 45, ["用户定义", "筛选条件"], ["用户边界具体", "能够找到真实对象"], ["已有行业经验", "可能接触的用户"], ["列出三个候选人群", "选择最容易接触的一类", "写出包含与排除条件"], ["只写人口属性", "选择无法接触的人群"]),
      task("topic-scene", "还原问题场景", "描述问题发生的具体时间、环境和现有工作流程。", 60, ["场景叙事", "现有流程"], ["场景可观察", "问题不是抽象感受"], ["用户定义", "访谈或观察记录"], ["写下问题发生前后", "标记用户当前动作", "指出成本和断点"], ["从解决方案倒推问题", "只写一句痛点"]),
      task("topic-evidence", "收集问题证据", "获得至少三份相互独立的证据，其中至少一份来自第一手访谈或观察。", 90, ["证据清单", "第一手记录"], ["至少 3 份独立证据", "证据可定位"], ["访谈对象", "数据或行为记录"], ["编号记录每份证据", "区分事实和推断", "记录冲突证据"], ["把自己的判断当证据", "只收集认同意见"]),
      task("topic-challenge", "形成项目挑战书", "把用户、场景、证据、替代方案和目标结果压缩为一页挑战书。", 60, ["项目挑战书", "关键假设"], ["目标结果可观察", "不把上线功能当结果"], ["前三项任务成果"], ["整理事实", "写明替代方案", "定义希望改变的行为", "列出尚未验证假设"], ["承诺无法验证的宏大结果", "跳过替代方案"]),
    ],
  },
  {
    id: "solution",
    title: "方案关",
    question: "最小方案是否形成价值闭环？",
    duration: "第 2–3 周",
    rubric: ["价值主张清楚", "核心流程无断点", "MVP 与不做范围明确", "关键页面覆盖流程", "至少 1 名目标用户完成早期走查"],
    abilities: ["产品方案", "体验设计", "AI 协作"],
    tasks: [
      task("solution-value", "定义价值主张", "用一句话说明为谁、在什么场景解决什么问题、带来什么变化。", 45, ["价值主张", "方案原则"], ["对象和结果清晰", "不以技术作为价值"], ["项目挑战书"], ["列出三种表达", "用用户语言重写", "选择最可验证的一版"], ["堆叠功能", "使用空泛的效率提升"]),
      task("solution-flow", "设计核心流程", "设计用户从进入产品到获得核心价值的最短路径。", 90, ["核心流程", "关键状态"], ["主路径无断点", "每一步服务核心价值"], ["价值主张", "现有流程"], ["画出起点和终点", "补齐输入与输出", "标记异常和空状态"], ["把页面列表当流程", "忽略第一次使用"]),
      task("solution-scope", "切定 MVP 范围", "只保留能跑通核心流程的能力，并明确列出不做范围。", 60, ["MVP 清单", "非目标清单"], ["功能直接服务核心流程", "剩余时间可独立交付"], ["核心流程", "项目时间约束"], ["逐项解释必要性", "删除装饰性功能", "估算实现顺序"], ["为完整感不断加功能", "不给非目标"]),
      task("solution-prototype", "完成页面方案与走查", "用关键页面或可点击原型让目标用户完成一次方案走查。", 120, ["页面流程", "走查记录", "修改说明"], ["关键页面覆盖主路径", "至少 1 名目标用户反馈"], ["核心流程", "MVP 范围"], ["搭建关键页面", "给出真实任务", "观察而非讲解", "记录并处理一个问题"], ["只问喜不喜欢", "走查后不修改"]),
    ],
  },
  {
    id: "demo",
    title: "Demo 关",
    question: "用户能否独立完成核心任务？",
    duration: "第 4–5 周",
    rubric: ["公开地址可访问", "核心闭环可运行", "数据可连续使用", "无已知阻断问题", "陌生用户可独立操作", "人机责任记录清楚"],
    abilities: ["体验设计", "Demo 开发", "AI 协作"],
    tasks: [
      task("demo-plan", "制定构建计划", "把核心流程拆成可独立验收的实现切片。", 45, ["构建清单", "验收顺序"], ["优先核心路径", "每项有完成定义"], ["MVP 范围", "页面流程"], ["按用户路径排序", "拆分最小切片", "为每项写验收条件"], ["按技术模块排序", "没有验收条件"]),
      task("demo-build", "完成可运行闭环", "交付可以从输入走到结果、并保留核心数据的真实产品。", 180, ["Demo 地址", "核心流程记录"], ["主路径可运行", "数据在后续步骤可使用"], ["构建计划", "外部开发工具"], ["先跑通数据", "逐步补页面状态", "在新浏览器执行冒烟测试"], ["只做静态界面", "用演示视频代替可操作产品"]),
      task("demo-qa", "清理阻断问题", "记录并解决所有会阻止核心任务完成的缺陷。", 90, ["测试清单", "缺陷处理记录"], ["无已知阻断缺陷", "异常状态有明确反馈"], ["可运行 Demo", "核心任务脚本"], ["从空状态测试", "测试刷新和失败", "记录严重度", "修复后回归"], ["只测正常路径", "口头解释缺陷"]),
      task("demo-usability", "完成独立操作测试", "让一名未参与开发的用户不经讲解完成核心任务。", 60, ["可用性记录", "AI 使用与验收记录"], ["用户可独立完成", "人机责任清楚"], ["测试任务", "可运行 Demo"], ["说明目标不讲步骤", "记录卡点和行为", "复盘 AI 生成与人工验收"], ["边测试边指导", "只记录主观评价"]),
    ],
  },
  {
    id: "release",
    title: "发布关",
    question: "真实验证是否触发了有效迭代？",
    duration: "第 6–8 周",
    rubric: ["至少 3 名目标用户真实测试", "记录行为而非只记评价", "反馈有取舍依据", "完成一次证据触发的实质修改", "验证与限制表达诚实", "作品集完整", "Demo 与作品集均可访问"],
    abilities: ["用户验证", "成果表达", "AI 协作"],
    tasks: [
      task("release-plan", "设计验证任务", "定义目标用户要完成的真实任务和需要观察的行为。", 60, ["测试计划", "观察指标"], ["任务代表核心价值", "指标关注行为"], ["Demo", "价值主张"], ["写出成功条件", "准备记录模板", "定义不干预规则"], ["只问满意度", "测试任务太宽泛"]),
      task("release-test", "完成真实用户测试", "让至少三名目标用户独立使用并记录完整行为。", 120, ["三份测试记录", "行为证据"], ["至少 3 名目标用户", "记录完成情况和障碍"], ["测试计划", "目标用户"], ["逐人完成测试", "记录原话与行为", "区分事实和解释"], ["只收集问卷", "合并不同用户记录"]),
      task("release-iterate", "排序问题并迭代", "根据验证证据完成至少一次实质修改，并记录不处理项。", 90, ["问题优先级", "修改前后对比"], ["修改由证据触发", "取舍依据清楚"], ["测试记录", "项目约束"], ["合并相似问题", "判断影响与成本", "选择一个关键修改", "回归验证"], ["见反馈就全改", "只改视觉细节"]),
      task("release-story", "完成发布与复盘", "诚实表达问题、方案、结果、个人与 AI 贡献，并生成作品集。", 120, ["验证结论", "作品集", "项目复盘"], ["区分事实和假设", "Demo 与作品集可访问"], ["全部过程成果", "修改记录"], ["整理项目叙事", "标注已验证与限制", "说明个人和 AI 贡献", "总结迁移建议"], ["夸大结果", "隐藏失败和限制"]),
    ],
  },
];

const createTask = (blueprint: TaskBlueprint, plannedDate = "", plannedWeek = 1): ProjectTask => ({
  ...blueprint,
  status: "todo",
  submission: emptySubmission(),
  plannedDate,
  plannedWeek,
  actualMinutes: 0,
  blocker: "",
  completionNote: "",
});

const createGate = (blueprint: GateBlueprint): Gate => ({
  ...blueprint,
  tasks: blueprint.tasks.map((taskBlueprint) => createTask(taskBlueprint)),
  activeTaskId: blueprint.tasks[0].id,
  submission: emptySubmission(),
  results: [],
  checkHistory: [],
  status: "pending",
});

export function defaultProjectPlan(): ProjectPlan {
  return {
    targetUser: "",
    targetOutcome: "",
    startDate: getLocalDateInputValue(),
    durationWeeks: 8,
    weeklyHours: 8,
    constraints: "",
    nonGoals: "",
    successSignal: "",
  };
}

export function defaultCommercializationSignals(): CommercialSignal[] {
  return [
    { id: "repeat-use", status: "untested", claim: "", evidenceIds: [] },
    { id: "willingness-to-pay", status: "untested", claim: "", evidenceIds: [] },
    { id: "cost-to-serve", status: "untested", claim: "", evidenceIds: [] },
    { id: "repeatable-delivery", status: "untested", claim: "", evidenceIds: [] },
  ];
}

export function createProject(input: CreateProjectInput): MainProject {
  const gates = Object.fromEntries(gateBlueprints.map((blueprint) => [blueprint.id, createGate(blueprint)])) as Record<GateId, Gate>;
  const offsets = [0, 2, 4, 6, 7, 10, 14, 17, 21, 25, 28, 32, 35, 42, 49, 52];
  const scale = Math.max(0.5, input.plan.durationWeeks / 8);
  let taskIndex = 0;
  gateOrder.forEach((gateId) => {
    gates[gateId].tasks.forEach((projectTask) => {
      const offset = Math.min(input.plan.durationWeeks * 7 - 1, Math.round(offsets[taskIndex] * scale));
      projectTask.plannedDate = addDays(input.plan.startDate, Math.max(0, offset));
      projectTask.plannedWeek = Math.min(input.plan.durationWeeks, Math.floor(Math.max(0, offset) / 7) + 1);
      taskIndex += 1;
    });
  });
  gates.topic.tasks[0].status = "doing";

  return {
    id: crypto.randomUUID(),
    title: input.title,
    summary: input.summary,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    status: "active",
    plan: input.plan,
    gates,
    evidence: [],
    decisions: [],
    weeklyMissions: [],
    workSessions: [],
    businessLoop: {
      targetUser: input.plan.targetUser,
      trigger: "",
      coreAction: "",
      valueMoment: input.plan.targetOutcome,
      repeatSignal: input.plan.successSignal,
      biggestRisk: input.plan.constraints,
      updatedAt: new Date().toISOString(),
    },
    launchPlan: {
      goal: input.plan.targetOutcome,
      audienceSource: "",
      channelRationale: "",
      constraints: input.plan.constraints,
      weeks: [1, 2, 3, 4].map((week) => ({
        week: week as 1 | 2 | 3 | 4,
        objective: "",
        actions: "",
        successSignal: "",
      })),
      updatedAt: new Date().toISOString(),
    },
    launchExperiments: [],
    commercializationGate: {
      signals: defaultCommercializationSignals(),
      nextTest: "",
      updatedAt: new Date().toISOString(),
    },
    careerTarget: {
      roleTitle: "产品经理",
      companyStage: "",
      productDomain: "",
      roleFocus: ["全链路交付"],
      jobDescription: "",
      proofPriority: "",
      updatedAt: new Date().toISOString(),
    },
    defensePractices: [],
    weeklyReviews: [],
    activity: [],
    portfolioIntro: "",
    caseStudy: {
      role: "独立产品构建者",
      personalContribution: "",
      verifiedOutcome: "",
      limitations: "",
      next30Days: "",
      commercializationPath: "",
    },
    validationPlan: {
      hypothesis: "",
      task: "",
      successCriteria: "",
      observe: "",
      nonIntervention: "",
    },
    validationSessions: [],
    iterationCycles: [],
    outcomeMetrics: [],
    published: false,
  };
}

export function createInitialState(): AppState {
  return {
    schemaVersion: 11,
    profile: null,
    warmup: [
      {
        id: 1,
        title: "问题与方案",
        objective: "限定一条核心流程，并明确不做什么。",
        deliverables: ["一页问题说明", "核心流程", "页面草图"],
        submission: emptySubmission(),
        completed: false,
      },
      {
        id: 2,
        title: "设计与构建",
        objective: "完成关键页面并交付第一个可运行版本。",
        deliverables: ["页面设计", "可访问 Demo", "AI 使用记录"],
        submission: emptySubmission(),
        completed: false,
      },
      {
        id: 3,
        title: "测试与迭代",
        objective: "让 1–2 名目标用户试用，并完成一次对应修改。",
        deliverables: ["测试记录", "修改前后对比", "简短复盘"],
        submission: emptySubmission(),
        completed: false,
      },
    ],
    project: null,
    coachLogs: [],
    tuningIssues: [],
  };
}

export function snapshotSubmission(submission: Submission, note = "阶段版本"): SubmissionVersion {
  return {
    id: crypto.randomUUID(),
    version: submission.versions.length + 1,
    note,
    artifact: submission.artifact,
    rationale: submission.rationale,
    aiContribution: submission.aiContribution,
    evidence: submission.evidence,
    reflection: submission.reflection,
    createdAt: new Date().toISOString(),
  };
}

export function reviewSubmission(submission: Submission, rubric: string[], linkedEvidenceCount = 0): RubricResult[] {
  const hasArtifact = submission.artifact.trim().length >= 80;
  const hasEvidence = submission.evidence.trim().length >= 20 || linkedEvidenceCount > 0;
  const hasRationale = submission.rationale.trim().length >= 30;
  const hasAiBoundary = submission.aiContribution.trim().length >= 15;

  return rubric.map((item) => {
    const requiredEvidenceCount = item.includes("至少 3") ? 3 : item.includes("至少 1") ? 1 : 0;
    const countReady = requiredEvidenceCount === 0 || linkedEvidenceCount >= requiredEvidenceCount;
    const ready = hasArtifact && hasEvidence && hasRationale && hasAiBoundary && countReady;
    const evidenceDescription = hasEvidence
      ? submission.evidence || `已关联 ${linkedEvidenceCount} 条独立证据`
      : "尚未提供可定位证据";
    const next = !countReady
      ? `当前关联 ${linkedEvidenceCount} 条结构化证据；该项至少需要 ${requiredEvidenceCount} 条。`
      : "补充成果正文、决策依据、人机分工和至少一条可定位证据。";

    return {
      item,
      status: ready ? "pass" : "revise",
      reason: ready
        ? "材料完整性达到预检要求；请确认引用内容真实且可回溯。"
        : "当前材料不足以对该项作出有证据的通过判断。",
      evidence: evidenceDescription,
      next: ready ? "保留证据并完成关卡复盘。" : next,
    };
  });
}

export function runGateCheck(project: MainProject, gateId: GateId): GateCheckSnapshot {
  const gate = project.gates[gateId];
  const linkedEvidence = project.evidence.filter((item) => item.linkedGateId === gateId);
  const completedTaskIds = gate.tasks.filter((item) => item.status === "done").map((item) => item.id);
  const results = reviewSubmission(gate.submission, gate.rubric, linkedEvidence.length);
  const prerequisitesMet = getGateAccess(project, gateId) !== "locked";
  const status: ReviewStatus =
    prerequisitesMet &&
    completedTaskIds.length === gate.tasks.length &&
    results.every((item) => item.status === "pass") &&
    gate.submission.reflection.trim().length >= 20
      ? "pass"
      : "revise";
  const snapshot: GateCheckSnapshot = {
    id: crypto.randomUUID(),
    status,
    results: results.map((item) => ({ ...item })),
    linkedEvidenceIds: linkedEvidence.map((item) => item.id),
    completedTaskIds,
    reflection: gate.submission.reflection,
    createdAt: new Date().toISOString(),
  };

  gate.results = results;
  gate.status = status;
  gate.passedAt = status === "pass" ? snapshot.createdAt : undefined;
  gate.checkHistory.unshift(snapshot);
  if (status === "pass") {
    const nextGateId = gateOrder[gateOrder.indexOf(gateId) + 1];
    const nextGate = nextGateId ? project.gates[nextGateId] : null;
    if (nextGate && nextGate.tasks[0].status === "todo") nextGate.tasks[0].status = "doing";
    if (!nextGateId) project.status = "completed";
  } else {
    invalidateGateAndDownstream(project, gateId, false);
  }
  recordActivity(project, {
    type: "gate",
    label: `${gate.title}检查：${status === "pass" ? "通过" : "需修改"}`,
    detail: `${results.filter((item) => item.status === "pass").length}/${results.length} 项达到材料要求 · ${linkedEvidence.length} 条证据`,
    gateId,
    createdAt: snapshot.createdAt,
  });
  return snapshot;
}

export function invalidateGateAndDownstream(project: MainProject, gateId: GateId, includeCurrent = true): void {
  const gateIndex = gateOrder.indexOf(gateId);
  gateOrder.slice(includeCurrent ? gateIndex : gateIndex + 1).forEach((affectedGateId) => {
    const affectedGate = project.gates[affectedGateId];
    if (affectedGate.status === "pass") {
      affectedGate.status = "revise";
      affectedGate.passedAt = undefined;
    }
  });
  project.status = "active";
  project.published = false;
}

export function getTaskCompletion(project: MainProject): { done: number; total: number; percent: number } {
  const tasks = gateOrder.flatMap((id) => project.gates[id].tasks);
  const done = tasks.filter((item) => item.status === "done").length;
  return { done, total: tasks.length, percent: tasks.length ? Math.round((done / tasks.length) * 100) : 0 };
}

export function getCurrentTask(project: MainProject): { gate: Gate; task: ProjectTask } {
  for (const gateId of gateOrder) {
    const gate = project.gates[gateId];
    const active = gate.tasks.find((item) => item.status === "doing" || item.status === "review");
    if (active) return { gate, task: active };
    const todo = gate.tasks.find((item) => item.status === "todo");
    if (todo) return { gate, task: todo };
  }
  const gate = project.gates.release;
  return { gate, task: gate.tasks[gate.tasks.length - 1] };
}

export function getGateAccess(project: MainProject, gateId: GateId): GateAccess {
  const index = gateOrder.indexOf(gateId);
  if (project.gates[gateId].status === "pass") return "passed";
  return gateOrder.slice(0, index).every((id) => project.gates[id].status === "pass") ? "active" : "locked";
}

export function getTaskCompletionIssues(
  project: MainProject,
  gateId: GateId,
  taskId: string,
  input: { actualMinutes?: number; completionNote?: string } = {},
): string[] {
  const gate = project.gates[gateId];
  const taskIndex = gate.tasks.findIndex((item) => item.id === taskId);
  if (taskIndex < 0) return ["任务不存在"];
  const projectTask = gate.tasks[taskIndex];
  const issues: string[] = [];
  if (project.status === "paused") issues.push("先恢复已暂停的项目");
  if (getGateAccess(project, gateId) === "locked") issues.push("先通过上一关，再完成本关任务");
  if (gate.tasks.slice(0, taskIndex).some((item) => item.status !== "done")) issues.push("先完成本关前序任务");
  if (projectTask.submission.artifact.trim().length < 40) issues.push("成果正文至少写 40 字");
  if ((input.actualMinutes ?? projectTask.actualMinutes) <= 0) issues.push("记录实际投入分钟数");
  if ((input.completionNote ?? projectTask.completionNote).trim().length < 4) issues.push("用一句话说明实际完成内容");
  return issues;
}

export function buildGateSubmission(project: MainProject, gateId: GateId): Submission {
  const gate = project.gates[gateId];
  const linkedEvidence = project.evidence.filter((item) => item.linkedGateId === gateId);
  gate.submission = {
    ...gate.submission,
    artifact: gate.tasks
      .filter((item) => item.submission.artifact.trim())
      .map((item) => `【${item.title}】\n${item.submission.artifact.trim()}`)
      .join("\n\n"),
    rationale: gate.tasks.map((item) => item.submission.rationale.trim()).filter(Boolean).join("\n"),
    aiContribution: gate.tasks.map((item) => item.submission.aiContribution.trim()).filter(Boolean).join("\n"),
    evidence: linkedEvidence.map((item) => `${item.title}${item.url ? `：${item.url}` : ""}`).join("\n"),
    updatedAt: new Date().toISOString(),
  };
  return gate.submission;
}

export function addEvidence(project: MainProject, input: EvidenceInput): EvidenceItem {
  if (!input.title.trim() || input.note.trim().length < 10 || !input.source.trim()) {
    throw new Error("证据需要标题、来源和至少 10 字事实摘要");
  }
  const gate = project.gates[input.linkedGateId];
  if (!gate.tasks.some((task) => task.id === input.linkedTaskId)) {
    throw new Error("证据关联任务不属于所选关卡");
  }
  const item: EvidenceItem = {
    ...input,
    id: input.id ?? crypto.randomUUID(),
    createdAt: input.createdAt ?? new Date().toISOString(),
  };
  project.evidence.unshift(item);
  if (project.gates[item.linkedGateId].status === "pass") invalidateGateAndDownstream(project, item.linkedGateId);
  recordActivity(project, {
    type: "evidence",
    label: `新增证据：${item.title}`,
    detail: `${item.strength === "strong" ? "强证据" : item.strength === "medium" ? "中等证据" : "弱证据"} · ${item.source}`,
    gateId: item.linkedGateId,
    taskId: item.linkedTaskId,
    createdAt: item.createdAt,
  });
  return item;
}

export function addDecision(project: MainProject, input: DecisionInput): DecisionRecord {
  const evidenceIds = [...new Set(input.evidenceIds)].filter((id) => project.evidence.some((item) => item.id === id));
  if (!input.question.trim() || !input.choice.trim() || input.rationale.trim().length < 10 || !evidenceIds.length) {
    throw new Error("有效决策需要问题、选择、至少 10 字依据和一条现有证据");
  }
  if (!project.gates[input.gateId].tasks.some((task) => task.id === input.taskId)) {
    throw new Error("决策关联任务不属于所选关卡");
  }
  const item: DecisionRecord = {
    ...input,
    evidenceIds,
    id: input.id ?? crypto.randomUUID(),
    status: input.status ?? "active",
    createdAt: input.createdAt ?? new Date().toISOString(),
  };
  project.decisions.unshift(item);
  recordActivity(project, {
    type: "decision",
    label: `记录决策：${item.question}`,
    detail: `${item.choice} · 引用 ${item.evidenceIds.length} 条证据`,
    gateId: item.gateId,
    taskId: item.taskId,
    createdAt: item.createdAt,
  });
  return item;
}

export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function getLocalDateInputValue(date = new Date()): string {
  const localTime = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localTime.toISOString().slice(0, 10);
}

export function getTaskScheduleStatus(task: ProjectTask, now = new Date()): TaskScheduleStatus {
  if (task.status === "done") return "done";
  const today = getLocalDateInputValue(now);
  if (task.plannedDate < today) return "overdue";
  if (task.plannedDate === today) return "today";
  return "upcoming";
}

export function getTasksForWeek(project: MainProject, week: number): Array<{ gate: Gate; task: ProjectTask }> {
  return gateOrder.flatMap((gateId) =>
    project.gates[gateId].tasks
      .filter((projectTask) => projectTask.plannedWeek === week)
      .map((projectTask) => ({ gate: project.gates[gateId], task: projectTask })),
  );
}

export function getWeeklyLoad(project: MainProject, week: number): {
  plannedMinutes: number;
  actualMinutes: number;
  capacityMinutes: number;
  percent: number;
} {
  const tasks = getTasksForWeek(project, week).map(({ task: projectTask }) => projectTask);
  const plannedMinutes = tasks.reduce((total, projectTask) => total + projectTask.durationMinutes, 0);
  const actualMinutes = tasks.reduce((total, projectTask) => total + projectTask.actualMinutes, 0);
  const capacityMinutes = project.plan.weeklyHours * 60;
  return {
    plannedMinutes,
    actualMinutes,
    capacityMinutes,
    percent: capacityMinutes ? Math.round((plannedMinutes / capacityMinutes) * 100) : 0,
  };
}

export function recordActivity(
  project: MainProject,
  input: Omit<ActivityEvent, "id" | "createdAt"> & { createdAt?: string },
): ActivityEvent {
  const event: ActivityEvent = {
    ...input,
    id: crypto.randomUUID(),
    createdAt: input.createdAt ?? new Date().toISOString(),
  };
  project.activity.unshift(event);
  project.activity = project.activity.slice(0, 100);
  project.updatedAt = event.createdAt;
  return event;
}

export function getProjectWeek(project: MainProject, now = new Date()): number {
  const start = new Date(`${project.plan.startDate}T00:00:00.000Z`);
  const elapsed = Math.max(0, now.getTime() - start.getTime());
  return Math.min(project.plan.durationWeeks, Math.floor(elapsed / 604_800_000) + 1);
}

export function getProgress(state: AppState): number {
  if (!state.profile) return 0;
  const warmup = state.warmup.filter((day) => day.completed).length;
  const projectProgress = state.project ? getTaskCompletion(state.project).percent : 0;
  return Math.min(100, Math.round(12.5 + warmup * 8.5 + projectProgress * 0.62));
}

export function getNextAction(state: AppState): { label: string; detail: string; view: ViewId } {
  if (!state.profile) return { label: "完成能力诊断", detail: "先建立基线，约 8 分钟。", view: "home" };
  const warmup = state.warmup.find((day) => !day.completed);
  if (warmup) return { label: `完成热身 Day ${warmup.id}`, detail: warmup.objective, view: "warmup" };
  if (!state.project) return { label: "创建个人主项目", detail: "设定目标、周期和成功信号。", view: "project" };
  if (state.project.status === "paused") return { label: "恢复个人主项目", detail: "项目已暂停，恢复后继续保留原计划与证据。", view: "project" };
  const openGateId = gateOrder.find((id) => state.project!.gates[id].status !== "pass");
  if (openGateId) {
    const gate = state.project.gates[openGateId];
    const projectTask = gate.tasks.find((item) => item.status === "doing" || item.status === "review")
      ?? gate.tasks.find((item) => item.status !== "done");
    if (!projectTask) {
      return {
        label: `完成${gate.title}证据预检`,
        detail: "汇总四项任务、补充阶段复盘并运行关卡检查。",
        view: "project",
      };
    }
    const schedule = getTaskScheduleStatus(projectTask);
    const timing = schedule === "overdue" ? "已逾期" : schedule === "today" ? "今天计划" : `计划 ${projectTask.plannedDate}`;
    return { label: projectTask.title, detail: `${gate.title} · ${timing} · 预计 ${projectTask.durationMinutes} 分钟`, view: "project" };
  }
  if (!state.project.published) return { label: "整理并发布作品集", detail: "用过程证据证明你的贡献。", view: "portfolio" };
  if (!state.project.launchExperiments.some((experiment) => experiment.status === "concluded")) {
    return { label: "设计第一个冷启动实验", detail: "从业务闭环中挑一个最可能被推翻的假设。", view: "launch" };
  }
  if (!state.project.commercializationGate.nextTest.trim()) {
    return { label: "更新商业化条件门", detail: "用实验证据判断下一项验证，而不是直接假设收费。", view: "launch" };
  }
  if (!state.project.careerTarget.jobDescription.trim()) {
    return { label: "生成求职发布包", detail: "按目标岗位重组项目叙事、简历条目和答辩证据。", view: "career" };
  }
  return { label: "查看能力阶段与成长计划", detail: "用五域证据找到当前断点、锚点和下一场景。", view: "ability" };
}

export function completeTask(
  project: MainProject,
  gateId: GateId,
  taskId: string,
  input: { actualMinutes?: number; completionNote?: string } = {},
): { completed: boolean; issues: string[] } {
  const gate = project.gates[gateId];
  const index = gate.tasks.findIndex((item) => item.id === taskId);
  if (index < 0) return { completed: false, issues: ["任务不存在"] };
  const issues = getTaskCompletionIssues(project, gateId, taskId, input);
  if (issues.length) return { completed: false, issues };
  const completedTask = gate.tasks[index];
  completedTask.status = "done";
  completedTask.actualMinutes = Math.max(0, input.actualMinutes ?? completedTask.actualMinutes);
  completedTask.completionNote = input.completionNote ?? completedTask.completionNote;
  completedTask.lastWorkedAt = new Date().toISOString();
  const nextTask = gate.tasks[index + 1];
  if (nextTask) {
    nextTask.status = "doing";
    gate.activeTaskId = nextTask.id;
  } else {
    gate.activeTaskId = taskId;
  }
  recordActivity(project, {
    type: "task",
    label: `完成任务：${completedTask.title}`,
    detail: completedTask.completionNote || `实际投入 ${completedTask.actualMinutes} 分钟`,
    gateId,
    taskId,
  });
  return { completed: true, issues: [] };
}
