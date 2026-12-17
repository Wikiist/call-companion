# Call Companion

A live companion for Viktor consultants on client discovery calls. While the client talks, it
places the company at a stage, maps who is who, and suggests the Viktor use cases that fit, each
with the client's own words and public proof. When the call ends, the agreed work is ready to hand
to Viktor: a prompt, a skill and a message for the team.

Concept by Wiktor Grzyb, built with Viktor. Not an official Viktor product. All client data in the
demo (Northbeam Furniture) is made up.

## Screens

| Screen | What it does |
| --- | --- |
| Library | 61 use cases. Each shows its proof from viktor.com (customer story, use-case page) or is marked as a consultant idea, the stages and teams it fits, how Viktor runs it (schedule, trigger, Space, approval, skill) and ready drafts. |
| Clients | Every client, plus pain patterns across clients, grouped into themes. |
| Intake | The client profile: stage, tools, teams and top pains. It fills itself from the call; what the call picked up is marked. |
| Live call | Microphone captions, an imported transcript, or the Northbeam demo call (with voices). Suggestions appear as people talk; "Picked up on the call" shows the tools, teams, pains and people heard so far. Every call is kept. |
| Work board | Proposed, Agreed, Started. Each card has the client's quote, an owner, proof, three drafts and "Send to Viktor". |
| People map | Decision makers and teams, each person's stance with the quotes behind it, and private notes. |
| Stages | The ten company stages: what each needs, how to pitch Viktor, questions to open with, and the phrases the app listens for (editable). |

**Presentation mode** (the small screen icon at the bottom of the sidebar) hides everything that
is only for the consultant before the screen is shared: other clients, the library, the stages, the
People map, stage guesses and stances. A running call, with captions or voices, keeps going while
you move between screens.

`/gift/` is a small standalone page with two presents: a short video and a no-login demo of the app
(`public/gift/app.html`, built by `bun run build:demo` from `demo/`: the real app with
`convex/workspace.ts` running in the browser on the made-up data), plus a link to the full app.

## How suggestions are picked

`src/engine/engine.ts` is pure TypeScript with unit tests. For each client line it scores every use
case on:

- **trigger phrases** from the use case;
- **keywords**: shared word stems between the line and the use case's description, weighted by how
  rare they are across the library (the previous line counts half, as context);
- **tools heard**: any of the ~600 apps in Viktor's public integration directory
  (`src/cc/catalog/integrations.json`), including how captions spell them ("click up");
- **pains and teams** heard, and a small boost for what was said most recently;
- the client profile (tools, stage) only to break near-ties.

A card appears only once something was said for it. The stage comes from a headcount ("about 60
people") or from two phrases that point to the same stage. People come from the call's speakers, or
from introductions when everyone shares one microphone.

## Data and hosting

Runs on Viktor Spaces: Convex for the database and auth, Vite + React 19 for the app.

- `convex/schema.ts`, `convex/workspace.ts`: clients, intake answers, calls, transcript lines,
  suggestions and people. Every row belongs to the signed-in user, so each visitor gets their own
  Northbeam demo and their own Reset demo.
- `viktor.space.json`: sign in with Viktor or with email and password.

## Ready to connect

- **Meeting transcripts** (`src/cc/transcriptSources.ts`): Google Meet, Microsoft Teams, Zoom and
  note-takers (Fireflies, Fathom, Granola, Gong) only need to produce speaker-labelled lines and
  call `live.importTranscript`, or stream them one by one for a live call. Pasting a transcript
  works today.
- **Hand-off to Viktor** (`src/cc/viktorHandoff.ts`): "Send to Viktor" builds the full brief and
  copies it today; replace `send` with a call that opens a Viktor chat or Job.

## Develop

```bash
bun install
bun run sync:build        # push Convex functions to dev, typecheck, build
bun test src/engine       # matching engine tests
bun run typecheck
bun run check             # Biome
```

Deploy with Viktor's `deploy_app` tool. Platform notes for builders are in `DESIGN.md`.

### Demo call voices

`bun scripts/demo-voices.ts` builds `public/audio/demo-call.mp3` with Gemini text-to-speech, one voice
per speaker. `--recordings=<folder>` uses your own takes for any line (`l01.ogg`, `l05.ogg`, ...),
with a light cleanup and the same loudness. See the comment at the top of the script.

## Layout

```
src/cc/          screens, shared kit, live call store, design CSS
src/cc/assets/   seed data: stages, use cases, vocabulary, demo client and call
src/cc/catalog/  integration directory, more use cases, pains, stage signals
src/engine/      matching engine and tests
convex/          schema and functions
public/gift/     the presents page
docs/spec/       product spec: brief, screens, design system, data model, engine, seed data
```
