import { useState, useCallback, useRef } from "react";
import { Box, IconButton } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import type { HighlightBox } from "../types";

const HIGHLIGHT_COLOR = "rgba(255, 235, 59, 0.35)";
const HIGHLIGHT_BORDER = "rgba(255, 193, 7, 0.8)";

interface HighlightLayerProps {
  highlights: HighlightBox[];
  onAddHighlight: (box: Omit<HighlightBox, "id" | "color">) => void;
  onRemoveHighlight: (id: string) => void;
}

interface DragState {
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
}

export default function HighlightLayer({
  highlights,
  onAddHighlight,
  onRemoveHighlight,
}: HighlightLayerProps) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const getRelativeCoords = useCallback(
    (e: React.MouseEvent): { rx: number; ry: number } | null => {
      const el = containerRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      return {
        rx: (e.clientX - rect.left) / rect.width,
        ry: (e.clientY - rect.top) / rect.height,
      };
    },
    []
  );

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0) return;
      const coords = getRelativeCoords(e);
      if (!coords) return;
      setDrag({
        startX: coords.rx,
        startY: coords.ry,
        currentX: coords.rx,
        currentY: coords.ry,
      });
    },
    [getRelativeCoords]
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!drag) return;
      const coords = getRelativeCoords(e);
      if (!coords) return;
      setDrag((prev) =>
        prev ? { ...prev, currentX: coords.rx, currentY: coords.ry } : null
      );
    },
    [drag, getRelativeCoords]
  );

  const handleMouseUp = useCallback(() => {
    if (!drag) return;
    const x = Math.min(drag.startX, drag.currentX);
    const y = Math.min(drag.startY, drag.currentY);
    const width = Math.abs(drag.currentX - drag.startX);
    const height = Math.abs(drag.currentY - drag.startY);

    if (width > 0.01 && height > 0.01) {
      onAddHighlight({ x, y, width, height });
    }
    setDrag(null);
  }, [drag, onAddHighlight]);

  const dragBox = drag
    ? {
        x: Math.min(drag.startX, drag.currentX),
        y: Math.min(drag.startY, drag.currentY),
        width: Math.abs(drag.currentX - drag.startX),
        height: Math.abs(drag.currentY - drag.startY),
      }
    : null;

  return (
    <Box
      ref={containerRef}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      sx={{
        position: "absolute",
        inset: 0,
        cursor: drag ? "crosshair" : "crosshair",
        userSelect: "none",
      }}
    >
      {highlights.map((h) => (
        <Box
          key={h.id}
          sx={{
            position: "absolute",
            left: `${h.x * 100}%`,
            top: `${h.y * 100}%`,
            width: `${h.width * 100}%`,
            height: `${h.height * 100}%`,
            bgcolor: h.color || HIGHLIGHT_COLOR,
            border: `2px solid ${HIGHLIGHT_BORDER}`,
            pointerEvents: "auto",
            "&:hover .highlight-delete": { opacity: 1 },
          }}
        >
          <IconButton
            className="highlight-delete"
            size="small"
            onClick={(e) => {
              e.stopPropagation();
              onRemoveHighlight(h.id);
            }}
            sx={{
              position: "absolute",
              top: -12,
              right: -12,
              opacity: 0,
              transition: "opacity 0.15s",
              bgcolor: "error.main",
              color: "white",
              p: 0.25,
              "&:hover": { bgcolor: "error.dark" },
            }}
          >
            <CloseIcon sx={{ fontSize: 14 }} />
          </IconButton>
        </Box>
      ))}

      {dragBox && (
        <Box
          sx={{
            position: "absolute",
            left: `${dragBox.x * 100}%`,
            top: `${dragBox.y * 100}%`,
            width: `${dragBox.width * 100}%`,
            height: `${dragBox.height * 100}%`,
            bgcolor: HIGHLIGHT_COLOR,
            border: `2px dashed ${HIGHLIGHT_BORDER}`,
            pointerEvents: "none",
          }}
        />
      )}
    </Box>
  );
}
