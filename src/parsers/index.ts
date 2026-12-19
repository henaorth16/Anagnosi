/**
 * Parser dispatcher.
 *
 * Each format is a separate module that is dynamically imported only when
 * actually needed, keeping the initial bundle lean.
 */

import type { SupportedFormat } from "../shared/fileTypes";

export interface ParseResult {
  html: string;
  warnings: string[];
}

/**
 * Parse an ArrayBuffer according to the given format.
 * The underlying parser module is loaded lazily on first use.
 */
export async function parseFile(
  arrayBuffer: ArrayBuffer,
  format: SupportedFormat,
): Promise<ParseResult> {
  switch (format) {
    case "docx": {
      const { parseDocx } = await import("./parseDocx");
      return parseDocx(arrayBuffer);
    }
    case "pdf": {
      const { parsePdf } = await import("./parsePdf");
      return parsePdf(arrayBuffer);
    }
    case "xlsx":
    case "ods":
    case "csv": {
      const { parseXlsx } = await import("./parseXlsx");
      return parseXlsx(arrayBuffer);
    }
    case "pptx": {
      const { parsePptx } = await import("./parsePptx");
      return parsePptx(arrayBuffer);
    }
    case "rtf": {
      const { parseRtf } = await import("./parseRtf");
      return parseRtf(arrayBuffer);
    }
    case "odt": {
      const { parseOdt } = await import("./parseOdt");
      return parseOdt(arrayBuffer);
    }
    case "odp": {
      const { parseOdp } = await import("./parseOdp");
      return parseOdp(arrayBuffer);
    }
    case "md": {
      const { parseMarkdown } = await import("./parseMarkdown");
      return parseMarkdown(arrayBuffer, false);
    }
    case "txt": {
      const { parseMarkdown } = await import("./parseMarkdown");
      return parseMarkdown(arrayBuffer, true);
    }
    default: {
      const _exhaustive: never = format;
      throw new Error(`Unsupported format: ${_exhaustive}`);
    }
  }
}
