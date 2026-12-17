# 05 Matching engine

The engine turns each new transcript line into: updated suggestion scores with evidence, people and stances, and stage hints. It is one plain module (`engine.ts`) with no UI and no network code, so it can be unit-tested and later moved behind Viktor's API unchanged.

It runs in the browser on every final transcript line, synchronously, in well under 10 ms for the 33 seed use cases.

## Inputs and outputs

```ts
interface EngineInput {
  client: Client;                 // tools, pains, stageId
  vocab: Vocab;
  useCases: UseCase[];
  stages: Stage[];
}
interface LineIn { id: string; speakerId: string|null; speakerLabel: string; isConsultant: boolean; t: number; text: string; }

createEngine(input: EngineInput): {
  addLine(line: LineIn): LineResult;     // call once per final line, in order
  ranking(): RankedSuggestion[];          // all use cases with at least one trigger hit, best first
  people(): PersonDraft[];
  stageHint(): StageHint|null;
  snapshot(): EngineState;                // serialisable, to restore after reload
  restore(state: EngineState): void;
}
interface LineResult { matches: TranscriptLine["matches"]; newSuggestionIds: string[]; }
interface RankedSuggestion { useCaseId: string; score: number; hits: number; firstT: number; evidence: { lineId: string; quote: string; ref: string; weight: number }[]; }
```

## 1. Normalise

```ts
const norm = (s: string) =>
  " " + s.toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[^\p{L}\p{N}'&\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim() + " ";
const has = (n: string, phrase: string) => n.includes(" " + phrase.toLowerCase() + " ");
```

Phrases match whole words only, because both sides are padded with spaces. "reminder" does not match "reminders"; list both forms in the seed when both matter.

## 2. Only the client's words count

Lines spoken by the consultant (`isConsultant: true`) are shown in the transcript but never scored, never highlighted (`addLine` returns `matches: []`), and never used for stance, mentions or stage hints. Evidence must come from the client.

## 3. Score each use case

State per use case: `hits` (trigger hits so far, capped at 6), `pains` (set of the use case's pain ids heard so far), `firstT`, `evidence[]`.

For each client line:

1. `painsHere` = vocab pains with any phrase in the line.
2. For each use case: `trig` = its triggers found in the line (each distinct trigger counts once per line); `pn` = its pains found in `painsHere`.
3. If `trig` or `pn` is non-empty: `hits = min(6, hits + trig.length)`; add `pn` to `pains`; set `firstT` if unset; push evidence `{ lineId, quote: line.text, ref: trig[0] ?? pn[0], weight: 3*trig.length + 2*pn.length }`. Keep the last 5 evidence items.

Score:

```
score = 3 × hits
      + 2 × (number of the use case's pains heard)
      + min(3, number of the use case's tools the client uses)
      + 2 if the client's stage is in the use case's stages
```

A use case is **visible** only when `hits ≥ 1`. Pains and tools raise the score but never make a card appear on their own.

Ranking order: score desc, then hits desc, then `firstT` asc, then id asc. Dismissed ones are removed. The panel shows 6 cards in total: pinned ones first (in pin order), then unpinned ones by rank until there are 6. "More that fit" lists the next 6 unpinned ones by rank. Suggestions already moved to the Work board (`proposed`, `agreed`, `started`) stay on the panel as pinned cards with a small "On the board" label.

**Strongest evidence** (the quote on the card): the evidence item with the highest weight; on a tie, the earliest.

## 4. Highlights in the transcript

For each trigger, tool phrase, pain phrase and team phrase that matched a client line, find it in the original text case-insensitively (allow any run of spaces or punctuation between its words) and return `{ start, end, kind, ref }`. If it can't be found in the original text, skip the highlight. Overlapping highlights merge into one; the tooltip lists everything it matched.

## 5. People

- **Speakers:** in replay, each non-consultant speaker becomes a person on their first line, with name, role and team from `demo-call.json`. In mic mode, the speaker is unknown unless the consultant taps a name on the line (the line's speaker menu lists known people plus "New person…").
- **Mentioned people,** matched on the original text:
  - Pattern A: `/\b([A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźż]+), our ([a-z ]{3,40}?)(?=[,.]|$)/` → "Kasia, our customer service lead," gives name Kasia, role "customer service lead".
  - Pattern B: `/\b[Oo]ur ([a-z ]{3,40}?), ([A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźż]+)\b/` → "Our warehouse manager, Bartek" gives name Bartek, role "warehouse manager".
  - The team is the first vocab team whose phrase appears in the role; otherwise "other".
  - Ids: lowercase first name (`kasia`, `bartek`). A name already known adds a mention instead of a new person.
- **Mentions of known people:** any word in a client line equal to the first name of a person already known at that moment (case-sensitive) adds a mention to that person. So "Tomasz" in `l03` adds nothing, because Tomasz first speaks in `l04`.
- **People belong to the client, not the session.** The engine merges into the client's existing Person records by id: it adds new people and new mentions (deduplicated by session and line id), updates engine-set stances, and never touches fields the consultant edited (stance with `stanceSource: "consultant"`, `gains`, `concerns`, `nextMove` once edited).
- **Stance** per person who spoke: +1 for each champion phrase, −1 for each sceptic phrase, over all their lines. Total > 0 champion, < 0 sceptic, 0 neutral. People only mentioned: unknown. Once the consultant sets a stance (`stanceSource: "consultant"`), the engine never changes it.
  - Champion phrases: "would love", "that would be great", "that would be huge", "exactly", "finally", "game changer", "love that".
  - Sceptic phrases: "not sure", "don't trust", "made things up", "tried a chatbot", "we tried", "worried", "waste of time", "sceptical", "skeptical", "doesn't work".
- **Prefill:** `concerns` = the person's line with the lowest stance total (sceptics only); `gains` = "Could gain: " + titles of visible suggestions whose strongest evidence they spoke (max 2).
- **Decision makers** (People map top row): role contains CEO, COO, CFO, founder, owner, director or head (case-insensitive, whole word).

## 6. Stage hint

On client lines, find a headcount: `/\b(?:about|around|roughly|nearly|almost|over|under|some)?\s*(\d{1,4})\s+(?:people|staff|employees)\b(?!\s+in\b)/i` or `/\bteam of (\d{1,4})\b/i`. Number words twenty to ninety and "a hundred" also count (map them to digits first). Only the first headcount in a session creates a hint.

Map the number to a stage with `stages.json` (`headcountMin ≤ n ≤ headcountMax`). Same as the client's stage → confirm hint; different → switch hint (see `02-screens.md`).

## 7. Draft templates

Placeholders in drafts are filled when shown on the Work board:

| Placeholder | Value |
| --- | --- |
| `{{client.name}}` | Client name |
| `{{client.tools}}` | Labels of the use case's tools the client uses, joined "A, B and C"; if none, all client tools |
| `{{owner.firstName}}` | First name of the card's owner; if no owner, "team" |
| `{{consultant.name}}` | "Wiktor" |
| `{{useCase.title}}`, `{{useCase.summary}}`, `{{useCase.firstStep}}`, `{{useCase.id}}` | From the use case |
| `{{team}}` | Label of the use case's first team |

When a use case has `skillOutline: null`, use:

```
Skill: {{useCase.id}}
- What Viktor does: {{useCase.summary}}
- Tools: {{client.tools}}
- First step: {{useCase.firstStep}}
- Approval: a person at {{client.name}} approves anything sent outside the company
- Output: a post in the {{team}} channel in Slack
```

When `slackIntro` is null, use:

```
Hi {{owner.firstName}}, we're starting with Viktor on one thing for {{team}}: {{useCase.title}}. {{useCase.summary}} First step: {{useCase.firstStep}} Reply here with any questions.
```

The **owner** of a work card defaults to the speaker of its strongest evidence.

## 8. Unit tests (must pass)

Run the whole `demo-call.json` through the engine with the Northbeam client from `demo-client.json`. These results were computed from the seed files with the rules above.

1. No suggestion is visible before line `l03` (t = 18). After `l03`, `live-revenue-board` is rank 1 (`sheet-watch` also becomes visible, at rank 2, from "google sheet").
2. Consultant lines (`l01`, `l05`, ...) produce no matches.
3. Final ranking, top 7, with scores:

   | Rank | Use case | Score | Hits | Strongest evidence |
   | --- | --- | --- | --- | --- |
   | 1 | live-revenue-board | 27 | 6 | l03 |
   | 2 | meeting-follow-ups | 26 | 6 | l07 |
   | 3 | shopify-late-orders | 26 | 6 | l35 |
   | 4 | xero-overdue-reminders | 25 | 6 | l20 |
   | 5 | hubspot-stale-contacts | 24 | 6 | l27 |
   | 6 | staff-onboarding-skill | 24 | 6 | l30 |
   | 7 | customer-service-triage | 22 | 5 | l11 |

   The demo depends on ranks 1 to 4 staying as they are. If an edit to the seed changes this table, update this test and tell Wiktor.
4. After `l35`, the visible top 6 are, in order: live-revenue-board, meeting-follow-ups, shopify-late-orders, hubspot-stale-contacts, staff-onboarding-skill, customer-service-triage. (`xero-overdue-reminders` re-enters at rank 4 after `l36`.)
5. Stage hint after `l02`: 60 people → stage 8, same as the client → confirm hint with the matched words "about 60 people" (the banner quotes the full sentence from `l02`).
6. People after the full call: anna (champion, decision maker), tomasz (champion, decision maker), marta (champion), piotr (sceptic, concern = line `l23`), kasia (unknown, customer-service, from `l13`), bartek (unknown, warehouse, from `l15`, mentioned again in `l31`).
7. "Let's get to work" with nothing pinned proposes `live-revenue-board` (owner anna) and `meeting-follow-ups` (owner anna).
8. `snapshot()` then `restore()` on a fresh engine gives the same ranking and people.

## Reference implementation of the scoring core

Use this as the starting point; it produced the table above.

```js
function createScorer({ vocab, useCases, client }) {
  const norm = s => " " + s.toLowerCase().replace(/[‘’]/g, "'")
    .replace(/[^\p{L}\p{N}'&\s-]/gu, " ").replace(/\s+/g, " ").trim() + " ";
  const has = (n, p) => n.includes(" " + p.toLowerCase() + " ");
  const st = Object.fromEntries(useCases.map(u => [u.id, { hits: 0, pains: new Set(), firstT: null, ev: [] }]));
  function addLine(line) {
    if (line.isConsultant) return;
    const n = norm(line.text);
    const painsHere = vocab.pains.filter(p => p.phrases.some(ph => has(n, ph))).map(p => p.id);
    for (const u of useCases) {
      const trig = u.triggers.filter(t => has(n, t));
      const pn = u.pains.filter(p => painsHere.includes(p));
      if (!trig.length && !pn.length) continue;
      const s = st[u.id];
      s.hits = Math.min(6, s.hits + trig.length);
      pn.forEach(p => s.pains.add(p));
      if (s.firstT === null) s.firstT = line.t;
      s.ev.push({ lineId: line.id, quote: line.text, ref: trig[0] ?? pn[0], weight: 3 * trig.length + 2 * pn.length });
      if (s.ev.length > 5) s.ev.shift();
    }
  }
  function score(u) {
    const s = st[u.id];
    const tools = Math.min(3, u.tools.filter(t => client.tools.includes(t)).length);
    return 3 * s.hits + 2 * s.pains.size + tools + (u.stages.includes(client.stageId) ? 2 : 0);
  }
  function ranking() {
    return useCases.filter(u => st[u.id].hits > 0)
      .map(u => ({ useCaseId: u.id, score: score(u), hits: st[u.id].hits, firstT: st[u.id].firstT, evidence: st[u.id].ev }))
      .sort((a, b) => b.score - a.score || b.hits - a.hits || a.firstT - b.firstT || a.useCaseId.localeCompare(b.useCaseId));
  }
  return { addLine, ranking };
}
```

Note: the evidence list keeps the last 5 items, so compute the strongest evidence over every item seen (keep a separate `best` field updated on each push), not only the last 5.

## Replay clock

- The replay keeps `callTimeSec`. A timer ticks every 250 ms of wall time and adds `0.25 × speed` to it. Every line whose `t ≤ callTimeSec` that hasn't been added is added, in order.
- Use `requestAnimationFrame` or a 250 ms interval; on tab hide, keep going (catch up on visibility return by adding all due lines at once, with entrance animations skipped).

## Mic mode (browser captions)

- Use `window.SpeechRecognition || window.webkitSpeechRecognition`, `continuous = true`, `interimResults = true`, `lang = "en-US"`.
- Interim results show greyed in the transcript; each final result becomes a line (speaker unknown, `t` = seconds since start) and goes through `addLine`.
- On `onend` while still recording, restart recognition automatically (Chrome stops after silence).
- Show the browser's permission prompt only after the consultant presses "Start captions". If permission is denied: toast "Microphone blocked. Use Replay demo call instead."
