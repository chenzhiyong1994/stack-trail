import type { AppState } from "./domain";

export function cloneState(state: AppState): AppState {
  return structuredClone(state);
}
