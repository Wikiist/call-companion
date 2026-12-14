# Call Companion design

Authority: skills/consultant-call-companion/references/brand.md and 03-design-system.md. Explicit owner-approved custom identity supersedes generic template styling.

## Kit
| Part | Owner |
| --- | --- |
| Tokens, Google Fonts | tokens.css |
| Shell and six routes | src/cc/Shell.tsx |
| Buttons, chips, stages, avatars, proof, score dots, dialogs, menus, tooltip, combobox, segmented, drafts | src/cc/kit.tsx |
| Component styling and states | src/cc/foundation.css |
| Hidden component lab | /styleguide, src/cc/Styleguide.tsx |
| Auth controls | controlStyles.ts contract, foundation.css overrides |

Radix for accessible floating primitives; Lucide 1.5 stroke per fixed spec. Light only; below 1100px show the laptop notice. Tests: scripts/m0-test.ts, scripts/seed.test.ts.
| Library filter lanes, compact stages, cards, loading/empty/error and drawer content | src/cc/LibraryKit.tsx, LibrarySpecimens.tsx, foundation.css |

| Live header, transcript, suggestion card, stage hint, people strip | src/cc/Live.tsx, live.css (brand/03 spec; motion via Framer Motion) |

| Work card, board summary/columns, editable draft, person node/map/panel | src/cc/Board.tsx, People.tsx, work.css; reuse kit controls and fixed 03/brand tokens |
