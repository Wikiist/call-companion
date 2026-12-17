# Call Companion design

Authority: `docs/spec/references/brand.md` and `docs/spec/references/03-design-system.md`. This
owner-approved custom identity replaces the generic Space template styling.

## Kit

| Part | Owner |
| --- | --- |
| Tokens, Google Fonts | `tokens.css` |
| Shell, sidebar, client view switch | `src/cc/Shell.tsx`, `src/cc/clientView.ts` |
| Buttons, chips, stages, avatars, proof, score dots, dialogs, menus, tooltip, combobox, segmented, drafts | `src/cc/kit.tsx` |
| Component styling and states | `src/cc/foundation.css` |
| Library filters, cards, drawer, loading, empty and error states | `src/cc/LibraryKit.tsx`, `LibrarySpecimens.tsx`, `foundation.css` |
| Intake, Clients, pain patterns | `src/cc/Intake.tsx`, `intake.css` |
| Live header, transcript, suggestion cards, call profile, transcript import | `src/cc/Live.tsx`, `live.css` (motion with Framer Motion) |
| Work cards, board columns, editable drafts, People map | `src/cc/Board.tsx`, `People.tsx`, `work.css` |
| Stages page and stage colours | `src/cc/Stages.tsx`, `stages.css`, `STAGE_COLORS` in `seed.ts` |
| Component lab (hidden) | `/styleguide`, `src/cc/Styleguide.tsx` |
| Auth controls | `controlStyles.ts` contract, `foundation.css` overrides |

Radix for accessible floating primitives; Lucide icons at a 1.5 stroke. Light theme only; below
1100 px the app shows a laptop notice. Tests: `src/engine/*.test.ts`, `scripts/library.test.ts`.
