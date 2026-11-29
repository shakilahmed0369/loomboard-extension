import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const distDir = path.resolve(rootDir, 'dist');

// Logic tests
import { parseSrcset, isValidImageUrl, isValidWebLink, isMelanoteSite } from '../src/content/image-detector.ts';
import { normalizeServerUrl } from '../src/lib/storage.ts';
import { getBoardStyle } from '../src/lib/board-icons.ts';

test('parseSrcset selects the highest resolution candidate', () => {
  const srcset = 'https://example.com/small.jpg 400w, https://example.com/large.jpg 1200w, https://example.com/medium.jpg 800w';
  const best = parseSrcset(srcset);
  assert.equal(best, 'https://example.com/large.jpg');
});

test('parseSrcset handles pixel density descriptors', () => {
  const srcset = 'https://example.com/1x.jpg 1x, https://example.com/3x.jpg 3x, https://example.com/2x.jpg 2x';
  const best = parseSrcset(srcset);
  assert.equal(best, 'https://example.com/3x.jpg');
});

test('isValidImageUrl correctly identifies valid and invalid URLs', () => {
  assert.equal(isValidImageUrl('https://example.com/photo.png'), true);
  assert.equal(isValidImageUrl('http://melanote.test/storage/media/img.jpg'), true);
  assert.equal(isValidImageUrl('data:image/png;base64,iVBORw0KGgo='), true);

  assert.equal(isValidImageUrl('javascript:alert(1)'), false);
  assert.equal(isValidImageUrl('data:image/svg+xml;utf8,<svg></svg>'), false);
  assert.equal(isValidImageUrl(''), false);
  assert.equal(isValidImageUrl(null), false);
});

test('isValidWebLink correctly identifies valid item links and filters media/js URLs', () => {
  assert.equal(isValidWebLink('https://pinterest.com/pin/123456/'), true);
  assert.equal(isValidWebLink('https://dribbble.com/shots/12345-title'), true);
  assert.equal(isValidWebLink('http://melanote.test/boards/abc-123'), true);

  // Filters direct image assets (which are media files, not item pages)
  assert.equal(isValidWebLink('https://example.com/photo.jpg'), false);
  assert.equal(isValidWebLink('https://example.com/image.png?w=800'), false);
  assert.equal(isValidWebLink('https://example.com/graphic.webp'), false);

  // Filters invalid protocols
  assert.equal(isValidWebLink('javascript:void(0)'), false);
  assert.equal(isValidWebLink('#section-1'), false);
  assert.equal(isValidWebLink('mailto:test@example.com'), false);
  assert.equal(isValidWebLink(''), false);
  assert.equal(isValidWebLink(null), false);
});

test('isMelanoteSite identifies own site by domain or server URL', () => {
  // Matches local and default domain
  assert.equal(isMelanoteSite(undefined, 'melanote.test'), true);
  assert.equal(isMelanoteSite(undefined, 'sub.melanote.test'), true);
  assert.equal(isMelanoteSite(undefined, 'app.melanote.com'), true);

  // Matches configured server URL
  assert.equal(isMelanoteSite('http://custom-melanote.local:8000', 'custom-melanote.local'), true);

  // External sites are not identified as Melanote
  assert.equal(isMelanoteSite('http://melanote.test', 'pinterest.com'), false);
  assert.equal(isMelanoteSite('http://melanote.test', 'udemy.com'), false);
  assert.equal(isMelanoteSite('http://melanote.test', 'unsplash.com'), false);
});

test('normalizeServerUrl handles trailing slashes and missing protocols', () => {
  assert.equal(normalizeServerUrl('http://melanote.test/'), 'http://melanote.test');
  assert.equal(normalizeServerUrl('melanote.test'), 'http://melanote.test');
  assert.equal(normalizeServerUrl('https://app.melanote.com///'), 'https://app.melanote.com');
  assert.equal(normalizeServerUrl(''), 'http://melanote.test');
});

test('getBoardStyle provides correct style and monogram', () => {
  const homeBoard = { id: '1', title: 'Home', is_home: true };
  const homeStyle = getBoardStyle(homeBoard);
  assert.equal(homeStyle.monogram, 'H');

  const designBoard = { id: '2', title: 'Design Sprint', color: 'orange' };
  const designStyle = getBoardStyle(designBoard);
  assert.equal(designStyle.monogram, 'D');
  assert.equal(designStyle.bgColor, '#F05A28');

  const fallbackBoard = { id: '3', title: 'Personal', color: 'unknown_color' };
  const fallbackStyle = getBoardStyle(fallbackBoard);
  assert.equal(fallbackStyle.bgColor, '#2D3748'); // charcoal
});

test('manifest.json references only valid files and conforms to MV3 standards', () => {
  const manifestPath = path.resolve(distDir, 'manifest.json');
  assert.equal(fs.existsSync(manifestPath), true, 'manifest.json must exist in dist/');

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.manifest_version, 3, 'Must be Manifest V3');

  // Verify background service worker
  assert.ok(manifest.background?.service_worker, 'background.service_worker must be specified');
  const swPath = path.resolve(distDir, manifest.background.service_worker);
  assert.equal(fs.existsSync(swPath), true, `Service worker ${swPath} must exist`);

  // Verify content script
  assert.ok(manifest.content_scripts?.[0]?.js?.[0], 'content_scripts js must be specified');
  const csPath = path.resolve(distDir, manifest.content_scripts[0].js[0]);
  assert.equal(fs.existsSync(csPath), true, `Content script ${csPath} must exist`);

  // Verify popup
  assert.ok(manifest.action?.default_popup, 'default_popup must be specified');
  const popupPath = path.resolve(distDir, manifest.action.default_popup);
  assert.equal(fs.existsSync(popupPath), true, `Popup ${popupPath} must exist`);

  // Verify icons
  for (const size of ['16', '32', '48', '128']) {
    const iconRel = manifest.icons[size];
    assert.ok(iconRel, `Icon size ${size} must be configured`);
    const iconPath = path.resolve(distDir, iconRel);
    assert.equal(fs.existsSync(iconPath), true, `Icon ${iconPath} must exist`);
  }

  // Verify auth callback
  const callbackPath = path.resolve(distDir, 'auth-callback.html');
  assert.equal(fs.existsSync(callbackPath), true, 'auth-callback.html must exist in dist/');
});
