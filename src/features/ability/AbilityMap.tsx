import type { AppState, ViewId } from "../../domain";
import { SectionTitle } from "../../components/shared";
import { buildFullstackCapability } from "./ability-model";
import "./ability-growth.css";

export function AbilityMap({
  state,
  onNavigate,
}: {
  state: AppState;
  onNavigate?: (view: ViewId) => void;
}) {
  const capability = buildFullstackCapability(state);

  return (
    <div className="page capability-page">
      <div className="capability-heading">
        <SectionTitle
          eyebrow="CAPABILITY TRAIL / v0.14"
          title="能力成长地图"
          description="用真实项目证据判断阶段、长板与下一步。"
        />
        <a className="secondary" download="capability.json" href={`data:application/json,${JSON.stringify(capability)}`}>
          导出成长摘要
        </a>
      </div>

      <section className={`stage-command ${capability.stage.status}`} aria-labelledby="current-stage-title">
        <div className="stage-identity">
          <span className="stage-kicker">{capability.stage.status === "supported" ? "CURRENT STAGE / 已有证据" : "CURRENT STAGE / 形成中"}</span>
          <div className="stage-mark">
            <strong>{capability.stage.id}</strong>
            <i aria-hidden="true">{capability.stage.status === "supported" ? "✓" : "○"}</i>
          </div>
          <h2 id="current-stage-title">{capability.stage.title}</h2>
          <p>阶段只看项目证据，不计算平均分。</p>
          <div className="stage-anchor"><i aria-hidden="true">◆</i><span>当前锚点</span><strong>{capability.anchorLabel}</strong></div>
        </div>

        <div className="stage-proof">
          <div>
            <span className="proof-label"><i aria-hidden="true">✓</i> 为什么是这个阶段</span>
            <ul>{capability.stageEvidence.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
          <div className={capability.stageGaps.length ? "has-gap" : ""}>
            <span className="proof-label"><i aria-hidden="true">!</i> 还缺什么</span>
            <ul>
              {(capability.stageGaps.length ? capability.stageGaps.slice(0, 4) : ["当前 L1 最低证据链已经闭合"]).map((item) => <li key={item}>{item}</li>)}
            </ul>
          </div>
        </div>

      </section>

      <section className="capability-section" aria-labelledby="domain-map-title">
        <div className="capability-section-heading">
          <div><span className="eyebrow">FIVE DELIVERY DOMAINS</span><h2 id="domain-map-title">五域画像</h2></div>
          <p>起点 D0–D3 只调节训练；右侧证据状态才参与阶段判断。</p>
        </div>
        <div className="domain-map">
          {capability.domains.map((domain, index) => (
            <article
              className={`domain-card ${domain.level} ${domain.isAnchor ? "anchor" : ""}`}
              aria-label={`${domain.label}能力域`}
              key={domain.id}
            >
              <header>
                <span>0{index + 1}</span>
                {domain.isAnchor ? <em>◆ 锚点</em> : null}
              </header>
              <h3>{domain.label}</h3>
              <div className="domain-status"><i /> <strong>{domain.levelLabel}</strong></div>
              <div className="domain-baseline">
                <span>起点假设</span>
                <strong>D{domain.baseline}</strong>
              </div>
              <div className="domain-evidence">
                <span>项目证据</span>
                <ul>{(domain.evidence.length ? domain.evidence : ["暂无可回查证据"]).map((item) => <li key={item}>{item}</li>)}</ul>
              </div>
              <div className="domain-gap"><i aria-hidden="true">↗</i><p>{domain.gap}</p></div>
            </article>
          ))}
        </div>
      </section>

      <section className="capability-section spine-section" aria-labelledby="spine-title">
        <div className="capability-section-heading">
          <div><span className="eyebrow">SHARED SPINE</span><h2 id="spine-title">六项共同脊柱</h2></div>
          <p>只在跨域、持续或可迁移的行为中独立观察，不重复计算单域材料。</p>
        </div>
        <div className="spine-grid">
          {capability.spines.map((spine, index) => (
            <article className={spine.status} key={spine.id}>
              <span>0{index + 1}</span>
              <i aria-hidden="true">{spine.status === "supported" ? "✓" : "○"}</i>
              <strong>{spine.label}</strong>
              <p>{spine.detail}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="growth-plan" aria-labelledby="growth-plan-title">
        <div className="growth-plan-lead">
          <span className="eyebrow">NEXT ASCENT</span>
          <h2 id="growth-plan-title">下一步成长计划</h2>
          <p>先补当前最大的交付断点，再深化锚点；不要同时学习五套知识。</p>
          <div><strong>NEXT</strong><span>{capability.nextStage.id} {capability.nextStage.title}</span></div>
        </div>
        <div className="growth-actions">
          {capability.growthPlan.map((action, index) => (
            <article key={action.id}>
              <span>0{index + 1}</span>
              <div><small>{action.domain}</small><h3>{action.title}</h3><p>{action.detail}</p></div>
              <button onClick={() => onNavigate?.(action.view)} aria-label={`去执行：${action.title}`}>
                去执行 <span aria-hidden="true">→</span>
              </button>
            </article>
          ))}
        </div>
      </section>

    </div>
  );
}
