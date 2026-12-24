# Canva UI study (2026-12-24)

Studied in the owner's signed-in Canva account, view only. Nothing was created or changed there. The account uses Canva's dark theme; the structure is the same in the light theme. Measurements come from the live page (computed styles), at 1568 px wide.

## 1. The shell
| Piece | What Canva does | Measured |
|---|---|---|
| Icon rail | Far left, always there. Top: a panel toggle, then **Create** (a filled purple circle with +, label under). Then Home, Projects, Templates, Brand, Dream Lab, More, each an icon in a 36 px rounded square with a label under it. Notifications at the bottom. | Rail ≈ 72 px wide. Icon tile 36×36, radius 12, active tile filled (white 12%). Labels 11 px / 500. |
| Secondary panel | Opens beside the rail for pages with sub-sections (Projects: All projects, Recents, Your projects, Shared with you, Available offline, Manage links; Trash at the bottom). On Home it shows Starred and Recent designs. The toggle at the top hides or shows it. | ≈ 240 px. Items 40 px tall, radius 12, 14 px text. Active item filled with a soft accent tint (purple 30%). |
| Content sheet | The page sits on a big rounded "sheet" that floats a few px off the window edges. The window background behind the rail shows around it. | Sheet inset ≈ 8 px, radius ≈ 16 px. |
| Sheet header | Every main page opens with the same header: a soft colour wash fading into the sheet, a large centred title, and a large search field under it. | Title 40 px / 500 (Brand) and bigger on Home. Search 800×64, radius 12, a glowing accent border. |

## 2. Page patterns
- **Home:** wash header with "What will you … today?", pill tabs (Home / Templates) that switch the same header between searching your work and searching templates, a big search, then a row of **coloured icon tiles** for what to make (Business card, Presentation, Poster…, plus Custom size and More). Then **Recently opened** (grid of thumbnails, See all), then more.
- **Projects:** wash header with title, big search, and **filter pills with a dropdown arrow** (Type, Category, Creator, Date modified). A small toolbar on the right: sort, grid/list, + (new folder). Sections with collapsible headings (chevron): **Recents** (a one-row carousel with an arrow button), **Folders** (folder icon tiles with name and privacy), **Designs** (grid).
- **Templates:** the same header (Templates tab selected), category pills with icons under the search (Education, Business, Video, Social media). Then **Explore templates**: pastel gradient category cards with an illustration on the right. Then carousels (Recently viewed, Inspired by your designs, per type) where each template keeps its own shape at one row height, with a round arrow button on the right edge.
- **Brand:** same header and filter pills; an empty state is a dashed rounded box (radius 12) with an illustration, a 18 px / 600 title and one line.
- **Create a design:** a large modal (not a page). Left: a category list with small coloured icons (For you, Presentations, Social media, Photo editor, Videos, Print, Docs, …, Custom size, Upload). Top: a search "What would you like to create?". Body: sections (Frequently used, Popular, Try something new) of grey tiles with a centred illustration and the label under the tile. The close button floats outside the modal's top-right corner.

## 3. Cards
- **Design card:** the thumbnail sits centred on a soft grey tile (radius ≈ 12); the tile is the hit area. Under it: the name (one line, cut with …) and, on the next line, a small type icon + "Edited 11 days ago". A **Private** chip sits on the tile's top-left. Hover: a dark pill with **copy** and **⋯** appears top-right on the tile. No visible buttons until hover.
- **Template card:** the template itself, no tile, radius ≈ 10; hover shows star and ⋯ in a dark pill top-right; a small crown marks paid ones.
- **Folder:** a coloured folder icon, the name beside it, a privacy chip under.
- **Category card (Explore templates):** pastel gradient tile, label left, illustration right, ≈ 150×55.

## 4. Visual language
- One sans throughout (Canva Sans). Big, friendly, medium-weight titles (no condensed or all-caps display). Section heads 24 px / 600. Body 14 px. Small meta 11–12 px.
- Accent: one brand colour used for Create, the active rail tile, focus and the search glow. Large soft gradient washes only in the sheet headers.
- Radii: 12 px on almost everything (tiles, inputs, nav items, cards); pills fully round; the sheet 16 px.
- Low chrome: no card borders, separation comes from tile colour and spacing. Few lines. Hover reveals actions.
- Motion is subtle: hover fades, the panel slides.

## 5. What we take, with our branding
Keep: SHUZEE name and mark, burnt orange (#C2410C) as the one accent, Inter, our words (Projects, Layouts, Orders, Runs). The Studio editor is not touched.

| Canva | SHUZEE |
|---|---|
| Icon rail with Create on top | 72 px icon rail: Create (orange circle), Home, Projects, Templates, Layouts, Orders, Runs; More (admin, help, settings) at the bottom with the account |
| Secondary panel | A panel per section: Projects (All, Recent, by layout, Trash later), Orders (All, Drafts, Done, Failed), Layouts (Your layouts, Library), More (Imports, Review, Assets, Library, Tutorials, Settings). Toggle to hide it. |
| Rounded content sheet | The whole work area on one rounded sheet over the window background |
| Wash header with title + big search | Same on Home, Projects, Templates, Layouts, Orders, Runs (replaces the dark banners) |
| Home / Templates tabs in the header | Home header switches between "Search your projects" and "Search templates" |
| Coloured icon tiles | One tile per ready layout (its garment picture), plus "New layout" and "More" |
| Filter pills with ▾ | Projects: Layout, Edited, Orders; Orders: Status, Layout; Templates: Group |
| Collapsible sections, Recents carousel | Projects page: Recents carousel, Designs grid |
| Templates page | New page: category cards per template group, carousels per group, all drawn on your layout |
| Create a design modal | Our Create dialog restyled to match (left category list with icons, sections of tiles, close outside) |
| Design card | Grey tile + centred picture, name + one meta line, hover pill with copy and ⋯ |
| Empty states | Dashed rounded box with icon, title, one line |
