import { create } from 'zustand';
import { synthesizeSpeech, fetchTtsHealth } from './api';
import { stripThinkTags, toSpeakableText } from './message-text';

export type TtsState = 'idle' | 'loading' | 'speaking';

/**
 * Voice output is a single shared resource: one utterance at a time, for the
 * whole app. The state lives in one store rather than per component, because a
 * per-component hook would give every message its own audio element -- two
 * replies would then talk over each other, and autoplay would make that the
 * normal case rather than the exception.
 */
interface TtsStore {
  state: TtsState;
  /** id of the message currently loading or speaking, if any. */
  speakingId: string | null;
  error: string | null;
  /** Message whose read-aloud attempt failed, if any. */
  errorId: string | null;
  /** null until the health probe has answered. */
  available: boolean | null;
  /** Last message spoken by autoplay, so a re-render never repeats it. */
  autoSpokenId: string | null;
  speak: (id: string, text: string) => Promise<void>;
  /**
   * Jarvis: read an answer aloud while it is still being written. Call it with
   * the whole text so far on every update and once more with `done` = true.
   * With the computer's own voice the first sentence is spoken right away;
   * a server voice still reads the finished answer in one piece.
   */
  speakStreaming: (id: string, text: string, done: boolean) => void;
  stop: () => void;
  ensureHealth: () => Promise<void>;
  markAutoSpoken: (id: string) => void;
}

// Playback handles are not render state -- keeping them out of the store avoids
// re-rendering every subscriber when an audio element is swapped.
let audio: HTMLAudioElement | null = null;
let objectUrl: string | null = null;
let controller: AbortController | null = null;
let token = 0;
let healthProbe: Promise<void> | null = null;

// ── Jarvis: built-in system voice (macOS / Windows), offline and free ──────
// The server's TTS backends are either English-only (Kokoro) or need a paid
// cloud key. When none of them is available, Jarvis speaks through the
// operating system's own German voice via the Web Speech API instead.
let useSystemVoice = false;
let useMacSay = false;
// WebKit drops an utterance that is only referenced by the synthesizer; its
// `end` event then never fires. Keep the active one alive here.
let utterance: SpeechSynthesisUtterance | null = null;

// On the Mac the web view only offers some voices (often just "Anna"). The
// male German voices that ship with macOS (Reed, Rocko, Eddy, Grandpa) are
// only reachable through the system's own `say` command, so the desktop app
// speaks through it whenever it has German voices.
type SystemVoice = { name: string; lang: string };
let sayVoicesPromise: Promise<SystemVoice[]> | null = null;
let sayChild: { kill: () => Promise<void> } | null = null;

function isTauriApp(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function isMac(): boolean {
  return typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform || navigator.userAgent || '');
}

function isGerman(v: { lang: string }): boolean {
  return (v.lang || '').toLowerCase().replace('_', '-').startsWith('de');
}

/** Parse `say -v '?'` output: "Eddy (Deutsch (Deutschland)) de_DE    # Hallo!" */
export function parseSayVoices(out: string): SystemVoice[] {
  const voices: SystemVoice[] = [];
  for (const line of out.split('\n')) {
    const m = line.match(/^(.+?)\s+([a-z]{2,3}_[A-Za-z0-9]{2,4})\s+#/);
    if (m) voices.push({ name: m[1].trim(), lang: m[2].replace('_', '-') });
  }
  return voices;
}

function loadSayVoices(): Promise<SystemVoice[]> {
  if (!isTauriApp() || !isMac()) return Promise.resolve([]);
  if (!sayVoicesPromise) {
    sayVoicesPromise = (async () => {
      try {
        const { Command } = await import('@tauri-apps/plugin-shell');
        const out = await Command.create('say', ['-v', '?']).execute();
        return out.code === 0 ? parseSayVoices(out.stdout).filter(isGerman) : [];
      } catch {
        return [];
      }
    })();
  }
  return sayVoicesPromise;
}

/** Short name for the voice picker: "Eddy (Deutsch (Deutschland))" -> "Eddy". */
export function voiceLabel(name: string): string {
  const short = name.split(' (')[0].trim();
  return short || name;
}

// Male German voices first (Jarvis is a butler), then the common defaults.
// Reed, Rocko, Eddy and Grandpa ship with macOS, so a male voice is
// available without downloading anything.
const PREFERRED_GERMAN_VOICES = [
  'Markus', 'Yannick', 'Viktor', 'Martin', 'Stefan', 'Reed', 'Rocko', 'Eddy', 'Grandpa',
  'Anna', 'Helena', 'Petra', 'Hedda', 'Katja',
];

function storedSettings(): Record<string, unknown> {
  try {
    const raw = localStorage.getItem('openjarvis-settings');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/** Voice the user picked in Settings ('' = automatic). */
export function chosenVoiceName(): string {
  const name = storedSettings().voiceName;
  return typeof name === 'string' ? name : '';
}

/** Voice pitch from Settings, clamped to what browsers accept. */
export function chosenVoicePitch(): number {
  const pitch = Number(storedSettings().voicePitch);
  return Number.isFinite(pitch) && pitch > 0 ? Math.min(2, Math.max(0.1, pitch)) : 1;
}

function systemSynth(): SpeechSynthesis | null {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    if (typeof SpeechSynthesisUtterance === 'undefined') return null;
    return window.speechSynthesis;
  } catch {
    return null;
  }
}

function loadSystemVoices(synth: SpeechSynthesis): Promise<SpeechSynthesisVoice[]> {
  const now = synth.getVoices();
  if (now.length > 0) return Promise.resolve(now);
  // Voices load asynchronously on first access.
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      synth.removeEventListener('voiceschanged', finish);
      resolve(synth.getVoices());
    };
    synth.addEventListener('voiceschanged', finish);
    setTimeout(finish, 1500);
  });
}

/** Best German voice installed on this computer, or null if there is none. */
export function pickGermanVoice<V extends { name: string; lang: string }>(voices: V[], chosen = ''): V | null {
  if (chosen) {
    const exact = voices.find((v) => v.name === chosen);
    if (exact) return exact;
  }
  const german = voices.filter((v) => (v.lang || '').toLowerCase().replace('_', '-').startsWith('de'));
  if (german.length === 0) return null;
  for (const name of PREFERRED_GERMAN_VOICES) {
    const hit = german.find((v) => v.name === name || v.name.startsWith(`${name} `));
    if (hit) return hit;
  }
  return german.find((v) => v.lang.toLowerCase().replace('_', '-') === 'de-ch') ?? german[0];
}

/** Name of the system voice Jarvis would use, for the settings page. */
export async function describeSystemVoice(): Promise<string | null> {
  const say = await loadSayVoices();
  if (say.length > 0) {
    const voice = pickGermanVoice(say, chosenVoiceName());
    return voice ? voiceLabel(voice.name) : 'Standardstimme';
  }
  const synth = systemSynth();
  if (!synth) return null;
  const voice = pickGermanVoice(await loadSystemVoices(synth), chosenVoiceName());
  return voice ? `${voice.name} (${voice.lang})` : 'Standardstimme';
}

/** German voices installed on this computer, for the voice picker. */
export async function listGermanVoices(): Promise<{ name: string; lang: string }[]> {
  const say = await loadSayVoices();
  const synth = systemSynth();
  const voices: SystemVoice[] = say.length > 0 ? say : synth ? await loadSystemVoices(synth) : [];
  const seen = new Set<string>();
  return voices
    .filter(isGerman)
    .filter((v) => (seen.has(v.name) ? false : (seen.add(v.name), true)))
    .map((v) => ({ name: v.name, lang: v.lang }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** True when Jarvis speaks through the Mac's own voices (no pitch control). */
export async function usesMacVoices(): Promise<boolean> {
  return (await loadSayVoices()).length > 0;
}

/** Speak a short sample with the current voice (Settings preview). */
export async function previewVoice(): Promise<void> {
  const tts = useTtsStore.getState();
  await tts.ensureHealth();
  await useTtsStore.getState().speak('voice-preview', 'Guten Tag, Sir. Ich bin Jarvis, Ihr persönlicher Assistent.');
}

/** Only a stream ending in the active conversation may trigger autoplay. */
export function shouldAutoplayFinishedReply(
  previousStreamingConversationId: string | null,
  activeId: string | null,
  streamIsActive: boolean,
  lastMessage: { id: string; role: string } | undefined,
  autoSpokenId: string | null,
): boolean {
  return previousStreamingConversationId !== null
    && previousStreamingConversationId === activeId
    && !streamIsActive
    && lastMessage !== undefined
    && lastMessage.role === 'assistant'
    && lastMessage.id !== autoSpokenId;
}

// ── Jarvis: speaking while the answer streams ────────────────────────────────
let liveId: string | null = null;
let liveSpoken = 0; // characters of the streamed text already queued
let liveQueue: string[] = [];
let livePlaying = false;
let liveDone = false;
let liveToken = -1;
// A streamed answer the user stopped must not start again with its next chunk.
let cancelledLiveId: string | null = null;

/**
 * Next part of a streaming answer that can be spoken: everything up to the
 * last finished sentence (at least 25 characters, so very short pieces wait
 * for the next sentence). With `done` the rest is returned as well.
 */
export function nextSpeakableChunk(
  text: string,
  from: number,
  done: boolean,
): { chunk: string; end: number } | null {
  const pending = text.slice(from);
  if (done) return pending.trim() ? { chunk: pending, end: text.length } : null;
  const boundary = /[.!?…:;](?=\s)|\n/g;
  let last = -1;
  let m: RegExpExecArray | null;
  while ((m = boundary.exec(pending)) !== null) last = m.index + 1;
  if (last < 25) return null;
  return { chunk: pending.slice(0, last), end: from + last };
}

function resetLive(): void {
  liveId = null;
  liveSpoken = 0;
  liveQueue = [];
  livePlaying = false;
  liveDone = false;
  liveToken = -1;
}

/** Speak one piece with the computer's voice; resolves when it has finished. */
async function playLocalChunk(text: string): Promise<void> {
  if (useMacSay) {
    const voice = pickGermanVoice(await loadSayVoices(), chosenVoiceName());
    const { Command } = await import('@tauri-apps/plugin-shell');
    await new Promise<void>((resolve) => {
      const cmd = Command.create('say', voice ? ['-v', voice.name, '--', text] : ['--', text]);
      cmd.on('close', () => { sayChild = null; resolve(); });
      cmd.on('error', () => { sayChild = null; resolve(); });
      cmd.spawn().then((child) => { sayChild = child; }, () => resolve());
    });
    return;
  }
  const synth = systemSynth();
  if (!synth) return;
  const voice = pickGermanVoice(await loadSystemVoices(synth), chosenVoiceName());
  await new Promise<void>((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    if (voice) {
      u.voice = voice;
      u.lang = voice.lang;
    } else {
      u.lang = 'de-DE';
    }
    u.pitch = chosenVoicePitch();
    u.onend = () => { utterance = null; resolve(); };
    u.onerror = () => { utterance = null; resolve(); };
    utterance = u;
    synth.speak(u);
  });
}

function teardown(): void {
  resetLive();
  if (audio) {
    // Detach first: clearing src re-runs the media load algorithm, which fails
    // on an empty source and dispatches an `error` event. With the handler
    // still attached that surfaces as a bogus "Playback failed" after every
    // successful utterance.
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
    audio.src = '';
    audio = null;
  }
  if (objectUrl) {
    URL.revokeObjectURL(objectUrl);
    objectUrl = null;
  }
  if (controller) {
    controller.abort();
    controller = null;
  }
  if (sayChild) {
    const child = sayChild;
    sayChild = null;
    void child.kill().catch(() => {});
  }
  if (utterance) {
    // Detach first so the cancel below cannot report a bogus error.
    utterance.onend = null;
    utterance.onerror = null;
    utterance = null;
    systemSynth()?.cancel();
  }
}

export const useTtsStore = create<TtsStore>((set, get) => ({
  state: 'idle',
  speakingId: null,
  error: null,
  errorId: null,
  available: null,
  autoSpokenId: null,

  ensureHealth: () => {
    if (healthProbe) return healthProbe;
    // Server voice first; otherwise fall back to the computer's own voice.
    const useServerOrSystem = async (serverAvailable: boolean) => {
      useMacSay = !serverAvailable && (await loadSayVoices()).length > 0;
      useSystemVoice = !serverAvailable && !useMacSay && systemSynth() !== null;
      const available = serverAvailable || useMacSay || useSystemVoice;
      set({ available });
      if (!available) healthProbe = null;
    };
    healthProbe = fetchTtsHealth()
      .then((health) => useServerOrSystem(health.available === true))
      .catch(() => useServerOrSystem(false));
    return healthProbe;
  },

  markAutoSpoken: (id: string) => set({ autoSpokenId: id }),

  speak: async (id: string, text: string) => {
    if (liveId) cancelledLiveId = liveId;
    const trimmed = toSpeakableText(text);
    if (!trimmed) return;

    // Bump before teardown so a synthesis still in flight is both aborted and
    // fenced off by the token, even if the abort loses the race.
    token += 1;
    const mine = token;
    teardown();
    set({ state: 'loading', speakingId: id, error: null, errorId: null });

    if (useMacSay) {
      const voice = pickGermanVoice(await loadSayVoices(), chosenVoiceName());
      if (mine !== token) return;
      try {
        const { Command } = await import('@tauri-apps/plugin-shell');
        // "--" ends the options, so a reply that starts with "-" is still read aloud.
        const cmd = Command.create('say', voice ? ['-v', voice.name, '--', trimmed] : ['--', trimmed]);
        cmd.on('close', () => {
          if (mine !== token) return;
          sayChild = null;
          set({ state: 'idle', speakingId: null });
        });
        cmd.on('error', (msg) => {
          if (mine !== token) return;
          sayChild = null;
          set({ state: 'idle', speakingId: null, error: `Vorlesen fehlgeschlagen (${msg})`, errorId: id });
        });
        const child = await cmd.spawn();
        if (mine !== token) {
          void child.kill().catch(() => {});
          return;
        }
        sayChild = child;
        set({ state: 'speaking', speakingId: id });
      } catch (err) {
        if (mine !== token) return;
        set({
          state: 'idle',
          speakingId: null,
          error: `Vorlesen fehlgeschlagen (${err instanceof Error ? err.message : String(err)})`,
          errorId: id,
        });
      }
      return;
    }

    if (useSystemVoice) {
      const synth = systemSynth();
      if (!synth) {
        set({ state: 'idle', speakingId: null, error: 'Keine Stimme auf diesem Computer gefunden', errorId: id });
        return;
      }
      const voices = await loadSystemVoices(synth);
      if (mine !== token) return;
      const u = new SpeechSynthesisUtterance(trimmed);
      const voice = pickGermanVoice(voices, chosenVoiceName());
      if (voice) {
        u.voice = voice;
        u.lang = voice.lang;
      } else {
        u.lang = 'de-DE';
      }
      u.pitch = chosenVoicePitch();
      u.onend = () => {
        if (mine !== token) return;
        utterance = null;
        set({ state: 'idle', speakingId: null });
      };
      u.onerror = (ev) => {
        if (mine !== token) return;
        utterance = null;
        if (ev.error === 'canceled' || ev.error === 'interrupted') {
          set({ state: 'idle', speakingId: null });
          return;
        }
        set({ state: 'idle', speakingId: null, error: `Vorlesen fehlgeschlagen (${ev.error})`, errorId: id });
      };
      utterance = u;
      synth.cancel();
      synth.speak(u);
      set({ state: 'speaking', speakingId: id });
      return;
    }

    const ac = new AbortController();
    controller = ac;

    try {
      const blob = await synthesizeSpeech(trimmed, { signal: ac.signal });
      if (mine !== token) return;

      const url = URL.createObjectURL(blob);
      objectUrl = url;
      const el = new Audio(url);
      audio = el;

      el.onended = () => {
        if (mine !== token) return;
        teardown();
        set({ state: 'idle', speakingId: null });
      };
      el.onerror = () => {
        if (mine !== token) return;
        teardown();
        set({ state: 'idle', speakingId: null, error: 'Playback failed', errorId: id });
      };

      await el.play();
      if (mine === token) set({ state: 'speaking', speakingId: id });
    } catch (err) {
      if (mine !== token) return;
      if (err instanceof DOMException && err.name === 'AbortError') return;
      teardown();
      set({
        state: 'idle',
        speakingId: null,
        error: err instanceof Error ? err.message : 'Speech synthesis failed',
        errorId: id,
      });
    }
  },

  speakStreaming: (id: string, text: string, done: boolean) => {
    if (id === cancelledLiveId) return;
    if (!useMacSay && !useSystemVoice) {
      // Server voices synthesise a whole file: read the finished answer.
      if (done) void get().speak(id, stripThinkTags(text));
      return;
    }
    if (liveId !== id) {
      token += 1;
      teardown();
      liveId = id;
      liveToken = token;
    }
    const clean = stripThinkTags(text);
    let next = nextSpeakableChunk(clean, liveSpoken, done);
    while (next) {
      liveSpoken = next.end;
      const speakable = toSpeakableText(next.chunk).trim();
      if (speakable) liveQueue.push(speakable);
      if (done) break;
      next = nextSpeakableChunk(clean, liveSpoken, done);
    }
    if (done) liveDone = true;

    const pump = async () => {
      if (livePlaying || liveToken !== token) return;
      const piece = liveQueue.shift();
      if (piece === undefined) {
        if (liveDone) {
          resetLive();
          set({ state: 'idle', speakingId: null });
        }
        return;
      }
      livePlaying = true;
      const mine = liveToken;
      set({ state: 'speaking', speakingId: id, error: null, errorId: null });
      try {
        await playLocalChunk(piece);
      } finally {
        if (mine === token) {
          livePlaying = false;
          void pump();
        }
      }
    };
    void pump();
  },

  stop: () => {
    if (liveId) cancelledLiveId = liveId;
    token += 1;
    teardown();
    set({ state: 'idle', speakingId: null, error: null, errorId: null });
  },
}));

/** Test seam: reset module-level playback handles between cases. */
export function __resetTtsForTests(): void {
  teardown();
  token = 0;
  healthProbe = null;
  useSystemVoice = false;
  useMacSay = false;
  sayVoicesPromise = null;
  useTtsStore.setState({
    state: 'idle',
    speakingId: null,
    error: null,
    errorId: null,
    available: null,
    autoSpokenId: null,
  });
}
