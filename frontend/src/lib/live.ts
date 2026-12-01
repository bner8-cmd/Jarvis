import { create } from 'zustand';

/**
 * Jarvis live conversation ("Gesprächsmodus"): talk without clicking.
 *
 *   listening    → microphone is open, waiting for / recording speech
 *   transcribing → Whisper turns the recording into text
 *   thinking     → the message was sent, Jarvis is answering
 *   speaking     → Jarvis reads the answer aloud
 *
 * Afterwards it goes back to listening until the mode is switched off.
 */
export type LiveMode = 'off' | 'listening' | 'transcribing' | 'thinking' | 'speaking';

interface LiveStore {
  mode: LiveMode;
  /** Microphone level 0..1 while listening (drives the arc reactor pulse). */
  level: number;
  /** True once speech was detected in the current listening turn. */
  hearing: boolean;
  error: string | null;
  /** True while the user wants the conversation mode on. */
  wanted: boolean;
  setMode: (mode: LiveMode) => void;
  setLevel: (level: number, hearing: boolean) => void;
  setError: (error: string | null) => void;
  start: () => void;
  stop: () => void;
}

export const useLiveStore = create<LiveStore>((set) => ({
  mode: 'off',
  level: 0,
  hearing: false,
  error: null,
  wanted: false,
  setMode: (mode) => set({ mode }),
  setLevel: (level, hearing) => set({ level, hearing }),
  setError: (error) => set({ error }),
  start: () => set({ wanted: true, error: null }),
  stop: () => set({ wanted: false }),
}));

export const LIVE_LABELS: Record<LiveMode, string> = {
  off: '',
  listening: 'Ich höre zu …',
  transcribing: 'Ich verstehe …',
  thinking: 'Ich denke nach …',
  speaking: 'Ich spreche …',
};

/**
 * Voice-activity detection on one level sample.
 *
 * `floor` is the background noise measured at the start; speech must be
 * clearly louder than that. Returns the new state of the turn.
 */
export function vadStep(
  s: { speaking: boolean; silentMs: number; spokenMs: number },
  rms: number,
  floor: number,
  dtMs: number,
): { speaking: boolean; silentMs: number; spokenMs: number; done: boolean } {
  const threshold = Math.max(0.015, floor * 2.5);
  if (rms >= threshold) {
    return { speaking: true, silentMs: 0, spokenMs: s.spokenMs + dtMs, done: false };
  }
  if (!s.speaking) return { ...s, done: false };
  const silentMs = s.silentMs + dtMs;
  if (silentMs >= 1200 && s.spokenMs < 300) {
    // Only a short noise (click, cough): forget it and keep waiting.
    return { speaking: false, silentMs: 0, spokenMs: 0, done: false };
  }
  // 1.2 s of silence after at least 0.3 s of speech ends the turn.
  return { speaking: true, silentMs, spokenMs: s.spokenMs, done: silentMs >= 1200 };
}

/**
 * Whisper sometimes "hears" stock phrases in noise (TV subtitles credits).
 * Such transcripts are dropped instead of being sent to Jarvis.
 */
export function isLikelyNoise(text: string): boolean {
  const t = text.trim().toLowerCase().replace(/[.!?,…\s]+$/u, '');
  if (t.length < 2) return true;
  return [
    /^untertitel/,
    /^vielen dank (fürs|für's|für das) zuschauen/,
    /^danke (fürs|für's) zuschauen/,
    /^(copyright|swr|zdf|ard)\b/,
    /^\[?(musik|music|applaus|stille)\]?$/,
    /^(thank you|thanks for watching)/,
  ].some((re) => re.test(t));
}
