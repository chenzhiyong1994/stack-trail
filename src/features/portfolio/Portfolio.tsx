import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  Compass,
  Database,
  Download,
  FileText,
  Gauge,
  Lightbulb,
  Map as MapIcon,
  Target,
} from "lucide-react";
import { gateOrder, type AppState } from "../../domain";
import { SectionTitle, type UpdateState } from "../../components/shared";
import { buildCaseStudy, buildPortfolioMarkdown, getCaseReadiness, markCaseReady, type PortfolioMode } from "./portfolio-model";

const modeLabels: Record<PortfolioMode, { label: string; hint: string }> = {
  brief: { label: "3 分钟速览", hint: "快速理解问题、判断、结果与贡献" },
  full: { label: "完整案例", hint: "展示全链路交付与证据" },
  retro: { label: "项目复盘", hint: "说明变化、限制与下一轮计划" },
  defense: { label: "项目答辩", hint: "讲清业务闭环、功能范围与推进计划" },
};

export function Portfolio({
  state,
  updateState,
}: {
  state: AppState;
  updateState: UpdateState;
}) {
  const [mode, setMode] = useState<PortfolioMode>("brief");
  const [editorOpen, setEditorOpen] = useState(true);

  if (!state.project) {
    return (
      <div className="page">
        <SectionTitle eyebrow="PORTFOLIO" title="作品集会从项目过程自然生长" description="创建个人主项目并留下成果后，这里会自动汇总，而不是要求你重复填写。" />
        <div className="empty-state"><FileText size={38} /><h3>暂无项目材料</h3><p>先创建主项目。</p></div>
      </div>
    );
  }

  const project = state.project;
  const view = buildCaseStudy(state)!;
  const readiness = getCaseReadiness(state);

  const updateCaseStudy = (key: keyof typeof project.caseStudy, value: string) =>
    updateState((draft) => {
      draft.project!.caseStudy[key] = value;
      draft.project!.published = false;
    });

  const exportMarkdown = () => {
    const markdown = buildPortfolioMarkdown(state, mode);
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${project.title.replace(/[\\/:*?"<>|]/g, "-")}-${mode}.md`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const supportingEvidence = view.evidence.filter((item) => item.stance === "support");
  const contradictingEvidence = view.evidence.filter((item) => item.stance === "contradict");
  const activeDecisions = view.decisions.filter((item) => item.status === "active");

  return (
    <div className="page portfolio-page">
      <SectionTitle eyebrow="JOB-READY CASE" title="同一份项目，讲清四种故事" description="速览证明判断，完整案例证明全链路，复盘证明学习，答辩则直面业务闭环、功能范围与推进计划。所有结论都保留验证状态。" />

      <section className="case-toolbar">
        <div className="case-modes" role="group" aria-label="案例叙事模式">
          {(Object.keys(modeLabels) as PortfolioMode[]).map((key) => (
            <button aria-pressed={mode === key} className={mode === key ? "active" : ""} onClick={() => setMode(key)} key={key}>
              <strong>{modeLabels[key].label}</strong><span>{modeLabels[key].hint}</span>
            </button>
          ))}
        </div>
        <div className="case-readiness">
          <div><span>案例完整度</span><strong>{readiness.percent}%</strong></div>
          <i><b style={{ width: `${readiness.percent}%` }} /></i>
        </div>
        <button className="secondary" aria-expanded={editorOpen} onClick={() => setEditorOpen((value) => !value)}>{editorOpen ? "收起案例校准" : "打开案例校准"}</button>
        <button className="primary" onClick={exportMarkdown}><Download size={16} /> 导出{modeLabels[mode].label}</button>
      </section>

      <div className={`portfolio-layout ${editorOpen ? "" : "editor-closed"}`}>
        {editorOpen ? (
          <aside className="portfolio-editor">
            <span className="eyebrow">CASE CALIBRATION</span>
            <h3>校准事实与边界</h3>
            <label>角色<input value={project.caseStudy.role} onChange={(event) => updateCaseStudy("role", event.target.value)} /></label>
            <label>案例开场<textarea value={project.portfolioIntro} onChange={(event) => updateState((draft) => {
              draft.project!.portfolioIntro = event.target.value;
              draft.project!.published = false;
            })} placeholder="为什么是这个问题？读者应先理解什么？" /></label>
            <label>我的具体贡献<textarea value={project.caseStudy.personalContribution} onChange={(event) => updateCaseStudy("personalContribution", event.target.value)} placeholder="写清你亲自完成的研究、判断、设计、构建、验证和验收。" /></label>
            <label>已验证结果<textarea value={project.caseStudy.verifiedOutcome} onChange={(event) => updateCaseStudy("verifiedOutcome", event.target.value)} placeholder="只写已经发生且能回到证据的结果；未验证时留空。" /></label>
            <label>已知限制<textarea value={project.caseStudy.limitations} onChange={(event) => updateCaseStudy("limitations", event.target.value)} placeholder="样本、周期、数据、场景和结论边界。" /></label>
            <label>未来 30 天<textarea value={project.caseStudy.next30Days} onChange={(event) => updateCaseStudy("next30Days", event.target.value)} placeholder="不填时按当前任务、调优问题和验证缺口自动生成。" /></label>
            <label>商业化路径（条件式）<textarea value={project.caseStudy.commercializationPath} onChange={(event) => updateCaseStudy("commercializationPath", event.target.value)} placeholder="只有达到什么信号后，才尝试何种小规模验证？" /></label>
            <div className="portfolio-checks">
              {readiness.items.map((item) => <div key={item.label}>{item.ready ? <Check size={15} /> : <span />}<p><strong>{item.label}</strong><small>{item.detail}</small></p></div>)}
            </div>
            <button
              className="primary wide"
              disabled={readiness.percent < 100}
              onClick={() => updateState((draft) => { markCaseReady(draft); })}
            >
              {project.published ? "更新就绪版本" : "标记案例已就绪"} <ArrowRight size={17} />
            </button>
            {readiness.percent < 100 ? <small className="form-help">案例可以随时预览和导出；全部事实条件满足后才标记就绪。</small> : null}
          </aside>
        ) : null}

        <article className={`portfolio-preview mode-${mode}`}>
          <header>
            <div className="case-status-row"><span>STACK TRAIL / CASE 01</span><em className={view.status}>{view.statusLabel}</em></div>
            <h1>{view.title}</h1>
            <p>{view.intro}</p>
            <div className="portfolio-meta"><span>角色：{view.role}</span><span>周期：{project.plan.durationWeeks} 周</span><span>任务：{view.progress.done} / {view.progress.total}</span><span>证据：{view.evidence.length}</span><span>版本：{view.versionCount}</span></div>
          </header>

          {mode === "brief" ? (
            <>
              <section className="brief-statement">
                <span className="case-index">01</span>
                <div><small>PROBLEM / WHO / OUTCOME</small><h2>我解决的不是一个功能，而是一段真实阻断</h2><p>{view.background}</p></div>
              </section>
              <div className="brief-grid">
                <article><Target size={20} /><span>核心判断</span><strong>{activeDecisions[0]?.question ?? "等待关键决策"}</strong><p>{activeDecisions[0]?.choice ?? "用证据记录一次范围或优先级取舍。"}</p></article>
                <article><Database size={20} /><span>证据状态</span><strong>{supportingEvidence.length} 条支持 · {contradictingEvidence.length} 条反向</strong><p>{supportingEvidence[0]?.title ?? "等待第一条结构化证据"}</p></article>
                <article><Gauge size={20} /><span>{view.resultLabel}</span><strong>{view.result}</strong></article>
                <article><Compass size={20} /><span>我的贡献</span><strong>{view.personalContribution}</strong></article>
              </div>
              <section>
                <span className="case-index">02</span>
                <div><small>BOUNDARY</small><h2>我没有把目标写成结果</h2><div className="boundary-card"><AlertTriangle size={18} /><p>{view.limitations}</p></div></div>
              </section>
            </>
          ) : null}

          {mode === "full" ? (
            <>
              {[
                ["01", "BACKGROUND", "背景、用户与结果", view.background],
                ["02", "PROBLEM EVIDENCE", "问题不是想象出来的", view.problem],
                ["03", "CONSTRAINTS", "约束决定了本轮取舍", view.constraints],
                ["04", "SOLUTION", "从价值到核心流程", view.solution],
                ["05", "BUILD", "把方案交付成可运行闭环", view.build],
                ["06", "VALIDATION", "用行为证据触发迭代", view.validation],
                ["07", "ITERATION", "判断如何被证据更新", view.iteration],
              ].map(([index, eyebrow, title, content]) => (
                <section key={index}>
                  <span className="case-index">{index}</span>
                  <div><small>{eyebrow}</small><h2>{title}</h2><p>{content}</p></div>
                </section>
              ))}
              <section className="result-section">
                <span className="case-index">08</span>
                <div><small>OUTCOME</small><div className="result-title"><h2>结果与状态</h2><em className={view.resultLabel === "已验证结果" ? "verified" : "target"}>{view.resultLabel}</em></div><p>{view.result}</p></div>
              </section>
              <section>
                <span className="case-index">09</span>
                <div><small>CONTRIBUTION</small><h2>个人承担与 AI 边界</h2><h3>我的贡献</h3><p>{view.personalContribution}</p><h3 className="ai-contribution-title"><Bot size={17} /> AI 贡献与人工验收</h3><p>{view.aiContribution}</p></div>
              </section>
              <section>
                <span className="case-index">10</span>
                <div><small>EVIDENCE INDEX</small><h2>读者可以回查的材料</h2><div className="case-evidence-list">{view.evidence.map((item) => <article key={item.id}><span className={item.stance}>{item.stance === "support" ? "支持" : item.stance === "contradict" ? "反驳" : "中性"}</span><div><strong>{item.title}</strong><small>{item.strength === "strong" ? "强证据" : item.strength === "medium" ? "中等证据" : "弱证据"} · {item.source}</small><p>{item.note}</p></div></article>)}</div></div>
              </section>
            </>
          ) : null}

          {mode === "retro" ? (
            <>
              <section>
                <span className="case-index">01</span>
                <div><small>REFLECTION</small><h2>这次交付改变了什么</h2><p>{view.reflection}</p></div>
              </section>
              <section>
                <span className="case-index">02</span>
                <div><small>DECISION CHANGES</small><h2>判断不是一次性答案</h2><p>{view.iteration}</p><div className="retro-decisions">{view.decisions.slice(0, 5).map((item) => <article key={item.id}><span>{item.status === "draft" ? "草稿" : item.status === "reversed" ? "反转" : "有效"}</span><strong>{item.question}</strong><p>{item.choice}</p></article>)}</div></div>
              </section>
              <section>
                <span className="case-index">03</span>
                <div><small>AI COLLABORATION</small><h2>AI 是否真的减少了停滞</h2><div className="coach-case-stat"><Bot size={24} /><strong>{view.coachSummary}</strong></div><p>{view.aiContribution}</p></div>
              </section>
              <section>
                <span className="case-index">04</span>
                <div><small>LIMITATIONS</small><h2>还不能宣称什么</h2><div className="boundary-card"><AlertTriangle size={18} /><p>{view.limitations}</p></div></div>
              </section>
              <section>
                <span className="case-index">05</span>
                <div><small>NEXT 30 DAYS</small><h2>从作品集继续回到产品</h2><div className="future-plan"><MapIcon size={21} /><p>{view.next30Days}</p></div></div>
              </section>
              <section>
                <span className="case-index">06</span>
                <div><small>COMMERCIALIZATION HYPOTHESIS</small><h2>有机会时，如何逐步验证商业化</h2><div className="future-plan commercial"><Lightbulb size={21} /><p>{view.commercializationPath}</p></div></div>
              </section>
            </>
          ) : null}

          {mode === "defense" ? (
            <>
              <section className="defense-thesis">
                <span className="case-index">01</span>
                <div><small>ONE-MINUTE THESIS</small><h2>我交付的是一条可验证的用户闭环</h2><p>{view.background}</p><div className="result-title"><em className={view.resultLabel === "已验证结果" ? "verified" : "target"}>{view.resultLabel}</em></div><p>{view.result}</p></div>
              </section>
              <section>
                <span className="case-index">02</span>
                <div><small>BUSINESS LOOP</small><h2>用户价值如何流动并回到下一轮决策</h2><div className="future-plan"><Target size={21} /><p>{view.businessLoop}</p></div></div>
              </section>
              <section>
                <span className="case-index">03</span>
                <div><small>FUNCTION SCOPE</small><h2>功能丰富度来自完整交付，不是功能堆砌</h2><p>{view.deliveryScope}</p><h3>本轮边界</h3><p>{view.constraints}</p></div>
              </section>
              <section>
                <span className="case-index">04</span>
                <div><small>VALIDATION & ITERATION</small><h2>做出来之后，如何证明、修改和继续追踪</h2><p>{view.validation}</p><h3>证据触发的改版</h3><p>{view.iteration}</p></div>
              </section>
              <section>
                <span className="case-index">05</span>
                <div><small>END-TO-END DELIVERY</small><h2>我承担的全链路交付与 AI 边界</h2><p>{view.personalContribution}</p><h3 className="ai-contribution-title"><Bot size={17} /> AI 贡献与人工验收</h3><p>{view.aiContribution}</p></div>
              </section>
              <section>
                <span className="case-index">06</span>
                <div><small>NEXT ITERATION</small><h2>下一轮迭代与运营计划</h2><div className="future-plan"><MapIcon size={21} /><p>{view.next30Days}</p></div></div>
              </section>
              <section>
                <span className="case-index">07</span>
                <div><small>COMMERCIALIZATION GATES</small><h2>有机会时，先验证条件再扩张</h2><div className="future-plan commercial"><Lightbulb size={21} /><p>{view.commercializationPath}</p></div><div className="boundary-card"><AlertTriangle size={18} /><p>{view.limitations}</p></div></div>
              </section>
            </>
          ) : null}
        </article>
      </div>
    </div>
  );
}
