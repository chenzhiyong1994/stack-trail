import { describe, expect, it } from "vitest";
import { createProject, defaultProjectPlan } from "../../domain";
import {
  concludeIterationCycle,
  createIterationCycle,
  createValidationDecisionDraft,
  getIterationComparison,
  getValidationInsights,
  resetValidationLab,
  saveValidationSession,
  setValidationSessionExcluded,
} from "./validation-model";

function projectWithProtocol() {
  const project = createProject({
    title: "验证实验",
    summary: "使用结构化行为测试验证核心产品闭环",
    plan: defaultProjectPlan(),
  });
  project.validationPlan = {
    hypothesis: "用户离开项目一周后无法快速恢复当前上下文。",
    task: "请从首页找到上次未完成任务，补充成果并保存。",
    successCriteria: "两分钟内不经讲解找到任务，保存后刷新仍能继续。",
    observe: "观察首次点击、犹豫、回退、求助和刷新后的恢复行为。",
    nonIntervention: "测试者保持沉默；只有发生隐私或数据风险时才中止。",
  };
  return project;
}

function session(alias: string, outcome: "success" | "partial" | "blocked", blocker = "") {
  return {
    participantAlias: alias,
    segment: "3–5 年产品经理",
    date: "2026-07-26",
    outcome,
    durationMinutes: 4,
    observedBehavior: "参与者从首页进入工作台，查看当前任务并尝试保存，期间没有获得操作讲解。",
    blocker,
    quote: "我希望回来时直接看到上次做到哪里。",
    consentConfirmed: true,
  };
}

describe("validation lab model", () => {
  it("creates a strong release-gate evidence record for each anonymous behavior test", () => {
    const project = projectWithProtocol();
    const saved = saveValidationSession(project, session("U01", "blocked", "找不到上次任务入口"));

    expect(saved.evidenceId).toBeTruthy();
    expect(project.validationSessions).toHaveLength(1);
    expect(project.evidence[0]).toMatchObject({
      linkedGateId: "release",
      linkedTaskId: "release-test",
      stance: "contradict",
      strength: "strong",
      source: "U01",
    });
    expect(project.evidence[0].note).toContain("参与者从首页进入工作台");
  });

  it("updates the linked evidence instead of duplicating it when a session is edited", () => {
    const project = projectWithProtocol();
    const saved = saveValidationSession(project, session("U01", "partial", "找不到上次任务入口"));
    saveValidationSession(project, session("U01", "success"), saved.id);

    expect(project.validationSessions).toHaveLength(1);
    expect(project.evidence).toHaveLength(1);
    expect(project.evidence[0]).toMatchObject({ stance: "support", source: "U01" });
    expect(project.validationSessions[0].outcome).toBe("success");
  });

  it("summarizes repeated blockers and excludes invalid samples without deleting history", () => {
    const project = projectWithProtocol();
    const first = saveValidationSession(project, session("U01", "blocked", "找不到上次任务入口"));
    saveValidationSession(project, session("U02", "partial", "找不到上次任务入口"));
    saveValidationSession(project, session("U03", "success"));

    expect(getValidationInsights(project)).toMatchObject({
      validCount: 3,
      success: 1,
      partial: 1,
      blocked: 1,
      completionRate: 33,
      readyForSynthesis: true,
    });
    expect(getValidationInsights(project).repeatedBlockers[0]).toMatchObject({ count: 2, label: "找不到上次任务入口" });

    setValidationSessionExcluded(project, first.id, true, "参与者不属于目标用户");
    expect(getValidationInsights(project).validCount).toBe(2);
    expect(project.validationSessions).toHaveLength(3);
    expect(project.evidence.find((item) => item.id === first.evidenceId)?.strength).toBe("weak");
  });

  it("creates an evidence-linked draft only after protocol and three valid sessions are complete", () => {
    const project = projectWithProtocol();
    expect(() => createValidationDecisionDraft(project)).toThrow("还需 3 场有效测试");
    saveValidationSession(project, session("U01", "blocked", "找不到上次任务入口"));
    saveValidationSession(project, session("U02", "partial", "找不到上次任务入口"));
    saveValidationSession(project, session("U03", "success"));

    const draft = createValidationDecisionDraft(project);
    expect(draft).toMatchObject({
      status: "draft",
      gateId: "release",
      taskId: "release-iterate",
      choice: "待判断",
    });
    expect(draft.evidenceIds).toHaveLength(3);
    expect(createValidationDecisionDraft(project).id).toBe(draft.id);
  });

  it("requires a completed decision before locking a baseline for retest", () => {
    const project = projectWithProtocol();
    const baseline = [
      saveValidationSession(project, session("U01", "blocked")),
      saveValidationSession(project, session("U02", "partial")),
      saveValidationSession(project, session("U03", "success")),
    ];
    const draft = createValidationDecisionDraft(project);

    expect(() => createIterationCycle(project, {
      title: "入口改版复测",
      decisionId: draft.id,
      baselineSessionIds: baseline.map((item) => item.id),
      changeSummary: "把最近任务提升到首页首屏，并保留唯一的继续动作。",
      targetDelta: 20,
    })).toThrow("完成本轮迭代选择");
  });

  it("keeps baseline and followup separate, then turns the comparison into evidence and a decision outcome", () => {
    const project = projectWithProtocol();
    const baseline = [
      saveValidationSession(project, session("U01", "blocked")),
      saveValidationSession(project, session("U02", "partial")),
      saveValidationSession(project, session("U03", "success")),
    ];
    const decision = createValidationDecisionDraft(project);
    decision.choice = "把最近任务提升到首页首屏";
    decision.status = "active";
    const cycle = createIterationCycle(project, {
      title: "入口改版复测",
      decisionId: decision.id,
      baselineSessionIds: baseline.map((item) => item.id),
      changeSummary: "把最近任务提升到首页首屏，并保留唯一的继续动作。",
      targetDelta: 20,
    });

    const followups = ["U04", "U05", "U06"].map((alias) =>
      saveValidationSession(project, { ...session(alias, "success"), iterationCycleId: cycle.id }),
    );

    expect(getValidationInsights(project)).toMatchObject({ validCount: 3, completionRate: 33 });
    expect(getIterationComparison(project, cycle)).toMatchObject({
      baselineCount: 3,
      followupCount: 3,
      baselineCompletionRate: 33,
      followupCompletionRate: 100,
      delta: 67,
      suggestedResult: "improved",
      readyToConclude: true,
    });

    concludeIterationCycle(project, cycle.id, "三名复测参与者都能直接继续任务，但样本仍集中在同一经验阶段，下一轮需要扩大样本。");
    expect(cycle).toMatchObject({ status: "concluded", result: "improved" });
    expect(decision.outcome).toContain("33% → 100%");
    expect(project.evidence.find((item) => item.id === cycle.conclusionEvidenceId)).toMatchObject({
      linkedTaskId: "release-iterate",
      stance: "support",
      strength: "strong",
    });

    const firstConclusionEvidenceId = cycle.conclusionEvidenceId;
    saveValidationSession(
      project,
      { ...session("U04", "blocked", "入口在窄屏被遮挡"), iterationCycleId: cycle.id },
      followups[0].id,
    );
    expect(cycle).toMatchObject({ status: "retesting", result: "pending", conclusionEvidenceId: "" });
    expect(project.evidence.some((item) => item.id === firstConclusionEvidenceId)).toBe(false);
    expect(decision.outcome).toBe("");

    concludeIterationCycle(project, cycle.id, "一场复测修正为未完成后仍达到预设提升阈值，但窄屏入口需要单独修复并补充复测。");
    expect(cycle).toMatchObject({ status: "concluded", result: "improved" });

    resetValidationLab(project);
    expect(project.validationPlan.hypothesis).toBe("");
    expect(project.validationSessions).toEqual([]);
    expect(project.iterationCycles).toEqual([]);
    expect(project.evidence).toEqual([]);
    expect(project.decisions).toEqual([]);
  });
});
