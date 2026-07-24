import { describe, expect, it } from "vitest";
import { createInitialState, createProject, getNextAction, getProgress, reviewSubmission } from "./domain";

describe("Stack Trail domain", () => {
  it("starts with diagnosis as the only next action", () => {
    const state = createInitialState();
    expect(getNextAction(state).label).toBe("完成能力诊断");
    expect(getProgress(state)).toBe(0);
  });

  it("creates all four project gates in order", () => {
    const project = createProject("测试项目", "解决一个真实问题");
    expect(Object.keys(project.gates)).toEqual(["topic", "solution", "demo", "release"]);
  });

  it("does not pass rubric without traceable material", () => {
    const results = reviewSubmission(
      { artifact: "太短", rationale: "", aiContribution: "", evidence: "", reflection: "" },
      ["目标用户具体"],
    );
    expect(results[0].status).toBe("revise");
    expect(results[0].evidence).toContain("尚未提供");
  });
});
