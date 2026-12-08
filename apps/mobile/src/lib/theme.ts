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
}

const dark: Palette = {
  scheme: 'dark',
  background: '#12151C',
  backgroundGradient: ['#1B1530', '#12151C', '#0F1B1C'],
  surface: '#1E2430',
  surfaceRaised: '#283040',
  border: '#2E3542',
  text: '#F4F1EC',
  textMuted: '#A3A6B4',
  accent: '#FF6B5E',
  onAccent: '#14161C',
  teal: '#3FD6B2',
  focus: '#FFFFFF',
  danger: '#FF8A8A',
  dangerSurface: '#3A1F2A',
  successSurface: '#1D3A33',
  shadow: '#000000',
  brandGradient: ['#FF6B5E', '#FF9A6B', '#3FD6B2'],
};

const light: Palette = {
  scheme: 'light',
  background: '#F5EEF7',
  backgroundGradient: ['#FCE4EC', '#EFE6FB', '#DDF6EF'],
  surface: '#FFFFFF',
  surfaceRaised: '#F3EEF7',
  border: '#E6E1EE',
  text: '#14161C',
  textMuted: '#5F6372',
  // A deeper coral, so coral text stays readable on white.
  accent: '#D63E33',
  onAccent: '#FFFFFF',
  teal: '#0F8C70',
  focus: '#14161C',
  danger: '#C62828',
  dangerSurface: '#FDE3E3',
  successSurface: '#DDF6EF',
  shadow: '#7A5A8C',
  brandGradient: ['#FF6B5E', '#FF9A6B', '#3FD6B2'],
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
