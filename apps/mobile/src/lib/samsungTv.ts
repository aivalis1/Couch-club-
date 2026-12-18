// The Samsung TV app. Samsung TVs (Tizen) run apps written for the web, so
// the Samsung app is this website opened in TV mode: the same TV layout as the
// Apple TV and Fire TV apps, driven by the remote's arrows, OK and Back.
//
// This file is the first thing index.js loads, so the TV switch below is in
// place before any screen reads Platform.isTV. It does nothing on phones, on
// the native TV apps, or on the website in an ordinary browser.
//
// TV mode turns on when the browser is a Samsung TV's (its user agent says
// Tizen), or when the page is opened with ?tv=samsung, which is what the
// Samsung TV simulator (public/samsung-tv/) does.
import { BackHandler, Platform } from 'react-native';

const KEY = 'couchclub.samsungTv';

function detect(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    if (/Tizen/i.test(navigator.userAgent)) return true;
    const flag = new URLSearchParams(window.location.search).get('tv');
    if (flag === 'samsung') sessionStorage.setItem(KEY, '1');
    if (flag === 'off') sessionStorage.removeItem(KEY);
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

/** True when the website is running as the Samsung TV app (or in its simulator). */
export const samsungTV = detect();

type TizenGlobal = {
  application?: { getCurrentApplication(): { exit(): void }; launchAppControl?: (...args: unknown[]) => void; launch?: (id: string, ok?: () => void, fail?: (e: unknown) => void) => void };
  tvinputdevice?: { registerKey(name: string): void };
};
const tizen = (): TizenGlobal | undefined => (globalThis as { tizen?: TizenGlobal }).tizen;

/** Leaves the app (on a real Samsung TV; the simulator just says so). */
export function exitTvApp() {
  const t = tizen();
  if (t?.application) t.application.getCurrentApplication().exit();
  else window.parent?.postMessage({ couchClubTv: 'exit' }, '*');
}

/**
 * Samsung app ids of the big streaming apps, for the Watch button. These are
 * the ids Samsung's own docs and app store pages use; an app that isn't
 * installed simply fails to open and the next choice is tried.
 */
const SAMSUNG_APPS: Record<string, string> = {
  netflix: '3201907018807',
  youtube: '111299001912',
  prime: '3201910019365',
  disney: '3201901017640',
  hulu: '3201601007625',
  max: '3202301029760',
  apple: '3201807016597',
  peacock: '3202006020991',
  paramount: '3201710015037',
};

/** Opens a streaming service's app on the TV. Returns false when it can't. */
export function openSamsungApp(serviceId: string | undefined, serviceName: string): Promise<boolean> {
  const id = serviceId ? SAMSUNG_APPS[serviceId] : undefined;
  const t = tizen();
  if (!t?.application?.launch) {
    // The simulator: say what a real TV would do.
    window.parent?.postMessage({ couchClubTv: 'open-app', name: serviceName, id }, '*');
    return Promise.resolve(!!id);
  }
  if (!id) return Promise.resolve(false);
  return new Promise((resolve) => t.application!.launch!(id, () => resolve(true), () => resolve(false)));
}

if (samsungTV) setUpSamsungTv();

function setUpSamsungTv() {
  // Every screen now takes the TV layout and TV behaviour.
  (Platform as { isTV?: boolean }).isTV = true;
  document.documentElement.classList.add('samsung-tv');

  // The screens put the remote back where it was with requestTVFocus.
  (HTMLElement.prototype as unknown as { requestTVFocus(): void }).requestTVFocus = function (this: HTMLElement) {
    focusInside(this) || this.focus();
  };

  // The remote's Back button: the open screen goes back, and on the first
  // screen it leaves the app, as Samsung asks apps to.
  const handlers: (() => boolean | null | undefined)[] = [];
  Object.assign(BackHandler, {
    addEventListener(_event: string, handler: () => boolean | null | undefined) {
      handlers.push(handler);
      return { remove: () => handlers.splice(handlers.indexOf(handler) >>> 0, 1) };
    },
    exitApp: exitTvApp,
  });
  const goBack = () => {
    for (let i = handlers.length - 1; i >= 0; i--) if (handlers[i]()) return;
    exitTvApp();
  };

  try {
    // Play/pause keys (the arrows, OK and Back always reach the app).
    for (const k of ['MediaPlayPause', 'MediaPlay', 'MediaPause']) tizen()?.tvinputdevice?.registerKey(k);
  } catch {
    // Not on a real TV.
  }

  // Which way each remote key moves.
  const DIRS: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  const DIR_CODES: Record<number, Dir> = { 38: 'up', 40: 'down', 37: 'left', 39: 'right' };

  window.addEventListener(
    'keydown',
    (e) => {
      const active = document.activeElement as HTMLElement | null;
      const typing = !!active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA');
      if (e.keyCode === 10009 || e.key === 'XF86Back' || e.key === 'GoBack' || e.key === 'BrowserBack' || e.key === 'Escape' || (e.key === 'Backspace' && !typing)) {
        e.preventDefault();
        e.stopPropagation();
        if (typing) active!.blur();
        else goBack();
        return;
      }
      const dir = DIRS[e.key] ?? DIR_CODES[e.keyCode];
      if (dir) {
        // In a text box, left and right move along the text until its ends.
        if (typing && (dir === 'left' || dir === 'right')) {
          const input = active as HTMLInputElement;
          const end = dir === 'left' ? input.selectionStart === 0 : input.selectionEnd === input.value.length;
          if (!end) return;
        }
        e.preventDefault();
        move(dir);
        return;
      }
      if ((e.key === 'Enter' || e.keyCode === 13) && active && !typing && active !== document.body) {
        // OK presses whatever the remote is on (once: the page's own Enter handling is skipped).
        e.preventDefault();
        e.stopPropagation();
        active.click();
      }
    },
    true,
  );

  // Remember the last thing used in each row, so coming back to a row lands on it.
  document.addEventListener('focusin', (e) => {
    const target = e.target as HTMLElement;
    for (let el = target.parentElement; el; el = el.parentElement) {
      if (el.dataset.tvGuide !== undefined) (el as GuideEl).__tvLast = target;
    }
    scrollIntoSight(target);
  });

  // When a screen opens, put the remote on its first button, as a TV does.
  let lastTop: Element | null = null;
  const settle = () => {
    const top = topScreen();
    if (top !== lastTop) {
      lastTop = top;
      if (!visible(document.activeElement as HTMLElement)) focusInside(top ?? document.body);
    } else if (!visible(document.activeElement as HTMLElement)) {
      focusInside(top ?? document.body);
    }
  };
  setInterval(settle, 400);
}

type Dir = 'up' | 'down' | 'left' | 'right';
type GuideEl = HTMLElement & { __tvLast?: HTMLElement };

const FOCUSABLE = '[tabindex="0"], button:not([disabled]), input:not([disabled]), textarea, a[href]';

/** The screen on top: the TV stack draws every screen, with the ones below see-through. */
function topScreen(): HTMLElement | null {
  const screens = Array.from(document.querySelectorAll<HTMLElement>('[data-tv-screen="top"]'));
  return screens[screens.length - 1] ?? null;
}

function visible(el: HTMLElement | null): el is HTMLElement {
  if (!el || el === document.body || !el.isConnected) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  for (let p: HTMLElement | null = el; p; p = p.parentElement) {
    const s = getComputedStyle(p);
    if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return false;
    if (p.dataset.tvScreen === 'below') return false;
  }
  return true;
}

function candidates(root: ParentNode = topScreen() ?? document): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => el.getAttribute('aria-disabled') !== 'true' && visible(el),
  );
}

/** Puts the remote on the first thing in an area (or on what it was last on there). */
function focusInside(root: HTMLElement): boolean {
  const last = (root as GuideEl).__tvLast;
  if (last && visible(last) && root.contains(last)) {
    last.focus({ preventScroll: true });
    return true;
  }
  const preferred = root.querySelector<HTMLElement>('[data-tv-preferred="true"]');
  const list = candidates(root);
  const first = preferred && visible(preferred) ? preferred : list.sort((a, b) => {
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    return ra.top - rb.top || ra.left - rb.left;
  })[0];
  if (!first) return false;
  first.focus({ preventScroll: true });
  return true;
}

/**
 * Moves the remote to the nearest thing in that direction: straight ahead
 * first, then the closest one off to the side.
 */
function move(dir: Dir) {
  const current = document.activeElement as HTMLElement | null;
  if (!visible(current)) {
    focusInside(topScreen() ?? document.body);
    return;
  }
  const from = current.getBoundingClientRect();
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const el of candidates()) {
    if (el === current || el.contains(current) || current.contains(el)) continue;
    const to = el.getBoundingClientRect();
    let gap: number;
    let side: number;
    if (dir === 'right' || dir === 'left') {
      gap = dir === 'right' ? to.left - from.right : from.left - to.right;
      const centre = dir === 'right' ? to.left + to.width / 2 > from.left + from.width / 2 : to.left + to.width / 2 < from.left + from.width / 2;
      if (gap < -from.width / 2 || !centre) continue;
      side = Math.max(0, Math.max(from.top, to.top) - Math.min(from.bottom, to.bottom));
      // Sideways only moves along the same row, as on other TVs.
      if (side > from.height / 2) continue;
      gap = Math.max(gap, 0) + side * 4;
    } else {
      gap = dir === 'down' ? to.top - from.bottom : from.top - to.bottom;
      const centre = dir === 'down' ? to.top + to.height / 2 > from.top + from.height / 2 : to.top + to.height / 2 < from.top + from.height / 2;
      if (gap < -from.height / 2 || !centre) continue;
      side = Math.max(0, Math.max(from.left, to.left) - Math.min(from.right, to.right));
      const offset = Math.abs(to.left + to.width / 2 - (from.left + from.width / 2));
      gap = Math.max(gap, 0) * 2 + side + offset * 0.2;
    }
    if (gap < bestScore) {
      bestScore = gap;
      best = el;
    }
  }
  if (!best) return;
  // Moving into a row from outside it lands where you were last in that row.
  for (let el = best.parentElement; el; el = el.parentElement) {
    if (el.dataset.tvGuide !== undefined && !el.contains(current)) {
      const last = (el as GuideEl).__tvLast;
      if (last && last !== best && visible(last)) {
        const r = last.getBoundingClientRect();
        // Only when that spot is on screen, so the row doesn't jump.
        if (r.right > 0 && r.left < window.innerWidth) best = last;
      }
      break;
    }
  }
  best.focus({ preventScroll: true });
}

/** Scrolls just enough to show what the remote is on, with a little room around it. */
function scrollIntoSight(el: HTMLElement) {
  const margin = 80;
  for (let p = el.parentElement; p; p = p.parentElement) {
    const s = getComputedStyle(p);
    const r = el.getBoundingClientRect();
    const box = p.getBoundingClientRect();
    if (/(auto|scroll)/.test(s.overflowX) && p.scrollWidth > p.clientWidth) {
      const scale = box.width / p.offsetWidth || 1;
      if (r.left < box.left + margin) p.scrollBy({ left: (r.left - box.left - margin) / scale, behavior: 'smooth' });
      else if (r.right > box.right - margin) p.scrollBy({ left: (r.right - box.right + margin) / scale, behavior: 'smooth' });
    }
    if (/(auto|scroll)/.test(s.overflowY) && p.scrollHeight > p.clientHeight) {
      const scale = box.height / p.offsetHeight || 1;
      const room = Math.min(margin * 2, box.height / 4);
      if (r.top < box.top + room) p.scrollBy({ top: (r.top - box.top - room) / scale, behavior: 'smooth' });
      else if (r.bottom > box.bottom - room) p.scrollBy({ top: (r.bottom - box.bottom + room) / scale, behavior: 'smooth' });
    }
  }
}
