export interface ScoreSubmissionPayload {
  puzzleNumber: number;
  dateKey: string;
  score: number;
  clientId: string;
  seams: string[];
  loopClosed: boolean;
  mode: 'daily' | 'archive';
}

export interface PuzzleStatsResponse {
  puzzleNumber: number;
  totalPlayers: number;
  loopsClosed: number;
  betterThanPct: number | null;
  topPercentile: number | null;
  distributionCurve: number[];
  seamCounts: Record<string, number>;
  source: 'supabase' | 'cloudflare-kv' | 'dev-memory' | 'offline-fallback';
}

export const CURVE_MAX_SCORE = 500;
export const CURVE_POINT_COUNT = 51; // Every 10 points: 0, 10, ..., 500

/**
 * Computes a normalized [0..1] Gaussian Kernel Density Estimation curve across
 * [0..500] from real submitted player scores. Returns empty array if < 2 scores.
 */
export function computeEmpiricalKdeCurve(
  scores: readonly number[],
  bandwidth = 42
): number[] {
  if (scores.length < 2) return [];

  const raw: number[] = [];
  let maxVal = 0;

  for (let i = 0; i < CURVE_POINT_COUNT; i += 1) {
    const x = (i / (CURVE_POINT_COUNT - 1)) * CURVE_MAX_SCORE;
    let density = 0;
    for (let j = 0; j < scores.length; j += 1) {
      const clampedScore = Math.max(0, Math.min(CURVE_MAX_SCORE, scores[j]));
      const z = (x - clampedScore) / bandwidth;
      density += Math.exp(-0.5 * z * z);
    }
    raw.push(density);
    if (density > maxVal) maxVal = density;
  }

  if (maxVal <= 0) return [];
  return raw.map((v) => Number((v / maxVal).toFixed(4)));
}

/**
 * Computes exact empirical "better than X% of other players" and "Top Y%"
 * from real submitted scores.
 * Returns null for both when totalPlayers <= 1 (no other players yet).
 */
export function computeEmpiricalStanding(
  scores: readonly number[],
  playerScore: number
): { betterThanPct: number | null; topPercentile: number | null } {
  const n = scores.length;
  if (n <= 1) {
    return { betterThanPct: null, topPercentile: null };
  }

  let strictlyBelow = 0;
  let strictlyAbove = 0;
  for (const s of scores) {
    if (s < playerScore) strictlyBelow += 1;
    else if (s > playerScore) strictlyAbove += 1;
  }

  // Better than X% of the other (n - 1) players
  const betterThanPct = Math.round((strictlyBelow / (n - 1)) * 100);
  // Rank percentile (Top 1% .. Top 100%)
  const topPercentile = Math.max(
    1,
    Math.min(99, Math.round(((strictlyAbove + 1) / n) * 100))
  );

  return {
    betterThanPct: Math.max(0, Math.min(100, betterThanPct)),
    topPercentile,
  };
}
