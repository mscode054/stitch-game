import rawWords from 'an-array-of-english-words/index.json';
import { CURATED_STARTER_WORDS } from '../data/starterWords';

/**
 * 894 hand-vetted 5-7 letter everyday English starter words (~2.45 years of unique daily puzzles).
 * Each starter has rich 2- and 3-letter continuation paths AND reachable
 * 2-letter loop-back endings.
 */
export const STARTER_WORDS: readonly string[] = CURATED_STARTER_WORDS;

const MODERN_SUPPLEMENT: readonly string[] = [
  'SELFIE',
  'SELFIES',
  'EMOJI',
  'EMOJIS',
  'MEME',
  'MEMES',
  'VLOG',
  'VLOGS',
  'WIFI',
  'CRYPTO',
  'ANIME',
  'BOBA',
  'AVATAR',
  'AVATARS',
  'HASHTAG',
  'CHATBOT',
  'STARTUP',
  'PLAYLIST',
  'OCTOBER',
  'JANUARY',
  'FEBRUARY',
  'AUGUST',
  'SUNDAY',
  'MONDAY',
  'FRIDAY',
];

function buildDictionarySet(): Set<string> {
  const set = new Set<string>();
  const words = rawWords as string[];
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    if (w.length >= 3 && w.length <= 16 && /^[a-z]+$/.test(w)) {
      set.add(w.toUpperCase());
    }
  }
  for (const w of MODERN_SUPPLEMENT) {
    set.add(w);
  }
  for (const w of STARTER_WORDS) {
    set.add(w);
  }
  return set;
}

export const DICTIONARY_SET: Set<string> = buildDictionarySet();

export function isValidWord(word: string): boolean {
  const normalized = word.trim().toUpperCase();
  if (normalized.length < 3 || !/^[A-Z]+$/.test(normalized)) {
    return false;
  }
  return DICTIONARY_SET.has(normalized);
}

export function getWordsWithPrefix(prefix: string, limit = 20): string[] {
  const target = prefix.trim().toUpperCase();
  if (!target) return [];
  const results: string[] = [];
  for (const word of DICTIONARY_SET) {
    if (word.startsWith(target) && word.length > target.length) {
      results.push(word);
      if (results.length >= limit) break;
    }
  }
  return results;
}

export function getWordsWithSuffix(suffix: string, limit = 20): string[] {
  const target = suffix.trim().toUpperCase();
  if (!target) return [];
  const results: string[] = [];
  for (const word of DICTIONARY_SET) {
    if (word.endsWith(target) && word.length > target.length) {
      results.push(word);
      if (results.length >= limit) break;
    }
  }
  return results;
}

const MS_PER_DAY = 86_400_000;

export function getUtcDateString(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function daysSinceEpochUTC(
  epochDateStr = '2026-01-01',
  date: Date = new Date()
): number {
  const [ey, em, ed] = epochDateStr.split('-').map(Number);
  const epochUtcMs = Date.UTC(ey, em - 1, ed);
  const currentUtcMs = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate()
  );
  return Math.max(0, Math.floor((currentUtcMs - epochUtcMs) / MS_PER_DAY));
}

/**
 * Deterministic 32-bit integer mix (Murmur3 finalizer) so consecutive
 * daily puzzle numbers map smoothly across STARTER_WORDS.
 */
export function deterministicHash(n: number): number {
  let h = (n + 0x9e3779b9) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

export interface DailyPuzzleInfo {
  puzzleNumber: number;
  dateKey: string;
  starterWord: string;
}

export const LAUNCH_EPOCH_UTC = '2026-12-01';

export function getDailyPuzzleInfo(date: Date = new Date()): DailyPuzzleInfo {
  const dateKey = getUtcDateString(date);
  const dayOffset = daysSinceEpochUTC(LAUNCH_EPOCH_UTC, date);
  const puzzleNumber = dayOffset + 1;
  // STARTER_WORDS is already deterministically shuffled; sequential indexing
  // guarantees 894 consecutive days (~2.45 years) with zero repeats.
  const index = dayOffset % STARTER_WORDS.length;
  return {
    puzzleNumber,
    dateKey,
    starterWord: STARTER_WORDS[index],
  };
}

export function getPuzzleInfoByNumber(puzzleNumber: number): DailyPuzzleInfo {
  const safeNumber = Math.max(1, Math.floor(puzzleNumber));
  const dayOffset = safeNumber - 1;
  const [ey, em, ed] = LAUNCH_EPOCH_UTC.split('-').map(Number);
  const targetDate = new Date(Date.UTC(ey, em - 1, ed + dayOffset));
  const dateKey = getUtcDateString(targetDate);
  const index = dayOffset % STARTER_WORDS.length;
  return {
    puzzleNumber: safeNumber,
    dateKey,
    starterWord: STARTER_WORDS[index],
  };
}

export function getRandomStarterWord(excludeWord?: string): string {
  const pool = excludeWord
    ? STARTER_WORDS.filter((w) => w !== excludeWord)
    : STARTER_WORDS;
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx] ?? STARTER_WORDS[0];
}

export function getMillisecondsUntilNextUtcMidnight(
  now: Date = new Date()
): number {
  const nextMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0,
    0
  );
  return Math.max(0, nextMidnight - now.getTime());
}
