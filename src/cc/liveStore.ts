import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { createEngine } from "../engine/engine";
import type {
  EditablePersonField,
  EngineInput,
  MatchingEngine,
  PersonDraft,
  SuggestionStatus,
  TranscriptMatch,
} from "../engine/types";
import {
  browserCaptions,
  type CaptionController,
  type CaptionSource,
} from "./captions";
import { type Client, demoCall, stages, useCases, vocab } from "./seed";
import { getStageSignals, stageSignalsVersion } from "./stageSignalStore";
import type { TranscriptEntry } from "./transcriptSources";

export type Session = {
  id: string;
  clientId: string;
  source: "replay" | "mic";
  demoCallId: string | null;
  state: "running" | "paused" | "stopped";
  callTimeSec: number;
  nextLineIndex: number;
  speed: 1 | 2 | 4;
  stageHint: {
    stageId: number;
    lineId: string;
    quote: string;
    resolved: boolean;
  } | null;
  startedAt: string;
  updatedAt: string;
};
export type LiveLine = {
  id: string;
  sessionId: string;
  speakerId: string | null;
  speakerLabel: string;
  t: number;
  text: string;
  matches: TranscriptMatch[];
};
export type LiveSuggestion = {
  id: string;
  clientId: string;
  sessionId: string | null;
  useCaseId: string;
  status: SuggestionStatus;
  score: number;
  pinnedAt: string | null;
  firstSeenAt: number | null;
  evidence: { lineId: string; quote: string; ref: string }[];
  ownerPersonId: string | null;
  boardOrder: number | null;
  draftEdits: {
    viktorPrompt?: string;
    skillOutline?: string;
    slackIntro?: string;
  };
};
/** People carry the fields the consultant edited, so a cleared field stays cleared on the next call. */
export type LivePerson = PersonDraft & { editedFields?: EditablePersonField[] };
export type LiveData = {
  sessions: Session[];
  lines: LiveLine[];
  people: LivePerson[];
};
export const emptyLive = (): LiveData => ({
  sessions: [],
  lines: [],
  people: [],
});
export type SaveLive = {
  session: Session;
  lines: LiveLine[];
  people: LivePerson[];
  suggestions: LiveSuggestion[];
};

export const boardStatuses: readonly SuggestionStatus[] = [
  "proposed",
  "agreed",
  "started",
];
const activeStatuses: readonly SuggestionStatus[] = [
  "pinned",
  ...boardStatuses,
];
export const isOnBoard = (s: Pick<LiveSuggestion, "status">) =>
  boardStatuses.includes(s.status);
/** Pinned on the Live call panel. A card on the board stays pinned until the consultant unpins it there. */
export const isPanelPinned = (s: Pick<LiveSuggestion, "status" | "pinnedAt">) =>
  s.status === "pinned" || (isOnBoard(s) && s.pinnedAt !== null);
const isConsultantSpeaker = (id: string | null) =>
  demoCall.speakers.find(s => s.id === id)?.isConsultant ?? false;
const clientKey = (c: Client) =>
  JSON.stringify([c.name, c.tools, c.pains, c.stageId, stageSignalsVersion()]);
const personKey = (clientId: string, id: string) => `${clientId}:${id}`;
const editable: EditablePersonField[] = ["gains", "concerns", "nextMove"];

export function useLiveStore(
  clients: Client[],
  suggestions: LiveSuggestion[],
  setSuggestions: (s: LiveSuggestion[]) => void,
  persist: (data: SaveLive) => void,
  captions: CaptionSource = browserCaptions,
) {
  const [data, setData] = useState<LiveData>(emptyLive);
  const [interim, setInterim] = useState("");
  const [micSessionId, setMicSessionId] = useState<string | null>(null);
  const current = useRef(data);
  const engines = useRef(
    new Map<string, { engine: MatchingEngine; key: string }>(),
  );
  const edited = useRef(new Map<string, Set<EditablePersonField>>());
  const mic = useRef<{
    clientId: string;
    sessionId: string | null;
    controller: CaptionController;
  } | null>(null);
  const refs = useRef({ clients, suggestions, persist, setSuggestions });
  refs.current = { clients, suggestions, persist, setSuggestions };
  const timing = useRef<{ lineId: string; ms: number }[]>([]);
  const publish = (next: LiveData) => {
    current.current = next;
    setData(next);
  };
  /** The latest copy of a session: UI handlers may hold one that is a tick old. */
  const fresh = (s: Session) =>
    current.current.sessions.find(x => x.id === s.id) ?? s;
  const withEdits = (p: PersonDraft): LivePerson => ({
    ...p,
    editedFields: [...(edited.current.get(personKey(p.clientId, p.id)) ?? [])],
  });

  function engine(session: Session) {
    const client = refs.current.clients.find(c => c.id === session.clientId);
    if (!client) throw new Error(`Unknown client: ${session.clientId}`);
    const key = clientKey(client),
      cached = engines.current.get(session.id);
    let e = cached?.key === key ? cached.engine : undefined;
    if (!e) {
      // Built again when the client's stage, tools or pains change, so scores follow the profile.
      const people = current.current.people.filter(
        p => p.clientId === client.id,
      );
      e = createEngine({
        client,
        stages,
        useCases,
        vocab,
        stageSignals: getStageSignals(),
        speakers: demoCall.speakers,
        sessionId: session.id,
        existingPeople: people,
        editedPersonFields: Object.fromEntries(
          people.map(p => [
            p.id,
            [...(edited.current.get(personKey(p.clientId, p.id)) ?? [])],
          ]),
        ),
      } as unknown as EngineInput);
      for (const line of current.current.lines.filter(
        l => l.sessionId === session.id,
      )) {
        e.addLine({
          ...line,
          isConsultant: isConsultantSpeaker(line.speakerId),
        });
      }
      engines.current.set(session.id, { engine: e, key });
    }
    for (const s of refs.current.suggestions.filter(
      s =>
        s.clientId === session.clientId &&
        (s.sessionId === session.id ||
          (s.status !== "new" && s.status !== "dismissed")),
    )) {
      e.setSuggestion({
        useCaseId: s.useCaseId,
        status: s.status,
        pinnedAt: s.pinnedAt,
        panelPinned: isOnBoard(s) ? s.pinnedAt !== null : undefined,
      });
    }
    return e;
  }
  function sync(session: Session, save = true) {
    const e = engine(session),
      hint = e.stageHint();
    const resolved =
      !!hint &&
      session.stageHint?.lineId === hint.lineId &&
      session.stageHint.resolved;
    session = {
      ...session,
      updatedAt: new Date().toISOString(),
      stageHint: hint
        ? {
            stageId: hint.stageId,
            lineId: hint.lineId,
            quote: hint.quote,
            resolved: hint.resolved || resolved,
          }
        : null,
    };
    const existing = refs.current.suggestions;
    const nextSuggestions = [...existing];
    for (const r of e.ranking()) {
      const old = existing.find(
        s =>
          s.clientId === session.clientId &&
          s.useCaseId === r.useCaseId &&
          (s.sessionId === session.id || activeStatuses.includes(s.status)),
      );
      const item: LiveSuggestion = {
        id: old?.id ?? crypto.randomUUID(),
        clientId: session.clientId,
        sessionId: session.id,
        useCaseId: r.useCaseId,
        score: r.score,
        status: old?.status ?? "new",
        pinnedAt: old?.pinnedAt ?? null,
        firstSeenAt: old?.firstSeenAt ?? session.callTimeSec,
        evidence: r.evidence.map(({ lineId, quote, ref }) => ({
          lineId,
          quote,
          ref,
        })),
        ownerPersonId: old?.ownerPersonId ?? r.ownerPersonId,
        boardOrder: old?.boardOrder ?? null,
        draftEdits: old?.draftEdits ?? {},
      };
      const i = nextSuggestions.findIndex(s => s.id === item.id);
      if (i < 0) nextSuggestions.push(item);
      else nextSuggestions[i] = item;
    }
    refs.current.suggestions = nextSuggestions;
    refs.current.setSuggestions(nextSuggestions);
    const next = {
      ...current.current,
      sessions: [
        ...current.current.sessions.filter(s => s.id !== session.id),
        session,
      ],
      people: [
        ...current.current.people.filter(p => p.clientId !== session.clientId),
        ...e.people().map(withEdits),
      ],
    };
    publish(next);
    if (save)
      refs.current.persist({
        session,
        lines: next.lines.filter(l => l.sessionId === session.id),
        people: next.people.filter(p => p.clientId === session.clientId),
        suggestions: nextSuggestions.filter(
          s =>
            s.clientId === session.clientId &&
            (s.sessionId === session.id || s.status !== "new"),
        ),
      });
  }
  function latest(clientId: string) {
    return current.current.sessions.filter(s => s.clientId === clientId).at(-1);
  }
  function addMicLine(sessionId: string, text: string) {
    const found = current.current.sessions.find(x => x.id === sessionId);
    if (!found || found.state !== "running") return;
    const e = engine(found);
    const line = {
      id: crypto.randomUUID(),
      speakerId: null,
      speakerLabel: "Speaker",
      t: Math.floor(found.callTimeSec),
      text,
    };
    const result = e.addLine({ ...line, isConsultant: false });
    current.current = {
      ...current.current,
      lines: [
        ...current.current.lines,
        { ...line, sessionId, matches: result.matches },
      ],
    };
    sync(found);
  }
  function stopMic() {
    const m = mic.current;
    mic.current = null;
    m?.controller.stop();
    setInterim("");
    setMicSessionId(null);
    const s = m?.sessionId
      ? current.current.sessions.find(x => x.id === m.sessionId)
      : undefined;
    if (s && s.state !== "stopped") sync({ ...s, state: "stopped" });
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: one clock for the app's lifetime; engine() and sync() read refs only.
  useEffect(() => {
    let last = performance.now(),
      lastSave = last;
    const tick = () => {
      const now = performance.now(),
        delta = (now - last) / 1000,
        due = now - lastSave >= 2000;
      last = now;
      for (const original of current.current.sessions.filter(
        s => s.state === "running",
      )) {
        const s = { ...original };
        if (s.source === "mic") {
          s.callTimeSec += delta;
          sync(s, due);
          continue;
        }
        const e = engine(s);
        s.callTimeSec = Math.min(
          demoCall.durationSec,
          s.callTimeSec + delta * s.speed,
        );
        while (
          s.nextLineIndex < demoCall.lines.length &&
          demoCall.lines[s.nextLineIndex].t <= s.callTimeSec
        ) {
          const line = demoCall.lines[s.nextLineIndex++],
            speaker = demoCall.speakers.find(p => p.id === line.speakerId)!;
          const start = performance.now();
          const result = e.addLine({
            ...line,
            speakerLabel: speaker.name,
            isConsultant: speaker.isConsultant,
          });
          timing.current.push({
            lineId: line.id,
            ms: performance.now() - start,
          });
          if (
            !current.current.lines.some(
              l => l.sessionId === s.id && l.id === line.id,
            )
          ) {
            current.current = {
              ...current.current,
              lines: [
                ...current.current.lines,
                {
                  ...line,
                  sessionId: s.id,
                  speakerLabel: speaker.name,
                  matches: result.matches,
                },
              ],
            };
          }
        }
        if (s.callTimeSec >= demoCall.durationSec) s.state = "stopped";
        sync(s, due || s.state === "stopped");
      }
      if (due) lastSave = now;
    };
    const id = setInterval(tick, 250);
    return () => {
      clearInterval(id);
      mic.current?.controller.stop();
    };
  }, []);
  const api = {
    ...data,
    timing,
    engine,
    interim,
    micSessionId,
    latest,
    captionsSupported: captions.supported(),
    captionsLabel: captions.label,
    editSuggestions: (
      patches: { id: string; patch: Partial<LiveSuggestion> }[],
    ) => {
      const next = refs.current.suggestions.map(s => {
        const p = patches.find(x => x.id === s.id);
        return p ? { ...s, ...p.patch } : s;
      });
      refs.current.suggestions = next;
      refs.current.setSuggestions(next);
      const clientIds = new Set(
        next.filter(s => patches.some(p => p.id === s.id)).map(s => s.clientId),
      );
      for (const clientId of clientIds) {
        const session = latest(clientId);
        if (session) sync(session);
      }
    },
    editSuggestion: (id: string, patch: Partial<LiveSuggestion>) =>
      api.editSuggestions([{ id, patch }]),
    editPerson: (
      clientId: string,
      id: string,
      patch: Partial<Pick<PersonDraft, "stance" | EditablePersonField>>,
    ) => {
      const session = latest(clientId);
      if (!session) return;
      const key = personKey(clientId, id),
        fields = edited.current.get(key) ?? new Set<EditablePersonField>();
      for (const field of editable)
        if (patch[field] !== undefined) fields.add(field);
      edited.current.set(key, fields);
      engine(session).editPerson(id, patch);
      sync(session);
    },
    hydrate: (d: LiveData) => {
      engines.current.clear();
      edited.current = new Map(
        d.people.map((p): [string, Set<EditablePersonField>] => [
          personKey(p.clientId, p.id),
          new Set((p.editedFields ?? []).filter(f => editable.includes(f))),
        ]),
      );
      // After a reload a replay waits paused; captions cannot resume without a new permission, so they end.
      publish({
        ...d,
        sessions: d.sessions.map(s => ({
          ...s,
          state:
            s.state === "running"
              ? s.source === "mic"
                ? "stopped"
                : "paused"
              : s.state,
        })),
      });
    },
    clear: () => {
      mic.current?.controller.stop();
      mic.current = null;
      setInterim("");
      setMicSessionId(null);
      engines.current.clear();
      edited.current.clear();
      publish(emptyLive());
    },
    forget: (clientId: string) => {
      if (mic.current?.clientId === clientId) stopMic();
      const ids = new Set(
        current.current.sessions
          .filter(s => s.clientId === clientId)
          .map(s => s.id),
      );
      for (const id of ids) engines.current.delete(id);
      publish({
        sessions: current.current.sessions.filter(s => !ids.has(s.id)),
        lines: current.current.lines.filter(l => !ids.has(l.sessionId)),
        people: current.current.people.filter(p => p.clientId !== clientId),
      });
    },
    start: (clientId: string, speed: Session["speed"] = 4) => {
      if (mic.current) stopMic();
      const now = new Date().toISOString();
      const s: Session = {
        id: crypto.randomUUID(),
        clientId,
        source: "replay",
        demoCallId: demoCall.id,
        state: "running",
        callTimeSec: 0,
        nextLineIndex: 0,
        speed,
        stageHint: null,
        startedAt: now,
        updatedAt: now,
      };
      sync(s);
    },
    /** Asks for the microphone; the session starts only once capture has begun. */
    startMic: (clientId: string) => {
      if (mic.current) return;
      const running = current.current.sessions.find(
        s => s.clientId === clientId && s.state === "running",
      );
      if (running) sync({ ...running, state: "paused" });
      const controller = captions.create({
        onStart: () => {
          if (!mic.current || mic.current.sessionId) return;
          const now = new Date().toISOString();
          const s: Session = {
            id: crypto.randomUUID(),
            clientId,
            source: "mic",
            demoCallId: null,
            state: "running",
            callTimeSec: 0,
            nextLineIndex: 0,
            speed: 1,
            stageHint: null,
            startedAt: now,
            updatedAt: now,
          };
          mic.current.sessionId = s.id;
          setMicSessionId(s.id);
          sync(s);
        },
        onInterim: setInterim,
        onFinal: text => {
          setInterim("");
          if (mic.current?.sessionId) addMicLine(mic.current.sessionId, text);
        },
        onBlocked: () => {
          toast("Microphone blocked. Use Replay demo call instead.");
          stopMic();
        },
        onError: message => {
          toast(`${message} Use Replay demo call instead.`);
          stopMic();
        },
      });
      mic.current = { clientId, sessionId: null, controller };
      controller.start();
    },
    stopMic,
    /**
     * A transcript from Meet, Teams, Zoom or a note-taker, pasted or (later) fetched by Viktor.
     * Speaker names become people on the People map; the consultant's own lines are context only.
     */
    importTranscript: (
      clientId: string,
      entries: TranscriptEntry[],
      consultantName: string,
    ) => {
      if (!entries.length) return;
      if (mic.current) stopMic();
      const now = new Date().toISOString();
      const consultant = demoCall.speakers.find(p => p.isConsultant);
      const me = consultantName.trim().toLowerCase();
      let s: Session = {
        id: crypto.randomUUID(),
        clientId,
        source: "mic",
        demoCallId: "import",
        state: "running",
        callTimeSec: 0,
        nextLineIndex: 0,
        speed: 1,
        stageHint: null,
        startedAt: now,
        updatedAt: now,
      };
      sync(s);
      const e = engine(s);
      let t = 0;
      const lines: LiveLine[] = [];
      for (const entry of entries) {
        t = Math.max(t, entry.t ?? t + 6);
        const isMe =
          !!me && !!entry.speaker && entry.speaker.toLowerCase().startsWith(me);
        const speakerId = isMe
          ? (consultant?.id ?? null)
          : entry.speaker
            ? entry.speaker
                .toLowerCase()
                .normalize("NFD")
                .replace(/[^\p{L}\p{N}]+/gu, "-")
                .replace(/^-|-$/g, "")
            : null;
        const line = {
          id: crypto.randomUUID(),
          speakerId,
          speakerLabel: isMe
            ? (consultant?.name ?? entry.speaker ?? "Consultant")
            : (entry.speaker ?? "Speaker"),
          t,
          text: entry.text,
        };
        const result = e.addLine({ ...line, isConsultant: isMe });
        lines.push({ ...line, sessionId: s.id, matches: result.matches });
      }
      current.current = {
        ...current.current,
        lines: [...current.current.lines, ...lines],
      };
      s = { ...s, state: "stopped", callTimeSec: t };
      sync(s);
      return s.id;
    },
    update: (s: Session, patch: Partial<Session>) => {
      const session = fresh(s);
      if (patch.state === "stopped" && mic.current?.sessionId === session.id) {
        stopMic();
        return;
      }
      sync({ ...session, ...patch });
    },
    resolveStageHint: (s: Session) => {
      const session = fresh(s);
      if (session.stageHint)
        sync({
          ...session,
          stageHint: { ...session.stageHint, resolved: true },
        });
    },
    select: (s: Session, useCaseId: string, status: SuggestionStatus) => {
      const session = fresh(s);
      const rows = refs.current.suggestions;
      const row =
        rows.find(
          x =>
            x.clientId === session.clientId &&
            x.useCaseId === useCaseId &&
            x.sessionId === session.id,
        ) ??
        rows.find(
          x =>
            x.clientId === session.clientId &&
            x.useCaseId === useCaseId &&
            activeStatuses.includes(x.status),
        );
      const pinnedAt = status === "pinned" ? new Date().toISOString() : null;
      if (row) {
        refs.current.suggestions = rows.map(x =>
          x.id === row.id
            ? { ...x, status, pinnedAt, sessionId: session.id }
            : x,
        );
      }
      engine(session).setSuggestion({ useCaseId, status, pinnedAt });
      sync(session);
    },
    propose: (s: Session) => {
      const session = fresh(s);
      const e = engine(session),
        proposals = e.workProposals();
      const rows = refs.current.suggestions;
      const base =
        1 +
        Math.max(
          -1,
          ...rows
            .filter(x => x.clientId === session.clientId && isOnBoard(x))
            .map(x => x.boardOrder ?? 0),
        );
      refs.current.suggestions = rows.map(x => {
        const i = proposals.findIndex(p => p.useCaseId === x.useCaseId);
        if (x.clientId !== session.clientId || i < 0) return x;
        const peers = rows.filter(
          y => y.clientId === session.clientId && y.useCaseId === x.useCaseId,
        );
        const chosen =
          peers.find(y => isOnBoard(y)) ??
          peers.find(y => y.sessionId === session.id) ??
          peers[0];
        if (x.id !== chosen.id) return { ...x, status: "new", pinnedAt: null };
        if (isOnBoard(x)) return x;
        return {
          ...x,
          status: "proposed",
          ownerPersonId: proposals[i].ownerPersonId,
          boardOrder: base + i,
          pinnedAt: x.pinnedAt ?? new Date().toISOString(),
        };
      });
      for (const p of proposals) e.setSuggestion(p);
      sync({
        ...session,
        state:
          session.state === "running" && session.source === "replay"
            ? "paused"
            : session.state,
      });
    },
  };
  return api;
}
