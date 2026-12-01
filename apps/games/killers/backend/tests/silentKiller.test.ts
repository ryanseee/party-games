import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  investigatedAlignment,
  alignmentOf,
} from "../../shared/constants";

describe("Silent Killer investigation", () => {
  it("true alignment is EVIL", () => {
    assert.equal(alignmentOf("SILENT_KILLER"), "EVIL");
  });

  it("appears GOOD when investigated by Detective", () => {
    assert.equal(investigatedAlignment("SILENT_KILLER"), "GOOD");
  });

  it("normal Killer appears EVIL", () => {
    assert.equal(investigatedAlignment("KILLER"), "EVIL");
  });

  it("Detective appears GOOD", () => {
    assert.equal(investigatedAlignment("DETECTIVE"), "GOOD");
  });
});
