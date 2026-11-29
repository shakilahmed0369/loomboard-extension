# Melanote Web Clipper Extension — Agent & Project Guide

This repository contains the **Melanote Web Clipper** Chrome/Chromium browser extension (**Manifest V3**). It integrates directly with the **Melanote** Laravel web application, which serves as the authentication provider, workspace/board directory, media processor, and element storage backend.

---

## Connected Backend (Melanote Web App)

- **Backend Local Repository Path**: `C:\Users\shaki\Herd\melanote`
- **Backend Local Dev URL**: `http://melanote.test`
- **Backend Production URL**: Configurable via Extension Popup settings (defaults to `http://melanote.test` in development).
- **Backend Specs Reference**: `C:\Users\shaki\Herd\melanote\spec\milanote-features-design-dev-guide.md`
- **Extension Master Plan**: `C:\Users\shaki\Herd\melanote-extension\spec\web-clipper-plan.md`

> **IMPORTANT**: Always read `spec/web-clipper-plan.md` before designing or implementing features. Whenever backend API changes are needed (e.g., `/extension/connect` handoff routes, `/api/extension/*` endpoints, CORS, or `ExtensionToken` changes), coordinate those changes inside `C:\Users\shaki\Herd\melanote` following its Laravel Boost conventions (`C:\Users\shaki\Herd\melanote\AGENTS.md`).

---

## Architecture & Project Structure

1. **Manifest V3 Extension** built with TypeScript (strict mode), React, Tailwind CSS, Lucide icons, and Vite outputting to `dist/`.
2. **Clean Entrypoint Separation**:
   - `src/background/index.ts`: MV3 Service Worker (API proxy, auth/token checks, persistent queue coordination, blob upload fallback, context menu).
   - `src/content/index.tsx`: Webpage Shadow DOM injector (`#melanote-clipper-shadow-host`), runtime message bridge, lifecycle cleanup.
   - `src/content/image-detector.ts`: Deep hover image detection (`elementsFromPoint`, size/visibility filtering, `srcset` high-res extraction).
   - `src/content/components/`: `HoverSaveButton.tsx`, `ClipperSidebar.tsx`, `BoardPickerMenu.tsx`.
   - `src/popup/`: Extension toolbar popup (`PopupApp.tsx`) for One-Click Web Sync, email/password fallback login, server URL configuration, board quick-select, and logout.
   - `src/auth/callback.ts` + `public/auth-callback.html`: Receives `#token=...` redirect from `{serverUrl}/extension/connect`.
   - `src/lib/`: `storage.ts` (typed `chrome.storage.local` wrappers), `api.ts` (fetch client), `board-icons.ts`.
   - `src/types/clipper.ts`: Shared TypeScript contracts (`AuthState`, `BoardSummary`, `QueuedClipItem`, `RuntimeMessage`).

---

## Browser Extension Best Practices & Rules (Manifest V3)

### 1. Ephemeral Service Worker Lifecycle (`src/background/index.ts`)
- **No In-Memory State**: MV3 service workers are terminated by Chrome after ~30 seconds of inactivity. Never rely on module-level variables (`let queue = []`, `let cachedToken = null`) as a source of truth. Always persist state in `chrome.storage.local` (or `chrome.storage.session` for transient non-sensitive state) and read/rehydrate on demand.
- **Top-Level Listener Registration**: Register all Chrome event listeners (`chrome.runtime.onInstalled`, `chrome.runtime.onMessage`, `chrome.contextMenus.onClicked`, `chrome.storage.onChanged`, etc.) synchronously at the top level of `src/background/index.ts`—never inside async functions or `then()` callbacks—so Chrome wakes the worker reliably on events.
- **Idempotent Setup**: In `chrome.runtime.onInstalled`, recreate context menus safely (e.g., `chrome.contextMenus.removeAll()` before `create()`, or handle duplicate IDs) so extension updates and reloads never throw errors.
- **No DOM APIs in Service Worker**: Never reference `window`, `document`, `localStorage`, `Image`, or DOM `Canvas` inside the service worker. Use standard Web Fetch APIs (`fetch`, `Blob`, `FormData`, `URL`) or `createImageBitmap` / `OffscreenCanvas` when needed.
- **Safe Message Channel Handling**: When handling async work in `chrome.runtime.onMessage`, return `true` synchronously to keep the message channel open, wrap async work in `try/catch`, and **always** call `sendResponse(...)` on both success and failure so callers never hang.

### 2. CSP, CORS & Network Isolation
- **Content Scripts Must NEVER Call the Backend Directly**: Content scripts execute in the host page's origin and inherit the host site's Content Security Policy (`connect-src` rules on sites like Pinterest, Instagram, Behance, etc.). Route **all** backend API calls (`/api/extension/me`, `/boards`, `/clip`, `/token`) and protected image fetches through the Background Service Worker via `chrome.runtime.sendMessage`.
- **Strict MV3 Content Security Policy**: Never use `eval()`, `new Function()`, inline `<script>` tags, or inline event handlers (`onclick="..."`) in `popup/index.html`, `auth-callback.html`, or any extension page. All JS must be bundled into local files.
- **Protected Image Fallback Pipeline**:
  1. Background worker first sends `{ image_url, page_url }` to `POST /api/extension/clip` for server-side download.
  2. If the backend returns `422` (host blocked server-side fetch via Cloudflare/cookies/hotlink rules), the background worker fetches the image binary directly using the browser network stack, converts it to a `Blob` / `FormData`, and retries `POST /api/extension/clip` as a multipart `file` upload.
- **Auth Headers**: Always send `Authorization: Bearer <token>` and `Accept: application/json` on authenticated requests. Handle `401` responses gracefully by clearing invalid tokens (or prompting reconnect) without discarding the user's queued images.

### 3. Shadow DOM & Host-Page UI Isolation (`src/content/`)
- **Single Isolated Shadow Root**: Mount all injected UI (`HoverSaveButton`, `ClipperSidebar`, `BoardPickerMenu`, toast pill) inside a single `#melanote-clipper-shadow-host` element attached to `document.documentElement` (with a duplicate-mount guard).
- **Zero Style Leakage**:
  - Bundle Tailwind/content styles via Vite `?inline` import and inject them inside a `<style>` tag inside the `ShadowRoot`. Never inject `<link>` or `<style>` elements into the host page `<head>`.
  - Apply `all: initial` on `:host` inside the Shadow DOM so inherited host CSS (`font-family`, `color`, `line-height`, `letter-spacing`, `text-align`) never bleeds in.
  - **Avoid Host `rem` Distortion**: Host pages frequently customize `html { font-size: 10px }` or `62.5%`, which breaks `rem`-based spacing and typography inside Shadow DOM. Prefer explicit `px` values (or `em` scoped to a fixed root `font-size: 16px` inside the shadow container) for reliable rendering across all websites.
- **Non-Blocking Overlay Geometry**: Set `pointer-events: none` on `#melanote-clipper-shadow-host` and its full-viewport wrapper, and enable `pointer-events: auto` only on interactive extension widgets (hover button, sidebar, toast). Use `z-index: 2147483647` so extension UI stays above site modals/headers.
- **Host Interaction Safety**: On the floating **Save** button click, call `e.preventDefault()`, `e.stopPropagation()`, and `e.stopImmediatePropagation()` so clicking Save never triggers underlying `<a>` navigation or site click handlers. Never intercept or block normal user clicks elsewhere on the host page.

### 4. Performance & Deep Image Detection
- **Throttled Passive Listeners**: Throttle `pointermove` and `scroll` handlers with `requestAnimationFrame` and attach them with `{ passive: true }` (and capture only when specifically required).
- **Overlay Piercing**: Use `document.elementsFromPoint(clientX, clientY)` so hover detection discovers `<img>` elements underneath transparent overlay `<div>` shields (common on Pinterest and Instagram), ignoring `#melanote-clipper-shadow-host` itself.
- **Noise Filtering & High-Res Extraction**: Ignore hidden elements (`display: none`, `visibility: hidden`, `opacity: 0`), small UI icons/avatars (`rect.width < 100 || rect.height < 100`), and non-image/invalid URLs. Prefer `img.currentSrc` or the highest-width candidate parsed from `srcset`.

### 5. Extension Context Invalidation & Cleanup
- When the extension is reloaded, updated, or disabled while tabs are open, existing content scripts become orphaned and `chrome.runtime?.id` becomes `undefined`.
- Guard every `chrome.runtime` and `chrome.storage` call with `if (!chrome.runtime?.id)`.
- On invalidation, run a central `cleanup()` routine that removes all `window`/`document` event listeners, cancels pending `requestAnimationFrame` / timers, disconnects any `MutationObserver` / `ResizeObserver`, and removes `#melanote-clipper-shadow-host` from the DOM.

### 6. Security, Permissions & Data Handling
- **Least-Privilege Permissions**: Keep `manifest.json` permissions minimal (`["storage", "activeTab", "contextMenus"]`, `host_permissions: ["<all_urls>"]` for image blob fallback and configurable server URL, and `web_accessible_resources` scoped to `auth-callback.html`).
- **Sensitive Data Rules**:
  - Never store cookies, CSRF tokens, or raw passwords in `chrome.storage.local` or `localStorage`.
  - Only store the Bearer token (`mln_token`), normalized server URL (`mln_server_url`), non-sensitive display metadata (`mln_user`), selected board ID (`mln_selected_board_id`), and clip queue (`mln_queue`).
- **URL Validation & Auth Callback Hygiene**:
  - Only accept `http:`, `https:`, or valid `data:image/` URLs when queuing images; validate `serverUrl` in settings (normalize trailing slashes; allow `http://melanote.test`, `http://localhost`, or `http://127.0.0.1` in dev, prefer `https://` in production).
  - In `auth-callback.html` / `src/auth/callback.ts`, read `#token=...` from `window.location.hash` (never query parameters), save to `chrome.storage.local`, clear `window.location.hash` via `history.replaceState` immediately, and close the callback tab.

### 7. MV3 Bundling & Vite Pitfalls
- **Content Script Self-Containment**: Chrome MV3 content scripts declared in `manifest.json` are executed as classic scripts by default and fail on top-level ES module `import` chunk splits unless configured properly (`@crxjs/vite-plugin` or single-bundle IIFE output for the content script). Ensure `dist/` produces valid, self-contained entrypoints that load cleanly in `chrome://extensions` with zero runtime module errors.
- **Asset & Manifest Integrity**: Every path referenced in `manifest.json` (icons, `popup/index.html`, `auth-callback.html`, service worker, content script) must exist inside `dist/` with matching relative paths.

---

## Development & Build Commands (Once Initialized)

- Install dependencies: `npm install`
- Dev watch build: `npm run dev` (load unpacked `dist/` folder in `chrome://extensions`)
- Type check & production build: `npm run types:check; npm run build`

---

## Verification Checklist Before Completing Tasks

1. Run `npm run types:check` and `npm run build` with zero errors.
2. Verify `dist/manifest.json` references valid files in `dist/` and contains no disallowed MV3 patterns (`eval`, inline scripts, remote code).
3. Verify Shadow DOM CSS isolation, context invalidation cleanup (`!chrome.runtime?.id`), and background-proxied API calls (no direct `fetch` to Melanote API from content scripts).
4. Keep `spec/web-clipper-plan.md` behavior aligned (top-left `Save` pill, 320px right-side sidebar, `From <domain>` links, sticky `#F05A28` split button, upward board picker, queue preservation on error, auto-hide + 2s toast on save).
