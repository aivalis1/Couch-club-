// The app's entry. Same as expo-router/entry, but the whole app sits inside
// CrashGuard, so a startup error shows on screen instead of closing the app
// (an Apple TV gives no other way to see what went wrong).
import '@expo/metro-runtime';
import { renderRootComponent } from 'expo-router/build/renderRootComponent';

import { CrashGuard } from './src/components/CrashGuard';

renderRootComponent(CrashGuard);
