/** Shared types for KILLERS · 杀手 — used by frontend & backend */

export type Lang = "en" | "zh";

export type Alignment = "GOOD" | "EVIL";

export type RoleId =
  | "KILLER"
  | "SILENT_KILLER"
  | "DETECTIVE"
  | "DOCTOR"
  | "GUARD"
  | "KNIGHT"
  | "CIVILIAN";

export type WinCondition = "KILLER_VOTED" | "PARITY" | "TU_BIAN";

export type EngineMode = "QUICK" | "CLASSIC";

export type GamePhase =
  | "LOBBY"
  | "ROLE_REVEAL"
  | "QUICK_NIGHT"
  | "NIGHT_START"
  | "NIGHT_GUARD"
  | "NIGHT_KILLER"
  | "NIGHT_DOCTOR"
  | "NIGHT_DETECTIVE"
  | "DAY_ANNOUNCE"
  | "DAY_DISCUSSION"
  | "KNIGHT_DUEL"
  | "DAY_VOTE"
  | "DAY_VOTE_RESULT"
  | "GAME_OVER";

export type WinnerSide = "GOOD" | "EVIL" | null;

export interface RoleMeta {
  role_id: RoleId;
  alignment: Alignment;
  en: string;
  zh: string;
}

export interface PlayerPublic {
  id: string;
  seat: number;
  name: string;
  alive: boolean;
  connected: boolean;
  isHost: boolean;
  isBot: boolean;
  /** Revealed to everyone after game over. */
  role_id?: RoleId;
}

/** Secrets only sent to the owning player (or Evil teammates for known Killers). */
export interface PlayerPrivate {
  role_id: RoleId;
  alignment: Alignment;
  /** Detective sees GOOD/EVIL (Silent Killer appears GOOD). */
  investigateResult?: Alignment;
  /** Doctor sees tonight's killer target seat. */
  killerTargetSeat?: number | null;
  /** Remaining doctor heal charges (0 or 1). */
  healCharges?: number;
  /** Knight duel available once. */
  knightAvailable?: boolean;
  /** Guard cannot protect same seat two nights in a row. */
  lastGuardSeat?: number | null;
  /** Quick mode: peeked center card index → role. */
  centerPeek?: { index: number; role_id: RoleId };
  /** Roles of fellow alive Evil (classic night). */
  evilTeammates?: { seat: number; role_id: RoleId }[];
  /** Live killer consensus selections: seat → list of voter seats. */
  killerVotes?: Record<number, number[]>;
  /** Your current killer target seat (if any). */
  myKillerTarget?: number | null;
  /** You locked Confirm Target (can Unconfirm). */
  killerConfirmed?: boolean;
  /** You already submitted this phase's action. */
  actedThisPhase?: boolean;
}

export interface RoomPublicState {
  code: string;
  phase: GamePhase;
  mode: EngineMode;
  winCondition: WinCondition;
  playerCount: number;
  dayNumber: number;
  nightNumber: number;
  players: PlayerPublic[];
  /** Host player id */
  hostId: string;
  /** Last night death seats (empty = peaceful). */
  lastDeaths: number[];
  /** Seat eliminated by vote / duel. */
  lastEliminated?: number | null;
  winner: WinnerSide;
  winReason?: string;
  /** Role chips preview for lobby (counts by role_id). */
  rolePreview: RoleId[];
  /** Quick mode center card count (always 3 when QUICK). */
  centerCardCount: number;
  /** Audio cue the host should play for this phase transition. */
  audioCue?: string | null;
  /** One or more cues to queue (e.g. day_break + death_announce). */
  audioCues?: string[];
  /** Monotonic id so the client can queue each cue without replaying stale ones. */
  audioSeq?: number;
  /** Knight duel target pending. */
  knightTargetSeat?: number | null;
}

export interface ClientView {
  room: RoomPublicState;
  you: {
    playerId: string;
    sessionToken: string;
    seat: number;
    isHost: boolean;
    private?: PlayerPrivate;
  } | null;
  error?: string;
}

/** Client → Server */
export type ClientMessage =
  | { type: "CREATE_ROOM"; name: string; lang?: Lang }
  | { type: "JOIN_ROOM"; code: string; name: string }
  | { type: "RECONNECT"; sessionToken: string }
  | { type: "SET_PLAYER_COUNT"; count: number }
  | { type: "SWAP_SEATS"; seatA: number; seatB: number }
  | { type: "START_GAME"; fillBots?: boolean }
  | { type: "SET_LANG"; lang: Lang }
  | { type: "READY_CONTINUE" } // host advances / acknowledge reveal
  | { type: "NEXT_PHASE" } // host force advance
  | { type: "END_GAME" } // host aborts match → home for everyone
  | { type: "PURGE_SERVER" } // wipe all rooms/sessions (dev/admin)
  | { type: "NARRATION_DONE"; audioSeq: number } // host: cue finished playing
  | { type: "NIGHT_ACTION"; payload: NightActionPayload }
  | { type: "QUICK_ACTION"; payload: QuickActionPayload }
  | { type: "CAST_VOTE"; targetSeat: number | null }
  | { type: "KNIGHT_REVEAL" }
  | { type: "KNIGHT_DUEL_TARGET"; targetSeat: number }
  | { type: "PING" };

export type NightActionPayload =
  | { action: "GUARD_PROTECT"; targetSeat: number }
  | { action: "KILLER_SELECT"; targetSeat: number | null }
  | { action: "KILLER_CONFIRM" }
  | { action: "KILLER_UNCONFIRM" }
  | { action: "DOCTOR_HEAL"; useHeal: boolean }
  | { action: "DETECTIVE_INSPECT"; targetSeat: number };

export type QuickActionPayload =
  | { action: "PEEK_CENTER"; centerIndex: number }
  | { action: "SWAP_CENTER"; centerIndex: number }
  | { action: "SKIP" };

/** Server → Client */
export type ServerMessage =
  | { type: "STATE"; view: ClientView }
  | { type: "ERROR"; message: string }
  | { type: "PONG" }
  | { type: "PURGED" }
  | { type: "GAME_ENDED_BY_HOST" };
