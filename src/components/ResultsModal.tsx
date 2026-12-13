import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CalendarDays,
  Check,
  Clock,
  Copy,
  Infinity as InfinityIcon,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  ChainState,
  GameMode,
  formatShareText,
  getRankTier,
} from '../engine/gameLogic';
import { getMillisecondsUntilNextUtcMidnight } from '../engine/dictionary';
import { DailyCompletionSummary } from '../services/leaderboardService';
import { PlayerStats } from '../lib/storage';
import { featureFlags } from '../config/featureFlags';
import { ShareCard } from './ShareCard';
import { ScoreDistributionChart } from './ScoreDistributionChart';
import { AdSlot } from './AdSlot';
import { soundEngine } from '../lib/soundEngine';

interface ResultsModalProps {
  isOpen: boolean;
  onClose: () => void;
  chainState: ChainState;
  mode: GameMode;
  puzzleNumber: number;
  summary: DailyCompletionSummary | null;
  stats: PlayerStats;
  onOpenArchive: () => void;
  onPlayUnlimited: () => void;
}

function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(
    2,
    '0'
  );
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

export const ResultsModal: React.FC<ResultsModalProps> = ({
  isOpen,
  onClose,
  chainState,
  mode,
  puzzleNumber,
  summary,
  stats,
  onOpenArchive,
  onPlayUnlimited,
}) => {
  const [copied, setCopied] = useState(false);
  const [countdown, setCountdown] = useState(() =>
    formatCountdown(getMillisecondsUntilNextUtcMidnight())
  );

  useEffect(() => {
    if (!isOpen) return;
    setCopied(false);
    setCountdown(formatCountdown(getMillisecondsUntilNextUtcMidnight()));
    const timer = window.setInterval(() => {
      setCountdown(formatCountdown(getMillisecondsUntilNextUtcMidnight()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const rank = getRankTier(chainState.totalScore);
  const percentile = summary?.percentile ?? null;
  const betterThanPct = summary?.betterThanPct ?? null;
  const totalPlayers = summary?.totalPlayers ?? 1;
  const isLiveData = summary?.isLiveData ?? false;
  const averageScore =
    stats.played > 0 ? Math.round(stats.totalScoreSum / stats.played) : 0;

  const handleShare = async () => {
    soundEngine.playUiClick();
    const text = formatShareText({
      puzzleNumber,
      starterWord: chainState.starterWord,
      score: chainState.totalScore,
      rank,
      percentile: isLiveData && totalPlayers <= 1 ? null : percentile,
      stitches: chainState.stitches,
      loopClosed: Boolean(chainState.loopBonus?.closed),
      mode,
      siteUrl: featureFlags.siteUrl,
    });

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="results-modal-title"
            className="theme-transition w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-3xl bg-surface border border-border p-5 shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-2xl">{rank.emoji}</span>
                  <h2
                    id="results-modal-title"
                    className="text-xl font-extrabold tracking-tight text-ink"
                  >
                    {rank.name}
                  </h2>
                </div>
                <p className="text-xs font-semibold text-ink-muted mt-0.5">
                  {mode === 'daily'
                    ? `Daily Stitch #${puzzleNumber}`
                    : mode === 'archive'
                      ? `Archive Stitch #${puzzleNumber}`
                      : 'Unlimited Stitch'}{' '}
                  • {chainState.starterWord}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onClose();
                }}
                aria-label="Close results"
                className="w-8 h-8 rounded-xl bg-surface-secondary border border-border flex items-center justify-center text-ink-muted hover:text-ink"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Centered Hero Score + Bell Curve (inspired by chainle.io) */}
            <div className="mt-3 flex flex-col items-center text-center">
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-5xl font-extrabold tracking-tight text-ink tabular-nums leading-none">
                  {chainState.totalScore}
                </span>
                <span className="text-xs font-semibold text-ink-muted">
                  pts
                </span>
              </div>

              <div className="mt-2 flex items-center justify-center gap-2 flex-wrap">
                {isLiveData && totalPlayers <= 1 ? (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#E1EFF9] dark:bg-[#192C3D] border border-[#C5DFF2] dark:border-[#25435E] text-[#174E78] dark:text-[#8FD0FA] font-mono text-[11px] font-bold">
                    1st Player Today
                  </span>
                ) : (
                  percentile !== null && (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#DFF1E6] dark:bg-[#173026] border border-[#BFE2CD] dark:border-[#244A3B] text-[#16593C] dark:text-[#7FDAB0] font-mono text-[11px] font-bold tabular-nums">
                      {isLiveData ? `Top ${percentile}%` : `Est. Top ${percentile}%`}
                    </span>
                  )
                )}
                {chainState.loopBonus?.closed && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full loop-ceramic-pill text-[11px] font-bold">
                    <RefreshCw className="w-3 h-3" />
                    <span>Loop Closed</span>
                  </span>
                )}
              </div>

              <div className="mt-3 w-full">
                <ScoreDistributionChart
                  score={chainState.totalScore}
                  betterThanPct={betterThanPct}
                  totalPlayers={totalPlayers}
                  distributionCurve={summary?.distributionCurve ?? []}
                  isLiveData={isLiveData}
                />
              </div>
            </div>

            {/* Chain Summary & Highlight Seam */}
            <div className="mt-3 pt-3 border-t border-border">
              <ShareCard
                chainState={chainState}
                highlightSeam={summary?.highlightSeam ?? null}
              />
            </div>

            {/* Primary Share CTA */}
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleShare}
                className={`w-full h-12 rounded-2xl border font-bold text-sm inline-flex items-center justify-center gap-2 active:translate-y-[1px] transition-colors ${
                  copied
                    ? 'bg-[#DFF1E6] dark:bg-[#173026] text-[#16593C] dark:text-[#7FDAB0] border-[#BFE2CD] dark:border-[#244A3B]'
                    : 'bg-ink text-surface border-ink hover:opacity-90'
                }`}
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Share Result</span>
                  </>
                )}
              </button>

              {/* Secondary CTAs: Archive + Unlimited */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onOpenArchive();
                  }}
                  className="h-10 rounded-xl bg-surface-secondary hover:bg-border/60 border border-border text-xs font-bold text-ink inline-flex items-center justify-center gap-1.5 active:translate-y-[1px]"
                >
                  <CalendarDays className="w-3.5 h-3.5" />
                  <span>Play Archive</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onPlayUnlimited();
                  }}
                  className="h-10 rounded-xl bg-surface-secondary hover:bg-border/60 border border-border text-xs font-bold text-ink inline-flex items-center justify-center gap-1.5 active:translate-y-[1px]"
                >
                  <InfinityIcon className="w-4 h-4" />
                  <span>Play Unlimited</span>
                </button>
              </div>
            </div>

            {/* Logbook Strip (STREAK | PLAYED | AVERAGE | BEST) */}
            <div className="mt-5 flex flex-col items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-ink-muted">
                Logbook
              </span>
              <div className="w-full rounded-2xl border border-border bg-surface-secondary/45 grid grid-cols-4 divide-x divide-border overflow-hidden">
                {[
                  { label: 'Streak', value: stats.currentStreak },
                  { label: 'Played', value: stats.played },
                  { label: 'Average', value: averageScore },
                  { label: 'Best', value: stats.bestDailyScore },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="py-3 px-1.5 flex flex-col items-center justify-center text-center"
                  >
                    <span className="font-mono text-xl sm:text-2xl font-extrabold text-ink tabular-nums leading-none">
                      {item.value}
                    </span>
                    <span className="mt-1.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink-muted leading-none">
                      {item.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <AdSlot placement="results" className="mt-4" />

            {/* Next Daily Countdown */}
            <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs text-ink-muted">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Clock className="w-3.5 h-3.5" />
                <span>Next Daily Stitch</span>
              </span>
              <span className="font-mono font-bold text-ink tabular-nums">
                {countdown}
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
