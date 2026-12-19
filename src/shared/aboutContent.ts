/**
 * Shared About page content and routing helpers for Anágnosi.
 * Gives visitors a clear overview of the platform, supported formats,
 * privacy-first architecture, browser extensions, and GitHub repository.
 */

import { isExtensionContext } from "./browser";
import {
  CHROME_RELEASES_URL,
  FIREFOX_ADDON_URL,
  GITHUB_REPO_URL,
  WEB_APP_URL,
} from "./constants";
import {
  FORMAT_MAP,
  INTERCEPT_EXTENSIONS,
  SUPPORTED_EXTENSIONS,
} from "./fileTypes";
import { renderLegalLinksHtml } from "./legalContent";

export const GITHUB_ICON_SVG = `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>`;

const INTERCEPT_SET = new Set(INTERCEPT_EXTENSIONS);

/**
 * Returns true if the current URL points to the About page
 * (`/about`, `?page=about`, `#about`, or `#/about`).
 */
export function resolveAboutFromLocation(
  loc: Location = window.location,
): boolean {
  const params = new URLSearchParams(loc.search);
  const fromQuery = params.get("page")?.trim().toLowerCase();
  if (fromQuery === "about") return true;

  const fromHash = loc.hash.trim().toLowerCase().replace(/^#?\/?/, "");
  if (fromHash === "about") return true;

  const trimmedPath = loc.pathname.replace(/\/+$/, "");
  const lastSegment = trimmedPath.split("/").filter(Boolean).pop()?.toLowerCase();
  return lastSegment === "about";
}

/** Returns an environment-appropriate href for the About page. */
export function aboutPageHref(inExtension = isExtensionContext()): string {
  return inExtension ? "?page=about" : "/about";
}

export interface AboutRenderOptions {
  inExtension?: boolean;
  hasOpenDocument?: boolean;
  openDocumentName?: string;
}

/**
 * Renders the full About page HTML shown inside `#about-view`.
 */
export function renderAboutContent(options: AboutRenderOptions = {}): string {
  const inExtension = options.inExtension ?? isExtensionContext();
  const hasOpenDocument = Boolean(options.hasOpenDocument);

  const primaryAction = hasOpenDocument
    ? `<button type="button" class="btn btn-primary" data-about-action="back-to-doc">
        Back to Document
      </button>
      <button type="button" class="btn" data-about-action="go-home">
        Home &amp; Drop Zone
      </button>`
    : `<button type="button" class="btn btn-primary" data-about-action="go-home">
        Open a Document
      </button>
      <button type="button" class="btn" data-about-action="try-sample">
        Try Sample Document
      </button>`;

  const formatsMarkup = SUPPORTED_EXTENSIONS.map((ext) => {
    const info = FORMAT_MAP[ext];
    const autoOpenBadge = INTERCEPT_SET.has(ext)
      ? `<span class="about-format-tag" title="Auto-intercepted by the browser extension">Auto-open</span>`
      : "";
    return `
      <div class="about-format-card">
        <div class="about-format-top">
          <span class="recent-doc-badge recent-doc-badge--${ext}">.${ext}</span>
          ${autoOpenBadge}
        </div>
        <div class="about-format-name">${info.label}</div>
        <div class="about-format-desc">${info.description}</div>
      </div>
    `;
  }).join("");

  return `
    <div class="about-container">
      <section class="about-hero">
        <h1 class="about-title">About Anágnosi</h1>
        <p class="about-lead">
          Named after the Greek word <em>ἀνάγνωσις</em> (&ldquo;reading&rdquo;), Anágnosi lets you open
          and read PDF, Word, Excel, PowerPoint, OpenDocument, RTF, CSV, Markdown, and plain text files
          directly inside your browser — <strong>with zero uploads, zero servers, and complete privacy</strong>.
        </p>
        <div class="about-cta-row">
          ${primaryAction}
          <a href="${GITHUB_REPO_URL}" target="_blank" rel="noopener noreferrer" class="btn about-github-btn">
            ${GITHUB_ICON_SVG}
            <span>View on GitHub</span>
          </a>
        </div>
      </section>

      <section class="about-section" aria-labelledby="about-why-heading">
        <h2 id="about-why-heading" class="about-section-title">Why Anágnosi?</h2>
        <div class="about-pillars-grid">
          <article class="about-card">
            <h3>100% Client-Side Privacy</h3>
            <p>
              Every document is parsed locally in browser memory. Your files, tables, slides,
              bookmarks, and highlights never leave your device or touch a backend server.
            </p>
          </article>
          <article class="about-card">
            <h3>Fast &amp; Lightweight</h3>
            <p>
              Format parsers load dynamically on demand only when you open a matching file type,
              keeping the initial web experience quick and responsive.
            </p>
          </article>
          <article class="about-card">
            <h3>Web App &amp; Extensions</h3>
            <p>
              Use Anágnosi instantly on any device at
              <a href="${WEB_APP_URL}" target="_blank" rel="noopener noreferrer">anagnosi.vercel.app</a>,
              or install the Firefox or Chromium extension to open document links automatically.
            </p>
          </article>
          <article class="about-card">
            <h3>Accessible by Design</h3>
            <p>
              Switch between five reading themes, customize typography (including a high-legibility
              Accessible font), enable the Reading Ruler, or listen with Read Aloud.
            </p>
          </article>
        </div>
      </section>

      <section class="about-section" aria-labelledby="about-formats-heading">
        <div class="about-section-head">
          <h2 id="about-formats-heading" class="about-section-title">Supported Formats</h2>
          <p class="about-section-note">
            Formats tagged <strong>Auto-open</strong> can also be intercepted automatically when clicking links with the browser extension.
          </p>
        </div>
        <div class="about-formats-grid">
          ${formatsMarkup}
        </div>
      </section>

      <section class="about-section" aria-labelledby="about-features-heading">
        <h2 id="about-features-heading" class="about-section-title">Built for Focused Reading</h2>
        <div class="about-features-grid">
          <div class="about-feature-item">
            <strong>Read Aloud (Text to Speech)</strong>
            <span>Listen block-by-block with adjustable voice, speed (0.5x–2.0x), and pitch, or select any passage and click Listen.</span>
          </div>
          <div class="about-feature-item">
            <strong>Highlights, Notes &amp; Bookmarks</strong>
            <span>Highlight passages in four colors, attach short notes, and jump back to bookmarked sections — saved locally per file.</span>
          </div>
          <div class="about-feature-item">
            <strong>Outline, Stats &amp; Auto-Resume</strong>
            <span>Navigate via an auto-generated table of contents, view word count and read time, and resume right where you left off.</span>
          </div>
          <div class="about-feature-item">
            <strong>Full-Text Search &amp; HTML Export</strong>
            <span>Press Ctrl/Cmd+F to search inside any open document, or export clean parsed HTML directly to your device.</span>
          </div>
          <div class="about-feature-item">
            <strong>5 Themes &amp; Reading Ruler</strong>
            <span>Choose Light, Sepia, Dark, OLED, or High Contrast modes and toggle a focus band that follows your pointer.</span>
          </div>
          <div class="about-feature-item">
            <strong>Local Recent Library</strong>
            <span>Reopen up to 8 recent documents cached privately in browser IndexedDB without re-picking files from disk.</span>
          </div>
        </div>
      </section>

      <section class="about-section about-platform-row" aria-labelledby="about-platforms-heading">
        <div class="about-card about-card--highlight">
          <h2 id="about-platforms-heading" class="about-section-title">Use Everywhere</h2>
          <p>
            No installation is required for the Web App — drag and drop a file right in your browser.
            Want automatic link interception for <code>.pdf</code>, <code>.docx</code>, <code>.xlsx</code>, <code>.pptx</code>,
            <code>.rtf</code>, and OpenDocument URLs? Install the browser extension.
          </p>
          <div class="about-platform-links">
            <a href="${FIREFOX_ADDON_URL}" target="_blank" rel="noopener noreferrer" class="btn">
              Firefox Add-on ↗
            </a>
            <a href="${CHROME_RELEASES_URL}" target="_blank" rel="noopener noreferrer" class="btn">
              Chrome / Edge / Brave Releases ↗
            </a>
            ${
              inExtension
                ? `<a href="${WEB_APP_URL}" target="_blank" rel="noopener noreferrer" class="btn">Open Web App ↗</a>`
                : `<button type="button" class="btn" data-about-action="open-file">Open Local File</button>`
            }
          </div>
        </div>

        <div class="about-card about-opensource-card">
          <div class="about-opensource-head">
            <span class="about-github-badge" aria-hidden="true">${GITHUB_ICON_SVG}</span>
            <div>
              <h2 class="about-section-title" style="margin-bottom:0.15rem;">Open Source on GitHub</h2>
              <p class="about-opensource-license">Released under the MIT License</p>
            </div>
          </div>
          <p>
            Inspect the parsers, review the extension permissions, track releases, or contribute improvements on GitHub.
          </p>
          <a href="${GITHUB_REPO_URL}" target="_blank" rel="noopener noreferrer" class="btn btn-primary about-github-btn">
            ${GITHUB_ICON_SVG}
            <span>henaorth16/Anagnosi</span>
          </a>
        </div>
      </section>

      <footer class="about-footer">
        ${renderLegalLinksHtml(inExtension, "legal-links-row")}
      </footer>
    </div>
  `;
}
