export type CoachMode = "question" | "example" | "rubric" | "next";

export interface CoachContext {
  project: string;
  stage: string;
  task: string;
  artifact: string;
  rationale: string;
  aiContribution: string;
  evidence: string;
  rubric: string[];
}

export interface CoachRequest {
  mode: CoachMode;
  context: CoachContext;
}

export interface CoachResponse {
  content: string;
  source: "model" | "fallback";
  meta: {
    model: string;
    latencyMs: number;
    inputTokens?: number;
    outputTokens?: number;
    contextTruncated?: boolean;
  };
}

const modeInstructions: Record<CoachMode, string> = {
  question: "只提出一个最关键的问题，帮助用户暴露假设或矛盾。不要先给完整方案。",
  example: "提供一个相邻场景的最小示例并解释结构，不要替用户生成可直接提交的完整成果。",
  rubric: "按 Rubric 逐项检查。只使用“通过/需修改”；引用用户提供的证据。证据不足时明确追问，不得猜测。",
  next: "给出一个 30–90 分钟可完成的行动，包含完成定义、所需输入和可以立刻开始的第一步。",
};

const contextLimits: Record<keyof CoachContext, number> = {
  project: 200,
  stage: 200,
  task: 600,
  artifact: 12_000,
  rationale: 6_000,
  aiContribution: 4_000,
  evidence: 8_000,
  rubric: 0,
};

function prepareRequest(request: CoachRequest): { request: CoachRequest; truncated: boolean } {
  let truncated = false;
  const clip = (value: string, maximum: number) => {
    if (value.length <= maximum) return value;
    truncated = true;
    return `${value.slice(0, maximum)}\n\n[上下文超过陪练上限，后续内容未发送]`;
  };
  const rubric = request.context.rubric.slice(0, 12).map((item) => clip(item, 400));
  if (request.context.rubric.length > rubric.length) truncated = true;
  return {
    request: {
      mode: request.mode,
      context: {
        project: clip(request.context.project, contextLimits.project),
        stage: clip(request.context.stage, contextLimits.stage),
        task: clip(request.context.task, contextLimits.task),
        artifact: clip(request.context.artifact, contextLimits.artifact),
        rationale: clip(request.context.rationale, contextLimits.rationale),
        aiContribution: clip(request.context.aiContribution, contextLimits.aiContribution),
        evidence: clip(request.context.evidence, contextLimits.evidence),
        rubric,
      },
    },
    truncated,
  };
}

function fallback(request: CoachRequest): string {
  const hasArtifact = request.context.artifact.trim().length >= 40;
  const responses: Record<CoachMode, string> = {
    question: `关键追问：在「${request.context.stage}」中，哪一条判断目前最依赖你的猜测，而不是来自用户行为或可验证证据？请先写出这条假设和验证它的最小动作。`,
    example: `相邻示例（仅看结构）：\n\n用户：每周要汇总门店异常的区域经理\n场景：周五下班前从 4 个群聊复制信息\n问题证据：连续 3 周各漏掉 1–2 条异常\n目标结果：把 40 分钟汇总缩短到 15 分钟并可回溯来源\n\n请沿用“具体用户 → 发生场景 → 独立证据 → 行为结果”的结构，替换为你的真实材料。`,
    rubric: hasArtifact
      ? `材料完整性预检：已检测到成果正文，但静态模式不能判断事实真伪。\n\n${request.context.rubric
          .map((item) => `- 需人工确认｜${item}｜请在成果中标出对应证据位置`)
          .join("\n")}\n\n下一步：逐项补充可定位的链接、记录或版本差异，再重新检查。`
      : "需修改｜当前成果内容不足，无法引用证据进行判断。\n\n下一步：先补充至少一段成果正文，并指出一条来自真实行为、访谈、测试或版本差异的证据。",
    next: `建议用 45 分钟完成一轮：\n1. 10 分钟列出当前结论与最大未知；\n2. 25 分钟补一份可定位证据；\n3. 10 分钟写下证据如何改变了你的判断。\n\n完成定义：成果区新增一条证据，且“决策依据”能说明保留或修改了什么。`,
  };
  return responses[request.mode];
}

function extractText(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const body = payload as {
    output_text?: string;
    output?: Array<{ content?: Array<{ type?: string; text?: string }> }>;
  };
  if (typeof body.output_text === "string") return body.output_text;
  const parts =
    body.output?.flatMap((item) =>
      item.content?.filter((content) => content.type === "output_text").map((content) => content.text ?? "") ?? [],
    ) ?? [];
  return parts.length ? parts.join("\n") : null;
}

export async function runCoach(request: CoachRequest): Promise<CoachResponse> {
  const startedAt = Date.now();
  const prepared = prepareRequest(request);
  const safeRequest = prepared.request;
  const apiKey = process.env.AI_API_KEY;
  const model = process.env.AI_MODEL;
  const baseUrl = process.env.AI_BASE_URL ?? "https://api.openai.com/v1";

  if (!apiKey || !model) {
    return {
      content: fallback(safeRequest),
      source: "fallback",
      meta: { model: "static-coach", latencyMs: Date.now() - startedAt, contextTruncated: prepared.truncated },
    };
  }

  const prompt = [
    "你是 Stack Trail 的项目陪练。你只能围绕当前任务工作，不提供职业认证。",
    "区分事实、推断和建议；提醒用户对隐私材料脱敏。",
    modeInstructions[safeRequest.mode],
    `项目：${safeRequest.context.project}`,
    `关卡：${safeRequest.context.stage}`,
    `任务：${safeRequest.context.task}`,
    `成果：${safeRequest.context.artifact || "未提交"}`,
    `决策依据：${safeRequest.context.rationale || "未提交"}`,
    `AI 贡献：${safeRequest.context.aiContribution || "未提交"}`,
    `关联证据：${safeRequest.context.evidence || "未提交"}`,
    `Rubric：${safeRequest.context.rubric.join("；")}`,
  ].join("\n\n");

  try {
    const response = await fetch(`${baseUrl.replace(/\/$/, "")}/responses`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        input: prompt,
        max_output_tokens: 900,
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new Error(`model request failed: ${response.status}`);
    const payload = (await response.json()) as {
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const content = extractText(payload);
    if (!content) throw new Error("model returned no text");
    return {
      content,
      source: "model",
      meta: {
        model,
        latencyMs: Date.now() - startedAt,
        inputTokens: payload.usage?.input_tokens,
        outputTokens: payload.usage?.output_tokens,
        contextTruncated: prepared.truncated,
      },
    };
  } catch {
    return {
      content: `${fallback(safeRequest)}\n\n（模型暂时不可用，已切换到静态陪练；本次失败不计入用量。）`,
      source: "fallback",
      meta: { model: "static-coach", latencyMs: Date.now() - startedAt, contextTruncated: prepared.truncated },
    };
  }
}
