import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BarChart2,
  CalendarDays,
  CheckCircle2,
  Clock,
  HelpCircle,
  Infinity as InfinityIcon,
  Play,
} from 'lucide-react';
import { ChainState, MAX_STITCHES, getRankTier } from '../engine/gameLogic';
import { getMillisecondsUntilNextUtcMidnight } from '../engine/dictionary';
import { PlayerStats, getEffectiveCurrentStreak } from '../lib/storage';
import { soundEngine } from '../lib/soundEngine';

interface HomeViewProps {
  puzzleNumber: number;
  dateKey: string;
  dailyState: ChainState;
  stats: PlayerStats;
  archiveCompletedCount: number;
  onPlayDaily: () => void;
  onViewDailyResults: () => void;
  onPlayUnlimited: () => void;
  onOpenArchive: () => void;
  onOpenStats: () => void;
  onOpenHelp: () => void;
}

function formatDateHeading(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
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

const HERO_LETTERS: Array<{ char: string; highlight?: 'sage' | 'lavender' }> = [
  { char: 'S' },
  { char: 'T' },
  { char: 'I', highlight: 'sage' },
  { char: 'T', highlight: 'sage' },
  { char: 'C' },
  { char: 'H' },
];

export const HomeView: React.FC<HomeViewProps> = ({
  puzzleNumber,
  dateKey,
  dailyState,
  stats,
  archiveCompletedCount,
  onPlayDaily,
  onViewDailyResults,
  onPlayUnlimited,
  onOpenArchive,
  onOpenStats,
  onOpenHelp,
}) => {
  const [countdown, setCountdown] = useState(() =>
    formatCountdown(getMillisecondsUntilNextUtcMidnight())
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCountdown(formatCountdown(getMillisecondsUntilNextUtcMidnight()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const isDailyComplete = dailyState.isComplete;
  const isDailyInProgress =
    !isDailyComplete && dailyState.stitches.length > 0;
  const rank = getRankTier(dailyState.totalScore);
  const pastCount = Math.max(0, puzzleNumber - 1);
  const averageScore =
    stats.played > 0 ? Math.round(stats.totalScoreSum / stats.played) : 0;
  const effectiveStreak = getEffectiveCurrentStreak(stats, dateKey);

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      aria-label="STITCH Home"
      className="w-full flex-1 flex flex-col justify-center py-6 gap-6"
    >
      {/* Hero Wordmark & Tagline */}
      <div className="flex flex-col items-center text-center">
        <div className="flex items-center justify-center gap-1.5" aria-hidden="true">
          {HERO_LETTERS.map((item, idx) => (
            <div
              key={idx}
              className={`w-10 h-11 rounded-xl border font-extrabold text-lg flex items-center justify-center select-none ${
                item.highlight === 'sage'
                  ? 'bg-[#DFF1E6] dark:bg-[#173026] text-[#16593C] dark:text-[#7FDAB0] border-[#BFE2CD] dark:border-[#244A3B] tile-lip-emerald'
                  : 'bg-surface text-ink border-border tile-lip'
              }`}
            >
              {item.char}
            </div>
          ))}
        </div>

        <p className="mt-4 text-sm font-medium text-ink-muted max-w-[320px] leading-relaxed">
          Chain 5 overlapping words from today&apos;s starter. Build combos,
          climb ranks, and close the loop.
        </p>
      </div>

      {/* Primary Daily Puzzle Card */}
      <div className="theme-transition rounded-3xl bg-surface border border-border tile-lip p-5 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-extrabold uppercase tracking-wider text-ink">
                Daily #{puzzleNumber}
              </span>
              {isDailyComplete && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#DFF1E6] dark:bg-[#173026] text-[#16593C] dark:text-[#7FDAB0] text-[11px] font-bold">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Solved</span>
                </span>
              )}
              {isDailyInProgress && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#E1EFF9] dark:bg-[#192C3D] text-[#174E78] dark:text-[#8FD0FA] font-mono text-[11px] font-bold">
                  {dailyState.stitches.length}/{MAX_STITCHES}
                </span>
              )}
            </div>
            <p className="text-xs font-medium text-ink-muted mt-0.5">
              {formatDateHeading(dateKey)}
            </p>
          </div>

          <div className="text-right">
            {isDailyComplete ? (
              <div className="font-mono text-lg font-extrabold text-ink tabular-nums leading-none">
                {dailyState.totalScore}{' '}
                <span className="text-[11px] font-semibold text-ink-muted">
                  pts · {rank.name}
                </span>
              </div>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-ink-muted tabular-nums">
                <Clock className="w-3 h-3" />
                <span>{countdown}</span>
              </span>
            )}
          </div>
        </div>

        {isDailyComplete ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onViewDailyResults();
              }}
              className="h-12 rounded-2xl bg-ink text-surface border border-ink font-bold text-sm inline-flex items-center justify-center gap-2 hover:opacity-90 active:translate-y-[1px]"
            >
              <span>View Results</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onPlayDaily();
              }}
              className="h-12 rounded-2xl bg-surface-secondary border border-border font-bold text-sm text-ink inline-flex items-center justify-center gap-2 hover:bg-border/60 active:translate-y-[1px]"
            >
              <span>View Board</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onPlayDaily();
            }}
            className="w-full h-12 rounded-2xl bg-ink text-surface border border-ink font-bold text-sm inline-flex items-center justify-center gap-2 hover:opacity-90 active:translate-y-[1px]"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>
              {isDailyInProgress
                ? `Continue Today's Stitch (${dailyState.stitches.length}/${MAX_STITCHES})`
                : "Play Today's Stitch"}
            </span>
          </button>
        )}
      </div>

      {/* Secondary Modes: Unlimited & Archive */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            onPlayUnlimited();
          }}
          className="theme-transition rounded-2xl bg-surface border border-border tile-lip p-4 text-left hover:bg-surface-secondary/70 active:translate-y-[1px] flex flex-col gap-1.5"
        >
          <div className="flex items-center justify-between">
            <span className="w-8 h-8 rounded-xl bg-[#EAE4F8] dark:bg-[#27203F] text-[#4B328A] dark:text-[#C5B4FA] inline-flex items-center justify-center">
              <InfinityIcon className="w-4 h-4" />
            </span>
            <ArrowRight className="w-4 h-4 text-ink-muted" />
          </div>
          <div className="font-extrabold text-sm text-ink mt-1">Unlimited</div>
          <div className="text-xs text-ink-muted leading-snug">
            Endless practice with random words
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            onOpenArchive();
          }}
          className="theme-transition rounded-2xl bg-surface border border-border tile-lip p-4 text-left hover:bg-surface-secondary/70 active:translate-y-[1px] flex flex-col gap-1.5"
        >
          <div className="flex items-center justify-between">
            <span className="w-8 h-8 rounded-xl bg-[#E1EFF9] dark:bg-[#192C3D] text-[#174E78] dark:text-[#8FD0FA] inline-flex items-center justify-center">
              <CalendarDays className="w-4 h-4" />
            </span>
            <ArrowRight className="w-4 h-4 text-ink-muted" />
          </div>
          <div className="font-extrabold text-sm text-ink mt-1">Archive</div>
          <div className="text-xs text-ink-muted leading-snug tabular-nums">
            {archiveCompletedCount}/{pastCount} past puzzles
          </div>
        </button>
      </div>

      {/* Compact Stats Snapshot (once played) + Utility Links */}
      {stats.played > 0 && (
        <div className="rounded-2xl border border-border bg-surface-secondary/45 grid grid-cols-4 divide-x divide-border overflow-hidden">
          {[
            { label: 'Streak', value: effectiveStreak },
            { label: 'Played', value: stats.played },
            { label: 'Average', value: averageScore },
            { label: 'Best', value: stats.bestDailyScore },
          ].map((item) => (
            <div
              key={item.label}
              className="py-2.5 px-1.5 flex flex-col items-center justify-center text-center"
            >
              <span className="font-mono text-lg font-extrabold text-ink tabular-nums leading-none">
                {item.value}
              </span>
              <span className="mt-1 text-[9px] font-bold uppercase tracking-[0.12em] text-ink-muted leading-none">
                {item.label}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-center gap-5 text-xs font-semibold text-ink-muted">
        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            onOpenHelp();
          }}
          className="inline-flex items-center gap-1.5 hover:text-ink transition-colors"
        >
          <HelpCircle className="w-3.5 h-3.5" />
          <span>How to Play</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            onOpenStats();
          }}
          className="inline-flex items-center gap-1.5 hover:text-ink transition-colors"
        >
          <BarChart2 className="w-3.5 h-3.5" />
          <span>Detailed Stats</span>
        </button>
      </div>
    </motion.section>
  );
};
