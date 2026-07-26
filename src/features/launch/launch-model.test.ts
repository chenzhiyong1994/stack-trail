import { describe, expect, it } from "vitest";
import { addEvidence, createProject, defaultProjectPlan, type CommercialSignal } from "../../domain";
import { createOutcomeMetric } from "../outcomes/outcome-model";
import {
  buildLaunchReportMarkdown,
  concludeLaunchExperiment,
  createLaunchExperiment,
  getCommercializationVerdict,
  getLaunchReadiness,
  saveBusinessLoop,
  saveCommercializationGate,
  saveLaunchPlan,
  startLaunchExperiment,
} from "./launch-model";

function project() {
  return createProject({
    title: "门店异常交接助手",
    summary: "帮助有跨班交接责任的一线店长减少异常信息丢失和重复确认。",
    plan: {
      ...defaultProjectPlan(),
      targetUser: "有跨班交接责任的一线店长",
      targetOutcome: "店长能在接班后两分钟内确认全部未闭环异常",
      successSignal: "一周内重复使用两次",
      constraints: "只能触达本地三家门店",
    },
  });
}

const planWeeks = [1, 2, 3, 4].map((week) => ({
  week: week as 1 | 2 | 3 | 4,
  objective: `完成第 ${week} 周验证`,
  actions: `联系目标用户并执行第 ${week} 周实验动作`,
  successSignal: `获得第 ${week} 周行为信号`,
}));

describe("launch model", () => {
  it("runs a cold-start experiment and writes evidence, decision and outcome checkpoint", () => {
    const value = project();
    saveBusinessLoop(value, {
      targetUser: "有跨班交接责任的一线店长",
      trigger: "接班后发现上一班有未闭环异常",
      coreAction: "查看异常交接清单并确认责任人",
      valueMoment: "两分钟内确认所有未闭环异常和下一步",
      repeatSignal: "同一店长一周内重复使用两次",
      biggestRisk: "店长继续用微信群而不打开新工具",
    });
    saveLaunchPlan(value, {
      goal: "30 天内验证三家门店是否会重复使用",
      audienceSource: "本地连锁门店店长名单",
      channelRationale: "线下关系可以获得真实工作流观察",
      constraints: "不投广告，只验证高频异常场景",
      weeks: planWeeks,
    });
    const metric = createOutcomeMetric(value, {
      name: "周重复使用率",
      unit: "%",
      direction: "increase",
      targetValue: 60,
      targetRationale: "超过六成后才值得扩大到更多门店",
      observationWindow: "冷启动 30 天",
      baseline: {
        date: "2026-07-01",
        value: 0,
        sampleSize: 3,
        source: "启动前门店记录",
        note: "三家门店启动前均未使用该产品完成异常交接。",
      },
    });
    const experiment = createLaunchExperiment(value, {
      title: "三店长私域演示",
      hypothesis: "如果在真实接班场景演示，两位店长会在一周内重复使用",
      audience: "三位高频异常门店店长",
      channel: "微信私聊 + 现场演示",
      action: "在接班前发送入口并观察首次异常确认",
      successCriterion: "至少两人激活且一人一周内重复使用",
      plannedStart: "2026-07-20",
      plannedEnd: "2026-07-27",
    });
    startLaunchExperiment(value, experiment.id);
    concludeLaunchExperiment(value, experiment.id, {
      result: "adjust",
      exposureCount: 3,
      responseCount: 3,
      activationCount: 2,
      repeatCount: 1,
      observation: "两位店长完成首次异常确认，但只有一位在下一次接班时主动再次打开。",
      outcomeMetricId: metric.id,
      metricValue: 33,
      metricSource: "三店长私域实验",
      metricNote: "三位触达店长中一位在七天内完成第二次真实异常交接。",
    });

    expect(experiment.status).toBe("concluded");
    expect(experiment.result).toBe("adjust");
    expect(experiment.evidenceId).toBeTruthy();
    expect(experiment.decisionId).toBeTruthy();
    expect(experiment.outcomeMeasurementId).toBeTruthy();
    expect(value.evidence.some((item) => item.id === experiment.evidenceId)).toBe(true);
    expect(value.decisions.some((item) => item.id === experiment.decisionId && item.status === "active")).toBe(true);
    expect(metric.measurements).toHaveLength(2);
    expect(getLaunchReadiness(value)).toMatchObject({
      loopComplete: true,
      planComplete: true,
      concludedCount: 1,
    });
    expect(buildLaunchReportMarkdown(value)).toContain("触达/响应/激活/重复使用 3/3/2/1");
  });

  it("limits concurrent experiments and protects funnel ordering", () => {
    const value = project();
    const first = createLaunchExperiment(value, {
      title: "实验一",
      hypothesis: "如果发送真实任务入口，目标用户会完成首次核心动作",
      audience: "三位门店店长",
      channel: "微信私聊",
      action: "发送任务入口并记录首次行为",
      successCriterion: "至少两人完成首次核心动作",
      plannedStart: "2026-07-20",
      plannedEnd: "2026-07-27",
    });
    const second = createLaunchExperiment(value, {
      title: "实验二",
      hypothesis: "如果在接班前提醒，目标用户更可能完成首次核心动作",
      audience: "三位门店店长",
      channel: "现场提醒",
      action: "在交接前提醒并记录首次行为",
      successCriterion: "至少两人完成首次核心动作",
      plannedStart: "2026-07-28",
      plannedEnd: "2026-08-03",
    });
    startLaunchExperiment(value, first.id);
    expect(() => startLaunchExperiment(value, second.id)).toThrow("同一时间只运行一个");
    expect(() => concludeLaunchExperiment(value, first.id, {
      result: "continue",
      exposureCount: 2,
      responseCount: 3,
      activationCount: 1,
      repeatCount: 0,
      observation: "响应数错误地超过了触达数，不能形成可信实验结论。",
    })).toThrow("触达 ≥ 响应 ≥ 激活 ≥ 重复使用");
  });

  it("does not leave partial evidence when an outcome metric reference is invalid", () => {
    const value = project();
    const experiment = createLaunchExperiment(value, {
      title: "错误指标引用实验",
      hypothesis: "如果错误引用被拒绝，实验应继续保持运行并允许用户修正",
      audience: "三位门店店长",
      channel: "微信私聊",
      action: "发送任务入口并记录首次行为",
      successCriterion: "至少两人完成首次核心动作",
      plannedStart: "2026-07-20",
      plannedEnd: "2026-07-27",
    });
    startLaunchExperiment(value, experiment.id);
    const evidenceCount = value.evidence.length;
    const decisionCount = value.decisions.length;

    expect(() => concludeLaunchExperiment(value, experiment.id, {
      result: "adjust",
      exposureCount: 3,
      responseCount: 2,
      activationCount: 1,
      repeatCount: 0,
      observation: "实验行为记录完整，但关联的结果指标已经被用户删除，需要重新选择。",
      outcomeMetricId: "missing-metric",
      metricValue: 1,
    })).toThrow("结果指标不存在");

    expect(value.evidence).toHaveLength(evidenceCount);
    expect(value.decisions).toHaveLength(decisionCount);
    expect(experiment.status).toBe("running");
  });

  it("requires strong evidence before a commercialization signal is marked supported", () => {
    const value = project();
    const evidence = addEvidence(value, {
      title: "三家门店重复使用记录",
      type: "test",
      url: "",
      note: "三家门店在同一口径下连续两周完成真实异常交接。",
      source: "门店使用记录",
      linkedGateId: "release",
      linkedTaskId: "release-story",
      tags: ["商业化条件"],
      stance: "support",
      strength: "strong",
    });
    const ids = ["repeat-use", "willingness-to-pay", "cost-to-serve", "repeatable-delivery"] as const;
    const signals: CommercialSignal[] = ids.map((id) => ({
      id,
      status: "supported",
      claim: `${id} 已在三家门店同一口径的真实记录中获得支持`,
      evidenceIds: [evidence.id],
    }));
    const gate = saveCommercializationGate(value, signals, "用不收款的报价访谈测试价格敏感区间");
    expect(getCommercializationVerdict(gate)).toBe("offer-test-ready");

    evidence.strength = "medium";
    expect(() => saveCommercializationGate(value, signals, "继续测试报价")).toThrow("至少需要一条强证据");
  });
});
