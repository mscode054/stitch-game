import { describe, expect, it } from 'vitest';
import {
  DICTIONARY_SET,
  LAUNCH_EPOCH_UTC,
  STARTER_WORDS,
  daysSinceEpochUTC,
  getContinuationsForPrefix,
  getDailyPuzzleInfo,
  getPuzzleInfoByNumber,
  isValidWord,
} from './dictionary';
import {
  applyValidStitch,
  countValidContinuations,
  createInitialChainState,
  estimateGlobalPercentile,
  findBestOverlap,
  findLoopOverlap,
  formatShareText,
  getBasePoints,
  getLiveOverlapPreview,
  getRankTier,
  scoreStitch,
  undoLastStitch,
  validateStitchMove,
} from './gameLogic';
import {
  CURVE_POINT_COUNT,
  computeEmpiricalKdeCurve,
  computeEmpiricalStanding,
} from '../shared/apiTypes';
import {
  MemoryScoreRepository,
  handleScoresRequest,
} from '../../server/scoresCore';

describe('STITCH dictionary & daily seeding', () => {
  it('validates all starter words exist in the dictionary and cover 2+ years', () => {
    expect(STARTER_WORDS.length).toBeGreaterThanOrEqual(730);
    for (const word of STARTER_WORDS) {
      expect(word.length).toBeGreaterThanOrEqual(5);
      expect(word.length).toBeLessThanOrEqual(7);
      expect(isValidWord(word)).toBe(true);
    }
  });

  it('produces deterministic UTC daily puzzles starting Dec 1 with zero repeats for 365+ days', () => {
    const d1 = new Date('2026-12-01T00:05:00Z');
    const d2 = new Date('2026-12-01T23:55:00Z');
    const d13 = new Date('2026-12-13T12:00:00Z');

    expect(daysSinceEpochUTC(LAUNCH_EPOCH_UTC, d1)).toBe(0);
    expect(getDailyPuzzleInfo(d1)).toEqual(getDailyPuzzleInfo(d2));
    expect(getDailyPuzzleInfo(d1).puzzleNumber).toBe(1);
    expect(getDailyPuzzleInfo(d13).puzzleNumber).toBe(13);
    expect(STARTER_WORDS).toContain(getDailyPuzzleInfo(d13).starterWord);

    // Verify 365 consecutive days starting Dec 1 produce 365 unique starter words
    const seen = new Set<string>();
    for (let day = 0; day < 365; day += 1) {
      const date = new Date(Date.UTC(2026, 11, 1 + day));
      seen.add(getDailyPuzzleInfo(date).starterWord);
    }
    expect(seen.size).toBe(365);
  });
});

describe('STITCH overlap & no-swallowing rules', () => {
  it('finds longest valid overlap obeying no-swallowing', () => {
    expect(findBestOverlap('PILLOW', 'LOWLAND')).toEqual({
      width: 3,
      seam: 'LOW',
      swallowed: false,
    });
    expect(findBestOverlap('LOWLAND', 'LANDMARK')).toEqual({
      width: 4,
      seam: 'LAND',
      swallowed: false,
    });
    expect(findBestOverlap('MARKET', 'KETCHUP')).toEqual({
      width: 3,
      seam: 'KET',
      swallowed: false,
    });
    // 5-letter overlap
    expect(findBestOverlap('START', 'TARTAR')).toEqual({
      width: 4,
      seam: 'TART',
      swallowed: false,
    });
    expect(findBestOverlap('ASTARTE', 'START')).toEqual({
      width: 0,
      seam: '',
      swallowed: false,
    });
    expect(findBestOverlap('RESTART', 'STARTLED')).toEqual({
      width: 5,
      seam: 'START',
      swallowed: false,
    });
  });

  it('rejects swallowed words in both directions', () => {
    // Candidate swallows prevWord completely
    const swallowForward = findBestOverlap('PILLOW', 'PILLOWCASE');
    expect(swallowForward.width).toBe(0);
    expect(swallowForward.swallowed).toBe(true);

    // prevWord swallows candidate completely
    const swallowBackward = findBestOverlap('LANDMARK', 'MARK');
    expect(swallowBackward.width).toBe(0);
    expect(swallowBackward.swallowed).toBe(true);

    const res1 = validateStitchMove({
      candidate: 'pillowcase',
      words: ['PILLOW'],
      usedSeams: [],
      dictionary: DICTIONARY_SET,
    });
    expect(res1.valid).toBe(false);
    if (!res1.valid) {
      expect(res1.code).toBe('SWALLOWED');
      expect(res1.message).toContain("Can't swallow an entire word");
    }

    const res2 = validateStitchMove({
      candidate: 'MARK',
      words: ['LANDMARK'],
      usedSeams: [],
      dictionary: DICTIONARY_SET,
    });
    expect(res2.valid).toBe(false);
    if (!res2.valid) {
      expect(res2.code).toBe('SWALLOWED');
    }
  });

  it('allows single extra letter beyond overlap (e.g. k = len - 1)', () => {
    // PILLOW (6) -> LOWE (4) leaves P-I-L and -E? Check with real word LANDMARKS (9) after LANDMARK
    const res = validateStitchMove({
      candidate: 'OWLET',
      words: ['PILLOW'],
      usedSeams: [],
      dictionary: DICTIONARY_SET,
    });
    expect(res).toEqual({
      valid: true,
      normalizedWord: 'OWLET',
      width: 2,
      seam: 'OW',
      tier: 'sky',
    });
  });
});

describe('STITCH move validation checks', () => {
  it('enforces minimum length >= 3, dictionary check, duplicate word, and duplicate seam', () => {
    const tooShort = validateStitchMove({
      candidate: 'ow',
      words: ['PILLOW'],
      usedSeams: [],
      dictionary: DICTIONARY_SET,
    });
    expect(tooShort.valid).toBe(false);
    if (!tooShort.valid) expect(tooShort.code).toBe('TOO_SHORT');

    const notWord = validateStitchMove({
      candidate: 'LOWZZZ',
      words: ['PILLOW'],
      usedSeams: [],
      dictionary: DICTIONARY_SET,
    });
    expect(notWord.valid).toBe(false);
    if (!notWord.valid) expect(notWord.code).toBe('NOT_IN_DICTIONARY');

    const dupWord = validateStitchMove({
      candidate: 'PILLOW',
      words: ['PILLOW', 'LOWLAND'],
      usedSeams: ['LOW'],
      dictionary: DICTIONARY_SET,
    });
    expect(dupWord.valid).toBe(false);
    if (!dupWord.valid) expect(dupWord.code).toBe('DUPLICATE_WORD');

    const noOverlap = validateStitchMove({
      candidate: 'BANANA',
      words: ['PILLOW'],
      usedSeams: [],
      dictionary: DICTIONARY_SET,
    });
    expect(noOverlap.valid).toBe(false);
    if (!noOverlap.valid) expect(noOverlap.code).toBe('NO_OVERLAP');

    const dupSeam = validateStitchMove({
      candidate: 'LOWERS',
      words: ['PILLOW', 'LOWLAND', 'LANDMARK', 'MARLOW'],
      usedSeams: ['LOW', 'LAND', 'MAR'],
      dictionary: DICTIONARY_SET,
    });
    expect(dupSeam.valid).toBe(false);
    if (!dupSeam.valid) {
      expect(dupSeam.code).toBe('DUPLICATE_SEAM');
      expect(dupSeam.message).toContain('-LOW');
    }
  });
});

describe('STITCH scoring, momentum multiplier, and loop closure', () => {
  it('computes exponential base points correctly', () => {
    expect(getBasePoints(1)).toBe(0);
    expect(getBasePoints(2)).toBe(10);
    expect(getBasePoints(3)).toBe(35);
    expect(getBasePoints(4)).toBe(80);
    expect(getBasePoints(5)).toBe(140);
    expect(getBasePoints(6)).toBe(190);
    expect(getBasePoints(7)).toBe(240);
  });

  it('progresses momentum on 3+ overlaps and resets on 2-letter safety stitch', () => {
    // Stitch 1: 3L at 1.0x -> 35 pts, next 1.2x
    const s1 = scoreStitch(3, 1.0);
    expect(s1).toEqual({
      basePoints: 35,
      appliedMultiplier: 1.0,
      points: 35,
      nextMultiplier: 1.2,
    });

    // Stitch 2: 4L at 1.2x -> 96 pts, next 1.4x
    const s2 = scoreStitch(4, s1.nextMultiplier);
    expect(s2).toEqual({
      basePoints: 80,
      appliedMultiplier: 1.2,
      points: 96,
      nextMultiplier: 1.4,
    });

    // Stitch 3: 2L safety stitch while at 1.4x -> scores at 1.0x (10 pts) & resets to 1.0x!
    const s3 = scoreStitch(2, s2.nextMultiplier);
    expect(s3).toEqual({
      basePoints: 10,
      appliedMultiplier: 1.0,
      points: 10,
      nextMultiplier: 1.0,
    });
  });

  it('detects Loop Closure bonus on Stitch 5 with accurate width scaling', () => {
    // Word 5 ends with "PI" -> loops into "PILLOW" (2L = +100)
    expect(findLoopOverlap('OKAPI', 'PILLOW')).toEqual({
      closed: true,
      width: 2,
      seam: 'PI',
      points: 100,
    });
    // Word 5 ends with "PIL" -> loops into "PILLOW" (3L = +125)
    expect(findLoopOverlap('PUPIL', 'PILLOW')).toEqual({
      closed: true,
      width: 3,
      seam: 'PIL',
      points: 125,
    });
    // Swallowing loop disallowed ("PILLOW" -> "PILLOW")
    expect(findLoopOverlap('PILLOW', 'PILLOW')).toEqual({
      closed: false,
      width: 0,
      seam: '',
      points: 0,
    });
  });

  it('runs a full 5-stitch chain with loop bonus and locks daily undo upon completion', () => {
    // PILLOW -> LOWLAND (3L: 35, mult 1.2) -> LANDMARK (4L: 96, mult 1.4)
    // -> MARKET (4L: 112, mult 1.6) -> KETCHUP (3L: 56, mult 1.8) -> UPPING? No, needs to end in PI/PIL for loop!
    // Try: KETCHUP -> UPLIFT? Let's test UP + PILLOW:
    // KETCHUP ends with UP. Word 5: UPKEEP? Wait: let's check a word starting with UP and ending with PI/PIL!
    // What about UPHILL? Ends with LL. What about CATERPILLAR? No, starts with UP.
    // Let's use: PILLOW -> LOWLAND -> LANDMARK -> MARKET -> KETONE? No, KETCHUP -> UPROAR -> ...
    // Wait: let's use a 5-step verified chain ending in PI:
    // 0: PILLOW
    // 1: LOWLAND (-LOW, 3L)
    // 2: LANDMARK (-LAND, 4L)
    // 3: MARKET (-MARK, 4L)
    // 4: KETCHUP (-KET, 3L)
    // 5: OKAPI? No, doesn't start with UP. How about UPGRADE (no).
    // Let's test 4: MARKET -> ETHNIC (-ET, 2L) -> NICOTINE... or MARKET -> KETONE (-KET, 3L) -> ONEIDA?
    // Even simpler: PILLOW -> OWLET (2L) -> LETTER (3L) -> TERRACE (3L) -> ACE -> ...
    // Let's check: PILLOW -> LOWLAND -> LANDMARK -> MARKET -> KETCHUP -> UP? No, 5 words:
    // 1: LOWLAND (3L)
    // 2: LANDMARK (4L)
    // 3: MARKUP (4L: MARK)
    // 4: UPSET (2L: UP)
    // 5: ETHOPI? No: SETUP? No: ETHER -> ... Wait:
    // 1: LOWLAND (3L) -> 2: LANDMARK (4L) -> 3: MARKET (4L) -> 4: ETCHING (2L) -> 5: INGEST? No, needs PI at end:
    // 4: ETHOS (2L) -> 5: OSPREY (2L) -> no PI.
    // 4: ETUDE (2L) -> 5: DECREPI?
    // How about 1: LOWLAND (3L) -> 2: LANDING (4L) -> 3: INGEST (3L) -> 4: ESTUARY (3L) -> ...
    // Or 3: MARKET (4L) -> 4: KETONE (3L) -> 5: NEON?
    // Actually: 1: LOWEST (3L) -> 2: ESTIMATE (3L) -> 3: MATERIAL (4L) -> 4: ALUMNI (2L) -> ...
    // Easy loop: 4: TERRAPIN? Wait: 1: LOWLAND -> 2: LANDSCAPE -> 3: CAPER -> 4: ERUPT -> 5: PTOLEMY? No.
    // 1: LOWLAND (3L) -> 2: LANDSLIDE (4L) -> 3: IDENTIFY (3L) -> 4: FISHING? No.
    // 1: LOWLAND (3L) -> 2: LANDOWNER (4L) -> 3: ERASER (2L) -> 4: ERUPT (2L) -> ...
    // Wait: 1: LOWLAND (3L) -> 2: LANDMARK (4L) -> 3: MARKDOWN (4L) -> 4: OWNER (3L) -> 5: ERATO? No, use PUPIL!
    // Ends in PIL: PUPIL starts with PU!
    // So Word 4 needs to end in PU! Like: ... -> CAMPUS -> ... No, CAMPUS ends in US.
    // Word 4 = INPUT? Ends in UT. Word 4 = OCTOPUS? Ends in US.
    // Word 4 = TOPICAL? Ends in AL.
    // Word 4 = SCRUPLE? No.
    // Word 4 = STIPULATE? No.
    // Word 4 = SNAP? Wait: 1: LOWLAND (3L) -> 2: LANDING (4L) -> 3: INGEST (3L) -> 4: STAPLE? No, 4: STUPID? Ends in ID.
    // Wait: Word 5 = SCAMPI (ends in PI! starts with SC/CA/AM!).
    // Word 4 = CAMERA (ends in RA) -> ... Word 4 = FLOTSAM (ends in AM!) -> SCAMPI? No, AMPI isn't a word, CAMPI? Wait: CAMPI? No, AMPING.
    // Word 4 = DREAM (ends in AM) -> AMUSE?
    // Word 4 = STEAM (ends in AM) -> ... wait: SCAMPI starts with SCAM -> Word 4 = FLOSC? No.
    // Word 5 = OKAPI (starts with OK/KA/AP/PI? No, starts with OKA).
    // Word 5 = THERAPY? Ends in PY.
    // Word 5 = HIPPI?
    // Word 5 = MISSISSIPPI! Starts with MI!
    // Let's trace:
    // 0: PILLOW
    // 1: LOWLAND (3L: LOW) -> 35 * 1.0 = 35 (next 1.2x)
    // 2: LANDMARK (4L: LAND) -> 80 * 1.2 = 96 (next 1.4x)
    // 3: MARKET (4L: MARK) -> 80 * 1.4 = 112 (next 1.6x)
    // 4: ETHNIC (2L: ET) -> 10 * 1.0 = 10 (next 1.0x)
    // Wait: MISSISSIPPI starts with MI! So Word 4 needs to end in MI -> SALAMI!
    // Word 3 ending in SA -> SALSA -> SALAMI!
    // 0: PILLOW -> 1: LOWEST (3L: LOW) -> 2: ESTUARY (3L: EST) -> 3: ARY? No.
    // 0: PILLOW -> 1: LOWLAND (3L: LOW) -> 2: LANDMARK (4L: LAND) -> 3: MARKED (4L: MARK) -> 4: EDITOR (2L: ED) -> 5: ORATOR?
    // Let's check a super clean 5-word loop back to PILLOW (ends in PI or PIL):
    // Word 5 = PUPIL (starts with PU, ends with PIL -> +125 loop!)
    // Word 4 ends with PU -> ... wait: PILLOW -> LOWLAND -> LANDMARK -> MARKUP -> UP... no, UP ends in P.
    // Word 5 = PENCIL? Ends in IL (not PIL).
    // Word 5 = KEPI (starts with KE, ends with PI -> +100 loop!)
    // Let's check if KEPI is in DICTIONARY_SET, and MARKET ends in KE? No, MARKET ends in KET!
    // What ends in KE? LAKE, MAKE, SNAKE, FLAKE, AWAKE, BRAKE!
    // Trace:
    // 0: PILLOW
    // 1: LOWLAND (-LOW, 3L) -> 35
    // 2: LANDMARK (-LAND, 4L) -> 80 * 1.2 = 96
    // 3: MARKED (-MARK, 4L) -> 80 * 1.4 = 112
    // 4: EDIBLE? No, needs KE! -> 4: EDINA? -> no: 3: MARKSMAN? -> 3: MARKET -> 4: KETTLE?
    // Wait: 3: MAKESHIFT? No, MARK -> KE? MARKE? No!
    // 2: LANDING (-LAND) -> 3: INTAKE (-IN) -> 4: KEEPER (-KE)? No, KEPI!
    // 0: PILLOW
    // 1: LOWLAND (-LOW, 3L) -> 35 (mult 1.2)
    // 2: LANDING (-LAND, 4L) -> 96 (mult 1.4)
    // 3: INTAKE (-IN, 2L) -> 10 (mult 1.0)
    // 4: KEEPSAKE (-KE, 2L) -> 10 (mult 1.0)
    // 5: KEPI (-KE? Duplicate seam! Use -AKE or -SAKE -> 5: SAKEPI? No.)
    // Use 4: KEEPER? Ends in ER.
    // How about 4: KETTLE? Wait: 5: OKAPI! Starts with OK! Word 4 ends with OK -> BOOK, LOOK, COOK, SHOOK, BROOK!
    // 0: PILLOW
    // 1: LOWLAND (-LOW, 3L) -> 35 (next 1.2x)
    // 2: LANDMARK (-LAND, 4L) -> 96 (next 1.4x)
    // 3: MARKBOOK? No -> 3: MARKET (-MARK, 4L) -> 112 (next 1.6x)
    // 4: KETOBOOK? No -> 3: MARKE? Wait: 2: LANDSCAPE (-LAND, 4L) -> 3: CAPER (-CAPE, 4L) -> 4: ERBOOK?
    // 2: LANDSLIDE -> 3: IDEA -> 4: EARBOOK?
    // Wait: 1: LOWBOOK? No. 1: LOWBORN (-LOW) -> 2: ORNATE (-ORN) -> 3: ATEXTBOOK -> 3: TEXTBOOK (-TE, 2L) -> 4: OKAPI (-OK, 2L)! That's only 4!
    // Add 1 more step:
    // 0: PILLOW
    // 1: LOWBORN (-LOW, 3L) -> 35 (next 1.2)
    // 2: ORNATE (-ORN, 3L) -> 35 * 1.2 = 42 (next 1.4)
    // 3: TEDIUM (-TE, 2L) -> 10 (next 1.0)
    // 4: UMBROOK? No. 3: TEXTBOOK (-TE, 2L) -> 4: OKRA (-OK, 2L) -> 5: RAPI? No.
    // 3: TERRACE (-TE, 2L) -> 4: ACEBOOK? No, FACEBOOK!
    // Wait: 3: TENOR (-TE) -> 4: ORBIT -> 5: ...
    // Let's just use:
    // 0: PILLOW
    // 1: LOWLAND (-LOW, 3L) -> 35 (next 1.2)
    // 2: LANDMARK (-LAND, 4L) -> 96 (next 1.4)
    // 3: MARKET (-MARK, 4L) -> 112 (next 1.6)
    // 4: ETHER (-ET, 2L) -> 10 (next 1.0)
    // 5: ERUPT (-ER, 2L) -> 10 (no loop), OR let's test loop with starter = 'SHADOW' (ends in OW, starts with SH):
    // 0: SHADOW
    // 1: OWLET (-OW, 2L) -> 10 (1.0)
    // 2: LETTER (-LET, 3L) -> 35 (1.2)
    // 3: TERRACE (-TER, 3L) -> 42 (1.4)
    // 4: ACE... -> 3: TERROR (-TER, 3L) -> 4: ORANGE (-OR, 2L) -> 5: GENTLE (-GE, 2L)
    // Loop with SH: Word 5 ends in SH (FISH, WISH, DISH, SPLASH, CRASH, FLASH, BRUSH)!
    // 4 ends in FL -> WAFFLE? Wait: 4: WAFFLE ends in FLE -> no.
    // 4 ends in CR -> ...
    // 4 ends in DI -> RADISH! Ends in SH!
    // 3 ends in RA -> CAMERA? Wait: 2: TERRACE -> 3: RACER -> 4: ERADI?
    // 3: ACORN -> 4: ORNAMENT -> ...
    // 3: TERROR -> 4: ORANGUTAN -> ...
    // 2: LETTER -> 3: ERASER (-ER, 2L) -> 4: ERUPT?
    // 1: OWLET (2L: OW) -> 2: LETTER (3L: LET) -> 3: TERRIFY (3L: TER) -> 4: FY? No.
    // 3: TERRAIN (3L: TER) -> 4: INCH (2L: IN) -> 5: CHERISH (2L: CH)!
    // CHECK THAT CHAIN!
    // 0: SHADOW
    // 1: OWLET (-OW, 2L) -> 10
    // 2: LETTER (-LET, 3L) -> 35
    // 3: TERRAIN (-TER, 3L) -> 42
    // 4: INCH (-IN, 2L) -> 10
    // 5: CHERISH (-CH, 2L) -> 10 + Loop(-SH, 2L: +100) = 110!

    let state = createInitialChainState('SHADOW', 'daily');
    expect(state.undoRemaining).toBe(1);

    const r1 = applyValidStitch(state, 'OWLET', DICTIONARY_SET);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    state = r1.nextState;
    expect(state.totalScore).toBe(10);
    expect(state.activeMultiplier).toBe(1.0);

    // Test undo in daily mode
    const undone = undoLastStitch(state, 'daily');
    expect(undone).not.toBeNull();
    expect(undone!.stitches).toHaveLength(0);
    expect(undone!.undoRemaining).toBe(0);
    // Re-apply OWLET
    const r1b = applyValidStitch(
      undone!,
      'OWLET',
      DICTIONARY_SET,
      getContinuationsForPrefix
    );
    expect(r1b.ok).toBe(true);
    if (!r1b.ok) return;
    state = r1b.nextState;
    expect(state.totalScore).toBe(10);

    // Second undo incurs -15 pts penalty clamped at 0
    const penaltyUndo = undoLastStitch(state, 'daily');
    expect(penaltyUndo).not.toBeNull();
    expect(penaltyUndo!.totalScore).toBe(0);
    expect(penaltyUndo!.undoPenaltyTotal).toBe(15);

    // Re-apply OWLET on fresh state without penalty for remaining chain verification
    state = createInitialChainState('SHADOW', 'daily');
    const r1c = applyValidStitch(
      state,
      'OWLET',
      DICTIONARY_SET,
      getContinuationsForPrefix
    );
    expect(r1c.ok).toBe(true);
    if (!r1c.ok) return;
    state = r1c.nextState;

    const r2 = applyValidStitch(state, 'LETTER', DICTIONARY_SET);
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    state = r2.nextState;
    expect(state.totalScore).toBe(10 + 35);
    expect(state.activeMultiplier).toBe(1.2);

    const r3 = applyValidStitch(state, 'TERRAIN', DICTIONARY_SET);
    expect(r3.ok).toBe(true);
    if (!r3.ok) return;
    state = r3.nextState;
    expect(state.totalScore).toBe(45 + 42);
    expect(state.activeMultiplier).toBe(1.4);

    const r4 = applyValidStitch(state, 'INCH', DICTIONARY_SET);
    expect(r4.ok).toBe(true);
    if (!r4.ok) return;
    state = r4.nextState;
    expect(r4.stitch.appliedMultiplier).toBe(1.0);
    expect(r4.stitch.points).toBe(10);
    expect(state.activeMultiplier).toBe(1.0);

    const r5 = applyValidStitch(state, 'CHERISH', DICTIONARY_SET);
    expect(r5.ok).toBe(true);
    if (!r5.ok) return;
    state = r5.nextState;

    expect(state.isComplete).toBe(true);
    // Daily mode locks undo after Stitch 5 completes
    expect(undoLastStitch(state, 'daily')).toBeNull();
    expect(state.loopBonus).toEqual({
      closed: true,
      width: 2,
      seam: 'SH',
      points: 100,
    });
    expect(state.totalScore).toBe(10 + 35 + 42 + 10 + 10 + 100);
  });

  it('blocks dead-end words like ORB and ROCK on Turns 1-4, allows on Turn 5, and passes rich words', () => {
    // ORB after SAVOR on Turn 1 -> DEAD_END
    const orbTurn1 = validateStitchMove({
      candidate: 'ORB',
      words: ['SAVOR'],
      usedSeams: [],
      dictionary: DICTIONARY_SET,
      prefixLookup: getContinuationsForPrefix,
    });
    expect(orbTurn1.valid).toBe(false);
    if (!orbTurn1.valid) {
      expect(orbTurn1.code).toBe('DEAD_END');
      expect(orbTurn1.message).toContain('Dead end!');
      expect(orbTurn1.message).toContain('ORB');
    }

    // ROCK after HERO on Turn 2 -> DEAD_END
    const rockTurn2 = validateStitchMove({
      candidate: 'ROCK',
      words: ['EMBER', 'HERO'],
      usedSeams: ['ER'],
      dictionary: DICTIONARY_SET,
      prefixLookup: getContinuationsForPrefix,
    });
    expect(rockTurn2.valid).toBe(false);
    if (!rockTurn2.valid) {
      expect(rockTurn2.code).toBe('DEAD_END');
      expect(rockTurn2.message).toContain('ROCK');
    }

    // ORB and ROCK are ALLOWED on Turn 5 (words.length === 5)
    const orbTurn5 = validateStitchMove({
      candidate: 'ORB',
      words: ['W1', 'W2', 'W3', 'W4', 'SAVOR'],
      usedSeams: ['AA', 'BB', 'CC', 'DD'],
      dictionary: DICTIONARY_SET,
      prefixLookup: getContinuationsForPrefix,
    });
    expect(orbTurn5.valid).toBe(true);

    const rockTurn5 = validateStitchMove({
      candidate: 'ROCK',
      words: ['W1', 'W2', 'W3', 'W4', 'HERO'],
      usedSeams: ['AA', 'BB', 'CC', 'DD'],
      dictionary: DICTIONARY_SET,
      prefixLookup: getContinuationsForPrefix,
    });
    expect(rockTurn5.valid).toBe(true);

    // Rich continuation words pass immediately on Turn 1
    expect(
      countValidContinuations({
        word: 'PILOT',
        usedWords: ['PILOT'],
        usedSeams: [],
        dictionary: DICTIONARY_SET,
        prefixLookup: getContinuationsForPrefix,
      })
    ).toBeGreaterThan(20);

    const pilotValid = validateStitchMove({
      candidate: 'PILOT',
      words: ['OKAPI'],
      usedSeams: [],
      dictionary: DICTIONARY_SET,
      prefixLookup: getContinuationsForPrefix,
    });
    expect(pilotValid.valid).toBe(true);

    const marketValid = validateStitchMove({
      candidate: 'MARKET',
      words: ['LANDMARK'],
      usedSeams: [],
      dictionary: DICTIONARY_SET,
      prefixLookup: getContinuationsForPrefix,
    });
    expect(marketValid.valid).toBe(true);

    const overValid = validateStitchMove({
      candidate: 'OVER',
      words: ['ABOVE'],
      usedSeams: [],
      dictionary: DICTIONARY_SET,
      prefixLookup: getContinuationsForPrefix,
    });
    expect(overValid.valid).toBe(true);
  });

  it('applies 1st undo free and -15 pts penalty on subsequent undos in Unlimited mode', () => {
    let state = createInitialChainState('EMBER', 'unlimited');
    const r1 = applyValidStitch(
      state,
      'BERATE',
      DICTIONARY_SET,
      getContinuationsForPrefix
    );
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    state = r1.nextState; // 35 pts, mult 1.2

    const r2 = applyValidStitch(
      state,
      'ATES',
      DICTIONARY_SET,
      getContinuationsForPrefix
    );
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    state = r2.nextState; // 35 + 42 = 77 pts

    // 1st undo is free
    const u1 = undoLastStitch(state, 'unlimited');
    expect(u1).not.toBeNull();
    expect(u1!.totalScore).toBe(35);
    expect(u1!.undoRemaining).toBe(0);
    expect(u1!.undoPenaltyTotal).toBe(0);

    // Re-add ATES -> 77 pts
    const r2b = applyValidStitch(
      u1!,
      'ATES',
      DICTIONARY_SET,
      getContinuationsForPrefix
    );
    expect(r2b.ok).toBe(true);
    if (!r2b.ok) return;
    state = r2b.nextState;

    // 2nd undo costs -15 pts (35 - 15 = 20 pts)
    const u2 = undoLastStitch(state, 'unlimited');
    expect(u2).not.toBeNull();
    expect(u2!.totalScore).toBe(20);
    expect(u2!.undoPenaltyTotal).toBe(15);
  });

  it('computes live overlap preview without leaking dictionary status', () => {
    const preview = getLiveOverlapPreview({
      prevWord: 'PILLOW',
      starterWord: 'PILLOW',
      rawInput: 'lowqxz',
      usedSeams: [],
      words: ['PILLOW'],
      activeMultiplier: 1.4,
      isFinalTurn: false,
    });

    expect(preview.width).toBe(3);
    expect(preview.seam).toBe('LOW');
    expect(preview.tier).toBe('emerald');
    expect(preview.previewPoints).toBe(Math.round(35 * 1.4));
    expect(preview.needsMoreLetters).toBe(false);
  });

  it('computes rank tiers, clamped percentiles, and share text cleanly', () => {
    expect(getRankTier(0).name).toBe('Thread');
    expect(getRankTier(100).name).toBe('Knot');
    expect(getRankTier(180).name).toBe('Braid');
    expect(getRankTier(270).name).toBe('Tapestry');
    expect(getRankTier(380).name).toBe('Master Tailor');

    expect(estimateGlobalPercentile(999)).toBe(1);
    expect(estimateGlobalPercentile(0)).toBe(99);
    expect(estimateGlobalPercentile(175)).toBe(50);

    const share = formatShareText({
      puzzleNumber: 42,
      starterWord: 'PILLOW',
      score: 345,
      rank: getRankTier(345),
      percentile: 7,
      stitches: [
        {
          word: 'LOWLAND',
          seam: 'LOW',
          width: 3,
          tier: 'emerald',
          basePoints: 35,
          appliedMultiplier: 1.0,
          points: 35,
        },
      ],
      loopClosed: true,
      mode: 'daily',
    });

    expect(share).toContain('STITCH #42 • PILLOW');
    expect(share).toContain('345 pts • 🥇 Tapestry (Top 7%)');
    expect(share).toContain('🧵 3️⃣ 🔄');
    expect(share).toContain('Play at https://stitchgame.io/?p=42&beat=345');

    const shareCustom = formatShareText({
      puzzleNumber: 13,
      starterWord: 'TUBER',
      score: 231,
      rank: getRankTier(231),
      percentile: null,
      stitches: [],
      loopClosed: false,
      mode: 'daily',
      siteUrl: 'https://stitch-game.playstitch.workers.dev/',
      rarityLine: '✨ Rarest seam: -ER (used by 8.2% of players)',
    });
    expect(shareCustom).toContain(
      '✨ Rarest seam: -ER (used by 8.2% of players)\nPlay at https://stitch-game.playstitch.workers.dev/?p=13&beat=231'
    );

    const shareArchive = formatShareText({
      puzzleNumber: 13,
      starterWord: 'TUBER',
      score: 231,
      rank: getRankTier(231),
      percentile: null,
      stitches: [],
      loopClosed: false,
      mode: 'archive',
      siteUrl: 'https://stitch-game.playstitch.workers.dev',
    });
    expect(shareArchive).toContain(
      'Play at https://stitch-game.playstitch.workers.dev'
    );
    expect(shareArchive).not.toContain('?p=');

    // Archive puzzle lookup matches daily puzzle info for Dec 13 (#13)
    const dec13 = new Date('2026-12-13T12:00:00Z');
    expect(getPuzzleInfoByNumber(13)).toEqual(getDailyPuzzleInfo(dec13));
    expect(getPuzzleInfoByNumber(1).dateKey).toBe('2026-12-01');
  });

  it('computes empirical standings, KDE curve, and backend deduplication accurately', async () => {
    // 1 player -> null standings and empty curve
    expect(computeEmpiricalStanding([200], 200)).toEqual({
      betterThanPct: null,
      topPercentile: null,
    });
    expect(computeEmpiricalKdeCurve([200])).toEqual([]);

    // Multiple players -> exact empirical standing and 51-point KDE curve
    const scores = [100, 150, 220, 310];
    expect(computeEmpiricalStanding(scores, 220)).toEqual({
      betterThanPct: 67, // beats 2 of 3 other players (100, 150)
      topPercentile: 50, // 1 strictly above + 1 = rank 2 of 4 -> 50%
    });
    const curve = computeEmpiricalKdeCurve(scores);
    expect(curve).toHaveLength(CURVE_POINT_COUNT);
    expect(Math.max(...curve)).toBe(1);

    // Backend handler deduplicates same clientId and counts distinct players
    const repo = new MemoryScoreRepository();
    const post1 = await handleScoresRequest({
      method: 'POST',
      puzzleNumberParam: null,
      scoreParam: null,
      rawBody: JSON.stringify({
        puzzleNumber: 13,
        dateKey: '2026-12-13',
        score: 180,
        clientId: 'player-1',
        seams: ['BER', 'ATE', 'TES', 'LA', 'AMB'],
        loopClosed: false,
        mode: 'daily',
      }),
      repository: repo,
    });
    expect(post1.status).toBe(200);
    expect((post1.body as { totalPlayers: number; betterThanPct: null }).totalPlayers).toBe(1);
    expect((post1.body as { betterThanPct: null }).betterThanPct).toBeNull();

    // Duplicate POST from same clientId does NOT inflate totalPlayers
    const dupPost = await handleScoresRequest({
      method: 'POST',
      puzzleNumberParam: null,
      scoreParam: null,
      rawBody: JSON.stringify({
        puzzleNumber: 13,
        dateKey: '2026-12-13',
        score: 400,
        clientId: 'player-1',
        seams: ['BER', 'ATE', 'TES', 'LA', 'AMB'],
        loopClosed: false,
        mode: 'daily',
      }),
      repository: repo,
    });
    expect((dupPost.body as { totalPlayers: number }).totalPlayers).toBe(1);

    // Second distinct player updates totalPlayers=2 and computes real betterThanPct
    const post2 = await handleScoresRequest({
      method: 'POST',
      puzzleNumberParam: null,
      scoreParam: null,
      rawBody: JSON.stringify({
        puzzleNumber: 13,
        dateKey: '2026-12-13',
        score: 260,
        clientId: 'player-2',
        seams: ['LOW', 'LAND', 'MARK', 'ET', 'ER'],
        loopClosed: false,
        mode: 'daily',
      }),
      repository: repo,
    });
    expect((post2.body as { totalPlayers: number; betterThanPct: number }).totalPlayers).toBe(2);
    expect((post2.body as { betterThanPct: number }).betterThanPct).toBe(100);
  });
});
