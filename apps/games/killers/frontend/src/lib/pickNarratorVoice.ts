import type { Lang } from "../../../shared/types";
import type { AudioCue } from "../../../shared/constants";

/** Prefer natural neural / premium system voices over the default robot. */
const EN_PREFERENCE = [
  "Samantha",
  "Daniel",
  "Google US English",
  "Google UK English Male",
  "Microsoft Guy Online",
  "Microsoft David",
  "Alex",
  "Moira",
  "Karen",
];

const ZH_PREFERENCE = [
  "Ting-Ting",
  "Tingting",
  "Sin-Ji",
  "Google 普通话（中国大陆）",
  "Google 粤語（香港）",
  "Microsoft Yaoyao",
  "Microsoft Xiaoxiao",
  "Mei-Jia",
  "Li-Mu",
];

let voicesReady: Promise<SpeechSynthesisVoice[]> | null = null;

export function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === "undefined" || !window.speechSynthesis) {
    return Promise.resolve([]);
  }
  if (!voicesReady) {
    voicesReady = new Promise((resolve) => {
      const grab = () => window.speechSynthesis.getVoices();
      const existing = grab();
      if (existing.length) {
        resolve(existing);
        return;
      }
      const onChange = () => {
        const list = grab();
        if (list.length) {
          window.speechSynthesis.removeEventListener("voiceschanged", onChange);
          resolve(list);
        }
      };
      window.speechSynthesis.addEventListener("voiceschanged", onChange);
      // Fallback if voiceschanged never fires
      window.setTimeout(() => {
        window.speechSynthesis.removeEventListener("voiceschanged", onChange);
        resolve(grab());
      }, 750);
    });
  }
  return voicesReady;
}

function scoreVoice(v: SpeechSynthesisVoice, lang: Lang): number {
  const prefs = lang === "zh" ? ZH_PREFERENCE : EN_PREFERENCE;
  const langPrefix = lang === "zh" ? "zh" : "en";
  let score = 0;
  if (!v.lang.toLowerCase().startsWith(langPrefix)) return -1;
  const name = v.name;
  const idx = prefs.findIndex(
    (p) => name === p || name.includes(p) || p.includes(name),
  );
  if (idx >= 0) score += 100 - idx;
  if (v.localService) score += 5;
  // Prefer non-"compact" / enhanced voices when labeled
  if (/enhanced|premium|neural|online/i.test(name)) score += 15;
  if (/compact/i.test(name)) score -= 20;
  return score;
}

export async function pickNarratorVoice(
  lang: Lang,
): Promise<SpeechSynthesisVoice | null> {
  const voices = await loadVoices();
  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -1;
  for (const v of voices) {
    const s = scoreVoice(v, lang);
    if (s > bestScore) {
      bestScore = s;
      best = v;
    }
  }
  return best;
}

/** Cue-specific delivery — still constrained by browser TTS, but less flat. */
export function deliveryForCue(cue: AudioCue): {
  rate: number;
  pitch: number;
} {
  if (
    cue.includes("sleep") ||
    cue === "night_start" ||
    cue === "peaceful_night"
  ) {
    return { rate: 0.82, pitch: 0.85 };
  }
  if (
    cue === "knight_duel" ||
    cue === "death_announce" ||
    cue === "vote_eliminated"
  ) {
    return { rate: 0.95, pitch: 1.05 };
  }
  if (
    cue === "vote_start" ||
    cue === "vote_nobody" ||
    cue === "game_over" ||
    cue === "game_over_good" ||
    cue === "game_over_evil"
  ) {
    return { rate: 0.88, pitch: 0.9 };
  }
  return { rate: 0.86, pitch: 0.92 };
}
