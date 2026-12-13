import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Flame, RefreshCw, Undo2, X } from 'lucide-react';
import { soundEngine } from '../lib/soundEngine';

interface HowToPlayModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const MiniTile: React.FC<{
  char: string;
  variant?: 'default' | 'emerald' | 'loop';
}> = ({ char, variant = 'default' }) => {
  const cls =
    variant === 'emerald'
      ? 'bg-[#DFF1E6] dark:bg-[#173026] text-[#16593C] dark:text-[#7FDAB0] border-[#BFE2CD] dark:border-[#244A3B] tile-lip-emerald'
      : variant === 'loop'
        ? 'loop-ceramic-tile'
        : 'bg-surface text-ink border-border tile-lip';

  return (
    <span
      className={`inline-flex items-center justify-center w-7 h-8 rounded-lg border font-bold text-xs ${cls}`}
    >
      {char}
    </span>
  );
};

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({
  isOpen,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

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
            aria-labelledby="help-modal-title"
            className="theme-transition w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-3xl bg-surface border border-border p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2
                id="help-modal-title"
                className="text-lg font-extrabold text-ink"
              >
                How to Play STITCH
              </h2>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onClose();
                }}
                aria-label="Close how to play"
                className="w-8 h-8 rounded-xl bg-surface-secondary border border-border flex items-center justify-center text-ink-muted hover:text-ink"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="mt-1.5 text-xs font-semibold text-ink-muted">
              Chain <strong>5 words</strong> from today&apos;s starter word. No
              timer—your score and points are revealed after each word you
              submit.
            </p>

            <div className="mt-4 flex flex-col gap-3">
              {/* Step 1 */}
              <div className="rounded-2xl bg-surface-secondary/75 border border-border p-3.5">
                <div className="text-xs font-extrabold text-ink">
                  1. Overlap 2+ letters
                </div>
                <p className="text-xs text-ink-muted mt-0.5">
                  Start each word with the last 2 or more letters of the
                  previous word (keeping at least 1 extra letter on each side).
                  As you type, matching letters light up to show the overlap
                  width—without spoiling your points until you submit.
                </p>
                <div className="mt-2.5 flex flex-col items-center gap-1">
                  <div className="flex gap-1">
                    <MiniTile char="P" />
                    <MiniTile char="I" />
                    <MiniTile char="L" />
                    <MiniTile char="L" variant="emerald" />
                    <MiniTile char="O" variant="emerald" />
                    <MiniTile char="W" variant="emerald" />
                  </div>
                  <div className="text-[10px] font-mono font-bold text-[#16593C] dark:text-[#7FDAB0]">
                    3-letter overlap (-LOW)
                  </div>
                  <div className="flex gap-1">
                    <MiniTile char="L" variant="emerald" />
                    <MiniTile char="O" variant="emerald" />
                    <MiniTile char="W" variant="emerald" />
                    <MiniTile char="L" />
                    <MiniTile char="A" />
                    <MiniTile char="N" />
                    <MiniTile char="D" />
                  </div>
                </div>
              </div>

              {/* Step 2 */}
              <div className="rounded-2xl bg-surface-secondary/75 border border-border p-3.5">
                <div className="text-xs font-extrabold text-ink">
                  2. Go wider, build combos &amp; climb ranks
                </div>
                <p className="text-xs text-ink-muted mt-0.5">
                  You can&apos;t reuse the exact same overlap letters or any word
                  twice. On Words 1–4, dead-end words with too few continuations
                  are blocked. Longer overlaps earn more points on submit and
                  raise your rank from <strong>Thread</strong> →{' '}
                  <strong>Knot</strong> → <strong>Braid</strong> →{' '}
                  <strong>Tapestry</strong> → <strong>Master Tailor</strong>.
                </p>
                <div className="mt-2.5 grid grid-cols-4 gap-1.5 font-mono text-[11px] font-bold text-center tabular-nums">
                  <div className="rounded-lg py-1.5 bg-[#E1EFF9] dark:bg-[#192C3D] text-[#174E78] dark:text-[#8FD0FA] border border-[#C5DFF2] dark:border-[#25435E]">
                    2L = 10
                  </div>
                  <div className="rounded-lg py-1.5 bg-[#DFF1E6] dark:bg-[#173026] text-[#16593C] dark:text-[#7FDAB0] border border-[#BFE2CD] dark:border-[#244A3B]">
                    3L = 35
                  </div>
                  <div className="rounded-lg py-1.5 bg-[#EAE4F8] dark:bg-[#27203F] text-[#4B328A] dark:text-[#C5B4FA] border border-[#D4C8F0] dark:border-[#3D3162]">
                    4L = 80
                  </div>
                  <div className="rounded-lg py-1.5 bg-[#FAEBC6] dark:bg-[#352814] text-[#7C4B12] dark:text-[#F6CC74] border border-[#EED59D] dark:border-[#56401B]">
                    5L = 140
                  </div>
                </div>
                <div className="mt-2.5 flex flex-col gap-1.5 text-[11px] text-ink-muted">
                  <div className="inline-flex items-start gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-ink">Combo Multiplier (🔥 1.2x next):</strong>{' '}
                      Submitting a 3+ letter overlap adds <strong>+0.2x</strong>{' '}
                      to your next word (up to 1.8x). A 2-letter word resets it
                      to 1.0x.
                    </span>
                  </div>
                  <div className="inline-flex items-start gap-1.5">
                    <Undo2 className="w-3.5 h-3.5 text-ink shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-ink">Undo:</strong> Your{' '}
                      <strong>1st Undo is free</strong>; extra Undos cost{' '}
                      <strong>-15 pts</strong> (minimum 0) before your 5th word
                      is submitted.
                    </span>
                  </div>
                </div>
              </div>

              {/* Step 3 */}
              <div className="rounded-2xl bg-surface-secondary/75 border border-border p-3.5">
                <div className="text-xs font-extrabold text-ink inline-flex items-center gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5 text-[#88234C] dark:text-[#F4B2CB]" />
                  <span>3. Optional Loop Bonus (+100+ pts)</span>
                </div>
                <p className="text-xs text-ink-muted mt-0.5">
                  If your <strong>5th word</strong> ends with the opening 2+
                  letters of the starter word, you close the loop for a bonus
                  when submitted!
                </p>
                <div className="mt-2 flex items-center justify-center gap-2 text-xs font-mono font-bold">
                  <span className="px-2 py-1 rounded-lg loop-ceramic-pill">
                    …PI
                  </span>
                  <span className="text-ink-muted">→ loops into →</span>
                  <span className="px-2 py-1 rounded-lg loop-ceramic-pill">
                    PILLOW
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onClose();
              }}
              className="mt-4 w-full h-11 rounded-2xl bg-ink text-surface border border-ink font-bold text-sm hover:opacity-90 active:translate-y-[1px]"
            >
              Let&apos;s Stitch!
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
