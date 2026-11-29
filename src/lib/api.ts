import { BoardSummary, ClipApiResponse, QueuedClipItem, UserProfile } from '../types/clipper';
import { normalizeServerUrl } from './storage';

export class ApiError extends Error {
  constructor(
    message: string,
    public status?: number,
    public code?: string,
    public data?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs: number = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    return res;
  } catch (err: any) {
    if (err.name === 'AbortError') {
      throw new ApiError(`Request timed out after ${timeoutMs}ms`, 408);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function apiLogin(
  serverUrl: string,
  email: string,
  password: string,
  deviceName: string = 'Chrome Extension'
): Promise<{ token: string; user: UserProfile }> {
  const url = `${normalizeServerUrl(serverUrl)}/api/extension/login`;

  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ email, password, device_name: deviceName }),
  });

  const json = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new ApiError(json.message || `Login failed with status ${res.status}`, res.status);
  }

  return {
    token: json.token,
    user: json.user,
  };
}

export async function apiGetMe(serverUrl: string, token: string): Promise<UserProfile> {
  const url = `${normalizeServerUrl(serverUrl)}/api/extension/me`;

  const res = await fetchWithTimeout(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });

  const json = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new ApiError(json.message || 'Failed to authenticate user', res.status);
  }

  return json.user;
}

export async function apiLogout(serverUrl: string, token: string): Promise<void> {
  const url = `${normalizeServerUrl(serverUrl)}/api/extension/token`;

  await fetchWithTimeout(url, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  }, 4000).catch(() => {});
}

export async function apiGetBoards(serverUrl: string, token: string): Promise<BoardSummary[]> {
  const url = `${normalizeServerUrl(serverUrl)}/api/extension/boards`;

  const res = await fetchWithTimeout(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });

  const json = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new ApiError(json.message || 'Failed to fetch boards', res.status);
  }

  return Array.isArray(json.boards) ? json.boards : [];
}

export async function apiClipItems(
  serverUrl: string,
  token: string,
  boardId: string,
  items: QueuedClipItem[],
  fileBlobs?: Record<string, Blob>
): Promise<ClipApiResponse> {
  const url = `${normalizeServerUrl(serverUrl)}/api/extension/clip`;

  // If we have file blobs (multipart fallback), build FormData
  if (fileBlobs && Object.keys(fileBlobs).length > 0) {
    const formData = new FormData();
    formData.append('board_id', boardId);

    items.forEach((item, index) => {
      if (item.elementId) {
        formData.append(`items[${index}][element_id]`, item.elementId);
      }
      formData.append(`items[${index}][page_url]`, item.pageUrl || '');
      formData.append(`items[${index}][source_domain]`, item.sourceDomain || '');
      formData.append(`items[${index}][alt]`, item.alt || '');

      const blob = fileBlobs[item.id] || fileBlobs[item.imageUrl];
      if (blob) {
        formData.append(`items[${index}][file]`, blob, 'clipped-image.jpg');
      } else {
        formData.append(`items[${index}][image_url]`, item.imageUrl);
      }
    });

    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      body: formData,
    }, 20000); // 20s for uploads

    const json = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new ApiError(json.message || 'Failed to save clips', res.status, json.code, json);
    }

    return json;
  }

  // Standard JSON payload with remote image URLs or staged element_ids
  const payload = {
    board_id: boardId,
    items: items.map((i) => ({
      ...(i.elementId ? { element_id: i.elementId } : {}),
      image_url: i.imageUrl,
      page_url: i.pageUrl,
      source_domain: i.sourceDomain,
      alt: i.alt,
    })),
  };

  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  }, 15000);

  const json = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new ApiError(json.message || 'Failed to save clips', res.status, json.code, json);
  }

  return json;
}

export async function apiStageUnsorted(
  serverUrl: string,
  token: string,
  item: QueuedClipItem,
  boardId?: string | null,
  fileBlob?: Blob
): Promise<{ element: { id: string; board_id: string; content: Record<string, unknown> } }> {
  const url = `${normalizeServerUrl(serverUrl)}/api/extension/unsorted`;

  let res: Response;
  if (fileBlob) {
    const formData = new FormData();
    if (boardId) formData.append('board_id', boardId);
    formData.append('page_url', item.pageUrl || '');
    formData.append('source_domain', item.sourceDomain || '');
    if (item.alt) formData.append('alt', item.alt);
    formData.append('file', fileBlob, 'clipped-image.jpg');

    res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      body: formData,
    }, 20000);
  } else {
    res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      body: JSON.stringify({
        ...(boardId ? { board_id: boardId } : {}),
        image_url: item.imageUrl,
        page_url: item.pageUrl,
        source_domain: item.sourceDomain,
        alt: item.alt,
      }),
    }, 15000);
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(json.message || 'Failed to upload unsorted item', res.status, json.code, json);
  }

  return json;
}

export async function apiDeleteUnsorted(
  serverUrl: string,
  token: string,
  elementId: string
): Promise<void> {
  const url = `${normalizeServerUrl(serverUrl)}/api/extension/unsorted/${encodeURIComponent(elementId)}`;

  const res = await fetchWithTimeout(url, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  }, 10000);

  if (!res.ok && res.status !== 404) {
    const json = await res.json().catch(() => ({}));
    throw new ApiError(json.message || 'Failed to delete unsorted item', res.status, json.code, json);
  }
}

export async function apiGetUnsortedIds(
  serverUrl: string,
  token: string,
  ids: string[]
): Promise<string[]> {
  if (ids.length === 0) return [];
  const url = `${normalizeServerUrl(serverUrl)}/api/extension/unsorted?ids=${encodeURIComponent(ids.join(','))}`;

  const res = await fetchWithTimeout(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  }, 6000);

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(json.message || 'Failed to sync unsorted items', res.status, json.code, json);
  }

  return Array.isArray(json.unsorted_ids) ? json.unsorted_ids : [];
}

export interface RealtimeConfig {
  enabled: boolean;
  key?: string;
  cluster?: string;
  channel?: string;
  auth_endpoint?: string;
}

export async function apiGetRealtimeConfig(
  serverUrl: string,
  token: string
): Promise<RealtimeConfig> {
  const url = `${normalizeServerUrl(serverUrl)}/api/extension/realtime`;

  const res = await fetchWithTimeout(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  }, 5000);

  const json = await res.json().catch(() => ({ enabled: false }));
  if (!res.ok) {
    return { enabled: false };
  }

  return json;
}

/**
 * Direct client-side browser fetch fallback for protected images
 * when target server blocks backend server-side curl.
 */
export async function fetchImageBlobDirect(imageUrl: string, pageUrl?: string): Promise<Blob> {
  const res = await fetchWithTimeout(imageUrl, {
    mode: 'cors',
    credentials: 'include',
    headers: {
      Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
    },
  }, 10000);

  if (!res.ok) {
    throw new Error(`Direct blob fetch failed with HTTP ${res.status}`);
  }

  return await res.blob();
}
