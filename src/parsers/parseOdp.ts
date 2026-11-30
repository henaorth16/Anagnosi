/**
 * ODP parser — lazy-loaded via dynamic import.
 * Uses JSZip to unzip OpenDocument Presentation (.odp) and DOMParser on content.xml.
 */

export interface ParseResult {
  html: string;
  warnings: string[];
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function extractParagraphsFromContainer(container: Element): string[] {
  const lines: string[] = [];
  const elems = container.getElementsByTagName("*");
  for (let i = 0; i < elems.length; i++) {
    const el = elems[i];
    if (el.localName === "p" || el.localName === "h") {
      const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
      if (txt) lines.push(txt);
    }
  }
  return lines;
}

export async function parseOdp(arrayBuffer: ArrayBuffer): Promise<ParseResult> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(arrayBuffer);

  const contentFile = zip.file("content.xml");
  if (!contentFile) {
    throw new Error("Missing content.xml in ODP archive");
  }

  const xmlText = await contentFile.async("string");
  const doc = new DOMParser().parseFromString(xmlText, "application/xml");
  const pages = Array.from(doc.getElementsByTagNameNS("*", "page"));

  if (pages.length === 0) {
    return {
      html: "<p>No slides found in this presentation.</p>",
      warnings: [],
    };
  }

  const slideParts: string[] = [];

  pages.forEach((page, index) => {
    let title = "";
    const bodyParas: string[] = [];
    const notesParas: string[] = [];

    Array.from(page.children).forEach((child) => {
      if (child.localName === "notes") {
        notesParas.push(...extractParagraphsFromContainer(child));
        return;
      }

      if (child.localName === "frame") {
        const presClass =
          child.getAttribute("presentation:class") ||
          child.getAttribute("class") ||
          "";
        const paras = extractParagraphsFromContainer(child);
        if (paras.length === 0) return;

        if (!title && (presClass === "title" || presClass === "subtitle")) {
          if (presClass === "title") {
            title = paras.join(" ");
          } else {
            bodyParas.push(...paras);
          }
        } else {
          bodyParas.push(...paras);
        }
      }
    });

    if (!title && bodyParas.length === 0 && notesParas.length === 0) {
      slideParts.push(`
        <div class="pptx-slide pptx-slide--empty">
          <span class="pptx-slide-number">Slide ${index + 1}</span>
          <p class="pptx-slide-empty-label">No text content</p>
        </div>`);
      return;
    }

    const titleHtml = title
      ? `<h2 class="pptx-slide-title">${escapeHtml(title)}</h2>`
      : "";
    const bodyHtml = bodyParas
      .map((p) => `<p class="pptx-slide-para">${escapeHtml(p)}</p>`)
      .join("");
    const notesHtml =
      notesParas.length > 0
        ? `<details class="slide-notes"><summary>Speaker Notes</summary>${notesParas
            .map((n) => `<p>${escapeHtml(n)}</p>`)
            .join("")}</details>`
        : "";

    slideParts.push(`
      <div class="pptx-slide">
        <span class="pptx-slide-number">Slide ${index + 1}</span>
        ${titleHtml}
        <div class="pptx-slide-body">${bodyHtml}</div>
        ${notesHtml}
      </div>`);
  });

  return {
    html: `<div class="pptx-deck">${slideParts.join("\n")}</div>`,
    warnings: [],
  };
}
