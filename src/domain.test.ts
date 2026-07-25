import { describe, expect, it } from "vitest";
import {
  completeTask,
  createInitialState,
  createProject,
  defaultProjectPlan,
  emptySubmission,
  getCurrentTask,
  getNextAction,
  getProgress,
  getTaskCompletion,
  reviewSubmission,
  snapshotSubmission,
} from "./domain";
import { migrateState } from "./storage";

describe("Stack Trail domain", () => {
  it("starts with diagnosis as the only next action", () => {
    const state = createInitialState();
    expect(getNextAction(state).label).toBe("完成能力诊断");
    expect(getProgress(state)).toBe(0);
  });

  it("creates a structured eight-week project with sixteen ordered tasks", () => {
    const project = createProject({
      title: "测试项目",
      summary: "解决一个真实问题",
      plan: { ...defaultProjectPlan(), targetUser: "独立开发者" },
    });

    expect(Object.keys(project.gates)).toEqual(["topic", "solution", "demo", "release"]);
    expect(getTaskCompletion(project)).toEqual({ done: 0, total: 16, percent: 0 });
    expect(getCurrentTask(project).task.id).toBe("topic-user");
    expect(project.gates.topic.tasks[0].status).toBe("doing");
  });

  it("moves to the next task when one is completed", () => {
    const project = createProject({ title: "测试", summary: "测试", plan: defaultProjectPlan() });
    completeTask(project, "topic", "topic-user");

    expect(project.gates.topic.tasks[0].status).toBe("done");
    expect(getCurrentTask(project).task.id).toBe("topic-scene");
    expect(getTaskCompletion(project).done).toBe(1);
  });

  it("creates immutable submission snapshots", () => {
    const submission = { ...emptySubmission(), artifact: "第一版成果" };
    const version = snapshotSubmission(submission, "初稿");
    submission.artifact = "第二版成果";

    expect(version.artifact).toBe("第一版成果");
    expect(version.version).toBe(1);
    expect(version.note).toBe("初稿");
  });

  it("does not pass rubric without traceable material", () => {
    const results = reviewSubmission(
      { ...emptySubmission(), artifact: "太短" },
      ["目标用户具体"],
    );
    expect(results[0].status).toBe("revise");
    expect(results[0].evidence).toContain("尚未提供");
  });

  it("accepts complete material with linked evidence", () => {
    const results = reviewSubmission(
      {
        ...emptySubmission(),
        artifact: "这是一份足够完整的成果材料。".repeat(10),
        rationale: "基于目标用户的现有流程和三次访谈，我们优先解决最高频的阻断问题。",
        aiContribution: "AI 用于发散候选表达，最终范围、证据判断和验收由我完成。",
      },
      ["目标用户具体", "场景可观察"],
      2,
    );
    expect(results.every((item) => item.status === "pass")).toBe(true);
  });

  it("enforces explicit evidence counts in gate rubric", () => {
    const submission = {
      ...emptySubmission(),
      artifact: "完整成果与用户场景。".repeat(12),
      rationale: "基于可接触性、发生频率和用户现有替代方案，我们保留这个问题并继续验证。",
      aiContribution: "AI 参与整理，证据真实性、范围取舍和最终判断由我负责。",
      evidence: "已在证据库关联访谈记录。",
    };

    expect(reviewSubmission(submission, ["至少 3 份独立问题证据"], 2)[0].status).toBe("revise");
    expect(reviewSubmission(submission, ["至少 3 份独立问题证据"], 3)[0].status).toBe("pass");
  });

  it("migrates v1 project progress without losing submitted material", () => {
    const migrated = migrateState({
      schemaVersion: 1,
      profile: null,
      warmup: createInitialState().warmup.map((day) => ({
        ...day,
        submission: { artifact: "旧热身成果" },
      })),
      project: {
        title: "旧项目",
        summary: "旧项目摘要",
        createdAt: "2026-01-01T00:00:00.000Z",
        gates: {
          topic: {
            status: "pass",
            submission: { artifact: "旧选题成果", evidence: "访谈记录" },
            results: [],
            passedAt: "2026-01-02T00:00:00.000Z",
          },
        },
        portfolioIntro: "旧作品集介绍",
        published: false,
      },
      coachLogs: [],
      tuningIssues: [],
    });

    expect(migrated.schemaVersion).toBe(2);
    expect(migrated.project?.title).toBe("旧项目");
    expect(migrated.project?.gates.topic.submission.artifact).toBe("旧选题成果");
    expect(migrated.project?.gates.topic.tasks.every((task) => task.status === "done")).toBe(true);
    expect(migrated.project?.gates.solution.tasks[0].status).toBe("doing");
    expect(migrated.warmup[0].submission.versions).toEqual([]);
  });
});
