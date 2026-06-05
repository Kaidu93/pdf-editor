import { Card, CardActionArea, Typography, Box, IconButton } from "@mui/material";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import DeleteIcon from "@mui/icons-material/Delete";
import { Page } from "react-pdf";

interface PageThumbnailProps {
  pageNumber: number;
  displayNumber: number;
  isSelected: boolean;
  canDelete: boolean;
  onSelect: () => void;
  onDelete: () => void;
  onDragStart: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: () => void;
  isDragTarget: boolean;
}

export default function PageThumbnail({
  pageNumber,
  displayNumber,
  isSelected,
  canDelete,
  onSelect,
  onDelete,
  onDragStart,
  onDragOver,
  onDrop,
  isDragTarget,
}: PageThumbnailProps) {
  return (
    <Box
      sx={{
        borderTop: isDragTarget ? 3 : 0,
        borderColor: "primary.main",
        pt: isDragTarget ? 0.5 : 0,
        transition: "padding-top 0.15s ease",
      }}
    >
      <Card
        draggable
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDrop={onDrop}
        elevation={isSelected ? 6 : 1}
        sx={{
          border: isSelected ? 2 : 1,
          borderColor: isSelected ? "primary.main" : "divider",
          cursor: "grab",
          transition: "all 0.15s ease",
          "&:active": { cursor: "grabbing" },
          "&:hover": {
            borderColor: "primary.light",
          },
        }}
      >
        <Box sx={{ position: "relative" }}>
          {canDelete && (
            <IconButton
              size="small"
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              sx={{
                position: "absolute",
                top: 2,
                right: 2,
                zIndex: 1,
                bgcolor: "background.paper",
                opacity: 0.7,
                "&:hover": { opacity: 1, bgcolor: "error.light", color: "white" },
              }}
            >
              <DeleteIcon fontSize="small" />
            </IconButton>
          )}

          <Box sx={{ display: "flex", alignItems: "stretch" }}>
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                px: 0.25,
                color: "text.disabled",
                "&:hover": { color: "text.secondary" },
              }}
            >
              <IconButton size="small" sx={{ cursor: "grab", p: 0.25 }} tabIndex={-1}>
                <DragIndicatorIcon fontSize="small" />
              </IconButton>
            </Box>

            <CardActionArea onClick={onSelect} sx={{ p: 0.5, flex: 1 }}>
              <Box
                sx={{
                  display: "flex",
                  justifyContent: "center",
                  overflow: "hidden",
                  bgcolor: "grey.100",
                  borderRadius: 0.5,
                }}
              >
                <Page
                  pageNumber={pageNumber}
                  width={140}
                  renderTextLayer={false}
                  renderAnnotationLayer={false}
                />
              </Box>
              <Typography
                variant="caption"
                sx={{
                  display: "block",
                  textAlign: "center",
                  mt: 0.5,
                  fontWeight: isSelected ? 700 : 400,
                }}
              >
                Page {displayNumber}
              </Typography>
            </CardActionArea>
          </Box>
        </Box>
      </Card>
    </Box>
  );
}
