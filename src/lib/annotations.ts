// ─── Bookmarks & Local Highlights ─────────────────────────────────────────────
// Persists per-document bookmarks and text highlights in localStorage keyed by
// content fingerprint (`state.currentDocId`).

import type { Dom } from "./dom";
import type { AppState } from "./state";
import {
  addBookmark,
  addHighlight,
  getDocAnnotations,
  removeBookmark,
  removeHighlight,
  type BookmarkItem,
  type HighlightColor,
  type HighlightItem,
} from "./storage";
import { readFromElement } from "./tts";

let pendingRange: Range | null = null;
let pendingText = "";
let pendingColor: HighlightColor = "yellow";

function generateId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `ann-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// ─── DOM Text Node Helpers ────────────────────────────────────────────────────

function getReadableTextNodes(root: HTMLElement): Text[] {
  const nodes: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      const tag = parent.tagName;
      if (tag === "SCRIPT" || tag === "STYLE") return NodeFilter.FILTER_REJECT;
      if (parent.classList.contains("match-highlight")) {
        return NodeFilter.FILTER_REJECT;
      }
      if (!node.nodeValue) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  let current = walker.nextNode();
  while (current) {
    nodes.push(current as Text);
    current = walker.nextNode();
  }
  return nodes;
}

/**
 * Computes which 0-based occurrence of `selectedText` the given Range starts at
 * within `container`, using normalized plain text search.
 */
function findOccurrenceForRange(
  container: HTMLElement,
  range: Range,
  selectedText: string,
): number {
  const preRange = document.createRange();
  preRange.selectNodeContents(container);
  preRange.setEnd(range.startContainer, range.startOffset);
  const textBefore = preRange.toString();

  let count = 0;
  let idx = textBefore.indexOf(selectedText);
  while (idx !== -1) {
    count++;
    idx = textBefore.indexOf(selectedText, idx + Math.max(1, selectedText.length));
  }
  return count;
}

/**
 * Wraps the `item.occurrence`-th match of `item.text` across text nodes in
 * `<mark class="user-highlight user-highlight--{color}" data-highlight-id="...">`.
 */
export function applyHighlightToContent(
  container: HTMLElement,
  item: HighlightItem,
): boolean {
  if (!item.text) return false;
  const textNodes = getReadableTextNodes(container);
  if (textNodes.length === 0) return false;

  // Build flat string map across text nodes
  let fullText = "";
  const spans: Array<{ node: Text; start: number; end: number }> = [];
  for (const node of textNodes) {
    const len = node.nodeValue?.length ?? 0;
    if (len === 0) continue;
    spans.push({ node, start: fullText.length, end: fullText.length + len });
    fullText += node.nodeValue;
  }

  let matchStart = -1;
  let searchFrom = 0;
  for (let i = 0; i <= item.occurrence; i++) {
    matchStart = fullText.indexOf(item.text, searchFrom);
    if (matchStart === -1) return false;
    searchFrom = matchStart + Math.max(1, item.text.length);
  }
  const matchEnd = matchStart + item.text.length;

  const intersecting = spans.filter(
    (s) => s.end > matchStart && s.start < matchEnd,
  );
  if (intersecting.length === 0) return false;

  // Wrap intersecting slices in reverse order so offsets stay valid
  for (let i = intersecting.length - 1; i >= 0; i--) {
    const span = intersecting[i];
    const localStart = Math.max(0, matchStart - span.start);
    const localEnd = Math.min(span.node.length, matchEnd - span.start);
    if (localEnd <= localStart) continue;

    const range = document.createRange();
    range.setStart(span.node, localStart);
    range.setEnd(span.node, localEnd);

    const mark = document.createElement("mark");
    mark.className = `user-highlight user-highlight--${item.color}`;
    mark.setAttribute("data-highlight-id", item.id);
    if (item.note) {
      mark.title = item.note;
    }

    try {
      range.surroundContents(mark);
    } catch {
      // Skip partial node failure gracefully
    }
  }

  return true;
}

export function unwrapHighlight(container: HTMLElement, id: string) {
  container
    .querySelectorAll(`mark[data-highlight-id="${id}"]`)
    .forEach((mark) => {
      const parent = mark.parentNode;
      if (parent) {
        parent.replaceChild(
          document.createTextNode(mark.textContent || ""),
          mark,
        );
        parent.normalize();
      }
    });
}

// ─── Annotations Sidebar Panel ────────────────────────────────────────────────

export function renderAnnotationsPanel(dom: Dom, state: AppState) {
  if (!dom.annotationsContainer) return;

  if (!state.currentDocId) {
    dom.annotationsContainer.innerHTML =
      '<div class="toc-empty">Open a document to add bookmarks or highlights.</div>';
    return;
  }

  const { bookmarks, highlights } = getDocAnnotations(state.currentDocId);
  dom.annotationsContainer.innerHTML = "";

  if (bookmarks.length === 0 && highlights.length === 0) {
    dom.annotationsContainer.innerHTML =
      '<div class="toc-empty">No bookmarks or highlights yet. Select text to highlight, or press <strong>Alt+D</strong> to bookmark.</div>';
    return;
  }

  const list = document.createElement("div");
  list.className = "annotations-list";

  for (const bm of bookmarks) {
    const row = document.createElement("div");
    row.className = "annotation-item annotation-item--bookmark";

    const mainBtn = document.createElement("button");
    mainBtn.type = "button";
    mainBtn.className = "annotation-item-main";
    const pct = Math.round(Math.min(1, Math.max(0, bm.scrollRatio)) * 100);
    mainBtn.innerHTML = `
      <span class="annotation-badge-bm" aria-hidden="true">★</span>
      <span class="annotation-text-wrap">
        <span class="annotation-label"></span>
        <span class="annotation-meta">${pct}%</span>
      </span>
    `;
    (mainBtn.querySelector(".annotation-label") as HTMLElement).textContent =
      bm.label;

    mainBtn.addEventListener("click", () => {
      const maxScroll = dom.canvas.scrollHeight - dom.canvas.clientHeight;
      if (maxScroll > 0) {
        dom.canvas.scrollTo({
          top: Math.round(bm.scrollRatio * maxScroll),
          behavior: "smooth",
        });
      }
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "annotation-delete";
    delBtn.title = "Remove bookmark";
    delBtn.setAttribute("aria-label", `Remove bookmark ${bm.label}`);
    delBtn.textContent = "×";
    delBtn.addEventListener("click", () => {
      if (!state.currentDocId) return;
      removeBookmark(state.currentDocId, bm.id);
      renderAnnotationsPanel(dom, state);
    });

    row.appendChild(mainBtn);
    row.appendChild(delBtn);
    list.appendChild(row);
  }

  for (const hl of highlights) {
    const row = document.createElement("div");
    row.className = "annotation-item annotation-item--highlight";

    const mainBtn = document.createElement("button");
    mainBtn.type = "button";
    mainBtn.className = "annotation-item-main";

    const dot = document.createElement("span");
    dot.className = `annotation-color-dot annotation-color-dot--${hl.color}`;
    dot.setAttribute("aria-hidden", "true");

    const textWrap = document.createElement("span");
    textWrap.className = "annotation-text-wrap";

    const quote = document.createElement("span");
    quote.className = "annotation-label";
    quote.textContent =
      hl.text.length > 72 ? `${hl.text.slice(0, 72).trim()}…` : hl.text;
    textWrap.appendChild(quote);

    if (hl.note) {
      const noteEl = document.createElement("span");
      noteEl.className = "annotation-note";
      noteEl.textContent = hl.note;
      textWrap.appendChild(noteEl);
    }

    mainBtn.appendChild(dot);
    mainBtn.appendChild(textWrap);

    mainBtn.addEventListener("click", () => {
      const target = dom.documentContent.querySelector<HTMLElement>(
        `mark[data-highlight-id="${hl.id}"]`,
      );
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        target.classList.add("user-highlight--pulse");
        window.setTimeout(
          () => target.classList.remove("user-highlight--pulse"),
          1200,
        );
      }
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "annotation-delete";
    delBtn.title = "Remove highlight";
    delBtn.setAttribute("aria-label", "Remove highlight");
    delBtn.textContent = "×";
    delBtn.addEventListener("click", () => {
      if (!state.currentDocId) return;
      unwrapHighlight(dom.documentContent, hl.id);
      removeHighlight(state.currentDocId, hl.id);
      renderAnnotationsPanel(dom, state);
    });

    row.appendChild(mainBtn);
    row.appendChild(delBtn);
    list.appendChild(row);
  }

  dom.annotationsContainer.appendChild(list);
}

export function restoreAllAnnotations(dom: Dom, state: AppState) {
  if (!state.currentDocId) {
    renderAnnotationsPanel(dom, state);
    return;
  }
  const { highlights } = getDocAnnotations(state.currentDocId);
  for (const hl of highlights) {
    applyHighlightToContent(dom.documentContent, hl);
  }
  renderAnnotationsPanel(dom, state);
}

// ─── Quick Bookmark ───────────────────────────────────────────────────────────

export function addQuickBookmark(
  dom: Dom,
  state: AppState,
  customLabel?: string,
): BookmarkItem | null {
  if (!state.currentDocId || dom.documentPaper.style.display === "none") {
    return null;
  }
  const maxScroll = dom.canvas.scrollHeight - dom.canvas.clientHeight;
  const scrollRatio =
    maxScroll > 0 ? Math.min(1, Math.max(0, dom.canvas.scrollTop / maxScroll)) : 0;

  let label = customLabel?.trim();
  if (!label) {
    const activeToc = document.querySelector<HTMLElement>(".toc-item.active");
    if (activeToc?.textContent?.trim()) {
      label = activeToc.textContent.trim();
    } else {
      label = `Bookmark at ${Math.round(scrollRatio * 100)}%`;
    }
  }
  if (label.length > 64) label = `${label.slice(0, 64).trim()}…`;

  const item: BookmarkItem = {
    id: generateId(),
    label,
    scrollRatio,
    createdAt: Date.now(),
  };

  addBookmark(state.currentDocId, item);
  renderAnnotationsPanel(dom, state);
  return item;
}

// ─── Floating Selection Popover ───────────────────────────────────────────────

export function hideSelectionPopover(dom: Dom) {
  if (!dom.selectionPopover) return;
  dom.selectionPopover.hidden = true;
  if (dom.popoverNoteRow) dom.popoverNoteRow.hidden = true;
  if (dom.popoverNoteInput) dom.popoverNoteInput.value = "";
  pendingRange = null;
  pendingText = "";
}

function commitHighlight(
  dom: Dom,
  state: AppState,
  color: HighlightColor,
  note?: string,
) {
  if (!state.currentDocId || !pendingRange || !pendingText) return;

  const occurrence = findOccurrenceForRange(
    dom.documentContent,
    pendingRange,
    pendingText,
  );

  const item: HighlightItem = {
    id: generateId(),
    text: pendingText,
    color,
    note: note?.trim() || undefined,
    occurrence,
    createdAt: Date.now(),
  };

  if (applyHighlightToContent(dom.documentContent, item)) {
    addHighlight(state.currentDocId, item);
    renderAnnotationsPanel(dom, state);
  }

  window.getSelection()?.removeAllRanges();
  hideSelectionPopover(dom);
}

function positionSelectionPopover(dom: Dom, range: Range) {
  if (!dom.selectionPopover) return;
  const rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return;

  dom.selectionPopover.hidden = false;
  const popRect = dom.selectionPopover.getBoundingClientRect();

  const preferBelow =
    rect.top < popRect.height + 84 ||
    (window.matchMedia?.("(pointer: coarse)").matches &&
      rect.bottom + popRect.height + 24 < window.innerHeight);

  let top = preferBelow
    ? rect.bottom + 12
    : rect.top - popRect.height - 10;

  top = Math.max(
    64,
    Math.min(window.innerHeight - popRect.height - 12, top),
  );

  const centerX = rect.left + rect.width / 2;
  const halfW = popRect.width / 2;
  const left = Math.max(
    8,
    Math.min(window.innerWidth - popRect.width - 8, centerX - halfW),
  );

  dom.selectionPopover.style.top = `${Math.round(top)}px`;
  dom.selectionPopover.style.left = `${Math.round(left)}px`;
}

export function initAnnotations(
  dom: Dom,
  state: AppState,
  onNotify: (message: string) => void,
) {
  let selectionTimer: number | null = null;

  const showForSelection = () => {
    if (!state.currentDocId || dom.documentPaper.style.display === "none") {
      hideSelectionPopover(dom);
      return;
    }

    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
      hideSelectionPopover(dom);
      return;
    }

    const range = selection.getRangeAt(0);
    if (
      !dom.documentContent.contains(range.startContainer) ||
      !dom.documentContent.contains(range.endContainer)
    ) {
      hideSelectionPopover(dom);
      return;
    }

    const text = selection.toString();
    if (text.trim().length < 2) {
      hideSelectionPopover(dom);
      return;
    }

    pendingRange = range.cloneRange();
    pendingText = text;
    if (dom.popoverNoteRow) dom.popoverNoteRow.hidden = true;
    positionSelectionPopover(dom, range);
  };

  const scheduleSelectionCheck = (delayMs = 10) => {
    if (selectionTimer !== null) clearTimeout(selectionTimer);
    selectionTimer = window.setTimeout(() => {
      selectionTimer = null;
      showForSelection();
    }, delayMs);
  };

  dom.documentContent.addEventListener("mouseup", () =>
    scheduleSelectionCheck(10),
  );
  dom.documentContent.addEventListener("touchend", () =>
    scheduleSelectionCheck(80),
  );
  document.addEventListener("selectionchange", () => {
    if (document.activeElement === dom.popoverNoteInput) return;
    scheduleSelectionCheck(150);
  });
  dom.documentContent.addEventListener("keyup", (e) => {
    if (e.shiftKey) showForSelection();
  });

  // Color highlight buttons
  dom.selectionPopover
    ?.querySelectorAll<HTMLButtonElement>("[data-hl-color]")
    .forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const color = (btn.getAttribute("data-hl-color") ||
          "yellow") as HighlightColor;
        pendingColor = color;
        commitHighlight(dom, state, color);
      });
    });

  // Note toggle
  dom.btnPopoverNote?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!dom.popoverNoteRow) return;
    dom.popoverNoteRow.hidden = !dom.popoverNoteRow.hidden;
    if (!dom.popoverNoteRow.hidden) {
      dom.popoverNoteInput?.focus();
    }
  });

  dom.btnPopoverNoteSave?.addEventListener("click", (e) => {
    e.stopPropagation();
    commitHighlight(dom, state, pendingColor, dom.popoverNoteInput?.value);
  });

  dom.popoverNoteInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitHighlight(dom, state, pendingColor, dom.popoverNoteInput.value);
    } else if (e.key === "Escape") {
      hideSelectionPopover(dom);
    }
  });

  // Bookmark from selection
  dom.btnPopoverBookmark?.addEventListener("click", (e) => {
    e.stopPropagation();
    const label = pendingText.trim().replace(/\s+/g, " ");
    const bm = addQuickBookmark(dom, state, label);
    window.getSelection()?.removeAllRanges();
    hideSelectionPopover(dom);
    if (bm) onNotify("Bookmark saved");
  });

  // Listen from selection
  dom.btnPopoverListen?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!pendingRange) return;
    const node = pendingRange.startContainer;
    const el = node instanceof HTMLElement ? node : node.parentElement;
    hideSelectionPopover(dom);
    if (el) {
      readFromElement(el, dom, state);
    }
  });

  // Sidebar quick bookmark button
  dom.btnAddBookmark?.addEventListener("click", () => {
    const bm = addQuickBookmark(dom, state);
    if (bm) onNotify("Bookmark saved");
  });

  // Hide popover when clicking/tapping elsewhere or scrolling
  document.addEventListener("pointerdown", (e) => {
    if (
      dom.selectionPopover &&
      !dom.selectionPopover.hidden &&
      !dom.selectionPopover.contains(e.target as Node) &&
      !dom.documentContent.contains(e.target as Node)
    ) {
      hideSelectionPopover(dom);
    }
  });

  dom.canvas.addEventListener("scroll", () => {
    if (dom.selectionPopover && !dom.selectionPopover.hidden) {
      hideSelectionPopover(dom);
    }
  });
}
