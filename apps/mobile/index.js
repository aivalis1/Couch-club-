// The app's entry. CrashGuard loads first and on its own, then loads Expo and
// the routes inside itself, so an error anywhere during startup shows on
// screen instead of closing the app (an Apple TV gives no other way to see
// what went wrong).
import { AppRegistry, Platform } from 'react-native';

import { CrashGuard } from './src/components/CrashGuard';

if (process.env.EXPO_PUBLIC_TV_PROBE === '1') {
  // Test build: only a line of text, to tell a native startup crash from one in the app.
  const { ProbeScreen } = require('./src/components/ProbeScreen');
  AppRegistry.registerComponent('main', () => ProbeScreen);
} else if (Platform.OS === 'web') {
  require('@expo/metro-runtime');
  require('expo').registerRootComponent(CrashGuard);
} else {
  AppRegistry.registerComponent('main', () => CrashGuard);
}
