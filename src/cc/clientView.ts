import { useSyncExternalStore } from "react";

/**
 * Client view: the screen the consultant shares on the call. It hides what is internal to the
 * consultant: other clients, the library, the stages, the People map, stage guesses and stances.
 * Kept in this browser only; switch it off the moment the screen share ends.
 */
const KEY = "cc-client-view";
const listeners = new Set<() => void>();
const read = () => {
  try {
    return localStorage.getItem(KEY) === "on";
  } catch {
    return false;
  }
};
export function setClientView(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // Private mode: the switch still works until reload.
  }
  current = on;
  for (const l of listeners) l();
}
let current = read();
export function useClientView(): boolean {
  return useSyncExternalStore(
    l => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}
/** Screens a client never sees, by path. */
export const internalOnly = (path: string) =>
  path.startsWith("/library") ||
  path === "/clients" ||
  path === "/stages" ||
  path.endsWith("/people");
