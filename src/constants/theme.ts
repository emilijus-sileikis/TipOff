import { CompetitionId } from '../types';

export const COLORS = {
  // Core surfaces — deep arena slate dark mode
  bg: '#090C11',
  surface: '#111620',
  surfaceElevated: '#171E2C',
  surfaceHighlight: '#1D2738',
  border: '#232D3F',
  borderSubtle: '#1A2230',

  // Typography
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',

  // Brand accents — hardwood basketball orange & court amber
  accent: '#F97316',
  accentSoft: 'rgba(249, 115, 22, 0.16)',
  accentBorder: 'rgba(249, 115, 22, 0.42)',
  liveGreen: '#22C55E',
  liveGreenSoft: 'rgba(34, 197, 94, 0.15)',
  warning: '#F59E0B',
  warningSoft: 'rgba(245, 158, 11, 0.16)',
  danger: '#EF4444',
  dangerSoft: 'rgba(239, 68, 68, 0.15)',
} as const;

export const COMPETITION_META: Record<
  CompetitionId,
  {
    label: string;
    shortLabel: string;
    bg: string;
    border: string;
    text: string;
  }
> = {
  LKL: {
    label: 'Betsafe-LKL',
    shortLabel: 'LKL',
    bg: 'rgba(34, 197, 94, 0.16)',
    border: 'rgba(34, 197, 94, 0.45)',
    text: '#4ADE80',
  },
  EUROLEAGUE: {
    label: 'EuroLeague',
    shortLabel: 'EuroLeague',
    bg: 'rgba(249, 115, 22, 0.18)',
    border: 'rgba(249, 115, 22, 0.5)',
    text: '#FB923C',
  },
  EUROCUP: {
    label: 'BKT EuroCup',
    shortLabel: 'EuroCup',
    bg: 'rgba(14, 165, 233, 0.18)',
    border: 'rgba(14, 165, 233, 0.48)',
    text: '#38BDF8',
  },
  BCL: {
    label: 'Basketball Champions League',
    shortLabel: 'BCL',
    bg: 'rgba(168, 85, 247, 0.18)',
    border: 'rgba(168, 85, 247, 0.48)',
    text: '#C084FC',
  },
  FIBA: {
    label: 'FIBA National Teams',
    shortLabel: 'FIBA',
    bg: 'rgba(234, 179, 8, 0.18)',
    border: 'rgba(234, 179, 8, 0.5)',
    text: '#FACC15',
  },
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;
