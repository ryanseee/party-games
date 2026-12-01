import type { Lang, PlayerPublic, WinnerSide } from "../../../shared/types";
import { NARRATOR_TEXT, type AudioCue } from "../../../shared/constants";

export type NarratorPart = {
  /** MP3 cue id (played if present). */
  cue?: string;
  /** Full spoken fallback / dynamic line. */
  text?: string;
  /** Speak only this seat number via system TTS (for stitch). */
  speakNumber?: number;
};

function seatLabel(
  lang: Lang,
  seat: number,
  players?: PlayerPublic[],
): string {
  const name = players?.find((p) => p.seat === seat)?.name;
  if (lang === "zh") {
    return name ? `${seat}号玩家${name}` : `${seat}号玩家`;
  }
  return name ? `Player ${seat} (${name})` : `Player ${seat}`;
}

/** Dynamic full lines (UI + multi-seat fallback). */
export function deathAnnounceLine(
  lang: Lang,
  seats: number[],
  players?: PlayerPublic[],
): string {
  const sorted = [...seats].sort((a, b) => a - b);
  if (sorted.length === 0) {
    return NARRATOR_TEXT.death_announce[lang];
  }
  const labels = sorted.map((s) => seatLabel(lang, s, players));
  if (lang === "zh") {
    if (labels.length === 1) return `昨晚${labels[0]}死亡。`;
    return `昨晚${labels.join("、")}死亡。`;
  }
  if (labels.length === 1) return `${labels[0]} has died.`;
  if (labels.length === 2) return `${labels[0]} and ${labels[1]} have died.`;
  const head = labels.slice(0, -1).join(", ");
  return `${head}, and ${labels[labels.length - 1]} have died.`;
}

export function voteEliminatedLine(
  lang: Lang,
  seat: number,
  players?: PlayerPublic[],
): string {
  const who = seatLabel(lang, seat, players);
  if (lang === "zh") return `投票结束，${who}被淘汰。`;
  return `The votes are in. ${who} has been eliminated.`;
}

export function voteNobodyLine(lang: Lang): string {
  return NARRATOR_TEXT.vote_nobody[lang];
}

export function gameOverLine(lang: Lang, winner: WinnerSide): string {
  if (winner === "GOOD") return NARRATOR_TEXT.game_over_good[lang];
  if (winner === "EVIL") return NARRATOR_TEXT.game_over_evil[lang];
  return NARRATOR_TEXT.game_over[lang];
}

/**
 * Expand a server cue into playable parts.
 * Single-seat death/elim → prefix MP3 + system number + suffix MP3.
 * Multi-seat death → one full dynamic TTS line.
 */
export function expandCueToParts(
  cue: string,
  lang: Lang,
  ctx?: {
    deaths?: number[];
    eliminated?: number | null;
    players?: PlayerPublic[];
    winner?: WinnerSide;
  },
): NarratorPart[] {
  if (cue === "death_announce") {
    const seats = [...(ctx?.deaths ?? [])].sort((a, b) => a - b);
    if (seats.length === 1) {
      return [
        {
          cue: "death_announce_prefix",
          text: NARRATOR_TEXT.death_announce_prefix[lang],
        },
        { speakNumber: seats[0] },
        {
          cue: "death_announce_suffix",
          text: NARRATOR_TEXT.death_announce_suffix[lang],
        },
      ];
    }
    return [
      {
        cue: "death_announce",
        text: deathAnnounceLine(lang, seats, ctx?.players),
      },
    ];
  }

  if (cue === "vote_eliminated" && ctx?.eliminated != null) {
    const seat = ctx.eliminated;
    return [
      {
        cue: "vote_eliminated_prefix",
        text: NARRATOR_TEXT.vote_eliminated_prefix[lang],
      },
      { speakNumber: seat },
      {
        cue: "vote_eliminated_suffix",
        text: NARRATOR_TEXT.vote_eliminated_suffix[lang],
      },
    ];
  }

  if (cue === "vote_nobody") {
    return [{ cue: "vote_nobody", text: voteNobodyLine(lang) }];
  }

  if (cue === "game_over") {
    const winCue =
      ctx?.winner === "GOOD"
        ? "game_over_good"
        : ctx?.winner === "EVIL"
          ? "game_over_evil"
          : "game_over";
    return [
      {
        cue: winCue,
        text: gameOverLine(lang, ctx?.winner ?? null),
      },
    ];
  }

  if (cue === "game_over_good" || cue === "game_over_evil") {
    return [
      {
        cue,
        text: NARRATOR_TEXT[cue as AudioCue][lang],
      },
    ];
  }

  return [{ cue }];
}

export function lineForCue(
  cue: string,
  lang: Lang,
  ctx?: {
    deaths?: number[];
    eliminated?: number | null;
    players?: PlayerPublic[];
    winner?: WinnerSide;
  },
): string {
  if (cue === "death_announce" && ctx?.deaths && ctx.deaths.length > 0) {
    return deathAnnounceLine(lang, ctx.deaths, ctx.players);
  }
  if (cue === "vote_eliminated" && ctx?.eliminated != null) {
    return voteEliminatedLine(lang, ctx.eliminated, ctx.players);
  }
  if (cue === "vote_nobody") return voteNobodyLine(lang);
  if (cue === "game_over") return gameOverLine(lang, ctx?.winner ?? null);
  return NARRATOR_TEXT[cue as AudioCue]?.[lang] ?? cue;
}
