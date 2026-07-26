import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  CircleDollarSign,
  Download,
  FlaskConical,
  Layers3,
  Pause,
  Play,
  Plus,
  Radio,
  Save,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import type {
  AppState,
  CommercialSignal,
  CommercialSignalId,
  LaunchExperiment,
  LaunchExperimentResult,
} from "../../domain";
import type { UpdateState } from "../../components/shared";
import { downloadTextFile, safeDownloadStem } from "../../download";
import { useDialogFocus } from "../../hooks/useDialogFocus";
import {
  buildLaunchReportMarkdown,
  concludeLaunchExperiment,
  createLaunchExperiment,
  getCommercializationVerdict,
  getLaunchReadiness,
  removeBacklogExperiment,
  saveBusinessLoop,
  saveCommercializationGate,
  saveLaunchPlan,
  startLaunchExperiment,
  type LaunchExperimentConclusion,
} from "./launch-model";
import "./launch-lab.css";

const signalMeta: Record<CommercialSignalId, { index: string; title: string; question: string }> = {
  "repeat-use": { index: "01", title: "重复使用", question: "用户是否在没有提醒时再次回来？" },
  "willingness-to-pay": { index: "02", title: "付费意愿", question: "用户是否愿意用预算或明确代价交换？" },
  "cost-to-serve": { index: "03", title: "服务成本", question: "交付一位用户的时间与成本是否可承受？" },
  "repeatable-delivery": { index: "04", title: "可重复交付", question: "同一价值是否能在不同用户身上重复产生？" },
};

const resultLabel: Record<LaunchExperimentResult, string> = {
  pending: "待判断",
  continue: "继续",
  adjust: "调整",
  stop: "停止",
};

function ConclusionDialog({
  experiment,
  state,
  updateState,
  onClose,
}: {
  experiment: LaunchExperiment;
  state: AppState;
  updateState: UpdateState;
  onClose: () => void;
}) {
  const [form, setForm] = useState({
    result: "adjust" as Exclude<LaunchExperimentResult, "pending">,
    exposureCount: 0,
    responseCount: 0,
    activationCount: 0,
    repeatCount: 0,
    observation: "",
    outcomeMetricId: "",
    metricValue: 0,
    metricSource: `冷启动实验：${experiment.title}`,
    metricNote: "",
  });
  const [error, setError] = useState("");
  const dialogRef = useDialogFocus<HTMLElement>(onClose);
  const metrics = state.project?.outcomeMetrics ?? [];

  const submit = () => {
    const input: LaunchExperimentConclusion = {
      result: form.result,
      exposureCount: form.exposureCount,
      responseCount: form.responseCount,
      activationCount: form.activationCount,
      repeatCount: form.repeatCount,
      observation: form.observation,
      outcomeMetricId: form.outcomeMetricId || undefined,
      metricValue: form.outcomeMetricId ? form.metricValue : undefined,
      metricSource: form.outcomeMetricId ? form.metricSource : undefined,
      metricNote: form.outcomeMetricId ? form.metricNote : undefined,
    };
    try {
      updateState((draft) => concludeLaunchExperiment(draft.project!, experiment.id, input));
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "无法形成实验结论");
    }
  };

  return createPortal(
    <div className="launch-modal-overlay" role="presentation">
      <section className="launch-modal" role="dialog" aria-modal="true" aria-labelledby="experiment-conclusion-title" ref={dialogRef} tabIndex={-1}>
        <header>
          <div><span className="eyebrow">EXPERIMENT VERDICT</span><h2 id="experiment-conclusion-title">用事实决定继续、调整或停止</h2></div>
          <button aria-label="关闭实验结论" onClick={onClose}><X size={19} /></button>
        </header>
        <div className="launch-modal-context">
          <FlaskConical size={24} />
          <div><strong>{experiment.title}</strong><p>{experiment.hypothesis}</p></div>
        </div>
        {error ? <div className="launch-error" role="alert"><AlertTriangle size={15} />{error}</div> : null}
        <fieldset className="verdict-options">
          <legend>实验判断</legend>
          {(["continue", "adjust", "stop"] as const).map((result) => (
            <label key={result} className={form.result === result ? "active" : ""}>
              <input type="radio" name="experiment-result" value={result} checked={form.result === result} onChange={() => setForm({ ...form, result })} />
              <span>{resultLabel[result]}</span>
              <small>{result === "continue" ? "同方向扩大或复测" : result === "adjust" ? "改变受众、渠道或动作" : "保留反向证据，停止投入"}</small>
            </label>
          ))}
        </fieldset>
        <div className="funnel-inputs">
          <label>触达人数<input type="number" min={0} value={form.exposureCount} onChange={(event) => setForm({ ...form, exposureCount: Number(event.target.value) })} /></label>
          <label>响应人数<input type="number" min={0} value={form.responseCount} onChange={(event) => setForm({ ...form, responseCount: Number(event.target.value) })} /></label>
          <label>激活人数<input type="number" min={0} value={form.activationCount} onChange={(event) => setForm({ ...form, activationCount: Number(event.target.value) })} /></label>
          <label>重复使用人数<input type="number" min={0} value={form.repeatCount} onChange={(event) => setForm({ ...form, repeatCount: Number(event.target.value) })} /></label>
        </div>
        <label className="wide-field">事实观察<textarea value={form.observation} onChange={(event) => setForm({ ...form, observation: event.target.value })} placeholder="写行为、数量、时间和反例；不要只写“反馈很好”。" /></label>
        <div className="metric-sync">
          <div><BarChart3 size={18} /><span><strong>可选：同步到既有结果指标</strong><small>会自动新增一个有来源和样本量的结果检查点</small></span></div>
          <label>结果指标<select value={form.outcomeMetricId} onChange={(event) => setForm({ ...form, outcomeMetricId: event.target.value })}>
            <option value="">本次不同步</option>
            {metrics.map((metric) => <option value={metric.id} key={metric.id}>{metric.name}（{metric.unit}）</option>)}
          </select></label>
          {form.outcomeMetricId ? (
            <div className="metric-fields">
              <label>本次数值<input type="number" value={form.metricValue} onChange={(event) => setForm({ ...form, metricValue: Number(event.target.value) })} /></label>
              <label>数据来源<input value={form.metricSource} onChange={(event) => setForm({ ...form, metricSource: event.target.value })} /></label>
              <label className="wide-field">口径说明<textarea value={form.metricNote} onChange={(event) => setForm({ ...form, metricNote: event.target.value })} placeholder="说明数值如何计算、样本是谁。" /></label>
            </div>
          ) : null}
        </div>
        <footer>
          <span>保存后自动生成实验强/中等证据与证据化决策。</span>
          <button className="launch-primary" onClick={submit} disabled={form.observation.trim().length < 15}><Check size={16} /> 形成实验结论</button>
        </footer>
      </section>
    </div>,
    document.body,
  );
}

export function LaunchLab({ state, updateState }: { state: AppState; updateState: UpdateState }) {
  const project = state.project;
  if (!project) {
    return <div className="page"><p>请先建立个人主项目，再设计冷启动实验。</p></div>;
  }

  const [loopForm, setLoopForm] = useState(() => ({
    targetUser: project.businessLoop.targetUser,
    trigger: project.businessLoop.trigger,
    coreAction: project.businessLoop.coreAction,
    valueMoment: project.businessLoop.valueMoment,
    repeatSignal: project.businessLoop.repeatSignal,
    biggestRisk: project.businessLoop.biggestRisk,
  }));
  const [planForm, setPlanForm] = useState(() => ({
    goal: project.launchPlan.goal,
    audienceSource: project.launchPlan.audienceSource,
    channelRationale: project.launchPlan.channelRationale,
    constraints: project.launchPlan.constraints,
    weeks: project.launchPlan.weeks.map((week) => ({ ...week })),
  }));
  const [experimentOpen, setExperimentOpen] = useState(false);
  const [experimentForm, setExperimentForm] = useState({
    title: "",
    hypothesis: "",
    audience: project.businessLoop.targetUser || project.plan.targetUser,
    channel: "",
    action: "",
    successCriterion: "",
    plannedStart: new Date().toISOString().slice(0, 10),
    plannedEnd: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
  });
  const [conclusionId, setConclusionId] = useState("");
  const [commercialSignals, setCommercialSignals] = useState<CommercialSignal[]>(() =>
    project.commercializationGate.signals.map((signal) => ({ ...signal, evidenceIds: [...signal.evidenceIds] })),
  );
  const [nextTest, setNextTest] = useState(project.commercializationGate.nextTest);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const readiness = getLaunchReadiness(project);
  const commercialVerdict = getCommercializationVerdict(project.commercializationGate);
  const evidenceOptions = useMemo(
    () => [...project.evidence]
      .sort((a, b) => Number(b.strength === "strong") - Number(a.strength === "strong") || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 12),
    [project.evidence],
  );
  const sortedExperiments = useMemo(
    () => [...project.launchExperiments].sort((a, b) => {
      const rank = { running: 0, backlog: 1, concluded: 2 };
      return rank[a.status] - rank[b.status] || b.createdAt.localeCompare(a.createdAt);
    }),
    [project.launchExperiments],
  );
  const conclusionExperiment = project.launchExperiments.find((item) => item.id === conclusionId);

  const succeed = (message: string) => {
    setError("");
    setNotice(message);
  };
  const fail = (reason: unknown, fallback: string) => {
    setNotice("");
    setError(reason instanceof Error ? reason.message : fallback);
  };

  const updateWeek = (weekNumber: number, key: "objective" | "actions" | "successSignal", value: string) => {
    setPlanForm((current) => ({
      ...current,
      weeks: current.weeks.map((week) => week.week === weekNumber ? { ...week, [key]: value } : week),
    }));
  };
  const updateSignal = (id: CommercialSignalId, patch: Partial<CommercialSignal>) => {
    setCommercialSignals((current) => current.map((signal) => signal.id === id ? { ...signal, ...patch } : signal));
  };

  return (
    <div className="page launch-page">
      <header className="launch-hero">
        <div>
          <span className="eyebrow">COLD START / 30 DAYS</span>
          <h1>发布不是终点。<br />让第一批真实用户产生下一步。</h1>
          <p>把目标用户、触达动作、行为漏斗和继续/调整/停止判断串成一个可回查的业务闭环。</p>
        </div>
        <div className="launch-scoreboard">
          <span><strong>{readiness.concludedCount}</strong> 已结论实验</span>
          <span><strong>{readiness.runningCount}</strong> 运行中</span>
          <span><strong>{readiness.supportedCommercialSignals}/4</strong> 商业条件</span>
          <button onClick={() => downloadTextFile(`${safeDownloadStem(project.title)}-冷启动实验报告.md`, buildLaunchReportMarkdown(project))}><Download size={15} /> 导出实验报告</button>
        </div>
      </header>

      {notice ? <div className="launch-notice" role="status"><Check size={15} />{notice}</div> : null}
      {error ? <div className="launch-error" role="alert"><AlertTriangle size={15} />{error}</div> : null}

      <section className="loop-section">
        <div className="launch-section-head">
          <div><span className="eyebrow">01 / BUSINESS LOOP</span><h2>先画清价值如何开始、发生并重复</h2></div>
          <span className={readiness.loopComplete ? "complete-chip" : "draft-chip"}>{readiness.loopComplete ? "闭环已定义" : "仍有空白"}</span>
        </div>
        <div className="loop-grid">
          {([
            ["targetUser", "目标用户", "谁有这个高频问题？"],
            ["trigger", "触发时刻", "发生什么时他会主动寻找解法？"],
            ["coreAction", "核心动作", "用户必须完成哪个关键动作？"],
            ["valueMoment", "价值时刻", "什么时候用户明确感到问题被解决？"],
            ["repeatSignal", "重复信号", "什么行为说明价值值得再次使用？"],
            ["biggestRisk", "最大风险", "哪条未经验证假设最可能击穿闭环？"],
          ] as const).map(([key, label, hint], index) => (
            <label key={key}>
              <span><i>0{index + 1}</i><strong>{label}</strong></span>
              <textarea value={loopForm[key]} onChange={(event) => setLoopForm({ ...loopForm, [key]: event.target.value })} placeholder={hint} />
            </label>
          ))}
        </div>
        <button className="launch-primary" onClick={() => {
          try {
            updateState((draft) => saveBusinessLoop(draft.project!, loopForm));
            succeed("业务闭环画布已保存。");
          } catch (reason) {
            fail(reason, "无法保存业务闭环");
          }
        }}><Save size={16} /> 保存业务闭环</button>
      </section>

      <section className="launch-plan-section">
        <div className="launch-section-head">
          <div><span className="eyebrow">02 / 30-DAY FIELD PLAN</span><h2>把“运营一下”拆成四周可检查行动</h2></div>
          <span className={readiness.planComplete ? "complete-chip" : "draft-chip"}>{readiness.planComplete ? "计划已锁定" : "等待校准"}</span>
        </div>
        <div className="plan-context">
          <label>30 天唯一目标<textarea value={planForm.goal} onChange={(event) => setPlanForm({ ...planForm, goal: event.target.value })} /></label>
          <label>第一批用户从哪里来<textarea value={planForm.audienceSource} onChange={(event) => setPlanForm({ ...planForm, audienceSource: event.target.value })} placeholder="已有关系、行业社群、线下场景…" /></label>
          <label>为什么选择这个渠道<textarea value={planForm.channelRationale} onChange={(event) => setPlanForm({ ...planForm, channelRationale: event.target.value })} /></label>
          <label>投入与范围约束<textarea value={planForm.constraints} onChange={(event) => setPlanForm({ ...planForm, constraints: event.target.value })} /></label>
        </div>
        <div className="week-plan-grid">
          {planForm.weeks.map((week) => (
            <article key={week.week}>
              <header><span>W{String(week.week).padStart(2, "0")}</span><strong>{["找到首批用户", "跑通首次价值", "验证重复行为", "收束下一判断"][week.week - 1]}</strong></header>
              <label>本周目标<input value={week.objective} onChange={(event) => updateWeek(week.week, "objective", event.target.value)} /></label>
              <label>关键动作<textarea value={week.actions} onChange={(event) => updateWeek(week.week, "actions", event.target.value)} /></label>
              <label>成功信号<input value={week.successSignal} onChange={(event) => updateWeek(week.week, "successSignal", event.target.value)} /></label>
            </article>
          ))}
        </div>
        <button className="launch-primary" onClick={() => {
          try {
            updateState((draft) => saveLaunchPlan(draft.project!, planForm));
            succeed("30 天冷启动计划已锁定。");
          } catch (reason) {
            fail(reason, "无法保存冷启动计划");
          }
        }}><Save size={16} /> 锁定 30 天计划</button>
      </section>

      <section className="experiment-section">
        <div className="launch-section-head">
          <div><span className="eyebrow">03 / EXPERIMENT BACKLOG</span><h2>一次只跑一个能改变判断的实验</h2></div>
          <button className="launch-secondary" onClick={() => setExperimentOpen((value) => !value)}><Plus size={15} /> 新建运营实验</button>
        </div>
        {experimentOpen ? (
          <div className="experiment-builder">
            <label>实验名称<input value={experimentForm.title} onChange={(event) => setExperimentForm({ ...experimentForm, title: event.target.value })} /></label>
            <label className="wide-field">可证伪假设<textarea value={experimentForm.hypothesis} onChange={(event) => setExperimentForm({ ...experimentForm, hypothesis: event.target.value })} placeholder="如果对哪类人做什么，那么将观察到什么行为。" /></label>
            <label>受众<input value={experimentForm.audience} onChange={(event) => setExperimentForm({ ...experimentForm, audience: event.target.value })} /></label>
            <label>渠道<input value={experimentForm.channel} onChange={(event) => setExperimentForm({ ...experimentForm, channel: event.target.value })} /></label>
            <label className="wide-field">实验动作<textarea value={experimentForm.action} onChange={(event) => setExperimentForm({ ...experimentForm, action: event.target.value })} /></label>
            <label className="wide-field">成功标准<textarea value={experimentForm.successCriterion} onChange={(event) => setExperimentForm({ ...experimentForm, successCriterion: event.target.value })} /></label>
            <label>开始日期<input type="date" value={experimentForm.plannedStart} onChange={(event) => setExperimentForm({ ...experimentForm, plannedStart: event.target.value })} /></label>
            <label>结束日期<input type="date" value={experimentForm.plannedEnd} onChange={(event) => setExperimentForm({ ...experimentForm, plannedEnd: event.target.value })} /></label>
            <button className="launch-primary" onClick={() => {
              try {
                updateState((draft) => createLaunchExperiment(draft.project!, experimentForm));
                setExperimentOpen(false);
                setExperimentForm({ ...experimentForm, title: "", hypothesis: "", action: "", successCriterion: "" });
                succeed("实验已加入积压池。");
              } catch (reason) {
                fail(reason, "无法创建实验");
              }
            }}><Plus size={16} /> 加入实验积压池</button>
          </div>
        ) : null}
        <div className="experiment-list">
          {sortedExperiments.map((experiment) => (
            <article className={`experiment-card ${experiment.status}`} key={experiment.id}>
              <header>
                <span>{experiment.status === "running" ? <Radio size={16} /> : experiment.status === "concluded" ? <Check size={16} /> : <FlaskConical size={16} />}{experiment.status === "running" ? "运行中" : experiment.status === "concluded" ? resultLabel[experiment.result] : "积压池"}</span>
                <small>{experiment.plannedStart} → {experiment.plannedEnd}</small>
              </header>
              <h3>{experiment.title}</h3>
              <p>{experiment.hypothesis}</p>
              <dl><div><dt>受众</dt><dd>{experiment.audience}</dd></div><div><dt>渠道</dt><dd>{experiment.channel}</dd></div><div><dt>成功标准</dt><dd>{experiment.successCriterion}</dd></div></dl>
              {experiment.status === "concluded" ? (
                <div className="experiment-result">
                  <div><span>触达</span><strong>{experiment.exposureCount}</strong></div>
                  <ArrowRight size={14} />
                  <div><span>响应</span><strong>{experiment.responseCount}</strong></div>
                  <ArrowRight size={14} />
                  <div><span>激活</span><strong>{experiment.activationCount}</strong></div>
                  <ArrowRight size={14} />
                  <div><span>重复</span><strong>{experiment.repeatCount}</strong></div>
                  <p>{experiment.observation}</p>
                </div>
              ) : null}
              <footer>
                {experiment.status === "backlog" ? (
                  <>
                    <button onClick={() => {
                      try {
                        updateState((draft) => startLaunchExperiment(draft.project!, experiment.id));
                        succeed(`“${experiment.title}”已开始。`);
                      } catch (reason) {
                        fail(reason, "无法开始实验");
                      }
                    }}><Play size={15} /> 开始实验</button>
                    <button className="danger-action" aria-label={`移除实验：${experiment.title}`} onClick={() => {
                      try {
                        updateState((draft) => removeBacklogExperiment(draft.project!, experiment.id));
                      } catch (reason) {
                        fail(reason, "无法移除实验");
                      }
                    }}><Trash2 size={14} /></button>
                  </>
                ) : experiment.status === "running" ? (
                  <button className="finish-experiment" onClick={() => setConclusionId(experiment.id)}><Pause size={15} /> 结束并形成判断</button>
                ) : (
                  <span className="evidence-link"><Layers3 size={14} /> 已回写证据、决策{experiment.outcomeMeasurementId ? "与结果指标" : ""}</span>
                )}
              </footer>
            </article>
          ))}
          {!sortedExperiments.length ? <div className="experiment-empty"><FlaskConical size={26} /><strong>积压池还是空的</strong><p>从“最可能推翻业务闭环”的假设开始，不先堆渠道动作。</p></div> : null}
        </div>
      </section>

      <section className="commercial-gate-section">
        <div className="launch-section-head">
          <div><span className="eyebrow">04 / COMMERCIAL CONDITIONS</span><h2>商业化不是愿景，是四个有证据的条件</h2></div>
          <span className={`commercial-verdict ${commercialVerdict}`}>
            {commercialVerdict === "offer-test-ready" ? "可测试报价" : commercialVerdict === "conditions-forming" ? "条件形成中" : "尚不具备条件"}
          </span>
        </div>
        <div className="commercial-grid">
          {commercialSignals.map((signal) => {
            const meta = signalMeta[signal.id];
            return (
              <article key={signal.id} className={signal.status}>
                <header><span>{meta.index}</span><div><strong>{meta.title}</strong><small>{meta.question}</small></div></header>
                <label>当前状态<select value={signal.status} onChange={(event) => updateSignal(signal.id, { status: event.target.value as CommercialSignal["status"] })}>
                  <option value="untested">待验证</option>
                  <option value="insufficient">证据不足</option>
                  <option value="supported">已有支持</option>
                </select></label>
                <label>当前结论<textarea value={signal.claim} onChange={(event) => updateSignal(signal.id, { claim: event.target.value })} placeholder="写事实边界，不写愿景。" /></label>
                <fieldset>
                  <legend>关联证据</legend>
                  {evidenceOptions.map((evidence) => (
                    <label key={evidence.id}>
                      <input
                        type="checkbox"
                        checked={signal.evidenceIds.includes(evidence.id)}
                        onChange={(event) => updateSignal(signal.id, {
                          evidenceIds: event.target.checked
                            ? [...signal.evidenceIds, evidence.id]
                            : signal.evidenceIds.filter((id) => id !== evidence.id),
                        })}
                      />
                      <span><strong>{evidence.title}</strong><small>{evidence.strength === "strong" ? "强证据" : evidence.strength === "medium" ? "中等证据" : "弱证据"} · {evidence.source}</small></span>
                    </label>
                  ))}
                  {!evidenceOptions.length ? <p>完成运营实验或用户验证后，证据会出现在这里。</p> : null}
                </fieldset>
              </article>
            );
          })}
        </div>
        <div className="commercial-next">
          <CircleDollarSign size={24} />
          <label>商业化前下一项验证<textarea value={nextTest} onChange={(event) => setNextTest(event.target.value)} placeholder="例如：进行 5 次不收款报价访谈，验证价格敏感区间。" /></label>
          <button className="launch-primary" onClick={() => {
            try {
              updateState((draft) => saveCommercializationGate(draft.project!, commercialSignals, nextTest));
              succeed("商业化条件门已更新。");
            } catch (reason) {
              fail(reason, "无法更新商业化条件门");
            }
          }}><ShieldCheck size={16} /> 保存条件判断</button>
        </div>
        <p className="commercial-boundary"><ShieldCheck size={15} /> “可测试报价”只表示四类信号已有强证据，可以进行小范围报价验证；不表示已具备收费、规模化或成立公司的结论。</p>
      </section>

      {conclusionExperiment ? (
        <ConclusionDialog experiment={conclusionExperiment} state={state} updateState={updateState} onClose={() => setConclusionId("")} />
      ) : null}
    </div>
  );
}
