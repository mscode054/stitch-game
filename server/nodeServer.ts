import { createServer } from 'node:http';
import {
  createPortableScoreRepository,
  getRuntimeEnv,
  handleScoresRequest,
} from './scoresCore';

const PORT = Number(getRuntimeEnv('PORT') ?? 8787);
const ALLOWED_ORIGIN = getRuntimeEnv('ALLOWED_ORIGIN')?.trim() || '*';
const repository = createPortableScoreRepository();

/**
 * Zero-dependency standalone Node.js HTTP server for VPS / Docker / Railway / Render.
 * Run via: npx tsx server/nodeServer.ts (or Node 22+ native TS strip-types: node --experimental-strip-types server/nodeServer.ts)
 */
const server = createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
  if (url.pathname !== '/api/scores') {
    res.statusCode = 404;
    res.end(JSON.stringify({ error: 'Not found' }));
    return;
  }

  const chunks: Buffer[] = [];
  req.on('data', (chunk: Buffer) => chunks.push(chunk));
  req.on('end', () => {
    const rawBody =
      chunks.length > 0 ? Buffer.concat(chunks).toString('utf8') : null;

    void handleScoresRequest({
      method: req.method ?? 'GET',
      puzzleNumberParam: url.searchParams.get('puzzleNumber'),
      scoreParam: url.searchParams.get('score'),
      rawBody,
      repository,
    })
      .then((result) => {
        res.statusCode = result.status;
        res.end(result.body === null ? '' : JSON.stringify(result.body));
      })
      .catch((err) => {
        console.error('STITCH Node server error:', err);
        res.statusCode = 500;
        res.end(JSON.stringify({ error: 'Internal server error' }));
      });
  });
});

server.listen(PORT, () => {
  console.log(`STITCH API server listening on http://localhost:${PORT}/api/scores`);
});
