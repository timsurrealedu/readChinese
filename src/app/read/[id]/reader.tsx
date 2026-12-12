"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { LookupResult } from "@/lib/cedict";
import { getParticleNote } from "@/lib/particles";
import { toneOf } from "@/lib/pinyin-tone";
import type { ParagraphReadingAnalysis, ReadingSegment } from "@/lib/reader-analysis";
import { useVoiceEngine, type VoiceSentence, type VoiceWordToken } from "./use-voice-engine";

export interface ReaderSegment {
  para: number;
  seq: number;
  surface: string;
  type: string;
  pinyin: string | null;
}

interface Props {
  id: number;
  title: string;
  body: string;
  hanziCount: number;
  segments: ReaderSegment[];
  knownChars: string[];
  nextText: { id: number; title: string } | null;
}

interface ComponentWord {
  surface: string;
  pinyin: string | null;
  contextualGloss: string | null;
  defs: string[] | null;
}

interface Selection {
  surface: string;
  pinyin: string | null;
  contextualGloss: string | null;
  sourceSentence?: string;
  contextual: boolean;
  components?: ComponentWord[];
}

interface NgramCand {
  n: number;
  text: string;
  pinyin: string;
  gloss: string;
}

interface ExampleItem {
  zh: string;
  pinyin: string;
  en: string;
}

interface Prefs {
  showPinyin: boolean;
  hideKnown: boolean;
  toneMode: "off" | "color" | "line";
  traditional: boolean;
}

const DEFAULT_PREFS: Prefs = {
  showPinyin: true,
  hideKnown: true,
  toneMode: "off",
  traditional: false,
};

const PREFS_KEY = "rc-prefs";

const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;

const TONE_CLASSES = [
  "",
  "tone-1",
  "tone-2",
  "tone-3",
  "tone-4",
];

const TONE_PATHS = ["", "M2 3 H26", "M2 12 L26 2", "M2 3 Q9 14 15 10 Q21 6 26 2", "M2 2 L26 12"];

function ToneContour({ syllable }: { syllable: string }) {
  const path = TONE_PATHS[toneOf(syllable)];
  if (!path) return <span className="inline-block w-7">&nbsp;</span>;

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 28 14"
      className="inline-block h-4 w-7 overflow-visible"
      style={{ color: "var(--fg-1)" }}
    >
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SelectArcChevron() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6.75 9.75 12 14.5 17.25 9.75" />
    </svg>
  );
}

export default function Reader({
  id,
  title,
  body,
  hanziCount,
  segments,
  knownChars,
  nextText,
}: Props) {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [lookup, setLookup] = useState<LookupResult | null>(null);
  const [loadingLookup, setLoadingLookup] = useState(false);
  const [savedWords, setSavedWords] = useState<Set<string>>(new Set());
  const [translation, setTranslation] = useState<string | null>(null);
  const [translating, setTranslating] = useState(false);
  const [transError, setTransError] = useState<string | null>(null);
  const [currentQ, setCurrentQ] = useState<string>("");
  const [ctxNgrams, setCtxNgrams] = useState<NgramCand[]>([]);
  const [showExamples, setShowExamples] = useState(false);
  const [examples, setExamples] = useState<ExampleItem[] | null>(null);
  const [loadingExamples, setLoadingExamples] = useState(false);
  const [exampleError, setExampleError] = useState<string | null>(null);
  const [analyses, setAnalyses] = useState<Record<number, ParagraphReadingAnalysis>>({});
  const [analysisStatus, setAnalysisStatus] = useState<Record<number, "loading" | "error">>({});
  const [needsApiKey, setNeedsApiKey] = useState(false);
  const [analysisErrorReason, setAnalysisErrorReason] = useState<string | null>(null);
  const [paragraphTranslations, setParagraphTranslations] = useState<Record<number, string>>({});
  const [paragraphTranslationStatus, setParagraphTranslationStatus] = useState<Record<number, "loading" | "error">>({});
  const [converter, setConverter] = useState<
    ((s: string) => string) | null
  >(null);
  const [dragRange, setDragRange] = useState<{
    groupKey: string;
    items: Array<ReaderSegment | ReadingSegment>;
    sourceSentence?: string;
    contextual: boolean;
    startIdx: number;
    endIdx: number;
  } | null>(null);
  const dragRangeRef = useRef(dragRange);
  const suppressClickRef = useRef(false);
  const sheetRef = useRef<HTMLDialogElement | null>(null);
  const speedSliderRef = useRef<HTMLInputElement | null>(null);
  const reqIdRef = useRef(0);
  const translationCacheRef = useRef(new Map<string, string>());
  const startedAnalysisRef = useRef(new Set<number>());
  const analysisUnavailableRef = useRef(false);

  useEffect(() => {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(PREFS_KEY);
    } catch {
      return;
    }
    if (!raw) return;
    let parsed: Partial<Prefs> & { toneColors?: boolean };
    try {
      parsed = JSON.parse(raw) as Partial<Prefs> & { toneColors?: boolean };
    } catch {
      return;
    }
    if (parsed.toneMode === undefined && typeof parsed.toneColors === "boolean") {
      parsed.toneMode = parsed.toneColors ? "color" : "off";
      delete parsed.toneColors;
    }
    queueMicrotask(() => setPrefs({ ...DEFAULT_PREFS, ...parsed }));
  }, []);

  function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]) {
    setPrefs((p) => {
      const next = { ...p, [key]: value };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }

  useEffect(() => {
    if (!prefs.traditional) return;
    let cancelled = false;
    import("opencc-js")
      .then((OpenCC) => {
        if (!cancelled)
          setConverter(() => OpenCC.Converter({ from: "cn", to: "t" }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [prefs.traditional]);

  useEffect(() => {
    const dlg = sheetRef.current;
    if (!dlg) return;
    if (selection && !dlg.open) dlg.showModal();
    else if (!selection && dlg.open) dlg.close();
  }, [selection]);

  const knownSet = useMemo(() => new Set(knownChars), [knownChars]);

  const fallbackParagraphs = useMemo(() => {
    const map = new Map<number, ReaderSegment[]>();
    for (const s of segments) {
      const list = map.get(s.para) ?? [];
      list.push(s);
      map.set(s.para, list);
    }
    return map;
  }, [segments]);

  const bodyParagraphs = useMemo(() => body.split(/\r?\n/), [body]);

  const voiceSentences = useMemo<VoiceSentence[]>(() => {
    const out: VoiceSentence[] = [];
    const SENTENCE_END_RE = /[。！？!?；;]/;

    bodyParagraphs.forEach((source, paragraph) => {
      if (!source.trim()) return;
      const analysis = analyses[paragraph];

      if (analysis) {
        analysis.sentences.forEach((sentence, sentenceIndex) => {
          let text = "";
          const words: VoiceWordToken[] = [];
          sentence.segments.forEach((item, index) => {
            const surface = prefs.traditional && converter ? converter(item.surface) : item.surface;
            const startChar = text.length;
            text += surface;
            const endChar = text.length;
            if (item.type === "word") {
              words.push({
                wordKey: `a-${paragraph}-${sentenceIndex}-${index}`,
                surface,
                startChar,
                endChar,
              });
            }
          });
          if (text.trim() && words.length > 0) {
            out.push({ id: `a-${paragraph}-${sentenceIndex}`, text, words });
          }
        });
      } else {
        const segs = fallbackParagraphs.get(paragraph) ?? [];
        let text = "";
        let words: VoiceWordToken[] = [];
        let chunkIdx = 0;

        segs.forEach((item, index) => {
          const surface = prefs.traditional && converter ? converter(item.surface) : item.surface;
          const startChar = text.length;
          text += surface;
          const endChar = text.length;
          if (item.type === "hanzi" || item.type === "word") {
            words.push({
              wordKey: `f-${paragraph}-${index}`,
              surface,
              startChar,
              endChar,
            });
          } else if (SENTENCE_END_RE.test(surface) && text.trim() && words.length > 0) {
            out.push({ id: `f-${paragraph}-${chunkIdx++}`, text, words });
            text = "";
            words = [];
          }
        });

        if (text.trim() && words.length > 0) {
          out.push({ id: `f-${paragraph}-${chunkIdx}`, text, words });
        }
      }
    });

    return out;
  }, [analyses, bodyParagraphs, converter, fallbackParagraphs, prefs.traditional]);

  const voice = useVoiceEngine(voiceSentences, prefs.traditional);

  useEffect(() => {
    const el = speedSliderRef.current;
    if (!el) return;
    const timmy = (window as unknown as {
      TimmyUI?: { bindSlider?: (el: HTMLInputElement, opts?: { formatBubble?: (val: number) => string }) => void };
    }).TimmyUI;
    timmy?.bindSlider?.(el, {
      formatBubble: (val) => `${Number(val).toFixed(2).replace(/\.?0+$/, "")}x`,
    });
  }, []);

  useEffect(() => {
    const key = voice.state.activeWordKey;
    if (!key) return;
    const el = document.querySelector(`[data-word-key="${CSS.escape(key)}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [voice.state.activeWordKey]);

  async function loadAnalysis(paragraph: number) {
    if (analysisUnavailableRef.current || startedAnalysisRef.current.has(paragraph)) return;
    startedAnalysisRef.current.add(paragraph);
    setAnalysisStatus((state) => ({ ...state, [paragraph]: "loading" }));
    try {
      const response = await fetch(`/api/texts/${id}/analysis`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paragraph, kind: "reading" }),
      });
      const data = await response.json() as ParagraphReadingAnalysis & { error?: string; code?: string };
      if (!response.ok) {
        if (
          data.code === "API_KEY_REQUIRED" ||
          response.status === 428 ||
          /HTTP 401|HTTP 403/i.test(data.error ?? "")
        ) {
          analysisUnavailableRef.current = true;
          setNeedsApiKey(true);
          setAnalysisErrorReason(
            data.code === "API_KEY_REQUIRED"
              ? "No API key configured."
              : "Your API key was rejected by the provider."
          );
        }
        throw new Error(data.error ?? `HTTP ${response.status}`);
      }
      setAnalyses((state) => ({ ...state, [paragraph]: data }));
      setAnalysisStatus((state) => {
        const next = { ...state };
        delete next[paragraph];
        return next;
      });
    } catch {
      setAnalysisStatus((state) => ({ ...state, [paragraph]: "error" }));
    }
  }

  useEffect(() => {
    const queue = bodyParagraphs.map((source, paragraph) => ({ source, paragraph })).filter(({ source }) => source.trim());
    let cursor = 0;
    async function worker() {
      while (cursor < queue.length) {
        const { paragraph } = queue[cursor++];
        await loadAnalysis(paragraph);
      }
    }
    void Promise.all([worker(), worker()]);
    // The text id and body define this one-shot queue.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, body]);

  function retryAnalysis(paragraph: number) {
    analysisUnavailableRef.current = false;
    setNeedsApiKey(false);
    setAnalysisErrorReason(null);
    startedAnalysisRef.current.delete(paragraph);
    void loadAnalysis(paragraph);
  }

  async function loadParagraphTranslation(paragraph: number) {
    if (paragraphTranslations[paragraph] || paragraphTranslationStatus[paragraph] === "loading") return;
    setParagraphTranslationStatus((state) => ({ ...state, [paragraph]: "loading" }));
    try {
      const response = await fetch(`/api/texts/${id}/analysis`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paragraph, kind: "paragraph_translation" }),
      });
      const data = await response.json() as { translation?: string; error?: string; code?: string };
      if (!response.ok || !data.translation) {
        if (data.code === "API_KEY_REQUIRED") setNeedsApiKey(true);
        throw new Error(data.error ?? `HTTP ${response.status}`);
      }
      setParagraphTranslations((state) => ({ ...state, [paragraph]: data.translation as string }));
      setParagraphTranslationStatus((state) => {
        const next = { ...state };
        delete next[paragraph];
        return next;
      });
    } catch {
      setParagraphTranslationStatus((state) => ({ ...state, [paragraph]: "error" }));
    }
  }

  function display(s: string): string {
    return prefs.traditional && converter ? converter(s) : s;
  }

  function segmentFullyKnown(surface: string): boolean {
    let hasHanzi = false;
    for (const ch of surface) {
      if (!CJK_RE.test(ch)) continue;
      hasHanzi = true;
      if (!knownSet.has(ch)) return false;
    }
    return hasHanzi;
  }

  async function selectWord(seg: ReaderSegment, contextualGloss: string | null = null, sourceSentence?: string) {
    const reqId = ++reqIdRef.current;
    const hanziChars = [...seg.surface].filter((c) => CJK_RE.test(c));
    const initialComponents: ComponentWord[] | undefined =
      hanziChars.length > 1
        ? hanziChars.map((ch) => ({
            surface: ch,
            pinyin: null,
            contextualGloss: null,
            defs: null,
          }))
        : undefined;

    const sel: Selection = {
      surface: seg.surface,
      pinyin: seg.pinyin,
      contextualGloss,
      sourceSentence,
      contextual: contextualGloss !== null,
      components: initialComponents,
    };
    setSelection(sel);
    setCurrentQ(sel.surface);
    setLookup(null);
    setLoadingLookup(true);
    setTranslation(null);
    setTranslating(false);
    setTransError(null);
    setCtxNgrams([]);
    setShowExamples(false);
    setExamples(null);
    setExampleError(null);
    try {
      const mainPromise = fetch(
        contextualGloss !== null
          ? `/api/lookup?w=${encodeURIComponent(sel.surface)}`
          : `/api/lookup?w=${encodeURIComponent(sel.surface)}&t=${id}&p=${seg.para}&s=${seg.seq}`
      ).then((r) => r.json() as Promise<LookupResult>);

      const uniqueChars = initialComponents
        ? Array.from(new Set(hanziChars))
        : [];
      const charPromise = initialComponents
        ? Promise.all(
            uniqueChars.map(async (ch) => {
              try {
                const res = await fetch(`/api/lookup?w=${encodeURIComponent(ch)}`);
                const d = (await res.json()) as LookupResult;
                const first = d.exact?.[0];
                return [
                  ch,
                  {
                    pinyin: first?.pinyin ?? null,
                    defs: first?.defs?.slice(0, 2) ?? ([] as string[]),
                  },
                ] as const;
              } catch {
                return [ch, { pinyin: null, defs: [] as string[] }] as const;
              }
            })
          )
        : Promise.resolve([]);

      const [data, charEntries] = await Promise.all([mainPromise, charPromise]);
      if (reqIdRef.current === reqId) {
        setLookup(data);
        if (data.ngrams && contextualGloss === null) setCtxNgrams(data.ngrams);
        if (initialComponents && charEntries.length > 0) {
          const charMap = new Map<string, { pinyin: string | null; defs: string[] }>(charEntries);
          setSelection((prev) => {
            if (!prev || prev.surface !== seg.surface) return prev;
            return {
              ...prev,
              components: initialComponents.map((c) => {
                const info = charMap.get(c.surface);
                return {
                  ...c,
                  pinyin: info?.pinyin ?? null,
                  defs: info?.defs ?? [],
                };
              }),
            };
          });
        }
      }
    } catch {
      if (reqIdRef.current === reqId)
        setLookup({ exact: [], related: [] });
    } finally {
      if (reqIdRef.current === reqId) setLoadingLookup(false);
    }
  }

  async function selectPhrase(
    words: Array<ReaderSegment | ReadingSegment>,
    sourceSentence?: string
  ) {
    const reqId = ++reqIdRef.current;
    const combinedSurface = words.map((w) => w.surface).join("");
    const combinedPinyin =
      words
        .map((w) => w.pinyin)
        .filter((p): p is string => Boolean(p))
        .join(" ") || null;

    const initialComponents: ComponentWord[] = words.map((w) => ({
      surface: w.surface,
      pinyin: w.pinyin,
      contextualGloss: "contextualGloss" in w ? w.contextualGloss : null,
      defs: null,
    }));

    setSelection({
      surface: combinedSurface,
      pinyin: combinedPinyin,
      contextualGloss: null,
      sourceSentence,
      contextual: false,
      components: initialComponents,
    });
    setCurrentQ(combinedSurface);
    setLookup(null);
    setLoadingLookup(true);
    setTranslation(null);
    setTranslating(false);
    setTransError(null);
    setCtxNgrams([]);
    setShowExamples(false);
    setExamples(null);
    setExampleError(null);

    const uniqueWords = Array.from(new Set(words.map((w) => w.surface)));

    const combinedPromise = fetch(`/api/lookup?w=${encodeURIComponent(combinedSurface)}`)
      .then((r) => r.json() as Promise<LookupResult>)
      .catch(() => ({ exact: [], related: [] }) as LookupResult);

    const componentPromises = Promise.all(
      uniqueWords.map(async (w) => {
        try {
          const res = await fetch(`/api/lookup?w=${encodeURIComponent(w)}`);
          const data = (await res.json()) as LookupResult;
          return [w, data.exact?.[0]?.defs?.slice(0, 2) ?? ([] as string[])] as const;
        } catch {
          return [w, [] as string[]] as const;
        }
      })
    );

    const [combinedData, compEntries] = await Promise.all([
      combinedPromise,
      componentPromises,
    ]);

    if (reqIdRef.current !== reqId) return;

    const defsMap = new Map<string, string[]>(compEntries);
    setLookup(combinedData);
    setLoadingLookup(false);
    setSelection((prev) => {
      if (!prev || prev.surface !== combinedSurface) return prev;
      return {
        ...prev,
        components: initialComponents.map((c) => ({
          ...c,
          defs: defsMap.get(c.surface) ?? [],
        })),
      };
    });
  }

  useEffect(() => {
    dragRangeRef.current = dragRange;
  }, [dragRange]);

  useEffect(() => {
    function onPointerMove(e: PointerEvent) {
      const current = dragRangeRef.current;
      if (!current) return;
      const el = document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest?.("[data-group][data-idx]");
      if (!(el instanceof HTMLElement)) return;
      if (el.dataset.group !== current.groupKey) return;
      const nextIdx = Number(el.dataset.idx);
      if (!Number.isInteger(nextIdx) || nextIdx === current.endIdx) return;
      setDragRange((prev) => (prev ? { ...prev, endIdx: nextIdx } : prev));
    }

    function onPointerUp() {
      const current = dragRangeRef.current;
      if (!current) return;
      const minIdx = Math.min(current.startIdx, current.endIdx);
      const maxIdx = Math.max(current.startIdx, current.endIdx);
      const words = current.items
        .slice(minIdx, maxIdx + 1)
        .filter((it) => it.type === "hanzi" || it.type === "word");

      setDragRange(null);

      if (words.length > 1) {
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 60);
        void selectPhrase(words, current.sourceSentence);
      }
    }

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, []);

  async function pickNgram(text: string) {
    const reqId = ++reqIdRef.current;
    setCurrentQ(text);
    setLoadingLookup(true);
    setTranslation(null);
    setTranslating(false);
    setTransError(null);
    setShowExamples(false);
    setExamples(null);
    setExampleError(null);
    try {
      const res = await fetch(`/api/lookup?w=${encodeURIComponent(text)}`);
      const data = (await res.json()) as LookupResult;
      if (reqIdRef.current === reqId) setLookup(data);
    } catch {
      if (reqIdRef.current === reqId) setLookup({ exact: [], related: [] });
    } finally {
      if (reqIdRef.current === reqId) setLoadingLookup(false);
    }
  }

  async function toggleExamples() {
    const next = !showExamples;
    setShowExamples(next);
    if (!next || !selection) return;
    const word = currentQ || selection.surface;
    if (examples || loadingExamples) return;
    setLoadingExamples(true);
    setExampleError(null);
    try {
      const res = await fetch("/api/example", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ word }),
      });
      const data = (await res.json()) as { examples?: ExampleItem[]; error?: string };
      if (!res.ok || !data.examples) throw new Error(data.error ?? `HTTP ${res.status}`);
      setExamples(data.examples);
    } catch (err) {
      setExampleError(err instanceof Error ? err.message : "Failed to load examples");
    } finally {
      setLoadingExamples(false);
    }
  }

  async function translateSentence() {
    if (!selection) return;
    const sentence = selection.sourceSentence?.trim() || findSentenceFor(selection.surface);
    if (!sentence) return;

    const cachedT = translationCacheRef.current.get(sentence);
    if (cachedT) {
      setTranslation(cachedT);
      return;
    }

    const reqId = ++reqIdRef.current;
    setTranslating(true);
    setTransError(null);
    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sentence }),
      });
      const data = (await res.json()) as { translation?: string; error?: string };
      if (reqIdRef.current !== reqId) return;
      if (!res.ok || !data.translation) {
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }
      translationCacheRef.current.set(sentence, data.translation);
      setTranslation(data.translation);
    } catch (err) {
      if (reqIdRef.current !== reqId) return;
      setTranslation(null);
      setTransError(err instanceof Error ? err.message : "Translation failed");
    } finally {
      if (reqIdRef.current === reqId) setTranslating(false);
    }
  }

  useEffect(() => {
    const tracked = sessionStorage.getItem(`rc-tracked-${id}`);
    if (tracked) return;
    fetch("/api/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ textId: id }),
    })
      .then(() => sessionStorage.setItem(`rc-tracked-${id}`, "1"))
      .catch(() => {});
  }, [id]);

  async function saveToReview() {
    if (!selection) return;
    const word = currentQ || selection.surface;
    const sentence = selection.sourceSentence?.trim() || findSentenceFor(word);
    await fetch("/api/srs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ word, pinyin: selection.pinyin, sentence }),
    });
    setSavedWords((prev) => new Set(prev).add(word));
  }

  function findSentenceFor(word: string): string | undefined {
    for (const para of body.split(/\r?\n/)) {
      if (!para.includes(word)) continue;
      for (const part of para.split(/(?<=[。！？!?；;])/)) {
        if (part.includes(word)) return part.trim();
      }
    }
    return undefined;
  }

  function renderRt(pinyinStr: string) {
    if (prefs.toneMode === "line") {
      return pinyinStr
        .trim()
        .split(/\s+/)
        .map((syl, i) => (
          <span
            key={i}
            className="inline-flex align-middle"
          >
            {i > 0 ? "\u2009" : ""}
            <ToneContour syllable={syl} />
          </span>
        ));
    }
    if (prefs.toneMode === "color") {
      const parts = pinyinStr.split(/(\s+)/);
      return (
        <>
          {parts.map((syl, i) =>
            /^\s+$/.test(syl) ? (
              syl
            ) : (
              <span key={i} className={TONE_CLASSES[toneOf(syl)]}>
                {syl}
              </span>
            )
          )}
        </>
      );
    }
    return pinyinStr;
  }

  function renderSegments(
    items: Array<ReaderSegment | ReadingSegment>,
    paragraph: number,
    sourceSentence?: string,
    contextual = false,
    sentenceIndex?: number
  ) {
    const groupKey =
      sentenceIndex !== undefined
        ? `a-${paragraph}-${sentenceIndex}`
        : `f-${paragraph}`;

    const TRAILING_PUNCT_RE = /^[\s\u3000]*[，。、；：？！…\u2014”’」』）〉》】.,!?;:\])]+/;
    const LEADING_PUNCT_RE = /^[“‘「『（〈《【(\[]+[\s\u3000]*$/;

    const nodes: React.ReactNode[] = [];
    for (let index = 0; index < items.length; index++) {
      const item = items[index];
      const isWord = item.type === "hanzi" || item.type === "word";

      if (!isWord) {
        const nextItem = items[index + 1];
        if (
          LEADING_PUNCT_RE.test(item.surface) &&
          nextItem &&
          (nextItem.type === "hanzi" || nextItem.type === "word")
        ) {
          // Attach opening quote/bracket to the following word
          const wordBtn = renderWordButton(nextItem, index + 1);
          const afterWord = items[index + 2];
          const hasTrailing =
            afterWord &&
            afterWord.type !== "hanzi" &&
            afterWord.type !== "word" &&
            TRAILING_PUNCT_RE.test(afterWord.surface);
          nodes.push(
            <span key={`${paragraph}-${index}`} className="inline-flex items-end whitespace-nowrap">
              <span className="whitespace-pre-wrap">{item.surface}</span>
              {wordBtn}
              {hasTrailing && <span className="whitespace-pre-wrap">{afterWord.surface}</span>}
            </span>
          );
          index += hasTrailing ? 2 : 1;
          continue;
        }
        nodes.push(
          <span key={`${paragraph}-${index}`} className="whitespace-pre-wrap">
            {item.surface}
          </span>
        );
        continue;
      }

      const wordBtn = renderWordButton(item, index);
      const nextItem = items[index + 1];
      if (
        nextItem &&
        nextItem.type !== "hanzi" &&
        nextItem.type !== "word" &&
        TRAILING_PUNCT_RE.test(nextItem.surface)
      ) {
        nodes.push(
          <span key={`${paragraph}-${index}`} className="inline-flex items-end whitespace-nowrap">
            {wordBtn}
            <span className="whitespace-pre-wrap">{nextItem.surface}</span>
          </span>
        );
        index += 1;
      } else {
        nodes.push(wordBtn);
      }
    }
    return nodes;

    function renderWordButton(item: ReaderSegment | ReadingSegment, index: number) {
      const gloss = "contextualGloss" in item ? item.contextualGloss : null;
      const seg: ReaderSegment = { para: paragraph, seq: "seq" in item ? item.seq : index, surface: item.surface, type: "hanzi", pinyin: item.pinyin };
      const showRt = prefs.showPinyin && !!item.pinyin && !(prefs.hideKnown && segmentFullyKnown(item.surface));
      const syllables = item.pinyin?.trim().split(/\s+/) ?? [];
      const chars = [...display(item.surface)];
      const perCharLines = prefs.toneMode === "line" && showRt && chars.length > 1 && syllables.length === chars.length;
      const dimClass = prefs.hideKnown && segmentFullyKnown(item.surface) ? "opacity-90" : "";
      const wordKey =
        sentenceIndex !== undefined
          ? `a-${paragraph}-${sentenceIndex}-${index}`
          : `f-${paragraph}-${index}`;
      const isSpeaking = voice.state.activeWordKey === wordKey;
      const isDragged =
        dragRange !== null &&
        dragRange.groupKey === groupKey &&
        index >= Math.min(dragRange.startIdx, dragRange.endIdx) &&
        index <= Math.max(dragRange.startIdx, dragRange.endIdx);

      return (
        <button
          type="button"
          key={`${paragraph}-${index}`}
          data-word-key={wordKey}
          data-group={groupKey}
          data-idx={index}
          className={`font-hanzi hz-word-btn cursor-pointer ${dimClass} ${isDragged ? "hz-word-selected" : ""} ${isSpeaking ? "hz-word-speaking" : ""}`}
          onPointerDown={() => {
            setDragRange({
              groupKey,
              items,
              sourceSentence,
              contextual,
              startIdx: index,
              endIdx: index,
            });
          }}
          onClick={(event) => {
            event.stopPropagation();
            if (suppressClickRef.current) return;
            void selectWord(seg, contextual ? gloss : null, sourceSentence);
          }}
          aria-label={`Look up ${item.surface}`}
        >
          {perCharLines ? chars.map((char, charIndex) => (
            <ruby key={charIndex} className="hz-word">{char}<rt><ToneContour syllable={syllables[charIndex]} /></rt></ruby>
          )) : (
            <ruby className="hz-word">{display(item.surface)}{showRt ? <rt>{renderRt(item.pinyin as string)}</rt> : null}</ruby>
          )}
        </button>
      );
    }
  }

  const activeWord = currentQ || selection?.surface || "";
  const activeParticle = activeWord ? getParticleNote(activeWord) : null;

  return (
    <main className="timmy-main timmy-shell max-w-4xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <Link
            href="/library"
            className="inline-flex items-center gap-1.5 text-xs font-medium hover:underline underline-offset-4"
            style={{ color: "var(--fg-2)" }}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="scale-x-[-1]"
            >
              <circle cx="6.5" cy="12" r="1.8" fill="currentColor" fillOpacity="0.24" stroke="none" />
              <path d="M7.5 12h10.25" />
              <path d="M13.5 7.75C15.1 9.6 16.7 11 18.25 12c-1.55 1-3.15 2.4-4.75 4.25" />
            </svg>
            <span>Back to Library</span>
          </Link>
          <h1 className="font-hanzi text-2xl sm:text-3xl font-semibold truncate">
            {display(title)}
          </h1>
          <p className="text-xs tabular-nums" style={{ color: "var(--fg-2)" }}>
            {hanziCount} characters, tap a word or hold and drag across words to combine
          </p>
        </div>

        <div className="flex max-w-full flex-wrap items-center gap-x-4 gap-y-2 text-xs select-none">
          <label className="timmy-check-label">
            <input
              type="checkbox"
              checked={prefs.showPinyin}
              onChange={(e) => setPref("showPinyin", e.target.checked)}
            />
            <span style={{ color: "var(--fg-1)" }}>Show pinyin</span>
          </label>

          <label
            className="timmy-check-label"
            title="Hide pinyin above characters you already know"
          >
            <input
              type="checkbox"
              checked={prefs.hideKnown}
              onChange={(e) => setPref("hideKnown", e.target.checked)}
            />
            <span style={{ color: "var(--fg-1)" }}>Hide known</span>
          </label>

          <label className="timmy-check-label" title="Show traditional characters">
            <input
              type="checkbox"
              checked={prefs.traditional}
              onChange={(e) => setPref("traditional", e.target.checked)}
            />
            <span style={{ color: "var(--fg-1)" }}>Traditional</span>
          </label>

          <div className="flex items-center gap-2" title="Tone display: off / color-coded / contour lines">
            <span style={{ color: "var(--fg-2)" }}>Tones</span>
            <div role="tablist" aria-label="Tone display" className="timmy-pill-dock">
              {(
                [
                  ["off", "Off", "No tone styling"],
                  ["color", "Colors", "Color-coded tones"],
                  ["line", "Contours", "Tone contour lines"],
                ] as const
              ).map(([mode, label, modeTitle]) => (
                <button
                  key={mode}
                  type="button"
                  role="tab"
                  aria-selected={prefs.toneMode === mode}
                  onClick={() => setPref("toneMode", mode)}
                  title={modeTitle}
                  className="timmy-pill-tab text-xs"
                  style={{ minHeight: "30px", paddingInline: "0.625rem" }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {needsApiKey && (
        <p className="timmy-alert text-xs" role="status">
          AI sentence analysis is off{analysisErrorReason ? ` (${analysisErrorReason})` : "."} The local reader, pinyin, dictionary, and audio remain available.{" "}
          <Link href="/settings" className="underline underline-offset-4 font-medium" style={{ color: "var(--accent)" }}>
            Update API key in Settings
          </Link>
          .
        </p>
      )}

      <article
        className="timmy-card font-hanzi text-[1.75rem] leading-[2.35] sm:text-[2.4rem] sm:leading-[2.5] px-4 sm:px-10 py-6 sm:py-9"
        onClick={() => {
          if (suppressClickRef.current) return;
          setSelection(null);
        }}
      >
        {bodyParagraphs.map((source, paragraph) => {
          const analysis = analyses[paragraph];
          const status = analysisStatus[paragraph];
          return (
            <section key={paragraph} className={paragraph > 0 ? "mt-7" : ""} aria-label={`Paragraph ${paragraph + 1}`}>
              {analysis ? analysis.sentences.map((sentence, sentenceIndex) => (
                <div key={sentenceIndex} className={sentenceIndex > 0 ? "mt-4" : ""}>
                  <p>{renderSegments(sentence.segments, paragraph, sentence.source, true, sentenceIndex)}</p>
                  <p className="font-sans mt-1.5 text-sm leading-relaxed" style={{ color: "var(--fg-2)" }}>
                    {sentence.translation}
                  </p>
                </div>
              )) : (
                <p className={source ? "" : "min-h-4"}>{renderSegments(fallbackParagraphs.get(paragraph) ?? [], paragraph)}</p>
              )}

              {!analysis && source.trim() && (
                <div className="font-sans mt-2 flex items-center gap-2 text-xs" style={{ color: "var(--fg-2)" }} role="status">
                  {status === "loading" && <span>Analyzing context…</span>}
                  {status === "error" && !needsApiKey && (
                    <>
                      <span>Context analysis unavailable.</span>
                      <button
                        type="button"
                        className="underline underline-offset-4 font-medium cursor-pointer"
                        style={{ color: "var(--accent)" }}
                        onClick={() => retryAnalysis(paragraph)}
                      >
                        Retry
                      </button>
                    </>
                  )}
                </div>
              )}

              {analysis && analysis.sentences.length > 1 && (
                <details
                  className="timmy-details font-sans mt-3 text-sm"
                  onToggle={(event) => {
                    if (event.currentTarget.open) void loadParagraphTranslation(paragraph);
                  }}
                >
                  <summary>
                    <span className="text-xs" style={{ color: "var(--fg-2)" }}>Full paragraph meaning</span>
                    <SelectArcChevron />
                  </summary>
                  <div className="timmy-details-body">
                    {paragraphTranslationStatus[paragraph] === "loading" && (
                      <p className="text-xs" style={{ color: "var(--fg-2)" }} role="status">
                        Translating paragraph…
                      </p>
                    )}
                    {paragraphTranslationStatus[paragraph] === "error" && (
                      <p className="text-xs" style={{ color: "var(--status-err)" }}>
                        Translation unavailable.{" "}
                        <button
                          type="button"
                          className="underline underline-offset-2 cursor-pointer"
                          onClick={() => {
                            setParagraphTranslationStatus((state) => {
                              const next = { ...state };
                              delete next[paragraph];
                              return next;
                            });
                            void loadParagraphTranslation(paragraph);
                          }}
                        >
                          Retry
                        </button>
                      </p>
                    )}
                    {paragraphTranslations[paragraph] && (
                      <p className="leading-relaxed" style={{ color: "var(--fg-1)" }}>
                        {paragraphTranslations[paragraph]}
                      </p>
                    )}
                  </div>
                </details>
              )}
            </section>
          );
        })}
      </article>

      <div className="timmy-card-tonal flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-xs font-medium" style={{ color: "var(--accent)" }}>
            Finished reading
          </div>
          {nextText ? (
            <div className="font-hanzi text-lg font-medium truncate mt-0.5">
              {display(nextText.title)}
            </div>
          ) : (
            <p className="text-sm mt-0.5" style={{ color: "var(--fg-1)" }}>
              You reached the end of your library.
            </p>
          )}
        </div>
        {nextText ? (
          <Link
            href={`/read/${nextText.id}`}
            className="timmy-btn timmy-btn-primary shrink-0"
          >
            <span>Next story</span>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="timmy-btn-trailing-arrow"
            >
              <circle cx="6.5" cy="12" r="1.8" fill="currentColor" fillOpacity="0.24" stroke="none" />
              <path d="M7.5 12h10.25" />
              <path d="M13.5 7.75C15.1 9.6 16.7 11 18.25 12c-1.55 1-3.15 2.4-4.75 4.25" />
            </svg>
          </Link>
        ) : (
          <Link
            href="/library"
            className="timmy-btn timmy-btn-primary shrink-0"
          >
            <span>Back to Library</span>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="timmy-btn-trailing-arrow"
            >
              <circle cx="6.5" cy="12" r="1.8" fill="currentColor" fillOpacity="0.24" stroke="none" />
              <path d="M7.5 12h10.25" />
              <path d="M13.5 7.75C15.1 9.6 16.7 11 18.25 12c-1.55 1-3.15 2.4-4.75 4.25" />
            </svg>
          </Link>
        )}
      </div>

      <dialog
        ref={sheetRef}
        className="timmy-dialog timmy-frosted-glass"
        onClose={() => setSelection(null)}
        aria-label={selection ? `Meaning of ${selection.surface}` : "Word lookup"}
      >
        {selection && (
          <div className="p-4 sm:p-6 space-y-4 max-h-[82dvh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-hanzi text-3xl font-semibold break-all leading-snug">
                  {display(activeWord)}
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-1">
                  <span className="text-sm font-medium" style={{ color: "var(--accent)" }}>
                    {(currentQ === selection.surface ? selection.pinyin : lookup?.exact?.[0]?.pinyin) ?? ""}
                  </span>
                  {lookup?.exact && lookup.exact.length > 1 && (
                    <span className="timmy-status-pill">
                      +{lookup.exact.length - 1} more senses
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {voice.state.supported && (
                  <button
                    type="button"
                    onClick={() => voice.speakSingleWord(display(activeWord))}
                    aria-label={`Pronounce ${activeWord}`}
                    title="Pronounce word"
                    className="timmy-btn timmy-btn-ghost timmy-btn-sm"
                    style={{ color: "var(--accent)" }}
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path
                        d="M8.5 7.4c0-1.1 1.2-1.75 2.15-1.18l7.3 4.6c.9.56.9 1.8 0 2.36l-7.3 4.6c-.95.57-2.15-.08-2.15-1.18V7.4Z"
                        fill="currentColor"
                        fillOpacity="0.22"
                      />
                    </svg>
                    <span className="text-xs">Listen</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelection(null)}
                  aria-label="Close"
                  className="timmy-btn timmy-btn-ghost timmy-btn-sm shrink-0"
                  style={{ color: "var(--fg-2)" }}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M6.75 6.75 17.25 17.25" />
                    <path d="M17.25 6.75 6.75 17.25" />
                  </svg>
                </button>
              </div>
            </div>

            {selection.contextualGloss && currentQ === selection.surface && (
              <div className="pb-3" style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                <div className="text-xs font-medium" style={{ color: "var(--accent)" }}>
                  Meaning here
                </div>
                <p className="mt-0.5 text-base leading-relaxed">{selection.contextualGloss}</p>
              </div>
            )}

            {selection.components && selection.components.length > 1 && (
              <div className="space-y-2 pb-3" style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium" style={{ color: "var(--fg-2)" }}>
                    {selection.components.every((c) => [...c.surface].length === 1) && [...selection.surface].length === selection.components.length
                      ? "Character-by-character breakdown"
                      : "Word-by-word breakdown"}
                  </span>
                  {currentQ !== selection.surface && (
                    <button
                      type="button"
                      onClick={() => void pickNgram(selection.surface)}
                      className="timmy-chip font-hanzi text-xs"
                      style={{ minHeight: "30px", paddingInline: "0.625rem" }}
                    >
                      Back to {display(selection.surface)}
                    </button>
                  )}
                </div>
                <div className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                  {selection.components.map((comp, idx) => (
                    <button
                      key={`${comp.surface}-${idx}`}
                      type="button"
                      onClick={() => void pickNgram(comp.surface)}
                      className="w-full text-left py-2 px-2 rounded-lg transition-colors flex items-baseline justify-between gap-3 cursor-pointer hover:bg-[var(--glass-well)]"
                    >
                      <div className="flex items-baseline gap-2 shrink-0">
                        <span className="font-hanzi text-base font-semibold">
                          {display(comp.surface)}
                        </span>
                        {comp.pinyin && (
                          <span className="text-xs font-medium" style={{ color: "var(--accent)" }}>
                            {comp.pinyin}
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-right leading-snug" style={{ color: "var(--fg-1)" }}>
                        {comp.contextualGloss ||
                          (comp.defs && comp.defs.length > 0
                            ? comp.defs.join("; ")
                            : null) ||
                          (comp.defs === null ? "Loading…" : "No entry")}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {ctxNgrams.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-medium" style={{ color: "var(--fg-2)" }}>
                  Longer phrases here
                </div>
                <div className="flex flex-wrap gap-2">
                  {ctxNgrams.map((g) => (
                    <button
                      key={g.text}
                      type="button"
                      onClick={() => void pickNgram(g.text)}
                      title={`${g.pinyin}, ${g.gloss}`}
                      aria-pressed={currentQ === g.text}
                      className="timmy-chip font-hanzi"
                      style={{ minHeight: "36px", paddingInline: "0.75rem" }}
                    >
                      <span>{display(g.text)}</span>
                      <span className="text-xs opacity-70 tabular-nums">{g.n} chars</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className={`grid gap-2.5 ${selection.contextual ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"}`}>
              <button
                type="button"
                onClick={() => void saveToReview()}
                disabled={savedWords.has(activeWord)}
                className={`timmy-btn ${savedWords.has(activeWord) ? "timmy-btn-secondary" : "timmy-btn-primary"}`}
              >
                {savedWords.has(activeWord) ? "Saved to review" : "Save to review"}
              </button>
              {!selection.contextual && (
                <button
                  type="button"
                  onClick={() => void translateSentence()}
                  disabled={translating || !findSentenceFor(selection.surface)}
                  className="timmy-btn timmy-btn-secondary"
                >
                  {translating ? "Translating…" : "Translate sentence"}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => void toggleExamples()}
              disabled={loadingExamples}
              className="timmy-btn timmy-btn-ghost w-full text-xs"
              style={{ border: "1px solid var(--border-subtle)" }}
            >
              {showExamples ? "Hide example sentences" : "Show AI examples"}
            </button>

            {showExamples && (
              <div className="timmy-alert space-y-2.5">
                {loadingExamples && (
                  <p className="text-xs" style={{ color: "var(--fg-2)" }}>
                    Generating example sentences…
                  </p>
                )}
                {exampleError && (
                  <p className="text-xs" style={{ color: "var(--status-err)" }}>{exampleError}</p>
                )}
                {examples?.map((ex, i) => (
                  <div key={i} className="space-y-0.5">
                    <div className="font-hanzi text-base leading-snug">{ex.zh}</div>
                    {ex.pinyin && (
                      <div className="text-xs" style={{ color: "var(--fg-2)" }}>{ex.pinyin}</div>
                    )}
                    <div className="text-xs italic" style={{ color: "var(--fg-1)" }}>
                      {ex.en}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeParticle && (
              <div className="timmy-alert space-y-1.5">
                <div className="text-xs font-medium" style={{ color: "var(--accent)" }}>
                  Grammar note: {activeParticle.label} ({activeParticle.pinyin})
                </div>
                <p className="text-xs leading-relaxed">{activeParticle.note}</p>
                <ul className="space-y-1 pt-0.5">
                  {activeParticle.examples.map((ex, i) => (
                    <li key={i} className="text-xs">
                      <span className="font-hanzi">{ex.zh}</span>{" "}
                      <span style={{ color: "var(--fg-2)" }}>{ex.en}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {transError && (
              <p className="timmy-alert-err text-xs">
                {transError}
              </p>
            )}

            {translation && (
              <div className="timmy-alert space-y-1">
                <div className="text-xs font-medium" style={{ color: "var(--accent)" }}>
                  Sentence translation
                </div>
                <div className="font-hanzi text-xs break-all" style={{ color: "var(--fg-2)" }}>
                  {findSentenceFor(selection.surface)}
                </div>
                <p className="text-sm leading-relaxed">{translation}</p>
              </div>
            )}

            <div className="space-y-2 text-sm">
              {loadingLookup && (
                <p className="text-xs" style={{ color: "var(--fg-2)" }}>Looking up…</p>
              )}
              {!loadingLookup && lookup?.exact?.length === 0 && !lookup?.related?.length && (
                <p className="text-xs" style={{ color: "var(--fg-2)" }}>
                  No dictionary entry found.
                </p>
              )}
              {lookup && ((lookup.exact?.length ?? 0) > 0 || (lookup.related?.length ?? 0) > 0) && (
                <details className="timmy-details" open={!selection.contextual}>
                  <summary>
                    <span className="text-xs font-medium" style={{ color: "var(--fg-1)" }}>
                      Dictionary definitions
                    </span>
                    <SelectArcChevron />
                  </summary>
                  <div className="timmy-details-body space-y-3">
                    {lookup.exact && lookup.exact.length > 0 && (
                      <ul className="space-y-2.5">
                        {lookup.exact.map((entry, i) => (
                          <li
                            key={i}
                            className="pb-2"
                            style={{
                              borderBottom: i < (lookup.exact?.length ?? 0) - 1 ? "1px solid var(--border-subtle)" : "none",
                            }}
                          >
                            <div className="text-xs" style={{ color: "var(--fg-2)" }}>
                              {entry.traditional !== entry.simplified ? `${entry.traditional} ` : ""}
                              {entry.pinyin}
                            </div>
                            {entry.defs.map((definition, j) => (
                              <div key={j} className="leading-relaxed mt-0.5">{definition}</div>
                            ))}
                          </li>
                        ))}
                      </ul>
                    )}
                    {lookup.related && lookup.related.length > 0 && (
                      <div className="space-y-2 pt-1">
                        <div className="text-xs font-medium" style={{ color: "var(--fg-2)" }}>
                          Related words
                        </div>
                        <ul className="space-y-2">
                          {lookup.related.map(({ surface, entries }) => (
                            <li
                              key={surface}
                              className="pb-2"
                              style={{ borderBottom: "1px solid var(--border-subtle)" }}
                            >
                              <span className="font-hanzi text-base font-medium">{display(surface)}</span>{" "}
                              <span className="text-xs" style={{ color: "var(--fg-2)" }}>{entries[0]?.pinyin}</span>
                              {entries.slice(0, 2).map((entry, j) => (
                                <div key={j} className="text-xs leading-relaxed mt-0.5" style={{ color: "var(--fg-1)" }}>
                                  {entry.defs[0]}
                                </div>
                              ))}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </details>
              )}
            </div>
          </div>
        )}
      </dialog>

      {/* Frosted Perspex Voice Transport Bar */}
      <div
        className="sticky bottom-4 z-30 flex justify-center pointer-events-none"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        <div
          className="timmy-frosted-glass timmy-voice-bar pointer-events-auto w-full max-w-2xl rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2"
          role="region"
          aria-label="Voice reading controls"
        >
          {!voice.state.supported ? (
            <p className="text-xs" style={{ color: "var(--fg-2)" }}>
              Voice playback is unavailable in this browser.
            </p>
          ) : (
            <>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={voice.back}
                  disabled={voice.state.totalSentences === 0}
                  aria-label="Previous sentence"
                  title="Previous sentence"
                  className="timmy-btn timmy-btn-secondary timmy-btn-sm"
                  style={{ minWidth: "40px", paddingInline: "0.625rem" }}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M6.5 6.5v11" />
                    <path
                      d="M17.5 7.4c0-1.1-1.2-1.75-2.15-1.18l-6.3 4.6c-.9.56-.9 1.8 0 2.36l6.3 4.6c.95.57 2.15-.08 2.15-1.18V7.4Z"
                      fill="currentColor"
                      fillOpacity="0.2"
                    />
                  </svg>
                </button>

                <button
                  type="button"
                  onClick={voice.togglePlayPause}
                  disabled={voice.state.totalSentences === 0}
                  aria-label={voice.state.status === "playing" ? "Pause reading" : "Play reading"}
                  aria-pressed={voice.state.status === "playing"}
                  className="timmy-btn timmy-btn-primary timmy-btn-sm"
                  style={{ minWidth: "92px" }}
                >
                  <span className="timmy-icon-swap" aria-hidden="true">
                    <svg
                      className="icon-primary"
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path
                        d="M8.5 7.4c0-1.1 1.2-1.75 2.15-1.18l7.3 4.6c.9.56.9 1.8 0 2.36l-7.3 4.6c-.95.57-2.15-.08-2.15-1.18V7.4Z"
                        fill="currentColor"
                        fillOpacity="0.22"
                      />
                    </svg>
                    <svg
                      className="icon-alt"
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="7.25" y="6" width="3.5" height="12" rx="1.75" fill="currentColor" fillOpacity="0.24" />
                      <rect x="13.25" y="6" width="3.5" height="12" rx="1.75" fill="currentColor" fillOpacity="0.24" />
                    </svg>
                  </span>
                  <span>
                    {voice.state.status === "playing"
                      ? "Pause"
                      : voice.state.status === "paused"
                        ? "Resume"
                        : "Listen"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={voice.forward}
                  disabled={voice.state.totalSentences === 0}
                  aria-label="Next sentence"
                  title="Next sentence"
                  className="timmy-btn timmy-btn-secondary timmy-btn-sm"
                  style={{ minWidth: "40px", paddingInline: "0.625rem" }}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M17.5 6.5v11" />
                    <path
                      d="M6.5 7.4c0-1.1 1.2-1.75 2.15-1.18l6.3 4.6c.9.56.9 1.8 0 2.36l-6.3 4.6c-.95.57-2.15-.08-2.15-1.18V7.4Z"
                      fill="currentColor"
                      fillOpacity="0.2"
                    />
                  </svg>
                </button>

                {voice.state.status !== "idle" && (
                  <button
                    type="button"
                    onClick={voice.stop}
                    aria-label="Stop reading"
                    title="Stop"
                    className="timmy-btn timmy-btn-ghost timmy-btn-sm"
                    style={{ color: "var(--fg-2)" }}
                  >
                    Stop
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3 w-full sm:w-auto sm:flex-1 sm:min-w-[180px] sm:max-w-xs order-3 sm:order-2">
                <label
                  htmlFor="voice-speed-slider"
                  className="text-xs font-medium shrink-0"
                  style={{ color: "var(--fg-2)" }}
                >
                  Speed
                </label>
                <input
                  ref={speedSliderRef}
                  id="voice-speed-slider"
                  type="range"
                  min={0.5}
                  max={1.75}
                  step={0.05}
                  value={voice.state.rate}
                  onChange={(e) => voice.setRate(Number(e.target.value))}
                  aria-label="Playback speed"
                />
                <span
                  className="text-xs font-semibold tabular-nums shrink-0 w-10 text-right"
                  style={{ color: "var(--fg-0)" }}
                >
                  {voice.state.rate.toFixed(2).replace(/\.?0+$/, "")}x
                </span>
              </div>

              <div className="text-xs tabular-nums shrink-0 ml-auto sm:ml-0 order-2 sm:order-3" style={{ color: "var(--fg-2)" }}>
                {voice.state.totalSentences > 0
                  ? `${voice.state.sentenceIndex + 1} / ${voice.state.totalSentences}`
                  : "0 / 0"}
              </div>
            </>
          )}
          {voice.state.error && (
            <p className="w-full text-xs" style={{ color: "var(--status-err)" }} role="alert">
              {voice.state.error}
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
