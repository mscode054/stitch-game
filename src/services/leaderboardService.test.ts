import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInitialChainState } from '../engine/gameLogic';

describe('HybridLeaderboardService transport & Supabase compatibility', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
    vi.unstubAllEnvs();
  });

  it('uses apikey-only header for sb_publishable keys and trims /rest/v1/', async () => {
    vi.stubEnv('VITE_ENABLE_BACKEND_STATS', 'true');
    vi.stubEnv(
      'VITE_SUPABASE_URL',
      'https://demo.supabase.co/rest/v1/'
    );
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'sb_publishable_abc123');

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        puzzleNumber: 13,
        totalPlayers: 2,
        betterThanPct: 100,
        topPercentile: 50,
        distributionCurve: new Array(51).fill(0.5),
        seamCounts: { ER: 1 },
        source: 'supabase',
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const { leaderboardService } = await import('./leaderboardService');
    const state = {
      ...createInitialChainState('TUBER', 'daily'),
      isComplete: true,
      totalScore: 220,
      stitches: [
        {
          word: 'ERRAND',
          seam: 'ER',
          width: 2,
          tier: 'sky' as const,
          basePoints: 10,
          appliedMultiplier: 1,
          points: 10,
        },
      ],
    };

    const summary = await leaderboardService.submitDailyScore(13, state, {
      dateKey: '2026-12-13',
      mode: 'daily',
    });

    expect(summary?.isLiveData).toBe(true);
    expect(summary?.source).toBe('supabase');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://demo.supabase.co/rest/v1/rpc/submit_stitch_score');
    const headers = init.headers as Record<string, string>;
    expect(headers.apikey).toBe('sb_publishable_abc123');
    expect(headers.Authorization).toBeUndefined();
  });

  it('includes Authorization Bearer for legacy eyJ JWT keys', async () => {
    vi.stubEnv('VITE_ENABLE_BACKEND_STATS', 'true');
    vi.stubEnv('VITE_SUPABASE_URL', 'https://demo.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'eyJfakeLegacyJwtToken');

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        puzzleNumber: 13,
        totalPlayers: 1,
        betterThanPct: null,
        topPercentile: null,
        distributionCurve: [],
        seamCounts: {},
        source: 'supabase',
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const { leaderboardService } = await import('./leaderboardService');
    const state = createInitialChainState('TUBER', 'daily');
    await leaderboardService.getDailySummary(13, state);

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers.apikey).toBe('eyJfakeLegacyJwtToken');
    expect(headers.Authorization).toBe('Bearer eyJfakeLegacyJwtToken');
  });

  it('falls back gracefully to offline-fallback when network fails', async () => {
    vi.stubEnv('VITE_ENABLE_BACKEND_STATS', 'true');
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');

    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('Network offline'))
    );

    const { leaderboardService } = await import('./leaderboardService');
    const state = {
      ...createInitialChainState('TUBER', 'daily'),
      totalScore: 250,
    };
    const summary = await leaderboardService.getDailySummary(13, state);
    expect(summary.isLiveData).toBe(false);
    expect(summary.source).toBe('offline-fallback');
  });

  it('switches honest seam rarity between dictionary mode (<20 players) and crowd mode (>=20 players) and tracks loopsClosed', async () => {
    vi.stubEnv('VITE_ENABLE_BACKEND_STATS', 'true');
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');

    const makeCompletedState = () => ({
      ...createInitialChainState('MARKET', 'daily'),
      isComplete: true,
      totalScore: 245,
      loopBonus: { closed: true, width: 2, seam: 'MA', points: 100 },
      stitches: [
        {
          word: 'KETCHUP',
          seam: 'KET',
          width: 3,
          tier: 'emerald' as const,
          basePoints: 35,
          appliedMultiplier: 1,
          points: 35,
        },
        {
          word: 'UPBEAT',
          seam: 'UP',
          width: 2,
          tier: 'sky' as const,
          basePoints: 10,
          appliedMultiplier: 1.2,
          points: 10,
        },
      ],
    });

    // Case 1: 12 live players (<20) -> honest dictionary continuation count
    const fetchBelow20 = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        puzzleNumber: 15,
        totalPlayers: 12,
        loopsClosed: 3,
        betterThanPct: 73,
        topPercentile: 27,
        distributionCurve: new Array(51).fill(0.4),
        seamCounts: { KET: 1, UP: 8 },
        source: 'supabase',
      }),
    });
    vi.stubGlobal('fetch', fetchBelow20);

    const { leaderboardService } = await import('./leaderboardService');
    const under20 = await leaderboardService.getDailySummary(
      15,
      makeCompletedState()
    );
    expect(under20.loopsClosed).toBe(3);
    expect(under20.seamRarity?.mode).toBe('dictionary');
    if (under20.seamRarity?.mode === 'dictionary') {
      expect(under20.seamRarity.seam).toBe('KET');
      expect(under20.seamRarity.wordCount).toBeGreaterThan(0);
    }

    // Case 2: 20+ live players -> real crowd percentage
    const fetch25 = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        puzzleNumber: 15,
        totalPlayers: 25,
        loopsClosed: 4,
        betterThanPct: 83,
        topPercentile: 17,
        distributionCurve: new Array(51).fill(0.6),
        seamCounts: { KET: 2, UP: 15 },
        source: 'supabase',
      }),
    });
    vi.stubGlobal('fetch', fetch25);

    const over20 = await leaderboardService.getDailySummary(
      15,
      makeCompletedState()
    );
    expect(over20.loopsClosed).toBe(4);
    expect(over20.seamRarity).toEqual({
      mode: 'crowd',
      seam: 'KET',
      percentage: 8,
    });

    // Unlimited local summary -> dictionary rarity and zero network calls
    const beforeCalls = fetch25.mock.calls.length;
    const localUnlimited = leaderboardService.buildLocalSummary(
      makeCompletedState()
    );
    expect(fetch25).toHaveBeenCalledTimes(beforeCalls);
    expect(localUnlimited.isLiveData).toBe(false);
    expect(localUnlimited.seamRarity?.mode).toBe('dictionary');
    expect(localUnlimited.loopsClosed).toBe(1);
  });
});
