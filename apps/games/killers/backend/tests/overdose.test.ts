import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolveNightDeaths } from "../src/engine/nightResolution";

describe("Night Overdose rule", () => {
  it("dies when unguarded and unhealed", () => {
    const r = resolveNightDeaths({
      killSeat: 3,
      guardSeat: 1,
      healUsed: false,
    });
    assert.deepEqual(r.deaths, [3]);
    assert.equal(r.overdose, false);
    assert.equal(r.survived, false);
  });

  it("survives when guarded only", () => {
    const r = resolveNightDeaths({
      killSeat: 3,
      guardSeat: 3,
      healUsed: false,
    });
    assert.deepEqual(r.deaths, []);
    assert.equal(r.survived, true);
  });

  it("survives when healed only", () => {
    const r = resolveNightDeaths({
      killSeat: 3,
      guardSeat: 1,
      healUsed: true,
    });
    assert.deepEqual(r.deaths, []);
    assert.equal(r.survived, true);
  });

  it("OVERDOSE: dies when guarded AND healed", () => {
    const r = resolveNightDeaths({
      killSeat: 3,
      guardSeat: 3,
      healUsed: true,
    });
    assert.deepEqual(r.deaths, [3]);
    assert.equal(r.overdose, true);
    assert.equal(r.survived, false);
  });

  it("peaceful when no kill target", () => {
    const r = resolveNightDeaths({
      killSeat: null,
      guardSeat: 2,
      healUsed: true,
    });
    assert.deepEqual(r.deaths, []);
    assert.equal(r.survived, true);
  });
});
