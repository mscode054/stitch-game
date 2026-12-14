import { beforeEach, describe, expect, it } from 'vitest';
import { createInitialChainState } from '../engine/gameLogic';
import {
  getEffectiveCurrentStreak,
  getInitialTheme,
  getOrCreateClientId,
  getSoundMuted,
  hasSeenTutorial,
  loadArchiveRuns,
  loadDailyRun,
  loadPlayerStats,
  markTutorialSeen,
  recordCompletedDailyStats,
  recordUnlimitedBestScore,
  saveArchiveRun,
  saveDailyRun,
  saveSoundMuted,
  saveTheme,
} from './storage';

function createMockWindowStorage() {
  const map = new Map<string, string>();
  const storage: Storage = {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };

  Object.defineProperty(globalThis, 'window', {
    value: {
      localStorage: storage,
      matchMedia: () => ({ matches: false }),
    },
    configurable: true,
    writable: true,
  });

  return storage;
}

describe('Storage, Streaks & Persistence', () => {
  beforeEach(() => {
    createMockWindowStorage();
  });

  it('persists daily runs and rejects stale starter-word mismatches', () => {
    const state = createInitialChainState('TUBER', 'daily');
    saveDailyRun({
      dateKey: '2026-12-13',
      puzzleNumber: 13,
      state,
      recordedInStats: false,
    });

    expect(loadDailyRun('2026-12-13', 'TUBER')?.puzzleNumber).toBe(13);
    expect(loadDailyRun('2026-12-13', 'OTHER')).toBeNull();
    expect(loadDailyRun('2026-12-14', 'TUBER')).toBeNull();
  });

  it('computes consecutive daily streaks, gap resets, and idempotency', () => {
    const makeFinishedState = (score: number, widths: number[], loop = false) => ({
      ...createInitialChainState('TUBER', 'daily'),
      isComplete: true,
      totalScore: score,
      loopBonus: loop
        ? { closed: true, width: 2, seam: 'TU', points: 100 }
        : null,
      stitches: widths.map((w, i) => ({
        word: `WORD${i}`,
        seam: 'ER',
        width: w,
        tier: 'emerald' as const,
        basePoints: 35,
        appliedMultiplier: 1.0,
        points: 35,
      })),
    });

    // Day 1: Dec 12
    const s1 = recordCompletedDailyStats(
      '2026-12-12',
      makeFinishedState(200, [2, 3, 4, 5, 3], true)
    );
    expect(s1.played).toBe(1);
    expect(s1.currentStreak).toBe(1);
    expect(s1.bestStreak).toBe(1);
    expect(s1.loopsClosed).toBe(1);
    expect(s1.longestStitch).toBe(5);
    expect(s1.seamWidthCounts).toEqual({ '2': 1, '3': 2, '4': 1, '5+': 1 });

    // Re-recording same day must be idempotent
    const s1Dup = recordCompletedDailyStats(
      '2026-12-12',
      makeFinishedState(999, [5, 5, 5, 5, 5], true)
    );
    expect(s1Dup.played).toBe(1);
    expect(s1Dup.bestDailyScore).toBe(200);

    // Day 2: Dec 13 -> streak increments to 2
    const s2 = recordCompletedDailyStats(
      '2026-12-13',
      makeFinishedState(260, [3, 3, 3, 3, 3], false)
    );
    expect(s2.played).toBe(2);
    expect(s2.currentStreak).toBe(2);
    expect(s2.bestStreak).toBe(2);
    expect(s2.bestDailyScore).toBe(260);

    // Skip Dec 14 -> Dec 15 resets currentStreak to 1 but keeps bestStreak=2
    const s3 = recordCompletedDailyStats(
      '2026-12-15',
      makeFinishedState(150, [2, 2, 2, 2, 2], false)
    );
    expect(s3.played).toBe(3);
    expect(s3.currentStreak).toBe(1);
    expect(s3.bestStreak).toBe(2);
  });

  it('persists archive runs, unlimited best score, preferences, and stable clientId', () => {
    const archiveState = createInitialChainState('WAKEN', 'archive');
    saveArchiveRun({
      puzzleNumber: 1,
      dateKey: '2026-12-01',
      state: archiveState,
    });
    expect(loadArchiveRuns()[1]?.dateKey).toBe('2026-12-01');

    recordUnlimitedBestScore(310);
    recordUnlimitedBestScore(190);
    expect(loadPlayerStats().bestUnlimitedScore).toBe(310);

    expect(getInitialTheme()).toBe('light');
    saveTheme('dark');
    expect(getInitialTheme()).toBe('dark');

    expect(getSoundMuted()).toBe(false);
    saveSoundMuted(true);
    expect(getSoundMuted()).toBe(true);

    expect(hasSeenTutorial()).toBe(false);
    markTutorialSeen();
    expect(hasSeenTutorial()).toBe(true);

    const id1 = getOrCreateClientId();
    const id2 = getOrCreateClientId();
    expect(id1.length).toBeGreaterThanOrEqual(4);
    expect(id1).toBe(id2);
  });

  it('computes getEffectiveCurrentStreak accurately for today, yesterday, and stale streaks', () => {
    const baseStats = {
      ...loadPlayerStats(),
      currentStreak: 4,
      bestStreak: 4,
    };

    // Completed today -> active
    expect(
      getEffectiveCurrentStreak(
        { ...baseStats, lastCompletedDateKey: '2026-12-15' },
        '2026-12-15'
      )
    ).toBe(4);

    // Completed yesterday -> still active while today isn't done yet
    expect(
      getEffectiveCurrentStreak(
        { ...baseStats, lastCompletedDateKey: '2026-12-14' },
        '2026-12-15'
      )
    ).toBe(4);

    // Missed yesterday (2+ days old) -> effective streak is 0
    expect(
      getEffectiveCurrentStreak(
        { ...baseStats, lastCompletedDateKey: '2026-12-13' },
        '2026-12-15'
      )
    ).toBe(0);

    // No completed date -> 0
    expect(
      getEffectiveCurrentStreak(
        { ...baseStats, lastCompletedDateKey: null },
        '2026-12-15'
      )
    ).toBe(0);
  });
});
