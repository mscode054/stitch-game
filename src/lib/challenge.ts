export interface ParsedChallengeParams {
  puzzleNumber: number;
  beatScore: number;
}

export type ChallengeResolution =
  | { kind: 'none' }
  | { kind: 'active_today'; puzzleNumber: number; beatScore: number }
  | { kind: 'already_completed_today'; puzzleNumber: number; beatScore: number }
  | {
      kind: 'stale';
      challengePuzzleNumber: number;
      todayPuzzleNumber: number;
      beatScore: number;
    };

export function parseChallengeParams(search: string): {
  challenge: ParsedChallengeParams | null;
  hasChallengeQueryKeys: boolean;
} {
  const params = new URLSearchParams(search);
  const hasP = params.has('p');
  const hasBeat = params.has('beat');
  const hasChallengeQueryKeys = hasP || hasBeat;

  if (!hasP || !hasBeat) {
    return { challenge: null, hasChallengeQueryKeys };
  }

  const pRaw = params.get('p')?.trim() ?? '';
  const beatRaw = params.get('beat')?.trim() ?? '';
  if (!/^\d+$/.test(pRaw) || !/^\d+$/.test(beatRaw)) {
    return { challenge: null, hasChallengeQueryKeys };
  }

  const puzzleNumber = Number(pRaw);
  const beatScore = Number(beatRaw);

  if (
    !Number.isInteger(puzzleNumber) ||
    puzzleNumber < 1 ||
    !Number.isInteger(beatScore) ||
    beatScore < 1 ||
    beatScore > 2000
  ) {
    return { challenge: null, hasChallengeQueryKeys };
  }

  return {
    challenge: { puzzleNumber, beatScore },
    hasChallengeQueryKeys,
  };
}

export function stripChallengeParamsFromUrl(href: string): string {
  try {
    const url = new URL(href);
    url.searchParams.delete('p');
    url.searchParams.delete('beat');
    const searchStr = url.searchParams.toString();
    return `${url.pathname}${searchStr ? `?${searchStr}` : ''}${url.hash}`;
  } catch {
    return '/';
  }
}

export function resolveIncomingChallenge(
  parsed: ParsedChallengeParams | null,
  todayPuzzleNumber: number,
  isTodayDailyComplete: boolean
): ChallengeResolution {
  if (!parsed) {
    return { kind: 'none' };
  }

  if (parsed.puzzleNumber !== todayPuzzleNumber) {
    return {
      kind: 'stale',
      challengePuzzleNumber: parsed.puzzleNumber,
      todayPuzzleNumber,
      beatScore: parsed.beatScore,
    };
  }

  if (isTodayDailyComplete) {
    return {
      kind: 'already_completed_today',
      puzzleNumber: parsed.puzzleNumber,
      beatScore: parsed.beatScore,
    };
  }

  return {
    kind: 'active_today',
    puzzleNumber: parsed.puzzleNumber,
    beatScore: parsed.beatScore,
  };
}

export type HeadToHeadVerdict =
  | { outcome: 'won'; text: string; diff: number }
  | { outcome: 'tied'; text: string; diff: 0 }
  | { outcome: 'lost'; text: string; diff: number };

export function evaluateHeadToHead(
  playerScore: number,
  beatScore: number
): HeadToHeadVerdict {
  if (playerScore > beatScore) {
    const diff = playerScore - beatScore;
    return {
      outcome: 'won',
      diff,
      text: `🏆 You beat your friend's ${beatScore} pts by +${diff}!`,
    };
  }
  if (playerScore === beatScore) {
    return {
      outcome: 'tied',
      diff: 0,
      text: `🤝 Tied your friend at ${beatScore} pts!`,
    };
  }
  const diff = beatScore - playerScore;
  return {
    outcome: 'lost',
    diff,
    text: `So close — ${diff} pts shy of your friend's ${beatScore} pts`,
  };
}
