import { randomBytes } from "crypto";
import {
  ALL_CATEGORY_IDS,
  DEFAULT_MAX_PLAYERS,
  HOST_DISCONNECT_GRACE_MS,
  IDLE_TTL_MS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  ROOM_CODE_LENGTH,
  type ClientMessage,
  type GamePhase,
  type PlayerPrivate,
  type RoomConfigInput,
  type RoomPublicState,
} from "../../../shared/types";
import { WordService } from "../services/wordService";

export interface InternalPlayer {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  joinedOrder: number;
  sessionToken: string;
}

export interface RoundState {
  word: string;
  hint: string;
  categoryLabel: string;
  imposterIds: Set<string>;
  startingPlayerId: string;
  startingPlayerName: string;
}

export interface RoomState {
  code: string;
  phase: GamePhase;
  maxPlayers: number;
  requestedImposters: number;
  hintsEnabled: boolean;
  selectedCategories: string[];
  players: InternalPlayer[];
  hostId: string;
  roundNumber: number;
  usedWords: Set<string>;
  currentRound: RoundState | null;
  dealing: boolean;
  notice: string | null;
  nextJoinOrder: number;
  createdAt: number;
  lastActiveAt: number;
  hostDisconnectTimer: ReturnType<typeof setTimeout> | null;
}

export type BroadcastFn = (room: RoomState) => void;

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ";

function genCode(): string {
  let code = "";
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

function genId(): string {
  return randomBytes(8).toString("hex");
}

function genToken(): string {
  return randomBytes(16).toString("hex");
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function sanitizeName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").slice(0, 20);
}

function filterValidCategories(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const valid = new Set(ALL_CATEGORY_IDS);
  return Array.from(
    new Set(ids.filter((id): id is string => typeof id === "string" && valid.has(id))),
  );
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface HandleResult {
  room?: RoomState;
  player?: InternalPlayer;
  error?: string;
  endedByHost?: boolean;
  leftRoom?: boolean;
  purged?: boolean;
}

export class RoomStore {
  private rooms = new Map<string, RoomState>();
  private tokenIndex = new Map<string, { code: string; playerId: string }>();
  private broadcast: BroadcastFn;
  private wordService: WordService;
  private hostGraceMs: number;
  private cleanupTimer: ReturnType<typeof setInterval>;

  constructor(
    broadcast: BroadcastFn,
    options?: { wordService?: WordService; hostGraceMs?: number },
  ) {
    this.broadcast = broadcast;
    this.wordService = options?.wordService ?? new WordService();
    this.hostGraceMs = options?.hostGraceMs ?? HOST_DISCONNECT_GRACE_MS;
    this.cleanupTimer = setInterval(() => this.cleanup(), 5 * 60 * 1000);
    this.cleanupTimer.unref();
  }

  destroy() {
    clearInterval(this.cleanupTimer);
    for (const room of this.rooms.values()) {
      this.clearHostTimer(room);
    }
    this.rooms.clear();
    this.tokenIndex.clear();
  }

  purgeAll(): number {
    const roomCount = this.rooms.size;
    for (const room of this.rooms.values()) {
      this.clearHostTimer(room);
    }
    this.rooms.clear();
    this.tokenIndex.clear();
    return roomCount;
  }

  private touch(room: RoomState) {
    room.lastActiveAt = Date.now();
  }

  private clearHostTimer(room: RoomState) {
    if (room.hostDisconnectTimer) {
      clearTimeout(room.hostDisconnectTimer);
      room.hostDisconnectTimer = null;
    }
  }

  getEffectiveImposterCount(room: RoomState): number {
    if (room.players.length <= 1) return 0;
    const maxAllowed = room.players.length - 1;
    return clamp(room.requestedImposters, 1, maxAllowed);
  }

  getRoom(code: string): RoomState | undefined {
    return this.rooms.get(code.trim().toUpperCase());
  }

  deleteRoom(code: string) {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return;
    this.clearHostTimer(room);
    for (const p of room.players) {
      this.tokenIndex.delete(p.sessionToken);
    }
    this.rooms.delete(room.code);
  }

  createRoom(
    rawName: string,
    config: RoomConfigInput,
  ): { room: RoomState; player: InternalPlayer } | { error: string } {
    const name = sanitizeName(rawName);
    if (!name) return { error: "Please enter your name" };

    const maxPlayers = clamp(
      Math.floor(Number(config?.maxPlayers) || DEFAULT_MAX_PLAYERS),
      MIN_PLAYERS,
      MAX_PLAYERS,
    );
    const requestedImposters = clamp(
      Math.floor(Number(config?.imposterCount) || 1),
      1,
      maxPlayers - 1,
    );
    const selectedCategories = filterValidCategories(config?.selectedCategories);
    if (selectedCategories.length === 0) {
      return { error: "Select at least one category" };
    }

    let code = genCode();
    while (this.rooms.has(code)) code = genCode();

    const playerId = genId();
    const token = genToken();
    const host: InternalPlayer = {
      id: playerId,
      name,
      isHost: true,
      connected: true,
      joinedOrder: 1,
      sessionToken: token,
    };

    const room: RoomState = {
      code,
      phase: "LOBBY",
      maxPlayers,
      requestedImposters,
      hintsEnabled: Boolean(config?.hintsEnabled),
      selectedCategories,
      players: [host],
      hostId: playerId,
      roundNumber: 0,
      usedWords: new Set(),
      currentRound: null,
      dealing: false,
      notice: null,
      nextJoinOrder: 2,
      createdAt: Date.now(),
      lastActiveAt: Date.now(),
      hostDisconnectTimer: null,
    };

    this.rooms.set(code, room);
    this.tokenIndex.set(token, { code, playerId });
    return { room, player: host };
  }

  joinRoom(
    rawCode: string,
    rawName: string,
  ): { room: RoomState; player: InternalPlayer } | { error: string } {
    const name = sanitizeName(rawName);
    if (!name) return { error: "Please enter your name" };

    const code = rawCode.trim().toUpperCase();
    if (code.length !== ROOM_CODE_LENGTH || !/^[A-Z]+$/.test(code)) {
      return { error: "Enter a valid 4-letter room code" };
    }

    const room = this.rooms.get(code);
    if (!room) return { error: "Room not found" };
    if (room.phase !== "LOBBY") return { error: "Game already in progress" };
    if (room.players.length >= room.maxPlayers || room.players.length >= MAX_PLAYERS) {
      return { error: "Room is full" };
    }

    const duplicate = room.players.some(
      (p) => p.name.toLowerCase() === name.toLowerCase(),
    );
    if (duplicate) {
      return { error: "Name already taken in this room" };
    }

    const playerId = genId();
    const token = genToken();
    const player: InternalPlayer = {
      id: playerId,
      name,
      isHost: false,
      connected: true,
      joinedOrder: room.nextJoinOrder++,
      sessionToken: token,
    };

    room.players.push(player);
    this.tokenIndex.set(token, { code: room.code, playerId });
    this.touch(room);
    return { room, player };
  }

  reconnect(
    token: string,
  ): { room: RoomState; player: InternalPlayer } | { error: string } {
    if (!token) return { error: "Invalid session" };
    const ref = this.tokenIndex.get(token);
    if (!ref) return { error: "Invalid session" };
    const room = this.rooms.get(ref.code);
    if (!room) return { error: "Room expired" };
    const player = room.players.find((p) => p.id === ref.playerId);
    if (!player) return { error: "Player not found" };

    player.connected = true;
    if (player.isHost) {
      this.clearHostTimer(room);
      if (room.notice?.startsWith("Host disconnected")) {
        room.notice = null;
      }
    }
    this.touch(room);
    return { room, player };
  }

  setConnected(token: string, connected: boolean) {
    const ref = this.tokenIndex.get(token);
    if (!ref) return;
    const room = this.rooms.get(ref.code);
    if (!room) return;
    const player = room.players.find((p) => p.id === ref.playerId);
    if (!player) return;

    player.connected = connected;
    this.touch(room);

    if (!connected && player.isHost) {
      this.clearHostTimer(room);
      room.hostDisconnectTimer = setTimeout(() => {
        room.hostDisconnectTimer = null;
        this.handleHostTimeout(room.code, player.id);
      }, this.hostGraceMs);
      room.hostDisconnectTimer.unref?.();
    } else if (connected && player.isHost) {
      this.clearHostTimer(room);
    }

    this.broadcast(room);
  }

  private handleHostTimeout(code: string, disconnectedHostId: string) {
    const room = this.rooms.get(code);
    if (!room) return;
    const currentHost = room.players.find((p) => p.id === disconnectedHostId);
    if (!currentHost || currentHost.connected || !currentHost.isHost) return;

    const replacement = room.players.find(
      (p) => p.id !== disconnectedHostId && p.connected,
    );
    if (!replacement) {
      this.deleteRoom(code);
      return;
    }

    currentHost.isHost = false;
    replacement.isHost = true;
    room.hostId = replacement.id;
    room.notice = `Host disconnected — ${replacement.name} is now the host`;
    this.touch(room);
    this.broadcast(room);
  }

  private removePlayerFromLobby(room: RoomState, player: InternalPlayer) {
    this.tokenIndex.delete(player.sessionToken);
    room.players = room.players.filter((p) => p.id !== player.id);

    if (room.players.length === 0) {
      this.deleteRoom(room.code);
      return;
    }

    if (player.isHost) {
      this.clearHostTimer(room);
      const nextHost =
        room.players.find((p) => p.connected) ?? room.players[0];
      nextHost.isHost = true;
      room.hostId = nextHost.id;
      room.notice = `${nextHost.name} is now the host`;
    }

    // Clamp requestedImposters when players leave if >= 2 players remain
    if (room.players.length >= 2 && room.requestedImposters > room.players.length - 1) {
      room.requestedImposters = room.players.length - 1;
    }
  }

  private updateConfig(
    room: RoomState,
    player: InternalPlayer,
    config: Partial<RoomConfigInput>,
  ): HandleResult {
    if (!player.isHost) return { error: "Host only" };
    if (room.phase !== "LOBBY") return { error: "Lobby only" };

    if (config.maxPlayers !== undefined) {
      const minAllowed = Math.max(MIN_PLAYERS, room.players.length);
      room.maxPlayers = clamp(
        Math.floor(Number(config.maxPlayers) || minAllowed),
        minAllowed,
        MAX_PLAYERS,
      );
    }

    if (config.imposterCount !== undefined) {
      const upper =
        room.players.length >= 2
          ? room.players.length - 1
          : room.maxPlayers - 1;
      room.requestedImposters = clamp(
        Math.floor(Number(config.imposterCount) || 1),
        1,
        Math.max(1, upper),
      );
    } else if (room.requestedImposters > room.maxPlayers - 1) {
      room.requestedImposters = Math.max(1, room.maxPlayers - 1);
    }

    if (config.hintsEnabled !== undefined) {
      room.hintsEnabled = Boolean(config.hintsEnabled);
    }

    if (config.selectedCategories !== undefined) {
      const valid = filterValidCategories(config.selectedCategories);
      if (valid.length === 0) {
        return { error: "Select at least one category" };
      }
      room.selectedCategories = valid;
    }

    return { room, player };
  }

  private async dealRound(room: RoomState): Promise<void> {
    const picked = await this.wordService.pickWord(
      room.selectedCategories,
      room.usedWords,
    );

    const actualImposters = clamp(
      room.requestedImposters,
      1,
      room.players.length - 1,
    );
    const shuffledIds = shuffle(room.players.map((p) => p.id));
    const imposterIds = new Set(shuffledIds.slice(0, actualImposters));

    const starter =
      room.players[Math.floor(Math.random() * room.players.length)];

    room.roundNumber += 1;
    room.phase = "ACTIVE";
    room.notice = null;
    room.currentRound = {
      word: picked.word,
      hint: picked.hint,
      categoryLabel: picked.categoryLabel,
      imposterIds,
      startingPlayerId: starter.id,
      startingPlayerName: starter.name,
    };
  }

  async handleMessage(
    token: string | null,
    msg: ClientMessage,
  ): Promise<HandleResult> {
    if (msg.type === "CREATE_ROOM") {
      const res = this.createRoom(msg.name, msg.config);
      if ("error" in res) return { error: res.error };
      return { room: res.room, player: res.player };
    }
    if (msg.type === "JOIN_ROOM") {
      const res = this.joinRoom(msg.code, msg.name);
      if ("error" in res) return { error: res.error };
      return { room: res.room, player: res.player };
    }
    if (msg.type === "RECONNECT") {
      const res = this.reconnect(msg.sessionToken);
      if ("error" in res) return { error: res.error };
      return { room: res.room, player: res.player };
    }
    if (msg.type === "PING") return {};
    if (msg.type === "PURGE_SERVER") {
      this.purgeAll();
      return { purged: true };
    }

    if (!token) return { error: "Not authenticated" };
    const ref = this.tokenIndex.get(token);
    if (!ref) return { error: "Invalid session" };
    const room = this.rooms.get(ref.code);
    if (!room) return { error: "Room expired" };
    const player = room.players.find((p) => p.id === ref.playerId);
    if (!player) return { error: "Player not found" };

    this.touch(room);

    switch (msg.type) {
      case "UPDATE_CONFIG":
        return this.updateConfig(room, player, msg.config);

      case "START_GAME": {
        if (!player.isHost) return { error: "Host only" };
        if (room.phase !== "LOBBY") return { error: "Game already started" };
        if (room.players.length < MIN_PLAYERS) {
          return { error: `Need at least ${MIN_PLAYERS} players to start` };
        }
        if (room.players.length > room.maxPlayers || room.players.length > MAX_PLAYERS) {
          return { error: "Too many players in room" };
        }
        if (room.selectedCategories.length === 0) {
          return { error: "Select at least one category" };
        }
        if (room.dealing) return { error: "Starting round..." };
        room.dealing = true;
        try {
          await this.dealRound(room);
        } finally {
          room.dealing = false;
        }
        return { room, player };
      }

      case "NEXT_ROUND": {
        if (!player.isHost) return { error: "Host only" };
        if (room.phase !== "ACTIVE") return { error: "Game not active" };
        if (room.players.length < MIN_PLAYERS) {
          return { error: `Need at least ${MIN_PLAYERS} players` };
        }
        if (room.dealing) return { error: "Dealing next round..." };
        room.dealing = true;
        try {
          await this.dealRound(room);
        } finally {
          room.dealing = false;
        }
        return { room, player };
      }

      case "END_GAME": {
        if (!player.isHost) return { error: "Host only" };
        this.clearHostTimer(room);
        return { room, player, endedByHost: true };
      }

      case "LEAVE_ROOM": {
        if (room.phase !== "LOBBY") {
          return { error: "Cannot leave active game — ask host to end game" };
        }
        this.removePlayerFromLobby(room, player);
        return { room, player, leftRoom: true };
      }

      default:
        return { error: "Unknown message" };
    }
  }

  buildPublicState(room: RoomState): RoomPublicState {
    const imposterCount = this.getEffectiveImposterCount(room);
    const maxImposters = Math.max(0, room.players.length - 1);

    return {
      code: room.code,
      phase: room.phase,
      maxPlayers: room.maxPlayers,
      requestedImposters: room.requestedImposters,
      imposterCount,
      maxImposters,
      hintsEnabled: room.hintsEnabled,
      selectedCategories: [...room.selectedCategories],
      players: room.players.map((p) => ({
        id: p.id,
        name: p.name,
        isHost: p.isHost,
        connected: p.connected,
        joinedOrder: p.joinedOrder,
      })),
      hostId: room.hostId,
      roundNumber: room.roundNumber,
      startingPlayerId: room.currentRound?.startingPlayerId ?? null,
      startingPlayerName: room.currentRound?.startingPlayerName ?? null,
      notice: room.notice,
    };
  }

  buildPrivate(room: RoomState, player: InternalPlayer): PlayerPrivate | null {
    if (room.phase !== "ACTIVE" || !room.currentRound) {
      return null;
    }

    const isImposter = room.currentRound.imposterIds.has(player.id);
    if (isImposter) {
      return {
        isImposter: true,
        hint: room.hintsEnabled ? room.currentRound.hint : null,
      };
    }

    return {
      isImposter: false,
      word: room.currentRound.word,
      category: room.currentRound.categoryLabel,
    };
  }

  private cleanup() {
    const now = Date.now();
    for (const [code, room] of this.rooms) {
      if (now - room.lastActiveAt > IDLE_TTL_MS) {
        this.deleteRoom(code);
      }
    }
  }
}
