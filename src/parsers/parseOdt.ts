/**
 * ODT parser — lazy-loaded via dynamic import.
 * Uses JSZip to unzip OpenDocument Text (.odt) and DOMParser on content.xml.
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

function renderInlineNodes(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return escapeHtml(node.nodeValue ?? "");
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return "";

  const el = node as Element;
  const local = el.localName;

  if (local === "s") {
    const count = parseInt(el.getAttribute("text:c") || "1", 10);
    return " ".repeat(Math.max(1, Math.min(20, count)));
  }
  if (local === "tab") return "&nbsp;&nbsp;&nbsp;&nbsp;";
  if (local === "line-break") return "<br>";

  let inner = "";
  el.childNodes.forEach((child) => {
    inner += renderInlineNodes(child);
  });

  if (local === "a") {
    const href =
      el.getAttribute("xlink:href") || el.getAttribute("href") || "";
    if (href && /^https?:|^mailto:|^#/i.test(href)) {
      return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
    }
    return inner;
  }

  return inner;
}

function renderElement(el: Element): string {
  const local = el.localName;

  if (local === "h") {
    const levelRaw = parseInt(el.getAttribute("text:outline-level") || "1", 10);
    const level = Math.max(1, Math.min(6, Number.isFinite(levelRaw) ? levelRaw : 1));
    const inner = renderInlineNodes(el).trim();
    return inner ? `<h${level}>${inner}</h${level}>` : "";
  }

  if (local === "p") {
    const inner = renderInlineNodes(el);
    return inner.trim() ? `<p>${inner}</p>` : "";
  }

  if (local === "list") {
    const items: string[] = [];
    Array.from(el.children).forEach((child) => {
      if (child.localName === "list-item" || child.localName === "list-header") {
        const parts: string[] = [];
        Array.from(child.children).forEach((sub) => {
          const rendered = renderElement(sub);
          if (rendered) parts.push(rendered);
        });
        if (parts.length > 0) {
          items.push(`<li>${parts.join("")}</li>`);
        }
      }
    });
    return items.length > 0 ? `<ul>${items.join("")}</ul>` : "";
  }

  if (local === "table") {
    const rows: string[] = [];
    Array.from(el.children).forEach((row) => {
      if (row.localName === "table-row") {
        const cells: string[] = [];
        Array.from(row.children).forEach((cell) => {
          if (cell.localName === "table-cell") {
            const cellParts: string[] = [];
            Array.from(cell.children).forEach((sub) => {
              const rendered = renderElement(sub);
              if (rendered) cellParts.push(rendered);
            });
            cells.push(`<td>${cellParts.join("")}</td>`);
          }
        });
        if (cells.length > 0) rows.push(`<tr>${cells.join("")}</tr>`);
      }
    });
    return rows.length > 0 ? `<table><tbody>${rows.join("")}</tbody></table>` : "";
  }

  // Fallback for sections, frames, text-boxes, etc.
  const childrenHtml: string[] = [];
  Array.from(el.children).forEach((child) => {
    const rendered = renderElement(child);
    if (rendered) childrenHtml.push(rendered);
  });
  return childrenHtml.join("\n");
}

export async function parseOdt(arrayBuffer: ArrayBuffer): Promise<ParseResult> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(arrayBuffer);

  const contentFile = zip.file("content.xml");
  if (!contentFile) {
    throw new Error("Missing content.xml in ODT archive");
  }

  const xmlText = await contentFile.async("string");
  const doc = new DOMParser().parseFromString(xmlText, "application/xml");
  const officeText = doc.getElementsByTagNameNS("*", "text")[0];

  if (!officeText) {
    return {
      html: "<p>No readable text content found in this ODT file.</p>",
      warnings: [],
    };
  }

  const parts: string[] = [];
  Array.from(officeText.children).forEach((child) => {
    const rendered = renderElement(child);
    if (rendered) parts.push(rendered);
  });

  const html = parts.join("\n");
  return {
    html: html || "<p>No readable text content found in this ODT file.</p>",
    warnings: [],
  };
}
