import { useState, useCallback, useEffect } from "react";
import {
  Box,
  Typography,
  AppBar,
  Toolbar,
  IconButton,
  Tooltip,
  CircularProgress,
} from "@mui/material";
import UndoIcon from "@mui/icons-material/Undo";
import RedoIcon from "@mui/icons-material/Redo";
import DownloadIcon from "@mui/icons-material/Download";
import { pdfjs } from "react-pdf";
import type { HighlightBox, PageState } from "./types";
import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "./pdfWorker";
import useHistory from "./hooks/useHistory";
import { exportPdf, triggerDownload } from "./utils/exportPdf";
import PageSidebar from "./components/PageSidebar";
import PageCanvas from "./components/PageCanvas";

const PDF_URL = "/sample-file.pdf";

function App() {
  const {
    state: pages,
    setState: setPages,
    reset: resetPages,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useHistory<PageState[]>([]);
  const [selectedPageIndex, setSelectedPageIndex] = useState<number | null>(
    null
  );
  const [scrollToIndex, setScrollToIndex] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [exporting, setExporting] = useState(false);

  const handlePdfLoad = useCallback(async () => {
    if (loaded) return;
    const pdf = await pdfjs.getDocument(PDF_URL).promise;
    const initialPages: PageState[] = Array.from(
      { length: pdf.numPages },
      (_, i) => ({
        originalIndex: i + 1,
        deleted: false,
        highlights: [],
      })
    );
    resetPages(initialPages);
    setSelectedPageIndex(0);
    setLoaded(true);
  }, [loaded, resetPages]);

  if (!loaded && pages.length === 0) {
    handlePdfLoad();
  }

  const computeVisibleIndex = useCallback(
    (arrayIndex: number): number => {
      let visibleIdx = 0;
      for (let i = 0; i < arrayIndex; i++) {
        if (!pages[i].deleted) visibleIdx++;
      }
      return visibleIdx;
    },
    [pages]
  );

  const handleSelectPage = useCallback(
    (index: number) => {
      setSelectedPageIndex(index);
      setScrollToIndex(computeVisibleIndex(index));
    },
    [computeVisibleIndex]
  );

  const handleScrollComplete = useCallback(() => {
    setScrollToIndex(null);
  }, []);

  const handleDeletePage = useCallback(
    (index: number) => {
      setPages((prev) =>
        prev.map((p, i) => (i === index ? { ...p, deleted: true } : p))
      );
      if (selectedPageIndex === index) {
        const remaining = pages.filter((p, i) => !p.deleted && i !== index);
        if (remaining.length > 0) {
          const nextVisible = pages.findIndex(
            (p, i) => !p.deleted && i !== index
          );
          setSelectedPageIndex(nextVisible);
        } else {
          setSelectedPageIndex(null);
        }
      }
    },
    [pages, selectedPageIndex, setPages]
  );

  const handleAddHighlight = useCallback(
    (pageOriginalIndex: number, box: Omit<HighlightBox, "id" | "color">) => {
      const highlight: HighlightBox = {
        ...box,
        id: crypto.randomUUID(),
        color: "rgba(255, 235, 59, 0.35)",
      };
      setPages((prev) =>
        prev.map((p) =>
          p.originalIndex === pageOriginalIndex
            ? { ...p, highlights: [...p.highlights, highlight] }
            : p
        )
      );
    },
    [setPages]
  );

  const handleRemoveHighlight = useCallback(
    (pageOriginalIndex: number, highlightId: string) => {
      setPages((prev) =>
        prev.map((p) =>
          p.originalIndex === pageOriginalIndex
            ? {
                ...p,
                highlights: p.highlights.filter((h) => h.id !== highlightId),
              }
            : p
        )
      );
    },
    [setPages]
  );

  const handleReorderPages = useCallback(
    (fromIndex: number, toIndex: number) => {
      setPages((prev) => {
        const next = [...prev];
        const [moved] = next.splice(fromIndex, 1);
        next.splice(toIndex, 0, moved);
        return next;
      });
      if (selectedPageIndex === fromIndex) {
        setSelectedPageIndex(toIndex);
      } else if (selectedPageIndex !== null) {
        const sel = selectedPageIndex;
        if (fromIndex < sel && toIndex >= sel) {
          setSelectedPageIndex(sel - 1);
        } else if (fromIndex > sel && toIndex <= sel) {
          setSelectedPageIndex(sel + 1);
        }
      }
    },
    [selectedPageIndex, setPages]
  );

  const handleDownload = useCallback(async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const blob = await exportPdf(PDF_URL, pages);
      triggerDownload(blob, "edited-document.pdf");
    } finally {
      setExporting(false);
    }
  }, [exporting, pages]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (
        (mod && e.key === "z" && e.shiftKey) ||
        (mod && e.key === "y")
      ) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [undo, redo]);

  return (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100vh" }}>
      <AppBar position="static" elevation={1}>
        <Toolbar variant="dense">
          <Typography variant="h6" sx={{ flexGrow: 1 }}>
            PDF Page Editor
          </Typography>
          <Tooltip title="Undo (Ctrl+Z)">
            <span>
              <IconButton
                color="inherit"
                onClick={undo}
                disabled={!canUndo}
                size="small"
              >
                <UndoIcon />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title="Redo (Ctrl+Shift+Z)">
            <span>
              <IconButton
                color="inherit"
                onClick={redo}
                disabled={!canRedo}
                size="small"
              >
                <RedoIcon />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title="Download edited PDF">
            <span>
              <IconButton
                color="inherit"
                onClick={handleDownload}
                disabled={exporting || pages.filter((p) => !p.deleted).length === 0}
                size="small"
                sx={{ ml: 1 }}
              >
                {exporting ? (
                  <CircularProgress size={20} color="inherit" />
                ) : (
                  <DownloadIcon />
                )}
              </IconButton>
            </span>
          </Tooltip>
        </Toolbar>
      </AppBar>

      <Box sx={{ display: "flex", flex: 1, overflow: "hidden" }}>
        {pages.length > 0 && (
          <>
            <PageSidebar
              pdfUrl={PDF_URL}
              pages={pages}
              selectedPageIndex={selectedPageIndex}
              onSelectPage={handleSelectPage}
              onDeletePage={handleDeletePage}
              onReorderPages={handleReorderPages}
            />
            <Box sx={{ flex: 1, overflow: "hidden" }}>
              <PageCanvas
                pdfUrl={PDF_URL}
                pages={pages}
                scrollToIndex={scrollToIndex}
                onScrollToComplete={handleScrollComplete}
                onAddHighlight={handleAddHighlight}
                onRemoveHighlight={handleRemoveHighlight}
              />
            </Box>
          </>
        )}
      </Box>
    </Box>
  );
}

export default App;
