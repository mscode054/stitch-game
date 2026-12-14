import { describe, expect, it, vi } from 'vitest';
import {
  MemoryScoreRepository,
  SupabaseScoreRepository,
  handleScoresRequest,
  validateSubmissionPayload,
} from './scoresCore';
import { onRequest } from '../functions/api/scores';

describe('Backend Validation, Repository & Cloudflare Pages Function', () => {
  it('rejects all malformed or out-of-bounds score payloads', () => {
    const valid = {
      puzzleNumber: 13,
      dateKey: '2026-12-13',
      score: 231,
      clientId: 'client-1234',
      seams: ['BER', 'RY', 'OT', 'THER'],
      loopClosed: false,
      mode: 'daily',
    };

    expect(validateSubmissionPayload(valid).ok).toBe(true);
    expect(validateSubmissionPayload(null).ok).toBe(false);
    expect(validateSubmissionPayload({ ...valid, puzzleNumber: 0 }).ok).toBe(
      false
    );
    expect(validateSubmissionPayload({ ...valid, score: -5 }).ok).toBe(false);
    expect(validateSubmissionPayload({ ...valid, score: 2500 }).ok).toBe(false);
    expect(validateSubmissionPayload({ ...valid, clientId: 'ab' }).ok).toBe(
      false
    );
    expect(
      validateSubmissionPayload({ ...valid, dateKey: '13-12-2026' }).ok
    ).toBe(false);
    expect(validateSubmissionPayload({ ...valid, seams: [] }).ok).toBe(false);
    expect(
      validateSubmissionPayload({
        ...valid,
        seams: ['AA', 'BB', 'CC', 'DD', 'EE', 'FF'],
      }).ok
    ).toBe(false);
    expect(
      validateSubmissionPayload({ ...valid, seams: ['low'] }).ok
    ).toBe(false);
  });

  it('handles HTTP methods, malformed JSON, and cross-puzzle isolation', async () => {
    const repo = new MemoryScoreRepository();

    expect(
      (
        await handleScoresRequest({
          method: 'OPTIONS',
          puzzleNumberParam: null,
          scoreParam: null,
          rawBody: null,
          repository: repo,
        })
      ).status
    ).toBe(204);

    expect(
      (
        await handleScoresRequest({
          method: 'DELETE',
          puzzleNumberParam: null,
          scoreParam: null,
          rawBody: null,
          repository: repo,
        })
      ).status
    ).toBe(405);

    expect(
      (
        await handleScoresRequest({
          method: 'GET',
          puzzleNumberParam: 'bad',
          scoreParam: null,
          rawBody: null,
          repository: repo,
        })
      ).status
    ).toBe(400);

    expect(
      (
        await handleScoresRequest({
          method: 'POST',
          puzzleNumberParam: null,
          scoreParam: null,
          rawBody: '{bad-json',
          repository: repo,
        })
      ).status
    ).toBe(400);

    // Same clientId submitting to puzzle #1 and puzzle #13 stays isolated
    await handleScoresRequest({
      method: 'POST',
      puzzleNumberParam: null,
      scoreParam: null,
      rawBody: JSON.stringify({
        puzzleNumber: 1,
        dateKey: '2026-12-01',
        score: 120,
        clientId: 'user-abc',
        seams: ['EN', 'TER'],
        loopClosed: false,
        mode: 'archive',
      }),
      repository: repo,
    });
    await handleScoresRequest({
      method: 'POST',
      puzzleNumberParam: null,
      scoreParam: null,
      rawBody: JSON.stringify({
        puzzleNumber: 13,
        dateKey: '2026-12-13',
        score: 300,
        clientId: 'user-abc',
        seams: ['BER', 'RY'],
        loopClosed: false,
        mode: 'daily',
      }),
      repository: repo,
    });

    const p1 = await repo.getAggregate(1);
    const p13 = await repo.getAggregate(13);
    expect(Object.keys(p1.submissions)).toHaveLength(1);
    expect(Object.keys(p13.submissions)).toHaveLength(1);
    expect(p1.submissions['user-abc'].score).toBe(120);
    expect(p13.submissions['user-abc'].score).toBe(300);
  });

  it('routes Cloudflare Pages onRequest through KV cleanly with CORS headers', async () => {
    const kvMap = new Map<string, string>();
    const mockKv = {
      async get(key: string, _type: 'json') {
        const val = kvMap.get(key);
        return val ? JSON.parse(val) : null;
      },
      async put(key: string, value: string) {
        kvMap.set(key, value);
      },
    };

    const postReq = new Request('https://example.com/api/scores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        puzzleNumber: 13,
        dateKey: '2026-12-13',
        score: 245,
        clientId: 'cf-user-1',
        seams: ['BER', 'AT', 'ES'],
        loopClosed: false,
        mode: 'daily',
      }),
    });

    const postRes = await onRequest({
      request: postReq,
      env: { STITCH_KV: mockKv, ALLOWED_ORIGIN: 'https://playstitch.com' },
    });
    expect(postRes.status).toBe(200);
    expect(postRes.headers.get('Access-Control-Allow-Origin')).toBe(
      'https://playstitch.com'
    );
    const postJson = (await postRes.json()) as {
      totalPlayers: number;
      source: string;
    };
    expect(postJson.totalPlayers).toBe(1);
    expect(postJson.source).toBe('cloudflare-kv');

    const getRes = await onRequest({
      request: new Request(
        'https://example.com/api/scores?puzzleNumber=13&score=245'
      ),
      env: { STITCH_KV: mockKv },
    });
    expect(getRes.status).toBe(200);
    const getJson = (await getRes.json()) as {
      totalPlayers: number;
      loopsClosed: number;
      seamCounts: Record<string, number>;
    };
    expect(getJson.totalPlayers).toBe(1);
    expect(getJson.loopsClosed).toBe(0);
    expect(getJson.seamCounts).toEqual({ BER: 1, AT: 1, ES: 1 });

    // Second player closes the loop -> loopsClosed becomes 1
    const loopPostRes = await onRequest({
      request: new Request('https://example.com/api/scores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          puzzleNumber: 13,
          dateKey: '2026-12-13',
          score: 365,
          clientId: 'cf-user-2',
          seams: ['BER', 'RY'],
          loopClosed: true,
          mode: 'daily',
        }),
      }),
      env: { STITCH_KV: mockKv },
    });
    const loopJson = (await loopPostRes.json()) as {
      totalPlayers: number;
      loopsClosed: number;
    };
    expect(loopJson.totalPlayers).toBe(2);
    expect(loopJson.loopsClosed).toBe(1);
  });

  it('calls O(1) Supabase RPC endpoints with normalized URLs and key headers', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          puzzleNumber: 13,
          totalPlayers: 5,
          loopsClosed: 2,
          betterThanPct: 50,
          topPercentile: 50,
          distributionCurve: new Array(51).fill(0.5),
          seamCounts: { ER: 3, AT: 2 },
          source: 'supabase',
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          puzzleNumber: 13,
          totalPlayers: 5,
          loopsClosed: 2,
          betterThanPct: 50,
          topPercentile: 50,
          distributionCurve: new Array(51).fill(0.5),
          seamCounts: { ER: 3, AT: 2 },
          source: 'supabase',
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const repo = new SupabaseScoreRepository(
      'https://demo.supabase.co/rest/v1/',
      'sb_secret_xyz'
    );
    const submitRes = await repo.recordSubmissionAndGetStats({
      puzzleNumber: 13,
      dateKey: '2026-12-13',
      score: 180,
      clientId: 'user-1234',
      seams: ['ER', 'AT'],
      loopClosed: false,
      mode: 'daily',
    });
    expect(submitRes.loopsClosed).toBe(2);
    expect(submitRes.source).toBe('supabase');

    const [postUrl, postInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(postUrl).toBe(
      'https://demo.supabase.co/rest/v1/rpc/submit_stitch_score'
    );
    const headers = postInit.headers as Record<string, string>;
    expect(headers.apikey).toBe('sb_secret_xyz');
    expect(headers.Authorization).toBeUndefined();

    const getRes = await repo.getStats(13, 180);
    expect(getRes.totalPlayers).toBe(5);
    expect(getRes.loopsClosed).toBe(2);
    const [getUrl] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(getUrl).toBe(
      'https://demo.supabase.co/rest/v1/rpc/get_stitch_puzzle_stats'
    );
    vi.restoreAllMocks();
  });
});
