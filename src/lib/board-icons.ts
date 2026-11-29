import { BoardSummary } from '../types/clipper';

export interface BoardStyle {
  bgColor: string;
  textColor: string;
  borderColor: string;
  monogram: string;
}

const COLOR_MAP: Record<string, { bg: string; text: string; border: string }> = {
  charcoal: { bg: '#2D3748', text: '#FFFFFF', border: '#1A202C' },
  slate: { bg: '#475569', text: '#FFFFFF', border: '#334155' },
  blue: { bg: '#2563EB', text: '#FFFFFF', border: '#1D4ED8' },
  green: { bg: '#059669', text: '#FFFFFF', border: '#047857' },
  yellow: { bg: '#D97706', text: '#FFFFFF', border: '#B45309' },
  orange: { bg: '#F05A28', text: '#FFFFFF', border: '#C2410C' },
  red: { bg: '#DC2626', text: '#FFFFFF', border: '#B91C1C' },
  purple: { bg: '#7C3AED', text: '#FFFFFF', border: '#6D28D9' },
  pink: { bg: '#DB2777', text: '#FFFFFF', border: '#BE185D' },
  teal: { bg: '#0D9488', text: '#FFFFFF', border: '#0F766E' },
};

export function getBoardStyle(board: BoardSummary): BoardStyle {
  const colorKey = (board.color || 'charcoal').toLowerCase();
  const palette = COLOR_MAP[colorKey] || COLOR_MAP.charcoal;

  let monogram = 'B';
  if (board.is_home) {
    monogram = 'H';
  } else if (board.title && board.title.trim().length > 0) {
    monogram = board.title.trim().charAt(0).toUpperCase();
  }

  return {
    bgColor: palette.bg,
    textColor: palette.text,
    borderColor: palette.border,
    monogram,
  };
}
