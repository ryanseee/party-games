import {
  SPECIAL_GOOD,
  EVIL_ROLES,
  alignmentOf,
} from "../../../shared/constants";
import type { RoleId, WinCondition, WinnerSide } from "../../../shared/types";

export interface SeatState {
  seat: number;
  alive: boolean;
  role_id: RoleId;
}

export interface WinCheckResult {
  winner: WinnerSide;
  reason: string;
}

export function checkWinCondition(
  seats: SeatState[],
  winCondition: WinCondition,
  /** For KILLER_VOTED: seats eliminated in the final vote. */
  votedOutSeats: number[] = [],
): WinCheckResult {
  const alive = seats.filter((s) => s.alive);
  const aliveEvil = alive.filter((s) => EVIL_ROLES.includes(s.role_id));
  const aliveGood = alive.filter((s) => alignmentOf(s.role_id) === "GOOD");

  if (winCondition === "KILLER_VOTED") {
    const killedKiller = votedOutSeats.some((seat) => {
      const p = seats.find((s) => s.seat === seat);
      return p && EVIL_ROLES.includes(p.role_id);
    });
    if (killedKiller) {
      return { winner: "GOOD", reason: "KILLER_VOTED_OUT" };
    }
    // Only finalize after a vote has happened
    if (votedOutSeats.length > 0) {
      return { winner: "EVIL", reason: "KILLER_SURVIVED_VOTE" };
    }
    return { winner: null, reason: "" };
  }

  if (aliveEvil.length === 0) {
    return { winner: "GOOD", reason: "ALL_EVIL_DEAD" };
  }

  if (winCondition === "PARITY") {
    if (aliveEvil.length >= aliveGood.length) {
      return { winner: "EVIL", reason: "PARITY" };
    }
    return { winner: null, reason: "" };
  }

  // TU_BIAN — Slaughter One Side
  const aliveCivilians = alive.filter((s) => s.role_id === "CIVILIAN");
  const aliveSpecialGood = alive.filter((s) =>
    SPECIAL_GOOD.includes(s.role_id),
  );

  if (aliveCivilians.length === 0) {
    return { winner: "EVIL", reason: "ALL_CIVILIANS_DEAD" };
  }
  if (aliveSpecialGood.length === 0) {
    return { winner: "EVIL", reason: "ALL_SPECIAL_GOOD_DEAD" };
  }

  return { winner: null, reason: "" };
}

/** Knight duel: if target EVIL → target dies; if GOOD → knight dies. */
export function resolveKnightDuel(
  knightSeat: number,
  targetSeat: number,
  seats: SeatState[],
): { deaths: number[]; evilKilled: boolean } {
  const target = seats.find((s) => s.seat === targetSeat);
  if (!target) return { deaths: [], evilKilled: false };
  if (EVIL_ROLES.includes(target.role_id)) {
    return { deaths: [targetSeat], evilKilled: true };
  }
  return { deaths: [knightSeat], evilKilled: false };
}
