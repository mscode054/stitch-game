import React from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import {
  ChainState,
  HighlightSeamInfo,
  getChainWords,
} from '../engine/gameLogic';
import { SeamRarityInfo } from '../services/leaderboardService';
import { TIER_STYLES } from '../lib/themeTokens';

interface ShareCardProps {
  chainState: ChainState;
  highlightSeam: HighlightSeamInfo | null;
  seamRarity?: SeamRarityInfo | null;
  loopsClosed?: number;
}

export const ShareCard: React.FC<ShareCardProps> = ({
  chainState,
  highlightSeam,
  seamRarity = null,
  loopsClosed = 0,
}) => {
  const words = getChainWords(chainState);

  return (
    <div className="w-full flex flex-col gap-2.5">
      {/* Compact visual summary of completed 6-word chain */}
      <div className="rounded-2xl bg-surface-secondary/80 border border-border p-3 flex flex-col gap-1.5">
        {words.map((word, idx) => {
          const stitch = idx > 0 ? chainState.stitches[idx - 1] : null;
          const tierStyle = stitch ? TIER_STYLES[stitch.tier] : null;

          return (
            <div
              key={`${word}-${idx}`}
              className="flex items-center justify-between gap-2 text-xs"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-mono text-[10px] font-bold text-ink-muted w-4 shrink-0">
                  {idx === 0 ? 'W0' : `#${idx}`}
                </span>
                <span className="font-mono font-extrabold tracking-wide text-ink truncate">
                  {stitch ? (
                    <>
                      <span
                        className={`px-1 py-0.2 rounded ${tierStyle?.ribbonBg ?? ''} ${tierStyle?.ribbonText ?? ''}`}
                      >
                        {word.slice(0, stitch.width)}
                      </span>
                      <span>{word.slice(stitch.width)}</span>
                    </>
                  ) : (
                    word
                  )}
                </span>
              </div>

              {stitch ? (
                <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums">
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${tierStyle?.pillBg ?? ''} ${tierStyle?.pillText ?? ''} ${tierStyle?.pillBorder ?? ''}`}
                  >
                    {stitch.width}L
                  </span>
                  <span className="font-bold text-ink w-10 text-right">
                    +{stitch.points}
                  </span>
                </div>
              ) : (
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  Starter
                </span>
              )}
            </div>
          );
        })}

        {chainState.loopBonus?.closed && (
          <div className="mt-1 pt-1.5 border-t border-border flex items-center justify-between text-xs font-bold">
            <span className="inline-flex items-center gap-1 text-pink-600 dark:text-pink-400">
              <RefreshCw className="w-3 h-3" />
              <span>Loop Closed (-{chainState.loopBonus.seam})</span>
            </span>
            <span className="font-mono font-extrabold text-pink-600 dark:text-pink-400 tabular-nums">
              +{chainState.loopBonus.points}
            </span>
          </div>
        )}
      </div>

      {/* Highlight Seam Callout */}
      {highlightSeam && (
        <div className="rounded-xl bg-amber-500/10 dark:bg-amber-400/15 border border-amber-500/30 px-3 py-2 flex items-start gap-2 text-xs">
          <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
          <div className="min-w-0 flex flex-col gap-0.5">
            <div>
              <span className="font-bold text-amber-800 dark:text-amber-200">
                Highlight Seam:{' '}
              </span>
              <span className="font-mono font-bold text-ink">
                {highlightSeam.fromWord} → {highlightSeam.toWord} (-
                {highlightSeam.seam})
              </span>
            </div>
            {seamRarity && (
              <div className="text-[11px] text-ink-muted leading-snug">
                {seamRarity.mode === 'crowd' ? (
                  <>
                    Rarest seam:{' '}
                    <span className="font-mono font-bold text-ink">
                      -{seamRarity.seam}
                    </span>{' '}
                    (used by {seamRarity.percentage}% of players)
                    {chainState.loopBonus?.closed && loopsClosed > 0 && (
                      <span>
                        {' '}
                        · {loopsClosed}{' '}
                        {loopsClosed === 1 ? 'player' : 'players'} closed the
                        loop
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    Sharpest seam:{' '}
                    <span className="font-mono font-bold text-ink">
                      -{seamRarity.seam}
                    </span>{' '}
                    (only {seamRarity.wordCount} valid{' '}
                    {seamRarity.wordCount === 1
                      ? 'continuation'
                      : 'continuations'}{' '}
                    in English)
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
