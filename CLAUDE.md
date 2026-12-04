# SIAT Component Builder

This is a static React (Vite + TypeScript) app. People use it to build interface components and export them as **self-contained HTML snippets** for the "HTML" component of SFU's AEM CMS, used on the SIAT website.

## Commands

- `npm run dev`: builder at http://localhost:5173
- `npm test`: Vitest, including the component contract test (`tests/components.test.ts`)
- `npm run typecheck`, `npm run build` (outputs static `dist/`)
- `npm run new:component -- <id> "Name"`: scaffold a component

## Adding or changing components

Read `docs/ADDING_A_COMPONENT.md` first. In short, components live in `src/components/<id>/index.tsx` (`defineComponent`) with an optional `runtime.es5.js`. They are auto-registered, and the inspector UI is generated from `fields`. Don't write editor code for a new component.

## Hard constraints for exported HTML (SFU AEM + CLF4 CSS)

- Inline `style` only. AEM strips `<style>`. Every declaration needs a trailing `;`, which `finalizeForAEM` adds.
- Use px or em, never rem (the site root is 10px). Undo CLF4 globals with the `ctx.sx` helpers.
- No `<ul>/<ol>/<li>` (CLF4 bullets), no `<h1>`, no media queries.
- Runtime JS must be ES5, scoped to `root`, safe across multiple instances, and must respect `S.rm`.
- Content must still make sense if scripts don't run.
- Original reference that worked in AEM: `reference/sfu-gallery_6.html`.

## Architecture

| Path | What it does |
|---|---|
| `src/lib/types.ts` | Field schema, `ComponentDef`, `RenderCtx`, `Doc` |
| `src/lib/ctx.ts`, `src/lib/sx.ts`, `src/lib/rich.ts`, `src/theme/theme.ts` | Render context, CLF4-proof style helpers, rich-text styler, SFU and SIAT palette (`PALETTE`, ramps), themes, background-derived tokens |
| `src/lib/common.ts` | Shared settings resolution: SFU defaults → global settings → component `commonDefaults` → the doc's local overrides. `doc.common` holds overrides only (`v: 2`); v1 docs are migrated on load |
| `src/lib/fieldPath.ts` | Maps a selected path (e.g. `rows.0.cards.2.title`) to its list items and field. Used by the inspector's item view and the preview toolbar |
| `src/export/render.ts` | `renderDoc` → `renderToStaticMarkup` → `finalizeForAEM` → append runtime script → header and state comment |
| `src/export/sizes.ts` | Per-part text sizes (`props._sizes`, keyed like `cards/title`) and the shared Text size, applied to the markup before builder attributes are stripped. `ctx.edit` attributes are therefore emitted in export renders too |
| `src/export/lint.ts`, `src/export/a11y.ts` | AEM + WCAG 2.1 AA / ARIA checks shown in the Export dialog and Inspector A11y tab |
| `src/export/liveEmbed.ts` | ES5 AEM-safe live embed snippet loader reading public `published/{id}` docs from Firestore REST API |
| `src/firebase/*`, `src/cloudStore.ts` | Firebase Auth (Google Sign-In), Firestore persistent component instances, Personal & Team workspaces, version history, and Live Push (with automatic local fallback when unconfigured) |
| `src/export/state.ts` | lz-string state comment, so exported snippets can be re-imported |
| `src/runtime/*.es5.js` | Shared runtime (`base`, `reveal`, `hover`). Only the modules a snippet uses are included |
| `src/store.ts` | zustand + zundo (undo/redo), per-component drafts, localStorage autosave, saved library |
| `src/editor/*` | UI: `Library`, `Preview` (iframe + `preview/bridge.js` for click-select, the floating item toolbar, click-again inline edit, drag-reorder, image drop), `inspector/*` (generated fields, the selected item on its own, dnd-kit lists, Tiptap rich text, `ColorPicker`), `GlobalSettings`, `ExportDialog`, `ImportDialog`, `SavedMenu` |

The **Ideas** page (`#ideas`, `src/ideas/`) shows findings from Webby school winners. Each one has screenshots in `public/ideas/` and live examples that come from `src/ideas/examples/<component>.ts`. "Photos" mode fills the examples with sfu.ca/siat images (`src/ideas/siat.ts`) and sample text. `tests/ideas.test.ts` checks that every example renders AEM-clean in both modes.

The **Mockup** view (`#mockup`) is the **page builder** (`src/page/`). A page is a stack of sections, and each section is one component doc and one AEM HTML component. In page mode the store loads the active section into `doc`, and `syncSection` in `store.ts` writes every `doc` change back into `page.sections` in the same state change, so the inspector, preview toolbar and undo work unchanged. The preview iframe renders every section (`Preview page`, bridge `renderSections`) and re-renders only those that changed. Bridge messages carry the `section` id; a message from another section activates it first. The bridge also draws the section bar, the "+" inserter and the drop line, and accepts drags from the Add panel (`application/x-sfub-add`). **Switch component** (`page/switch.ts`) carries content between components by field role (heading, intro, item title/text/image/link), with no per-component code. Templates (`page/templates.ts`) come from `src/mockup/homepage.ts` (the real sfu.ca/siat homepage) and `showcase.ts`. Pages are saved in localStorage (`sfub:pages:v1`). Tests: `tests/page.test.ts` and `tests/mockup.test.ts`.

The **Project Showcase** component (`src/components/showcase/`) builds its year and topic filters from the projects' own `term` and `topic` fields. With JS, it opens on random picks from the most recent years, spread across topics. Its default content is real projects from sfu.ca/siat/showcase (`projects.ts`). `tests/showcase.test.ts` runs the runtime in jsdom.

**Global settings** (`store.globals`, saved in localStorage) apply to every component. Renders take `opts.globals`; the export state comment records them, so a re-imported snippet keeps its look (`pinExportedGlobals`). sfu.ca uses square corners, so `DEFAULT_COMMON.radius` is `'none'`.

In dev, `window.__sfub` is the store (useful for browser automation).

## UI conventions

Keep the builder UI quiet: icons and short labels, with help only behind `?` popovers (`<Help>`). It must stay responsive. Below 1024px the library becomes a drawer; below 768px the inspector becomes a bottom sheet.
