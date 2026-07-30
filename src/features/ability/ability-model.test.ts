import { describe, expect, it } from "vitest";
import {
  abilityDimensions,
  createInitialState,
  createProject,
  defaultProjectPlan,
  gateOrder,
  type AppState,
} from "../../domain";
import {
  buildAbilityMarkdown,
  buildFullstackCapability,
} from "./ability-model";

function createClosedLoopState(): AppState {
  const state = createInitialState();
  state.profile = {
    name: "能力模型测试者",
    responsibilityAccepted: true,
    diagnosis: {
      careerStage: "3–5 年产品经验",
      goal: "完成真实产品闭环",
      weeklyHours: "6–8 小时",
      scores: Object.fromEntries(abilityDimensions.map((ability) => [ability, 4])) as Record<(typeof abilityDimensions)[number], number>,
      domainBaselines: { product: 3, design: 3, build: 3, quality: 3, operate: 3 },
      anchorDomain: "product",
      completedAt: "2026-07-30T00:00:00.000Z",
    },
  };
  state.project = createProject({
    title: "真实闭环",
    summary: "用证据完成一次低风险产品闭环",
    plan: {
      ...defaultProjectPlan(),
      targetUser: "需要恢复独立项目上下文的产品经理",
      targetOutcome: "在两分钟内继续唯一下一步",
      nonGoals: "不处理敏感数据，不做账号和多人协作",
    },
  });
  const project = state.project;

  gateOrder.forEach((gateId, index) => {
    const gate = project.gates[gateId];
    gate.status = "pass";
    gate.tasks.forEach((task) => {
      task.status = "done";
      task.submission.aiContribution = "AI 负责候选方案，我负责事实核验、取舍和最终验收。";
      task.submission.reflection = "记录一个失败和下一次调整。";
    });
    gate.submission.versions.push({
      id: `version-${gateId}`,
      version: 1,
      note: "证据触发修改",
      artifact: "修改后的成果",
      rationale: "来自真实行为证据",
      aiContribution: "AI 提供候选，人负责验收",
      evidence: "可回查证据",
      reflection: "保留限制",
      createdAt: `2026-07-${20 + index}T00:00:00.000Z`,
    });
    project.evidence.push({
      id: `evidence-${gateId}`,
      title: `${gate.title}强证据`,
      type: gateId === "release" ? "test" : "interview",
      url: "",
      note: "可以回到真实行为和原始记录",
      source: "匿名目标用户",
      linkedGateId: gateId,
      linkedTaskId: gate.tasks[0].id,
      tags: [],
      stance: "support",
      strength: "strong",
      createdAt: `2026-07-${20 + index}T00:00:00.000Z`,
    });
    project.decisions.push({
      id: `decision-${gateId}`,
      gateId,
      taskId: gate.tasks[0].id,
      question: `${gate.title}是否继续？`,
      options: "继续 / 调整 / 停止",
      choice: "继续",
      rationale: "强证据支持，同时保留限制",
      evidenceIds: [`evidence-${gateId}`],
      status: "active",
      outcome: "进入下一步后继续观察",
      createdAt: `2026-07-${20 + index}T00:00:00.000Z`,
    });
  });
  project.validationSessions.push({
    id: "session-1",
    participantAlias: "U01",
    segment: "目标用户",
    date: "2026-07-26",
    outcome: "success",
    durationMinutes: 2,
    observedBehavior: "用户不经讲解完成核心任务。",
    blocker: "",
    quote: "我知道下一步做什么。",
    consentConfirmed: true,
    excluded: false,
    exclusionReason: "",
    evidenceId: "evidence-release",
    iterationCycleId: "",
    phase: "baseline",
    createdAt: "2026-07-26T00:00:00.000Z",
    updatedAt: "2026-07-26T00:00:00.000Z",
  });
  project.launchExperiments.push({
    id: "experiment-1",
    title: "目标用户触达实验",
    hypothesis: "目标用户会完成核心动作",
    audience: "独立产品经理",
    channel: "定向邀请",
    action: "邀请试用并观察行为",
    successCriterion: "完成核心动作",
    plannedStart: "2026-07-27",
    plannedEnd: "2026-07-29",
    status: "concluded",
    result: "continue",
    exposureCount: 3,
    responseCount: 2,
    activationCount: 1,
    repeatCount: 1,
    observation: "一名用户完成并再次使用。",
    evidenceId: "evidence-release",
    decisionId: "decision-release",
    outcomeMetricId: "",
    outcomeMeasurementId: "",
    createdAt: "2026-07-27T00:00:00.000Z",
    updatedAt: "2026-07-29T00:00:00.000Z",
  });
  project.caseStudy.limitations = "样本较少，尚未证明长期留存和第二场景迁移。";
  project.caseStudy.next30Days = "换一个目标用户和约束场景重复完成闭环。";
  project.published = true;

  return state;
}

describe("ability evidence model", () => {
  it("keeps a self-assessed baseline at L0 until project evidence forms a closed loop", () => {
    const state = createClosedLoopState();
    state.project = null;
    const capability = buildFullstackCapability(state);

    expect(capability.stage).toMatchObject({
      id: "L0",
      title: "AI 工具使用者",
      status: "forming",
    });
    expect(capability.domains).toHaveLength(5);
    expect(capability.domains.every((domain) => domain.level === "unproven")).toBe(true);
    expect(capability.nextStage.id).toBe("L1");
    expect(capability.growthPlan[0]).toMatchObject({
      view: "home",
      domain: "产品判断",
    });
  });

  it("uses the chosen five-domain anchor as a growth direction without treating it as evidence", () => {
    const state = createClosedLoopState();
    state.project = null;
    state.profile!.diagnosis.anchorDomain = "build";
    state.profile!.diagnosis.domainBaselines = {
      product: 1,
      design: 0,
      build: 3,
      quality: 1,
      operate: 0,
    };

    const capability = buildFullstackCapability(state);

    expect(capability.domains.find((domain) => domain.isAnchor)?.id).toBe("build");
    expect(capability.anchorLabel).toBe("构建开发");
    expect(capability.domains.find((domain) => domain.id === "build")).toMatchObject({
      baseline: 3,
      level: "unproven",
      isAnchor: true,
    });
    expect(capability.stage.id).toBe("L0");
  });

  it("recognizes one evidenced closed loop as L1 but never upgrades a single project to L2", () => {
    const capability = buildFullstackCapability(createClosedLoopState());

    expect(capability.stage).toMatchObject({
      id: "L1",
      title: "闭环执行者",
      status: "supported",
    });
    expect(capability.nextStage.id).toBe("L2");
    expect(capability.domains.every((domain) => domain.level === "d1" || domain.level === "d2-signal")).toBe(true);
    expect(capability.domains.some((domain) => domain.level === "d2-signal")).toBe(true);
    expect(capability.spines.every((spine) => spine.status === "supported")).toBe(true);
    expect(capability.growthPlan.some((action) => action.detail.includes("第二场景"))).toBe(true);
  });

  it("exports the user-facing stage, five domains and growth plan instead of a second seven-dimension grade", () => {
    const markdown = buildAbilityMarkdown(createClosedLoopState());

    expect(markdown).toContain("当前阶段：L1 闭环执行者");
    expect(markdown).toContain("## 五域画像");
    expect(markdown).toContain("产品判断");
    expect(markdown).toContain("## 下一步成长计划");
    expect(markdown).not.toContain("自评基线：L4");
  });

  it("caps the stage and explains the gap when strong contradictory evidence is unresolved", () => {
    const state = createClosedLoopState();
    state.project!.evidence.push(
      {
        ...state.project!.evidence.find((item) => item.id === "evidence-release")!,
        id: "contradiction-1",
        title: "核心任务失败记录",
        stance: "contradict",
      },
      {
        ...state.project!.evidence.find((item) => item.id === "evidence-release")!,
        id: "contradiction-2",
        title: "重复使用未发生",
        stance: "contradict",
      },
    );

    const capability = buildFullstackCapability(state);

    expect(capability.stage.id).toBe("L0");
    expect(capability.domains.find((domain) => domain.id === "quality")?.level).toBe("conflicted");
    expect(capability.stageGaps).toContain("存在未解释的强反向证据");
    expect(capability.stageEvidence).not.toContain("五域均跨过 D1 协作线");
  });

});
