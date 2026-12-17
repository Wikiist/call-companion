import { useSyncExternalStore } from "react";
import { stageSignals as defaults } from "./seed";

/**
 * The phrases the app listens for to place a company at a stage. They start from
 * catalog/stage-signals.json and the consultant can tune them on the Stages page as they learn
 * what clients really say. Kept in this browser; Viktor can later store them per workspace.
 */
type Signals = { stageId: number; phrases: string[] }[];
const KEY = "cc-stage-signals";
const listeners = new Set<() => void>();
function load(): Signals {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (Array.isArray(saved)) return saved;
  } catch {
    // Fall back to the defaults.
  }
  return defaults;
}
let current = load();
let version = 0;
function save(next: Signals | null) {
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {
    // Private mode: changes last until reload.
  }
  current = next ?? defaults;
  version++;
  for (const l of listeners) l();
}
export const getStageSignals = () => current;
/** Changes whenever the signals change, so engines built on the old ones are rebuilt. */
export const stageSignalsVersion = () => version;
export function useStageSignals(): Signals {
  return useSyncExternalStore(
    l => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}
export function setStagePhrases(stageId: number, phrases: string[]) {
  save(current.map(s => (s.stageId === stageId ? { ...s, phrases } : s)));
}
export const resetStageSignals = () => save(null);
export const isCustomised = () => current !== defaults;
