import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { CURVE_MAX_SCORE } from '../shared/apiTypes';
import type { GameMode } from '../engine/gameLogic';

interface ScoreDistributionChartProps {
  score: number;
  betterThanPct: number | null;
  totalPlayers: number;
  distributionCurve: number[];
  isLiveData: boolean;
  mode: GameMode;
  puzzleNumber: number;
}

const MEAN = 175;
const SD = 75;

const SVG_W = 360;
const PAD_X = 14;
const PLOT_W = SVG_W - PAD_X * 2;
const BASE_Y = 92;
const MAX_H = 74;

function scoreToX(s: number): number {
  const clamped = Math.max(0, Math.min(CURVE_MAX_SCORE, s));
  return PAD_X + (clamped / CURVE_MAX_SCORE) * PLOT_W;
}

function sampleCurvePoint(
  s: number,
  distributionCurve: readonly number[]
): number {
  if (distributionCurve.length >= 2) {
    const clamped = Math.max(0, Math.min(CURVE_MAX_SCORE, s));
    const exactIdx = (clamped / CURVE_MAX_SCORE) * (distributionCurve.length - 1);
    const lowIdx = Math.floor(exactIdx);
    const highIdx = Math.min(distributionCurve.length - 1, lowIdx + 1);
    const frac = exactIdx - lowIdx;
    const norm =
      distributionCurve[lowIdx] * (1 - frac) + distributionCurve[highIdx] * frac;
    return BASE_Y - norm * MAX_H;
  }

  // Fallback / single-player faint baseline guide curve
  const z = (s - MEAN) / SD;
  const pdf = Math.exp(-0.5 * z * z);
  return BASE_Y - pdf * MAX_H;
}

export const ScoreDistributionChart: React.FC<ScoreDistributionChartProps> = ({
  score,
  betterThanPct,
  totalPlayers,
  distributionCurve,
  isLiveData,
  mode,
  puzzleNumber,
}) => {
  const hasRealCurve = isLiveData && totalPlayers >= 2 && distributionCurve.length >= 2;
  const isFirstPlayer = isLiveData && totalPlayers <= 1;

  const { curvePath, areaPath, playerX, playerY } = useMemo(() => {
    const steps = 100;
    const pts: string[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const s = (i / steps) * CURVE_MAX_SCORE;
      const x = scoreToX(s).toFixed(2);
      const y = sampleCurvePoint(s, hasRealCurve ? distributionCurve : []).toFixed(2);
      pts.push(`${i === 0 ? 'M' : 'L'} ${x} ${y}`);
    }
    const line = pts.join(' ');
    const area = `${line} L ${scoreToX(CURVE_MAX_SCORE).toFixed(2)} ${BASE_Y} L ${scoreToX(0).toFixed(2)} ${BASE_Y} Z`;

    const py = isFirstPlayer
      ? BASE_Y - 18
      : sampleCurvePoint(score, hasRealCurve ? distributionCurve : []);

    return {
      curvePath: line,
      areaPath: area,
      playerX: scoreToX(score),
      playerY: py,
    };
  }, [distributionCurve, hasRealCurve, isFirstPlayer, score]);

  const ticks = [0, 100, 200, 300, 400, 500];

  return (
    <div className="w-full py-1 flex flex-col items-center">
      <svg
        viewBox={`0 0 ${SVG_W} 114`}
        className="w-full h-auto text-ink overflow-visible"
        role="img"
        aria-label={`Score distribution for ${score} points`}
      >
        {!isFirstPlayer && (
          <motion.path
            d={areaPath}
            fill="currentColor"
            fillOpacity={hasRealCurve ? 0.09 : 0.05}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.45 }}
          />
        )}

        {/* Baseline axis */}
        <line
          x1={PAD_X}
          y1={BASE_Y}
          x2={SVG_W - PAD_X}
          y2={BASE_Y}
          stroke="currentColor"
          strokeOpacity={0.22}
          strokeWidth={1.2}
        />

        {/* Distribution curve (dashed faint guide if only 1 player so far) */}
        <motion.path
          d={curvePath}
          fill="none"
          stroke="currentColor"
          strokeOpacity={isFirstPlayer ? 0.16 : hasRealCurve ? 0.6 : 0.35}
          strokeWidth={1.5}
          strokeDasharray={isFirstPlayer ? '3 4' : undefined}
          strokeLinecap="round"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5 }}
        />

        {/* Vertical drop line at player's score */}
        <motion.line
          x1={playerX}
          y1={playerY}
          x2={playerX}
          y2={BASE_Y}
          stroke="#D99B26"
          strokeWidth={1.8}
          initial={{ opacity: 0, y2: playerY }}
          animate={{ opacity: 1, y2: BASE_Y }}
          transition={{ duration: 0.4, delay: 0.15 }}
        />

        {/* Gold marker dot */}
        <motion.circle
          cx={playerX}
          cy={playerY}
          r={4}
          fill="#E5A52B"
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{
            type: 'spring',
            stiffness: 420,
            damping: 22,
            delay: 0.2,
          }}
        />

        {/* Axis ticks */}
        {ticks.map((tick) => {
          const tx = scoreToX(tick);
          if (Math.abs(tx - playerX) < 24) return null;
          return (
            <text
              key={tick}
              x={tx}
              y={BASE_Y + 14}
              textAnchor="middle"
              fill="currentColor"
              fillOpacity={0.48}
              className="font-mono text-[9px] tabular-nums"
            >
              {tick}
            </text>
          );
        })}

        {/* YOU label */}
        <text
          x={playerX}
          y={BASE_Y + 14}
          textAnchor="middle"
          fill="#D99B26"
          className="font-mono text-[9.5px] font-extrabold tracking-wider"
        >
          YOU
        </text>
      </svg>

      {isFirstPlayer ? (
        <p className="mt-1 text-xs text-ink-muted text-center">
          You&apos;re the <strong className="text-ink">1st player</strong>{' '}
          {mode === 'archive'
            ? `on this archive puzzle (#${puzzleNumber})`
            : 'on this puzzle today'}{' '}
          — share to compare.
        </p>
      ) : hasRealCurve && betterThanPct !== null ? (
        <p className="mt-1 text-xs text-ink-muted text-center">
          Better than{' '}
          <strong className="font-bold text-ink">{betterThanPct}%</strong> of
          other players (<strong className="font-bold text-ink">{totalPlayers}</strong>{' '}
          played)
          {mode === 'archive' ? ' on this archive puzzle' : ''}.
        </p>
      ) : (
        <p className="mt-1 text-xs text-ink-muted text-center">
          Estimated better than{' '}
          <strong className="font-bold text-ink">
            {betterThanPct ?? 50}%
          </strong>{' '}
          vs. par baseline (offline mode).
        </p>
      )}
    </div>
  );
};
