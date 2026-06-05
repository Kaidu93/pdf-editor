import { useEffect, useRef, useCallback } from "react";
import { Box, Typography } from "@mui/material";
import { Document, Page } from "react-pdf";
import type { PageState, HighlightBox } from "../types";
import HighlightLayer from "./HighlightLayer";

interface PageCanvasProps {
  pdfUrl: string;
  pages: PageState[];
  scrollToIndex: number | null;
  onScrollToComplete: () => void;
  onAddHighlight: (
    pageOriginalIndex: number,
    box: Omit<HighlightBox, "id" | "color">
  ) => void;
  onRemoveHighlight: (pageOriginalIndex: number, highlightId: string) => void;
}

export default function PageCanvas({
  pdfUrl,
  pages,
  scrollToIndex,
  onScrollToComplete,
  onAddHighlight,
  onRemoveHighlight,
}: PageCanvasProps) {
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  const setPageRef = useCallback(
    (idx: number) => (el: HTMLDivElement | null) => {
      if (el) {
        pageRefs.current.set(idx, el);
      } else {
        pageRefs.current.delete(idx);
      }
    },
    []
  );

  useEffect(() => {
    if (scrollToIndex === null) return;
    const el = pageRefs.current.get(scrollToIndex);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      onScrollToComplete();
    }
  }, [scrollToIndex, onScrollToComplete]);

  const visiblePages = pages.filter((p) => !p.deleted);

  if (visiblePages.length === 0) {
    return (
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: "100%",
          color: "text.secondary",
        }}
      >
        <Typography variant="h6">No pages to display</Typography>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        height: "100%",
        overflow: "auto",
        p: 2,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 3,
      }}
    >
      <Document file={pdfUrl} loading={null}>
        {visiblePages.map((page, displayIdx) => (
          <Box
            key={page.originalIndex}
            ref={setPageRef(displayIdx)}
            sx={{ position: "relative", boxShadow: 3, mb: 3 }}
          >
            <Page
              pageNumber={page.originalIndex}
              width={700}
              renderTextLayer={false}
              renderAnnotationLayer={false}
            />
            <HighlightLayer
              highlights={page.highlights}
              onAddHighlight={(box) => onAddHighlight(page.originalIndex, box)}
              onRemoveHighlight={(id) =>
                onRemoveHighlight(page.originalIndex, id)
              }
            />
          </Box>
        ))}
      </Document>
    </Box>
  );
}
