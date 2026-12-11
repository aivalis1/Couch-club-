// Expo's default Metro setup, plus one Apple TV change: on TV builds
// (EXPO_TV=1), react-native-safe-area-context is swapped for a plain-View
// stand-in, because its native views close the app on tvOS. See
// src/shims/safe-area-tv.tsx.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

const isTV = process.env.EXPO_TV === '1' || process.env.EXPO_TV === 'true';
if (isTV) {
  const shim = path.resolve(__dirname, 'src/shims/safe-area-tv.tsx');
  const upstream = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    if (platform === 'ios' && moduleName === 'react-native-safe-area-context') {
      return { type: 'sourceFile', filePath: shim };
    }
    return upstream ? upstream(context, moduleName, platform) : context.resolveRequest(context, moduleName, platform);
  };
}

module.exports = config;
