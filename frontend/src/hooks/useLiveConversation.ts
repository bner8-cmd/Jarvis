import { useCallback, useEffect, useRef } from 'react';
import { transcribeAudio } from '../lib/api';
import { useAppStore } from '../lib/store';
import { useTtsStore } from '../lib/tts';
import { useLiveStore, vadStep, isLikelyNoise } from '../lib/live';

const TICK_MS = 50;
const CALIBRATE_MS = 400;
const MAX_TURN_MS = 30_000;
const IDLE_RESTART_MS = 20_000;

/**
 * Jarvis live conversation: listen → transcribe → send → wait for the answer →
 * let it be read aloud → listen again. Runs while `useLiveStore.wanted` is true.
 *
 * `onTranscript` must put the text into the chat and send it.
 */
export function useLiveConversation(onTranscript: (text: string) => void): void {
  const wanted = useLiveStore((s) => s.wanted);
  const mode = useLiveStore((s) => s.mode);
  const isStreaming = useAppStore((s) => s.streamState.isStreaming);
  const ttsState = useTtsStore((s) => s.state);

  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;

  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const waitRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sawStreamRef = useRef(false);
  const sawSpeechRef = useRef(false);
  const listenRef = useRef<() => void>(() => {});

  const clearWait = () => {
    if (waitRef.current) {
      clearTimeout(waitRef.current);
      waitRef.current = null;
    }
  };

  /** Close the microphone. Recorded audio is dropped unless `keep` handlers are set. */
  const closeMic = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const rec = recorderRef.current;
    recorderRef.current = null;
    if (rec && rec.state !== 'inactive') {
      rec.ondataavailable = null;
      rec.onstop = null;
      try { rec.stop(); } catch { /* already stopped */ }
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    const ctx = ctxRef.current;
    ctxRef.current = null;
    if (ctx) void ctx.close().catch(() => {});
    useLiveStore.getState().setLevel(0, false);
  }, []);

  const listen = useCallback(async () => {
    const live = useLiveStore.getState();
    if (!live.wanted) return;
    clearWait();
    closeMic();
    live.setMode('listening');

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch {
      live.setError('Kein Zugriff aufs Mikrofon. Erlaube es unter Systemeinstellungen → Datenschutz & Sicherheit → Mikrofon → Jarvis.');
      live.stop();
      return;
    }
    if (!useLiveStore.getState().wanted) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    streamRef.current = stream;

    const Ctx: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) {
      live.setError('Dieses Gerät unterstützt keine Audio-Analyse.');
      live.stop();
      return;
    }
    const ctx = new Ctx();
    ctxRef.current = ctx;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);

    const startRecorder = () => {
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
      rec.onstop = () => {
        if (!useLiveStore.getState().wanted) return;
        const type = rec.mimeType || 'audio/webm';
        const blob = new Blob(chunks, { type });
        const ext = type.includes('mp4') ? 'mp4' : type.includes('ogg') ? 'ogg' : 'webm';
        void transcribeTurn(blob, `gespraech.${ext}`);
      };
      rec.start(250);
      recorderRef.current = rec;
    };
    startRecorder();

    let elapsed = 0;
    let idle = 0;
    const floorSamples: number[] = [];
    let vad = { speaking: false, silentMs: 0, spokenMs: 0 };

    timerRef.current = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (let i = 0; i < samples.length; i += 1) sum += samples[i] * samples[i];
      const rms = Math.sqrt(sum / samples.length);
      elapsed += TICK_MS;

      if (elapsed <= CALIBRATE_MS) {
        floorSamples.push(rms);
        useLiveStore.getState().setLevel(Math.min(1, rms * 8), false);
        return;
      }
      const floor = floorSamples.length
        ? floorSamples.reduce((a, b) => a + b, 0) / floorSamples.length
        : 0.005;
      const next = vadStep(vad, rms, floor, TICK_MS);
      vad = { speaking: next.speaking, silentMs: next.silentMs, spokenMs: next.spokenMs };
      useLiveStore.getState().setLevel(Math.min(1, rms * 8), vad.speaking);

      if (next.done || (vad.speaking && elapsed > MAX_TURN_MS)) {
        // Turn finished: stop the microphone; the recorder's onstop transcribes.
        if (timerRef.current) clearInterval(timerRef.current);
        timerRef.current = null;
        const rec = recorderRef.current;
        recorderRef.current = null;
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (ctxRef.current) void ctxRef.current.close().catch(() => {});
        ctxRef.current = null;
        useLiveStore.getState().setLevel(0, false);
        useLiveStore.getState().setMode('transcribing');
        rec?.stop();
        return;
      }

      if (!vad.speaking) {
        idle += TICK_MS;
        if (idle >= IDLE_RESTART_MS) {
          // Nobody spoke for a while: drop the recording so it never grows huge.
          idle = 0;
          const rec = recorderRef.current;
          if (rec) {
            rec.ondataavailable = null;
            rec.onstop = null;
            try { rec.stop(); } catch { /* ignore */ }
          }
          startRecorder();
        }
      }
    }, TICK_MS);
  }, [closeMic]);
  listenRef.current = () => { void listen(); };

  const transcribeTurn = async (blob: Blob, filename: string) => {
    const live = useLiveStore.getState();
    try {
      // German is fixed: auto-detection mistakes Swiss German for English.
      const result = await transcribeAudio(blob, filename, { language: 'de', hotwords: 'Jarvis' });
      if (!useLiveStore.getState().wanted) return;
      const text = (result.text || '').trim();
      if (text.length < 2 || isLikelyNoise(text)) {
        listenRef.current();
        return;
      }
      live.setError(null);
      sawStreamRef.current = false;
      sawSpeechRef.current = false;
      live.setMode('thinking');
      onTranscriptRef.current(text);
      // If the message could not be sent, do not hang in "thinking".
      clearWait();
      waitRef.current = setTimeout(() => {
        if (useLiveStore.getState().mode === 'thinking' && !sawStreamRef.current) listenRef.current();
      }, 10_000);
    } catch (err) {
      if (!useLiveStore.getState().wanted) return;
      live.setError(`Spracherkennung fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`);
      clearWait();
      waitRef.current = setTimeout(() => listenRef.current(), 1500);
    }
  };

  // Start / stop the whole mode (only on a real change, not on first mount).
  const prevWantedRef = useRef(false);
  useEffect(() => {
    const was = prevWantedRef.current;
    prevWantedRef.current = wanted;
    if (wanted === was) return;
    if (wanted) {
      const app = useAppStore.getState();
      const s = app.settings;
      if (!s.voiceOutputEnabled || !s.voiceAutoplay || !s.speechEnabled) {
        app.updateSettings({ voiceOutputEnabled: true, voiceAutoplay: true, speechEnabled: true });
      }
      if (useLiveStore.getState().mode === 'off') listenRef.current();
    } else {
      clearWait();
      closeMic();
      useTtsStore.getState().stop();
      useLiveStore.getState().setMode('off');
    }
  }, [wanted, closeMic]);

  // thinking → speaking: the answer has finished streaming.
  useEffect(() => {
    if (mode !== 'thinking') return;
    if (isStreaming) {
      sawStreamRef.current = true;
      clearWait();
      return;
    }
    if (!sawStreamRef.current) return;
    useLiveStore.getState().setMode('speaking');
    // If no voice starts within a few seconds (e.g. no voice available), listen again.
    clearWait();
    waitRef.current = setTimeout(() => {
      if (useLiveStore.getState().mode === 'speaking' && !sawSpeechRef.current) listenRef.current();
    }, 4000);
  }, [mode, isStreaming]);

  // speaking → listening: the voice has finished.
  useEffect(() => {
    if (mode !== 'speaking') return;
    if (ttsState === 'loading' || ttsState === 'speaking') {
      sawSpeechRef.current = true;
      clearWait();
      return;
    }
    if (!sawSpeechRef.current) return;
    clearWait();
    // A short pause so the end of Jarvis' own voice is not recorded.
    waitRef.current = setTimeout(() => listenRef.current(), 400);
  }, [mode, ttsState]);

  // Leaving the chat page ends the conversation.
  useEffect(() => () => {
    clearWait();
    closeMic();
    useLiveStore.getState().stop();
    useLiveStore.getState().setMode('off');
  }, [closeMic]);
}
