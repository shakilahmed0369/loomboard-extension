import React from 'react';
import {
  Bookmark,
  FileText,
  Folder,
  Home,
  Image as ImageIcon,
  LayoutGrid,
  Palette,
  Sparkles,
} from 'lucide-react';
import { BoardSummary } from '../types/clipper';
import { getBoardStyle } from '../lib/board-icons';

interface BoardIconProps {
  board: BoardSummary;
  boxSize?: number;
  iconSize?: number;
  borderRadius?: number;
}

const ICON_MAP: Record<string, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  home: Home,
  folder: Folder,
  grid: LayoutGrid,
  board: LayoutGrid,
  sparkles: Sparkles,
  palette: Palette,
  bookmark: Bookmark,
  document: FileText,
  image: ImageIcon,
};

export default function BoardIcon({
  board,
  boxSize = 28,
  iconSize = 14,
  borderRadius = 6,
}: BoardIconProps) {
  const style = getBoardStyle(board);
  const iconKey = (board.icon || '').toLowerCase();
  const IconComponent = board.is_home ? Home : ICON_MAP[iconKey] || LayoutGrid;

  return (
    <div
      className="flex shrink-0 items-center justify-center shadow-xs"
      style={{
        width: `${boxSize}px`,
        height: `${boxSize}px`,
        borderRadius: `${borderRadius}px`,
        backgroundColor: style.bgColor,
        color: style.textColor,
        border: `1px solid ${style.borderColor}`,
      }}
    >
      <IconComponent style={{ width: `${iconSize}px`, height: `${iconSize}px` }} />
    </div>
  );
}
