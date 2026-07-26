import { useEffect, useMemo, useState } from "react";
import {
  Archive,
  BriefcaseBusiness,
  Check,
  ChevronRight,
  Download,
  FileBadge,
  FileText,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";
import type { AppState, CareerTarget, DefenseConfidence } from "../../domain";
import { SectionTitle, type UpdateState } from "../../components/shared";
import { downloadTextFile, safeDownloadStem } from "../../download";
import {
  buildCareerMarkdown,
  buildCareerPrintHtml,
  buildCareerReleasePackage,
  getCareerReadiness,
  saveCareerTarget,
  saveDefensePractice,
  type ClaimStatus,
  type DefensePrompt,
} from "./career-model";
import "./career-release.css";

type CareerTab = "target" | "narrative" | "resume" | "defense" | "evidence";

const tabs: Array<{ id: CareerTab; label: string; hint: string }> = [
  { id: "target", label: "岗位校准", hint: "先决定向谁证明什么" },
  { id: "narrative", label: "分层叙事", hint: "30 秒到 10 分钟" },
  { id: "resume", label: "简历条目", hint: "结论按证据分级" },
  { id: "defense", label: "答辩训练", hint: "把材料练成回答" },
  { id: "evidence", label: "证据附件", hint: "让每项主张可回查" },
];

const focusOptions = ["全链路交付", "用户研究", "产品规划", "体验设计", "Demo 交付", "用户验证", "冷启动运营", "商业化判断"];
const statusLabels: Record<ClaimStatus, string> = {
  verified: "已验证",
  inferred: "有依据的推断",
  "to-verify": "待验证",
};

function ClaimBadge({ status }: { status: ClaimStatus }) {
  return <span className={`career-claim ${status}`}>{statusLabels[status]}</span>;
}

function TargetForm({
  initial,
  onSave,
}: {
  initial: CareerTarget;
  onSave: (value: Omit<CareerTarget, "updatedAt">) => void;
}) {
  const [value, setValue] = useState(initial);
  const [message, setMessage] = useState("");
  const update = (key: keyof CareerTarget, next: string) => setValue((current) => ({ ...current, [key]: next }));
  const toggleFocus = (focus: string) => setValue((current) => ({
    ...current,
    roleFocus: current.roleFocus.includes(focus)
      ? current.roleFocus.filter((item) => item !== focus)
      : [...current.roleFocus, focus].slice(0, 6),
  }));
  const submit = () => {
    if (
      value.roleTitle.trim().length < 2 ||
      value.companyStage.trim().length < 2 ||
      value.productDomain.trim().length < 2 ||
      !value.roleFocus.length ||
      value.jobDescription.trim().length < 20 ||
      value.proofPriority.trim().length < 6
    ) {
      setMessage("请补齐目标岗位、公司阶段、产品领域、能力重点、20 字以上 JD 与证明重点。");
      return;
    }
    onSave(value);
    setMessage("岗位目标已保存，发布包已按新目标重新组织。");
  };
  return (
    <div className="career-target-grid">
      <section className="career-form-card">
        <div className="career-card-title"><Target size={19} /><div><span>ROLE CALIBRATION</span><h2>目标不是“找产品岗”，而是匹配一类机会</h2></div></div>
        <div className="career-field-grid">
          <label>目标职位<input value={value.roleTitle} onChange={(event) => update("roleTitle", event.target.value)} placeholder="例如：B 端产品经理" /></label>
          <label>公司阶段<input value={value.companyStage} onChange={(event) => update("companyStage", event.target.value)} placeholder="例如：成长型团队 / 0→1" /></label>
          <label className="wide">产品领域<input value={value.productDomain} onChange={(event) => update("productDomain", event.target.value)} placeholder="例如：企业服务、效率工具、AI 应用" /></label>
        </div>
        <fieldset className="career-focus">
          <legend>希望重点证明的能力（最多 6 项）</legend>
          <div>{focusOptions.map((focus) => (
            <button type="button" aria-pressed={value.roleFocus.includes(focus)} className={value.roleFocus.includes(focus) ? "selected" : ""} onClick={() => toggleFocus(focus)} key={focus}>
              {value.roleFocus.includes(focus) ? <Check size={14} /> : null}{focus}
            </button>
          ))}</div>
        </fieldset>
        <label>岗位描述 / JD<textarea value={value.jobDescription} onChange={(event) => update("jobDescription", event.target.value)} placeholder="粘贴或概括岗位职责。发布包不会机械匹配关键词，而会用它约束证明重点。" /></label>
        <label>这份项目最需要证明什么<textarea value={value.proofPriority} onChange={(event) => update("proofPriority", event.target.value)} placeholder="例如：证明我能独立完成从问题识别、产品交付到上线后验证的闭环。" /></label>
        <div className="career-form-actions"><button className="primary" onClick={submit}>保存岗位校准</button>{message ? <span role="status">{message}</span> : null}</div>
      </section>
      <aside className="career-method-card">
        <span className="eyebrow">PROOF, NOT COPYWRITING</span>
        <h3>发布包只重组事实，不替你发明经历</h3>
        <ol>
          <li><strong>先匹配岗位</strong><span>明确公司阶段、产品领域和最重要的能力证明。</span></li>
          <li><strong>再选择主张</strong><span>同一项目按 30 秒、1 分钟、3 分钟和 10 分钟逐层展开。</span></li>
          <li><strong>最后挂证据</strong><span>没有强证据的结果保留“推断”或“待验证”标签。</span></li>
        </ol>
      </aside>
    </div>
  );
}

function DefenseEditor({
  prompt,
  state,
  updateState,
}: {
  prompt: DefensePrompt;
  state: AppState;
  updateState: UpdateState;
}) {
  const project = state.project!;
  const existing = project.defensePractices.find((item) => item.promptId === prompt.id);
  const [answer, setAnswer] = useState(existing?.answer || prompt.suggestedAnswer);
  const [evidenceIds, setEvidenceIds] = useState(existing?.evidenceIds || prompt.evidenceIds);
  const [confidence, setConfidence] = useState<DefenseConfidence>(existing?.confidence || (prompt.status === "verified" ? "supported" : "needs-proof"));
  const [reflection, setReflection] = useState(existing?.reflection || "");
  const [message, setMessage] = useState("");
  useEffect(() => {
    const next = project.defensePractices.find((item) => item.promptId === prompt.id);
    setAnswer(next?.answer || prompt.suggestedAnswer);
    setEvidenceIds(next?.evidenceIds || prompt.evidenceIds);
    setConfidence(next?.confidence || (prompt.status === "verified" ? "supported" : "needs-proof"));
    setReflection(next?.reflection || "");
    setMessage("");
  }, [prompt.id, prompt.suggestedAnswer, prompt.status]);
  const toggleEvidence = (id: string) => setEvidenceIds((current) =>
    current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
  );
  const save = () => {
    if (answer.trim().length < 20) {
      setMessage("回答至少需要 20 字，先讲事实，再讲判断与边界。");
      return;
    }
    if (confidence === "supported" && !evidenceIds.length) {
      setMessage("证据充分的回答至少要关联一条材料。");
      return;
    }
    updateState((draft) => {
      saveDefensePractice(draft.project!, {
        promptId: prompt.id,
        question: prompt.question,
        answer,
        evidenceIds,
        confidence,
        reflection,
      });
    });
    setMessage("练习已保存。下次可以直接从这版回答继续打磨。");
  };
  return (
    <section className="defense-editor">
      <div className="career-card-title"><MessageSquareText size={19} /><div><span>{prompt.category.toUpperCase()} / PRACTICE</span><h2>{prompt.question}</h2></div></div>
      <label>我的回答<textarea value={answer} onChange={(event) => setAnswer(event.target.value)} /></label>
      <div className="defense-settings">
        <label>自评状态<select value={confidence} onChange={(event) => setConfidence(event.target.value as DefenseConfidence)}>
          <option value="draft">草稿</option><option value="needs-proof">待补证据</option><option value="supported">证据充分</option>
        </select></label>
        <label>练习复盘<input value={reflection} onChange={(event) => setReflection(event.target.value)} placeholder="哪里绕、哪里虚、下一遍先改什么？" /></label>
      </div>
      <fieldset className="defense-evidence"><legend>回答附件 · {evidenceIds.length} 条</legend>
        <div>{project.evidence.map((item) => (
          <label className={evidenceIds.includes(item.id) ? "selected" : ""} key={item.id}>
            <input type="checkbox" checked={evidenceIds.includes(item.id)} onChange={() => toggleEvidence(item.id)} />
            <span><strong>{item.title}</strong><small>{item.strength === "strong" ? "强" : item.strength === "medium" ? "中" : "弱"}证据 · {item.source}</small></span>
          </label>
        ))}{!project.evidence.length ? <p>先在“成果与决策”中记录可回查材料。</p> : null}</div>
      </fieldset>
      <div className="career-form-actions"><button className="primary" onClick={save}>保存本题练习</button>{message ? <span role="status">{message}</span> : null}</div>
    </section>
  );
}

export function CareerRelease({ state, updateState }: { state: AppState; updateState: UpdateState }) {
  const [tab, setTab] = useState<CareerTab>("target");
  const [promptId, setPromptId] = useState("why-this");
  const pack = useMemo(() => buildCareerReleasePackage(state), [state]);
  const readiness = useMemo(() => getCareerReadiness(state), [state]);

  if (!state.project || !pack) {
    return <div className="page"><SectionTitle eyebrow="CAREER RELEASE" title="求职发布包从真实项目生长" description="先创建主项目并留下过程证据，再生成岗位化表达。" /><div className="empty-state"><BriefcaseBusiness size={38} /><h3>暂无项目材料</h3></div></div>;
  }
  const project = state.project;
  const selectedPrompt = pack.defensePrompts.find((item) => item.id === promptId) ?? pack.defensePrompts[0];
  const exportMarkdown = () => downloadTextFile(buildCareerMarkdown(state), `${safeDownloadStem(project.title)}-求职发布包.md`, "text/markdown;charset=utf-8");
  const exportHtml = () => downloadTextFile(buildCareerPrintHtml(state), `${safeDownloadStem(project.title)}-求职发布包.html`, "text/html;charset=utf-8");

  return (
    <div className="page career-page">
      <SectionTitle eyebrow="CAREER RELEASE / v0.13" title="把独立项目发布成一套可答辩的求职材料" description="不是再写一份漂亮作品集，而是按目标岗位重组叙事、简历、答辩和证据。每个主张都标明验证状态。" />
      <section className="career-hero">
        <div className="career-score"><span>发布准备度</span><strong>{readiness.percent}<small>%</small></strong><i><b style={{ width: `${readiness.percent}%` }} /></i></div>
        <div className="career-hero-target"><span>CURRENT TARGET</span><h2>{pack.target.roleTitle || "待校准目标岗位"}</h2><p>{pack.target.companyStage || "公司阶段待补充"} · {pack.target.productDomain || "产品领域待补充"}</p><div>{pack.target.roleFocus.map((item) => <em key={item}>{item}</em>)}</div></div>
        <div className="career-proof-counts"><div><strong>{pack.verifiedCount}</strong><span>已验证</span></div><div><strong>{pack.inferredCount}</strong><span>有依据推断</span></div><div><strong>{pack.toVerifyCount}</strong><span>待验证</span></div></div>
        <div className="career-export"><button className="secondary" onClick={exportMarkdown}><FileText size={16} /> Markdown</button><button className="primary" onClick={exportHtml}><Download size={16} /> 离线 HTML</button></div>
      </section>

      <nav className="career-tabs" aria-label="求职发布包模块">
        {tabs.map((item) => <button className={tab === item.id ? "active" : ""} aria-current={tab === item.id ? "page" : undefined} onClick={() => setTab(item.id)} key={item.id}><strong>{item.label}</strong><span>{item.hint}</span></button>)}
      </nav>

      {tab === "target" ? <TargetForm initial={project.careerTarget} onSave={(value) => updateState((draft) => { saveCareerTarget(draft.project!, value); })} /> : null}

      {tab === "narrative" ? (
        <div className="narrative-stack">
          <header><div><span className="eyebrow">LAYERED STORY</span><h2>同一组事实，按交流时长逐层展开</h2></div><p>短版本只给主张，长版本补上取舍、验证、运营和商业化边界。</p></header>
          {pack.narratives.map((item, index) => (
            <article className={`narrative-card tone-${index}`} key={item.duration}>
              <div><span className="narrative-time">{item.duration}</span><ClaimBadge status={item.status} /></div>
              <h3>{item.title}</h3><p>{item.body}</p>
              <footer><Archive size={14} /> 引用 {item.evidenceIds.length} 条项目证据</footer>
            </article>
          ))}
        </div>
      ) : null}

      {tab === "resume" ? (
        <div className="resume-board">
          <header><div><span className="eyebrow">RESUME BULLETS</span><h2>把职责描述改写为有边界的交付结果</h2></div><div className="claim-legend"><ClaimBadge status="verified" /><ClaimBadge status="inferred" /><ClaimBadge status="to-verify" /></div></header>
          {pack.resumeBullets.map((item, index) => (
            <article key={item.id}><span className="resume-index">0{index + 1}</span><div><div className="resume-title"><h3>{item.title}</h3><ClaimBadge status={item.status} /></div><p>{item.statement}</p><small><ShieldCheck size={14} /> {item.evidenceIds.length ? `关联 ${item.evidenceIds.length} 条证据` : "没有证据，不能改写成已实现结果"}</small></div></article>
          ))}
        </div>
      ) : null}

      {tab === "defense" ? (
        <div className="defense-layout">
          <aside className="defense-prompts"><span className="eyebrow">QUESTION BANK</span><h2>九个高频追问</h2><p>选择一题，用自己的语言改写并挂上证据。</p>
            <div>{pack.defensePrompts.map((prompt) => {
              const practiced = project.defensePractices.some((item) => item.promptId === prompt.id);
              return <button className={prompt.id === selectedPrompt.id ? "active" : ""} onClick={() => setPromptId(prompt.id)} key={prompt.id}><span>{prompt.category}</span><strong>{prompt.question}</strong>{practiced ? <Check size={15} /> : <ChevronRight size={15} />}</button>;
            })}</div>
          </aside>
          <DefenseEditor prompt={selectedPrompt} state={state} updateState={updateState} />
        </div>
      ) : null}

      {tab === "evidence" ? (
        <div className="career-evidence-board">
          <header><div><span className="eyebrow">EVIDENCE APPENDIX</span><h2>发布包的事实索引</h2></div><p>按强度排序；反向证据不会被隐藏，它定义了当前结论的边界。</p></header>
          <div>{pack.evidenceAppendix.map((item, index) => <article key={item.id}><span className="evidence-number">{String(index + 1).padStart(2, "0")}</span><div><div className="evidence-heading"><h3>{item.title}</h3><span className={`strength ${item.strength}`}>{item.strength === "strong" ? "强证据" : item.strength === "medium" ? "中证据" : "弱证据"}</span><span className={`stance ${item.stance}`}>{item.stance === "support" ? "支持" : item.stance === "contradict" ? "反向" : "中性"}</span></div><p>{item.note}</p><small>{item.source} · {item.linkedGateId}</small></div></article>)}{!pack.evidenceAppendix.length ? <div className="empty-state"><FileBadge size={34} /><h3>尚无证据附件</h3><p>先完成一项真实测试或记录一条可定位材料。</p></div> : null}</div>
        </div>
      ) : null}
      <footer className="career-footer-note"><Sparkles size={15} /><span>求职发布包不会替代原始作品集；它把同一项目按具体岗位变成可投递、可答辩、可回查的材料。</span></footer>
    </div>
  );
}
