"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

// Minimale Typen – webkitSpeechRecognition ist nicht in lib.dom enthalten.
interface SpeechAlternative {
  transcript: string;
}
interface SpeechResult {
  readonly length: number;
  readonly isFinal: boolean;
  [index: number]: SpeechAlternative;
}
interface SpeechResultList {
  readonly length: number;
  [index: number]: SpeechResult;
}
interface SpeechRecognitionEventLike {
  results: SpeechResultList;
}
interface SpeechRecognitionErrorLike {
  error: string;
}
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: SpeechRecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecognitionCtor = new () => Recognition;

function getCtor(): RecognitionCtor | null {
  if (typeof window === "undefined" || !window.isSecureContext) return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const noopSubscribe = () => () => {};

const ERRORS: Record<string, string> = {
  "not-allowed": "Mikrofon-Zugriff verweigert",
  "service-not-allowed": "Spracheingabe nicht erlaubt",
  "audio-capture": "Kein Mikrofon gefunden",
  network: "Spracheingabe braucht eine Verbindung",
};

interface Options {
  /** Kompletter Text der aktuellen Aufnahme (final + interim). */
  onTranscript: (text: string) => void;
  onError?: (message: string) => void;
}

export function useSpeech({ onTranscript, onError }: Options) {
  const supported = useSyncExternalStore(noopSubscribe, () => getCtor() !== null, () => false);
  const [listening, setListening] = useState(false);
  const recRef = useRef<Recognition | null>(null);
  const cb = useRef({ onTranscript, onError });
  useEffect(() => {
    cb.current = { onTranscript, onError };
  });

  const start = useCallback(() => {
    const Ctor = getCtor();
    if (!Ctor || recRef.current) return;
    const rec = new Ctor();
    rec.lang = "de-DE";
    rec.interimResults = true;
    rec.continuous = true;

    rec.onresult = (e) => {
      if (recRef.current !== rec) return;
      let text = "";
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0]?.transcript ?? "";
      cb.current.onTranscript(text.replace(/\s+/g, " ").trimStart());
    };
    rec.onerror = (e) => {
      if (e.error === "aborted" || e.error === "no-speech") return;
      cb.current.onError?.(ERRORS[e.error] ?? "Spracheingabe fehlgeschlagen");
    };
    rec.onend = () => {
      if (recRef.current === rec) recRef.current = null;
      setListening(false);
    };

    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      recRef.current = null;
      setListening(false);
    }
  }, []);

  /** Beendet die Aufnahme. `discard` verwirft noch ausstehende Ergebnisse (z. B. nach Speichern). */
  const stop = useCallback((discard = false) => {
    const rec = recRef.current;
    if (!rec) return;
    if (discard) {
      recRef.current = null;
      rec.abort();
      setListening(false);
    } else {
      rec.stop();
    }
  }, []);

  useEffect(
    () => () => {
      recRef.current?.abort();
      recRef.current = null;
    },
    [],
  );

  return { supported, listening, start, stop };
}
