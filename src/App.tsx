import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Bot,
  Check,
  ChevronRight,
  ClipboardCheck,
  Compass,
  Download,
  FileText,
  Flag,
  FolderKanban,
  Gauge,
  Home,
  Import,
  Lightbulb,
  Map as MapIcon,
  Menu,
  MessageCircleQuestion,
  Mountain,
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
  createProject,
  gateOrder,
  getNextAction,
  getProgress,
  reviewSubmission,
  type AbilityDimension,
  type AppState,
  type CoachLog,
  type Gate,
  type GateId,
  type Submission,
  type ViewId,
} from "./domain";
import { downloadBackup, loadState, parseBackup, saveState } from "./storage";

const navigation: Array<{ id: ViewId; label: string; icon: typeof Home }> = [
  { id: "home", label: "成长首页", icon: Home },
  { id: "warmup", label: "热身路线", icon: Flag },
  { id: "project", label: "项目工作台", icon: FolderKanban },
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

function formatDate(value?: string): string {
  if (!value) return "尚未完成";
  return new Intl.DateTimeFormat("zh-CN", { month: "short", day: "numeric" }).format(new Date(value));
}

function cloneState(state: AppState): AppState {
  return structuredClone(state);
}

function SectionTitle({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <header className="section-title">
      <span className="eyebrow">{eyebrow}</span>
      <h1>{title}</h1>
      <p>{description}</p>
    </header>
  );
}

function StatusPill({ status }: { status: "pending" | "pass" | "revise" }) {
  const labels = { pending: "未检查", pass: "通过", revise: "需修改" };
  return <span className={`status-pill ${status}`}>{labels[status]}</span>;
}

function Onboarding({ onComplete }: { onComplete: (profile: AppState["profile"]) => void }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [careerStage, setCareerStage] = useState("3–5 年产品经验");
  const [goal, setGoal] = useState("独立完成一个可运行产品");
  const [weeklyHours, setWeeklyHours] = useState("6–8 小时");
  const [accepted, setAccepted] = useState(false);
  const [scores, setScores] = useState<Record<AbilityDimension, number>>(
    Object.fromEntries(abilityDimensions.map((item) => [item, 1])) as Record<AbilityDimension, number>,
  );

  const finish = () => {
    if (!name.trim() || !accepted) return;
    onComplete({
      name: name.trim(),
      responsibilityAccepted: accepted,
      diagnosis: {
        careerStage,
        goal,
        weeklyHours,
        scores,
        completedAt: new Date().toISOString(),
      },
    });
  };

  return (
    <main className="onboarding-shell">
      <section className="onboarding-brand">
        <div className="brand-lockup">
          <div className="brand-mark"><Mountain size={22} /></div>
          <strong>STACK TRAIL</strong>
        </div>
        <div className="onboarding-copy">
          <span className="eyebrow light">SELF-TEST EXPEDITION / 01</span>
          <h1>不是再学一门课。<br />是把一个真实产品，<em>走到底。</em></h1>
          <p>用 6–8 周完成问题、方案、Demo、验证与作品集。平台负责给路线和检查点，你负责判断与结果。</p>
        </div>
        <div className="route-sketch" aria-hidden="true">
          <span className="route-dot one" />
          <span className="route-dot two" />
          <span className="route-dot three" />
          <span className="route-dot four" />
          <span className="route-label">START</span>
          <Mountain size={84} strokeWidth={1.2} />
        </div>
        <div className="onboarding-note">单人自测版 · 数据仅保存在当前浏览器 · 可随时导出</div>
      </section>

      <section className="onboarding-form">
        <div className="step-count">0{step + 1} / 03</div>
        {step === 0 ? (
          <div className="form-step">
            <span className="eyebrow">先认识同行者</span>
            <h2>这一次，你想完成什么？</h2>
            <label>
              我该怎么称呼你？
              <input value={name} onChange={(event) => setName(event.target.value)} placeholder="你的名字" autoFocus />
            </label>
            <label>
              当前经验
              <select value={careerStage} onChange={(event) => setCareerStage(event.target.value)}>
                <option>2–3 年产品经验</option>
                <option>3–5 年产品经验</option>
                <option>5–8 年产品经验</option>
                <option>8 年以上，重新训练构建能力</option>
              </select>
            </label>
            <label>
              这轮首要目标
              <select value={goal} onChange={(event) => setGoal(event.target.value)}>
                <option>独立完成一个可运行产品</option>
                <option>补齐设计与开发断点</option>
                <option>沉淀一份可信作品集</option>
                <option>验证一个真实产品想法</option>
              </select>
            </label>
            <label>
              每周可投入
              <select value={weeklyHours} onChange={(event) => setWeeklyHours(event.target.value)}>
                <option>3–5 小时</option>
                <option>6–8 小时</option>
                <option>9–12 小时</option>
                <option>12 小时以上</option>
              </select>
            </label>
            <button className="primary wide" onClick={() => setStep(1)} disabled={!name.trim()}>
              建立能力基线 <ArrowRight size={18} />
            </button>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="form-step">
            <span className="eyebrow">轻量能力诊断</span>
            <h2>你目前能独立做到哪一步？</h2>
            <p className="muted">这不是分数，只是起点假设。L0 不了解，L4 能稳定迁移。</p>
            <div className="diagnosis-grid">
              {abilityDimensions.map((dimension) => (
                <div className="diagnosis-row" key={dimension}>
                  <span>{dimension}</span>
                  <div className="level-picker">
                    {[0, 1, 2, 3, 4].map((level) => (
                      <button
                        className={scores[dimension] === level ? "selected" : ""}
                        onClick={() => setScores((current) => ({ ...current, [dimension]: level }))}
                        key={level}
                        aria-label={`${dimension} L${level}`}
                      >
                        L{level}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="button-row">
              <button className="ghost" onClick={() => setStep(0)}>返回</button>
              <button className="primary" onClick={() => setStep(2)}>确认基线 <ArrowRight size={18} /></button>
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="form-step responsibility">
            <span className="eyebrow">人机责任边界</span>
            <h2>AI 可以加速执行，不能替你承担判断。</h2>
            <div className="boundary-list">
              <div><Check size={18} /><span><strong>平台负责：</strong>路线、任务、示例、追问和证据检查。</span></div>
              <div><Compass size={18} /><span><strong>你负责：</strong>真实用户、关键取舍、验收和最终结果。</span></div>
              <div><Save size={18} /><span><strong>共同留下：</strong>成果、依据、AI 贡献和修改记录。</span></div>
            </div>
            <label className="check-line">
              <input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} />
              <span>我理解“通过”只表示当前证据达到最低标准，不代表专家认证。</span>
            </label>
            <div className="button-row">
              <button className="ghost" onClick={() => setStep(1)}>返回</button>
              <button className="primary" onClick={finish} disabled={!accepted}>进入路线 <ArrowRight size={18} /></button>
            </div>
          </div>
        ) : null}
      </section>
    </main>
  );
}

function Dashboard({
  state,
  onNavigate,
}: {
  state: AppState;
  onNavigate: (view: ViewId) => void;
}) {
  const next = getNextAction(state);
  const progress = getProgress(state);
  const passedGates = state.project ? gateOrder.filter((id) => state.project?.gates[id].status === "pass").length : 0;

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

      <section className="dashboard-grid">
        <article className="field-card">
          <div className="card-kicker"><FolderKanban size={17} /> 当前项目</div>
          <h3>{state.project?.title ?? "还没有个人主项目"}</h3>
          <p>{state.project?.summary ?? "先完成三天热身，验证你能跑通一次缩小版交付闭环。"}</p>
          <button className="text-button" onClick={() => onNavigate(state.project ? "project" : "warmup")}>
            {state.project ? "打开工作台" : "查看热身路线"} <ChevronRight size={16} />
          </button>
        </article>
        <article className="field-card dark">
          <div className="card-kicker"><Gauge size={17} /> 证据温度</div>
          <div className="big-stat">{passedGates}<small>/ 4</small></div>
          <p>主项目硬关卡已通过。每次通过都必须能回溯到真实材料。</p>
          <button className="text-button light" onClick={() => onNavigate("ability")}>查看能力证据 <ChevronRight size={16} /></button>
        </article>
        <article className="field-card ruled">
          <div className="card-kicker"><ClipboardCheck size={17} /> 调优日志</div>
          <div className="big-stat">{state.tuningIssues.filter((issue) => !issue.resolved).length}<small> 条待处理</small></div>
          <p>遇到停滞、绕过、误判时立刻记下，这就是自测最有价值的产物。</p>
          <button className="text-button" onClick={() => onNavigate("tuning")}>记录问题 <ChevronRight size={16} /></button>
        </article>
      </section>
    </div>
  );
}

function SubmissionEditor({
  value,
  onChange,
  compact = false,
}: {
  value: Submission;
  onChange: (next: Submission) => void;
  compact?: boolean;
}) {
  const field = (key: keyof Submission, next: string) => onChange({ ...value, [key]: next, updatedAt: new Date().toISOString() });
  return (
    <div className={`submission-editor ${compact ? "compact" : ""}`}>
      <label className="full">
        成果正文
        <textarea value={value.artifact} onChange={(event) => field("artifact", event.target.value)} placeholder="粘贴成果摘要、关键内容或版本说明。不要提交未脱敏的企业机密。" />
      </label>
      <label>
        决策依据
        <textarea value={value.rationale} onChange={(event) => field("rationale", event.target.value)} placeholder="为什么这样取舍？证据改变了什么？" />
      </label>
      <label>
        AI 贡献与人工检查
        <textarea value={value.aiContribution} onChange={(event) => field("aiContribution", event.target.value)} placeholder="AI 做了什么？你检查、修改或拒绝了什么？" />
      </label>
      <label className="full">
        关联证据
        <textarea value={value.evidence} onChange={(event) => field("evidence", event.target.value)} placeholder="链接、截图说明、访谈编号、测试记录或版本差异；每条尽量可定位。" />
      </label>
      <label className="full">
        阶段复盘
        <textarea value={value.reflection} onChange={(event) => field("reflection", event.target.value)} placeholder="一个有效做法、一个失误、下一阶段要改变什么。" />
      </label>
      <span className="autosave-note"><Save size={13} /> 输入自动保存于本浏览器</span>
    </div>
  );
}

function Warmup({
  state,
  updateState,
  openCoach,
}: {
  state: AppState;
  updateState: (recipe: (draft: AppState) => void) => void;
  openCoach: (stage: string, task: string, submission: Submission, rubric: string[]) => void;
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
  updateState: (recipe: (draft: AppState) => void) => void;
  openCoach: (stage: string, task: string, submission: Submission, rubric: string[]) => void;
}) {
  const [activeGate, setActiveGate] = useState<GateId>(
    state.project ? gateOrder.find((id) => state.project?.gates[id].status !== "pass") ?? "release" : "topic",
  );
  const [projectTitle, setProjectTitle] = useState("");
  const [projectSummary, setProjectSummary] = useState("");

  if (!state.project) {
    const warmupDone = state.warmup.every((day) => day.completed);
    return (
      <div className="page">
        <SectionTitle eyebrow="MAIN EXPEDITION" title="创建你的个人主项目" description="从一个你能接触到真实用户的问题开始，而不是从功能或 AI 技术反推需求。" />
        <section className="create-project-card">
          <div className="create-illustration"><Target size={54} /><span>ONE REAL PROBLEM</span></div>
          <div className="create-form">
            {!warmupDone ? <div className="warning-strip">建议先完成三天热身；你仍可提前记录选题，但主项目关卡不会因此自动通过。</div> : null}
            <label>项目名称<input value={projectTitle} onChange={(event) => setProjectTitle(event.target.value)} placeholder="例如：门店异常交接助手" /></label>
            <label>一句话挑战<textarea value={projectSummary} onChange={(event) => setProjectSummary(event.target.value)} placeholder="为哪类用户，在什么场景，解决什么问题，希望改变什么结果？" /></label>
            <button
              className="primary"
              disabled={projectTitle.trim().length < 2 || projectSummary.trim().length < 15}
              onClick={() => updateState((draft) => { draft.project = createProject(projectTitle.trim(), projectSummary.trim()); })}
            >
              建立项目路线 <ArrowRight size={18} />
            </button>
          </div>
        </section>
      </div>
    );
  }

  const gate = state.project.gates[activeGate];
  const runCheck = () => {
    updateState((draft) => {
      const current = draft.project!.gates[activeGate];
      current.results = reviewSubmission(current.submission, current.rubric);
      current.status = current.results.every((item) => item.status === "pass") && current.submission.reflection.trim().length >= 20 ? "pass" : "revise";
      current.passedAt = current.status === "pass" ? new Date().toISOString() : undefined;
    });
  };

  return (
    <div className="page project-page">
      <div className="project-heading">
        <div><span className="eyebrow">ACTIVE EXPEDITION</span><h1>{state.project.title}</h1><p>{state.project.summary}</p></div>
        <span className="project-age">始于 {formatDate(state.project.createdAt)}</span>
      </div>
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
            <div><span className="eyebrow">GATE {gateOrder.indexOf(activeGate) + 1}</span><h2>{gate.question}</h2></div>
            <StatusPill status={gate.status} />
          </div>
          <SubmissionEditor
            value={gate.submission}
            onChange={(submission) => updateState((draft) => {
              const current = draft.project!.gates[activeGate];
              current.submission = submission;
              if (current.status === "pass") current.status = "revise";
            })}
          />
          <div className="gate-actions">
            <button className="coach-button" onClick={() => openCoach(gate.title, gate.question, gate.submission, gate.rubric)}>
              <Bot size={17} /> AI 陪练
            </button>
            <button className="primary" onClick={runCheck}><ClipboardCheck size={17} /> 运行证据预检</button>
          </div>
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
              {gate.status === "revise" && gate.submission.reflection.trim().length < 20 ? <div className="reflection-reminder">还需完成至少 20 字的阶段复盘，关卡才可正式通过。</div> : null}
            </div>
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

function AbilityMap({ state }: { state: AppState }) {
  const evidenceByAbility = useMemo(() => {
    const map = new Map<AbilityDimension, Gate[]>();
    abilityDimensions.forEach((ability) => map.set(ability, []));
    if (state.project) {
      gateOrder.forEach((id) => {
        const gate = state.project!.gates[id];
        if (gate.status === "pass") gate.abilities.forEach((ability) => map.get(ability)?.push(gate));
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
          const supportedLevel = Math.min(2, Math.max(base, evidence.length ? 2 : base));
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
                {evidence.length ? evidence.map((gate) => <span key={gate.id}><Check size={12} /> {gate.title} · {formatDate(gate.passedAt)}</span>) : <em>等待项目证据</em>}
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
  updateState: (recipe: (draft: AppState) => void) => void;
}) {
  if (!state.project) {
    return <div className="page"><SectionTitle eyebrow="PORTFOLIO" title="作品集会从项目过程自然生长" description="创建个人主项目并留下成果后，这里会自动汇总，而不是要求你重复填写。" /><div className="empty-state"><FileText size={38} /><h3>暂无项目材料</h3><p>先创建主项目。</p></div></div>;
  }
  const project = state.project;
  const allPassed = gateOrder.every((id) => project.gates[id].status === "pass");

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
          {!allPassed ? <small className="form-help">四个硬关卡全部通过后才可标记就绪。</small> : null}
        </aside>
        <article className="portfolio-preview">
          <header>
            <span>STACK TRAIL / CASE 01</span>
            <h1>{project.title}</h1>
            <p>{project.portfolioIntro || project.summary}</p>
            <div className="portfolio-meta"><span>角色：独立产品构建者</span><span>周期：6–8 周</span><span>状态：{project.published ? "已就绪" : "整理中"}</span></div>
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
  updateState: (recipe: (draft: AppState) => void) => void;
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
  onClose,
  onSave,
}: {
  context: { stage: string; task: string; submission: Submission; rubric: string[]; project: string };
  onClose: () => void;
  onSave: (log: CoachLog) => void;
}) {
  const [mode, setMode] = useState<CoachMode>("question");
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<{ content: string; source: "model" | "fallback" } | null>(null);
  const [saved, setSaved] = useState(false);

  const run = async (selectedMode: CoachMode) => {
    setMode(selectedMode);
    setLoading(true);
    setSaved(false);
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
            rubric: context.rubric,
          },
        }),
      });
      if (!result.ok) throw new Error("coach unavailable");
      setResponse((await result.json()) as { content: string; source: "model" | "fallback" });
    } catch {
      setResponse({ content: "陪练服务暂时不可用。你仍可按照右侧 Rubric 完成任务；请先补齐一条可定位证据，再重新尝试。", source: "fallback" });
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
              <div className="coach-response-actions">
                <button
                  disabled={saved}
                  onClick={() => {
                    onSave({ id: crypto.randomUUID(), mode, stage: context.stage, content: response.content, source: response.source, createdAt: new Date().toISOString() });
                    setSaved(true);
                  }}
                >
                  <Save size={15} /> {saved ? "已保存为决策记录" : "保存为决策记录"}
                </button>
                <span>这条建议有帮助吗？</span>
                <button aria-label="有帮助">有</button><button aria-label="无帮助">无</button>
              </div>
            </article>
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
    stage: string; task: string; submission: Submission; rubric: string[]; project: string;
  } | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  useEffect(() => saveState(state), [state]);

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

  const openCoach = (stage: string, task: string, submission: Submission, rubric: string[]) =>
    setCoachContext({ stage, task, submission, rubric, project: state.project?.title ?? "用户访谈洞察整理器" });

  const page = {
    home: <Dashboard state={state} onNavigate={setView} />,
    warmup: <Warmup state={state} updateState={updateState} openCoach={openCoach} />,
    project: <ProjectWorkspace state={state} updateState={updateState} openCoach={openCoach} />,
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
          onClose={() => setCoachContext(null)}
          onSave={(log) => updateState((draft) => { draft.coachLogs.unshift(log); })}
        />
      ) : null}
    </div>
  );
}
