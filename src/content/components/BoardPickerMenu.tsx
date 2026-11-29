import React, { useEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import { BoardSummary } from '../../types/clipper';
import { getBoardStyle } from '../../lib/board-icons';

interface BoardPickerMenuProps {
  boards: BoardSummary[];
  selectedBoardId: string | null;
  onSelectBoard: (boardId: string) => void;
  onClose: () => void;
  toggleRef?: React.RefObject<HTMLButtonElement | null>;
}

export default function BoardPickerMenu({
  boards,
  selectedBoardId,
  onSelectBoard,
  onClose,
  toggleRef,
}: BoardPickerMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      // Use composedPath() so Shadow DOM event retargeting does not treat clicks inside the menu as outside
      const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
      if (menuRef.current && (path.includes(menuRef.current) || menuRef.current.contains(e.target as Node))) {
        return;
      }
      if (toggleRef?.current && path.includes(toggleRef.current)) {
        return;
      }
      onClose();
    };

    document.addEventListener('mousedown', handleOutsideClick, true);
    return () => document.removeEventListener('mousedown', handleOutsideClick, true);
  }, [onClose, toggleRef]);

  return (
    <div
      ref={menuRef}
      className="melanote-animate-fade-in absolute right-0 rounded-[8px] border border-[#E2E4E8] bg-white z-50 overflow-hidden"
      style={{
        bottom: 'calc(100% + 8px)',
        width: '296px',
        boxShadow: '0 12px 32px rgba(0, 0, 0, 0.16), 0 2px 6px rgba(0, 0, 0, 0.08)',
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
      }}
    >
      {/* Downward triangle pointer aligned with chevron */}
      <div
        className="absolute h-[10px] w-[10px] rotate-45 border-b border-r border-[#E2E4E8] bg-white"
        style={{
          bottom: '-6px',
          right: '15px',
          zIndex: 51,
        }}
      />

      <div
        className="border-b border-[#EDF0F3] bg-[#F8FAFC] px-[12px] py-[8px]"
        style={{ height: '34px', display: 'flex', alignItems: 'center' }}
      >
        <span
          style={{
            fontSize: '11px',
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            color: '#64748B',
          }}
        >
          Choose Destination Board
        </span>
      </div>

      <div className="max-h-[260px] overflow-y-auto divide-y divide-[#F1F5F9] py-[4px]">
        {boards.length === 0 ? (
          <div className="p-[16px] text-center" style={{ fontSize: '12px', color: '#64748B' }}>
            No active boards found
          </div>
        ) : (
          boards.map((b) => {
            const style = getBoardStyle(b);
            const isSelected = b.id === selectedBoardId;

            return (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  onSelectBoard(b.id);
                  onClose();
                }}
                className={`w-full flex items-center gap-[10px] px-[12px] py-[8px] text-left transition-colors hover:bg-[#F8FAFC] ${
                  isSelected ? 'bg-orange-50/70 font-semibold' : ''
                }`}
                style={{
                  border: 'none',
                  background: isSelected ? 'rgba(254, 243, 199, 0.35)' : 'transparent',
                  cursor: 'pointer',
                  height: '42px',
                }}
              >
                {/* 28x28 Board Icon Badge */}
                <div
                  className="flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-[6px] text-[12px] font-bold shadow-xs"
                  style={{
                    backgroundColor: style.bgColor,
                    color: style.textColor,
                    border: `1px solid ${style.borderColor}`,
                    lineHeight: 1,
                  }}
                >
                  {style.monogram}
                </div>

                <span
                  className="flex-1 truncate"
                  style={{
                    fontSize: '13px',
                    fontWeight: isSelected ? 700 : 500,
                    color: '#0F172A',
                  }}
                >
                  {b.title}
                </span>

                {isSelected && (
                  <Check className="h-[16px] w-[16px] shrink-0 text-[#F05A28]" strokeWidth={2.5} />
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
