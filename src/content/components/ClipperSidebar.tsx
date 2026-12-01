import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ChevronDown, RefreshCw, X, AlertCircle } from 'lucide-react';
import { BoardSummary, QueuedClipItem } from '../../types/clipper';
import BoardPickerMenu from './BoardPickerMenu';
import BrandLogo from '../../components/BrandLogo';

interface ClipperSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  queue: QueuedClipItem[];
  onRemoveItem: (id: string) => void;
  boards: BoardSummary[];
  selectedBoardId: string | null;
  onSelectBoard: (boardId: string) => void;
  onSave: (boardId: string) => Promise<void>;
  saving: boolean;
  error: string | null;
  toastMessage: string | null;
}

export default function ClipperSidebar({
  isOpen,
  onClose,
  queue,
  onRemoveItem,
  boards,
  selectedBoardId,
  onSelectBoard,
  onSave,
  saving,
  error,
  toastMessage,
}: ClipperSidebarProps) {
  const [showBoardPicker, setShowBoardPicker] = useState(false);
  const chevronButtonRef = useRef<HTMLButtonElement>(null);

  // Close on Escape shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const selectedBoard = boards.find((b) => b.id === selectedBoardId) || boards[0] || null;
  const boardTitle = selectedBoard ? selectedBoard.title : 'Home';

  const handleSaveClick = async () => {
    const targetId = selectedBoardId || selectedBoard?.id;
    if (saving || !targetId) return;
    await onSave(targetId);
  };

  return (
    <>
      {/* Toast Notification Pill */}
      {toastMessage && (
        <div
          className="melanote-animate-toast flex items-center gap-[8px] rounded-full bg-[#0F172A] px-[16px] py-[10px] text-[13px] font-semibold text-white shadow-2xl"
          style={{
            position: 'fixed',
            bottom: '24px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 2147483647,
            pointerEvents: 'auto',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.28)',
            lineHeight: 1.2,
          }}
        >
          <CheckCircle2 className="h-[18px] w-[18px] text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Right Sidebar Drawer */}
      {isOpen && (
        <div
          style={{
            position: 'fixed',
            top: '12px',
            right: '12px',
            bottom: '12px',
            width: '320px',
            zIndex: 2147483647,
            pointerEvents: 'auto',
            boxShadow: '0 12px 36px rgba(0, 0, 0, 0.16), 0 2px 8px rgba(0, 0, 0, 0.08)',
            borderRadius: '8px',
            fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
          }}
          className="melanote-animate-slide-in flex flex-col border border-[#E2E4E8] bg-white text-[#0F172A] select-none overflow-hidden"
        >
          {/* Header */}
          <div
            className="flex items-center justify-between border-b border-[#EDF0F3] px-[14px] bg-[#FFFFFF] shrink-0"
            style={{ height: '48px' }}
          >
            <div className="flex items-center gap-[8px]">
              <BrandLogo size={24} className="shadow-xs" />
              <span style={{ fontSize: '13px', fontWeight: 700, color: '#0F172A', letterSpacing: '-0.01em' }}>
                Loom Board Extension
              </span>
              {queue.length > 0 && (
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    backgroundColor: '#F1F5F9',
                    color: '#0F172A',
                    border: '1px solid #CBD5E1',
                    padding: '2px 8px',
                    borderRadius: '9999px',
                    lineHeight: 1.2,
                  }}
                >
                  {queue.length}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex h-[28px] w-[28px] items-center justify-center rounded-[6px] text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors"
              style={{ border: 'none', background: 'transparent', cursor: 'pointer' }}
              title="Close sidebar (Escape)"
            >
              <X className="h-[16px] w-[16px]" />
            </button>
          </div>

          {/* Error Banner */}
          {error && (
            <div className="m-[12px] flex items-start gap-[8px] rounded-[6px] border border-red-200 bg-red-50 p-[10px] text-[12px] text-red-700">
              <AlertCircle className="h-[16px] w-[16px] shrink-0 text-red-500 mt-[1px]" />
              <div className="flex-1">
                <p className="font-bold" style={{ fontSize: '12px' }}>Save failed</p>
                <p className="mt-[2px]" style={{ fontSize: '11px', lineHeight: 1.4 }}>{error}</p>
              </div>
            </div>
          )}

          {/* Scrollable Image Queue Area */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#EDF0F3] bg-white">
            {queue.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center p-[24px] text-center">
                <p style={{ fontSize: '13px', fontWeight: 600, color: '#0F172A' }}>No images queued yet</p>
                <p style={{ fontSize: '12px', color: '#64748B', marginTop: '4px', lineHeight: 1.4 }}>
                  Hover over any image on this webpage and click Save.
                </p>
              </div>
            ) : (
              queue.map((item) => (
                <div key={item.id} className="relative p-[14px] bg-white hover:bg-[#FAFAFA] transition-colors">
                  {/* Remove button */}
                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.id)}
                    className="absolute top-[20px] right-[20px] z-10 flex h-[24px] w-[24px] items-center justify-center rounded-full bg-[#0F172A]/75 text-white shadow-sm hover:bg-[#0F172A] hover:scale-105 active:scale-95 transition-all"
                    style={{ border: 'none', cursor: 'pointer' }}
                    title="Remove from queue"
                  >
                    <X className="h-[14px] w-[14px]" />
                  </button>

                  {/* Thumbnail */}
                  <div
                    className="relative overflow-hidden rounded-[6px] border border-[#E2E4E8] bg-[#F8FAFC] flex items-center justify-center"
                    style={{ minHeight: '80px', maxHeight: '220px' }}
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.alt || 'Clipped web image'}
                      className="w-full max-h-[220px] object-contain block"
                    />
                    {item.uploadStatus === 'uploading' && (
                      <div
                        className="absolute bottom-[8px] left-[8px] flex items-center gap-[5px] rounded-full bg-[#0F172A]/80 px-[9px] py-[4px] text-white backdrop-blur-xs"
                        style={{ fontSize: '11px', fontWeight: 500, lineHeight: 1 }}
                      >
                        <RefreshCw className="h-[11px] w-[11px] animate-spin" />
                        <span>Uploading...</span>
                      </div>
                    )}
                  </div>

                  {/* Attribution & sync status bar below image */}
                  {(item.sourceDomain || item.uploadStatus === 'uploading' || item.uploadStatus === 'uploaded') && (
                    <div
                      className="mt-[8px] flex items-center justify-between gap-[8px]"
                      style={{ fontSize: '12px', lineHeight: 1.4, color: '#334155', fontWeight: 500 }}
                    >
                      <div className="flex items-center gap-[4px] min-w-0 truncate">
                        {item.sourceDomain && (
                          <>
                            <span>From</span>
                            <a
                              href={item.pageUrl || '#'}
                              target="_blank"
                              rel="noreferrer"
                              className="hover:underline truncate"
                              style={{
                                color: '#F05A28',
                                fontWeight: 600,
                                textDecoration: 'underline',
                                textUnderlineOffset: '2px',
                              }}
                            >
                              {item.sourceDomain}
                            </a>
                          </>
                        )}
                      </div>

                      {item.uploadStatus === 'uploading' && (
                        <span
                          className="inline-flex items-center gap-[4px] shrink-0"
                          style={{ fontSize: '11px', color: '#64748B', fontWeight: 500 }}
                        >
                          <RefreshCw className="h-[11px] w-[11px] animate-spin" />
                          <span>Uploading...</span>
                        </span>
                      )}
                      {item.uploadStatus === 'uploaded' && (
                        <span
                          className="inline-flex items-center gap-[4px] shrink-0"
                          style={{ fontSize: '11px', color: '#059669', fontWeight: 600 }}
                        >
                          <CheckCircle2 className="h-[11px] w-[11px]" />
                          <span>In Unsorted</span>
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Sticky Bottom Action Bar with Split Button */}
          {queue.length > 0 && (
            <div
              className="relative border-t border-[#EDF0F3] bg-[#FFFFFF] p-[12px] shrink-0"
              style={{ zIndex: 30 }}
            >
              {/* Upward Board Selector Popover */}
              {showBoardPicker && (
                <BoardPickerMenu
                  boards={boards}
                  selectedBoardId={selectedBoardId || selectedBoard?.id || null}
                  onSelectBoard={onSelectBoard}
                  onClose={() => setShowBoardPicker(false)}
                  toggleRef={chevronButtonRef}
                />
              )}

              {/* Two-part Split Primary Button */}
              <div
                className="flex h-[40px] w-full rounded-[6px] overflow-hidden bg-[#F05A28] hover:bg-[#E04D1B] text-white transition-colors"
                style={{ boxShadow: '0 1px 3px rgba(0, 0, 0, 0.12), 0 1px 2px rgba(0, 0, 0, 0.08)' }}
              >
                {/* Left Main Action */}
                <button
                  type="button"
                  onClick={handleSaveClick}
                  disabled={saving}
                  className="flex-1 flex items-center justify-center gap-[8px] px-[14px] text-white focus:outline-none disabled:opacity-75 transition-opacity"
                  style={{
                    border: 'none',
                    background: 'transparent',
                    fontSize: '13px',
                    fontWeight: 700,
                    cursor: saving ? 'not-allowed' : 'pointer',
                    lineHeight: 1,
                    letterSpacing: '-0.01em',
                  }}
                >
                  {saving ? (
                    <>
                      <RefreshCw className="h-[14px] w-[14px] animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span className="truncate">Save to {boardTitle}</span>
                  )}
                </button>

                {/* Right Dropdown Chevron */}
                <button
                  ref={chevronButtonRef}
                  type="button"
                  onClick={() => setShowBoardPicker((prev) => !prev)}
                  disabled={saving}
                  className="w-[40px] flex items-center justify-center border-l border-white/25 hover:bg-black/10 focus:outline-none transition-colors"
                  style={{
                    background: 'transparent',
                    cursor: saving ? 'not-allowed' : 'pointer',
                  }}
                  title="Choose destination board"
                >
                  <ChevronDown
                    className={`h-[16px] w-[16px] transition-transform duration-150 ${showBoardPicker ? 'rotate-180' : ''}`}
                  />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
