import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Calendar, CheckCircle2, Clock, Play, X } from 'lucide-react';
import { getPuzzleInfoByNumber } from '../engine/dictionary';
import { PersistedArchiveRun } from '../lib/storage';
import { soundEngine } from '../lib/soundEngine';

interface ArchiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  todayPuzzleNumber: number;
  archiveRuns: Record<number, PersistedArchiveRun>;
  activeArchivePuzzleNumber: number | null;
  onSelectPuzzle: (puzzleNumber: number) => void;
}

type ArchiveFilter = 'all' | 'unplayed' | 'completed';

function formatUtcDateLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export const ArchiveModal: React.FC<ArchiveModalProps> = ({
  isOpen,
  onClose,
  todayPuzzleNumber,
  archiveRuns,
  activeArchivePuzzleNumber,
  onSelectPuzzle,
}) => {
  const [filter, setFilter] = useState<ArchiveFilter>('all');

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const entries = useMemo(() => {
    const items: Array<{
      puzzleNumber: number;
      dateKey: string;
      starterWord: string;
      run: PersistedArchiveRun | null;
    }> = [];

    for (let num = todayPuzzleNumber - 1; num >= 1; num -= 1) {
      const info = getPuzzleInfoByNumber(num);
      const run = archiveRuns[num] ?? null;
      if (filter === 'completed' && !run?.state.isComplete) continue;
      if (filter === 'unplayed' && run?.state.isComplete) continue;
      items.push({
        puzzleNumber: info.puzzleNumber,
        dateKey: info.dateKey,
        starterWord: info.starterWord,
        run,
      });
    }
    return items;
  }, [archiveRuns, filter, todayPuzzleNumber]);

  const completedCount = useMemo(
    () =>
      Object.values(archiveRuns).filter(
        (r) =>
          r.puzzleNumber >= 1 &&
          r.puzzleNumber < todayPuzzleNumber &&
          r.state.isComplete
      ).length,
    [archiveRuns, todayPuzzleNumber]
  );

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
            aria-labelledby="archive-modal-title"
            className="theme-transition w-full max-w-md max-h-[85dvh] flex flex-col rounded-3xl bg-surface border border-border p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between shrink-0">
              <div>
                <h2
                  id="archive-modal-title"
                  className="text-lg font-extrabold text-ink flex items-center gap-2"
                >
                  <Calendar className="w-4 h-4 text-ink-muted" />
                  <span>Puzzle Archive</span>
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  {completedCount} of {Math.max(0, todayPuzzleNumber - 1)} past
                  puzzles completed
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onClose();
                }}
                aria-label="Close archive"
                className="w-8 h-8 rounded-xl bg-surface-secondary border border-border flex items-center justify-center text-ink-muted hover:text-ink"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Filter Pills */}
            <div className="mt-3.5 flex items-center gap-1.5 shrink-0">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'unplayed', label: 'Unplayed' },
                  { id: 'completed', label: 'Completed' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setFilter(tab.id);
                  }}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${
                    filter === tab.id
                      ? 'bg-ink text-surface'
                      : 'bg-surface-secondary text-ink-muted hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Scrollable Past Puzzles List */}
            <div className="mt-3 flex-1 overflow-y-auto pr-1 flex flex-col gap-2">
              {entries.length === 0 ? (
                <div className="py-10 text-center text-xs font-semibold text-ink-muted">
                  No past puzzles match this filter yet.
                </div>
              ) : (
                entries.map((entry) => {
                  const isComplete = Boolean(entry.run?.state.isComplete);
                  const isInProgress =
                    Boolean(entry.run) &&
                    !isComplete &&
                    (entry.run?.state.stitches.length ?? 0) > 0;
                  const isActive =
                    activeArchivePuzzleNumber === entry.puzzleNumber;

                  return (
                    <button
                      key={entry.puzzleNumber}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onSelectPuzzle(entry.puzzleNumber);
                      }}
                      className={`theme-transition w-full rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-surface-secondary/80 ${
                        isActive
                          ? 'bg-surface-secondary border-ink/40'
                          : 'bg-surface border-border'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-extrabold text-ink tabular-nums">
                            #{entry.puzzleNumber}
                          </span>
                          <span className="text-xs font-semibold text-ink-muted">
                            {formatUtcDateLabel(entry.dateKey)}
                          </span>
                        </div>
                        {(isComplete || isInProgress) && (
                          <div className="font-mono text-[11px] font-bold text-ink-muted mt-0.5">
                            {entry.starterWord}
                          </div>
                        )}
                      </div>

                      <div className="shrink-0">
                        {isComplete ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#DFF1E6] dark:bg-[#173026] text-[#16593C] dark:text-[#7FDAB0] font-mono text-xs font-bold tabular-nums">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{entry.run?.state.totalScore} pts</span>
                          </span>
                        ) : isInProgress ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E1EFF9] dark:bg-[#192C3D] text-[#174E78] dark:text-[#8FD0FA] text-xs font-bold">
                            <Clock className="w-3 h-3" />
                            <span>
                              {entry.run?.state.stitches.length}/5
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-secondary text-ink text-xs font-bold">
                            <Play className="w-3 h-3" />
                            <span>Play</span>
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
