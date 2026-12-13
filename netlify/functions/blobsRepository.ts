import { getStore } from '@netlify/blobs';
import type {
  PuzzleAggregate,
  ScoreRepository,
  StoredSubmission,
} from '../../server/scoresCore';
import type { ScoreSubmissionPayload } from '../../src/shared/apiTypes';

/**
 * Netlify-specific Blobs fallback used only when SUPABASE_URL is not configured.
 */
export class NetlifyBlobsScoreRepository implements ScoreRepository {
  private readonly storeName = 'stitch-puzzle-scores';

  private keyFor(puzzleNumber: number): string {
    return `puzzle-${puzzleNumber}`;
  }

  public async getAggregate(puzzleNumber: number): Promise<PuzzleAggregate> {
    const store = getStore({ name: this.storeName, consistency: 'strong' });
    const raw = (await store.get(this.keyFor(puzzleNumber), {
      type: 'json',
    })) as Record<string, StoredSubmission> | null;

    return {
      puzzleNumber,
      submissions: raw ?? {},
      source: 'netlify-blobs',
    };
  }

  public async recordSubmission(
    payload: ScoreSubmissionPayload
  ): Promise<PuzzleAggregate> {
    const store = getStore({ name: this.storeName, consistency: 'strong' });
    const key = this.keyFor(payload.puzzleNumber);
    const current =
      ((await store.get(key, { type: 'json' })) as Record<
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
      await store.setJSON(key, current);
    }

    return {
      puzzleNumber: payload.puzzleNumber,
      submissions: current,
      source: 'netlify-blobs',
    };
  }
}
