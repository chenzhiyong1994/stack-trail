import { afterEach, describe, expect, it } from "vitest";
import { runCoach } from "./ai-adapter.js";

const originalApiKey = process.env.AI_API_KEY;
const originalModel = process.env.AI_MODEL;

afterEach(() => {
  if (originalApiKey === undefined) delete process.env.AI_API_KEY;
  else process.env.AI_API_KEY = originalApiKey;
  if (originalModel === undefined) delete process.env.AI_MODEL;
  else process.env.AI_MODEL = originalModel;
});

describe("AI coach adapter", () => {
  it("keeps the product usable with an actionable static fallback", async () => {
    delete process.env.AI_API_KEY;
    delete process.env.AI_MODEL;

    const result = await runCoach({
      mode: "next",
      context: {
        project: "验收项目",
        stage: "选题关",
        task: "圈定目标用户",
        artifact: "",
        rationale: "",
        aiContribution: "",
        evidence: "",
        rubric: ["用户边界具体"],
      },
    });

    expect(result.source).toBe("fallback");
    expect(result.meta.model).toBe("static-coach");
    expect(result.content).toContain("45 分钟");
    expect(result.content).toContain("完成定义");
  });
});
