import { Image } from 'expo-image';
import type { StyleProp, ImageStyle } from 'react-native';

const WORDMARK = require('../../assets/logo-wordmark.png');
const MARK = require('../../assets/logo-mark.png');

/** The Couch Club wordmark (TV and name), for sign-in. Height sets the size. */
export function Wordmark({ height, style }: { height: number; style?: StyleProp<ImageStyle> }) {
  return <Image source={WORDMARK} style={[{ height, aspectRatio: 1200 / 212 }, style]} contentFit="contain" accessibilityLabel="Couch Club" />;
}

/** Just the TV, for headers and the TV's side rail. */
export function LogoMark({ size, style }: { size: number; style?: StyleProp<ImageStyle> }) {
  return <Image source={MARK} style={[{ width: size, height: size * (215 / 240) }, style]} contentFit="contain" accessibilityLabel="Couch Club" />;
}
