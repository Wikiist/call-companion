# 04 Data model

Two kinds of data:

- **Seed data** (read-only in the app): stages, vocab, use cases, intake questions, the demo call. Loaded from `assets/*.json` at build time and bundled with the front end, so the replay and matching work with no network calls.
- **Working data** (read-write): clients, intake answers, call sessions, transcript lines, suggestions, people, draft edits. Stored in the Space's database, one row per record. The front end keeps an in-memory copy and writes changes through (debounced 400 ms for text fields).

Types below are TypeScript. Field names are the exact names to use in code and database.

## Seed types

```ts
type StageId = 1|2|3|4|5|6|7|8|9|10;

interface Stage {
  id: StageId;
  name: string;              // "Getting organised"
  size: string;              // "50 to 99 staff"
  headcountMin: number|null; // null for founder-only stages 1 to 3
  headcountMax: number|null; // null = no upper bound
  blockers: string;
  needs: string;
  valueFraming: string;
  openingQuestions: [string, string, string];
}

interface Vocab {
  teams: VocabTerm[];  // id like "sales"
  tools: VocabTerm[];  // id like "hubspot"
  pains: VocabTerm[];  // id like "manual-reporting"
}
interface VocabTerm {
  id: string;
  label: string;       // shown in UI
  phrases: string[];   // lowercase phrases that detect this term in transcript text
}

type ProofType = "customer-story" | "viktor-page" | "consultant-idea";

interface UseCase {
  id: string;                 // kebab-case, stable
  title: string;
  summary: string;            // what Viktor does, 1 to 2 sentences
  teams: string[];            // vocab team ids
  tools: string[];            // vocab tool ids
  stages: StageId[];
  pains: string[];            // vocab pain ids
  triggers: string[];         // lowercase phrases that signal this use case in a call
  proof: {
    type: ProofType;
    customer: string|null;    // "TWL"
    stat: string|null;        // exact words from the source, or null
    url: string|null;         // source page; null only for consultant-idea
  };
  firstStep: string;
  drafts: {
    viktorPrompt: string;     // may contain placeholders
    skillOutline: string|null;
    slackIntro: string|null;
  };
}

interface IntakeQuestion {
  id: string;
  text: string;
  options: string[];          // quick replies; may be empty
  fills: { field: ClientField; parse: "number"|"text"|"tools"|"teams"|"pains" } | null;
  showIf: string|null;        // simple expression on the client, see intake-questions.json
}

interface DemoCall {
  id: string;
  clientId: string;
  title: string;
  durationSec: number;
  speakers: { id: string; name: string; role: string; team: string; isConsultant: boolean }[];
  lines: { id: string; speakerId: string; t: number; text: string }[]; // t = seconds from call start
}
```

When a use case has no `skillOutline` or `slackIntro` in the seed, the Work board generates them from templates in `05-matching-engine.md` (section "Draft templates").

## Working types

```ts
type ClientField = "name"|"headcount"|"industry"|"website"|"country"|"tools"|"teams"|"pains"|"notes";

interface Client {
  id: string;                 // "northbeam" for the demo client, else uuid
  isDemo: boolean;
  name: string;
  headcount: number|null;
  industry: string;
  website: string;
  country: string;
  tools: string[];            // vocab tool ids
  teams: string[];            // vocab team ids
  pains: string[];            // vocab pain ids, ordered by priority
  notes: string;
  stageId: StageId|null;
  stageConfirmed: boolean;
  createdAt: string; updatedAt: string; // ISO
}

interface IntakeAnswer {
  id: string; clientId: string; questionId: string;
  answer: string; skipped: boolean; createdAt: string;
}

interface CallSession {
  id: string; clientId: string;
  source: "replay"|"mic";
  demoCallId: string|null;
  state: "running"|"paused"|"stopped";
  callTimeSec: number;        // position in the call, drives the clock
  nextLineIndex: number;      // replay position
  speed: 1|2|4;
  stageHint: { stageId: StageId; lineId: string; quote: string; resolved: boolean } | null;
  startedAt: string; updatedAt: string;
}

interface TranscriptLine {
  id: string;                 // for replay: the demo line id; for mic: uuid. Unique per session: the database key is (sessionId, id)
  sessionId: string;
  speakerId: string|null;     // person id or null for unknown
  speakerLabel: string;       // shown name
  t: number;                  // seconds from call start
  text: string;
  matches: { start: number; end: number; kind: "trigger"|"tool"|"pain"|"team"; ref: string }[];
}

type SuggestionStatus = "new"|"pinned"|"dismissed"|"proposed"|"agreed"|"started";

interface Suggestion {
  id: string; sessionId: string|null; clientId: string; // sessionId null when pinned from the Library outside a call
  useCaseId: string;
  score: number;
  status: SuggestionStatus;
  pinnedAt: string|null;
  firstSeenAt: number|null;   // call time when it first entered the top 6
  evidence: { lineId: string; quote: string; ref: string }[];  // newest last, max 5 kept
  ownerPersonId: string|null;
  boardOrder: number|null;
  draftEdits: { viktorPrompt?: string; skillOutline?: string; slackIntro?: string };
}

type Stance = "champion"|"neutral"|"sceptic"|"unknown";

interface Person {
  id: string; clientId: string;
  name: string;               // first name or full name as heard
  role: string;
  team: string;               // vocab team id, or "other" when the role names no team
  spoke: boolean;
  stance: Stance;
  stanceSource: "engine"|"consultant";
  gains: string; concerns: string; nextMove: string;
  mentions: { lineId: string; quote: string; t: number }[];
  reportsTo: string|null;     // person id
}
```

## Relations

Client 1→n IntakeAnswer, CallSession, Person, Suggestion. CallSession 1→n TranscriptLine, Suggestion. Suggestion n→1 UseCase (seed), n→1 Person (owner). Delete a client → delete all its records.

## Persistence rules

- Writes go to the Space database. When a write fails, keep the in-memory state, show a quiet toast "Couldn't save. Retrying…" and retry with backoff (1 s, 3 s, 10 s).
- The live call never waits on the database: the matcher works on memory and saves in the background.
- One running session per client. Starting a new replay when a stopped session exists asks: "Start a new call? The previous transcript stays in history." (Keep old sessions; the Live call shows the latest.)

## Seed import and reset

- First load with an empty database: create the demo client from `assets/demo-client.json` (id `northbeam`, `isDemo: true`) with its intake profile and stage 8 confirmed. Create no session; the consultant presses Replay.
- **Reset demo** (sidebar): delete all working data, then run the first-load import again. Same result every time.
- Preview and Production databases are seeded separately with the same import.

## Ids

Use the seed ids exactly. Demo people ids are the demo call's speaker ids (`anna`, `tomasz`, `marta`, `piotr`) and, for people only mentioned, the ids given in `05-matching-engine.md` (`kasia`, `bartek`).
