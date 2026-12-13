import { SeamTier } from '../engine/gameLogic';

export interface TierStyle {
  label: string;
  tileBg: string;
  tileText: string;
  tileBorder: string;
  pillBg: string;
  pillText: string;
  pillBorder: string;
  dotBg: string;
  ribbonBg: string;
  ribbonText: string;
  sparkColor: string;
  shimmer?: boolean;
}

/**
 * Cohesive pastel-ceramic editorial tile palette.
 * High-contrast deep ink text on calm matte surfaces in Light mode,
 * and muted jewel-slate tints with luminous pastel text in Dark mode.
 */
export const TIER_STYLES: Record<SeamTier, TierStyle> = {
  sky: {
    label: '2-letter',
    tileBg: 'bg-[#E1EFF9] dark:bg-[#192C3D]',
    tileText: 'text-[#174E78] dark:text-[#8FD0FA]',
    tileBorder: 'border-[#C5DFF2] dark:border-[#25435E] tile-lip-sky',
    pillBg: 'bg-[#E1EFF9] dark:bg-[#192C3D]',
    pillText: 'text-[#1E5B8A] dark:text-[#8FD0FA]',
    pillBorder: 'border-[#C5DFF2] dark:border-[#25435E]',
    dotBg: 'bg-[#5FA4D6] dark:bg-[#60B4EC]',
    ribbonBg: 'bg-[#E1EFF9] dark:bg-[#192C3D]',
    ribbonText: 'text-[#174E78] dark:text-[#8FD0FA]',
    sparkColor: '#5FA4D6',
  },
  emerald: {
    label: '3-letter',
    tileBg: 'bg-[#DFF1E6] dark:bg-[#173026]',
    tileText: 'text-[#16593C] dark:text-[#7FDAB0]',
    tileBorder: 'border-[#BFE2CD] dark:border-[#244A3B] tile-lip-emerald',
    pillBg: 'bg-[#DFF1E6] dark:bg-[#173026]',
    pillText: 'text-[#1B6645] dark:text-[#7FDAB0]',
    pillBorder: 'border-[#BFE2CD] dark:border-[#244A3B]',
    dotBg: 'bg-[#48A67A] dark:bg-[#57C996]',
    ribbonBg: 'bg-[#DFF1E6] dark:bg-[#173026]',
    ribbonText: 'text-[#16593C] dark:text-[#7FDAB0]',
    sparkColor: '#48A67A',
  },
  violet: {
    label: '4-letter',
    tileBg: 'bg-[#EAE4F8] dark:bg-[#27203F]',
    tileText: 'text-[#4B328A] dark:text-[#C5B4FA]',
    tileBorder: 'border-[#D4C8F0] dark:border-[#3D3162] tile-lip-violet',
    pillBg: 'bg-[#EAE4F8] dark:bg-[#27203F]',
    pillText: 'text-[#543899] dark:text-[#C5B4FA]',
    pillBorder: 'border-[#D4C8F0] dark:border-[#3D3162]',
    dotBg: 'bg-[#866AD6] dark:bg-[#A187F5]',
    ribbonBg: 'bg-[#EAE4F8] dark:bg-[#27203F]',
    ribbonText: 'text-[#4B328A] dark:text-[#C5B4FA]',
    sparkColor: '#866AD6',
  },
  amber: {
    label: '5+ letter',
    tileBg: 'seam-amber-shimmer',
    tileText: 'text-[#7C4B12] dark:text-[#F6CC74]',
    tileBorder: 'border-[#EED59D] dark:border-[#56401B] tile-lip-amber',
    pillBg: 'bg-[#FAEBC6] dark:bg-[#352814]',
    pillText: 'text-[#875214] dark:text-[#F6CC74]',
    pillBorder: 'border-[#EED59D] dark:border-[#56401B]',
    dotBg: 'bg-[#D69B3A] dark:bg-[#E8B857]',
    ribbonBg: 'bg-[#FAEBC6] dark:bg-[#352814]',
    ribbonText: 'text-[#7C4B12] dark:text-[#F6CC74]',
    sparkColor: '#D69B3A',
    shimmer: true,
  },
};
