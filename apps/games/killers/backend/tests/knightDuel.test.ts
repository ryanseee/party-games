import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolveKnightDuel } from "../src/engine/winConditions";
import type { SeatState } from "../src/engine/winConditions";

const seats: SeatState[] = [
  { seat: 1, alive: true, role_id: "KNIGHT" },
  { seat: 2, alive: true, role_id: "KILLER" },
  { seat: 3, alive: true, role_id: "CIVILIAN" },
  { seat: 4, alive: true, role_id: "SILENT_KILLER" },
];

describe("Knight Duel", () => {
  it("kills EVIL target and reports evilKilled", () => {
    const r = resolveKnightDuel(1, 2, seats);
    assert.deepEqual(r.deaths, [2]);
    assert.equal(r.evilKilled, true);
  });

  it("kills Silent Killer as EVIL", () => {
    const r = resolveKnightDuel(1, 4, seats);
    assert.deepEqual(r.deaths, [4]);
    assert.equal(r.evilKilled, true);
  });

  it("Knight dies when targeting GOOD", () => {
    const r = resolveKnightDuel(1, 3, seats);
    assert.deepEqual(r.deaths, [1]);
    assert.equal(r.evilKilled, false);
  });
});
