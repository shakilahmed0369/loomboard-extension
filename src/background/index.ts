import {
  apiClipItems,
  apiDeleteUnsorted,
  apiGetBoards,
  apiGetMe,
  apiGetUnsortedIds,
  apiLogin,
  apiLogout,
  apiStageUnsorted,
  fetchImageBlobDirect,
} from '../lib/api';
import {
  addToQueue,
  clearAuth,
  clearQueue,
  getAuthState,
  getBoardsCache,
  getSelectedBoardId,
  getServerUrl,
  getStoredQueue,
  getStoredToken,
  removeFromQueue,
  setBoardsCache,
  setSelectedBoardId,
  setServerUrl,
  setStoredQueue,
  setStoredToken,
  setStoredUser,
  updateQueueItem,
} from '../lib/storage';
import { QueuedClipItem, RuntimeMessage } from '../types/clipper';
import { disconnectRealtime, syncRealtimeConnection } from './realtime';

const CONTEXT_MENU_ID = 'melanote-clip-image';

// 1. Top-Level Listener Registration (Idempotent context menu setup)
chrome.runtime.onInstalled.addListener(() => {
  setupContextMenu();
  void syncRealtimeConnection();
});

// Initialize real-time Pusher connection if enabled & authenticated
void syncRealtimeConnection();

function setupContextMenu() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_ID,
      title: 'Save image to LoomBoard',
      contexts: ['image'],
    });
  });
}

// 2. Context Menu Click Handler
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== CONTEXT_MENU_ID || !info.srcUrl) return;

  const pageUrl = info.pageUrl || tab?.url || '';
  let sourceDomain = '';
  try {
    sourceDomain = new URL(pageUrl).hostname.replace(/^www\./, '');
  } catch {
    sourceDomain = '';
  }

  const auth = await getAuthState();
  const item: QueuedClipItem = {
    id: `clip_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
    imageUrl: info.srcUrl,
    pageUrl,
    sourceDomain,
    timestamp: Date.now(),
    uploadStatus: auth.isAuthenticated ? 'uploading' : undefined,
  };

  const updatedQueue = await addToQueue(item);
  broadcastToAllTabs({ type: 'QUEUE_UPDATED', queue: updatedQueue });

  if (tab?.id) {
    chrome.tabs.sendMessage(tab.id, { type: 'TOGGLE_SIDEBAR', open: true }).catch(() => {});
  }

  if (auth.isAuthenticated) {
    void stageItemToBackend(item);
  }
});

// 3. Central Runtime Message Router
chrome.runtime.onMessage.addListener((message: RuntimeMessage, sender, sendResponse) => {
  // Return true synchronously to keep sendResponse open for async operations
  handleMessage(message, sender)
    .then((result) => sendResponse({ success: true, ...result }))
    .catch((err) => sendResponse({ success: false, error: err?.message || String(err), code: err?.code }));

  return true;
});

async function handleMessage(message: RuntimeMessage, sender: chrome.runtime.MessageSender): Promise<Record<string, unknown>> {
  switch (message.type) {
    case 'GET_AUTH_STATE': {
      const auth = await getAuthState();
      return { auth };
    }

    case 'GET_BOARDS': {
      const auth = await getAuthState();
      if (!auth.isAuthenticated || !auth.token) {
        return { boards: [], selectedBoardId: null };
      }

      try {
        const boards = await apiGetBoards(auth.serverUrl, auth.token);
        await setBoardsCache(boards);

        let selectedBoardId = await getSelectedBoardId();
        if (!selectedBoardId && boards.length > 0) {
          const home = boards.find((b) => b.is_home) || boards[0];
          selectedBoardId = home.id;
          await setSelectedBoardId(selectedBoardId);
        }

        return { boards, selectedBoardId };
      } catch (err: any) {
        // Fallback to cache if network fails
        const cached = await getBoardsCache();
        const selectedBoardId = await getSelectedBoardId();
        if (cached.length > 0) {
          return { boards: cached, selectedBoardId };
        }
        throw err;
      }
    }

    case 'GET_QUEUE': {
      const queue = await reconcileQueueWithBackend();
      return { queue };
    }

    case 'ADD_TO_QUEUE': {
      const auth = await getAuthState();
      const itemToQueue: QueuedClipItem = {
        ...message.item,
        uploadStatus: auth.isAuthenticated ? 'uploading' : undefined,
      };
      const queue = await addToQueue(itemToQueue);
      broadcastToAllTabs({ type: 'QUEUE_UPDATED', queue });

      if (auth.isAuthenticated) {
        void stageItemToBackend(itemToQueue);
      }
      return { queue };
    }

    case 'REMOVE_FROM_QUEUE': {
      const currentQueue = await getStoredQueue();
      const existing = currentQueue.find((q) => q.id === message.itemId);
      const queue = await removeFromQueue(message.itemId);
      broadcastToAllTabs({ type: 'QUEUE_UPDATED', queue });

      if (existing?.elementId) {
        const auth = await getAuthState();
        if (auth.isAuthenticated && auth.token) {
          void apiDeleteUnsorted(auth.serverUrl, auth.token, existing.elementId).catch(() => {});
        }
      }
      return { queue };
    }

    case 'CLEAR_QUEUE': {
      const currentQueue = await getStoredQueue();
      await clearQueue();
      broadcastToAllTabs({ type: 'QUEUE_UPDATED', queue: [] });

      const auth = await getAuthState();
      if (auth.isAuthenticated && auth.token) {
        for (const item of currentQueue) {
          if (item.elementId) {
            void apiDeleteUnsorted(auth.serverUrl, auth.token!, item.elementId).catch(() => {});
          }
        }
      }
      return { queue: [] };
    }

    case 'SELECT_BOARD': {
      await setSelectedBoardId(message.boardId);
      const boards = await getBoardsCache();
      broadcastToAllTabs({ type: 'BOARDS_UPDATED', boards, selectedBoardId: message.boardId });
      return { selectedBoardId: message.boardId };
    }

    case 'SET_SERVER_URL': {
      await setServerUrl(message.serverUrl);
      const auth = await getAuthState();
      return { auth };
    }

    case 'LOGIN': {
      const targetServer = message.serverUrl || (await getServerUrl());
      await setServerUrl(targetServer);

      const loginResult = await apiLogin(targetServer, message.email, message.password);
      await setStoredToken(loginResult.token);
      await setStoredUser(loginResult.user);

      const boards = await apiGetBoards(targetServer, loginResult.token).catch(() => []);
      await setBoardsCache(boards);

      let selectedBoardId = await getSelectedBoardId();
      if (!selectedBoardId && boards.length > 0) {
        const home = boards.find((b) => b.is_home) || boards[0];
        selectedBoardId = home.id;
        await setSelectedBoardId(selectedBoardId);
      }

      const auth = await getAuthState();
      broadcastToAllTabs({ type: 'AUTH_STATE_CHANGED', auth });
      void syncRealtimeConnection();

      return { auth, boards, selectedBoardId };
    }

    case 'LOGOUT': {
      disconnectRealtime();
      const auth = await getAuthState();
      if (auth.token) {
        await apiLogout(auth.serverUrl, auth.token);
      }
      await clearAuth();
      const updatedAuth = await getAuthState();
      broadcastToAllTabs({ type: 'AUTH_STATE_CHANGED', auth: updatedAuth });
      return { auth: updatedAuth };
    }

    case 'SAVE_CLIPS': {
      const auth = await getAuthState();
      if (!auth.isAuthenticated || !auth.token) {
        throw new Error('Not authenticated. Please connect to LoomBoard.');
      }

      const queue = await getStoredQueue();
      if (queue.length === 0) {
        throw new Error('No items in queue to save.');
      }

      const boardId = message.boardId || (await getSelectedBoardId());
      if (!boardId) {
        throw new Error('No target board selected.');
      }

      // Pipeline Step 1: Server-side download attempt
      try {
        const result = await apiClipItems(auth.serverUrl, auth.token, boardId, queue);
        await clearQueue();
        broadcastToAllTabs({ type: 'QUEUE_UPDATED', queue: [] });
        return { result, savedCount: queue.length };
      } catch (err: any) {
        // Pipeline Step 2: Fallback to direct client-side blob download if server curl was blocked
        if (err?.code === 'FETCH_BLOCKED' || err?.status === 422) {
          const fileBlobs: Record<string, Blob> = {};

          for (const item of queue) {
            if (item.elementId || item.imageUrl.startsWith('data:image/')) continue;
            try {
              const blob = await fetchImageBlobDirect(item.imageUrl, item.pageUrl);
              fileBlobs[item.id] = blob;
            } catch {
              // If single image blob fetch fails, continue with others
            }
          }

          if (Object.keys(fileBlobs).length > 0) {
            const fallbackResult = await apiClipItems(auth.serverUrl, auth.token, boardId, queue, fileBlobs);
            await clearQueue();
            broadcastToAllTabs({ type: 'QUEUE_UPDATED', queue: [] });
            return { result: fallbackResult, savedCount: queue.length, fallbackUsed: true };
          }
        }

        // If 401 unauthenticated, clear invalid token
        if (err?.status === 401) {
          await clearAuth();
          const newAuth = await getAuthState();
          broadcastToAllTabs({ type: 'AUTH_STATE_CHANGED', auth: newAuth });
        }

        throw err;
      }
    }

    case 'TOGGLE_SIDEBAR': {
      void reconcileQueueWithBackend();
      if (sender.tab?.id) {
        chrome.tabs.sendMessage(sender.tab.id, { type: 'TOGGLE_SIDEBAR' }).catch(() => {});
      } else {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          if (tabs[0]?.id) {
            chrome.tabs.sendMessage(tabs[0].id, { type: 'TOGGLE_SIDEBAR' }).catch(() => {});
          }
        });
      }
      return {};
    }

    case 'AUTH_STATE_CHANGED': {
      void syncRealtimeConnection();
      return {};
    }

    default:
      return {};
  }
}

function broadcastToAllTabs(message: unknown) {
  chrome.tabs.query({}, (tabs) => {
    for (const tab of tabs) {
      if (tab.id) {
        chrome.tabs.sendMessage(tab.id, message).catch(() => {});
      }
    }
  });
}

async function reconcileQueueWithBackend(): Promise<QueuedClipItem[]> {
  const queue = await getStoredQueue();
  const stagedIds = queue
    .filter((q) => q.elementId && q.uploadStatus === 'uploaded')
    .map((q) => q.elementId!);

  if (stagedIds.length === 0) {
    return queue;
  }

  const auth = await getAuthState();
  if (!auth.isAuthenticated || !auth.token) {
    return queue;
  }

  try {
    const stillUnsortedIds = await apiGetUnsortedIds(auth.serverUrl, auth.token, stagedIds);
    const filtered = queue.filter(
      (q) => !q.elementId || q.uploadStatus !== 'uploaded' || stillUnsortedIds.includes(q.elementId)
    );

    if (filtered.length !== queue.length) {
      await setStoredQueue(filtered);
      broadcastToAllTabs({ type: 'QUEUE_UPDATED', queue: filtered });
    }

    return filtered;
  } catch {
    return queue;
  }
}

async function stageItemToBackend(item: QueuedClipItem): Promise<void> {
  const auth = await getAuthState();
  if (!auth.isAuthenticated || !auth.token) return;

  const selectedBoardId = await getSelectedBoardId();

  try {
    let result: { element: { id: string; board_id: string } };
    try {
      result = await apiStageUnsorted(auth.serverUrl, auth.token, item, selectedBoardId);
    } catch (err: any) {
      if ((err?.code === 'FETCH_BLOCKED' || err?.status === 422) && !item.imageUrl.startsWith('data:image/')) {
        const blob = await fetchImageBlobDirect(item.imageUrl, item.pageUrl);
        result = await apiStageUnsorted(auth.serverUrl, auth.token, item, selectedBoardId, blob);
      } else {
        throw err;
      }
    }

    // Check if the user removed this item from the sidebar while it was uploading
    const currentQueue = await getStoredQueue();
    const stillExists = currentQueue.some((q) => q.id === item.id);
    if (!stillExists) {
      await apiDeleteUnsorted(auth.serverUrl, auth.token, result.element.id).catch(() => {});
      return;
    }

    const updated = await updateQueueItem(item.id, {
      elementId: result.element.id,
      boardId: result.element.board_id,
      uploadStatus: 'uploaded',
      uploadError: undefined,
    });
    broadcastToAllTabs({ type: 'QUEUE_UPDATED', queue: updated });
  } catch (err: any) {
    if (err?.status === 401) {
      await clearAuth();
      const newAuth = await getAuthState();
      broadcastToAllTabs({ type: 'AUTH_STATE_CHANGED', auth: newAuth });
    }

    const updated = await updateQueueItem(item.id, {
      uploadStatus: 'error',
      uploadError: err?.message || 'Upload failed',
    });
    broadcastToAllTabs({ type: 'QUEUE_UPDATED', queue: updated });
  }
}
