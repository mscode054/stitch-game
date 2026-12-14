import {
  PuzzleStatsResponse,
  ScoreSubmissionPayload,
  computeEmpiricalKdeCurve,
  computeEmpiricalStanding,
} from '../src/shared/apiTypes';

export interface StoredSubmission {
  clientId: string;
  score: number;
  seams: string[];
  loopClosed: boolean;
  submittedAt: string;
}

export interface PuzzleAggregate {
  puzzleNumber: number;
  submissions: Record<string, StoredSubmission>;
  source: PuzzleStatsResponse['source'];
}

export interface ScoreRepository {
  recordSubmission?(payload: ScoreSubmissionPayload): Promise<PuzzleAggregate>;
  getAggregate?(puzzleNumber: number): Promise<PuzzleAggregate>;
  getStats?(
    puzzleNumber: number,
    playerScore: number | null
  ): Promise<PuzzleStatsResponse>;
  recordSubmissionAndGetStats?(
    payload: ScoreSubmissionPayload
  ): Promise<PuzzleStatsResponse>;
}

/**
 * In-memory repository for local Vite development and unit tests.
 */
export class MemoryScoreRepository implements ScoreRepository {
  private readonly store = new Map<number, Record<string, StoredSubmission>>();

  public async getAggregate(puzzleNumber: number): Promise<PuzzleAggregate> {
    return {
      puzzleNumber,
      submissions: { ...(this.store.get(puzzleNumber) ?? {}) },
      source: 'dev-memory',
    };
  }

  public async recordSubmission(
    payload: ScoreSubmissionPayload
  ): Promise<PuzzleAggregate> {
    const existing = this.store.get(payload.puzzleNumber) ?? {};
    if (!existing[payload.clientId]) {
      existing[payload.clientId] = {
        clientId: payload.clientId,
        score: payload.score,
        seams: payload.seams,
        loopClosed: payload.loopClosed,
        submittedAt: new Date().toISOString(),
      };
      this.store.set(payload.puzzleNumber, existing);
    }
    return this.getAggregate(payload.puzzleNumber);
  }
}

/**
 * Host-agnostic PostgreSQL adapter via Supabase PostgREST.
 * Works on Netlify, Vercel, Cloudflare Workers, or any Node.js server.
 */
export class SupabaseScoreRepository implements ScoreRepository {
  private readonly baseUrl: string;
  private readonly serviceKey: string;

  constructor(baseUrl: string, serviceKey: string) {
    this.baseUrl = baseUrl
      .trim()
      .replace(/\/rest\/v1\/?$/i, '')
      .replace(/\/$/, '');
    this.serviceKey = serviceKey.trim();
  }

  private headers(extra?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = {
      apikey: this.serviceKey,
      'Content-Type': 'application/json',
      ...extra,
    };
    if (this.serviceKey.startsWith('eyJ')) {
      headers.Authorization = `Bearer ${this.serviceKey}`;
    }
    return headers;
  }

  private normalizeRpcResponse(
    puzzleNumber: number,
    raw: Partial<PuzzleStatsResponse> | null | undefined
  ): PuzzleStatsResponse {
    return {
      puzzleNumber:
        typeof raw?.puzzleNumber === 'number' ? raw.puzzleNumber : puzzleNumber,
      totalPlayers: typeof raw?.totalPlayers === 'number' ? raw.totalPlayers : 0,
      loopsClosed: typeof raw?.loopsClosed === 'number' ? raw.loopsClosed : 0,
      betterThanPct:
        typeof raw?.betterThanPct === 'number' ? raw.betterThanPct : null,
      topPercentile:
        typeof raw?.topPercentile === 'number' ? raw.topPercentile : null,
      distributionCurve: Array.isArray(raw?.distributionCurve)
        ? raw.distributionCurve
        : [],
      seamCounts:
        raw?.seamCounts && typeof raw.seamCounts === 'object'
          ? raw.seamCounts
          : {},
      source: 'supabase',
    };
  }

  public async getStats(
    puzzleNumber: number,
    playerScore: number | null
  ): Promise<PuzzleStatsResponse> {
    const url = `${this.baseUrl}/rest/v1/rpc/get_stitch_puzzle_stats`;
    const res = await fetch(url, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        p_puzzle_number: puzzleNumber,
        p_player_score: playerScore,
      }),
    });
    if (!res.ok) {
      throw new Error(
        `Supabase RPC get_stitch_puzzle_stats failed (${res.status})`
      );
    }
    const raw = (await res.json()) as Partial<PuzzleStatsResponse> | null;
    return this.normalizeRpcResponse(puzzleNumber, raw);
  }

  public async recordSubmissionAndGetStats(
    payload: ScoreSubmissionPayload
  ): Promise<PuzzleStatsResponse> {
    const url = `${this.baseUrl}/rest/v1/rpc/submit_stitch_score`;
    const res = await fetch(url, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        p_puzzle_number: payload.puzzleNumber,
        p_date_key: payload.dateKey,
        p_client_id: payload.clientId,
        p_score: payload.score,
        p_seams: payload.seams,
        p_loop_closed: payload.loopClosed,
        p_mode: payload.mode,
      }),
    });

    if (!res.ok) {
      throw new Error(`Supabase RPC submit_stitch_score failed (${res.status})`);
    }

    const raw = (await res.json()) as Partial<PuzzleStatsResponse> | null;
    return this.normalizeRpcResponse(payload.puzzleNumber, raw);
  }
}

export function getRuntimeEnv(key: string): string | undefined {
  const proc = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process;
  return proc?.env?.[key];
}

export function createPortableScoreRepository(
  fallback?: () => ScoreRepository
): ScoreRepository {
  const supabaseUrl = getRuntimeEnv('SUPABASE_URL')?.trim();
  const supabaseKey = getRuntimeEnv('SUPABASE_SERVICE_ROLE_KEY')?.trim();

  if (supabaseUrl && supabaseKey) {
    return new SupabaseScoreRepository(supabaseUrl, supabaseKey);
  }

  if (fallback) {
    return fallback();
  }

  return new MemoryScoreRepository();
}

export function buildPuzzleStatsResponse(
  aggregate: PuzzleAggregate,
  playerScore: number | null
): PuzzleStatsResponse {
  const entries = Object.values(aggregate.submissions);
  const scores = entries.map((e) => e.score);
  const seamCounts: Record<string, number> = {};
  let loopsClosed = 0;

  for (const entry of entries) {
    if (entry.loopClosed) {
      loopsClosed += 1;
    }
    for (const seam of entry.seams) {
      seamCounts[seam] = (seamCounts[seam] ?? 0) + 1;
    }
  }

  const standing =
    playerScore !== null
      ? computeEmpiricalStanding(scores, playerScore)
      : { betterThanPct: null, topPercentile: null };

  return {
    puzzleNumber: aggregate.puzzleNumber,
    totalPlayers: entries.length,
    loopsClosed,
    betterThanPct: standing.betterThanPct,
    topPercentile: standing.topPercentile,
    distributionCurve: computeEmpiricalKdeCurve(scores),
    seamCounts,
    source: aggregate.source,
  };
}

export function validateSubmissionPayload(
  raw: unknown
): { ok: true; payload: ScoreSubmissionPayload } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Invalid JSON body.' };
  }
  const obj = raw as Record<string, unknown>;
  const puzzleNumber = Number(obj.puzzleNumber);
  const score = Number(obj.score);
  const clientId = typeof obj.clientId === 'string' ? obj.clientId.trim() : '';
  const dateKey = typeof obj.dateKey === 'string' ? obj.dateKey.trim() : '';
  const loopClosed = Boolean(obj.loopClosed);
  const mode = obj.mode === 'archive' ? 'archive' : 'daily';

  if (
    !Number.isInteger(puzzleNumber) ||
    puzzleNumber < 1 ||
    puzzleNumber > 50000
  ) {
    return { ok: false, error: 'Invalid puzzleNumber.' };
  }
  if (!Number.isFinite(score) || score < 0 || score > 2000) {
    return { ok: false, error: 'Invalid score.' };
  }
  if (clientId.length < 4 || clientId.length > 128) {
    return { ok: false, error: 'Invalid clientId.' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return { ok: false, error: 'Invalid dateKey.' };
  }
  if (
    !Array.isArray(obj.seams) ||
    obj.seams.length === 0 ||
    obj.seams.length > 5
  ) {
    return { ok: false, error: 'Invalid seams array.' };
  }
  const seams: string[] = [];
  for (const item of obj.seams) {
    if (typeof item !== 'string' || !/^[A-Z]{2,10}$/.test(item)) {
      return { ok: false, error: 'Invalid seam value.' };
    }
    seams.push(item);
  }

  return {
    ok: true,
    payload: {
      puzzleNumber,
      dateKey,
      score: Math.round(score),
      clientId,
      seams,
      loopClosed,
      mode,
    },
  };
}

export async function handleScoresRequest(params: {
  method: string;
  puzzleNumberParam: string | null;
  scoreParam: string | null;
  rawBody: string | null;
  repository: ScoreRepository;
}): Promise<{ status: number; body: unknown }> {
  if (params.method === 'OPTIONS') {
    return { status: 204, body: null };
  }

  if (params.method === 'GET') {
    const puzzleNumber = Number(params.puzzleNumberParam);
    if (!Number.isInteger(puzzleNumber) || puzzleNumber < 1) {
      return {
        status: 400,
        body: { error: 'puzzleNumber query param required.' },
      };
    }
    const parsedScore =
      params.scoreParam !== null && params.scoreParam !== ''
        ? Number(params.scoreParam)
        : null;
    const playerScore =
      parsedScore !== null && Number.isFinite(parsedScore)
        ? Math.round(parsedScore)
        : null;

    if (params.repository.getStats) {
      return {
        status: 200,
        body: await params.repository.getStats(puzzleNumber, playerScore),
      };
    }
    if (params.repository.getAggregate) {
      const aggregate = await params.repository.getAggregate(puzzleNumber);
      return {
        status: 200,
        body: buildPuzzleStatsResponse(aggregate, playerScore),
      };
    }
    return { status: 500, body: { error: 'Repository misconfigured.' } };
  }

  if (params.method === 'POST') {
    let parsed: unknown = null;
    try {
      parsed = params.rawBody ? JSON.parse(params.rawBody) : null;
    } catch {
      return { status: 400, body: { error: 'Malformed JSON body.' } };
    }

    const check = validateSubmissionPayload(parsed);
    if (!check.ok) {
      return { status: 400, body: { error: check.error } };
    }

    if (params.repository.recordSubmissionAndGetStats) {
      return {
        status: 200,
        body: await params.repository.recordSubmissionAndGetStats(check.payload),
      };
    }
    if (params.repository.recordSubmission) {
      const aggregate = await params.repository.recordSubmission(check.payload);
      return {
        status: 200,
        body: buildPuzzleStatsResponse(aggregate, check.payload.score),
      };
    }
    return { status: 500, body: { error: 'Repository misconfigured.' } };
  }

  return { status: 405, body: { error: 'Method not allowed.' } };
}
