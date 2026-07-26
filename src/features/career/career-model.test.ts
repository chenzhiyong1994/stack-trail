import { describe, expect, it } from "vitest";
import { addEvidence, createInitialState, createProject, defaultProjectPlan } from "../../domain";
import {
  buildCareerMarkdown,
  buildCareerPrintHtml,
  buildCareerReleasePackage,
  getCareerReadiness,
  saveCareerTarget,
  saveDefensePractice,
} from "./career-model";

function stateWithProject() {
  const state = createInitialState();
  state.project = createProject({
    title: "门店异常交接助手",
    summary: "帮助有跨班交接责任的一线店长减少异常信息丢失和重复确认。",
    plan: {
      ...defaultProjectPlan(),
      targetUser: "有跨班交接责任的一线店长",
      targetOutcome: "店长能在接班后两分钟内确认全部未闭环异常",
      constraints: "首轮只测试本地三家门店",
      nonGoals: "不建设门店运营后台",
      successSignal: "一周内重复使用两次",
    },
  });
  state.project.caseStudy.personalContribution = "独立完成研究、范围取舍、交互设计、实现、用户验证、数据核验和版本验收。";
  state.project.caseStudy.limitations = "首轮样本只有三家门店，结论不能外推到全国连锁或不同业态。";
  return state;
}

describe("career release model", () => {
  it("calibrates a role and generates evidence-labeled narratives and exports", () => {
    const state = stateWithProject();
    const project = state.project!;
    const evidence = addEvidence(project, {
      title: "三位店长交接行为记录",
      type: "test",
      url: "",
      note: "三位店长在真实接班场景中完成异常确认，其中两位独立完成核心动作。",
      source: "2026-07 门店观察",
      linkedGateId: "release",
      linkedTaskId: "release-test",
      tags: ["用户验证"],
      stance: "support",
      strength: "strong",
    });
    saveCareerTarget(project, {
      roleTitle: "高级产品经理",
      companyStage: "成长型团队",
      productDomain: "企业服务",
      roleFocus: ["全链路交付", "用户验证", "业务闭环"],
      jobDescription: "负责从用户研究、产品规划、跨团队交付到上线后验证的完整产品工作。",
      proofPriority: "重点证明独立完成从发现问题到运营实验的闭环能力",
    });

    const pack = buildCareerReleasePackage(state)!;
    expect(pack.narratives).toHaveLength(4);
    expect(pack.narratives[0].status).toBe("inferred");
    expect(pack.narratives[0].body).toContain("重点证明独立完成从发现问题到运营实验的闭环能力");
    expect(pack.resumeBullets.some((item) => item.status === "verified")).toBe(true);
    expect(pack.defensePrompts.map((item) => item.id)).toContain("commercial");
    expect(pack.evidenceAppendix[0].id).toBe(evidence.id);
    expect(buildCareerMarkdown(state)).toContain("[已验证]");
    expect(buildCareerPrintHtml(state)).toContain("<!doctype html>");
    expect(getCareerReadiness(state).items.find((item) => item.label === "岗位校准")?.ready).toBe(true);
  });

  it("persists defense practice and requires evidence for a supported answer", () => {
    const state = stateWithProject();
    const project = state.project!;
    expect(() => saveDefensePractice(project, {
      promptId: "scope",
      question: "你删掉了什么，为什么？",
      answer: "我删除了不服务核心任务的运营后台，因为本轮目标是先验证用户产品闭环。",
      evidenceIds: [],
      confidence: "supported",
      reflection: "",
    })).toThrow("至少关联一条现有证据");

    const evidence = addEvidence(project, {
      title: "MVP 范围决策",
      type: "text",
      url: "",
      note: "基于八周时间约束，删除运营后台并保留用户核心异常确认流程。",
      source: "项目范围记录",
      linkedGateId: "solution",
      linkedTaskId: "solution-scope",
      tags: ["范围"],
      stance: "support",
      strength: "medium",
    });
    const practice = saveDefensePractice(project, {
      promptId: "scope",
      question: "你删掉了什么，为什么？",
      answer: "我删除了不服务核心任务的运营后台，因为本轮目标是先验证用户产品闭环。",
      evidenceIds: [evidence.id],
      confidence: "supported",
      reflection: "回答时先讲约束，再讲取舍，避免把少做包装成能力不足。",
    });
    expect(project.defensePractices).toHaveLength(1);
    expect(practice.evidenceIds).toEqual([evidence.id]);

    saveDefensePractice(project, {
      ...practice,
      answer: `${practice.answer} 同时保留后续商业化条件，不提前建设低概率配套能力。`,
      evidenceIds: [evidence.id],
    });
    expect(project.defensePractices).toHaveLength(1);
    expect(project.defensePractices[0].answer).toContain("后续商业化条件");
  });

  it("escapes user content in the offline HTML export", () => {
    const state = stateWithProject();
    state.project!.title = "<script>alert('x')</script>";
    const html = buildCareerPrintHtml(state);
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;");
  });
});
