import { describe, expect, it } from "vitest";
import { createInitialState, createProject, defaultProjectPlan } from "../../domain";
import { buildCaseStudy, buildPortfolioMarkdown, getCaseReadiness } from "./portfolio-model";

function createCaseState() {
  const state = createInitialState();
  state.project = createProject({
    title: "门店交接助手",
    summary: "帮助区域经理恢复异常交接上下文",
    plan: {
      ...defaultProjectPlan(),
      targetUser: "每周汇总门店异常的区域经理",
      targetOutcome: "把恢复上下文时间从十分钟降到两分钟",
      successSignal: "三名用户独立完成异常汇总",
      nonGoals: "不建设运营后台",
    },
  });
  state.project.evidence.push({
    id: "e1",
    title: "访谈 01",
    type: "interview",
    url: "",
    note: "用户中断三天后需要重新翻查十分钟",
    source: "用户 A",
    linkedGateId: "topic",
    linkedTaskId: "topic-evidence",
    tags: [],
    stance: "support",
    strength: "strong",
    createdAt: "2026-07-26T00:00:00.000Z",
  });
  state.project.decisions.push({
    id: "d1",
    gateId: "topic",
    taskId: "topic-challenge",
    question: "首页先展示什么？",
    options: "完整路线 / 最近活动",
    choice: "最近活动",
    rationale: "恢复上下文是更高频阻断",
    evidenceIds: ["e1"],
    status: "active",
    outcome: "",
    createdAt: "2026-07-26T00:00:00.000Z",
  });
  return state;
}

describe("portfolio model", () => {
  it("keeps a target outcome explicitly unverified before all hard gates pass", () => {
    const state = createCaseState();
    const view = buildCaseStudy(state);

    expect(view?.resultLabel).toBe("目标结果 · 待验证");
    expect(view?.status).toBe("evidence-ready");
    expect(view?.limitations).toContain("不应表述为已实现业务效果");
  });

  it("builds four distinct narratives from the same project memory", () => {
    const state = createCaseState();
    state.project!.caseStudy.personalContribution = "独立完成用户访谈、范围取舍、核心流程、Demo 构建和可用性验证。";
    state.project!.caseStudy.limitations = "当前样本只覆盖区域经理，尚未验证店长场景。";

    const brief = buildPortfolioMarkdown(state, "brief");
    const full = buildPortfolioMarkdown(state, "full");
    const retro = buildPortfolioMarkdown(state, "retro");
    const defense = buildPortfolioMarkdown(state, "defense");

    expect(brief).toContain("3 分钟项目速览");
    expect(brief).toContain("最近活动");
    expect(full).toContain("问题证据");
    expect(full).toContain("强证据");
    expect(retro).toContain("未来 30 天");
    expect(retro).toContain("商业化机会（条件式假设）");
    expect(defense).toContain("项目答辩提纲");
    expect(defense).toContain("用户产品如何形成业务闭环");
    expect(defense).toContain("功能范围与交付深度");
    expect(defense).toContain("下一轮迭代与运营计划");
    expect(defense).toContain("不建设运营后台");
  });

  it("uses evidence-backed readiness instead of task count alone", () => {
    const state = createCaseState();
    const before = getCaseReadiness(state);
    state.project!.caseStudy.personalContribution = "独立负责问题、方案、构建、验证与案例整理，并对事实核验和最终验收负责。";
    state.project!.caseStudy.verifiedOutcome = "两名用户完成测试，恢复时间分别为三分钟和四分钟。";
    state.project!.caseStudy.limitations = "样本不足三人，目标尚未完全达到。";
    const after = getCaseReadiness(state);

    expect(after.percent).toBeGreaterThan(before.percent);
    expect(after.items.find((item) => item.label === "强证据")?.ready).toBe(true);
    expect(after.items.find((item) => item.label === "四关完成")?.ready).toBe(false);
  });
});
