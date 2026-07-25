import { describe, expect, it } from "vitest";
import { createProject, defaultProjectPlan } from "../../domain";
import {
  createValidationDecisionDraft,
  getValidationInsights,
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
});
