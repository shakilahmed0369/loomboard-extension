export interface DetectedImage {
  element: HTMLElement;
  imageUrl: string;
  itemUrl?: string;
  rect: DOMRect;
  alt?: string;
  width: number;
  height: number;
}

const MIN_IMAGE_DIMENSION = 100;
const SHADOW_HOST_ID = 'melanote-clipper-shadow-host';

export function isMelanoteSite(serverUrl?: string, locationHostname?: string, doc?: Document): boolean {
  const locHost = locationHostname ?? (typeof window !== 'undefined' && window.location ? window.location.hostname : '');
  const hostname = locHost.toLowerCase();

  // 1. Check known local and production hostnames
  if (
    hostname === 'melanote.test' ||
    hostname.endsWith('.melanote.test') ||
    hostname === 'app.melanote.com' ||
    hostname.endsWith('.melanote.com')
  ) {
    return true;
  }

  // 2. Check against configured serverUrl
  if (serverUrl) {
    try {
      const parsed = new URL(serverUrl);
      if (hostname === parsed.hostname.toLowerCase()) {
        return true;
      }
    } catch {}
  }

  // 3. Check DOM markers
  const d = doc ?? (typeof document !== 'undefined' ? document : null);
  if (d) {
    if (
      d.querySelector('meta[name="melanote-app"]') ||
      d.querySelector('meta[name="application-name"][content="Melanote"]') ||
      d.querySelector('meta[name="application-name"][content="LoomBoard"]') ||
      d.querySelector('[data-melanote-canvas]') ||
      d.querySelector('.canvas-viewport') ||
      d.querySelector('[data-page*="board/"]') ||
      d.getElementById('melanote-canvas')
    ) {
      return true;
    }

    const appEl = d.getElementById('app');
    if (appEl && (appEl as HTMLElement).dataset?.page) {
      try {
        const pageData = JSON.parse((appEl as HTMLElement).dataset.page!);
        if (
          pageData.component?.startsWith('board/') ||
          pageData.component === 'welcome' ||
          pageData.url?.startsWith('/boards')
        ) {
          return true;
        }
      } catch {}
    }
  }

  return false;
}

export function parseSrcset(srcset: string): string | null {
  if (!srcset || !srcset.trim()) return null;

  const candidates = srcset.split(',').map((part) => {
    const trimmed = part.trim();
    const [url, descriptor] = trimmed.split(/\s+/);
    let width = 0;
    if (descriptor && descriptor.endsWith('w')) {
      width = parseInt(descriptor.slice(0, -1), 10) || 0;
    } else if (descriptor && descriptor.endsWith('x')) {
      width = (parseFloat(descriptor.slice(0, -1)) || 1) * 1000;
    }
    return { url, width };
  });

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.width - a.width);
  return candidates[0].url || null;
}

export function isValidImageUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('javascript:')) return false;
  if (trimmed.startsWith('data:image/svg+xml')) return false; // Ignore svg data icons
  return trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:image/');
}

export function isValidWebLink(href: string | null | undefined): boolean {
  if (!href) return false;
  const trimmed = href.trim();
  if (
    trimmed.startsWith('javascript:') ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:')
  ) {
    return false;
  }
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    return false;
  }
  // Ignore direct image binary asset URLs (.jpg, .png, etc.) since they are media files, not the item web page
  if (/\.(jpe?g|png|webp|gif|avif|svg)(\?.*)?$/i.test(trimmed)) {
    return false;
  }
  return true;
}

export function findItemUrl(targetEl: HTMLElement, elementsAtPoint?: Element[]): string {
  try {
    // 1. Check if the element itself or any ancestor is an <a> tag
    const directAnchor = targetEl.closest('a') as HTMLAnchorElement | null;
    if (directAnchor && isValidWebLink(directAnchor.href)) {
      return directAnchor.href;
    }

    // 2. Check parents up to 4 levels for a prominent card link
    let curr: HTMLElement | null = targetEl.parentElement;
    for (let i = 0; i < 4 && curr && curr !== document.body && curr !== document.documentElement; i++) {
      if (curr instanceof HTMLAnchorElement && isValidWebLink(curr.href)) {
        return curr.href;
      }
      const anchor = curr.querySelector('a[href]') as HTMLAnchorElement | null;
      if (anchor && isValidWebLink(anchor.href)) {
        return anchor.href;
      }
      curr = curr.parentElement;
    }

    // 3. Check elements under the pointer (e.g. transparent click overlay or anchor beside image)
    if (elementsAtPoint) {
      for (const el of elementsAtPoint) {
        if (el.id === SHADOW_HOST_ID || (el as HTMLElement).closest?.(`#${SHADOW_HOST_ID}`)) {
          continue;
        }
        const anchor = (el as HTMLElement).closest('a') as HTMLAnchorElement | null;
        if (anchor && isValidWebLink(anchor.href)) {
          return anchor.href;
        }
      }
    }
  } catch {
    // Fall back to window.location.href
  }

  return typeof window !== 'undefined' && window.location ? window.location.href : '';
}

export function isElementVisible(el: HTMLElement, rect: DOMRect): boolean {
  if (rect.width < MIN_IMAGE_DIMENSION || rect.height < MIN_IMAGE_DIMENSION) {
    return false;
  }

  const style = window.getComputedStyle(el);
  if (
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    style.opacity === '0' ||
    parseFloat(style.opacity) < 0.1
  ) {
    return false;
  }

  return true;
}

export function extractImageUrlFromElement(el: HTMLElement): { url: string; alt?: string } | null {
  if (el instanceof HTMLImageElement) {
    const bestSrc = parseSrcset(el.srcset) || el.currentSrc || el.src || el.getAttribute('data-src');
    if (isValidImageUrl(bestSrc)) {
      return { url: bestSrc!, alt: el.alt || undefined };
    }
  }

  // Check parent picture element
  if (el.parentElement?.tagName.toLowerCase() === 'picture') {
    const img = el.parentElement.querySelector('img');
    if (img) {
      const bestSrc = parseSrcset(img.srcset) || img.currentSrc || img.src;
      if (isValidImageUrl(bestSrc)) {
        return { url: bestSrc!, alt: img.alt || undefined };
      }
    }
  }

  // Check CSS background-image
  const style = window.getComputedStyle(el);
  const bgImage = style.backgroundImage;
  if (bgImage && bgImage !== 'none') {
    const match = bgImage.match(/url\(["']?([^"']+)["']?\)/);
    if (match && isValidImageUrl(match[1])) {
      return { url: match[1] };
    }
  }

  return null;
}

export function findImageAtPoint(clientX: number, clientY: number, serverUrl?: string): DetectedImage | null {
  // Never detect images on our own website / canvas
  if (isMelanoteSite(serverUrl)) {
    return null;
  }

  const elements = document.elementsFromPoint(clientX, clientY);

  for (const rawEl of elements) {
    const el = rawEl as HTMLElement;

    // Never detect inside extension shadow root; continue to underlying webpage elements
    if (el.id === SHADOW_HOST_ID || el.closest(`#${SHADOW_HOST_ID}`)) {
      continue;
    }

    // Never detect inside our canvas viewport or canvas cards
    if (el.closest('.canvas-viewport') || el.closest('[data-melanote-canvas]')) {
      return null;
    }

    const rect = el.getBoundingClientRect();

    // Check direct image
    if (el instanceof HTMLImageElement) {
      if (isElementVisible(el, rect)) {
        const extracted = extractImageUrlFromElement(el);
        if (extracted) {
          const itemUrl = findItemUrl(el, elements);
          return {
            element: el,
            imageUrl: extracted.url,
            itemUrl,
            rect,
            alt: extracted.alt,
            width: rect.width,
            height: rect.height,
          };
        }
      }
    }

    // Check if element contains an img that fills most of it (e.g. wrapper div on Pinterest/Instagram)
    const childImg = el.querySelector('img');
    if (childImg && childImg instanceof HTMLImageElement) {
      const imgRect = childImg.getBoundingClientRect();
      if (isElementVisible(childImg, imgRect)) {
        const extracted = extractImageUrlFromElement(childImg);
        if (extracted) {
          const itemUrl = findItemUrl(childImg, elements);
          return {
            element: childImg,
            imageUrl: extracted.url,
            itemUrl,
            rect: imgRect,
            alt: extracted.alt,
            width: imgRect.width,
            height: imgRect.height,
          };
        }
      }
    }

    // Check background image on container
    if (rect.width >= MIN_IMAGE_DIMENSION && rect.height >= MIN_IMAGE_DIMENSION && isElementVisible(el, rect)) {
      const extracted = extractImageUrlFromElement(el);
      if (extracted) {
        const itemUrl = findItemUrl(el, elements);
        return {
          element: el,
          imageUrl: extracted.url,
          itemUrl,
          rect,
          width: rect.width,
          height: rect.height,
        };
      }
    }
  }

  return null;
}
