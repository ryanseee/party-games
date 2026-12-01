import { CATEGORIES, type CategoryMeta } from "../../../shared/types";
import { CURATED_WORD_BANK, type WordEntry } from "../data/wordBank";

export interface PickedWord {
  word: string;
  hint: string;
  categoryId: string;
  categoryLabel: string;
  source: "api" | "curated";
}

interface DatamuseWord {
  word: string;
  score?: number;
  tags?: string[];
}

export type FetchLike = (
  input: string | URL,
  init?: RequestInit,
) => Promise<{
  ok: boolean;
  json(): Promise<unknown>;
}>;

const API_BASE = "https://api.datamuse.com/words";
const API_TIMEOUT_MS = 2200;
const API_CACHE_TTL_MS = 30 * 60 * 1000;

function titleCase(str: string): string {
  return str
    .split(" ")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(" ");
}

function parseFreq(tags?: string[]): number {
  if (!tags) return 0;
  for (const tag of tags) {
    if (tag.startsWith("f:")) {
      const val = parseFloat(tag.slice(2));
      return Number.isFinite(val) ? val : 0;
    }
  }
  return 0;
}

function isCleanWord(raw: string, category: CategoryMeta): boolean {
  const trimmed = raw.trim();
  if (!/^[a-zA-Z]{3,14}$/.test(trimmed)) return false;
  const lower = trimmed.toLowerCase();
  const catTokens = category.label
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);
  if (catTokens.includes(lower) || lower === category.id.toLowerCase()) {
    return false;
  }
  return true;
}

function isGoodHint(candidate: string, secretWord: string): boolean {
  const c = candidate.trim().toLowerCase();
  const s = secretWord.trim().toLowerCase();
  if (!/^[a-zA-Z]{3,14}$/.test(c)) return false;
  if (c === s) return false;
  if (c.includes(s) || s.includes(c)) return false;
  if (c.length >= 4 && s.length >= 4 && c.slice(0, 4) === s.slice(0, 4)) {
    return false;
  }
  return true;
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export class WordService {
  private fetchFn: FetchLike;
  private apiCache = new Map<string, { fetchedAt: number; words: string[] }>();
  private apiEnabled: boolean;

  constructor(options?: { fetchFn?: FetchLike; apiEnabled?: boolean }) {
    this.fetchFn = options?.fetchFn ?? (fetch as unknown as FetchLike);
    this.apiEnabled = options?.apiEnabled ?? true;
  }

  private async fetchJson<T>(url: string): Promise<T | null> {
    if (!this.apiEnabled) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
    try {
      const res = await this.fetchFn(url, { signal: controller.signal });
      if (!res.ok) return null;
      return (await res.json()) as T;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  private async getApiCandidates(category: CategoryMeta): Promise<string[]> {
    if (!this.apiEnabled || !category.useApi) return [];
    const cached = this.apiCache.get(category.id);
    if (cached && Date.now() - cached.fetchedAt < API_CACHE_TTL_MS) {
      return cached.words;
    }

    const url = `${API_BASE}?topics=${encodeURIComponent(category.apiTopics)}&md=fp&max=65`;
    const data = await this.fetchJson<DatamuseWord[]>(url);
    if (!Array.isArray(data)) return [];

    const curatedSet = new Set(
      (CURATED_WORD_BANK[category.id] ?? []).map((e) => e.word.toLowerCase()),
    );

    const words = data
      .filter((item) => {
        if (!item?.word || !isCleanWord(item.word, category)) return false;
        const isNoun = item.tags?.includes("n") ?? false;
        const freq = parseFreq(item.tags);
        // Keep familiar nouns (freq >= 2.0) and avoid duplicates of curated list
        return isNoun && freq >= 2.0 && !curatedSet.has(item.word.toLowerCase());
      })
      .map((item) => titleCase(item.word));

    const unique = Array.from(new Set(words));
    this.apiCache.set(category.id, { fetchedAt: Date.now(), words: unique });
    return unique;
  }

  private async fetchApiHint(word: string, category: CategoryMeta): Promise<string> {
    const url = `${API_BASE}?rel_trg=${encodeURIComponent(word.toLowerCase())}&max=14`;
    const data = await this.fetchJson<DatamuseWord[]>(url);
    if (Array.isArray(data)) {
      const match = data.find((item) => item?.word && isGoodHint(item.word, word));
      if (match) return titleCase(match.word);
    }

    const mlUrl = `${API_BASE}?ml=${encodeURIComponent(word.toLowerCase())}&max=12`;
    const mlData = await this.fetchJson<DatamuseWord[]>(mlUrl);
    if (Array.isArray(mlData)) {
      const match = mlData.find((item) => item?.word && isGoodHint(item.word, word));
      if (match) return titleCase(match.word);
    }

    return category.label.split(" ")[0];
  }

  async pickWord(
    selectedCategoryIds: string[],
    usedWords: Set<string>,
  ): Promise<PickedWord> {
    const validCategories = CATEGORIES.filter((c) =>
      selectedCategoryIds.includes(c.id),
    );
    const poolCategories =
      validCategories.length > 0 ? validCategories : [CATEGORIES[0]];

    const shuffledCategories = shuffle(poolCategories);

    // 1. Check if we should try API first on one of the API-enabled categories (~50% chance when enabled)
    const apiCapable = shuffledCategories.filter((c) => c.useApi);
    if (this.apiEnabled && apiCapable.length > 0 && Math.random() < 0.5) {
      for (const cat of apiCapable) {
        const apiWords = await this.getApiCandidates(cat);
        const unusedApi = apiWords.filter((w) => !usedWords.has(w.toLowerCase()));
        if (unusedApi.length > 0) {
          const picked = unusedApi[Math.floor(Math.random() * unusedApi.length)];
          const hint = await this.fetchApiHint(picked, cat);
          usedWords.add(picked.toLowerCase());
          return {
            word: picked,
            hint,
            categoryId: cat.id,
            categoryLabel: cat.label,
            source: "api",
          };
        }
      }
    }

    // 2. Gather unused curated words across selected categories
    const unusedCurated: Array<{ cat: CategoryMeta; entry: WordEntry }> = [];
    for (const cat of shuffledCategories) {
      const list = CURATED_WORD_BANK[cat.id] ?? [];
      for (const entry of list) {
        if (!usedWords.has(entry.word.toLowerCase())) {
          unusedCurated.push({ cat, entry });
        }
      }
    }

    if (unusedCurated.length > 0) {
      const chosen =
        unusedCurated[Math.floor(Math.random() * unusedCurated.length)];
      usedWords.add(chosen.entry.word.toLowerCase());
      return {
        word: chosen.entry.word,
        hint: chosen.entry.hint,
        categoryId: chosen.cat.id,
        categoryLabel: chosen.cat.label,
        source: "curated",
      };
    }

    // 3. If curated pool is exhausted, try any remaining unused API words
    if (this.apiEnabled) {
      for (const cat of apiCapable) {
        const apiWords = await this.getApiCandidates(cat);
        const unusedApi = apiWords.filter((w) => !usedWords.has(w.toLowerCase()));
        if (unusedApi.length > 0) {
          const picked = unusedApi[Math.floor(Math.random() * unusedApi.length)];
          const hint = await this.fetchApiHint(picked, cat);
          usedWords.add(picked.toLowerCase());
          return {
            word: picked,
            hint,
            categoryId: cat.id,
            categoryLabel: cat.label,
            source: "api",
          };
        }
      }
    }

    // 4. Pool completely exhausted: clear usedWords for this session and pick fresh from curated
    for (const cat of poolCategories) {
      for (const entry of CURATED_WORD_BANK[cat.id] ?? []) {
        usedWords.delete(entry.word.toLowerCase());
      }
      const cached = this.apiCache.get(cat.id);
      if (cached) {
        for (const w of cached.words) {
          usedWords.delete(w.toLowerCase());
        }
      }
    }

    const fallbackCat = shuffledCategories[0];
    const fallbackList = CURATED_WORD_BANK[fallbackCat.id] ?? CURATED_WORD_BANK.animals;
    const entry = fallbackList[Math.floor(Math.random() * fallbackList.length)];
    usedWords.add(entry.word.toLowerCase());
    return {
      word: entry.word,
      hint: entry.hint,
      categoryId: fallbackCat.id,
      categoryLabel: fallbackCat.label,
      source: "curated",
    };
  }
}
