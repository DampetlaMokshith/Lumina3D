import { LANGUAGES, type LanguageEntry } from "./languages";

const CACHE_KEY = "luminatext_translations_v1";
const memoryCache = new Map<string, Record<number, string>>();

function loadStoredCache(): Record<string, Record<number, string>> {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, Record<number, string>>;
  } catch {
    return {};
  }
}

function saveStoredCache(key: string, map: Record<number, string>) {
  try {
    const all = loadStoredCache();
    // Keep cache bounded to 15 most recent phrases
    const keys = Object.keys(all);
    if (keys.length >= 15) {
      delete all[keys[0]];
    }
    all[key] = map;
    localStorage.setItem(CACHE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Table-driven phonetic transliterator for Indic scripts (Telugu, Devanagari,
 * Tamil, Kannada, Malayalam, Bengali) using shared Unicode script offsets.
 */
const INDIC_SCRIPT_OFFSETS: Record<string, number> = {
  hi: 0x0900,
  mr: 0x0900,
  sa: 0x0900,
  ne: 0x0900,
  bn: 0x0980,
  as: 0x0980,
  ta: 0x0b80,
  te: 0x0c00,
  kn: 0x0c80,
  ml: 0x0d00,
};

function transliterateIndic(input: string, baseOffset: number): string {
  const ch = (rel: number) => String.fromCharCode(baseOffset + rel);
  // Standard Indic Unicode relative offsets
  const vowels: Record<string, [number, number]> = {
    aa: [0x06, 0x3e],
    ai: [0x10, 0x48],
    au: [0x14, 0x4c],
    ee: [0x08, 0x40],
    ii: [0x08, 0x40],
    oo: [0x0a, 0x42],
    uu: [0x0a, 0x42],
    a: [0x05, 0],
    i: [0x07, 0x3f],
    u: [0x09, 0x41],
    e: [0x0f, 0x47],
    o: [0x13, 0x4b],
  };
  const consonants: Record<string, number> = {
    kh: 0x16,
    gh: 0x18,
    ch: 0x1a,
    jh: 0x1d,
    th: 0x24,
    dh: 0x27,
    ph: 0x2b,
    bh: 0x2d,
    sh: 0x36,
    k: 0x15,
    g: 0x17,
    c: 0x1a,
    j: 0x1c,
    t: 0x1f,
    d: 0x21,
    n: 0x28,
    p: 0x2a,
    b: 0x2c,
    m: 0x2e,
    y: 0x2f,
    r: 0x30,
    l: 0x32,
    v: 0x35,
    w: 0x35,
    s: 0x38,
    h: 0x39,
  };
  const isTamil = baseOffset === 0x0b80;
  // Tamil lacks aspirated/voiced consonant codepoints in standard block; map cleanly
  const tamilFallback: Record<number, number> = {
    0x16: 0x15, 0x17: 0x15, 0x18: 0x15, 0x1d: 0x1c,
    0x27: 0x24, 0x2b: 0x2a, 0x2c: 0x2a, 0x2d: 0x2a,
  };

  return input
    .toLowerCase()
    .split(/\s+/)
    .map((word) => {
      let out = "";
      let i = 0;
      while (i < word.length) {
        const two = word.slice(i, i + 2);
        const one = word[i];
        const cRel = consonants[two] ?? consonants[one];
        const cLen = consonants[two] !== undefined ? 2 : consonants[one] !== undefined ? 1 : 0;

        if (cLen > 0) {
          i += cLen;
          const mappedRel = isTamil && tamilFallback[cRel] ? tamilFallback[cRel] : cRel;
          const sym = ch(mappedRel);
          const vTwo = word.slice(i, i + 2);
          const vOne = word[i];
          const vow = vowels[vTwo] ?? vowels[vOne];
          const vLen = vowels[vTwo] !== undefined ? 2 : vowels[vOne] !== undefined ? 1 : 0;

          if (vLen > 0) {
            out += sym + (vow[1] === 0 ? "" : ch(vow[1]));
            i += vLen;
          } else {
            out += sym + ch(0x4d); // virama / halant
          }
          continue;
        }

        const vow = vowels[two] ?? vowels[one];
        const vLen = vowels[two] !== undefined ? 2 : vowels[one] !== undefined ? 1 : 0;
        if (vLen > 0) {
          out += ch(vow[0]);
          i += vLen;
        } else {
          out += one;
          i += 1;
        }
      }
      return out;
    })
    .join(" ");
}

async function fetchGoogleTranslate(
  text: string,
  targetCode: string
): Promise<string | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3500);
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(
      targetCode
    )}&dt=t&q=${encodeURIComponent(text)}`;
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as unknown;
    if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
    const joined = (data[0] as Array<[string]>)
      .map((seg) => (Array.isArray(seg) ? seg[0] : ""))
      .join("")
      .trim();
    return joined || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function fallbackPhrase(lang: LanguageEntry, clean: string, suffix: string | null): string {
  if (suffix !== null) {
    const offset = INDIC_SCRIPT_OFFSETS[lang.code];
    if (offset !== undefined) {
      return `${lang.phrase} ${transliterateIndic(suffix, offset)}`;
    }
    return `${lang.phrase} ${suffix}`;
  }
  return clean;
}

/**
 * Translates any user text into all 117 languages in their native scripts.
 * - If text is "I love you <suffix>", preserves the verified 117-language "I love you"
 *   phrase and translates/transliterates <suffix> into each language's script.
 * - Otherwise translates the full phrase across all 117 languages with caching.
 */
export async function translateToAll117(
  rawText: string,
  onProgress?: (done: number, total: number) => void
): Promise<Record<number, string>> {
  const clean = rawText.trim() || "I Love You";
  const cacheKey = clean.toLowerCase();

  if (memoryCache.has(cacheKey)) {
    onProgress?.(LANGUAGES.length, LANGUAGES.length);
    return memoryCache.get(cacheKey)!;
  }

  const stored = loadStoredCache()[cacheKey];
  if (stored && Object.keys(stored).length >= LANGUAGES.length) {
    memoryCache.set(cacheKey, stored);
    onProgress?.(LANGUAGES.length, LANGUAGES.length);
    return stored;
  }

  const result: Record<number, string> = {};
  const match = clean.match(/^i\s+love\s+you(?:\s+(.+))?$/i);
  const isExactILoveYou = match && !match[1];

  if (isExactILoveYou) {
    for (const l of LANGUAGES) {
      result[l.id] = l.id === 1 ? clean : l.phrase;
    }
    memoryCache.set(cacheKey, result);
    onProgress?.(LANGUAGES.length, LANGUAGES.length);
    return result;
  }

  const suffix = match?.[1]?.trim() || null;
  const queryText = suffix ?? clean;

  // Prioritize commonly spotlighted languages first
  const priorityCodes = new Set(["te", "ta", "hi", "ko", "ar", "fr", "ja", "zh-CN", "es", "de", "ml", "kn"]);
  const ordered = [
    ...LANGUAGES.filter((l) => l.id === 1),
    ...LANGUAGES.filter((l) => l.id !== 1 && priorityCodes.has(l.code)),
    ...LANGUAGES.filter((l) => l.id !== 1 && !priorityCodes.has(l.code)),
  ];

  let completed = 0;
  const total = ordered.length;
  const CONCURRENCY = 8;
  let cursor = 0;

  const worker = async () => {
    while (cursor < ordered.length) {
      const lang = ordered[cursor++];
      if (lang.id === 1) {
        result[lang.id] = clean;
      } else {
        const translated = await fetchGoogleTranslate(queryText, lang.code);
        if (translated) {
          result[lang.id] = suffix ? `${lang.phrase} ${translated}` : translated;
        } else {
          result[lang.id] = fallbackPhrase(lang, clean, suffix);
        }
      }
      completed++;
      onProgress?.(completed, total);
    }
  };

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  memoryCache.set(cacheKey, result);
  saveStoredCache(cacheKey, result);
  return result;
}
