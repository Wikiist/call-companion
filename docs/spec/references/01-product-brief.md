# 01 Product brief

## One line

Call Companion lets a Viktor consultant listen instead of type: while the client talks, it surfaces the Viktor use cases that fit, with proof, and has the first drafts ready when the client is ready to work.

## Who uses it

**The consultant** (Viktor's AI Performance Consultant). Their job: take a client team from "Viktor did one task" to "Viktor runs many jobs across teams". They run discovery and working sessions with founders, COOs and team leads, usually on a video call, with this app open on a second screen or a second window.

The client never sees the app during the call. The consultant may share the Work board screen at the end.

## The problem

On a discovery call the consultant has to listen, take notes, recall which use cases fit, remember proof from other customers, read the room, and prepare next steps, all at once. Notes get typed instead of questions asked. Good use cases get remembered after the call. Drafts get written the next day, so momentum is lost.

## What the app does

1. **Library:** a searchable set of Viktor use cases that already worked, each with team, tools, the company stages it fits, proof with a source link, and ready drafts.
2. **Clients and intake:** a short form and a guided intake chat capture the client: size, tools, teams, pains. A **stage selector** (10 stages, solo founder to 250+ people) suggests where the client is and what usually blocks companies at that stage.
3. **Live call:** a transcript (replayed demo call, or live browser captions) with **suggestions appearing in the background**, ranked, each showing the words from the call that triggered it.
4. **Work board:** pinned suggestions become cards with drafts filled in for this client: a prompt to give Viktor, a skill outline, and a Slack message introducing it to the team that benefits.
5. **People map:** everyone mentioned on the call, grouped by team, with role, stance (champion, neutral, sceptic), what they would gain, and the consultant's next move. Private to the consultant.

## The demo (the reason this build exists)

The workspace owner, Wiktor, is interviewing on Thursday 17 Dec 2026 for the AI Performance Consultant role at Viktor. The interviewer is Filip Kubicki from the Founders' Office. Wiktor will show the app for 3 minutes and give it to Viktor as a gift. The full script is in `08-qa-and-demo.md`.

The story it must tell: "I start every call from proof, I listen instead of typing, and when the client is ready to work, the drafts are already there."

The demo depends on one moment above all: pressing **Replay demo call** and watching suggestion cards slide in, each with a quote from the call, while the transcript scrolls. Everything else supports that moment.

## Goals for this build

| Goal | Measure |
| --- | --- |
| The live moment works every time | First suggestion appears at call time 0:18; the 4 use cases the client asks for are ranks 1 to 4 by the end (unit tests in `05-matching-engine.md`) |
| It looks like a Viktor product | A Viktor employee would believe the design team made it: tokens from `brand.md`, no default component-library look |
| It is honest | Every use case with public proof has a working source link; consultant ideas are labelled as such; every number is quoted exactly; the client is visibly made up |
| It is fast and calm | Screen changes under 100 ms after data loads; no layout jump when suggestions arrive |
| It is a real starting point | Clean data model and matching module that a Viktor team could extend |

## Non-goals (for this build)

- Joining real calls or recording audio files. Browser captions are a test feature only.
- AI calls at run time. The intelligence is in the seed data written ahead; a later version may add an optional "Deep pass" with Viktor's API.
- Multiple consultants, teams, roles or sharing between users.
- Mobile layout. Desktop 1280 px and wider; below 1100 px show a polite "best on a laptop screen" note.
- Real client names, real transcripts, real personal data.

## Truth rules

- The demo client Northbeam Furniture and everyone at it are made up. The app shows a "Demo client, made up" tag on it everywhere.
- Use-case proof quotes the source page word for word and links to it. When a use case has no public proof, it is labelled "Consultant idea" and shows no number.
- Time saved figures appear only when the source states them.

## Names

- App name: **Call Companion**. Subtitle in the sidebar: "for Viktor consultants".
- Screens: Library, Clients, Intake, Live call, Work board, People map.
- The consultant in the demo is "Wiktor" (the user).
