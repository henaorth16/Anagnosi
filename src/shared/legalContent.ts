/**
 * Shared Privacy Policy, Terms of Service, and Security & Data Handling content
 * used by both the Web app and the Browser Extension so policy disclosures
 * never drift out of sync and remain readable offline.
 */

import { isExtensionContext } from "./browser";
import {
  CHROME_RELEASES_URL,
  FIREFOX_ADDON_URL,
  GITHUB_REPO_URL,
  WEB_APP_URL,
} from "./constants";

export type LegalPageId = "privacy" | "terms" | "security";

export interface LegalPageMeta {
  id: LegalPageId;
  label: string;
  title: string;
  subtitle: string;
}

export const LEGAL_UPDATED_DATE = "December 2026";

export const LEGAL_PAGES: Record<LegalPageId, LegalPageMeta> = {
  privacy: {
    id: "privacy",
    label: "Privacy",
    title: "Privacy Policy",
    subtitle: "How Anágnosi handles documents, settings, and runtime requests.",
  },
  terms: {
    id: "terms",
    label: "Terms",
    title: "Terms of Use",
    subtitle: "License, responsibilities, and acceptable use for Web and Extension.",
  },
  security: {
    id: "security",
    label: "Security",
    title: "Security & Data Handling",
    subtitle: "Local-only parsing architecture, permissions, and shared-device hygiene.",
  },
};

const VALID_PAGES = new Set<LegalPageId>(["privacy", "terms", "security"]);

function normalizePageId(raw: string | null | undefined): LegalPageId | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase().replace(/^#?\/?/, "");
  return VALID_PAGES.has(cleaned as LegalPageId)
    ? (cleaned as LegalPageId)
    : null;
}

/**
 * Resolves a legal page from pathname (`/privacy`, `/terms`, `/security`),
 * query parameter (`?page=privacy`), or hash (`#privacy` / `#/privacy`).
 */
export function resolveLegalPageFromLocation(
  loc: Location = window.location,
): LegalPageId | null {
  const params = new URLSearchParams(loc.search);
  const fromQuery = normalizePageId(params.get("page"));
  if (fromQuery) return fromQuery;

  const fromHash = normalizePageId(loc.hash);
  if (fromHash) return fromHash;

  const trimmedPath = loc.pathname.replace(/\/+$/, "");
  const lastSegment = trimmedPath.split("/").filter(Boolean).pop();
  return normalizePageId(lastSegment);
}

/** Returns an environment-appropriate href for a legal page. */
export function legalPageHref(
  page: LegalPageId,
  inExtension = isExtensionContext(),
): string {
  return inExtension ? `?page=${page}` : `/${page}`;
}

/**
 * Builds an inline navigation bar with links to all three legal pages.
 * Used in both the landing footer and the Reader Settings sidebar.
 */
export function renderLegalLinksHtml(
  inExtension = isExtensionContext(),
  className = "legal-links-row",
): string {
  const order: LegalPageId[] = ["privacy", "terms", "security"];
  const items = order
    .map((id) => {
      const meta = LEGAL_PAGES[id];
      return `<a href="${legalPageHref(id, inExtension)}" data-legal-page="${id}" class="legal-inline-link">${meta.title}</a>`;
    })
    .join(`<span class="legal-link-sep" aria-hidden="true">·</span>`);

  return `<nav class="${className}" aria-label="Privacy, Terms, and Security">${items}</nav>`;
}

function renderRuntimeComparison(inExtension: boolean): string {
  const badgeText = inExtension
    ? "You are currently using the Browser Extension (offline-capable, zero analytics)."
    : "You are currently using the Web App (anagnosi.vercel.app).";

  return `
    <div class="legal-callout">
      <strong>Active environment:</strong> ${badgeText}
    </div>
    <div class="legal-table-wrap">
      <table class="legal-table">
        <thead>
          <tr>
            <th>Capability / Data Flow</th>
            <th>Web App</th>
            <th>Browser Extension</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Document parsing &amp; rendering</td>
            <td>100% local in browser</td>
            <td>100% local in browser</td>
          </tr>
          <tr>
            <td>File uploads to Anágnosi servers</td>
            <td>None</td>
            <td>None</td>
          </tr>
          <tr>
            <td>Usage analytics</td>
            <td>Vercel Web Analytics (aggregated page views only)</td>
            <td>None (disabled in extension context)</td>
          </tr>
          <tr>
            <td>External font requests</td>
            <td>Google Fonts stylesheet</td>
            <td>Google Fonts stylesheet (falls back to system fonts offline)</td>
          </tr>
          <tr>
            <td>Recent files &amp; notes</td>
            <td>On-device (IndexedDB &amp; localStorage)</td>
            <td>On-device (IndexedDB &amp; localStorage)</td>
          </tr>
        </tbody>
      </table>
    </div>
  `;
}

/** Returns sanitized, static HTML for the requested legal/security page. */
export function renderLegalContent(
  page: LegalPageId,
  inExtension = isExtensionContext(),
): string {
  const runtimeSection = renderRuntimeComparison(inExtension);

  if (page === "privacy") {
    return `
      <p class="legal-meta">Last updated: ${LEGAL_UPDATED_DATE} · Applies to Web App &amp; Browser Extension</p>
      ${runtimeSection}

      <section class="legal-section">
        <h3>1. Zero Document Uploads</h3>
        <p>
          Anágnosi parses Word (<code>.docx</code>), Excel (<code>.xlsx</code>), PowerPoint (<code>.pptx</code>),
          OpenDocument (<code>.odt</code>, <code>.ods</code>, <code>.odp</code>), RTF, CSV, Markdown, and plain text
          files entirely inside your browser using client-side JavaScript. Your document bytes, text, tables,
          slides, and annotations are never uploaded to or stored on an Anágnosi server.
        </p>
      </section>

      <section class="legal-section">
        <h3>2. Analytics &amp; Third-Party Network Requests</h3>
        <ul>
          <li>
            <strong>Browser Extension:</strong> Collects <strong>zero</strong> personal data, telemetry, or analytics
            (matching <code>data_collection_permissions: none</code> in Firefox). Vercel Web Analytics is disabled when
            running inside an extension context.
          </li>
          <li>
            <strong>Web App (<a href="${WEB_APP_URL}" target="_blank" rel="noopener noreferrer">anagnosi.vercel.app</a>):</strong>
            Uses privacy-focused Vercel Web Analytics to count aggregated page visits without selling data or reading
            document contents, filenames, highlights, or bookmarks.
          </li>
          <li>
            <strong>Web Fonts:</strong> The app shell references Google Fonts (<code>fonts.googleapis.com</code> /
            <code>fonts.gstatic.com</code>) for typography. If blocked or offline, Anágnosi falls back to local system fonts.
          </li>
          <li>
            <strong>Read Aloud (Text to Speech):</strong> Uses your browser's Web Speech API. Depending on your OS and
            browser voice selection, some built-in voices may be synthesized by your browser or OS vendor.
          </li>
        </ul>
      </section>

      <section class="legal-section">
        <h3>3. On-Device Storage</h3>
        <p>To support fast reopening and reading continuity, Anágnosi stores data locally in your browser:</p>
        <ul>
          <li><strong>IndexedDB (<code>anagnosi-db</code>):</strong> Caches up to 8 recently opened files (up to 25 MB each).</li>
          <li><strong>localStorage (<code>anagnosi-*</code>):</strong> Stores reader preferences (theme, font, spacing, page width, Reading Ruler), reading positions, bookmarks, and text highlights.</li>
          <li><strong>sessionStorage:</strong> Remembers the active document ID for the current tab session.</li>
        </ul>
        <p>You can erase recent files anytime via <strong>Clear all</strong> on the home view, or clear browser site/extension storage.</p>
      </section>

      <section class="legal-section">
        <h3>4. Browser Extension Permissions</h3>
        <p>
          The Chrome and Firefox extensions request <code>tabs</code>, <code>webNavigation</code>, and document-specific
          <code>host_permissions</code> (<code>.docx</code>, <code>.xlsx</code>, <code>.pptx</code>, <code>.rtf</code>,
          <code>.odt</code>, <code>.ods</code>, <code>.odp</code> on <code>http(s)://</code> and <code>file://</code>).
          These permissions are used solely to detect navigation to a supported document URL and redirect that tab to the
          local reader. Anágnosi does not monitor browsing history on other pages.
        </p>
      </section>
    `;
  }

  if (page === "terms") {
    return `
      <p class="legal-meta">Last updated: ${LEGAL_UPDATED_DATE} · Applies to Web App &amp; Browser Extension</p>
      ${runtimeSection}

      <section class="legal-section">
        <h3>1. License &amp; Availability</h3>
        <p>
          Anágnosi is open-source software released under the <strong>MIT License</strong>. You may use both the
          hosted web app (<a href="${WEB_APP_URL}" target="_blank" rel="noopener noreferrer">anagnosi.vercel.app</a>)
          and the browser extensions (<a href="${FIREFOX_ADDON_URL}" target="_blank" rel="noopener noreferrer">Firefox Add-ons</a> /
          <a href="${CHROME_RELEASES_URL}" target="_blank" rel="noopener noreferrer">Chrome GitHub Releases</a>) free of charge.
        </p>
      </section>

      <section class="legal-section">
        <h3>2. Your Responsibility for Documents &amp; URLs</h3>
        <ul>
          <li>You are responsible for ensuring you have the right to open, read, and export any document you load.</li>
          <li>
            When you open or intercept a remote document URL (<code>http://</code> or <code>https://</code>), your browser
            fetches that file directly from the remote host. Anágnosi has no control over third-party servers or their
            privacy practices.
          </li>
          <li>
            Exported HTML files (<strong>Export Parsed HTML</strong>) are generated locally on your device; keep exported
            copies secure if the source document is confidential.
          </li>
        </ul>
      </section>

      <section class="legal-section">
        <h3>3. Disclaimer of Warranties</h3>
        <p>
          Anágnosi is provided <strong>"AS IS"</strong>, without warranty of any kind, express or implied. While parsers
          aim for faithful formatting, complex layouts, macros, or proprietary extensions in Office/OpenDocument files
          may render differently than in native desktop suites. Always verify critical figures in an authoritative editor.
        </p>
      </section>

      <section class="legal-section">
        <h3>4. Source Code &amp; Updates</h3>
        <p>
          The full source code and issue tracker are available on
          <a href="${GITHUB_REPO_URL}" target="_blank" rel="noopener noreferrer">GitHub</a>.
          These terms may be updated alongside new releases.
        </p>
      </section>
    `;
  }

  return `
    <p class="legal-meta">Last updated: ${LEGAL_UPDATED_DATE} · Security &amp; Data Handling Guide</p>
    ${runtimeSection}

    <section class="legal-section">
      <h3>1. Local-First Security Architecture</h3>
      <ul>
        <li><strong>No Server Ingestion:</strong> Files selected via drag-and-drop, file picker, or local <code>file://</code> URLs never traverse an Anágnosi backend.</li>
        <li><strong>Lazy-Loaded Parsers:</strong> Format parsers (Mammoth, SheetJS, JSZip, RTF, Markdown) are bundled locally and loaded only when a matching file is opened.</li>
        <li><strong>Scoped Extension Surface:</strong> The background service worker only inspects main-frame navigations whose URL matches supported document extensions and redirects them to the extension's own reader page.</li>
      </ul>
    </section>

    <section class="legal-section">
      <h3>2. Local File (<code>file://</code>) Access Controls</h3>
      <ul>
        <li><strong>Chrome / Edge / Brave:</strong> Reading local <code>file://</code> URLs via navigation interception is <strong>off by default</strong> and works only if you explicitly enable <em>Allow access to file URLs</em> in extension details.</li>
        <li><strong>Firefox:</strong> Browser security prevents extensions from fetching <code>file://</code> paths directly, so Anágnosi prompts you to select the file manually through the OS file picker.</li>
      </ul>
    </section>

    <section class="legal-section">
      <h3>3. Shared &amp; Public Computer Hygiene</h3>
      <p>
        Because Anágnosi caches up to 8 recent documents (max 25 MB each) in browser IndexedDB and saves bookmarks/highlights
        in <code>localStorage</code> for convenience, anyone with access to the same browser profile could reopen cached files.
      </p>
      <ul>
        <li>Click <strong>Clear all</strong> under <em>Recent Documents</em> on the home screen before leaving a shared device.</li>
        <li>Use a private/incognito window when opening sensitive documents on a computer you do not own.</li>
      </ul>
    </section>

    <section class="legal-section">
      <h3>4. Reporting a Security Issue</h3>
      <p>
        Found a parser bug, XSS vector, or permission concern? Please inspect the code or report an issue on
        <a href="${GITHUB_REPO_URL}" target="_blank" rel="noopener noreferrer">GitHub</a> so it can be patched for both
        the Web App and Extensions together.
      </p>
    </section>
  `;
}
