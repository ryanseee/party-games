/** Shared types & constants for IMPOSTER — used by frontend & backend */

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 20;
export const DEFAULT_MAX_PLAYERS = 8;
export const DEFAULT_IMPOSTER_COUNT = 1;
export const ROOM_CODE_LENGTH = 4;
export const IDLE_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
export const HOST_DISCONNECT_GRACE_MS = 45 * 1000; // 45s grace before promoting new host

export type GamePhase = "LOBBY" | "ACTIVE";

export interface CategoryMeta {
  id: string;
  label: string;
  emoji: string;
  apiTopics: string;
  useApi: boolean;
}

export const CATEGORIES: CategoryMeta[] = [
  {
    id: "animals",
    label: "Animals",
    emoji: "🐾",
    apiTopics: "animals,wildlife",
    useApi: true,
  },
  {
    id: "food",
    label: "Food & Drinks",
    emoji: "🍕",
    apiTopics: "food,cooking,cuisine",
    useApi: true,
  },
  {
    id: "places",
    label: "Places",
    emoji: "🗺️",
    apiTopics: "places,travel,buildings",
    useApi: true,
  },
  {
    id: "movies",
    label: "Movies & TV",
    emoji: "🎬",
    apiTopics: "cinema,film",
    useApi: false, // Proper movie titles come from curated bank for best playability
  },
  {
    id: "jobs",
    label: "Jobs & Roles",
    emoji: "💼",
    apiTopics: "profession,occupation,jobs",
    useApi: true,
  },
  {
    id: "objects",
    label: "Everyday Objects",
    emoji: "🎒",
    apiTopics: "household,tools,objects",
    useApi: true,
  },
  {
    id: "sports",
    label: "Sports & Games",
    emoji: "⚽",
    apiTopics: "sports,athletics,games",
    useApi: true,
  },
  {
    id: "nature",
    label: "Nature & Space",
    emoji: "🌌",
    apiTopics: "nature,astronomy,weather",
    useApi: true,
  },
  {
    id: "music",
    label: "Music",
    emoji: "🎵",
    apiTopics: "music,instruments",
    useApi: true,
  },
  {
    id: "tech",
    label: "Tech & Digital",
    emoji: "💻",
    apiTopics: "technology,computing",
    useApi: true,
  },
];

export const ALL_CATEGORY_IDS = CATEGORIES.map((c) => c.id);

export interface PlayerPublic {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  joinedOrder: number;
}

/**
 * Private per-player payload sent ONLY to the owning player over WebSocket.
 * Never exposes the secret word to imposters or other players' roles.
 */
export interface PlayerPrivate {
  isImposter: boolean;
  /** Present only for non-imposters */
  word?: string;
  /** Present only for non-imposters */
  category?: string;
  /** Present only for imposters when hintsEnabled is true */
  hint?: string | null;
}

export interface RoomPublicState {
  code: string;
  phase: GamePhase;
  maxPlayers: number;
  /** Target imposter count requested by host (1..maxPlayers-1) */
  requestedImposters: number;
  /** Active imposter count clamped to at most players.length - 1 (0 if <2 players) */
  imposterCount: number;
  /** Maximum allowed imposters given current player count */
  maxImposters: number;
  hintsEnabled: boolean;
  selectedCategories: string[];
  players: PlayerPublic[];
  hostId: string;
  roundNumber: number;
  startingPlayerId: string | null;
  startingPlayerName: string | null;
  notice?: string | null;
}

export interface ClientView {
  room: RoomPublicState;
  you: {
    playerId: string;
    sessionToken: string;
    name: string;
    isHost: boolean;
    private: PlayerPrivate | null;
  } | null;
}

export interface RoomConfigInput {
  maxPlayers: number;
  imposterCount: number;
  hintsEnabled: boolean;
  selectedCategories: string[];
}

/** Client → Server WebSocket messages */
export type ClientMessage =
  | {
      type: "CREATE_ROOM";
      name: string;
      config: RoomConfigInput;
    }
  | {
      type: "JOIN_ROOM";
      code: string;
      name: string;
    }
  | {
      type: "RECONNECT";
      sessionToken: string;
    }
  | {
      type: "UPDATE_CONFIG";
      config: Partial<RoomConfigInput>;
    }
  | {
      type: "START_GAME";
    }
  | {
      type: "NEXT_ROUND";
    }
  | {
      type: "END_GAME";
    }
  | {
      type: "PURGE_SERVER";
    }
  | {
      type: "LEAVE_ROOM";
    }
  | {
      type: "PING";
    };

/** Server → Client WebSocket messages */
export type ServerMessage =
  | { type: "STATE"; view: ClientView }
  | { type: "ERROR"; message: string }
  | { type: "GAME_ENDED_BY_HOST" }
  | { type: "PURGED" }
  | { type: "LEFT_ROOM" }
  | { type: "PONG" };
