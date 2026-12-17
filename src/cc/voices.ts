import {
  createContext,
  createElement,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { Session } from "./liveStore";
import { useWorkspace } from "./store";

/**
 * Voices for the demo call replay. A pre-made track (public/audio/demo-call.mp3, built by
 * scripts/demo-voices.ts) plays in step with the replay clock. Without the files the feature
 * stays hidden. Voices play at 1x and 2x; faster speeds are silent.
 *
 * The track lives above the screens (VoicesProvider in the Shell), so a running replay keeps
 * talking while the consultant moves between Live call, Work board, People map and the rest.
 */
type Timing = { id: string; start: number; end: number };

const base = import.meta.env.BASE_URL ?? "/";
const PREF = "cc-voices";

function useVoiceTrack(session: Session | undefined) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [timings, setTimings] = useState<Timing[] | null>(null);
  const [on, setOn] = useState(() => localStorage.getItem(PREF) !== "off");

  useEffect(() => {
    let alive = true;
    fetch(`${base}audio/demo-call.json`)
      .then(r => (r.ok ? r.json() : null))
      .then((data: { lines?: Timing[] } | null) => {
        if (!alive || !Array.isArray(data?.lines)) return;
        const a = new Audio(`${base}audio/demo-call.mp3`);
        a.preload = "auto";
        audio.current = a;
        setTimings(data.lines);
      })
      .catch(() => {});
    return () => {
      alive = false;
      audio.current?.pause();
      audio.current = null;
    };
  }, []);

  const available = !!timings;
  const replay = session?.source === "replay";
  const slowEnough = (session?.speed ?? 1) <= 2;
  const playing =
    available && on && replay && session?.state === "running" && slowEnough;

  // Runs on every render: the replay clock moves each tick, so this keeps the track in step.
  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    if (!playing || !session) {
      if (!a.paused) a.pause();
      return;
    }
    if (a.playbackRate !== session.speed) a.playbackRate = session.speed;
    if (Math.abs(a.currentTime - session.callTimeSec) > 0.6)
      a.currentTime = session.callTimeSec;
    if (a.paused) void a.play().catch(() => {});
  });

  const speaking =
    playing && session
      ? (timings?.find(
          t => session.callTimeSec >= t.start && session.callTimeSec < t.end,
        )?.id ?? null)
      : null;

  const setPreference = (next: boolean) => {
    setOn(next);
    localStorage.setItem(PREF, next ? "on" : "off");
  };

  return {
    sessionId: session?.id ?? null,
    /** The track exists. */
    available,
    /** The consultant wants voices. */
    on,
    /** Voices are on but the speed is too fast to hear them. */
    tooFast:
      available && on && replay && session?.state !== "stopped" && !slowEnough,
    /** The line being spoken right now. */
    speaking,
    setPreference,
  };
}

const VoicesContext = createContext<ReturnType<typeof useVoiceTrack> | null>(
  null,
);

/** One voice track for the whole app, following whichever demo replay is running. */
export function VoicesProvider({ children }: { children: ReactNode }) {
  const { live } = useWorkspace();
  const running = live.sessions.find(
    s => s.source === "replay" && s.state === "running",
  );
  const track = useVoiceTrack(running);
  return createElement(VoicesContext.Provider, { value: track }, children);
}

/** Voice controls and the speaking line, for the call shown on screen. */
export function useCallVoices(session: Session | undefined, past: boolean) {
  const track = useContext(VoicesContext);
  const replay = !past && session?.source === "replay";
  const slowEnough = (session?.speed ?? 1) <= 2;
  return {
    available: !!track?.available,
    on: !!track?.on,
    tooFast:
      !!track?.available &&
      !!track.on &&
      replay &&
      session?.state !== "stopped" &&
      !slowEnough,
    speaking:
      !past && track?.sessionId === session?.id
        ? (track?.speaking ?? null)
        : null,
    setPreference: (next: boolean) => track?.setPreference(next),
  };
}
