export const MAX_STITCHES = 5;
export const MIN_WORD_LENGTH = 3;
export const MIN_OVERLAP = 2;
export const MIN_CONTINUATIONS_FOR_INTERMEDIATE = 6;
export const UNDO_PENALTY_POINTS = 15;

export type GameMode = 'daily' | 'archive' | 'unlimited';
export type SeamTier = 'sky' | 'emerald' | 'violet' | 'amber';
export type RankTierName =
  | 'Thread'
  | 'Knot'
  | 'Braid'
  | 'Tapestry'
  | 'Master Tailor';

export interface RankTierInfo {
  index: number;
  name: RankTierName;
  minScore: number;
  maxScore: number | null;
  emoji: string;
}

export const RANK_TIERS: readonly RankTierInfo[] = [
  { index: 0, name: 'Thread', minScore: 0, maxScore: 99, emoji: '🧵' },
  { index: 1, name: 'Knot', minScore: 100, maxScore: 179, emoji: '🪢' },
  { index: 2, name: 'Braid', minScore: 180, maxScore: 269, emoji: '🎗️' },
  { index: 3, name: 'Tapestry', minScore: 270, maxScore: 379, emoji: '🥇' },
  { index: 4, name: 'Master Tailor', minScore: 380, maxScore: null, emoji: '👑' },
];

export interface StitchRecord {
  word: string;
  seam: string;
  width: number;
  tier: SeamTier;
  basePoints: number;
  appliedMultiplier: number;
  points: number;
}

export interface LoopBonusResult {
  closed: boolean;
  width: number;
  seam: string;
  points: number;
}

export interface ChainState {
  starterWord: string;
  stitches: StitchRecord[];
  activeMultiplier: number;
  totalScore: number;
  loopBonus: LoopBonusResult | null;
  isComplete: boolean;
  undoRemaining: number;
  undoPenaltyTotal?: number;
}

export type ValidationErrorCode =
  | 'TOO_SHORT'
  | 'NOT_IN_DICTIONARY'
  | 'DUPLICATE_WORD'
  | 'SWALLOWED'
  | 'NO_OVERLAP'
  | 'DUPLICATE_SEAM'
  | 'DEAD_END'
  | 'CHAIN_COMPLETE';

export type ValidationResult =
  | {
      valid: true;
      normalizedWord: string;
      width: number;
      seam: string;
      tier: SeamTier;
    }
  | {
      valid: false;
      code: ValidationErrorCode;
      message: string;
    };

export interface LiveOverlapPreview {
  normalizedInput: string;
  width: number;
  seam: string;
  tier: SeamTier | null;
  basePoints: number;
  previewMultiplier: number;
  previewPoints: number;
  needsMoreLetters: boolean;
  swallowedWarning: boolean;
  duplicateSeam: boolean;
  duplicateWord: boolean;
  loopPreviewWidth: number;
  loopPreviewSeam: string;
}

export function normalizeWord(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
}

export function getSeamTier(width: number): SeamTier {
  if (width >= 5) return 'amber';
  if (width === 4) return 'violet';
  if (width === 3) return 'emerald';
  return 'sky';
}

export function getBasePoints(width: number): number {
  if (width < MIN_OVERLAP) return 0;
  if (width === 2) return 10;
  if (width === 3) return 35;
  if (width === 4) return 80;
  if (width === 5) return 140;
  return 140 + (width - 5) * 50;
}

/**
 * Finds the longest overlap k >= 2 such that prevWord ends with candidate.slice(0, k),
 * subject to the No-Swallowing Rule: k < prevWord.length && k < candidate.length.
 */
export function findBestOverlap(
  prevWord: string,
  candidate: string
): { width: number; seam: string; swallowed: boolean } {
  const maxK = Math.min(prevWord.length - 1, candidate.length - 1);
  for (let k = maxK; k >= MIN_OVERLAP; k -= 1) {
    const prefix = candidate.slice(0, k);
    if (prevWord.endsWith(prefix)) {
      return { width: k, seam: prefix, swallowed: false };
    }
  }

  // Check if one word completely swallows the other (leaving 0 extra letters on one side)
  const isSwallowed =
    (candidate.length >= MIN_OVERLAP && prevWord.endsWith(candidate)) ||
    (prevWord.length >= MIN_OVERLAP && candidate.startsWith(prevWord));

  return { width: 0, seam: '', swallowed: isSwallowed };
}

/**
 * On Stitch 5, checks whether the final word overlaps the beginning of Word 0
 * by k >= 2 letters (obeying k < lastWord.length && k < starterWord.length).
 */
export function findLoopOverlap(
  lastWord: string,
  starterWord: string
): LoopBonusResult {
  const maxK = Math.min(lastWord.length - 1, starterWord.length - 1);
  for (let k = maxK; k >= MIN_OVERLAP; k -= 1) {
    const startPrefix = starterWord.slice(0, k);
    if (lastWord.endsWith(startPrefix)) {
      const points = 100 + (k - 2) * 25;
      return {
        closed: true,
        width: k,
        seam: startPrefix,
        points,
      };
    }
  }
  return {
    closed: false,
    width: 0,
    seam: '',
    points: 0,
  };
}

/**
 * Scores a valid stitch and computes the next momentum multiplier.
 * - 2-letter safety stitches always score at 1.0x and reset multiplier to 1.0x.
 * - 3+ letter stitches score at activeMultiplier and advance nextMultiplier by +0.2x.
 */
export function scoreStitch(
  width: number,
  activeMultiplier: number
): {
  basePoints: number;
  appliedMultiplier: number;
  points: number;
  nextMultiplier: number;
} {
  const basePoints = getBasePoints(width);
  if (width <= 2) {
    return {
      basePoints,
      appliedMultiplier: 1.0,
      points: basePoints,
      nextMultiplier: 1.0,
    };
  }
  const appliedMultiplier = Number(activeMultiplier.toFixed(1));
  const points = Math.round(basePoints * appliedMultiplier);
  const nextMultiplier = Number((appliedMultiplier + 0.2).toFixed(1));
  return {
    basePoints,
    appliedMultiplier,
    points,
    nextMultiplier,
  };
}

/**
 * Counts distinct valid dictionary words that can legally stitch onto `word`
 * (checking suffix lengths k = 2 .. word.length - 1, skipping `usedSeams`,
 * obeying no-swallowing `k < nextWord.length`, and excluding `usedWords`).
 */
export function countValidContinuations(params: {
  word: string;
  usedWords: readonly string[];
  usedSeams: readonly string[];
  dictionary: ReadonlySet<string>;
  prefixLookup?: (prefix: string) => readonly string[];
}): number {
  const { word, usedWords, usedSeams, dictionary, prefixLookup } = params;
  const distinctMatches = new Set<string>();

  for (let k = MIN_OVERLAP; k <= word.length - 1; k += 1) {
    const seam = word.slice(word.length - k);
    if (usedSeams.includes(seam)) continue;

    if (prefixLookup) {
      const candidates = prefixLookup(seam);
      for (let i = 0; i < candidates.length; i += 1) {
        const nextWord = candidates[i];
        if (
          nextWord.length > k &&
          nextWord !== word &&
          !usedWords.includes(nextWord)
        ) {
          distinctMatches.add(nextWord);
        }
      }
    } else {
      for (const nextWord of dictionary) {
        if (
          nextWord.length > k &&
          nextWord !== word &&
          nextWord.startsWith(seam) &&
          !usedWords.includes(nextWord)
        ) {
          distinctMatches.add(nextWord);
        }
      }
    }
  }

  return distinctMatches.size;
}

/**
 * Validates a candidate submission in strict rule order:
 * 1. Minimum length >= 3
 * 2. Valid English word in dictionary Set
 * 3. Not a duplicate of any word already in the chain
 * 4. Overlap >= 2 respecting No-Swallowing Rule
 * 5. Overlap seam not already used in this chain
 * 6. Dead-end lookahead on Stitches 1-4 (skip on Stitch 5)
 */
export function validateStitchMove(params: {
  candidate: string;
  words: readonly string[];
  usedSeams: readonly string[];
  dictionary: ReadonlySet<string>;
  prefixLookup?: (prefix: string) => readonly string[];
}): ValidationResult {
  const normalizedWord = normalizeWord(params.candidate);

  if (params.words.length >= MAX_STITCHES + 1) {
    return {
      valid: false,
      code: 'CHAIN_COMPLETE',
      message: 'This 5-stitch chain is already complete.',
    };
  }

  if (normalizedWord.length < MIN_WORD_LENGTH) {
    return {
      valid: false,
      code: 'TOO_SHORT',
      message: 'Word must be at least 3 letters.',
    };
  }

  if (!params.dictionary.has(normalizedWord)) {
    return {
      valid: false,
      code: 'NOT_IN_DICTIONARY',
      message: `"${normalizedWord}" isn't in our word list.`,
    };
  }

  if (params.words.includes(normalizedWord)) {
    return {
      valid: false,
      code: 'DUPLICATE_WORD',
      message: `You already used ${normalizedWord} in this chain.`,
    };
  }

  const prevWord = params.words[params.words.length - 1];
  const overlap = findBestOverlap(prevWord, normalizedWord);

  if (overlap.width < MIN_OVERLAP) {
    if (overlap.swallowed) {
      return {
        valid: false,
        code: 'SWALLOWED',
        message: "Can't swallow an entire word — leave at least 1 extra letter.",
      };
    }
    return {
      valid: false,
      code: 'NO_OVERLAP',
      message: `Must start with the last 2+ letters of ${prevWord}.`,
    };
  }

  if (params.usedSeams.includes(overlap.seam)) {
    return {
      valid: false,
      code: 'DUPLICATE_SEAM',
      message: `You already stitched with -${overlap.seam} in this chain.`,
    };
  }

  // Dead-end lookahead on Stitches 1-4 only (words.length is 1..4 before Stitch 5)
  if (params.words.length < MAX_STITCHES) {
    const continuationCount = countValidContinuations({
      word: normalizedWord,
      usedWords: [...params.words, normalizedWord],
      usedSeams: [...params.usedSeams, overlap.seam],
      dictionary: params.dictionary,
      prefixLookup: params.prefixLookup,
    });

    if (continuationCount < MIN_CONTINUATIONS_FOR_INTERMEDIATE) {
      return {
        valid: false,
        code: 'DEAD_END',
        message: `Dead end! Almost nothing can stitch onto ${normalizedWord} — try a different ending (or save it for Word 5).`,
      };
    }
  }

  return {
    valid: true,
    normalizedWord,
    width: overlap.width,
    seam: overlap.seam,
    tier: getSeamTier(overlap.width),
  };
}

/**
 * Computes real-time magnetic overlap feedback while typing WITHOUT leaking
 * whether the current input is in the dictionary.
 */
export function getLiveOverlapPreview(params: {
  prevWord: string;
  starterWord: string;
  rawInput: string;
  usedSeams: readonly string[];
  words: readonly string[];
  activeMultiplier: number;
  isFinalTurn: boolean;
}): LiveOverlapPreview {
  const normalizedInput = normalizeWord(params.rawInput);
  const { prevWord, starterWord, usedSeams, words, activeMultiplier, isFinalTurn } =
    params;

  let width = 0;
  let seam = '';
  const maxCheck = Math.min(prevWord.length - 1, normalizedInput.length);
  for (let k = maxCheck; k >= MIN_OVERLAP; k -= 1) {
    const prefix = normalizedInput.slice(0, k);
    if (prevWord.endsWith(prefix)) {
      width = k;
      seam = prefix;
      break;
    }
  }

  const swallowedWarning =
    width === 0 &&
    normalizedInput.length >= prevWord.length &&
    normalizedInput.startsWith(prevWord);

  const needsMoreLetters =
    width >= MIN_OVERLAP &&
    (normalizedInput.length === width || normalizedInput.length < MIN_WORD_LENGTH);

  const tier = width >= MIN_OVERLAP ? getSeamTier(width) : null;
  const basePoints = width >= MIN_OVERLAP ? getBasePoints(width) : 0;
  const previewMultiplier =
    width >= 3 ? Number(activeMultiplier.toFixed(1)) : 1.0;
  const previewPoints =
    width >= MIN_OVERLAP ? Math.round(basePoints * previewMultiplier) : 0;

  const duplicateSeam = width >= MIN_OVERLAP && usedSeams.includes(seam);
  const duplicateWord =
    normalizedInput.length >= MIN_WORD_LENGTH && words.includes(normalizedInput);

  let loopPreviewWidth = 0;
  let loopPreviewSeam = '';
  if (isFinalTurn && normalizedInput.length >= MIN_WORD_LENGTH) {
    const loopCheck = findLoopOverlap(normalizedInput, starterWord);
    if (loopCheck.closed) {
      loopPreviewWidth = loopCheck.width;
      loopPreviewSeam = loopCheck.seam;
    }
  }

  return {
    normalizedInput,
    width,
    seam,
    tier,
    basePoints,
    previewMultiplier,
    previewPoints,
    needsMoreLetters,
    swallowedWarning,
    duplicateSeam,
    duplicateWord,
    loopPreviewWidth,
    loopPreviewSeam,
  };
}

export function createInitialChainState(
  starterWord: string,
  _mode: GameMode
): ChainState {
  return {
    starterWord: normalizeWord(starterWord),
    stitches: [],
    activeMultiplier: 1.0,
    totalScore: 0,
    loopBonus: null,
    isComplete: false,
    undoRemaining: 1,
    undoPenaltyTotal: 0,
  };
}

export function getChainWords(state: ChainState): string[] {
  return [state.starterWord, ...state.stitches.map((s) => s.word)];
}

export function getUsedSeams(state: ChainState): string[] {
  return state.stitches.map((s) => s.seam);
}

export function applyValidStitch(
  state: ChainState,
  candidate: string,
  dictionary: ReadonlySet<string>,
  prefixLookup?: (prefix: string) => readonly string[]
):
  | {
      ok: true;
      nextState: ChainState;
      stitch: StitchRecord;
      loopBonus: LoopBonusResult | null;
    }
  | { ok: false; code: ValidationErrorCode; message: string } {
  const words = getChainWords(state);
  const usedSeams = getUsedSeams(state);
  const validation = validateStitchMove({
    candidate,
    words,
    usedSeams,
    dictionary,
    prefixLookup,
  });

  if (!validation.valid) {
    return {
      ok: false,
      code: validation.code,
      message: validation.message,
    };
  }

  const scoring = scoreStitch(validation.width, state.activeMultiplier);
  const stitch: StitchRecord = {
    word: validation.normalizedWord,
    seam: validation.seam,
    width: validation.width,
    tier: validation.tier,
    basePoints: scoring.basePoints,
    appliedMultiplier: scoring.appliedMultiplier,
    points: scoring.points,
  };

  const nextStitches = [...state.stitches, stitch];
  const isComplete = nextStitches.length >= MAX_STITCHES;

  let loopBonus: LoopBonusResult | null = null;
  let bonusPoints = 0;
  if (isComplete) {
    const loopResult = findLoopOverlap(stitch.word, state.starterWord);
    if (loopResult.closed) {
      loopBonus = loopResult;
      bonusPoints = loopResult.points;
    }
  }

  const penaltyTotal = state.undoPenaltyTotal ?? 0;
  const rawSum = nextStitches.reduce((acc, s) => acc + s.points, 0) + bonusPoints;

  const nextState: ChainState = {
    starterWord: state.starterWord,
    stitches: nextStitches,
    activeMultiplier: scoring.nextMultiplier,
    totalScore: Math.max(0, rawSum - penaltyTotal),
    loopBonus,
    isComplete,
    undoRemaining: state.undoRemaining,
    undoPenaltyTotal: penaltyTotal,
  };

  return {
    ok: true,
    nextState,
    stitch,
    loopBonus,
  };
}

/**
 * Undoes the most recent stitch.
 * 1st Undo is free; any subsequent Undo applies a -15 pts penalty (totalScore clamped >= 0).
 * Locked once the 5-stitch chain is complete in Daily and Archive modes.
 */
export function undoLastStitch(
  state: ChainState,
  mode: GameMode
): ChainState | null {
  if (state.stitches.length === 0) return null;
  if (mode !== 'unlimited' && state.isComplete) {
    return null;
  }

  const remainingStitches = state.stitches.slice(0, -1);
  // Recompute multiplier & base stitch sum deterministically from remaining stitches
  let mult = 1.0;
  let rawSum = 0;
  for (const s of remainingStitches) {
    const res = scoreStitch(s.width, mult);
    rawSum += res.points;
    mult = res.nextMultiplier;
  }

  const usedFreeUndo = state.undoRemaining > 0;
  const nextUndoRemaining = usedFreeUndo ? state.undoRemaining - 1 : 0;
  const nextPenaltyTotal =
    (state.undoPenaltyTotal ?? 0) + (usedFreeUndo ? 0 : UNDO_PENALTY_POINTS);

  return {
    starterWord: state.starterWord,
    stitches: remainingStitches,
    activeMultiplier: mult,
    totalScore: Math.max(0, rawSum - nextPenaltyTotal),
    loopBonus: null,
    isComplete: false,
    undoRemaining: nextUndoRemaining,
    undoPenaltyTotal: nextPenaltyTotal,
  };
}

export function getRankTier(score: number): RankTierInfo {
  for (let i = RANK_TIERS.length - 1; i >= 0; i -= 1) {
    if (score >= RANK_TIERS[i].minScore) {
      return RANK_TIERS[i];
    }
  }
  return RANK_TIERS[0];
}

/**
 * Standard normal CDF approximation (Abramowitz & Stegun 7.1.26).
 */
function normalCdf(z: number): number {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const erf =
    1 -
    ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return 0.5 * (1 + sign * erf);
}

/**
 * Smooth bell-curve global percentile estimate (mean ~175, sd ~75),
 * clamped to Top 1% .. Top 99%.
 */
export function estimateGlobalPercentile(score: number): number {
  const mean = 175;
  const sd = 75;
  const z = (score - mean) / sd;
  const cdf = normalCdf(z);
  const topPercent = Math.round((1 - cdf) * 100);
  return Math.max(1, Math.min(99, topPercent));
}

export interface ScoreBucket {
  label: string;
  min: number;
  max: number | null;
  populationPct: number;
  isPlayerBucket: boolean;
}

/**
 * Generates bell-curve score distribution buckets (mean = 175, sd = 75)
 * matching estimateGlobalPercentile, highlighting the player's own bracket.
 */
export function getScoreDistributionBuckets(playerScore: number): ScoreBucket[] {
  const mean = 175;
  const sd = 75;
  const ranges: Array<{ label: string; min: number; max: number | null }> = [
    { label: '0–59', min: 0, max: 59 },
    { label: '60–119', min: 60, max: 119 },
    { label: '120–179', min: 120, max: 179 },
    { label: '180–239', min: 180, max: 239 },
    { label: '240–299', min: 240, max: 299 },
    { label: '300–359', min: 300, max: 359 },
    { label: '360–419', min: 360, max: 419 },
    { label: '420+', min: 420, max: null },
  ];

  return ranges.map((r) => {
    const lowCdf = r.min === 0 ? 0 : normalCdf((r.min - mean) / sd);
    const highCdf =
      r.max === null ? 1 : normalCdf((r.max + 1 - mean) / sd);
    const populationPct = Math.max(1, Math.round((highCdf - lowCdf) * 100));
    const isPlayerBucket =
      playerScore >= r.min && (r.max === null || playerScore <= r.max);

    return {
      label: r.label,
      min: r.min,
      max: r.max,
      populationPct,
      isPlayerBucket,
    };
  });
}

export interface HighlightSeamInfo {
  fromWord: string;
  toWord: string;
  seam: string;
  width: number;
  points: number;
}

export function getHighlightSeam(
  starterWord: string,
  stitches: readonly StitchRecord[],
  seamRarityLookup?: (seam: string) => number
): HighlightSeamInfo | null {
  if (stitches.length === 0) return null;

  let bestIndex = 0;
  let bestMetric = -1;

  for (let i = 0; i < stitches.length; i += 1) {
    const s = stitches[i];
    const rarityBoost = seamRarityLookup ? seamRarityLookup(s.seam) : 0;
    const metric = s.width * 1000 + s.points + rarityBoost * 100;
    if (metric > bestMetric) {
      bestMetric = metric;
      bestIndex = i;
    }
  }

  const chosen = stitches[bestIndex];
  const fromWord = bestIndex === 0 ? starterWord : stitches[bestIndex - 1].word;

  return {
    fromWord,
    toWord: chosen.word,
    seam: chosen.seam,
    width: chosen.width,
    points: chosen.points,
  };
}

const KEYCAP_NUMBERS: Record<number, string> = {
  2: '2️⃣',
  3: '3️⃣',
  4: '4️⃣',
  5: '5️⃣',
  6: '6️⃣',
  7: '7️⃣',
  8: '8️⃣',
  9: '9️⃣',
};

export function formatShareText(params: {
  puzzleNumber: number;
  starterWord: string;
  score: number;
  rank: RankTierInfo;
  percentile: number | null;
  stitches: readonly StitchRecord[];
  loopClosed: boolean;
  mode: GameMode;
  siteUrl?: string;
  rarityLine?: string | null;
}): string {
  const headerTag =
    params.mode === 'daily'
      ? `STITCH #${params.puzzleNumber}`
      : params.mode === 'archive'
        ? `STITCH #${params.puzzleNumber} (ARCHIVE)`
        : 'STITCH UNLIMITED';

  const stitchEmojis = params.stitches
    .map((s) => KEYCAP_NUMBERS[s.width] ?? `${s.width}️⃣`)
    .join(' ');

  const loopEmoji = params.loopClosed ? ' 🔄' : '';
  const percentilePart =
    params.percentile !== null ? ` (Top ${params.percentile}%)` : '';
  const rawUrl = (params.siteUrl ?? 'https://stitchgame.io').trim();
  const baseUrl = (/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`).replace(
    /\/+$/,
    ''
  );
  const playUrl =
    params.mode === 'daily'
      ? `${baseUrl}/?p=${params.puzzleNumber}&beat=${params.score}`
      : baseUrl;

  const lines = [
    `${headerTag} • ${params.starterWord}`,
    `${params.score} pts • ${params.rank.emoji} ${params.rank.name}${percentilePart}`,
    `🧵 ${stitchEmojis}${loopEmoji}`,
  ];
  if (params.rarityLine && params.rarityLine.trim()) {
    lines.push(params.rarityLine.trim());
  }
  lines.push(`Play at ${playUrl}`);

  return lines.join('\n');
}
