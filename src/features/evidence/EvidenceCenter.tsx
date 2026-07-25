import { useState } from "react";
import {
  Check,
  ChevronRight,
  Clock3,
  Compass,
  Database,
  FlaskConical,
  GitCommit,
  History,
  Link2,
  Plus,
  Search,
  Target,
  Undo2,
  X,
} from "lucide-react";
import {
  addDecision,
  addEvidence,
  gateOrder,
  recordActivity,
  type AppState,
  type EvidenceStance,
  type EvidenceStrength,
  type EvidenceType,
  type GateId,
} from "../../domain";
import { SectionTitle, formatDate, type UpdateState } from "../../components/shared";
import { ValidationLab } from "../validation/ValidationLab";
import { OutcomeTracker } from "../outcomes/OutcomeTracker";

const evidenceTypeLabels: Record<EvidenceType, string> = {
  text: "文字记录",
  link: "外部链接",
  image: "截图/图片",
  file: "文件",
  interview: "访谈",
  test: "测试记录",
};

const stanceLabels: Record<EvidenceStance, string> = {
  support: "支持判断",
  contradict: "反驳判断",
  neutral: "中性事实",
};

const strengthLabels: Record<EvidenceStrength, string> = {
  weak: "弱证据",
  medium: "中等证据",
  strong: "强证据",
};

export function EvidenceCenter({
  state,
  updateState,
}: {
  state: AppState;
  updateState: UpdateState;
}) {
  const [tab, setTab] = useState<"evidence" | "decision" | "validation" | "outcome" | "version" | "activity">("evidence");
  const [query, setQuery] = useState("");
  const [stanceFilter, setStanceFilter] = useState<"all" | EvidenceStance>("all");
  const [showEvidenceForm, setShowEvidenceForm] = useState(false);
  const [showDecisionForm, setShowDecisionForm] = useState(false);
  const [editingDecisionId, setEditingDecisionId] = useState<string | null>(null);
  const [evidenceForm, setEvidenceForm] = useState({
    title: "",
    type: "interview" as EvidenceType,
    url: "",
    note: "",
    source: "",
    linkedGateId: "topic" as GateId,
    linkedTaskId: "topic-user",
    tags: "",
    stance: "support" as EvidenceStance,
    strength: "medium" as EvidenceStrength,
  });
  const [decisionForm, setDecisionForm] = useState({
    gateId: "topic" as GateId,
    taskId: "topic-user",
    question: "",
    options: "",
    choice: "",
    rationale: "",
    outcome: "",
    evidenceIds: [] as string[],
  });

  if (!state.project) {
    return (
      <div className="page">
        <SectionTitle eyebrow="PROJECT MEMORY" title="成果会成为项目的长期记忆" description="创建主项目后，在这里组织证据、决策和版本历史。" />
        <div className="empty-state"><Database size={38} /><h3>还没有主项目</h3><p>先建立项目路线。</p></div>
      </div>
    );
  }

  const project = state.project;
  const filteredEvidence = project.evidence.filter((item) => {
    const haystack = `${item.title} ${item.note} ${item.source} ${item.tags.join(" ")}`.toLowerCase();
    return haystack.includes(query.toLowerCase()) && (stanceFilter === "all" || item.stance === stanceFilter);
  });
  const versions = gateOrder.flatMap((gateId) => {
    const gate = project.gates[gateId];
    return [
      ...gate.tasks.flatMap((task) => task.submission.versions.map((version) => ({ ...version, gate: gate.title, task: task.title }))),
      ...gate.submission.versions.map((version) => ({ ...version, gate: gate.title, task: "关卡总结" })),
    ];
  }).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const selectedEvidenceGate = project.gates[evidenceForm.linkedGateId];
  const selectedDecisionGate = project.gates[decisionForm.gateId];

  const toggleDecisionEvidence = (evidenceId: string) => {
    setDecisionForm((current) => ({
      ...current,
      evidenceIds: current.evidenceIds.includes(evidenceId)
        ? current.evidenceIds.filter((id) => id !== evidenceId)
        : [...current.evidenceIds, evidenceId],
    }));
  };

  return (
    <div className="page">
      <SectionTitle eyebrow="PROJECT MEMORY" title="让每个判断都能回到证据" description="证据说明强弱和正反，决策引用证据与后续结果，版本保留实际变化。" />
      <div className="asset-stats">
        <div><strong>{project.evidence.length}</strong><span>结构化证据 · {project.evidence.filter((item) => item.strength === "strong").length} 条强证据</span></div>
        <div><strong>{project.decisions.length}</strong><span>关键决策 · {project.decisions.filter((item) => item.status === "reversed").length} 条已反转</span></div>
        <div><strong>{versions.length}</strong><span>成果版本</span></div>
        <div><strong>{project.activity.length}</strong><span>项目活动 · {state.coachLogs.filter((log) => log.adopted).length} 条 AI 采纳</span></div>
      </div>
      <div className="asset-tabs" role="group" aria-label="项目记忆视图">
        <button aria-pressed={tab === "evidence"} className={tab === "evidence" ? "active" : ""} onClick={() => setTab("evidence")}><Database size={16} /> 证据库</button>
        <button aria-pressed={tab === "decision"} className={tab === "decision" ? "active" : ""} onClick={() => setTab("decision")}><Compass size={16} /> 决策日志</button>
        <button aria-pressed={tab === "validation"} className={tab === "validation" ? "active" : ""} onClick={() => setTab("validation")}><FlaskConical size={16} /> 验证实验</button>
        <button aria-pressed={tab === "outcome"} className={tab === "outcome" ? "active" : ""} onClick={() => setTab("outcome")}><Target size={16} /> 结果指标</button>
        <button aria-pressed={tab === "version"} className={tab === "version" ? "active" : ""} onClick={() => setTab("version")}><GitCommit size={16} /> 版本时间线</button>
        <button aria-pressed={tab === "activity"} className={tab === "activity" ? "active" : ""} onClick={() => setTab("activity")}><History size={16} /> 项目活动</button>
      </div>

      {tab === "evidence" ? (
        <>
          <div className="asset-toolbar">
            <div className="asset-filters">
              <label className="search-field"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索标题、来源或标签" /></label>
              <label className="compact-filter"><span>立场</span><select value={stanceFilter} onChange={(event) => setStanceFilter(event.target.value as "all" | EvidenceStance)}><option value="all">全部</option>{Object.entries(stanceLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
            </div>
            <button className="primary" onClick={() => setShowEvidenceForm((value) => !value)}><Plus size={16} /> 添加证据</button>
          </div>
          {showEvidenceForm ? (
            <section className="asset-form">
              <div className="asset-form-head"><div><span className="eyebrow">NEW EVIDENCE</span><h3>记录一条可定位证据</h3></div><button aria-label="关闭证据表单" onClick={() => setShowEvidenceForm(false)}><X size={18} /></button></div>
              <label>证据标题<input value={evidenceForm.title} onChange={(event) => setEvidenceForm({ ...evidenceForm, title: event.target.value })} placeholder="例如：访谈 02 · 交接漏项" /></label>
              <label>证据类型<select value={evidenceForm.type} onChange={(event) => setEvidenceForm({ ...evidenceForm, type: event.target.value as EvidenceType })}>{Object.entries(evidenceTypeLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
              <label>证据立场<select value={evidenceForm.stance} onChange={(event) => setEvidenceForm({ ...evidenceForm, stance: event.target.value as EvidenceStance })}>{Object.entries(stanceLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
              <label>证据强度<select value={evidenceForm.strength} onChange={(event) => setEvidenceForm({ ...evidenceForm, strength: event.target.value as EvidenceStrength })}>{Object.entries(strengthLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
              <label>来源<input value={evidenceForm.source} onChange={(event) => setEvidenceForm({ ...evidenceForm, source: event.target.value })} placeholder="访谈对象、测试轮次或数据来源" /></label>
              <label>链接（可选）<input value={evidenceForm.url} onChange={(event) => setEvidenceForm({ ...evidenceForm, url: event.target.value })} placeholder="https://..." /></label>
              <label>关联关卡<select value={evidenceForm.linkedGateId} onChange={(event) => {
                const gateId = event.target.value as GateId;
                setEvidenceForm({ ...evidenceForm, linkedGateId: gateId, linkedTaskId: project.gates[gateId].tasks[0].id });
              }}>{gateOrder.map((gateId) => <option value={gateId} key={gateId}>{project.gates[gateId].title}</option>)}</select></label>
              <label>关联任务<select value={evidenceForm.linkedTaskId} onChange={(event) => setEvidenceForm({ ...evidenceForm, linkedTaskId: event.target.value })}>{selectedEvidenceGate.tasks.map((task) => <option value={task.id} key={task.id}>{task.title}</option>)}</select></label>
              <label className="full">内容摘要<textarea value={evidenceForm.note} onChange={(event) => setEvidenceForm({ ...evidenceForm, note: event.target.value })} placeholder="记录观察到的事实；把解释与事实分开。" /></label>
              <label className="full">标签<input value={evidenceForm.tags} onChange={(event) => setEvidenceForm({ ...evidenceForm, tags: event.target.value })} placeholder="用逗号分隔，例如：高频, 阻断, 反例" /></label>
              <button
                className="primary"
                disabled={!evidenceForm.title.trim() || evidenceForm.note.trim().length < 10 || !evidenceForm.source.trim()}
                onClick={() => {
                  updateState((draft) => {
                    addEvidence(draft.project!, {
                      ...evidenceForm,
                      tags: evidenceForm.tags.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean),
                    });
                  });
                  setEvidenceForm({ ...evidenceForm, title: "", url: "", note: "", source: "", tags: "" });
                  setShowEvidenceForm(false);
                }}
              >
                保存证据
              </button>
            </section>
          ) : null}
          <section className="evidence-grid">
            {filteredEvidence.length ? filteredEvidence.map((item) => {
              const linkedTask = project.gates[item.linkedGateId].tasks.find((task) => task.id === item.linkedTaskId);
              return (
                <article className={`evidence-card ${item.stance}`} key={item.id}>
                  <header><span className="evidence-type">{evidenceTypeLabels[item.type]}</span><time>{formatDate(item.createdAt)}</time></header>
                  <div className="evidence-quality"><strong>{strengthLabels[item.strength]}</strong><span>{stanceLabels[item.stance]}</span></div>
                  <h3>{item.title}</h3><p>{item.note}</p>
                  <div className="evidence-linkage"><span>{project.gates[item.linkedGateId].title}</span><ChevronRight size={12} /><span>{linkedTask?.title ?? "未关联任务"}</span></div>
                  <div className="evidence-meta-controls">
                    <label><span>强度</span><select aria-label={`强度：${item.title}`} value={item.strength} onChange={(event) => updateState((draft) => {
                      const evidence = draft.project!.evidence.find((entry) => entry.id === item.id)!;
                      evidence.strength = event.target.value as EvidenceStrength;
                    })}>{Object.entries(strengthLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
                    <label><span>立场</span><select aria-label={`立场：${item.title}`} value={item.stance} onChange={(event) => updateState((draft) => {
                      const evidence = draft.project!.evidence.find((entry) => entry.id === item.id)!;
                      evidence.stance = event.target.value as EvidenceStance;
                    })}>{Object.entries(stanceLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
                  </div>
                  <footer><div>{item.tags.map((tag) => <em key={tag}>#{tag}</em>)}</div>{item.url ? <a href={item.url} target="_blank" rel="noreferrer"><Link2 size={14} /> 打开来源</a> : <span>{item.source || "本地记录"}</span>}</footer>
                </article>
              );
            }) : <div className="empty-state"><Database size={34} /><h3>还没有匹配的证据</h3><p>从一条可定位的访谈或测试观察开始。</p></div>}
          </section>
        </>
      ) : null}

      {tab === "decision" ? (
        <>
          <div className="asset-toolbar"><p>记录选择、依据与后来发生的结果；反转并不等于失败，而是判断被新证据更新。</p><button className="primary" onClick={() => {
            setEditingDecisionId(null);
            setDecisionForm({
              gateId: "topic",
              taskId: project.gates.topic.tasks[0].id,
              question: "",
              options: "",
              choice: "",
              rationale: "",
              outcome: "",
              evidenceIds: [],
            });
            setShowDecisionForm((value) => !value);
          }}><Plus size={16} /> 记录决策</button></div>
          {showDecisionForm ? (
            <section className="asset-form">
              <div className="asset-form-head"><div><span className="eyebrow">DECISION NOTE</span><h3>{editingDecisionId ? "完善决策记录" : "留下取舍路径"}</h3></div><button aria-label="关闭决策表单" onClick={() => { setShowDecisionForm(false); setEditingDecisionId(null); }}><X size={18} /></button></div>
              <label>关联关卡<select value={decisionForm.gateId} onChange={(event) => {
                const gateId = event.target.value as GateId;
                setDecisionForm({ ...decisionForm, gateId, taskId: project.gates[gateId].tasks[0].id });
              }}>{gateOrder.map((gateId) => <option value={gateId} key={gateId}>{project.gates[gateId].title}</option>)}</select></label>
              <label>关联任务<select value={decisionForm.taskId} onChange={(event) => setDecisionForm({ ...decisionForm, taskId: event.target.value })}>{selectedDecisionGate.tasks.map((task) => <option value={task.id} key={task.id}>{task.title}</option>)}</select></label>
              <label className="full">要回答的问题<input value={decisionForm.question} onChange={(event) => setDecisionForm({ ...decisionForm, question: event.target.value })} placeholder="例如：首版是否加入自动分类？" /></label>
              <label>考虑过的选项<textarea value={decisionForm.options} onChange={(event) => setDecisionForm({ ...decisionForm, options: event.target.value })} placeholder="A / B / 延后…" /></label>
              <label>最终选择<textarea value={decisionForm.choice} onChange={(event) => setDecisionForm({ ...decisionForm, choice: event.target.value })} /></label>
              <label className="full">依据与取舍<textarea value={decisionForm.rationale} onChange={(event) => setDecisionForm({ ...decisionForm, rationale: event.target.value })} placeholder="引用证据、约束和放弃了什么。" /></label>
              <label className="full">已知后续结果（可稍后补）<textarea value={decisionForm.outcome} onChange={(event) => setDecisionForm({ ...decisionForm, outcome: event.target.value })} placeholder="这个选择后来带来了什么？哪些假设被证实或推翻？" /></label>
              <fieldset className="evidence-choice-list">
                <legend>关联证据 · 已选 {decisionForm.evidenceIds.length} 条</legend>
                {project.evidence.length ? project.evidence.map((item) => (
                  <label key={item.id}>
                    <input type="checkbox" checked={decisionForm.evidenceIds.includes(item.id)} onChange={() => toggleDecisionEvidence(item.id)} />
                    <span><strong>{item.title}</strong><small>{strengthLabels[item.strength]} · {stanceLabels[item.stance]} · {project.gates[item.linkedGateId].title}</small></span>
                  </label>
                )) : <p>先记录至少一条证据，决策才有可回溯依据。</p>}
              </fieldset>
              <button
                className="primary"
                disabled={!decisionForm.question.trim() || !decisionForm.choice.trim() || decisionForm.rationale.trim().length < 10 || !decisionForm.evidenceIds.length}
                onClick={() => {
                  updateState((draft) => {
                    const projectDraft = draft.project!;
                    const now = new Date().toISOString();
                    const existing = editingDecisionId
                      ? projectDraft.decisions.find((item) => item.id === editingDecisionId)
                      : undefined;
                    const item = existing ?? addDecision(projectDraft, decisionForm);
                    if (existing) {
                      Object.assign(existing, decisionForm, { status: "active" as const });
                      recordActivity(draft.project!, {
                        type: "decision",
                        label: `完善决策：${decisionForm.question}`,
                        detail: `${item.choice} · 引用 ${item.evidenceIds.length} 条证据`,
                        gateId: item.gateId,
                        taskId: item.taskId,
                        createdAt: now,
                      });
                    }
                  });
                  setDecisionForm({ ...decisionForm, question: "", options: "", choice: "", rationale: "", outcome: "", evidenceIds: [] });
                  setShowDecisionForm(false);
                  setEditingDecisionId(null);
                }}
              >
                {editingDecisionId ? "完成决策" : "保存决策"}
              </button>
            </section>
          ) : null}
          <section className="decision-list">
            {project.decisions.length ? project.decisions.map((decision, index) => {
              const linkedEvidence = decision.evidenceIds.map((id) => project.evidence.find((item) => item.id === id)).filter(Boolean);
              return (
                <article className={decision.status} key={decision.id}>
                  <span className="decision-index">D{String(project.decisions.length - index).padStart(2, "0")}</span>
                  <div>
                    <header><span>{project.gates[decision.gateId].title}</span><time>{formatDate(decision.createdAt)}</time></header>
                    <div className="decision-title"><h3>{decision.question}</h3><em>{decision.status === "draft" ? "待完善" : decision.status === "active" ? "当前有效" : "已反转"}</em></div>
                    <p><strong>选择：</strong>{decision.choice}</p><blockquote>{decision.rationale}</blockquote>{decision.options ? <small>曾考虑：{decision.options}</small> : null}
                    <div className="decision-evidence-links">{linkedEvidence.map((item) => <span key={item!.id}><Link2 size={11} />{item!.title}</span>)}</div>
                    <label className="decision-outcome">后续结果<textarea value={decision.outcome} onChange={(event) => updateState((draft) => {
                      draft.project!.decisions.find((item) => item.id === decision.id)!.outcome = event.target.value;
                    })} placeholder="验证后补充结果、反例或新的限制" /></label>
                    <button className="decision-edit" onClick={() => {
                      setDecisionForm({
                        gateId: decision.gateId,
                        taskId: decision.taskId,
                        question: decision.question,
                        options: decision.options,
                        choice: decision.choice,
                        rationale: decision.rationale,
                        outcome: decision.outcome,
                        evidenceIds: [...decision.evidenceIds],
                      });
                      setEditingDecisionId(decision.id);
                      setShowDecisionForm(true);
                    }}>{decision.status === "draft" ? "完善 AI 决策草稿" : "编辑决策与证据"}</button>
                    {decision.status !== "draft" ? <button className="decision-reverse" onClick={() => updateState((draft) => {
                      const projectDraft = draft.project!;
                      const current = projectDraft.decisions.find((item) => item.id === decision.id)!;
                      current.status = current.status === "active" ? "reversed" : "active";
                      recordActivity(projectDraft, {
                        type: "decision",
                        label: `${current.status === "reversed" ? "反转" : "恢复"}决策：${current.question}`,
                        detail: current.outcome || "等待补充后续结果",
                        gateId: current.gateId,
                        taskId: current.taskId,
                      });
                    })}>{decision.status === "active" ? <><Undo2 size={13} /> 标记为已反转</> : <><Check size={13} /> 恢复为当前决策</>}</button> : null}
                  </div>
                </article>
              );
            }) : <div className="empty-state"><Compass size={34} /><h3>还没有关键决策</h3><p>第一次改变范围、流程或优先级时记一条。</p></div>}
          </section>
        </>
      ) : null}

      {tab === "validation" ? (
        <ValidationLab state={state} updateState={updateState} onDecisionCreated={() => setTab("decision")} />
      ) : null}

      {tab === "outcome" ? <OutcomeTracker state={state} updateState={updateState} /> : null}

      {tab === "version" ? (
        <section className="version-timeline">
          {versions.length ? versions.map((version) => (
            <article key={version.id}><span className="version-dot" /><div><header><strong>V{version.version} · {version.note}</strong><time>{formatDate(version.createdAt)}</time></header><small>{version.gate} / {version.task}</small><p>{version.artifact.slice(0, 180)}{version.artifact.length > 180 ? "…" : ""}</p></div></article>
          )) : <div className="empty-state"><GitCommit size={34} /><h3>还没有保存版本</h3><p>在任务编辑器中写明“版本变化”后保存，记录关键迭代节点。</p></div>}
        </section>
      ) : null}

      {tab === "activity" ? (
        <section className="activity-timeline">
          {project.activity.length ? project.activity.map((item) => (
            <article key={item.id}>
              <span><Clock3 size={14} /></span>
              <div><header><strong>{item.label}</strong><time>{formatDate(item.createdAt)}</time></header><p>{item.detail}</p></div>
            </article>
          )) : <div className="empty-state"><History size={34} /><h3>还没有项目活动</h3><p>完成任务、记录证据或运行检查后，这里会形成恢复上下文。</p></div>}
        </section>
      ) : null}
    </div>
  );
}
