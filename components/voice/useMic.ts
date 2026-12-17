'use client';
// Pakka Sauda: microphone -> transcript. Owner: Workstream C.
// NEXT_PUBLIC_STT_PROVIDER picks the path: 'uplift' records with MediaRecorder (max 6 s) and POSTs to /api/voice/stt;
// 'browser' (default) uses webkitSpeechRecognition with lang ur-PK. Plays mic_listening before the first listen,
// then a short tone.
import { useCallback, useEffect, useRef, useState } from 'react';
import { clipUrl } from '@/lib/voice/clips';
import { playUrl, schedule, type Outcome } from './player';

export type MicState = 'idle' | 'listening' | 'thinking';

interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type RecognitionCtor = new () => RecognitionLike;

const PROVIDER = process.env.NEXT_PUBLIC_STT_PROVIDER === 'uplift' ? 'uplift' : 'browser';
const MAX_MS = 6000;

let heardListeningClip = false; // once per page load: later taps get the short tone instead

/** A 150 ms tone that means "speak now". Resolves when it ends; never blocks the mic if audio is unavailable. */
function beep(): Promise<Outcome> {
  return new Promise((resolve) => {
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return resolve('failed');
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
      osc.connect(gain).connect(ctx.destination);
      osc.onended = () => {
        void ctx.close();
        resolve('played');
      };
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    } catch {
      resolve('failed');
    }
  });
}

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function micSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return PROVIDER === 'uplift' ? !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined' : !!recognitionCtor();
}

/** onTranscript receives the text ('' when nothing was understood). */
export function useMic(onTranscript: (transcript: string) => void) {
  const [state, setState] = useState<MicState>('idle');
  const stopRef = useRef<(() => void) | null>(null);
  const cb = useRef(onTranscript);
  cb.current = onTranscript;

  useEffect(() => () => stopRef.current?.(), []);

  const finish = useCallback((t: string) => {
    stopRef.current = null;
    setState('idle');
    cb.current(t.trim());
  }, []);

  const startBrowser = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor) return finish('');
    const rec = new Ctor();
    let text = '';
    rec.lang = 'ur-PK';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      text = Array.from(e.results).map((r) => r[0]?.transcript ?? '').join(' ');
    };
    rec.onerror = () => undefined;
    const timer = setTimeout(() => rec.stop(), MAX_MS);
    rec.onend = () => {
      clearTimeout(timer);
      finish(text);
    };
    stopRef.current = () => {
      clearTimeout(timer);
      rec.stop();
    };
    setState('listening');
    try {
      rec.start();
    } catch {
      clearTimeout(timer);
      finish('');
    }
  }, [finish]);

  const startUplift = useCallback(async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return finish('');
    }
    const rec = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      setState('thinking');
      try {
        const form = new FormData();
        form.append('audio', new Blob(chunks, { type: rec.mimeType || 'audio/webm' }));
        // ASSUMPTION: STT gets 6 s (Scribe on a 6 s clip); extract keeps the 3 s cap in VoiceNumberInput.
        const res = await fetch('/api/voice/stt', { method: 'POST', body: form, signal: AbortSignal.timeout(6000) });
        const json = res.ok ? ((await res.json()) as { transcript?: string }) : {};
        finish(json.transcript ?? '');
      } catch {
        finish('');
      }
    };
    const timer = setTimeout(() => rec.state === 'recording' && rec.stop(), MAX_MS);
    stopRef.current = () => {
      clearTimeout(timer);
      if (rec.state === 'recording') rec.stop();
    };
    setState('listening');
    rec.start();
  }, [finish]);

  const start = useCallback(async () => {
    if (state !== 'idle') return;
    // The full "speak now" clip (about 2 s) plays the first time; after that a short tone. The mic waits for either
    // to finish: listening during the clip would pick the clip itself up from the speaker.
    if (heardListeningClip) await schedule(beep, 'now');
    else {
      heardListeningClip = true;
      await schedule(() => playUrl(clipUrl('mic_listening')), 'now');
    }
    if (PROVIDER === 'uplift') await startUplift();
    else startBrowser();
  }, [state, startBrowser, startUplift]);

  const stop = useCallback(() => stopRef.current?.(), []);

  return { state, start, stop };
}
