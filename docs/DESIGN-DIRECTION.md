# Desktop design direction ("Workshop")

Decided 2026-12-10. Applies to every screen of the desktop app.

## Words
| Thing | UI word | Code/data name |
|---|---|---|
| Reusable garment setup (parts, sizes, presets, fields) | **Layout** | `GarmentProfile` |
| One jersey design made on a layout (opened in Studio) | **Project** (since 2026-12-22) | `Design` |
| A batch of garments to produce from one layout | **Order** | `ProductionOrder` |
| One Photoshop execution of an order | **Run** | `AutomationJob` |

Brand name in the UI: **SHUZEE**. Never "PSD Automation", "profile", "automation" or "job" in visible text. Outside Studio, a Studio design is a "project"; "design file" still means a Photoshop PSD.

## Projects first (2026-12-22)
Projects are the centre of the app, as designs are in Canva (`docs/CANVA-WORKFLOW-PLAN.md`):
- A **Create** button (accent) tops the sidebar on every page, also Ctrl+N. It opens the "Create a project" dialog: layouts as garment pictures, one click starts a project.
- Sidebar: Create · Home · Projects · Orders · Runs, then **Setup** › Layouts.
- Home: search your projects, most-used layouts as picture tiles, "Continue working" and templates. Recent orders live on Orders (removed from Home 2026-12-22). The shared layout library lives on the Layouts page, under your own layouts (moved 2026-12-22).
- Project and layout cards show the garment picture (`GarmentThumb`, drawn from the layout's PNG presets). The Projects page skips the dark banner: header, then search and filter chips, then thumbnails.

## Kit wall (2026-12-22)
The owner found the UI too generic. The chrome stays quiet stone; **the jerseys carry the colour**, as designs do in Canva.
- **Display type:** Oswald 500/600 (`--display`, bundled via @fontsource; Bahnschrift SemiCondensed is the Windows fallback). It is used only for page titles, section heads, banner titles and the SHUZEE wordmark, in sentence case. Everything else stays Inter.
- **Home stage:** a dark kit wall. Headline, project search and Create on the left; three featured templates on the right, drawn on the shop's own layout and fanned like hanging kits (they straighten on hover or focus). Faint court lines (a centre circle and a halfway line) are the only decoration. The module banners use the same lines and title face; their tracked-caps eyebrows were dropped.
- **Template gallery on Home ("Start from a template"):** every template drawn on a ready layout ("Shown on" picks which), with group chips and a "Show more" button (not infinite, so the sections below stay reachable). One click makes a project with the template applied (`src/lib/templateProject.ts`) and opens Studio. Studio itself is unchanged.
- **Chips:** filter tabs app-wide are outlined pills; the selected one is solid ink.
- References studied (Inspo, 2026-12-22): glideapps-com (one prompt-like field as the hero), forestadmin-com (type alone on a flat field), milanote-com and diffusion-studio (the product's own canvas as the picture). Nothing was copied from them.

## System
- **Primary:** SuperDesign `deepseek-harness-premium-stone-institutional-workbench` ("Warm Stone Console", LSA). Why: it is a dense, light, three-pane productivity shell, so it fits tables, forms and a step editor. It keeps colour almost entirely out of the chrome.
- **Donor 1:** `blueprint-moss` (TEC). We borrow only the **mono label voice**: step numbers, file paths, counts and eyebrows are set in mono. The moss palette is not used.
- **Donor 2:** Inspo reference `tracebit-com`. We borrow only the **burnt-orange accent on a limestone canvas**, re-derived for AA contrast. It also suits a print shop.
- **Rejected:** `harbor-paper-console` (marketing-page rhythm, not an app shell); dark DAS systems (operators work long hours next to Photoshop's own dark UI, so a light canvas separates the two apps); `blueprint-moss` as the primary (its 676px section gaps don't suit a dense tool).

## Tokens (values from the primary unless marked *ours*)
- Canvas `#FAFAF8` · panel `#F3F2EF` · raised `#FFFFFF` · hairline `#E8E6E1` · strong hairline `#D9D6CF` (*ours*)
- Ink `#1C1917` · secondary `#6B645F` (*ours*, darkened from the primary's #78716C to reach 5:1 on the panel) · strong button `#292524` → hover `#000`
- Accent *ours*: `#C2410C` (5.2:1 on white); tint `#FFF1EA`. Used for: the active nav marker, the current step, progress, links and the focus ring. Under 5% of the area. It is never a big fill.
- Status *ours* (all AA on white): success `#15803D`/`#ECFDF3`, danger `#B42318`/`#FEF3F2`, warning `#B45309`/`#FFF7E6`.
- Type: Inter (bundled via @fontsource) for everything. Body 13px/1.5 (primary spec), titles 20px/500 at -0.5px, page titles 24px/600 (*ours*). Mono: `Cascadia Mono, Consolas, ui-monospace` (*ours*: Windows system fonts, nothing to bundle).
- Radius split: controls 6px, cards 12px, chips and status pills 9999px, tables 0 inside a 12px frame.
- Shadows: only the two near-invisible weights from the primary, plus a soft one for floating overlays.
- Motion: UI feedback ≤160ms ease-out; dialogs 180ms. Everything turns off under `prefers-reduced-motion`.

## Rules we inherit (primary guardrails)
1. The canvas stays warm off-white. It is never pure white or cool grey.
2. Use the solid near-black button only for the single highest-emphasis action in a view.
3. No gradients, photography, glass or blur in work screens.
4. Keep the persistent shell: sidebar on the left, the work area fills the rest.
5. Shadows stay near-invisible, except on floating overlays.

## Additions the library lacks
- Focus: 2px accent ring with a 2px offset on every interactive element.
- Empty, loading (skeletons), error and success states for every screen.
- Dismissible banners. A confirm dialog for every destructive action, plus Undo where it's cheap.
- Unsaved-changes guard in both editors.
- Minimum window 1100×700. Below 1280px wide the sidebar collapses to icons, with tooltips and the same keyboard order.

## 3D
Only on the sign-in and license screens: a slow halftone flow, adapted from ThreeUI Community "halftone-flow" (MIT © 2026 Meng To). It is re-coloured to the accent, capped at DPR 1.5, paused when hidden, shows a static frame under reduced motion, and has a CSS fallback when WebGL is missing. There is no 3D in work screens.

## Components adapted from Uiverse (MIT)
- Checkbox tick (rotated-border indicator) from Uiverse.io by IndexOC "moody-mouse-53", moved onto the native input so keyboard and focus still work.
- Switch track and knob from Uiverse.io by Javierrocadev "bright-catfish-97", re-tokened and given a visible focus ring.

## Module pattern (Dec 2026, chosen by the user)

Every module page follows the Home arrangement:

1. A plain page title (`PageHeader` with only `title`).
2. A dark intro banner (`HeroBanner` in `src/components/hero.tsx`, `compact` on module pages) holding the one-sentence purpose and the module's main actions. Each module has its own art composition (`art="layouts" | "orders" | "runs" | "help" | "settings" | "account"`), built from the same four shapes.
3. The content. Lists of things the user owns or can add (library, layouts, orders) are folder cards (`FolderGrid` + `FolderCard`): back sheet with tab, paper inside, front panel that tilts open on hover/focus.

Editors (layout editor, order editor) keep their working header without a banner, so the form starts at the top of the screen.
