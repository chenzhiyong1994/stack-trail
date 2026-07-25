import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  Download,
  Flag,
  Plus,
  RotateCcw,
  Target,
  Trash2,
  X,
} from "lucide-react";
import { getLocalDateInputValue, type AppState, type OutcomeDirection } from "../../domain";
import type { UpdateState } from "../../components/shared";
import {
  addOutcomeCheckpoint,
  buildOutcomeCsv,
  createOutcomeMetric,
  getOutcomeMetricSummary,
  removeOutcomeMetric,
  setOutcomeMeasurementExcluded,
} from "./outcome-model";
import "./outcome-tracker.css";

const statusLabels = {
  "baseline-only": "等待结果检查点",
  improving: "朝目标改善",
  "target-met": "达到目标",
  unchanged: "暂未变化",
  regressed: "结果回退",
};

const emptyMetricForm = () => ({
  name: "",
  unit: "%",
  direction: "increase" as OutcomeDirection,
  targetValue: 0,
  targetRationale: "",
  observationWindow: "",
  baseline: {
    date: getLocalDateInputValue(),
    value: 0,
    sampleSize: 0,
    source: "",
    note: "",
  },
});

const emptyCheckpoint = () => ({
  date: getLocalDateInputValue(),
  value: 0,
  sampleSize: 0,
  source: "",
  note: "",
});

export function OutcomeTracker({ state, updateState }: { state: AppState; updateState: UpdateState }) {
  const project = state.project!;
  const [metricFormOpen, setMetricFormOpen] = useState(false);
  const [metricForm, setMetricForm] = useState(emptyMetricForm);
  const [checkpointMetricId, setCheckpointMetricId] = useState("");
  const [checkpointForm, setCheckpointForm] = useState(emptyCheckpoint);
  const [deleteConfirmId, setDeleteConfirmId] = useState("");
  const [error, setError] = useState("");
  const summaries = project.outcomeMetrics.map((metric) => ({ metric, summary: getOutcomeMetricSummary(metric) }));
  const checkpointCount = project.outcomeMetrics.reduce(
    (total, metric) => total + metric.measurements.filter((item) => item.kind === "checkpoint" && !item.excluded).length,
    0,
  );
  const targetMetCount = summaries.filter(({ summary }) => summary.targetMet).length;

  const exportCsv = () => {
    const blob = new Blob([`\uFEFF${buildOutcomeCsv(project)}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${project.title.replace(/[\\/:*?"<>|]/g, "-")}-outcomes.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const saveMetric = () => {
    try {
      updateState((draft) => { createOutcomeMetric(draft.project!, metricForm); });
      setMetricForm(emptyMetricForm());
      setMetricFormOpen(false);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "无法建立结果指标");
    }
  };

  const saveCheckpoint = (metricId: string) => {
    try {
      updateState((draft) => { addOutcomeCheckpoint(draft.project!, metricId, checkpointForm); });
      setCheckpointForm(emptyCheckpoint());
      setCheckpointMetricId("");
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "无法保存结果检查点");
    }
  };

  return (
    <div className="outcome-tracker">
      <section className="outcome-hero">
        <div><span className="eyebrow">OUTCOME LEDGER</span><h2>把“效果不错”拆成能复查的结果证据</h2><p>每个指标先锁定口径、观察窗口、基线和目标，再记录带样本量与来源的检查点。最多保留三个真正决定项目成败的指标。</p></div>
        <div><button className="secondary" disabled={!project.outcomeMetrics.length} onClick={exportCsv}><Download size={15} /> 导出 CSV</button><button className="primary" disabled={project.outcomeMetrics.length >= 3} onClick={() => { setMetricFormOpen(true); setError(""); }}><Plus size={15} /> 建立结果指标</button></div>
      </section>

      <section className="outcome-summary" aria-label="结果指标汇总">
        <article><strong>{project.outcomeMetrics.length}<small>/3</small></strong><span>核心指标</span></article>
        <article><strong>{checkpointCount}</strong><span>有效检查点</span></article>
        <article className="met"><strong>{targetMetCount}</strong><span>达到目标</span></article>
        <article><strong>{project.outcomeMetrics.length - targetMetCount}</strong><span>仍需观察</span></article>
      </section>

      {metricFormOpen ? (
        <section className="outcome-form">
          <header><div><span className="eyebrow">NEW METRIC</span><h3>固定结果口径与改动前基线</h3></div><button aria-label="关闭结果指标表单" onClick={() => setMetricFormOpen(false)}><X size={18} /></button></header>
          <div className="outcome-form-grid">
            <label>指标名称<input value={metricForm.name} onChange={(event) => setMetricForm({ ...metricForm, name: event.target.value })} placeholder="例如：独立恢复任务完成率" /></label>
            <label>单位<input value={metricForm.unit} onChange={(event) => setMetricForm({ ...metricForm, unit: event.target.value })} placeholder="%、分钟、次" /></label>
            <label>改善方向<select value={metricForm.direction} onChange={(event) => setMetricForm({ ...metricForm, direction: event.target.value as OutcomeDirection })}><option value="increase">越高越好</option><option value="decrease">越低越好</option></select></label>
            <label>基线数值<input type="number" value={metricForm.baseline.value} onChange={(event) => setMetricForm({ ...metricForm, baseline: { ...metricForm.baseline, value: Number(event.target.value) } })} /></label>
            <label>目标数值<input type="number" value={metricForm.targetValue} onChange={(event) => setMetricForm({ ...metricForm, targetValue: Number(event.target.value) })} /></label>
            <label>基线日期<input type="date" value={metricForm.baseline.date} onChange={(event) => setMetricForm({ ...metricForm, baseline: { ...metricForm.baseline, date: event.target.value } })} /></label>
            <label>基线样本量<input type="number" min={1} value={metricForm.baseline.sampleSize || ""} onChange={(event) => setMetricForm({ ...metricForm, baseline: { ...metricForm.baseline, sampleSize: Number(event.target.value) } })} /></label>
            <label>基线来源<input value={metricForm.baseline.source} onChange={(event) => setMetricForm({ ...metricForm, baseline: { ...metricForm.baseline, source: event.target.value } })} placeholder="测试轮次、数据表或记录位置" /></label>
            <label>观察窗口<input value={metricForm.observationWindow} onChange={(event) => setMetricForm({ ...metricForm, observationWindow: event.target.value })} placeholder="例如：发布后 14 天" /></label>
            <label className="full">目标依据<textarea value={metricForm.targetRationale} onChange={(event) => setMetricForm({ ...metricForm, targetRationale: event.target.value })} placeholder="为什么这个变化幅度才算值得继续？" /></label>
            <label className="full">基线测量说明<textarea value={metricForm.baseline.note} onChange={(event) => setMetricForm({ ...metricForm, baseline: { ...metricForm.baseline, note: event.target.value } })} placeholder="说明任务、口径、样本和当前限制，避免以后换口径后仍做前后比较。" /></label>
          </div>
          {error ? <p className="outcome-error" role="alert">{error}</p> : null}
          <button className="primary" onClick={saveMetric}>保存口径并生成基线证据</button>
        </section>
      ) : null}

      <section className="outcome-metric-list">
        {summaries.length ? summaries.map(({ metric, summary }) => {
          const isCheckpointOpen = checkpointMetricId === metric.id;
          return (
            <article className={`outcome-card ${summary.status}`} key={metric.id}>
              <header><div><span>{statusLabels[summary.status]}</span><h3>{metric.name}</h3><small>{metric.observationWindow} · {metric.direction === "increase" ? "越高越好" : "越低越好"}</small></div><em>{summary.progress}% 目标进度</em></header>
              <div className="outcome-comparison">
                <div><small>基线</small><strong>{summary.baseline.value}<sup>{metric.unit}</sup></strong><span>{summary.baseline.date} · n={summary.baseline.sampleSize}</span></div>
                <ArrowRight size={20} />
                <div><small>最新</small><strong>{summary.latest.value}<sup>{metric.unit}</sup></strong><span>{summary.validCheckpointCount ? `${summary.latest.date} · n=${summary.latest.sampleSize}` : "等待检查点"}</span></div>
                <div><small>目标</small><strong>{metric.targetValue}<sup>{metric.unit}</sup></strong><span>{metric.targetRationale}</span></div>
              </div>
              <div className="outcome-progress"><i style={{ width: `${summary.progress}%` }} /><span>{summary.change >= 0 ? "+" : ""}{summary.change}{metric.unit}</span></div>
              <div className="outcome-measurements">
                {metric.measurements.map((measurement) => (
                  <div className={measurement.excluded ? "excluded" : ""} key={measurement.id}>
                    <span>{measurement.kind === "baseline" ? <Flag size={13} /> : <BarChart3 size={13} />}</span>
                    <div><strong>{measurement.kind === "baseline" ? "基线" : "检查点"} · {measurement.value}{metric.unit}</strong><small>{measurement.date} · n={measurement.sampleSize} · {measurement.source}</small><p>{measurement.note}</p>{measurement.excluded ? <em>已排除：{measurement.exclusionReason}</em> : null}</div>
                    {measurement.kind === "checkpoint" ? <button onClick={() => updateState((draft) => setOutcomeMeasurementExcluded(draft.project!, metric.id, measurement.id, !measurement.excluded))}>{measurement.excluded ? <><RotateCcw size={12} />恢复</> : "排除"}</button> : <Check size={14} />}
                  </div>
                ))}
              </div>
              {isCheckpointOpen ? (
                <div className="checkpoint-form">
                  <label>日期<input type="date" value={checkpointForm.date} onChange={(event) => setCheckpointForm({ ...checkpointForm, date: event.target.value })} /></label>
                  <label>测量值<input type="number" value={checkpointForm.value} onChange={(event) => setCheckpointForm({ ...checkpointForm, value: Number(event.target.value) })} /></label>
                  <label>样本量<input type="number" min={1} value={checkpointForm.sampleSize || ""} onChange={(event) => setCheckpointForm({ ...checkpointForm, sampleSize: Number(event.target.value) })} /></label>
                  <label>来源<input value={checkpointForm.source} onChange={(event) => setCheckpointForm({ ...checkpointForm, source: event.target.value })} /></label>
                  <label className="full">测量说明<textarea value={checkpointForm.note} onChange={(event) => setCheckpointForm({ ...checkpointForm, note: event.target.value })} placeholder="保持同一口径，记录样本变化、异常与不可归因部分。" /></label>
                  <button onClick={() => { setCheckpointMetricId(""); setCheckpointForm(emptyCheckpoint()); }}>取消</button><button className="primary" onClick={() => saveCheckpoint(metric.id)}>保存检查点并生成证据</button>
                </div>
              ) : null}
              <footer>
                {deleteConfirmId === metric.id ? <div className="outcome-delete-confirm"><AlertTriangle size={14} /><span>将同时移除 {metric.measurements.length} 条测量证据。</span><button onClick={() => setDeleteConfirmId("")}>取消</button><button onClick={() => { updateState((draft) => removeOutcomeMetric(draft.project!, metric.id)); setDeleteConfirmId(""); }}>确认移除</button></div> : <button className="delete" onClick={() => setDeleteConfirmId(metric.id)}><Trash2 size={13} /> 移除指标</button>}
                <button className="primary" onClick={() => { setCheckpointMetricId(metric.id); setCheckpointForm(emptyCheckpoint()); setError(""); }}><Plus size={14} /> 记录结果检查点</button>
              </footer>
            </article>
          );
        }) : <div className="outcome-empty"><Target size={34} /><strong>还没有可验证的结果指标</strong><p>从一个真正会改变项目去留的指标开始，不要把交付数量、页面访问或主观满意度默认当成结果。</p></div>}
      </section>
      {error && !metricFormOpen ? <p className="outcome-error" role="alert">{error}</p> : null}
    </div>
  );
}
