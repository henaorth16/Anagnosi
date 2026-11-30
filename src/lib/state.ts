import type { SupportedFormat } from "../shared/fileTypes";

// ─── App State ────────────────────────────────────────────────────────────────

export interface AppState {
  theme: "light" | "sepia" | "dark" | "oled" | "high-contrast";
  fontFamily: "font-sans" | "font-serif" | "font-mono" | "font-accessible";
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
  pageWidth: "width-narrow" | "width-standard" | "width-wide";
  readingRuler: boolean;
  sidebarOpen: boolean;
  activeTab: "outline" | "settings";
  fileName: string;
  fileSize: string;
  wordCount: number;
  readingTime: number;
  currentFormat: SupportedFormat | null;
  currentDocId: string | null;
  ttsRate: number;
  ttsPitch: number;
  ttsVoice: string;
}

export const state: AppState = {
  theme:
    (localStorage.getItem("anagnosi-theme") as AppState["theme"]) || "light",
  fontFamily:
    (localStorage.getItem("anagnosi-font-family") as AppState["fontFamily"]) ||
    "font-serif",
  fontSize: parseInt(localStorage.getItem("anagnosi-font-size") || "18"),
  lineHeight: parseFloat(localStorage.getItem("anagnosi-line-height") || "1.6"),
  letterSpacing: parseFloat(
    localStorage.getItem("anagnosi-letter-spacing") || "0",
  ),
  pageWidth:
    (localStorage.getItem("anagnosi-page-width") as AppState["pageWidth"]) ||
    "width-standard",
  readingRuler: localStorage.getItem("anagnosi-reading-ruler") === "true",
  sidebarOpen: localStorage.getItem("anagnosi-sidebar-open") !== "false",
  activeTab: "outline",
  fileName: "",
  fileSize: "",
  wordCount: 0,
  readingTime: 0,
  currentFormat: null,
  currentDocId: null,
  ttsRate: parseFloat(localStorage.getItem("anagnosi-tts-rate") || "1.0"),
  ttsPitch: parseFloat(localStorage.getItem("anagnosi-tts-pitch") || "1.0"),
  ttsVoice: localStorage.getItem("anagnosi-tts-voice") || "",
};

// ─── Search State ─────────────────────────────────────────────────────────────

export let searchMatches: HTMLElement[] = [];
export let currentSearchIndex = -1;

export function setSearchMatches(matches: HTMLElement[]) {
  searchMatches = matches;
}

export function setCurrentSearchIndex(index: number) {
  currentSearchIndex = index;
}
