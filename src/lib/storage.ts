import { ChainState } from '../engine/gameLogic';

export type ThemeMode = 'light' | 'dark';

export interface SeamWidthCounts {
  '2': number;
  '3': number;
  '4': number;
  '5+': number;
}

export interface PlayerStats {
  played: number;
  currentStreak: number;
  bestStreak: number;
  lastCompletedDateKey: string | null;
  totalScoreSum: number;
  bestDailyScore: number;
  bestUnlimitedScore: number;
  loopsClosed: number;
  longestStitch: number;
  seamWidthCounts: SeamWidthCounts;
}

export interface PersistedDailyRun {
  dateKey: string;
  puzzleNumber: number;
  state: ChainState;
  recordedInStats: boolean;
  submittedToLeaderboard?: boolean;
}

export interface PersistedArchiveRun {
  puzzleNumber: number;
  dateKey: string;
  state: ChainState;
  submittedToLeaderboard?: boolean;
}

const KEYS = {
  theme: 'stitch_theme_v1',
  muted: 'stitch_muted_v1',
  tutorial: 'stitch_seen_tutorial_v1',
  dailyRun: 'stitch_daily_run_v1',
  archiveRuns: 'stitch_archive_runs_v1',
  stats: 'stitch_stats_v1',
  clientId: 'stitch_client_id_v1',
} as const;

const DEFAULT_STATS: PlayerStats = {
  played: 0,
  currentStreak: 0,
  bestStreak: 0,
  lastCompletedDateKey: null,
  totalScoreSum: 0,
  bestDailyScore: 0,
  bestUnlimitedScore: 0,
  loopsClosed: 0,
  longestStitch: 0,
  seamWidthCounts: {
    '2': 0,
    '3': 0,
    '4': 0,
    '5+': 0,
  },
};

function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function getInitialTheme(): ThemeMode {
  const saved = safeGet(KEYS.theme);
  if (saved === 'light' || saved === 'dark') return saved;
  if (
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark';
  }
  return 'light';
}

export function saveTheme(theme: ThemeMode): void {
  safeSet(KEYS.theme, theme);
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', theme);
  }
}

export function getSoundMuted(): boolean {
  return safeGet(KEYS.muted) === 'true';
}

export function saveSoundMuted(muted: boolean): void {
  safeSet(KEYS.muted, muted ? 'true' : 'false');
}

export function hasSeenTutorial(): boolean {
  return safeGet(KEYS.tutorial) === 'true';
}

export function markTutorialSeen(): void {
  safeSet(KEYS.tutorial, 'true');
}

export function loadDailyRun(
  dateKey: string,
  expectedStarterWord?: string
): PersistedDailyRun | null {
  const raw = safeGet(KEYS.dailyRun);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as PersistedDailyRun;
    if (
      parsed &&
      parsed.dateKey === dateKey &&
      parsed.state &&
      (!expectedStarterWord || parsed.state.starterWord === expectedStarterWord)
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveDailyRun(run: PersistedDailyRun): void {
  safeSet(KEYS.dailyRun, JSON.stringify(run));
}

export function loadArchiveRuns(): Record<number, PersistedArchiveRun> {
  const raw = safeGet(KEYS.archiveRuns);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, PersistedArchiveRun>;
    const result: Record<number, PersistedArchiveRun> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v.puzzleNumber === 'number' && v.state) {
        result[Number(k)] = v;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function saveArchiveRun(run: PersistedArchiveRun): void {
  const current = loadArchiveRuns();
  current[run.puzzleNumber] = run;
  safeSet(KEYS.archiveRuns, JSON.stringify(current));
}

export function loadPlayerStats(): PlayerStats {
  const raw = safeGet(KEYS.stats);
  if (!raw) return { ...DEFAULT_STATS, seamWidthCounts: { ...DEFAULT_STATS.seamWidthCounts } };
  try {
    const parsed = JSON.parse(raw) as Partial<PlayerStats>;
    return {
      ...DEFAULT_STATS,
      ...parsed,
      seamWidthCounts: {
        ...DEFAULT_STATS.seamWidthCounts,
        ...(parsed.seamWidthCounts ?? {}),
      },
    };
  } catch {
    return { ...DEFAULT_STATS, seamWidthCounts: { ...DEFAULT_STATS.seamWidthCounts } };
  }
}

function getPreviousUtcDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const prev = new Date(Date.UTC(y, m - 1, d - 1));
  const py = prev.getUTCFullYear();
  const pm = String(prev.getUTCMonth() + 1).padStart(2, '0');
  const pd = String(prev.getUTCDate()).padStart(2, '0');
  return `${py}-${pm}-${pd}`;
}

export function recordCompletedDailyStats(
  dateKey: string,
  state: ChainState
): PlayerStats {
  const stats = loadPlayerStats();
  if (stats.lastCompletedDateKey === dateKey) {
    return stats;
  }

  const prevDateKey = getPreviousUtcDateKey(dateKey);
  const nextStreak =
    stats.lastCompletedDateKey === prevDateKey ? stats.currentStreak + 1 : 1;

  const seamCounts = { ...stats.seamWidthCounts };
  let maxWidth = stats.longestStitch;

  for (const s of state.stitches) {
    if (s.width === 2) seamCounts['2'] += 1;
    else if (s.width === 3) seamCounts['3'] += 1;
    else if (s.width === 4) seamCounts['4'] += 1;
    else if (s.width >= 5) seamCounts['5+'] += 1;
    if (s.width > maxWidth) maxWidth = s.width;
  }

  const updated: PlayerStats = {
    played: stats.played + 1,
    currentStreak: nextStreak,
    bestStreak: Math.max(stats.bestStreak, nextStreak),
    lastCompletedDateKey: dateKey,
    totalScoreSum: stats.totalScoreSum + state.totalScore,
    bestDailyScore: Math.max(stats.bestDailyScore, state.totalScore),
    bestUnlimitedScore: stats.bestUnlimitedScore,
    loopsClosed: stats.loopsClosed + (state.loopBonus?.closed ? 1 : 0),
    longestStitch: maxWidth,
    seamWidthCounts: seamCounts,
  };

  safeSet(KEYS.stats, JSON.stringify(updated));
  return updated;
}

export function recordUnlimitedBestScore(score: number): PlayerStats {
  const stats = loadPlayerStats();
  if (score <= stats.bestUnlimitedScore) return stats;
  const updated: PlayerStats = {
    ...stats,
    bestUnlimitedScore: score,
  };
  safeSet(KEYS.stats, JSON.stringify(updated));
  return updated;
}

export function getOrCreateClientId(): string {
  const existing = safeGet(KEYS.clientId);
  if (existing && existing.length >= 4) return existing;

  const generated =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `st-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

  safeSet(KEYS.clientId, generated);
  return generated;
}

/**
 * Returns the active streak only if the player completed today's or yesterday's
 * UTC puzzle; otherwise returns 0 so stale streaks don't display as active.
 */
export function getEffectiveCurrentStreak(
  stats: PlayerStats,
  todayDateKey: string
): number {
  if (!stats.lastCompletedDateKey || stats.currentStreak <= 0) {
    return 0;
  }
  if (
    stats.lastCompletedDateKey === todayDateKey ||
    stats.lastCompletedDateKey === getPreviousUtcDateKey(todayDateKey)
  ) {
    return stats.currentStreak;
  }
  return 0;
}
