/**
 * Supported file format definitions.
 * Single source of truth for extensions, MIME types, and display labels.
 */

export type SupportedFormat =
  | "docx"
  | "pdf"
  | "xlsx"
  | "pptx"
  | "rtf"
  | "odt"
  | "ods"
  | "odp"
  | "csv"
  | "md"
  | "txt";

export interface FormatInfo {
  ext: SupportedFormat;
  label: string;
  mimeType: string;
  /** Human-readable description shown in the UI */
  description: string;
}

export const FORMAT_MAP: Record<SupportedFormat, FormatInfo> = {
  pdf: {
    ext: "pdf",
    label: "PDF Document",
    mimeType: "application/pdf",
    description: "Portable Document Format (.pdf)",
  },
  docx: {
    ext: "docx",
    label: "Word Document",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    description: "Microsoft Word (.docx)",
  },
  xlsx: {
    ext: "xlsx",
    label: "Excel Spreadsheet",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    description: "Microsoft Excel (.xlsx)",
  },
  pptx: {
    ext: "pptx",
    label: "PowerPoint Presentation",
    mimeType:
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    description: "Microsoft PowerPoint (.pptx)",
  },
  rtf: {
    ext: "rtf",
    label: "Rich Text Document",
    mimeType: "application/rtf",
    description: "Rich Text Format (.rtf)",
  },
  odt: {
    ext: "odt",
    label: "OpenDocument Text",
    mimeType: "application/vnd.oasis.opendocument.text",
    description: "OpenDocument Text (.odt)",
  },
  ods: {
    ext: "ods",
    label: "OpenDocument Spreadsheet",
    mimeType: "application/vnd.oasis.opendocument.spreadsheet",
    description: "OpenDocument Spreadsheet (.ods)",
  },
  odp: {
    ext: "odp",
    label: "OpenDocument Presentation",
    mimeType: "application/vnd.oasis.opendocument.presentation",
    description: "OpenDocument Presentation (.odp)",
  },
  csv: {
    ext: "csv",
    label: "CSV Spreadsheet",
    mimeType: "text/csv",
    description: "Comma-Separated Values (.csv)",
  },
  md: {
    ext: "md",
    label: "Markdown Document",
    mimeType: "text/markdown",
    description: "Markdown (.md)",
  },
  txt: {
    ext: "txt",
    label: "Plain Text Document",
    mimeType: "text/plain",
    description: "Plain Text (.txt)",
  },
};

export const SUPPORTED_EXTENSIONS: SupportedFormat[] = [
  "docx",
  "pdf",
  "xlsx",
  "pptx",
  "rtf",
  "odt",
  "ods",
  "odp",
  "csv",
  "md",
  "txt",
];

/** Formats intercepted automatically by browser navigation rules. */
export const INTERCEPT_EXTENSIONS: SupportedFormat[] = [
  "pdf",
  "docx",
  "xlsx",
  "pptx",
  "rtf",
  "odt",
  "ods",
  "odp",
];

/** Returns the format for a given filename, or null if unsupported. */
export function detectFormat(fileName: string): SupportedFormat | null {
  const lower = fileName.toLowerCase();
  for (const ext of SUPPORTED_EXTENSIONS) {
    if (lower.endsWith(`.${ext}`)) return ext;
  }
  return null;
}

/** Returns true if the URL path ends with a document extension eligible for navigation interception. */
export function isSupportedUrl(url: string): boolean {
  const lower = url.toLowerCase().split("?")[0];
  return INTERCEPT_EXTENSIONS.some((ext) => lower.endsWith(`.${ext}`));
}

/** The accept string for <input type="file"> */
export const FILE_INPUT_ACCEPT = SUPPORTED_EXTENSIONS.map((e) => `.${e}`).join(
  ",",
);
