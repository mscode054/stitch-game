import React from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { RefreshCw } from 'lucide-react';
import {
  ChainState,
  LiveOverlapPreview,
  MAX_STITCHES,
  SeamTier,
  getChainWords,
} from '../engine/gameLogic';
import { TIER_STYLES } from '../lib/themeTokens';

interface ChainCanvasProps {
  chainState: ChainState;
  livePreview: LiveOverlapPreview;
  lastCommitEvent: {
    id: number;
    stitchIndex: number;
    points: number;
    tier: SeamTier;
    loopPoints: number;
  } | null;
}

function getTileSizeClass(wordLength: number): string {
  if (wordLength <= 7) {
    return 'w-10 h-11 text-base sm:w-11 sm:h-12 sm:text-lg rounded-xl';
  }
  if (wordLength <= 9) {
    return 'w-8 h-10 text-sm sm:w-10 sm:h-11 sm:text-base rounded-lg sm:rounded-xl';
  }
  if (wordLength <= 11) {
    return 'w-[28px] h-9 text-xs sm:w-9 sm:h-10 sm:text-sm rounded-lg';
  }
  return 'w-[24px] h-8 text-[11px] sm:w-8 sm:h-9 sm:text-sm rounded-md sm:rounded-lg';
}

const SparkBurst: React.FC<{ tier: SeamTier; isLoop: boolean }> = ({
  tier,
  isLoop,
}) => {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) return null;

  const count = isLoop ? 12 : tier === 'amber' ? 10 : tier === 'violet' ? 8 : 6;
  const color = isLoop ? '#C97B98' : TIER_STYLES[tier].sparkColor;

  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible">
      {Array.from({ length: count }).map((_, idx) => {
        const angle = (idx / count) * Math.PI * 2;
        const dist = isLoop ? 54 : tier === 'amber' ? 46 : 32;
        const dx = Math.cos(angle) * dist;
        const dy = Math.sin(angle) * dist * 0.65;
        return (
          <motion.span
            key={idx}
            initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
            animate={{ x: dx, y: dy, scale: 0, opacity: 0 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            style={{
              backgroundColor: idx % 2 === 1 && isLoop ? '#F59E0B' : color,
            }}
            className="absolute w-1.5 h-1.5 rounded-full"
          />
        );
      })}
    </div>
  );
};

export const ChainCanvas: React.FC<ChainCanvasProps> = ({
  chainState,
  livePreview,
  lastCommitEvent,
}) => {
  const prefersReduced = useReducedMotion();
  const words = getChainWords(chainState);
  const prevWord = words[words.length - 1];
  const hasLiveInput =
    !chainState.isComplete && livePreview.normalizedInput.length > 0;

  return (
    <div className="relative w-full py-3 flex flex-col items-center">
      {/* Subtle Loop Closure Arc when Word 5 closes back into Word 0 */}
      {chainState.loopBonus?.closed && (
        <svg
          aria-hidden="true"
          viewBox="0 0 36 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute left-0 sm:left-3 top-6 bottom-12 w-5 sm:w-7 h-[calc(100%-4.5rem)] z-0 overflow-visible opacity-80"
        >
          <defs>
            <linearGradient id="loopArcGrad" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor="#D484A3" />
              <stop offset="100%" stopColor="#D69B3A" />
            </linearGradient>
          </defs>
          <motion.path
            d="M 24 96 C 2 96, 2 4, 24 4"
            fill="none"
            stroke="url(#loopArcGrad)"
            strokeWidth="2"
            strokeDasharray="4 4"
            strokeLinecap="round"
            initial={
              prefersReduced
                ? { opacity: 1, strokeDashoffset: 0 }
                : { opacity: 0, strokeDashoffset: 60 }
            }
            animate={{ opacity: 1, strokeDashoffset: 0 }}
            transition={{ duration: 0.7, ease: 'easeInOut' }}
          />
        </svg>
      )}

      <div className="relative z-10 w-full flex flex-col items-center">
        {words.map((word, rowIdx) => {
          const incomingStitch =
            rowIdx > 0 ? chainState.stitches[rowIdx - 1] : null;
          const outgoingStitch = chainState.stitches[rowIdx] ?? null;
          const isLastCommitted = rowIdx === words.length - 1;
          const isActiveLiveMatch =
            isLastCommitted &&
            !chainState.isComplete &&
            livePreview.width >= 2;

          const loopHeadWidth =
            rowIdx === 0 && chainState.loopBonus?.closed
              ? chainState.loopBonus.width
              : 0;
          const loopTailWidth =
            rowIdx === MAX_STITCHES && chainState.loopBonus?.closed
              ? chainState.loopBonus.width
              : 0;

          const tailWidth = outgoingStitch
            ? outgoingStitch.width
            : isActiveLiveMatch
              ? livePreview.width
              : loopTailWidth;

          const tailTier: SeamTier | null = outgoingStitch
            ? outgoingStitch.tier
            : isActiveLiveMatch
              ? livePreview.tier
              : null;

          const isNewlyCommitted =
            lastCommitEvent && lastCommitEvent.stitchIndex === rowIdx;

          const tileSizeClass = getTileSizeClass(word.length);

          return (
            <React.Fragment key={`row-${rowIdx}-${word}`}>
              {/* Word Row */}
              <motion.div
                layout={!prefersReduced}
                initial={
                  rowIdx === 0 || prefersReduced
                    ? false
                    : { opacity: 0, y: 10, scale: 0.96 }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 460, damping: 28 }}
                className="relative flex items-center justify-center gap-1 sm:gap-1.5"
              >
                {word.split('').map((char, charIdx) => {
                  const inIncoming =
                    incomingStitch !== null &&
                    charIdx < incomingStitch.width;
                  const inOutgoing =
                    tailWidth > 0 && charIdx >= word.length - tailWidth;
                  const inLoopHead =
                    loopHeadWidth > 0 && charIdx < loopHeadWidth;
                  const inLoopTail =
                    loopTailWidth > 0 &&
                    charIdx >= word.length - loopTailWidth;

                  let tileClasses =
                    'bg-surface text-ink border-border tile-lip';

                  if (inOutgoing && tailTier) {
                    const s = TIER_STYLES[tailTier];
                    tileClasses = `${s.tileBg} ${s.tileText} ${s.tileBorder}`;
                  } else if (inLoopTail) {
                    tileClasses = 'loop-ceramic-tile';
                  } else if (inIncoming && incomingStitch) {
                    const s = TIER_STYLES[incomingStitch.tier];
                    tileClasses = `${s.tileBg} ${s.tileText} ${s.tileBorder}`;
                  } else if (inLoopHead) {
                    tileClasses = 'loop-ceramic-tile';
                  }

                  const bounceUp =
                    isActiveLiveMatch && inOutgoing && !prefersReduced;

                  return (
                    <motion.div
                      key={`${rowIdx}-${charIdx}`}
                      animate={
                        bounceUp ? { y: -3, scale: 1.04 } : { y: 0, scale: 1 }
                      }
                      transition={{
                        type: 'spring',
                        stiffness: 520,
                        damping: 22,
                      }}
                      className={`theme-transition flex items-center justify-center font-bold uppercase select-none border ${tileSizeClass} ${tileClasses}`}
                    >
                      {char}
                    </motion.div>
                  );
                })}

                {/* Spark burst & floating score popup on commit */}
                {isNewlyCommitted && lastCommitEvent && (
                  <div
                    key={`fx-${lastCommitEvent.id}`}
                    className="pointer-events-none absolute inset-0 flex items-center justify-center"
                  >
                    <SparkBurst
                      tier={lastCommitEvent.tier}
                      isLoop={lastCommitEvent.loopPoints > 0}
                    />
                    <motion.div
                      initial={{ y: 0, opacity: 1, scale: 0.9 }}
                      animate={{ y: -30, opacity: 0, scale: 1.05 }}
                      transition={{ duration: 0.8, ease: 'easeOut' }}
                      className="px-2.5 py-0.5 rounded-full bg-ink text-surface font-mono text-xs font-bold shadow-sm tabular-nums"
                    >
                      +{lastCommitEvent.points}
                      {lastCommitEvent.loopPoints > 0
                        ? ` (+${lastCommitEvent.loopPoints})`
                        : ''}
                    </motion.div>
                  </div>
                )}
              </motion.div>

              {/* Quiet Editorial Seam Connector (points revealed after submit) */}
              {outgoingStitch && (
                <div className="flex items-center justify-center gap-1.5 my-1.5">
                  <span className="h-3 w-px bg-border-lip/70" />
                  <span
                    className={`font-mono text-[11px] font-bold tabular-nums ${TIER_STYLES[outgoingStitch.tier].pillText}`}
                  >
                    {outgoingStitch.width}-letter · +{outgoingStitch.points}
                  </span>
                </div>
              )}
            </React.Fragment>
          );
        })}

        {/* Live Magnetic Snap Preview Row while typing */}
        <AnimatePresence>
          {hasLiveInput && (
            <motion.div
              key="live-preview-group"
              initial={prefersReduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.14 }}
              className="w-full flex flex-col items-center"
            >
              <div className="flex items-center justify-center gap-2 my-1.5">
                {livePreview.width >= 2 ? (
                  livePreview.duplicateSeam ? (
                    <span className="font-mono text-[11px] font-bold text-red-600 dark:text-red-400">
                      Already used -{livePreview.seam}
                    </span>
                  ) : livePreview.needsMoreLetters ? (
                    <span
                      className={`font-mono text-[11px] font-bold ${
                        livePreview.tier
                          ? TIER_STYLES[livePreview.tier].pillText
                          : 'text-ink-muted'
                      }`}
                    >
                      {livePreview.width}-letter overlap · keep typing
                    </span>
                  ) : (
                    <span
                      className={`font-mono text-[11px] font-bold ${
                        livePreview.tier
                          ? TIER_STYLES[livePreview.tier].pillText
                          : 'text-ink-muted'
                      }`}
                    >
                      {livePreview.width}-letter overlap
                    </span>
                  )
                ) : livePreview.swallowedWarning ? (
                  <span className="font-mono text-[11px] font-bold text-red-600 dark:text-red-400">
                    Can&apos;t swallow whole word
                  </span>
                ) : (
                  <span className="font-mono text-[11px] text-ink-muted">
                    Match end of {prevWord}
                  </span>
                )}

                {livePreview.loopPreviewWidth >= 2 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full loop-ceramic-pill text-[10px] font-bold">
                    <RefreshCw className="w-2.5 h-2.5" />
                    <span>Closes loop</span>
                  </span>
                )}
              </div>

              <div className="flex items-center justify-center gap-1 sm:gap-1.5">
                {livePreview.normalizedInput.split('').map((char, idx) => {
                  const isMatchedPrefix =
                    livePreview.width >= 2 && idx < livePreview.width;
                  const isMatchedLoop =
                    livePreview.loopPreviewWidth >= 2 &&
                    idx >=
                      livePreview.normalizedInput.length -
                        livePreview.loopPreviewWidth;
                  const sizeClass = getTileSizeClass(
                    livePreview.normalizedInput.length
                  );

                  let classes =
                    'bg-surface/70 border-dashed border-border-lip text-ink';
                  if (isMatchedPrefix && livePreview.tier) {
                    const s = TIER_STYLES[livePreview.tier];
                    classes = `${s.tileBg} ${s.tileText} ${s.tileBorder} border-solid`;
                  } else if (isMatchedLoop) {
                    classes = 'loop-ceramic-tile border-solid';
                  }

                  return (
                    <motion.div
                      key={`live-${idx}-${char}`}
                      initial={
                        prefersReduced ? false : { scale: 0.78, opacity: 0 }
                      }
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{
                        type: 'spring',
                        stiffness: 520,
                        damping: 24,
                      }}
                      className={`flex items-center justify-center font-bold uppercase select-none border ${sizeClass} ${classes}`}
                    >
                      {char}
                    </motion.div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Subtle Loop Closed Pill */}
        {chainState.loopBonus?.closed && (
          <motion.div
            initial={
              prefersReduced ? false : { opacity: 0, y: 6, scale: 0.95 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24, delay: 0.1 }}
            className="mt-3.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full loop-ceramic-pill text-xs font-bold tabular-nums"
          >
            <RefreshCw className="w-3 h-3" />
            <span>
              Loop closed ({chainState.loopBonus.seam}) · +
              {chainState.loopBonus.points}
            </span>
          </motion.div>
        )}
      </div>
    </div>
  );
};
