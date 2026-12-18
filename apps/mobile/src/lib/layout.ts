import { Dimensions, Platform, useWindowDimensions } from 'react-native';

/** A real TV (Apple TV, Fire TV, Google TV, or the website on a Samsung TV), with a remote. */
export const realTV = Platform.isTV;

/** An Apple TV. */
export const appleTV = realTV && Platform.OS === 'ios';

/** An Android TV: Fire TV or Google TV. */
export const androidTV = realTV && Platform.OS === 'android';

/** How the TV opens streaming apps (see watchUrls): false off a TV. */
export const tvLinks: boolean | 'android' = androidTV ? 'android' : realTV;

/** A computer's browser window: wide enough for the TV layout. Decided when the site loads. */
export const wideWeb = Platform.OS === 'web' && !Platform.isTV && Dimensions.get('window').width >= 900;

/**
 * Big-screen layout: the side rail, the full-width hero and larger posters.
 * TVs and computer browsers both get it. Use realTV for remote-only behaviour.
 */
export const bigScreen = realTV || wideWeb;

/** The website's layout: a computer's browser, and the TV (which looks like the website). */
export const siteLayout = wideWeb || realTV;

/**
 * The TV layout is drawn for a room-sized screen, so a browser shows it smaller.
 * It shrinks with narrow windows but never grows past MAX_ZOOM, so widening the
 * window adds space around the page instead of making everything bigger.
 */
const DESIGN_WIDTH = 1600;
const MAX_ZOOM = 0.8;
/**
 * On a TV the whole app is drawn larger, so it reads from the couch like the
 * streaming apps do: about 1370 of the app's units across the screen. The
 * Apple TV is 1920 points wide (a zoom of 1.4); a Fire TV or Google TV is
 * usually 960 wide in Android's units, so the app is drawn smaller there to
 * come out the same size.
 */
const TV_CANVAS_WIDTH = 1370;
function tvZoom() {
  const { width, height } = Dimensions.get('window');
  const across = Math.max(width, height);
  return across > 0 ? across / TV_CANVAS_WIDTH : 1.4;
}
export const TV_ZOOM = realTV ? tvZoom() : 1;
let zoom = realTV ? TV_ZOOM : 1;

/**
 * On a computer the page sits in a centred column at most this wide (in the
 * app's own units: about 1150 browser pixels), like a news feed. The top bar
 * and background still run edge to edge.
 */
export const PAGE_MAX = 1440;

/** Centres a screen's content in the page column on a computer; nothing elsewhere. */
export const pageColumn = siteLayout ? ({ width: '100%', maxWidth: PAGE_MAX, alignSelf: 'center' } as const) : {};

/** The Friends feed is narrower still, like a social feed (about 680 browser pixels). */
export const FEED_MAX = 850;
export const feedColumn = siteLayout ? ({ width: '100%', maxWidth: FEED_MAX, alignSelf: 'center' } as const) : {};

function applyZoom() {
  const root = document.getElementById('root');
  if (!root) return;
  zoom = Math.min(MAX_ZOOM, Math.max(0.6, window.innerWidth / DESIGN_WIDTH));
  root.style.setProperty('zoom', String(zoom));
  root.style.width = `${window.innerWidth / zoom}px`;
  root.style.height = `${window.innerHeight / zoom}px`;
}

if (wideWeb && typeof window !== 'undefined') {
  applyZoom();
  window.addEventListener('resize', applyZoom);
}

/** How much the page is scaled on a computer (1 elsewhere). */
export const pageZoom = () => zoom;

/** Window size in the app's own units (it differs from the browser's when the page is scaled). */
export function useScreen() {
  const { width, height } = useWindowDimensions();
  return { width: width / zoom, height: height / zoom };
}

/**
 * Big screens open on Home (Watch). Friends sends you there the first time
 * only, so once you have seen Home, the Friends tab opens normally.
 */
export const landing = { onHome: false };
