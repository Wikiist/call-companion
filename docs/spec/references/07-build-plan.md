# 07 Build plan

Eight milestones. Build them in order; each ends with a working Preview and a report. A milestone is done only when every box in its done list is true, checked by you in the running app, with screenshots at 1440x900.

The demo is on Thursday 17 Dec 2026. Priority if time runs short: M0, M3, M4 (the live call) come first in value; M6 and the intake chat in M2 can be simplified last. Never cut the replay with live suggestions.

## M0 Foundation

**Read:** `SKILL.md`, `01-product-brief.md`, `02-screens.md` (App shell, Routes, Behaviour details), `brand.md`, `03-design-system.md`, `04-data-model.md`, `06-seed-data.md`.

**Build:**
- The Space with sign-in, access set to specific people (Wiktor only), Preview first.
- App shell from `02-screens.md`: sidebar, top bar, routes, keyboard navigation, the narrow-window notice.
- Design tokens from `brand.md` as CSS custom properties in one file; fonts Inter Tight, Figtree, Roboto Mono loaded with `font-display: swap`.
- Seed loading from `assets/` with the validation in `06-seed-data.md`; first-load import of the demo client; "Reset demo".
- A hidden `/styleguide` route showing every component from `03-design-system.md` in every state. Build components here first, then use them in screens.

**Done when:**
- [ ] Signing in as Wiktor works; signed-out visitors see the sign-in page.
- [ ] Sidebar, top bar and all six routes render with placeholder content; the active nav item is highlighted.
- [ ] `/styleguide` shows buttons (all variants and states), chips, stage chips (all states), proof badges, inputs, cards, toasts, drawer, modal, skeletons, avatars with stance rings.
- [ ] Background is `#FAF5F1`, text `#1A182B`, accent `#6E47FF`; headings in Inter Tight with negative tracking; body in Figtree 15px.
- [ ] Reset demo restores exactly one client (Northbeam, stage 8 confirmed).

**Report:** your plan for M1 to M7 with any concerns, screenshots of the shell and `/styleguide`.

## M1 Library

**Read:** `02-screens.md` (Library), `06-seed-data.md`.

**Build:** filter bar with compact stage selector, team chips, tool combobox, search; grid of use-case cards; the use-case drawer with drafts and Pin; empty and loading states. Then run the **link check** from `06-seed-data.md`.

**Done when:**
- [ ] All 33 use cases show with "All stages".
- [ ] Stage 8 filter shows only use cases containing stage 8, with the right count.
- [ ] Search "xero" finds the Xero use cases; clearing filters returns all.
- [ ] Drawer opens on click and by URL `/library/live-revenue-board`; Esc closes it; source link opens the exact URL in a new tab.
- [ ] Link check table posted.

## M2 Clients and Intake

**Read:** `02-screens.md` (Clients, Intake), `04-data-model.md`, `assets/stages.json`, `assets/vocab.json`, `assets/intake-questions.json`.

**Build:** clients table and new-client modal; stage selector (full variant) with suggestion from headcount and stage card; profile form with autosave; intake chat with quick replies, rules, field flash and closing message.

**Done when:**
- [ ] Northbeam shows the seed profile and stage 8 card with its 3 opening questions.
- [ ] A new client with headcount 15 gets stage 6 suggested (dashed ring); clicking it confirms it.
- [ ] The chat skips questions whose `showIf` is false and fills fields from answers; reload keeps everything.

## M3 Matching engine (before the Live call UI)

**Read:** `05-matching-engine.md` in full, `04-data-model.md`.

**Build:** `engine.ts` as specified, with the reference scoring core, highlights, people, stance, stage hint, draft templates, snapshot and restore. Unit tests 1 to 8.

**Done when:**
- [ ] All 8 unit tests pass. Post the test output.
- [ ] Processing all 39 lines takes under 50 ms in total in the browser (log it once).

## M4 Live call

**Read:** `02-screens.md` (Live call, Behaviour details), `03-design-system.md` (suggestion card, transcript line, motion), `04-data-model.md`, `05-matching-engine.md` (replay clock, mic mode).

**Build:** header strip with controls and clock; transcript panel with highlights, auto-scroll and "New lines" pill; suggestions panel with ranked cards, evidence, pin and dismiss, entrance and reorder animations, "More that fit"; stage hint banner; people strip; "Let's get to work"; mic mode; persistence and restore after reload.

**Done when:**
- [ ] Replay at 4x plays the whole call in about 80 seconds; pause, resume, speed change and stop work; the clock shows call time.
- [ ] The first card (Live revenue board) slides in at 0:18 call time with the quote from line l03.
- [ ] At the end the top 4 are the four use cases of unit test 3, ranks 1 to 4.
- [ ] Clicking a quote scrolls to and flashes its line.
- [ ] The stage hint confirms stage 8 after line l02.
- [ ] No layout jump when cards arrive or reorder; animations follow `03-design-system.md`.
- [ ] Reload mid-call restores transcript and suggestions, paused.
- [ ] Post a 20-second screen recording or 4 screenshots taken during the replay (0:20, 1:30, 3:00, end).

## M5 Work board

**Read:** `02-screens.md` (Work board, Behaviour details), `04-data-model.md`, `05-matching-engine.md` (draft templates).

**Build:** summary band, three columns with drag and keyboard moves, work cards with owner, drafts with filled placeholders, edit and copy, "Copy as Slack message", print view.

**Done when:**
- [ ] After a full replay, "Let's get to work" with nothing pinned shows Live revenue board and Meeting actions in Proposed, owner Anna, drafts mention "Northbeam Furniture" and greet "Hi Anna".
- [ ] Pinned cards (if any) are proposed instead of the top 2.
- [ ] Moving a card to Agreed persists after reload.

## M6 People map

**Read:** `02-screens.md` (People map), `04-data-model.md`, `05-matching-engine.md` (people).

**Build:** private banner, decision-makers row, team columns, person nodes with stance rings, person panel with autosave, legend, jump-to-line from mentions.

**Done when:**
- [ ] After the full call: 6 people; Anna and Tomasz in Decision makers; Piotr sceptic with concern prefilled from l23; Kasia and Bartek unknown in Customer service and Warehouse.
- [ ] Changing Piotr's stance to Neutral sticks after another replay.

## M7 Polish, QA and release

**Read:** `08-qa-and-demo.md`, `03-design-system.md` (finish details).

**Build:** work through the QA checklist; fix everything it finds; run the demo script end to end twice.

**Done when:**
- [ ] Every QA item passes; post the checklist with results.
- [ ] The demo script runs start to finish without a hitch, twice in a row, from Reset demo.
- [ ] Ask Wiktor for approval, then deploy to Production and post the Production link.
