import { describe, expect, it } from "vitest";
import { addDecision, createProject, defaultProjectPlan } from "../../domain";
import {
  addOutcomeCheckpoint,
  buildOutcomeCsv,
  createOutcomeMetric,
  getOutcomeMetricSummary,
  removeOutcomeMetric,
  setOutcomeMeasurementExcluded,
} from "./outcome-model";

function createTestProject() {
  return createProject({
    title: "结果追踪项目",
    summary: "验证项目结果不会只依赖自由文本声明",
    plan: defaultProjectPlan(),
  });
}

function metricInput() {
  return {
    name: "独立恢复任务完成率",
    unit: "%",
    direction: "increase" as const,
    targetValue: 80,
    targetRationale: "至少八成目标用户独立完成，才值得继续扩大使用。",
    observationWindow: "发布后 14 天",
    baseline: {
      date: "2026-07-20",
      value: 33,
      sampleSize: 3,
      source: "首轮行为测试",
      note: "三名目标用户按同一任务与成功标准完成初始测试。",
    },
  };
}

describe("outcome ledger model", () => {
  it("locks a directional target and creates a traceable baseline evidence", () => {
    const project = createTestProject();
    const metric = createOutcomeMetric(project, metricInput());

    expect(metric.measurements).toHaveLength(1);
    expect(getOutcomeMetricSummary(metric)).toMatchObject({
      validCheckpointCount: 0,
      progress: 0,
      status: "baseline-only",
    });
    expect(project.evidence[0]).toMatchObject({
      title: "结果基线 · 独立恢复任务完成率",
      linkedTaskId: "release-story",
      stance: "neutral",
      strength: "strong",
    });
  });

  it("rejects a target that contradicts the declared improvement direction", () => {
    const project = createTestProject();
    expect(() => createOutcomeMetric(project, { ...metricInput(), targetValue: 20 })).toThrow("目标必须高于基线");
  });

  it("turns checkpoints into evidence and recalculates status when a measurement is excluded", () => {
    const project = createTestProject();
    const metric = createOutcomeMetric(project, metricInput());
    expect(() => addOutcomeCheckpoint(project, metric.id, {
      date: "2026-07-19",
      value: 50,
      sampleSize: 3,
      source: "错误日期记录",
      note: "检查点日期早于已经锁定的基线日期。",
    })).toThrow("不能早于基线日期");
    const checkpoint = addOutcomeCheckpoint(project, metric.id, {
      date: "2026-08-03",
      value: 100,
      sampleSize: 3,
      source: "改版后行为复测",
      note: "三名复测用户都按同一成功标准独立完成核心任务。",
    });

    expect(getOutcomeMetricSummary(metric)).toMatchObject({
      validCheckpointCount: 1,
      latest: { value: 100 },
      progress: 100,
      status: "target-met",
      targetMet: true,
    });
    expect(project.evidence.find((item) => item.id === checkpoint.evidenceId)).toMatchObject({
      stance: "support",
      strength: "strong",
    });

    project.gates.release.status = "pass";
    project.status = "completed";
    project.published = true;
    setOutcomeMeasurementExcluded(project, metric.id, checkpoint.id, true, "复测任务口径与基线不一致");
    expect(getOutcomeMetricSummary(metric)).toMatchObject({ validCheckpointCount: 0, status: "baseline-only" });
    expect(project.evidence.find((item) => item.id === checkpoint.evidenceId)?.strength).toBe("weak");
    expect(project.gates.release.status).toBe("revise");
    expect(project.published).toBe(false);
    setOutcomeMeasurementExcluded(project, metric.id, checkpoint.id, false);
    expect(getOutcomeMetricSummary(metric).status).toBe("target-met");
  });

  it("removes linked evidence safely and exports measurements with their source", () => {
    const project = createTestProject();
    const metric = createOutcomeMetric(project, metricInput());
    addOutcomeCheckpoint(project, metric.id, {
      date: "2026-08-03",
      value: 70,
      sampleSize: 5,
      source: "两周追踪表",
      note: "五名用户中部分用户在第二周仍能独立恢复任务。",
    });
    addDecision(project, {
      gateId: "release",
      taskId: "release-story",
      question: "是否扩大试用？",
      options: "扩大 / 保持",
      choice: "保持当前范围",
      rationale: "结果尚未达到预设目标，继续验证而不扩大范围。",
      evidenceIds: metric.measurements.map((item) => item.evidenceId),
      outcome: "",
    });

    expect(buildOutcomeCsv(project)).toContain("两周追踪表");
    removeOutcomeMetric(project, metric.id);
    expect(project.outcomeMetrics).toEqual([]);
    expect(project.evidence).toEqual([]);
    expect(project.decisions[0]).toMatchObject({ evidenceIds: [], status: "draft" });
  });
});
