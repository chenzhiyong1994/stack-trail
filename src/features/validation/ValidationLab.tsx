import { useState } from "react";
import {
  AlertTriangle,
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
  createValidationDecisionDraft,
  getValidationInsights,
  saveValidationSession,
  setValidationSessionExcluded,
  type ValidationSessionInput,
} from "./validation-model";

const outcomeLabels: Record<ValidationOutcome, string> = {
  success: "独立完成",
  partial: "部分完成",
  blocked: "未完成",
};

const emptySession = (): ValidationSessionInput => ({
  participantAlias: "",
  segment: "",
  date: getLocalDateInputValue(),
  outcome: "partial",
  durationMinutes: 0,
  observedBehavior: "",
  blocker: "",
  quote: "",
  consentConfirmed: false,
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
  const insights = getValidationInsights(project);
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

  const openNewSession = () => {
    setEditingId(null);
    setSessionForm(emptySession());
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
    });
    setError("");
    setFormOpen(true);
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
          <button className="primary" onClick={openNewSession}><Plus size={16} /> 记录测试场次</button>
        </div>
      </section>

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
          {project.validationSessions.length ? project.validationSessions.map((session) => (
            <article className={`${session.outcome} ${session.excluded ? "excluded" : ""}`} key={session.id}>
              <header><div><span>{outcomeLabels[session.outcome]}</span><strong>{session.participantAlias}</strong><small>{session.segment || "未分组"} · {session.date}</small></div><em><Clock3 size={12} />{session.durationMinutes} min</em></header>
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
          )) : <div className="validation-empty"><UserRound size={28} /><strong>还没有测试场次</strong><p>从第一名匿名参与者开始。记录行为，不记录“喜欢 / 不喜欢”。</p></div>}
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
    </div>
  );
}
