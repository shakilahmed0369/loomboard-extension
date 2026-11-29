import { AuthState, BoardSummary, QueuedClipItem, UserProfile } from '../types/clipper';

export const DEFAULT_SERVER_URL = 'http://melanote.test';

export function normalizeServerUrl(rawUrl: string): string {
  let url = (rawUrl || DEFAULT_SERVER_URL).trim();
  url = url.replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(url)) {
    url = `http://${url}`;
  }
  // Migrate legacy localhost:8000 to melanote.test
  if (url === 'http://localhost:8000' || url === 'http://localhost:8000/') {
    url = DEFAULT_SERVER_URL;
  }
  return url;
}

export function isChromeExtensionValid(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.runtime?.id);
}

export async function getStoredToken(): Promise<string | null> {
  if (!isChromeExtensionValid()) return null;
  const data = await chrome.storage.local.get('mln_token');
  return data.mln_token ?? null;
}

export async function setStoredToken(token: string | null): Promise<void> {
  if (!isChromeExtensionValid()) return;
  if (token) {
    await chrome.storage.local.set({ mln_token: token });
  } else {
    await chrome.storage.local.remove('mln_token');
  }
}

export async function getServerUrl(): Promise<string> {
  if (!isChromeExtensionValid()) return DEFAULT_SERVER_URL;
  const data = await chrome.storage.local.get('mln_server_url');
  return normalizeServerUrl(data.mln_server_url || DEFAULT_SERVER_URL);
}

export async function setServerUrl(url: string): Promise<void> {
  if (!isChromeExtensionValid()) return;
  await chrome.storage.local.set({ mln_server_url: normalizeServerUrl(url) });
}

export async function getStoredUser(): Promise<UserProfile | null> {
  if (!isChromeExtensionValid()) return null;
  const data = await chrome.storage.local.get('mln_user');
  return data.mln_user ?? null;
}

export async function setStoredUser(user: UserProfile | null): Promise<void> {
  if (!isChromeExtensionValid()) return;
  if (user) {
    await chrome.storage.local.set({ mln_user: user });
  } else {
    await chrome.storage.local.remove('mln_user');
  }
}

export async function getSelectedBoardId(): Promise<string | null> {
  if (!isChromeExtensionValid()) return null;
  const data = await chrome.storage.local.get('mln_selected_board_id');
  return data.mln_selected_board_id ?? null;
}

export async function setSelectedBoardId(boardId: string | null): Promise<void> {
  if (!isChromeExtensionValid()) return;
  if (boardId) {
    await chrome.storage.local.set({ mln_selected_board_id: boardId });
  } else {
    await chrome.storage.local.remove('mln_selected_board_id');
  }
}

export async function getStoredQueue(): Promise<QueuedClipItem[]> {
  if (!isChromeExtensionValid()) return [];
  const data = await chrome.storage.local.get('mln_queue');
  return Array.isArray(data.mln_queue) ? data.mln_queue : [];
}

export async function setStoredQueue(queue: QueuedClipItem[]): Promise<void> {
  if (!isChromeExtensionValid()) return;
  await chrome.storage.local.set({ mln_queue: queue });
}

export async function addToQueue(item: QueuedClipItem): Promise<QueuedClipItem[]> {
  const current = await getStoredQueue();
  // Prevent duplicate image URLs in active queue
  const exists = current.some((q) => q.imageUrl === item.imageUrl);
  if (exists) return current;

  const updated = [...current, item];
  await setStoredQueue(updated);
  return updated;
}

export async function removeFromQueue(itemId: string): Promise<QueuedClipItem[]> {
  const current = await getStoredQueue();
  const updated = current.filter((q) => q.id !== itemId);
  await setStoredQueue(updated);
  return updated;
}

export async function updateQueueItem(
  itemId: string,
  patch: Partial<QueuedClipItem>
): Promise<QueuedClipItem[]> {
  const current = await getStoredQueue();
  const updated = current.map((q) => (q.id === itemId ? { ...q, ...patch } : q));
  await setStoredQueue(updated);
  return updated;
}

export async function clearQueue(): Promise<void> {
  await setStoredQueue([]);
}

export async function getBoardsCache(): Promise<BoardSummary[]> {
  if (!isChromeExtensionValid()) return [];
  const data = await chrome.storage.local.get('mln_boards_cache');
  return Array.isArray(data.mln_boards_cache) ? data.mln_boards_cache : [];
}

export async function setBoardsCache(boards: BoardSummary[]): Promise<void> {
  if (!isChromeExtensionValid()) return;
  await chrome.storage.local.set({ mln_boards_cache: boards });
}

export async function getAuthState(): Promise<AuthState> {
  const [token, user, serverUrl] = await Promise.all([
    getStoredToken(),
    getStoredUser(),
    getServerUrl(),
  ]);

  return {
    isAuthenticated: Boolean(token && token.startsWith('mln_')),
    token,
    user,
    serverUrl,
  };
}

export async function clearAuth(): Promise<void> {
  if (!isChromeExtensionValid()) return;
  await chrome.storage.local.remove(['mln_token', 'mln_user', 'mln_boards_cache']);
}
