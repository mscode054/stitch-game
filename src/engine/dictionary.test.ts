import { describe, expect, it } from 'vitest';
import {
  DICTIONARY_SET,
  LAUNCH_EPOCH_UTC,
  STARTER_WORDS,
  daysSinceEpochUTC,
  getContinuationsForPrefix,
  getDailyPuzzleInfo,
  getMillisecondsUntilNextUtcMidnight,
  getPuzzleInfoByNumber,
  getUtcDateString,
  getWordsWithPrefix,
  getWordsWithSuffix,
  isValidWord,
} from './dictionary';
import { countValidContinuations } from './gameLogic';

describe('Dictionary & Starter Pool Integrity', () => {
  it('ensures every starter word is 5-7 letters, in dictionary, and never a dead end', () => {
    expect(STARTER_WORDS.length).toBeGreaterThanOrEqual(890);

    const unique = new Set(STARTER_WORDS);
    expect(unique.size).toBe(STARTER_WORDS.length);

    for (const word of STARTER_WORDS) {
      expect(word).toMatch(/^[A-Z]{5,7}$/);
      expect(isValidWord(word)).toBe(true);

      const contCount = countValidContinuations({
        word,
        usedWords: [word],
        usedSeams: [],
        dictionary: DICTIONARY_SET,
        prefixLookup: getContinuationsForPrefix,
      });
      expect(contCount).toBeGreaterThanOrEqual(10);
    }
  });

  it('normalizes dictionary entries and includes everyday + modern words', () => {
    for (const word of DICTIONARY_SET) {
      expect(word).toMatch(/^[A-Z]{3,16}$/);
    }

    for (const expected of [
      'PILLOW',
      'LOWLAND',
      'MARKET',
      'KETCHUP',
      'SELFIE',
      'EMOJI',
      'PODCAST',
      'OCTOBER',
      'FRIDAY',
    ]) {
      expect(isValidWord(expected)).toBe(true);
      expect(isValidWord(`  ${expected.toLowerCase()}  `)).toBe(true);
    }

    expect(isValidWord('ab')).toBe(false);
    expect(isValidWord('1234')).toBe(false);
    expect(isValidWord('NOT_A_WORD')).toBe(false);
  });

  it('keeps fast prefix index consistent with full dictionary scan', () => {
    for (const prefix of ['LO', 'LOW', 'LAND', 'MAR', 'MARK', 'ER', 'CH']) {
      const indexed = new Set(getContinuationsForPrefix(prefix));
      const scanned = new Set<string>();
      for (const word of DICTIONARY_SET) {
        if (word.length > prefix.length && word.startsWith(prefix)) {
          scanned.add(word);
        }
      }
      expect(indexed).toEqual(scanned);
    }

    expect(getContinuationsForPrefix('A')).toEqual([]);
    expect(getWordsWithPrefix('LOW', 5).length).toBe(5);
    expect(getWordsWithSuffix('PI', 5).length).toBe(5);
  });

  it('produces unique daily puzzles for the entire 894-day cycle without repeats', () => {
    const seen = new Set<string>();
    const totalCycle = STARTER_WORDS.length;

    for (let day = 0; day < totalCycle; day += 1) {
      const dt = new Date(Date.UTC(2026, 11, 1 + day));
      const info = getDailyPuzzleInfo(dt);
      expect(info.puzzleNumber).toBe(day + 1);
      expect(getPuzzleInfoByNumber(info.puzzleNumber)).toEqual(info);
      seen.add(info.starterWord);
    }

    expect(seen.size).toBe(totalCycle);
    // Leap day 2028-02-29 handled cleanly (31 + 365 + 31 + 28 = 455 days from 2026-12-01)
    const leap = new Date('2028-02-29T18:00:00Z');
    expect(getUtcDateString(leap)).toBe('2028-02-29');
    expect(daysSinceEpochUTC(LAUNCH_EPOCH_UTC, leap)).toBe(455);
  });

  it('computes milliseconds until next UTC midnight accurately', () => {
    const dt = new Date('2026-12-13T23:59:30.000Z');
    expect(getMillisecondsUntilNextUtcMidnight(dt)).toBe(30_000);
  });
});
