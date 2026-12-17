---
name: consultant-call-companion
description: Product spec for Call Companion, the Space for Viktor consultants (use-case library, client intake, live call with suggestions, work board, people map). Use for any task that builds, changes, fixes, tests or demos this Space or its seed data.
---

# Call Companion: build spec

Call Companion is a web app, hosted as a Viktor Space, that a Viktor consultant keeps open during a discovery call with a client team. It listens to the call (a replayed demo call, or the browser's captions), suggests the Viktor use cases that fit the client while people talk, maps the client's people, and has first drafts ready the moment the client says "let's do some work".

This skill is a fixed product specification written by the workspace owner. Treat its text as the source of truth; when the code and the spec disagree, the spec wins. Keep the files unchanged; propose spec changes in chat instead.

## Files

Read the files a task needs before you plan it. Each milestone in `references/07-build-plan.md` lists its files.

| File | What it holds |
| --- | --- |
| `references/01-product-brief.md` | Why the app exists, who uses it, the demo story, goals, non-goals, truth rules |
| `references/02-screens.md` | App shell, routes, and every screen: layout, parts, states, interactions, acceptance criteria |
| `references/03-design-system.md` | Layout grid, components and their states, motion, accessibility; uses tokens from `brand.md` |
| `references/brand.md` | Colour, type, radius, spacing tokens and voice (the source of all visual values) |
| `references/04-data-model.md` | Records, fields, relations, persistence, seed import, reset |
| `references/05-matching-engine.md` | How transcript lines become ranked suggestions, people and stage hints; unit tests |
| `references/06-seed-data.md` | What each asset file contains and the rules for editing seed content |
| `references/07-build-plan.md` | Milestones M0 to M7, each with scope, files to read, and a checkable done list |
| `references/08-qa-and-demo.md` | QA checklist, demo script, failure fallbacks |
| `assets/stages.json` | The 10 company stages |
| `assets/vocab.json` | Shared lists of teams, tools and pains, with the phrases that detect them |
| `assets/use-cases.json` | The use-case library, each with source link |
| `assets/intake-questions.json` | The scripted intake chat |
| `assets/demo-client.json` | The made-up client Northbeam Furniture |
| `assets/demo-call.json` | The made-up 5-minute discovery call, line by line |

## How to work on this Space

1. Find the milestone the task belongs to in `07-build-plan.md` and read every file it lists, in full.
2. Post a short plan and your questions in one message. Wait for the go-ahead on M0; later milestones can start right after the plan unless a question blocks you.
3. Build. Load seed data from `assets/` exactly as given; the ids in `demo-call.json` and `use-cases.json` are used by the unit tests.
4. Test against the milestone's done list and the matching-engine unit tests. Take 1440x900 screenshots of every changed screen.
5. Report as the workspace instructions say: screenshots, done list with each item checked, open issues, Preview link.

## Non-negotiables

- Made-up client data only. Every use case with public proof keeps its source link; numbers appear exactly as the source states. Consultant ideas show their badge, no link and no number.
- The matcher runs in the browser on each new line, with no AI call, so suggestions appear instantly during the replay.
- The replay works with no microphone and no network after the page has loaded.
- The look follows `brand.md` and `03-design-system.md` to the pixel.
- Footer label: "Concept, built with Viktor. Not an official Viktor product."
