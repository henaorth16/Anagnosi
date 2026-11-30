// ─── Text to Speech (TTS) Service ──────────────────────────────────────────────
// Uses the Web Speech API (SpeechSynthesis & SpeechSynthesisUtterance) with full
// cross-browser support for both Google Chrome and Mozilla Firefox.
//
// Key cross-browser considerations:
// 1. Chrome loads voices asynchronously (voiceschanged event), whereas Firefox
//    often makes them available synchronously on load.
// 2. Chrome stops or drops long utterances (>~15s, especially with network voices).
//    Instead of a pause/resume keep-alive loop (which breaks Firefox and Linux
//    speech-dispatcher), we split each block into sentence-sized chunks (<=200 chars).
// 3. Utterances are stored in a module-level variable so JavaScript garbage
//    collection cannot drop them before onend fires.
// 4. speechSynthesis.cancel() is asynchronous across browsers: we only cancel when
//    interrupting active speech, yield briefly before the next speak(), and guard
//    all utterance event handlers with a playback generation token so stale
//    canceled/interrupted events cannot clobber the active utterance.

import type { Dom } from "./dom";
import type { AppState } from "./state";
import { saveReadingPosition } from "./storage";

export type TTSState = "idle" | "playing" | "paused";

export interface TTSBlock {
  text: string;
  element: HTMLElement;
}

const MAX_CHUNK_LENGTH = 200;
const INTERRUPT_DELAY_MS = 50;
const BLOCK_SELECTOR = "h1, h2, h3, h4, h5, h6, p, li, blockquote, tr, pre";

// Module-level references to prevent garbage collection
let activeUtterance: SpeechSynthesisUtterance | null = null;
let cancelTimer: number | null = null;
let playbackGeneration = 0;

let currentTTSState: TTSState = "idle";
let ttsBlocks: TTSBlock[] = [];
let currentBlockIndex = -1;
let currentChunks: string[] = [];
let currentChunkIndex = 0;
let availableVoices: SpeechSynthesisVoice[] = [];
let lastErrorStatus: string | null = null;

export function getActiveUtterance(): SpeechSynthesisUtterance | null {
  return activeUtterance;
}

export function getCurrentTTSState(): TTSState {
  return currentTTSState;
}

// ─── Support Check ────────────────────────────────────────────────────────────

export function isTTSSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    "SpeechSynthesisUtterance" in window
  );
}

// ─── Voice Management ─────────────────────────────────────────────────────────

export function getAvailableVoices(): SpeechSynthesisVoice[] {
  if (!isTTSSupported()) return [];
  const voices = window.speechSynthesis.getVoices();
  if (voices.length > 0) {
    availableVoices = voices;
  }
  return availableVoices;
}

export function populateVoiceSelects(dom: Dom, state: AppState) {
  if (!isTTSSupported()) return;

  const voices = window.speechSynthesis.getVoices();
  if (voices.length > 0) {
    availableVoices = voices;
  }

  const savedVoiceUri =
    state.ttsVoice || localStorage.getItem("anagnosi-tts-voice") || "";

  const selects = [dom.ttsVoiceSelect, dom.sidebarVoiceSelect].filter(Boolean);

  selects.forEach((select) => {
    if (!select) return;
    const currentVal = select.value || savedVoiceUri;
    select.innerHTML = "";

    const defaultOption = document.createElement("option");
    defaultOption.value = "";
    defaultOption.textContent =
      voices.length === 0
        ? "Default Voice (no system voices detected)"
        : "Default Browser Voice";
    select.appendChild(defaultOption);

    if (voices.length === 0) return;

    // Sort voices: prefer user's language first, then alphabetical
    const userLang = (navigator.language || "en").toLowerCase().slice(0, 2);

    const sortedVoices = [...voices].sort((a, b) => {
      const aMatches = a.lang.toLowerCase().startsWith(userLang);
      const bMatches = b.lang.toLowerCase().startsWith(userLang);
      if (aMatches && !bMatches) return -1;
      if (!aMatches && bMatches) return 1;
      return a.name.localeCompare(b.name);
    });

    let matchedCurrent = false;
    sortedVoices.forEach((voice) => {
      const option = document.createElement("option");
      const val = voice.voiceURI || voice.name;
      option.value = val;
      const langBadge = voice.lang ? ` (${voice.lang})` : "";
      option.textContent = `${voice.name}${langBadge}${voice.default ? " [System Default]" : ""}`;
      if (
        currentVal &&
        (voice.voiceURI === currentVal || voice.name === currentVal)
      ) {
        option.selected = true;
        matchedCurrent = true;
      }
      select.appendChild(option);
    });

    select.value = matchedCurrent ? currentVal : "";
  });
}

// ─── Content Chunking ─────────────────────────────────────────────────────────

function isElementVisible(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el);
  return style.display !== "none" && style.visibility !== "hidden";
}

/**
 * Extracts readable blocks (headings, paragraphs, list items, blockquotes, table rows, pre)
 * from the document canvas. Ignores nested duplicates and hidden elements.
 */
export function extractContentBlocks(contentEl: HTMLElement): TTSBlock[] {
  if (!contentEl) return [];

  const elements = contentEl.querySelectorAll<HTMLElement>(BLOCK_SELECTOR);
  const blocks: TTSBlock[] = [];

  elements.forEach((el) => {
    if (!isElementVisible(el)) return;

    // Skip any element nested inside another matched block within contentEl
    // (e.g., <p> inside <td>/<tr> or <li>, or nested <li> inside <li>).
    const parentBlock = el.parentElement?.closest<HTMLElement>(BLOCK_SELECTOR);
    if (parentBlock && contentEl.contains(parentBlock)) {
      return;
    }

    const text = (el.innerText || el.textContent || "").trim();
    if (text.length > 0) {
      blocks.push({ text, element: el });
    }
  });

  // Fallback: If no standard block tags found, use whole text
  if (blocks.length === 0) {
    const rawText = (contentEl.innerText || contentEl.textContent || "").trim();
    if (rawText.length > 0) {
      blocks.push({ text: rawText, element: contentEl });
    }
  }

  return blocks;
}

/**
 * Splits a block's text into sentence/clause chunks <= MAX_CHUNK_LENGTH so long
 * paragraphs never hit Chrome's ~15s cutoff or browser utterance length limits.
 */
function splitTextIntoChunks(rawText: string): string[] {
  const text = rawText.replace(/\s+/g, " ").trim();
  if (!text) return [];
  if (text.length <= MAX_CHUNK_LENGTH) return [text];

  const packSegments = (segments: string[]): string[] => {
    const packed: string[] = [];
    let current = "";

    for (const seg of segments) {
      const part = seg.trim();
      if (!part) continue;

      if (!current) {
        current = part;
      } else if (current.length + 1 + part.length <= MAX_CHUNK_LENGTH) {
        current += " " + part;
      } else {
        packed.push(current);
        current = part;
      }
    }

    if (current) packed.push(current);
    return packed;
  };

  const splitOversized = (chunk: string): string[] => {
    if (chunk.length <= MAX_CHUNK_LENGTH) return [chunk];

    const clauses = chunk.split(/(?<=[,;:])\s+/);
    if (clauses.length > 1) {
      const packedClauses = packSegments(clauses);
      if (packedClauses.every((c) => c.length <= MAX_CHUNK_LENGTH)) {
        return packedClauses;
      }
    }

    const words = chunk.split(/\s+/);
    const wordChunks: string[] = [];
    let current = "";
    for (const word of words) {
      if (word.length > MAX_CHUNK_LENGTH) {
        if (current) {
          wordChunks.push(current);
          current = "";
        }
        for (let i = 0; i < word.length; i += MAX_CHUNK_LENGTH) {
          wordChunks.push(word.slice(i, i + MAX_CHUNK_LENGTH));
        }
      } else if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= MAX_CHUNK_LENGTH) {
        current += " " + word;
      } else {
        wordChunks.push(current);
        current = word;
      }
    }
    if (current) wordChunks.push(current);
    return wordChunks;
  };

  const sentences = text.split(/(?<=[.!?…])\s+/);
  const packedSentences = packSegments(sentences);
  return packedSentences.flatMap(splitOversized);
}

// ─── Cancel Helper ────────────────────────────────────────────────────────────

function clearPendingSpeech(): boolean {
  playbackGeneration++;
  if (cancelTimer !== null) {
    clearTimeout(cancelTimer);
    cancelTimer = null;
  }
  activeUtterance = null;

  if (!isTTSSupported()) return false;

  const synth = window.speechSynthesis;
  const wasActive = synth.speaking || synth.pending || synth.paused;
  if (wasActive) {
    synth.cancel();
  }
  return wasActive;
}

// ─── Highlighting ─────────────────────────────────────────────────────────────

function clearHighlights() {
  document.querySelectorAll(".tts-active-block").forEach((el) => {
    el.classList.remove("tts-active-block");
  });
}

function highlightBlock(block: TTSBlock) {
  clearHighlights();
  if (block.element) {
    block.element.classList.add("tts-active-block");
    block.element.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

// ─── UI Sync ──────────────────────────────────────────────────────────────────

function updateTTSUI(dom: Dom, state: AppState) {
  const isPlaying = currentTTSState === "playing";
  const isPaused = currentTTSState === "paused";
  const isRunning = isPlaying || isPaused;

  dom.btnTtsToggle.classList.toggle("active", isRunning);

  if (isPlaying) {
    dom.ttsPlayPause.innerHTML = icons.pause;
    dom.ttsPlayPause.title = "Pause";
  } else {
    dom.ttsPlayPause.innerHTML = icons.play;
    dom.ttsPlayPause.title = isPaused ? "Resume" : "Play";
  }

  if (dom.btnSidebarTtsPlay) {
    const label = isPlaying
      ? "Pause Reading"
      : isPaused || currentBlockIndex > 0
        ? "Resume Reading"
        : "Start Reading";
    dom.labelSidebarTtsBtn.textContent = label;
    dom.btnSidebarTtsPlay.classList.toggle("active", isRunning);
  }

  if (dom.labelTtsRate && state.ttsRate) {
    dom.labelTtsRate.textContent = `${state.ttsRate}x`;
  }

  if (lastErrorStatus) {
    dom.ttsProgress.textContent = lastErrorStatus;
  } else if (ttsBlocks.length > 0 && currentBlockIndex >= 0) {
    dom.ttsProgress.textContent = `Block ${currentBlockIndex + 1} of ${ttsBlocks.length}`;
  } else if (ttsBlocks.length > 0) {
    dom.ttsProgress.textContent = `${ttsBlocks.length} sections ready`;
  } else {
    dom.ttsProgress.textContent = "0 of 0";
  }
}

// ─── Playback Engine ──────────────────────────────────────────────────────────

function resolveVoice(voiceUri: string): SpeechSynthesisVoice | null {
  if (!voiceUri) return null;
  const voices = getAvailableVoices();
  return (
    voices.find((v) => v.voiceURI === voiceUri || v.name === voiceUri) || null
  );
}

function formatErrorStatus(errorCode: string): string {
  switch (errorCode) {
    case "not-allowed":
      return "Click Play again";
    case "synthesis-unavailable":
    case "voice-unavailable":
    case "language-unavailable":
      return "No TTS voice";
    case "audio-busy":
    case "audio-hardware":
      return "Audio busy";
    case "network":
      return "Network error";
    default:
      return "TTS error";
  }
}

function speakCurrentChunk(
  dom: Dom,
  state: AppState,
  gen: number,
  deferMs = 0,
) {
  if (!isTTSSupported() || gen !== playbackGeneration) return;

  if (currentChunkIndex >= currentChunks.length) {
    speakBlock(currentBlockIndex + 1, dom, state, false);
    return;
  }

  const chunkText = currentChunks[currentChunkIndex];
  if (!chunkText) {
    currentChunkIndex++;
    speakCurrentChunk(dom, state, gen, deferMs);
    return;
  }

  const runSpeak = () => {
    if (gen !== playbackGeneration || currentTTSState !== "playing") return;

    const utterance = new SpeechSynthesisUtterance(chunkText);
    activeUtterance = utterance;

    const selectedVoice = resolveVoice(state.ttsVoice);
    if (selectedVoice) {
      utterance.voice = selectedVoice;
    }
    utterance.lang =
      selectedVoice?.lang ||
      document.documentElement.lang ||
      navigator.language ||
      "en-US";

    utterance.rate = Math.max(0.5, Math.min(2.0, state.ttsRate || 1.0));
    utterance.pitch = Math.max(0.5, Math.min(1.5, state.ttsPitch || 1.0));
    utterance.volume = 1.0;

    utterance.onstart = () => {
      if (gen !== playbackGeneration || activeUtterance !== utterance) return;
      lastErrorStatus = null;
      currentTTSState = "playing";
      updateTTSUI(dom, state);
    };

    utterance.onpause = () => {
      if (gen !== playbackGeneration || activeUtterance !== utterance) return;
      currentTTSState = "paused";
      updateTTSUI(dom, state);
    };

    utterance.onresume = () => {
      if (gen !== playbackGeneration || activeUtterance !== utterance) return;
      currentTTSState = "playing";
      updateTTSUI(dom, state);
    };

    utterance.onend = () => {
      if (gen !== playbackGeneration || activeUtterance !== utterance) return;
      activeUtterance = null;
      if (currentTTSState !== "playing") return;

      currentChunkIndex++;
      if (currentChunkIndex < currentChunks.length) {
        speakCurrentChunk(dom, state, gen, 0);
      } else {
        speakBlock(currentBlockIndex + 1, dom, state, false);
      }
    };

    utterance.onerror = (e) => {
      if (gen !== playbackGeneration || activeUtterance !== utterance) return;
      activeUtterance = null;

      // 'canceled' / 'interrupted' are expected when stopping or skipping
      if (e.error === "canceled" || e.error === "interrupted") {
        return;
      }

      console.warn("[Anagnosi TTS] Utterance error:", e.error, e);
      lastErrorStatus = formatErrorStatus(e.error);
      stopTTS(dom, state, /* preserveStatus */ true);
    };

    const synth = window.speechSynthesis;
    synth.speak(utterance);

    // In some Chrome builds, speaking a new utterance after a pause requires resume()
    if (synth.paused) {
      synth.resume();
    }
  };

  if (deferMs > 0) {
    cancelTimer = window.setTimeout(() => {
      cancelTimer = null;
      runSpeak();
    }, deferMs);
  } else {
    runSpeak();
  }
}

export function speakBlock(
  index: number,
  dom: Dom,
  state: AppState,
  interrupt = true,
) {
  if (!isTTSSupported()) return;

  lastErrorStatus = null;

  if (ttsBlocks.length === 0) {
    ttsBlocks = extractContentBlocks(dom.documentContent);
  }

  if (ttsBlocks.length === 0) {
    stopTTS(dom, state);
    return;
  }

  if (index < 0) index = 0;
  if (index >= ttsBlocks.length) {
    // Finished entire document
    currentBlockIndex = -1;
    currentChunks = [];
    currentChunkIndex = 0;
    if (state.currentDocId) {
      saveReadingPosition(state.currentDocId, {
        ttsBlockIndex: -1,
        ttsTotalBlocks: ttsBlocks.length,
      });
    }
    stopTTS(dom, state);
    return;
  }

  const wasActive = interrupt ? clearPendingSpeech() : false;
  if (!interrupt) {
    playbackGeneration++;
    activeUtterance = null;
  }
  const gen = playbackGeneration;

  currentBlockIndex = index;
  if (state.currentDocId) {
    saveReadingPosition(state.currentDocId, {
      ttsBlockIndex: index,
      ttsTotalBlocks: ttsBlocks.length,
    });
  }
  const block = ttsBlocks[index];
  currentChunks = splitTextIntoChunks(block.text);
  currentChunkIndex = 0;

  if (currentChunks.length === 0) {
    speakBlock(index + 1, dom, state, false);
    return;
  }

  highlightBlock(block);
  currentTTSState = "playing";
  updateTTSUI(dom, state);

  speakCurrentChunk(dom, state, gen, wasActive ? INTERRUPT_DELAY_MS : 0);
}

export function playTTS(dom: Dom, state: AppState, fromIndex?: number) {
  if (!isTTSSupported()) {
    alert("Text-to-Speech is not supported by your browser.");
    return;
  }

  lastErrorStatus = null;
  openTTSWidget(dom, state);

  // Extract blocks if new document or empty
  if (ttsBlocks.length === 0) {
    ttsBlocks = extractContentBlocks(dom.documentContent);
  }

  if (ttsBlocks.length === 0) {
    alert("No readable text found in this document.");
    return;
  }

  // Check if text was highlighted/selected by user
  if (fromIndex === undefined) {
    const selection = window.getSelection();
    if (selection && selection.toString().trim().length > 0) {
      const anchorNode = selection.anchorNode;
      const parentEl =
        anchorNode instanceof HTMLElement
          ? anchorNode
          : anchorNode?.parentElement;
      if (parentEl && dom.documentContent.contains(parentEl)) {
        const matchedIdx = ttsBlocks.findIndex(
          (b) => b.element === parentEl || b.element.contains(parentEl),
        );
        if (matchedIdx !== -1) {
          fromIndex = matchedIdx;
        }
      }
    }
  }

  // If paused and no explicit target block, resume speech (or re-speak chunk if dropped)
  if (currentTTSState === "paused" && fromIndex === undefined) {
    resumeTTS(dom, state);
    return;
  }

  const targetIndex =
    fromIndex !== undefined
      ? fromIndex
      : currentBlockIndex >= 0
        ? currentBlockIndex
        : 0;

  speakBlock(targetIndex, dom, state);
}

export function pauseTTS(dom: Dom, state: AppState) {
  if (!isTTSSupported()) return;
  if (currentTTSState === "playing") {
    currentTTSState = "paused";
    if (window.speechSynthesis.speaking) {
      window.speechSynthesis.pause();
    }
    updateTTSUI(dom, state);
  }
}

export function resumeTTS(dom: Dom, state: AppState) {
  if (!isTTSSupported()) return;
  if (currentTTSState === "paused") {
    lastErrorStatus = null;
    const synth = window.speechSynthesis;
    if (synth.paused && synth.speaking) {
      currentTTSState = "playing";
      synth.resume();
      updateTTSUI(dom, state);
    } else if (currentBlockIndex >= 0 && currentChunks.length > 0) {
      // Engine dropped the paused utterance (common on Linux/Firefox): re-speak current chunk
      const wasActive = clearPendingSpeech();
      currentTTSState = "playing";
      updateTTSUI(dom, state);
      speakCurrentChunk(
        dom,
        state,
        playbackGeneration,
        wasActive ? INTERRUPT_DELAY_MS : 0,
      );
    } else {
      playTTS(dom, state);
    }
  } else {
    playTTS(dom, state);
  }
}

export function togglePlayPause(dom: Dom, state: AppState) {
  if (currentTTSState === "playing") {
    pauseTTS(dom, state);
  } else if (currentTTSState === "paused") {
    resumeTTS(dom, state);
  } else {
    playTTS(dom, state);
  }
}

export function stopTTS(
  dom: Dom,
  state: AppState,
  preserveStatus = false,
) {
  if (!isTTSSupported()) return;
  if (!preserveStatus) {
    lastErrorStatus = null;
  }
  clearPendingSpeech();
  currentTTSState = "idle";
  clearHighlights();
  updateTTSUI(dom, state);
}

export function nextBlock(dom: Dom, state: AppState) {
  if (ttsBlocks.length === 0) {
    ttsBlocks = extractContentBlocks(dom.documentContent);
  }
  if (ttsBlocks.length === 0) return;

  const nextIdx = (currentBlockIndex + 1) % ttsBlocks.length;
  speakBlock(nextIdx, dom, state);
}

export function prevBlock(dom: Dom, state: AppState) {
  if (ttsBlocks.length === 0) {
    ttsBlocks = extractContentBlocks(dom.documentContent);
  }
  if (ttsBlocks.length === 0) return;

  const prevIdx =
    (currentBlockIndex - 1 + ttsBlocks.length) % ttsBlocks.length;
  speakBlock(prevIdx, dom, state);
}

export function readFromElement(
  el: HTMLElement,
  dom: Dom,
  state: AppState,
) {
  if (ttsBlocks.length === 0) {
    ttsBlocks = extractContentBlocks(dom.documentContent);
  }
  const idx = ttsBlocks.findIndex(
    (b) => b.element === el || b.element.contains(el),
  );
  if (idx !== -1) {
    openTTSWidget(dom, state);
    speakBlock(idx, dom, state);
  }
}

function applySettingChange(dom: Dom, state: AppState) {
  if (currentTTSState === "playing" && currentBlockIndex >= 0) {
    const wasActive = clearPendingSpeech();
    speakCurrentChunk(
      dom,
      state,
      playbackGeneration,
      wasActive ? INTERRUPT_DELAY_MS : 0,
    );
  } else if (currentTTSState === "paused" && currentBlockIndex >= 0) {
    // Discard suspended utterance so Resume re-speaks with the updated setting
    clearPendingSpeech();
  }
}

export function setTTSRate(rate: number, dom: Dom, state: AppState) {
  state.ttsRate = rate;
  localStorage.setItem("anagnosi-tts-rate", rate.toString());
  if (dom.labelTtsRate) {
    dom.labelTtsRate.textContent = `${rate}x`;
  }
  if (dom.sliderTtsRate) {
    dom.sliderTtsRate.value = rate.toString();
  }
  if (dom.ttsRateSelect) {
    dom.ttsRateSelect.value = rate.toString();
  }
  applySettingChange(dom, state);
}

export function setTTSPitch(pitch: number, dom: Dom, state: AppState) {
  state.ttsPitch = pitch;
  localStorage.setItem("anagnosi-tts-pitch", pitch.toString());
  if (dom.labelTtsPitch) {
    dom.labelTtsPitch.textContent = pitch.toFixed(1);
  }
  if (dom.sliderTtsPitch) {
    dom.sliderTtsPitch.value = pitch.toString();
  }
  applySettingChange(dom, state);
}

export function setTTSVoice(voiceUri: string, dom: Dom, state: AppState) {
  state.ttsVoice = voiceUri;
  localStorage.setItem("anagnosi-tts-voice", voiceUri);
  if (dom.ttsVoiceSelect) {
    dom.ttsVoiceSelect.value = voiceUri;
  }
  if (dom.sidebarVoiceSelect) {
    dom.sidebarVoiceSelect.value = voiceUri;
  }
  applySettingChange(dom, state);
}

// ─── Widget Visibility ────────────────────────────────────────────────────────

export function openTTSWidget(dom: Dom, state: AppState) {
  if (dom.btnTtsToggle.disabled) return;
  dom.ttsWidget.classList.add("active");
  dom.btnTtsToggle.setAttribute("aria-expanded", "true");
  if (ttsBlocks.length === 0) {
    ttsBlocks = extractContentBlocks(dom.documentContent);
  }
  updateTTSUI(dom, state);
}

export function closeTTSWidget(dom: Dom, state: AppState) {
  stopTTS(dom, state);
  dom.ttsWidget.classList.remove("active");
  dom.btnTtsToggle.setAttribute("aria-expanded", "false");
}

export function toggleTTSWidget(dom: Dom, state: AppState) {
  if (dom.btnTtsToggle.disabled) return;
  if (dom.ttsWidget.classList.contains("active")) {
    closeTTSWidget(dom, state);
  } else {
    openTTSWidget(dom, state);
  }
}

// ─── Invalidate on Document Reset ─────────────────────────────────────────────

export function restoreTTSPosition(
  blockIndex: number,
  dom: Dom,
  state: AppState,
) {
  if (!isTTSSupported() || blockIndex < 0) return;
  ttsBlocks = extractContentBlocks(dom.documentContent);
  if (blockIndex < ttsBlocks.length) {
    currentBlockIndex = blockIndex;
    currentChunks = [];
    currentChunkIndex = 0;
    updateTTSUI(dom, state);
  }
}

export function resetTTS(dom: Dom, state: AppState) {
  lastErrorStatus = null;
  ttsBlocks = [];
  currentBlockIndex = -1;
  currentChunks = [];
  currentChunkIndex = 0;
  stopTTS(dom, state);
  dom.ttsWidget.classList.remove("active");
}

// ─── Init & Event Bindings ────────────────────────────────────────────────────

const icons = {
  play: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`,
};

export function initTTS(dom: Dom, state: AppState) {
  if (!isTTSSupported()) {
    console.warn("[Anagnosi] Text-to-Speech is not supported in this browser.");
    return;
  }

  // Populate voices (Chrome loads asynchronously via voiceschanged)
  populateVoiceSelects(dom, state);
  if (typeof window.speechSynthesis.addEventListener === "function") {
    window.speechSynthesis.addEventListener("voiceschanged", () => {
      populateVoiceSelects(dom, state);
    });
  } else if (typeof window.speechSynthesis.onvoiceschanged !== "undefined") {
    window.speechSynthesis.onvoiceschanged = () => {
      populateVoiceSelects(dom, state);
    };
  }

  // Sync settings values
  if (dom.labelTtsRate) dom.labelTtsRate.textContent = `${state.ttsRate}x`;
  if (dom.sliderTtsRate) dom.sliderTtsRate.value = state.ttsRate.toString();
  if (dom.ttsRateSelect) dom.ttsRateSelect.value = state.ttsRate.toString();
  if (dom.labelTtsPitch) dom.labelTtsPitch.textContent = state.ttsPitch.toFixed(1);
  if (dom.sliderTtsPitch) dom.sliderTtsPitch.value = state.ttsPitch.toString();

  // Header button
  dom.btnTtsToggle.addEventListener("click", () => toggleTTSWidget(dom, state));

  // Widget buttons
  dom.ttsPlayPause.addEventListener("click", () => togglePlayPause(dom, state));
  dom.ttsNext.addEventListener("click", () => nextBlock(dom, state));
  dom.ttsPrev.addEventListener("click", () => prevBlock(dom, state));
  dom.ttsStop.addEventListener("click", () => {
    currentBlockIndex = -1;
    currentChunks = [];
    currentChunkIndex = 0;
    if (state.currentDocId) {
      saveReadingPosition(state.currentDocId, {
        ttsBlockIndex: -1,
        ttsTotalBlocks: ttsBlocks.length,
      });
    }
    stopTTS(dom, state);
  });
  dom.ttsClose.addEventListener("click", () => closeTTSWidget(dom, state));

  // Select voice & rate in widget
  dom.ttsVoiceSelect.addEventListener("change", (e) => {
    const val = (e.target as HTMLSelectElement).value;
    setTTSVoice(val, dom, state);
  });

  dom.ttsRateSelect.addEventListener("change", (e) => {
    const val = parseFloat((e.target as HTMLSelectElement).value);
    setTTSRate(val, dom, state);
  });

  // Settings tab controls
  if (dom.sidebarVoiceSelect) {
    dom.sidebarVoiceSelect.addEventListener("change", (e) => {
      const val = (e.target as HTMLSelectElement).value;
      setTTSVoice(val, dom, state);
    });
  }

  if (dom.sliderTtsRate) {
    dom.sliderTtsRate.addEventListener("input", (e) => {
      const val = parseFloat((e.target as HTMLInputElement).value);
      setTTSRate(val, dom, state);
    });
  }

  if (dom.sliderTtsPitch) {
    dom.sliderTtsPitch.addEventListener("input", (e) => {
      const val = parseFloat((e.target as HTMLInputElement).value);
      setTTSPitch(val, dom, state);
    });
  }

  if (dom.btnSidebarTtsPlay) {
    dom.btnSidebarTtsPlay.addEventListener("click", () => {
      if (currentTTSState === "playing") {
        pauseTTS(dom, state);
      } else {
        playTTS(dom, state);
      }
    });
  }

  // Double-click on document block to read from there
  dom.documentContent.addEventListener("dblclick", (e) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>(
      BLOCK_SELECTOR,
    );
    if (target && dom.documentContent.contains(target)) {
      readFromElement(target, dom, state);
    }
  });

  // Stop TTS if user navigates away or unloads page
  window.addEventListener("beforeunload", () => {
    clearPendingSpeech();
  });
}
