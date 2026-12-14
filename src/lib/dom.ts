// ─── DOM Cache ────────────────────────────────────────────────────────────────
// Called once after the HTML template has been injected into #app.
// Centralises all getElementById/querySelector calls so the rest of the app
// references typed handles rather than raw selectors scattered everywhere.

export function buildDom() {
  return {
    body: document.body,
    logoBadge: document.getElementById("logo-badge") as HTMLElement,
    canvas: document.getElementById("app-canvas") as HTMLElement,
    webAwarenessBanner: document.getElementById(
      "web-awareness-banner",
    ) as HTMLElement,
    btnOpenWebApp: document.getElementById(
      "btn-open-web-app",
    ) as HTMLAnchorElement,
    btnDismissWebNotice: document.getElementById(
      "btn-dismiss-web-notice",
    ) as HTMLButtonElement,
    extensionPromoCard: document.getElementById(
      "extension-promo-card",
    ) as HTMLElement,
    extensionPromoLinks: document.getElementById(
      "extension-promo-links",
    ) as HTMLElement,
    linkExtFirefox: document.getElementById(
      "link-ext-firefox",
    ) as HTMLAnchorElement,
    linkExtChrome: document.getElementById(
      "link-ext-chrome",
    ) as HTMLAnchorElement,
    crossPlatformSection: document.getElementById(
      "cross-platform-section",
    ) as HTMLElement,
    sidebar: document.getElementById("app-sidebar") as HTMLElement,
    documentPaper: document.getElementById("document-paper") as HTMLElement,
    documentContent: document.getElementById("document-content") as HTMLElement,
    documentTitleHeader: document.getElementById(
      "document-title-header",
    ) as HTMLElement,
    landingView: document.getElementById("landing-view") as HTMLElement,
    aboutView: document.getElementById("about-view") as HTMLElement,
    loadingView: document.getElementById("loading-view") as HTMLElement,
    loadingText: document.getElementById("loading-text") as HTMLElement,
    dropZone: document.getElementById("drop-zone") as HTMLElement,
    localFileNotice: document.getElementById(
      "local-file-notice",
    ) as HTMLElement,
    recentDocsSection: document.getElementById(
      "recent-docs-section",
    ) as HTMLElement,
    recentDocsList: document.getElementById("recent-docs-list") as HTMLElement,
    btnClearRecent: document.getElementById(
      "btn-clear-recent",
    ) as HTMLButtonElement,
    resumeToast: document.getElementById("resume-toast") as HTMLElement,
    tocContainer: document.getElementById("toc-container") as HTMLElement,
    annotationsContainer: document.getElementById(
      "annotations-container",
    ) as HTMLElement,
    btnAddBookmark: document.getElementById(
      "btn-add-bookmark",
    ) as HTMLButtonElement,
    selectionPopover: document.getElementById(
      "selection-popover",
    ) as HTMLElement,
    popoverNoteRow: document.getElementById("popover-note-row") as HTMLElement,
    popoverNoteInput: document.getElementById(
      "popover-note-input",
    ) as HTMLInputElement,
    btnPopoverNote: document.getElementById(
      "btn-popover-note",
    ) as HTMLButtonElement,
    btnPopoverNoteSave: document.getElementById(
      "btn-popover-note-save",
    ) as HTMLButtonElement,
    btnPopoverBookmark: document.getElementById(
      "btn-popover-bookmark",
    ) as HTMLButtonElement,
    btnPopoverListen: document.getElementById(
      "btn-popover-listen",
    ) as HTMLButtonElement,
    searchWidget: document.getElementById("search-widget") as HTMLElement,
    searchInput: document.getElementById("search-input") as HTMLInputElement,
    searchCount: document.getElementById("search-count") as HTMLElement,
    searchNext: document.getElementById("search-next") as HTMLButtonElement,
    searchPrev: document.getElementById("search-prev") as HTMLButtonElement,
    searchClose: document.getElementById("search-close") as HTMLButtonElement,
    sliderFontsize: document.getElementById(
      "slider-fontsize",
    ) as HTMLInputElement,
    labelFontsize: document.getElementById("label-fontsize") as HTMLElement,
    btnSidebarToggle: document.getElementById(
      "btn-sidebar-toggle",
    ) as HTMLButtonElement,
    btnSearchToggle: document.getElementById(
      "btn-search-toggle",
    ) as HTMLButtonElement,
    btnLoadSample: document.getElementById(
      "btn-load-sample",
    ) as HTMLButtonElement,
    btnHome: document.getElementById("btn-home") as HTMLButtonElement,
    btnExportHtml: document.getElementById(
      "btn-export-html",
    ) as HTMLButtonElement,
    fileInput: document.getElementById("doc-upload") as HTMLInputElement,
    statFileName: document.getElementById("stat-filename") as HTMLElement,
    statFileSize: document.getElementById("stat-filesize") as HTMLElement,
    statWords: document.getElementById("stat-words") as HTMLElement,
    statReadTime: document.getElementById("stat-readtime") as HTMLElement,
    scrollProgress: document.getElementById("scroll-progress") as HTMLElement,
    btnTtsToggle: document.getElementById("btn-tts-toggle") as HTMLButtonElement,
    btnShortcutsHelp: document.getElementById(
      "btn-shortcuts-help",
    ) as HTMLButtonElement,
    btnShortcutsClose: document.getElementById(
      "btn-shortcuts-close",
    ) as HTMLButtonElement,
    shortcutsModal: document.getElementById("shortcuts-modal") as HTMLElement,
    legalModal: document.getElementById("legal-modal") as HTMLElement,
    legalModalTitle: document.getElementById(
      "legal-modal-title",
    ) as HTMLElement,
    legalModalBody: document.getElementById("legal-modal-body") as HTMLElement,
    btnLegalClose: document.getElementById(
      "btn-legal-close",
    ) as HTMLButtonElement,
    landingFooter: document.getElementById("landing-footer") as HTMLElement,
    btnReadingRuler: document.getElementById(
      "btn-reading-ruler",
    ) as HTMLButtonElement,
    labelReadingRuler: document.getElementById(
      "label-reading-ruler",
    ) as HTMLElement,
    readingRuler: document.getElementById("reading-ruler") as HTMLElement,
    skipToContent: document.getElementById(
      "skip-to-content",
    ) as HTMLAnchorElement,
    ttsWidget: document.getElementById("tts-widget") as HTMLElement,
    ttsPlayPause: document.getElementById("tts-play-pause") as HTMLButtonElement,
    ttsPrev: document.getElementById("tts-prev") as HTMLButtonElement,
    ttsNext: document.getElementById("tts-next") as HTMLButtonElement,
    ttsStop: document.getElementById("tts-stop") as HTMLButtonElement,
    ttsClose: document.getElementById("tts-close") as HTMLButtonElement,
    ttsProgress: document.getElementById("tts-progress") as HTMLElement,
    ttsVoiceSelect: document.getElementById(
      "tts-voice-select",
    ) as HTMLSelectElement,
    ttsRateSelect: document.getElementById(
      "tts-rate-select",
    ) as HTMLSelectElement,
    sidebarVoiceSelect: document.getElementById(
      "sidebar-voice-select",
    ) as HTMLSelectElement,
    sliderTtsRate: document.getElementById(
      "slider-tts-rate",
    ) as HTMLInputElement,
    labelTtsRate: document.getElementById("label-tts-rate") as HTMLElement,
    sliderTtsPitch: document.getElementById(
      "slider-tts-pitch",
    ) as HTMLInputElement,
    labelTtsPitch: document.getElementById("label-tts-pitch") as HTMLElement,
    btnSidebarTtsPlay: document.getElementById(
      "btn-sidebar-tts-play",
    ) as HTMLButtonElement,
    labelSidebarTtsBtn: document.getElementById(
      "label-sidebar-tts-btn",
    ) as HTMLElement,
  };
}

// The dom handle is populated by main.ts after the template is rendered.
export type Dom = ReturnType<typeof buildDom>;
