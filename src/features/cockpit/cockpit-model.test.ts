import { describe, expect, it } from "vitest";
import { createInitialState, createProject, defaultProjectPlan } from "../../domain";
import {
  buildGatePreflightMarkdown,
  buildWeeklyReviewDraft,
  finishWorkSession,
  getCockpitRisks,
  getGatePreflight,
  startWorkSession,
  suggestWeeklyMission,
  upsertWeeklyMission,
} from "./cockpit-model";

function createState() {
  const state = createInitialState();
  state.project = createProject({
    title: "门店异常交接助手",
    summary: "帮助区域经理在周五汇总门店异常时减少遗漏并保留可回溯来源。",
    plan: {
      ...defaultProjectPlan(),
      startDate: "2026-07-27",
      targetUser: "每周汇总多家门店异常的区域经理",
      targetOutcome: "区域经理在十分钟内完成异常汇总并定位原始来源",
      nonGoals: "本轮不做账号、多门店权限、支付和运营后台",
    },
  });
  return state;
}

describe("v0.11 execution cockpit", () => {
  it("turns a weekly mission into a recoverable evidence-linked work session", () => {
    const state = createState();
    const project = state.project!;
    const suggestion = suggestWeeklyMission(project, 1);
    const mission = upsertWeeklyMission(project, 1, suggestion, "2026-07-27T08:00:00.000Z");
    expect(mission.priorityTaskIds).toHaveLength(3);
    expect(project.activity[0].type).toBe("session");

    const session = startWorkSession(project, 1, {
      gateId: "topic",
      taskId: mission.priorityTaskIds[0],
      goal: "完成目标用户边界和筛选条件",
      doneDefinition: "形成一段可以直接接受证据检查的用户定义",
      plannedMinutes: 45,
    }, "2026-07-27T09:00:00.000Z");
    expect(session.status).toBe("active");
    expect(project.gates.topic.tasks[0].status).toBe("doing");

    const result = finishWorkSession(project, session.id, {
      actualMinutes: 42,
      outcome: "将目标用户收敛为管理五家以上直营网点、每周五需要汇总异常的区域经理，并明确排除单店店长。",
      blocker: "",
      nextAction: "联系两名区域经理核对异常汇总流程",
      captureEvidence: {
        title: "目标用户筛选条件工作稿",
        source: "工作会话与既有业务流程",
      },
      decision: {
        question: "首轮是否只服务区域经理？",
        choice: "只服务区域经理",
        rationale: "区域经理承担跨店汇总责任，触发频率和流程更一致，适合首轮验证。",
      },
    }, "2026-07-27T09:42:00.000Z");

    expect(result.session.status).toBe("completed");
    expect(result.session.evidenceIds).toHaveLength(1);
    expect(result.session.decisionIds).toHaveLength(1);
    expect(project.evidence[0].linkedTaskId).toBe(session.taskId);
    expect(project.decisions[0].evidenceIds).toEqual([project.evidence[0].id]);
    expect(project.gates.topic.tasks[0].actualMinutes).toBe(42);

    const review = buildWeeklyReviewDraft(project, 1);
    expect(review.accomplished).toContain("区域经理");
    expect(review.taskIds).toContain(session.taskId);
    expect(review.evidenceIds).toEqual(result.session.evidenceIds);
    expect(review.decisionIds).toEqual(result.session.decisionIds);
  });

  it("exposes actionable risks and keeps gate preflight aligned with blocking rules", () => {
    const state = createState();
    const project = state.project!;
    const risks = getCockpitRisks(state, new Date("2026-08-10T08:00:00.000Z"));
    expect(risks.some((risk) => risk.id === "mission")).toBe(true);
    expect(risks.some((risk) => risk.id === "overdue")).toBe(true);
    expect(risks.some((risk) => risk.id === "evidence")).toBe(true);

    const report = getGatePreflight(project, "topic");
    expect(report.ready).toBe(false);
    expect(report.items.find((item) => item.id === "tasks")).toMatchObject({ blocking: true, ready: false });
    expect(report.items.find((item) => item.id === "decision")).toMatchObject({ blocking: false, ready: false });
    expect(buildGatePreflightMarkdown(project, "topic")).toContain("仍有阻断缺口");
  });

  it("keeps five consecutive focus blocks recoverable without creating duplicate task systems", () => {
    const state = createState();
    const project = state.project!;
    const suggestion = suggestWeeklyMission(project, 1);
    const mission = upsertWeeklyMission(project, 1, suggestion);
    for (let index = 1; index <= 5; index += 1) {
      const session = startWorkSession(project, 1, {
        gateId: "topic",
        taskId: mission.priorityTaskIds[0],
        goal: `完成第 ${index} 轮用户范围收敛`,
        doneDefinition: "形成一段可继续补证据的用户定义",
        plannedMinutes: 30,
      }, `2026-07-27T0${index}:00:00.000Z`);
      finishWorkSession(project, session.id, {
        actualMinutes: 25,
        outcome: `第 ${index} 轮会话把区域经理的门店数量、汇总频率和异常责任边界写入同一个任务成果。`,
        blocker: "",
        nextAction: index === 5 ? "进入真实用户访谈" : `继续第 ${index + 1} 轮范围校准`,
      }, `2026-07-27T0${index}:25:00.000Z`);
    }

    expect(project.workSessions).toHaveLength(5);
    expect(project.workSessions.every((session) => session.status === "completed")).toBe(true);
    expect(project.gates.topic.tasks[0].submission.artifact.match(/【工作会话/g)).toHaveLength(5);
    expect(buildWeeklyReviewDraft(project, 1).accomplished.split("\n")).toHaveLength(5);
  });
});
