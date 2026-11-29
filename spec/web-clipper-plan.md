# Melanote Web Clipper Extension — Full Planning & Implementation Spec

**Target Extension Location**: `C:\Users\shaki\Herd\melanote-extension`  
**Connected Backend Location**: `C:\Users\shaki\Herd\melanote` (`http://melanote.test`)  
**Standard**: Chrome / Edge / Brave Manifest V3 (Chromium)

---

## 1. Repository Placement Decision

**Decision: Separate Sibling Folder (`C:\Users\shaki\Herd\melanote-extension`)**

Putting the browser extension in a sibling folder rather than inside the Laravel repository is standard engineering practice for the following reasons:
1. **Separate Build & Output Lifecycle**: A Laravel + Inertia app compiles assets to `public/build/` for web delivery, whereas a Manifest V3 extension compiles `manifest.json`, background service worker, content scripts, and popup HTML/JS into a standalone `dist/` package loaded unpacked in `chrome://extensions` or zipped for the Chrome Web Store.
2. **Dependency & CSS Isolation**: Keeps Chrome extension build plugins (`@crxjs/vite-plugin` or custom multi-entry MV3 Vite bundler) and `@types/chrome` cleanly separated from Melanote's PHP/Laravel/Inertia/Wayfinder setup and respects `C:\Users\shaki\Herd\melanote\AGENTS.md` workspace boundaries.
3. **Clean API Contract**: Forces strict API boundaries (`/api/extension/*`) so the extension works identically against `http://melanote.test` locally and any future hosted Melanote domain.

---

## 2. Core User Flow & Visual UX Requirements

Matching the Milanote Web Clipper workflow and attached visual references:

### A. Authentication & Web-to-Extension Sync
1. Clicking the **Melanote Extension Toolbar Icon** opens the **Extension Popup**:
   - **Disconnected state**:
     - Melanote logo & status badge (`Not connected`).
     - Primary button: **"Sync with Melanote Web"** — opens `{serverUrl}/extension/connect?ext_id=<chrome.runtime.id>` in a new tab.
       - If the user is already logged in on `melanote.test`, the page immediately displays an **"Authorize Web Clipper"** confirmation (or auto-redirects back to the extension callback page) that generates a secure Bearer token and hands it back to the extension automatically.
       - If the user is not logged in, Laravel Fortify routes them through `/login` first and returns them straight to `/extension/connect`.
     - Secondary collapsible option: **Sign in with Email & Password** directly inside the popup (`POST /api/extension/login`).
     - Editable **Server URL** input under a subtle gear/advanced toggle (defaults to `http://melanote.test`).
   - **Connected state**:
     - Shows signed-in user (`name`, `email`), server URL, default destination board quick selector, **"Toggle Clipper Sidebar"** button, **"Open Melanote"** shortcut link, and **"Disconnect / Log Out"** button (revokes token on server).

### B. Image Hover "Save" Button (On Any Webpage)
1. Content script monitors mouse movement across any webpage (throttled via `requestAnimationFrame`).
2. **Deep Image Detection** (works even when sites wrap images in transparent click-overlay `<div>`s like Pinterest/Instagram):
   - Uses `document.elementsFromPoint(clientX, clientY)` to find underlying `<img>` elements (or `<picture>` / CSS `background-image` elements if large).
   - Filters out tiny UI icons, emojis, avatars, and hidden elements (`rect.width >= 100 && rect.height >= 100`, non-transparent, valid `http(s):` or `data:image` source).
   - Extracts best-quality image URL (`currentSrc` or highest-width `srcset` URL).
3. **Top-Left Floating Button**:
   - Anchored strictly at the **top-left corner** (`top: rect.top + 8px`, `left: rect.left + 8px`) of the hovered image via a fixed overlay inside the Shadow DOM so page CSS never distorts it.
   - Pill styling: dark translucent/crisp button with Melanote mark + **`Save`** label (`border-radius: 6px`, subtle shadow, hover highlight).
   - Clicking **Save**:
     - Prevents link navigation (`e.preventDefault(); e.stopPropagation();`) on the host site so clicking Save does NOT open the Pinterest pin page!
     - If user is not authenticated yet: opens popup/connect prompt.
     - Adds `{ id, imageUrl, pageUrl, sourceDomain, alt, width, height }` to the clipper queue (avoiding duplicate `imageUrl` entries in the current queue).
     - **Automatically opens / slides in the Right-Side Clipper Sidebar**.

### C. Right-Side Clipper Sidebar (Screenshot 1)
1. **Container**:
   - Fixed on the right edge of the viewport inside Shadow DOM (`position: fixed; top: 12px; right: 12px; bottom: 12px; width: 320px; z-index: 2147483647`).
   - Clean white surface (`#FFFFFF`), `1px solid #E2E4E8` border, soft elevation shadow (`0 12px 36px rgba(0, 0, 0, 0.16)`), `border-radius: 8px`, flex-column layout.
   - Subtle top close/hide button (`×` or collapse arrow) + `Escape` shortcut to temporarily hide the sidebar without losing queued items.
2. **Scrollable Image Queue List**:
   - Vertically scrollable area (`overflow-y: auto`) displaying each queued image card cleanly separated by `1px solid #EDF0F3` dividers.
   - Each item card features:
     - Image thumbnail (`w-full object-cover`, clean aspect framing).
     - Top-right circular dark dismiss button (`×`) to remove that individual item from the queue. Clicking `×` on the last remaining item clears the queue and hides the sidebar.
     - Attribution bar below the image: `From ` + clickable orange underlined domain link (e.g., `pinterest.com`, derived from `new URL(pageUrl).hostname.replace(/^www\./, '')`).
3. **Bottom Sticky Action Bar (Split Button)**:
   - Pinned at the bottom of the sidebar with `12px` padding and subtle top border.
   - Two-part **Split Primary Button** in Melanote accent orange (`#F05A28` / `#E85422`):
     - **Left Main Action (`flex-1`)**: **`Save to {boardTitle}`** (e.g., `Save to Algovar`, `Save to Home`). While uploading, displays spinner + `Saving...`.
     - **Right Dropdown Trigger (`w-10 border-l border-white/25`)**: Downward chevron **`⌄`**. Clicking toggles the upward Board Selector Popover.

### D. Board Selector Popover (Screenshot 2)
1. Clicking the **`⌄`** segment opens a floating white card **upward** above the split button (`bottom: calc(100% + 8px)`, with a small downward-pointing caret triangle aligned over the chevron).
2. Displays active workspace boards fetched from `/api/extension/boards` (Home + active boards on canvas):
   - Each row (`px-3.5 py-2.5 flex items-center gap-3 hover:bg-[#F7F8FA]`) renders:
     - `28x28` rounded-md **Board Icon Badge** styled with the board's `color` and `icon` (Home mark for `is_home`, Lucide icon or bold monogram matching Melanote's board tiles!).
     - Board **title** (`truncate flex-1 text-[13px] font-medium text-[#1E293B]`).
     - Crisp **`✓` checkmark** on the right side for the currently selected board.
   - Scrollable (`max-height: 280px; overflow-y: auto`) if the user has many boards.
3. Selecting a board updates the active target board in `chrome.storage.local` (`mln_selected_board_id`), updates the split button label to `Save to {Board}`, and closes the popover.

### E. Post-Save Behavior
1. Clicking **`Save to {Board}`** sends all queued items to `POST /api/extension/clip` with `board_id`.
2. On success:
   - Clears all saved items from the queue in `chrome.storage.local`.
   - **Closes / hides the sidebar automatically** across tabs.
   - Briefly shows a sleek non-intrusive toast pill (`Saved N images to {Board}`) for 2 seconds, then removes it.
3. On error (e.g., 401 token expired, network unreachable, invalid board):
   - Keeps queued items safe so nothing is lost!
   - Displays inline error banner in the sidebar (with a quick **"Reconnect"** action if 401).

---

## 3. Melanote Laravel Backend Changes (`C:\Users\shaki\Herd\melanote`)

Since `melanote` does not currently include `laravel/sanctum` and uses cookie/session Fortify auth for web, we will add a lightweight, zero-dependency, cryptographically secure Bearer token layer tailored for the extension.

### 3.1 Database Migration
Create `create_extension_tokens_table`:
- `id`: `ulid()->primary()` or `id()`
- `user_id`: `foreignId('user_id')->constrained()->cascadeOnDelete()`
- `name`: `string('name')->default('Chrome Web Clipper')`
- `token`: `string('token', 64)->unique()` (SHA-256 hash of plaintext token)
- `last_used_at`: `timestamp('last_used_at')->nullable()`
- `expires_at`: `timestamp('expires_at')->nullable()`
- `timestamps()`

Model: `App\Models\ExtensionToken` with `belongsTo(User::class)` and helper `User::createExtensionToken(string $name)`.

### 3.2 Authentication Middleware & CORS
- **Middleware `AuthenticateExtensionToken`**:
  - Extracts `Authorization: Bearer <plainToken>` header.
  - Hashes with `hash('sha256', $plainToken)` and looks up active, non-expired `ExtensionToken` with `user`.
  - Sets `auth()->setUser($token->user)` and `$request->setUserResolver(fn () => $token->user)`.
  - Returns `401 JSON` if missing/invalid/expired.
- **CORS / Preflight Support**:
  - Enable `routes/api.php` in `bootstrap/app.php` (`api: __DIR__.'/../routes/api.php'`).
  - Add `HandleExtensionCors` middleware on `/api/extension/*` allowing `GET, POST, DELETE, OPTIONS`, `Authorization, Content-Type, Accept` headers, returning `204` on `OPTIONS` preflight.

### 3.3 Web Sync & API Routes

#### Web Route (in `routes/web.php`, middleware `['auth', 'verified']`):
- `GET /extension/connect` (`ExtensionAuthController@connect`):
  - Accepts `ext_id` (validated Chromium extension ID format `[a-p]{32}`) and optional `redirect_uri`.
  - Renders an Inertia page `extension/connect` showing *"Connect Melanote Web Clipper to your workspace (`user.email`)"* with an **"Authorize & Sync"** button (plus instant callback option).
- `POST /extension/connect` (`ExtensionAuthController@approve`):
  - Generates a fresh `ExtensionToken` (`mln_` + 40 random chars).
  - Returns `{ token, user, redirect_url }` so the page redirects to `chrome-extension://<ext_id>/auth-callback.html#token=...&server=...` (and also renders a copyable one-time sync code fallback if needed).

#### Extension API Routes (in `routes/api.php`, prefix `extension`):
1. `POST /api/extension/login` (public, rate-limited):
   - Validates `email`, `password`, optional `device_name`.
   - Verifies `Hash::check`, checks account exists, generates `ExtensionToken`, returns `{ token, user: { id, name, email } }`.
2. Authenticated routes (`middleware: ['extension.auth']`):
   - `GET /api/extension/me` — returns `{ user: { id, name, email } }`.
   - `DELETE /api/extension/token` — revokes current token (logout).
   - `GET /api/extension/boards` — returns active workspace boards (`id, title, color, icon, is_home, parent_board_id`) using the exact active-board scoping from `BoardController::list`:
     - Home board + boards that have a live, non-deleted canvas element (`elements.board_ref_id = boards.id AND elements.deleted_at IS NULL`), ordered with Home first then alphabetically.
   - `POST /api/extension/clip` — saves clipped items to the selected `board_id`:
     - Validates `board_id` (must belong to user's workspace), `items` array (each item: `image_url`, optional `page_url`, `source_domain`, `title`, `file` multipart upload fallback).
     - **Image Ingestion Pipeline**:
       1. If `file` upload was supplied by extension fallback, store directly.
       2. Otherwise, download `image_url` via `Http::withHeaders(['Referer' => $pageUrl, 'User-Agent' => ...])->timeout(15)->get($imageUrl)`. Validate image MIME (`image/jpeg`, `image/png`, `image/webp`, `image/gif`, `image/avif`) and max size (25MB).
       3. Save to `Storage::disk('public')->put("media/{$board->id}/{$filename}", $contents)`.
       4. Call `MediaProcessingService::processAsset(...)` so Melanote generates optimized `thumbnail_url` and accurate proportional `height` for `width = 340`.
     - **Smart Auto-Placement on Board Canvas**:
       - Finds existing non-unsorted elements on `$board` to compute clean non-overlapping coordinates (`x`, `y`):
         - Places clipped cards in a clean horizontal row / 3-column grid starting below existing content (or at `(120, 120)` if board is empty), advancing `x += 364` and wrapping every 3 cards (`y += rowMaxHeight + 24`).
         - Generates monotonically higher `z` index so newly clipped items sit on top.
     - Creates `Element` (`type: 'image'`) with `content`:
       ```json
       {
         "url": "/storage/media/...",
         "thumbnail_url": "/storage/media/..._thumb.webp",
         "name": "clipped-image.jpg",
         "caption": "From pinterest.com",
         "captionVisible": true,
         "source_url": "https://www.pinterest.com/pin/...",
         "source_domain": "pinterest.com",
         "aspect_ratio": "original",
         "is_unsorted": false
       }
       ```
     - Returns `201` with created `elements` array and board summary.

---

## 4. Browser Extension Project Structure (`C:\Users\shaki\Herd\melanote-extension`)

```
melanote-extension/
├── AGENTS.md                        # Context & links to Melanote backend
├── spec/
│   └── web-clipper-plan.md          # This full specification
├── package.json                     # React 19, TypeScript, Tailwind CSS, Lucide icons, Vite + CRXJS (or Vite MV3 build)
├── tsconfig.json
├── vite.config.ts
├── public/
│   ├── manifest.json                # Manifest V3 config
│   ├── auth-callback.html           # Receives one-click sync token redirect from Laravel
│   └── icons/                       # 16x16, 32x32, 48x48, 128x128 Melanote extension icons
└── src/
    ├── types/
    │   └── clipper.ts               # AuthState, BoardSummary, QueuedClipItem, RuntimeMessage
    ├── lib/
    │   ├── storage.ts               # Typed wrappers around chrome.storage.local
    │   ├── api.ts                   # Fetch client (me, boards, clip, login, logout)
    │   └── board-icons.ts           # Maps Melanote board colors & icons for the picker UI
    ├── background/
    │   └── index.ts                 # MV3 Service Worker: queue state, API calls (CORS-free), blob fallback, context menu
    ├── auth/
    │   └── callback.ts              # Parses #token=... on auth-callback.html -> stores session & closes tab
    ├── popup/
    │   ├── index.html
    │   └── PopupApp.tsx             # Connect/Sync button, email/password fallback, server URL, active board/logout
    └── content/
        ├── index.tsx                # Mounts Shadow DOM root + handles Chrome runtime messages
        ├── image-detector.ts        # Deep hover detection (elementsFromPoint, size filters, high-res src extraction)
        ├── styles.css               # Tailwind CSS bundled directly into the Shadow DOM <style>
        ├── components/
        │   ├── HoverSaveButton.tsx  # Floating top-left "Save" pill over hovered images
        │   ├── ClipperSidebar.tsx   # Right-side drawer, image cards with "From domain" & × dismiss, split Save button
        │   └── BoardPickerMenu.tsx  # Upward popover with board color/icon badges & active checkmark
```

### Key Technical Details for MV3
1. **`manifest.json` Permissions**:
   - `permissions`: `["storage", "activeTab", "contextMenus"]`
   - `host_permissions`: `["<all_urls>"]` (needed so background worker can download protected image blobs when server curl is blocked by Cloudflare/site cookies, and communicate with user's configured Melanote server).
   - `web_accessible_resources`: `auth-callback.html` accessible from external redirects (`chrome-extension://<id>/auth-callback.html`).
2. **CORS-Free API Requests via Service Worker**:
   - Content scripts run in the host page's origin (e.g. `https://www.pinterest.com`), which is subject to host CSP `connect-src` restrictions!
   - **Rule**: Content scripts NEVER call `fetch('http://melanote.test/...')` directly. All API calls (`/boards`, `/clip`, `/me`) MUST go through `chrome.runtime.sendMessage(...)` to the **Background Service Worker**, which is immune to webpage CSP rules!
3. **Pinterest / Protected Image Fallback**:
   - Step 1: Background sends `{ image_url, page_url }` to Laravel `POST /api/extension/clip`.
   - Step 2: If Laravel reports `422` because the target image server rejected PHP's HTTP client (e.g., private dashboard or strict Cloudflare bot rule), the background worker fetches the image binary directly inside the browser (using browser cookies/TLS fingerprint), converts to `Blob` / `FormData`, and uploads to `POST /api/extension/clip` as a `file` multipart upload!
4. **Shadow DOM Styling**:
   - Bundle content CSS via Vite `?inline` import and inject `<style>{contentCss}</style>` inside `shadowRoot`. This guarantees zero styling leakage in either direction on every website on the internet.

---

## 5. Phased Execution Plan

### Phase 1: Backend Auth & Clipper Endpoints (in `C:\Users\shaki\Herd\melanote`)
1. Create migration & model `ExtensionToken`.
2. Implement `AuthenticateExtensionToken` and `HandleExtensionCors` middleware, register in `bootstrap/app.php` and `routes/api.php`.
3. Implement `ExtensionAuthController` (`/extension/connect` Inertia flow + `/api/extension/login` + `/api/extension/me` + `/api/extension/token`).
4. Implement `ExtensionClipController` (`GET /api/extension/boards`, `POST /api/extension/clip` with server-side fetch + `MediaProcessingService` + smart grid placement + multipart fallback).
5. Write Pest feature tests (`tests/Feature/ExtensionClipTest.php`) covering token auth, board scoping, remote/upload image clipping, and cleanup/revocation.

### Phase 2: Extension Scaffolding & Auth Sync (in `C:\Users\shaki\Herd\melanote-extension`)
1. Initialize `package.json`, TypeScript, Tailwind CSS, Vite MV3 build (`dist/`), and `manifest.json`.
2. Build `src/background/index.ts`, `src/lib/storage.ts`, `src/lib/api.ts`, `auth-callback.html`, and `src/popup/PopupApp.tsx`.
3. Verify one-click web sync + manual login + board list syncing against `http://melanote.test`.

### Phase 3: Hover Image Capture & Right-Side Clipper Sidebar
1. Build isolated Shadow DOM injector (`src/content/index.tsx`).
2. Build `image-detector.ts` + `HoverSaveButton.tsx` (top-left Save button, `elementsFromPoint` overlay piercing, `srcset` high-res extraction, preventing host link click-through).
3. Build `ClipperSidebar.tsx` (queued image previews, `×` remove per card, `From <domain>` source links, split orange `Save to <Board>` button).
4. Build `BoardPickerMenu.tsx` (upward popover, board color/icon badges, active checkmark, persistent board selection).
5. Implement post-save queue clearing, automatic sidebar hiding, and subtle confirmation toast.

### Phase 4: Polish & Real-World Testing
1. Also add optional right-click Chrome context menu (`"Save image to Melanote"`) for background images or CSS sprites.
2. Verify against real complex layouts (Pinterest masonry grid, Dribbble, Unsplash, static blogs, dark-mode sites) and verify clipped images appear immediately on the chosen Melanote board with clean thumbnails and source captions.
