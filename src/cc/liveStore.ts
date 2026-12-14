import { useEffect, useRef, useState } from "react";
import { createEngine } from "../engine/engine";
import type { EngineInput, MatchingEngine, PersonDraft, SuggestionStatus, TranscriptMatch } from "../engine/types";
import { demoCall, stages, useCases, vocab, type Client } from "./seed";

export type Session = {
  id: string; clientId: string; source: "replay" | "mic"; demoCallId: string | null;
  state: "running" | "paused" | "stopped"; callTimeSec: number; nextLineIndex: number;
  speed: 1 | 2 | 4; stageHint: { stageId: number; lineId: string; quote: string; resolved: boolean } | null;
  startedAt: string; updatedAt: string;
};
export type LiveLine = { id: string; sessionId: string; speakerId: string | null; speakerLabel: string; t: number; text: string; matches: TranscriptMatch[] };
export type LiveSuggestion = {
  id: string; clientId: string; sessionId: string | null; useCaseId: string; status: SuggestionStatus;
  score: number; pinnedAt: string | null; firstSeenAt: number | null;
  evidence: { lineId: string; quote: string; ref: string }[];
  ownerPersonId: string | null; boardOrder: number | null;
  draftEdits: { viktorPrompt?: string; skillOutline?: string; slackIntro?: string };
};
export type LiveData = { sessions: Session[]; lines: LiveLine[]; people: PersonDraft[] };
export const emptyLive = (): LiveData => ({ sessions: [], lines: [], people: [] });
export type SaveLive = { session: Session; lines: LiveLine[]; people: PersonDraft[]; suggestions: LiveSuggestion[] };
export function useLiveStore(clients: Client[], suggestions: LiveSuggestion[], setSuggestions: (s: LiveSuggestion[]) => void, persist: (data: SaveLive) => void) {
  const [data, setData] = useState<LiveData>(emptyLive);
  const current = useRef(data), engines = useRef(new Map<string, MatchingEngine>());
  const refs = useRef({ clients, suggestions, persist, setSuggestions });
  refs.current = { clients, suggestions, persist, setSuggestions };
  const timing = useRef<{ lineId: string; ms: number }[]>([]);
  const publish = (next: LiveData) => { current.current = next; setData(next); };
  function engine(session: Session) {
    let e = engines.current.get(session.id);
    if (!e) {
      const client = refs.current.clients.find(c => c.id === session.clientId)!;
      e = createEngine({ client, stages, useCases, vocab, speakers: demoCall.speakers, sessionId: session.id, existingPeople: current.current.people.filter(p => p.clientId === client.id) } as unknown as EngineInput);
      for (const line of current.current.lines.filter(l => l.sessionId === session.id)) {
        e.addLine({ ...line, isConsultant: line.speakerId === "wiktor" });
      }
      engines.current.set(session.id, e);
    }
    for (const s of refs.current.suggestions.filter(s => s.clientId === session.clientId && (s.sessionId === session.id || s.status !== "new" && s.status !== "dismissed"))) {
      e.setSuggestion({ useCaseId: s.useCaseId, status: s.status, pinnedAt: s.pinnedAt });
    }
    return e;
  }
  function sync(session: Session, save = true) {
    const e = engine(session), hint = e.stageHint();
    session = { ...session, updatedAt: new Date().toISOString(), stageHint: hint ? { stageId: hint.stageId, lineId: hint.lineId, quote: hint.quote, resolved: hint.resolved } : null };
    const existing = refs.current.suggestions;
    const ranking = e.ranking();
    const nextSuggestions = [...existing];
    for (const r of ranking) {
      const old = existing.find(s => s.clientId === session.clientId && s.useCaseId === r.useCaseId && (s.sessionId === session.id || ["pinned", "proposed", "agreed", "started"].includes(s.status)));
      const item: LiveSuggestion = { id: old?.id ?? crypto.randomUUID(), clientId: session.clientId, sessionId: session.id, useCaseId: r.useCaseId, score: r.score, status: old?.status ?? "new", pinnedAt: old?.pinnedAt ?? null, firstSeenAt: old?.firstSeenAt ?? session.callTimeSec, evidence: r.evidence.map(({ lineId, quote, ref }) => ({ lineId, quote, ref })), ownerPersonId: old?.ownerPersonId ?? r.ownerPersonId, boardOrder: old?.boardOrder ?? null, draftEdits: old?.draftEdits ?? {} };
      const i = nextSuggestions.findIndex(s => s.id === item.id);
      if (i < 0) nextSuggestions.push(item); else nextSuggestions[i] = item;
    }
    refs.current.suggestions = nextSuggestions;
    refs.current.setSuggestions(nextSuggestions);
    const next = { ...current.current, sessions: [...current.current.sessions.filter(s => s.id !== session.id), session], people: [...current.current.people.filter(p => p.clientId !== session.clientId), ...e.people()] };
    publish(next);
    if (save) refs.current.persist({ session, lines: next.lines.filter(l => l.sessionId === session.id), people: next.people.filter(p => p.clientId === session.clientId), suggestions: nextSuggestions.filter(s => s.clientId === session.clientId && (s.sessionId === session.id || s.status !== "new")) });
  }
  useEffect(() => {
    let last = performance.now(), lastSave = last;
    const tick = () => {
      const now = performance.now(), delta = (now - last) / 1000; last = now;
      for (const original of [...current.current.sessions].filter(s => s.state === "running")) {
        const s = { ...original }, e = engine(s);
        s.callTimeSec = Math.min(demoCall.durationSec, s.callTimeSec + delta * s.speed);
        while (s.nextLineIndex < demoCall.lines.length && demoCall.lines[s.nextLineIndex].t <= s.callTimeSec) {
          const line = demoCall.lines[s.nextLineIndex++], speaker = demoCall.speakers.find(p => p.id === line.speakerId)!;
          const start = performance.now();
          const result = e.addLine({ ...line, speakerLabel: speaker.name, isConsultant: speaker.isConsultant });
          timing.current.push({ lineId: line.id, ms: performance.now() - start });
          current.current = { ...current.current, lines: [...current.current.lines, { ...line, sessionId: s.id, speakerLabel: speaker.name, matches: result.matches }] };
        }
        if (s.callTimeSec === demoCall.durationSec) s.state = "stopped";
        sync(s, now - lastSave >= 2000 || s.state === "stopped");
      }
      if (now - lastSave >= 2000) lastSave = now;
    };
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, []);
  return {
    ...data, timing, engine,
    editSuggestion: (id: string, patch: Partial<LiveSuggestion>) => {
      const next = refs.current.suggestions.map(s => s.id === id ? { ...s, ...patch } : s);
      refs.current.suggestions = next;
      refs.current.setSuggestions(next);
      const suggestion = next.find(s => s.id === id);
      const session = current.current.sessions.filter(s => s.clientId === suggestion?.clientId).at(-1);
      if (session) sync(session);
    },
    editPerson: (clientId: string, id: string, patch: Partial<Pick<PersonDraft, "stance" | "gains" | "concerns" | "nextMove">>) => {
      const session = current.current.sessions.filter(s => s.clientId === clientId).at(-1);
      if (!session) return;
      const e = engine(session);
      e.editPerson(id, patch);
      sync(session);
    },
    hydrate: (d: LiveData) => { engines.current.clear(); publish({ ...d, sessions: d.sessions.map(s => ({ ...s, state: s.state === "running" ? "paused" : s.state })) }); },
    clear: () => { engines.current.clear(); publish(emptyLive()); },
    start: (clientId: string) => {
      const now = new Date().toISOString();
      const s: Session = { id: crypto.randomUUID(), clientId, source: "replay", demoCallId: demoCall.id, state: "running", callTimeSec: 0, nextLineIndex: 0, speed: 4, stageHint: null, startedAt: now, updatedAt: now };
      sync(s);
    },
    update: (s: Session, patch: Partial<Session>) => sync({ ...s, ...patch }),
    select: (s: Session, id: string, status: SuggestionStatus) => {
      const e = engine(s), pinnedAt = status === "pinned" ? new Date().toISOString() : null;
      e.setSuggestion({ useCaseId: id, status, pinnedAt });
      refs.current.suggestions = refs.current.suggestions.map(x => x.clientId === s.clientId && x.useCaseId === id ? { ...x, status, pinnedAt } : x);
      sync(s);
    },
    propose: (s: Session) => {
      const e = engine(s), proposals = e.workProposals();
      refs.current.suggestions = refs.current.suggestions.map(x => {
        const i = proposals.findIndex(p => p.useCaseId === x.useCaseId);
        if (x.clientId !== s.clientId || i < 0) return x;
        const peers = refs.current.suggestions.filter(y => y.clientId === s.clientId && y.useCaseId === x.useCaseId);
        const chosen = peers.find(y => ["proposed", "agreed", "started"].includes(y.status))
          ?? peers.find(y => y.sessionId === s.id) ?? peers[0];
        if (x.id !== chosen.id) return { ...x, status: "new", pinnedAt: null };
        if (["proposed", "agreed", "started"].includes(x.status)) return x;
        return { ...x, status: "proposed", ownerPersonId: proposals[i].ownerPersonId, boardOrder: i, pinnedAt: x.pinnedAt ?? new Date().toISOString() };
      });
      for (const p of proposals) e.setSuggestion(p);
      sync({ ...s, state: s.state === "running" ? "paused" : s.state });
    },
  };
}
