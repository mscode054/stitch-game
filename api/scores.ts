import {
  createPortableScoreRepository,
  getRuntimeEnv,
  handleScoresRequest,
} from '../server/scoresCore';

const sharedRepository = createPortableScoreRepository();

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

/**
 * Portable Web-Standard API handler (works directly on Vercel Functions / Edge-compatible Web Request runtimes).
 */
export async function GET(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const result = await handleScoresRequest({
    method: 'GET',
    puzzleNumberParam: url.searchParams.get('puzzleNumber'),
    scoreParam: url.searchParams.get('score'),
    rawBody: null,
    repository: sharedRepository,
  });
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: corsHeaders(),
  });
}

export async function POST(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const rawBody = await req.text();
  const result = await handleScoresRequest({
    method: 'POST',
    puzzleNumberParam: url.searchParams.get('puzzleNumber'),
    scoreParam: url.searchParams.get('score'),
    rawBody,
    repository: sharedRepository,
  });
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: corsHeaders(),
  });
}

export async function OPTIONS(): Promise<Response> {
  return new Response(null, { status: 204, headers: corsHeaders() });
}
