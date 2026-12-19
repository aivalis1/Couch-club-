import { Platform, StyleSheet } from 'react-native';

// Two palettes from the Couch Club logo. The phone follows its light or dark
// setting; the TV is always dark.

export interface Palette {
  scheme: 'light' | 'dark';
  /** Solid page colour, behind the gradient. */
  background: string;
  /** The page gradient, top to bottom. */
  backgroundGradient: [string, string, string];
  surface: string;
  surfaceRaised: string;
  border: string;
  text: string;
  textMuted: string;
  /** Coral, for buttons and highlights. */
  accent: string;
  /** Text and icons on the accent colour. */
  onAccent: string;
  teal: string;
  focus: string;
  danger: string;
  dangerSurface: string;
  successSurface: string;
  /** Soft shadow under cards. */
  shadow: string;
  /** For the + button and other gradient fills. */
  brandGradient: [string, string, string];
  /** Frosted see-through fill for chips, pills and secondary buttons. */
  glass: string;
  glassBorder: string;
  /** The floating tab bar. */
  tabBar: string;
}

const dark: Palette = {
  scheme: 'dark',
  // Warm charcoal, with a soft glow at the top of the page.
  background: '#121212',
  backgroundGradient: ['#3A2E28', '#1A1716', '#121212'],
  surface: '#1E1C1B',
  surfaceRaised: '#2A2725',
  border: '#33302D',
  text: '#F4F1EC',
  textMuted: '#A9A39C',
  accent: '#FF6B5E',
  onAccent: '#14161C',
  teal: '#3FD6B2',
  focus: '#FFFFFF',
  danger: '#FF8A7E',
  dangerSurface: '#3A2320',
  successSurface: '#1D3A33',
  shadow: '#000000',
  brandGradient: ['#FF6B5E', '#FF9A6B', '#3FD6B2'],
  glass: 'rgba(255,255,255,0.10)',
  glassBorder: 'rgba(255,255,255,0.16)',
  tabBar: 'rgba(40,36,33,0.94)',
};

const light: Palette = {
  scheme: 'light',
  // Clean white and light grey, with a faint warm cream at the top.
  background: '#F4F4F3',
  backgroundGradient: ['#F7F1EA', '#F6F6F5', '#F2F3F4'],
  surface: '#FFFFFF',
  surfaceRaised: '#EFEFEE',
  border: '#E3E3E1',
  text: '#14161C',
  textMuted: '#5F6372',
  // A deeper coral, so coral text stays readable on white.
  accent: '#D63E33',
  onAccent: '#FFFFFF',
  teal: '#0F8C70',
  focus: '#14161C',
  danger: '#B3261E',
  dangerSurface: '#FBEAE6',
  successSurface: '#DDF3EC',
  shadow: '#1E2430',
  brandGradient: ['#FF6B5E', '#FF9A6B', '#3FD6B2'],
  glass: 'rgba(20,22,28,0.06)',
  glassBorder: 'rgba(20,22,28,0.10)',
  tabBar: 'rgba(255,255,255,0.96)',
};

let current: Palette = dark;

/** Called by the root layout when the phone's setting changes; the app then redraws. */
export function setScheme(scheme: 'light' | 'dark' | null | undefined) {
  current = Platform.isTV || scheme !== 'light' ? dark : light;
}

/** The current palette. Read it during render (the app redraws when the scheme changes). */
export const colors: Palette = new Proxy({} as Palette, {
  get: (_target, key) => current[key as keyof Palette],
});

/**
 * Styles that follow the palette: written like StyleSheet.create, but inside a
 * function so each scheme gets its own sheet. Read them during render.
 */
type Styles = Parameters<typeof StyleSheet.create>[0];

export function themed<S extends Styles>(make: () => S & Styles): Readonly<S> {
  const sheets: Partial<Record<Palette['scheme'], Readonly<S>>> = {};
  return new Proxy({} as Readonly<S>, {
    get: (_target, key) => {
      const sheet = (sheets[current.scheme] ??= StyleSheet.create<S>(make()));
      return sheet[key as keyof S];
    },
  });
}

/** Shadows for posters, cards and buttons, so they sit above the page. */
export const depth = themed(() => ({
  poster: { shadowColor: colors.shadow, shadowOpacity: colors.scheme === 'dark' ? 0.55 : 0.28, shadowRadius: 14, shadowOffset: { width: 0, height: 10 }, elevation: 10 },
  card: { shadowColor: colors.shadow, shadowOpacity: colors.scheme === 'dark' ? 0.45 : 0.14, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 4 },
  button: { shadowColor: colors.accent, shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
}));

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 40 };

/**
 * How the thing the TV remote is on looks, everywhere in the app: filled
 * white with dark writing, a little bigger, with a soft glow, so it stands out
 * from across the room. (A thin outline alone was too hard to see.)
 */
export const tvFocusLook = themed(() => ({
  fill: {
    backgroundColor: colors.focus,
    borderColor: colors.focus,
    transform: [{ scale: 1.08 }],
    shadowColor: colors.focus,
    shadowOpacity: 0.55,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 0 },
    elevation: 12,
  },
  ink: { color: colors.scheme === 'dark' ? '#14161C' : '#FFFFFF' },
}));

/** The writing and icon colour on the TV's white focus fill. */
export const tvFocusInk = () => (colors.scheme === 'dark' ? '#14161C' : '#FFFFFF');
