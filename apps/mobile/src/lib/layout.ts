import { Dimensions, Platform, useWindowDimensions } from 'react-native';

/** A real TV (Apple TV or Google TV), with a remote. */
export const realTV = Platform.isTV;

/** A computer's browser window: wide enough for the TV layout. Decided when the site loads. */
export const wideWeb = Platform.OS === 'web' && Dimensions.get('window').width >= 900;

/**
 * Big-screen layout: the side rail, the full-width hero and larger posters.
 * TVs and computer browsers both get it. Use realTV for remote-only behaviour.
 */
export const bigScreen = realTV || wideWeb;

/** The TV layout is drawn for 1920 wide; a browser sits closer, so 1600 wide fills the window. */
const DESIGN_WIDTH = 1600;
let zoom = 1;

function applyZoom() {
  const root = document.getElementById('root');
  if (!root) return;
  zoom = Math.min(1.25, Math.max(0.6, window.innerWidth / DESIGN_WIDTH));
  root.style.setProperty('zoom', String(zoom));
  root.style.width = `${window.innerWidth / zoom}px`;
  root.style.height = `${window.innerHeight / zoom}px`;
}

if (wideWeb && typeof window !== 'undefined') {
  applyZoom();
  window.addEventListener('resize', applyZoom);
}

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
