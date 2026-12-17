# 06 Seed data

The files in `assets/` are the app's content. Load them as they are. The unit tests in `05-matching-engine.md` depend on their exact text.

| File | Contents | Count |
| --- | --- | --- |
| `stages.json` | The 10 company stages with headcount ranges, blockers, needs, value framing and 3 opening questions each | 10 |
| `vocab.json` | Teams, tools and pains, each with the lowercase phrases that detect it in speech | 10 teams, 21 tools, 12 pains |
| `use-cases.json` | The library | 33 |
| `intake-questions.json` | The scripted intake chat and its rules | 10 questions |
| `demo-client.json` | Northbeam Furniture, made up | 1 |
| `demo-call.json` | The Northbeam discovery call: 5 speakers, 39 lines, 316 seconds | 1 |

## Where the use cases come from

Each use case has a `proof.type`:

- `customer-story`: a named customer on viktor.com (the customers page or a use-case page). `stat` is quoted from that page.
- `viktor-page`: a viktor.com integration, use-case or home page that describes the use case without a named customer. `stat` is quoted when the page gives a platform figure, else null.
- `consultant-idea`: a use case a consultant would propose that has no public proof yet. No stat. Shown with the "Consultant idea" badge.

The stats were collected from viktor.com on 14 Dec 2026.

## Link check (part of milestone M1)

Open every `proof.url` and confirm two things:

1. The page loads (no 404).
2. When `stat` is not null, the stat's words appear on that page (allow different spacing or punctuation).

Report the result as a table: use case id, page loads (yes/no), stat found (yes/no/no stat). Do not change the seed file yourself: list the mismatches and propose a fix, and Wiktor decides. Until he decides, the app shows a mismatched stat with a small "check source" note instead of hiding it.

## Rules for adding or editing seed content (only when Wiktor asks)

- New use cases need a real viktor.com source URL and a stat quoted word for word, or `consultant-idea` with no stat.
- Triggers are lowercase phrases of 1 to 4 words that a client would say out loud, not product words ("we chase suppliers", not "procurement automation"). Include singular and plural forms when both are likely.
- Every team, tool and pain id must exist in `vocab.json`.
- After any change to triggers, vocab or the demo call, rerun the unit tests and update the expected table in `05-matching-engine.md`, then tell Wiktor what moved.
- The demo call stays made up: fictional company, fictional people, no real customer quotes.

## Validation at load

On app start (and in a unit test), check:

- Every use case's teams, tools and pains exist in vocab.
- Ids are unique.
- Every non-`consultant-idea` use case has a URL.
- Every demo call line has a known speaker and `t` increases.

On failure, show a red banner listing the problems (development builds only) and still render what is valid.
