export interface HighlightBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

export interface PageState {
  originalIndex: number;
  deleted: boolean;
  highlights: HighlightBox[];
}
