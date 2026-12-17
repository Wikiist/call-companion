# 03 Design system

All values come from `brand.md` tokens. Write components against tokens (`var(--c-accent)`), never raw hex. The target feel: viktor.com's warm beige canvas, white cards with hairline borders, one purple accent, dense confident headings, lots of air. Calm, editorial, premium; a tool a design team would be proud of.

## Layout

- **Grid:** 12 columns, 24px gutters, content max width 1280px, page padding 32px. Two-panel screens use 7 + 5 columns.
- **Vertical rhythm:** sections 32px apart, cards' inner padding 20px (24px for panels), stacked cards 12px apart, form fields 16px apart, label-to-input 6px.
- **Heights:** top bar 64px, filter bar 64px, buttons 36px (small 28px, large 44px), inputs 40px, chips 28px (small 24px), table rows 52px.
- **Scroll:** panels scroll inside themselves; the page never scrolls behind a two-panel screen. Scrollbars thin (8px), thumb `--c-line-strong`, track transparent.

## Surfaces

| Surface | Background | Border | Radius | Shadow |
| --- | --- | --- | --- | --- |
| Page | `--c-bg` | none | none | none |
| Sidebar | `--c-bg-subtle` | right 1px `--c-line` | none | none |
| Card / panel | `--c-bg-raised` | 1px `--c-line` | `--r-lg` (panels), `--r-md` (cards) | none |
| Drawer / modal / menu / toast | `--c-bg-raised` | 1px `--c-line` | `--r-lg` | `--s-pop` |
| Inset block (draft, quote) | `--c-bg-subtle` | 1px `--c-line` | `--r-sm` | none |

## Components

Each component lists its states. Every interactive component has: default, hover, focus-visible (focus ring from `brand.md`), active/pressed, disabled (opacity 0.45, cursor not-allowed).

**Button**
- Primary: `--c-ink` background, white text, `--r-md`, 36px, padding 0 16px, `small`-size text at weight 600. Hover `--c-ink-hover`; pressed scale 0.98.
- CTA: `--g-cta` background, inset highlight shadow from `brand.md`, white text, 44px, padding 0 20px, weight 600, a 16px icon before the label. Hover: brightness 1.08. Used only for "Replay demo call" and "Let's get to work".
- Secondary: `--c-bg-raised`, 1px `--c-line-strong`, `--c-ink` text. Hover background `--c-bg-subtle`.
- Ghost / text: no border, `--c-ink-2` text, hover `--c-ink` with `--c-bg-subtle` background.
- Icon button: 32px square, `--r-sm`, ghost style, 18px icon, tooltip with label and shortcut.
- Danger (only in confirm dialogs): `--c-bad` background, white text.

**Chip** (team, tool, filter): 28px, `--r-pill`, padding 0 12px, `small`. Default `--c-bg-raised` with 1px `--c-line`, `--c-ink`. Selected: `--c-accent-soft` background, `--c-accent` text and 1px `--c-accent` border. Removable variant has a 14px x.

**Stage chip:** circle number (20px, `micro` weight 600) + name. Default: `--c-bg-raised`, border `--c-line`. Suggested: dashed 1.5px `--c-accent` border. Selected: `--c-accent` background, white text. Confirmed: selected + 12px check. Full variant (Intake): chips sit on a 2px `--c-line` track; chips before the selected one are `--c-ink-2` text on `--c-bg-subtle` (passed), after it default. Compact variant (Library): number only for unselected chips with the name in a tooltip, full label for the selected one.

**Proof badge:** 24px pill, `micro` uppercase. "Customer story" `--c-accent-soft` / `--c-accent`; "Viktor page" `--c-bg-subtle` / `--c-ink-2` with border; "Consultant idea" `--c-peach-soft` / `--c-peach-ink`.

**Use-case card:** `--c-bg-raised`, `--r-md`, padding 20px, min height 236px, content as in `02-screens.md`. Hover: border `--c-line-strong`, translateY(-1px), 150 ms ease-out.

**Suggestion card:** `--c-bg-raised`, `--r-md`, padding 16px, left 3px inner bar: transparent by default, `--c-accent` when pinned. Title row: title left, score dots right. Evidence quote in an inset block with a 2px left border `--c-accent-200`. Actions right-aligned in the footer, icon buttons. Entering animation and glow as in `02-screens.md`.

**Score dots:** five 6px circles, 4px apart. Mapping score → dots: 1 dot for score 1 to 3, 2 for 4 to 6, 3 for 7 to 9, 4 for 10 to 12, 5 for 13 and up. Tooltip: "Fit: strong" (5), "good" (4), "fair" (3), "early" (1 to 2).

**Transcript line:** grid of 40px avatar column + content; 12px between lines; consultant lines (speaker "Wiktor") have `--c-bg-subtle` background and `--r-sm`, to separate the consultant's voice from the client's. Flash state (after jump-to): background `--c-accent-soft` for 900 ms, fade out.

**Avatar:** circle, initials in `small` weight 600. Six tints `--avatar-1` to `--avatar-6` (bg and ink) from `brand.md`, given in order of first appearance. Stance ring: 2px (28px avatar) or 3px (40px), colours from `brand.md` status tokens.

**Draft block:** inset surface; header row with label `micro` uppercase + Copy icon button (on copy: icon turns to check for 1.2 s, toast "Copied"); body in `body` with `white-space: pre-wrap`; placeholders not yet filled render as tokens: `--c-accent-soft` background, `--c-accent` text, `mono`.

**Inputs:** 40px, `--r-sm`, 1px `--c-line-strong`, `--c-bg-raised`, `body`. Focus: border `--c-accent` + focus ring. Error: border `--c-bad`, message under in `small` `--c-bad`. Labels `small` weight 600 `--c-ink`, help text `small` `--c-ink-2`.

**Chat bubble:** max width 85%, padding 10px 14px, radius 14px with the corner on the speaker side 4px. Question: `--c-bg-subtle`. Answer: `--c-accent-soft`, right aligned. Quick reply chips under the last question, wrap, 8px gap.

**Table:** header row `micro` uppercase `--c-ink-2`, 40px, bottom border `--c-line`; rows 52px, bottom border `--c-line`, hover `--c-bg-subtle`.

**Toast:** bottom-centre, `--c-ink` background, white `small` text, `--r-md`, padding 10px 16px, optional action link in `--c-accent-200`. 3 s (5 s with Undo). Max one at a time; a new one replaces the old.

**Drawer, modal, confirm dialog:** see surfaces; enter 200 ms (drawer slides 24px from right, modal scales 0.98 → 1), overlay fades.

**Skeleton:** `--c-bg-subtle` blocks with a slow shimmer (1.6 s), radius matching the real element.

**Kanban column:** `--c-bg-subtle`, `--r-lg`, padding 12px, header `h3` + count chip; drop target state: 2px dashed `--c-accent` border.

**Filter bar:** 64px row, sticky under the top bar, `--c-bg` background, bottom border `--c-line`, items 12px apart, vertically centred.

**Combobox (multi-select):** input look (40px) with selected values as removable chips inside; typing filters a menu (surface: menu) of options with a check on selected ones; Enter toggles, Backspace removes the last chip.

**Segmented control** (Speed toggle, Stance picker): 32px, `--r-pill` track in `--c-bg-subtle` with 1px `--c-line`; the selected segment is a `--c-bg-raised` pill with `--s-pop`, text `small` weight 600; arrow keys move the selection.

**Client switcher:** a ghost button in the top bar: client name `body-strong`, stage chip (small), chevron; opens a menu listing clients with their stage chip and a "Demo" tag on Northbeam; last item "All clients".

**Stage card:** card surface, padding 24px; header row: stage number in a 32px `--c-accent-soft` circle, `h2` title, size text in `small` `--c-ink-2`; two equal columns of `micro` labels with `body` text; the "Open with" list as 3 rows, each with a copy icon button.

**Stage hint banner:** full-width strip inside the Suggestions card, `--r-sm`, padding 10px 14px, `small` text; confirm variant `--c-bg-subtle` with a check icon; switch variant `--c-peach-soft` with two small buttons (secondary "Switch", ghost "Keep {n}").

**Work card:** card surface, padding 20px; collapsed shows header and why; expanded reveals the three draft blocks stacked 12px apart with a 200 ms height animation; drag handle (6 dots) on hover at the top-left; dragged state gets `--s-pop` and rotation 1deg.

**Map, person node, person panel:** the map is a horizontal row of team columns (each a `--c-bg-subtle` panel, `--r-lg`, padding 16px, min width 200px, nodes 12px apart), scrolling sideways when needed. A person node is a 72px-wide stack: 40px avatar with stance ring, name `small` weight 600, role `micro` `--c-ink-2`; hover lifts 1px; selected has a 2px `--c-accent` outline at 4px offset. The person panel is a card surface with padding 24px, sections 20px apart.

**Proof line, source link:** proof line = stat in `body-strong` + customer in `small` `--c-ink-2`; source link = `small` `--c-accent` with an external-link icon, underline on hover.

## Motion

- Durations: 150 ms (hover, small state), 200 to 250 ms (enter/leave, layout), 600 to 1200 ms (one-off highlights only).
- Easing: `cubic-bezier(0.2, 0.8, 0.2, 1)` for entering, `ease-in` 150 ms for leaving.
- Live dot pulse: scale 1 → 1.6 with opacity 0.6 → 0, 1.4 s loop.
- Respect `prefers-reduced-motion`: replace slides and FLIP with fades, no pulse.

## Accessibility

- Text contrast at least 4.5:1 (`--c-ink-2` on `--c-bg` passes; use `--c-ink-3` only for timestamps and placeholders).
- All actions reachable by keyboard; visible focus ring everywhere.
- Icon buttons have `aria-label`s. The suggestions list is an `aria-live="polite"` region that announces "New suggestion: {title}".
- Stance is never shown by colour alone: the Person panel shows the word; map nodes have a tooltip with the stance.

## Finish details that make it feel premium

- Numbers in tables and the clock use `font-variant-numeric: tabular-nums`.
- Headings use the negative tracking from `brand.md`; body text never does.
- Truncate with ellipsis and show the full text in a tooltip after 400 ms.
- Empty states always have a one-line headline, one line of help, and the next action.
- No pure black and no pure grey: use the ink tokens.
- Favicon: a 32px rounded square in `--c-accent` with a white "C". Page titles: "{Screen} · Call Companion".
