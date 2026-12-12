// Adds settings on top of app.json.
//
// WEB_BASE_URL is the folder the website is served from, such as /Couch-club-
// on GitHub Pages. Leave it unset to serve from the site root.
//
// EXPO_TV=1 builds the Apple TV app instead of the iPhone one. It has its own
// bundle ID, so its signing profile never replaces the iPhone app's on Expo
// (Expo keeps one profile per bundle ID), and it leaves out Sign in with Apple,
// which the TV signs in without.
const isTV = process.env.EXPO_TV === '1' || process.env.EXPO_TV === 'true';

const tvImages = {
  iconSmallLayers: { front: './assets/tv/icon-small-front.png', back: './assets/tv/icon-small-back.png' },
  iconSmall2xLayers: { front: './assets/tv/icon-small@2x-front.png', back: './assets/tv/icon-small@2x-back.png' },
  iconLayers: { front: './assets/tv/icon-front.png', back: './assets/tv/icon-back.png' },
  topShelf: './assets/tv/top-shelf.png',
  topShelf2x: './assets/tv/top-shelf@2x.png',
  topShelfWide: './assets/tv/top-shelf-wide.png',
  topShelfWide2x: './assets/tv/top-shelf-wide@2x.png',
};

function tvPlugins(plugins) {
  return plugins
    .filter((p) => p !== 'expo-apple-authentication')
    .map((p) => (p === '@react-native-tvos/config-tv' ? [p, { appleTVImages: tvImages }] : p));
}

module.exports = ({ config }) => ({
  ...config,
  ...(isTV
    ? {
        ios: { ...config.ios, bundleIdentifier: 'app.couchclub.tv', usesAppleSignIn: false, supportsTablet: false },
        plugins: tvPlugins(config.plugins),
        // Over-the-air updates are off on the TV for now: the TV app closed at
        // launch, and this takes expo-updates out of the startup path.
        updates: { ...config.updates, enabled: false },
        // react-native-screens' experimental synchronous updates, which
        // expo-router turns on, close the app on tvOS.
        extra: { ...config.extra, router: { ...config.extra?.router, disableSynchronousScreensUpdates: true } },
      }
    : {}),
  experiments: {
    ...config.experiments,
    ...(process.env.WEB_BASE_URL ? { baseUrl: process.env.WEB_BASE_URL } : {}),
  },
});
