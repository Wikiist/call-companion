# Default Space design

Generic apps, dashboards and internal tools use this default; custom-look websites
or an explicit custom identity may override it. Existing Spaces keep their system
unless the person asks for a reskin.

## Direction

Use the approved [output library](https://docs.viktor.com/output-design-system-library).
For a generic app, design its workflow, screen inventory and hierarchy, then compose
the starter components. Skip mood exploration and novelty requirements in
`frontend_design`; repetition of these controls is intentional. Record the app's
purpose, screens and deliberate exceptions here, not a second token system.

System sans (SF Pro on Apple platforms); monospace only for code; maximum weight
600. White working panel on a #FAFAFA shell, inset 8px and rounded 16px on all four
corners, including phones. Type roles come from output_design/type-scale.json via generated src/output-type-scale.css; use page / section / body / UI / meta roles, not another scale.
Ink #262626, secondary #6B6B6B, content lines #E5E5E5. Neutral hover #F8F8F8,
selection #F4F4F4, selected-hover #F3F3F3. No purple interaction states.

Controls are 32px, 8px radius, with #DEDEDE keylines, #BFBFBF hover keylines and a
2px #737373 focus outline. Primary actions are #18181B (#27272A on hover).
Secondary controls have a 0 1px 2px black/8% shadow; fields use 0 1px 1px black/3%.
Tags are 4px rectangular labels without dots. Switches retain round 32×18px tracks,
14px knobs and invisible 40×40px targets; do not apply tag styling to `[role=switch]`.
Common actions have no entrance animation or transition. Light is the default;
the existing optional dark theme remains available through Settings.

## Kit

| Use | Component / location |
| --- | --- |
| Signed-in shell and navigation | `src/components/AppLayout.tsx`; one Dashboard/Records/Settings navigation, compact top bar on phones; keep Sign out |
| Buttons and links | `Button` from `src/ui`; `controlStyles` for link, managed auth and module contracts |
| Text, select, textarea | `Input`; `controlStyles.input` for native select/textarea; labels stay visible |
| Boolean preference | `Switch` + `SwitchThumb`; pair with a visible label |
| Page title, summary, actions | `PageHeader`; one primary action per screen |
| Summary metrics | `Stat` inside `.space-stats`; #F8F8F8 grey tiles, 12px radius, 16px padding, 12px gaps; each tile label → value → optional delta → caption, equal widths and one value size. Keep the fill: no white or hairline-only metric rows |
| Status | `StatusTag`; text carries meaning, gray by default |
| Records | `Table` and its parts; rows on the page with hairlines, not nested cards |
| Settings | `SettingsRow`; one preference and its labelled control |
| Contextual group | `Card` and its parts; not a wrapper around every list |
| Other accessible behavior | Existing `src/ui` wrappers or `@base-ui/react/<component>`; extend the shared layer before screens |

Tokens and recipes live in `src/index.css`. Screens compose the kit rather than
inventing control styles. The starter keeps auth and route contracts unchanged;
add app routes in `src/appRoutes.tsx`, not managed auth files. Public websites may
replace the shell and visual tokens without changing auth behavior.

## Review

Build with `bun run sync:build`, then run `bun run design:review` with every route
created (README lists defaults). Inspect phone and desktop screenshots, keyboard
focus, loading/empty/error states, contrast and overflow. Use `frontend_design`
for critique within this system; custom websites retain its exploration process.
