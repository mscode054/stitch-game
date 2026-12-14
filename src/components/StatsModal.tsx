import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Award, Flame, RefreshCw, X } from 'lucide-react';
import { PlayerStats, getEffectiveCurrentStreak } from '../lib/storage';
import { getUtcDateString } from '../engine/dictionary';
import { soundEngine } from '../lib/soundEngine';

interface StatsModalProps {
  isOpen: boolean;
  onClose: () => void;
  stats: PlayerStats;
}

export const StatsModal: React.FC<StatsModalProps> = ({
  isOpen,
  onClose,
  stats,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const avgScore =
    stats.played > 0 ? Math.round(stats.totalScoreSum / stats.played) : 0;

  const seamBars = [
    {
      label: '2-letter',
      count: stats.seamWidthCounts['2'],
      barClass: 'bg-[#5FA4D6] dark:bg-[#60B4EC]',
    },
    {
      label: '3-letter',
      count: stats.seamWidthCounts['3'],
      barClass: 'bg-[#48A67A] dark:bg-[#57C996]',
    },
    {
      label: '4-letter',
      count: stats.seamWidthCounts['4'],
      barClass: 'bg-[#866AD6] dark:bg-[#A187F5]',
    },
    {
      label: '5+ letter',
      count: stats.seamWidthCounts['5+'],
      barClass: 'bg-[#D69B3A] dark:bg-[#E8B857]',
    },
  ];
  const maxBarCount = Math.max(1, ...seamBars.map((b) => b.count));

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
            aria-labelledby="stats-modal-title"
            className="theme-transition w-full max-w-md rounded-3xl bg-surface border border-border p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2
                id="stats-modal-title"
                className="text-lg font-extrabold text-ink"
              >
                Your Stitch Stats
              </h2>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onClose();
                }}
                aria-label="Close stats"
                className="w-8 h-8 rounded-xl bg-surface-secondary border border-border flex items-center justify-center text-ink-muted hover:text-ink"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 4 Primary KPI Cards */}
            <div className="mt-4 grid grid-cols-4 gap-2">
              {[
                { label: 'Played', value: stats.played },
                {
                  label: 'Streak',
                  value: getEffectiveCurrentStreak(stats, getUtcDateString()),
                  icon: Flame,
                },
                { label: 'Best Streak', value: stats.bestStreak },
                { label: 'Avg Score', value: avgScore },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="rounded-2xl bg-surface-secondary border border-border p-2.5 text-center flex flex-col items-center justify-center"
                >
                  <div className="font-mono text-xl sm:text-2xl font-extrabold text-ink tabular-nums flex items-center gap-0.5">
                    <span>{kpi.value}</span>
                  </div>
                  <div className="text-[10px] font-bold uppercase tracking-wide text-ink-muted mt-0.5">
                    {kpi.label}
                  </div>
                </div>
              ))}
            </div>

            {/* Secondary Stats Row */}
            <div className="mt-3 grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-surface-secondary/70 border border-border px-3 py-2 flex flex-col">
                <span className="text-[10px] font-bold uppercase text-ink-muted inline-flex items-center gap-1">
                  <Award className="w-3 h-3 text-amber-500" />
                  Best Daily
                </span>
                <span className="font-mono text-base font-extrabold text-ink tabular-nums">
                  {stats.bestDailyScore}
                </span>
              </div>

              <div className="rounded-xl bg-surface-secondary/70 border border-border px-3 py-2 flex flex-col">
                <span className="text-[10px] font-bold uppercase text-ink-muted inline-flex items-center gap-1">
                  <RefreshCw className="w-3 h-3 text-pink-500" />
                  Loops Closed
                </span>
                <span className="font-mono text-base font-extrabold text-ink tabular-nums">
                  {stats.loopsClosed}
                </span>
              </div>

              <div className="rounded-xl bg-surface-secondary/70 border border-border px-3 py-2 flex flex-col">
                <span className="text-[10px] font-bold uppercase text-ink-muted">
                  Longest Stitch
                </span>
                <span className="font-mono text-base font-extrabold text-ink tabular-nums">
                  {stats.longestStitch > 0 ? `${stats.longestStitch}L` : '—'}
                </span>
              </div>
            </div>

            {/* Seam Width Distribution */}
            <div className="mt-4">
              <div className="text-xs font-extrabold uppercase tracking-wider text-ink-muted mb-2">
                Seam Width Distribution
              </div>
              <div className="flex flex-col gap-2">
                {seamBars.map((bar) => {
                  const pct =
                    bar.count === 0
                      ? 4
                      : Math.max(8, Math.round((bar.count / maxBarCount) * 100));
                  return (
                    <div
                      key={bar.label}
                      className="flex items-center gap-2.5 text-xs"
                    >
                      <span className="w-16 font-bold text-ink shrink-0">
                        {bar.label}
                      </span>
                      <div className="flex-1 h-5 rounded-lg bg-surface-secondary border border-border overflow-hidden p-0.5">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${pct}%` }}
                          transition={{
                            type: 'spring',
                            stiffness: 240,
                            damping: 26,
                          }}
                          className={`h-full rounded-md ${bar.barClass}`}
                        />
                      </div>
                      <span className="w-8 text-right font-mono font-bold text-ink tabular-nums">
                        {bar.count}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
