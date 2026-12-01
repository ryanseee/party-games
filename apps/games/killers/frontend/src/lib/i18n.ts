import type { GamePhase, Lang, RoleId, WinCondition } from "../../../shared/types";
import { ROLE_META } from "../../../shared/constants";

type Dict = Record<string, string>;

const en: Dict = {
  title: "KILLERS",
  tagline: "3–12 players",
  createRoom: "Create Room",
  joinRoom: "Join Room",
  yourName: "Your name",
  roomCode: "Room code",
  startGame: "Start Game",
  startWithBots: "Start with Bots",
  startWithBotsHint: "Empty seats become bots",
  players: "Players",
  seats: "Seats",
  swap: "Swap",
  waiting: "Waiting for players…",
  host: "Host",
  you: "You",
  bot: "Bot",
  modeQuick: "Quick Mode",
  modeClassic: "Classic Mode",
  winKillerVoted: "Civilians win if a Killer is voted out",
  winParity: "Killers win when Killers ≥ living civilians team",
  winTuBian: "Killers win by wiping all Civilians OR all special roles",
  tapToPeek: "Tap to Peek",
  hideRole: "Hide",
  nextPhase: "Next Phase",
  endGame: "End Game",
  endGameConfirm: "End this game for everyone?",
  endGameConfirmYes: "End Game",
  endGameCancel: "Cancel",
  hostEndedGame: "The host has ended the game.",
  acknowledge: "OK",
  serverCleared: "All sessions cleared",
  alive: "Alive",
  dead: "Dead",
  confirmTarget: "Confirm Target",
  unconfirmTarget: "Unconfirm",
  selectTarget: "Tap a seat to target",
  tapAgainClear: "Tap again to clear",
  confirmed: "Confirmed",
  waitingTeammates: "Waiting for teammates…",
  useHeal: "Use Heal",
  skipHeal: "Skip Heal",
  protect: "Protect",
  investigate: "Investigate",
  castVote: "Confirm Vote",
  skipVote: "Abstain",
  voted: "Vote locked",
  revealBadge: "Reveal Badge",
  duelPick: "Choose duel target",
  peekCenter: "Peek center",
  swapCenter: "Swap with center",
  skipAction: "Skip",
  centerCards: "Center cards",
  gameOver: "Game Over",
  goodWins: "Civilians have won",
  evilWins: "Killers have won",
  reasonAllEvilDead: "All Killers were eliminated",
  reasonAllCiviliansDead: "All Civilians were eliminated",
  reasonAllSpecialGoodDead: "All special roles were eliminated",
  reasonParity: "Killers matched or outnumbered the living good team",
  reasonKillerVotedOut: "A Killer was voted out",
  reasonKillerSurvivedVote: "No Killer was voted out",
  peaceful: "Peaceful night — nobody died",
  connecting: "Connecting…",
  reconnect: "Reconnecting…",
  needPlayers: "Waiting for players",
  resultGood: "Result: GOOD",
  resultEvil: "Result: EVIL",
  healLeft: "Heal charges",
  killerTarget: "Killer target tonight",
  teammates: "Teammates",
  backHome: "Back to Home",
};

const zh: Dict = {
  title: "杀手",
  tagline: "3–12 人",
  createRoom: "创建房间",
  joinRoom: "加入房间",
  yourName: "你的名字",
  roomCode: "房间码",
  startGame: "开始游戏",
  startWithBots: "用机器人开始",
  startWithBotsHint: "空位将由机器人填充",
  players: "人数",
  seats: "座位",
  swap: "换座",
  waiting: "等待玩家加入…",
  host: "房主",
  you: "你",
  bot: "机器人",
  modeQuick: "快速模式",
  modeClassic: "经典模式",
  winKillerVoted: "投出杀手则平民阵营胜",
  winParity: "杀手人数≥存活好人则杀手胜",
  winTuBian: "屠边（屠尽平民或屠尽神职）",
  tapToPeek: "点按查看身份",
  hideRole: "隐藏",
  nextPhase: "下一阶段",
  endGame: "结束游戏",
  endGameConfirm: "确定结束本局并让所有人离开？",
  endGameConfirmYes: "结束游戏",
  endGameCancel: "取消",
  hostEndedGame: "房主已结束本局。",
  acknowledge: "好的",
  serverCleared: "已清除全部对局",
  alive: "存活",
  dead: "出局",
  confirmTarget: "确认刀口",
  unconfirmTarget: "取消确认",
  selectTarget: "点选手牌选择目标",
  tapAgainClear: "再点一次取消",
  confirmed: "已确认",
  waitingTeammates: "等待队友确认…",
  useHeal: "使用解药",
  skipHeal: "不救",
  protect: "守护",
  investigate: "查验",
  castVote: "确认投票",
  skipVote: "弃票",
  voted: "已投票",
  revealBadge: "亮出身份",
  duelPick: "选择决斗目标",
  peekCenter: "查看底牌",
  swapCenter: "与底牌交换",
  skipAction: "跳过",
  centerCards: "底牌",
  gameOver: "游戏结束",
  goodWins: "平民阵营胜利",
  evilWins: "杀手胜利",
  reasonAllEvilDead: "所有杀手均已出局",
  reasonAllCiviliansDead: "所有平民均已出局",
  reasonAllSpecialGoodDead: "所有神职均已出局",
  reasonParity: "杀手人数已追平或超过存活好人",
  reasonKillerVotedOut: "杀手被投票出局",
  reasonKillerSurvivedVote: "本轮未投出杀手",
  peaceful: "昨晚是平安夜",
  connecting: "连接中…",
  reconnect: "重新连接中…",
  needPlayers: "等待玩家加入",
  resultGood: "查验结果：好人",
  resultEvil: "查验结果：杀手",
  healLeft: "剩余解药",
  killerTarget: "今晚刀口",
  teammates: "队友",
  backHome: "返回首页",
};

const PHASE_EN: Record<GamePhase, string> = {
  LOBBY: "Lobby",
  ROLE_REVEAL: "Role Reveal",
  QUICK_NIGHT: "Night · Peek / Swap",
  NIGHT_START: "Night falls",
  NIGHT_GUARD: "Guard wakes",
  NIGHT_KILLER: "Killers wake",
  NIGHT_DOCTOR: "Doctor wakes",
  NIGHT_DETECTIVE: "Detective wakes",
  DAY_ANNOUNCE: "Day break",
  DAY_DISCUSSION: "Discussion",
  KNIGHT_DUEL: "Knight Duel",
  DAY_VOTE: "Vote",
  DAY_VOTE_RESULT: "Vote Result",
  GAME_OVER: "Game Over",
};

const PHASE_ZH: Record<GamePhase, string> = {
  LOBBY: "大厅",
  ROLE_REVEAL: "查看身份",
  QUICK_NIGHT: "夜晚 · 底牌",
  NIGHT_START: "天黑",
  NIGHT_GUARD: "保镖行动",
  NIGHT_KILLER: "杀手行动",
  NIGHT_DOCTOR: "医生行动",
  NIGHT_DETECTIVE: "警察行动",
  DAY_ANNOUNCE: "天亮",
  DAY_DISCUSSION: "讨论",
  KNIGHT_DUEL: "骑士决斗",
  DAY_VOTE: "投票",
  DAY_VOTE_RESULT: "投票结果",
  GAME_OVER: "游戏结束",
};

export function t(lang: Lang, key: string): string {
  return (lang === "zh" ? zh : en)[key] ?? key;
}

export function roleName(lang: Lang, roleId: RoleId): string {
  return ROLE_META[roleId][lang];
}

export function phaseLabel(
  lang: Lang,
  phase: GamePhase,
  dayNumber: number,
  nightNumber: number,
): string {
  const base = lang === "zh" ? PHASE_ZH[phase] : PHASE_EN[phase];
  if (phase.startsWith("NIGHT") || phase === "QUICK_NIGHT") {
    return lang === "zh"
      ? `第${nightNumber}夜 · ${base}`
      : `Night ${nightNumber} · ${base}`;
  }
  if (
    phase.startsWith("DAY") ||
    phase === "KNIGHT_DUEL" ||
    phase === "ROLE_REVEAL"
  ) {
    if (dayNumber > 0) {
      return lang === "zh"
        ? `第${dayNumber}天 · ${base}`
        : `Day ${dayNumber} · ${base}`;
    }
  }
  return base;
}

export function winConditionLabel(lang: Lang, wc: WinCondition): string {
  if (wc === "KILLER_VOTED") return t(lang, "winKillerVoted");
  if (wc === "PARITY") return t(lang, "winParity");
  return t(lang, "winTuBian");
}

export function winReasonLabel(lang: Lang, reason?: string | null): string {
  if (!reason) return "";
  switch (reason) {
    case "ALL_EVIL_DEAD":
      return t(lang, "reasonAllEvilDead");
    case "ALL_CIVILIANS_DEAD":
      return t(lang, "reasonAllCiviliansDead");
    case "ALL_SPECIAL_GOOD_DEAD":
      return t(lang, "reasonAllSpecialGoodDead");
    case "PARITY":
      return t(lang, "reasonParity");
    case "KILLER_VOTED_OUT":
      return t(lang, "reasonKillerVotedOut");
    case "KILLER_SURVIVED_VOTE":
      return t(lang, "reasonKillerSurvivedVote");
    default:
      return reason.replace(/_/g, " ").toLowerCase();
  }
}
