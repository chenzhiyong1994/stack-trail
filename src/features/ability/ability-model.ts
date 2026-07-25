import {
  abilityDimensions,
  gateOrder,
  type AbilityDimension,
  type AppState,
} from "../../domain";

export type AbilityEvidenceStatus = "unproven" | "emerging" | "supported" | "conflicted";

export interface AbilityEvidenceProfile {
  ability: AbilityDimension;
  baseline: number;
  status: AbilityEvidenceStatus;
  statusLabel: string;
  taskCount: number;
  passedGateCount: number;
  strongEvidenceCount: number;
  supportingEvidenceCount: number;
  contradictingEvidenceCount: number;
  decisionCount: number;
  versionCount: number;
  gateLabels: string[];
  evidenceTitles: string[];
  recommendation: string;
}

const trainingPrompts: Record<AbilityDimension, string> = {
  问题发现: "再完成两次真实访谈或观察，补一条反向证据，并说明它如何改变问题边界。",
  产品方案: "用同一问题比较两种方案，记录放弃项，并让目标用户走查最短价值路径。",
  体验设计: "让一名未参与设计的用户不经讲解完成任务，记录卡点和修改前后差异。",
  "Demo 开发": "从空状态、刷新和失败状态各跑一次核心闭环，并保存缺陷与回归记录。",
  用户验证: "把满意度问题改为行为任务，至少记录三名目标用户的完成情况和障碍。",
  "AI 协作": "选择一条采纳和一条拒绝的 AI 建议，说明人工检查、证据和最终责任。",
  成果表达: "用三分钟速览讲清问题、最重要判断、验证结果、个人贡献和已知限制。",
};

export function buildAbilityEvidence(state: AppState): AbilityEvidenceProfile[] {
  return abilityDimensions.map((ability) => {
    const baseline = state.profile?.diagnosis.scores[ability] ?? 0;
    if (!state.project) {
      return {
        ability,
        baseline,
        status: "unproven",
        statusLabel: "等待项目证据",
        taskCount: 0,
        passedGateCount: 0,
        strongEvidenceCount: 0,
        supportingEvidenceCount: 0,
        contradictingEvidenceCount: 0,
        decisionCount: 0,
        versionCount: 0,
        gateLabels: [],
        evidenceTitles: [],
        recommendation: trainingPrompts[ability],
      };
    }

    const project = state.project;
    const gates = gateOrder.map((id) => project.gates[id]).filter((gate) => gate.abilities.includes(ability));
    const gateIds = gates.map((gate) => gate.id);
    const evidence = project.evidence.filter((item) => gateIds.includes(item.linkedGateId));
    const taskCount = gates.reduce((total, gate) => total + gate.tasks.filter((task) => task.status === "done").length, 0);
    const passedGateCount = gates.filter((gate) => gate.status === "pass").length;
    const strongEvidenceCount = evidence.filter((item) => item.strength === "strong").length;
    const supportingEvidenceCount = evidence.filter((item) => item.stance === "support").length;
    const contradictingEvidenceCount = evidence.filter((item) => item.stance === "contradict").length;
    const decisionCount = project.decisions.filter((item) => item.status === "active" && gateIds.includes(item.gateId)).length;
    const versionCount = gates.reduce(
      (total, gate) =>
        total +
        gate.submission.versions.length +
        gate.tasks.reduce((sum, task) => sum + task.submission.versions.length, 0),
      0,
    );

    let status: AbilityEvidenceStatus = "unproven";
    let statusLabel = "等待项目证据";
    if (contradictingEvidenceCount > supportingEvidenceCount && !passedGateCount) {
      status = "conflicted";
      statusLabel = "证据存在冲突";
    } else if (passedGateCount && strongEvidenceCount && decisionCount) {
      status = "supported";
      statusLabel = "本项目有硬证据";
    } else if (taskCount || evidence.length || decisionCount) {
      status = "emerging";
      statusLabel = "证据正在形成";
    }

    const recommendation =
      status === "supported"
        ? `当前只证明单项目表现。下一项目换一个用户与场景，再次完成“${gates[0]?.title ?? ability}”以验证可迁移性。`
        : strongEvidenceCount === 0 && evidence.length
          ? `已有 ${evidence.length} 条记录但没有强证据。${trainingPrompts[ability]}`
          : trainingPrompts[ability];

    return {
      ability,
      baseline,
      status,
      statusLabel,
      taskCount,
      passedGateCount,
      strongEvidenceCount,
      supportingEvidenceCount,
      contradictingEvidenceCount,
      decisionCount,
      versionCount,
      gateLabels: gates.filter((gate) => gate.status === "pass" || gate.tasks.some((task) => task.status === "done") || evidence.some((item) => item.linkedGateId === gate.id)).map((gate) => gate.title),
      evidenceTitles: evidence.slice(0, 4).map((item) => item.title),
      recommendation,
    };
  });
}

export function buildAbilityMarkdown(state: AppState): string {
  const profiles = buildAbilityEvidence(state);
  return `# Stack Trail 能力证据摘要

> 自评基线不等于项目能力；以下状态只描述当前项目已有证据，不构成认证。

${profiles.map((profile, index) => `## 0${index + 1} ${profile.ability}

- 自评基线：L${profile.baseline}
- 证据状态：${profile.statusLabel}
- 已完成任务：${profile.taskCount}
- 通过关卡：${profile.passedGateCount}
- 强证据：${profile.strongEvidenceCount}
- 当前有效决策：${profile.decisionCount}
- 版本记录：${profile.versionCount}
- 证据索引：${profile.evidenceTitles.join("、") || "暂无"}
- 下一训练建议：${profile.recommendation}`).join("\n\n")}`;
}
