import {
  abilityDimensions,
  createInitialState,
  createProject,
  defaultCommercializationSignals,
  defaultProjectPlan,
  emptySubmission,
  fullstackDomainIds,
  gateOrder,
  getLocalDateInputValue,
  getTaskCompletion,
  invalidateGateAndDownstream,
  type AppState,
  type DomainBaselineLevel,
  type FullstackDomainId,
  type GateId,
  type MainProject,
  type ProjectPlan,
  type Submission,
} from "./domain";
import { downloadTextFile } from "./download";

const STORAGE_KEY = "stack-trail:v11";
const TEMP_STORAGE_KEY = "stack-trail:v11:pending";
const RECOVERY_STORAGE_KEY = "stack-trail:recovery:v1";
const CORRUPT_STORAGE_KEY = "stack-trail:corrupt:last";
const V10_STORAGE_KEY = "stack-trail:v10";
const V9_STORAGE_KEY = "stack-trail:v9";
const V8_STORAGE_KEY = "stack-trail:v8";
const V7_STORAGE_KEY = "stack-trail:v7";
const V6_STORAGE_KEY = "stack-trail:v6";
const V5_STORAGE_KEY = "stack-trail:v5";
const V4_STORAGE_KEY = "stack-trail:v4";
const V3_STORAGE_KEY = "stack-trail:v3";
const V2_STORAGE_KEY = "stack-trail:v2";
const V1_STORAGE_KEY = "stack-trail:v1";

type UnknownRecord = Record<string, unknown>;

export interface StateSummary {
  projectTitle: string;
  taskDone: number;
  taskTotal: number;
  passedGates: number;
  evidenceCount: number;
  decisionCount: number;
  validationCount: number;
  iterationCount: number;
  outcomeMetricCount: number;
  published: boolean;
}

export interface RecoverySnapshot {
  id: string;
  label: string;
  kind: "manual" | "automatic" | "pre-restore";
  createdAt: string;
  schemaVersion: number;
  summary: StateSummary;
  data: string;
}

export interface LoadStateResult {
  state: AppState;
  source: "current" | "pending" | "legacy" | "recovery" | "empty" | "reset";
  notice: string;
  recoveryCount: number;
}

export interface BackupPreview {
  state: AppState;
  summary: StateSummary;
  warnings: string[];
  sourceSchemaVersion: number;
  fileName: string;
  sizeBytes: number;
}

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asDomainBaseline(value: unknown): DomainBaselineLevel {
  return Math.max(0, Math.min(3, Math.round(asNumber(value, 0)))) as DomainBaselineLevel;
}

function normalizeProfile(value: unknown): AppState["profile"] {
  if (!isRecord(value)) return null;
  const diagnosis = isRecord(value.diagnosis) ? value.diagnosis : {};
  const rawScores = isRecord(diagnosis.scores) ? diagnosis.scores : {};
  const scores = Object.fromEntries(
    abilityDimensions.map((ability) => [ability, Math.max(0, Math.min(4, Math.round(asNumber(rawScores[ability], 0))))]),
  ) as NonNullable<AppState["profile"]>["diagnosis"]["scores"];
  const rawBaselines = isRecord(diagnosis.domainBaselines) ? diagnosis.domainBaselines : null;
  const derived: Record<FullstackDomainId, DomainBaselineLevel> = {
    product: asDomainBaseline(Math.min(scores["问题发现"], scores["产品方案"])),
    design: asDomainBaseline(scores["体验设计"]),
    build: asDomainBaseline(scores["Demo 开发"]),
    quality: asDomainBaseline(Math.min(scores["Demo 开发"], scores["用户验证"])),
    operate: 0,
  };
  const domainBaselines = Object.fromEntries(
    fullstackDomainIds.map((domain) => [domain, rawBaselines ? asDomainBaseline(rawBaselines[domain]) : derived[domain]]),
  ) as Record<FullstackDomainId, DomainBaselineLevel>;
  const preferredAnchor = typeof diagnosis.anchorDomain === "string" &&
    fullstackDomainIds.includes(diagnosis.anchorDomain as FullstackDomainId)
    ? diagnosis.anchorDomain as FullstackDomainId
    : [...fullstackDomainIds].sort((a, b) => domainBaselines[b] - domainBaselines[a])[0];

  return {
    name: asString(value.name),
    responsibilityAccepted: value.responsibilityAccepted === true,
    diagnosis: {
      careerStage: asString(diagnosis.careerStage),
      goal: asString(diagnosis.goal),
      weeklyHours: asString(diagnosis.weeklyHours),
      scores,
      domainBaselines,
      anchorDomain: preferredAnchor,
      completedAt: asString(diagnosis.completedAt),
    },
  };
}

export function summarizeState(state: AppState): StateSummary {
  const completion = state.project ? getTaskCompletion(state.project) : { done: 0, total: 16 };
  return {
    projectTitle: state.project?.title ?? "尚未创建项目",
    taskDone: completion.done,
    taskTotal: completion.total,
    passedGates: state.project ? gateOrder.filter((id) => state.project!.gates[id].status === "pass").length : 0,
    evidenceCount: state.project?.evidence.length ?? 0,
    decisionCount: state.project?.decisions.length ?? 0,
    validationCount: state.project?.validationSessions.filter((session) => !session.excluded).length ?? 0,
    iterationCount: state.project?.iterationCycles.length ?? 0,
    outcomeMetricCount: state.project?.outcomeMetrics.length ?? 0,
    published: state.project?.published === true,
  };
}

function checkpointSignature(state: AppState): string {
  const summary = summarizeState(state);
  return JSON.stringify({
    profile: Boolean(state.profile),
    warmup: state.warmup.filter((day) => day.completed).length,
    weeklyMissions: state.project?.weeklyMissions.length ?? 0,
    workSessions: state.project?.workSessions.length ?? 0,
    activeSession: state.project?.workSessions.some((session) => session.status === "active") ?? false,
    launchExperiments: state.project?.launchExperiments.length ?? 0,
    runningExperiment: state.project?.launchExperiments.some((experiment) => experiment.status === "running") ?? false,
    defensePractices: state.project?.defensePractices.length ?? 0,
    ...summary,
  });
}

function readRecoverySnapshots(): RecoverySnapshot[] {
  try {
    const value = JSON.parse(localStorage.getItem(RECOVERY_STORAGE_KEY) ?? "[]");
    if (!Array.isArray(value)) return [];
    return value
      .filter(isRecord)
      .filter((item) => typeof item.id === "string" && typeof item.data === "string")
      .map((item) => ({
        id: asString(item.id),
        label: asString(item.label, "自动恢复点"),
        kind: (
          item.kind === "manual" || item.kind === "pre-restore"
            ? item.kind
            : asString(item.label).includes("手动")
              ? "manual"
              : asString(item.label).includes("恢复操作前")
                ? "pre-restore"
                : "automatic"
        ) as RecoverySnapshot["kind"],
        createdAt: asString(item.createdAt, new Date().toISOString()),
        schemaVersion: Math.max(1, Math.round(asNumber(item.schemaVersion, 10))),
        summary: isRecord(item.summary)
          ? {
              projectTitle: asString(item.summary.projectTitle, "未知项目"),
              taskDone: Math.max(0, asNumber(item.summary.taskDone)),
              taskTotal: Math.max(0, asNumber(item.summary.taskTotal, 16)),
              passedGates: Math.max(0, asNumber(item.summary.passedGates)),
              evidenceCount: Math.max(0, asNumber(item.summary.evidenceCount)),
              decisionCount: Math.max(0, asNumber(item.summary.decisionCount)),
              validationCount: Math.max(0, asNumber(item.summary.validationCount)),
              iterationCount: Math.max(0, asNumber(item.summary.iterationCount)),
              outcomeMetricCount: Math.max(0, asNumber(item.summary.outcomeMetricCount)),
              published: item.summary.published === true,
            }
          : summarizeState(migrateState(JSON.parse(asString(item.data)))),
        data: asString(item.data),
      }))
      .slice(0, 7);
  } catch {
    return [];
  }
}

function writeRecoverySnapshots(snapshots: RecoverySnapshot[]): void {
  const protectedSnapshots = snapshots.filter((snapshot) => snapshot.kind !== "automatic").slice(0, 2);
  const automaticSnapshots = snapshots.filter((snapshot) => snapshot.kind === "automatic").slice(0, 5);
  const retained = [...protectedSnapshots, ...automaticSnapshots]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  localStorage.setItem(RECOVERY_STORAGE_KEY, JSON.stringify(retained));
}

function snapshotFromSerialized(
  data: string,
  label: string,
  kind: RecoverySnapshot["kind"] = "automatic",
): RecoverySnapshot | null {
  try {
    const state = migrateState(JSON.parse(data));
    return {
      id: crypto.randomUUID(),
      label,
      kind,
      createdAt: new Date().toISOString(),
      schemaVersion: state.schemaVersion,
      summary: summarizeState(state),
      data: JSON.stringify(state),
    };
  } catch {
    return null;
  }
}

function keepRecoverySnapshot(snapshot: RecoverySnapshot): void {
  const snapshots = readRecoverySnapshots();
  const signature = checkpointSignature(migrateState(JSON.parse(snapshot.data)));
  const matchingProtected = snapshots.find((item) => {
    if (item.kind === "automatic" || snapshot.kind !== "automatic") return false;
    try {
      return checkpointSignature(migrateState(JSON.parse(item.data))) === signature;
    } catch {
      return false;
    }
  });
  if (matchingProtected) return;
  const deduplicated = snapshots.filter((item) => {
    try {
      return checkpointSignature(migrateState(JSON.parse(item.data))) !== signature;
    } catch {
      return false;
    }
  });
  writeRecoverySnapshots([snapshot, ...deduplicated]);
}

function normalizeSubmission(value: unknown): Submission {
  const raw = isRecord(value) ? value : {};
  return {
    ...emptySubmission(),
    artifact: asString(raw.artifact),
    rationale: asString(raw.rationale),
    aiContribution: asString(raw.aiContribution),
    evidence: asString(raw.evidence),
    reflection: asString(raw.reflection),
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : undefined,
    versions: Array.isArray(raw.versions) ? (raw.versions as Submission["versions"]) : [],
  };
}

function normalizeProject(value: unknown): MainProject | null {
  if (!isRecord(value)) return null;
  const rawPlan = isRecord(value.plan) ? value.plan : {};
  const fallbackPlan = defaultProjectPlan();
  const plan: ProjectPlan = {
    targetUser: asString(rawPlan.targetUser),
    targetOutcome: asString(rawPlan.targetOutcome),
    startDate: asString(rawPlan.startDate, fallbackPlan.startDate),
    durationWeeks: Math.max(1, Math.round(asNumber(rawPlan.durationWeeks, fallbackPlan.durationWeeks))),
    weeklyHours: Math.max(1, asNumber(rawPlan.weeklyHours, fallbackPlan.weeklyHours)),
    constraints: asString(rawPlan.constraints),
    nonGoals: asString(rawPlan.nonGoals),
    successSignal: asString(rawPlan.successSignal),
  };
  const project = createProject({
    title: asString(value.title, "迁移的个人项目"),
    summary: asString(value.summary),
    plan,
  });
  project.id = asString(value.id, project.id);
  project.createdAt = asString(value.createdAt, project.createdAt);
  project.updatedAt = asString(value.updatedAt, project.updatedAt);
  project.status = value.status === "paused" || value.status === "completed" ? value.status : "active";
  project.portfolioIntro = asString(value.portfolioIntro);
  const rawCaseStudy = isRecord(value.caseStudy) ? value.caseStudy : {};
  project.caseStudy = {
    role: asString(rawCaseStudy.role, project.caseStudy.role),
    personalContribution: asString(rawCaseStudy.personalContribution),
    verifiedOutcome: asString(rawCaseStudy.verifiedOutcome),
    limitations: asString(rawCaseStudy.limitations),
    next30Days: asString(rawCaseStudy.next30Days),
    commercializationPath: asString(rawCaseStudy.commercializationPath),
  };
  const rawCareerTarget = isRecord(value.careerTarget) ? value.careerTarget : {};
  project.careerTarget = {
    roleTitle: asString(rawCareerTarget.roleTitle, project.careerTarget.roleTitle),
    companyStage: asString(rawCareerTarget.companyStage),
    productDomain: asString(rawCareerTarget.productDomain),
    roleFocus: Array.isArray(rawCareerTarget.roleFocus)
      ? rawCareerTarget.roleFocus.filter((item): item is string => typeof item === "string").slice(0, 6)
      : project.careerTarget.roleFocus,
    jobDescription: asString(rawCareerTarget.jobDescription),
    proofPriority: asString(rawCareerTarget.proofPriority),
    updatedAt: asString(rawCareerTarget.updatedAt, project.createdAt),
  };
  project.defensePractices = Array.isArray(value.defensePractices)
    ? value.defensePractices.filter(isRecord).map((item) => ({
        id: asString(item.id, crypto.randomUUID()),
        promptId: asString(item.promptId),
        question: asString(item.question),
        answer: asString(item.answer),
        evidenceIds: Array.isArray(item.evidenceIds)
          ? item.evidenceIds.filter((id): id is string => typeof id === "string")
          : [],
        confidence:
          item.confidence === "supported" || item.confidence === "needs-proof"
            ? item.confidence
            : "draft",
        reflection: asString(item.reflection),
        createdAt: asString(item.createdAt, new Date().toISOString()),
        updatedAt: asString(item.updatedAt, asString(item.createdAt, new Date().toISOString())),
      }))
    : [];
  const rawValidationPlan = isRecord(value.validationPlan) ? value.validationPlan : {};
  project.validationPlan = {
    hypothesis: asString(rawValidationPlan.hypothesis),
    task: asString(rawValidationPlan.task),
    successCriteria: asString(rawValidationPlan.successCriteria),
    observe: asString(rawValidationPlan.observe),
    nonIntervention: asString(rawValidationPlan.nonIntervention),
  };
  project.validationSessions = Array.isArray(value.validationSessions)
    ? value.validationSessions.filter(isRecord).map((item) => ({
        id: asString(item.id, crypto.randomUUID()),
        participantAlias: asString(item.participantAlias, "匿名参与者"),
        segment: asString(item.segment),
        date: asString(item.date, getLocalDateInputValue()),
        outcome: item.outcome === "success" || item.outcome === "blocked" ? item.outcome : "partial",
        durationMinutes: Math.max(0, asNumber(item.durationMinutes)),
        observedBehavior: asString(item.observedBehavior),
        blocker: asString(item.blocker),
        quote: asString(item.quote),
        consentConfirmed: item.consentConfirmed === true,
        excluded: item.excluded === true,
        exclusionReason: asString(item.exclusionReason),
        evidenceId: asString(item.evidenceId),
        iterationCycleId: asString(item.iterationCycleId),
        phase: item.phase === "followup" ? "followup" : "baseline",
        createdAt: asString(item.createdAt, new Date().toISOString()),
        updatedAt: asString(item.updatedAt, asString(item.createdAt, new Date().toISOString())),
      }))
    : [];
  project.iterationCycles = Array.isArray(value.iterationCycles)
    ? value.iterationCycles.filter(isRecord).map((item) => ({
        id: asString(item.id, crypto.randomUUID()),
        title: asString(item.title, "迁移的迭代实验"),
        decisionId: asString(item.decisionId),
        baselineSessionIds: Array.isArray(item.baselineSessionIds)
          ? item.baselineSessionIds.filter((id): id is string => typeof id === "string")
          : [],
        followupSessionIds: Array.isArray(item.followupSessionIds)
          ? item.followupSessionIds.filter((id): id is string => typeof id === "string")
          : [],
        changeSummary: asString(item.changeSummary),
        targetDelta: Math.min(100, Math.max(1, Math.round(asNumber(item.targetDelta, 10)))),
        status: item.status === "concluded" ? "concluded" : "retesting",
        result:
          item.result === "improved" || item.result === "unchanged" || item.result === "regressed"
            ? item.result
            : "pending",
        reflection: asString(item.reflection),
        conclusionEvidenceId: asString(item.conclusionEvidenceId),
        createdAt: asString(item.createdAt, new Date().toISOString()),
        updatedAt: asString(item.updatedAt, asString(item.createdAt, new Date().toISOString())),
      }))
    : [];
  project.outcomeMetrics = Array.isArray(value.outcomeMetrics)
    ? value.outcomeMetrics.filter(isRecord).map((item) => {
        const measurements = Array.isArray(item.measurements)
          ? item.measurements.filter(isRecord).map((measurement) => ({
              id: asString(measurement.id, crypto.randomUUID()),
              kind: measurement.kind === "baseline" ? "baseline" as const : "checkpoint" as const,
              date: asString(measurement.date, getLocalDateInputValue()),
              value: asNumber(measurement.value),
              sampleSize: Math.max(1, Math.round(asNumber(measurement.sampleSize, 1))),
              source: asString(measurement.source, "迁移记录"),
              note: asString(measurement.note),
              evidenceId: asString(measurement.evidenceId),
              excluded: measurement.excluded === true,
              exclusionReason: asString(measurement.exclusionReason),
              createdAt: asString(measurement.createdAt, new Date().toISOString()),
            }))
          : [];
        const baseline = measurements.find((measurement) => measurement.kind === "baseline");
        return baseline
          ? {
              id: asString(item.id, crypto.randomUUID()),
              name: asString(item.name, "迁移的结果指标"),
              unit: asString(item.unit, "%"),
              direction: item.direction === "decrease" ? "decrease" as const : "increase" as const,
              targetValue: asNumber(item.targetValue),
              targetRationale: asString(item.targetRationale),
              observationWindow: asString(item.observationWindow),
              baselineMeasurementId: measurements.some((measurement) => measurement.id === item.baselineMeasurementId)
                ? asString(item.baselineMeasurementId)
                : baseline.id,
              measurements,
              createdAt: asString(item.createdAt, new Date().toISOString()),
              updatedAt: asString(item.updatedAt, asString(item.createdAt, new Date().toISOString())),
            }
          : null;
      }).filter((metric) => metric !== null)
    : [];
  project.published = value.published === true;

  const rawGates = isRecord(value.gates) ? value.gates : {};
  gateOrder.forEach((gateId) => {
    const rawGate = isRecord(rawGates[gateId]) ? rawGates[gateId] : {};
    const gate = project.gates[gateId];
    gate.activeTaskId = asString(rawGate.activeTaskId, gate.activeTaskId);
    gate.submission = normalizeSubmission(rawGate.submission);
    gate.results = Array.isArray(rawGate.results) ? (rawGate.results as typeof gate.results) : [];
    gate.checkHistory = Array.isArray(rawGate.checkHistory)
      ? rawGate.checkHistory.filter(isRecord).map((item) => ({
          id: asString(item.id, crypto.randomUUID()),
          status: item.status === "pass" || item.status === "revise" ? item.status : "pending",
          results: Array.isArray(item.results) ? (item.results as typeof gate.results) : [],
          linkedEvidenceIds: Array.isArray(item.linkedEvidenceIds)
            ? item.linkedEvidenceIds.filter((id): id is string => typeof id === "string")
            : [],
          completedTaskIds: Array.isArray(item.completedTaskIds)
            ? item.completedTaskIds.filter((id): id is string => typeof id === "string")
            : [],
          reflection: asString(item.reflection),
          createdAt: asString(item.createdAt, new Date().toISOString()),
        }))
      : [];
    gate.status = rawGate.status === "pass" || rawGate.status === "revise" ? rawGate.status : "pending";
    gate.passedAt = typeof rawGate.passedAt === "string" ? rawGate.passedAt : undefined;

    const rawTasks = Array.isArray(rawGate.tasks) ? rawGate.tasks : [];
    gate.tasks = gate.tasks.map((fallbackTask) => {
      const rawTask = rawTasks.find((item) => isRecord(item) && item.id === fallbackTask.id);
      if (!isRecord(rawTask)) return fallbackTask;
      return {
        ...fallbackTask,
        status:
          rawTask.status === "doing" || rawTask.status === "review" || rawTask.status === "done"
            ? rawTask.status
            : "todo",
        submission: normalizeSubmission(rawTask.submission),
        plannedDate: asString(rawTask.plannedDate, fallbackTask.plannedDate),
        plannedWeek: Math.max(1, Math.round(asNumber(rawTask.plannedWeek, fallbackTask.plannedWeek))),
        actualMinutes: Math.max(0, asNumber(rawTask.actualMinutes)),
        blocker: asString(rawTask.blocker),
        completionNote: asString(rawTask.completionNote),
        lastWorkedAt: typeof rawTask.lastWorkedAt === "string" ? rawTask.lastWorkedAt : undefined,
      };
    });
  });

  project.evidence = Array.isArray(value.evidence)
    ? value.evidence.filter(isRecord).map((item) => ({
        id: asString(item.id, crypto.randomUUID()),
        title: asString(item.title, "未命名证据"),
        type:
          item.type === "link" || item.type === "image" || item.type === "file" || item.type === "interview" || item.type === "test"
            ? item.type
            : "text",
        url: asString(item.url),
        note: asString(item.note),
        source: asString(item.source),
        linkedGateId: gateOrder.includes(item.linkedGateId as GateId) ? (item.linkedGateId as GateId) : "topic",
        linkedTaskId: asString(item.linkedTaskId),
        tags: Array.isArray(item.tags) ? item.tags.filter((tag): tag is string => typeof tag === "string") : [],
        stance: item.stance === "contradict" || item.stance === "neutral" ? item.stance : "support",
        strength: item.strength === "weak" || item.strength === "strong" ? item.strength : "medium",
        createdAt: asString(item.createdAt, new Date().toISOString()),
      }))
    : [];
  project.decisions = Array.isArray(value.decisions)
    ? value.decisions.filter(isRecord).map((item) => ({
        id: asString(item.id, crypto.randomUUID()),
        gateId: gateOrder.includes(item.gateId as GateId) ? (item.gateId as GateId) : "topic",
        taskId: asString(item.taskId),
        question: asString(item.question),
        options: asString(item.options),
        choice: asString(item.choice),
        rationale: asString(item.rationale),
        evidenceIds: Array.isArray(item.evidenceIds)
          ? item.evidenceIds.filter((id): id is string => typeof id === "string")
          : [],
        aiLogId: typeof item.aiLogId === "string" ? item.aiLogId : undefined,
        status: item.status === "draft" || item.status === "reversed" ? item.status : "active",
        outcome: asString(item.outcome),
        createdAt: asString(item.createdAt, new Date().toISOString()),
      }))
    : [];
  project.weeklyMissions = Array.isArray(value.weeklyMissions)
    ? value.weeklyMissions.filter(isRecord).map((item) => ({
        id: asString(item.id, crypto.randomUUID()),
        week: Math.max(1, Math.round(asNumber(item.week, 1))),
        outcome: asString(item.outcome),
        priorityTaskIds: Array.isArray(item.priorityTaskIds)
          ? item.priorityTaskIds.filter((id): id is string => typeof id === "string").slice(0, 3)
          : [],
        evidenceTarget: asString(item.evidenceTarget),
        risk: asString(item.risk),
        createdAt: asString(item.createdAt, new Date().toISOString()),
        updatedAt: asString(item.updatedAt, asString(item.createdAt, new Date().toISOString())),
      }))
    : [];
  project.workSessions = Array.isArray(value.workSessions)
    ? value.workSessions.filter(isRecord).map((item) => ({
        id: asString(item.id, crypto.randomUUID()),
        week: Math.max(1, Math.round(asNumber(item.week, 1))),
        gateId: gateOrder.includes(item.gateId as GateId) ? (item.gateId as GateId) : "topic",
        taskId: asString(item.taskId),
        goal: asString(item.goal),
        doneDefinition: asString(item.doneDefinition),
        plannedMinutes: Math.min(180, Math.max(15, Math.round(asNumber(item.plannedMinutes, 45)))),
        actualMinutes: Math.max(0, Math.round(asNumber(item.actualMinutes))),
        outcome: asString(item.outcome),
        blocker: asString(item.blocker),
        nextAction: asString(item.nextAction),
        status: item.status === "completed" || item.status === "abandoned" ? item.status : "active",
        evidenceIds: Array.isArray(item.evidenceIds)
          ? item.evidenceIds.filter((id): id is string => typeof id === "string")
          : [],
        decisionIds: Array.isArray(item.decisionIds)
          ? item.decisionIds.filter((id): id is string => typeof id === "string")
          : [],
        startedAt: asString(item.startedAt, new Date().toISOString()),
        endedAt: typeof item.endedAt === "string" ? item.endedAt : undefined,
      }))
    : [];
  const rawBusinessLoop = isRecord(value.businessLoop) ? value.businessLoop : {};
  project.businessLoop = {
    targetUser: asString(rawBusinessLoop.targetUser, project.businessLoop.targetUser),
    trigger: asString(rawBusinessLoop.trigger),
    coreAction: asString(rawBusinessLoop.coreAction),
    valueMoment: asString(rawBusinessLoop.valueMoment, project.businessLoop.valueMoment),
    repeatSignal: asString(rawBusinessLoop.repeatSignal, project.businessLoop.repeatSignal),
    biggestRisk: asString(rawBusinessLoop.biggestRisk, project.businessLoop.biggestRisk),
    updatedAt: asString(rawBusinessLoop.updatedAt, project.createdAt),
  };
  const rawLaunchPlan = isRecord(value.launchPlan) ? value.launchPlan : {};
  const rawLaunchWeeks = Array.isArray(rawLaunchPlan.weeks) ? rawLaunchPlan.weeks : [];
  project.launchPlan = {
    goal: asString(rawLaunchPlan.goal, project.launchPlan.goal),
    audienceSource: asString(rawLaunchPlan.audienceSource),
    channelRationale: asString(rawLaunchPlan.channelRationale),
    constraints: asString(rawLaunchPlan.constraints, project.launchPlan.constraints),
    weeks: project.launchPlan.weeks.map((fallbackWeek) => {
      const rawWeek = rawLaunchWeeks.find((item) => isRecord(item) && item.week === fallbackWeek.week);
      return isRecord(rawWeek)
        ? {
            week: fallbackWeek.week,
            objective: asString(rawWeek.objective),
            actions: asString(rawWeek.actions),
            successSignal: asString(rawWeek.successSignal),
          }
        : fallbackWeek;
    }),
    updatedAt: asString(rawLaunchPlan.updatedAt, project.createdAt),
  };
  project.launchExperiments = Array.isArray(value.launchExperiments)
    ? value.launchExperiments.filter(isRecord).map((item) => ({
        id: asString(item.id, crypto.randomUUID()),
        title: asString(item.title, "迁移的冷启动实验"),
        hypothesis: asString(item.hypothesis),
        audience: asString(item.audience),
        channel: asString(item.channel),
        action: asString(item.action),
        successCriterion: asString(item.successCriterion),
        plannedStart: asString(item.plannedStart, getLocalDateInputValue()),
        plannedEnd: asString(item.plannedEnd, asString(item.plannedStart, getLocalDateInputValue())),
        status: item.status === "running" || item.status === "concluded" ? item.status : "backlog",
        result:
          item.result === "continue" || item.result === "adjust" || item.result === "stop"
            ? item.result
            : "pending",
        exposureCount: Math.max(0, Math.round(asNumber(item.exposureCount))),
        responseCount: Math.max(0, Math.round(asNumber(item.responseCount))),
        activationCount: Math.max(0, Math.round(asNumber(item.activationCount))),
        repeatCount: Math.max(0, Math.round(asNumber(item.repeatCount))),
        observation: asString(item.observation),
        evidenceId: asString(item.evidenceId),
        decisionId: asString(item.decisionId),
        outcomeMetricId: asString(item.outcomeMetricId),
        outcomeMeasurementId: asString(item.outcomeMeasurementId),
        createdAt: asString(item.createdAt, new Date().toISOString()),
        updatedAt: asString(item.updatedAt, asString(item.createdAt, new Date().toISOString())),
      }))
    : [];
  const rawCommercializationGate = isRecord(value.commercializationGate) ? value.commercializationGate : {};
  const rawCommercialSignals = Array.isArray(rawCommercializationGate.signals)
    ? rawCommercializationGate.signals
    : [];
  project.commercializationGate = {
    signals: defaultCommercializationSignals().map((fallbackSignal) => {
      const rawSignal = rawCommercialSignals.find((item) => isRecord(item) && item.id === fallbackSignal.id);
      return isRecord(rawSignal)
        ? {
            id: fallbackSignal.id,
            status:
              rawSignal.status === "supported" || rawSignal.status === "insufficient"
                ? rawSignal.status
                : "untested",
            claim: asString(rawSignal.claim),
            evidenceIds: Array.isArray(rawSignal.evidenceIds)
              ? rawSignal.evidenceIds.filter((id): id is string => typeof id === "string")
              : [],
          }
        : fallbackSignal;
    }),
    nextTest: asString(rawCommercializationGate.nextTest),
    updatedAt: asString(rawCommercializationGate.updatedAt, project.createdAt),
  };
  project.weeklyReviews = Array.isArray(value.weeklyReviews)
    ? value.weeklyReviews.filter(isRecord).map((item) => ({
        id: asString(item.id, crypto.randomUUID()),
        week: Math.max(1, Math.round(asNumber(item.week, 1))),
        accomplished: asString(item.accomplished),
        blocker: asString(item.blocker),
        nextFocus: asString(item.nextFocus),
        taskIds: Array.isArray(item.taskIds) ? item.taskIds.filter((id): id is string => typeof id === "string") : [],
        evidenceIds: Array.isArray(item.evidenceIds)
          ? item.evidenceIds.filter((id): id is string => typeof id === "string")
          : [],
        decisionIds: Array.isArray(item.decisionIds)
          ? item.decisionIds.filter((id): id is string => typeof id === "string")
          : [],
        createdAt: asString(item.createdAt, new Date().toISOString()),
        updatedAt: asString(item.updatedAt, asString(item.createdAt, new Date().toISOString())),
      }))
    : [];
  project.activity = Array.isArray(value.activity)
    ? value.activity.filter(isRecord).map((item) => ({
        id: asString(item.id, crypto.randomUUID()),
        type:
          item.type === "evidence" ||
          item.type === "decision" ||
          item.type === "review" ||
          item.type === "gate" ||
          item.type === "coach" ||
          item.type === "iteration" ||
          item.type === "outcome" ||
          item.type === "session" ||
          item.type === "experiment" ||
          item.type === "career"
            ? item.type
            : "task",
        label: asString(item.label),
        detail: asString(item.detail),
        gateId: gateOrder.includes(item.gateId as GateId) ? (item.gateId as GateId) : undefined,
        taskId: typeof item.taskId === "string" ? item.taskId : undefined,
        createdAt: asString(item.createdAt, new Date().toISOString()),
      }))
    : [];

  let repairedFromGate: GateId | null = null;
  let portfolioReferencesChanged = false;
  const flagGateRepair = (gateId: GateId) => {
    if (repairedFromGate === null || gateOrder.indexOf(gateId) < gateOrder.indexOf(repairedFromGate)) {
      repairedFromGate = gateId;
    }
  };
  const rawOutcomeMetricCount = Array.isArray(value.outcomeMetrics)
    ? value.outcomeMetrics.filter(isRecord).length
    : 0;
  if (project.outcomeMetrics.length < rawOutcomeMetricCount) flagGateRepair("release");

  project.evidence.forEach((evidence) => {
    const gate = project.gates[evidence.linkedGateId];
    if (!gate.tasks.some((task) => task.id === evidence.linkedTaskId)) {
      evidence.linkedTaskId = gate.tasks[0].id;
      flagGateRepair(evidence.linkedGateId);
    }
  });
  const evidenceIds = new Set(project.evidence.map((evidence) => evidence.id));
  const pushRecoveredEvidence = (
    id: string,
    title: string,
    note: string,
    source: string,
    taskId: string,
    stance: "support" | "contradict" | "neutral",
    strength: "weak" | "strong",
    createdAt: string,
  ) => {
    if (evidenceIds.has(id)) return;
    project.evidence.push({
      id,
      title,
      type: "test",
      url: "",
      note,
      source,
      linkedGateId: "release",
      linkedTaskId: taskId,
      tags: ["迁移修复"],
      stance,
      strength,
      createdAt,
    });
    evidenceIds.add(id);
  };
  project.validationSessions.forEach((session) => {
    if (!session.evidenceId) session.evidenceId = crypto.randomUUID();
    pushRecoveredEvidence(
      session.evidenceId,
      `${session.phase === "followup" ? "迭代复测" : "可用性测试"} · ${session.participantAlias}`,
      `迁移恢复的行为记录：${session.observedBehavior}${session.blocker ? `\n主要阻碍：${session.blocker}` : ""}`,
      session.participantAlias,
      session.phase === "followup" ? "release-iterate" : "release-test",
      session.outcome === "success" ? "support" : session.outcome === "blocked" ? "contradict" : "neutral",
      session.excluded ? "weak" : "strong",
      session.createdAt,
    );
  });
  project.outcomeMetrics.forEach((metric) => {
    const baseline = metric.measurements.find((measurement) => measurement.id === metric.baselineMeasurementId)!;
    metric.measurements.forEach((measurement) => {
      if (!measurement.evidenceId) measurement.evidenceId = crypto.randomUUID();
      const directionSign = metric.direction === "increase" ? 1 : -1;
      const movement = (measurement.value - baseline.value) * directionSign;
      pushRecoveredEvidence(
        measurement.evidenceId,
        `${measurement.kind === "baseline" ? "结果基线" : "结果检查点"} · ${metric.name}`,
        `迁移恢复的测量：${measurement.value}${metric.unit}，样本量 ${measurement.sampleSize}。\n${measurement.note}`,
        measurement.source,
        "release-story",
        measurement.kind === "baseline" ? "neutral" : movement > 0 ? "support" : movement < 0 ? "contradict" : "neutral",
        measurement.excluded ? "weak" : "strong",
        measurement.createdAt,
      );
    });
  });
  project.iterationCycles.forEach((cycle) => {
    const baselineCount = cycle.baselineSessionIds.length;
    const followupCount = cycle.followupSessionIds.length;
    cycle.baselineSessionIds = cycle.baselineSessionIds.filter((id) =>
      project.validationSessions.some((session) => session.id === id && session.phase === "baseline"),
    );
    cycle.followupSessionIds = cycle.followupSessionIds.filter((id) =>
      project.validationSessions.some((session) => session.id === id),
    );
    cycle.followupSessionIds.forEach((id) => {
      const session = project.validationSessions.find((item) => item.id === id)!;
      session.phase = "followup";
      session.iterationCycleId = cycle.id;
    });
    if (
      cycle.baselineSessionIds.length !== baselineCount ||
      cycle.followupSessionIds.length !== followupCount
    ) {
      flagGateRepair("release");
    }
    let decision = project.decisions.find((item) => item.id === cycle.decisionId);
    if (!decision && cycle.decisionId) {
      const now = cycle.createdAt || new Date().toISOString();
      decision = {
        id: cycle.decisionId,
        gateId: "release",
        taskId: "release-iterate",
        question: `如何继续“${cycle.title}”这轮实质迭代？`,
        options: "补充证据后继续 / 调整改动 / 停止本轮",
        choice: "待判断",
        rationale: "原迭代轮次仍在，但关联决策记录缺失；请重新确认改动依据和验证条件。",
        evidenceIds: cycle.baselineSessionIds
          .map((id) => project.validationSessions.find((session) => session.id === id)?.evidenceId)
          .filter((id): id is string => Boolean(id)),
        status: "draft",
        outcome: "",
        createdAt: now,
      };
      project.decisions.push(decision);
      flagGateRepair("release");
    }
    if (
      cycle.status === "concluded" &&
      (cycle.baselineSessionIds.length < 3 ||
        cycle.followupSessionIds.length < 3 ||
        !evidenceIds.has(cycle.conclusionEvidenceId) ||
        !decision ||
        decision.status !== "active")
    ) {
      cycle.status = "retesting";
      cycle.result = "pending";
      cycle.reflection = "";
      cycle.conclusionEvidenceId = "";
      if (decision) decision.outcome = "";
      flagGateRepair("release");
    }
  });
  project.decisions.forEach((decision) => {
    const evidenceCount = decision.evidenceIds.length;
    decision.evidenceIds = decision.evidenceIds.filter((id) => evidenceIds.has(id));
    const gate = project.gates[decision.gateId];
    if (!gate.tasks.some((task) => task.id === decision.taskId)) {
      decision.taskId = gate.tasks[0].id;
      flagGateRepair(decision.gateId);
    }
    if (decision.evidenceIds.length !== evidenceCount) flagGateRepair(decision.gateId);
    if (decision.status === "active" && !decision.evidenceIds.length) {
      decision.status = "draft";
      decision.outcome = "";
      project.iterationCycles
        .filter((cycle) => cycle.decisionId === decision.id && cycle.status === "concluded")
        .forEach((cycle) => {
          cycle.status = "retesting";
          cycle.result = "pending";
          cycle.reflection = "";
          cycle.conclusionEvidenceId = "";
        });
      flagGateRepair(decision.gateId);
    }
  });
  const decisionIds = new Set(project.decisions.map((decision) => decision.id));
  const outcomeMetricIds = new Set(project.outcomeMetrics.map((metric) => metric.id));
  const taskIds = new Set(gateOrder.flatMap((gateId) => project.gates[gateId].tasks.map((task) => task.id)));
  project.weeklyMissions = project.weeklyMissions
    .map((mission) => ({
      ...mission,
      week: Math.min(project.plan.durationWeeks, mission.week),
      priorityTaskIds: [...new Set(mission.priorityTaskIds)].filter((id) => taskIds.has(id)).slice(0, 3),
    }))
    .filter((mission) => mission.outcome.trim() && mission.priorityTaskIds.length);
  let activeSessionSeen = false;
  project.workSessions.forEach((session) => {
    const gate = project.gates[session.gateId];
    if (!gate.tasks.some((task) => task.id === session.taskId)) {
      session.taskId = gate.tasks[0].id;
    }
    session.week = Math.min(project.plan.durationWeeks, session.week);
    session.evidenceIds = [...new Set(session.evidenceIds)].filter((id) => evidenceIds.has(id));
    session.decisionIds = [...new Set(session.decisionIds)].filter((id) => decisionIds.has(id));
    if (session.status === "active") {
      if (activeSessionSeen) {
        session.status = "abandoned";
        session.blocker = session.blocker || "迁移时发现多个同时进行的会话，已保留最新会话";
        session.endedAt = session.endedAt ?? session.startedAt;
      }
      activeSessionSeen = true;
    }
  });
  let runningExperimentSeen = false;
  project.launchExperiments.forEach((experiment) => {
    if (experiment.status === "running") {
      if (runningExperimentSeen) experiment.status = "backlog";
      runningExperimentSeen = true;
    }
    if (experiment.status === "concluded") {
      const decision = project.decisions.find((item) => item.id === experiment.decisionId);
      if (!evidenceIds.has(experiment.evidenceId) || !decision || decision.status !== "active") {
        experiment.status = "backlog";
        experiment.result = "pending";
        experiment.evidenceId = "";
        experiment.decisionId = "";
        experiment.outcomeMetricId = "";
        experiment.outcomeMeasurementId = "";
      }
    }
    if (
      experiment.outcomeMetricId &&
      (
        !outcomeMetricIds.has(experiment.outcomeMetricId) ||
        !project.outcomeMetrics
          .find((metric) => metric.id === experiment.outcomeMetricId)
          ?.measurements.some((measurement) => measurement.id === experiment.outcomeMeasurementId)
      )
    ) {
      experiment.outcomeMetricId = "";
      experiment.outcomeMeasurementId = "";
    }
  });
  project.commercializationGate.signals.forEach((signal) => {
    signal.evidenceIds = [...new Set(signal.evidenceIds)].filter((id) => evidenceIds.has(id));
    if (signal.status !== "untested" && (!signal.claim.trim() || !signal.evidenceIds.length)) {
      signal.status = "untested";
      signal.claim = "";
    } else if (
      signal.status === "supported" &&
      !signal.evidenceIds.some((id) => project.evidence.find((item) => item.id === id)?.strength === "strong")
    ) {
      signal.status = "insufficient";
    }
  });
  project.defensePractices.forEach((practice) => {
    practice.evidenceIds = [...new Set(practice.evidenceIds)].filter((id) => evidenceIds.has(id));
    if (practice.confidence === "supported" && !practice.evidenceIds.length) {
      practice.confidence = "needs-proof";
    }
  });
  project.weeklyReviews.forEach((review) => {
    const referenceCount = review.taskIds.length + review.evidenceIds.length + review.decisionIds.length;
    review.taskIds = review.taskIds.filter((id) => taskIds.has(id));
    review.evidenceIds = review.evidenceIds.filter((id) => evidenceIds.has(id));
    review.decisionIds = review.decisionIds.filter((id) => decisionIds.has(id));
    if (review.taskIds.length + review.evidenceIds.length + review.decisionIds.length !== referenceCount) {
      portfolioReferencesChanged = true;
    }
  });
  gateOrder.forEach((gateId) => {
    project.gates[gateId].checkHistory.forEach((check) => {
      const referenceCount = check.linkedEvidenceIds.length + check.completedTaskIds.length;
      check.linkedEvidenceIds = check.linkedEvidenceIds.filter((id) => evidenceIds.has(id));
      check.completedTaskIds = check.completedTaskIds.filter((id) => taskIds.has(id));
      if (check.linkedEvidenceIds.length + check.completedTaskIds.length !== referenceCount) {
        flagGateRepair(gateId);
      }
    });
  });
  if (repairedFromGate) invalidateGateAndDownstream(project, repairedFromGate);
  else if (portfolioReferencesChanged) project.published = false;
  return project;
}

function migrateV2(raw: UnknownRecord): AppState {
  const state = createInitialState();
  state.profile = normalizeProfile(raw.profile);
  const rawWarmup = Array.isArray(raw.warmup) ? raw.warmup : [];
  state.warmup = rawWarmup.length
    ? state.warmup.map((fallback, index) => {
        const item = isRecord(rawWarmup[index]) ? rawWarmup[index] : {};
        return {
          ...fallback,
          ...item,
          submission: normalizeSubmission(item.submission),
        };
      })
    : state.warmup;
  state.project = normalizeProject(raw.project);
  state.coachLogs = Array.isArray(raw.coachLogs)
    ? raw.coachLogs.filter(isRecord).map((item) => ({
        ...(item as unknown as AppState["coachLogs"][number]),
        adopted: item.adopted === true,
        feedbackNote: asString(item.feedbackNote),
        adoptedAt: typeof item.adoptedAt === "string" ? item.adoptedAt : undefined,
        decisionId: typeof item.decisionId === "string" ? item.decisionId : undefined,
      }))
    : [];
  state.tuningIssues = Array.isArray(raw.tuningIssues) ? (raw.tuningIssues as AppState["tuningIssues"]) : [];
  return state;
}

function migrateV1(raw: UnknownRecord): AppState {
  const state = createInitialState();
  state.profile = normalizeProfile(raw.profile);

  if (Array.isArray(raw.warmup)) {
    const legacyWarmup = raw.warmup;
    state.warmup = state.warmup.map((fallback, index) => {
      const legacy = isRecord(legacyWarmup[index]) ? legacyWarmup[index] : {};
      return {
        ...fallback,
        title: asString(legacy.title, fallback.title),
        objective: asString(legacy.objective, fallback.objective),
        deliverables: Array.isArray(legacy.deliverables)
          ? legacy.deliverables.filter((item): item is string => typeof item === "string")
          : fallback.deliverables,
        submission: normalizeSubmission(legacy.submission),
        completed: legacy.completed === true,
      };
    });
  }

  state.coachLogs = Array.isArray(raw.coachLogs)
    ? (raw.coachLogs as AppState["coachLogs"]).map((log) => ({ ...log, adopted: false }))
    : [];
  state.tuningIssues = Array.isArray(raw.tuningIssues) ? (raw.tuningIssues as AppState["tuningIssues"]) : [];

  if (isRecord(raw.project)) {
    const legacyProject = raw.project;
    const project = createProject({
      title: asString(legacyProject.title, "迁移的个人项目"),
      summary: asString(legacyProject.summary),
      plan: defaultProjectPlan(),
    });
    project.createdAt = asString(legacyProject.createdAt, project.createdAt);
    project.portfolioIntro = asString(legacyProject.portfolioIntro);
    project.published = legacyProject.published === true;

    const legacyGates = isRecord(legacyProject.gates) ? legacyProject.gates : {};
    gateOrder.forEach((gateId: GateId) => {
      const legacyGate = isRecord(legacyGates[gateId]) ? legacyGates[gateId] : {};
      const gate = project.gates[gateId];
      gate.submission = normalizeSubmission(legacyGate.submission);
      gate.results = Array.isArray(legacyGate.results) ? (legacyGate.results as typeof gate.results) : [];
      gate.status = legacyGate.status === "pass" || legacyGate.status === "revise" ? legacyGate.status : "pending";
      gate.passedAt = typeof legacyGate.passedAt === "string" ? legacyGate.passedAt : undefined;

      if (gate.status === "pass") {
        gate.tasks = gate.tasks.map((task) => ({ ...task, status: "done" }));
        gate.activeTaskId = gate.tasks[gate.tasks.length - 1].id;
      }
    });

    const firstOpenGate = gateOrder.find((gateId) => project.gates[gateId].status !== "pass");
    if (firstOpenGate) {
      const firstTask = project.gates[firstOpenGate].tasks[0];
      firstTask.status = "doing";
      project.gates[firstOpenGate].activeTaskId = firstTask.id;
    } else {
      project.status = "completed";
    }
    state.project = project;
  }

  return state;
}

export function migrateState(value: unknown): AppState {
  if (!isRecord(value)) throw new Error("备份内容不是有效对象");
  if (value.schemaVersion === 11 && Array.isArray(value.warmup)) return migrateV2(value);
  if (value.schemaVersion === 10 && Array.isArray(value.warmup)) return migrateV2(value);
  if (value.schemaVersion === 9 && Array.isArray(value.warmup)) return migrateV2(value);
  if (value.schemaVersion === 8 && Array.isArray(value.warmup)) return migrateV2(value);
  if (value.schemaVersion === 7 && Array.isArray(value.warmup)) return migrateV2(value);
  if (value.schemaVersion === 6 && Array.isArray(value.warmup)) return migrateV2(value);
  if (value.schemaVersion === 5 && Array.isArray(value.warmup)) return migrateV2(value);
  if (value.schemaVersion === 4 && Array.isArray(value.warmup)) return migrateV2(value);
  if (value.schemaVersion === 3 && Array.isArray(value.warmup)) return migrateV2(value);
  if (value.schemaVersion === 2 && Array.isArray(value.warmup)) return migrateV2(value);
  if (value.schemaVersion === 1 && Array.isArray(value.warmup)) return migrateV1(value);
  throw new Error("不是有效的 Stack Trail v1–v11 备份");
}

function tryMigrateSerialized(data: string | null): AppState | null {
  if (!data) return null;
  try {
    return migrateState(JSON.parse(data));
  } catch {
    return null;
  }
}

function describeReferenceRepairs(raw: unknown, state: AppState): string[] {
  const rawProject = isRecord(raw) && isRecord(raw.project) ? raw.project : null;
  if (!rawProject || !state.project) return [];
  const warnings: string[] = [];
  const rawEvidenceIds = new Set(
    Array.isArray(rawProject.evidence)
      ? rawProject.evidence
          .filter(isRecord)
          .map((evidence) => asString(evidence.id))
          .filter(Boolean)
      : [],
  );
  const recoveredEvidenceIds = new Set([
    ...state.project.validationSessions.map((session) => session.evidenceId),
    ...state.project.outcomeMetrics.flatMap((metric) =>
      metric.measurements.map((measurement) => measurement.evidenceId),
    ),
  ].filter((id) => id && !rawEvidenceIds.has(id)));
  if (recoveredEvidenceIds.size) {
    warnings.push(`已从测试或测量记录恢复 ${recoveredEvidenceIds.size} 条缺失证据`);
  }
  const rawConcludedCycles = Array.isArray(rawProject.iterationCycles)
    ? rawProject.iterationCycles.filter((cycle) => isRecord(cycle) && cycle.status === "concluded").length
    : 0;
  const concludedCycles = state.project.iterationCycles.filter((cycle) => cycle.status === "concluded").length;
  if (concludedCycles < rawConcludedCycles) {
    warnings.push(`${rawConcludedCycles - concludedCycles} 个复测结论引用不完整，已回到复测中`);
  }
  const rawMetricCount = Array.isArray(rawProject.outcomeMetrics) ? rawProject.outcomeMetrics.length : 0;
  if (state.project.outcomeMetrics.length < rawMetricCount) {
    warnings.push(`${rawMetricCount - state.project.outcomeMetrics.length} 个缺少基线的结果指标未导入`);
  }
  const rawGates = isRecord(rawProject.gates) ? rawProject.gates : {};
  const rawPassedGates = gateOrder.filter((gateId) =>
    isRecord(rawGates[gateId]) && rawGates[gateId].status === "pass",
  ).length;
  const passedGates = gateOrder.filter((gateId) => state.project!.gates[gateId].status === "pass").length;
  if (passedGates < rawPassedGates) {
    warnings.push(`${rawPassedGates - passedGates} 个原通过关卡因引用修复已回到复查`);
  }
  if (rawProject.published === true && !state.project.published) {
    warnings.push("原案例就绪标记已撤回，需完成受影响关卡复查");
  }
  return warnings;
}

export function listRecoverySnapshots(): RecoverySnapshot[] {
  return readRecoverySnapshots().map((snapshot) => ({ ...snapshot, data: "" }));
}

export function createRecoverySnapshot(
  state: AppState,
  label = "手动安全点",
  kind: RecoverySnapshot["kind"] = "manual",
): RecoverySnapshot {
  const snapshot = snapshotFromSerialized(JSON.stringify(state), label, kind);
  if (!snapshot) throw new Error("当前数据无法创建恢复点");
  keepRecoverySnapshot(snapshot);
  return { ...snapshot, data: "" };
}

export function restoreRecoverySnapshot(id: string): AppState {
  const snapshot = readRecoverySnapshots().find((item) => item.id === id);
  if (!snapshot) throw new Error("恢复点不存在或已失效");
  const restored = migrateState(JSON.parse(snapshot.data));
  const current = tryMigrateSerialized(localStorage.getItem(STORAGE_KEY));
  if (current) createRecoverySnapshot(current, "恢复操作前", "pre-restore");
  try {
    saveState(restored, { skipRecovery: true });
  } catch (reason) {
    try {
      localStorage.removeItem(TEMP_STORAGE_KEY);
    } catch {
      // 浏览器完全拒绝存储访问时仍保留原始异常，让界面提示用户导出。
    }
    throw reason;
  }
  return restored;
}

export function loadStateWithReport(): LoadStateResult {
  const snapshots = readRecoverySnapshots();
  let currentRaw: string | null;
  try {
    currentRaw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return {
      state: createInitialState(),
      source: "empty",
      notice: "浏览器阻止读取本地数据；应用仍可使用，但请在完成操作后立即导出备份。",
      recoveryCount: snapshots.length,
    };
  }
  const current = tryMigrateSerialized(currentRaw);
  if (current) {
    const repairWarnings = describeReferenceRepairs(JSON.parse(currentRaw!), current);
    return {
      state: current,
      source: "current",
      notice: repairWarnings.length ? `已自动修复本地数据：${repairWarnings.join("；")}。` : "",
      recoveryCount: snapshots.length,
    };
  }
  if (currentRaw) {
    try {
      localStorage.setItem(CORRUPT_STORAGE_KEY, currentRaw);
    } catch {
      // 即使浏览器容量不足，也继续尝试 pending、旧版和恢复点。
    }
  }

  let pendingRaw: string | null = null;
  try {
    pendingRaw = localStorage.getItem(TEMP_STORAGE_KEY);
  } catch {
    // 主数据已经不可用时，继续尝试旧版和恢复点。
  }
  const pending = tryMigrateSerialized(pendingRaw);
  if (pending) {
    let promoted = true;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(pending));
      localStorage.removeItem(TEMP_STORAGE_KEY);
    } catch {
      promoted = false;
    }
    return {
      state: pending,
      source: "pending",
      notice: promoted
        ? "检测到上次保存未完成，已恢复最近一次完整写入。"
        : "已在内存中恢复上次完整写入，但浏览器仍拒绝持久保存；请立即导出备份。",
      recoveryCount: snapshots.length,
    };
  }

  const legacyKeys = [V10_STORAGE_KEY, V9_STORAGE_KEY, V8_STORAGE_KEY, V7_STORAGE_KEY, V6_STORAGE_KEY, V5_STORAGE_KEY, V4_STORAGE_KEY, V3_STORAGE_KEY, V2_STORAGE_KEY, V1_STORAGE_KEY];
  for (const key of legacyKeys) {
    let legacyRaw: string | null = null;
    try {
      legacyRaw = localStorage.getItem(key);
    } catch {
      // 某个键读取失败不阻断其他恢复来源。
    }
    const legacy = tryMigrateSerialized(legacyRaw);
    if (legacy) {
      let persisted = true;
      try {
        saveState(legacy, { skipRecovery: true });
      } catch {
        persisted = false;
      }
      return {
        state: legacy,
        source: "legacy",
        notice: persisted
          ? "旧版本数据已安全迁移到当前格式。"
          : "旧版本数据已在内存中迁移，但浏览器拒绝持久保存；请立即导出备份。",
        recoveryCount: snapshots.length,
      };
    }
  }

  for (const snapshot of snapshots) {
    const recovered = tryMigrateSerialized(snapshot.data);
    if (recovered) {
      let persisted = true;
      try {
        saveState(recovered, { skipRecovery: true });
      } catch {
        persisted = false;
      }
      return {
        state: recovered,
        source: "recovery",
        notice: persisted
          ? `当前数据无法读取，已自动恢复“${snapshot.label}”。`
          : `已在内存中恢复“${snapshot.label}”，但浏览器拒绝持久保存；请立即导出备份。`,
        recoveryCount: snapshots.length,
      };
    }
  }

  let hasPendingData = false;
  try {
    hasPendingData = Boolean(localStorage.getItem(TEMP_STORAGE_KEY));
  } catch {
    // 已经没有可用恢复来源，按当前已知状态给出隔离提示。
  }
  const hasBrokenData = Boolean(currentRaw || hasPendingData);
  return {
    state: createInitialState(),
    source: hasBrokenData ? "reset" : "empty",
    notice: hasBrokenData ? "本地数据无法读取且没有可用恢复点，已进入空白状态；损坏内容已隔离保留。" : "",
    recoveryCount: snapshots.length,
  };
}

export function loadState(): AppState {
  return loadStateWithReport().state;
}

export function saveState(state: AppState, options: { skipRecovery?: boolean } = {}): void {
  const serialized = JSON.stringify(state);
  const previousRaw = localStorage.getItem(STORAGE_KEY);
  const previous = tryMigrateSerialized(previousRaw);
  if (!options.skipRecovery && previous && checkpointSignature(previous) !== checkpointSignature(state)) {
    const snapshot = snapshotFromSerialized(previousRaw!, "自动里程碑");
    if (snapshot) {
      try {
        keepRecoverySnapshot(snapshot);
      } catch {
        // 恢复点写入失败不应阻止主数据继续保存。
      }
    }
  }
  localStorage.setItem(TEMP_STORAGE_KEY, serialized);
  localStorage.setItem(STORAGE_KEY, serialized);
  localStorage.removeItem(TEMP_STORAGE_KEY);
}

export function downloadBackup(state: AppState): void {
  downloadTextFile(
    JSON.stringify(state, null, 2),
    `stack-trail-backup-${new Date().toISOString().slice(0, 10)}.json`,
    "application/json;charset=utf-8",
  );
}

export function downloadEmergencyBackup(): void {
  const raw = localStorage.getItem(STORAGE_KEY)
    ?? localStorage.getItem(TEMP_STORAGE_KEY)
    ?? localStorage.getItem(CORRUPT_STORAGE_KEY)
    ?? "{}";
  downloadTextFile(
    raw,
    `stack-trail-emergency-${new Date().toISOString().slice(0, 10)}.json`,
    "application/json;charset=utf-8",
  );
}

export async function parseBackup(file: File): Promise<AppState> {
  return (await previewBackup(file)).state;
}

export async function previewBackup(file: File): Promise<BackupPreview> {
  if (file.size > 5 * 1024 * 1024) throw new Error("备份文件超过 5 MB，请确认选择的是 Stack Trail JSON 备份");
  let raw: unknown;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    throw new Error("文件不是有效 JSON，未修改当前数据");
  }
  const sourceSchemaVersion = isRecord(raw) ? Math.round(asNumber(raw.schemaVersion, 0)) : 0;
  const state = migrateState(raw);
  const warnings: string[] = [];
  if (sourceSchemaVersion < state.schemaVersion) warnings.push(`将从 schema v${sourceSchemaVersion || "未知"} 迁移到 v${state.schemaVersion}`);
  if (!state.profile) warnings.push("备份尚未完成能力诊断");
  if (!state.project) warnings.push("备份中没有个人主项目");
  if (state.project && state.project.status === "completed" && gateOrder.some((id) => state.project!.gates[id].status !== "pass")) {
    warnings.push("项目完成状态与关卡状态不一致，导入后会保留材料并要求复查");
    state.project.status = "active";
    state.project.published = false;
  }
  warnings.push(...describeReferenceRepairs(raw, state));
  return {
    state,
    summary: summarizeState(state),
    warnings,
    sourceSchemaVersion,
    fileName: file.name,
    sizeBytes: file.size,
  };
}
