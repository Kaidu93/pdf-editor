# Implementation Brief — PDF Page Editor

This document records the implementation decisions made while building the PDF Page Editor, along with the reasoning behind each one.

## Scope

A browser-based PDF editor that lets a user view a PDF, delete pages, highlight regions, reorder pages, undo/redo edits, and download the result. Built on the provided stack: Vite, React 19, TypeScript, MUI 9, and react-pdf 10 (no additional runtime libraries).

---

## Architecture

### Layout: two-panel + toolbar

The UI is a top `AppBar` (title + undo/redo/download actions) over a two-panel body: a fixed-width scrollable sidebar of page thumbnails on the left, and a scrollable main preview area on the right.

**Why:** This mirrors familiar PDF tools (Preview, Acrobat). The sidebar is the natural home for page-level operations (select, delete, reorder), while the main area is for content-level work (viewing, highlighting). Separating the two keeps each component focused.

### Component structure

| File | Responsibility |
|------|----------------|
| [src/App.tsx](src/App.tsx) | Root: owns all document state, wires handlers to children |
| [src/components/PageSidebar.tsx](src/components/PageSidebar.tsx) | Scrollable thumbnail column; owns drag-and-drop reorder state |
| [src/components/PageThumbnail.tsx](src/components/PageThumbnail.tsx) | Single thumbnail card: drag handle, delete button, selection styling |
| [src/components/PageCanvas.tsx](src/components/PageCanvas.tsx) | Stacked full-size page previews + scroll-to behavior |
| [src/components/HighlightLayer.tsx](src/components/HighlightLayer.tsx) | Transparent overlay capturing mouse drags to draw highlights |
| [src/hooks/useHistory.ts](src/hooks/useHistory.ts) | Generic undo/redo state container |
| [src/utils/exportPdf.ts](src/utils/exportPdf.ts) | Renders edited pages to a downloadable PDF |
| [src/types/index.ts](src/types/index.ts) | Shared `PageState` and `HighlightBox` types |

---

## Key Decisions

### 1. Centralized state in `App.tsx` (no Redux/Context)

All document state (`pages`, `selectedPageIndex`, `scrollToIndex`) lives in `App.tsx` and flows down via props; children report changes via callbacks.

**Why:** The app is small with a shallow component tree. Prop drilling is only one level deep, so the overhead of Context or a state library is not justified. A single source of truth also makes undo/redo trivial to bolt on (one state object to snapshot).

### 2. `PageState[]` as the document model with soft-delete

```ts
interface PageState {
  originalIndex: number;   // 1-based page number in the source PDF
  deleted: boolean;        // soft-delete flag
  highlights: HighlightBox[];
}
```

The `pages` array is the ordered list; **reordering = moving array items**, **deleting = setting `deleted: true`** rather than removing the element.

**Why soft-delete:** Keeping deleted entries in the array preserves stable identity and makes deletion reversible by undo without special-casing. Filtering (`pages.filter(p => !p.deleted)`) produces the visible list wherever needed. `originalIndex` is the stable link back to the source PDF page, used both for rendering (`react-pdf`'s `pageNumber`) and export.

### 3. Highlight coordinates stored as percentages (0–1)

`HighlightBox` stores `x/y/width/height` as fractions of page dimensions, not pixels.

**Why:** The same highlight must render correctly at thumbnail size (~150px), preview size (700px), and export resolution (2x scale). Percentage coordinates are resolution-independent, so a single stored value works everywhere — multiply by the current render dimensions at draw time.

### 4. Highlights as DOM overlays in the editor, canvas fills on export

In the live editor, highlights are absolutely-positioned `<div>`s in `HighlightLayer`, drawn with a rubber-band preview during mouse drag. On export, the same boxes are painted with `ctx.fillRect` onto the rendered page canvas.

**Why:** DOM overlays give cheap, interactive editing (hover-to-delete, live drag preview) without re-rasterizing the page. The canvas path is only needed once, at export, where the highlight must be permanently burned into the output.

### 5. Undo/redo via a generic snapshot hook

[useHistory.ts](src/hooks/useHistory.ts) keeps three stacks — `past`, `present`, `future` — and exposes `setState`, `undo`, `redo`, `reset`, `canUndo`, `canRedo`. `setState` mirrors React's `useState` signature (value or updater), so the existing handlers in `App.tsx` plugged in with no rewrites.

**Why snapshot over command pattern:** `PageState[]` is tiny (a few numbers and highlight boxes per page), so storing a full copy per edit is cheap. The snapshot approach avoids writing an inverse operation for every action (delete, reorder, add/remove highlight) and gives any future action undo/redo for free. History is capped at 50 entries to bound memory.

**The `reset` escape hatch:** Initial PDF load sets `pages` once. Routing that through `setState` would have recorded an `[] → loadedPages` transition, making "undo" available before the user did anything (a bug we hit and fixed). `reset` sets the present and clears both stacks, so undo stays disabled until a real edit.

Standard behavior preserved: making a new edit after undoing clears the `future` stack (no branching history).

### 6. Native HTML5 drag-and-drop for reordering

Reordering uses the built-in `draggable` / `onDragStart` / `onDragOver` / `onDrop` events, with `PageSidebar` tracking `dragSourceIdx` and `dropTargetIdx`. The drop target shows a top-border indicator.

**Why:** The brief constrains us to the installed stack. Native DnD covers vertical single-column reordering well without pulling in `dnd-kit` or `react-beautiful-dnd`. Selection is adjusted after a move so the previewed page follows its content, not its old index.

### 7. Self-contained PDF export (no `pdf-lib`)

[exportPdf.ts](src/utils/exportPdf.ts) renders each visible page to an off-screen canvas at 2x scale via `pdfjs`, burns in highlights, encodes each as JPEG, and assembles a minimal valid PDF by writing the raw PDF object structure (catalog → pages tree → per-page image XObject + content stream + page object → xref → trailer).

**Why:** `pdfjs-dist` (bundled with `react-pdf`) can read and render but not write PDFs, and the brief rules out adding libraries like `pdf-lib`. Rendering to canvas and packaging as an image-only PDF is the most direct path with the available tools.

**Accepted trade-off:** The output is rasterized — text is no longer selectable and file size is larger than a vector PDF. For this task's needs (preserving the visual result including highlights) that is acceptable. If vector fidelity or selectable text mattered, `pdf-lib` would be the right tool.

### 8. Sample file served from `public/`

Per the current task phase, `App.tsx` loads a hardcoded `"/sample-file.pdf"` (copied into `public/`) instead of the file picker. Epic 1 (user file selection) is deferred; the existing picker logic will be reattached later.

**Why:** It lets us build and test the viewing/editing/export pipeline against a real document without depending on the upload UI first. Swapping the constant for a user-provided `File` URL later is a localized change.

---

## State & Data Flow

```mermaid
flowchart TD
  App["App.tsx (state owner)"]
  History["useHistory (past/present/future)"]
  Sidebar["PageSidebar"]
  Canvas["PageCanvas"]
  Highlight["HighlightLayer"]
  Export["exportPdf"]

  App -->|"pages, selection"| Sidebar
  App -->|"pages, scrollTo"| Canvas
  Canvas --> Highlight
  Sidebar -->|"select / delete / reorder"| App
  Highlight -->|"add / remove highlight"| App
  App <-->|"setState / undo / redo"| History
  App -->|"on download"| Export
```

---

## Known Tech Debt

- **Dead code in `exportPdf.ts`:** `buildPdfFromJpegs` contains an abandoned first object-layout attempt (it builds part of a structure, then resets `parts`/`pos`/`offsets` and rebuilds cleanly). The function works correctly but the discarded block should be removed.
- **Single shared `<Document>` loads:** The sidebar and canvas each mount their own `react-pdf` `<Document>` for the same file, and `exportPdf` opens it a third time via `pdfjs.getDocument`. A shared document/proxy would cut redundant fetches/parses.
- **Loading indicators:** Thumbnail and preview render use `loading={null}`; a skeleton/spinner would improve perceived performance on large PDFs.
- **Highlight color is fixed** (yellow). The `color` field on `HighlightBox` supports variation, but no UI exposes it yet.
