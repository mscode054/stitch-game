import type { Context } from '@netlify/functions';
import {
  MemoryScoreRepository,
  createPortableScoreRepository,
  getRuntimeEnv,
  handleScoresRequest,
} from '../../server/scoresCore';
import { NetlifyBlobsScoreRepository } from './blobsRepository';

function corsHeaders(): Record<string, string> {
  const allowedOrigin = getRuntimeEnv('ALLOWED_ORIGIN')?.trim() || '*';
  return {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store',
  };
}

export default async function handler(
  req: Request,
  _context: Context
): Promise<Response> {
  const url = new URL(req.url);
  const rawBody = req.method === 'POST' ? await req.text() : null;

  try {
    const repository = createPortableScoreRepository(() => {
      if (
        getRuntimeEnv('NETLIFY') ||
        getRuntimeEnv('NETLIFY_BLOBS_CONTEXT') ||
        (globalThis as { netlifyBlobsContext?: unknown }).netlifyBlobsContext
      ) {
        return new NetlifyBlobsScoreRepository();
      }
      return new MemoryScoreRepository();
    });

    const result = await handleScoresRequest({
      method: req.method,
      puzzleNumberParam: url.searchParams.get('puzzleNumber'),
      scoreParam: url.searchParams.get('score'),
      rawBody,
      repository,
    });

    return new Response(
      result.body === null ? null : JSON.stringify(result.body),
      {
        status: result.status,
        headers: corsHeaders(),
      }
    );
  } catch (err) {
    console.error('STITCH Netlify scores error:', err);
    return new Response(
      JSON.stringify({ error: 'Failed to process score request.' }),
      {
        status: 500,
        headers: corsHeaders(),
      }
    );
  }
}
