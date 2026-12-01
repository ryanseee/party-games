import { randomBytes } from "crypto";
import {
  getPreset,
  IDLE_TTL_MS,
  MIN_PLAYERS,
  MAX_PLAYERS,
  ROOM_CODE_LENGTH,
  DEAD_ROLE_PAD_MS,
  NARRATION_FALLBACK_MS,
  BOT_THINK_MS,
  alignmentOf,
  investigatedAlignment,
  EVIL_ROLES,
} from "../../../shared/constants";
import type {
  ClientMessage,
  EngineMode,
  GamePhase,
  Lang,
  NightActionPayload,
  PlayerPrivate,
  QuickActionPayload,
  RoleId,
  RoomPublicState,
  WinCondition,
  WinnerSide,
} from "../../../shared/types";
import { resolveNightDeaths } from "../engine/nightResolution";
import {
  checkWinCondition,
  resolveKnightDuel,
} from "../engine/winConditions";

export interface InternalPlayer {
  id: string;
  seat: number;
  name: string;
  alive: boolean;
  connected: boolean;
  isHost: boolean;
  isBot: boolean;
  sessionToken: string;
  role_id: RoleId | null;
  lang: Lang;
  /** Per-player night/quick action done this phase */
  actedThisPhase: boolean;
  healCharges: number;
  knightAvailable: boolean;
  lastGuardSeat: number | null;
  investigateResult?: "GOOD" | "EVIL";
  centerPeek?: { index: number; role_id: RoleId };
  voteTarget: number | null;
}

export interface RoomState {
  code: string;
  phase: GamePhase;
  mode: EngineMode;
  winCondition: WinCondition;
  playerCount: number;
  dayNumber: number;
  nightNumber: number;
  players: InternalPlayer[];
  hostId: string;
  lastDeaths: number[];
  lastEliminated: number | null;
  winner: WinnerSide;
  winReason: string;
  centerCards: RoleId[];
  /** Night picks */
  nightGuardSeat: number | null;
  nightKillSeat: number | null;
  nightHealUsed: boolean;
  killerSelections: Map<string, number>; // playerId → targetSeat
  audioCue: string | null;
  audioCues: string[];
  audioSeq: number;
  /** Killers who locked in Confirm (cleared by Unconfirm). */
  killerReady: Set<string>;
  knightTargetSeat: number | null;
  knightChallengerId: string | null;
  createdAt: number;
  lastActiveAt: number;
  /** Pending phase advance / narration fallback timer */
  phaseTimer: ReturnType<typeof setTimeout> | null;
  /** audioSeq the host must finish before pendingAfterNarration runs (0 = none). */
  awaitingNarrationSeq: number;
  pendingAfterNarration: (() => void) | null;
}

type BroadcastFn = (room: RoomState) => void;

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function genCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  let code = "";
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function genId(): string {
  return randomBytes(8).toString("hex");
}

function genToken(): string {
  return randomBytes(16).toString("hex");
}

function rolePreviewForCount(count: number): RoleId[] {
  return [...getPreset(count).roles];
}

export class RoomStore {
  private rooms = new Map<string, RoomState>();
  private tokenIndex = new Map<string, { code: string; playerId: string }>();
  private broadcast: BroadcastFn;

  constructor(broadcast: BroadcastFn) {
    this.broadcast = broadcast;
    setInterval(() => this.cleanup(), 5 * 60 * 1000).unref();
  }

  private touch(room: RoomState) {
    room.lastActiveAt = Date.now();
  }

  /** Assign narrator cue(s) and bump seq so the host client can queue them. */
  private setCue(room: RoomState, cue: string | null) {
    this.setCues(room, cue ? [cue] : []);
  }

  private setCues(room: RoomState, cues: string[]) {
    room.audioCues = cues;
    room.audioCue = cues.length ? cues[cues.length - 1] : null;
    if (cues.length) room.audioSeq += 1;
  }

  /** Role appears in this deal (alive or dead) — used to skip irrelevant narrator lines. */
  private roleInDeal(room: RoomState, role: RoleId): boolean {
    return room.players.some((p) => p.role_id === role);
  }

  private aliveWithRole(room: RoomState, role: RoleId) {
    return room.players.find((p) => p.alive && p.role_id === role);
  }

  private clearTimer(room: RoomState) {
    if (room.phaseTimer) {
      clearTimeout(room.phaseTimer);
      room.phaseTimer = null;
    }
  }

  private clearNarrationWait(room: RoomState) {
    room.awaitingNarrationSeq = 0;
    room.pendingAfterNarration = null;
    this.clearTimer(room);
  }

  private scheduleAdvance(room: RoomState, next: () => void, ms: number) {
    this.clearTimer(room);
    room.phaseTimer = setTimeout(() => {
      room.phaseTimer = null;
      next();
      this.broadcast(room);
    }, ms);
  }

  /**
   * Run `next` only after the host finishes playing the cue(s) just set.
   * If no cue was set, runs `next` immediately.
   */
  private continueAfterNarration(room: RoomState, next: () => void) {
    this.clearTimer(room);
    room.pendingAfterNarration = null;
    room.awaitingNarrationSeq = 0;

    if (!room.audioCues.length) {
      next();
      return;
    }

    const seq = room.audioSeq;
    room.awaitingNarrationSeq = seq;
    room.pendingAfterNarration = next;
    // Safety: don't stall forever if host never ACKs
    room.phaseTimer = setTimeout(() => {
      room.phaseTimer = null;
      this.finishNarrationWait(room, seq);
    }, NARRATION_FALLBACK_MS);
  }

  private finishNarrationWait(room: RoomState, seq: number) {
    if (room.awaitingNarrationSeq !== seq) return;
    const pending = room.pendingAfterNarration;
    room.awaitingNarrationSeq = 0;
    room.pendingAfterNarration = null;
    this.clearTimer(room);
    if (pending) {
      pending();
      this.broadcast(room);
    }
  }

  /** Wipe every room and session token (admin/dev reset). */
  purgeAll(): number {
    const n = this.rooms.size;
    for (const room of this.rooms.values()) {
      this.clearNarrationWait(room);
    }
    this.rooms.clear();
    this.tokenIndex.clear();
    return n;
  }

  deleteRoom(code: string) {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return;
    this.clearNarrationWait(room);
    for (const p of room.players) {
      this.tokenIndex.delete(p.sessionToken);
    }
    this.rooms.delete(room.code);
  }

  private resetPhaseFlags(room: RoomState) {
    for (const p of room.players) {
      p.actedThisPhase = false;
      p.voteTarget = null;
      p.investigateResult = undefined;
      p.centerPeek = undefined;
    }
    room.killerSelections.clear();
  }

  createRoom(name: string, lang: Lang = "en"): { room: RoomState; player: InternalPlayer } {
    let code = genCode();
    while (this.rooms.has(code)) code = genCode();

    const playerId = genId();
    const token = genToken();
    const player: InternalPlayer = {
      id: playerId,
      seat: 1,
      name: name.trim().slice(0, 20) || "Host",
      alive: true,
      connected: true,
      isHost: true,
      isBot: false,
      sessionToken: token,
      role_id: null,
      lang,
      actedThisPhase: false,
      healCharges: 1,
      knightAvailable: true,
      lastGuardSeat: null,
      voteTarget: null,
    };

    const preset = getPreset(6);
    const room: RoomState = {
      code,
      phase: "LOBBY",
      mode: preset.mode,
      winCondition: preset.winCondition,
      playerCount: 6,
      dayNumber: 0,
      nightNumber: 0,
      players: [player],
      hostId: playerId,
      lastDeaths: [],
      lastEliminated: null,
      winner: null,
      winReason: "",
      centerCards: [],
      nightGuardSeat: null,
      nightKillSeat: null,
      nightHealUsed: false,
      killerSelections: new Map(),
      audioCue: null,
      audioCues: [],
      audioSeq: 0,
      killerReady: new Set(),
      knightTargetSeat: null,
      knightChallengerId: null,
      createdAt: Date.now(),
      lastActiveAt: Date.now(),
      phaseTimer: null,
      awaitingNarrationSeq: 0,
      pendingAfterNarration: null,
    };

    this.rooms.set(code, room);
    this.tokenIndex.set(token, { code, playerId });
    return { room, player };
  }

  joinRoom(code: string, name: string): { room: RoomState; player: InternalPlayer } | { error: string } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return { error: "Room not found" };
    if (room.phase !== "LOBBY") return { error: "Game already started" };

    const takenSeats = new Set(room.players.map((p) => p.seat));
    let seat = 0;
    for (let s = 1; s <= room.playerCount; s++) {
      if (!takenSeats.has(s)) {
        seat = s;
        break;
      }
    }
    if (seat === 0) return { error: "Room is full" };

    const playerId = genId();
    const token = genToken();
    const player: InternalPlayer = {
      id: playerId,
      seat,
      name: name.trim().slice(0, 20) || `Player ${seat}`,
      alive: true,
      connected: true,
      isHost: false,
      isBot: false,
      sessionToken: token,
      role_id: null,
      lang: "en",
      actedThisPhase: false,
      healCharges: 1,
      knightAvailable: true,
      lastGuardSeat: null,
      voteTarget: null,
    };

    room.players.push(player);
    room.players.sort((a, b) => a.seat - b.seat);
    this.tokenIndex.set(token, { code: room.code, playerId });
    this.touch(room);
    return { room, player };
  }

  reconnect(token: string): { room: RoomState; player: InternalPlayer } | { error: string } {
    const ref = this.tokenIndex.get(token);
    if (!ref) return { error: "Invalid session" };
    const room = this.rooms.get(ref.code);
    if (!room) return { error: "Room expired" };
    const player = room.players.find((p) => p.id === ref.playerId);
    if (!player) return { error: "Player not found" };
    player.connected = true;
    this.touch(room);
    return { room, player };
  }

  setConnected(token: string, connected: boolean) {
    const ref = this.tokenIndex.get(token);
    if (!ref) return;
    const room = this.rooms.get(ref.code);
    if (!room) return;
    const player = room.players.find((p) => p.id === ref.playerId);
    if (player) {
      player.connected = connected;
      this.touch(room);
      this.broadcast(room);
    }
  }

  handleMessage(
    token: string | null,
    msg: ClientMessage,
  ): {
    room?: RoomState;
    player?: InternalPlayer;
    error?: string;
    purged?: boolean;
    endedByHost?: boolean;
  } {
    if (msg.type === "CREATE_ROOM") {
      const { room, player } = this.createRoom(msg.name, msg.lang);
      return { room, player };
    }
    if (msg.type === "JOIN_ROOM") {
      const result = this.joinRoom(msg.code, msg.name);
      if ("error" in result) return { error: result.error };
      return { room: result.room, player: result.player };
    }
    if (msg.type === "RECONNECT") {
      const result = this.reconnect(msg.sessionToken);
      if ("error" in result) return { error: result.error };
      return { room: result.room, player: result.player };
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
      case "SET_PLAYER_COUNT":
        return this.setPlayerCount(room, player, msg.count);
      case "SWAP_SEATS":
        return this.swapSeats(room, player, msg.seatA, msg.seatB);
      case "START_GAME":
        return this.startGame(room, player, !!msg.fillBots);
      case "SET_LANG":
        player.lang = msg.lang;
        return { room, player };
      case "NEXT_PHASE":
      case "READY_CONTINUE":
        return this.hostAdvance(room, player);
      case "END_GAME":
        return this.endGameByHost(room, player);
      case "NARRATION_DONE":
        return this.narrationDone(room, player, msg.audioSeq);
      case "NIGHT_ACTION":
        return this.nightAction(room, player, msg.payload);
      case "QUICK_ACTION":
        return this.quickAction(room, player, msg.payload);
      case "CAST_VOTE":
        return this.castVote(room, player, msg.targetSeat);
      case "KNIGHT_REVEAL":
        return this.knightReveal(room, player);
      case "KNIGHT_DUEL_TARGET":
        return this.knightDuelTarget(room, player, msg.targetSeat);
      default:
        return { error: "Unknown message" };
    }
  }

  private setPlayerCount(room: RoomState, player: InternalPlayer, count: number) {
    if (!player.isHost) return { error: "Host only" };
    if (room.phase !== "LOBBY") return { error: "Lobby only" };
    if (count < MIN_PLAYERS || count > MAX_PLAYERS) return { error: "Invalid count" };
    if (room.players.length > count) return { error: "Too many seated players" };

    room.playerCount = count;
    const preset = getPreset(count);
    room.mode = preset.mode;
    room.winCondition = preset.winCondition;
    return { room, player };
  }

  private swapSeats(
    room: RoomState,
    player: InternalPlayer,
    seatA: number,
    seatB: number,
  ) {
    if (room.phase !== "LOBBY") return { error: "Lobby only" };
    if (!player.isHost && player.seat !== seatA && player.seat !== seatB) {
      return { error: "Cannot swap those seats" };
    }
    const a = room.players.find((p) => p.seat === seatA);
    const b = room.players.find((p) => p.seat === seatB);
    if (!a || !b) return { error: "Empty seat" };
    a.seat = seatB;
    b.seat = seatA;
    room.players.sort((p, q) => p.seat - q.seat);
    return { room, player };
  }

  private fillEmptySeatsWithBots(room: RoomState) {
    const taken = new Set(room.players.map((p) => p.seat));
    for (let seat = 1; seat <= room.playerCount; seat++) {
      if (taken.has(seat)) continue;
      const token = genToken();
      const bot: InternalPlayer = {
        id: genId(),
        seat,
        name: `Bot ${seat}`,
        alive: true,
        connected: true,
        isHost: false,
        isBot: true,
        sessionToken: token,
        role_id: null,
        lang: "en",
        actedThisPhase: false,
        healCharges: 1,
        knightAvailable: true,
        lastGuardSeat: null,
        voteTarget: null,
      };
      room.players.push(bot);
      this.tokenIndex.set(token, { code: room.code, playerId: bot.id });
    }
    room.players.sort((a, b) => a.seat - b.seat);
  }

  private startGame(
    room: RoomState,
    player: InternalPlayer,
    fillBots: boolean,
  ) {
    if (!player.isHost) return { error: "Host only" };
    if (room.phase !== "LOBBY") return { error: "Already started" };

    if (fillBots) {
      if (room.players.length < 1) return { error: "Need at least one player" };
      this.fillEmptySeatsWithBots(room);
    } else if (room.players.length !== room.playerCount) {
      return { error: `Need exactly ${room.playerCount} players` };
    }

    const preset = getPreset(room.playerCount);
    room.mode = preset.mode;
    room.winCondition = preset.winCondition;
    const dealt = shuffle(preset.roles);
    room.players.forEach((p, i) => {
      p.role_id = dealt[i];
      p.alive = true;
      p.healCharges = p.role_id === "DOCTOR" ? 1 : 0;
      p.knightAvailable = p.role_id === "KNIGHT";
      p.lastGuardSeat = null;
      p.actedThisPhase = false;
    });
    room.centerCards =
      preset.mode === "QUICK" && preset.centerRoles
        ? shuffle(preset.centerRoles)
        : [];
    room.dayNumber = 0;
    room.nightNumber = 0;
    room.winner = null;
    room.winReason = "";
    room.lastDeaths = [];
    room.lastEliminated = null;
    room.phase = "ROLE_REVEAL";
    this.setCue(room, null);
    return { room, player };
  }

  private pickRandomSeat(
    room: RoomState,
    opts: {
      aliveOnly?: boolean;
      excludeSeats?: number[];
      excludeEvil?: boolean;
    } = {},
  ): number | null {
    const exclude = new Set(opts.excludeSeats ?? []);
    const candidates = room.players.filter((p) => {
      if (opts.aliveOnly && !p.alive) return false;
      if (exclude.has(p.seat)) return false;
      if (opts.excludeEvil && p.role_id && EVIL_ROLES.includes(p.role_id)) {
        return false;
      }
      return true;
    });
    if (candidates.length === 0) return null;
    return candidates[Math.floor(Math.random() * candidates.length)].seat;
  }

  /** Schedule bot actions after a short think pause (call after narration completes). */
  private queueBotActions(room: RoomState, delayMs = BOT_THINK_MS) {
    setTimeout(() => {
      if (room.phase === "GAME_OVER" || room.phase === "LOBBY") {
        return;
      }
      const acted = this.runBotActions(room);
      if (acted) this.broadcast(room);
    }, delayMs);
  }

  /** After wake narration finishes, let bots act. */
  private botsAfterNarration(room: RoomState) {
    this.continueAfterNarration(room, () => this.queueBotActions(room));
  }

  private narrationDone(
    room: RoomState,
    player: InternalPlayer,
    audioSeq: number,
  ) {
    if (!player.isHost) return { error: "Host only" };
    this.finishNarrationWait(room, audioSeq);
    return { room, player };
  }

  private endGameByHost(room: RoomState, player: InternalPlayer) {
    if (!player.isHost) return { error: "Host only" };
    this.clearNarrationWait(room);
    return { room, player, endedByHost: true };
  }

  private runBotActions(room: RoomState): boolean {
    switch (room.phase) {
      case "NIGHT_GUARD":
        return this.botGuard(room);
      case "NIGHT_KILLER":
        return this.botKillers(room);
      case "NIGHT_DOCTOR":
        return this.botDoctor(room);
      case "NIGHT_DETECTIVE":
        return this.botDetective(room);
      case "QUICK_NIGHT":
        return this.botQuickNight(room);
      case "DAY_VOTE":
        return this.botVotes(room);
      default:
        return false;
    }
  }

  private botGuard(room: RoomState): boolean {
    const guard = room.players.find(
      (p) => p.alive && p.isBot && p.role_id === "GUARD" && !p.actedThisPhase,
    );
    if (!guard) return false;
    const target = this.pickRandomSeat(room, {
      aliveOnly: true,
      excludeSeats:
        guard.lastGuardSeat != null ? [guard.lastGuardSeat] : undefined,
    });
    if (target == null) return false;
    this.nightAction(room, guard, {
      action: "GUARD_PROTECT",
      targetSeat: target,
    });
    return true;
  }

  private tryFinalizeKillerNight(room: RoomState) {
    const aliveEvil = room.players.filter(
      (p) => p.alive && p.role_id && EVIL_ROLES.includes(p.role_id),
    );
    if (aliveEvil.length === 0) return;
    if (!aliveEvil.every((k) => room.killerReady.has(k.id))) return;

    const seats = aliveEvil.map((k) => room.killerSelections.get(k.id));
    if (seats.some((s) => s == null)) return;
    const first = seats[0]!;
    if (!seats.every((s) => s === first)) return;

    room.nightKillSeat = first;
    this.setCue(room, "killer_sleep");
    this.continueAfterNarration(room, () => this.beginDoctor(room));
  }

  private botKillers(room: RoomState): boolean {
    const killers = room.players.filter(
      (p) => p.alive && p.role_id && EVIL_ROLES.includes(p.role_id),
    );
    if (killers.length === 0) return false;

    const humanPick = killers
      .filter((k) => !k.isBot)
      .map((k) => room.killerSelections.get(k.id))
      .find((s) => s != null);

    let target =
      humanPick ??
      this.pickRandomSeat(room, { aliveOnly: true, excludeEvil: true });
    if (target == null) return false;

    if (humanPick == null) {
      const botPick = killers
        .filter((k) => k.isBot)
        .map((k) => room.killerSelections.get(k.id))
        .find((s) => s != null);
      if (botPick != null) target = botPick;
    }

    let changed = false;
    for (const k of killers) {
      if (!k.isBot || room.killerReady.has(k.id)) continue;
      if (room.killerSelections.get(k.id) !== target) {
        room.killerSelections.set(k.id, target);
        changed = true;
      }
    }

    // Confirm bots once target is set (and matches humans if present)
    for (const k of killers) {
      if (!k.isBot || room.killerReady.has(k.id)) continue;
      if (room.killerSelections.get(k.id) == null) continue;
      if (humanPick != null && room.killerSelections.get(k.id) !== humanPick) {
        continue;
      }
      this.nightAction(room, k, { action: "KILLER_CONFIRM" });
      changed = true;
    }
    return changed;
  }

  private botDoctor(room: RoomState): boolean {
    const doctor = room.players.find(
      (p) => p.alive && p.isBot && p.role_id === "DOCTOR" && !p.actedThisPhase,
    );
    if (!doctor) return false;
    const useHeal =
      doctor.healCharges > 0 &&
      room.nightKillSeat != null &&
      Math.random() < 0.55;
    this.nightAction(room, doctor, {
      action: "DOCTOR_HEAL",
      useHeal,
    });
    return true;
  }

  private botDetective(room: RoomState): boolean {
    const detective = room.players.find(
      (p) =>
        p.alive && p.isBot && p.role_id === "DETECTIVE" && !p.actedThisPhase,
    );
    if (!detective) return false;
    const target = this.pickRandomSeat(room, {
      aliveOnly: true,
      excludeSeats: [detective.seat],
    });
    if (target == null) return false;
    this.nightAction(room, detective, {
      action: "DETECTIVE_INSPECT",
      targetSeat: target,
    });
    return true;
  }

  private botQuickNight(room: RoomState): boolean {
    let changed = false;
    for (const p of room.players) {
      if (!p.isBot || !p.alive || p.actedThisPhase) continue;
      if (p.role_id === "CIVILIAN" || !p.role_id) {
        p.actedThisPhase = true;
        changed = true;
        continue;
      }
      this.quickAction(room, p, { action: "SKIP" });
      changed = true;
    }
    return changed;
  }

  private botVotes(room: RoomState): boolean {
    let changed = false;
    const bots = room.players.filter(
      (p) => p.isBot && p.alive && !p.actedThisPhase,
    );
    for (const p of bots) {
      if (room.phase !== "DAY_VOTE") break;
      const target = this.pickRandomSeat(room, {
        aliveOnly: true,
        excludeSeats: [p.seat],
      });
      this.castVote(room, p, target);
      changed = true;
    }
    return changed;
  }

  private hostAdvance(room: RoomState, player: InternalPlayer) {
    if (!player.isHost) return { error: "Host only" };
    // Host force-advance cancels any pending narration wait
    this.clearNarrationWait(room);

    switch (room.phase) {
      case "ROLE_REVEAL":
        if (room.mode === "QUICK") {
          this.enterQuickNight(room);
        } else {
          this.enterNightStart(room);
        }
        break;
      case "QUICK_NIGHT":
        this.enterDiscussion(room);
        break;
      case "DAY_ANNOUNCE":
        this.enterDiscussion(room);
        break;
      case "DAY_DISCUSSION":
        this.enterVote(room);
        break;
      case "DAY_VOTE":
        this.resolveVotes(room);
        break;
      case "DAY_VOTE_RESULT":
        this.afterVoteResult(room);
        break;
      case "GAME_OVER":
        break;
      case "NIGHT_GUARD":
      case "NIGHT_KILLER":
      case "NIGHT_DOCTOR":
      case "NIGHT_DETECTIVE":
        // Host can skip if role absent/stuck
        this.advanceNightPhase(room);
        break;
      case "NIGHT_START":
        this.advanceNightPhase(room);
        break;
      case "KNIGHT_DUEL":
        break;
      default:
        break;
    }
    return { room, player };
  }

  private enterQuickNight(room: RoomState) {
    this.resetPhaseFlags(room);
    room.phase = "QUICK_NIGHT";
    room.nightNumber = 1;
    this.setCue(room, "night_start");
    if (room.players.some((p) => p.isBot && p.alive)) {
      this.botsAfterNarration(room);
    }
  }

  private enterNightStart(room: RoomState) {
    this.resetPhaseFlags(room);
    room.nightNumber += 1;
    room.nightGuardSeat = null;
    room.nightKillSeat = null;
    room.nightHealUsed = false;
    room.killerSelections.clear();
    room.killerReady.clear();
    room.lastDeaths = [];
    room.phase = "NIGHT_START";
    this.setCue(room, "night_start");
    this.continueAfterNarration(room, () => this.beginGuard(room));
  }

  private beginGuard(room: RoomState) {
    room.phase = "NIGHT_GUARD";
    this.resetPhaseFlags(room);

    // Role not in this player-count deal → skip silently (no Guard lines)
    if (!this.roleInDeal(room, "GUARD")) {
      this.setCue(room, null);
      this.beginKiller(room);
      return;
    }

    const guard = this.aliveWithRole(room, "GUARD");
    if (!guard) {
      // In deal but dead — silent pad so timing doesn't leak info
      this.setCue(room, null);
      this.scheduleAdvance(room, () => this.beginKiller(room), DEAD_ROLE_PAD_MS);
      return;
    }

    this.setCue(room, "guard_wake");
    if (guard.isBot) this.botsAfterNarration(room);
  }

  private beginKiller(room: RoomState) {
    room.phase = "NIGHT_KILLER";
    this.resetPhaseFlags(room);
    room.killerReady.clear();
    const killers = room.players.filter(
      (p) => p.alive && p.role_id && EVIL_ROLES.includes(p.role_id),
    );
    if (killers.length === 0) {
      this.setCue(room, null);
      this.beginDoctor(room);
      return;
    }
    this.setCue(room, "killer_wake");
    if (killers.some((k) => k.isBot)) this.botsAfterNarration(room);
  }

  private beginDoctor(room: RoomState) {
    room.phase = "NIGHT_DOCTOR";
    this.resetPhaseFlags(room);

    if (!this.roleInDeal(room, "DOCTOR")) {
      this.setCue(room, null);
      room.nightHealUsed = false;
      this.beginDetective(room);
      return;
    }

    const doctor = this.aliveWithRole(room, "DOCTOR");
    if (!doctor || doctor.healCharges <= 0) {
      room.nightHealUsed = false;
      this.setCue(room, null);
      this.scheduleAdvance(room, () => this.beginDetective(room), DEAD_ROLE_PAD_MS);
      return;
    }

    this.setCue(room, "doctor_wake");
    if (doctor.isBot) this.botsAfterNarration(room);
  }

  private beginDetective(room: RoomState) {
    room.phase = "NIGHT_DETECTIVE";
    this.resetPhaseFlags(room);

    if (!this.roleInDeal(room, "DETECTIVE")) {
      this.setCue(room, null);
      this.resolveNightAndDay(room);
      return;
    }

    const detective = this.aliveWithRole(room, "DETECTIVE");
    if (!detective) {
      this.setCue(room, null);
      this.scheduleAdvance(room, () => this.resolveNightAndDay(room), DEAD_ROLE_PAD_MS);
      return;
    }

    this.setCue(room, "detective_wake");
    if (detective.isBot) this.botsAfterNarration(room);
  }

  private advanceNightPhase(room: RoomState) {
    this.clearTimer(room);
    switch (room.phase) {
      case "NIGHT_START":
        this.beginGuard(room);
        break;
      case "NIGHT_GUARD":
        if (this.roleInDeal(room, "GUARD") && this.aliveWithRole(room, "GUARD")) {
          this.setCue(room, "guard_sleep");
          this.continueAfterNarration(room, () => this.beginKiller(room));
        } else {
          this.beginKiller(room);
        }
        break;
      case "NIGHT_KILLER":
        this.setCue(room, "killer_sleep");
        this.continueAfterNarration(room, () => this.beginDoctor(room));
        break;
      case "NIGHT_DOCTOR":
        if (this.roleInDeal(room, "DOCTOR") && this.aliveWithRole(room, "DOCTOR")) {
          this.setCue(room, "doctor_sleep");
          this.continueAfterNarration(room, () => this.beginDetective(room));
        } else {
          this.beginDetective(room);
        }
        break;
      case "NIGHT_DETECTIVE":
        if (
          this.roleInDeal(room, "DETECTIVE") &&
          this.aliveWithRole(room, "DETECTIVE")
        ) {
          this.setCue(room, "detective_sleep");
          this.continueAfterNarration(room, () => this.resolveNightAndDay(room));
        } else {
          this.resolveNightAndDay(room);
        }
        break;
    }
  }

  private toSeatStates(room: RoomState, forceAlive = false) {
    return room.players.map((p) => ({
      seat: p.seat,
      alive: forceAlive ? true : p.alive,
      role_id: p.role_id!,
    }));
  }

  private resolveNightAndDay(room: RoomState) {
    const result = resolveNightDeaths({
      killSeat: room.nightKillSeat,
      guardSeat: room.nightGuardSeat,
      healUsed: room.nightHealUsed,
    });
    room.lastDeaths = result.deaths;
    for (const seat of result.deaths) {
      const p = room.players.find((x) => x.seat === seat);
      if (p) p.alive = false;
    }

    const win = checkWinCondition(this.toSeatStates(room), room.winCondition);
    if (win.winner) {
      room.winner = win.winner;
      room.winReason = win.reason;
      room.phase = "GAME_OVER";
      this.setCue(room, "game_over");
      return;
    }

    room.dayNumber += 1;
    room.phase = "DAY_ANNOUNCE";
    // Always open with daybreak, then the night result line
    if (room.lastDeaths.length === 0) {
      this.setCues(room, ["day_break", "peaceful_night"]);
    } else {
      this.setCues(room, ["day_break", "death_announce"]);
    }
  }

  private enterDiscussion(room: RoomState) {
    this.clearTimer(room);
    this.resetPhaseFlags(room);
    room.phase = "DAY_DISCUSSION";
    this.setCue(room, "discussion_start");
    room.knightTargetSeat = null;
    room.knightChallengerId = null;
  }

  private enterVote(room: RoomState) {
    this.clearTimer(room);
    this.resetPhaseFlags(room);
    room.phase = "DAY_VOTE";
    this.setCue(room, "vote_start");
    if (room.players.some((p) => p.isBot && p.alive)) {
      this.botsAfterNarration(room);
    }
  }

  private castVote(
    room: RoomState,
    player: InternalPlayer,
    targetSeat: number | null,
  ) {
    if (room.phase !== "DAY_VOTE") return { error: "Not voting" };
    if (!player.alive) return { error: "Dead players cannot vote" };
    if (targetSeat != null) {
      const t = room.players.find((p) => p.seat === targetSeat);
      if (!t || !t.alive) return { error: "Invalid target" };
    }
    player.voteTarget = targetSeat;
    player.actedThisPhase = true;

    const alive = room.players.filter((p) => p.alive);
    if (alive.every((p) => p.actedThisPhase)) {
      this.resolveVotes(room);
    }
    return { room, player };
  }

  private resolveVotes(room: RoomState) {
    const tallies = new Map<number, number>();
    for (const p of room.players) {
      if (!p.alive || p.voteTarget == null) continue;
      tallies.set(p.voteTarget, (tallies.get(p.voteTarget) || 0) + 1);
    }
    let max = 0;
    let winners: number[] = [];
    for (const [seat, count] of tallies) {
      if (count > max) {
        max = count;
        winners = [seat];
      } else if (count === max) {
        winners.push(seat);
      }
    }

    room.phase = "DAY_VOTE_RESULT";

    if (winners.length === 1 && max > 0) {
      const seat = winners[0];
      room.lastEliminated = seat;
      const victim = room.players.find((p) => p.seat === seat);
      if (victim) victim.alive = false;
    } else {
      room.lastEliminated = null; // tie / no votes → nobody dies
    }

    const voteCue =
      room.lastEliminated != null ? "vote_eliminated" : "vote_nobody";

    if (room.mode === "QUICK") {
      const win = checkWinCondition(
        this.toSeatStates(room, true),
        "KILLER_VOTED",
        room.lastEliminated != null ? [room.lastEliminated] : [],
      );
      room.winner = win.winner;
      room.winReason = win.reason;
      room.phase = "GAME_OVER";
      this.setCues(room, [voteCue, "game_over"]);
      return;
    }

    const win = checkWinCondition(
      this.toSeatStates(room),
      room.winCondition,
      room.lastEliminated != null ? [room.lastEliminated] : [],
    );
    if (win.winner) {
      room.winner = win.winner;
      room.winReason = win.reason;
      room.phase = "GAME_OVER";
      this.setCues(room, [voteCue, "game_over"]);
    } else {
      this.setCue(room, voteCue);
    }
  }

  private afterVoteResult(room: RoomState) {
    if (room.phase === "GAME_OVER") return;
    const win = checkWinCondition(this.toSeatStates(room), room.winCondition);
    if (win.winner) {
      room.winner = win.winner;
      room.winReason = win.reason;
      room.phase = "GAME_OVER";
      this.setCue(room, "game_over");
      return;
    }
    this.enterNightStart(room);
  }

  private nightAction(
    room: RoomState,
    player: InternalPlayer,
    payload: NightActionPayload,
  ): { room?: RoomState; player?: InternalPlayer; error?: string } {
    if (!player.alive) return { error: "Dead" };

    switch (payload.action) {
      case "GUARD_PROTECT": {
        if (room.phase !== "NIGHT_GUARD" || player.role_id !== "GUARD") {
          return { error: "Not your turn" };
        }
        if (
          player.lastGuardSeat != null &&
          payload.targetSeat === player.lastGuardSeat
        ) {
          return { error: "Cannot protect same seat twice in a row" };
        }
        const t = room.players.find((p) => p.seat === payload.targetSeat);
        if (!t || !t.alive) return { error: "Invalid target" };
        room.nightGuardSeat = payload.targetSeat;
        player.lastGuardSeat = payload.targetSeat;
        player.actedThisPhase = true;
        this.setCue(room, "guard_sleep");
        this.continueAfterNarration(room, () => this.beginKiller(room));
        break;
      }
      case "KILLER_SELECT": {
        if (
          room.phase !== "NIGHT_KILLER" ||
          !player.role_id ||
          !EVIL_ROLES.includes(player.role_id)
        ) {
          return { error: "Not your turn" };
        }
        if (room.killerReady.has(player.id)) {
          return { error: "Unconfirm before changing target" };
        }
        if (payload.targetSeat == null) {
          room.killerSelections.delete(player.id);
          break;
        }
        const t = room.players.find((p) => p.seat === payload.targetSeat);
        if (!t || !t.alive) return { error: "Invalid target" };
        if (EVIL_ROLES.includes(t.role_id!)) {
          return { error: "Cannot kill Evil teammate" };
        }
        room.killerSelections.set(player.id, payload.targetSeat);
        if (!player.isBot && room.players.some((p) => p.isBot)) {
          this.queueBotActions(room, 400);
        }
        break;
      }
      case "KILLER_CONFIRM": {
        if (
          room.phase !== "NIGHT_KILLER" ||
          !player.role_id ||
          !EVIL_ROLES.includes(player.role_id)
        ) {
          return { error: "Not your turn" };
        }
        if (room.killerSelections.get(player.id) == null) {
          return { error: "Select a target first" };
        }
        room.killerReady.add(player.id);
        player.actedThisPhase = true;
        this.tryFinalizeKillerNight(room);
        if (!player.isBot && room.players.some((p) => p.isBot)) {
          this.queueBotActions(room, 300);
        }
        break;
      }
      case "KILLER_UNCONFIRM": {
        if (
          room.phase !== "NIGHT_KILLER" ||
          !player.role_id ||
          !EVIL_ROLES.includes(player.role_id)
        ) {
          return { error: "Not your turn" };
        }
        room.killerReady.delete(player.id);
        player.actedThisPhase = false;
        this.clearTimer(room);
        break;
      }
      case "DOCTOR_HEAL": {
        if (room.phase !== "NIGHT_DOCTOR" || player.role_id !== "DOCTOR") {
          return { error: "Not your turn" };
        }
        if (payload.useHeal) {
          if (player.healCharges <= 0) return { error: "No heal left" };
          if (room.nightKillSeat == null) {
            // Still allow using heal on "nobody" — wastes charge, no effect
          }
          player.healCharges -= 1;
          room.nightHealUsed = true;
        } else {
          room.nightHealUsed = false;
        }
        player.actedThisPhase = true;
        this.setCue(room, "doctor_sleep");
        this.continueAfterNarration(room, () => this.beginDetective(room));
        break;
      }
      case "DETECTIVE_INSPECT": {
        if (
          room.phase !== "NIGHT_DETECTIVE" ||
          player.role_id !== "DETECTIVE"
        ) {
          return { error: "Not your turn" };
        }
        const t = room.players.find((p) => p.seat === payload.targetSeat);
        if (!t || !t.alive || t.id === player.id) {
          return { error: "Invalid target" };
        }
        player.investigateResult = investigatedAlignment(t.role_id!);
        player.actedThisPhase = true;
        this.setCue(room, "detective_sleep");
        this.continueAfterNarration(room, () => this.resolveNightAndDay(room));
        break;
      }
    }
    return { room, player };
  }

  private quickAction(
    room: RoomState,
    player: InternalPlayer,
    payload: QuickActionPayload,
  ) {
    if (room.phase !== "QUICK_NIGHT") return { error: "Not quick night" };
    if (!player.alive || !player.role_id) return { error: "Invalid" };
    if (player.actedThisPhase) return { error: "Already acted" };

    // Civilians skip; special roles may peek/swap center
    if (player.role_id === "CIVILIAN") {
      player.actedThisPhase = true;
      return { room, player };
    }

    if (payload.action === "SKIP") {
      player.actedThisPhase = true;
      return { room, player };
    }

    if (
      payload.centerIndex < 0 ||
      payload.centerIndex >= room.centerCards.length
    ) {
      return { error: "Invalid center card" };
    }

    if (payload.action === "PEEK_CENTER") {
      player.centerPeek = {
        index: payload.centerIndex,
        role_id: room.centerCards[payload.centerIndex],
      };
      player.actedThisPhase = true;
    } else if (payload.action === "SWAP_CENTER") {
      const tmp = player.role_id;
      player.role_id = room.centerCards[payload.centerIndex];
      room.centerCards[payload.centerIndex] = tmp;
      // Update heal/knight flags if role changed
      player.healCharges = player.role_id === "DOCTOR" ? player.healCharges || 1 : 0;
      player.knightAvailable = player.role_id === "KNIGHT";
      player.actedThisPhase = true;
    }

    return { room, player };
  }

  private knightReveal(room: RoomState, player: InternalPlayer) {
    if (room.phase !== "DAY_DISCUSSION") return { error: "Discussion only" };
    if (player.role_id !== "KNIGHT" || !player.alive) {
      return { error: "Not knight" };
    }
    if (!player.knightAvailable) return { error: "Already used" };
    room.phase = "KNIGHT_DUEL";
    room.knightChallengerId = player.id;
    this.setCue(room, "knight_duel");
    this.clearTimer(room);
    return { room, player };
  }

  private knightDuelTarget(
    room: RoomState,
    player: InternalPlayer,
    targetSeat: number,
  ) {
    if (room.phase !== "KNIGHT_DUEL") return { error: "Not in duel" };
    if (player.id !== room.knightChallengerId) return { error: "Not challenger" };
    const target = room.players.find((p) => p.seat === targetSeat);
    if (!target || !target.alive || target.id === player.id) {
      return { error: "Invalid target" };
    }

    player.knightAvailable = false;
    room.knightTargetSeat = targetSeat;

    const result = resolveKnightDuel(
      player.seat,
      targetSeat,
      this.toSeatStates(room),
    );

    for (const seat of result.deaths) {
      const p = room.players.find((x) => x.seat === seat);
      if (p) p.alive = false;
    }
    room.lastEliminated = result.deaths[0] ?? null;
    room.lastDeaths = result.deaths;

    const win = checkWinCondition(this.toSeatStates(room), room.winCondition);

    if (win.winner) {
      room.winner = win.winner;
      room.winReason = win.reason;
      room.phase = "GAME_OVER";
      this.setCue(room, "game_over");
      return { room, player };
    }

    if (result.evilKilled) {
      // Skip vote → night
      this.enterNightStart(room);
    } else {
      // Knight died, resume discussion (host advances when ready)
      room.phase = "DAY_DISCUSSION";
      this.setCue(room, null);
    }
    return { room, player };
  }

  buildPublicState(room: RoomState): RoomPublicState {
    return {
      code: room.code,
      phase: room.phase,
      mode: room.mode,
      winCondition: room.winCondition,
      playerCount: room.playerCount,
      dayNumber: room.dayNumber,
      nightNumber: room.nightNumber,
      players: room.players.map((p) => ({
        id: p.id,
        seat: p.seat,
        name: p.name,
        alive: p.alive,
        connected: p.connected,
        isHost: p.isHost,
        isBot: p.isBot,
        ...(room.phase === "GAME_OVER" && p.role_id
          ? { role_id: p.role_id }
          : {}),
      })),
      hostId: room.hostId,
      lastDeaths: room.lastDeaths,
      lastEliminated: room.lastEliminated,
      winner: room.winner,
      winReason: room.winReason || undefined,
      rolePreview: rolePreviewForCount(room.playerCount),
      centerCardCount: room.mode === "QUICK" ? 3 : 0,
      audioCue: room.audioCue,
      audioCues: room.audioCues.length ? room.audioCues : undefined,
      audioSeq: room.audioSeq,
      knightTargetSeat: room.knightTargetSeat,
    };
  }

  buildPrivate(room: RoomState, player: InternalPlayer): PlayerPrivate | undefined {
    if (!player.role_id || room.phase === "LOBBY") return undefined;

    const priv: PlayerPrivate = {
      role_id: player.role_id,
      alignment: alignmentOf(player.role_id),
      healCharges: player.role_id === "DOCTOR" ? player.healCharges : undefined,
      knightAvailable:
        player.role_id === "KNIGHT" ? player.knightAvailable : undefined,
      lastGuardSeat:
        player.role_id === "GUARD" ? player.lastGuardSeat : undefined,
      actedThisPhase: player.actedThisPhase,
    };

    if (player.investigateResult) {
      priv.investigateResult = player.investigateResult;
    }
    if (player.centerPeek) {
      priv.centerPeek = player.centerPeek;
    }

    // Doctor sees killer target during NIGHT_DOCTOR
    if (
      player.role_id === "DOCTOR" &&
      room.phase === "NIGHT_DOCTOR" &&
      player.alive
    ) {
      priv.killerTargetSeat = room.nightKillSeat;
    }

    // Evil teammates + live consensus during killer night
    if (player.role_id && EVIL_ROLES.includes(player.role_id) && player.alive) {
      priv.evilTeammates = room.players
        .filter(
          (p) =>
            p.id !== player.id &&
            p.alive &&
            p.role_id &&
            EVIL_ROLES.includes(p.role_id),
        )
        .map((p) => ({ seat: p.seat, role_id: p.role_id! }));

      if (room.phase === "NIGHT_KILLER") {
        const votes: Record<number, number[]> = {};
        for (const [pid, target] of room.killerSelections) {
          const voter = room.players.find((p) => p.id === pid);
          if (!voter) continue;
          if (!votes[target]) votes[target] = [];
          votes[target].push(voter.seat);
        }
        priv.killerVotes = votes;
        priv.myKillerTarget = room.killerSelections.get(player.id) ?? null;
        priv.killerConfirmed = room.killerReady.has(player.id);
      }
    }

    return priv;
  }

  private cleanup() {
    const now = Date.now();
    for (const [code, room] of this.rooms) {
      const idle = now - room.lastActiveAt > IDLE_TTL_MS;
      const gameOverIdle =
        room.phase === "GAME_OVER" && now - room.lastActiveAt > 30 * 60 * 1000;
      if (idle || gameOverIdle) {
        this.clearNarrationWait(room);
        for (const p of room.players) {
          this.tokenIndex.delete(p.sessionToken);
        }
        this.rooms.delete(code);
      }
    }
  }
}
