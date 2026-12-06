/**
 * Experience Certificate PDF — soft, elegant CODO HR letterhead.
 *
 * Layout: rounded frame + corner marks · logo + meta pill · Times title ·
 * soft intro / mint assessment / panelled sections · signatory card with
 * seal + ink · navy/green footer.
 *
 * Why pagination: long tech/duty lists must flow to new pages with a
 * continuation header — never truncate or draw over the signature band.
 */

import { professionalPersonName } from "@/lib/experienceCertificateSuggestions";
import {
  CODO_GREEN,
  CODO_HR_ADDRESS,
  CODO_HR_CONTACT,
  CODO_MUTED,
  CODO_NAVY,
  type CodoPdfDoc,
  drawCodoBrandRule,
  loadCodoOfficialLogoPng,
} from "@/lib/pdf/codoLetterheadPdf";

export type ExperienceCertificatePayload = {
  fullName: string;
  salutation: "Mr" | "Ms" | "Mx";
  designation: string;
  employmentType: string;
  startDate: string;
  endDate: string;
  referenceNo: string;
  certificateDate: string;
  assessment: string;
  technologies: string;
  responsibilities: string;
  /** Signatory block on the certificate (editable in the dialog). */
  signatoryLabel: string;
  signatoryName: string;
  signatoryTitle: string;
  signatoryCompany: string;
};

export const DEFAULT_SIGNATORY = {
  label: "Authorized Signatory",
  name: "Rumana",
  title: "Human Resources",
  company: "CODO AI Innovations",
} as const;

/** Content inset — must stay inside the page frame (FRAME_INNER + breathing room). */
const MARGIN_X = 50;
const FRAME_OUTER = 18;
const FRAME_INNER = 24;
const LINE_BODY = 15.5;
const LINE_BULLET = 14.5;
const BODY_SIZE = 10.5;
const BULLET_SIZE = 10;
const SECTION_GAP = 16;
const PARA_GAP = 12;
const INK: [number, number, number] = [30, 41, 59];
const SOFT_LINE: [number, number, number] = [226, 232, 240];
const RULE_SOFT: [number, number, number] = [186, 198, 214];
const PANEL_FILL: [number, number, number] = [248, 250, 252];
const MINT_FILL: [number, number, number] = [240, 253, 244];
const NAVY_SOFT: [number, number, number] = [239, 246, 255];

const COMPANY_NAME = "CODO AI Innovations";

function publicAssetUrl(path: string): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const clean = path.startsWith("/") ? path.slice(1) : path;
  return `${origin}/${clean
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/")}`;
}

const SEAL_SRC = () => publicAssetUrl("Seal CODO 1.png");
const AJMAL_SIGNATURE_SRC = () => publicAssetUrl("Ajmal Nk sign.png");

/**
 * Why: When no scanned signature file exists for the signatory (e.g. Rumana),
 * render a script ink mark from the name so the certificate never prints blank
 * above the authorized-signatory line.
 */
async function renderScriptSignaturePng(
  name: string
): Promise<PreparedPng | null> {
  const text = plainText(name, 60);
  if (!text) return null;
  try {
    const canvas = document.createElement("canvas");
    const w = 720;
    const h = 220;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    // Prefer real script faces when the OS has them; fall back to italic serif.
    const fontStack =
      '132px "Snell Roundhand", "Segoe Script", "Brush Script MT", "Apple Chancery", "Lucida Handwriting", "Comic Sans MS", cursive';
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgb(15, 35, 66)";
    ctx.textBaseline = "alphabetic";
    ctx.font = fontStack;

    // Fit long names
    let size = 132;
    while (size > 56 && ctx.measureText(text).width > w - 48) {
      size -= 6;
      ctx.font = `${size}px "Snell Roundhand", "Segoe Script", "Brush Script MT", "Apple Chancery", "Lucida Handwriting", cursive`;
    }

    const metrics = ctx.measureText(text);
    const textW = metrics.width;
    const x = Math.max(16, (w - textW) / 2);
    const y = h * 0.62;
    ctx.fillText(text, x, y);

    // Soft underline flourish (signature tail)
    ctx.strokeStyle = "rgba(15, 35, 66, 0.55)";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x - 4, y + 10);
    ctx.quadraticCurveTo(x + textW * 0.45, y + 28, x + textW + 8, y + 6);
    ctx.stroke();

    // Crop transparent margins
    const { data } = ctx.getImageData(0, 0, w, h);
    let minX = w;
    let minY = h;
    let maxX = 0;
    let maxY = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 12) continue;
      const px = (i / 4) % w;
      const py = Math.floor(i / 4 / w);
      if (px < minX) minX = px;
      if (py < minY) minY = py;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;
    }
    if (maxX <= minX || maxY <= minY) return null;
    const pad = 10;
    const cropX = Math.max(0, minX - pad);
    const cropY = Math.max(0, minY - pad);
    const cropW = Math.min(w - cropX, maxX - minX + pad * 2);
    const cropH = Math.min(h - cropY, maxY - minY + pad * 2);
    const out = document.createElement("canvas");
    out.width = cropW;
    out.height = cropH;
    const octx = out.getContext("2d");
    if (!octx) return null;
    octx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
    return { dataUrl: out.toDataURL("image/png"), aspect: cropW / cropH };
  } catch {
    return null;
  }
}

async function resolveSignatoryInk(
  signatoryName: string
): Promise<PreparedPng | null> {
  const name = plainText(signatoryName, 80);
  // Keep the scanned ink when the authorized person is Ajmal.
  if (/^ajmal(\s+nk)?$/i.test(name)) {
    const scanned = await loadPrintAssetPng(AJMAL_SIGNATURE_SRC(), {
      maxEdgePx: 1400,
      asInkSignature: true,
    });
    if (scanned) return scanned;
  }
  return renderScriptSignaturePng(name);
}

function plainText(value: string, max = 2000): string {
  return String(value || "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .trim()
    .slice(0, max);
}

function linesFromMultiline(value: string): string[] {
  return plainText(value, 8000)
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean);
}

function formatDisplayDate(isoOrLabel: string): string {
  const raw = plainText(isoOrLabel, 40);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    // Local noon — same calendar day as DatePicker (avoids UTC off-by-one).
    const [y, m, dayNum] = raw.split("-").map(Number);
    const d = new Date(y, (m || 1) - 1, dayNum || 1, 12, 0, 0, 0);
    if (!Number.isNaN(d.getTime())) {
      const day = d.getDate();
      const suffix =
        day % 10 === 1 && day !== 11
          ? "st"
          : day % 10 === 2 && day !== 12
            ? "nd"
            : day % 10 === 3 && day !== 13
              ? "rd"
              : "th";
      const month = d.toLocaleDateString("en-GB", { month: "long" });
      return `${day}${suffix} ${month} ${d.getFullYear()}`;
    }
  }
  return raw;
}

function formatFileStamp(isoOrLabel: string): string {
  const raw = plainText(isoOrLabel, 40);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw.replace(/-/g, "");
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
}

function safeFilenamePart(name: string): string {
  return (
    plainText(name, 80)
      .replace(/[^\w\s-]/g, "")
      .replace(/\s+/g, "_")
      .slice(0, 60) || "Employee"
  );
}

type PreparedPng = { dataUrl: string; aspect: number };

/**
 * Why: Seal/signature assets sit on black canvases. Knock out true black so
 * they print cleanly on white letterhead; crop empty margins for crisp scale.
 * Signature file is dark-gray strokes on black (low contrast) — amplify to
 * solid navy ink instead of treating strokes as background.
 */
async function loadPrintAssetPng(
  src: string,
  opts?: {
    maxEdgePx?: number;
    /** Dark/light strokes on black → solid navy ink for print. */
    asInkSignature?: boolean;
  }
): Promise<PreparedPng | null> {
  try {
    const img = new Image();
    img.decoding = "async";
    img.crossOrigin = "anonymous";
    img.src = src;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) return null;

    const srcCanvas = document.createElement("canvas");
    srcCanvas.width = img.naturalWidth;
    srcCanvas.height = img.naturalHeight;
    const sctx = srcCanvas.getContext("2d");
    if (!sctx) return null;
    sctx.drawImage(img, 0, 0);

    const { data } = sctx.getImageData(0, 0, srcCanvas.width, srcCanvas.height);
    let minX = srcCanvas.width;
    let minY = srcCanvas.height;
    let maxX = 0;
    let maxY = 0;
    const asInk = !!opts?.asInkSignature;
    // Signature strokes are charcoal (~25–90) on pure black — keep a low floor.
    const blackFloor = asInk ? 10 : 22;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      const lum = (r + g + b) / 3;

      if (a < 10 || lum < blackFloor) {
        data[i + 3] = 0;
        continue;
      }

      if (asInk) {
        // Amplify low-contrast dark-gray strokes into crisp navy ink.
        const strength = Math.min(1, Math.max(0, (lum - blackFloor) / 40));
        const alpha = Math.round(Math.min(255, 140 + strength * 180));
        data[i] = 15;
        data[i + 1] = 24;
        data[i + 2] = 48;
        data[i + 3] = alpha;
      }

      const px = (i / 4) % srcCanvas.width;
      const py = Math.floor(i / 4 / srcCanvas.width);
      if (px < minX) minX = px;
      if (py < minY) minY = py;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;
    }

    sctx.putImageData(
      new ImageData(data, srcCanvas.width, srcCanvas.height),
      0,
      0
    );

    if (maxX <= minX || maxY <= minY) return null;
    const pad = asInk ? 12 : 8;
    const cropX = Math.max(0, minX - pad);
    const cropY = Math.max(0, minY - pad);
    const cropW = Math.min(srcCanvas.width - cropX, maxX - minX + pad * 2);
    const cropH = Math.min(srcCanvas.height - cropY, maxY - minY + pad * 2);

    const maxEdge = opts?.maxEdgePx ?? 900;
    const scale = Math.min(1, maxEdge / Math.max(cropW, cropH));
    const outW = Math.max(1, Math.round(cropW * scale));
    const outH = Math.max(1, Math.round(cropH * scale));
    const out = document.createElement("canvas");
    out.width = outW;
    out.height = outH;
    const octx = out.getContext("2d");
    if (!octx) return null;
    octx.drawImage(srcCanvas, cropX, cropY, cropW, cropH, 0, 0, outW, outH);

    return {
      dataUrl: out.toDataURL("image/png"),
      aspect: outW / outH,
    };
  } catch {
    return null;
  }
}

type RichSeg = { text: string; bold?: boolean };
type RichLine = Array<{ text: string; bold?: boolean }>;

type PdfDoc = CodoPdfDoc & {
  addPage: () => unknown;
  output: (type: string) => Blob;
};

/** Measure wrapped rich-text lines without drawing (for pagination). */
function layoutRichLines(
  doc: CodoPdfDoc,
  segments: RichSeg[],
  maxWidth: number,
  fontSize: number
): RichLine[] {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(fontSize);
  const spaceW = doc.getTextWidth(" ");
  const words: Array<{ word: string; bold: boolean }> = [];
  for (const seg of segments) {
    for (const part of seg.text.split(/(\s+)/)) {
      if (!part) continue;
      words.push({
        word: /^\s+$/.test(part) ? " " : part,
        bold: !!seg.bold,
      });
    }
  }

  const lines: RichLine[] = [[]];
  let cursorX = 0;

  const pushWord = (word: string, bold: boolean, width: number) => {
    lines[lines.length - 1].push({ text: word, bold });
    cursorX += width;
  };

  for (const item of words) {
    if (item.word === " ") {
      if (cursorX + spaceW > maxWidth) {
        lines.push([]);
        cursorX = 0;
      } else if (cursorX > 0) {
        pushWord(" ", false, spaceW);
      }
      continue;
    }
    doc.setFont("helvetica", item.bold ? "bold" : "normal");
    doc.setFontSize(fontSize);
    const w = doc.getTextWidth(item.word);
    if (cursorX > 0 && cursorX + w > maxWidth) {
      lines.push([]);
      cursorX = 0;
    }
    pushWord(item.word, item.bold, w);
  }
  return lines.filter((line) => line.some((p) => p.text.trim()));
}

function drawRichLine(
  doc: CodoPdfDoc,
  parts: RichLine,
  x: number,
  y: number,
  fontSize: number
) {
  let cursorX = x;
  for (const part of parts) {
    doc.setFont("helvetica", part.bold ? "bold" : "normal");
    doc.setFontSize(fontSize);
    doc.setTextColor(...INK);
    doc.text(part.text, cursorX, y);
    cursorX += doc.getTextWidth(part.text);
  }
}

/** Category lines → plain wrapped strings for paginated drawing. */
function layoutCategoryLines(
  doc: CodoPdfDoc,
  line: string,
  maxWidth: number
): string[] {
  const idx = line.indexOf(":");
  if (idx === -1) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(BULLET_SIZE);
    return doc.splitTextToSize(line, maxWidth);
  }
  const label = line.slice(0, idx + 1).trimEnd();
  const rest = line.slice(idx + 1).trim();
  if (!rest) return [label];
  doc.setFont("helvetica", "bold");
  doc.setFontSize(BULLET_SIZE);
  const labelW = doc.getTextWidth(`${label} `);
  doc.setFont("helvetica", "normal");
  const firstMax = Math.max(48, maxWidth - labelW);
  const firstLines = doc.splitTextToSize(rest, firstMax);
  const out = [`${label} ${firstLines[0]}`];
  if (firstLines.length > 1) {
    const leftover = firstLines.slice(1).join(" ").trim();
    if (leftover) out.push(...doc.splitTextToSize(leftover, maxWidth));
  }
  return out;
}

function drawCategoryTextLine(
  doc: CodoPdfDoc,
  line: string,
  x: number,
  y: number,
  maxWidth: number
) {
  const idx = line.indexOf(":");
  // Only bold the label on the first visual line (contains "Label: …").
  if (idx > 0 && idx < 48) {
    const label = `${line.slice(0, idx + 1)} `;
    const rest = line.slice(idx + 1).trimStart();
    doc.setFont("helvetica", "bold");
    doc.setFontSize(BULLET_SIZE);
    doc.setTextColor(...INK);
    doc.text(label.trimEnd(), x, y);
    const labelW = doc.getTextWidth(label);
    if (rest) {
      doc.setFont("helvetica", "normal");
      doc.text(rest, x + labelW, y);
    }
    return;
  }
  doc.setFont("helvetica", "normal");
  doc.setFontSize(BULLET_SIZE);
  doc.setTextColor(...INK);
  doc.text(line, x, y, { maxWidth });
}

function drawSectionHeading(doc: CodoPdfDoc, title: string, x: number, y: number) {
  // Soft pill marker — cute + on-brand
  doc.setFillColor(...MINT_FILL);
  doc.roundedRect(x, y - 9, 14, 14, 4, 4, "F");
  doc.setFillColor(...CODO_GREEN);
  doc.circle(x + 7, y - 2, 2.4, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...CODO_NAVY);
  doc.text(title, x + 20, y);
}

function drawWordmark(doc: CodoPdfDoc, x: number, y: number) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(...CODO_NAVY);
  doc.text("COD", x, y);
  const codW = doc.getTextWidth("COD");
  doc.setTextColor(...CODO_GREEN);
  doc.text("O", x + codW, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...CODO_NAVY);
  doc.text("AI Innovations", x, y + 12);
}

/** Soft corner flourishes — elegant without clutter. */
function drawCornerMarks(
  doc: CodoPdfDoc,
  x: number,
  y: number,
  size: number,
  mirrorX: boolean,
  mirrorY: boolean
) {
  const dx = mirrorX ? -1 : 1;
  const dy = mirrorY ? -1 : 1;
  doc.setDrawColor(...CODO_GREEN);
  doc.setLineWidth(1.1);
  doc.line(x, y, x + size * dx, y);
  doc.line(x, y, x, y + size * dy);
  doc.setFillColor(...CODO_NAVY);
  doc.circle(x, y, 1.35, "F");
}

/**
 * Elegant certificate frame: soft outer stroke, airy inner rule, corner marks,
 * and a slim brand ribbon — stroke stays fully on-page.
 */
function drawPageFrame(doc: CodoPdfDoc) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const outer = FRAME_OUTER;
  const inner = FRAME_INNER;
  const outerW = pageWidth - outer * 2;
  const outerH = pageHeight - outer * 2;

  doc.setDrawColor(...CODO_NAVY);
  doc.setLineWidth(1.15);
  doc.roundedRect(outer, outer, outerW, outerH, 8, 8, "S");

  doc.setDrawColor(...SOFT_LINE);
  doc.setLineWidth(0.55);
  doc.roundedRect(
    inner,
    inner,
    pageWidth - inner * 2,
    pageHeight - inner * 2,
    5,
    5,
    "S"
  );

  const mark = 11;
  const inset = outer + 10;
  drawCornerMarks(doc, inset, inset, mark, false, false);
  drawCornerMarks(doc, pageWidth - inset, inset, mark, true, false);
  drawCornerMarks(doc, inset, pageHeight - inset, mark, false, true);
  drawCornerMarks(doc, pageWidth - inset, pageHeight - inset, mark, true, true);

  // Slim brand ribbon under top edge
  const ribbonY = outer + 5;
  const ribbonPad = 14;
  const ribbonW = outerW - ribbonPad * 2;
  doc.setFillColor(...CODO_NAVY);
  doc.roundedRect(outer + ribbonPad, ribbonY, ribbonW * 0.8, 2.6, 1.2, 1.2, "F");
  doc.setFillColor(...CODO_GREEN);
  doc.roundedRect(
    outer + ribbonPad + ribbonW * 0.8,
    ribbonY,
    ribbonW * 0.2,
    2.6,
    1.2,
    1.2,
    "F"
  );
}

async function drawLetterhead(
  doc: CodoPdfDoc,
  opts: { referenceNo: string; certDateLabel: string }
): Promise<{ contentTop: number; pageWidth: number; contentWidth: number }> {
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - MARGIN_X * 2;

  drawPageFrame(doc);

  const brandY = 38;
  const logoH = 28;
  const logo = await loadCodoOfficialLogoPng(1400);
  let brandH = logoH;

  if (logo) {
    const logoW = Math.min(128, logoH * logo.aspect);
    doc.addImage(
      logo.dataUrl,
      "PNG",
      MARGIN_X,
      brandY,
      logoW,
      logoH,
      undefined,
      "FAST"
    );
  } else {
    drawWordmark(doc, MARGIN_X, brandY + 14);
    brandH = 28;
  }

  // Soft meta pill — issued-document feel
  const metaW = 172;
  const metaX = pageWidth - MARGIN_X - metaW;
  const metaY = brandY - 4;
  doc.setFillColor(...NAVY_SOFT);
  doc.setDrawColor(191, 219, 254);
  doc.setLineWidth(0.55);
  doc.roundedRect(metaX, metaY, metaW, 42, 10, 10, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.5);
  doc.setTextColor(...CODO_MUTED);
  doc.text("REFERENCE NO.", metaX + 12, metaY + 13);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.2);
  doc.setTextColor(...CODO_NAVY);
  doc.text(opts.referenceNo, metaX + 12, metaY + 24);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.5);
  doc.setTextColor(...CODO_MUTED);
  doc.text("DATE OF ISSUE", metaX + 12, metaY + 35);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.setTextColor(...INK);
  doc.text(opts.certDateLabel, metaX + 82, metaY + 35);

  const ruleY = brandY + brandH + 16;
  drawCodoBrandRule(doc, MARGIN_X, ruleY, contentWidth, 2);

  return {
    contentTop: ruleY + 26,
    pageWidth,
    contentWidth,
  };
}

function drawFallbackSeal(doc: CodoPdfDoc, cx: number, cy: number, radius: number) {
  doc.setDrawColor(...CODO_NAVY);
  doc.setLineWidth(1.6);
  doc.circle(cx, cy, radius, "S");
  doc.setLineWidth(0.7);
  doc.circle(cx, cy, radius - 5, "S");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(5);
  doc.setTextColor(...CODO_NAVY);
  doc.text("CODO AI INNOVATIONS", cx, cy - radius + 10, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(4.5);
  doc.setTextColor(...CODO_MUTED);
  doc.text("MALAPPURAM, KERALA", cx, cy + radius - 8, { align: "center" });
  const s = 4.2;
  doc.setFillColor(...CODO_NAVY);
  doc.roundedRect(cx - s - 1.1, cy - s - 1.1, s, s, 1.1, 1.1, "F");
  doc.setFillColor(...CODO_GREEN);
  doc.roundedRect(cx + 1.1, cy - s - 1.1, s, s, 1.1, 1.1, "F");
  doc.setFillColor(...CODO_GREEN);
  doc.roundedRect(cx - s - 1.1, cy + 1.1, s, s, 1.1, 1.1, "F");
  doc.setFillColor(...CODO_NAVY);
  doc.roundedRect(cx + 1.1, cy + 1.1, s, s, 1.1, 1.1, "F");
}

async function drawSignatureBlock(
  doc: CodoPdfDoc,
  opts: {
    marginX: number;
    pageWidth: number;
    y: number;
    referenceNo: string;
    signatoryLabel: string;
    signatoryName: string;
    signatoryTitle: string;
    signatoryCompany: string;
  }
): Promise<number> {
  const { marginX, pageWidth, y } = opts;
  const bandY = y;
  const label = plainText(opts.signatoryLabel, 80) || DEFAULT_SIGNATORY.label;
  const name = plainText(opts.signatoryName, 80) || DEFAULT_SIGNATORY.name;
  const title = plainText(opts.signatoryTitle, 80) || DEFAULT_SIGNATORY.title;
  const company =
    plainText(opts.signatoryCompany, 120) || DEFAULT_SIGNATORY.company;
  const contentWidth = pageWidth - marginX * 2;
  const cardH = 148;

  // Soft signatory card — keeps seal + ink visibly “on the page”
  doc.setFillColor(...PANEL_FILL);
  doc.setDrawColor(...SOFT_LINE);
  doc.setLineWidth(0.6);
  doc.roundedRect(marginX, bandY, contentWidth, cardH, 12, 12, "FD");

  doc.setFont("helvetica", "italic");
  doc.setFontSize(7.5);
  doc.setTextColor(...CODO_MUTED);
  doc.text(
    `Issued under ${opts.referenceNo} · valid for official verification`,
    marginX + 14,
    bandY + 16,
    { maxWidth: contentWidth - 28 }
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...CODO_NAVY);
  doc.text(`For ${company}`, marginX + 14, bandY + 34);

  const ink = await resolveSignatoryInk(name);
  const seal = await loadPrintAssetPng(SEAL_SRC(), { maxEdgePx: 900 });

  const signBoxW = 148;
  const signBoxH = 44;
  const signX = marginX + 14;
  const signY = bandY + 40;

  if (ink) {
    const h = Math.min(signBoxH, signBoxW / Math.max(ink.aspect, 0.01));
    const w = Math.min(signBoxW, h * ink.aspect);
    doc.addImage(
      ink.dataUrl,
      "PNG",
      signX,
      signY + (signBoxH - h) * 0.3,
      w,
      h,
      undefined,
      "FAST"
    );
  }

  const sealSize = 64;
  const sealX = marginX + contentWidth - sealSize - 18;
  const sealY = bandY + 36;
  if (seal) {
    const h = sealSize;
    const w = Math.min(sealSize * 1.05, h * seal.aspect);
    doc.addImage(
      seal.dataUrl,
      "PNG",
      sealX,
      sealY,
      w,
      h,
      undefined,
      "FAST"
    );
  } else {
    drawFallbackSeal(
      doc,
      sealX + sealSize / 2,
      sealY + sealSize / 2,
      sealSize / 2 - 2
    );
  }

  const lineY = bandY + 92;
  doc.setDrawColor(...CODO_NAVY);
  doc.setLineWidth(0.65);
  doc.line(marginX + 14, lineY, marginX + 168, lineY);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...CODO_MUTED);
  doc.text(label, marginX + 14, lineY + 12);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...CODO_NAVY);
  doc.text(name, marginX + 14, lineY + 26);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...CODO_MUTED);
  doc.text(title, marginX + 14, lineY + 38);
  doc.text(company, marginX + 14, lineY + 49);

  return bandY + cardH + 6;
}

function drawFooter(
  doc: CodoPdfDoc,
  opts?: { page?: number; totalPages?: number }
) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  // Keep footer rule/text clearly inside the inner frame with bottom breathing room.
  const footerMargin = Math.max(MARGIN_X, FRAME_INNER + 18);
  const contentWidth = pageWidth - footerMargin * 2;
  // Why: Contact line was sitting on the inner border — leave ~14pt clear gap.
  const contactY = pageHeight - (FRAME_INNER + 14);
  const ruleY = contactY - 36;

  drawCodoBrandRule(doc, footerMargin, ruleY, contentWidth, 2);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.setTextColor(...CODO_NAVY);
  doc.text(COMPANY_NAME, pageWidth / 2, ruleY + 12, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(6);
  doc.setTextColor(...CODO_MUTED);
  doc.text(CODO_HR_ADDRESS, pageWidth / 2, ruleY + 22, {
    align: "center",
    maxWidth: contentWidth,
  });
  doc.setFontSize(6.5);
  doc.setTextColor(...CODO_NAVY);
  doc.text(
    `${CODO_HR_CONTACT.replace("|", "  ·  ")}  ·  Official HR document`,
    pageWidth / 2,
    contactY,
    { align: "center" }
  );

  if (opts?.page && opts?.totalPages && opts.totalPages > 1) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...CODO_MUTED);
    doc.text(
      `Page ${opts.page} of ${opts.totalPages}`,
      pageWidth - footerMargin,
      contactY,
      { align: "right" }
    );
  }
}

/** Slim header for page 2+ so continued content stays on-brand. */
function drawContinuationHeader(
  doc: CodoPdfDoc,
  opts: { referenceNo: string; certDateLabel: string }
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - MARGIN_X * 2;
  drawPageFrame(doc);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(...CODO_NAVY);
  doc.text("EXPERIENCE CERTIFICATE", MARGIN_X, 40);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...CODO_MUTED);
  doc.text("Continued — official HR document", MARGIN_X, 52);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(...CODO_MUTED);
  doc.text("REFERENCE", pageWidth - MARGIN_X, 38, { align: "right" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...CODO_NAVY);
  doc.text(opts.referenceNo, pageWidth - MARGIN_X, 49, { align: "right" });

  const ruleY = 60;
  drawCodoBrandRule(doc, MARGIN_X, ruleY, contentWidth, 2);
  return ruleY + 18;
}

export type ExperienceCertificateBuildResult = {
  blob: Blob;
  filename: string;
  objectUrl: string;
};

/**
 * Why: Build once for Preview (iframe) and Download — same bytes, no layout drift.
 * Long content paginates with continuation headers; signature always on the last page.
 */
export async function buildExperienceCertificatePdf(
  payload: ExperienceCertificatePayload
): Promise<ExperienceCertificateBuildResult> {
  const fullName = professionalPersonName(plainText(payload.fullName, 120));
  const salutation = payload.salutation || "Mr";
  const designation = plainText(payload.designation, 120);
  const employmentType = plainText(payload.employmentType, 60) || "full-time";
  const startLabel = formatDisplayDate(payload.startDate);
  const endLabel = formatDisplayDate(payload.endDate);
  const referenceNo = plainText(payload.referenceNo, 80);
  const certDateLabel = (() => {
    const raw = plainText(payload.certificateDate, 40);
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      const [y, m, d] = raw.split("-");
      return `${d}/${m}/${y}`;
    }
    return raw;
  })();
  const assessment = plainText(payload.assessment, 800);
  const techLines = linesFromMultiline(payload.technologies);
  const dutyLines = linesFromMultiline(payload.responsibilities);
  const honorificName = `${salutation}. ${fullName}`;
  const objectPronoun =
    salutation === "Ms" ? "her" : salutation === "Mr" ? "him" : "them";
  const possessive =
    salutation === "Ms" ? "her" : salutation === "Mr" ? "his" : "their";
  const filename = `Experience_Certificate_${safeFilenamePart(fullName)}_${formatFileStamp(payload.certificateDate)}.pdf`;

  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
  }) as unknown as PdfDoc;

  const pageHeight = doc.internal.pageSize.getHeight();
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - MARGIN_X * 2;
  const footerReserve = 78;
  const signatureBlockH = 158;
  /**
   * Why: Keep body above the reserved signatory band so short certificates stay
   * one page (sign + seal + footer visible). Overflow still continues on page 2+.
   */
  const signatureFloor = pageHeight - footerReserve - signatureBlockH;
  const bodyBottom = signatureFloor - 10;

  const { contentTop } = await drawLetterhead(doc, {
    referenceNo,
    certDateLabel,
  });

  let y = contentTop;

  const startNewPage = () => {
    doc.addPage();
    y = drawContinuationHeader(doc, { referenceNo, certDateLabel });
  };

  /** Why: Never draw into the signature/footer band — continue on a new page. */
  const ensureSpace = (needed: number) => {
    if (y + needed <= bodyBottom) return;
    startNewPage();
  };

  const drawPaginatedRich = (segments: RichSeg[]) => {
    const lines = layoutRichLines(doc, segments, contentWidth, BODY_SIZE);
    for (const line of lines) {
      ensureSpace(LINE_BODY);
      drawRichLine(doc, line, MARGIN_X, y, BODY_SIZE);
      y += LINE_BODY;
    }
  };

  const drawPaginatedCategory = (raw: string, indentX: number, width: number) => {
    const lines = layoutCategoryLines(doc, raw, width);
    for (const line of lines) {
      ensureSpace(LINE_BULLET);
      drawCategoryTextLine(doc, line, indentX, y, width);
      y += LINE_BULLET;
    }
  };

  const drawPaginatedBullets = (
    items: string[],
    indentX: number,
    width: number
  ) => {
    for (const item of items) {
      const wrapped = doc.splitTextToSize(`•  ${item}`, width);
      for (const line of wrapped) {
        ensureSpace(LINE_BULLET);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(BULLET_SIZE);
        doc.setTextColor(...INK);
        doc.text(line, indentX, y);
        y += LINE_BULLET;
      }
      y += 3;
    }
  };

  // Title — Times for classic certificate elegance, soft ornament, airy gap
  ensureSpace(72);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...CODO_MUTED);
  doc.text("TO WHOM IT MAY CONCERN", pageWidth / 2, y, { align: "center" });
  y += 18;
  doc.setFont("times", "bold");
  doc.setFontSize(20);
  doc.setTextColor(...CODO_NAVY);
  doc.text("Experience Certificate", pageWidth / 2, y, { align: "center" });
  y += 12;
  doc.setFont("times", "bold");
  const titleW = doc.getTextWidth("Experience Certificate");
  const ruleHalf = Math.min(86, titleW / 2 + 8);
  doc.setDrawColor(...RULE_SOFT);
  doc.setLineWidth(0.7);
  doc.line(pageWidth / 2 - ruleHalf, y, pageWidth / 2 - 6, y);
  doc.setFillColor(...CODO_GREEN);
  doc.circle(pageWidth / 2, y, 2.2, "F");
  doc.setDrawColor(...RULE_SOFT);
  doc.line(pageWidth / 2 + 6, y, pageWidth / 2 + ruleHalf, y);
  y += 28;

  // Soft intro panel
  {
    const introSegs: RichSeg[] = [
      { text: "This is to certify that " },
      { text: honorificName, bold: true },
      { text: " was employed as " },
      { text: designation, bold: true },
      { text: " at " },
      { text: COMPANY_NAME, bold: true },
      { text: " from " },
      { text: startLabel, bold: true },
      { text: " to " },
      { text: endLabel, bold: true },
      { text: " on a " },
      { text: `${employmentType.toLowerCase()} basis.`, bold: true },
    ];
    const introLines = layoutRichLines(doc, introSegs, contentWidth - 28, BODY_SIZE);
    const introH = introLines.length * LINE_BODY + 20;
    ensureSpace(introH + 8);
    doc.setFillColor(...NAVY_SOFT);
    doc.setDrawColor(191, 219, 254);
    doc.setLineWidth(0.5);
    doc.roundedRect(MARGIN_X, y - 4, contentWidth, introH, 10, 10, "FD");
    const textY0 = y + 12;
    let ty = textY0;
    for (const line of introLines) {
      drawRichLine(doc, line, MARGIN_X + 14, ty, BODY_SIZE);
      ty += LINE_BODY;
    }
    y = y - 4 + introH + PARA_GAP;
  }

  if (assessment) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(BODY_SIZE);
    const assessLines = doc.splitTextToSize(assessment, contentWidth - 28);
    const boxH = assessLines.length * LINE_BODY + 20;
    ensureSpace(boxH + 8);
    doc.setFillColor(...MINT_FILL);
    doc.setDrawColor(187, 247, 208);
    doc.setLineWidth(0.5);
    doc.roundedRect(MARGIN_X, y - 4, contentWidth, boxH, 10, 10, "FD");
    let ty = y + 12;
    for (const line of assessLines) {
      ensureSpace(LINE_BODY);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(BODY_SIZE);
      doc.setTextColor(...INK);
      doc.text(line, MARGIN_X + 14, ty);
      ty += LINE_BODY;
    }
    y = y - 4 + boxH + SECTION_GAP;
  }

  if (techLines.length > 0) {
    const innerW = contentWidth - 28;
    let blockH = 22;
    for (const line of techLines) {
      blockH += layoutCategoryLines(doc, line, innerW).length * LINE_BULLET + 4;
    }
    blockH += 10;
    ensureSpace(blockH + 8);
    const panelTop = y - 2;
    doc.setFillColor(...PANEL_FILL);
    doc.setDrawColor(...SOFT_LINE);
    doc.setLineWidth(0.55);
    doc.roundedRect(MARGIN_X, panelTop, contentWidth, blockH, 10, 10, "FD");
    y = panelTop + 16;
    drawSectionHeading(doc, "Technologies & Tools Mastered", MARGIN_X + 12, y);
    y += 16;
    for (const line of techLines) {
      drawPaginatedCategory(line, MARGIN_X + 14, innerW);
      y += 4;
    }
    y = panelTop + blockH + SECTION_GAP;
  }

  if (dutyLines.length > 0) {
    const innerW = contentWidth - 28;
    let blockH = 22;
    for (const item of dutyLines) {
      blockH += doc.splitTextToSize(`•  ${item}`, innerW).length * LINE_BULLET + 3;
    }
    blockH += 12;
    ensureSpace(blockH + 8);
    const panelTop = y - 2;
    doc.setFillColor(...PANEL_FILL);
    doc.setDrawColor(...SOFT_LINE);
    doc.setLineWidth(0.55);
    doc.roundedRect(MARGIN_X, panelTop, contentWidth, blockH, 10, 10, "FD");
    y = panelTop + 16;
    drawSectionHeading(doc, "Key Responsibilities", MARGIN_X + 12, y);
    y += 16;
    drawPaginatedBullets(dutyLines, MARGIN_X + 14, innerW);
    y = panelTop + blockH + SECTION_GAP;
  }

  drawPaginatedRich([
    { text: "During the period of employment, " },
    { text: honorificName, bold: true },
    {
      text: ` demonstrated professionalism, dedication, and good conduct. We wish ${objectPronoun} success in ${possessive} future endeavors.`,
    },
  ]);

  // Signatory band: same page when body reserved space; otherwise a clean final page.
  if (y + 24 > signatureFloor) {
    startNewPage();
  }
  const signTop =
    y + 28 < signatureFloor - 8 ? signatureFloor : Math.min(y + 24, signatureFloor);
  await drawSignatureBlock(doc, {
    marginX: MARGIN_X,
    pageWidth,
    y: signTop,
    referenceNo,
    signatoryLabel:
      plainText(payload.signatoryLabel, 80) || DEFAULT_SIGNATORY.label,
    signatoryName:
      plainText(payload.signatoryName, 80) || DEFAULT_SIGNATORY.name,
    signatoryTitle:
      plainText(payload.signatoryTitle, 80) || DEFAULT_SIGNATORY.title,
    signatoryCompany:
      plainText(payload.signatoryCompany, 120) || DEFAULT_SIGNATORY.company,
  });

  // Footers + page numbers on every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    drawFooter(doc, { page: p, totalPages });
  }

  const blob = doc.output("blob");
  const objectUrl = URL.createObjectURL(blob);
  return { blob, filename, objectUrl };
}

/** Why: A4 Experience Certificate — paginates when content exceeds one page. */
export async function downloadExperienceCertificatePdf(
  payload: ExperienceCertificatePayload
): Promise<void> {
  const { blob, filename, objectUrl } = await buildExperienceCertificatePdf(payload);
  try {
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = filename;
    a.rel = "noopener";
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    // Keep URL briefly so the download can start, then revoke.
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
    void blob;
  }
}
