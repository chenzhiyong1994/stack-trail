import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  ClipboardCheck,
  Clock3,
  Download,
  Edit3,
  FileCheck2,
  FlaskConical,
  Plus,
  Quote,
  RotateCcw,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";
import {
  getLocalDateInputValue,
  invalidateGateAndDownstream,
  type AppState,
  type ValidationOutcome,
} from "../../domain";
import type { UpdateState } from "../../components/shared";
import {
  buildValidationMarkdown,
  concludeIterationCycle,
  createIterationCycle,
  createValidationDecisionDraft,
  getIterationComparison,
  getValidationInsights,
  resetValidationLab,
  saveValidationSession,
  setValidationSessionExcluded,
  type ValidationSessionInput,
} from "./validation-model";

const outcomeLabels: Record<ValidationOutcome, string> = {
  success: "独立完成",
  partial: "部分完成",
  blocked: "未完成",
};

const iterationResultLabels = {
  pending: "等待复测",
  improved: "达到改进阈值",
  unchanged: "未形成显著变化",
  regressed: "结果出现回退",
};

const emptySession = (iterationCycleId = ""): ValidationSessionInput => ({
  participantAlias: "",
  segment: "",
  date: getLocalDateInputValue(),
  outcome: "partial",
  durationMinutes: 0,
  observedBehavior: "",
  blocker: "",
  quote: "",
  consentConfirmed: false,
  iterationCycleId,
});

export function ValidationLab({
  state,
  updateState,
  onDecisionCreated,
}: {
  state: AppState;
  updateState: UpdateState;
  onDecisionCreated: () => void;
}) {
  const project = state.project!;
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sessionForm, setSessionForm] = useState<ValidationSessionInput>(emptySession);
  const [error, setError] = useState("");
  const [cycleFormOpen, setCycleFormOpen] = useState(false);
  const [resetConfirm, setResetConfirm] = useState(false);
  const [cycleReflection, setCycleReflection] = useState<Record<string, string>>({});
  const [cycleForm, setCycleForm] = useState({
    title: "",
    decisionId: "",
    baselineSessionIds: [] as string[],
    changeSummary: "",
    targetDelta: 10,
  });
  const insights = getValidationInsights(project);
  const baselineSessions = project.validationSessions.filter((session) => session.phase === "baseline" && !session.excluded);
  const activeDecisions = project.decisions.filter(
    (decision) => decision.status === "active" && decision.choice.trim() !== "待判断",
  );
  const formReady =
    sessionForm.participantAlias.trim().length >= 2 &&
    sessionForm.observedBehavior.trim().length >= 15 &&
    sessionForm.durationMinutes > 0 &&
    sessionForm.consentConfirmed;

  const updatePlan = (key: keyof typeof project.validationPlan, value: string) =>
    updateState((draft) => {
      draft.project!.validationPlan[key] = value;
      if (draft.project!.gates.release.status === "pass") invalidateGateAndDownstream(draft.project!, "release");
      else draft.project!.published = false;
    });

  const openNewSession = (iterationCycleId = "") => {
    setEditingId(null);
    setSessionForm(emptySession(iterationCycleId));
    setError("");
    setFormOpen(true);
  };
  const openExistingSession = (sessionId: string) => {
    const session = project.validationSessions.find((item) => item.id === sessionId);
    if (!session) return;
    setEditingId(session.id);
    setSessionForm({
      participantAlias: session.participantAlias,
      segment: session.segment,
      date: session.date,
      outcome: session.outcome,
      durationMinutes: session.durationMinutes,
      observedBehavior: session.observedBehavior,
      blocker: session.blocker,
      quote: session.quote,
      consentConfirmed: session.consentConfirmed,
      iterationCycleId: session.iterationCycleId,
    });
    setError("");
    setFormOpen(true);
  };
  const openCycleForm = () => {
    setCycleForm({
      title: `第 ${project.iterationCycles.length + 1} 轮 · 核心流程改版`,
      decisionId: activeDecisions[0]?.id ?? "",
      baselineSessionIds: baselineSessions.map((session) => session.id),
      changeSummary: "",
      targetDelta: 10,
    });
    setError("");
    setCycleFormOpen(true);
  };
  const saveCycle = () => {
    try {
      updateState((draft) => {
        createIterationCycle(draft.project!, cycleForm);
      });
      setCycleFormOpen(false);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "无法建立复测轮次");
    }
  };
  const saveSession = () => {
    try {
      updateState((draft) => {
        saveValidationSession(draft.project!, sessionForm, editingId ?? undefined);
      });
      setSessionForm(emptySession());
      setEditingId(null);
      setFormOpen(false);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "无法保存测试记录");
    }
  };
  const exportMarkdown = () => {
    const blob = new Blob([buildValidationMarkdown(project)], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${project.title.replace(/[\\/:*?"<>|]/g, "-")}-validation.md`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="validation-lab">
      <section className="validation-hero">
        <div><span className="eyebrow">VALIDATION LAB</span><h2>把“用户说不错”改成可回放的行为实验</h2><p>所有参与者只保留匿名编号。先固定任务和成功标准，再逐场记录行为；每场记录会同步生成发布关证据。</p></div>
        <div className="validation-actions">
          <button className="secondary" onClick={exportMarkdown}><Download size={16} /> 导出验证记录</button>
          {project.validationSessions.length || project.iterationCycles.length ? <button className="secondary reset" onClick={() => setResetConfirm(true)}><RotateCcw size={15} /> 重置实验</button> : null}
          <button className="primary" onClick={() => openNewSession()}><Plus size={16} /> 记录测试场次</button>
        </div>
      </section>

      {resetConfirm ? (
        <section className="validation-reset-confirm" role="alert">
          <AlertTriangle size={18} />
          <div><strong>确认清空这组验证实验？</strong><p>将移除测试场次、自动生成的证据/决策和复测轮次，并清空协议；项目其他成果不受影响，当前状态会自动进入恢复点。</p></div>
          <button onClick={() => setResetConfirm(false)}>取消</button>
          <button className="danger" onClick={() => {
            updateState((draft) => resetValidationLab(draft.project!));
            setResetConfirm(false);
            setFormOpen(false);
            setCycleFormOpen(false);
          }}>确认重置</button>
        </section>
      ) : null}

      <section className="validation-summary" aria-label="验证汇总">
        <article><strong>{insights.validCount}</strong><span>有效测试</span><small>目标至少 3 场</small></article>
        <article className="success"><strong>{insights.success}</strong><span>独立完成</span><small>{insights.completionRate}% 完成率</small></article>
        <article><strong>{insights.partial}</strong><span>部分完成</span><small>需要观察具体断点</small></article>
        <article className="risk"><strong>{insights.blocked}</strong><span>未完成</span><small>反向证据不能隐藏</small></article>
      </section>

      <section className="validation-protocol">
        <header><div><FlaskConical size={21} /><span><strong>固定本轮测试协议</strong><small>测试中不临时改变任务和成功标准</small></span></div><em>{insights.missing.length ? `${insights.missing.length} 项待补` : "协议与样本已完整"}</em></header>
        <div className="validation-protocol-grid">
          <label>待验证假设<textarea value={project.validationPlan.hypothesis} onChange={(event) => updatePlan("hypothesis", event.target.value)} placeholder="例如：离开项目一周后，用户无法在 2 分钟内恢复下一步。" /></label>
          <label>给参与者的真实任务<textarea value={project.validationPlan.task} onChange={(event) => updatePlan("task", event.target.value)} placeholder="只说目标，不讲操作步骤。" /></label>
          <label>可观察成功标准<textarea value={project.validationPlan.successCriteria} onChange={(event) => updatePlan("successCriteria", event.target.value)} placeholder="完成动作、时间、是否求助、结果是否保留。" /></label>
          <label>本轮观察重点<textarea value={project.validationPlan.observe} onChange={(event) => updatePlan("observe", event.target.value)} placeholder="优先观察犹豫、回退、误解与自行恢复。" /></label>
          <label className="full">不干预规则<textarea value={project.validationPlan.nonIntervention} onChange={(event) => updatePlan("nonIntervention", event.target.value)} placeholder="什么时候保持沉默？什么时候因伦理或数据风险必须中止？" /></label>
        </div>
        {insights.missing.length ? <p className="validation-missing" role="status"><AlertTriangle size={15} />{insights.missing.join("；")}。</p> : <p className="validation-ready" role="status"><Check size={15} />协议固定且已有 3 场有效测试，可以综合结论。</p>}
      </section>

      {formOpen ? (
        <section className="validation-session-form">
          <header><div><span className="eyebrow">{editingId ? "EDIT SESSION" : "NEW SESSION"}</span><h3>{editingId ? "更新匿名测试记录" : "记录一场匿名行为测试"}</h3></div><button aria-label="关闭测试记录表单" onClick={() => setFormOpen(false)}><X size={18} /></button></header>
          <div>
            <label>匿名编号<input value={sessionForm.participantAlias} onChange={(event) => setSessionForm({ ...sessionForm, participantAlias: event.target.value })} placeholder="例如：U03，不写姓名或联系方式" /></label>
            <label>用户分组<input value={sessionForm.segment} onChange={(event) => setSessionForm({ ...sessionForm, segment: event.target.value })} placeholder="例如：3–5 年 B 端 PM" /></label>
            <label>测试日期<input type="date" value={sessionForm.date} onChange={(event) => setSessionForm({ ...sessionForm, date: event.target.value })} /></label>
            <label>记录归属<select value={sessionForm.iterationCycleId ?? ""} onChange={(event) => setSessionForm({ ...sessionForm, iterationCycleId: event.target.value })}>
              <option value="">初始验证 · 改版前</option>
              {project.iterationCycles.map((cycle) => <option value={cycle.id} key={cycle.id} disabled={cycle.status === "concluded" && cycle.id !== sessionForm.iterationCycleId}>{cycle.title} · 改版后</option>)}
            </select></label>
            <label>任务结果<select value={sessionForm.outcome} onChange={(event) => setSessionForm({ ...sessionForm, outcome: event.target.value as ValidationOutcome })}>{Object.entries(outcomeLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
            <label>实际耗时（分钟）<input type="number" min={1} value={sessionForm.durationMinutes || ""} onChange={(event) => setSessionForm({ ...sessionForm, durationMinutes: Math.max(0, Number(event.target.value)) })} /></label>
            <label className="full">行为观察<textarea value={sessionForm.observedBehavior} onChange={(event) => setSessionForm({ ...sessionForm, observedBehavior: event.target.value })} placeholder="按时间顺序写动作、犹豫、回退、求助和结果，不先解释原因。" /></label>
            <label className="full">主要阻碍<textarea value={sessionForm.blocker} onChange={(event) => setSessionForm({ ...sessionForm, blocker: event.target.value })} placeholder="同类阻碍请使用一致表达，系统会识别重复出现。" /></label>
            <label className="full">参与者原话（可选）<textarea value={sessionForm.quote} onChange={(event) => setSessionForm({ ...sessionForm, quote: event.target.value })} placeholder="仅记录已脱敏、与任务有关的原话。" /></label>
            <label className="validation-consent"><input type="checkbox" checked={sessionForm.consentConfirmed} onChange={(event) => setSessionForm({ ...sessionForm, consentConfirmed: event.target.checked })} /><span>已说明材料用途，并确认记录中不含姓名、联系方式或企业机密。</span></label>
          </div>
          {error ? <p className="validation-form-error" role="alert">{error}</p> : null}
          <button className="primary" disabled={!formReady} onClick={saveSession}>{editingId ? "保存更新" : "保存场次并生成证据"}</button>
        </section>
      ) : null}

      <div className="validation-content">
        <section className="validation-sessions">
          <div className="validation-section-heading"><div><UserRound size={18} /><span><strong>逐场记录</strong><small>{project.validationSessions.length} 场记录 · {project.validationSessions.filter((item) => item.excluded).length} 场已排除</small></span></div></div>
          {project.validationSessions.length ? project.validationSessions.map((session) => {
            const cycle = project.iterationCycles.find((item) => item.id === session.iterationCycleId);
            return (
            <article className={`${session.outcome} ${session.excluded ? "excluded" : ""}`} key={session.id}>
              <header><div><span>{outcomeLabels[session.outcome]}</span><strong>{session.participantAlias}</strong><small>{session.segment || "未分组"} · {session.date} · {cycle ? `${cycle.title}复测` : "初始验证"}</small></div><em><Clock3 size={12} />{session.durationMinutes} min</em></header>
              <p>{session.observedBehavior}</p>
              {session.blocker ? <div className="session-blocker"><AlertTriangle size={14} /><span><strong>主要阻碍</strong>{session.blocker}</span></div> : null}
              {session.quote ? <blockquote><Quote size={13} />{session.quote}</blockquote> : null}
              {session.excluded ? <small className="session-excluded-reason">已排除：{session.exclusionReason}</small> : null}
              <footer>
                <span><FileCheck2 size={13} /> 已同步为发布关强证据</span>
                <button onClick={() => openExistingSession(session.id)}><Edit3 size={13} /> 编辑</button>
                <button onClick={() => updateState((draft) => setValidationSessionExcluded(draft.project!, session.id, !session.excluded))}>
                  {session.excluded ? <><RotateCcw size={13} /> 恢复样本</> : "排除样本"}
                </button>
              </footer>
            </article>
          );}) : <div className="validation-empty"><UserRound size={28} /><strong>还没有测试场次</strong><p>从第一名匿名参与者开始。记录行为，不记录“喜欢 / 不喜欢”。</p></div>}
        </section>

        <aside className="validation-insights">
          <div className="validation-section-heading"><div><ClipboardCheck size={18} /><span><strong>综合与迭代</strong><small>只有有效样本会进入汇总</small></span></div></div>
          <div className="completion-ring"><strong>{insights.completionRate}%</strong><span>独立完成率</span></div>
          <div className="repeated-blockers">
            <span>重复阻碍</span>
            {insights.repeatedBlockers.length ? insights.repeatedBlockers.map((item) => <div key={item.label}><strong>{item.count}×</strong><p>{item.label}</p></div>) : <p>同一阻碍至少出现两次后在这里汇总；单个严重阻断仍应立即处理。</p>}
          </div>
          <button
            className="primary wide"
            disabled={!insights.readyForSynthesis}
            onClick={() => {
              try {
                updateState((draft) => { createValidationDecisionDraft(draft.project!); });
                onDecisionCreated();
              } catch (reason) {
                setError(reason instanceof Error ? reason.message : "无法生成决策草稿");
              }
            }}
          >生成迭代决策草稿</button>
          <small>草稿只汇总证据，不替你选择修改项。进入决策日志补齐选择与取舍后才生效。</small>
        </aside>
      </div>

      <section className="iteration-workbench">
        <header>
          <div><Sparkles size={20} /><span><strong>迭代复测</strong><small>同一任务、同一成功标准，用改版前后行为证明修改是否有效</small></span></div>
          <button className="secondary" disabled={!activeDecisions.length || baselineSessions.length < 3} onClick={openCycleForm}><Plus size={15} /> 建立复测轮次</button>
        </header>

        {!activeDecisions.length || baselineSessions.length < 3 ? (
          <p className="iteration-prerequisite"><AlertTriangle size={15} />
            {baselineSessions.length < 3 ? "先完成至少 3 场有效初始验证。" : "先进入决策日志，把“待判断”草稿补成一项生效的实质修改。"}
          </p>
        ) : null}

        {cycleFormOpen ? (
          <div className="iteration-form">
            <div className="iteration-form-grid">
              <label>轮次标题<input value={cycleForm.title} onChange={(event) => setCycleForm({ ...cycleForm, title: event.target.value })} /></label>
              <label>关联生效决策<select value={cycleForm.decisionId} onChange={(event) => setCycleForm({ ...cycleForm, decisionId: event.target.value })}>
                {activeDecisions.map((decision) => <option value={decision.id} key={decision.id}>{decision.choice}</option>)}
              </select></label>
              <label>成功阈值（完成率提升百分点）<input type="number" min={1} max={100} value={cycleForm.targetDelta} onChange={(event) => setCycleForm({ ...cycleForm, targetDelta: Number(event.target.value) })} /></label>
              <label className="full">本轮实质改动<textarea value={cycleForm.changeSummary} onChange={(event) => setCycleForm({ ...cycleForm, changeSummary: event.target.value })} placeholder="写清改了哪一步、为什么它能处理基线中的重复阻碍，以及明确没改什么。" /></label>
            </div>
            <fieldset className="iteration-baseline-picker">
              <legend>改版前基线 · 已选 {cycleForm.baselineSessionIds.length} 场</legend>
              {baselineSessions.map((session) => (
                <label key={session.id}><input type="checkbox" checked={cycleForm.baselineSessionIds.includes(session.id)} onChange={() => setCycleForm({
                  ...cycleForm,
                  baselineSessionIds: cycleForm.baselineSessionIds.includes(session.id)
                    ? cycleForm.baselineSessionIds.filter((id) => id !== session.id)
                    : [...cycleForm.baselineSessionIds, session.id],
                })} /><span><strong>{session.participantAlias}</strong><small>{outcomeLabels[session.outcome]} · {session.durationMinutes} min</small></span></label>
              ))}
            </fieldset>
            <div className="iteration-form-actions">
              <button onClick={() => setCycleFormOpen(false)}>取消</button>
              <button className="primary" disabled={!cycleForm.decisionId || cycleForm.title.trim().length < 4 || cycleForm.changeSummary.trim().length < 15 || cycleForm.baselineSessionIds.length < 3} onClick={saveCycle}>锁定基线并开始复测</button>
            </div>
          </div>
        ) : null}

        <div className="iteration-cycle-list">
          {project.iterationCycles.length ? project.iterationCycles.map((cycle) => {
            const comparison = getIterationComparison(project, cycle);
            const decision = project.decisions.find((item) => item.id === cycle.decisionId);
            const reflection = cycleReflection[cycle.id] ?? "";
            return (
              <article className={`iteration-cycle-card ${cycle.result}`} key={cycle.id}>
                <header>
                  <div><span>{cycle.status === "concluded" ? "已形成结论" : `复测中 · ${comparison.followupCount}/3`}</span><h3>{cycle.title}</h3></div>
                  <em>{iterationResultLabels[cycle.result]}</em>
                </header>
                <div className="iteration-comparison" aria-label={`${cycle.title}改版前后对比`}>
                  <div><small>改版前</small><strong>{comparison.baselineCompletionRate}%</strong><span>{comparison.baselineCount} 场基线</span></div>
                  <ArrowRight size={20} />
                  <div><small>改版后</small><strong>{comparison.followupCompletionRate}%</strong><span>{comparison.followupCount} 场复测</span></div>
                  <div className={comparison.delta > 0 ? "positive" : comparison.delta < 0 ? "negative" : ""}><small>变化</small><strong>{comparison.delta >= 0 ? "+" : ""}{comparison.delta}<sup>pp</sup></strong><span>阈值 ±{cycle.targetDelta}pp</span></div>
                </div>
                <dl>
                  <div><dt>生效决策</dt><dd>{decision?.choice ?? "关联决策已丢失"}</dd></div>
                  <div><dt>实质改动</dt><dd>{cycle.changeSummary}</dd></div>
                </dl>
                {cycle.status === "retesting" ? (
                  <div className="iteration-retest">
                    <button className="secondary" onClick={() => openNewSession(cycle.id)}><Plus size={14} /> 记录本轮复测</button>
                    <label>结果、限制与下一步<textarea value={reflection} onChange={(event) => setCycleReflection({ ...cycleReflection, [cycle.id]: event.target.value })} placeholder="达到数字不等于问题彻底解决。说明哪些行为改变了、样本有什么限制、下一轮如何判断。" /></label>
                    <button className="primary" disabled={!comparison.readyToConclude || reflection.trim().length < 20} onClick={() => {
                      try {
                        updateState((draft) => { concludeIterationCycle(draft.project!, cycle.id, reflection); });
                        setError("");
                      } catch (reason) {
                        setError(reason instanceof Error ? reason.message : "无法形成复测结论");
                      }
                    }}><BarChart3 size={15} /> 形成证据化结论</button>
                  </div>
                ) : (
                  <blockquote><strong>复盘结论</strong>{cycle.reflection}</blockquote>
                )}
              </article>
            );
          }) : <div className="iteration-empty"><BarChart3 size={28} /><strong>还没有改版前后对比</strong><p>验证不是交作业：用初始测试形成决策，做一项实质修改，再按同一标准复测。</p></div>}
        </div>
        {error && !formOpen ? <p className="validation-form-error" role="alert">{error}</p> : null}
      </section>
    </div>
  );
}
