/**
 * Why: Public certificate verify must be view-only. Embedding a PDF blob in an
 * iframe lets the browser "Save As"; painting pages to canvas avoids exposing a
 * downloadable PDF URL.
 */

export type PdfCanvasPage = {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
};

export async function renderPdfBlobToCanvases(
  blob: Blob,
  opts?: { scale?: number }
): Promise<PdfCanvasPage[]> {
  const scale = opts?.scale ?? 1.6;
  const data = new Uint8Array(await blob.arrayBuffer());

  const pdfjs = await import("pdfjs-dist");
  // Vite: worker as module URL so preview works in production builds.
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url
  ).toString();

  const doc = await pdfjs.getDocument({ data }).promise;
  const pages: PdfCanvasPage[] = [];

  for (let pageNum = 1; pageNum <= doc.numPages; pageNum += 1) {
    const page = await doc.getPage(pageNum);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) {
      throw new Error("Could not create canvas for certificate preview");
    }
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    canvas.style.width = "100%";
    canvas.style.height = "auto";
    canvas.style.display = "block";
    canvas.setAttribute("draggable", "false");

    await page.render({
      canvasContext: ctx,
      viewport,
    }).promise;

    pages.push({
      canvas,
      width: canvas.width,
      height: canvas.height,
    });
  }

  return pages;
}
