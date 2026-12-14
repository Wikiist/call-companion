import type {
  EditablePersonField, EngineInput, EngineState, Evidence, FilledDrafts, LineIn,
  LineResult, MatchKind, MatchingEngine, PersonDraft, PersonState,
  RankedSuggestion, StageHint, SuggestionSelection, TimingResult, TranscriptMatch, UseCase,
} from "./types";
export type * from "./types";

export const norm = (s: string): string =>
  ` ${s.toLowerCase().replace(/[‘’]/g, "'")
    .replace(/[^\p{L}\p{N}'&\s-]/gu, " ").replace(/\s+/g, " ").trim()} `;
export const has = (n: string, phrase: string): boolean =>
  n.includes(` ${phrase.toLowerCase()} `);
const copy = <T>(value: T): T => structuredClone(value);
const isDecisionMaker = (role: string): boolean =>
  /\b(?:CEO|COO|CFO|founder|owner|director|head)\b/i.test(role);
const championPhrases = [
  "would love", "that would be great", "that would be huge", "exactly",
  "finally", "game changer", "love that",
];
const scepticPhrases = [
  "not sure", "don't trust", "made things up", "tried a chatbot", "we tried",
  "worried", "waste of time", "sceptical", "skeptical", "doesn't work",
];
const boardStatuses = new Set(["proposed", "agreed", "started"]);
const pinned = (s: SuggestionSelection): boolean =>
  s.status !== "dismissed" &&
  (s.panelPinned ?? (s.status === "pinned" || boardStatuses.has(s.status)));
const escapeRegex = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const newScore = () => ({
  hits: 0, pains: [] as string[], firstT: null as number | null,
  evidence: [] as Evidence[], best: null as Evidence | null,
});

/** The normalised whole-word gate is authoritative; the regex only finds original offsets. */
function phraseSpans(text: string, phrase: string): { start: number; end: number }[] {
  const words = phrase.split(/\s+/).map(escapeRegex);
  const re = new RegExp(
    `(^|[^\\p{L}\\p{N}'’‘&-])(${words.join("[\\s\\p{P}]+")})(?=$|[^\\p{L}\\p{N}'’‘&-])`,
    "giu",
  );
  const spans: { start: number; end: number }[] = [];
  for (const match of text.matchAll(re)) {
    const start = (match.index ?? 0) + match[1].length;
    spans.push({ start, end: start + match[2].length });
  }
  return spans;
}

function highlights(
  text: string,
  detections: { phrase: string; kind: MatchKind; ref: string }[],
): TranscriptMatch[] {
  const spans: TranscriptMatch[] = [];
  for (const d of detections) {
    for (const span of phraseSpans(text, d.phrase)) {
      spans.push({ ...span, kind: d.kind, ref: d.ref, refs: [{ kind: d.kind, ref: d.ref }] });
    }
  }
  spans.sort((a, b) => a.start - b.start || b.end - a.end);
  const merged: TranscriptMatch[] = [];
  for (const span of spans) {
    const last = merged.at(-1);
    if (last && span.start < last.end) {
      last.end = Math.max(last.end, span.end);
      for (const ref of span.refs) {
        if (!last.refs.some(r => r.kind === ref.kind && r.ref === ref.ref)) last.refs.push(ref);
      }
    } else merged.push(copy(span));
  }
  return merged;
}

/** Replacement keeps a character map so matchedWords always quotes the ORIGINAL text. */
function firstHeadcount(text: string): { n: number; matchedWords: string } | null {
  const numberWords: Record<string, number> = {
    twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
    seventy: 70, eighty: 80, ninety: 90, "a hundred": 100,
  };
  const replacements = /\b(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|a hundred)\b/gi;
  let mapped = "";
  const starts: number[] = [];
  const ends: number[] = [];
  let cursor = 0;
  const append = (s: string, start: number, end?: number) => {
    for (let i = 0; i < s.length; i++) {
      mapped += s[i];
      starts.push(end === undefined ? start + i : start);
      ends.push(end === undefined ? start + i + 1 : end);
    }
  };
  for (const m of text.matchAll(replacements)) {
    const at = m.index ?? 0;
    append(text.slice(cursor, at), cursor);
    append(String(numberWords[m[0].toLowerCase()]), at, at + m[0].length);
    cursor = at + m[0].length;
  }
  append(text.slice(cursor), cursor);
  const a = /\b(?:about|around|roughly|nearly|almost|over|under|some)?\s*(\d{1,4})\s+(?:people|staff|employees)\b(?!\s+in\b)/i.exec(mapped);
  const b = /\bteam of (\d{1,4})\b/i.exec(mapped);
  const m = a && b ? (a.index <= b.index ? a : b) : a ?? b;
  if (!m) return null;
  const leading = m[0].length - m[0].trimStart().length;
  const trailing = m[0].trimEnd().length;
  return {
    n: Number(m[1]),
    matchedWords: text.slice(starts[m.index + leading], ends[m.index + trailing - 1]),
  };
}

/**
 * Synchronous, deterministic, network-free engine. Pass speakers for replay metadata,
 * existingPeople for client-level merging, and sessionId for cross-session deduplication.
 */
export function createEngine(input: EngineInput): MatchingEngine {
  // Own all data: caller mutations must not silently change the scoring configuration.
  input = copy(input);
  const { client, vocab, useCases, stages } = input;
  const byId = new Map(useCases.map(u => [u.id, u]));
  const speakers = new Map((input.speakers ?? []).map(p => [p.id, p]));
  let state: EngineState = {
    version: 1, clientId: client.id, sessionId: input.sessionId ?? "",
    scores: Object.fromEntries(useCases.map(u => [u.id, newScore()])),
    persons: [], lineSpeakers: {}, processedLineIds: [],
    hint: null, headcountSeen: false, selections: copy(input.suggestions ?? []),
  };
  const protectedFields = (p: { id: string; gains: string; concerns: string; nextMove: string }) =>
    [...new Set<EditablePersonField>([
      ...(input.editedPersonFields?.[p.id] ?? []),
      ...(["gains", "concerns", "nextMove"] as const).filter(k => p[k] !== ""),
    ])];
  for (const p of input.existingPeople ?? []) {
    if (p.clientId !== client.id) continue;
    state.persons.push({
      person: { ...copy(p), decisionMaker: isDecisionMaker(p.role) },
      stanceTotal: 0, lowestLineStance: null, lowestLine: "",
      protectedFields: protectedFields(p),
    });
  }
  let processed = new Set<string>();

  function ensurePerson(id: string, name: string, role = "", team = "other"): PersonState {
    let person = state.persons.find(p => p.person.id === id);
    if (!person) {
      person = {
        person: {
          id, clientId: client.id, name, role, team, spoke: false,
          stance: "unknown", stanceSource: "engine", gains: "", concerns: "", nextMove: "",
          mentions: [], reportsTo: null, decisionMaker: isDecisionMaker(role),
        },
        stanceTotal: 0, lowestLineStance: null, lowestLine: "", protectedFields: [],
      };
      state.persons.push(person);
    }
    return person;
  }
  function addMention(p: PersonDraft, line: LineIn) {
    if (!p.mentions.some(m =>
      (m.sessionId ?? state.sessionId) === state.sessionId && m.lineId === line.id)) {
      p.mentions.push({
        lineId: line.id, quote: line.text, t: line.t, sessionId: state.sessionId,
      });
    }
  }
  function updatePeople(line: LineIn, n: string) {
    if (line.speakerId) {
      const meta = speakers.get(line.speakerId);
      const p = ensurePerson(
        line.speakerId, meta?.name ?? line.speakerLabel, meta?.role, meta?.team,
      );
      p.person.spoke = true;
      const total = championPhrases.filter(ph => has(n, ph)).length
        - scepticPhrases.filter(ph => has(n, ph)).length;
      p.stanceTotal += total;
      if (p.lowestLineStance === null || total < p.lowestLineStance) {
        p.lowestLineStance = total;
        p.lowestLine = line.text;
      }
      if (p.person.stanceSource !== "consultant") {
        p.person.stance = p.stanceTotal > 0 ? "champion" : p.stanceTotal < 0 ? "sceptic" : "neutral";
      }
    }
    const patterns = [
      /\b([A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźż]+), our ([a-z ]{3,40}?)(?=[,.]|$)/g,
      /\b[Oo]ur ([a-z ]{3,40}?), ([A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźż]+)\b/g,
    ];
    patterns.forEach((pattern, i) => {
      for (const m of line.text.matchAll(pattern)) {
        const name = m[i === 0 ? 1 : 2];
        const role = m[i === 0 ? 2 : 1].trim();
        const existing = state.persons.find(p => p.person.name.split(/\s+/)[0] === name);
        const team = vocab.teams.find(t => t.phrases.some(ph => has(norm(role), ph)))?.id ?? "other";
        addMention((existing ?? ensurePerson(name.toLowerCase(), name, role, team)).person, line);
      }
    });
    // Speakers become known only when they first speak, not from the replay metadata list.
    const words = new Set(line.text.match(/[\p{L}\p{M}]+/gu) ?? []);
    for (const p of state.persons) {
      if (words.has(p.person.name.split(/\s+/)[0])) addMention(p.person, line);
    }
  }

  function suggestion(u: UseCase): RankedSuggestion {
    const s = state.scores[u.id];
    return {
      useCaseId: u.id,
      score: 3 * s.hits + 2 * s.pains.length
        + Math.min(3, u.tools.filter(t => client.tools.includes(t)).length)
        + (client.stageId !== null && u.stages.includes(client.stageId) ? 2 : 0),
      hits: s.hits, firstT: s.firstT, evidence: copy(s.evidence),
      strongestEvidence: copy(s.best),
      ownerPersonId: s.best ? state.lineSpeakers[s.best.lineId] ?? null : null,
    };
  }
  function ranking(): RankedSuggestion[] {
    const dismissed = new Set(state.selections.filter(s => s.status === "dismissed").map(s => s.useCaseId));
    return useCases.filter(u => state.scores[u.id].hits > 0 && !dismissed.has(u.id))
      .map(suggestion)
      .sort((a, b) => b.score - a.score || b.hits - a.hits
        || (a.firstT ?? Infinity) - (b.firstT ?? Infinity)
        || a.useCaseId.localeCompare(b.useCaseId));
  }
  function panel() {
    const pins = state.selections.filter(pinned)
      .map((s, index) => ({ s, index }))
      .sort((a, b) => {
        const x = a.s.pinnedAt, y = b.s.pinnedAt;
        if (x != null && y != null && typeof x === typeof y) {
          const order = typeof x === "number" ? x - (y as number) : x.localeCompare(y as string);
          if (order) return order;
        }
        return a.index - b.index;
      })
      .flatMap(({ s }) => {
        const u = byId.get(s.useCaseId);
        return u ? [suggestion(u)] : [];
      });
    const pinnedIds = new Set(pins.map(p => p.useCaseId));
    const unpinned = ranking().filter(r => !pinnedIds.has(r.useCaseId));
    const remaining = Math.max(0, 6 - pins.length);
    return { cards: [...pins.slice(0, 6), ...unpinned.slice(0, remaining)], more: unpinned.slice(remaining, remaining + 6) };
  }
  function people(): PersonDraft[] {
    const ranked = ranking();
    return state.persons.map(s => {
      const p = copy(s.person);
      if (!s.protectedFields.includes("gains")) {
        const titles = ranked.filter(r => r.ownerPersonId === p.id)
          .slice(0, 2).map(r => byId.get(r.useCaseId)!.title);
        p.gains = titles.length ? `Could gain: ${titles.join("; ")}` : "";
      }
      if (!s.protectedFields.includes("concerns")) {
        p.concerns = p.stance === "sceptic" ? s.lowestLine : "";
      }
      return p;
    });
  }
  function addLine(line: LineIn): LineResult {
    if (processed.has(line.id)) return { matches: [], newSuggestionIds: [] };
    processed.add(line.id);
    state.processedLineIds.push(line.id);
    if (line.isConsultant) return { matches: [], newSuggestionIds: [] };
    state.lineSpeakers[line.id] = line.speakerId;
    const before = new Set(ranking().map(r => r.useCaseId));
    const n = norm(line.text);
    const detections: { phrase: string; kind: MatchKind; ref: string }[] = [];
    const painsHere: string[] = [];
    for (const kind of ["pain", "tool", "team"] as const) {
      const terms = kind === "pain" ? vocab.pains : kind === "tool" ? vocab.tools : vocab.teams;
      for (const term of terms) {
        const phrases = term.phrases.filter(ph => has(n, ph));
        if (kind === "pain" && phrases.length) painsHere.push(term.id);
        for (const phrase of phrases) detections.push({ phrase, kind, ref: term.id });
      }
    }
    for (const u of useCases) {
      const trig = [...new Set(u.triggers)].filter(t => has(n, t));
      const pn = u.pains.filter(p => painsHere.includes(p));
      for (const phrase of trig) detections.push({ phrase, kind: "trigger", ref: u.id });
      if (!trig.length && !pn.length) continue;
      const s = state.scores[u.id];
      s.hits = Math.min(6, s.hits + trig.length);
      s.pains = [...new Set([...s.pains, ...pn])];
      if (s.firstT === null) s.firstT = line.t;
      const ev = { lineId: line.id, quote: line.text, ref: trig[0] ?? pn[0], weight: 3 * trig.length + 2 * pn.length };
      s.evidence.push(ev);
      if (s.evidence.length > 5) s.evidence.shift();
      if (!s.best || ev.weight > s.best.weight) s.best = copy(ev);
    }
    updatePeople(line, n);
    if (!state.headcountSeen) {
      const headcount = firstHeadcount(line.text);
      if (headcount) {
        state.headcountSeen = true;
        const stage = stages.find(s => s.headcountMin !== null
          && s.headcountMin <= headcount.n && (s.headcountMax === null || headcount.n <= s.headcountMax));
        if (stage) state.hint = {
          stageId: stage.id, lineId: line.id, quote: line.text, resolved: false,
          headcount: headcount.n, matchedWords: headcount.matchedWords,
          kind: stage.id === client.stageId ? "confirm" : "switch",
        };
      }
    }
    return {
      matches: highlights(line.text, detections),
      newSuggestionIds: ranking().filter(r => !before.has(r.useCaseId)).map(r => r.useCaseId),
    };
  }
  function setSuggestion(selection: SuggestionSelection) {
    if (!byId.has(selection.useCaseId)) throw new Error(`Unknown use case: ${selection.useCaseId}`);
    const index = state.selections.findIndex(s => s.useCaseId === selection.useCaseId);
    const next = copy(selection);
    if (index === -1) state.selections.push(next);
    else state.selections[index] = { ...state.selections[index], ...next };
  }
  return {
    addLine, ranking, people, panel, setSuggestion,
    stageHint: () => copy(state.hint),
    snapshot: () => copy(state),
    restore(next) {
      if (next.version !== 1 || next.clientId !== client.id) {
        throw new Error("Incompatible engine snapshot");
      }
      for (const u of useCases) {
        if (!next.scores[u.id]) throw new Error(`Snapshot missing use case: ${u.id}`);
      }
      state = copy(next);
      processed = new Set(state.processedLineIds);
    },
    workProposals() {
      const pins = state.selections.filter(pinned);
      const ids = pins.length ? pins.map(s => s.useCaseId) : ranking().slice(0, 2).map(r => r.useCaseId);
      return ids.flatMap(id => {
        const u = byId.get(id);
        return u ? [{ useCaseId: id, status: "proposed" as const, ownerPersonId: suggestion(u).ownerPersonId }] : [];
      });
    },
    editPerson(id, patch) {
      const s = state.persons.find(p => p.person.id === id);
      if (!s) throw new Error(`Unknown person: ${id}`);
      if (patch.stance !== undefined) {
        s.person.stance = patch.stance;
        s.person.stanceSource = "consultant";
      }
      for (const field of ["gains", "concerns", "nextMove"] as const) {
        const value = patch[field];
        if (value !== undefined) {
          s.person[field] = value;
          if (!s.protectedFields.includes(field)) s.protectedFields.push(field);
        }
      }
    },
  };
}

const skillFallback = `Skill: {{useCase.id}}
- What Viktor does: {{useCase.summary}}
- Tools: {{client.tools}}
- First step: {{useCase.firstStep}}
- Approval: a person at {{client.name}} approves anything sent outside the company
- Output: a post in the {{team}} channel in Slack`;
const slackFallback = "Hi {{owner.firstName}}, we're starting with Viktor on one thing for {{team}}: {{useCase.title}}. {{useCase.summary}} First step: {{useCase.firstStep}} Reply here with any questions.";
function englishList(items: string[]): string {
  if (items.length < 2) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}
export function fillDrafts(
  input: Pick<EngineInput, "client" | "vocab">,
  useCase: UseCase,
  owner: Pick<PersonDraft, "name"> | null = null,
): FilledDrafts {
  const matchingTools = useCase.tools.filter(id => input.client.tools.includes(id));
  const tools = matchingTools.length ? matchingTools : input.client.tools;
  const values: Record<string, string> = {
    "client.name": input.client.name,
    "client.tools": englishList(tools.map(id => input.vocab.tools.find(t => t.id === id)?.label ?? id)),
    "owner.firstName": owner?.name.trim().split(/\s+/)[0] || "team",
    "consultant.name": "Wiktor",
    "useCase.title": useCase.title, "useCase.summary": useCase.summary,
    "useCase.firstStep": useCase.firstStep, "useCase.id": useCase.id,
    team: input.vocab.teams.find(t => t.id === useCase.teams[0])?.label ?? useCase.teams[0] ?? "Other",
  };
  const fill = (text: string) => text.replace(/\{\{([^{}]+)\}\}/g, (raw, key: string) => values[key] ?? raw);
  return {
    viktorPrompt: fill(useCase.drafts.viktorPrompt),
    skillOutline: fill(useCase.drafts.skillOutline ?? skillFallback),
    slackIntro: fill(useCase.drafts.slackIntro ?? slackFallback),
  };
}

/** Measure a fresh in-memory replay; no console output until the caller requests it. */
export function measureReplay(input: EngineInput, lines: readonly LineIn[]): TimingResult {
  const engine = createEngine(input);
  let maxLineMs = 0;
  const start = performance.now();
  for (const line of lines) {
    const before = performance.now();
    engine.addLine(line);
    maxLineMs = Math.max(maxLineMs, performance.now() - before);
  }
  const totalMs = performance.now() - start;
  return { lineCount: lines.length, totalMs, maxLineMs, under50Ms: totalMs < 50 };
}
/** M4 calls this once after seeds load; the closure logs once per page lifetime. */
export function createReplayTimingLogger(): (
  input: EngineInput, lines: readonly LineIn[], log?: (message: string) => void,
) => TimingResult {
  let result: TimingResult | null = null;
  return (input, lines, log = console.info) => {
    if (!result) {
      result = measureReplay(input, lines);
      log(`[Call Companion matcher] ${result.lineCount} lines: ${result.totalMs.toFixed(3)} ms total; max line ${result.maxLineMs.toFixed(3)} ms; under 50 ms: ${result.under50Ms}`);
    }
    return { ...result };
  };
}
