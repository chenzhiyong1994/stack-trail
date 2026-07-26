import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  createInitialState,
  createProject,
  defaultProjectPlan,
  gateOrder,
  type AppState,
  type EvidenceItem,
  type ValidationSession,
} from "./domain";
import { migrateState } from "./storage";

const createdAt = "2026-07-26T00:00:00.000Z";
const evidenceIds = [
  "session-e-0",
  "session-e-1",
  "session-e-2",
  "session-e-3",
  "session-e-4",
  "session-e-5",
  "metric-baseline-e",
  "metric-checkpoint-e",
  "iteration-conclusion-e",
  "decision-e",
];
const sessionIds = Array.from({ length: 6 }, (_, index) => `session-${index}`);

function evidence(id: string, taskId = "release-test"): EvidenceItem {
  return {
    id,
    title: `证据 ${id}`,
    type: "test",
    url: "",
    note: "可回查的用户行为、测量来源和判断变化记录。",
    source: "状态图压力测试",
    linkedGateId: taskId.startsWith("topic") ? "topic" : "release",
    linkedTaskId: taskId,
    tags: ["状态图"],
    stance: "support",
    strength: "strong",
    createdAt,
  };
}

function session(index: number): ValidationSession {
  const followup = index >= 3;
  return {
    id: sessionIds[index],
    participantAlias: `U0${index + 1}`,
    segment: "独立产品经理",
    date: `2026-07-${20 + index}`,
    outcome: followup ? "success" : index === 0 ? "blocked" : "partial",
    durationMinutes: 6 - Math.min(index, 4),
    observedBehavior: "参与者在不经讲解的情况下完成核心任务，并留下可回放的行为步骤。",
    blocker: index === 0 ? "入口难以识别" : "",
    quote: "",
    consentConfirmed: true,
    excluded: false,
    exclusionReason: "",
    evidenceId: `session-e-${index}`,
    iterationCycleId: followup ? "cycle-1" : "",
    phase: followup ? "followup" : "baseline",
    createdAt,
    updatedAt: createdAt,
  };
}

function createGraphState(): AppState {
  const state = createInitialState();
  const project = createProject({
    title: "状态图压力测试",
    summary: "验证跨功能引用和结论状态在损坏、迁移和恢复后仍然一致。",
    plan: {
      ...defaultProjectPlan(),
      targetUser: "利用碎片时间完成独立项目的产品经理",
      targetOutcome: "刷新后可以继续唯一下一步",
    },
  });
  state.project = project;
  project.evidence = [
    ...Array.from({ length: 6 }, (_, index) => evidence(`session-e-${index}`, index >= 3 ? "release-iterate" : "release-test")),
    evidence("metric-baseline-e", "release-story"),
    evidence("metric-checkpoint-e", "release-story"),
    evidence("iteration-conclusion-e", "release-iterate"),
    evidence("decision-e", "topic-challenge"),
  ];
  project.validationSessions = Array.from({ length: 6 }, (_, index) => session(index));
  project.decisions = [{
    id: "decision-1",
    gateId: "release",
    taskId: "release-iterate",
    question: "是否提升恢复入口？",
    options: "继续 / 调整",
    choice: "提升恢复入口",
    rationale: "三场基线存在重复阻碍。",
    evidenceIds: ["decision-e", "session-e-0", "session-e-1", "session-e-2"],
    status: "active",
    outcome: "复测达到阈值",
    createdAt,
  }];
  project.iterationCycles = [{
    id: "cycle-1",
    title: "恢复入口改版",
    decisionId: "decision-1",
    baselineSessionIds: sessionIds.slice(0, 3),
    followupSessionIds: sessionIds.slice(3),
    changeSummary: "只提升上次任务和唯一继续动作，不改变其他产品流程。",
    targetDelta: 20,
    status: "concluded",
    result: "improved",
    reflection: "复测达到阈值，但样本仍需扩大并观察重复使用。",
    conclusionEvidenceId: "iteration-conclusion-e",
    createdAt,
    updatedAt: createdAt,
  }];
  project.outcomeMetrics = [{
    id: "metric-1",
    name: "独立恢复完成率",
    unit: "%",
    direction: "increase",
    targetValue: 80,
    targetRationale: "达到八成才扩大验证。",
    observationWindow: "改版后两周",
    baselineMeasurementId: "measurement-0",
    measurements: [{
      id: "measurement-0",
      kind: "baseline",
      date: "2026-07-20",
      value: 33,
      sampleSize: 3,
      source: "初始测试",
      note: "三名参与者使用同一任务口径。",
      evidenceId: "metric-baseline-e",
      excluded: false,
      exclusionReason: "",
      createdAt,
    }, {
      id: "measurement-1",
      kind: "checkpoint",
      date: "2026-07-26",
      value: 100,
      sampleSize: 3,
      source: "改版复测",
      note: "三名参与者使用同一任务口径。",
      evidenceId: "metric-checkpoint-e",
      excluded: false,
      exclusionReason: "",
      createdAt,
    }],
    createdAt,
    updatedAt: createdAt,
  }];
  project.weeklyReviews = [{
    id: "review-1",
    week: 1,
    accomplished: "完成基线和复测",
    blocker: "",
    nextFocus: "扩大样本",
    taskIds: ["release-test", "release-iterate"],
    evidenceIds: ["session-e-0", "iteration-conclusion-e"],
    decisionIds: ["decision-1"],
    createdAt,
    updatedAt: createdAt,
  }];
  project.weeklyMissions = [{
    id: "mission-1",
    week: 1,
    outcome: "完成恢复入口改版并留下可回查证据",
    priorityTaskIds: ["release-test", "release-iterate"],
    evidenceTarget: "补齐改版前后行为证据",
    risk: "不扩大到账号和多人场景",
    createdAt,
    updatedAt: createdAt,
  }];
  project.workSessions = [{
    id: "work-session-1",
    week: 1,
    gateId: "release",
    taskId: "release-iterate",
    goal: "完成恢复入口改版",
    doneDefinition: "形成改版成果、证据和下一动作",
    plannedMinutes: 60,
    actualMinutes: 55,
    outcome: "完成恢复入口改版并进入复测。",
    blocker: "",
    nextAction: "补齐三场改版后测试",
    status: "completed",
    evidenceIds: ["iteration-conclusion-e"],
    decisionIds: ["decision-1"],
    startedAt: createdAt,
    endedAt: createdAt,
  }];
  project.launchExperiments = [{
    id: "launch-experiment-1",
    title: "恢复入口私域实验",
    hypothesis: "如果在真实恢复场景发送入口，目标用户会完成核心任务",
    audience: "三位独立产品经理",
    channel: "微信私聊",
    action: "发送恢复入口并观察独立完成行为",
    successCriterion: "至少两人完成并有一人重复使用",
    plannedStart: "2026-07-20",
    plannedEnd: "2026-07-26",
    status: "concluded",
    result: "continue",
    exposureCount: 3,
    responseCount: 3,
    activationCount: 3,
    repeatCount: 2,
    observation: "三位用户均完成核心任务，其中两位在一周内再次使用。",
    evidenceId: "iteration-conclusion-e",
    decisionId: "decision-1",
    outcomeMetricId: "metric-1",
    outcomeMeasurementId: "measurement-1",
    createdAt,
    updatedAt: createdAt,
  }];
  project.commercializationGate = {
    signals: project.commercializationGate.signals.map((signal) => ({
      ...signal,
      status: "supported",
      claim: "三位真实用户在同一口径下形成了可定位的支持证据。",
      evidenceIds: ["iteration-conclusion-e"],
    })),
    nextTest: "继续进行不收款的报价访谈，验证价格敏感区间",
    updatedAt: createdAt,
  };
  project.careerTarget = {
    roleTitle: "产品经理",
    companyStage: "成长型团队",
    productDomain: "效率工具",
    roleFocus: ["全链路交付", "用户验证"],
    jobDescription: "负责从用户研究、产品交付到上线后验证的完整产品工作。",
    proofPriority: "证明独立完成证据驱动迭代的能力",
    updatedAt: createdAt,
  };
  project.defensePractices = [{
    id: "practice-1",
    promptId: "changed-mind",
    question: "哪条证据真正改变了你的判断？",
    answer: "三场基线测试反复出现恢复入口问题，因此我把恢复入口改版放在其他优化之前。",
    evidenceIds: ["session-e-0", "iteration-conclusion-e"],
    confidence: "supported",
    reflection: "先讲行为证据，再讲优先级判断。",
    createdAt,
    updatedAt: createdAt,
  }];
  project.gates.release.checkHistory = [{
    id: "check-1",
    status: "pass",
    results: [],
    linkedEvidenceIds: ["iteration-conclusion-e", "metric-checkpoint-e"],
    completedTaskIds: ["release-test", "release-iterate", "release-story"],
    reflection: "结论可以回到原始测试和结果指标。",
    createdAt,
  }];
  gateOrder.forEach((gateId) => {
    project.gates[gateId].status = "pass";
    project.gates[gateId].passedAt = createdAt;
  });
  project.status = "completed";
  project.published = true;
  return state;
}

function expectReferenceIntegrity(state: AppState) {
  const project = state.project!;
  const allTaskIds = new Set(gateOrder.flatMap((gateId) => project.gates[gateId].tasks.map((task) => task.id)));
  const allEvidenceIds = new Set(project.evidence.map((item) => item.id));
  const allDecisionIds = new Set(project.decisions.map((item) => item.id));
  const allSessionIds = new Set(project.validationSessions.map((item) => item.id));

  project.evidence.forEach((item) => {
    expect(project.gates[item.linkedGateId].tasks.some((task) => task.id === item.linkedTaskId)).toBe(true);
  });
  project.validationSessions.forEach((item) => expect(allEvidenceIds.has(item.evidenceId)).toBe(true));
  project.outcomeMetrics.forEach((metric) => {
    expect(metric.measurements.some((item) => item.id === metric.baselineMeasurementId && item.kind === "baseline")).toBe(true);
    metric.measurements.forEach((item) => expect(allEvidenceIds.has(item.evidenceId)).toBe(true));
  });
  project.decisions.forEach((item) => {
    expect(project.gates[item.gateId].tasks.some((task) => task.id === item.taskId)).toBe(true);
    item.evidenceIds.forEach((id) => expect(allEvidenceIds.has(id)).toBe(true));
    if (item.status === "active") expect(item.evidenceIds.length).toBeGreaterThan(0);
  });
  project.weeklyReviews.forEach((review) => {
    review.taskIds.forEach((id) => expect(allTaskIds.has(id)).toBe(true));
    review.evidenceIds.forEach((id) => expect(allEvidenceIds.has(id)).toBe(true));
    review.decisionIds.forEach((id) => expect(allDecisionIds.has(id)).toBe(true));
  });
  project.weeklyMissions.forEach((mission) => {
    expect(mission.priorityTaskIds.length).toBeGreaterThan(0);
    mission.priorityTaskIds.forEach((id) => expect(allTaskIds.has(id)).toBe(true));
  });
  project.workSessions.forEach((session) => {
    expect(project.gates[session.gateId].tasks.some((task) => task.id === session.taskId)).toBe(true);
    session.evidenceIds.forEach((id) => expect(allEvidenceIds.has(id)).toBe(true));
    session.decisionIds.forEach((id) => expect(allDecisionIds.has(id)).toBe(true));
  });
  expect(project.workSessions.filter((session) => session.status === "active").length).toBeLessThanOrEqual(1);
  project.launchExperiments.forEach((experiment) => {
    if (experiment.status === "concluded") {
      expect(allEvidenceIds.has(experiment.evidenceId)).toBe(true);
      expect(allDecisionIds.has(experiment.decisionId)).toBe(true);
      expect(project.decisions.find((item) => item.id === experiment.decisionId)?.status).toBe("active");
      if (experiment.outcomeMetricId) {
        const metric = project.outcomeMetrics.find((item) => item.id === experiment.outcomeMetricId);
        expect(metric?.measurements.some((measurement) => measurement.id === experiment.outcomeMeasurementId)).toBe(true);
      }
    }
  });
  expect(project.launchExperiments.filter((experiment) => experiment.status === "running").length).toBeLessThanOrEqual(1);
  project.commercializationGate.signals.forEach((signal) => {
    signal.evidenceIds.forEach((id) => expect(allEvidenceIds.has(id)).toBe(true));
    if (signal.status === "supported") {
      expect(signal.evidenceIds.some((id) => project.evidence.find((item) => item.id === id)?.strength === "strong")).toBe(true);
    }
  });
  project.defensePractices.forEach((practice) => {
    practice.evidenceIds.forEach((id) => expect(allEvidenceIds.has(id)).toBe(true));
    if (practice.confidence === "supported") expect(practice.evidenceIds.length).toBeGreaterThan(0);
  });
  gateOrder.forEach((gateId) => {
    project.gates[gateId].checkHistory.forEach((check) => {
      check.completedTaskIds.forEach((id) => expect(allTaskIds.has(id)).toBe(true));
      check.linkedEvidenceIds.forEach((id) => expect(allEvidenceIds.has(id)).toBe(true));
    });
  });
  project.iterationCycles.forEach((cycle) => {
    cycle.baselineSessionIds.forEach((id) => expect(allSessionIds.has(id)).toBe(true));
    cycle.followupSessionIds.forEach((id) => expect(allSessionIds.has(id)).toBe(true));
    expect(allDecisionIds.has(cycle.decisionId)).toBe(true);
    if (cycle.status === "concluded") {
      expect(cycle.baselineSessionIds.length).toBeGreaterThanOrEqual(3);
      expect(cycle.followupSessionIds.length).toBeGreaterThanOrEqual(3);
      expect(allEvidenceIds.has(cycle.conclusionEvidenceId)).toBe(true);
      expect(project.decisions.find((item) => item.id === cycle.decisionId)?.status).toBe("active");
    }
  });
  if (project.published) {
    expect(project.status).toBe("completed");
    expect(gateOrder.every((gateId) => project.gates[gateId].status === "pass")).toBe(true);
  }
}

describe("cross-feature state invariants", () => {
  it("repairs randomized dangling references and remains idempotent", () => {
    fc.assert(fc.property(
      fc.record({
        deletedEvidence: fc.subarray(evidenceIds),
        deletedSessions: fc.subarray(sessionIds),
        deleteDecision: fc.boolean(),
        corruptEvidenceTasks: fc.subarray(evidenceIds),
        corruptDecisionTask: fc.boolean(),
        corruptReviewReferences: fc.boolean(),
        corruptMissionReferences: fc.boolean(),
        corruptWorkSessionReferences: fc.boolean(),
        corruptLaunchReferences: fc.boolean(),
        corruptCommercialReferences: fc.boolean(),
        corruptCareerReferences: fc.boolean(),
        corruptCheckReferences: fc.boolean(),
        dropOutcomeBaseline: fc.boolean(),
      }),
      (damage) => {
        const raw = JSON.parse(JSON.stringify(createGraphState())) as AppState;
        const project = raw.project!;
        project.evidence = project.evidence.filter((item) => !damage.deletedEvidence.includes(item.id));
        project.validationSessions = project.validationSessions.filter((item) => !damage.deletedSessions.includes(item.id));
        if (damage.deleteDecision) project.decisions = [];
        project.evidence.forEach((item) => {
          if (damage.corruptEvidenceTasks.includes(item.id)) item.linkedTaskId = "missing-task";
        });
        if (damage.corruptDecisionTask && project.decisions[0]) project.decisions[0].taskId = "missing-task";
        if (damage.corruptReviewReferences) {
          project.weeklyReviews[0].taskIds.push("missing-task");
          project.weeklyReviews[0].evidenceIds.push("missing-evidence");
          project.weeklyReviews[0].decisionIds.push("missing-decision");
        }
        if (damage.corruptMissionReferences) {
          project.weeklyMissions[0].priorityTaskIds.push("missing-task");
        }
        if (damage.corruptWorkSessionReferences) {
          project.workSessions[0].taskId = "missing-task";
          project.workSessions[0].evidenceIds.push("missing-evidence");
          project.workSessions[0].decisionIds.push("missing-decision");
        }
        if (damage.corruptLaunchReferences) {
          project.launchExperiments[0].evidenceId = "missing-evidence";
          project.launchExperiments[0].decisionId = "missing-decision";
          project.launchExperiments[0].outcomeMetricId = "missing-metric";
          project.launchExperiments[0].outcomeMeasurementId = "missing-measurement";
        }
        if (damage.corruptCommercialReferences) {
          project.commercializationGate.signals[0].evidenceIds.push("missing-evidence");
        }
        if (damage.corruptCareerReferences) {
          project.defensePractices[0].evidenceIds = ["missing-evidence"];
          project.defensePractices[0].confidence = "supported";
        }
        if (damage.corruptCheckReferences) {
          project.gates.release.checkHistory[0].completedTaskIds.push("missing-task");
          project.gates.release.checkHistory[0].linkedEvidenceIds.push("missing-evidence");
        }
        if (damage.dropOutcomeBaseline) {
          project.outcomeMetrics[0].measurements = project.outcomeMetrics[0].measurements.filter((item) => item.kind !== "baseline");
        }

        const migrated = migrateState(raw);
        expectReferenceIntegrity(migrated);
        const migratedTwice = migrateState(JSON.parse(JSON.stringify(migrated)));
        expect(migratedTwice).toEqual(migrated);
      },
    ), { numRuns: 250, seed: 20260726 });
  });
});
