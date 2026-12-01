<div align="center">

<img src="public/icons/logo.svg" alt="Loom Board Extension Logo" width="72" height="72" />

# Loom Board Extension

**Save images and visual inspiration from any webpage directly into your [LoomBoard](https://github.com/shakilahmed0369/loomboard) workspace.**

![Manifest V3](https://img.shields.io/badge/Manifest-V3-423939?style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Pusher](https://img.shields.io/badge/Realtime-Pusher_Channels-300D4F?style=flat-square)

</div>

---

## Table of Contents

- [Screenshots](#screenshots)
- [Features](#features)
- [How Sync Works](#how-sync-works)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
  - [1. Install Dependencies](#1-install-dependencies)
  - [2. Build the Extension](#2-build-the-extension)
  - [3. Load the Extension in Your Browser](#3-load-the-extension-in-your-browser)
- [Scripts](#scripts)
- [Backend & Real-Time Configuration](#backend--real-time-configuration)

---

## Screenshots

| Clipper Sidebar & Board Picker | Extension Popup |
| :---: | :---: |
| <img src="docs/screenshots/clipper-sidebar.png" alt="Loom Board Extension Clipper Sidebar and Board Picker" width="540" /> | <img src="docs/screenshots/popup.png" alt="Loom Board Extension Popup" width="260" /> |

---

## Features

- **Deep Hover Image Capture**
  - Hover over any qualifying image on external websites to reveal a compact **Save** pill in the top-left corner.
  - Uses `document.elementsFromPoint()` to pierce transparent overlay shields (e.g., Pinterest, Instagram, Dribbble) and extracts the highest-resolution candidate from `srcset` / `currentSrc`.
  - Automatically suppresses hover capture on LoomBoard itself.
- **Right-Click Context Menu**
  - Right-click any image on the web and choose **Save image to LoomBoard**.
- **Instant Optimistic Sidebar & Unsorted Auto-Upload**
  - Clicking **Save** immediately opens the Shadow DOM-isolated right-side drawer (`320px`) with zero UI lag.
  - Images are automatically uploaded in the background to your LoomBoard **Unsorted** tray (`POST /api/extension/unsorted`) with clickable `From <domain>` source attribution links.
  - Removing an item (`×`) from the extension sidebar before saving it to a board deletes the staged element from both the database and backend storage (`DELETE /api/extension/unsorted/{element}`).
- **Protected Image Fallback Pipeline**
  - If the backend cannot download an image URL directly (`422 FETCH_BLOCKED`), the MV3 service worker fetches the image binary using your browser session and retries via multipart file upload.
- **Destination Board Picker**
  - Choose any active board from the upward popover above the split **Save to {Board}** button to place queued items onto that board's canvas.
- **Real-Time Sync (Pusher Channels)**
  - Subscribes to `private-user.{id}` via `pusher-js/worker` when `REALTIME_ENABLED=true` on the backend.
  - Moving or deleting an unsorted card on the LoomBoard web canvas removes it from the extension sidebar in real time, while clipping from the extension updates the web Unsorted tray, counter badge, and open canvas live.
  - Gracefully disables WebSocket connections when `REALTIME_ENABLED=false` and reconciles queue state via HTTP on tab focus, refresh, or sidebar toggle.
- **One-Click Web Sync Auth**
  - Connect in one click from the extension popup via `{serverUrl}/extension/connect`, or sign in with email and password.

---

## How Sync Works

| Action | Extension Behavior | LoomBoard Web & Backend |
| --- | --- | --- |
| Click **Save** on an image | Opens sidebar immediately (`Uploading...` → `In Unsorted`) | Uploads image to storage & creates element with `is_unsorted: true`; broadcasts `element.staged` |
| Click **×** in extension sidebar | Removes card from sidebar & queue | Deletes element from DB & storage (`forceDelete`); broadcasts `element.synced` |
| Click **Save to {Board}** | Clears queue, hides sidebar, shows toast | Promotes staged elements to target board (`is_unsorted: false`); broadcasts `elements.clipped` |
| Drag/delete Unsorted card on web | Removes card from extension queue in real time | Updates/deletes element & broadcasts `element.synced` |

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Platform** | Chrome Extension Manifest V3 |
| **Language & UI** | TypeScript (strict), React 19, Tailwind CSS, `lucide-react` |
| **Bundler** | Vite 6 (`scripts/build.js`) |
| **Real-Time** | `pusher-js` (`pusher-js/worker` in MV3 service worker) |
| **Assets & Tests** | `sharp` (PNG icon rasterizer), `tsx` + `node:test` |

---

## Project Structure

```text
melanote-extension/
├── public/
│   ├── manifest.json              # MV3 manifest
│   ├── auth-callback.html         # OAuth-style hash token receiver
│   └── icons/                     # logo.svg + 16/32/48/128 PNG icons
├── scripts/
│   ├── build.js                   # Multi-entrypoint Vite build -> dist/
│   └── generate-icons.js          # Rasterizes public/icons/logo.svg via sharp
├── src/
│   ├── auth/callback.ts           # Parses #token=... and stores session
│   ├── background/
│   │   ├── index.ts               # MV3 service worker (API proxy, queue, fallback)
│   │   └── realtime.ts            # Pusher Channels private-user subscription
│   ├── components/
│   │   ├── BrandLogo.tsx          # Official LoomBoard SVG logo
│   │   └── BoardIcon.tsx          # Lucide vector board badges
│   ├── content/
│   │   ├── index.tsx              # Shadow DOM host (#melanote-clipper-shadow-host)
│   │   ├── image-detector.ts      # Overlay-piercing hover detection & srcset parser
│   │   ├── styles.css             # Isolated Shadow DOM styles
│   │   └── components/
│   │       ├── HoverSaveButton.tsx
│   │       ├── ClipperSidebar.tsx
│   │       └── BoardPickerMenu.tsx
│   ├── lib/
│   │   ├── api.ts                 # Extension API client
│   │   ├── board-icons.ts         # Board color palette helpers
│   │   └── storage.ts             # Typed chrome.storage.local wrappers
│   ├── popup/
│   │   ├── index.html
│   │   ├── index.tsx
│   │   └── PopupApp.tsx           # Extension toolbar popup
│   └── types/clipper.ts           # Shared TypeScript contracts
├── tests/
│   └── extension.test.js          # Unit & MV3 dist/ manifest verification tests
└── spec/
    └── web-clipper-plan.md        # Architecture & UX specification
```

---

## Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Build the Extension

```bash
npm run build
```

For watch mode during development:

```bash
npm run dev
```

This outputs the self-contained MV3 extension bundle to `dist/`.

### 3. Load the Extension in Your Browser

Because this is an unpacked Manifest V3 build (`dist/`), you can load it in any Chromium-based browser:

#### Google Chrome / Brave / Arc
1. Open `chrome://extensions` (`brave://extensions` in Brave, `arc://extensions` in Arc).
2. Turn on **Developer mode** using the toggle in the top-right corner.
3. Click **Load unpacked**.
4. Select the `dist/` folder inside this repository (`melanote-extension/dist`).
5. Click the **Extensions** puzzle icon in the browser toolbar and **Pin** **Loom Board Extension** for quick access.

#### Microsoft Edge
1. Open `edge://extensions`.
2. Turn on **Developer mode** (left sidebar or top-right toggle).
3. Click **Load unpacked** and select the `dist/` folder inside this repository.

#### Connect & Reload After Changes
- **Connect to LoomBoard**: Click the pinned **Loom Board Extension** icon in your toolbar, click **Sync with LoomBoard Web** (defaults to `http://melanote.test`; change the server URL via the settings gear icon if needed), and approve the connection.
- **After rebuilding (`npm run build`)**: Go back to `chrome://extensions` (or `edge://extensions`), click the **Reload (↻)** icon on the **Loom Board Extension** card, and refresh any open tabs.

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Watch-mode build outputting to `dist/` |
| `npm run build` | Production build of service worker, content IIFE, popup, and static assets |
| `npm run types:check` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm test` | Run unit and MV3 `dist/manifest.json` verification tests |
| `node scripts/generate-icons.js` | Regenerate `16/32/48/128` PNG icons from `public/icons/logo.svg` |

---

## Backend & Real-Time Configuration

The extension connects to the **[LoomBoard](https://github.com/shakilahmed0369/loomboard)** Laravel backend (`/api/extension/*` and `/extension/connect`):

- **Default Server URL**: `http://melanote.test` (editable in the popup settings).
- **Real-Time Sync**: Controlled in the backend `.env` via `REALTIME_ENABLED=true|false` along with `PUSHER_APP_ID`, `PUSHER_APP_KEY`, `PUSHER_APP_SECRET`, and `PUSHER_APP_CLUSTER`. When `REALTIME_ENABLED=false`, the extension skips Pusher connections and relies on HTTP sync.
