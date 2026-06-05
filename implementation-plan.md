# Implementation Plan — PDF Page Editor

## Tech Stack (already installed)

| Layer | Package | Version |
|-------|---------|---------|
| Build | Vite | 8.x |
| UI Framework | React | 19.x |
| Language | TypeScript | 6.x |
| Component Library | MUI + MUI Icons | 9.x |
| PDF Rendering | react-pdf (pdfjs-dist) | 10.x |

**No additional libraries required.** PDF modification (page deletion, reordering) and highlight-box rendering will be handled with the Canvas API and in-memory PDF manipulation via `pdfjs-dist` (already bundled with `react-pdf`).

---

## Existing Codebase

The project is scaffolded with a working file-picker in `App.tsx`. The PDF.js worker is configured in `pdfWorker.ts`. MUI theming is wired up in `main.tsx`. All styling defers to MUI — `index.css` is empty.

---

## Architecture Overview

### Layout

The app uses a two-panel layout once a PDF is loaded:

```
┌─────────────────────────────────────────────────────────┐
│  Toolbar: [Select PDF]  filename.pdf  [Download]        │
├────────────┬────────────────────────────────────────────┤
│  Sidebar   │                                            │
│  (fixed    │         Main Preview Area                  │
│   width,   │                                            │
│   scroll-  │   Full-size page + highlight overlay       │
│   able)    │                                            │
│            │                                            │
│  ┌──────┐  │                                            │
│  │ p. 1 │  │                                            │
│  │  [×] │  │                                            │
│  ├──────┤  │                                            │
│  │ p. 2 │  │                                            │
│  │  [×] │  │                                            │
│  ├──────┤  │                                            │
│  │ p. 3 │  │                                            │
│  │  [×] │  │                                            │
│  └──────┘  │                                            │
│            │                                            │
│  Drag to   │                                            │
│  reorder   │                                            │
├────────────┴────────────────────────────────────────────┤
```

- **Sidebar** — fixed-width (~200px), vertically scrollable, contains page thumbnails in a single column. Handles page selection, deletion, and drag-and-drop reordering.
- **Main area** — fills remaining width. Shows the selected page at reading size with the highlight drawing overlay on top.

### File Structure

```
src/
├── App.tsx                    # Root: two-panel layout, holds top-level state
├── main.tsx                   # Entry point, MUI ThemeProvider
├── pdfWorker.ts               # PDF.js worker config
├── hooks/
│   └── usePdfDocument.ts      # Loads PDF file → pdfjs document + page count
├── components/
│   ├── FileUpload.tsx          # File picker UI (extract from App.tsx)
│   ├── Toolbar.tsx             # Top bar: download, file-change actions
│   ├── PageThumbnail.tsx       # Single thumbnail card: preview + delete button + drag handle
│   ├── PageSidebar.tsx         # Scrollable sidebar column of PageThumbnails with drag-and-drop reorder
│   ├── PageCanvas.tsx          # Full-size page render with highlight-box drawing
│   └── HighlightLayer.tsx     # Transparent overlay that captures mouse events for box drawing
└── types/
    └── index.ts                # Shared types (PageState, HighlightBox, etc.)
```

### State Model

```ts
interface HighlightBox {
  id: string;
  x: number;       // % of page width (0-1) for resolution-independence
  y: number;
  width: number;
  height: number;
  color: string;
}

interface PageState {
  originalIndex: number;        // 1-based page number from the source PDF
  deleted: boolean;
  highlights: HighlightBox[];
}

// Top-level state in App.tsx
// file: File | null
// pages: PageState[]            — ordered array; reordering = moving items
// selectedPageIndex: number | null  — which page is shown in the editor canvas
```

---

## User Stories

### Epic 1 — PDF File Selection

> **As a user, I want to select a PDF file from my computer so that I can start editing it.**

#### Story 1.1 — File picker

| | |
|---|---|
| **Given** | The app is loaded and no file is selected |
| **When** | I click the "Select PDF File" button |
| **Then** | A native file dialog opens, filtered to `.pdf` files |

**Acceptance criteria:**
- Only `.pdf` files are accepted (MIME type check).
- After selection, the file name is displayed in the toolbar.
- Selecting a new file replaces the current document and resets all edits.

**Implementation notes:**
- Already partially implemented in `App.tsx`. Extract the file-input logic into a `FileUpload` component.
- On file load, create a `URL.createObjectURL` for the file and pass it to `react-pdf`'s `Document`.

---

### Epic 2 — PDF Page Viewing

> **As a user, I want to see all pages of my PDF so that I can decide which ones to edit.**

#### Story 2.1 — Page sidebar with thumbnails

| | |
|---|---|
| **Given** | A PDF file has been selected |
| **When** | The file finishes loading |
| **Then** | I see a vertically scrollable sidebar on the left with page thumbnails stacked in a single column, each labelled with its page number |

**Acceptance criteria:**
- The sidebar is fixed-width (~200px), spans the full viewport height below the toolbar, and scrolls independently of the main content area.
- Each page renders as a thumbnail using `<Document>` + `<Page>` from `react-pdf` at a reduced scale.
- Pages display their current order number (not the original page number).
- Loading state is shown while thumbnails render (MUI `Skeleton` or `CircularProgress`).
- Clicking a thumbnail selects it — the selected thumbnail is visually highlighted (border / elevation).
- The sidebar is the single place for page management actions (delete, reorder).

**Implementation notes:**
- `PageSidebar` wraps the thumbnail list in an MUI `Box` with `overflow-y: auto` and fixed width.
- Layout in `App.tsx` uses CSS flexbox: sidebar on the left, main preview area fills remaining space.
- `PageSidebar` renders an array of `PageThumbnail` components inside a `<Document>` wrapper (single PDF load shared via the sidebar's `<Document>`).
- Use `react-pdf`'s `<Page width={150} />` for thumbnails.
- Wrap each thumbnail in an MUI `Card` with click handler to set `selectedPageIndex`.

#### Story 2.2 — Full-size page preview

| | |
|---|---|
| **Given** | A page thumbnail is clicked |
| **When** | The page is selected |
| **Then** | A larger preview of that page appears in the main content area |

**Acceptance criteria:**
- The main area shows the selected page at a comfortable reading size (fit-to-width of the content area).
- Any existing highlight boxes on the page are rendered on top.
- If no page is selected, a prompt ("Select a page to preview") is shown.

**Implementation notes:**
- `PageCanvas` renders `<Page>` at higher resolution, wrapped in a container with `position: relative`.
- `HighlightLayer` is absolutely positioned on top, same dimensions.

---

### Epic 3 — Page Editing

> **As a user, I want to edit the pages of my PDF by deleting, highlighting, and reordering them.**

#### Story 3.1 — Delete a page from the sidebar

| | |
|---|---|
| **Given** | I see a page thumbnail in the sidebar |
| **When** | I click the delete icon on that thumbnail |
| **Then** | The page is removed from the sidebar and will be excluded from the downloaded PDF |

**Acceptance criteria:**
- Each thumbnail in the sidebar shows a delete icon button (MUI `IconButton` with `DeleteIcon`), positioned at the top-right corner of the card.
- Deleting a page removes it from the sidebar and updates page numbering for all remaining thumbnails.
- If the deleted page was selected in the main preview, the selection clears (or moves to the nearest page).
- At least one page must remain — disable delete when only one page is left.
- Internally, mark the page as `deleted: true` in the `PageState` array (soft delete) so the ordering array stays stable. Filter out deleted pages for display.

**Implementation notes:**
- Confirmation is not required (speed is prioritized in a 2-hour task), but the soft-delete model makes undo straightforward as a future enhancement.
- The delete button lives inside `PageThumbnail` and calls back up to `App.tsx` state.

#### Story 3.2 — Draw highlight boxes

| | |
|---|---|
| **Given** | A page is selected and shown in the main preview |
| **When** | I click and drag on the page |
| **Then** | A semi-transparent colored rectangle is drawn over the selected area to highlight it |

**Acceptance criteria:**
- The rectangle is drawn in real time as the mouse moves (rubber-band effect).
- On mouse-up the box is finalized and stored in that page's `highlights` array.
- Boxes are rendered as `<div>` overlays (absolutely positioned) with a semi-transparent background (e.g., `rgba(255, 235, 59, 0.3)` — yellow highlight).
- Coordinates are stored as percentages of page dimensions so they remain correct at any zoom level.
- Clicking an existing highlight box selects it; pressing `Delete` / `Backspace` removes it. Alternatively, each box has a small "×" button on hover.

**Implementation notes:**
- `HighlightLayer` handles `onMouseDown`, `onMouseMove`, `onMouseUp`.
- During drag, render a temporary box via local state. On release, commit to the parent `pages` state.
- Each box `<div>` uses `pointer-events: none` except when hovered (to allow deletion).
- Generate unique `id` per box using `crypto.randomUUID()`.

#### Story 3.3 — Reorder pages via drag-and-drop in the sidebar

| | |
|---|---|
| **Given** | Multiple page thumbnails are visible in the sidebar |
| **When** | I drag a thumbnail up or down to a different position in the sidebar |
| **Then** | The page order updates in the sidebar, page numbers re-label, and the main preview stays in sync |

**Acceptance criteria:**
- Drag-and-drop uses the native HTML5 Drag and Drop API (no extra library).
- A drag handle icon (MUI `DragIndicatorIcon`) is shown on each thumbnail to signal draggability.
- While dragging, a visual indicator (horizontal line or gap highlight between cards) shows the drop target position.
- Page numbers in the sidebar re-label automatically after reorder.
- If the currently previewed page is moved, the preview stays on that same page (selection follows the page, not the index).
- The reordered sequence is what gets exported on download.

**Implementation notes:**
- Each `PageThumbnail` gets `draggable`, `onDragStart`, `onDragOver`, `onDrop`.
- On drop, splice the `pages` array to move the dragged item to the new index.
- Use a `dragIndex` / `dropTargetIndex` state in `PageSidebar` to track source and target.
- Apply a CSS class to the gap between thumbnails for drop-target visual feedback.
- Vertical-only reorder — the single-column sidebar layout makes the drag direction unambiguous.

---

### Epic 4 — Download Edited PDF

> **As a user, I want to download the edited PDF so that I can save and share my changes.**

#### Story 4.1 — Export and download

| | |
|---|---|
| **Given** | I have made edits (deleted pages, added highlights, reordered) |
| **When** | I click the "Download" button in the toolbar |
| **Then** | A new PDF file is generated reflecting all my edits, and it downloads to my computer |

**Acceptance criteria:**
- Deleted pages are excluded.
- Pages are in the user-defined order.
- Highlight boxes are burned into the pages as colored rectangles.
- The downloaded file has a sensible name (e.g., `edited-<original-filename>.pdf`).
- A loading indicator is shown during generation.

**Implementation notes:**
- Use `pdfjs-dist` (already available via `react-pdf`) to read each non-deleted page.
- Render each page to an off-screen `<canvas>` at full resolution.
- Draw the highlight rectangles onto the canvas using the Canvas 2D API.
- Assemble a new PDF from the canvases. Since `pdfjs-dist` is read-only, use a lightweight approach:
  - Render each page + highlights to canvas → export as image (`canvas.toDataURL('image/jpeg', 0.92)`).
  - Build a minimal PDF from those images using a small inline helper (create a PDF byte stream with embedded JPEG images). Alternatively, use the `canvas.toBlob()` → construct PDF manually with raw PDF syntax (the format for image-only PDFs is straightforward).
- Trigger download via a temporary `<a>` element with `URL.createObjectURL`.

---

## Implementation Order & Time Estimates

The stories are ordered by dependency. Estimated time assumes a single developer familiar with the stack.

| # | Story | Est. Time | Depends On |
|---|-------|-----------|------------|
| 1 | 1.1 — File picker (refactor existing) | 10 min | — |
| 2 | 2.1 — Page sidebar with thumbnails | 20 min | 1.1 |
| 3 | 2.2 — Full-size page preview | 15 min | 2.1 |
| 4 | 3.1 — Delete a page from sidebar | 10 min | 2.1 |
| 5 | 3.3 — Reorder pages in sidebar (drag-and-drop) | 20 min | 2.1 |
| 6 | 3.2 — Draw highlight boxes | 25 min | 2.2 |
| 7 | 4.1 — Export and download | 20 min | 3.1, 3.2, 3.3 |
| | **Total** | **~2 hours** | |

---

## Key Design Decisions

1. **No additional libraries** — drag-and-drop uses native HTML5 API; highlight drawing uses DOM overlays + Canvas API; PDF export uses raw canvas-to-image approach with `pdfjs-dist`.
2. **Percentage-based coordinates for highlights** — keeps boxes resolution-independent across different render sizes.
3. **Soft-delete model** — pages are marked as deleted rather than removed from the array, preserving stable indices and enabling future undo.
4. **Canvas-based export** — since `pdfjs-dist` is read-only, the simplest approach is to render each page to canvas, draw overlays, and export. This rasterizes the PDF (acceptable trade-off for a 2-hour task; vector fidelity would require a PDF-writing library like `pdf-lib`).
5. **Single-component state** — all editing state lives in `App.tsx` and flows down via props. For a small app with 2-hour scope, this avoids the overhead of context/reducers while keeping the data flow clear.
