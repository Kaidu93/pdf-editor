import { useState, useCallback } from "react";
import { Box } from "@mui/material";
import { Document } from "react-pdf";
import type { PageState } from "../types";
import PageThumbnail from "./PageThumbnail";

interface PageSidebarProps {
  pdfUrl: string;
  pages: PageState[];
  selectedPageIndex: number | null;
  onSelectPage: (index: number) => void;
  onDeletePage: (index: number) => void;
  onReorderPages: (fromIndex: number, toIndex: number) => void;
}

export default function PageSidebar({
  pdfUrl,
  pages,
  selectedPageIndex,
  onSelectPage,
  onDeletePage,
  onReorderPages,
}: PageSidebarProps) {
  const [dragSourceIdx, setDragSourceIdx] = useState<number | null>(null);
  const [dropTargetIdx, setDropTargetIdx] = useState<number | null>(null);

  const visiblePages = pages
    .map((page, idx) => ({ page, idx }))
    .filter(({ page }) => !page.deleted);

  const handleDragStart = useCallback((arrayIdx: number) => {
    setDragSourceIdx(arrayIdx);
  }, []);

  const handleDragOver = useCallback(
    (e: React.DragEvent, arrayIdx: number) => {
      e.preventDefault();
      if (dragSourceIdx !== null && arrayIdx !== dragSourceIdx) {
        setDropTargetIdx(arrayIdx);
      }
    },
    [dragSourceIdx]
  );

  const handleDrop = useCallback(
    (arrayIdx: number) => {
      if (dragSourceIdx !== null && dragSourceIdx !== arrayIdx) {
        onReorderPages(dragSourceIdx, arrayIdx);
      }
      setDragSourceIdx(null);
      setDropTargetIdx(null);
    },
    [dragSourceIdx, onReorderPages]
  );

  const handleDragEnd = useCallback(() => {
    setDragSourceIdx(null);
    setDropTargetIdx(null);
  }, []);

  return (
    <Box
      onDragEnd={handleDragEnd}
      sx={{
        width: 200,
        minWidth: 200,
        height: "100%",
        overflowY: "auto",
        borderRight: 1,
        borderColor: "divider",
        bgcolor: "grey.50",
        p: 1,
        display: "flex",
        flexDirection: "column",
        gap: 0.5,
      }}
    >
      <Document file={pdfUrl} loading={null}>
        {visiblePages.map(({ page, idx }, displayIdx) => (
          <PageThumbnail
            key={page.originalIndex}
            pageNumber={page.originalIndex}
            displayNumber={displayIdx + 1}
            isSelected={selectedPageIndex === idx}
            canDelete={visiblePages.length > 1}
            onSelect={() => onSelectPage(idx)}
            onDelete={() => onDeletePage(idx)}
            onDragStart={() => handleDragStart(idx)}
            onDragOver={(e) => handleDragOver(e, idx)}
            onDrop={() => handleDrop(idx)}
            isDragTarget={dropTargetIdx === idx}
          />
        ))}
      </Document>
    </Box>
  );
}
