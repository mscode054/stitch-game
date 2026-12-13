import {
  MemoryScoreRepository,
  PuzzleAggregate,
  ScoreRepository,
  StoredSubmission,
  SupabaseScoreRepository,
  handleScoresRequest,
} from '../../server/scoresCore';
import type { ScoreSubmissionPayload } from '../../src/shared/apiTypes';

interface KVNamespaceLike {
  get(key: string, type: 'json'): Promise<unknown>;
  put(key: string, value: string): Promise<void>;
}

interface CloudflareEnv {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  ALLOWED_ORIGIN?: string;
  STITCH_KV?: KVNamespaceLike;
}

class CloudflareKvScoreRepository implements ScoreRepository {
  private readonly kv: KVNamespaceLike;

  constructor(kv: KVNamespaceLike) {
    this.kv = kv;
  }

  private keyFor(puzzleNumber: number): string {
    return `puzzle-${puzzleNumber}`;
  }

  public async getAggregate(puzzleNumber: number): Promise<PuzzleAggregate> {
    const raw = (await this.kv.get(this.keyFor(puzzleNumber), 'json')) as Record<
      string,
      StoredSubmission
    > | null;
    return {
      puzzleNumber,
      submissions: raw ?? {},
      source: 'cloudflare-kv',
    };
  }

  public async recordSubmission(
    payload: ScoreSubmissionPayload
  ): Promise<PuzzleAggregate> {
    const key = this.keyFor(payload.puzzleNumber);
    const current =
      ((await this.kv.get(key, 'json')) as Record<
        string,
        StoredSubmission
      > | null) ?? {};

    if (!current[payload.clientId]) {
      current[payload.clientId] = {
        clientId: payload.clientId,
        score: payload.score,
        seams: payload.seams,
        loopClosed: payload.loopClosed,
        submittedAt: new Date().toISOString(),
      };
      await this.kv.put(key, JSON.stringify(current));
    }

    return {
      puzzleNumber: payload.puzzleNumber,
      submissions: current,
      source: 'cloudflare-kv',
    };
  }
}

const memoryFallback = new MemoryScoreRepository();

function resolveCloudflareRepository(env: CloudflareEnv): ScoreRepository {
  const supabaseUrl = env.SUPABASE_URL?.trim();
  const supabaseKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (supabaseUrl && supabaseKey) {
    return new SupabaseScoreRepository(supabaseUrl, supabaseKey);
  }
  if (env.STITCH_KV) {
    return new CloudflareKvScoreRepository(env.STITCH_KV);
  }
  return memoryFallback;
}

function corsHeaders(env: CloudflareEnv): Record<string, string> {
  return {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN?.trim() || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store',
  };
}

/**
 * Cloudflare Pages Function for /api/scores.
 */
export async function onRequest(context: {
  request: Request;
  env: CloudflareEnv;
}): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const rawBody = request.method === 'POST' ? await request.text() : null;

  try {
    const repository = resolveCloudflareRepository(env);
    const result = await handleScoresRequest({
      method: request.method,
      puzzleNumberParam: url.searchParams.get('puzzleNumber'),
      scoreParam: url.searchParams.get('score'),
      rawBody,
      repository,
    });

    return new Response(
      result.body === null ? null : JSON.stringify(result.body),
      {
        status: result.status,
        headers: corsHeaders(env),
      }
    );
  } catch (err) {
    console.error('STITCH Cloudflare Pages scores error:', err);
    return new Response(
      JSON.stringify({ error: 'Failed to process score request.' }),
      {
        status: 500,
        headers: corsHeaders(env),
      }
    );
  }
}
