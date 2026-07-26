import { describe, expect, it } from "vitest";
import { createInitialState, createProject, defaultProjectPlan } from "./domain";
import { migrateState } from "./storage";
import {
  finishWorkSession,
  startWorkSession,
  suggestWeeklyMission,
  upsertWeeklyMission,
} from "./features/cockpit/cockpit-model";
import {
  concludeLaunchExperiment,
  createLaunchExperiment,
  saveBusinessLoop,
  saveCommercializationGate,
  saveLaunchPlan,
  startLaunchExperiment,
} from "./features/launch/launch-model";
import {
  buildCareerMarkdown,
  buildCareerPrintHtml,
  buildCareerReleasePackage,
  saveCareerTarget,
  saveDefensePractice,
} from "./features/career/career-model";

describe("v0.11–v0.13 continuous user journey", () => {
  it("turns execution evidence into a launch conclusion and job-ready release package", () => {
    const state = createInitialState();
    state.project = createProject({
      title: "门店异常交接助手",
      summary: "减少门店跨班异常信息丢失，让接班店长快速确认未闭环事项。",
      plan: {
        ...defaultProjectPlan(),
        targetUser: "有跨班交接责任的一线店长",
        targetOutcome: "接班后两分钟内确认全部未闭环异常",
        constraints: "首轮只测试本地三家门店",
        nonGoals: "不做账号、运营后台、支付和自动化渠道",
        successSignal: "同一店长一周内重复使用两次",
      },
    });
    const project = state.project;

    const mission = upsertWeeklyMission(project, 1, suggestWeeklyMission(project, 1));
    const session = startWorkSession(project, 1, {
      gateId: "topic",
      taskId: mission.priorityTaskIds[0],
      goal: "完成店长范围和真实交接场景定义",
      doneDefinition: "形成可以直接接受证据检查的目标用户说明",
      plannedMinutes: 45,
    });
    const sessionResult = finishWorkSession(project, session.id, {
      actualMinutes: 42,
      outcome: "将目标用户收敛为每周至少两次跨班交接、需要追踪未闭环异常的一线店长。",
      blocker: "",
      nextAction: "联系三位店长观察一次真实接班流程",
      captureEvidence: {
        title: "目标用户边界工作稿",
        source: "专注会话与门店交接流程",
      },
      decision: {
        question: "首轮是否覆盖区域经理和店长？",
        choice: "只服务一线店长",
        rationale: "一线店长直接完成交接动作，触发频率更高且首轮更容易观察真实行为。",
      },
    });
    expect(sessionResult.session.evidenceIds).toHaveLength(1);

    saveBusinessLoop(project, {
      targetUser: "有跨班交接责任的一线店长",
      trigger: "接班后发现上一班仍有未闭环异常",
      coreAction: "查看异常清单并确认责任人与下一步",
      valueMoment: "两分钟内确认所有未闭环异常",
      repeatSignal: "同一店长一周内重复使用两次",
      biggestRisk: "店长继续只用微信群完成交接",
    });
    saveLaunchPlan(project, {
      goal: "30 天内验证三家门店是否形成重复使用",
      audienceSource: "本地连锁门店店长名单",
      channelRationale: "线下关系可以观察真实交接行为",
      constraints: "不投广告，不建设运营后台",
      weeks: [1, 2, 3, 4].map((week) => ({
        week: week as 1 | 2 | 3 | 4,
        objective: `完成第 ${week} 周验证`,
        actions: `联系店长并执行第 ${week} 周真实任务`,
        successSignal: `获得第 ${week} 周行为信号`,
      })),
    });
    const experiment = createLaunchExperiment(project, {
      title: "三店长真实接班实验",
      hypothesis: "如果在接班前发送入口，至少两位店长会完成首次异常确认",
      audience: "三位高频异常门店店长",
      channel: "微信私聊 + 现场观察",
      action: "接班前发送入口并记录完整行为漏斗",
      successCriterion: "至少两人激活且一人在七天内重复使用",
      plannedStart: "2026-07-27",
      plannedEnd: "2026-08-03",
    });
    startLaunchExperiment(project, experiment.id);
    concludeLaunchExperiment(project, experiment.id, {
      result: "adjust",
      exposureCount: 3,
      responseCount: 3,
      activationCount: 2,
      repeatCount: 1,
      observation: "两位店长完成首次异常确认，但只有一位在下一次接班时主动再次打开。",
    });
    const signals = project.commercializationGate.signals.map((signal) =>
      signal.id === "repeat-use"
        ? {
            ...signal,
            status: "supported" as const,
            claim: "三位触达店长中已有一位在七天内完成第二次真实使用。",
            evidenceIds: [experiment.evidenceId],
          }
        : signal,
    );
    saveCommercializationGate(project, signals, "下一轮先提高重复使用，再进行不收款的报价访谈");

    saveCareerTarget(project, {
      roleTitle: "产品经理",
      companyStage: "成长型 0→1 团队",
      productDomain: "企业服务与 AI 效率工具",
      roleFocus: ["全链路交付", "用户验证", "冷启动运营"],
      jobDescription: "负责从用户研究、产品规划、独立交付到上线后验证的完整产品工作。",
      proofPriority: "证明能把实际用户产品推进到运营实验和后续商业判断",
    });
    const pack = buildCareerReleasePackage(state)!;
    const launchPrompt = pack.defensePrompts.find((item) => item.id === "cold-start")!;
    saveDefensePractice(project, {
      promptId: launchPrompt.id,
      question: launchPrompt.question,
      answer: launchPrompt.suggestedAnswer,
      evidenceIds: launchPrompt.evidenceIds,
      confidence: "supported",
      reflection: "回答时先讲渠道选择，再讲漏斗事实和下一轮调整。",
    });

    expect(project.workSessions[0].status).toBe("completed");
    expect(project.launchExperiments[0]).toMatchObject({ status: "concluded", result: "adjust" });
    expect(project.launchExperiments[0].evidenceId).toBeTruthy();
    expect(project.launchExperiments[0].decisionId).toBeTruthy();
    expect(project.defensePractices[0].evidenceIds).toContain(experiment.evidenceId);
    expect(buildCareerMarkdown(state)).toContain("## 答辩题库");
    expect(buildCareerPrintHtml(state)).toContain("求职发布包");

    const migrated = migrateState(JSON.parse(JSON.stringify(state)));
    const migratedTwice = migrateState(JSON.parse(JSON.stringify(migrated)));
    expect(migratedTwice).toEqual(migrated);
    expect(migrated.schemaVersion).toBe(10);
  });
});
