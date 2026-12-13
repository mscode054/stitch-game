import React, { useEffect, useState } from 'react';
import { motion, animate } from 'framer-motion';
import { Flame, Trophy } from 'lucide-react';
import {
  ChainState,
  MAX_STITCHES,
  getRankTier,
} from '../engine/gameLogic';
import { TIER_STYLES } from '../lib/themeTokens';
import { soundEngine } from '../lib/soundEngine';

interface ScoreBannerProps {
  chainState: ChainState;
  onOpenResults: () => void;
}

const AnimatedScore: React.FC<{ value: number }> = ({ value }) => {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const controls = animate(display, value, {
      duration: 0.35,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <span className="font-mono text-2xl font-extrabold tracking-tight tabular-nums text-ink leading-none">
      {display}
    </span>
  );
};

export const ScoreBanner: React.FC<ScoreBannerProps> = ({
  chainState,
  onOpenResults,
}) => {
  const rank = getRankTier(chainState.totalScore);
  const progressPct = Math.min(
    100,
    Math.max(2, (chainState.totalScore / 380) * 100)
  );

  return (
    <section className="w-full py-1">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2.5">
          <div className="flex items-baseline gap-1">
            <AnimatedScore value={chainState.totalScore} />
            <span className="text-xs font-semibold text-ink-muted">pts</span>
          </div>

          <span
            className="text-xs font-semibold text-ink-muted"
            title="Your current rank tier based on total points"
          >
            · Rank: <span className="text-ink">{rank.name}</span>
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          {!chainState.isComplete && chainState.activeMultiplier > 1.0 && (
            <motion.span
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              title="Combo multiplier applied to your next 3+ letter overlap"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/12 dark:bg-amber-400/15 text-amber-700 dark:text-amber-300 font-mono text-[11px] font-bold tabular-nums"
            >
              <Flame className="w-3 h-3 fill-current" />
              <span>{chainState.activeMultiplier.toFixed(1)}x next</span>
            </motion.span>
          )}

          {chainState.isComplete ? (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onOpenResults();
              }}
              className="theme-transition inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-surface border border-border hover:bg-surface-secondary text-xs font-bold text-ink active:scale-95"
            >
              <Trophy className="w-3.5 h-3.5 text-[#16593C] dark:text-[#7FDAB0]" />
              <span>Results</span>
            </button>
          ) : (
            <div
              className="flex items-center gap-1.5"
              aria-label={`${chainState.stitches.length} of ${MAX_STITCHES} stitches completed`}
            >
              {Array.from({ length: MAX_STITCHES }).map((_, idx) => {
                const stitch = chainState.stitches[idx];
                const isCurrent = idx === chainState.stitches.length;
                if (stitch) {
                  return (
                    <motion.span
                      key={idx}
                      initial={{ scale: 0.5 }}
                      animate={{ scale: 1 }}
                      transition={{
                        type: 'spring',
                        stiffness: 500,
                        damping: 22,
                      }}
                      title={`Stitch ${idx + 1}: ${stitch.width}-letter (+${stitch.points})`}
                      className={`w-2.5 h-2.5 rounded-full ${TIER_STYLES[stitch.tier].dotBg}`}
                    />
                  );
                }
                return (
                  <span
                    key={idx}
                    className={`w-2 h-2 rounded-full transition-colors ${
                      isCurrent
                        ? 'bg-ink/35'
                        : 'bg-border-lip/70 dark:bg-border'
                    }`}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Minimalist 3px hairline progress bar */}
      <div className="mt-2.5 h-[3px] w-full rounded-full bg-surface-secondary overflow-hidden">
        <motion.div
          className="h-full rounded-full bg-ink/75 dark:bg-ink/80"
          initial={false}
          animate={{ width: `${progressPct}%` }}
          transition={{ type: 'spring', stiffness: 220, damping: 28 }}
        />
      </div>
    </section>
  );
};
