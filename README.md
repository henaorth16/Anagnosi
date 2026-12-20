# Anágnosi – Document Reader

A browser extension and web app that lets you open and read **PDF, Word, Excel, PowerPoint, OpenDocument, RTF, CSV, Markdown, and plain text files** directly inside your browser — no upload, no server, no third-party service. Everything is parsed and rendered locally on your device.

- **Web App (no install):** [anagnosi.vercel.app](https://anagnosi.vercel.app)
- **Firefox Add-on:** [Anagnosi on Mozilla Add-ons](https://addons.mozilla.org/en-US/firefox/addon/anagnosi-document-reader/)
- **Chrome / Chromium Releases:** [GitHub Releases](https://github.com/henaorth16/Anagnosi/releases)

---

## Supported Formats

| Format                  | Extension | Auto-Intercept URLs | Notes                                                                                          |
| ----------------------- | --------- | ------------------- | ---------------------------------------------------------------------------------------------- |
| PDF                     | `.pdf`    | ✅                  | Text extracted and reflowed (headings, paragraphs) via [pdf.js](https://mozilla.github.io/pdf.js/); scanned pages shown as images |
| Microsoft Word          | `.docx`   | ✅                  | Full text, headings, tables, images via [Mammoth](https://github.com/mwilliamson/mammoth.js)  |
| Microsoft Excel         | `.xlsx`   | ✅                  | All worksheets rendered as scrollable tables via [SheetJS](https://sheetjs.com/)               |
| Microsoft PowerPoint    | `.pptx`   | ✅                  | Each slide rendered as a card — titles, body text, speaker notes                               |
| Rich Text Format        | `.rtf`    | ✅                  | Bold, italic, underline, paragraphs, tables, hyperlinks, Unicode                               |
| OpenDocument Text       | `.odt`    | ✅                  | Paragraphs, headings, lists, tables via JSZip XML parsing                                      |
| OpenDocument Spreadsheet| `.ods`    | ✅                  | Worksheets rendered as scrollable tables via [SheetJS](https://sheetjs.com/)                   |
| OpenDocument Presentation| `.odp`   | ✅                  | Slides rendered as cards with extracted text                                                   |
| CSV Spreadsheet         | `.csv`    | —                   | Parsed and rendered as a scrollable table via [SheetJS](https://sheetjs.com/)                  |
| Markdown                | `.md`     | —                   | Headings, lists, code blocks, links, tables via zero-dependency parser                         |
| Plain Text              | `.txt`    | —                   | Clean, readable formatting with full theme and typography support                              |

---

## Features

- **Drag & drop, file picker, or sample document** — open local files instantly or try the built-in sample
- **Auto-intercept navigation (Extension)** — clicking or navigating to a `.pdf`, `.docx`, `.xlsx`, `.pptx`, `.rtf`, `.odt`, `.ods`, or `.odp` link opens it directly in the reader instead of downloading
- **Zero upload** — all parsing runs locally in your browser; your files never leave your device
- **Lazy-loaded parsers** — each format's parser module is loaded only when needed, keeping the initial shell fast
- **Read Aloud (Text to Speech)** — cross-browser Web Speech API reader with voice selection, playback speed (`0.5x–2.0x`), pitch (`0.5–1.5`), block-by-block navigation, and "Listen" from any text selection
- **Bookmarks & local highlights** — highlight text in four colors (yellow, green, blue, pink), attach optional notes, and add section bookmarks stored locally per document
- **Recent documents & reading position memory** — reopen recent files and resume right where you left off
- **Document outline & reading stats** — clickable table of contents, file size, word count, estimated reading time, and scroll progress bar
- **Full-text search** — `Ctrl/Cmd+F` opens an in-page search bar with match counter and next/previous navigation
- **Five themes** — Light, Sepia, Dark, OLED, and High Contrast
- **Typography & accessibility aids** — Serif, Sans, Mono, and Accessible (high-legibility) font stacks; text size slider (`14–26px`); line spacing; letter spacing; page width; and a Reading Ruler focus band
- **Export parsed HTML** — download the rendered document as a standalone `.html` file

---

## Browser Support

| Browser               | Extension | Web app |
| --------------------- | --------- | ------- |
| Chrome / Edge / Brave | ✅        | ✅      |
| Firefox               | ✅        | ✅      |

Local file interception (opening `file://` paths) requires enabling **Allow access to file URLs** in Chrome/Chromium's extension settings. Firefox shows a prompt to pick the file manually when navigating to a local `file://` document.

---

## Installation

### Chrome / Edge / Brave (Quick Install from GitHub Releases)

No coding tools or terminal needed:

1. Go to the [GitHub Releases page](https://github.com/henaorth16/Anagnosi/releases/latest) and download **`anagnosi-chrome-v3.0.0.zip`** under **Assets**.
2. **Extract (unzip) the downloaded file** into a permanent folder (for example, inside `Documents/Anagnosi`):
   - **Windows:** Right-click the `.zip` file → **Extract All…** → choose a folder → **Extract**.
   - **macOS:** Double-click the `.zip` file to extract the folder.
   - **Linux:** Right-click → **Extract Here** (or run `unzip anagnosi-chrome-v3.0.0.zip -d anagnosi-chrome`).
   > Do not delete this folder after installing — Chrome loads the extension directly from it.
3. Open a new tab and go to **`chrome://extensions`** (or `edge://extensions` / `brave://extensions`).
4. Turn on **Developer mode** using the toggle in the top-right corner.
5. Click **Load unpacked** (top-left) and select the **extracted folder** (the folder that contains `manifest.json`).
6. *(Optional)* To let Anágnosi open local document files (`file://` links) on your computer, click **Details** on the Anágnosi extension card and turn on **Allow access to file URLs**.

### Chrome / Edge / Brave (Build from Source)

1. Build the Chrome extension:
   ```bash
   npm install
   npm run build:chrome
   ```
2. Open `chrome://extensions`, enable **Developer mode**.
3. Click **Load unpacked** and select the `dist/chrome` folder.

### Firefox

- **Recommended:** Install directly from [Mozilla Add-ons](https://addons.mozilla.org/en-US/firefox/addon/anagnosi-document-reader/).
- **From source (temporary add-on):**
  ```bash
  npm install
  npm run build:firefox
  ```
  Then open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**, and select any file inside `dist/firefox`.

---

## Usage

### Opening a file

- **From the extension toolbar icon** — click the Anágnosi icon in your browser toolbar to open the reader in a new tab, then drag a file onto the drop zone or click **Open File**.
- **Via URL interception** — navigate to any supported document URL (`.docx`, `.xlsx`, `.pptx`, `.rtf`, `.odt`, `.ods`, `.odp`) and the extension will redirect the tab to the reader automatically.
- **Web app (no extension)** — visit [anagnosi.vercel.app](https://anagnosi.vercel.app) and drag or pick a file.

### Sidebar

The sidebar has two tabs:

- **Document Outline** — clickable heading outline, saved **Bookmarks & Highlights**, and live **Document Stats** (file size, word count, estimated read time).
- **Reader Settings** — theme mode, font family, text size, line spacing, letter spacing, page width, Reading Ruler toggle, Read Aloud (TTS) voice/speed/pitch controls, and **Export Parsed HTML**.

### Keyboard Shortcuts

| Action                        | Shortcut               |
| ----------------------------- | ---------------------- |
| Search in document            | `Ctrl / Cmd + F`       |
| Next / Previous search match  | `Enter` / `Shift + Enter` |
| Toggle sidebar                | `Ctrl / Cmd + B`       |
| Increase / Decrease text size | `Ctrl / Cmd + + / -`   |
| Read aloud Play / Pause       | `Alt + P`              |
| Previous / Next audio block   | `Alt + ← / →`          |
| Toggle Reading Ruler          | `Alt + R`              |
| Bookmark current section      | `Alt + D`              |
| Show shortcuts guide          | `?`                    |
| Close active panel or dialog  | `Esc`                  |

---

## Development

```bash
# Install dependencies
npm install

# Start Vite dev server (web app only)
npm run dev

# Build Chrome extension  →  dist/chrome/
npm run build:chrome

# Build Firefox extension →  dist/firefox/
npm run build:firefox

# Build both extensions
npm run build

# Build web app (Vercel)  →  dist/
npm run build:web
```

### Project Structure

```
src/
├── background/
│   └── background.ts      # Service worker: intercepts supported document URLs
├── lib/
│   ├── annotations.ts     # Text selection popover, highlights, and bookmarks
│   ├── dom.ts             # DOM element cache and builder
│   ├── services.ts        # File loading, search, settings, outline, export
│   ├── state.ts           # Reactive reader state
│   ├── storage.ts         # localStorage persistence (settings, recent docs, annotations)
│   └── tts.ts             # Cross-browser Web Speech API read-aloud service
├── parsers/
│   ├── index.ts           # Dispatcher — dynamic import per format
│   ├── parseDocx.ts       # .docx  via mammoth  (lazy)
│   ├── parseXlsx.ts       # .xlsx / .ods / .csv  via SheetJS  (lazy)
│   ├── parsePptx.ts       # .pptx  via JSZip XML extraction  (lazy)
│   ├── parseRtf.ts        # .rtf   pure-JS tokeniser  (lazy)
│   ├── parseOdt.ts        # .odt   via JSZip XML parsing  (lazy)
│   ├── parseOdp.ts        # .odp   via JSZip XML parsing  (lazy)
│   └── parseMarkdown.ts   # .md / .txt  pure-JS parser  (lazy)
├── shared/
│   ├── browser.ts         # Extension / browser detection helpers
│   ├── constants.ts       # App URLs, storage keys, defaults
│   ├── fileTypes.ts       # Format registry, extension detection, MIME types
│   └── types.ts           # Shared TypeScript interfaces
├── viewer/
│   ├── viewer.html / .ts / .css
├── manifest.chrome.json   # Chrome MV3 manifest
├── manifest.firefox.json  # Firefox MV3 manifest
├── main.ts                # App entry & HTML layout template
└── style.css              # Themes, layout, and typography styles
```

### Adding a new format

1. Add the extension to `SupportedFormat`, `FORMAT_MAP`, and `SUPPORTED_EXTENSIONS` (and `INTERCEPT_EXTENSIONS` if it should auto-open URLs) in `src/shared/fileTypes.ts`.
2. Create `src/parsers/parseXxx.ts` exporting `async function parseXxx(buf: ArrayBuffer): Promise<ParseResult>`.
3. Add a `case 'xxx'` to the switch in `src/parsers/index.ts`.
4. If intercepted via navigation, update `host_permissions` in `src/manifest.chrome.json` and `src/manifest.firefox.json`.

---

## Performance notes

- Each parser module is a **separate dynamic import** (`import()`), so the initial bundle only contains the app shell and UI code. Mammoth, SheetJS, and JSZip are fetched only the first time a file of that format is opened.
- The PPTX, ODT, and ODP parsers reuse **JSZip** (already required by Mammoth) — no extra library bloat.
- The RTF, Markdown, and Plain Text parsers are **zero-dependency** pure-JS implementations.
- SheetJS `sheet_to_html` is used instead of `sheet_to_json` to keep table rendering proportional to sheet size.

---

## License

MIT
