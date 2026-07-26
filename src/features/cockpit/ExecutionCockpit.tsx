import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ClipboardCheck,
  Clock3,
  Download,
  FileText,
  Flag,
  Focus,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  Save,
  ShieldAlert,
  Target,
  X,
} from "lucide-react";
import {
  gateOrder,
  getGateAccess,
  getProjectWeek,
  recordActivity,
  type AppState,
  type GateId,
  type MainProject,
  type ViewId,
} from "../../domain";
import type { UpdateState } from "../../components/shared";
import { useDialogFocus } from "../../hooks/useDialogFocus";
import { downloadTextFile, safeDownloadStem } from "../../download";
import {
  abandonWorkSession,
  buildGatePreflightMarkdown,
  buildWeeklyReviewDraft,
  finishWorkSession,
  getCockpitRisks,
  getGatePreflight,
  getWeeklyMission,
  startWorkSession,
  suggestWeeklyMission,
  upsertWeeklyMission,
  type WeeklyMissionInput,
  type WorkSessionFinishInput,
} from "./cockpit-model";
import "./execution-cockpit.css";

function taskLookup(project: MainProject) {
  return new Map(gateOrder.flatMap((gateId) =>
    project.gates[gateId].tasks.map((task) => [task.id, { gateId, gate: project.gates[gateId], task }] as const),
  ));
}

function WorkSessionDialog({
  state,
  updateState,
  onClose,
}: {
  state: AppState;
  updateState: UpdateState;
  onClose: () => void;
}) {
  const project = state.project!;
  const week = getProjectWeek(project);
  const mission = getWeeklyMission(project, week);
  const tasks = useMemo(() => gateOrder.flatMap((gateId) =>
    project.gates[gateId].tasks
      .filter((task) => task.status !== "done" && getGateAccess(project, gateId) !== "locked")
      .map((task) => ({ gateId, gate: project.gates[gateId], task })),
  ), [project]);
  const active = project.workSessions.find((session) => session.status === "active");
  const initialTask = tasks.find(({ task }) => mission?.priorityTaskIds.includes(task.id)) ?? tasks[0];
  const [taskId, setTaskId] = useState(initialTask?.task.id ?? "");
  const selected = tasks.find(({ task }) => task.id === taskId) ?? initialTask;
  const [goal, setGoal] = useState(initialTask?.task.objective ?? "");
  const [doneDefinition, setDoneDefinition] = useState(
    initialTask ? `完成${initialTask.task.deliverables.join("、")}，并留下可检查成果` : "",
  );
  const [plannedMinutes, setPlannedMinutes] = useState(Math.min(180, initialTask?.task.durationMinutes ?? 45));
  const [finishForm, setFinishForm] = useState({
    actualMinutes: active?.plannedMinutes ?? 45,
    outcome: "",
    blocker: "",
    nextAction: "",
    evidenceTitle: active ? `${project.gates[active.gateId].tasks.find((task) => task.id === active.taskId)?.title ?? "工作会话"}成果` : "",
    evidenceSource: "专注工作会话",
    captureEvidence: true,
    completeTask: false,
    recordDecision: false,
    decisionQuestion: "",
    decisionChoice: "",
    decisionRationale: "",
  });
  const [abandonReason, setAbandonReason] = useState("");
  const [error, setError] = useState("");
  const dialogRef = useDialogFocus<HTMLElement>(onClose);
  const activeTask = active
    ? project.gates[active.gateId].tasks.find((task) => task.id === active.taskId)
    : null;

  const changeTask = (nextTaskId: string) => {
    setTaskId(nextTaskId);
    const next = tasks.find(({ task }) => task.id === nextTaskId);
    if (!next) return;
    setGoal(next.task.objective);
    setDoneDefinition(`完成${next.task.deliverables.join("、")}，并留下可检查成果`);
    setPlannedMinutes(Math.min(180, next.task.durationMinutes));
  };

  const start = () => {
    if (!selected) return;
    try {
      updateState((draft) => {
        startWorkSession(draft.project!, week, {
          gateId: selected.gateId,
          taskId: selected.task.id,
          goal,
          doneDefinition,
          plannedMinutes,
        });
      });
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "无法开始工作会话");
    }
  };

  const finish = () => {
    if (!active) return;
    const input: WorkSessionFinishInput = {
      actualMinutes: finishForm.actualMinutes,
      outcome: finishForm.outcome,
      blocker: finishForm.blocker,
      nextAction: finishForm.nextAction,
      captureEvidence: finishForm.captureEvidence
        ? { title: finishForm.evidenceTitle, source: finishForm.evidenceSource }
        : undefined,
      decision: finishForm.recordDecision
        ? {
            question: finishForm.decisionQuestion,
            choice: finishForm.decisionChoice,
            rationale: finishForm.decisionRationale,
          }
        : undefined,
      completeTask: finishForm.completeTask,
    };
    try {
      updateState((draft) => {
        finishWorkSession(draft.project!, active.id, input);
      });
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "无法结束工作会话");
    }
  };

  const abandon = () => {
    if (!active) return;
    try {
      updateState((draft) => abandonWorkSession(draft.project!, active.id, abandonReason));
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "无法结束工作会话");
    }
  };

  return (
    <div className="focus-overlay" role="presentation">
      <section className="focus-panel" role="dialog" aria-modal="true" aria-labelledby="focus-title" ref={dialogRef} tabIndex={-1}>
        <header>
          <div><span className="eyebrow">{active ? "SESSION IN PROGRESS" : "START A FOCUS BLOCK"}</span><h2 id="focus-title">{active ? "结束这次会话时，留下可恢复的路标" : "先定义完成，再开始计时"}</h2></div>
          <button onClick={onClose} aria-label="关闭工作会话"><X size={19} /></button>
        </header>
        {error ? <div className="focus-error" role="alert"><AlertTriangle size={15} />{error}</div> : null}
        {active ? (
          <div className="focus-finish">
            <div className="focus-active-card">
              <div><Focus size={22} /><span><small>{project.gates[active.gateId].title}</small><strong>{activeTask?.title}</strong></span></div>
              <p>{active.goal}</p>
              <dl><div><dt>计划</dt><dd>{active.plannedMinutes} min</dd></div><div><dt>完成定义</dt><dd>{active.doneDefinition}</dd></div></dl>
            </div>
            <div className="focus-form-grid">
              <label>实际投入（分钟）<input type="number" min={1} max={720} value={finishForm.actualMinutes} onChange={(event) => setFinishForm({ ...finishForm, actualMinutes: Number(event.target.value) })} /></label>
              <label className="wide">实际产出<textarea value={finishForm.outcome} onChange={(event) => setFinishForm({ ...finishForm, outcome: event.target.value })} placeholder="写清这次真正形成了什么，而不是“推进了一下”。" /></label>
              <label>当前阻碍<textarea value={finishForm.blocker} onChange={(event) => setFinishForm({ ...finishForm, blocker: event.target.value })} placeholder="没有可留空" /></label>
              <label>下一动作<textarea value={finishForm.nextAction} onChange={(event) => setFinishForm({ ...finishForm, nextAction: event.target.value })} placeholder="下次打开项目先做什么？" /></label>
            </div>
            <label className="focus-toggle"><input type="checkbox" checked={finishForm.captureEvidence} onChange={(event) => setFinishForm({ ...finishForm, captureEvidence: event.target.checked })} /><span><strong>同步为中等强度过程证据</strong><small>会话成果仍需后续用真实用户或数据验证</small></span></label>
            {finishForm.captureEvidence ? (
              <div className="focus-inline-fields">
                <label>证据标题<input value={finishForm.evidenceTitle} onChange={(event) => setFinishForm({ ...finishForm, evidenceTitle: event.target.value })} /></label>
                <label>来源<input value={finishForm.evidenceSource} onChange={(event) => setFinishForm({ ...finishForm, evidenceSource: event.target.value })} /></label>
              </div>
            ) : null}
            <label className="focus-toggle"><input type="checkbox" checked={finishForm.recordDecision} onChange={(event) => setFinishForm({ ...finishForm, recordDecision: event.target.checked })} /><span><strong>同时记录一次关键决策</strong><small>必须引用本次或该任务已有证据</small></span></label>
            {finishForm.recordDecision ? (
              <div className="focus-decision-fields">
                <label>决策问题<input value={finishForm.decisionQuestion} onChange={(event) => setFinishForm({ ...finishForm, decisionQuestion: event.target.value })} placeholder="这次必须判断什么？" /></label>
                <label>最终选择<input value={finishForm.decisionChoice} onChange={(event) => setFinishForm({ ...finishForm, decisionChoice: event.target.value })} placeholder="继续、调整或停止什么？" /></label>
                <label className="wide">判断依据<textarea value={finishForm.decisionRationale} onChange={(event) => setFinishForm({ ...finishForm, decisionRationale: event.target.value })} placeholder="引用事实，至少 10 字。" /></label>
              </div>
            ) : null}
            <label className="focus-toggle"><input type="checkbox" checked={finishForm.completeTask} onChange={(event) => setFinishForm({ ...finishForm, completeTask: event.target.checked })} /><span><strong>同时尝试完成任务</strong><small>若成果或前置条件不足，任务仍保留为进行中</small></span></label>
            <div className="focus-actions">
              <details>
                <summary><Pause size={14} /> 提前结束</summary>
                <label>结束原因<input value={abandonReason} onChange={(event) => setAbandonReason(event.target.value)} placeholder="例如：缺少访谈名单，需要先补输入" /></label>
                <button className="danger-lite" onClick={abandon} disabled={abandonReason.trim().length < 4}>保留记录并结束</button>
              </details>
              <button className="primary" onClick={finish} disabled={finishForm.outcome.trim().length < 10 || finishForm.nextAction.trim().length < 4}><Check size={16} /> 保存会话路标</button>
            </div>
          </div>
        ) : (
          <div className="focus-start">
            <div className="focus-start-rule"><span>01</span><p>只选一个任务</p><span>02</span><p>写清可观察完成定义</p><span>03</span><p>结束时留下证据与下一步</p></div>
            <label>本次任务<select value={taskId} onChange={(event) => changeTask(event.target.value)}>
              {tasks.map(({ gate, task }) => <option value={task.id} key={task.id}>{gate.title} · {task.title}</option>)}
            </select></label>
            <label>本次目标<textarea value={goal} onChange={(event) => setGoal(event.target.value)} /></label>
            <label>完成定义<textarea value={doneDefinition} onChange={(event) => setDoneDefinition(event.target.value)} /></label>
            <label>计划时长<select value={plannedMinutes} onChange={(event) => setPlannedMinutes(Number(event.target.value))}><option value={30}>30 分钟</option><option value={45}>45 分钟</option><option value={60}>60 分钟</option><option value={90}>90 分钟</option><option value={120}>120 分钟</option><option value={180}>180 分钟</option></select></label>
            <button className="primary focus-start-button" onClick={start} disabled={!selected || goal.trim().length < 6 || doneDefinition.trim().length < 6}><Play size={17} /> 开始工作会话</button>
          </div>
        )}
      </section>
    </div>
  );
}

export function ExecutionCockpit({
  state,
  updateState,
  onNavigate,
}: {
  state: AppState;
  updateState: UpdateState;
  onNavigate: (view: ViewId) => void;
}) {
  const project = state.project!;
  const [sessionOpen, setSessionOpen] = useState(false);
  const [missionOpen, setMissionOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [activePreflightGate, setActivePreflightGate] = useState<GateId>(() =>
    project ? gateOrder.find((id) => project.gates[id].status !== "pass") ?? "release" : "topic",
  );
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const week = getProjectWeek(project);
  const mission = getWeeklyMission(project, week);
  const suggestion = suggestWeeklyMission(project, week);
  const [missionForm, setMissionForm] = useState<WeeklyMissionInput>(() => mission
    ? {
        outcome: mission.outcome,
        priorityTaskIds: mission.priorityTaskIds,
        evidenceTarget: mission.evidenceTarget,
        risk: mission.risk,
      }
    : suggestion);
  const lookup = taskLookup(project);
  const activeSession = project.workSessions.find((session) => session.status === "active");
  const completedSessions = project.workSessions.filter((session) => session.week === week && session.status === "completed");
  const risks = getCockpitRisks(state);
  const preflight = getGatePreflight(project, activePreflightGate);
  const [reviewDraft, setReviewDraft] = useState(() => buildWeeklyReviewDraft(project, week));

  const resetMissionForm = () => {
    const current = getWeeklyMission(project, week);
    setMissionForm(current ? {
      outcome: current.outcome,
      priorityTaskIds: current.priorityTaskIds,
      evidenceTarget: current.evidenceTarget,
      risk: current.risk,
    } : suggestWeeklyMission(project, week));
  };

  const saveMission = () => {
    try {
      updateState((draft) => upsertWeeklyMission(draft.project!, week, missionForm));
      setMissionOpen(false);
      setError("");
      setNotice("本周战役已保存。");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "无法保存本周战役");
    }
  };

  const openReview = () => {
    setReviewDraft(buildWeeklyReviewDraft(project, week));
    setReviewOpen(true);
  };

  const saveReview = () => {
    const now = new Date().toISOString();
    updateState((draft) => {
      const currentProject = draft.project!;
      const existing = currentProject.weeklyReviews.find((review) => review.week === week);
      if (existing) Object.assign(existing, reviewDraft, { updatedAt: now });
      else currentProject.weeklyReviews.unshift({ id: crypto.randomUUID(), ...reviewDraft, createdAt: now, updatedAt: now });
      const existingMission = currentProject.weeklyMissions.find((item) => item.week === week);
      if (existingMission) existingMission.updatedAt = now;
      recordActivity(currentProject, {
        type: "review",
        label: `确认第 ${week} 周自动复盘`,
        detail: `${reviewDraft.taskIds.length} 个任务 · ${reviewDraft.evidenceIds.length} 条证据 · ${reviewDraft.decisionIds.length} 个决策`,
        createdAt: now,
      });
    });
    setReviewOpen(false);
    setNotice("本周复盘已确认，所有引用来自真实会话和项目资产。");
  };

  return (
    <section className="execution-cockpit" aria-labelledby="cockpit-title">
      <header className="cockpit-heading">
        <div><span className="eyebrow">MISSION CONTROL / W{week}</span><h2 id="cockpit-title">把本周结果、一次行动和关卡证据放在同一张地图</h2><p>不再靠记忆穿梭页面。先锁定结果，再用工作会话把成果直接接回任务、证据和决策。</p></div>
        <div className="cockpit-version"><span>v0.11</span><strong>实战驾驶舱</strong></div>
      </header>

      {notice ? <div className="cockpit-notice" role="status"><Check size={14} />{notice}</div> : null}
      {error ? <div className="cockpit-notice error" role="alert"><AlertTriangle size={14} />{error}</div> : null}

      <div className="mission-grid">
        <article className={`weekly-mission ${mission ? "defined" : "missing"}`}>
          <div className="mission-index"><span>W{String(week).padStart(2, "0")}</span><Flag size={20} /></div>
          <div className="mission-body">
            <small>本周唯一结果</small>
            <h3>{mission?.outcome ?? "先定义这一周真正要交付什么"}</h3>
            <div className="mission-priorities">
              {(mission?.priorityTaskIds ?? suggestion.priorityTaskIds).map((taskId, index) => {
                const entry = lookup.get(taskId);
                return <span key={taskId}><b>0{index + 1}</b>{entry?.task.title ?? "待恢复任务"}</span>;
              })}
            </div>
            <div className="mission-evidence"><Target size={15} /><span><strong>证据目标</strong>{mission?.evidenceTarget ?? suggestion.evidenceTarget}</span></div>
            <div className="mission-risk"><ShieldAlert size={15} /><span><strong>边界 / 风险</strong>{mission?.risk ?? suggestion.risk}</span></div>
          </div>
          <button className="secondary" onClick={() => { resetMissionForm(); setMissionOpen((value) => !value); }}>{mission ? "调整战役" : "锁定本周战役"}</button>
        </article>

        <article className={`session-launch ${activeSession ? "active" : ""}`}>
          <div className="session-signal"><i /><span>{activeSession ? "会话进行中" : "准备下一次行动"}</span></div>
          <Focus size={34} />
          <h3>{activeSession ? lookup.get(activeSession.taskId)?.task.title : "开始一个 30–90 分钟工作会话"}</h3>
          <p>{activeSession?.goal ?? "先写完成定义，结束时自动留下成果、证据、判断与下一步。"}</p>
          <div className="session-stats"><span><strong>{completedSessions.length}</strong> 本周已完成</span><span><strong>{completedSessions.reduce((sum, item) => sum + item.actualMinutes, 0)}</strong> 分钟投入</span></div>
          <button className="primary" onClick={() => setSessionOpen(true)}>{activeSession ? <><Play size={16} /> 恢复工作会话</> : <><Clock3 size={16} /> 开始专注推进</>}</button>
        </article>
      </div>

      {missionOpen ? (
        <div className="mission-editor">
          <header><div><span className="eyebrow">WEEKLY COMMITMENT</span><h3>这一周只承诺一个可验证结果</h3></div><button onClick={() => setMissionOpen(false)} aria-label="关闭本周战役编辑"><X size={17} /></button></header>
          <label className="wide">本周结果<textarea value={missionForm.outcome} onChange={(event) => setMissionForm({ ...missionForm, outcome: event.target.value })} /></label>
          <fieldset>
            <legend>最多三个优先任务</legend>
            {gateOrder.flatMap((gateId) => project.gates[gateId].tasks
              .filter((task) => task.status !== "done" && getGateAccess(project, gateId) !== "locked")
              .map((task) => (
                <label key={task.id}><input type="checkbox" checked={missionForm.priorityTaskIds.includes(task.id)} disabled={!missionForm.priorityTaskIds.includes(task.id) && missionForm.priorityTaskIds.length >= 3} onChange={(event) => setMissionForm({
                  ...missionForm,
                  priorityTaskIds: event.target.checked
                    ? [...missionForm.priorityTaskIds, task.id]
                    : missionForm.priorityTaskIds.filter((id) => id !== task.id),
                })} /><span><small>{project.gates[gateId].title}</small>{task.title}</span></label>
              )))}
          </fieldset>
          <label>证据目标<textarea value={missionForm.evidenceTarget} onChange={(event) => setMissionForm({ ...missionForm, evidenceTarget: event.target.value })} /></label>
          <label>边界或最大风险<textarea value={missionForm.risk} onChange={(event) => setMissionForm({ ...missionForm, risk: event.target.value })} /></label>
          <button className="primary" onClick={saveMission}><Save size={16} /> 保存本周承诺</button>
        </div>
      ) : null}

      <div className="cockpit-lower-grid">
        <section className="risk-radar">
          <header><div><span className="eyebrow">BLOCKER RADAR</span><h3>现在最可能让项目停下来的事</h3></div><Gauge size={23} /></header>
          <div>
            {risks.length ? risks.map((risk) => (
              <button className={risk.severity} onClick={() => onNavigate(risk.view)} key={risk.id}>
                <span>{risk.severity === "high" ? <AlertTriangle size={15} /> : <ShieldAlert size={15} />}</span>
                <div><strong>{risk.label}</strong><small>{risk.detail}</small></div>
                <ArrowRight size={15} />
              </button>
            )) : <div className="radar-clear"><Check size={22} /><strong>没有明确阻断信号</strong><p>继续完成当前工作会话，并让结果进入证据链。</p></div>}
          </div>
        </section>

        <section className="gate-preflight">
          <header>
            <div><span className="eyebrow">GATE REHEARSAL</span><h3>正式检查前，先看清还差什么</h3></div>
            <div className="preflight-score"><strong>{preflight.completed}/{preflight.total}</strong><span>{preflight.ready ? "可正式检查" : "仍有阻断"}</span></div>
          </header>
          <div className="preflight-tabs">
            {gateOrder.map((gateId) => <button aria-pressed={activePreflightGate === gateId} className={activePreflightGate === gateId ? "active" : ""} onClick={() => setActivePreflightGate(gateId)} key={gateId}>{project.gates[gateId].title}</button>)}
          </div>
          <div className="preflight-list">
            {preflight.items.map((item) => (
              <button className={item.ready ? "ready" : item.blocking ? "missing" : "enhance"} onClick={() => onNavigate(item.view)} key={item.id}>
                <span>{item.ready ? <Check size={14} /> : item.blocking ? <X size={14} /> : <Target size={14} />}</span>
                <div><strong>{item.label}{item.blocking ? <em>必过</em> : <em>增强证明</em>}</strong><small>{item.detail}</small></div>
              </button>
            ))}
          </div>
          <footer>
            <button className="secondary" onClick={() => downloadTextFile(buildGatePreflightMarkdown(project, activePreflightGate), `${safeDownloadStem(project.title)}-${activePreflightGate}-preflight.md`, "text/markdown;charset=utf-8")}><Download size={15} /> 导出预演包</button>
            <button className="primary" onClick={() => onNavigate("project")}><ClipboardCheck size={15} /> 打开关卡材料</button>
          </footer>
        </section>
      </div>

      <section className="auto-retro">
        <div><span className="eyebrow">AUTO-DRAFT RETRO</span><h3>用本周真实会话生成复盘草稿</h3><p>{completedSessions.length ? `已读取 ${completedSessions.length} 次完成会话；只引用关联任务、证据与决策。` : "还没有完成会话，草稿会明确保留“尚未形成交付”。"}</p></div>
        <button className="secondary" onClick={openReview}><FileText size={15} /> 生成并校准复盘</button>
        {reviewOpen ? (
          <div className="auto-retro-editor">
            <label>本周完成<textarea value={reviewDraft.accomplished} onChange={(event) => setReviewDraft({ ...reviewDraft, accomplished: event.target.value })} /></label>
            <label>当前阻碍<textarea value={reviewDraft.blocker} onChange={(event) => setReviewDraft({ ...reviewDraft, blocker: event.target.value })} /></label>
            <label>下一焦点<textarea value={reviewDraft.nextFocus} onChange={(event) => setReviewDraft({ ...reviewDraft, nextFocus: event.target.value })} /></label>
            <div><span>{reviewDraft.taskIds.length} 任务 · {reviewDraft.evidenceIds.length} 证据 · {reviewDraft.decisionIds.length} 决策</span><button onClick={() => { setReviewDraft(buildWeeklyReviewDraft(project, week)); }}><RotateCcw size={14} /> 重建草稿</button><button className="primary" onClick={saveReview} disabled={!reviewDraft.accomplished.trim() || !reviewDraft.nextFocus.trim()}><Check size={15} /> 确认本周复盘</button></div>
          </div>
        ) : null}
      </section>

      {sessionOpen ? <WorkSessionDialog state={state} updateState={updateState} onClose={() => setSessionOpen(false)} /> : null}
    </section>
  );
}
