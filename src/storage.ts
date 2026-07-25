import {
  createInitialState,
  createProject,
  defaultProjectPlan,
  emptySubmission,
  gateOrder,
  type AppState,
  type GateId,
  type Submission,
} from "./domain";

const STORAGE_KEY = "stack-trail:v2";
const LEGACY_STORAGE_KEY = "stack-trail:v1";

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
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
  if (value.schemaVersion === 2 && Array.isArray(value.warmup)) return value as unknown as AppState;
  if (value.schemaVersion === 1 && Array.isArray(value.warmup)) return migrateV1(value);
  throw new Error("不是有效的 Stack Trail v1 或 v2 备份");
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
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
