import { afterEach, describe, expect, it, vi } from "vitest";
import { runCoach } from "./ai-adapter.js";

const originalApiKey = process.env.AI_API_KEY;
const originalModel = process.env.AI_MODEL;
const originalBaseUrl = process.env.AI_BASE_URL;

afterEach(() => {
  if (originalApiKey === undefined) delete process.env.AI_API_KEY;
  else process.env.AI_API_KEY = originalApiKey;
  if (originalModel === undefined) delete process.env.AI_MODEL;
  else process.env.AI_MODEL = originalModel;
  if (originalBaseUrl === undefined) delete process.env.AI_BASE_URL;
  else process.env.AI_BASE_URL = originalBaseUrl;
  vi.unstubAllGlobals();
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

  it("bounds model context and reports truncation without losing the response", async () => {
    process.env.AI_API_KEY = "test-key";
    process.env.AI_MODEL = "test-model";
    process.env.AI_BASE_URL = "https://model.example/v1/";
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { input: string };
      expect(body.input).toContain("[上下文超过陪练上限，后续内容未发送]");
      expect(body.input.length).toBeLessThan(40_000);
      return new Response(JSON.stringify({
        output_text: "先验证最大未知，再决定是否扩大范围。",
        usage: { input_tokens: 120, output_tokens: 18 },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await runCoach({
      mode: "question",
      context: {
        project: "上下文边界测试",
        stage: "方案关",
        task: "范围取舍",
        artifact: "证据".repeat(8_000),
        rationale: "",
        aiContribution: "",
        evidence: "",
        rubric: Array.from({ length: 20 }, (_, index) => `规则 ${index}`),
      },
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://model.example/v1/responses",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(result.source).toBe("model");
    expect(result.meta).toMatchObject({
      model: "test-model",
      inputTokens: 120,
      outputTokens: 18,
      contextTruncated: true,
    });
  });

  it("falls back when the model request fails", async () => {
    process.env.AI_API_KEY = "test-key";
    process.env.AI_MODEL = "test-model";
    vi.stubGlobal("fetch", vi.fn(async () => new Response("upstream unavailable", { status: 503 })));

    const result = await runCoach({
      mode: "rubric",
      context: {
        project: "降级测试",
        stage: "发布关",
        task: "完成发布复盘",
        artifact: "这是足够长的项目成果正文，用于验证模型失败后仍可得到逐项材料预检和下一步行动建议。",
        rationale: "",
        aiContribution: "",
        evidence: "",
        rubric: ["结果可回到证据"],
      },
    });

    expect(result.source).toBe("fallback");
    expect(result.meta.model).toBe("static-coach");
    expect(result.content).toContain("模型暂时不可用");
    expect(result.content).toContain("结果可回到证据");
  });
});
