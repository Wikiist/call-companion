# 02 Screens

Component names in **bold** are specified in `03-design-system.md`. Data fields are in `04-data-model.md`. Copy in quotes is exact UI text.

## App shell

```
┌───────────────┬──────────────────────────────────────────────────────────┐
│ Sidebar 248px │ Top bar 64px: screen title · client switcher · actions   │
│               ├──────────────────────────────────────────────────────────┤
│ Call Companion│                                                          │
│ for Viktor    │  Content area                                            │
│ consultants   │  padding 32px, max content width 1280px, centred         │
│               │                                                          │
│ ○ Library     │                                                          │
│ ○ Clients     │                                                          │
│ ─ Northbeam ─ │                                                          │
│ ○ Intake      │                                                          │
│ ● Live call   │                                                          │
│ ○ Work board  │                                                          │
│ ○ People map  │                                                          │
│               │                                                          │
│ tagline       │                                                          │
│ footer label  │                                                          │
└───────────────┴──────────────────────────────────────────────────────────┘
```

- **Sidebar** (`--c-bg-subtle`, right border `--c-line`). Top: app name in `h3`, subtitle in `small` `--c-ink-2`. Nav group 1: Library, Clients. A divider labelled with the active client's name in `micro` uppercase, then client nav: Intake, Live call, Work board, People map. With no active client, the client group shows "Pick a client" and its items are disabled.
- Live call nav item shows a pulsing 8px `--c-accent` dot while a call session is running (on any screen).
- Work board nav item shows a count badge of pinned suggestions.
- Bottom of sidebar: tagline "Listen first. Start from proof." in `small` `--c-ink-2`; under it the footer label "Concept, built with Viktor. Not an official Viktor product." in `micro` `--c-ink-3`; under it a text button "Reset demo" (opens a **Confirm dialog**: "Reset all data to the demo seed? Your edits will be lost." → "Reset" / "Cancel").
- **Top bar** (transparent over `--c-bg`, bottom border `--c-line`): screen title `h1` left; on client screens a **Client switcher** (client name + stage chip + chevron, opens a menu of clients); right side holds the screen's main action buttons.
- Keyboard: `g l` Library, `g c` Clients, `g i` Intake, `g v` Live call, `g w` Work board, `g p` People map. `?` opens a shortcuts sheet. Shortcuts ignored while typing in an input.

## Routes

| Route | Screen |
| --- | --- |
| `/` | Redirect to `/clients/northbeam/live` when the demo client exists, else `/library` |
| `/library` | Library |
| `/library/:useCaseId` | Library with the use-case drawer open |
| `/clients` | Clients |
| `/clients/:clientId/intake` | Intake |
| `/clients/:clientId/live` | Live call |
| `/clients/:clientId/board` | Work board |
| `/clients/:clientId/people` | People map |

Below 1100 px viewport width: a centred notice "Call Companion is built for a laptop screen. Make the window wider." over the app.

---

## 1. Library

**Purpose:** start every call from proof. Browse and filter use cases.

**Layout:** top bar title "Library", right action **Button** secondary "Copy library link". Under the top bar, a **Filter bar** (sticky, `--c-bg`, 64px tall):

1. **Stage selector** compact variant: 10 **Stage chips** in one row ("1 Idea" ... "10 Next big bet") plus an "All stages" chip at the start. Single select. Default: the active client's stage if one is set, else All.
2. Team filter: **Chip group**, multi-select, values from `vocab.json` teams.
3. Tool filter: **Combobox** with multi-select chips, values from `vocab.json` tools.
4. Search input (240px, magnifier icon, placeholder "Search use cases"), matches title, summary, tools, customer. `/` focuses it.
5. Right end: result count in `small` `--c-ink-2`, for example "26 of 33".

**Grid:** responsive, 3 columns at 1280 content width, 24px gap. Each item is a **Use-case card**:

- Top row: team chips (max 2, then "+1") and, right-aligned, a **Proof badge**: "Customer story" (`--c-accent-soft`), "Viktor page" (`--c-bg-subtle` with border) or "Consultant idea" (`--c-peach-soft`).
- Title `h3`, 2 lines max with ellipsis.
- Summary `body` `--c-ink-2`, 3 lines max.
- Proof line (only when a stat exists): the stat in `body-strong`, the customer in `small` `--c-ink-2`, for example **"12 scheduled workflows in 15 days"** TWL.
- Bottom row: tool chips (icons not needed, text only, max 3 then "+n") and stage text in `micro`, with consecutive stages written as ranges: "Stages 5 to 8", "Stages 1, 5 to 10".
- Whole card is clickable → opens the **Use-case drawer**. Hover: border `--c-line-strong`, translateY(-1px), 150 ms.

**Use-case drawer** (right side, 560px, `--c-bg-raised`, `--s-pop`, overlay `rgba(26,24,43,0.24)`; Esc or overlay click closes; URL updates to `/library/:id`):

- Header: title `h2`, proof badge, close button.
- Sections with `micro` uppercase labels: "What Viktor does" (summary), "Proof" (stat as a pull quote in `h3`, customer, **Source link** "Read on viktor.com ↗" opening a new tab; for a consultant idea: "No public proof yet. A consultant idea to test with the client." and no link), "Fits" (team chips, tool chips, stage chips), "First step" (text), "Drafts" (three **Draft blocks**: "Prompt for Viktor", "Skill outline", "Slack intro"; each with a Copy button; placeholders like `{{client.name}}` shown as soft purple tokens).
- Footer: when a client is active, **Button** primary "Pin for {client name}" (adds a pinned suggestion with status `pinned` and no evidence; toast "Pinned to Northbeam's work board").

**States:** loading → 6 **Skeleton cards**. No results → empty state: line icon, "No use cases match these filters", text button "Clear filters".

**Acceptance:**
- All use cases from `use-cases.json` appear with "All stages" selected and no other filter.
- Picking stage 8 shows only use cases whose `stages` contain 8; the count updates.
- Filters combine with AND across groups and OR within the team group.
- Every source link opens the exact URL from the seed file; consultant ideas show no link.

---

## 2. Clients

**Purpose:** pick or create the client for the call.

**Layout:** title "Clients", right action primary "New client". A **Table** with columns: Client (name + "Demo client, made up" tag when `isDemo`), Stage (stage chip), Headcount, Industry, Last call (relative date or "No calls yet"), and a row menu (Open, Delete). Row click opens the client's Live call when the client has a confirmed stage and at least one tool, team and pain; otherwise its Intake.

**New client:** opens a **Modal** with Name (required), Headcount (number), Industry. Create → goes to Intake.

**Empty state** (when all clients were deleted): "No clients yet" + primary "New client" + text button "Load the demo client".

**Acceptance:** after reset, exactly one row: Northbeam Furniture, stage "8 Getting organised", 60, "Furniture, e-commerce and wholesale".

---

## 3. Intake

**Purpose:** know the client before the call: stage, tools, teams, pains.

**Layout:** two columns, 7 and 5 of a 12-column grid.

**Top band (full width): Stage selector, full variant.** A horizontal row of 10 **Stage chips** connected by a 2px line (`--c-line`), like steps on a track. Under the row, a **Stage card** for the selected stage:

- Title "Stage 8 · Getting organised", size text "50 to 99 staff".
- Two columns: "What usually blocks them" and "What they need most" (from `stages.json`).
- "How to talk about value" one line.
- "Open with" list: the stage's 3 opening questions, each with a copy icon.

Stage logic: when headcount is set, the matching stage chip gets a dashed accent ring and a label "Suggested from headcount". The selected stage is solid accent. The consultant clicks a chip to confirm or change; confirmed state shows a small check in the chip and saves `stageConfirmed: true`. Stage 1 to 3 cannot be suggested from headcount alone (founder-only stages); their chips show a tooltip "Pick from what the founder tells you".

**Left column: Client profile form** (a **Card** with sections, autosaves on blur, "Saved" fade-in text next to the section title for 1.5 s):

- Company: name, headcount, industry, website (optional), country.
- Tools: **Chip picker** from `vocab.json` tools; selected chips are solid.
- Teams: chip picker from `vocab.json` teams.
- Top pains: chip picker from `vocab.json` pains, max 5, with order (first picked = 1).
- Notes: textarea, 6 rows.

**Right column: Intake chat** (a **Card**, full height of the column, min 560px):

- Header: "Intake chat" `h2`, subtitle "Guided questions. Answers fill the profile." `small`.
- Message list: questions from `intake-questions.json` appear as **Chat bubbles** on the left (`--c-bg-subtle`), answers on the right (`--c-accent-soft`).
- Under each question, **Quick reply chips** with its options (from the question's `options`); clicking one answers it. A free-text input at the bottom answers too; "Skip" text button skips.
- When an answer maps to a profile field (per `fills`), that field in the form flashes `--c-accent-soft` for 600 ms.
- The next question is chosen by the rules in `intake-questions.json` (`showIf`). When none are left: a closing bubble "That's enough to start. Open the live call when you're ready." with primary button "Go to live call".
- Typing indicator (three dots, 600 ms) before each new question, for a natural feel.

**Acceptance:**
- Northbeam's seed profile shows: headcount 60, stage 8 suggested and confirmed, tools Slack, Google Workspace, HubSpot, Shopify, Xero; teams Leadership, Sales, Operations, Finance, Customer service, Warehouse; pains as in `demo-client.json`.
- For a new client, answering "How many people work there today?" with "60" sets headcount and moves the suggested stage to 8.
- Reload keeps every answer and field.

---

## 4. Live call (the hero screen)

**Purpose:** listen; let suggestions come to you.

**Header strip** (full width, 72px, radius `--r-lg`): idle state `--c-bg-raised` with border; running state uses `--g-hero` background with white text. Contents left to right:

- Status: idle "Ready" / running a pulsing white dot + "Live" / paused "Paused".
- **Call clock** in `mono` 20px: elapsed call time `mm:ss`.
- Source: "Demo call · Northbeam discovery" or "Microphone (browser captions)".
- Controls: primary CTA "Replay demo call" (`--g-cta`, play icon) when idle; when running: Pause/Resume icon button, **Speed toggle** "1x 2x 4x" (segmented control, default 4x, the demo speed), Stop icon button; secondary button "Start captions" (mic icon; disabled with tooltip "Chrome only" when the Web Speech API is missing).
- Right end: CTA "Let's get to work" (`--g-cta`), enabled once at least one suggestion exists. Click → moves pinned suggestions (or, when none are pinned, the top 2) to status `proposed` and navigates to the Work board.

**Body:** two columns, 7 and 5 of 12, both fill the viewport height below the header (independent scroll).

**Left: Transcript panel** (**Card**, title "Transcript", right of title a toggle "Auto-scroll" on by default):

- Lines as **Transcript lines**: speaker avatar (initials, 28px circle, colour per person from a fixed list of 6 soft tints), speaker name `body-strong` and role `small` `--c-ink-2`, time `mono` `--c-ink-3`, text in `transcript` style.
- Words that matched a trigger, tool or pain get a highlight: `--c-accent-soft` background, 2px radius, padding 0 2px. Hover on a highlight shows a tooltip naming what it matched ("Trigger: weekly report → Live revenue board").
- New lines fade in (opacity 0 → 1, translateY 4px → 0, 200 ms). Auto-scroll keeps the newest line visible; when the consultant scrolls up, auto-scroll pauses and a floating pill "New lines ↓" appears at the bottom.
- Interim caption text (mic mode) shows in `--c-ink-3` italic until final.
- Empty state: centred, a 96px circle with `--g-hero`, headline "Press Replay demo call", text "The call plays line by line. Suggestions appear on the right as people talk."

**Right: Suggestions panel** (**Card**, title "Suggestions", subtitle live count "6 fit so far"):

- A **Stage hint banner** appears at the top when the engine reports a stage hint that differs from the client's stage, or confirms it: "Anna said “we're about 60 people now”: stage 8 fits." (confirm, neutral style) or "Sounds like stage 9. Switch?" with buttons "Switch" / "Keep 8" (differ, `--c-peach-soft`).
- 6 **Suggestion cards** at most, chosen and ordered as `05-matching-engine.md` section 3 says (pinned first, then by rank). Each card:
  - Title `h3`; team chips; **Score dots** (1 to 5 filled dots in `--c-accent`, rest `--c-accent-200`; never a number).
  - "Why": the strongest evidence quote in italics `body`, 2 lines max, with speaker name and time; "+2 more" link expands all quotes. Clicking a quote scrolls the transcript to that line and flashes it.
  - Proof line from the use case (stat + customer) in `small`.
  - Actions: icon buttons Pin (pin icon; pinned state solid accent), Dismiss (x), Open (opens the use-case drawer over the screen).
  - When a card enters the top 6 for the first time: slide in from the right 16px + fade, 220 ms, and a 1.2 s peach glow (`box-shadow: 0 0 0 2px var(--c-peach)` fading out). When order changes: cards animate position (FLIP, 200 ms). Never more than one entrance animation running at the same time; queue them 150 ms apart.
- Below the 6 cards: "More that fit", a collapsed list of the next 6 unpinned suggestions as one-line rows.
- Dismissed suggestions never return in this session; an "Undo" toast for 5 s.
- Empty state: "Suggestions appear here as the call goes on." with three skeleton lines.

**People strip** (bottom of the Transcript card, 56px): avatars of people detected so far, with stance ring colour (champion `--c-good`, neutral `--c-warn`, sceptic `--c-bad`, unknown `--c-line-strong`). New person: avatar pops in (scale 0.8 → 1, 180 ms). Click → People map with that person selected.

**Keyboard on this screen:** Space play/pause, `1` `2` `4` speed, `p` pin the top unpinned suggestion, `w` "Let's get to work".

**Acceptance:**
- The demo call is 316 seconds long. Replay at 4x plays it in about 80 seconds, at 2x in about 2 minutes 40 seconds; the clock shows call time, not wall time.
- The first suggestion card (`live-revenue-board`) appears at call time 0:18.
- By the end, ranks 1 to 4 match unit test 3 in `05-matching-engine.md`.
- Pausing stops lines and the clock; resuming continues from the same line.
- Navigating to another screen keeps the call running; coming back shows the current state.
- Reload during a call restores the transcript so far and the suggestions (the call is paused after reload).

---

## 5. Work board

**Purpose:** "Let's do some work": the plan the consultant and the client agree on.

**Layout:** title "Work board"; right actions secondary "Copy as Slack message" (copies a summary of all proposed cards as Slack-formatted text) and secondary "Print" (print stylesheet, one card per page section).

**Summary band** (full width card): left, the hero number with `--g-text` gradient text in `display` style: the count of cards on the board (after the demo: "2"), label "use cases ready to start"; middle, the teams they touch as chips; right, "Built from the call on {date}, {mm:ss} of conversation".

**Columns:** three **Kanban columns**: "Proposed", "Agreed", "Started". Cards drag between columns (and reorder within one); keyboard alternative: card menu → "Move to Agreed". Status maps to suggestion status (`proposed`, `agreed`, `started`).

**Work card** (wider than a suggestion card, collapsed by default to header + why):

- Header: title `h3`, beneficiary team chip, owner chip (a Person from the people map, picked with a small menu; default: the person who raised it on the call).
- Why: top evidence quote with speaker.
- Expand ("Show drafts" chevron) → three **Draft blocks** with placeholders filled in for this client: Prompt for Viktor, Skill outline, Slack intro (addressed to the owner). Each has Copy and Edit (inline textarea; edits saved per client).
- Footer: proof line and source link.

**Empty state:** "Nothing here yet. Pin suggestions on the Live call, then press Let's get to work."

**Acceptance:** after a full replay and "Let's get to work" with nothing pinned, the two top suggestions appear in Proposed with drafts in which `{{client.name}}` reads "Northbeam Furniture" and the Slack intro greets the owner by first name.

---

## 6. People map

**Purpose:** who gains, who decides, who needs convincing. Private.

**Banner** (top, `--c-peach-soft`, lock icon): "Private: for you only. Never share this screen with the client."

**Layout:** left 8 columns: the **Map**; right 4 columns: **Person panel**.

**Map:** one column per team (teams in order of first mention), each a rounded panel with the team name in `micro` uppercase. Inside, **Person nodes**: avatar 40px with stance ring (3px), name `body-strong`, role `small`. A person who spoke on the call has a small speech icon; a person only mentioned does not. Above the columns, a row for "Decision makers" holds anyone whose role contains CEO, COO, CFO, founder, owner, director or head (they also stay out of their team column, to avoid duplicates). Lines between people only for explicit relations in data ("reports to"), drawn as 1px `--c-line-strong` curves; skip when none.

**Person panel** (selected person, default: the first decision maker): name `h2`, role, team; Stance segmented control (Champion / Neutral / Sceptic / Unknown); "What they gain" (textarea, prefilled from engine), "Concerns" (textarea, prefilled with sceptic quote when present), "Next move" (textarea, placeholder "For example: send the weekly report draft to Marta first"); "Mentioned on the call" list of quotes with times, click → Live call scrolled to that line. Autosave.

**Legend:** bottom of map: stance colours with labels.

**Acceptance:** after the full demo call: 6 people detected (4 speakers + 2 mentioned), Piotr shows as Sceptic with his quote as a concern, Anna and Tomasz appear under Decision makers.

---

## Behaviour details

Rules that cut across screens. Where these and a screen section seem to differ, these win.

- **End of replay:** after the last line (`l39`, t = 309), the clock runs on to the call's `durationSec` (316), then the session becomes `stopped`. The header shows "Call ended · 5:16" and a secondary button "Replay again" (starts a new session after the confirm in `04-data-model.md`). Suggestions and people stay.
- **"Let's get to work" during a running call:** the call pauses (it does not stop), then the Work board opens. Coming back to the Live call shows it paused, with Resume.
- **Sidebar badge on Work board:** the number of suggestions with status `proposed`, `agreed` or `started` for the active client. Pinned-but-not-proposed suggestions are not counted.
- **Pin from the Library with no call:** creates a suggestion with `sessionId: null`, status `pinned`, no evidence. It appears in the Live call's pinned cards of the next session (with "Pinned from library" instead of a quote) and is proposed by "Let's get to work" like any pinned card.
- **Pinned card after "Let's get to work":** it stays on the Live call panel as pinned with an "On the board" label; unpinning it there does not remove it from the board.
- **Highlights of team phrases:** a team phrase (for example "warehouse") gets a lighter highlight (`--c-bg-subtle` with 1px `--c-line-strong` underline) than triggers, tools and pains.
