import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import {
  MemoryScoreRepository,
  handleScoresRequest,
} from './server/scoresCore';

function stitchDevApiPlugin(): Plugin {
  const devRepository = new MemoryScoreRepository();

  return {
    name: 'stitch-dev-api',
    configureServer(server) {
      server.middlewares.use('/api/scores', (req, res) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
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
            repository: devRepository,
          })
            .then((result) => {
              res.statusCode = result.status;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.setHeader('Cache-Control', 'no-store');
              res.end(
                result.body === null ? '' : JSON.stringify(result.body)
              );
            })
            .catch(() => {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(JSON.stringify({ error: 'Dev API error.' }));
            });
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), stitchDevApiPlugin()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          dictionary: ['an-array-of-english-words/index.json'],
          motion: ['framer-motion', 'canvas-confetti'],
        },
      },
    },
  },
});
