import { AlertTriangle, Check, Compass, Database, Download, Flag, GitCommit, Target } from "lucide-react";
import type { AppState } from "../../domain";
import { SectionTitle } from "../../components/shared";
import { buildAbilityEvidence, buildAbilityMarkdown } from "./ability-model";

export function AbilityMap({ state }: { state: AppState }) {
  const profiles = buildAbilityEvidence(state);
  const supported = profiles.filter((item) => item.status === "supported").length;
  const emerging = profiles.filter((item) => item.status === "emerging").length;
  const conflicted = profiles.filter((item) => item.status === "conflicted").length;
  const strongEvidence = state.project?.evidence.filter((item) => item.strength === "strong").length ?? 0;

  const exportMarkdown = () => {
    const blob = new Blob([buildAbilityMarkdown(state)], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "stack-trail-ability-evidence.md";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="page ability-page">
      <div className="ability-heading">
        <SectionTitle eyebrow="EVIDENCE MAP" title="能力不是分数，是证据覆盖" description="自评只说明起点；任务、强证据、决策、版本和通过关卡共同说明当前项目已经证明了什么。" />
        <button className="secondary" onClick={exportMarkdown}><Download size={16} /> 导出能力证据摘要</button>
      </div>

      <section className="ability-summary">
        <article><strong>{supported}</strong><span>有硬证据</span><p>通过关卡 + 强证据 + 有效决策</p></article>
        <article><strong>{emerging}</strong><span>正在形成</span><p>已有任务或资产，但证明链未闭合</p></article>
        <article className={conflicted ? "risk" : ""}><strong>{conflicted}</strong><span>证据冲突</span><p>反向证据多于支持证据</p></article>
        <article><strong>{strongEvidence}</strong><span>强证据</span><p>仍只代表当前单个项目</p></article>
      </section>

      <div className="ability-status-legend">
        <span><i className="unproven" />等待证据</span>
        <span><i className="emerging" />正在形成</span>
        <span><i className="supported" />本项目有硬证据</span>
        <span><i className="conflicted" />证据冲突</span>
      </div>

      <section className="ability-evidence-board">
        {profiles.map((profile, index) => (
          <article className={`ability-profile ${profile.status}`} key={profile.ability}>
            <div className="ability-profile-name">
              <span>0{index + 1}</span>
              <div><strong>{profile.ability}</strong><small>自评基线 L{profile.baseline}</small></div>
              <em>{profile.statusLabel}</em>
            </div>
            <div className="baseline-track" aria-label={`${profile.ability} 自评基线 L${profile.baseline}`}>
              {[0, 1, 2, 3, 4].map((level) => <i className={level <= profile.baseline ? "filled" : ""} key={level}>L{level}</i>)}
            </div>
            <div className="ability-proof-metrics">
              <span><Flag size={13} /><strong>{profile.taskCount}</strong> 任务</span>
              <span><Check size={13} /><strong>{profile.passedGateCount}</strong> 关卡</span>
              <span><Database size={13} /><strong>{profile.strongEvidenceCount}</strong> 强证据</span>
              <span><Target size={13} /><strong>{profile.decisionCount}</strong> 决策</span>
              <span><GitCommit size={13} /><strong>{profile.versionCount}</strong> 版本</span>
            </div>
            <div className="ability-proof-details">
              <div><small>关联关卡</small><p>{profile.gateLabels.join("、") || "尚未进入相关关卡"}</p></div>
              <div><small>证据索引</small><p>{profile.evidenceTitles.join("、") || "暂无结构化证据"}</p></div>
              {profile.contradictingEvidenceCount ? <div className="contradiction-note"><AlertTriangle size={14} /><p>{profile.contradictingEvidenceCount} 条反向证据需要解释，不能被支持证据覆盖。</p></div> : null}
            </div>
            <div className="ability-next-training"><Compass size={16} /><div><small>NEXT TRAINING</small><p>{profile.recommendation}</p></div></div>
          </article>
        ))}
      </section>

      <div className="honesty-note"><Compass size={20} /><div><strong>能力说明</strong><p>“本项目有硬证据”不等于通用能力等级或职业认证。可迁移能力需要在不同用户、问题和约束中重复出现。</p></div></div>
    </div>
  );
}
