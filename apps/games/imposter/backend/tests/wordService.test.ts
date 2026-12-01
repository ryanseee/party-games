import test from "node:test";
import assert from "node:assert/strict";
import { WordService } from "../src/services/wordService";
import { CURATED_WORD_BANK } from "../src/data/wordBank";

test("WordService avoids repeating words until pool runs out", async () => {
  const service = new WordService({ apiEnabled: false });
  const used = new Set<string>();
  const category = "animals";
  const expectedSize = CURATED_WORD_BANK[category].length;

  const firstPass = new Set<string>();
  for (let i = 0; i < expectedSize; i++) {
    const picked = await service.pickWord([category], used);
    assert.equal(picked.categoryId, category);
    assert.equal(firstPass.has(picked.word.toLowerCase()), false);
    firstPass.add(picked.word.toLowerCase());
  }

  assert.equal(firstPass.size, expectedSize);
  assert.equal(used.size, expectedSize);

  // Next pick resets pool and still returns a valid word
  const wrapped = await service.pickWord([category], used);
  assert.equal(wrapped.categoryId, category);
  assert.ok(wrapped.word.length > 0);
  assert.ok(wrapped.hint.length > 0);
});

test("WordService uses free Datamuse API when available and filters hints safely", async () => {
  const mockFetch = async (input: string | URL) => {
    const url = String(input);
    if (url.includes("topics=")) {
      return {
        ok: true,
        async json() {
          return [
            { word: "tiger", tags: ["n", "f:15.2"] },
            { word: "obscureterm", tags: ["n", "f:0.1"] }, // too low freq
            { word: "run", tags: ["v", "f:50.0"] }, // not noun
          ];
        },
      };
    }
    if (url.includes("rel_trg=")) {
      return {
        ok: true,
        async json() {
          return [
            { word: "tiger" }, // exact match -> must be skipped
            { word: "tigers" }, // shares prefix -> must be skipped
            { word: "stripes" }, // valid subtle hint
          ];
        },
      };
    }
    return { ok: false, async json() { return []; } };
  };

  // Force Math.random to pick API path (< 0.5)
  const origRandom = Math.random;
  Math.random = () => 0.1;
  try {
    const service = new WordService({ fetchFn: mockFetch, apiEnabled: true });
    const used = new Set<string>();
    const picked = await service.pickWord(["animals"], used);
    assert.equal(picked.source, "api");
    assert.equal(picked.word, "Tiger");
    assert.equal(picked.hint, "Stripes");
  } finally {
    Math.random = origRandom;
  }
});

test("WordService falls back cleanly to curated word bank when API errors", async () => {
  const failingFetch = async () => {
    throw new Error("Network unreachable");
  };

  const service = new WordService({ fetchFn: failingFetch, apiEnabled: true });
  const used = new Set<string>();
  const picked = await service.pickWord(["food"], used);
  assert.equal(picked.source, "curated");
  assert.equal(picked.categoryId, "food");
  assert.ok(picked.word.length > 0);
  assert.ok(picked.hint.length > 0);
});
