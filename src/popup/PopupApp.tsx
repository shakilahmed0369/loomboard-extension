import React, { useEffect, useState } from 'react';
import {
  ExternalLink,
  Folder,
  Layers,
  LogOut,
  Settings,
  ShieldCheck,
  Check,
  ChevronDown,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { AuthState, BoardSummary } from '../types/clipper';
import { getBoardStyle } from '../lib/board-icons';
import BrandLogo from '../components/BrandLogo';

export default function PopupApp() {
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [boards, setBoards] = useState<BoardSummary[]>([]);
  const [selectedBoardId, setSelectedBoardId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingServer, setSavingServer] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Email/password form state
  const [showManualLogin, setShowManualLogin] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  // Settings state
  const [showSettings, setShowSettings] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState('http://melanote.test');

  useEffect(() => {
    loadInitialData();

    const listener = (msg: any) => {
      if (msg.type === 'AUTH_STATE_CHANGED') {
        setAuth(msg.auth);
        if (msg.auth?.isAuthenticated) {
          loadBoards();
        }
      } else if (msg.type === 'BOARDS_UPDATED') {
        setBoards(msg.boards || []);
        if (msg.selectedBoardId) setSelectedBoardId(msg.selectedBoardId);
      }
    };

    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, []);

  const loadInitialData = async () => {
    setLoading(true);
    setError(null);
    try {
      const authRes: any = await chrome.runtime.sendMessage({ type: 'GET_AUTH_STATE' });
      if (authRes?.success && authRes.auth) {
        setAuth(authRes.auth);
        setServerUrlInput(authRes.auth.serverUrl || 'http://melanote.test');

        if (authRes.auth.isAuthenticated) {
          await loadBoards();
        }
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load extension state');
    } finally {
      setLoading(false);
    }
  };

  const loadBoards = async () => {
    try {
      const res: any = await chrome.runtime.sendMessage({ type: 'GET_BOARDS' });
      if (res?.success) {
        setBoards(res.boards || []);
        setSelectedBoardId(res.selectedBoardId || null);
      }
    } catch (err: any) {
      console.error('Failed to load boards:', err);
    }
  };

  const handleWebSync = () => {
    const extId = chrome.runtime.id;
    const server = auth?.serverUrl || 'http://melanote.test';
    const connectUrl = `${server}/extension/connect?ext_id=${extId}`;
    chrome.tabs.create({ url: connectUrl });
  };

  const handleManualLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoggingIn(true);
    try {
      const res: any = await chrome.runtime.sendMessage({
        type: 'LOGIN',
        email,
        password,
        serverUrl: serverUrlInput,
      });

      if (res?.success) {
        setAuth(res.auth);
        setBoards(res.boards || []);
        setSelectedBoardId(res.selectedBoardId || null);
        setShowManualLogin(false);
        setPassword('');
      } else {
        setError(res?.error || 'Login failed');
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to log in');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    setLoading(true);
    try {
      const res: any = await chrome.runtime.sendMessage({ type: 'LOGOUT' });
      if (res?.success) {
        setAuth(res.auth);
        setBoards([]);
        setSelectedBoardId(null);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSelectBoard = async (boardId: string) => {
    setSelectedBoardId(boardId);
    await chrome.runtime.sendMessage({ type: 'SELECT_BOARD', boardId });
  };

  const handleSaveServerUrl = async () => {
    setSavingServer(true);
    try {
      const res: any = await chrome.runtime.sendMessage({
        type: 'SET_SERVER_URL',
        serverUrl: serverUrlInput,
      });
      if (res?.success) {
        setAuth(res.auth);
        setShowSettings(false);
      }
    } finally {
      setSavingServer(false);
    }
  };

  const handleToggleSidebar = async () => {
    await chrome.runtime.sendMessage({ type: 'TOGGLE_SIDEBAR' });
    window.close();
  };

  const handleOpenMelanote = () => {
    const server = auth?.serverUrl || 'http://melanote.test';
    chrome.tabs.create({ url: `${server}/dashboard` });
  };

  return (
    <div className="w-[340px] bg-white text-[#1E293B] antialiased select-none">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#E2E4E8] px-4 py-3 bg-[#F8FAFC]">
        <div className="flex items-center gap-2.5">
          <BrandLogo size={28} className="rounded-md shadow-xs" />
          <div>
            <h1 className="text-xs font-semibold text-[#0F172A] leading-tight">Melanote Clipper</h1>
            <p className="text-[10px] text-[#64748B] leading-none">Web Inspiration</p>
          </div>
        </div>

        <button
          onClick={() => setShowSettings(!showSettings)}
          className="rounded p-1 text-[#64748B] hover:bg-[#EDF0F3] hover:text-[#0F172A] transition-colors"
          title="Settings"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>

      {/* Settings Panel */}
      {showSettings && (
        <div className="border-b border-[#E2E4E8] bg-[#F1F5F9] p-3 text-xs space-y-2">
          <label className="block text-[11px] font-medium text-[#475569]">Backend Server URL</label>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={serverUrlInput}
              onChange={(e) => setServerUrlInput(e.target.value)}
              placeholder="http://melanote.test"
              className="flex-1 rounded border border-[#CBD5E1] bg-white px-2 py-1 text-xs text-[#0F172A] focus:border-[#F05A28] focus:outline-none"
            />
            <button
              onClick={handleSaveServerUrl}
              disabled={savingServer}
              className="rounded bg-[#0F172A] px-2.5 py-1 text-xs text-white hover:bg-[#1E293B]"
            >
              {savingServer ? '...' : 'Save'}
            </button>
          </div>
        </div>
      )}

      {/* Error alert */}
      {error && (
        <div className="m-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-500 mt-0.5" />
          <span className="flex-1">{error}</span>
        </div>
      )}

      {/* Main Content Area */}
      {loading ? (
        <div className="flex h-48 items-center justify-center">
          <RefreshCw className="h-5 w-5 animate-spin text-[#F05A28]" />
        </div>
      ) : auth?.isAuthenticated ? (
        /* CONNECTED STATE */
        <div className="p-4 space-y-4">
          {/* User profile card */}
          <div className="rounded-lg border border-[#E2E4E8] bg-[#F8FAFC] p-3 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-emerald-600 font-medium text-[11px]">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Connected</span>
              </div>
              <button
                onClick={handleLogout}
                className="flex items-center gap-1 text-[11px] text-[#64748B] hover:text-red-600"
              >
                <LogOut className="h-3 w-3" />
                <span>Disconnect</span>
              </button>
            </div>
            <div className="mt-2 text-xs font-semibold text-[#0F172A] truncate">
              {auth.user?.name || 'Melanote User'}
            </div>
            <div className="text-[11px] text-[#64748B] truncate">{auth.user?.email}</div>
          </div>

          {/* Active Target Board Picker */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Save destination
              </label>
              <button
                onClick={loadBoards}
                className="text-[10px] text-[#F05A28] hover:underline flex items-center gap-0.5"
              >
                <RefreshCw className="h-2.5 w-2.5" /> Refresh
              </button>
            </div>

            <div className="max-h-40 overflow-y-auto rounded-lg border border-[#E2E4E8] divide-y divide-[#EDF0F3]">
              {boards.length === 0 ? (
                <div className="p-3 text-center text-xs text-[#94A3B8]">No boards available</div>
              ) : (
                boards.map((b) => {
                  const style = getBoardStyle(b);
                  const isSelected = b.id === selectedBoardId;
                  return (
                    <button
                      key={b.id}
                      onClick={() => handleSelectBoard(b.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs transition-colors hover:bg-[#F8FAFC] ${
                        isSelected ? 'bg-orange-50/60 font-medium' : ''
                      }`}
                    >
                      <div
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-bold shadow-xs"
                        style={{ backgroundColor: style.bgColor, color: style.textColor }}
                      >
                        {style.monogram}
                      </div>
                      <span className="flex-1 truncate text-[#1E293B]">{b.title}</span>
                      {isSelected && <Check className="h-3.5 w-3.5 text-[#F05A28]" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Quick Action Buttons */}
          <div className="space-y-2 pt-1">
            <button
              onClick={handleToggleSidebar}
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#F05A28] py-2 px-3 text-xs font-medium text-white shadow-xs hover:bg-[#E04D1B] transition-colors"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Toggle Clipper Sidebar</span>
            </button>

            <button
              onClick={handleOpenMelanote}
              className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-[#E2E4E8] py-1.5 px-3 text-xs text-[#475569] hover:bg-[#F8FAFC] transition-colors"
            >
              <span>Open Melanote Workspace</span>
              <ExternalLink className="h-3 w-3" />
            </button>
          </div>
        </div>
      ) : (
        /* DISCONNECTED STATE */
        <div className="p-4 space-y-4">
          <div className="text-center py-2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-[#64748B]">
              <span className="h-1.5 w-1.5 rounded-full bg-slate-400"></span>
              <span>Not Connected</span>
            </div>
            <p className="mt-2 text-xs text-[#64748B]">
              Connect to your Melanote account to clip images, notes, and links from any webpage.
            </p>
          </div>

          {/* Primary One-Click Web Sync */}
          <button
            onClick={handleWebSync}
            className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#F05A28] py-2.5 px-4 text-xs font-semibold text-white shadow-sm hover:bg-[#E04D1B] transition-colors"
          >
            <span>Sync with Melanote Web</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </button>

          {/* Collapsible Manual Login */}
          <div className="border-t border-[#EDF0F3] pt-3">
            <button
              onClick={() => setShowManualLogin(!showManualLogin)}
              className="w-full flex items-center justify-between text-[11px] text-[#64748B] hover:text-[#0F172A]"
            >
              <span>Or sign in with email & password</span>
              <ChevronDown
                className={`h-3 w-3 transition-transform ${showManualLogin ? 'rotate-180' : ''}`}
              />
            </button>

            {showManualLogin && (
              <form onSubmit={handleManualLogin} className="mt-3 space-y-2 text-xs">
                <div>
                  <label className="block text-[11px] font-medium text-[#475569]">Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full mt-1 rounded border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#0F172A] focus:border-[#F05A28] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#475569]">Password</label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full mt-1 rounded border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#0F172A] focus:border-[#F05A28] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loggingIn}
                  className="w-full mt-2 rounded bg-[#0F172A] py-1.5 text-xs font-medium text-white hover:bg-[#1E293B] disabled:opacity-50"
                >
                  {loggingIn ? 'Signing in...' : 'Sign In'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
