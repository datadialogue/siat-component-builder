# SIAT Component Builder

Build interactive components for the SIAT website, then paste them into SFU's AEM through an **HTML component**. Nothing to install for editors: open the builder, pick a component, edit, and copy.

## For the website editor

1. **Pick** a component on the left: Split Gallery, Hero / Carousel, Image Hover Reveal, Card Grid, Stats, Accordion, Tabs, or Custom Block.
2. **Edit:**
   - Click anything in the preview to select it. A toolbar appears on it to move, duplicate, add, delete, replace an image or open it in the panel. The panel opens that item on its own; use the arrows to step through items and ← or Esc to go back.
   - Click selected text again (or double-click) to type in place.
   - Drag items in the preview or the panel to reorder them.
   - Drop image files onto images to preview them.
3. **Style:** use the **Style** tab for variants, theme, colours (SFU, SIAT, and tints and shades of each), background, corners and width, and the **Motion** tab for entrance animations, hover effects and component behaviour.
   - **Sizes:** the Style tab lists each text part (for example Cards › Title) with a size slider that applies to every item. You can also select text in the preview and use **A−/A+** on its toolbar. **Text size** under Theme scales all text.
   - **Global settings** (globe icon) apply to every component. They start at the SFU defaults, such as square corners like sfu.ca. A value set on one component shows in blue, and its **Global** button switches it back.
4. **Check** each size with the toolbar icons (Full, Column, Tablet, Phone) or drag the frame edges. Turn on **Live SFU CSS** to see it with sfu.ca's real stylesheet.
5. **Export:** copy the HTML. In AEM, add an **HTML** component, click Edit, paste and save.
6. **Images:** upload them to AEM Assets and paste their `/content/dam/…` path into the image field. Dropped files only show in the preview, and Export will warn you.
7. **Save, reuse & push updates:**
   - Sign in with **Google** to store unlimited named instances of any base component in **Cloud Firestore** (for example, multiple Hero banners or Card Grids used on different pages), organized in your **Personal** workspace or **Teams** you create.
   - Track where each instance is used, tag it, view/restore **version history**, and duplicate instances to reuse layouts with different data.
   - **Export / Push:** copy self-contained **AEM HTML** or push a **Live Embed** so future clicks on **Push new content** update your SFU page automatically.
8. **Accessibility & ARIA:** use the **A11y** tab in the inspector to set a custom region `aria-label` and run live WCAG 2.1 AA / ARIA checks (alt text, generic links, heading order, contrast, ARIA references, and pause controls).

## Deploy to Google Cloud & Firebase

Run the automated setup wizard (requires a Google / Firebase account):

```bash
npm run firebase:setup
```

See [docs/FIREBASE_SETUP.md](docs/FIREBASE_SETUP.md) for the full automated setup, GitHub Actions CI/CD workflow (`.github/workflows/firebase-deploy.yml`), and local Firebase Emulator instructions.

## Mockup: build a page

The **Mockup** tab builds a whole page from components, the way you would lay out a page in Canva.

- **Add** sections from the left panel: click a thumbnail (or one of its variants) or drag it onto the page. Hover between two sections for a **+**, or use **Add section** at the bottom.
- **Edit in place:** click any section to edit it with the panel on the right. Click text twice to type, and use the toolbars for items and sizes, as in Build.
- **Hover a section** for its bar: drag ⠿ to move it, move it up or down, **switch** component, duplicate, copy its HTML, or delete it.
- **Switch** shows your section's content in every other component and variant. Pick one to swap; ⌘Z undoes it.
- **Sections** lists the page in order (drag to reorder, double-click to rename). The page menu at the top opens other pages and creates new ones: blank, the SIAT homepage, or the showcase layouts.
- **Export** lists each section's HTML. Each section is its own AEM HTML component, so paste them in order.

## For developers

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # contract tests for every component
npm run build      # static site in dist/
```

- **Add a component:** `npm run new:component -- my-thing "My Thing"`, then follow [docs/ADDING_A_COMPONENT.md](docs/ADDING_A_COMPONENT.md). An agent can do this from that doc plus [CLAUDE.md](CLAUDE.md).
- **Deploy:** the output is a static folder.
  - **GitHub Pages:** push to `main`; `.github/workflows/deploy.yml` builds with `BASE_PATH=/<repo>/`.
  - **Vercel or Netlify:** build command `npm run build`, output directory `dist`.
