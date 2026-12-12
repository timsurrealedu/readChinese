"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface VoiceWordToken {
  wordKey: string;
  surface: string;
  startChar: number;
  endChar: number;
}

export interface VoiceSentence {
  id: string;
  text: string;
  words: VoiceWordToken[];
}

export interface VoiceEngineState {
  supported: boolean;
  status: "idle" | "playing" | "paused";
  sentenceIndex: number;
  totalSentences: number;
  activeWordKey: string | null;
  rate: number;
  error: string | null;
}

const RATE_STORAGE_KEY = "rc-voice-rate";

function buildTtsUrl(text: string, traditional: boolean): string {
  const lang = traditional ? "zh-TW" : "zh-CN";
  return `/api/tts?text=${encodeURIComponent(text)}&lang=${lang}`;
}

export function useVoiceEngine(sentences: VoiceSentence[], traditional: boolean) {
  const [supported] = useState(true);
  const [status, setStatus] = useState<"idle" | "playing" | "paused">("idle");
  const [sentenceIndex, setSentenceIndex] = useState(0);
  const [activeWordKey, setActiveWordKey] = useState<string | null>(null);
  const [rate, setRateState] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const sentencesRef = useRef(sentences);
  const rateRef = useRef(rate);
  const traditionalRef = useRef(traditional);
  const statusRef = useRef(status);
  const sentenceIdxRef = useRef(sentenceIndex);
  const sessionIdRef = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const speakSentenceRef = useRef<(idx: number) => void>(() => {});

  useEffect(() => {
    sentencesRef.current = sentences;
  }, [sentences]);

  useEffect(() => {
    rateRef.current = rate;
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  }, [rate]);

  useEffect(() => {
    traditionalRef.current = traditional;
  }, [traditional]);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    sentenceIdxRef.current = sentenceIndex;
  }, [sentenceIndex]);

  const stopRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const teardownAudio = useCallback(() => {
    stopRaf();
    const audio = audioRef.current;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.onplay = null;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      audioRef.current = null;
    }
  }, [stopRaf]);

  const speakSentence = useCallback(
    (idx: number) => {
      if (typeof window === "undefined") return;

      const list = sentencesRef.current;
      if (idx < 0 || idx >= list.length) {
        sessionIdRef.current += 1;
        teardownAudio();
        setStatus("idle");
        statusRef.current = "idle";
        setActiveWordKey(null);
        setSentenceIndex(0);
        sentenceIdxRef.current = 0;
        return;
      }

      const item = list[idx];
      if (!item || !item.text.trim()) {
        speakSentenceRef.current(idx + 1);
        return;
      }

      const session = ++sessionIdRef.current;
      teardownAudio();
      setError(null);
      setSentenceIndex(idx);
      sentenceIdxRef.current = idx;
      setStatus("playing");
      statusRef.current = "playing";
      setActiveWordKey(item.words[0]?.wordKey ?? null);

      const audio = new Audio(buildTtsUrl(item.text, traditionalRef.current));
      audio.playbackRate = rateRef.current;
      audioRef.current = audio;

      const syncWordFromAudio = () => {
        if (sessionIdRef.current !== session) return;
        if (audio.duration && Number.isFinite(audio.duration) && audio.duration > 0) {
          const progress = Math.min(0.999, Math.max(0, audio.currentTime / audio.duration));
          const targetChar = Math.floor(progress * item.text.length);
          let chosen = item.words[0];
          for (const w of item.words) {
            if (w.startChar <= targetChar) chosen = w;
            else break;
          }
          if (chosen) setActiveWordKey(chosen.wordKey);
        }
        if (statusRef.current === "playing" && !audio.paused && !audio.ended) {
          rafRef.current = requestAnimationFrame(syncWordFromAudio);
        }
      };

      audio.onplay = () => {
        if (sessionIdRef.current !== session) return;
        stopRaf();
        rafRef.current = requestAnimationFrame(syncWordFromAudio);
      };

      audio.onended = () => {
        if (sessionIdRef.current !== session) return;
        stopRaf();
        if (idx + 1 < sentencesRef.current.length) {
          speakSentenceRef.current(idx + 1);
        } else {
          setStatus("idle");
          statusRef.current = "idle";
          setActiveWordKey(null);
          setSentenceIndex(0);
          sentenceIdxRef.current = 0;
        }
      };

      audio.onerror = () => {
        if (sessionIdRef.current !== session) return;
        stopRaf();
        setStatus("idle");
        statusRef.current = "idle";
        setActiveWordKey(null);
        setError("Could not load Mandarin audio.");
      };

      audio.play().catch(() => {
        if (sessionIdRef.current !== session) return;
        stopRaf();
        setStatus("idle");
        statusRef.current = "idle";
        setActiveWordKey(null);
        setError("Audio playback was blocked by the browser.");
      });
    },
    [stopRaf, teardownAudio]
  );

  useEffect(() => {
    speakSentenceRef.current = speakSentence;
  }, [speakSentence]);

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const saved = localStorage.getItem(RATE_STORAGE_KEY);
        if (saved) {
          const parsed = Number(saved);
          if (Number.isFinite(parsed) && parsed >= 0.5 && parsed <= 1.75) {
            setRateState(parsed);
            rateRef.current = parsed;
          }
        }
      } catch {
        // ignore storage errors
      }
    });

    return () => {
      sessionIdRef.current += 1;
      teardownAudio();
    };
  }, [teardownAudio]);

  const play = useCallback(() => {
    if (sentencesRef.current.length === 0) return;
    if (statusRef.current === "paused" && audioRef.current) {
      setStatus("playing");
      statusRef.current = "playing";
      audioRef.current.playbackRate = rateRef.current;
      audioRef.current.play().catch(() => {
        speakSentence(sentenceIdxRef.current);
      });
      return;
    }
    speakSentence(sentenceIdxRef.current);
  }, [speakSentence]);

  const pause = useCallback(() => {
    if (statusRef.current !== "playing") return;
    setStatus("paused");
    statusRef.current = "paused";
    stopRaf();
    audioRef.current?.pause();
  }, [stopRaf]);

  const togglePlayPause = useCallback(() => {
    if (statusRef.current === "playing") pause();
    else play();
  }, [pause, play]);

  const stop = useCallback(() => {
    sessionIdRef.current += 1;
    teardownAudio();
    setStatus("idle");
    statusRef.current = "idle";
    setActiveWordKey(null);
    setSentenceIndex(0);
    sentenceIdxRef.current = 0;
  }, [teardownAudio]);

  const back = useCallback(() => {
    if (sentencesRef.current.length === 0) return;
    const prevIdx = Math.max(0, sentenceIdxRef.current - 1);
    speakSentence(prevIdx);
  }, [speakSentence]);

  const forward = useCallback(() => {
    if (sentencesRef.current.length === 0) return;
    const nextIdx = Math.min(
      sentencesRef.current.length - 1,
      sentenceIdxRef.current + 1
    );
    speakSentence(nextIdx);
  }, [speakSentence]);

  const setRate = useCallback((nextRate: number) => {
    const clamped = Math.round(Math.max(0.5, Math.min(1.75, nextRate)) * 100) / 100;
    setRateState(clamped);
    rateRef.current = clamped;
    if (audioRef.current) {
      audioRef.current.playbackRate = clamped;
    }
    try {
      localStorage.setItem(RATE_STORAGE_KEY, String(clamped));
    } catch {
      // ignore storage errors
    }
  }, []);

  const speakSingleWord = useCallback(
    (word: string) => {
      if (typeof window === "undefined" || !word.trim()) return;
      stop();
      const audio = new Audio(buildTtsUrl(word, traditionalRef.current));
      audio.playbackRate = rateRef.current;
      audioRef.current = audio;
      audio.play().catch(() => {});
    },
    [stop]
  );

  return {
    state: {
      supported,
      status,
      sentenceIndex,
      totalSentences: sentences.length,
      activeWordKey,
      rate,
      error,
    } satisfies VoiceEngineState,
    play,
    pause,
    togglePlayPause,
    stop,
    back,
    forward,
    setRate,
    speakSingleWord,
  };
}
