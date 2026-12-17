import type {
  EditablePersonField, EngineInput, EngineState, Evidence, FilledDrafts, LineIn,
  LineResult, MatchKind, MatchingEngine, PersonDraft, PersonState,
  RankedSuggestion, StageHint, StageId, SuggestionSelection, TimingResult, TranscriptMatch, UseCase,
} from "./types";
export type * from "./types";

export const norm = (s: string): string =>
  ` ${s.toLowerCase().replace(/[‘’]/g, "'")
    .replace(/[^\p{L}\p{N}'&\s-]/gu, " ").replace(/\s+/g, " ").trim()} `;
export const has = (n: string, phrase: string): boolean =>
  n.includes(` ${phrase.toLowerCase()} `);
const copy = <T>(value: T): T => structuredClone(value);

// ---------- Keyword matching ----------
// Trigger phrases catch the exact words a use case expects. Keywords catch everything else:
// each use case gets a profile of word stems (title, summary, triggers, extra keywords), and a
// line matches when it shares at least two stems whose rarity across the library adds up.

/** Common words and words every use case shares; they say nothing about which job is meant. */
const STOP = new Set(`a an the and or but if so to of in on at by for with from into about as is are
was were be been being it its this that these those there here we our us you your they them their
me my he she his her who what which when where why how all any some each every one two can could
would should will just also very really then than too more most much many few lot lots get got do
does did done have has had make made go going want need like know think say said see let maybe yeah
yes no not ok okay sure right well now still even only over under after before up down out off
again because while per via viktor it's i'm we're they're don't can't i've team people thing way day time week month year start
work use new good great help someone something anything everything nothing through first last next
mostly half bit kind sort actually basically already always never often usually around across else own
same other another back less little big small long high low part place put take give keep come came
look find try tell ask feel mean seem check stuff guy guys honestly literally anyone everyone anybody
somebody`.split(/\s+/));

/** Light English stemmer: plurals, -ing, -ed, British -ise, and a final e. */
export function stem(word: string): string {
  let w = word.toLowerCase().replace(/[’']s$/, "").replace(/[’']/g, "");
  if (w.length <= 3) return w;
  if (/ies$/.test(w) && w.length > 4) w = `${w.slice(0, -3)}y`;
  else if (/(ss|sh|ch|x|z)es$/.test(w)) w = w.slice(0, -2);
  else if (/s$/.test(w) && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
  // "organization" and "organize", "creation" and "create", "automation" and "automate" meet.
  if (/(iz|is)ations?$/.test(w)) w = w.replace(/(iz|is)ations?$/, "iz");
  else if (/ations?$/.test(w) && w.length > 7) w = w.replace(/ations?$/, "at");
  if (/ing$/.test(w) && w.length > 5) w = w.slice(0, -3);
  else if (/ed$/.test(w) && w.length > 4) w = w.slice(0, -2);
  if (w.length > 3 && w.at(-1) === w.at(-2) && !/[ls]$/.test(w)) w = w.slice(0, -1);
  w = w.replace(/is(e|ation)?$/, "iz$1");
  if (w.length > 4 && w.endsWith("e")) w = w.slice(0, -1);
  return w;
}
/** Distinct keyword stems of a text, in order. */
export function keywords(text: string): string[] {
  const out = new Set<string>();
  for (const raw of norm(text).trim().split(/[\s-]+/)) {
    if (raw.length < 2 || STOP.has(raw) || /^\d/.test(raw)) continue;
    const s = stem(raw);
    if (s.length >= 2 && !STOP.has(s)) out.add(s);
  }
  return [...out];
}
/** A tool's phrases, plus the joined form of multi-word names ("google ads" -> "googleads"). */
function toolVariants(term: { label: string; phrases: string[] }): string[] {
  const forms = new Set(term.phrases.map(p => norm(p).trim()));
  for (const p of [...forms]) {
    if (p.includes(" ") && p.replace(/ /g, "").length >= 5) forms.add(p.replace(/ /g, ""));
  }
  return [...forms].filter(f => f.length >= 3);
}
/** A keyword match needs two shared words and this much rarity (sum of inverse document frequency). */
const KEYWORD_MIN = 5;
/** Evidence from the last few client lines lifts a card: the panel follows the current topic. */
const RECENT_LINES = 4;
const isDecisionMaker = (role: string): boolean =>
  /\b(?:CEO|COO|CFO|founder|owner|director|head)\b/i.test(role);
/** Words that move a speaker's stance; the People map shows the quotes that contain them. */
export const championPhrases = [
  "would love", "that would be great", "that would be huge", "exactly",
  "finally", "game changer", "love that", "desperately need", "we really need",
  "can't wait", "sounds great", "great idea", "makes sense", "let's do it", "i'm in",
];
export const scepticPhrases = [
  "not sure", "don't trust", "made things up", "tried a chatbot", "we tried",
  "worried", "waste of time", "sceptical", "skeptical", "doesn't work",
  "not convinced", "too expensive", "concerned about", "security risk", "don't see the point",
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

const N = "([A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźż]+)";
// Names introduced on the call: "Kasia, our customer service lead", "our warehouse manager,
// Bartek", "I'm Ola, the founder", "Kuba is our project manager", "Marta runs operations".
const PEOPLE_PATTERNS: {
  re: RegExp; name: number; role: number; self?: boolean; lead?: boolean; verb?: number;
}[] = [
  { re: new RegExp(`\\b${N}, our ([a-z ]{3,40}?)(?=[,.]|$)`, "g"), name: 1, role: 2 },
  { re: new RegExp(`\\b[Oo]ur ([a-z ]{3,40}?), ${N}\\b`, "g"), name: 2, role: 1 },
  {
    re: new RegExp(`\\b(?:I'm|I’m|I am|[Mm]y name is)\\s+${N},?\\s+(?:and I'm |and I’m )?(?:the|our|a|an) ([a-z][a-z ]{2,40}?)(?=[,.]| of | at | here|$)`, "g"),
    name: 1, role: 2, self: true,
  },
  { re: new RegExp(`\\b${N} is our ([a-z ]{3,40}?)(?=[,.]| and |$)`, "g"), name: 1, role: 2 },
  {
    re: new RegExp(`\\b${N} (?:runs|handles|leads|manages|owns) (?:the |our |all )?([a-z ]{3,30}?)(?=[,.]| and |$)`, "g"),
    name: 1, role: 2, lead: true,
  },
  // "My name is Victoria and I'm leading business development", "I'm helping with outreach and
  // my name is Corey": the role is what they lead or help with.
  {
    re: new RegExp(`\\b[Mm]y name is ${N}(?:,? and)? (?:I'm|I’m|I am) (leading|heading|running|managing|in charge of|responsible for|helping with|working on|looking after|doing) (?:the |our )?([A-Za-z][A-Za-z &-]{2,50}?)(?=[,.]| and | but |$)`, "g"),
    name: 1, role: 3, self: true, verb: 2,
  },
  {
    re: new RegExp(`\\b(?:I'm|I’m|I am) (?:trying to )?(lead|leading|heading|running|managing|help with|helping with|working on|looking after|doing) (?:the |our )?([A-Za-z][A-Za-z &-]{2,50}?),? and my name is ${N}`, "g"),
    name: 3, role: 2, self: true, verb: 1,
  },
  { re: new RegExp(`\\b[Mm]y name is ${N}\\b`, "g"), name: 1, role: 0, self: true },
  { re: new RegExp(`\\b(?:I'm|I’m|I am) ${N},? (?:and )?I (lead|run|head|manage|handle|look after) (?:the |our )?([a-z][a-z &-]{2,40}?)(?=[,.]| and |$)`, "g"),
    name: 1, role: 3, self: true, verb: 2 },
  { re: new RegExp(`\\b${N} here,? (?:and )?I (lead|run|head|manage|handle|look after) (?:the |our )?([a-z][a-z &-]{2,40}?)(?=[,.]| and |$)`, "g"),
    name: 1, role: 3, self: true, verb: 2 },
];
/** A named speaker's own role: group 1 is the verb (if any), group 2 the role. */
const SELF_ROLE = [
  /\bI (lead|run|head|manage|handle|look after|own) (?:the |our |all )?([a-z][a-z &-]{2,40}?)(?=[,.]| and |$)/i,
  /\bI(?:'m|’m| am) ()(?:the|our|a|an) ([a-z][a-z ]{2,40}?)(?=[,.]| here| at | of | and |$)/i,
  /\bI(?:'m|’m| am) (leading|heading|running|managing|in charge of|responsible for|helping with) (?:the |our )?([a-z][a-z &-]{2,40}?)(?=[,.]| and |$)/i,
];
const NOT_NAMES = new Set(["This", "That", "It", "We", "Our", "They", "He", "She", "Viktor", "Monday",
  "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday", "Everyone", "Nobody", "Someone"]);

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
  const toolTerms = vocab.tools.map(t => ({ ...t, phrases: toolVariants(t) }));
  const categoryOf = new Map(vocab.tools.map(t => [t.id, t.category]));
  const fitsTool = (u: UseCase, toolId: string) => {
    const category = categoryOf.get(toolId);
    return u.tools.includes(toolId) || (!!category && (u.categories ?? []).includes(category));
  };
  // Tool names are matched as tools, so they stay out of the keyword profiles.
  const toolWords = new Set(toolTerms.flatMap(t => t.phrases).filter(p => !p.includes(" ")).map(stem));
  const profiles = new Map(useCases.map(u => [u.id, new Set(keywords(
    [u.title, u.summary, ...u.triggers, ...(u.keywords ?? [])].join(" "),
  ).filter(w => !toolWords.has(w)))]));
  const index = new Map<string, string[]>();
  for (const [id, words] of profiles) for (const w of words) index.set(w, [...(index.get(w) ?? []), id]);
  const idf = (w: string) => Math.log(useCases.length / (index.get(w)?.length ?? useCases.length));
  const stageSignals = (input.stageSignals ?? []).map(s => ({ ...s, phrases: s.phrases.map(p => norm(p).trim()) }));
  let state: EngineState = {
    version: 1, clientId: client.id, sessionId: input.sessionId ?? "",
    scores: Object.fromEntries(useCases.map(u => [u.id, newScore()])),
    persons: [], lineSpeakers: {}, processedLineIds: [],
    hint: null, headcountSeen: false, selections: copy(input.suggestions ?? []),
    clientLines: 0, context: [], heard: [], stageVotes: {},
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
  function setRole(p: PersonState, role: string) {
    p.person.role = role;
    p.person.decisionMaker = isDecisionMaker(role);
    if (p.person.team === "other" || !p.person.team) {
      p.person.team = vocab.teams.find(t => t.phrases.some(ph => has(norm(role), ph)))?.id
        ?? (p.person.decisionMaker ? "leadership" : "other");
    }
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
      // A named speaker who says what they do: "I run operations", "I'm the founder".
      if (!p.person.role) {
        const own = SELF_ROLE.map(re => re.exec(line.text)).find(Boolean);
        if (own) {
          const leads = /lead|run|head|manag|own|charge/i.test(own[1] ?? "");
          setRole(p, `${own[2].trim().toLowerCase()}${leads && own[1] ? " lead" : ""}`);
        }
      }
    }
    for (const { re, name: ni, role: ri, self, lead, verb } of PEOPLE_PATTERNS) {
      for (const m of line.text.matchAll(re)) {
        const name = m[ni];
        if (NOT_NAMES.has(name)) continue;
        const leads = lead || (!!verb && /lead|head|run|manag|charge|responsible/i.test(m[verb]));
        const raw = ri ? m[ri].trim().replace(/\s+(department|team|side)$/i, "").toLowerCase() : "";
        const role = raw ? `${raw}${leads ? " lead" : ""}` : "";
        // The call knows who is talking: an introduction describes that speaker, whatever name
        // they say. Names said into one shared microphone are the only way to tell people apart.
        if (self && line.speakerId) {
          const speaker = state.persons.find(p => p.person.id === line.speakerId);
          if (speaker && !speaker.person.role && role) setRole(speaker, role);
          continue;
        }
        const existing = state.persons.find(p => p.person.name.split(/\s+/)[0] === name);
        const team = vocab.teams.find(t => t.phrases.some(ph => has(norm(role), ph)))?.id
          ?? (isDecisionMaker(role) ? "leadership" : "other");
        const person = existing ?? ensurePerson(name.toLowerCase(), name, role, team);
        if (existing && !existing.person.role && role) setRole(existing, role);
        if (self) person.person.spoke = true;
        addMention(person.person, line);
      }
    }
    // Speakers become known only when they first speak, not from the replay metadata list.
    const words = new Set(line.text.match(/[\p{L}\p{M}]+/gu) ?? []);
    for (const p of state.persons) {
      if (words.has(p.person.name.split(/\s+/)[0])) addMention(p.person, line);
    }
  }

  /**
   * Who should own a card: whoever said the strongest quote. With mic captions the speaker is
   * unknown, so it is a person named in that quote, else someone from the use case's teams.
   */
  function ownerFor(u: UseCase, s: EngineState["scores"][string]): string | null {
    if (!s.best) return null;
    const speaker = state.lineSpeakers[s.best.lineId];
    if (speaker) return speaker;
    const lineId = s.best.lineId;
    const named = state.persons.find(p => p.person.mentions.some(m => m.lineId === lineId
      && (m.sessionId ?? state.sessionId) === state.sessionId));
    if (named) return named.person.id;
    const team = state.persons
      .filter(p => u.teams.includes(p.person.team))
      .sort((a, b) => Number(b.person.decisionMaker) - Number(a.person.decisionMaker))[0];
    return team?.person.id ?? null;
  }
  function suggestion(u: UseCase): RankedSuggestion {
    const s = state.scores[u.id];
    // What was said leads; the client profile (tools, stage) only breaks near-ties.
    const age = s.last === undefined ? Infinity : (state.clientLines ?? 0) - s.last;
    const recent = age === 0 ? 3 : age < RECENT_LINES ? 1 : 0;
    return {
      useCaseId: u.id,
      score: 3 * s.hits + (s.soft ?? 0) + 2 * s.pains.length
        + 2 * Math.min(3, (s.tools ?? []).length) + Math.min(2, (s.teams ?? []).length) + recent
        + (u.tools.some(t => client.tools.includes(t)) ? 1 : 0)
        + (client.stageId !== null && u.stages.includes(client.stageId) ? 1 : 0),
      hits: s.hits, firstT: s.firstT, evidence: copy(s.evidence),
      strongestEvidence: copy(s.best),
      ownerPersonId: ownerFor(u, s),
    };
  }
  function ranking(): RankedSuggestion[] {
    const dismissed = new Set(state.selections.filter(s => s.status === "dismissed").map(s => s.useCaseId));
    return useCases.filter(u => state.scores[u.id].hits + (state.scores[u.id].soft ?? 0) > 0 && !dismissed.has(u.id))
      .map(suggestion)
      .sort((a, b) => b.score - a.score || b.hits - a.hits
        || (a.firstT ?? Infinity) - (b.firstT ?? Infinity)
        || a.useCaseId.localeCompare(b.useCaseId));
  }
  /** Ids of the cards that ranking() would show, without building them (cheap, for each line). */
  function visibleIds(): Set<string> {
    const dismissed = new Set(state.selections.filter(x => x.status === "dismissed").map(x => x.useCaseId));
    return new Set(useCases.filter(u => state.scores[u.id].hits + (state.scores[u.id].soft ?? 0) > 0
      && !dismissed.has(u.id)).map(u => u.id));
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
  /**
   * A headcount ("about 60 people") gives the stage and wins over everything else. Without one,
   * two different phrases that point to the same stage ("first paying customers", "a couple of
   * freelancers", "department heads") give a stage too.
   */
  function updateStage(line: LineIn, n: string) {
    const kind = (id: StageId) => (id === client.stageId ? "confirm" : "switch") as StageHint["kind"];
    if (!state.headcountSeen) {
      const headcount = firstHeadcount(line.text);
      if (headcount) {
        state.headcountSeen = true;
        const stage = stages.find(s => s.headcountMin !== null
          && s.headcountMin <= headcount.n && (s.headcountMax === null || headcount.n <= s.headcountMax));
        if (stage) state.hint = {
          stageId: stage.id, lineId: line.id, quote: line.text, resolved: false,
          headcount: headcount.n, matchedWords: headcount.matchedWords,
          kind: kind(stage.id), basis: "headcount",
        };
        return;
      }
    }
    if (state.hint || state.headcountSeen) return;
    state.stageVotes = state.stageVotes ?? {};
    const votes = state.stageVotes;
    for (const signal of stageSignals) {
      const heard = signal.phrases.filter(ph => has(n, ph));
      if (!heard.length) continue;
      const all = [...new Set([...(votes[signal.stageId] ?? []), ...heard])];
      votes[signal.stageId] = all;
      if (all.length >= 2) {
        const span = phraseSpans(line.text, heard[0])[0];
        state.hint = {
          stageId: signal.stageId, lineId: line.id, quote: line.text, resolved: false,
          headcount: null, matchedWords: span ? line.text.slice(span.start, span.end) : heard[0],
          kind: kind(signal.stageId), basis: "signals",
        };
        return;
      }
    }
  }
  function addLine(line: LineIn): LineResult {
    if (processed.has(line.id)) return { matches: [], newSuggestionIds: [] };
    processed.add(line.id);
    state.processedLineIds.push(line.id);
    const said = keywords(line.text);
    const context = new Set(state.context ?? []);
    // The consultant's question is context for the answer, but never evidence on its own.
    state.context = said;
    if (line.isConsultant) return { matches: [], newSuggestionIds: [] };
    state.lineSpeakers[line.id] = line.speakerId;
    const lineNo = (state.clientLines ?? 0) + 1;
    state.clientLines = lineNo;
    const before = visibleIds();
    const n = norm(line.text);
    const detections: { phrase: string; kind: MatchKind; ref: string }[] = [];
    const painsHere: string[] = [];
    const teamsHere: string[] = [];
    const toolsHere: string[] = [];
    for (const kind of ["pain", "tool", "team"] as const) {
      const terms = kind === "pain" ? vocab.pains : kind === "tool" ? toolTerms : vocab.teams;
      for (const term of terms) {
        const phrases = term.phrases.filter(ph => has(n, ph));
        if (!phrases.length) continue;
        (kind === "pain" ? painsHere : kind === "tool" ? toolsHere : teamsHere).push(term.id);
        for (const phrase of phrases) detections.push({ phrase, kind, ref: term.id });
      }
    }
    state.heard = [...new Set([...(state.heard ?? []), ...toolsHere])];
    state.heardPains = [...new Set([...(state.heardPains ?? []), ...painsHere])];
    state.heardTeams = [...new Set([...(state.heardTeams ?? []), ...teamsHere])];
    // Keyword overlap per use case: rare shared words count more; the previous line counts half.
    const overlap = new Map<string, { score: number; words: string[] }>();
    for (const w of said) {
      for (const id of index.get(w) ?? []) {
        const o = overlap.get(id) ?? { score: 0, words: [] };
        o.score += idf(w);
        o.words.push(w);
        overlap.set(id, o);
      }
    }
    for (const w of context) {
      if (said.includes(w)) continue;
      for (const id of index.get(w) ?? []) {
        const o = overlap.get(id);
        if (o) o.score += idf(w) / 2;
      }
    }
    const originalWords = line.text.match(/[\p{L}\p{N}'’]+/gu) ?? [];
    for (const u of useCases) {
      const trig = [...new Set(u.triggers)].filter(t => has(n, t));
      const pn = u.pains.filter(p => painsHere.includes(p));
      const tools = toolsHere.filter(id => fitsTool(u, id));
      const o = overlap.get(u.id);
      const keywordHit = !!o && o.words.length >= 2 && o.score >= KEYWORD_MIN;
      // Naming a tool the use case runs on, while talking about its job, also counts.
      // A tool the use case names, plus one fairly specific word about its job. (A tool that only
      // shares the category needs a full keyword match.)
      const toolHit = tools.some(id => u.tools.includes(id)) && !!o && o.score >= 3;
      // A strong keyword match (twice the minimum) counts like two trigger phrases.
      const lineHits = trig.length
        || (keywordHit && o.score >= 2 * KEYWORD_MIN ? 2 : keywordHit ? 1 : 0);
      // A tool-only match shows the card but counts less than a described job.
      const soft = !lineHits && toolHit ? 1 : 0;
      for (const phrase of trig) detections.push({ phrase, kind: "trigger", ref: u.id });
      if (!trig.length && (keywordHit || soft) && o) {
        const shared = new Set(o.words);
        for (const word of new Set(originalWords.filter(w => shared.has(stem(norm(w).trim()))))) {
          detections.push({ phrase: word.toLowerCase(), kind: "trigger", ref: u.id });
        }
      }
      if (!lineHits && !soft && !pn.length && !tools.length) continue;
      const s = state.scores[u.id];
      s.hits = Math.min(6, s.hits + lineHits);
      if (soft) s.soft = Math.min(3, (s.soft ?? 0) + 1);
      s.pains = [...new Set([...s.pains, ...pn])];
      s.tools = [...new Set([...(s.tools ?? []), ...tools])];
      s.teams = [...new Set([...(s.teams ?? []), ...teamsHere.filter(t => u.teams.includes(t))])];
      s.last = lineNo;
      if (s.firstT === null) s.firstT = line.t;
      const keywordRef = o && (keywordHit || soft)
        ? originalWords.filter(w => o.words.includes(stem(norm(w).trim()))).slice(0, 3).join(" ").toLowerCase()
        : undefined;
      const ev = {
        lineId: line.id, quote: line.text,
        ref: trig[0] ?? keywordRef ?? tools[0] ?? pn[0],
        // The client's own words for the job (a trigger phrase) make the best quote for the card.
        weight: (trig.length ? 4 * trig.length : 3 * lineHits) + soft + 2 * pn.length + 2 * tools.length,
      };
      s.evidence.push(ev);
      if (s.evidence.length > 5) s.evidence.shift();
      if (!s.best || ev.weight > s.best.weight) s.best = copy(ev);
    }
    updatePeople(line, n);
    updateStage(line, n);
    return {
      matches: highlights(line.text, detections),
      newSuggestionIds: ranking().map(r => r.useCaseId).filter(id => !before.has(id)),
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
    toolsHeard: () => [...(state.heard ?? [])],
    heard: () => ({
      tools: [...(state.heard ?? [])],
      teams: [...(state.heardTeams ?? [])],
      pains: [...(state.heardPains ?? [])],
    }),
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
  const label = (id: string) => input.vocab.tools.find(t => t.id === id)?.label ?? id;
  // A new client with no tools yet: name the use case's usual tools as options.
  const fallback = useCase.tools.slice(0, 3).map(label);
  // Viktor works in Slack or Microsoft Teams: a client on Teams (and not Slack) gets Teams drafts.
  const chat = input.client.tools.includes("microsoft-teams") && !input.client.tools.includes("slack")
    ? "Microsoft Teams"
    : null;
  const values: Record<string, string> = {
    "client.name": input.client.name,
    "client.tools": tools.length
      ? englishList(tools.map(label))
      : fallback.length > 1
        ? `${fallback.slice(0, -1).join(", ")} or ${fallback.at(-1)}`
        : fallback[0] ?? "your tools",
    "owner.firstName": owner?.name.trim().split(/\s+/)[0] || "team",
    "consultant.name": "Wiktor",
    "useCase.title": useCase.title, "useCase.summary": useCase.summary,
    "useCase.firstStep": useCase.firstStep, "useCase.id": useCase.id,
    team: input.vocab.teams.find(t => t.id === useCase.teams[0])?.label ?? useCase.teams[0] ?? "Other",
  };
  const fill = (text: string) => {
    const filled = text.replace(/\{\{([^{}]+)\}\}/g, (raw, key: string) => values[key] ?? raw);
    return chat ? filled.replace(/\bSlack\b/g, chat) : filled;
  };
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
