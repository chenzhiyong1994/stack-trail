import { describe, expect, it } from "vitest";
import { createInitialState, createProject, defaultProjectPlan } from "../../domain";
import { buildAbilityEvidence, buildAbilityMarkdown } from "./ability-model";

describe("ability evidence model", () => {
  it("does not turn a diagnosis baseline into unsupported project proof", () => {
    const state = createInitialState();
    const profiles = buildAbilityEvidence(state);

    expect(profiles.every((profile) => profile.status === "unproven")).toBe(true);
    expect(buildAbilityMarkdown(state)).toContain("不构成认证");
  });

  it("marks partial work as emerging and requires a passed gate, strong evidence and decision for support", () => {
    const state = createInitialState();
    state.project = createProject({ title: "能力证据", summary: "测试能力证据状态", plan: defaultProjectPlan() });
    state.project.gates.topic.tasks[0].status = "done";
    state.project.evidence.push({
      id: "e1",
      title: "访谈记录",
      type: "interview",
      url: "",
      note: "真实问题观察",
      source: "用户 A",
      linkedGateId: "topic",
      linkedTaskId: "topic-evidence",
      tags: [],
      stance: "support",
      strength: "strong",
      createdAt: "2026-07-26T00:00:00.000Z",
    });
    const emerging = buildAbilityEvidence(state).find((item) => item.ability === "问题发现")!;
    expect(emerging.status).toBe("emerging");

    state.project.gates.topic.status = "pass";
    state.project.decisions.push({
      id: "d1",
      gateId: "topic",
      taskId: "topic-challenge",
      question: "是否继续？",
      options: "继续 / 停止",
      choice: "继续",
      rationale: "已有强证据",
      evidenceIds: ["e1"],
      status: "active",
      outcome: "",
      createdAt: "2026-07-26T00:00:00.000Z",
    });
    const supported = buildAbilityEvidence(state).find((item) => item.ability === "问题发现")!;
    expect(supported.status).toBe("supported");
    expect(supported.recommendation).toContain("下一项目");
  });

  it("surfaces unresolved contradictory evidence instead of hiding it", () => {
    const state = createInitialState();
    state.project = createProject({ title: "冲突证据", summary: "测试证据冲突", plan: defaultProjectPlan() });
    state.project.evidence.push({
      id: "e1",
      title: "反向访谈",
      type: "interview",
      url: "",
      note: "用户并未遇到预期问题",
      source: "用户 B",
      linkedGateId: "topic",
      linkedTaskId: "topic-evidence",
      tags: [],
      stance: "contradict",
      strength: "strong",
      createdAt: "2026-07-26T00:00:00.000Z",
    });

    const profile = buildAbilityEvidence(state).find((item) => item.ability === "问题发现")!;
    expect(profile.status).toBe("conflicted");
    expect(profile.contradictingEvidenceCount).toBe(1);
  });
});
