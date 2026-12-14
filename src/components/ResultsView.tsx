import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Clock,
  Copy,
  Infinity as InfinityIcon,
  RefreshCw,
} from 'lucide-react';
import {
  ChainState,
  GameMode,
  formatShareText,
  getRankTier,
} from '../engine/gameLogic';
import { getMillisecondsUntilNextUtcMidnight, getUtcDateString } from '../engine/dictionary';
import { DailyCompletionSummary } from '../services/leaderboardService';
import { PlayerStats, getEffectiveCurrentStreak } from '../lib/storage';
import { evaluateHeadToHead } from '../lib/challenge';
import { featureFlags } from '../config/featureFlags';
import { ShareCard } from './ShareCard';
import { ScoreDistributionChart } from './ScoreDistributionChart';
import { AdSlot } from './AdSlot';
import { soundEngine } from '../lib/soundEngine';

interface ResultsViewProps {
  chainState: ChainState;
  mode: GameMode;
  puzzleNumber: number;
  summary: DailyCompletionSummary | null;
  stats: PlayerStats;
  challengeBeatScore?: number | null;
  onBackToBoard: () => void;
  onBackToDaily: () => void;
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

export const ResultsView: React.FC<ResultsViewProps> = ({
  chainState,
  mode,
  puzzleNumber,
  summary,
  stats,
  challengeBeatScore = null,
  onBackToBoard,
  onBackToDaily,
  onOpenArchive,
  onPlayUnlimited,
}) => {
  const [copied, setCopied] = useState(false);
  const [countdown, setCountdown] = useState(() =>
    formatCountdown(getMillisecondsUntilNextUtcMidnight())
  );

  useEffect(() => {
    setCopied(false);
    setCountdown(formatCountdown(getMillisecondsUntilNextUtcMidnight()));
    const timer = window.setInterval(() => {
      setCountdown(formatCountdown(getMillisecondsUntilNextUtcMidnight()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [puzzleNumber, mode, chainState.starterWord]);

  const rank = getRankTier(chainState.totalScore);
  const percentile = summary?.percentile ?? null;
  const betterThanPct = summary?.betterThanPct ?? null;
  const totalPlayers = summary?.totalPlayers ?? 1;
  const isLiveData = summary?.isLiveData ?? false;
  const isUnlimited = mode === 'unlimited';
  const averageScore =
    stats.played > 0 ? Math.round(stats.totalScoreSum / stats.played) : 0;
  const effectiveStreak = getEffectiveCurrentStreak(stats, getUtcDateString());
  const headToHead =
    mode === 'daily' && typeof challengeBeatScore === 'number'
      ? evaluateHeadToHead(chainState.totalScore, challengeBeatScore)
      : null;

  const rarityLine = summary?.seamRarity
    ? summary.seamRarity.mode === 'crowd'
      ? `✨ Rarest seam: -${summary.seamRarity.seam} (used by ${summary.seamRarity.percentage}% of players)`
      : `✨ Sharpest seam: -${summary.seamRarity.seam} (only ${summary.seamRarity.wordCount} valid ${summary.seamRarity.wordCount === 1 ? 'continuation' : 'continuations'})`
    : null;

  const handleShare = async () => {
    soundEngine.playUiClick();
    const text = formatShareText({
      puzzleNumber,
      starterWord: chainState.starterWord,
      score: chainState.totalScore,
      rank,
      percentile:
        isUnlimited || (isLiveData && totalPlayers <= 1) ? null : percentile,
      stitches: chainState.stitches,
      loopClosed: Boolean(chainState.loopBonus?.closed),
      mode,
      siteUrl: featureFlags.siteUrl,
      rarityLine,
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
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      aria-label="Puzzle results"
      className="w-full flex flex-col gap-5 py-2"
    >
      {/* Top Sub-bar: Back to Board + Edition Label */}
      <div className="flex items-center justify-between gap-2 text-xs">
        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            onBackToBoard();
          }}
          className="inline-flex items-center gap-1.5 font-bold text-ink-muted hover:text-ink transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Board</span>
        </button>

        <span className="font-semibold text-ink-muted">
          {mode === 'daily'
            ? `Daily #${puzzleNumber}`
            : mode === 'archive'
              ? `Archive #${puzzleNumber}`
              : 'Unlimited'}{' '}
          · {chainState.starterWord}
        </span>
      </div>

      {/* Centered Hero Score + Bell Curve */}
      <div className="flex flex-col items-center text-center">
        <div className="flex items-baseline gap-1.5">
          <span className="font-mono text-6xl font-extrabold tracking-tight text-ink tabular-nums leading-none">
            {chainState.totalScore}
          </span>
          <span className="text-xs font-semibold text-ink-muted">pts</span>
        </div>

        <div className="mt-2.5 flex items-center justify-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-surface-secondary border border-border text-xs font-bold text-ink">
            <span>{rank.emoji}</span>
            <span>{rank.name}</span>
          </span>

          {isUnlimited ? (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#EAE4F8] dark:bg-[#27203F] border border-[#D4C8F2] dark:border-[#3A305D] text-[#4B328A] dark:text-[#C5B4FA] font-mono text-[11px] font-bold tabular-nums">
              Best Unlimited: {Math.max(stats.bestUnlimitedScore, chainState.totalScore)} pts
            </span>
          ) : summary === null ? (
            <span
              aria-label="Loading puzzle ranking"
              className="inline-flex items-center px-3 py-0.5 rounded-full bg-surface-secondary border border-border text-[11px] font-semibold text-ink-muted animate-pulse"
            >
              Loading standing…
            </span>
          ) : isLiveData && totalPlayers <= 1 ? (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#E1EFF9] dark:bg-[#192C3D] border border-[#C5DFF2] dark:border-[#25435E] text-[#174E78] dark:text-[#8FD0FA] font-mono text-[11px] font-bold">
              {mode === 'archive' ? `1st Solver on #${puzzleNumber}` : '1st Player Today'}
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

        {headToHead && (
          <div
            className={`mt-3 w-full max-w-[380px] rounded-xl border px-3 py-2 text-xs font-bold text-center ${
              headToHead.outcome === 'won'
                ? 'bg-[#DFF1E6] dark:bg-[#173026] border-[#BFE2CD] dark:border-[#244A3B] text-[#16593C] dark:text-[#7FDAB0]'
                : headToHead.outcome === 'tied'
                  ? 'bg-[#E1EFF9] dark:bg-[#192C3D] border-[#C5DFF2] dark:border-[#25435E] text-[#174E78] dark:text-[#8FD0FA]'
                  : 'bg-[#FBF0D9] dark:bg-[#312512] border-[#E8D09B] dark:border-[#4D3B1D] text-[#7D500E] dark:text-[#F4CB7C]'
            }`}
          >
            {headToHead.text}
          </div>
        )}

        {!isUnlimited && (
          <div className="mt-4 w-full">
            {summary === null ? (
              <div className="w-full max-w-[360px] mx-auto py-8 flex flex-col items-center justify-center gap-2 rounded-2xl border border-border/60 bg-surface-secondary/35 animate-pulse">
                <div className="h-3 w-36 rounded bg-surface-secondary" />
                <div className="h-2.5 w-48 rounded bg-surface-secondary" />
              </div>
            ) : (
              <ScoreDistributionChart
                score={chainState.totalScore}
                betterThanPct={betterThanPct}
                totalPlayers={totalPlayers}
                distributionCurve={summary.distributionCurve}
                isLiveData={isLiveData}
                mode={mode}
                puzzleNumber={puzzleNumber}
              />
            )}
          </div>
        )}
      </div>

      {/* Chain Summary & Highlight Seam */}
      <div className="pt-4 border-t border-border">
        <ShareCard
          chainState={chainState}
          highlightSeam={summary?.highlightSeam ?? null}
          seamRarity={summary?.seamRarity ?? null}
          loopsClosed={summary?.loopsClosed ?? 0}
        />
      </div>

      {/* Actions */}
      <div className="flex flex-col gap-2">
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

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onOpenArchive();
            }}
            className="h-10 rounded-xl bg-surface border border-border tile-lip hover:bg-surface-secondary text-xs font-bold text-ink inline-flex items-center justify-center gap-1.5 active:translate-y-[1px]"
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
            className="h-10 rounded-xl bg-surface border border-border tile-lip hover:bg-surface-secondary text-xs font-bold text-ink inline-flex items-center justify-center gap-1.5 active:translate-y-[1px]"
          >
            <InfinityIcon className="w-4 h-4" />
            <span>
              {mode === 'unlimited' ? 'Next Unlimited' : 'Play Unlimited'}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            onBackToDaily();
          }}
          className="mt-0.5 h-9 rounded-xl text-xs font-bold text-ink-muted hover:text-ink inline-flex items-center justify-center gap-1.5 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>
            {mode === 'daily' ? 'Back to Home' : "Return to Today's Daily"}
          </span>
        </button>
      </div>

      {/* Logbook Strip (STREAK | PLAYED | AVERAGE | BEST) */}
      <div className="pt-2 flex flex-col items-center gap-2">
        <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-ink-muted">
          Logbook
        </span>
        <div className="w-full rounded-2xl border border-border bg-surface-secondary/45 grid grid-cols-4 divide-x divide-border overflow-hidden">
          {[
            { label: 'Streak', value: effectiveStreak },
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

      <AdSlot placement="results" />

      {/* Next Daily Countdown */}
      <div className="pt-3 border-t border-border flex items-center justify-between text-xs text-ink-muted">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <Clock className="w-3.5 h-3.5" />
          <span>Next Daily Stitch</span>
        </span>
        <span className="font-mono font-bold text-ink tabular-nums">
          {countdown}
        </span>
      </div>
    </motion.section>
  );
};
