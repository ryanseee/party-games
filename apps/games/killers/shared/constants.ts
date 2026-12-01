import type { RoleId, RoleMeta, EngineMode, WinCondition } from "./types";

export const ROLE_META: Record<RoleId, RoleMeta> = {
  KILLER: {
    role_id: "KILLER",
    alignment: "EVIL",
    en: "Killer",
    zh: "杀手",
  },
  SILENT_KILLER: {
    role_id: "SILENT_KILLER",
    alignment: "EVIL",
    en: "Silent Killer",
    zh: "暗杀手",
  },
  DETECTIVE: {
    role_id: "DETECTIVE",
    alignment: "GOOD",
    en: "Detective",
    zh: "警察",
  },
  DOCTOR: {
    role_id: "DOCTOR",
    alignment: "GOOD",
    en: "Doctor",
    zh: "医生",
  },
  GUARD: {
    role_id: "GUARD",
    alignment: "GOOD",
    en: "Guard",
    zh: "保镖",
  },
  KNIGHT: {
    role_id: "KNIGHT",
    alignment: "GOOD",
    en: "Knight",
    zh: "骑士",
  },
  CIVILIAN: {
    role_id: "CIVILIAN",
    alignment: "GOOD",
    en: "Civilian",
    zh: "平民",
  },
};

export const SPECIAL_GOOD: RoleId[] = [
  "DETECTIVE",
  "DOCTOR",
  "GUARD",
  "KNIGHT",
];

export const EVIL_ROLES: RoleId[] = ["KILLER", "SILENT_KILLER"];

export const ROOM_CODE_LENGTH = 4;
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 12;
export const IDLE_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
/** Silent anti-timing pad when a role is in the deal but dead (no wake line). */
export const DEAD_ROLE_PAD_MS = 2800;
/** Safety net if host never ACKs narration (disconnect / muted). */
export const NARRATION_FALLBACK_MS = 12_000;
/** Short think pause after wake narration before bots act. */
export const BOT_THINK_MS = 400;

export interface PlayerPreset {
  playerCount: number;
  mode: EngineMode;
  winCondition: WinCondition;
  /** Dealt to seats (length === playerCount). Center cards added separately for QUICK. */
  roles: RoleId[];
  /** Extra roles for center cards in QUICK mode (always 3). */
  centerRoles?: RoleId[];
}

/**
 * Auto-adaptive presets for 3–12 players.
 * Quick mode center cards reuse a small pool so night peek/swap has content.
 */
export const PLAYER_PRESETS: Record<number, PlayerPreset> = {
  3: {
    playerCount: 3,
    mode: "QUICK",
    winCondition: "KILLER_VOTED",
    roles: ["KILLER", "DETECTIVE", "DOCTOR"],
    centerRoles: ["CIVILIAN", "CIVILIAN", "KILLER"],
  },
  4: {
    playerCount: 4,
    mode: "QUICK",
    winCondition: "KILLER_VOTED",
    roles: ["KILLER", "DETECTIVE", "DOCTOR", "CIVILIAN"],
    centerRoles: ["CIVILIAN", "KILLER", "DETECTIVE"],
  },
  5: {
    playerCount: 5,
    mode: "QUICK",
    winCondition: "KILLER_VOTED",
    roles: ["KILLER", "DETECTIVE", "DOCTOR", "CIVILIAN", "CIVILIAN"],
    centerRoles: ["CIVILIAN", "KILLER", "DOCTOR"],
  },
  6: {
    playerCount: 6,
    mode: "CLASSIC",
    winCondition: "TU_BIAN",
    roles: ["KILLER", "KILLER", "DETECTIVE", "DOCTOR", "CIVILIAN", "CIVILIAN"],
  },
  7: {
    playerCount: 7,
    mode: "CLASSIC",
    winCondition: "TU_BIAN",
    roles: [
      "KILLER",
      "KILLER",
      "DETECTIVE",
      "DOCTOR",
      "GUARD",
      "CIVILIAN",
      "CIVILIAN",
    ],
  },
  8: {
    playerCount: 8,
    mode: "CLASSIC",
    winCondition: "TU_BIAN",
    roles: [
      "KILLER",
      "KILLER",
      "SILENT_KILLER",
      "DETECTIVE",
      "DOCTOR",
      "GUARD",
      "CIVILIAN",
      "CIVILIAN",
    ],
  },
  9: {
    playerCount: 9,
    mode: "CLASSIC",
    winCondition: "TU_BIAN",
    roles: [
      "KILLER",
      "KILLER",
      "SILENT_KILLER",
      "DETECTIVE",
      "DOCTOR",
      "GUARD",
      "KNIGHT",
      "CIVILIAN",
      "CIVILIAN",
    ],
  },
  10: {
    playerCount: 10,
    mode: "CLASSIC",
    winCondition: "TU_BIAN",
    roles: [
      "KILLER",
      "KILLER",
      "SILENT_KILLER",
      "DETECTIVE",
      "DOCTOR",
      "GUARD",
      "KNIGHT",
      "CIVILIAN",
      "CIVILIAN",
      "CIVILIAN",
    ],
  },
  11: {
    playerCount: 11,
    mode: "CLASSIC",
    winCondition: "TU_BIAN",
    roles: [
      "KILLER",
      "KILLER",
      "KILLER",
      "SILENT_KILLER",
      "DETECTIVE",
      "DOCTOR",
      "GUARD",
      "KNIGHT",
      "CIVILIAN",
      "CIVILIAN",
      "CIVILIAN",
    ],
  },
  12: {
    playerCount: 12,
    mode: "CLASSIC",
    winCondition: "TU_BIAN",
    roles: [
      "KILLER",
      "KILLER",
      "KILLER",
      "SILENT_KILLER",
      "DETECTIVE",
      "DOCTOR",
      "GUARD",
      "KNIGHT",
      "CIVILIAN",
      "CIVILIAN",
      "CIVILIAN",
      "CIVILIAN",
    ],
  },
};

export function getPreset(playerCount: number): PlayerPreset {
  const preset = PLAYER_PRESETS[playerCount];
  if (!preset) {
    throw new Error(`Unsupported player count: ${playerCount}`);
  }
  return preset;
}

export function alignmentOf(roleId: RoleId) {
  return ROLE_META[roleId].alignment;
}

/** Silent Killer appears GOOD when investigated. */
export function investigatedAlignment(roleId: RoleId) {
  if (roleId === "SILENT_KILLER") return "GOOD" as const;
  return ROLE_META[roleId].alignment;
}

export const AUDIO_CUES = [
  "night_start",
  "guard_wake",
  "guard_sleep",
  "killer_wake",
  "killer_sleep",
  "doctor_wake",
  "doctor_sleep",
  "detective_wake",
  "detective_sleep",
  "day_break",
  "peaceful_night",
  "discussion_start",
  /** Full-line fallback (also used if prefix/suffix MP3s missing). */
  "death_announce",
  /** Stitch: prefix MP3 + system number + suffix MP3 */
  "death_announce_prefix",
  "death_announce_suffix",
  "knight_duel",
  "vote_start",
  "vote_eliminated",
  "vote_eliminated_prefix",
  "vote_eliminated_suffix",
  "vote_nobody",
  "game_over",
  "game_over_good",
  "game_over_evil",
] as const;

export type AudioCue = (typeof AUDIO_CUES)[number];

export const NARRATOR_TEXT: Record<
  AudioCue,
  { en: string; zh: string }
> = {
  night_start: {
    en: "Night falls. Everyone, close your eyes.",
    zh: "天黑请闭眼。",
  },
  guard_wake: {
    en: "Guard, open your eyes and choose someone to protect.",
    zh: "保镖请睁眼，请选择今晚要保护的玩家。",
  },
  guard_sleep: {
    en: "Guard, close your eyes.",
    zh: "保镖请闭眼。",
  },
  killer_wake: {
    en: "Killers, open your eyes and agree on a target.",
    zh: "杀手请睁眼，请统一选择今晚的目标。",
  },
  killer_sleep: {
    en: "Killers, close your eyes.",
    zh: "杀手请闭眼。",
  },
  doctor_wake: {
    en: "Doctor, open your eyes. Decide whether to use your heal.",
    zh: "医生请睁眼，决定是否使用救援。",
  },
  doctor_sleep: {
    en: "Doctor, close your eyes.",
    zh: "医生请闭眼。",
  },
  detective_wake: {
    en: "Detective, open your eyes and choose a player to investigate.",
    zh: "警察请睁眼，请选择要查验的玩家。",
  },
  detective_sleep: {
    en: "Detective, close your eyes.",
    zh: "警察请闭眼。",
  },
  day_break: {
    en: "Day breaks. Everyone, open your eyes.",
    zh: "天亮了，请睁眼。",
  },
  peaceful_night: {
    en: "Last night was peaceful. Nobody died.",
    zh: "昨晚是平安夜，没有人死亡。",
  },
  discussion_start: {
    en: "Discussion begins now.",
    zh: "请开始白天讨论。",
  },
  death_announce: {
    en: "Player has died.",
    zh: "有玩家死亡。",
  },
  death_announce_prefix: {
    en: "Player",
    zh: "昨晚",
  },
  death_announce_suffix: {
    en: "has died.",
    zh: "号玩家死亡。",
  },
  knight_duel: {
    en: "The Knight has revealed their badge!",
    zh: "骑士亮出了身份，发动决斗！",
  },
  vote_start: {
    en: "Discussion is over. Cast your votes now.",
    zh: "发言结束，请开始投票。",
  },
  vote_eliminated: {
    en: "The votes are in. A player has been eliminated.",
    zh: "投票结束，有玩家被淘汰。",
  },
  vote_eliminated_prefix: {
    en: "The votes are in. Player",
    zh: "投票结束，",
  },
  vote_eliminated_suffix: {
    en: "has been eliminated.",
    zh: "号玩家被淘汰。",
  },
  vote_nobody: {
    en: "The votes are in. No one was eliminated.",
    zh: "投票结束，无人出局。",
  },
  game_over: {
    en: "The game is over.",
    zh: "游戏结束。",
  },
  game_over_good: {
    en: "The game is over. Civilians have won.",
    zh: "游戏结束。平民阵营胜利。",
  },
  game_over_evil: {
    en: "The game is over. Killers have won.",
    zh: "游戏结束。杀手胜利。",
  },
};
