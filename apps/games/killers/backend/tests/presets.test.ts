import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { PLAYER_PRESETS, getPreset, EVIL_ROLES } from "../../shared/constants";
import { checkWinCondition } from "../src/engine/winConditions";

describe("3–12 player presets", () => {
  it("defines presets for every count 3..12", () => {
    for (let n = 3; n <= 12; n++) {
      const p = getPreset(n);
      assert.equal(p.playerCount, n);
      assert.equal(p.roles.length, n);
    }
  });

  it("3–5 are QUICK with KILLER_VOTED", () => {
    for (const n of [3, 4, 5]) {
      const p = PLAYER_PRESETS[n];
      assert.equal(p.mode, "QUICK");
      assert.equal(p.winCondition, "KILLER_VOTED");
      assert.equal(p.centerRoles?.length, 3);
      assert.ok(p.roles.includes("KILLER"));
      assert.ok(p.roles.includes("DETECTIVE"));
      assert.ok(p.roles.includes("DOCTOR"));
    }
  });

  it("6–12 are CLASSIC TU_BIAN", () => {
    for (let n = 6; n <= 12; n++) {
      assert.equal(PLAYER_PRESETS[n].mode, "CLASSIC");
      assert.equal(PLAYER_PRESETS[n].winCondition, "TU_BIAN");
    }
  });

  it("8–12 include Silent Killer", () => {
    for (let n = 8; n <= 12; n++) {
      assert.ok(PLAYER_PRESETS[n].roles.includes("SILENT_KILLER"));
    }
  });

  it("8-player sweet spot composition", () => {
    const roles = [...PLAYER_PRESETS[8].roles].sort();
    const expected = [
      "KILLER",
      "KILLER",
      "SILENT_KILLER",
      "DETECTIVE",
      "DOCTOR",
      "GUARD",
      "CIVILIAN",
      "CIVILIAN",
    ].sort();
    assert.deepEqual(roles, expected);
  });

  it("PARITY: Evil wins when Evil >= Good alive", () => {
    const r = checkWinCondition(
      [
        { seat: 1, alive: true, role_id: "KILLER" },
        { seat: 2, alive: true, role_id: "KILLER" },
        { seat: 3, alive: true, role_id: "CIVILIAN" },
        { seat: 4, alive: false, role_id: "DETECTIVE" },
      ],
      "PARITY",
    );
    assert.equal(r.winner, "EVIL");
  });

  it("TU_BIAN: Evil wins when all civilians dead", () => {
    const r = checkWinCondition(
      [
        { seat: 1, alive: true, role_id: "KILLER" },
        { seat: 2, alive: true, role_id: "DETECTIVE" },
        { seat: 3, alive: false, role_id: "CIVILIAN" },
        { seat: 4, alive: false, role_id: "CIVILIAN" },
      ],
      "TU_BIAN",
    );
    assert.equal(r.winner, "EVIL");
    assert.equal(r.reason, "ALL_CIVILIANS_DEAD");
  });

  it("TU_BIAN: Evil wins when all special good dead", () => {
    const r = checkWinCondition(
      [
        { seat: 1, alive: true, role_id: "KILLER" },
        { seat: 2, alive: false, role_id: "DETECTIVE" },
        { seat: 3, alive: false, role_id: "DOCTOR" },
        { seat: 4, alive: true, role_id: "CIVILIAN" },
      ],
      "TU_BIAN",
    );
    assert.equal(r.winner, "EVIL");
    assert.equal(r.reason, "ALL_SPECIAL_GOOD_DEAD");
  });

  it("TU_BIAN: Good wins when all Evil dead", () => {
    const r = checkWinCondition(
      [
        { seat: 1, alive: false, role_id: "KILLER" },
        { seat: 2, alive: false, role_id: "SILENT_KILLER" },
        { seat: 3, alive: true, role_id: "DETECTIVE" },
        { seat: 4, alive: true, role_id: "CIVILIAN" },
      ],
      "TU_BIAN",
    );
    assert.equal(r.winner, "GOOD");
  });

  it("KILLER_VOTED: Good wins if evil voted out", () => {
    const seats = [
      { seat: 1, alive: true, role_id: "KILLER" as const },
      { seat: 2, alive: true, role_id: "DETECTIVE" as const },
      { seat: 3, alive: true, role_id: "DOCTOR" as const },
    ];
    const r = checkWinCondition(seats, "KILLER_VOTED", [1]);
    assert.equal(r.winner, "GOOD");
    assert.ok(EVIL_ROLES.includes("KILLER"));
  });

  it("KILLER_VOTED: Evil wins if civilian voted out", () => {
    const seats = [
      { seat: 1, alive: true, role_id: "KILLER" as const },
      { seat: 2, alive: true, role_id: "CIVILIAN" as const },
      { seat: 3, alive: true, role_id: "DOCTOR" as const },
    ];
    const r = checkWinCondition(seats, "KILLER_VOTED", [2]);
    assert.equal(r.winner, "EVIL");
  });
});
