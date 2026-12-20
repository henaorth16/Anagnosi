// ─── Services ─────────────────────────────────────────────────────────────────
// All application logic: theme/style helpers, document utilities, local-file
// notice, document loading, drag & drop, search, event bindings, and URL
// query-param loading.  Functions receive `dom` and `state` as arguments so
// this module stays pure (no top-level side-effects) and easy to follow.

import {
  fileNameFromUrl,
  isExtensionContext,
  isFileUrl,
  isFirefox,
} from "../shared/browser";
import {
  CHROME_RELEASES_URL,
  FIREFOX_ADDON_URL,
  STORAGE_KEYS,
  WEB_APP_URL,
} from "../shared/constants";
import {
  LEGAL_PAGES,
  renderLegalContent,
  renderLegalLinksHtml,
  resolveLegalPageFromLocation,
  type LegalPageId,
} from "../shared/legalContent";
import {
  aboutPageHref,
  renderAboutContent,
  resolveAboutFromLocation,
} from "../shared/aboutContent";
import {
  SUPPORTED_EXTENSIONS,
  detectFormat,
  type SupportedFormat,
} from "../shared/fileTypes";
import { parseFile } from "../parsers/index";
import type { AppState } from "./state";
import {
  searchMatches,
  currentSearchIndex,
  setSearchMatches,
  setCurrentSearchIndex,
} from "./state";
import {
  closeTTSWidget,
  nextBlock,
  prevBlock,
  resetTTS,
  restoreTTSPosition,
  togglePlayPause,
} from "./tts";
import {
  addQuickBookmark,
  hideSelectionPopover,
  initAnnotations,
  renderAnnotationsPanel,
  restoreAllAnnotations,
} from "./annotations";
import {
  clearRecentDocuments,
  computeDocId,
  deleteRecentDocument,
  formatRelativeTime,
  getActiveSessionDocId,
  getReadingPosition,
  getRecentDocument,
  listRecentDocuments,
  saveReadingPosition,
  saveRecentDocument,
  setActiveSessionDocId,
} from "./storage";
import type { Dom } from "./dom";

// ─── Theme / Style helpers ────────────────────────────────────────────────────

export function setTheme(dom: Dom, state: AppState, theme: AppState["theme"]) {
  state.theme = theme;
  localStorage.setItem("anagnosi-theme", theme);
  dom.body.className = dom.body.className
    .split(" ")
    .filter((c) => !c.startsWith("theme-"))
    .join(" ");
  dom.body.classList.add(`theme-${theme}`);
  document.querySelectorAll(".theme-option").forEach((opt) => {
    const active = opt.getAttribute("data-theme") === theme;
    opt.classList.toggle("active", active);
    opt.setAttribute("aria-pressed", active.toString());
  });
}

export function setFontFamily(
  dom: Dom,
  state: AppState,
  font: AppState["fontFamily"],
) {
  state.fontFamily = font;
  localStorage.setItem("anagnosi-font-family", font);
  dom.documentContent.className = dom.documentContent.className
    .split(" ")
    .filter((c) => !c.startsWith("font-"))
    .join(" ");
  dom.documentContent.classList.add(font);
  document.querySelectorAll("[data-font]").forEach((btn) => {
    const active = btn.getAttribute("data-font") === font;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", active.toString());
  });
}

export function setPageWidth(
  dom: Dom,
  state: AppState,
  width: AppState["pageWidth"],
) {
  state.pageWidth = width;
  localStorage.setItem("anagnosi-page-width", width);
  dom.documentPaper.className = dom.documentPaper.className
    .split(" ")
    .filter((c) => !c.startsWith("width-"))
    .join(" ");
  dom.documentPaper.classList.add(width);
  document.querySelectorAll("[data-width]").forEach((btn) => {
    const active = btn.getAttribute("data-width") === width;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", active.toString());
  });
}

export function setLineHeight(dom: Dom, state: AppState, height: number) {
  state.lineHeight = height;
  localStorage.setItem("anagnosi-line-height", height.toString());
  dom.documentContent.style.setProperty("--line-height", height.toString());
  document.querySelectorAll("[data-spacing]").forEach((btn) => {
    const val = parseFloat(btn.getAttribute("data-spacing") || "1.6");
    const active = Math.abs(val - height) < 0.05;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", active.toString());
  });
}

export function setLetterSpacing(dom: Dom, state: AppState, spacing: number) {
  state.letterSpacing = spacing;
  localStorage.setItem("anagnosi-letter-spacing", spacing.toString());
  dom.documentContent.style.setProperty("--letter-spacing", `${spacing}em`);
  document.querySelectorAll("[data-letter-spacing]").forEach((btn) => {
    const val = parseFloat(btn.getAttribute("data-letter-spacing") || "0");
    const active = Math.abs(val - spacing) < 0.005;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", active.toString());
  });
}

export function syncReadingRulerVisibility(dom: Dom, state: AppState) {
  if (!dom.readingRuler) return;
  const hasDoc = dom.documentPaper.style.display !== "none";
  dom.readingRuler.classList.toggle("active", state.readingRuler && hasDoc);
}

export function setReadingRuler(dom: Dom, state: AppState, enabled: boolean) {
  state.readingRuler = enabled;
  localStorage.setItem("anagnosi-reading-ruler", enabled.toString());
  if (dom.btnReadingRuler) {
    dom.btnReadingRuler.classList.toggle("active", enabled);
    dom.btnReadingRuler.setAttribute("aria-pressed", enabled.toString());
  }
  if (dom.labelReadingRuler) {
    dom.labelReadingRuler.textContent = enabled ? "On" : "Off";
  }
  syncReadingRulerVisibility(dom, state);
}

export function toggleReadingRuler(dom: Dom, state: AppState) {
  setReadingRuler(dom, state, !state.readingRuler);
  showResumeToast(
    dom,
    state.readingRuler ? "Reading Ruler On" : "Reading Ruler Off",
  );
}

export function setFontSize(dom: Dom, state: AppState, size: number) {
  const clamped = Math.max(14, Math.min(26, size));
  state.fontSize = clamped;
  localStorage.setItem("anagnosi-font-size", clamped.toString());
  dom.documentContent.style.setProperty("--font-size", `${clamped}px`);
  dom.sliderFontsize.value = clamped.toString();
  dom.labelFontsize.textContent = `${clamped}px`;
}

export function initSettingsUI(dom: Dom, state: AppState) {
  setTheme(dom, state, state.theme);
  setFontFamily(dom, state, state.fontFamily);
  setPageWidth(dom, state, state.pageWidth);
  setLineHeight(dom, state, state.lineHeight);
  setLetterSpacing(dom, state, state.letterSpacing);
  setFontSize(dom, state, state.fontSize);
  setReadingRuler(dom, state, state.readingRuler);
  updateTabUI(state);
}

// ─── Cross-Platform Awareness (Web <-> Extension) ─────────────────────────────

function readWebNoticeDismissed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEYS.WEB_NOTICE_DISMISSED) === "true";
  } catch {
    return false;
  }
}

function persistWebNoticeDismissed() {
  try {
    localStorage.setItem(STORAGE_KEYS.WEB_NOTICE_DISMISSED, "true");
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

/**
 * Surfaces cross-platform availability without adding extra permissions:
 * - Extension users see a one-time dismissible banner pointing to the Web app
 *   (plus a subtle permanent link in Reader Settings).
 * - Web users see the browser extension card on the landing screen and links in
 *   Reader Settings, prioritized for their current browser.
 */
export function initCrossAwareness(dom: Dom) {
  const inExtension = isExtensionContext();
  const firefox = isFirefox();

  if (dom.logoBadge) {
    dom.logoBadge.textContent = inExtension ? "Extension" : "Web";
  }

  if (inExtension) {
    if (dom.extensionPromoCard) {
      dom.extensionPromoCard.hidden = true;
    }

    if (dom.webAwarenessBanner && !readWebNoticeDismissed()) {
      dom.webAwarenessBanner.hidden = false;

      const dismiss = () => {
        persistWebNoticeDismissed();
        dom.webAwarenessBanner.hidden = true;
      };

      dom.btnDismissWebNotice?.addEventListener("click", dismiss);
      dom.btnOpenWebApp?.addEventListener("click", dismiss);
      dom.webAwarenessBanner
        .querySelector(".web-awareness-inline-link")
        ?.addEventListener("click", dismiss);
    }

    if (dom.crossPlatformSection) {
      dom.crossPlatformSection.innerHTML = `
        <span class="control-grid-label">Also on the Web</span>
        <p class="cross-platform-note">Use Anágnosi on any device without installing the extension.</p>
        <a href="${WEB_APP_URL}" target="_blank" rel="noopener noreferrer" class="btn cross-platform-link">
          Open anagnosi.vercel.app ↗
        </a>
        <div class="cross-platform-about-row">
          <a href="${aboutPageHref(true)}" data-about-page="true" class="legal-inline-link">About Anágnosi</a>
        </div>
        ${renderLegalLinksHtml(true, "cross-platform-legal-links")}
      `;
    }
    return;
  }

  if (dom.webAwarenessBanner) {
    dom.webAwarenessBanner.hidden = true;
  }

  if (dom.extensionPromoCard && dom.linkExtFirefox && dom.linkExtChrome) {
    dom.extensionPromoCard.hidden = false;
    dom.linkExtFirefox.href = FIREFOX_ADDON_URL;
    dom.linkExtChrome.href = CHROME_RELEASES_URL;

    const primaryLink = firefox ? dom.linkExtFirefox : dom.linkExtChrome;
    const secondaryLink = firefox ? dom.linkExtChrome : dom.linkExtFirefox;

    primaryLink.classList.add("btn-primary");
    secondaryLink.classList.remove("btn-primary");

    if (dom.extensionPromoLinks) {
      dom.extensionPromoLinks.appendChild(primaryLink);
      dom.extensionPromoLinks.appendChild(secondaryLink);
    }
  }

  if (dom.crossPlatformSection) {
    const firefoxLink = `<a href="${FIREFOX_ADDON_URL}" target="_blank" rel="noopener noreferrer" class="btn cross-platform-link">Firefox Add-on ↗</a>`;
    const chromeLink = `<a href="${CHROME_RELEASES_URL}" target="_blank" rel="noopener noreferrer" class="btn cross-platform-link">Chrome / Chromium (GitHub) ↗</a>`;

    dom.crossPlatformSection.innerHTML = `
      <span class="control-grid-label">Browser Extension</span>
      <p class="cross-platform-note">Auto-open document links and local files directly in your browser.</p>
      <div class="cross-platform-links">
        ${firefox ? firefoxLink + chromeLink : chromeLink + firefoxLink}
      </div>
      <div class="cross-platform-about-row">
        <a href="${aboutPageHref(false)}" data-about-page="true" class="legal-inline-link">About Anágnosi</a>
      </div>
      ${renderLegalLinksHtml(false, "cross-platform-legal-links")}
    `;
  }
}

export function updateTabUI(state: AppState) {
  const t = state.activeTab;
  const tabOutline = document.getElementById("tab-outline")!;
  const tabSettings = document.getElementById("tab-settings")!;
  const isOutline = t === "outline";
  tabOutline.classList.toggle("active", isOutline);
  tabOutline.setAttribute("aria-selected", isOutline.toString());
  tabOutline.tabIndex = isOutline ? 0 : -1;

  tabSettings.classList.toggle("active", !isOutline);
  tabSettings.setAttribute("aria-selected", (!isOutline).toString());
  tabSettings.tabIndex = !isOutline ? 0 : -1;

  (
    document.getElementById("tab-content-outline") as HTMLElement
  ).style.display = isOutline ? "flex" : "none";
  (
    document.getElementById("tab-content-settings") as HTMLElement
  ).style.display = !isOutline ? "flex" : "none";
}

// ─── Utilities ────────────────────────────────────────────────────────────────

export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function calculateStats(dom: Dom, state: AppState) {
  const text = dom.documentContent.textContent || "";
  const words = text
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);
  state.wordCount = words.length;
  state.readingTime = Math.max(1, Math.ceil(words.length / 225));
  dom.statWords.textContent = state.wordCount.toLocaleString();
  dom.statReadTime.textContent = `${state.readingTime} min`;
}

export function generateOutline(dom: Dom) {
  const headings = dom.documentContent.querySelectorAll("h1, h2, h3, h4");
  if (headings.length === 0) {
    dom.tocContainer.innerHTML = `<div class="toc-empty">No headings found in this document.</div>`;
    return;
  }
  const tocList = document.createElement("ul");
  tocList.className = "toc-list";
  headings.forEach((heading, index) => {
    const el = heading as HTMLElement;
    if (!el.id) el.id = `h-anchor-${index}`;
    const tagName = el.tagName.toLowerCase();
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.className = `toc-item toc-item-${tagName}`;
    link.textContent = el.textContent || `Section ${index + 1}`;
    link.setAttribute("data-target", el.id);
    link.addEventListener("click", (e) => {
      e.preventDefault();
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      document
        .querySelectorAll(".toc-item")
        .forEach((l) => l.classList.remove("active"));
      link.classList.add("active");
    });
    item.appendChild(link);
    tocList.appendChild(item);
  });
  dom.tocContainer.innerHTML = "";
  dom.tocContainer.appendChild(tocList);
}

let scrollSaveTimer: number | null = null;
let suppressScrollSave = false;
let resumeToastTimer: number | null = null;

function computeCurrentScroll(dom: Dom): {
  scrollTop: number;
  scrollRatio: number;
} {
  const el = dom.canvas;
  const maxScroll = el.scrollHeight - el.clientHeight;
  const scrollTop = el.scrollTop;
  const scrollRatio =
    maxScroll > 0 ? Math.min(1, Math.max(0, scrollTop / maxScroll)) : 0;
  return { scrollTop, scrollRatio };
}

export function flushScrollPosition(dom: Dom, state: AppState) {
  if (scrollSaveTimer !== null) {
    clearTimeout(scrollSaveTimer);
    scrollSaveTimer = null;
  }
  if (
    !state.currentDocId ||
    dom.documentPaper.style.display === "none" ||
    suppressScrollSave
  ) {
    return;
  }
  const { scrollTop, scrollRatio } = computeCurrentScroll(dom);
  saveReadingPosition(state.currentDocId, { scrollTop, scrollRatio });
}

function scheduleScrollPositionSave(dom: Dom, state: AppState) {
  if (!state.currentDocId || suppressScrollSave) return;
  if (scrollSaveTimer !== null) {
    clearTimeout(scrollSaveTimer);
  }
  scrollSaveTimer = window.setTimeout(() => {
    scrollSaveTimer = null;
    flushScrollPosition(dom, state);
  }, 250);
}

function showResumeToast(dom: Dom, message: string) {
  if (!dom.resumeToast) return;
  if (resumeToastTimer !== null) {
    clearTimeout(resumeToastTimer);
    resumeToastTimer = null;
  }
  dom.resumeToast.textContent = message;
  dom.resumeToast.classList.add("visible");
  resumeToastTimer = window.setTimeout(() => {
    dom.resumeToast.classList.remove("visible");
    resumeToastTimer = null;
  }, 3000);
}

export function handleScroll(dom: Dom, state: AppState) {
  const el = dom.canvas;
  const scrollHeight = el.scrollHeight - el.clientHeight;
  if (scrollHeight > 0) {
    dom.scrollProgress.style.width = `${(el.scrollTop / scrollHeight) * 100}%`;
  } else {
    dom.scrollProgress.style.width = "0%";
  }
  scheduleScrollPositionSave(dom, state);

  const headings = dom.documentContent.querySelectorAll("h1, h2, h3");
  if (headings.length === 0) return;
  let activeId = "";
  const canvasTop = dom.canvas.getBoundingClientRect().top;
  for (let i = 0; i < headings.length; i++) {
    const rect = (headings[i] as HTMLElement).getBoundingClientRect();
    if (rect.top - canvasTop <= 110) activeId = (headings[i] as HTMLElement).id;
    else break;
  }
  if (!activeId) activeId = (headings[0] as HTMLElement).id;
  document.querySelectorAll(".toc-item").forEach((item) => {
    const isTarget = item.getAttribute("data-target") === activeId;
    item.classList.toggle("active", isTarget);
    if (isTarget) item.scrollIntoView({ block: "nearest" });
  });
}

// ─── Local-file notice ────────────────────────────────────────────────────────

export function hideLocalFileNotice(dom: Dom) {
  dom.localFileNotice.style.display = "none";
  dom.localFileNotice.innerHTML = "";
  dom.dropZone.classList.remove("drop-zone--highlight");
}

type LocalFileFallbackReason = "firefox" | "chrome-denied" | "web";

export function showLocalFileFallback(
  dom: Dom,
  options: { fileName?: string; reason: LocalFileFallbackReason },
) {
  dom.loadingView.style.display = "none";
  dom.documentPaper.style.display = "none";
  dom.readingRuler?.classList.remove("active");
  dom.landingView.style.display = "flex";
  dom.btnSearchToggle.disabled = true;
  dom.btnExportHtml.disabled = true;
  if (dom.btnTtsToggle) dom.btnTtsToggle.disabled = true;
  if (dom.btnSidebarTtsPlay) dom.btnSidebarTtsPlay.disabled = true;
  dom.documentTitleHeader.textContent = "No document open";

  const label = options.fileName
    ? `<strong>${escapeHtml(options.fileName)}</strong>`
    : "your local file";

  const extFallbackLink = isFirefox()
    ? `<a href="${FIREFOX_ADDON_URL}" target="_blank" rel="noopener noreferrer">Firefox Add-on</a>`
    : `<a href="${CHROME_RELEASES_URL}" target="_blank" rel="noopener noreferrer">Chrome extension (GitHub Releases)</a>`;

  const body =
    options.reason === "firefox"
      ? `<p>Firefox cannot open local files from disk automatically. Open ${label} using the drop zone below or the <strong>Open File</strong> button.</p>`
      : options.reason === "chrome-denied"
        ? `<p>Could not read ${label} automatically. In Chrome, open <code>chrome://extensions</code>, open this extension's <strong>Details</strong>, and enable <strong>Allow access to file URLs</strong> — or use the drop zone below.</p>`
        : `<p>Local files cannot be opened from a URL on the web. Open ${label} using the drop zone below, the <strong>Open File</strong> button, or install the ${extFallbackLink} to open document links directly.</p>`;

  dom.localFileNotice.innerHTML = `${body}<button type="button" class="btn btn-primary local-file-notice-btn" data-action="pick-file">Choose file…</button>`;
  dom.localFileNotice.style.display = "block";
  dom.dropZone.classList.add("drop-zone--highlight");
}

// ─── Document loading ─────────────────────────────────────────────────────────

/** Loading-message labels per format — shown in the spinner during parse */
export const LOADING_LABELS: Record<SupportedFormat, string> = {
  docx: "Parsing Word document…",
  pdf: "Extracting PDF text…",
  xlsx: "Parsing Excel spreadsheet…",
  pptx: "Parsing PowerPoint presentation…",
  rtf: "Parsing RTF document…",
  odt: "Parsing OpenDocument text…",
  ods: "Parsing OpenDocument spreadsheet…",
  odp: "Parsing OpenDocument presentation…",
  csv: "Parsing CSV spreadsheet…",
  md: "Rendering Markdown document…",
  txt: "Loading text document…",
};

/** CSS class added to document-paper to scope format-specific styles */
function formatClass(fmt: SupportedFormat): string {
  return `doc-format-${fmt}`;
}

export async function loadDocument(
  dom: Dom,
  state: AppState,
  arrayBuffer: ArrayBuffer,
  name: string,
  size: number,
  format: SupportedFormat,
  knownDocId?: string,
) {
  flushScrollPosition(dom, state);
  hideLocalFileNotice(dom);
  resetTTS(dom, state);
  closeAboutPage(dom, state, { restoreView: false });

  dom.landingView.style.display = "none";
  dom.documentPaper.style.display = "none";
  dom.loadingView.style.display = "flex";
  dom.loadingText.textContent = LOADING_LABELS[format];
  dom.scrollProgress.style.width = "0%";

  state.fileName = name;
  state.fileSize = formatBytes(size);
  state.currentFormat = format;
  state.currentDocId = null;
  dom.statFileName.textContent = name;
  dom.statFileSize.textContent = state.fileSize;
  dom.documentTitleHeader.textContent = name;

  // Swap format class on the paper element
  dom.documentPaper.className = dom.documentPaper.className
    .split(" ")
    .filter((c) => !c.startsWith("doc-format-"))
    .join(" ");
  dom.documentPaper.classList.add(formatClass(format));

  try {
    const docId = knownDocId ?? (await computeDocId(arrayBuffer));
    const savedPos = getReadingPosition(docId);

    const { html, warnings } = await parseFile(arrayBuffer, format);

    if (warnings.length > 0) {
      console.warn(`[Anagnosi] ${format} parse warnings:`, warnings);
    }

    dom.documentContent.innerHTML = html;
    calculateStats(dom, state);
    generateOutline(dom);

    state.currentDocId = docId;
    setActiveSessionDocId(docId);
    restoreAllAnnotations(dom, state);

    dom.loadingView.style.display = "none";
    dom.documentPaper.style.display = "block";
    syncReadingRulerVisibility(dom, state);
    dom.btnSearchToggle.disabled = false;
    dom.btnExportHtml.disabled = false;
    if (dom.btnTtsToggle) dom.btnTtsToggle.disabled = false;
    if (dom.btnSidebarTtsPlay) dom.btnSidebarTtsPlay.disabled = false;
    if (dom.btnAddBookmark) dom.btnAddBookmark.disabled = false;

    closeSearch(dom);

    // Restore reading & TTS position if previously recorded
    const hasScrollRestore =
      savedPos && (savedPos.scrollRatio > 0.02 || savedPos.scrollTop > 20);
    const hasTtsRestore = savedPos && savedPos.ttsBlockIndex > 0;

    if (hasTtsRestore) {
      restoreTTSPosition(savedPos.ttsBlockIndex, dom, state);
    }

    if (hasScrollRestore) {
      suppressScrollSave = true;
      requestAnimationFrame(() => {
        const maxScroll = dom.canvas.scrollHeight - dom.canvas.clientHeight;
        if (maxScroll > 0) {
          const targetTop =
            savedPos.scrollRatio > 0
              ? Math.round(savedPos.scrollRatio * maxScroll)
              : Math.min(savedPos.scrollTop, maxScroll);
          dom.canvas.scrollTop = targetTop;
          const pct = Math.round((targetTop / maxScroll) * 100);
          dom.scrollProgress.style.width = `${pct}%`;

          const parts = [`Resumed at ${pct}%`];
          if (hasTtsRestore) {
            parts.push(`Audio block ${savedPos.ttsBlockIndex + 1}`);
          }
          showResumeToast(dom, parts.join(" · "));
        }
        suppressScrollSave = false;
      });
    } else {
      dom.canvas.scrollTop = 0;
      if (hasTtsRestore) {
        showResumeToast(
          dom,
          `Audio ready at block ${savedPos.ttsBlockIndex + 1}`,
        );
      }
    }

    // Persist file + metadata in IndexedDB in the background
    void saveRecentDocument({
      id: docId,
      name,
      size,
      format,
      buffer: arrayBuffer,
      wordCount: state.wordCount,
      readingTime: state.readingTime,
    });
  } catch (err) {
    console.error(`[Anagnosi] Failed to parse ${format}:`, err);
    alert(
      `Could not open the file. Please ensure it is a valid, uncorrupted .${format} file.`,
    );
    dom.loadingView.style.display = "none";
    dom.landingView.style.display = "flex";
    dom.btnSearchToggle.disabled = true;
    dom.btnExportHtml.disabled = true;
    if (dom.btnTtsToggle) dom.btnTtsToggle.disabled = true;
    if (dom.btnSidebarTtsPlay) dom.btnSidebarTtsPlay.disabled = true;
    dom.documentTitleHeader.textContent = "No document open";
    state.currentDocId = null;
    setActiveSessionDocId(null);
    void renderRecentDocuments(dom, state);
  }
}

export function showLanding(dom: Dom, state: AppState) {
  flushScrollPosition(dom, state);
  hideSelectionPopover(dom);
  resetTTS(dom, state);
  closeAboutPage(dom, state, { restoreView: false });
  dom.loadingView.style.display = "none";
  dom.documentPaper.style.display = "none";
  dom.readingRuler?.classList.remove("active");
  dom.landingView.style.display = "flex";
  dom.scrollProgress.style.width = "0%";
  dom.btnSearchToggle.disabled = true;
  dom.btnExportHtml.disabled = true;
  if (dom.btnTtsToggle) dom.btnTtsToggle.disabled = true;
  if (dom.btnSidebarTtsPlay) dom.btnSidebarTtsPlay.disabled = true;
  if (dom.btnAddBookmark) dom.btnAddBookmark.disabled = true;
  dom.documentTitleHeader.textContent = "No document open";
  dom.documentContent.innerHTML = "";
  dom.tocContainer.innerHTML =
    '<div class="toc-empty">No outline available. Load a document to generate the outline.</div>';
  dom.statFileName.textContent = "-";
  dom.statFileSize.textContent = "-";
  dom.statWords.textContent = "-";
  dom.statReadTime.textContent = "-";
  state.fileName = "";
  state.fileSize = "";
  state.wordCount = 0;
  state.readingTime = 0;
  state.currentFormat = null;
  state.currentDocId = null;
  setActiveSessionDocId(null);
  renderAnnotationsPanel(dom, state);
  hideLocalFileNotice(dom);
  closeSearch(dom);
  void renderRecentDocuments(dom, state);
}

// ─── Recent Documents UI ──────────────────────────────────────────────────────

export async function openRecentDocument(
  docId: string,
  dom: Dom,
  state: AppState,
) {
  const record = await getRecentDocument(docId);
  if (!record) {
    void renderRecentDocuments(dom, state);
    return;
  }
  await loadDocument(
    dom,
    state,
    record.buffer,
    record.name,
    record.size,
    record.format,
    record.id,
  );
}

export async function renderRecentDocuments(dom: Dom, state: AppState) {
  if (!dom.recentDocsSection || !dom.recentDocsList) return;

  const docs = await listRecentDocuments();
  dom.recentDocsList.innerHTML = "";

  if (docs.length === 0) {
    dom.recentDocsSection.style.display = "none";
    return;
  }

  dom.recentDocsSection.style.display = "block";

  for (const doc of docs) {
    const card = document.createElement("div");
    card.className = "recent-doc-card";
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `Open ${doc.name}`);

    const badge = document.createElement("span");
    badge.className = `recent-doc-badge recent-doc-badge--${doc.format}`;
    badge.textContent = doc.format.toUpperCase();

    const info = document.createElement("div");
    info.className = "recent-doc-info";

    const title = document.createElement("div");
    title.className = "recent-doc-name";
    title.textContent = doc.name;
    title.title = doc.name;

    const meta = document.createElement("div");
    meta.className = "recent-doc-meta";
    const metaParts = [formatBytes(doc.size)];
    if (doc.wordCount > 0) {
      metaParts.push(`${doc.wordCount.toLocaleString()} words`);
    }
    const relTime = formatRelativeTime(doc.lastOpened);
    if (relTime) metaParts.push(relTime);
    meta.textContent = metaParts.join(" · ");

    info.appendChild(title);
    info.appendChild(meta);

    const pct = Math.round(Math.min(1, Math.max(0, doc.scrollRatio)) * 100);
    const hasTts = doc.ttsBlockIndex > 0 && doc.ttsTotalBlocks > 0;
    if (pct >= 2 || hasTts) {
      const progressRow = document.createElement("div");
      progressRow.className = "recent-doc-progress-row";

      if (pct >= 2) {
        const bar = document.createElement("div");
        bar.className = "recent-doc-progress-bar";
        const fill = document.createElement("div");
        fill.className = "recent-doc-progress-fill";
        fill.style.width = `${pct}%`;
        bar.appendChild(fill);
        progressRow.appendChild(bar);
      }

      const progressText = document.createElement("span");
      progressText.className = "recent-doc-progress-text";
      const textParts: string[] = [];
      if (pct >= 98) textParts.push("Finished");
      else if (pct >= 2) textParts.push(`${pct}% read`);
      if (hasTts) {
        textParts.push(`Audio ${doc.ttsBlockIndex + 1}/${doc.ttsTotalBlocks}`);
      }
      progressText.textContent = textParts.join(" · ");
      progressRow.appendChild(progressText);

      info.appendChild(progressRow);
    }

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "recent-doc-delete";
    delBtn.title = "Remove from recent";
    delBtn.setAttribute("aria-label", `Remove ${doc.name} from recent`);
    delBtn.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
    delBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      await deleteRecentDocument(doc.id);
      await renderRecentDocuments(dom, state);
    });

    card.appendChild(badge);
    card.appendChild(info);
    card.appendChild(delBtn);

    card.addEventListener("click", () => {
      void openRecentDocument(doc.id, dom, state);
    });
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        void openRecentDocument(doc.id, dom, state);
      }
    });

    dom.recentDocsList.appendChild(card);
  }
}

export async function initSessionOrLanding(dom: Dom, state: AppState) {
  const activeDocId = getActiveSessionDocId();
  if (activeDocId) {
    const record = await getRecentDocument(activeDocId);
    if (record) {
      await loadDocument(
        dom,
        state,
        record.buffer,
        record.name,
        record.size,
        record.format,
        record.id,
      );
      return;
    }
    setActiveSessionDocId(null);
  }
  showLanding(dom, state);
}

export async function loadSampleDoc(dom: Dom, state: AppState) {
  dom.landingView.style.display = "none";
  dom.loadingView.style.display = "flex";
  dom.loadingText.textContent = LOADING_LABELS.docx;
  try {
    const response = await fetch("/sample.docx");
    if (!response.ok) throw new Error(`Server returned ${response.status}`);
    const buffer = await response.arrayBuffer();
    await loadDocument(
      dom,
      state,
      buffer,
      "sample.docx",
      buffer.byteLength,
      "docx",
    );
  } catch (err) {
    console.error("Failed to fetch sample.docx:", err);
    dom.loadingView.style.display = "none";
    dom.landingView.style.display = "flex";
  }
}

// ─── Drag & Drop ──────────────────────────────────────────────────────────────

export function initDragAndDrop(dom: Dom, state: AppState) {
  ["dragenter", "dragover"].forEach((ev) => {
    dom.dropZone.addEventListener(ev, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dom.dropZone.classList.add("dragover");
    });
  });
  ["dragleave", "drop"].forEach((ev) => {
    dom.dropZone.addEventListener(ev, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dom.dropZone.classList.remove("dragover");
    });
  });

  dom.dropZone.addEventListener("drop", async (e) => {
    const file = e.dataTransfer?.files[0];
    if (!file) return;
    const format = detectFormat(file.name);
    if (!format) {
      const supported = SUPPORTED_EXTENSIONS.map((e) => `.${e}`).join(", ");
      alert(`Unsupported file type. Supported formats: ${supported}.`);
      return;
    }
    const buffer = await file.arrayBuffer();
    await loadDocument(dom, state, buffer, file.name, file.size, format);
  });

  dom.dropZone.addEventListener("click", () => dom.fileInput.click());
  dom.dropZone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      dom.fileInput.click();
    }
  });
}

// ─── Search ───────────────────────────────────────────────────────────────────

export function highlightSearch(container: HTMLElement, term: string): number {
  removeHighlights(container);
  if (!term.trim()) return 0;
  let count = 0;
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(${escaped})`, "gi");

  function walk(node: Node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.nodeValue || "";
      if (!regex.test(text)) return;
      const parent = node.parentNode;
      if (
        !parent ||
        parent.nodeName === "SCRIPT" ||
        parent.nodeName === "STYLE"
      )
        return;
      const fragment = document.createDocumentFragment();
      text.split(regex).forEach((part) => {
        if (regex.test(part)) {
          const span = document.createElement("span");
          span.className = "match-highlight";
          span.textContent = part;
          fragment.appendChild(span);
          count++;
        } else if (part) {
          fragment.appendChild(document.createTextNode(part));
        }
      });
      parent.replaceChild(fragment, node);
    } else {
      Array.from(node.childNodes).forEach(walk);
    }
  }
  walk(container);
  return count;
}

export function removeHighlights(container: HTMLElement) {
  container.querySelectorAll(".match-highlight").forEach((hl) => {
    const parent = hl.parentNode;
    if (parent) {
      parent.replaceChild(document.createTextNode(hl.textContent || ""), hl);
      parent.normalize();
    }
  });
}

export function triggerSearch(dom: Dom) {
  const count = highlightSearch(dom.documentContent, dom.searchInput.value);
  if (count > 0) {
    setCurrentSearchIndex(0);
    setSearchMatches(
      Array.from(
        dom.documentContent.querySelectorAll(".match-highlight"),
      ) as HTMLElement[],
    );
    searchMatches[0].classList.add("active");
    searchMatches[0].scrollIntoView({ behavior: "smooth", block: "center" });
    dom.searchCount.textContent = `1 of ${count}`;
  } else {
    setCurrentSearchIndex(-1);
    setSearchMatches([]);
    dom.searchCount.textContent = "0 of 0";
  }
}

export function navigateSearch(dom: Dom, direction: "next" | "prev") {
  if (!searchMatches.length) return;
  searchMatches[currentSearchIndex].classList.remove("active");
  const next =
    direction === "next"
      ? (currentSearchIndex + 1) % searchMatches.length
      : (currentSearchIndex - 1 + searchMatches.length) % searchMatches.length;
  setCurrentSearchIndex(next);
  const active = searchMatches[next];
  active.classList.add("active");
  active.scrollIntoView({ behavior: "smooth", block: "center" });
  dom.searchCount.textContent = `${next + 1} of ${searchMatches.length}`;
}

export function toggleSearchWidget(dom: Dom) {
  if (dom.btnSearchToggle.disabled) return;
  const isActive = dom.searchWidget.classList.toggle("active");
  dom.btnSearchToggle.setAttribute("aria-expanded", isActive.toString());
  if (isActive) {
    dom.searchInput.focus();
    if (dom.searchInput.value) triggerSearch(dom);
  } else {
    closeSearch(dom);
  }
}

export function closeSearch(dom: Dom) {
  dom.searchWidget.classList.remove("active");
  dom.btnSearchToggle.setAttribute("aria-expanded", "false");
  dom.searchInput.value = "";
  removeHighlights(dom.documentContent);
  setSearchMatches([]);
  setCurrentSearchIndex(-1);
  dom.searchCount.textContent = "0 of 0";
}

// ─── Sidebar, Shortcuts Modal & Reading Ruler ─────────────────────────────────

let lastFocusedBeforeModal: HTMLElement | null = null;
let titleBeforeLegalModal: string | null = null;
let legalModalOpenedFromRoute = false;
let titleBeforeAboutPage: string | null = null;

export function isAboutPageOpen(dom: Dom): boolean {
  return Boolean(dom.aboutView && !dom.aboutView.hidden);
}

export function openAboutPage(
  dom: Dom,
  state: AppState,
  options: { updateHistory?: boolean } = {},
) {
  if (!dom.aboutView) return;
  if (isShortcutsModalOpen(dom)) closeShortcutsModal(dom);
  if (isLegalModalOpen(dom)) closeLegalModal(dom);

  hideSelectionPopover(dom);
  dom.readingRuler?.classList.remove("active");
  dom.landingView.style.display = "none";
  dom.loadingView.style.display = "none";
  dom.documentPaper.style.display = "none";

  const hasOpenDoc = Boolean(
    state.currentDocId && dom.documentContent.innerHTML.trim().length > 0,
  );
  dom.aboutView.innerHTML = renderAboutContent({
    inExtension: isExtensionContext(),
    hasOpenDocument: hasOpenDoc,
    openDocumentName: state.fileName,
  });
  dom.aboutView.hidden = false;
  dom.canvas.scrollTop = 0;

  if (titleBeforeAboutPage === null) {
    titleBeforeAboutPage = document.title;
  }
  document.title = "About – Anágnosi";

  if (options.updateHistory !== false && !isExtensionContext()) {
    if (!resolveAboutFromLocation()) {
      window.history.pushState({ page: "about" }, "", "/about");
    }
  }
}

export function closeAboutPage(
  dom: Dom,
  state: AppState,
  options: { restoreView?: boolean; updateHistory?: boolean } = {},
) {
  if (!dom.aboutView) return;
  const wasOpen = isAboutPageOpen(dom);
  dom.aboutView.hidden = true;

  if (titleBeforeAboutPage !== null) {
    document.title = titleBeforeAboutPage;
    titleBeforeAboutPage = null;
  }

  if (
    options.updateHistory !== false &&
    !isExtensionContext() &&
    resolveAboutFromLocation()
  ) {
    window.history.replaceState(null, "", "/");
  }

  if (wasOpen && options.restoreView !== false) {
    const hasOpenDoc = Boolean(
      state.currentDocId && dom.documentContent.innerHTML.trim().length > 0,
    );
    if (hasOpenDoc) {
      dom.documentPaper.style.display = "block";
      syncReadingRulerVisibility(dom, state);
    } else {
      dom.landingView.style.display = "flex";
      void renderRecentDocuments(dom, state);
    }
    dom.canvas.scrollTop = 0;
  }
}

export function toggleSidebar(dom: Dom, state: AppState) {
  state.sidebarOpen = !state.sidebarOpen;
  localStorage.setItem("anagnosi-sidebar-open", state.sidebarOpen.toString());
  dom.sidebar.classList.toggle("collapsed", !state.sidebarOpen);
  dom.btnSidebarToggle.setAttribute(
    "aria-expanded",
    state.sidebarOpen.toString(),
  );
}

export function isShortcutsModalOpen(dom: Dom): boolean {
  return Boolean(dom.shortcutsModal && !dom.shortcutsModal.hidden);
}

export function openShortcutsModal(dom: Dom) {
  if (isLegalModalOpen(dom)) closeLegalModal(dom);
  if (!dom.shortcutsModal || isShortcutsModalOpen(dom)) return;
  lastFocusedBeforeModal = document.activeElement as HTMLElement | null;
  dom.shortcutsModal.hidden = false;
  dom.btnShortcutsClose?.focus();
}

export function closeShortcutsModal(dom: Dom) {
  if (!dom.shortcutsModal || !isShortcutsModalOpen(dom)) return;
  dom.shortcutsModal.hidden = true;
  if (lastFocusedBeforeModal && document.contains(lastFocusedBeforeModal)) {
    lastFocusedBeforeModal.focus();
  }
  lastFocusedBeforeModal = null;
}

export function isLegalModalOpen(dom: Dom): boolean {
  return Boolean(dom.legalModal && !dom.legalModal.hidden);
}

function renderLegalModalPage(dom: Dom, page: LegalPageId) {
  const meta = LEGAL_PAGES[page];
  if (dom.legalModalTitle) {
    dom.legalModalTitle.textContent = meta.title;
  }
  if (dom.legalModalBody) {
    dom.legalModalBody.innerHTML = renderLegalContent(
      page,
      isExtensionContext(),
    );
    dom.legalModalBody.scrollTop = 0;
  }
  dom.legalModal
    ?.querySelectorAll<HTMLButtonElement>("[data-legal-tab]")
    .forEach((tab) => {
      const active = tab.getAttribute("data-legal-tab") === page;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", active.toString());
    });
  document.title = `${meta.title} – Anágnosi`;
}

export function openLegalModal(
  dom: Dom,
  page: LegalPageId,
  options: { fromRoute?: boolean } = {},
) {
  if (!dom.legalModal) return;
  if (isShortcutsModalOpen(dom)) closeShortcutsModal(dom);

  const wasOpen = isLegalModalOpen(dom);
  if (!wasOpen) {
    lastFocusedBeforeModal = document.activeElement as HTMLElement | null;
    titleBeforeLegalModal = document.title;
    legalModalOpenedFromRoute = Boolean(options.fromRoute);
    dom.legalModal.hidden = false;
  }

  renderLegalModalPage(dom, page);
  if (!wasOpen) {
    dom.btnLegalClose?.focus();
  }
}

export function closeLegalModal(dom: Dom) {
  if (!dom.legalModal || !isLegalModalOpen(dom)) return;
  dom.legalModal.hidden = true;

  if (titleBeforeLegalModal !== null) {
    document.title = titleBeforeLegalModal;
    titleBeforeLegalModal = null;
  }

  if (legalModalOpenedFromRoute) {
    legalModalOpenedFromRoute = false;
    if (resolveLegalPageFromLocation()) {
      const cleanUrl = isExtensionContext() ? window.location.pathname : "/";
      window.history.replaceState(null, "", cleanUrl);
    }
  }

  if (lastFocusedBeforeModal && document.contains(lastFocusedBeforeModal)) {
    lastFocusedBeforeModal.focus();
  }
  lastFocusedBeforeModal = null;
}

// ─── Event bindings ───────────────────────────────────────────────────────────

export function bindEvents(dom: Dom, state: AppState) {
  dom.localFileNotice.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).closest("[data-action='pick-file']"))
      dom.fileInput.click();
  });

  dom.fileInput.addEventListener("change", async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const format = detectFormat(file.name);
    if (!format) {
      const supported = SUPPORTED_EXTENSIONS.map((e) => `.${e}`).join(", ");
      alert(`Unsupported file type. Supported formats: ${supported}.`);
      return;
    }
    const buffer = await file.arrayBuffer();
    await loadDocument(dom, state, buffer, file.name, file.size, format);
    dom.fileInput.value = "";
  });

  initDragAndDrop(dom, state);
  dom.btnLoadSample.addEventListener("click", () => loadSampleDoc(dom, state));
  dom.btnHome.addEventListener("click", () => showLanding(dom, state));

  dom.btnSidebarToggle.addEventListener("click", () =>
    toggleSidebar(dom, state),
  );

  const tabOutline = document.getElementById("tab-outline")!;
  const tabSettings = document.getElementById("tab-settings")!;

  tabOutline.addEventListener("click", () => {
    state.activeTab = "outline";
    updateTabUI(state);
  });
  tabSettings.addEventListener("click", () => {
    state.activeTab = "settings";
    updateTabUI(state);
  });

  [tabOutline, tabSettings].forEach((tab) => {
    tab.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        state.activeTab =
          state.activeTab === "outline" ? "settings" : "outline";
        updateTabUI(state);
        (state.activeTab === "outline" ? tabOutline : tabSettings).focus();
      }
    });
  });

  document.querySelectorAll(".theme-option").forEach((opt) =>
    opt.addEventListener("click", () => {
      const t = opt.getAttribute("data-theme") as AppState["theme"];
      if (t) setTheme(dom, state, t);
    }),
  );
  document.querySelectorAll("[data-font]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const f = btn.getAttribute("data-font") as AppState["fontFamily"];
      if (f) setFontFamily(dom, state, f);
    }),
  );
  document.querySelectorAll("[data-width]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const w = btn.getAttribute("data-width") as AppState["pageWidth"];
      if (w) setPageWidth(dom, state, w);
    }),
  );
  document
    .querySelectorAll("[data-spacing]")
    .forEach((btn) =>
      btn.addEventListener("click", () =>
        setLineHeight(
          dom,
          state,
          parseFloat(btn.getAttribute("data-spacing") || "1.6"),
        ),
      ),
    );
  document
    .querySelectorAll("[data-letter-spacing]")
    .forEach((btn) =>
      btn.addEventListener("click", () =>
        setLetterSpacing(
          dom,
          state,
          parseFloat(btn.getAttribute("data-letter-spacing") || "0"),
        ),
      ),
    );
  dom.sliderFontsize.addEventListener("input", () =>
    setFontSize(dom, state, parseInt(dom.sliderFontsize.value)),
  );

  if (dom.btnReadingRuler) {
    dom.btnReadingRuler.addEventListener("click", () =>
      setReadingRuler(dom, state, !state.readingRuler),
    );
  }

  const updateRulerFromPointer = (e: PointerEvent) => {
    if (!state.readingRuler || !dom.readingRuler) return;
    const rect = dom.canvas.getBoundingClientRect();
    const y = Math.max(rect.top + 24, Math.min(rect.bottom - 24, e.clientY));
    dom.readingRuler.style.setProperty("--ruler-y", `${y}px`);
  };
  dom.canvas.addEventListener("pointermove", updateRulerFromPointer);
  dom.canvas.addEventListener("pointerdown", updateRulerFromPointer);

  if (dom.skipToContent) {
    dom.skipToContent.addEventListener("click", (e) => {
      e.preventDefault();
      const target =
        dom.documentPaper.style.display !== "none"
          ? dom.canvas
          : dom.dropZone;
      target.focus();
    });
  }

  if (dom.btnShortcutsHelp) {
    dom.btnShortcutsHelp.addEventListener("click", () =>
      openShortcutsModal(dom),
    );
  }
  if (dom.btnShortcutsClose) {
    dom.btnShortcutsClose.addEventListener("click", () =>
      closeShortcutsModal(dom),
    );
  }
  if (dom.shortcutsModal) {
    dom.shortcutsModal.addEventListener("click", (e) => {
      if (e.target === dom.shortcutsModal) {
        closeShortcutsModal(dom);
      }
    });
  }

  if (dom.btnLegalClose) {
    dom.btnLegalClose.addEventListener("click", () => closeLegalModal(dom));
  }
  if (dom.legalModal) {
    dom.legalModal.addEventListener("click", (e) => {
      if (e.target === dom.legalModal) {
        closeLegalModal(dom);
        return;
      }
      const tabBtn = (e.target as HTMLElement).closest<HTMLElement>(
        "[data-legal-tab]",
      );
      const tabPage = tabBtn?.getAttribute("data-legal-tab") as
        | LegalPageId
        | undefined;
      if (tabPage) {
        openLegalModal(dom, tabPage);
      }
    });
  }

  document.addEventListener("click", (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    const target = e.target as HTMLElement;

    const aboutTrigger = target.closest<HTMLElement>("[data-about-page]");
    if (aboutTrigger) {
      e.preventDefault();
      if (isAboutPageOpen(dom)) {
        closeAboutPage(dom, state);
      } else {
        openAboutPage(dom, state);
      }
      return;
    }

    const aboutActionBtn = target.closest<HTMLElement>("[data-about-action]");
    if (aboutActionBtn) {
      const action = aboutActionBtn.getAttribute("data-about-action");
      if (action === "back-to-doc") {
        closeAboutPage(dom, state);
      } else if (action === "go-home") {
        showLanding(dom, state);
      } else if (action === "try-sample") {
        closeAboutPage(dom, state, { restoreView: false });
        void loadSampleDoc(dom, state);
      } else if (action === "open-file") {
        dom.fileInput.click();
      }
      return;
    }

    const trigger = target.closest<HTMLElement>("[data-legal-page]");
    const page = trigger?.getAttribute("data-legal-page") as
      | LegalPageId
      | undefined;
    if (!page) return;
    e.preventDefault();
    openLegalModal(dom, page);
  });

  window.addEventListener("popstate", () => {
    if (resolveAboutFromLocation()) {
      openAboutPage(dom, state, { updateHistory: false });
    } else if (isAboutPageOpen(dom)) {
      closeAboutPage(dom, state, { updateHistory: false });
    }
  });

  window.addEventListener("hashchange", () => {
    if (resolveAboutFromLocation()) {
      openAboutPage(dom, state, { updateHistory: false });
    }
    const page = resolveLegalPageFromLocation();
    if (page) openLegalModal(dom, page, { fromRoute: true });
  });

  dom.btnSearchToggle.addEventListener("click", () => toggleSearchWidget(dom));
  dom.searchInput.addEventListener("input", () => triggerSearch(dom));
  dom.searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      navigateSearch(dom, e.shiftKey ? "prev" : "next");
    } else if (e.key === "Escape") closeSearch(dom);
  });
  dom.searchNext.addEventListener("click", () => navigateSearch(dom, "next"));
  dom.searchPrev.addEventListener("click", () => navigateSearch(dom, "prev"));
  dom.searchClose.addEventListener("click", () => closeSearch(dom));

  window.addEventListener("keydown", (e) => {
    const activeEl = document.activeElement as HTMLElement | null;
    const inEditable =
      activeEl?.tagName === "INPUT" ||
      activeEl?.tagName === "TEXTAREA" ||
      activeEl?.tagName === "SELECT" ||
      Boolean(activeEl?.isContentEditable);

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
      e.preventDefault();
      toggleSearchWidget(dom);
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
      e.preventDefault();
      toggleSidebar(dom, state);
      return;
    }

    if ((e.ctrlKey || e.metaKey) && (e.key === "=" || e.key === "+")) {
      e.preventDefault();
      setFontSize(dom, state, state.fontSize + 1);
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key === "-") {
      e.preventDefault();
      setFontSize(dom, state, state.fontSize - 1);
      return;
    }

    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const k = e.key.toLowerCase();
      if (k === "p" && !dom.btnTtsToggle.disabled) {
        e.preventDefault();
        togglePlayPause(dom, state);
        return;
      }
      if (e.key === "ArrowRight" && !dom.btnTtsToggle.disabled) {
        e.preventDefault();
        nextBlock(dom, state);
        return;
      }
      if (e.key === "ArrowLeft" && !dom.btnTtsToggle.disabled) {
        e.preventDefault();
        prevBlock(dom, state);
        return;
      }
      if (k === "r") {
        e.preventDefault();
        toggleReadingRuler(dom, state);
        return;
      }
      if (k === "d" && state.currentDocId) {
        e.preventDefault();
        const bm = addQuickBookmark(dom, state);
        if (bm) showResumeToast(dom, "Bookmark saved");
        return;
      }
    }

    if (e.key === "?" && !inEditable && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (isShortcutsModalOpen(dom)) closeShortcutsModal(dom);
      else openShortcutsModal(dom);
      return;
    }

    if (e.key === "Escape") {
      if (dom.selectionPopover && !dom.selectionPopover.hidden) {
        hideSelectionPopover(dom);
      } else if (isLegalModalOpen(dom)) {
        closeLegalModal(dom);
      } else if (isShortcutsModalOpen(dom)) {
        closeShortcutsModal(dom);
      } else if (dom.searchWidget.classList.contains("active")) {
        closeSearch(dom);
      } else if (dom.ttsWidget.classList.contains("active")) {
        closeTTSWidget(dom, state);
      }
    }
  });

  initAnnotations(dom, state, (msg) => showResumeToast(dom, msg));

  dom.canvas.addEventListener("scroll", () => handleScroll(dom, state));

  window.addEventListener("beforeunload", () =>
    flushScrollPosition(dom, state),
  );
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      flushScrollPosition(dom, state);
    }
  });

  if (dom.btnClearRecent) {
    dom.btnClearRecent.addEventListener("click", async () => {
      await clearRecentDocuments();
      await renderRecentDocuments(dom, state);
    });
  }

  dom.btnExportHtml.addEventListener("click", () => {
    if (dom.btnExportHtml.disabled) return;
    const clean = dom.documentContent.cloneNode(true) as HTMLElement;
    removeHighlights(clean);
    const blob = new Blob([clean.innerHTML], {
      type: "text/html;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), {
      href: url,
      download: `${state.fileName.replace(/\.\w+$/, "")}_parsed.html`,
    });
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });
}

// ─── URL query-param loading ──────────────────────────────────────────────────

export async function loadFromQueryParam(dom: Dom, state: AppState) {
  const params = new URLSearchParams(window.location.search);

  // Firefox redirect: ?local=1&name=<file>&fmt=<format>
  if (params.get("local") === "1") {
    showLocalFileFallback(dom, {
      fileName: params.get("name")
        ? decodeURIComponent(params.get("name")!)
        : undefined,
      reason: "firefox",
    });
    void renderRecentDocuments(dom, state);
    return;
  }

  const fileUrl = params.get("file");
  if (!fileUrl) return;

  const decodedUrl = decodeURIComponent(fileUrl);
  const fileName = fileNameFromUrl(decodedUrl);
  const format: SupportedFormat =
    (params.get("fmt") as SupportedFormat | null) ??
    detectFormat(fileName) ??
    "docx";

  if (isFileUrl(decodedUrl)) {
    if (!isExtensionContext()) {
      showLocalFileFallback(dom, { fileName, reason: "web" });
      void renderRecentDocuments(dom, state);
      return;
    }
    if (isFirefox()) {
      showLocalFileFallback(dom, { fileName, reason: "firefox" });
      void renderRecentDocuments(dom, state);
      return;
    }
  }

  dom.landingView.style.display = "none";
  dom.documentPaper.style.display = "none";
  dom.loadingView.style.display = "flex";
  dom.loadingText.textContent = LOADING_LABELS[format];
  dom.statFileName.textContent = fileName;
  dom.documentTitleHeader.textContent = fileName;

  try {
    const response = await fetch(decodedUrl);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const buffer = await response.arrayBuffer();
    await loadDocument(dom, state, buffer, fileName, buffer.byteLength, format);
  } catch (err) {
    console.error("[Anagnosi] Failed to fetch from URL:", err);
    if (isFileUrl(decodedUrl)) {
      showLocalFileFallback(dom, {
        fileName,
        reason: isExtensionContext()
          ? isFirefox()
            ? "firefox"
            : "chrome-denied"
          : "web",
      });
      void renderRecentDocuments(dom, state);
    } else {
      alert("Could not load the document from the URL: " + decodedUrl);
      dom.loadingView.style.display = "none";
      dom.landingView.style.display = "flex";
      dom.btnSearchToggle.disabled = true;
      dom.btnExportHtml.disabled = true;
      dom.documentTitleHeader.textContent = "No document open";
      void renderRecentDocuments(dom, state);
    }
  }
}
