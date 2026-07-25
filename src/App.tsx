import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Bot,
  CalendarDays,
  Check,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  Compass,
  Database,
  Download,
  FileText,
  Flag,
  FolderKanban,
  Gauge,
  GitCommit,
  Home,
  History,
  Import,
  Lightbulb,
  Link2,
  ListChecks,
  Map as MapIcon,
  Menu,
  MessageCircleQuestion,
  Mountain,
  NotebookPen,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import {
  abilityDimensions,
  completeTask,
  createProject,
  defaultProjectPlan,
  gateOrder,
  getCurrentTask,
  getNextAction,
  getProjectWeek,
  getProgress,
  getTasksForWeek,
  getTaskCompletion,
  getTaskScheduleStatus,
  getWeeklyLoad,
  recordActivity,
  runGateCheck,
  snapshotSubmission,
  type AbilityDimension,
  type AppState,
  type CoachLog,
  type EvidenceType,
  type Gate,
  type GateId,
  type ProjectPlan,
  type Submission,
  type ViewId,
} from "./domain";
import { SectionTitle, StatusPill, SubmissionEditor, formatDate, type UpdateState } from "./components/shared";
import { Onboarding } from "./features/onboarding/Onboarding";
import { EvidenceCenter as EvidenceCenterV04 } from "./features/evidence/EvidenceCenter";
import { cloneState } from "./state";
import { downloadBackup, loadState, parseBackup, saveState } from "./storage";

const navigation: Array<{ id: ViewId; label: string; icon: typeof Home }> = [
  { id: "home", label: "成长首页", icon: Home },
  { id: "warmup", label: "热身路线", icon: Flag },
  { id: "project", label: "项目工作台", icon: FolderKanban },
  { id: "evidence", label: "成果与决策", icon: Database },
  { id: "ability", label: "能力证据", icon: Gauge },
  { id: "portfolio", label: "作品集", icon: FileText },
  { id: "tuning", label: "调优记录", icon: ClipboardCheck },
];

const modeConfig = {
  question: { label: "追问我的思路", icon: MessageCircleQuestion, hint: "暴露假设和矛盾" },
  example: { label: "给我一个示例", icon: Lightbulb, hint: "查看相邻场景结构" },
  rubric: { label: "按 Rubric 检查", icon: ClipboardCheck, hint: "逐项引用当前证据" },
  next: { label: "帮我拆解下一步", icon: MapIcon, hint: "得到 30–90 分钟行动" },
} as const;

type CoachMode = keyof typeof modeConfig;

function Dashboard({
  state,
  onNavigate,
  updateState,
}: {
  state: AppState;
  onNavigate: (view: ViewId) => void;
  updateState: UpdateState;
}) {
  const next = getNextAction(state);
  const progress = getProgress(state);
  const passedGates = state.project ? gateOrder.filter((id) => state.project?.gates[id].status === "pass").length : 0;
  const projectProgress = state.project ? getTaskCompletion(state.project) : null;
  const current = state.project ? getCurrentTask(state.project) : null;
  const week = state.project ? getProjectWeek(state.project) : 0;
  const projectTasks = state.project ? gateOrder.flatMap((id) => state.project!.gates[id].tasks) : [];
  const overdueTasks = projectTasks.filter((task) => getTaskScheduleStatus(task) === "overdue");
  const todayTasks = projectTasks.filter((task) => getTaskScheduleStatus(task) === "today");
  const blockedTasks = projectTasks.filter((task) => task.status !== "done" && task.blocker.trim());
  const currentLoad = state.project ? getWeeklyLoad(state.project, week) : null;
  const [reviewOpen, setReviewOpen] = useState(false);
  const [review, setReview] = useState({ accomplished: "", blocker: "", nextFocus: "" });

  return (
    <div className="page">
      <section className="dashboard-hero">
        <div>
          <span className="eyebrow">TODAY’S WAYPOINT</span>
          <p className="greeting">你好，{state.profile?.name}</p>
          <h1>别看整座山。<br />只抵达下一个路标。</h1>
          <button className="signal-action" onClick={() => onNavigate(next.view)}>
            <span className="action-index">NEXT</span>
            <span><strong>{next.label}</strong><small>{next.detail}</small></span>
            <ArrowRight size={24} />
          </button>
        </div>
        <div className="progress-orbit" style={{ "--progress": `${progress * 3.6}deg` } as React.CSSProperties}>
          <div><strong>{progress}%</strong><span>首轮闭环</span></div>
        </div>
      </section>

      <section className="route-overview">
        <div className="section-heading">
          <div><span className="eyebrow">THE ROUTE</span><h2>你的完整路线</h2></div>
          <span className="quiet-note">通过以证据为准，不以用时为准</span>
        </div>
        <div className="route-cards">
          <article className="route-card complete">
            <span className="route-number">00</span><Check size={18} />
            <h3>能力诊断</h3><p>基线已建立</p>
          </article>
          <article className={`route-card ${state.warmup.every((day) => day.completed) ? "complete" : "active"}`}>
            <span className="route-number">01</span><Flag size={18} />
            <h3>热身项目</h3><p>{state.warmup.filter((day) => day.completed).length} / 3 天</p>
          </article>
          {gateOrder.map((id, index) => {
            const gate = state.project?.gates[id];
            return (
              <article className={`route-card ${gate?.status === "pass" ? "complete" : gate ? "active" : ""}`} key={id}>
                <span className="route-number">0{index + 2}</span>{gate?.status === "pass" ? <Check size={18} /> : <Target size={18} />}
                <h3>{gate?.title ?? ["选题关", "方案关", "Demo 关", "发布关"][index]}</h3>
                <p>{gate ? (gate.status === "pass" ? "证据已通过" : gate.duration) : "等待主项目"}</p>
              </article>
            );
          })}
        </div>
      </section>

      {state.project ? (
        <section className="execution-snapshot">
          <div className="snapshot-lead">
            <span className="eyebrow">EXECUTION SIGNALS</span>
            <h2>{state.project.status === "paused" ? "项目暂停中，路线完整保留" : overdueTasks.length ? `${overdueTasks.length} 项计划需要重新判断` : "执行节奏正常"}</h2>
            <p>{state.project.activity[0] ? `最近记录：${state.project.activity[0].label} · ${formatDate(state.project.activity[0].createdAt)}` : "完成第一个任务后，这里会保留你的恢复上下文。"}</p>
          </div>
          <button onClick={() => onNavigate("project")}>
            <strong>{todayTasks.length}</strong><span>今天计划</span>
          </button>
          <button className={overdueTasks.length ? "risk" : ""} onClick={() => onNavigate("project")}>
            <strong>{overdueTasks.length}</strong><span>已逾期</span>
          </button>
          <button className={blockedTasks.length ? "risk" : ""} onClick={() => onNavigate("project")}>
            <strong>{blockedTasks.length}</strong><span>有阻碍</span>
          </button>
          <button onClick={() => onNavigate("project")}>
            <strong>{currentLoad?.actualMinutes ?? 0}</strong><span>本周投入 / 分钟</span>
          </button>
        </section>
      ) : null}

      <section className="dashboard-grid">
        <article className="field-card">
          <div className="card-kicker"><FolderKanban size={17} /> 当前项目 {state.project ? `· 第 ${week} 周` : ""}</div>
          <h3>{state.project?.title ?? "还没有个人主项目"}</h3>
          <p>{current ? `${current.gate.title} / ${current.task.title}：${current.task.objective}` : state.project?.summary ?? "先完成三天热身，验证你能跑通一次缩小版交付闭环。"}</p>
          {projectProgress ? <div className="inline-progress"><i><b style={{ width: `${projectProgress.percent}%` }} /></i><span>{projectProgress.done} / {projectProgress.total} 个任务</span></div> : null}
          <button className="text-button" onClick={() => onNavigate(state.project ? "project" : "warmup")}>
            {state.project ? "打开工作台" : "查看热身路线"} <ChevronRight size={16} />
          </button>
        </article>
        <article className="field-card dark">
          <div className="card-kicker"><Database size={17} /> 过程资产</div>
          <div className="big-stat">{state.project?.evidence.length ?? 0}<small> 条证据</small></div>
          <p>{state.project?.decisions.length ?? 0} 条关键决策 · {passedGates} / 4 个关卡通过。材料越可回溯，作品集越可信。</p>
          <button className="text-button light" onClick={() => onNavigate("evidence")}>整理成果与决策 <ChevronRight size={16} /></button>
        </article>
        <article className="field-card ruled">
          <div className="card-kicker"><ClipboardCheck size={17} /> 调优日志</div>
          <div className="big-stat">{state.tuningIssues.filter((issue) => !issue.resolved).length}<small> 条待处理</small></div>
          <p>遇到停滞、绕过、误判时立刻记下，这就是自测最有价值的产物。</p>
          <button className="text-button" onClick={() => onNavigate("tuning")}>记录问题 <ChevronRight size={16} /></button>
        </article>
      </section>

      {state.project ? (
        <section className="weekly-review-card">
          <div>
            <span className="eyebrow">WEEKLY CHECK-IN / W{week}</span>
            <h2>让项目保持连续，而不是靠记忆重启</h2>
            <p>{state.project.weeklyReviews[0]?.week === week ? `本周已复盘：${state.project.weeklyReviews[0].nextFocus}` : "用三句话留下本周成果、阻碍和下一焦点。"}</p>
          </div>
          <button className="secondary" onClick={() => {
            if (!reviewOpen) {
              const existing = state.project?.weeklyReviews.find((item) => item.week === week);
              setReview(existing
                ? { accomplished: existing.accomplished, blocker: existing.blocker, nextFocus: existing.nextFocus }
                : { accomplished: "", blocker: "", nextFocus: "" });
            }
            setReviewOpen((value) => !value);
          }}><NotebookPen size={16} /> {reviewOpen ? "收起" : state.project.weeklyReviews.some((item) => item.week === week) ? "编辑本周复盘" : "本周复盘"}</button>
          {reviewOpen ? (
            <div className="weekly-review-form">
              <label>本周完成<textarea value={review.accomplished} onChange={(event) => setReview({ ...review, accomplished: event.target.value })} placeholder="完成了什么可验证结果？" /></label>
              <label>当前阻碍<textarea value={review.blocker} onChange={(event) => setReview({ ...review, blocker: event.target.value })} placeholder="卡在哪里？需要什么信息？" /></label>
              <label>下一焦点<textarea value={review.nextFocus} onChange={(event) => setReview({ ...review, nextFocus: event.target.value })} placeholder="下一次打开项目时先做什么？" /></label>
              <button
                className="primary"
                disabled={!review.accomplished.trim() || !review.nextFocus.trim()}
                onClick={() => {
                  updateState((draft) => {
                    const project = draft.project!;
                    const now = new Date().toISOString();
                    const taskIds = getTasksForWeek(project, week)
                      .filter(({ task }) => task.status === "done")
                      .map(({ task }) => task.id);
                    const evidenceIds = project.evidence
                      .filter((item) => taskIds.includes(item.linkedTaskId))
                      .map((item) => item.id);
                    const decisionIds = project.decisions
                      .filter((item) => taskIds.includes(item.taskId))
                      .map((item) => item.id);
                    const existing = project.weeklyReviews.find((item) => item.week === week);
                    if (existing) {
                      Object.assign(existing, review, { taskIds, evidenceIds, decisionIds, updatedAt: now });
                    } else {
                      project.weeklyReviews.unshift({
                        id: crypto.randomUUID(),
                        week,
                        ...review,
                        taskIds,
                        evidenceIds,
                        decisionIds,
                        createdAt: now,
                        updatedAt: now,
                      });
                    }
                    recordActivity(project, {
                      type: "review",
                      label: `完成第 ${week} 周复盘`,
                      detail: `${taskIds.length} 个任务 · ${evidenceIds.length} 条证据 · ${decisionIds.length} 个决策`,
                    });
                  });
                  setReview({ accomplished: "", blocker: "", nextFocus: "" });
                  setReviewOpen(false);
                }}
              >
                保存周复盘
              </button>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

function Warmup({
  state,
  updateState,
  openCoach,
}: {
  state: AppState;
  updateState: UpdateState;
  openCoach: (stage: string, task: string, submission: Submission, rubric: string[], gateId?: GateId, taskId?: string) => void;
}) {
  const [activeDay, setActiveDay] = useState(state.warmup.find((day) => !day.completed)?.id ?? 3);
  const day = state.warmup[activeDay - 1];
  const canComplete =
    day.submission.artifact.trim().length >= 40 &&
    day.submission.rationale.trim().length >= 15 &&
    day.submission.evidence.trim().length >= 10;

  return (
    <div className="page">
      <SectionTitle eyebrow="WARM-UP / 3 DAYS" title="先跑一次小闭环" description="构建“用户访谈洞察整理器”。目标不是复杂，而是第一次从问题走到真实反馈。" />
      <div className="warmup-timeline">
        {state.warmup.map((item) => (
          <button key={item.id} className={`${activeDay === item.id ? "active" : ""} ${item.completed ? "complete" : ""}`} onClick={() => setActiveDay(item.id)}>
            <span>{item.completed ? <Check size={16} /> : `D${item.id}`}</span>
            <div><strong>{item.title}</strong><small>{item.completed ? "已完成" : item.objective}</small></div>
          </button>
        ))}
      </div>
      <section className="workspace-card">
        <aside className="task-brief">
          <span className="eyebrow">DAY {day.id}</span>
          <h2>{day.title}</h2>
          <p>{day.objective}</p>
          <div className="deliverables">
            <span>本日必交</span>
            {day.deliverables.map((item) => <div key={item}><span className="square" /> {item}</div>)}
          </div>
          <div className="privacy-note">只提交已脱敏的访谈材料。真实姓名、联系方式和企业机密不要进入平台。</div>
        </aside>
        <div className="task-work">
          <div className="task-work-head">
            <div><span className="eyebrow">FIELD NOTES</span><h3>提交今天的证据</h3></div>
            <button className="coach-button" onClick={() => openCoach(`热身 Day ${day.id}`, day.objective, day.submission, day.deliverables)}>
              <Sparkles size={17} /> 打开 AI 陪练
            </button>
          </div>
          <SubmissionEditor
            compact
            value={day.submission}
            onChange={(submission) => updateState((draft) => { draft.warmup[activeDay - 1].submission = submission; })}
          />
          <div className="completion-bar">
            <div><strong>{day.completed ? "本日已完成" : canComplete ? "材料已达到提交要求" : "继续补齐成果、依据与证据"}</strong><small>完成后仍可回来修改，已有材料不会丢失。</small></div>
            <button
              className={day.completed ? "secondary" : "primary"}
              disabled={!canComplete}
              onClick={() => updateState((draft) => { draft.warmup[activeDay - 1].completed = !day.completed; })}
            >
              {day.completed ? <><RotateCcw size={16} /> 重新打开</> : <><Check size={16} /> 完成 Day {day.id}</>}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

function ProjectWorkspace({
  state,
  updateState,
  openCoach,
}: {
  state: AppState;
  updateState: UpdateState;
  openCoach: (stage: string, task: string, submission: Submission, rubric: string[], gateId?: GateId, taskId?: string) => void;
}) {
  const [activeGate, setActiveGate] = useState<GateId>(
    state.project ? gateOrder.find((id) => state.project?.gates[id].status !== "pass") ?? "release" : "topic",
  );
  const [projectForm, setProjectForm] = useState({
    title: "",
    summary: "",
    ...defaultProjectPlan(),
  });
  const [selectedWeek, setSelectedWeek] = useState(() => (state.project ? getProjectWeek(state.project) : 1));
  const [versionNote, setVersionNote] = useState("");

  if (!state.project) {
    const warmupDone = state.warmup.every((day) => day.completed);
    const updatePlan = <K extends keyof ProjectPlan>(key: K, value: ProjectPlan[K]) =>
      setProjectForm((current) => ({ ...current, [key]: value }));
    return (
      <div className="page">
        <SectionTitle eyebrow="MAIN EXPEDITION" title="把想法变成一份可执行的项目约定" description="先写清用户、结果、投入和边界。系统会据此生成 8 周、4 个关卡、16 个任务的交付路线。" />
        <section className="create-project-card">
          <div className="create-illustration"><Target size={54} /><span>ONE REAL PROBLEM</span></div>
          <div className="create-form">
            {!warmupDone ? <div className="warning-strip">建议先完成三天热身；你仍可提前记录选题，但主项目关卡不会因此自动通过。</div> : null}
            <div className="create-grid">
              <label>项目名称<input value={projectForm.title} onChange={(event) => setProjectForm({ ...projectForm, title: event.target.value })} placeholder="例如：门店异常交接助手" /></label>
              <label>目标用户<input value={projectForm.targetUser} onChange={(event) => updatePlan("targetUser", event.target.value)} placeholder="你可以实际接触到的具体人群" /></label>
              <label className="full">一句话挑战<textarea value={projectForm.summary} onChange={(event) => setProjectForm({ ...projectForm, summary: event.target.value })} placeholder="为哪类用户，在什么场景，解决什么问题？" /></label>
              <label className="full">希望改变的结果<textarea value={projectForm.targetOutcome} onChange={(event) => updatePlan("targetOutcome", event.target.value)} placeholder="描述可观察的用户行为或业务结果，不写“上线某功能”。" /></label>
              <label>开始日期<input type="date" value={projectForm.startDate} onChange={(event) => updatePlan("startDate", event.target.value)} /></label>
              <label>项目周期<select value={projectForm.durationWeeks} onChange={(event) => updatePlan("durationWeeks", Number(event.target.value))}><option value={6}>6 周</option><option value={8}>8 周</option><option value={10}>10 周</option><option value={12}>12 周</option></select></label>
              <label>每周投入<select value={projectForm.weeklyHours} onChange={(event) => updatePlan("weeklyHours", Number(event.target.value))}><option value={4}>4 小时</option><option value={6}>6 小时</option><option value={8}>8 小时</option><option value={12}>12 小时</option><option value={16}>16 小时</option></select></label>
              <label>成功信号<input value={projectForm.successSignal} onChange={(event) => updatePlan("successSignal", event.target.value)} placeholder="例如：3 名用户独立完成核心任务" /></label>
              <label>已知约束<textarea value={projectForm.constraints} onChange={(event) => updatePlan("constraints", event.target.value)} placeholder="时间、数据、技术、可接触用户…" /></label>
              <label>本轮不做<textarea value={projectForm.nonGoals} onChange={(event) => updatePlan("nonGoals", event.target.value)} placeholder="明确排除配套后台、商业化等范围" /></label>
            </div>
            <button
              className="primary"
              disabled={projectForm.title.trim().length < 2 || projectForm.summary.trim().length < 15 || projectForm.targetUser.trim().length < 2 || projectForm.targetOutcome.trim().length < 8}
              onClick={() => updateState((draft) => {
                const { title, summary, ...plan } = projectForm;
                draft.project = createProject({ title: title.trim(), summary: summary.trim(), plan });
              })}
            >
              建立项目路线 <ArrowRight size={18} />
            </button>
          </div>
        </section>
      </div>
    );
  }

  const gate = state.project.gates[activeGate];
  const task = gate.tasks.find((item) => item.id === gate.activeTaskId) ?? gate.tasks[0];
  const taskDone = gate.tasks.filter((item) => item.status === "done").length;
  const allTasksDone = taskDone === gate.tasks.length;
  const linkedEvidence = state.project.evidence.filter((item) => item.linkedGateId === activeGate);
  const progress = getTaskCompletion(state.project);
  const week = getProjectWeek(state.project);
  const weekTasks = getTasksForWeek(state.project, selectedWeek);
  const weekLoad = getWeeklyLoad(state.project, selectedWeek);
  const statusLabels = { done: "已完成", overdue: "已逾期", today: "今天", upcoming: "待执行" } as const;

  const saveVersion = () => {
    updateState((draft) => {
      const project = draft.project!;
      const current = project.gates[activeGate].tasks.find((item) => item.id === task.id)!;
      const note = versionNote.trim() || `第 ${current.submission.versions.length + 1} 版`;
      current.submission.versions.unshift(snapshotSubmission(current.submission, note));
      recordActivity(project, {
        type: "task",
        label: `保存版本：${current.title}`,
        detail: note,
        gateId: activeGate,
        taskId: task.id,
      });
    });
    setVersionNote("");
  };

  const buildGateSummary = () => {
    updateState((draft) => {
      const current = draft.project!.gates[activeGate];
      const artifacts = current.tasks.map((item) => `【${item.title}】\n${item.submission.artifact}`).filter((item) => item.trim()).join("\n\n");
      const rationales = current.tasks.map((item) => item.submission.rationale).filter(Boolean).join("\n");
      const ai = current.tasks.map((item) => item.submission.aiContribution).filter(Boolean).join("\n");
      current.submission = {
        ...current.submission,
        artifact: artifacts,
        rationale: rationales,
        aiContribution: ai,
        evidence: linkedEvidence.map((item) => `${item.title}${item.url ? `：${item.url}` : ""}`).join("\n"),
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const runCheck = () => {
    updateState((draft) => {
      runGateCheck(draft.project!, activeGate);
    });
  };

  return (
    <div className="page project-page">
      <div className="project-heading">
        <div><span className="eyebrow">ACTIVE EXPEDITION</span><h1>{state.project.title}</h1><p>{state.project.summary}</p></div>
        <div className="project-heading-actions">
          <div className="project-meta-stack"><span><CalendarDays size={14} /> 第 {week} / {state.project.plan.durationWeeks} 周</span><span><Clock3 size={14} /> 每周 {state.project.plan.weeklyHours} 小时</span><span>{progress.done} / {progress.total} 任务</span></div>
          <button
            className="status-control"
            onClick={() => updateState((draft) => {
              const project = draft.project!;
              const paused = project.status === "paused";
              project.status = paused ? "active" : "paused";
              recordActivity(project, {
                type: "task",
                label: paused ? "恢复项目" : "暂停项目",
                detail: paused ? "继续按保留的路线推进" : "暂时停止计划节奏，所有材料保持不变",
              });
            })}
          >
            {state.project.status === "paused" ? <><Play size={15} /> 恢复项目</> : <><Pause size={15} /> 暂停项目</>}
          </button>
        </div>
      </div>
      {state.project.status === "paused" ? (
        <div className="paused-banner"><Pause size={17} /><div><strong>项目已暂停</strong><span>计划、证据和历史记录都已保留。恢复后再继续计入执行节奏。</span></div></div>
      ) : null}
      <div className="project-plan-strip">
        <div><small>目标用户</small><strong>{state.project.plan.targetUser || "待补充"}</strong></div>
        <div><small>目标结果</small><strong>{state.project.plan.targetOutcome || "待补充"}</strong></div>
        <div><small>成功信号</small><strong>{state.project.plan.successSignal || "待补充"}</strong></div>
        <div><small>本轮不做</small><strong>{state.project.plan.nonGoals || "待补充"}</strong></div>
      </div>
      <details className="plan-editor">
        <summary><NotebookPen size={15} /> 编辑项目约定</summary>
        <div className="plan-editor-grid">
          <label>目标用户<input value={state.project.plan.targetUser} onChange={(event) => updateState((draft) => { draft.project!.plan.targetUser = event.target.value; })} /></label>
          <label>成功信号<input value={state.project.plan.successSignal} onChange={(event) => updateState((draft) => { draft.project!.plan.successSignal = event.target.value; })} /></label>
          <label className="full">目标结果<textarea value={state.project.plan.targetOutcome} onChange={(event) => updateState((draft) => { draft.project!.plan.targetOutcome = event.target.value; })} /></label>
          <label>已知约束<textarea value={state.project.plan.constraints} onChange={(event) => updateState((draft) => { draft.project!.plan.constraints = event.target.value; })} /></label>
          <label>本轮不做<textarea value={state.project.plan.nonGoals} onChange={(event) => updateState((draft) => { draft.project!.plan.nonGoals = event.target.value; })} /></label>
          <label>开始日期<input type="date" value={state.project.plan.startDate} onChange={(event) => updateState((draft) => { draft.project!.plan.startDate = event.target.value; })} /></label>
          <label>每周投入<select value={state.project.plan.weeklyHours} onChange={(event) => updateState((draft) => { draft.project!.plan.weeklyHours = Number(event.target.value); })}><option value={4}>4 小时</option><option value={6}>6 小时</option><option value={8}>8 小时</option><option value={12}>12 小时</option><option value={16}>16 小时</option></select></label>
        </div>
      </details>
      <section className="execution-board">
        <div className="execution-head">
          <div><span className="eyebrow">WEEKLY ROUTE</span><h2>把路线变成这一周能完成的动作</h2></div>
          <div className={`load-meter ${weekLoad.percent > 100 ? "over" : ""}`}>
            <span>本周计划</span>
            <strong>{Math.round(weekLoad.plannedMinutes / 60 * 10) / 10}h / {state.project.plan.weeklyHours}h</strong>
            <i><b style={{ width: `${Math.min(100, weekLoad.percent)}%` }} /></i>
            <small>{weekLoad.actualMinutes} 分钟已投入 · {weekLoad.percent > 100 ? `超出容量 ${weekLoad.percent - 100}%` : `剩余 ${Math.max(0, weekLoad.capacityMinutes - weekLoad.plannedMinutes)} 分钟缓冲`}</small>
          </div>
        </div>
        <div className="week-picker" aria-label="选择项目周">
          {Array.from({ length: state.project.plan.durationWeeks }, (_, index) => index + 1).map((item) => (
            <button className={selectedWeek === item ? "active" : ""} onClick={() => setSelectedWeek(item)} key={item}>
              <span>W{item}</span>
              <small>{getTasksForWeek(state.project!, item).filter(({ task: itemTask }) => itemTask.status === "done").length}/{getTasksForWeek(state.project!, item).length}</small>
            </button>
          ))}
        </div>
        <div className="week-task-list">
          {weekTasks.length ? weekTasks.map(({ gate: itemGate, task: itemTask }) => {
            const scheduleStatus = getTaskScheduleStatus(itemTask);
            return (
              <article className={`${scheduleStatus} ${itemTask.id === task.id ? "selected" : ""}`} key={itemTask.id}>
                <button
                  className="week-task-main"
                  onClick={() => {
                    setActiveGate(itemGate.id);
                    updateState((draft) => { draft.project!.gates[itemGate.id].activeTaskId = itemTask.id; });
                  }}
                >
                  <span className="week-task-date">{itemTask.plannedDate.slice(5).replace("-", "/")}</span>
                  <div><small>{itemGate.title}</small><strong>{itemTask.title}</strong></div>
                  <em>{statusLabels[scheduleStatus]}</em>
                </button>
                <div className="week-task-effort"><Clock3 size={13} /><span>{itemTask.actualMinutes || 0}/{itemTask.durationMinutes} min</span></div>
              </article>
            );
          }) : <div className="empty-week">本周还没有任务。可在下方任务执行卡调整计划日期。</div>}
        </div>
      </section>
      <div className="gate-tabs">
        {gateOrder.map((id, index) => {
          const item = state.project!.gates[id];
          return (
            <button className={activeGate === id ? "active" : ""} onClick={() => setActiveGate(id)} key={id}>
              <span>{item.status === "pass" ? <Check size={15} /> : index + 1}</span>
              <div><strong>{item.title}</strong><small>{item.status === "pass" ? "已通过" : item.duration}</small></div>
            </button>
          );
        })}
      </div>

      <div className="project-workspace">
        <section className="gate-main">
          <div className="gate-question">
            <div><span className="eyebrow">GATE {gateOrder.indexOf(activeGate) + 1} · {taskDone}/{gate.tasks.length} TASKS</span><h2>{gate.question}</h2></div>
            <StatusPill status={gate.status} />
          </div>
          <div className="task-route">
            {gate.tasks.map((item, index) => (
              <button
                key={item.id}
                className={`${item.id === task.id ? "active" : ""} ${item.status}`}
                onClick={() => {
                  setSelectedWeek(item.plannedWeek);
                  updateState((draft) => { draft.project!.gates[activeGate].activeTaskId = item.id; });
                }}
              >
                <span>{item.status === "done" ? <Check size={14} /> : index + 1}</span>
                <div><strong>{item.title}</strong><small>{item.plannedDate.slice(5).replace("-", "/")} · {item.durationMinutes} 分钟 · {item.status === "doing" ? "进行中" : item.status === "done" ? "已完成" : "待开始"}</small></div>
              </button>
            ))}
          </div>
          <article className="task-detail">
            <header>
              <div><span className="eyebrow">CURRENT TASK</span><h3>{task.title}</h3><p>{task.objective}</p></div>
              <span className="duration-badge"><Clock3 size={14} /> {task.durationMinutes} 分钟</span>
            </header>
            <div className="task-guide-grid">
              <div><strong>开始前准备</strong>{task.inputs.map((item) => <p key={item}><span />{item}</p>)}</div>
              <div><strong>建议步骤</strong>{task.steps.map((item, index) => <p key={item}><b>{index + 1}</b>{item}</p>)}</div>
              <div><strong>完成产物</strong>{task.deliverables.map((item) => <p key={item}><Check size={13} />{item}</p>)}</div>
              <div className="mistakes"><strong>常见偏差</strong>{task.commonMistakes.map((item) => <p key={item}>{item}</p>)}</div>
            </div>
            <div className="execution-fields">
              <label>计划日期<input type="date" value={task.plannedDate} onChange={(event) => updateState((draft) => {
                const current = draft.project!.gates[activeGate].tasks.find((item) => item.id === task.id)!;
                current.plannedDate = event.target.value;
                const start = new Date(`${draft.project!.plan.startDate}T00:00:00.000Z`);
                const planned = new Date(`${event.target.value}T00:00:00.000Z`);
                current.plannedWeek = Math.min(
                  draft.project!.plan.durationWeeks,
                  Math.max(1, Math.floor((planned.getTime() - start.getTime()) / 604_800_000) + 1),
                );
              })} /></label>
              <label>实际投入（分钟）<input type="number" min={0} step={5} value={task.actualMinutes || ""} placeholder={String(task.durationMinutes)} onChange={(event) => updateState((draft) => {
                const current = draft.project!.gates[activeGate].tasks.find((item) => item.id === task.id)!;
                current.actualMinutes = Math.max(0, Number(event.target.value));
                current.lastWorkedAt = new Date().toISOString();
              })} /></label>
              <label className="wide">当前阻碍<input value={task.blocker} onChange={(event) => updateState((draft) => {
                draft.project!.gates[activeGate].tasks.find((item) => item.id === task.id)!.blocker = event.target.value;
              })} placeholder="没有阻碍可留空；有阻碍时写清缺少的信息或行动" /></label>
              <label className="wide">完成说明<input value={task.completionNote} onChange={(event) => updateState((draft) => {
                draft.project!.gates[activeGate].tasks.find((item) => item.id === task.id)!.completionNote = event.target.value;
              })} placeholder="一句话说明本次实际完成了什么" /></label>
            </div>
          </article>
          <SubmissionEditor
            value={task.submission}
            onChange={(submission) => updateState((draft) => {
              const currentGate = draft.project!.gates[activeGate];
              const currentTask = currentGate.tasks.find((item) => item.id === task.id)!;
              currentTask.submission = submission;
              if (currentTask.status === "todo") currentTask.status = "doing";
              if (currentGate.status === "pass") currentGate.status = "revise";
            })}
          />
          <div className="gate-actions">
            <label className="version-note-field"><span>版本变化</span><input value={versionNote} onChange={(event) => setVersionNote(event.target.value)} placeholder="例如：根据访谈缩小用户范围" /></label>
            <button className="secondary" onClick={saveVersion} disabled={!task.submission.artifact.trim()}><GitCommit size={16} /> 保存版本</button>
            <button className="coach-button" onClick={() => openCoach(gate.title, `${task.title}：${task.objective}`, task.submission, task.rubric, activeGate, task.id)}>
              <Bot size={17} /> AI 陪练
            </button>
            <button
              className={task.status === "done" ? "secondary" : "primary"}
              disabled={task.status !== "done" && (
                task.submission.artifact.trim().length < 40 ||
                task.actualMinutes <= 0 ||
                task.completionNote.trim().length < 4
              )}
              onClick={() => updateState((draft) => {
                const project = draft.project!;
                const currentTask = project.gates[activeGate].tasks.find((item) => item.id === task.id)!;
                if (currentTask.status === "done") {
                  currentTask.status = "doing";
                  recordActivity(project, {
                    type: "task",
                    label: `重新打开任务：${currentTask.title}`,
                    detail: "任务结果需要继续修改或补充证据",
                    gateId: activeGate,
                    taskId: task.id,
                  });
                } else {
                  completeTask(project, activeGate, task.id, {
                    actualMinutes: currentTask.actualMinutes,
                    completionNote: currentTask.completionNote,
                  });
                }
              })}
            >
              {task.status === "done" ? <><RotateCcw size={16} /> 重新打开</> : <><Check size={16} /> 完成任务</>}
            </button>
          </div>
          {task.status !== "done" && (task.actualMinutes <= 0 || task.completionNote.trim().length < 4) ? (
            <p className="completion-hint">完成前请记录实际投入和一句完成说明，避免任务只留下“已做”状态。</p>
          ) : null}

          <details className="gate-summary" open={allTasksDone || gate.results.length > 0}>
            <summary><span><ClipboardCheck size={17} /> 关卡总结与证据预检</span><small>{allTasksDone ? "4 个任务已完成，可以提交关卡" : `还需完成 ${gate.tasks.length - taskDone} 个任务`}</small></summary>
            <div className="gate-summary-body">
              <div className="summary-toolbar">
                <p>先汇总四项任务，再补充阶段复盘。预检会同时检查结构化证据与任务完成状态。</p>
                <button className="secondary" onClick={buildGateSummary} disabled={!allTasksDone}><ListChecks size={16} /> 汇总任务成果</button>
              </div>
              <SubmissionEditor
                compact
                value={gate.submission}
                onChange={(submission) => updateState((draft) => {
                  const current = draft.project!.gates[activeGate];
                  current.submission = submission;
                  if (current.status === "pass") current.status = "revise";
                })}
              />
              <div className="gate-actions">
                <span className="linked-evidence-note"><Link2 size={14} /> 已关联 {linkedEvidence.length} 条结构化证据</span>
                <button className="primary" onClick={runCheck} disabled={!allTasksDone}><ClipboardCheck size={17} /> 运行证据预检</button>
              </div>
            </div>
          </details>
          {gate.results.length ? (
            <div className="review-results">
              <div className="review-head"><div><span className="eyebrow">RUBRIC REVIEW</span><h3>逐项检查结果</h3></div><StatusPill status={gate.status} /></div>
              {gate.results.map((result) => (
                <article key={result.item} className={result.status}>
                  <div><StatusPill status={result.status} /><strong>{result.item}</strong></div>
                  <p>{result.reason}</p>
                  <small><b>关联证据：</b>{result.evidence}</small>
                  {result.status === "revise" ? <small><b>下一步：</b>{result.next}</small> : null}
                </article>
              ))}
              {gate.status === "revise" ? <div className="reflection-reminder">{!allTasksDone ? "先完成本关全部任务。" : gate.submission.reflection.trim().length < 20 ? "还需完成至少 20 字的阶段复盘。" : "按逐项建议补齐材料后重新预检。"}</div> : null}
            </div>
          ) : null}
          {gate.checkHistory.length ? (
            <details className="check-history">
              <summary><GitCommit size={15} /> 检查历史 · {gate.checkHistory.length} 次</summary>
              <div>
                {gate.checkHistory.map((check, index) => (
                  <article key={check.id}>
                    <span>#{gate.checkHistory.length - index}</span>
                    <div><strong>{check.status === "pass" ? "通过" : "需修改"} · {check.results.filter((item) => item.status === "pass").length}/{check.results.length} 项</strong><small>{formatDate(check.createdAt)} · {check.completedTaskIds.length} 个任务 · {check.linkedEvidenceIds.length} 条证据</small></div>
                  </article>
                ))}
              </div>
            </details>
          ) : null}
        </section>

        <aside className="rubric-rail">
          <div className="rail-heading"><Target size={18} /><span>必过标准</span></div>
          <p>预检只判断材料完整性。事实是否真实，仍由你负责。</p>
          {gate.rubric.map((item, index) => {
            const result = gate.results[index];
            return <div className={`rubric-item ${result?.status ?? ""}`} key={item}><span>{result?.status === "pass" ? <Check size={14} /> : index + 1}</span><p>{item}</p></div>;
          })}
          <div className="ability-links">
            <span>关联能力</span>
            {gate.abilities.map((ability) => <em key={ability}>{ability}</em>)}
          </div>
          <div className="rail-evidence">
            <span>本关资产</span>
            <p>{linkedEvidence.length} 条证据 · {gate.tasks.reduce((sum, item) => sum + item.submission.versions.length, 0)} 个历史版本</p>
          </div>
          {gate.status === "pass" ? (
            <button
              className="danger-lite"
              onClick={() => updateState((draft) => {
                draft.project!.gates[activeGate].status = "revise";
                draft.project!.gates[activeGate].passedAt = undefined;
              })}
            >
              <RotateCcw size={15} /> 回退此关重新验证
            </button>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

const evidenceTypeLabels: Record<EvidenceType, string> = {
  text: "文字记录",
  link: "外部链接",
  image: "截图/图片",
  file: "文件",
  interview: "访谈",
  test: "测试记录",
};

function AbilityMap({ state }: { state: AppState }) {
  const evidenceByAbility = useMemo(() => {
    const map = new Map<AbilityDimension, Array<{ gate: Gate; taskCount: number; evidenceCount: number }>>();
    abilityDimensions.forEach((ability) => map.set(ability, []));
    if (state.project) {
      gateOrder.forEach((id) => {
        const gate = state.project!.gates[id];
        const taskCount = gate.tasks.filter((task) => task.status === "done").length;
        const evidenceCount = state.project!.evidence.filter((item) => item.linkedGateId === id).length;
        if (gate.status === "pass" || taskCount > 0 || evidenceCount > 0) {
          gate.abilities.forEach((ability) => map.get(ability)?.push({ gate, taskCount, evidenceCount }));
        }
      });
    }
    return map;
  }, [state.project]);

  return (
    <div className="page">
      <SectionTitle eyebrow="EVIDENCE MAP" title="能力不是分数，是可回溯的证据" description="诊断只是起点假设；只有通过关卡的真实材料，才会成为能力变化依据。" />
      <section className="ability-board">
        <div className="ability-legend"><span>基线</span><i /> <span>项目证据支持</span><i className="evidence" /></div>
        {abilityDimensions.map((ability, index) => {
          const base = state.profile?.diagnosis.scores[ability] ?? 0;
          const evidence = evidenceByAbility.get(ability) ?? [];
          const hasPassedGate = evidence.some((item) => item.gate.status === "pass");
          const supportedLevel = Math.min(2, Math.max(base, hasPassedGate ? 2 : evidence.length ? 1 : base));
          return (
            <article className="ability-row" key={ability}>
              <div className="ability-name"><span>0{index + 1}</span><strong>{ability}</strong></div>
              <div className="ability-scale">
                {[0, 1, 2, 3, 4].map((level) => (
                  <div className={`${level <= base ? "baseline" : ""} ${level <= supportedLevel && evidence.length ? "supported" : ""}`} key={level}>
                    <span>L{level}</span>
                  </div>
                ))}
              </div>
              <div className="ability-evidence">
                {evidence.length ? evidence.map(({ gate, taskCount, evidenceCount }) => <span key={gate.id}>{gate.status === "pass" ? <Check size={12} /> : <Database size={12} />} {gate.title} · {taskCount}/4 任务 · {evidenceCount} 证据</span>) : <em>等待项目证据</em>}
              </div>
            </article>
          );
        })}
      </section>
      <div className="honesty-note"><Compass size={20} /><div><strong>能力说明</strong><p>单个项目最多支持 L1–L2；L3–L4 需要在不同场景重复完成。这里不生成缺少依据的综合分。</p></div></div>
    </div>
  );
}

function Portfolio({
  state,
  updateState,
}: {
  state: AppState;
  updateState: UpdateState;
}) {
  if (!state.project) {
    return <div className="page"><SectionTitle eyebrow="PORTFOLIO" title="作品集会从项目过程自然生长" description="创建个人主项目并留下成果后，这里会自动汇总，而不是要求你重复填写。" /><div className="empty-state"><FileText size={38} /><h3>暂无项目材料</h3><p>先创建主项目。</p></div></div>;
  }
  const project = state.project;
  const allPassed = gateOrder.every((id) => project.gates[id].status === "pass");
  const exportMarkdown = () => {
    const gateSections = gateOrder.map((id, index) => {
      const gate = project.gates[id];
      const taskSections = gate.tasks.map((task) => `### ${task.title}\n\n${task.submission.artifact || "尚未记录成果"}\n\n**决策依据：** ${task.submission.rationale || "待补充"}\n\n**人机分工：** ${task.submission.aiContribution || "待补充"}`).join("\n\n");
      return `## 0${index + 1} ${gate.title}：${gate.question}\n\n${taskSections}`;
    }).join("\n\n");
    const decisions = project.decisions.map((item) => `- **${item.question}**：${item.choice}。${item.rationale}`).join("\n") || "- 尚未记录";
    const evidence = project.evidence.map((item) => `- [${evidenceTypeLabels[item.type]}] ${item.title}：${item.note}${item.url ? `（${item.url}）` : ""}`).join("\n") || "- 尚未记录";
    const markdown = `# ${project.title}\n\n${project.portfolioIntro || project.summary}\n\n## 项目约定\n\n- 目标用户：${project.plan.targetUser}\n- 目标结果：${project.plan.targetOutcome}\n- 周期：${project.plan.durationWeeks} 周，每周约 ${project.plan.weeklyHours} 小时\n- 成功信号：${project.plan.successSignal}\n- 本轮不做：${project.plan.nonGoals}\n\n${gateSections}\n\n## 关键决策\n\n${decisions}\n\n## 验证证据\n\n${evidence}\n\n## 诚实边界\n\n本案例由独立产品构建者完成；AI 仅用于辅助分析与表达，事实核验、范围取舍和最终验收由作者负责。\n`;
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${project.title.replace(/[\\/:*?"<>|]/g, "-")}-case-study.md`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="page">
      <SectionTitle eyebrow="PORTFOLIO CASE" title="把过程证据整理成可信故事" description="内容直接来自四个关卡；你只需补充开场叙事，并确认哪些信息适合公开。" />
      <div className="portfolio-layout">
        <aside className="portfolio-editor">
          <span className="eyebrow">EDITOR</span>
          <label>案例开场<textarea value={project.portfolioIntro} onChange={(event) => updateState((draft) => { draft.project!.portfolioIntro = event.target.value; })} placeholder="为什么是这个问题？你希望读者先理解什么？" /></label>
          <div className="portfolio-checks">
            {gateOrder.map((id) => <div key={id}>{project.gates[id].status === "pass" ? <Check size={15} /> : <span />} {project.gates[id].title}材料</div>)}
          </div>
          <button
            className="primary wide"
            disabled={!allPassed || project.portfolioIntro.trim().length < 30}
            onClick={() => updateState((draft) => { draft.project!.published = true; })}
          >
            {project.published ? "更新作品集版本" : "标记作品集已就绪"} <ArrowRight size={17} />
          </button>
          <button className="secondary wide portfolio-export" onClick={exportMarkdown}><Download size={16} /> 导出 Markdown 案例</button>
          {!allPassed ? <small className="form-help">四个硬关卡全部通过后才可标记就绪。</small> : null}
        </aside>
        <article className="portfolio-preview">
          <header>
            <span>STACK TRAIL / CASE 01</span>
            <h1>{project.title}</h1>
            <p>{project.portfolioIntro || project.summary}</p>
            <div className="portfolio-meta"><span>角色：独立产品构建者</span><span>周期：{project.plan.durationWeeks} 周</span><span>任务：{getTaskCompletion(project).done} / 16</span><span>状态：{project.published ? "已就绪" : "整理中"}</span></div>
          </header>
          {gateOrder.map((id, index) => {
            const gate = project.gates[id];
            return (
              <section key={id}>
                <span className="case-index">0{index + 1}</span>
                <div><small>{gate.title}</small><h2>{gate.question}</h2><p>{gate.submission.artifact || "该阶段尚未留下成果。"}</p>
                {gate.submission.rationale ? <blockquote>关键取舍：{gate.submission.rationale}</blockquote> : null}
                {gate.submission.aiContribution ? <p className="ai-note"><Bot size={15} /> 人机分工：{gate.submission.aiContribution}</p> : null}</div>
              </section>
            );
          })}
          <section>
            <span className="case-index">05</span>
            <div><small>DECISIONS & EVIDENCE</small><h2>取舍与验证资产</h2>
              <p>本项目累计记录 {project.decisions.length} 条关键决策、{project.evidence.length} 条结构化证据和 {state.coachLogs.length} 条 AI 陪练记录。</p>
              {project.decisions.slice(0, 3).map((decision) => <blockquote key={decision.id}>{decision.question} → {decision.choice}<br />依据：{decision.rationale}</blockquote>)}
              {project.evidence.slice(0, 5).map((item) => <p className="portfolio-evidence" key={item.id}><Database size={14} /> {item.title} · {evidenceTypeLabels[item.type]}</p>)}
            </div>
          </section>
        </article>
      </div>
    </div>
  );
}

function TuningLog({
  state,
  updateState,
}: {
  state: AppState;
  updateState: UpdateState;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ location: "", impact: "摩擦" as const, problem: "", workaround: "", expected: "" });
  const exportCsv = () => {
    const header = ["位置", "影响", "问题", "绕过方式", "期望修改", "状态", "记录时间"];
    const rows = state.tuningIssues.map((issue) => [issue.location, issue.impact, issue.problem, issue.workaround, issue.expected, issue.resolved ? "已解决" : "待处理", issue.createdAt]);
    const csv = [header, ...rows].map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\n");
    const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "stack-trail-tuning-log.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="page">
      <SectionTitle eyebrow="SELF-TEST LOG" title="把每一次卡住，变成产品下一版" description="记录阻断、绕过、误判和无效建议。调优清单不是附属品，而是首轮自测的核心结果。" />
      <div className="toolbar">
        <div className="issue-count"><strong>{state.tuningIssues.filter((issue) => !issue.resolved).length}</strong><span>待处理</span></div>
        <div className="button-row"><button className="secondary" onClick={exportCsv} disabled={!state.tuningIssues.length}><Download size={16} /> 导出 CSV</button><button className="primary" onClick={() => setOpen(true)}><Plus size={17} /> 记录问题</button></div>
      </div>
      {open ? (
        <section className="issue-form">
          <div className="issue-form-head"><h3>新调优记录</h3><button onClick={() => setOpen(false)} aria-label="关闭"><X size={18} /></button></div>
          <label>发生位置<input value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} placeholder="例如：方案关 / 证据预检" /></label>
          <label>影响级别<select value={form.impact} onChange={(event) => setForm({ ...form, impact: event.target.value as typeof form.impact })}><option>阻断</option><option>摩擦</option><option>误判</option><option>建议</option></select></label>
          <label className="full">发生了什么<textarea value={form.problem} onChange={(event) => setForm({ ...form, problem: event.target.value })} /></label>
          <label>临时怎么绕过<textarea value={form.workaround} onChange={(event) => setForm({ ...form, workaround: event.target.value })} /></label>
          <label>期望如何修改<textarea value={form.expected} onChange={(event) => setForm({ ...form, expected: event.target.value })} /></label>
          <button
            className="primary"
            disabled={!form.location.trim() || !form.problem.trim()}
            onClick={() => {
              updateState((draft) => {
                draft.tuningIssues.unshift({ id: crypto.randomUUID(), ...form, resolved: false, createdAt: new Date().toISOString() });
              });
              setForm({ location: "", impact: "摩擦", problem: "", workaround: "", expected: "" });
              setOpen(false);
            }}
          >
            保存记录
          </button>
        </section>
      ) : null}
      <section className="issue-list">
        {state.tuningIssues.length ? state.tuningIssues.map((issue) => (
          <article className={issue.resolved ? "resolved" : ""} key={issue.id}>
            <button className="issue-check" onClick={() => updateState((draft) => { const item = draft.tuningIssues.find((entry) => entry.id === issue.id)!; item.resolved = !item.resolved; })}>{issue.resolved ? <Check size={15} /> : null}</button>
            <div><div className="issue-meta"><span className={`impact ${issue.impact}`}>{issue.impact}</span><span>{issue.location}</span><time>{formatDate(issue.createdAt)}</time></div><h3>{issue.problem}</h3>
            <div className="issue-details"><p><strong>绕过：</strong>{issue.workaround || "无"}</p><p><strong>期望：</strong>{issue.expected || "待补充"}</p></div></div>
          </article>
        )) : <div className="empty-state"><ClipboardCheck size={36} /><h3>还没有调优记录</h3><p>自测时一旦需要绕过产品规则，就立刻记录。</p></div>}
      </section>
    </div>
  );
}

function CoachPanel({
  context,
  history,
  onClose,
  onSave,
  onUpdate,
  onConvert,
}: {
  context: { stage: string; task: string; submission: Submission; rubric: string[]; project: string; gateId?: GateId; taskId?: string };
  history: CoachLog[];
  onClose: () => void;
  onSave: (log: CoachLog) => void;
  onUpdate: (id: string, patch: Partial<Pick<CoachLog, "helpful" | "adopted" | "feedbackNote" | "adoptedAt">>) => void;
  onConvert: (id: string) => void;
}) {
  const [mode, setMode] = useState<CoachMode>("question");
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<{
    content: string;
    source: "model" | "fallback";
    meta?: { model: string; latencyMs: number; inputTokens?: number; outputTokens?: number };
  } | null>(null);
  const [savedLogId, setSavedLogId] = useState<string | null>(null);
  const [helpful, setHelpful] = useState<boolean | undefined>();
  const [adopted, setAdopted] = useState(false);
  const [feedbackNote, setFeedbackNote] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);

  const run = async (selectedMode: CoachMode) => {
    setMode(selectedMode);
    setLoading(true);
    setSavedLogId(null);
    setHelpful(undefined);
    setAdopted(false);
    setFeedbackNote("");
    try {
      const result = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: selectedMode,
          context: {
            project: context.project,
            stage: context.stage,
            task: context.task,
            artifact: context.submission.artifact,
            rationale: context.submission.rationale,
            aiContribution: context.submission.aiContribution,
            evidence: context.submission.evidence,
            rubric: context.rubric,
          },
        }),
      });
      if (!result.ok) throw new Error("coach unavailable");
      setResponse((await result.json()) as {
        content: string;
        source: "model" | "fallback";
        meta: { model: string; latencyMs: number; inputTokens?: number; outputTokens?: number };
      });
    } catch {
      setResponse({
        content: "陪练服务暂时不可用。你仍可按照右侧 Rubric 完成任务；请先补齐一条可定位证据，再重新尝试。",
        source: "fallback",
        meta: { model: "unavailable", latencyMs: 0 },
      });
    } finally {
      setLoading(false);
    }
  };

  const ActiveIcon = modeConfig[mode].icon;
  return (
    <div className="coach-overlay" role="dialog" aria-modal="true" aria-label="AI 陪练">
      <button className="coach-scrim" onClick={onClose} aria-label="关闭陪练" />
      <aside className="coach-panel">
        <header><div><span className="eyebrow">CONTEXTUAL COACH</span><h2>当前任务陪练</h2></div><button onClick={onClose} aria-label="关闭"><X size={20} /></button></header>
        <div className="context-scope"><span>本次上下文</span><strong>{context.project} / {context.stage}</strong><p>仅包含当前任务、最新成果、决策依据、AI 贡献与对应 Rubric。</p></div>
        <div className="coach-modes">
          {(Object.keys(modeConfig) as CoachMode[]).map((key) => {
            const Icon = modeConfig[key].icon;
            return <button className={mode === key ? "active" : ""} onClick={() => void run(key)} key={key}><Icon size={18} /><span><strong>{modeConfig[key].label}</strong><small>{modeConfig[key].hint}</small></span></button>;
          })}
        </div>
        <div className="coach-conversation">
          {!response && !loading ? <div className="coach-empty"><Sparkles size={28} /><p>选择上方一个固定入口。AI 不会自动修改你的成果。</p></div> : null}
          {loading ? <div className="thinking"><i /><i /><i /><span>正在检查最小上下文…</span></div> : null}
          {response && !loading ? (
            <article>
              <div className="assistant-label"><ActiveIcon size={15} /> {modeConfig[mode].label}<span>{response.source === "model" ? "模型回复" : "静态降级"}</span></div>
              <p>{response.content}</p>
              {response.meta ? <div className="coach-meta"><span>{response.meta.model}</span><span>{response.meta.latencyMs} ms</span>{response.meta.inputTokens ? <span>{response.meta.inputTokens} → {response.meta.outputTokens ?? 0} tokens</span> : null}</div> : null}
              <div className="coach-response-actions">
                <button
                  disabled={Boolean(savedLogId)}
                  onClick={() => {
                    const id = crypto.randomUUID();
                    onSave({
                      id,
                      mode,
                      stage: context.stage,
                      taskId: context.taskId,
                      content: response.content,
                      source: response.source,
                      model: response.meta?.model,
                      latencyMs: response.meta?.latencyMs,
                      inputTokens: response.meta?.inputTokens,
                      outputTokens: response.meta?.outputTokens,
                      helpful,
                      adopted,
                      feedbackNote,
                      adoptedAt: adopted ? new Date().toISOString() : undefined,
                      createdAt: new Date().toISOString(),
                    });
                    setSavedLogId(id);
                  }}
                >
                  <Save size={15} /> {savedLogId ? "已保存陪练记录" : "保存陪练记录"}
                </button>
                <button
                  className={adopted ? "selected" : ""}
                  disabled={!savedLogId}
                  onClick={() => {
                    const next = !adopted;
                    setAdopted(next);
                    onUpdate(savedLogId!, { adopted: next, adoptedAt: next ? new Date().toISOString() : undefined });
                  }}
                >
                  <Check size={14} /> {adopted ? "已采纳" : "采纳建议"}
                </button>
                <span>这条建议有帮助吗？</span>
                <button
                  className={helpful === true ? "selected" : ""}
                  aria-label="有帮助"
                  onClick={() => {
                    setHelpful(true);
                    if (savedLogId) onUpdate(savedLogId, { helpful: true });
                  }}
                >
                  有
                </button>
                <button
                  className={helpful === false ? "selected" : ""}
                  aria-label="无帮助"
                  onClick={() => {
                    setHelpful(false);
                    if (savedLogId) onUpdate(savedLogId, { helpful: false });
                  }}
                >
                  无
                </button>
              </div>
              {helpful === false ? (
                <label className="coach-feedback-note">哪里没有帮助？
                  <textarea
                    value={feedbackNote}
                    onChange={(event) => {
                      setFeedbackNote(event.target.value);
                      if (savedLogId) onUpdate(savedLogId, { feedbackNote: event.target.value });
                    }}
                    placeholder="例如：没有引用当前证据、建议过于宽泛、忽略了项目约束"
                  />
                </label>
              ) : null}
              <button className="coach-to-decision" disabled={!savedLogId} onClick={() => onConvert(savedLogId!)}>
                <GitCommit size={14} /> 转为决策草稿
              </button>
            </article>
          ) : null}
        </div>
        <div className="coach-history">
          <button onClick={() => setHistoryOpen((value) => !value)}><History size={14} /> 历史记录 · {history.length}<ChevronRight size={13} /></button>
          {historyOpen ? (
            <div>
              {history.slice(0, 6).map((log) => (
                <article key={log.id}>
                  <header><strong>{modeConfig[log.mode].label}</strong><span>{formatDate(log.createdAt)} · {log.source === "model" ? "模型" : "降级"}</span></header>
                  <p>{log.content.slice(0, 120)}{log.content.length > 120 ? "…" : ""}</p>
                  <footer>
                    <span>{log.helpful === true ? "有帮助" : log.helpful === false ? `无帮助${log.feedbackNote ? `：${log.feedbackNote}` : ""}` : "未反馈"}</span>
                    <span>{log.decisionId ? "已转为决策" : log.adopted ? "已采纳" : "未采纳"}</span>
                  </footer>
                  {!log.decisionId ? <button onClick={() => onConvert(log.id)}><GitCommit size={12} /> 转为决策草稿</button> : null}
                </article>
              ))}
              {!history.length ? <p className="coach-history-empty">还没有保存过陪练记录。</p> : null}
            </div>
          ) : null}
        </div>
        <footer><Compass size={15} /> AI 输出是建议；你负责验证事实、处理隐私并作出最终判断。</footer>
      </aside>
    </div>
  );
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [view, setView] = useState<ViewId>("home");
  const [mobileNav, setMobileNav] = useState(false);
  const [coachContext, setCoachContext] = useState<{
    stage: string; task: string; submission: Submission; rubric: string[]; project: string; gateId?: GateId; taskId?: string;
  } | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  useEffect(() => saveState(state), [state]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view]);

  const updateState = (recipe: (draft: AppState) => void) => {
    setState((current) => {
      const draft = cloneState(current);
      recipe(draft);
      return draft;
    });
  };

  if (!state.profile) {
    return <Onboarding onComplete={(profile) => updateState((draft) => { draft.profile = profile; })} />;
  }

  const openCoach = (stage: string, task: string, submission: Submission, rubric: string[], gateId?: GateId, taskId?: string) =>
    setCoachContext({ stage, task, submission, rubric, project: state.project?.title ?? "用户访谈洞察整理器", gateId, taskId });

  const page = {
    home: <Dashboard state={state} onNavigate={setView} updateState={updateState} />,
    warmup: <Warmup state={state} updateState={updateState} openCoach={openCoach} />,
    project: <ProjectWorkspace state={state} updateState={updateState} openCoach={openCoach} />,
    evidence: <EvidenceCenterV04 state={state} updateState={updateState} />,
    ability: <AbilityMap state={state} />,
    portfolio: <Portfolio state={state} updateState={updateState} />,
    tuning: <TuningLog state={state} updateState={updateState} />,
  }[view];

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? "open" : ""}`}>
        <div className="brand-lockup"><div className="brand-mark"><Mountain size={20} /></div><strong>STACK TRAIL</strong></div>
        <div className="expedition-label">SELF-TEST<br /><span>EXPEDITION 01</span></div>
        <nav>
          {navigation.map((item) => {
            const Icon = item.icon;
            return <button className={view === item.id ? "active" : ""} onClick={() => { setView(item.id); setMobileNav(false); }} key={item.id}><Icon size={18} /><span>{item.label}</span>{view === item.id ? <ChevronRight size={15} /> : null}</button>;
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="mini-progress"><div><span>首轮闭环</span><strong>{getProgress(state)}%</strong></div><i><b style={{ width: `${getProgress(state)}%` }} /></i></div>
          <button onClick={() => downloadBackup(state)}><Download size={16} /> 导出完整备份</button>
          <button onClick={() => importRef.current?.click()}><Import size={16} /> 导入备份</button>
          <input
            ref={importRef}
            type="file"
            accept="application/json"
            hidden
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              try { setState(await parseBackup(file)); } catch (error) { window.alert(error instanceof Error ? error.message : "导入失败"); }
              event.target.value = "";
            }}
          />
        </div>
      </aside>
      <div className="main-column">
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setMobileNav((value) => !value)} aria-label="打开菜单"><Menu size={20} /></button>
          <span><i /> 本地数据已保存</span>
          <div><button onClick={() => setView("tuning")}><Plus size={15} /> 记录调优问题</button><div className="avatar">{state.profile.name.slice(0, 1).toUpperCase()}</div></div>
        </header>
        <main>{page}</main>
      </div>
      {coachContext ? (
        <CoachPanel
          context={coachContext}
          history={state.coachLogs.filter((log) => !coachContext.taskId || log.taskId === coachContext.taskId)}
          onClose={() => setCoachContext(null)}
          onSave={(log) => updateState((draft) => {
            draft.coachLogs.unshift(log);
            if (draft.project) {
              recordActivity(draft.project, {
                type: "coach",
                label: `保存 AI 陪练：${modeConfig[log.mode].label}`,
                detail: `${log.source === "model" ? "模型回复" : "静态降级"} · ${log.helpful === false ? "无帮助" : "待评估"}`,
                gateId: coachContext.gateId,
                taskId: coachContext.taskId,
                createdAt: log.createdAt,
              });
            }
          })}
          onUpdate={(id, patch) => updateState((draft) => {
            const log = draft.coachLogs.find((item) => item.id === id);
            if (log) Object.assign(log, patch);
          })}
          onConvert={(logId) => {
            updateState((draft) => {
              if (!draft.project) return;
              const log = draft.coachLogs.find((item) => item.id === logId);
              if (!log || log.decisionId) return;
              const gateId = coachContext.gateId ?? gateOrder.find((id) => draft.project!.gates[id].title === log.stage) ?? "topic";
              const taskId = log.taskId ?? draft.project.gates[gateId].activeTaskId;
              const decisionId = crypto.randomUUID();
              draft.project.decisions.unshift({
                id: decisionId,
                gateId,
                taskId,
                question: `如何处理这条 ${modeConfig[log.mode].label} 建议？`,
                options: "采纳 / 部分采纳 / 拒绝",
                choice: log.adopted ? "采纳" : "待判断",
                rationale: `AI 建议：${log.content}`,
                evidenceIds: [],
                aiLogId: log.id,
                status: "draft",
                outcome: "",
                createdAt: new Date().toISOString(),
              });
              log.decisionId = decisionId;
              recordActivity(draft.project, {
                type: "coach",
                label: "AI 建议转为决策草稿",
                detail: modeConfig[log.mode].label,
                gateId,
                taskId,
              });
            });
            setCoachContext(null);
            setView("evidence");
          }}
        />
      ) : null}
    </div>
  );
}
