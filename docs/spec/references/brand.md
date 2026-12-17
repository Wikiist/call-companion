# Brand: Call Companion (Viktor look)

This file is the single source of truth for colours, type, shape and voice. It is also the workspace brand file (`/work/brand/DESIGN.md`). Values were sampled from viktor.com's own CSS on 14 Dec 2026, so the app reads as part of the Viktor family. The app is an unofficial concept: it uses the look, never the Viktor logo.

## Colour tokens

Use these as CSS custom properties. Name them exactly as below.

### Base

| Token | Value | Use |
| --- | --- | --- |
| `--c-bg` | `#FAF5F1` | App background (warm beige) |
| `--c-bg-raised` | `#FFFFFF` | Cards, panels, inputs |
| `--c-bg-subtle` | `#FCFAF9` | Table stripes, inactive panels, sidebar |
| `--c-ink` | `#1A182B` | Primary text, icons, dark buttons |
| `--c-ink-deep` | `#0D061E` | Transcript text, highest contrast |
| `--c-ink-2` | `#716F7E` | Secondary text, labels, meta |
| `--c-ink-3` | `#9693A3` | Placeholder, disabled text, timestamps |
| `--c-line` | `rgba(26, 24, 43, 0.08)` | Default 1px borders and dividers |
| `--c-line-strong` | `rgba(26, 24, 43, 0.16)` | Input borders, focused-row borders |
| `--c-line-lilac` | `#D3CFE5` | Decorative borders on accent surfaces |

### Accent (Viktor purple)

| Token | Value | Use |
| --- | --- | --- |
| `--c-accent` | `#6E47FF` | Primary accent: active nav, links, focus ring, selected chips, live indicator |
| `--c-accent-hover` | `#6441E8` | Hover on accent |
| `--c-accent-press` | `#4E32B5` | Pressed accent |
| `--c-accent-soft` | `#F1EDFF` | Selected chip background, highlight behind matched words |
| `--c-accent-200` | `#BCAAFF` | Score dots, progress tracks |
| `--c-accent-100` | `#D2C6FF` | Hover background on soft items |
| `--c-deep-blue` | `#150079` | Deepest end of gradients only |

### Warm accent (peach)

| Token | Value | Use |
| --- | --- | --- |
| `--c-peach` | `#FFBB98` | Second accent: "new" glow on a suggestion, gradient ends |
| `--c-peach-soft` | `#FFF8F5` | Background of the private People map banner |

### Status

`--c-good`, `--c-warn` and `--c-bad` are from viktor.com; the `-soft` backgrounds are light tints made for this app.

| Token | Value | Use |
| --- | --- | --- |
| `--c-good` | `#047857` | Champion stance, success toasts |
| `--c-good-soft` | `#E7F5EF` | Champion chip background |
| `--c-warn` | `#B5856C` | Neutral-to-unsure stance |
| `--c-warn-soft` | `#FFEADF` | Neutral chip background |
| `--c-bad` | `#FF492C` | Sceptic stance, errors, recording dot when mic is live |
| `--c-bad-soft` | `#FFEDEA` | Sceptic chip background, error banners |

### Extra app tokens

Derived from the palette above for states the website doesn't have.

| Token | Value | Use |
| --- | --- | --- |
| `--c-ink-hover` | `#2A2740` | Hover on primary (dark) buttons |
| `--c-peach-ink` | `#8C6754` | Text on peach surfaces ("Consultant idea" badge) |
| `--avatar-1-bg` / `--avatar-1-ink` | `#F1EDFF` / `#4E32B5` | Avatar tint 1 |
| `--avatar-2-bg` / `--avatar-2-ink` | `#FFEADF` / `#8C6754` | Avatar tint 2 |
| `--avatar-3-bg` / `--avatar-3-ink` | `#E7F5EF` / `#047857` | Avatar tint 3 |
| `--avatar-4-bg` / `--avatar-4-ink` | `#E8F5FA` / `#12649F` | Avatar tint 4 |
| `--avatar-5-bg` / `--avatar-5-ink` | `#FFFAB0` / `#6B6500` | Avatar tint 5 |
| `--avatar-6-bg` / `--avatar-6-ink` | `#F2F0F7` / `#1A182B` | Avatar tint 6 |

### Gradients (use sparingly)

One gradient surface per screen at most. CTA buttons don't count toward that limit. On the Live call, the running header strip is the screen's gradient surface; the empty-state circle shows only while the header is idle.

| Token | Value | Use |
| --- | --- | --- |
| `--g-cta` | `radial-gradient(46.77% 100% at 50% 0%, #6E47FF 0%, #1A182B 100%)` | Primary call-to-action button ("Let's get to work", "Replay demo call") with `box-shadow: inset 0 4px 4px 0 #FFFFFF40` |
| `--g-hero` | `radial-gradient(145.58% 104.75% at 52.06% -4.35%, #FFBB98 0%, #FFBB98 6.43%, #9E84FF 50.71%, #6E47FF 80.36%, #150079 100%)` | The Live call header strip while a call runs, and the empty-state illustration circle |
| `--g-text` | `radial-gradient(283.63% 201.39% at 31.42% -99.18%, #FFBD9E 0%, #FDBCA0 6.43%, #947FFF 50.71%, #6748FD 80.36%, #150079 100%)` | Gradient text for the one hero number on the Work board, via `background-clip: text` |

## Typography

viktor.com uses Gellix (body) and Ulm Grotesk (display). Both are licensed fonts, so this app uses free look-alikes from Google Fonts:

- **Display and headings:** `"Inter Tight", ui-sans-serif, system-ui, sans-serif`, weights 600 and 700, tight negative tracking (matches Ulm Grotesk's dense headlines).
- **Body and UI:** `"Figtree", ui-sans-serif, system-ui, sans-serif`, weights 400, 500, 600 (matches Gellix's round geometric feel).
- **Mono (timestamps, ids, keyboard hints):** `"Roboto Mono", ui-monospace, monospace`, weight 500.

| Style | Font | Size / line height | Weight | Tracking | Use |
| --- | --- | --- | --- | --- | --- |
| `display` | Inter Tight | 40 / 44 | 600 | -2.4px | Empty-state headlines only |
| `h1` | Inter Tight | 28 / 32 | 600 | -1.1px | Screen titles |
| `h2` | Inter Tight | 20 / 26 | 600 | -0.6px | Panel titles |
| `h3` | Inter Tight | 16 / 22 | 600 | -0.3px | Card titles |
| `body` | Figtree | 15 / 22 | 400 | 0 | Default text |
| `body-strong` | Figtree | 15 / 22 | 600 | 0 | Emphasis, names |
| `small` | Figtree | 13 / 18 | 500 | 0.1px | Meta, chips, labels |
| `micro` | Figtree | 12 / 16 | 500 | 0.12px | Overlines, uppercase section labels (uppercase, +0.6px tracking) |
| `transcript` | Figtree | 16 / 26 | 400 | 0 | Transcript lines |
| `mono` | Roboto Mono | 12 / 16 | 500 | 0 | Clock, timestamps |

## Shape and spacing

- **Spacing scale (px):** 4, 8, 12, 16, 20, 24, 32, 40, 48, 64 for layout. Inside small components, 6, 10 and 14 are also allowed (label gap, bubble and toast padding).
- **Radius:** `--r-sm` 8px (inputs, small buttons), `--r-md` 14px (cards and buttons: viktor.com's most used radius), `--r-lg` 18px (panels, modals), `--r-pill` 999px (all chips, badges and stage chips). Avatars use 50%.
- **Borders:** 1px `--c-line` by default. Cards have a border, not a shadow.
- **Shadows:** `--s-pop: 0 8px 24px rgba(26, 24, 43, 0.08), 0 1px 2px rgba(26, 24, 43, 0.06)` only for floating things (menus, toasts, the dragged card). Flat everywhere else.
- **Focus ring:** `0 0 0 3px rgba(110, 71, 255, 0.35)` on every focusable element, with `outline: none`.

## Iconography

Lucide icons, 1.5px stroke, 18px in UI and 16px inside chips, colour `currentColor`. No emoji anywhere in the interface.

## Voice

- Plain, warm, confident. Short sentences. Talk to the consultant as "you".
- Use Viktor's own words: Viktor (he), Spaces, skills, routines, integrations, approvals.
- Buttons are verbs: "Replay demo call", "Pin", "Copy draft", "Let's get to work".
- Numbers from sources appear exactly as written, with the source one click away. Estimates say "estimate".
- Tagline in the sidebar: "Listen first. Start from proof."

## Licensing

Fonts: Inter Tight, Figtree and Roboto Mono are under the SIL Open Font License, served from Google Fonts. No Viktor logo, no Gellix or Ulm Grotesk files. Footer text: "Concept, built with Viktor. Not an official Viktor product."
