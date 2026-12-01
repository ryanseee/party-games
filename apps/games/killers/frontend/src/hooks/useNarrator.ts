import { useCallback, useEffect, useRef } from "react";
import type { Lang } from "../../../shared/types";
import { NARRATOR_TEXT, type AudioCue } from "../../../shared/constants";
import type { NarratorPart } from "../lib/narratorLines";
import {
  deliveryForCue,
  loadVoices,
  pickNarratorVoice,
} from "../lib/pickNarratorVoice";

type QueueItem = {
  seq: number;
  lang: Lang;
  cue?: string;
  text?: string;
  speakNumber?: number;
};

/** Gap between full lines that belong to the same audioSeq batch. */
const CUE_GAP_MS = 2000;
/** Tight gap when stitching a seat number into a sentence. */
const STITCH_GAP_MS = 80;

/**
 * Host narrator: plays cues sequentially and reports when a seq batch finishes
 * so the server can advance phase only after narration completes.
 */
export function useNarrator(
  lang: Lang,
  enabled: boolean,
  onSeqComplete?: (seq: number) => void,
) {
  const queueRef = useRef<QueueItem[]>([]);
  const playingRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastSeqRef = useRef(0);
  const langRef = useRef(lang);
  const enabledRef = useRef(enabled);
  const onSeqCompleteRef = useRef(onSeqComplete);
  const pumpTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeSeqRef = useRef(0);

  langRef.current = lang;
  enabledRef.current = enabled;
  onSeqCompleteRef.current = onSeqComplete;

  const clearPumpTimer = () => {
    if (pumpTimerRef.current) {
      clearTimeout(pumpTimerRef.current);
      pumpTimerRef.current = null;
    }
  };

  const stopCurrent = useCallback(() => {
    clearPumpTimer();
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    playingRef.current = false;
  }, []);

  const stopAll = useCallback(() => {
    queueRef.current = [];
    activeSeqRef.current = 0;
    stopCurrent();
  }, [stopCurrent]);

  const speakText = useCallback(
    (text: string, cue: string, itemLang: Lang, finish: () => void) => {
      if (!text || !window.speechSynthesis) {
        finish();
        return;
      }
      void (async () => {
        const voice = await pickNarratorVoice(itemLang);
        if (!enabledRef.current) {
          finish();
          return;
        }
        const delivery = deliveryForCue(
          (cue in NARRATOR_TEXT ? cue : "day_break") as AudioCue,
        );
        const u = new SpeechSynthesisUtterance(text);
        if (voice) {
          u.voice = voice;
          u.lang = voice.lang;
        } else {
          u.lang = itemLang === "zh" ? "zh-CN" : "en-US";
        }
        u.rate = delivery.rate;
        u.pitch = delivery.pitch;
        u.onend = finish;
        u.onerror = finish;
        window.setTimeout(() => {
          if (!enabledRef.current) {
            finish();
            return;
          }
          window.speechSynthesis.speak(u);
        }, 60);
      })();
    },
    [],
  );

  const playMp3 = useCallback(
    (cue: string, itemLang: Lang, fallbackText: string | undefined, finish: () => void) => {
      const src = `/audio/${itemLang}/${cue}.mp3`;
      const audio = new Audio();
      audioRef.current = audio;

      let settled = false;
      const settlePlay = () => {
        if (settled) return;
        settled = true;
        finish();
      };
      const settleFail = () => {
        if (settled) return;
        settled = true;
        audioRef.current = null;
        const text =
          fallbackText ??
          NARRATOR_TEXT[cue as AudioCue]?.[itemLang] ??
          cue;
        speakText(text, cue, itemLang, finish);
      };

      audio.onended = settlePlay;
      audio.onerror = settleFail;

      const missTimer = window.setTimeout(() => {
        if (!settled && audio.readyState < 2) {
          audio.onended = null;
          audio.onerror = null;
          audio.pause();
          settleFail();
        }
      }, 600);

      audio.src = src;
      audio.play().catch(() => {
        window.clearTimeout(missTimer);
        settleFail();
      });

      audio.addEventListener(
        "playing",
        () => {
          window.clearTimeout(missTimer);
        },
        { once: true },
      );
    },
    [speakText],
  );

  const pump = useCallback(() => {
    if (playingRef.current) return;
    if (!enabledRef.current) {
      queueRef.current = [];
      return;
    }

    const next = queueRef.current.shift();
    if (!next) {
      const doneSeq = activeSeqRef.current;
      if (doneSeq > 0) {
        activeSeqRef.current = 0;
        onSeqCompleteRef.current?.(doneSeq);
      }
      return;
    }

    activeSeqRef.current = next.seq;
    playingRef.current = true;
    const finish = () => {
      playingRef.current = false;
      audioRef.current = null;
      clearPumpTimer();
      const upcoming = queueRef.current[0];
      const gap =
        next.speakNumber != null || upcoming?.speakNumber != null
          ? STITCH_GAP_MS
          : upcoming && upcoming.seq === next.seq
            ? CUE_GAP_MS
            : 0;
      if (gap <= 0) {
        pump();
        return;
      }
      pumpTimerRef.current = setTimeout(() => {
        pumpTimerRef.current = null;
        pump();
      }, gap);
    };

    if (next.speakNumber != null) {
      speakText(String(next.speakNumber), "day_break", next.lang, finish);
      return;
    }

    if (next.text && !next.cue) {
      speakText(next.text, "death_announce", next.lang, finish);
      return;
    }

    if (next.cue) {
      playMp3(next.cue, next.lang, next.text, finish);
      return;
    }

    finish();
  }, [playMp3, speakText]);

  const enqueue = useCallback(
    (parts: NarratorPart[] | null | undefined, seq?: number | null) => {
      if (!enabledRef.current) return;
      if (!parts || parts.length === 0) return;

      const n = seq ?? 0;
      if (n > 0) {
        if (n <= lastSeqRef.current) return;
        // Newer cue while still playing (e.g. host force Next): cut over
        lastSeqRef.current = n;
        stopAll();
      }

      for (const part of parts) {
        if (!part.cue && !part.text && part.speakNumber == null) {
          continue;
        }
        queueRef.current.push({
          seq: n || Date.now(),
          lang: langRef.current,
          cue: part.cue,
          text: part.text,
          speakNumber: part.speakNumber,
        });
      }

      if (queueRef.current.length > 24) {
        queueRef.current = queueRef.current.slice(-24);
      }

      pump();
    },
    [pump, stopAll],
  );

  useEffect(() => {
    if (enabled) void loadVoices();
  }, [enabled]);

  useEffect(() => {
    if (!enabled) stopAll();
  }, [enabled, stopAll]);

  useEffect(() => {
    stopAll();
  }, [lang, stopAll]);

  useEffect(() => () => stopAll(), [stopAll]);

  return { enqueue };
}
