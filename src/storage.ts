import { createInitialState, type AppState } from "./domain";

const STORAGE_KEY = "stack-trail:v1";

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as AppState;
    return parsed.schemaVersion === 1 ? parsed : createInitialState();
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
  const parsed = JSON.parse(await file.text()) as AppState;
  if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.warmup)) {
    throw new Error("不是有效的 Stack Trail v1 备份");
  }
  return parsed;
}
