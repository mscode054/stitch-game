import {
  ChainState,
  estimateGlobalPercentile,
  getHighlightSeam,
  HighlightSeamInfo,
} from '../engine/gameLogic';
import { getSeamContinuationCount } from '../engine/dictionary';
import { featureFlags } from '../config/featureFlags';
import { getOrCreateClientId } from '../lib/storage';
import {
  PuzzleStatsResponse,
  ScoreSubmissionPayload,
} from '../shared/apiTypes';

export type SeamRarityInfo =
  | { mode: 'crowd'; seam: string; percentage: number }
  | { mode: 'dictionary'; seam: string; wordCount: number };

export interface DailyCompletionSummary {
  percentile: number | null;
  betterThanPct: number | null;
  totalPlayers: number;
  loopsClosed: number;
  distributionCurve: number[];
  highlightSeam: HighlightSeamInfo | null;
  seamRarity: SeamRarityInfo | null;
  isLiveData: boolean;
  source: PuzzleStatsResponse['source'];
}

export interface LeaderboardService {
  getDailySummary(
    puzzleNumber: number,
    state: ChainState
  ): Promise<DailyCompletionSummary>;
  submitDailyScore(
    puzzleNumber: number,
    state: ChainState,
    options?: { dateKey?: string; mode?: 'daily' | 'archive' }
  ): Promise<DailyCompletionSummary | null>;
  buildLocalSummary(state: ChainState): DailyCompletionSummary;
  getSeamRarityScore(
    seam: string,
    liveSeamCounts?: Record<string, number>,
    totalPlayers?: number
  ): number;
}

const COMMON_SEAMS = new Set([
  'ER',
  'IN',
  'ON',
  'AT',
  'AN',
  'EN',
  'RE',
  'OR',
  'ED',
  'ES',
  'AL',
  'TE',
  'AR',
  'ST',
  'LE',
  'ING',
  'ION',
  'TER',
  'ENT',
  'AND',
]);

class HybridLeaderboardService implements LeaderboardService {
  private get useDirectSupabaseRpc(): boolean {
    return (
      featureFlags.supabaseUrl.length > 0 &&
      featureFlags.supabaseAnonKey.length > 0 &&
      featureFlags.apiBaseUrl.length === 0
    );
  }

  private get normalizedSupabaseUrl(): string {
    return featureFlags.supabaseUrl.replace(/\/rest\/v1\/?$/i, '').replace(/\/$/, '');
  }

  private supabaseRpcHeaders(): Record<string, string> {
    const key = featureFlags.supabaseAnonKey;
    const headers: Record<string, string> = {
      apikey: key,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    // Only legacy JWT keys (eyJ...) belong in Authorization: Bearer;
    // new sb_publishable_ keys must only be sent in apikey.
    if (key.startsWith('eyJ')) {
      headers.Authorization = `Bearer ${key}`;
    }
    return headers;
  }

  public getSeamRarityScore(
    seam: string,
    liveSeamCounts?: Record<string, number>,
    totalPlayers?: number
  ): number {
    let score = seam.length * 1.5;

    if (liveSeamCounts && totalPlayers && totalPlayers >= 2) {
      const count = liveSeamCounts[seam] ?? 1;
      const frequency = count / totalPlayers;
      score += (1 - frequency) * 4.0;
    } else if (!COMMON_SEAMS.has(seam)) {
      score += 2.0;
    }

    if (/[JQXZKVW]/.test(seam)) {
      score += 1.5;
    }
    return score;
  }

  private computeSeamRarity(
    state: ChainState,
    totalPlayers: number,
    seamCounts: Record<string, number>,
    isLiveData: boolean
  ): SeamRarityInfo | null {
    if (state.stitches.length === 0) return null;

    if (isLiveData && totalPlayers >= 20) {
      let chosen = state.stitches[0];
      let minCount = Number.POSITIVE_INFINITY;
      for (const s of state.stitches) {
        const count = Math.max(1, seamCounts[s.seam] ?? 1);
        if (
          count < minCount ||
          (count === minCount && s.width > chosen.width)
        ) {
          minCount = count;
          chosen = s;
        }
      }
      const percentage = Math.max(
        0.1,
        Number(((minCount / totalPlayers) * 100).toFixed(1))
      );
      return {
        mode: 'crowd',
        seam: chosen.seam,
        percentage,
      };
    }

    let sharpest = state.stitches[0];
    let lowestWords = Number.POSITIVE_INFINITY;
    for (const s of state.stitches) {
      const wordCount = getSeamContinuationCount(s.seam);
      if (
        wordCount < lowestWords ||
        (wordCount === lowestWords && s.width > sharpest.width)
      ) {
        lowestWords = wordCount;
        sharpest = s;
      }
    }

    return {
      mode: 'dictionary',
      seam: sharpest.seam,
      wordCount: lowestWords,
    };
  }

  private buildSummaryFromStats(
    stats: PuzzleStatsResponse,
    state: ChainState,
    isLiveData: boolean
  ): DailyCompletionSummary {
    const highlightSeam = getHighlightSeam(
      state.starterWord,
      state.stitches,
      (seam) =>
        this.getSeamRarityScore(seam, stats.seamCounts, stats.totalPlayers)
    );

    return {
      percentile: stats.topPercentile,
      betterThanPct: stats.betterThanPct,
      totalPlayers: stats.totalPlayers,
      loopsClosed: typeof stats.loopsClosed === 'number' ? stats.loopsClosed : 0,
      distributionCurve: stats.distributionCurve,
      highlightSeam,
      seamRarity: this.computeSeamRarity(
        state,
        stats.totalPlayers,
        stats.seamCounts ?? {},
        isLiveData
      ),
      isLiveData,
      source: stats.source,
    };
  }

  public buildLocalSummary(state: ChainState): DailyCompletionSummary {
    return this.buildOfflineSummary(state);
  }

  private buildOfflineSummary(state: ChainState): DailyCompletionSummary {
    const percentile = estimateGlobalPercentile(state.totalScore);
    const highlightSeam = getHighlightSeam(
      state.starterWord,
      state.stitches,
      (seam) => this.getSeamRarityScore(seam)
    );

    return {
      percentile,
      betterThanPct: Math.max(1, Math.min(99, 100 - percentile)),
      totalPlayers: 1,
      loopsClosed: state.loopBonus?.closed ? 1 : 0,
      distributionCurve: [],
      highlightSeam,
      seamRarity: this.computeSeamRarity(state, 1, {}, false),
      isLiveData: false,
      source: 'offline-fallback',
    };
  }

  public async getDailySummary(
    puzzleNumber: number,
    state: ChainState
  ): Promise<DailyCompletionSummary> {
    if (!featureFlags.enableBackendStats) {
      return this.buildOfflineSummary(state);
    }

    try {
      if (this.useDirectSupabaseRpc) {
        const res = await fetch(
          `${this.normalizedSupabaseUrl}/rest/v1/rpc/get_stitch_puzzle_stats`,
          {
            method: 'POST',
            headers: this.supabaseRpcHeaders(),
            body: JSON.stringify({
              p_puzzle_number: puzzleNumber,
              p_player_score: state.totalScore,
            }),
          }
        );
        if (!res.ok) throw new Error(`Supabase RPC HTTP ${res.status}`);
        const stats = (await res.json()) as PuzzleStatsResponse;
        return this.buildSummaryFromStats(stats, state, true);
      }

      const endpoint = `${featureFlags.apiBaseUrl}/api/scores?puzzleNumber=${encodeURIComponent(
        String(puzzleNumber)
      )}&score=${encodeURIComponent(String(state.totalScore))}`;

      const res = await fetch(endpoint, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const stats = (await res.json()) as PuzzleStatsResponse;
      return this.buildSummaryFromStats(stats, state, true);
    } catch {
      return this.buildOfflineSummary(state);
    }
  }

  public async submitDailyScore(
    puzzleNumber: number,
    state: ChainState,
    options?: { dateKey?: string; mode?: 'daily' | 'archive' }
  ): Promise<DailyCompletionSummary | null> {
    if (!featureFlags.enableBackendStats || !state.isComplete) {
      return null;
    }

    const payload: ScoreSubmissionPayload = {
      puzzleNumber,
      dateKey: options?.dateKey ?? new Date().toISOString().slice(0, 10),
      score: state.totalScore,
      clientId: getOrCreateClientId(),
      seams: state.stitches.map((s) => s.seam),
      loopClosed: Boolean(state.loopBonus?.closed),
      mode: options?.mode ?? 'daily',
    };

    try {
      if (this.useDirectSupabaseRpc) {
        const res = await fetch(
          `${this.normalizedSupabaseUrl}/rest/v1/rpc/submit_stitch_score`,
          {
            method: 'POST',
            headers: this.supabaseRpcHeaders(),
            body: JSON.stringify({
              p_puzzle_number: payload.puzzleNumber,
              p_date_key: payload.dateKey,
              p_client_id: payload.clientId,
              p_score: payload.score,
              p_seams: payload.seams,
              p_loop_closed: payload.loopClosed,
              p_mode: payload.mode,
            }),
          }
        );
        if (!res.ok) return null;
        const stats = (await res.json()) as PuzzleStatsResponse;
        return this.buildSummaryFromStats(stats, state, true);
      }

      const res = await fetch(`${featureFlags.apiBaseUrl}/api/scores`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return null;

      const stats = (await res.json()) as PuzzleStatsResponse;
      return this.buildSummaryFromStats(stats, state, true);
    } catch {
      return null;
    }
  }
}

export const leaderboardService: LeaderboardService =
  new HybridLeaderboardService();
