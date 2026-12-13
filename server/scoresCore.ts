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
  recordSubmission(payload: ScoreSubmissionPayload): Promise<PuzzleAggregate>;
  getAggregate(puzzleNumber: number): Promise<PuzzleAggregate>;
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

  public async getAggregate(puzzleNumber: number): Promise<PuzzleAggregate> {
    const url = `${this.baseUrl}/rest/v1/stitch_scores?puzzle_number=eq.${puzzleNumber}&select=client_id,score,seams,loop_closed,created_at`;
    const res = await fetch(url, { headers: this.headers() });
    if (!res.ok) {
      throw new Error(`Supabase GET failed (${res.status})`);
    }
    const rows = (await res.json()) as Array<{
      client_id: string;
      score: number;
      seams: string[];
      loop_closed: boolean;
      created_at: string;
    }>;

    const submissions: Record<string, StoredSubmission> = {};
    for (const row of rows) {
      submissions[row.client_id] = {
        clientId: row.client_id,
        score: row.score,
        seams: Array.isArray(row.seams) ? row.seams : [],
        loopClosed: Boolean(row.loop_closed),
        submittedAt: row.created_at,
      };
    }

    return {
      puzzleNumber,
      submissions,
      source: 'supabase',
    };
  }

  public async recordSubmission(
    payload: ScoreSubmissionPayload
  ): Promise<PuzzleAggregate> {
    const url = `${this.baseUrl}/rest/v1/stitch_scores?on_conflict=puzzle_number,client_id`;
    const res = await fetch(url, {
      method: 'POST',
      headers: this.headers({
        Prefer: 'resolution=ignore-duplicates,return=minimal',
      }),
      body: JSON.stringify({
        puzzle_number: payload.puzzleNumber,
        date_key: payload.dateKey,
        client_id: payload.clientId,
        score: payload.score,
        seams: payload.seams,
        loop_closed: payload.loopClosed,
        mode: payload.mode,
      }),
    });

    if (!res.ok) {
      throw new Error(`Supabase POST failed (${res.status})`);
    }

    return this.getAggregate(payload.puzzleNumber);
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

  for (const entry of entries) {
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

    const aggregate = await params.repository.getAggregate(puzzleNumber);
    return {
      status: 200,
      body: buildPuzzleStatsResponse(aggregate, playerScore),
    };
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

    const aggregate = await params.repository.recordSubmission(check.payload);
    return {
      status: 200,
      body: buildPuzzleStatsResponse(aggregate, check.payload.score),
    };
  }

  return { status: 405, body: { error: 'Method not allowed.' } };
}
