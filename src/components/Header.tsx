import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  BarChart2,
  CalendarDays,
  HelpCircle,
  Moon,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameMode } from '../engine/gameLogic';
import { ThemeMode } from '../lib/storage';
import { StitchLogo } from './StitchLogo';
import { soundEngine } from '../lib/soundEngine';

interface HeaderProps {
  activeView: 'home' | 'board' | 'results';
  mode: GameMode;
  puzzleNumber: number;
  theme: ThemeMode;
  muted: boolean;
  onToggleTheme: () => void;
  onToggleMute: () => void;
  onGoHome: () => void;
  onOpenArchive: () => void;
  onOpenStats: () => void;
  onOpenHelp: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeView,
  mode,
  puzzleNumber,
  theme,
  muted,
  onToggleTheme,
  onToggleMute,
  onGoHome,
  onOpenArchive,
  onOpenStats,
  onOpenHelp,
}) => {
  const ghostBtnClass =
    'theme-transition inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-secondary active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/30';

  const isOnHome = activeView === 'home';

  return (
    <header className="w-full flex items-center justify-between gap-2 py-3 border-b border-border/70">
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 overflow-hidden">
        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            onGoHome();
          }}
          className="flex items-center gap-2 shrink-0 text-left focus:outline-none group"
          title={isOnHome ? 'STITCH' : 'Back to Home'}
        >
          <StitchLogo className="w-7 h-7 shrink-0 group-active:scale-95 transition-transform" />
          <span className="font-extrabold tracking-tight text-base sm:text-lg text-ink leading-none">
            STITCH
          </span>
        </button>

        {isOnHome ? (
          <span className="font-mono text-xs font-semibold text-ink-muted tabular-nums shrink-0">
            #{puzzleNumber}
          </span>
        ) : (
          <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
            <span className="font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wide text-ink-muted truncate">
              {mode === 'daily'
                ? `#${puzzleNumber}`
                : mode === 'archive'
                  ? `Archive #${puzzleNumber}`
                  : 'Unlimited'}
            </span>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onGoHome();
              }}
              className="theme-transition inline-flex items-center gap-0.5 sm:gap-1 px-1.5 sm:px-2 py-0.5 rounded-full bg-surface-secondary border border-border text-[10px] sm:text-[11px] font-bold text-ink hover:bg-border/60 active:scale-95 shrink-0"
              title="Back to Home"
            >
              <ArrowLeft className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
              <span>Home</span>
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            onOpenArchive();
          }}
          aria-label="Puzzle archive"
          title="Puzzle Archive"
          className={ghostBtnClass}
        >
          <CalendarDays className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            const nextMuted = !muted;
            onToggleMute();
            if (!nextMuted) {
              soundEngine.setMuted(false);
              soundEngine.playUiClick();
            }
          }}
          aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
          title={muted ? 'Unmute sound' : 'Mute sound'}
          className={ghostBtnClass}
        >
          {muted ? (
            <VolumeX className="w-4 h-4" />
          ) : (
            <Volume2 className="w-4 h-4 text-ink" />
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            onToggleTheme();
          }}
          aria-label={
            theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
          }
          title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
          className={ghostBtnClass}
        >
          <AnimatePresence mode="wait" initial={false}>
            {theme === 'dark' ? (
              <motion.span
                key="sun"
                initial={{ rotate: -45, scale: 0.7, opacity: 0 }}
                animate={{ rotate: 0, scale: 1, opacity: 1 }}
                exit={{ rotate: 45, scale: 0.7, opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="flex items-center justify-center"
              >
                <Sun className="w-4 h-4 text-amber-400" />
              </motion.span>
            ) : (
              <motion.span
                key="moon"
                initial={{ rotate: 45, scale: 0.7, opacity: 0 }}
                animate={{ rotate: 0, scale: 1, opacity: 1 }}
                exit={{ rotate: -45, scale: 0.7, opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="flex items-center justify-center"
              >
                <Moon className="w-4 h-4" />
              </motion.span>
            )}
          </AnimatePresence>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            onOpenStats();
          }}
          aria-label="Statistics and streaks"
          title="Stats & Streaks"
          className={ghostBtnClass}
        >
          <BarChart2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            onOpenHelp();
          }}
          aria-label="How to play"
          title="How to Play"
          className={ghostBtnClass}
        >
          <HelpCircle className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
