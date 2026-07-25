import {
  createInitialState,
  createProject,
  defaultProjectPlan,
  emptySubmission,
  gateOrder,
  type AppState,
  type GateId,
  type MainProject,
  type ProjectPlan,
  type Submission,
} from "./domain";

const STORAGE_KEY = "stack-trail:v4";
const V3_STORAGE_KEY = "stack-trail:v3";
const V2_STORAGE_KEY = "stack-trail:v2";
const V1_STORAGE_KEY = "stack-trail:v1";

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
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
          item.type === "coach"
            ? item.type
            : "task",
        label: asString(item.label),
        detail: asString(item.detail),
        gateId: gateOrder.includes(item.gateId as GateId) ? (item.gateId as GateId) : undefined,
        taskId: typeof item.taskId === "string" ? item.taskId : undefined,
        createdAt: asString(item.createdAt, new Date().toISOString()),
      }))
    : [];
  return project;
}

function migrateV2(raw: UnknownRecord): AppState {
  const state = createInitialState();
  state.profile = isRecord(raw.profile) ? (raw.profile as unknown as AppState["profile"]) : null;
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
  state.profile = isRecord(raw.profile) ? (raw.profile as unknown as AppState["profile"]) : null;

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
  if (value.schemaVersion === 4 && Array.isArray(value.warmup)) return migrateV2(value);
  if (value.schemaVersion === 3 && Array.isArray(value.warmup)) return migrateV2(value);
  if (value.schemaVersion === 2 && Array.isArray(value.warmup)) return migrateV2(value);
  if (value.schemaVersion === 1 && Array.isArray(value.warmup)) return migrateV1(value);
  throw new Error("不是有效的 Stack Trail v1、v2、v3 或 v4 备份");
}

export function loadState(): AppState {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ??
      localStorage.getItem(V3_STORAGE_KEY) ??
      localStorage.getItem(V2_STORAGE_KEY) ??
      localStorage.getItem(V1_STORAGE_KEY);
    if (!raw) return createInitialState();
    const migrated = migrateState(JSON.parse(raw));
    if (!localStorage.getItem(STORAGE_KEY)) saveState(migrated);
    return migrated;
  } catch {
    return createInitialState();
  }
}

export function saveState(state: AppState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function downloadBackup(state: AppState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `stack-trail-backup-${new Date().toISOString().slice(0, 10)}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export async function parseBackup(file: File): Promise<AppState> {
  return migrateState(JSON.parse(await file.text()));
}
