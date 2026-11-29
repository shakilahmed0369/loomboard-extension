import React, { useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { BoardSummary, QueuedClipItem } from '../types/clipper';
import { DetectedImage, findImageAtPoint, isMelanoteSite } from './image-detector';
import HoverSaveButton from './components/HoverSaveButton';
import ClipperSidebar from './components/ClipperSidebar';
// @ts-ignore - Vite inline CSS import
import contentStyles from './styles.css?inline';

const SHADOW_HOST_ID = 'melanote-clipper-shadow-host';

function ContentApp() {
  const [isOwnSite, setIsOwnSite] = useState<boolean>(() => isMelanoteSite());
  const [hoveredImage, setHoveredImage] = useState<DetectedImage | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [queue, setQueue] = useState<QueuedClipItem[]>([]);
  const [boards, setBoards] = useState<BoardSummary[]>([]);
  const [selectedBoardId, setSelectedBoardId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const activeImageRef = useRef<DetectedImage | null>(null);
  const saveButtonRef = useRef<HTMLDivElement>(null);
  const isOverButtonRef = useRef<boolean>(false);
  const sidebarOpenRef = useRef<boolean>(false);
  const serverUrlRef = useRef<string | null>(null);

  // Sync refs
  activeImageRef.current = hoveredImage;
  sidebarOpenRef.current = sidebarOpen;

  useEffect(() => {
    // Check if on own site from stored serverUrl as well
    if (chrome.runtime?.id) {
      chrome.runtime.sendMessage({ type: 'GET_AUTH_STATE' }, (res) => {
        if (chrome.runtime?.lastError) return;
        if (res?.auth?.serverUrl) {
          serverUrlRef.current = res.auth.serverUrl;
          if (isMelanoteSite(res.auth.serverUrl)) {
            setIsOwnSite(true);
          }
        }
      });
    }
    // Initial fetch of queue and boards
    if (chrome.runtime?.id) {
      chrome.runtime.sendMessage({ type: 'GET_QUEUE' }, (res) => {
        if (chrome.runtime?.lastError) return;
        if (res?.success && Array.isArray(res.queue)) {
          setQueue(res.queue);
        }
      });

      chrome.runtime.sendMessage({ type: 'GET_BOARDS' }, (res) => {
        if (chrome.runtime?.lastError) return;
        if (res?.success && Array.isArray(res.boards)) {
          setBoards(res.boards);
          if (res.selectedBoardId) {
            setSelectedBoardId(res.selectedBoardId);
          }
        }
      });
    }

    // Message listener for broadcast events
    const messageListener = (msg: any) => {
      if (!chrome.runtime?.id) return;

      if (msg.type === 'QUEUE_UPDATED') {
        const nextQueue = msg.queue || [];
        setQueue(nextQueue);
        if (nextQueue.length === 0) {
          setSidebarOpen(false);
        }
      } else if (msg.type === 'TOGGLE_SIDEBAR') {
        if (typeof msg.open === 'boolean') {
          setSidebarOpen(msg.open);
        } else {
          setSidebarOpen((prev) => !prev);
        }
      } else if (msg.type === 'BOARDS_UPDATED') {
        setBoards(msg.boards || []);
        if (msg.selectedBoardId) {
          setSelectedBoardId(msg.selectedBoardId);
        }
      } else if (msg.type === 'AUTH_STATE_CHANGED' && msg.auth?.isAuthenticated) {
        chrome.runtime.sendMessage({ type: 'GET_BOARDS' }, (res) => {
          if (chrome.runtime?.lastError) return;
          if (res?.success && Array.isArray(res.boards)) {
            setBoards(res.boards);
            if (res.selectedBoardId) {
              setSelectedBoardId(res.selectedBoardId);
            }
          }
        });
      }
    };

    chrome.runtime.onMessage.addListener(messageListener);

    // Mouse movement & scroll detection for image hover
    let animFrame: number | null = null;
    let lastMoveTime = 0;

    const handlePointerMove = (e: PointerEvent) => {
      // 0. If on our own website / canvas, never show hover save button
      if (isOwnSite || isMelanoteSite(serverUrlRef.current || undefined)) {
        if (activeImageRef.current) {
          setHoveredImage(null);
        }
        return;
      }

      const now = performance.now();
      if (now - lastMoveTime < 35) return; // ~30fps throttle
      lastMoveTime = now;

      if (animFrame) cancelAnimationFrame(animFrame);

      animFrame = requestAnimationFrame(() => {
        // 1. If sidebar is open and cursor is inside sidebar area, dismiss hover button
        if (sidebarOpenRef.current && e.clientX >= window.innerWidth - 340) {
          if (activeImageRef.current) {
            setHoveredImage(null);
          }
          return;
        }

        // 2. If cursor is directly over the Save button itself, keep it visible
        if (isOverButtonRef.current) {
          return;
        }

        if (saveButtonRef.current) {
          const bRect = saveButtonRef.current.getBoundingClientRect();
          if (
            e.clientX >= bRect.left &&
            e.clientX <= bRect.right &&
            e.clientY >= bRect.top &&
            e.clientY <= bRect.bottom
          ) {
            return;
          }
        }

        // 3. Detect image directly under the pointer
        const detected = findImageAtPoint(e.clientX, e.clientY, serverUrlRef.current || undefined);

        if (detected) {
          // If hovering the same image element, keep it and update rect
          if (activeImageRef.current && activeImageRef.current.element === detected.element) {
            activeImageRef.current.rect = detected.rect;
            return;
          }
          setHoveredImage(detected);
        } else {
          // Cursor is not over any image and not over save button -> hide immediately
          if (activeImageRef.current) {
            setHoveredImage(null);
          }
        }
      });
    };

    const handleScroll = () => {
      // Clear or update hover position on scroll
      if (activeImageRef.current) {
        if (!activeImageRef.current.element.isConnected) {
          setHoveredImage(null);
          return;
        }
        const rect = activeImageRef.current.element.getBoundingClientRect();
        if (
          rect.bottom < 0 ||
          rect.top > window.innerHeight ||
          rect.right < 0 ||
          rect.left > window.innerWidth
        ) {
          setHoveredImage(null);
        } else {
          activeImageRef.current.rect = rect;
          setHoveredImage((prev) => (prev ? { ...prev, rect } : null));
        }
      }
    };

    const handleMouseLeaveDoc = (e: MouseEvent) => {
      if (!e.relatedTarget) {
        setHoveredImage(null);
      }
    };

    const handleWindowBlur = () => {
      setHoveredImage(null);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && chrome.runtime?.id) {
        chrome.runtime.sendMessage({ type: 'GET_QUEUE' }, (res) => {
          if (chrome.runtime?.lastError) return;
          if (res?.success && Array.isArray(res.queue)) {
            setQueue(res.queue);
            if (res.queue.length === 0) {
              setSidebarOpen(false);
            }
          }
        });
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeaveDoc);
    window.addEventListener('blur', handleWindowBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      if (chrome.runtime?.id) {
        chrome.runtime.onMessage.removeListener(messageListener);
      }
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('scroll', handleScroll);
      document.removeEventListener('mouseleave', handleMouseLeaveDoc);
      window.removeEventListener('blur', handleWindowBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (animFrame) cancelAnimationFrame(animFrame);
    };
  }, []);

  const handleSaveImage = (detected: DetectedImage) => {
    if (!chrome.runtime?.id) return;
    const pageUrl = detected.itemUrl || window.location.href;
    let sourceDomain = '';
    try {
      sourceDomain = new URL(pageUrl).hostname.replace(/^www\./, '');
    } catch {
      sourceDomain = window.location.hostname.replace(/^www\./, '');
    }

    const newItem: QueuedClipItem = {
      id: `clip_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      imageUrl: detected.imageUrl,
      pageUrl,
      sourceDomain,
      alt: detected.alt,
      width: Math.round(detected.width),
      height: Math.round(detected.height),
      timestamp: Date.now(),
      uploadStatus: 'uploading',
    };

    // Optimistically open sidebar and show image immediately (0ms delay)
    setQueue((prev) => {
      if (prev.some((q) => q.imageUrl === newItem.imageUrl)) return prev;
      return [...prev, newItem];
    });
    setSidebarOpen(true);

    chrome.runtime.sendMessage({ type: 'ADD_TO_QUEUE', item: newItem }, (res) => {
      if (chrome.runtime?.lastError) return;
      if (res?.success && Array.isArray(res.queue)) {
        setQueue(res.queue);
      }
    });
  };

  const handleRemoveItem = (itemId: string) => {
    setQueue((prev) => {
      const next = prev.filter((q) => q.id !== itemId);
      if (next.length === 0) {
        setSidebarOpen(false);
      }
      return next;
    });
    if (!chrome.runtime?.id) return;
    chrome.runtime.sendMessage({ type: 'REMOVE_FROM_QUEUE', itemId }, (res) => {
      if (chrome.runtime?.lastError) return;
      if (res?.success && Array.isArray(res.queue)) {
        setQueue(res.queue);
        if (res.queue.length === 0) {
          setSidebarOpen(false);
        }
      }
    });
  };

  const handleSelectBoard = (boardId: string) => {
    setSelectedBoardId(boardId);
    if (!chrome.runtime?.id) return;
    chrome.runtime.sendMessage({ type: 'SELECT_BOARD', boardId }, () => {
      void chrome.runtime?.lastError;
    });
  };

  const handleSaveAll = async (boardId: string) => {
    if (!chrome.runtime?.id) {
      setError('Extension was updated. Please refresh this page.');
      return;
    }
    setSaving(true);
    setError(null);

    try {
      const res: any = await chrome.runtime.sendMessage({
        type: 'SAVE_CLIPS',
        boardId,
      });

      if (res?.success) {
        const count = res.savedCount || queue.length || 1;
        const targetBoard = boards.find((b) => b.id === boardId);
        const title = targetBoard?.title || 'board';

        setQueue([]);
        setSidebarOpen(false);

        // Show 2-second confirmation toast
        showToast(`Saved ${count} ${count === 1 ? 'image' : 'images'} to ${title}`);
      } else {
        setError(res?.error || 'Failed to save clips to board.');
      }
    } catch (err: any) {
      setError(err?.message || 'Error communicating with background worker.');
    } finally {
      setSaving(false);
    }
  };

  const showToast = (message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2000);
  };

  const isCurrentHoverSaved = Boolean(
    hoveredImage && queue.some((q) => q.imageUrl === hoveredImage.imageUrl)
  );

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 2147483647,
      }}
    >
      {/* Never show HoverSaveButton on our own website / canvas */}
      {!isOwnSite && !isMelanoteSite(serverUrlRef.current || undefined) && (
        <HoverSaveButton
          ref={saveButtonRef}
          image={hoveredImage}
          onSave={handleSaveImage}
          isSaved={isCurrentHoverSaved}
          onHoverStateChange={(isHovered) => {
            isOverButtonRef.current = isHovered;
          }}
        />
      )}

      <ClipperSidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        queue={queue}
        onRemoveItem={handleRemoveItem}
        boards={boards}
        selectedBoardId={selectedBoardId}
        onSelectBoard={handleSelectBoard}
        onSave={handleSaveAll}
        saving={saving}
        error={error}
        toastMessage={toastMessage}
      />
    </div>
  );
}

// -------------------------------------------------------------
// Shadow DOM Injection with Duplicate Guard & Invalidation Cleanup
// -------------------------------------------------------------
function initMelanoteClipper() {
  // Guard against duplicate injection
  const existing = document.getElementById(SHADOW_HOST_ID);
  if (existing) {
    existing.remove();
  }

  const host = document.createElement('div');
  host.id = SHADOW_HOST_ID;
  host.style.position = 'fixed';
  host.style.top = '0';
  host.style.left = '0';
  host.style.width = '0';
  host.style.height = '0';
  host.style.zIndex = '2147483647';
  host.style.pointerEvents = 'none';

  const shadowRoot = host.attachShadow({ mode: 'open' });

  // Inject bundled styles into Shadow Root
  const styleTag = document.createElement('style');
  styleTag.textContent = contentStyles;
  shadowRoot.appendChild(styleTag);

  // Mount React App
  const reactContainer = document.createElement('div');
  shadowRoot.appendChild(reactContainer);

  document.documentElement.appendChild(host);

  const root = ReactDOM.createRoot(reactContainer);
  root.render(<ContentApp />);

  // Context invalidation cleanup
  const checkInterval = window.setInterval(() => {
    if (!chrome.runtime?.id) {
      window.clearInterval(checkInterval);
      try {
        root.unmount();
        host.remove();
      } catch {
        // Ignored
      }
    }
  }, 3000);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initMelanoteClipper);
} else {
  initMelanoteClipper();
}
