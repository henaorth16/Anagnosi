/**
 * PDF parser — lazy-loaded via dynamic import.
 *
 * Uses Mozilla's pdf.js to extract the text layer of every page and reflows it
 * into semantic HTML (headings + paragraphs) so the reader's themes, search,
 * highlights, TTS and outline all work on PDFs too. Pages without any text
 * (e.g. scanned documents) fall back to a rendered image of the page.
 */

import type {
  PDFDocumentProxy,
  PDFPageProxy,
  TextItem,
} from "pdfjs-dist/types/src/display/api";

export interface ParseResult {
  html: string;
  warnings: string[];
}

interface Line {
  text: string;
  /** Baseline y (PDF user space, origin bottom-left) */
  y: number;
  /** Left x of the first item */
  x: number;
  /** Dominant font size of the line */
  size: number;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Group pdf.js text items into visual lines. */
function itemsToLines(items: TextItem[]): Line[] {
  const lines: Line[] = [];
  let current: { parts: TextItem[]; y: number } | null = null;

  const flush = () => {
    if (!current) return;
    const parts = current.parts;
    let text = "";
    let prevEnd: number | null = null;
    let maxSize = 0;
    for (const it of parts) {
      const x = it.transform[4];
      const size = Math.hypot(it.transform[2], it.transform[3]) || it.height;
      maxSize = Math.max(maxSize, size);
      // Insert a space when there is a visible gap between items
      if (
        prevEnd !== null &&
        x - prevEnd > size * 0.15 &&
        !text.endsWith(" ") &&
        !it.str.startsWith(" ")
      ) {
        text += " ";
      }
      text += it.str;
      prevEnd = x + it.width;
    }
    text = text.replace(/\s+/g, " ").trim();
    if (text) {
      lines.push({
        text,
        y: current.y,
        x: parts[0].transform[4],
        size: maxSize,
      });
    }
    current = null;
  };

  for (const item of items) {
    if (!("str" in item)) continue;
    const y = item.transform[5];
    const size = Math.hypot(item.transform[2], item.transform[3]) || item.height;
    if (current && Math.abs(current.y - y) <= Math.max(2, size * 0.4)) {
      current.parts.push(item);
    } else {
      flush();
      current = { parts: [item], y };
    }
    if (item.hasEOL) flush();
  }
  flush();
  return lines;
}

/** Most common (rounded) font size across all lines — the "body" size. */
function bodyFontSize(allLines: Line[]): number {
  const counts = new Map<number, number>();
  for (const l of allLines) {
    const k = Math.round(l.size);
    counts.set(k, (counts.get(k) ?? 0) + l.text.length);
  }
  let best = 12;
  let bestCount = -1;
  for (const [size, count] of counts) {
    if (count > bestCount) {
      best = size;
      bestCount = count;
    }
  }
  return best;
}

function headingLevel(size: number, body: number): number {
  const ratio = size / body;
  if (ratio >= 1.6) return 1;
  if (ratio >= 1.3) return 2;
  if (ratio >= 1.12) return 3;
  return 0;
}

/** Turn a page's lines into heading / paragraph HTML. */
function renderLines(lines: Line[], body: number): string {
  const out: string[] = [];
  let para: string[] = [];
  let prev: Line | null = null;

  const flushPara = () => {
    if (para.length) {
      out.push(`<p>${escapeHtml(para.join(" "))}</p>`);
      para = [];
    }
  };

  for (const line of lines) {
    const level = headingLevel(line.size, body);
    const isHeading = level > 0 && line.text.length <= 160;

    if (isHeading) {
      flushPara();
      // Merge multi-line headings of the same size
      const last = out[out.length - 1];
      const tag = `h${level + 1}`; // h2–h4; the page label sits above
      if (
        prev &&
        last?.startsWith(`<${tag}>`) &&
        Math.abs(prev.size - line.size) < 0.5 &&
        prev.y - line.y < line.size * 1.8
      ) {
        out[out.length - 1] = last.replace(
          `</${tag}>`,
          ` ${escapeHtml(line.text)}</${tag}>`,
        );
      } else {
        out.push(`<${tag}>${escapeHtml(line.text)}</${tag}>`);
      }
      prev = line;
      continue;
    }

    if (prev) {
      const gap = prev.y - line.y;
      const prevWasHeading = headingLevel(prev.size, body) > 0;
      // A large vertical gap, a column jump, or an indent starts a new paragraph
      if (
        prevWasHeading ||
        gap > line.size * 1.75 ||
        gap < 0 ||
        line.x - prev.x > line.size * 1.5
      ) {
        flushPara();
      }
    }

    // Join hyphenated line breaks: "docu-" + "ment" → "document"
    const lastIdx = para.length - 1;
    if (lastIdx >= 0 && /[a-z]-$/i.test(para[lastIdx]) && /^[a-z]/.test(line.text)) {
      para[lastIdx] = para[lastIdx].slice(0, -1) + line.text;
    } else {
      para.push(line.text);
    }
    prev = line;
  }
  flushPara();
  return out.join("\n");
}

/** Render a page to a PNG data URL (used for pages without a text layer). */
async function renderPageImage(page: PDFPageProxy): Promise<string | null> {
  try {
    const viewport = page.getViewport({ scale: 1.5 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    const url = canvas.toDataURL("image/png");
    canvas.width = canvas.height = 0;
    return url;
  } catch {
    return null;
  }
}

export async function parsePdf(arrayBuffer: ArrayBuffer): Promise<ParseResult> {
  const pdfjs = await import("pdfjs-dist");
  const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url"))
    .default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const warnings: string[] = [];
  const loadingTask = pdfjs.getDocument({
    // pdf.js transfers the buffer to the worker; copy so the caller keeps theirs
    data: new Uint8Array(arrayBuffer.slice(0)),
  });
  let pdf: PDFDocumentProxy;
  try {
    pdf = await loadingTask.promise;
  } catch (err) {
    if ((err as { name?: string })?.name === "PasswordException") {
      throw new Error("This PDF is password-protected and cannot be opened.");
    }
    throw err;
  }

  try {
    // First pass: extract lines for every page
    const pages: { page: PDFPageProxy; lines: Line[] }[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const lines = itemsToLines(content.items as TextItem[]);
      pages.push({ page, lines });
    }

    const body = bodyFontSize(pages.flatMap((p) => p.lines));
    const parts: string[] = [];
    let imageOnlyPages = 0;

    for (let i = 0; i < pages.length; i++) {
      const { page, lines } = pages[i];
      let inner: string;
      if (lines.length > 0) {
        inner = renderLines(lines, body);
      } else {
        imageOnlyPages++;
        const img = await renderPageImage(page);
        inner = img
          ? `<img class="pdf-page-image" src="${img}" alt="Page ${i + 1} (no selectable text)">`
          : `<p class="pdf-page-empty">No text content on this page.</p>`;
      }
      parts.push(`
        <section class="pdf-page" data-page="${i + 1}">
          <div class="pdf-page-number" aria-hidden="true">Page ${i + 1}</div>
          ${inner}
        </section>`);
      page.cleanup();
    }

    if (imageOnlyPages > 0) {
      warnings.push(
        `${imageOnlyPages} page(s) had no text layer and were shown as images.`,
      );
    }

    return { html: `<div class="pdf-doc">${parts.join("\n")}</div>`, warnings };
  } finally {
    void loadingTask.destroy();
  }
}
