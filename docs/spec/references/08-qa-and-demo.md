# 08 QA and demo

## QA checklist

Run every item on Preview, in Chrome, at 1440x900 and again at 1280x800, starting from Reset demo. Post the list with pass or fail and a note for each fail.

**Visual**
- [ ] Every colour, radius, font and spacing value comes from `brand.md` tokens (search the code for stray hex values).
- [ ] No text overflows its box, overlaps, or wraps into one orphan word in titles.
- [ ] Cards in the library grid line up; equal heights per row.
- [ ] Focus rings visible on every interactive element when tabbing.
- [ ] Empty, loading and error states exist on every screen (force them once).
- [ ] The footer label "Concept, built with Viktor. Not an official Viktor product." is visible; no Viktor logo anywhere.
- [ ] Page titles read "{Screen} · Call Companion"; favicon shows.

**Live call**
- [ ] Unit tests 1 to 8 pass.
- [ ] Replay from Reset demo at 4x: first card at 0:18, final top 4 as expected, no console errors.
- [ ] Entrance animations never overlap; reorder animates smoothly; nothing jumps.
- [ ] Switching screens during replay and coming back keeps state.
- [ ] Reload during replay restores everything, paused.
- [ ] Space bar pauses and resumes; `4` sets 4x; `w` goes to the Work board.
- [ ] With the network turned off after load, the replay still runs.
- [ ] "Start captions" works in Chrome with a microphone (test once with a few sentences: "we build the weekly sales report by hand" should bring up Live revenue board).

**Data and truth**
- [ ] Link check passed or every mismatch is shown with "check source".
- [ ] Every drawer with public proof shows its source link; consultant ideas show their badge, no link and no stat.
- [ ] Northbeam shows the "Demo client, made up" tag everywhere it appears.
- [ ] Draft placeholders are all filled on the Work board; none left as `{{...}}`.

**Performance**
- [ ] Library first render under 1 second on Preview.
- [ ] Each transcript line is processed and drawn within one frame.

## Demo script (3 minutes)

Wiktor runs this on Thursday. The app must make every step smooth. Start state: Reset demo, Live call screen for Northbeam, speed 4x, browser window full screen at 1440 wide or more.

| Time | Wiktor does | Wiktor says (gist) | App must show |
| --- | --- | --- | --- |
| 0:00 | Shows the Library briefly | "Your role is to take teams from one task to many. I start every call from proof." | Cards filtered to stage 8 (the client's stage), count shown |
| 0:20 | Opens Intake | "Made-up client, 60 people, so stage 8: things get lost between teams. These are my opening questions." | Stage card with blockers and 3 questions |
| 0:40 | Live call → Replay demo call | "Imagine I'm on the call with their COO. I'm just listening." | Header turns to the live gradient; lines flow; first card at 0:18 call time |
| 1:00 to 1:50 | Points at cards as they arrive, clicks one quote | "Each suggestion shows what the client said and the proof from a real Viktor customer." | Cards slide in; quote jumps to the line; stage hint confirms 8 |
| 1:50 | Presses "Let's get to work" | "They're ready. The drafts are already here." | Work board with 2 cards, drafts filled for Northbeam |
| 2:20 | Opens People map | "Only for me: Anna is my champion, Piotr is sceptical about invoices, so finance starts with approvals." | Piotr sceptic with his quote |
| 2:45 | Back to Work board | "It's yours, whether or not I get the job. What would your consultants change first?" | Calm, finished screen |

## Fallbacks

- If Preview or sign-in fails: a 60-second screen recording of the full demo, made on Wednesday, kept on the laptop.
- If the network drops: the replay runs offline once loaded; open the app before the interview starts.
- If a card order differs: the script says "suggestions", not specific ranks, except the first card.
