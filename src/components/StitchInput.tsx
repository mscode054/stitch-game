import React, { useEffect, useRef } from 'react';
import { motion, useAnimationControls } from 'framer-motion';
import {
  BarChart2,
  CalendarDays,
  CornerDownLeft,
  Infinity as InfinityIcon,
  RefreshCw,
  RotateCcw,
  Undo2,
} from 'lucide-react';
import {
  ChainState,
  GameMode,
  LiveOverlapPreview,
  MAX_STITCHES,
  MIN_WORD_LENGTH,
  UNDO_PENALTY_POINTS,
} from '../engine/gameLogic';
import { TIER_STYLES } from '../lib/themeTokens';
import { soundEngine } from '../lib/soundEngine';

interface StitchInputProps {
  value: string;
  chainState: ChainState;
  mode: GameMode;
  livePreview: LiveOverlapPreview;
  shakeKey: number;
  onChange: (next: string) => void;
  onSubmit: () => void;
  onUndo: () => void;
  onResetUnlimited: () => void;
  onOpenResults: () => void;
  onOpenArchive: () => void;
  onRequestUnlimited: () => void;
}

export const StitchInput: React.FC<StitchInputProps> = ({
  value,
  chainState,
  mode,
  livePreview,
  shakeKey,
  onChange,
  onSubmit,
  onUndo,
  onResetUnlimited,
  onOpenResults,
  onOpenArchive,
  onRequestUnlimited,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const prevWidthRef = useRef<number>(0);
  const shakeControls = useAnimationControls();

  const isTurnFive = chainState.stitches.length === MAX_STITCHES - 1;
  const isReadyToStitch =
    livePreview.width >= 2 &&
    livePreview.normalizedInput.length >= MIN_WORD_LENGTH &&
    !livePreview.needsMoreLetters &&
    !livePreview.duplicateSeam &&
    !livePreview.duplicateWord;

  // 1 free undo, then -15 pts penalty undo in all modes (locked once complete in Daily/Archive)
  const canUndo =
    chainState.stitches.length > 0 &&
    (mode === 'unlimited' || !chainState.isComplete);
  const hasFreeUndo = chainState.undoRemaining > 0;

  useEffect(() => {
    if (!chainState.isComplete) {
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [chainState.isComplete, chainState.starterWord, mode]);

  // Trigger horizontal spring shake WITHOUT remounting the form/input (keeps cursor focus!)
  useEffect(() => {
    if (shakeKey > 0) {
      void shakeControls.start({
        x: [0, -8, 8, -5, 5, 0],
        transition: { duration: 0.34 },
      });
    }
  }, [shakeControls, shakeKey]);

  useEffect(() => {
    const prev = prevWidthRef.current;
    if (livePreview.width >= 2 && livePreview.width > prev) {
      soundEngine.playOverlapTick(livePreview.width);
    }
    prevWidthRef.current = livePreview.width;
  }, [livePreview.width]);

  const keepInputFocused = () => {
    window.requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
    });
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const cleaned = raw.toUpperCase().replace(/[^A-Z]/g, '');
    if (cleaned.length > value.length) {
      soundEngine.playKeyTap();
    } else if (cleaned.length < value.length) {
      soundEngine.playBackspace();
    }
    onChange(cleaned);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit();
    keepInputFocused();
  };

  if (chainState.isComplete) {
    return (
      <div className="w-full flex items-center justify-center gap-2 pt-2 flex-wrap">
        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            onOpenResults();
          }}
          className="theme-transition h-11 px-4 rounded-xl bg-ink text-surface border border-ink tile-lip font-bold text-sm inline-flex items-center justify-center gap-2 hover:opacity-90 active:translate-y-[1px]"
        >
          <BarChart2 className="w-4 h-4" />
          <span>View Results</span>
        </button>

        {mode === 'unlimited' ? (
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onRequestUnlimited();
            }}
            className="theme-transition h-11 px-4 rounded-xl bg-surface border border-border tile-lip text-ink font-semibold text-sm inline-flex items-center justify-center gap-1.5 hover:bg-surface-secondary active:translate-y-[1px]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Next Word</span>
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onOpenArchive();
              }}
              className="theme-transition h-11 px-3.5 rounded-xl bg-surface border border-border tile-lip text-ink font-semibold text-sm inline-flex items-center justify-center gap-1.5 hover:bg-surface-secondary active:translate-y-[1px]"
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Archive</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onRequestUnlimited();
              }}
              className="theme-transition h-11 px-3.5 rounded-xl bg-surface border border-border tile-lip text-ink font-semibold text-sm inline-flex items-center justify-center gap-1.5 hover:bg-surface-secondary active:translate-y-[1px]"
            >
              <InfinityIcon className="w-4 h-4" />
              <span>Unlimited</span>
            </button>
          </>
        )}
      </div>
    );
  }

  const head2 = chainState.starterWord.slice(0, 2);
  const head3 = chainState.starterWord.slice(0, 3);

  const submitClass =
    isReadyToStitch && livePreview.tier
      ? `${TIER_STYLES[livePreview.tier].tileBg} ${TIER_STYLES[livePreview.tier].tileText} ${TIER_STYLES[livePreview.tier].tileBorder}`
      : 'bg-surface-secondary text-ink-muted border-border';

  return (
    <div className="w-full flex flex-col gap-2">
      {/* Turn 5 Quiet Optional Loop Hint */}
      {isTurnFive && (
        <div
          className={`w-full text-center text-[11px] font-semibold transition-colors ${
            livePreview.loopPreviewWidth >= 2
              ? 'text-[#88234C] dark:text-[#F4B2CB]'
              : 'text-ink-muted'
          }`}
        >
          <span className="inline-flex items-center gap-1">
            <RefreshCw className="w-3 h-3" />
            <span>
              Optional loop bonus: end with{' '}
              <strong className="font-mono">{head2}-</strong> or{' '}
              <strong className="font-mono">{head3}-</strong>
            </span>
          </span>
        </div>
      )}

      {/* Sleek Integrated Input Pill */}
      <motion.form
        animate={shakeControls}
        onSubmit={handleFormSubmit}
        className="theme-transition w-full flex items-center gap-1.5 p-1.5 rounded-2xl bg-surface border border-border tile-lip focus-within:border-ink/35"
      >
        {/* Undo Button: 1st free, then -15 pts penalty */}
        {canUndo && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playUndo();
              onUndo();
              keepInputFocused();
            }}
            title={
              hasFreeUndo
                ? 'Free undo (1 per puzzle)'
                : `Undo last word (-${UNDO_PENALTY_POINTS} pts penalty)`
            }
            aria-label={
              hasFreeUndo
                ? 'Free undo last word'
                : `Undo last word for ${UNDO_PENALTY_POINTS} points penalty`
            }
            className={`inline-flex items-center gap-1 h-9 px-2.5 rounded-xl shrink-0 text-xs font-semibold hover:bg-surface-secondary active:scale-95 transition-colors ${
              hasFreeUndo
                ? 'text-ink-muted hover:text-ink'
                : 'text-amber-700 dark:text-amber-300'
            }`}
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>Undo</span>
            <span className="font-mono text-[10px] opacity-85">
              {hasFreeUndo ? '(free)' : `(-${UNDO_PENALTY_POINTS})`}
            </span>
          </button>
        )}

        {mode === 'unlimited' && chainState.stitches.length > 0 && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onResetUnlimited();
              keepInputFocused();
            }}
            title="Restart this word"
            aria-label="Restart this word"
            className="inline-flex items-center justify-center w-8 h-9 rounded-xl shrink-0 text-ink-muted hover:text-ink hover:bg-surface-secondary active:scale-95 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}

        <input
          ref={inputRef}
          type="text"
          inputMode="text"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={16}
          value={value}
          onChange={handleInputChange}
          placeholder={`Word ${chainState.stitches.length + 1} of ${MAX_STITCHES}...`}
          aria-label="Enter next stitched word"
          className="flex-1 min-w-0 h-9 px-2 bg-transparent font-sans font-bold text-base tracking-wider uppercase text-ink placeholder:text-ink-muted/60 placeholder:font-medium placeholder:normal-case placeholder:tracking-normal focus:outline-none"
        />

        <motion.button
          type="submit"
          animate={isReadyToStitch ? { scale: [1, 1.03, 1] } : { scale: 1 }}
          transition={{ duration: 0.22 }}
          className={`theme-transition h-9 px-3.5 rounded-xl border font-bold text-xs tracking-wide inline-flex items-center gap-1 shrink-0 active:translate-y-[1px] focus:outline-none ${submitClass}`}
        >
          <span>STITCH</span>
          <CornerDownLeft className="w-3.5 h-3.5" />
        </motion.button>
      </motion.form>
    </div>
  );
};
