import { apiGetMe } from '../lib/api';
import { getServerUrl, normalizeServerUrl, setServerUrl, setStoredToken, setStoredUser } from '../lib/storage';
import { UserProfile } from '../types/clipper';

async function handleAuthCallback() {
  const hash = window.location.hash.substring(1);
  const params = new URLSearchParams(hash);
  const token = params.get('token');
  const server = params.get('server');
  const userId = params.get('user_id');
  const userName = params.get('user_name');
  const userEmail = params.get('user_email');

  const heading = document.getElementById('status-heading');
  const desc = document.getElementById('status-desc');
  const spinner = document.getElementById('spinner');

  // Immediately clear URL hash for security hygiene
  history.replaceState(null, '', window.location.pathname + window.location.search);

  if (!token) {
    if (heading) heading.textContent = 'Connection Failed';
    if (desc) desc.textContent = 'No authentication token received. Please try again.';
    if (spinner) spinner.style.display = 'none';
    return;
  }

  try {
    let activeServer = await getServerUrl();
    if (server) {
      activeServer = normalizeServerUrl(server);
      await setServerUrl(activeServer);
    }

    await setStoredToken(token);

    // If user details were provided in hash, store immediately with zero network delay
    let user: UserProfile | null = null;
    if (userId && userEmail) {
      user = {
        id: parseInt(userId, 10),
        name: userName ? decodeURIComponent(userName) : 'LoomBoard User',
        email: decodeURIComponent(userEmail),
      };
      await setStoredUser(user);
    } else {
      // Fallback: fetch user from API with timeout
      user = await apiGetMe(activeServer, token);
      await setStoredUser(user);
    }

    // Notify background worker of successful auth
    if (chrome.runtime?.id) {
      chrome.runtime.sendMessage({
        type: 'AUTH_STATE_CHANGED',
        auth: {
          isAuthenticated: true,
          token,
          user,
          serverUrl: activeServer,
        },
      }).catch(() => {});
    }

    if (heading) heading.textContent = 'Successfully Connected!';
    if (desc) desc.textContent = `Connected as ${user?.name || user?.email || 'User'}. Closing...`;
    if (spinner) spinner.style.display = 'none';

    // Auto close tab after brief moment
    setTimeout(() => {
      window.close();
    }, 800);
  } catch (err: any) {
    console.error('Auth callback verification failed:', err);
    if (heading) heading.textContent = 'Connection Error';
    if (desc) desc.textContent = err?.message || 'Could not verify token with server.';
    if (spinner) spinner.style.display = 'none';
  }
}

handleAuthCallback();
