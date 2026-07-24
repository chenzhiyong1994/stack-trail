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
export type GateId = "topic" | "solution" | "demo" | "release";
export type ViewId = "home" | "warmup" | "project" | "ability" | "portfolio" | "tuning";
export type ReviewStatus = "pending" | "pass" | "revise";

export interface Diagnosis {
  careerStage: string;
  goal: string;
  weeklyHours: string;
  scores: Record<AbilityDimension, number>;
  completedAt: string;
}

export interface Profile {
  name: string;
  responsibilityAccepted: boolean;
  diagnosis: Diagnosis;
}

export interface Submission {
  artifact: string;
  rationale: string;
  aiContribution: string;
  evidence: string;
  reflection: string;
  updatedAt?: string;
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

export interface Gate {
  id: GateId;
  title: string;
  question: string;
  duration: string;
  rubric: string[];
  abilities: AbilityDimension[];
  submission: Submission;
  results: RubricResult[];
  status: ReviewStatus;
  passedAt?: string;
}

export interface MainProject {
  title: string;
  summary: string;
  createdAt: string;
  gates: Record<GateId, Gate>;
  portfolioIntro: string;
  published: boolean;
}

export interface CoachLog {
  id: string;
  mode: "question" | "example" | "rubric" | "next";
  stage: string;
  content: string;
  source: "model" | "fallback";
  helpful?: boolean;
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
  schemaVersion: 1;
  profile: Profile | null;
  warmup: WarmupDay[];
  project: MainProject | null;
  coachLogs: CoachLog[];
  tuningIssues: TuningIssue[];
}

export const emptySubmission = (): Submission => ({
  artifact: "",
  rationale: "",
  aiContribution: "",
  evidence: "",
  reflection: "",
});

export const gateOrder: GateId[] = ["topic", "solution", "demo", "release"];

const gateBlueprints: Array<Omit<Gate, "submission" | "results" | "status">> = [
  {
    id: "topic",
    title: "选题关",
    question: "这个问题真实、具体并值得继续吗？",
    duration: "第 1 周",
    rubric: ["目标用户具体", "场景可观察", "至少 3 份独立问题证据", "当前替代方案清楚", "目标结果不是上线功能"],
    abilities: ["问题发现", "AI 协作"],
  },
  {
    id: "solution",
    title: "方案关",
    question: "最小方案是否形成价值闭环？",
    duration: "第 2–3 周",
    rubric: ["价值主张清楚", "核心流程无断点", "MVP 与不做范围明确", "关键页面覆盖流程", "至少 1 名目标用户完成早期走查"],
    abilities: ["产品方案", "体验设计", "AI 协作"],
  },
  {
    id: "demo",
    title: "Demo 关",
    question: "用户能否独立完成核心任务？",
    duration: "第 4–5 周",
    rubric: ["公开地址可访问", "核心闭环可运行", "数据可连续使用", "无已知阻断问题", "陌生用户可独立操作", "人机责任记录清楚"],
    abilities: ["体验设计", "Demo 开发", "AI 协作"],
  },
  {
    id: "release",
    title: "发布关",
    question: "真实验证是否触发了有效迭代？",
    duration: "第 6–8 周",
    rubric: ["至少 3 名目标用户真实测试", "记录行为而非只记评价", "反馈有取舍依据", "完成一次证据触发的实质修改", "验证与限制表达诚实", "作品集完整", "Demo 与作品集均可访问"],
    abilities: ["用户验证", "成果表达", "AI 协作"],
  },
];

export function createProject(title: string, summary: string): MainProject {
  const gates = Object.fromEntries(
    gateBlueprints.map((gate) => [
      gate.id,
      { ...gate, submission: emptySubmission(), results: [], status: "pending" as const },
    ]),
  ) as unknown as Record<GateId, Gate>;

  return {
    title,
    summary,
    createdAt: new Date().toISOString(),
    gates,
    portfolioIntro: "",
    published: false,
  };
}

export function createInitialState(): AppState {
  return {
    schemaVersion: 1,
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

export function reviewSubmission(submission: Submission, rubric: string[]): RubricResult[] {
  const hasArtifact = submission.artifact.trim().length >= 80;
  const hasEvidence = submission.evidence.trim().length >= 20;
  const hasRationale = submission.rationale.trim().length >= 30;
  const hasAiBoundary = submission.aiContribution.trim().length >= 15;
  const ready = hasArtifact && hasEvidence && hasRationale && hasAiBoundary;

  return rubric.map((item, index) => {
    const itemReady = ready && submission.artifact.length >= 80 + index * 10;
    return {
      item,
      status: itemReady ? "pass" : "revise",
      reason: itemReady
        ? "材料完整性达到预检要求；请确认引用内容真实且可回溯。"
        : "当前材料不足以对该项作出有证据的通过判断。",
      evidence: hasEvidence ? submission.evidence : "尚未提供可定位证据",
      next: itemReady ? "保留证据并完成关卡复盘。" : "补充可定位的用户记录、链接、截图说明或版本差异。",
    };
  });
}

export function getProgress(state: AppState): number {
  if (!state.profile) return 0;
  const warmup = state.warmup.filter((day) => day.completed).length;
  const gates = state.project ? gateOrder.filter((id) => state.project?.gates[id].status === "pass").length : 0;
  return Math.round(((1 + warmup + gates) / 8) * 100);
}

export function getNextAction(state: AppState): { label: string; detail: string; view: ViewId } {
  if (!state.profile) return { label: "完成能力诊断", detail: "先建立基线，约 8 分钟。", view: "home" };
  const warmup = state.warmup.find((day) => !day.completed);
  if (warmup) return { label: `完成热身 Day ${warmup.id}`, detail: warmup.objective, view: "warmup" };
  if (!state.project) return { label: "创建个人主项目", detail: "写下一个真实、具体的问题。", view: "project" };
  const gate = gateOrder.map((id) => state.project?.gates[id]).find((item) => item?.status !== "pass");
  if (gate) return { label: `推进${gate.title}`, detail: gate.question, view: "project" };
  if (!state.project.published) return { label: "整理并发布作品集", detail: "用过程证据证明你的贡献。", view: "portfolio" };
  return { label: "导出调优清单", detail: "完成首轮自测闭环。", view: "tuning" };
}
