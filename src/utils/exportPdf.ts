import { pdfjs } from "react-pdf";
import type { PageState } from "../types";

async function renderPageToCanvas(
  pdfDoc: pdfjs.PDFDocumentProxy,
  page: PageState,
  scale: number
): Promise<HTMLCanvasElement> {
  const pdfPage = await pdfDoc.getPage(page.originalIndex);
  const viewport = pdfPage.getViewport({ scale });

  const canvas = document.createElement("canvas");
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext("2d")!;

  await pdfPage.render({ canvasContext: ctx, viewport }).promise;

  for (const h of page.highlights) {
    ctx.fillStyle = h.color;
    ctx.fillRect(
      h.x * canvas.width,
      h.y * canvas.height,
      h.width * canvas.width,
      h.height * canvas.height
    );
  }

  return canvas;
}

function canvasToJpegBytes(canvas: HTMLCanvasElement): Uint8Array {
  const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
  const base64 = dataUrl.split(",")[1];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function buildPdfFromJpegs(
  images: { data: Uint8Array; width: number; height: number }[]
): Uint8Array {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let pos = 0;

  function write(str: string) {
    const bytes = encoder.encode(str);
    parts.push(bytes);
    pos += bytes.length;
  }

  function writeBytes(bytes: Uint8Array) {
    parts.push(bytes);
    pos += bytes.length;
  }

  function recordOffset() {
    offsets.push(pos);
  }

  write("%PDF-1.4\n");
  // Binary comment to mark as binary PDF
  writeBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  const numPages = images.length;
  // Object layout per page: image stream obj, page obj
  // Plus: catalog (1), pages (2)
  // Per page i: image = 3 + i*2, page = 4 + i*2
  const catalogObj = 1;
  const pagesObj = 2;

  const pageObjIds: number[] = [];
  const imageObjIds: number[] = [];
  for (let i = 0; i < numPages; i++) {
    imageObjIds.push(3 + i * 2);
    pageObjIds.push(4 + i * 2);
  }

  // Catalog
  recordOffset();
  write(`${catalogObj} 0 obj\n<< /Type /Catalog /Pages ${pagesObj} 0 R >>\nendobj\n`);

  // Pages
  recordOffset();
  const kids = pageObjIds.map((id) => `${id} 0 R`).join(" ");
  write(
    `${pagesObj} 0 obj\n<< /Type /Pages /Kids [${kids}] /Count ${numPages} >>\nendobj\n`
  );

  for (let i = 0; i < numPages; i++) {
    const img = images[i];
    const imgObjId = imageObjIds[i];
    const pageObjId = pageObjIds[i];

    // Image XObject stream
    recordOffset();
    write(
      `${imgObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.data.length} >>\nstream\n`
    );
    writeBytes(img.data);
    write("\nendstream\nendobj\n");

    // Page object with content stream inline
    const contentStr = `q ${img.width} 0 0 ${img.height} 0 0 cm /Img Do Q`;
    const contentBytes = encoder.encode(contentStr);
    recordOffset();
    write(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 ${img.width} ${img.height}] /Contents ${pageObjId + numPages * 0 + pageObjIds.length + imageObjIds.length} 0 R /Resources << /XObject << /Img ${imgObjId} 0 R >> >> >>\nendobj\n`
    );

    // Hmm, I need a separate content stream object. Let me restructure.
    // Actually let me use a simpler layout.
    void contentBytes;
  }

  // This approach is getting complex with inline object numbering.
  // Let me restart with a cleaner approach.
  parts.length = 0;
  pos = 0;
  offsets.length = 0;

  write("%PDF-1.4\n");
  writeBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  // Object numbering:
  // 1: catalog
  // 2: pages
  // per page i (0-based): 3 + i*3 = image, 4 + i*3 = content stream, 5 + i*3 = page
  const totalObjs = 2 + numPages * 3;
  const getImageObjId = (i: number) => 3 + i * 3;
  const getContentObjId = (i: number) => 4 + i * 3;
  const getPageObjId = (i: number) => 5 + i * 3;

  // 1: Catalog
  recordOffset();
  write("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // 2: Pages
  recordOffset();
  const kidsStr = images
    .map((_, i) => `${getPageObjId(i)} 0 R`)
    .join(" ");
  write(
    `2 0 obj\n<< /Type /Pages /Kids [${kidsStr}] /Count ${numPages} >>\nendobj\n`
  );

  for (let i = 0; i < numPages; i++) {
    const img = images[i];
    const imgId = getImageObjId(i);
    const contentId = getContentObjId(i);
    const pageId = getPageObjId(i);

    // Image XObject
    recordOffset();
    write(
      `${imgId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.data.length} >>\nstream\n`
    );
    writeBytes(img.data);
    write("\nendstream\nendobj\n");

    // Content stream
    const content = `q ${img.width} 0 0 ${img.height} 0 0 cm /Img Do Q`;
    const contentLen = encoder.encode(content).length;
    recordOffset();
    write(
      `${contentId} 0 obj\n<< /Length ${contentLen} >>\nstream\n${content}\nendstream\nendobj\n`
    );

    // Page
    recordOffset();
    write(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${img.width} ${img.height}] /Contents ${contentId} 0 R /Resources << /XObject << /Img ${imgId} 0 R >> >> >>\nendobj\n`
    );
  }

  // xref
  const xrefPos = pos;
  write(`xref\n0 ${totalObjs + 1}\n`);
  write("0000000000 65535 f \n");
  for (let i = 0; i < totalObjs; i++) {
    write(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }

  write(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\n`);
  write(`startxref\n${xrefPos}\n%%EOF\n`);

  // Concatenate all parts
  const totalLen = parts.reduce((sum, p) => sum + p.length, 0);
  const result = new Uint8Array(totalLen);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

export async function exportPdf(
  pdfUrl: string,
  pages: PageState[]
): Promise<Blob> {
  const pdfDoc = await pdfjs.getDocument(pdfUrl).promise;
  const visiblePages = pages.filter((p) => !p.deleted);
  const scale = 2;

  const images: { data: Uint8Array; width: number; height: number }[] = [];

  for (const page of visiblePages) {
    const canvas = await renderPageToCanvas(pdfDoc, page, scale);
    const jpegBytes = canvasToJpegBytes(canvas);
    images.push({ data: jpegBytes, width: canvas.width, height: canvas.height });
  }

  const pdfBytes = buildPdfFromJpegs(images);
  return new Blob([pdfBytes], { type: "application/pdf" });
}

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
