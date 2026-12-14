import { describe, expect, it } from 'vitest';
import {
  evaluateHeadToHead,
  parseChallengeParams,
  resolveIncomingChallenge,
  stripChallengeParamsFromUrl,
} from './challenge';

describe('Friend Challenge (?p= & ?beat=) resolution & head-to-head', () => {
  it('parses valid challenge params, strips p/beat while keeping other params, and rejects malformed ones', () => {
    expect(parseChallengeParams('?p=14&beat=245')).toEqual({
      challenge: { puzzleNumber: 14, beatScore: 245 },
      hasChallengeQueryKeys: true,
    });
    expect(parseChallengeParams('?p=0&beat=245').challenge).toBeNull();
    expect(parseChallengeParams('?p=14&beat=2500').challenge).toBeNull();
    expect(parseChallengeParams('?p=abc&beat=100').challenge).toBeNull();
    expect(parseChallengeParams('')).toEqual({
      challenge: null,
      hasChallengeQueryKeys: false,
    });

    expect(
      stripChallengeParamsFromUrl(
        'https://stitch-game.playstitch.workers.dev/?p=14&beat=245&utm_source=share#top'
      )
    ).toBe('/?utm_source=share#top');
  });

  it('handles all 3 incoming challenge states cleanly', () => {
    // 1. Today's daily, NOT yet completed -> active_today (opens board)
    expect(
      resolveIncomingChallenge({ puzzleNumber: 15, beatScore: 280 }, 15, false)
    ).toEqual({
      kind: 'active_today',
      puzzleNumber: 15,
      beatScore: 280,
    });

    // 2. Today's daily, ALREADY completed -> already_completed_today (opens results)
    expect(
      resolveIncomingChallenge({ puzzleNumber: 15, beatScore: 280 }, 15, true)
    ).toEqual({
      kind: 'already_completed_today',
      puzzleNumber: 15,
      beatScore: 280,
    });

    // 3. Stale / mismatched puzzle -> stale notice
    expect(
      resolveIncomingChallenge({ puzzleNumber: 12, beatScore: 310 }, 15, false)
    ).toEqual({
      kind: 'stale',
      challengePuzzleNumber: 12,
      todayPuzzleNumber: 15,
      beatScore: 310,
    });
  });

  it('evaluates head-to-head comparison messages accurately', () => {
    expect(evaluateHeadToHead(305, 280)).toEqual({
      outcome: 'won',
      diff: 25,
      text: "🏆 You beat your friend's 280 pts by +25!",
    });
    expect(evaluateHeadToHead(280, 280)).toEqual({
      outcome: 'tied',
      diff: 0,
      text: '🤝 Tied your friend at 280 pts!',
    });
    expect(evaluateHeadToHead(245, 280)).toEqual({
      outcome: 'lost',
      diff: 35,
      text: "So close — 35 pts shy of your friend's 280 pts",
    });
  });
});
