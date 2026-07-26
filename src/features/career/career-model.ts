import {
  recordActivity,
  type AppState,
  type CareerTarget,
  type DefenseConfidence,
  type DefensePractice,
  type EvidenceItem,
  type MainProject,
} from "../../domain";
import { buildCaseStudy } from "../portfolio/portfolio-model";

export type ClaimStatus = "verified" | "inferred" | "to-verify";
export type NarrativeDuration = "30 秒" | "1 分钟" | "3 分钟" | "10 分钟";

export interface CareerTargetInput extends Omit<CareerTarget, "updatedAt"> {}

export interface NarrativeLayer {
  duration: NarrativeDuration;
  title: string;
  body: string;
  status: ClaimStatus;
  evidenceIds: string[];
}

export interface ResumeBullet {
  id: string;
  title: string;
  statement: string;
  status: ClaimStatus;
  evidenceIds: string[];
}

export interface DefensePrompt {
  id: string;
  category: string;
  question: string;
  suggestedAnswer: string;
  status: ClaimStatus;
  evidenceIds: string[];
}

export interface CareerReleasePackage {
  target: CareerTarget;
  narratives: NarrativeLayer[];
  resumeBullets: ResumeBullet[];
  defensePrompts: DefensePrompt[];
  evidenceAppendix: EvidenceItem[];
  verifiedCount: number;
  inferredCount: number;
  toVerifyCount: number;
}

const unique = (values: string[]) => [...new Set(values.filter(Boolean))];

function statusForEvidence(evidence: EvidenceItem[]): ClaimStatus {
  if (evidence.some((item) => item.strength === "strong")) return "verified";
  if (evidence.length) return "inferred";
  return "to-verify";
}

function statusForGroups(groups: EvidenceItem[][]): ClaimStatus {
  if (groups.length && groups.every((group) => group.some((item) => item.strength === "strong"))) return "verified";
  if (groups.some((group) => group.length)) return "inferred";
  return "to-verify";
}

function projectEvidence(project: MainProject, predicate: (item: EvidenceItem) => boolean): EvidenceItem[] {
  return project.evidence.filter(predicate);
}

export function saveCareerTarget(project: MainProject, input: CareerTargetInput): CareerTarget {
  const roleFocus = unique(input.roleFocus.map((item) => item.trim())).slice(0, 6);
  if (
    input.roleTitle.trim().length < 2 ||
    input.companyStage.trim().length < 2 ||
    input.productDomain.trim().length < 2 ||
    !roleFocus.length ||
    input.jobDescription.trim().length < 20 ||
    input.proofPriority.trim().length < 6
  ) {
    throw new Error("岗位校准需要目标职位、公司阶段、产品领域、能力重点、至少 20 字 JD 和证明重点");
  }
  const updatedAt = new Date().toISOString();
  project.careerTarget = {
    roleTitle: input.roleTitle.trim(),
    companyStage: input.companyStage.trim(),
    productDomain: input.productDomain.trim(),
    roleFocus,
    jobDescription: input.jobDescription.trim(),
    proofPriority: input.proofPriority.trim(),
    updatedAt,
  };
  recordActivity(project, {
    type: "career",
    label: `校准求职目标：${project.careerTarget.roleTitle}`,
    detail: `${project.careerTarget.companyStage} · ${project.careerTarget.productDomain} · ${roleFocus.join(" / ")}`,
    gateId: "release",
    taskId: "release-story",
    createdAt: updatedAt,
  });
  return project.careerTarget;
}

export function saveDefensePractice(
  project: MainProject,
  input: {
    promptId: string;
    question: string;
    answer: string;
    evidenceIds: string[];
    confidence: DefenseConfidence;
    reflection: string;
  },
): DefensePractice {
  const evidenceIds = unique(input.evidenceIds).filter((id) => project.evidence.some((item) => item.id === id));
  if (input.question.trim().length < 4 || input.answer.trim().length < 20) {
    throw new Error("答辩练习需要明确问题和至少 20 字回答");
  }
  if (input.confidence === "supported" && !evidenceIds.length) {
    throw new Error("标记为证据充分时，至少关联一条现有证据");
  }
  const now = new Date().toISOString();
  const existing = project.defensePractices.find((item) => item.promptId === input.promptId);
  if (existing) {
    Object.assign(existing, {
      question: input.question.trim(),
      answer: input.answer.trim(),
      evidenceIds,
      confidence: input.confidence,
      reflection: input.reflection.trim(),
      updatedAt: now,
    });
    return existing;
  }
  const practice: DefensePractice = {
    id: crypto.randomUUID(),
    promptId: input.promptId,
    question: input.question.trim(),
    answer: input.answer.trim(),
    evidenceIds,
    confidence: input.confidence,
    reflection: input.reflection.trim(),
    createdAt: now,
    updatedAt: now,
  };
  project.defensePractices.unshift(practice);
  recordActivity(project, {
    type: "career",
    label: `完成答辩练习：${practice.question}`,
    detail: `${practice.confidence === "supported" ? "证据充分" : practice.confidence === "needs-proof" ? "待补证据" : "草稿"} · 引用 ${evidenceIds.length} 条证据`,
    gateId: "release",
    taskId: "release-story",
    createdAt: now,
  });
  return practice;
}

export function buildCareerReleasePackage(state: AppState): CareerReleasePackage | null {
  if (!state.project) return null;
  const project = state.project;
  const view = buildCaseStudy(state);
  if (!view) return null;

  const problemEvidence = projectEvidence(project, (item) => item.linkedGateId === "topic");
  const deliveryEvidence = projectEvidence(project, (item) => item.linkedGateId === "solution" || item.linkedGateId === "demo");
  const validationEvidence = projectEvidence(
    project,
    (item) => item.linkedGateId === "release" || item.type === "test" || item.type === "interview",
  );
  const launchEvidence = project.launchExperiments
    .filter((item) => item.status === "concluded")
    .map((item) => project.evidence.find((evidence) => evidence.id === item.evidenceId))
    .filter((item): item is EvidenceItem => Boolean(item));
  const outcomeEvidence = project.outcomeMetrics.flatMap((metric) =>
    metric.measurements
      .filter((measurement) => measurement.kind === "checkpoint" && !measurement.excluded)
      .map((measurement) => project.evidence.find((item) => item.id === measurement.evidenceId))
      .filter((item): item is EvidenceItem => Boolean(item)),
  );
  const strongEvidence = project.evidence.filter((item) => item.strength === "strong");
  const activeDecisions = project.decisions.filter((item) => item.status === "active");
  const decisionEvidence = activeDecisions
    .flatMap((decision) => decision.evidenceIds)
    .map((id) => project.evidence.find((item) => item.id === id))
    .filter((item): item is EvidenceItem => Boolean(item));
  const resultStatus: ClaimStatus = outcomeEvidence.length && view.resultLabel === "已验证结果" ? "verified" : "to-verify";
  const targetFrame = project.careerTarget.proofPriority.trim()
    ? `面向“${project.careerTarget.roleTitle || "目标岗位"}”，这份项目重点证明：${project.careerTarget.proofPriority.trim()}。`
    : "尚未完成岗位校准，当前表达只按项目事实组织。";

  const narratives: NarrativeLayer[] = [
    {
      duration: "30 秒",
      title: "一句话交付主张",
      body: `${targetFrame}\n\n我以${view.role}身份，围绕${project.plan.targetUser || "目标用户"}的真实场景，独立完成从问题证据、产品方案、可运行 Demo、用户验证到冷启动实验的全链路交付。当前成果是“${view.result}”，其中尚未被测量证明的部分仍标为目标。`,
      status: statusForGroups([problemEvidence, deliveryEvidence, validationEvidence, launchEvidence]),
      evidenceIds: unique([...problemEvidence, ...validationEvidence].slice(0, 4).map((item) => item.id)),
    },
    {
      duration: "1 分钟",
      title: "问题、判断与闭环",
      body: `${view.background}\n\n我没有从功能清单出发，而是用证据限定问题，再把“${project.businessLoop.coreAction || "核心动作"}”推进到“${project.businessLoop.valueMoment || project.plan.targetOutcome || "价值时刻"}”。最关键的取舍是：${activeDecisions[0] ? `${activeDecisions[0].question} → ${activeDecisions[0].choice}` : "尚待形成证据化决策"}。`,
      status: statusForGroups([problemEvidence, decisionEvidence]),
      evidenceIds: unique([...problemEvidence, ...decisionEvidence].slice(0, 5).map((item) => item.id)),
    },
    {
      duration: "3 分钟",
      title: "交付、验证与迭代",
      body: `${view.deliveryScope}\n\n验证与迭代：${view.validation}\n\n${view.iteration}\n\n结果边界：${view.result}`,
      status: statusForGroups([deliveryEvidence, validationEvidence, decisionEvidence]),
      evidenceIds: unique([...deliveryEvidence, ...validationEvidence].slice(0, 6).map((item) => item.id)),
    },
    {
      duration: "10 分钟",
      title: "完整产品经理答辩",
      body: `问题与约束\n${view.problem}\n\n方案与业务闭环\n${view.businessLoop}\n\n交付范围\n${view.deliveryScope}\n\n证据如何改变判断\n${view.iteration}\n\n冷启动与后续运营\n${view.next30Days}\n\n商业化只作为条件式路径\n${view.commercializationPath}\n\n当前不能宣称\n${view.limitations}`,
      status: statusForGroups([problemEvidence, deliveryEvidence, validationEvidence, launchEvidence, outcomeEvidence]),
      evidenceIds: unique(strongEvidence.slice(0, 8).map((item) => item.id)),
    },
  ];

  const resumeBullets: ResumeBullet[] = [
    {
      id: "problem",
      title: "问题发现",
      statement: `围绕${project.plan.targetUser || "目标用户"}的${project.summary || "核心场景"}，整理可回查证据并限定 MVP 目标与非目标。`,
      status: statusForEvidence(problemEvidence),
      evidenceIds: problemEvidence.slice(0, 4).map((item) => item.id),
    },
    {
      id: "delivery",
      title: "全链路交付",
      statement: `独立推进问题定义、方案设计、可运行 Demo、质量关卡与作品集，完成 ${view.progress.done}/${view.progress.total} 项计划任务。`,
      status: view.progress.done === view.progress.total && deliveryEvidence.length ? statusForEvidence(deliveryEvidence) : "inferred",
      evidenceIds: deliveryEvidence.slice(0, 4).map((item) => item.id),
    },
    {
      id: "validation",
      title: "验证迭代",
      statement: `组织 ${project.validationSessions.filter((item) => !item.excluded).length} 场有效行为测试、${project.iterationCycles.filter((item) => item.status === "concluded").length} 轮改版前后复测，用证据更新产品判断。`,
      status: statusForEvidence(validationEvidence),
      evidenceIds: validationEvidence.slice(0, 5).map((item) => item.id),
    },
    {
      id: "operations",
      title: "冷启动运营",
      statement: `设计并执行 ${project.launchExperiments.filter((item) => item.status === "concluded").length} 个冷启动实验，以触达—响应—激活—重复使用漏斗形成继续、调整或停止结论。`,
      status: statusForEvidence(launchEvidence),
      evidenceIds: launchEvidence.map((item) => item.id),
    },
    {
      id: "outcome",
      title: "结果表达",
      statement: view.resultLabel === "已验证结果"
        ? `建立基线与检查点并验证：${view.result}`
        : `建立结果目标与测量口径，当前仍待后续检查点验证：${view.result}`,
      status: resultStatus,
      evidenceIds: outcomeEvidence.map((item) => item.id),
    },
  ];

  const prompt = (
    id: string,
    category: string,
    question: string,
    suggestedAnswer: string,
    evidence: EvidenceItem[],
    forcedStatus?: ClaimStatus,
  ): DefensePrompt => ({
    id,
    category,
    question,
    suggestedAnswer,
    status: forcedStatus ?? statusForEvidence(evidence),
    evidenceIds: unique(evidence.slice(0, 6).map((item) => item.id)),
  });
  const defensePrompts: DefensePrompt[] = [
    prompt("why-this", "选题", "为什么选择这个问题，而不是别的问题？", `${view.background}\n\n本轮约束是：${view.constraints}`, problemEvidence),
    prompt("business-loop", "业务", "这个产品的业务闭环为什么成立？", view.businessLoop, [...problemEvidence, ...launchEvidence]),
    prompt("scope", "取舍", "你删掉了什么，为什么没有把功能做得更多？", `${view.deliveryScope}\n\n边界：${view.constraints}`, decisionEvidence),
    prompt("changed-mind", "决策", "哪条证据真正改变了你的判断？", view.iteration, decisionEvidence),
    prompt("validation", "验证", "如何证明不是把产品做出来就算完成？", view.validation, validationEvidence),
    prompt("cold-start", "运营", "发布后如何获得第一批真实用户并持续迭代？", view.next30Days, launchEvidence),
    prompt("commercial", "商业", "如果有机会商业化，你会怎么推进？", view.commercializationPath, project.commercializationGate.signals
      .flatMap((signal) => signal.evidenceIds)
      .map((id) => project.evidence.find((item) => item.id === id))
      .filter((item): item is EvidenceItem => Boolean(item))),
    prompt("limitations", "边界", "当前最不能夸大的结果是什么？", `${view.limitations}\n\n当前结果：${view.result}`, outcomeEvidence, resultStatus),
    prompt("ai-boundary", "协作", "AI 做了什么，你如何承担最终责任？", view.aiContribution, deliveryEvidence),
  ];
  const statuses = [...narratives, ...resumeBullets, ...defensePrompts].map((item) => item.status);
  return {
    target: project.careerTarget,
    narratives,
    resumeBullets,
    defensePrompts,
    evidenceAppendix: [...project.evidence].sort((a, b) =>
      ({ strong: 0, medium: 1, weak: 2 }[a.strength] - { strong: 0, medium: 1, weak: 2 }[b.strength]) ||
      b.createdAt.localeCompare(a.createdAt),
    ),
    verifiedCount: statuses.filter((item) => item === "verified").length,
    inferredCount: statuses.filter((item) => item === "inferred").length,
    toVerifyCount: statuses.filter((item) => item === "to-verify").length,
  };
}

export function getCareerReadiness(state: AppState): { percent: number; items: Array<{ label: string; ready: boolean }> } {
  const pack = buildCareerReleasePackage(state);
  if (!state.project || !pack) return { percent: 0, items: [] };
  const target = state.project.careerTarget;
  const items = [
    { label: "岗位校准", ready: target.jobDescription.trim().length >= 20 && target.roleFocus.length > 0 },
    { label: "项目案例", ready: pack.narratives.some((item) => item.status !== "to-verify") },
    { label: "简历条目", ready: pack.resumeBullets.some((item) => item.status === "verified") },
    { label: "答辩练习", ready: state.project.defensePractices.length >= 3 },
    { label: "证据附件", ready: pack.evidenceAppendix.some((item) => item.strength === "strong") },
  ];
  return { percent: Math.round(items.filter((item) => item.ready).length / items.length * 100), items };
}

const statusLabel: Record<ClaimStatus, string> = {
  verified: "已验证",
  inferred: "有依据的推断",
  "to-verify": "待验证",
};

function evidenceRefs(ids: string[], evidence: EvidenceItem[]): string {
  const map = new Map(evidence.map((item, index) => [item.id, index + 1]));
  const refs = ids.map((id) => map.get(id)).filter((item): item is number => Boolean(item));
  return refs.length ? ` [证据 ${refs.join("、")}]` : "";
}

export function buildCareerMarkdown(state: AppState): string {
  const pack = buildCareerReleasePackage(state);
  if (!state.project || !pack) return "";
  const project = state.project;
  const practiced = new Map(project.defensePractices.map((item) => [item.promptId, item]));
  return [
    `# ${project.title} · 求职发布包`,
    "",
    `目标岗位：${pack.target.roleTitle || "待校准"}｜${pack.target.companyStage || "待补充公司阶段"}｜${pack.target.productDomain || "待补充产品领域"}`,
    `能力重点：${pack.target.roleFocus.join("、") || "待补充"}`,
    `证明重点：${pack.target.proofPriority || "待补充"}`,
    "",
    "> 标签含义：已验证 = 可回到强证据；有依据的推断 = 有材料但仍需谨慎；待验证 = 目标、计划或尚未测量的结果。",
    "",
    "## 分层项目叙事",
    ...pack.narratives.flatMap((item) => [
      "",
      `### ${item.duration}｜${item.title}｜${statusLabel[item.status]}`,
      `${item.body}${evidenceRefs(item.evidenceIds, pack.evidenceAppendix)}`,
    ]),
    "",
    "## 简历条目",
    ...pack.resumeBullets.map((item) =>
      `- [${statusLabel[item.status]}] **${item.title}**：${item.statement}${evidenceRefs(item.evidenceIds, pack.evidenceAppendix)}`,
    ),
    "",
    "## 答辩题库",
    ...pack.defensePrompts.flatMap((item) => {
      const practice = practiced.get(item.id);
      return [
        "",
        `### ${item.category}｜${item.question}`,
        `${practice?.answer || item.suggestedAnswer}${evidenceRefs(practice?.evidenceIds || item.evidenceIds, pack.evidenceAppendix)}`,
        practice?.reflection ? `\n复盘：${practice.reflection}` : "",
      ];
    }),
    "",
    "## 证据附件",
    ...pack.evidenceAppendix.map((item, index) =>
      `${index + 1}. **${item.title}**｜${item.strength === "strong" ? "强" : item.strength === "medium" ? "中" : "弱"}证据｜${item.source}\n   ${item.note}${item.url ? `\n   ${item.url}` : ""}`,
    ),
    "",
    "## 结果边界",
    `- 已验证条目：${pack.verifiedCount}`,
    `- 有依据的推断：${pack.inferredCount}`,
    `- 待验证条目：${pack.toVerifyCount}`,
    "- AI 可辅助组织材料，不替代事实核验、产品判断或最终答辩责任。",
  ].join("\n");
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function paragraphs(value: string): string {
  return escapeHtml(value).split(/\n{2,}/).map((item) => `<p>${item.replaceAll("\n", "<br>")}</p>`).join("");
}

export function buildCareerPrintHtml(state: AppState): string {
  const pack = buildCareerReleasePackage(state);
  if (!state.project || !pack) return "";
  const project = state.project;
  const badge = (status: ClaimStatus) => `<span class="badge ${status}">${statusLabel[status]}</span>`;
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(project.title)} · 求职发布包</title>
<style>
:root{font-family:"Inter","Noto Sans SC",system-ui,sans-serif;color:#17231f;background:#f4f0e7}*{box-sizing:border-box}body{margin:0}.sheet{max-width:960px;margin:auto;background:#fff;padding:56px}.kicker{color:#b64e2a;letter-spacing:.16em;font-size:12px;font-weight:800}h1{font:700 44px/1.08 Georgia,serif;margin:12px 0}h2{margin:44px 0 18px;border-top:2px solid #17231f;padding-top:14px}h3{margin:24px 0 8px}.meta{display:flex;flex-wrap:wrap;gap:8px;margin:22px 0}.meta span,.badge{border:1px solid #ccd2cd;border-radius:99px;padding:6px 10px;font-size:12px}.card{border:1px solid #d8ddd8;padding:20px;margin:12px 0;break-inside:avoid}.badge{float:right}.verified{background:#dcebdd;color:#215c3e}.inferred{background:#fff0c9;color:#775c10}.to-verify{background:#f4dddd;color:#8b3636}p{line-height:1.75;color:#394843}ol{padding-left:22px}li{margin:14px 0;line-height:1.65}.boundary{background:#f4f0e7;padding:16px;margin-top:36px;font-size:13px}@media print{body{background:#fff}.sheet{padding:18mm;max-width:none}.card{break-inside:avoid}}
</style></head><body><main class="sheet">
<span class="kicker">STACK TRAIL / CAREER RELEASE</span>
<h1>${escapeHtml(project.title)}</h1>
<p>${escapeHtml(pack.target.roleTitle || "待校准岗位")} · ${escapeHtml(pack.target.companyStage || "待补充公司阶段")} · ${escapeHtml(pack.target.productDomain || "待补充领域")}</p>
<div class="meta">${pack.target.roleFocus.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}<span>已验证 ${pack.verifiedCount}</span><span>待验证 ${pack.toVerifyCount}</span></div>
<h2>分层项目叙事</h2>
${pack.narratives.map((item) => `<section class="card">${badge(item.status)}<small>${item.duration}</small><h3>${escapeHtml(item.title)}</h3>${paragraphs(item.body)}</section>`).join("")}
<h2>简历条目</h2>
${pack.resumeBullets.map((item) => `<section class="card">${badge(item.status)}<h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.statement)}</p></section>`).join("")}
<h2>答辩题库</h2>
${pack.defensePrompts.map((item) => {
    const practice = project.defensePractices.find((value) => value.promptId === item.id);
    return `<section class="card">${badge(item.status)}<small>${escapeHtml(item.category)}</small><h3>${escapeHtml(item.question)}</h3>${paragraphs(practice?.answer || item.suggestedAnswer)}</section>`;
  }).join("")}
<h2>证据附件</h2><ol>${pack.evidenceAppendix.map((item) => `<li><strong>${escapeHtml(item.title)}</strong> · ${item.strength === "strong" ? "强" : item.strength === "medium" ? "中" : "弱"}证据 · ${escapeHtml(item.source)}<br>${escapeHtml(item.note)}</li>`).join("") || "<li>尚无结构化证据</li>"}</ol>
<div class="boundary">本发布包区分已验证事实、有依据的推断与待验证目标。AI 只辅助组织材料，不替代事实核验、产品判断或最终答辩责任。</div>
</main></body></html>`;
}
