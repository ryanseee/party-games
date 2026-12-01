/**
 * Night death resolution including Overdose rule.
 *
 * Let T_kill = Killer target, T_guard = Guard protected seat, T_heal = Doctor healed.
 * - If T_guard === T_kill AND T_heal === true → Overdose: T_kill DIES
 * - Else if T_guard === T_kill OR T_heal === true → T_kill SURVIVES
 * - Else → T_kill DIES
 */

export interface NightTargets {
  killSeat: number | null;
  guardSeat: number | null;
  healUsed: boolean;
}

export interface NightResolution {
  deaths: number[];
  overdose: boolean;
  survived: boolean;
}

export function resolveNightDeaths(targets: NightTargets): NightResolution {
  const { killSeat, guardSeat, healUsed } = targets;

  if (killSeat == null) {
    return { deaths: [], overdose: false, survived: true };
  }

  const guarded = guardSeat === killSeat;
  const healed = healUsed === true;

  if (guarded && healed) {
    return { deaths: [killSeat], overdose: true, survived: false };
  }
  if (guarded || healed) {
    return { deaths: [], overdose: false, survived: true };
  }
  return { deaths: [killSeat], overdose: false, survived: false };
}
