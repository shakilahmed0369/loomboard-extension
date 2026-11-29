import Pusher from 'pusher-js/worker';
import { apiGetRealtimeConfig } from '../lib/api';
import { getAuthState, getStoredQueue, setStoredQueue } from '../lib/storage';

let pusherInstance: Pusher | null = null;
let subscribedChannelName: string | null = null;
let activeToken: string | null = null;

function broadcastQueueUpdated(queue: unknown[]) {
  chrome.tabs.query({}, (tabs) => {
    for (const tab of tabs) {
      if (tab.id) {
        chrome.tabs.sendMessage(tab.id, { type: 'QUEUE_UPDATED', queue }).catch(() => {});
      }
    }
  });
}

async function removeElementIdsFromQueue(elementIds: string[]): Promise<void> {
  if (elementIds.length === 0) return;

  const idSet = new Set(elementIds);
  const current = await getStoredQueue();
  const filtered = current.filter((item) => !item.elementId || !idSet.has(item.elementId));

  if (filtered.length !== current.length) {
    await setStoredQueue(filtered);
    broadcastQueueUpdated(filtered);
  }
}

export function disconnectRealtime(): void {
  if (pusherInstance) {
    try {
      if (subscribedChannelName) {
        pusherInstance.unsubscribe(subscribedChannelName);
      }
      pusherInstance.disconnect();
    } catch {
      // Ignore disconnect errors
    }
  }
  pusherInstance = null;
  subscribedChannelName = null;
  activeToken = null;
}

export async function syncRealtimeConnection(): Promise<void> {
  const auth = await getAuthState();
  if (!auth.isAuthenticated || !auth.token) {
    disconnectRealtime();
    return;
  }

  // Already connected with the same token
  if (pusherInstance && activeToken === auth.token && subscribedChannelName) {
    return;
  }

  try {
    const cfg = await apiGetRealtimeConfig(auth.serverUrl, auth.token);
    if (!cfg.enabled || !cfg.key || !cfg.channel || !cfg.auth_endpoint) {
      disconnectRealtime();
      return;
    }

    disconnectRealtime();

    activeToken = auth.token;
    subscribedChannelName = cfg.channel;

    pusherInstance = new Pusher(cfg.key, {
      cluster: cfg.cluster || 'mt1',
      forceTLS: true,
      channelAuthorization: {
        endpoint: cfg.auth_endpoint,
        transport: 'ajax',
        headers: {
          Authorization: `Bearer ${auth.token}`,
          Accept: 'application/json',
        },
      },
    });

    const channel = pusherInstance.subscribe(cfg.channel);

    channel.bind('element.synced', (data: { element_id?: string; action?: string; is_unsorted?: boolean }) => {
      if (data?.element_id && (data.action === 'deleted' || data.is_unsorted === false)) {
        void removeElementIdsFromQueue([data.element_id]);
      }
    });

    channel.bind('elements.clipped', (data: { elements?: Array<{ id?: string }> }) => {
      if (Array.isArray(data?.elements)) {
        const ids = data.elements.map((e) => e.id).filter((id): id is string => Boolean(id));
        void removeElementIdsFromQueue(ids);
      }
    });
  } catch {
    disconnectRealtime();
  }
}
