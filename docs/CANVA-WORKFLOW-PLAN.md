# Canva-style workflow for SHUZEE: findings and plan

Written 2026-12-22. **Built 2026-12-22:** Phase 0 (Projects naming, Create button, Projects page, Home), Phase 1 (Create a project dialog), Phase 2 (order dialog, 3 steps, background routes), and from Phase 3 the layout pictures on Layouts cards. Not built: project folders, Orders page filter chips.

**Goals:**
- **"Design" becomes "Project"** in the app, and projects become the centre of the app, the way designs are in Canva (see section 0).
- **New project** opens a "Create a project" modal that lists the layouts, the way Canva lists formats.
- **New order** opens as a modal, not a separate page.
- Other Canva patterns that fit SHUZEE are listed below as later phases.
- **The Design Studio editor is not changed** by any of this (owner decision, 2026-12-22).

We take Canva's *workflow*, not its look. The app keeps the Workshop design system (`docs/DESIGN-DIRECTION.md`): warm stone, burnt orange `#C2410C`, Inter 13 px. Don't use Canva's purple, dark gradients or wording.

---

## 0. Projects first (owner decision, 2026-12-22)

The owner's words: "instead of design I want to make it as project, and I want the design to the highlight of the app, just like canva".

**Naming**
- In the UI, a **Project** is what is called a design today: one jersey design on one layout, opened in Studio.
- Every visible word changes: sidebar "Designs" → **Projects**; "New design" → **New project**; "Create a design" → **Create a project**; "Pick a garment to design on" → "Pick a layout for your project"; empty states, toasts and confirmations to match.
- In the order form, the source "Studio design" → **Project**.
- Code names stay (`Design`, `/designs`, `api().designs`), the same rule as Layout = GarmentProfile. The route can get an alias `/projects` → same page, keeping `/designs/:id` links working.
- The Studio editor itself is not changed (its own wording included), per the earlier decision.
- `docs/DESIGN-DIRECTION.md` UI words become Layout, **Project**, Order, Run.

**Projects at the centre, like Canva**
- **Create button** at the top of the sidebar on every page, plus Ctrl+N. It opens the Create a project modal (Phase 1).
- **Sidebar order:** Create, Home, **Projects**, Orders, Runs, then Layouts lower down as setup (they are made once and used many times; projects are the everyday work).
- **Home becomes project-first** (replaces today's "Start now / New order" hero):
  1. a large search "Search your projects";
  2. a quick-create row: your most-used layouts as picture tiles, one click starts a project;
  3. **Continue working**: your recent projects as big thumbnails (name, layout, "Edited 3 days ago"), "See all" to Projects;
  4. below that, smaller: recent orders and runs with their status.
  - A first-time user with no layout sees one clear step: "Set up your first layout", then the same page fills with projects.
- **Projects page** (today's Designs page) laid out like Canva Projects:
  - search with chips **Layout · Date modified · Has orders**, sort, grid/list toggle;
  - Recents strip, then Folders (later), then all projects as a thumbnail grid;
  - each card: thumbnail, name, layout, edited time; hover actions Open · Make a copy · Use in an order · ⋯ (Rename, Delete).
- **Thumbnails everywhere:** project thumbnails are drawn from the saved design with the existing `thumbRender` / thumb worker (outside Studio), cached per project and refreshed when it is saved.
- **Orders start from a project:** a project card's "Use in an order" opens the order modal with the project filled in (Phase 2).

**Build (new Phase 0, about 1.5–2 days, before or together with Phase 1)**
1. Rename the UI words (sidebar, Designs page, dialogs, order form, Home, tutorials text) and update `DESIGN-DIRECTION.md`.
2. Sidebar: Create button, new order of items.
3. Project thumbnails: cache and component.
4. Projects page: search, chips, sort, grid/list, card actions.
5. Project-first Home.
6. Checks: tsc, vitest, vite build, browser-mock screenshots against the Workshop system; grep the renderer for leftover user-facing "design" words outside Studio.

---

## 1. How Canva's workflow fits together (explored in the owner's account, 2026-12-22, view only)

Canva's whole workflow is one loop: **start → edit → organise → share/export → come back**. Every step happens in a modal, a side panel or an anchored panel over the work, so you rarely leave the page you're on.

### 1.1 Start: the Create button and "Create a design" modal
- **Create** sits at the top of the left rail on every page (Home, Projects, Templates).
- It opens a large modal (✕ and Esc close it):
  - **Left rail:** "For you", then categories (Presentations, Social media, Print, Videos, Docs, …), with **Custom size** and **Upload** at the bottom.
  - **One search box at the top,** "What would you like to create?". It filters formats live ("jersey" left one card).
  - **For you** shows rows: *Frequently used*, *Popular*, *Try something new*.
  - **A category** shows filter chips at the top (Print: Popular · Marketing · Cards & Stationery · …), then a card grid.
  - **A card** is a big tile with a picture of the format, then the name and size under it ("Document (A4, Landscape)", "29.7 × 21 cm"). **One click opens the editor on a new blank design.** There is no second step.
  - **Custom size:** Width · Height · Units, "Create new design", plus "Popular layouts" cards.
- **Other ways to start:** the Home quick-create icon row; File › *Create new design* inside the editor; "Customize this template" from a template preview.

### 1.2 Start from a template
- **Templates page:** one search ("Search millions of templates"), topic chips, "Explore templates" category tiles, and "Recently viewed".
- **Clicking a template opens a preview modal, not the editor:**
  - the big preview;
  - the title, format and size ("Instagram Post (Square) · 1080 × 1080 px") and the author;
  - **one main button, "Customize this template"**, plus star and ⋯;
  - "More like this" underneath.
- **Inside the editor, the Templates side panel** is already limited to this design's format. It has a search box, topic chips, "Recently used" and "More templates for you". A click applies the template to the open design.

### 1.3 Edit: the editor shell
- **Top bar:** Home · **File** · **Resize** · Editing mode ▾ · save status (cloud icon) · design title · avatar · comments · **Share**.
- **Left rail, then one side panel at a time:** Templates, Elements, Text, Brand, Uploads, Tools, Projects, Apps, Background. **Every panel follows the same order:**
  1. a search box at the top;
  2. chips or tabs;
  3. "Recently used";
  4. "Recommended for you";
  5. "Browse categories" (icon tiles), with "See all" on each row.
- **Text panel:** "Add a text box" (main button), then Brand Kit fonts, then default styles (*Add a heading / subheading / body*), dynamic text, and recent text.
- **Uploads panel:** "Upload files" (main button), then tabs: Images · Videos · Audio · Designs · Folders.
- **Projects panel:** your designs, folders and images *inside the editor*, so you can pull in other work without leaving it.
- **Selecting an element:**
  - a **context toolbar** appears across the top of the canvas (font, size, colour, B/I/U, alignment, Effects, Animate, Position);
  - a **small floating toolbar** sits right on the element (rotate, lock, duplicate, delete, ⋯).
- **Right-click menu:** Copy, Copy style, Paste, Duplicate, Delete, Layer ›, Align to page ›, Lock ›, Link, and more, each with its shortcut shown.
- **Bottom bar:** Notes · zoom slider and % · **Pages** (a page strip with + to add) · grid view · full screen.

### 1.4 Organise: the File menu, Move, Version history and Projects
- **The File menu opens with a design card** (title with a pencil to rename, "Your projects › Facebook Post · by …", size). Then:
  - **Create new design · Upload files · Make a copy**
  - Page view · Rulers and guides
  - **Save** ("All changes saved") · Make available offline · Star · **Move** · **Download** · **Print** · **Version history** · Move to trash
  - Settings · Accessibility · Find and replace · Help
- **Move** is a small modal: "Currently saved in: Your Projects", a folder search, Recent / All tabs, and a folder list.
- **Version history** is a full-screen view:
  - a big preview;
  - a right-hand list of versions, each with a time and an author ("Current version", "9:50 AM, Dec 13", "… (design created)");
  - a "Highlight changes" toggle;
  - **Make a copy** and **Restore** at the top; **Exit** to go back.
- **Projects page:** search ("Search designs, folders and uploads"), filter chips (Type · Category · Creator · Date modified), sort and grid/list buttons, and + for a new folder. Then Recents (a strip), Folders, and Designs (a grid).
- **Every design card** shows a thumbnail, "Private", the format icon, the name and "Edited 3 days ago". On hover it shows *Make a copy* and *⋯*.

### 1.5 Share and export: an anchored panel that steps forward
- **Share** opens a panel under the button:
  - people and access;
  - Copy link;
  - a grid of actions (Download, Present, public link, … "See all").
- **Download is step 2 in the same panel,** with a back arrow. Its fields: File type ▾ (PNG "Suggested"), Size slider, Quality (segmented), toggles, then **one main button**.

### 1.6 Change size: Resize
- **Resize** is a dropdown with:
  - a search box;
  - "Suggested" cards;
  - categories with **checkboxes, so several formats can be picked at once**;
  - two buttons: **Copy & resize** and **Resize this design**.

### 1.7 Come back: Home
- **Home has:**
  - one big search;
  - a quick-create icon row;
  - **"Continue designing"**: recent designs as thumbnails, with "Show more" and "See all".

### Patterns that come up again and again
1. **You always choose from pictures** (format cards, template previews, thumbnails), never from a bare list or a form.
2. **Short tasks happen over the work, never on a new page:** modals (Create, template preview, Move), side panels (Templates, Uploads, Projects), anchored panels (Share, Download, Resize).
3. **Multi-step panels go forward in place, with a back arrow, and end on one main button.**
4. **Every chooser and panel has the same order:** search, then chips, then Recent, then Recommended, then Categories.
5. **Recent work is always one click away,** on Home, in Projects and in the editor's Projects panel.
6. **Every design action is in the editor's File menu,** under a card that says what and where the design is.
7. **Nothing is lost:** saving is automatic and the status is always visible, there is version history with Restore, and Make a copy is available everywhere.

## 2. How SHUZEE works today

Mapped from the code on 2026-12-22.

| | Today |
|---|---|
| **New design** | **Designs › New design** opens `GarmentPicker` (`src/pages/Designs.tsx:15-56`). It is a 560 px dialog with a **plain text list** of layouts (name · "N parts · N sizes · N fields" · status badge), no pictures. A click saves an `emptyDesign` and opens Studio. Home has no New design button. |
| **Layouts** | `GarmentProfile` comes from `api().profiles.list()`. `previewImage` exists on the type but is always `""`. A real preview source already exists: `api().layout.preview(profile, sizeId)` returns each part's PNG and its position (used by `LayoutStep`). |
| **New order** | It is a **full page**: `/orders/new` and `/orders/:id` → `OrderEditorPage`, 1,074 lines in one file (`src/pages/OrderEditor.tsx`). It holds: the order details card, the rows table, the "Before you run" checklist, and the run dialogs. Its unsaved-changes guard (`src/lib/unsaved.tsx`) is built around leaving the page. |
| **Dialog pieces** | `Dialog` in `src/components/kit.tsx:184` gives a portal, focus trap, Esc and backdrop close, `locked`, and sizes `medium` 560 px and `wide` 920 px. `useFeedback().confirm` and `toast` are also available. |

---

## 3. Plan

### Phase 1: the "Create a project" modal

This replaces `GarmentPicker`.

**What you see:** a large modal, about 1100 × 720 and capped at 92 % of the window.
- **Header:** "Create a project" on the left, one search box ("Search layouts"), and ✕.
- **Left rail:**
  - **For you**;
  - one entry per **layout category**, using the profile `categoryIds` and the names from the Layouts page;
  - **From the library** (shared library layouts, which get added on pick);
  - at the bottom, **New layout** (opens the layout wizard `/layouts/new`, our version of "Custom size");
  - **Upload a design** (the existing vectorize/upload start).
- **For you shows:**
  - **Recently used**: the layouts of your newest designs, so the 4 you use most come first.
  - **All your layouts**: ready layouts first, then "Needs setup".
- **Layout card:**
  - a **garment preview**: the layout's front and back panels drawn small on the stone background, from `layout.preview`;
  - the name;
  - a meta line: "Front · Back · 2 sleeves" and the size range "S–3XL";
  - a status badge only when the layout needs setup.
- **Clicking a ready card** creates the design and opens Studio in one step, as Canva does, with no second dialog.
- **Clicking a "Needs setup" card** shows what's missing and a "Finish setup" button that opens the layout.
- **Search** filters cards live across every category. When nothing matches, "No layouts match 'x'" with a Clear button.
- **Keyboard:** arrows move between cards, Enter picks, Esc closes, and the focus ring is visible.

**Where it opens from:**
- A **Create** button at the top of the sidebar (`AppShell.tsx`), on every page.
- **Ctrl+N**.
- Designs › New design.
- The Layout card's "Start design".
- Home (Phase 3).

**Build:**
1. **Layout thumbnails.**
   - Add a main-process IPC `layouts:thumb(profileId)`. It draws the reference size's part PNGs side by side into one small PNG (about 360 px wide). The code that places the parts is already in `previewLayoutSize`.
   - Cache it at `<userData>/thumbs/layouts/<id>-<hash>.png`. The hash comes from the preset file paths and mtimes, so it rebuilds when the layout changes.
   - The renderer gets a `LayoutThumb` component with a skeleton while it loads.
2. **`CreateDesignDialog`** in `src/components/create/CreateDesignDialog.tsx`, built on the kit `Dialog` with a new `size="xl"`.
   - It uses `startDesign()` as it is today.
   - Library layouts call the existing add-from-library path first.
3. **`useCreateDesign()` context** in `AppShell`, so any page can open the modal.
4. **Tests:** live-search filtering, ordering (recent, then ready, then needs setup), the thumbnail cache key changing when a preset file changes, and keyboard navigation.

**Done when:**
- Every entry point opens the same modal.
- A click on a ready layout lands in Studio with a new design.
- Thumbnails show for local and library layouts.
- Search, empty and loading states work.
- It works at the 1100 × 700 minimum window size.

### Phase 2: New order as a modal

**What you see:** "New order" opens a **wide modal over the page you're on**: Orders or Home. (Studio's "Use in an order" link stays as it is and lands on Orders with the modal open.)
- It is a **3-step panel that goes forward in place**, like Canva's Share › Download, with a step bar and a back arrow:
  1. **Design.**
     - Pick the Studio design as a card grid of design thumbnails, filtered to the chosen layout, with the layout chooser on top as cards; or "Photoshop file…".
     - Arriving from Studio's link, this step is already filled in and shows as a summary, so the modal opens on step 2.
  2. **Players.**
     - The rows table: one column per field, then Size and Qty, with "Add row" and "Paste rows…".
     - Sizes as **chips** in each row's Size cell.
     - A running total in the footer: **"18 jerseys · S 4 · M 9 · L 5"**, so the count is always visible.
  3. **Output.**
     - Order name, customer, Save as (PSD/PNG/JPG), output folder, file-name pattern with the preview.
     - The **"Before you run" checklist** sits next to these fields.
     - **One main button: "Run order"** (or "Run in Photoshop"). Secondary: "Save for later".
- **After Run:** the same modal switches to the existing run progress, then done or error, with "Open folder" and "View run".

**Editing an existing order:** clicking an order on the Orders page opens the same modal on step 3 (summary), with steps 1–2 a click away.
- **Big orders:** a "Open full screen" button in the modal header switches to the full-page editor. Keep the full page for long tables (100+ rows), where a modal is cramped.
- **Links still work:** `/orders/new` and `/orders/:id` stay as routes. When they're reached from inside the app, they draw **the modal over the page you came from** (React Router "background location"). When they're opened directly, they draw over the Orders list.

**Build:**
1. **Split `OrderEditor.tsx`** without changing any behaviour:
   - `useOrderDraft(orderId | new, query)` takes the state, loading, `changeLayout`, validation, save and `startRun`.
   - `OrderDetailsFields`, `OrderRowsTable`, `OrderChecklist` and `RunDialog` become their own files.
   - The full page then uses these same pieces. Check that the full page works exactly as before.
2. **`OrderDialog`** puts the same pieces into the 3-step modal.
3. **Unsaved changes:** closing the modal (✕, Esc, backdrop) with unsaved changes asks "Save this order?" (Save / Discard / Keep editing), with the same rules as the page guard. The backdrop never closes it silently once anything has been typed.
4. **Routing:** background-location routes in `App.tsx`. Studio is not changed: its "Use in an order" keeps going to `/orders/new?layout=…&design=…`, which now shows the modal over the Orders list with the design filled in.
5. **Tests:** step validation (Next disabled with the reason shown), the draft surviving back and forward, the unsaved prompt, the deep link drawing over Orders, and the full page still passing the existing tests.

**The Photoshop flow:**
- Running orders is unchanged: same `jobs.runOrder`, same validation, same output.
- Only *where the form shows* changes: a modal instead of a page.
- The "Photoshop file" source keeps its file picker in step 1.

**Done when:**
- An order can be created and run end to end from the modal, for both a Studio design and a Photoshop file.
- An order can be edited from the Orders list.
- The deep links work.
- No order data is lost on close.
- The full-page editor still works.

### Phase 3: Canva patterns worth adopting next (optional)

**Design Studio is out of scope.** The owner decided on 2026-12-22 that the Studio editor gets no changes in this work. Home and the Projects page moved to Phase 0.

- **Folders for projects** (Canva's Folders and Move): create a folder, move projects into it, filter by folder.
- **Orders page:** the same search, chips and sort as the Projects page; a click on an order opens the order modal.
- **One order in every chooser** outside Studio (Layouts page, library): search, then chips, then Recent, then categories.

### Order of work and rough size

| Phase | Work | Size |
|---|---|---|
| 0 | Rename to Projects, sidebar Create, project thumbnails, Projects page, project-first Home | ~1.5–2 days |
| 1 | Thumbnails IPC and cache, CreateDesignDialog, Create button, Ctrl+N, tests | ~1.5 days |
| 2 | Split OrderEditor (no change), OrderDialog with 3 steps, background routes, unsaved prompt, tests | ~3 days |
| 3 | Project folders, Orders page filters, chooser layout | ~1.5–2 days, can be done piece by piece |

Each phase ends with:
- tsc, vitest and the vite build passing;
- screenshots in the browser mock (`?gen=admin`), critiqued against the Workshop system;
- the owner trying it in the running app.

Nothing is committed unless the owner asks.

## 4. Decisions for the owner

1. **What a project holds:** one design (recommended, the same as Canva), or a folder holding several designs for one team?
2. **Order modal:** 3 steps (recommended, as Canva does it) or one long scrolling modal?
3. **Keep the full-page order editor** behind "Open full screen" for big orders? (Recommended: yes.)
4. **Where to start:** Phase 0 + 1 together (recommended: they make the new project-first app), or Phase 2 first?
