import {
  addEvidence,
  invalidateGateAndDownstream,
  recordActivity,
  type MainProject,
  type OutcomeDirection,
  type OutcomeMeasurement,
  type OutcomeMetric,
} from "../../domain";

export interface OutcomeMetricInput {
  name: string;
  unit: string;
  direction: OutcomeDirection;
  targetValue: number;
  targetRationale: string;
  observationWindow: string;
  baseline: OutcomeMeasurementInput;
}

export interface OutcomeMeasurementInput {
  date: string;
  value: number;
  sampleSize: number;
  source: string;
  note: string;
}

export type OutcomeStatus = "baseline-only" | "improving" | "target-met" | "unchanged" | "regressed";

export interface OutcomeMetricSummary {
  baseline: OutcomeMeasurement;
  latest: OutcomeMeasurement;
  validCheckpointCount: number;
  change: number;
  progress: number;
  status: OutcomeStatus;
  targetMet: boolean;
}

function assertMeasurement(input: OutcomeMeasurementInput): void {
  if (
    !input.date ||
    !Number.isFinite(input.value) ||
    input.sampleSize < 1 ||
    input.source.trim().length < 2 ||
    input.note.trim().length < 10
  ) {
    throw new Error("测量记录需要日期、有限数值、样本量、可定位来源和至少 10 字说明");
  }
}

function measurementEvidenceNote(
  metric: Pick<OutcomeMetric, "name" | "unit" | "observationWindow">,
  input: OutcomeMeasurementInput,
  kind: OutcomeMeasurement["kind"],
): string {
  return [
    `指标：${metric.name}`,
    `记录类型：${kind === "baseline" ? "改动前基线" : "结果检查点"}`,
    `测量值：${input.value} ${metric.unit}；样本量 ${input.sampleSize}。`,
    `观察窗口：${metric.observationWindow}`,
    `测量说明：${input.note.trim()}`,
  ].join("\n");
}

function createMeasurement(
  project: MainProject,
  metric: Pick<OutcomeMetric, "id" | "name" | "unit" | "observationWindow">,
  input: OutcomeMeasurementInput,
  kind: OutcomeMeasurement["kind"],
  stance: "support" | "contradict" | "neutral",
): OutcomeMeasurement {
  assertMeasurement(input);
  const now = new Date().toISOString();
  const evidence = addEvidence(project, {
    title: `${kind === "baseline" ? "结果基线" : "结果检查点"} · ${metric.name}`,
    type: "test",
    url: "",
    note: measurementEvidenceNote(metric, input, kind),
    source: input.source.trim(),
    linkedGateId: "release",
    linkedTaskId: "release-story",
    tags: ["结果指标", kind === "baseline" ? "基线" : "检查点", metric.name],
    stance,
    strength: "strong",
    createdAt: now,
  });
  return {
    id: crypto.randomUUID(),
    kind,
    date: input.date,
    value: input.value,
    sampleSize: Math.round(input.sampleSize),
    source: input.source.trim(),
    note: input.note.trim(),
    evidenceId: evidence.id,
    excluded: false,
    exclusionReason: "",
    createdAt: now,
  };
}

export function createOutcomeMetric(project: MainProject, input: OutcomeMetricInput): OutcomeMetric {
  assertMeasurement(input.baseline);
  if (project.outcomeMetrics.length >= 3) throw new Error("首轮最多保留 3 个核心结果指标");
  if (
    input.name.trim().length < 2 ||
    !input.unit.trim() ||
    input.targetRationale.trim().length < 10 ||
    input.observationWindow.trim().length < 5
  ) {
    throw new Error("结果指标需要名称、单位、目标依据和明确观察窗口");
  }
  const targetDirectionValid =
    input.direction === "increase"
      ? input.targetValue > input.baseline.value
      : input.targetValue < input.baseline.value;
  if (!targetDirectionValid) {
    throw new Error(input.direction === "increase" ? "增长指标的目标必须高于基线" : "下降指标的目标必须低于基线");
  }

  const now = new Date().toISOString();
  const metric: OutcomeMetric = {
    id: crypto.randomUUID(),
    name: input.name.trim(),
    unit: input.unit.trim(),
    direction: input.direction,
    targetValue: input.targetValue,
    targetRationale: input.targetRationale.trim(),
    observationWindow: input.observationWindow.trim(),
    baselineMeasurementId: "",
    measurements: [],
    createdAt: now,
    updatedAt: now,
  };
  const baseline = createMeasurement(project, metric, input.baseline, "baseline", "neutral");
  metric.baselineMeasurementId = baseline.id;
  metric.measurements.push(baseline);
  project.outcomeMetrics.unshift(metric);
  project.published = false;
  recordActivity(project, {
    type: "outcome",
    label: `建立结果指标：${metric.name}`,
    detail: `基线 ${baseline.value}${metric.unit} → 目标 ${metric.targetValue}${metric.unit}`,
    gateId: "release",
    taskId: "release-story",
    createdAt: now,
  });
  return metric;
}

export function getOutcomeMetricSummary(metric: OutcomeMetric): OutcomeMetricSummary {
  const baseline =
    metric.measurements.find((measurement) => measurement.id === metric.baselineMeasurementId) ??
    metric.measurements.find((measurement) => measurement.kind === "baseline");
  if (!baseline) throw new Error("结果指标缺少基线");
  const checkpoints = metric.measurements
    .filter((measurement) => measurement.kind === "checkpoint" && !measurement.excluded)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  const latest = checkpoints.at(-1) ?? baseline;
  const directionSign = metric.direction === "increase" ? 1 : -1;
  const targetDistance = (metric.targetValue - baseline.value) * directionSign;
  const actualDistance = (latest.value - baseline.value) * directionSign;
  const progress = targetDistance > 0
    ? Math.round(Math.min(100, Math.max(0, (actualDistance / targetDistance) * 100)))
    : 0;
  const targetMet = targetDistance > 0 && (latest.value - metric.targetValue) * directionSign >= 0;
  const status: OutcomeStatus =
    !checkpoints.length
      ? "baseline-only"
      : targetMet
        ? "target-met"
        : actualDistance > 0
          ? "improving"
          : actualDistance < 0
            ? "regressed"
            : "unchanged";
  return {
    baseline,
    latest,
    validCheckpointCount: checkpoints.length,
    change: latest.value - baseline.value,
    progress,
    status,
    targetMet,
  };
}

export function addOutcomeCheckpoint(
  project: MainProject,
  metricId: string,
  input: OutcomeMeasurementInput,
): OutcomeMeasurement {
  const metric = project.outcomeMetrics.find((item) => item.id === metricId);
  if (!metric) throw new Error("结果指标不存在");
  assertMeasurement(input);
  const summary = getOutcomeMetricSummary(metric);
  if (input.date < summary.baseline.date) throw new Error("结果检查点日期不能早于基线日期");
  const directionSign = metric.direction === "increase" ? 1 : -1;
  const movement = (input.value - summary.baseline.value) * directionSign;
  const measurement = createMeasurement(
    project,
    metric,
    input,
    "checkpoint",
    movement > 0 ? "support" : movement < 0 ? "contradict" : "neutral",
  );
  metric.measurements.push(measurement);
  metric.updatedAt = measurement.createdAt;
  recordActivity(project, {
    type: "outcome",
    label: `记录结果检查点：${metric.name}`,
    detail: `${measurement.value}${metric.unit} · 样本 ${measurement.sampleSize}`,
    gateId: "release",
    taskId: "release-story",
    createdAt: measurement.createdAt,
  });
  return measurement;
}

export function setOutcomeMeasurementExcluded(
  project: MainProject,
  metricId: string,
  measurementId: string,
  excluded: boolean,
  reason = "",
): void {
  const metric = project.outcomeMetrics.find((item) => item.id === metricId);
  const measurement = metric?.measurements.find((item) => item.id === measurementId);
  if (!metric || !measurement || measurement.kind === "baseline") return;
  measurement.excluded = excluded;
  measurement.exclusionReason = excluded ? reason.trim() || "测量口径或样本不符合当前指标定义" : "";
  const evidence = project.evidence.find((item) => item.id === measurement.evidenceId);
  if (evidence) {
    evidence.strength = excluded ? "weak" : "strong";
    evidence.tags = excluded
      ? [...new Set([...evidence.tags, "已排除"])]
      : evidence.tags.filter((tag) => tag !== "已排除");
  }
  metric.updatedAt = new Date().toISOString();
  if (project.gates.release.status === "pass") invalidateGateAndDownstream(project, "release");
  else project.published = false;
  recordActivity(project, {
    type: "outcome",
    label: `${excluded ? "排除" : "恢复"}结果检查点：${metric.name}`,
    detail: excluded ? measurement.exclusionReason : `${measurement.value}${metric.unit} 重新计入`,
    gateId: "release",
    taskId: "release-story",
  });
}

export function removeOutcomeMetric(project: MainProject, metricId: string): void {
  const metric = project.outcomeMetrics.find((item) => item.id === metricId);
  if (!metric) return;
  const evidenceIds = new Set(metric.measurements.map((measurement) => measurement.evidenceId));
  project.evidence = project.evidence.filter((item) => !evidenceIds.has(item.id));
  project.decisions.forEach((decision) => {
    decision.evidenceIds = decision.evidenceIds.filter((id) => !evidenceIds.has(id));
    if (decision.status === "active" && !decision.evidenceIds.length) decision.status = "draft";
  });
  project.outcomeMetrics = project.outcomeMetrics.filter((item) => item.id !== metricId);
  if (project.gates.release.status === "pass") invalidateGateAndDownstream(project, "release");
  else project.published = false;
  recordActivity(project, {
    type: "outcome",
    label: `移除结果指标：${metric.name}`,
    detail: `移除 ${metric.measurements.length} 条关联测量证据；其他项目材料保持不变`,
    gateId: "release",
    taskId: "release-story",
  });
}

function escapeCsv(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function buildOutcomeCsv(project: MainProject): string {
  const rows = [["指标", "方向", "单位", "目标", "观察窗口", "类型", "日期", "数值", "样本量", "来源", "说明", "是否排除"]];
  project.outcomeMetrics.forEach((metric) => {
    metric.measurements.forEach((measurement) => {
      rows.push([
        metric.name,
        metric.direction === "increase" ? "提升" : "降低",
        metric.unit,
        String(metric.targetValue),
        metric.observationWindow,
        measurement.kind === "baseline" ? "基线" : "检查点",
        measurement.date,
        String(measurement.value),
        String(measurement.sampleSize),
        measurement.source,
        measurement.note,
        measurement.excluded ? "是" : "否",
      ]);
    });
  });
  return rows.map((row) => row.map(escapeCsv).join(",")).join("\n");
}
