// Adds settings on top of app.json.
//
// WEB_BASE_URL is the folder the website is served from, such as /Couch-club-
// on GitHub Pages. Leave it unset to serve from the site root.
//
// EXPO_TV=1 builds the Apple TV app instead of the iPhone one. It has its own
// bundle ID, so its signing profile never replaces the iPhone app's on Expo
// (Expo keeps one profile per bundle ID), and it leaves out Sign in with Apple,
// which the TV signs in without. The same switch builds the Android TV app for
// Fire TV and Google TV, under its own package name (app.couchclub.tv), so it
// lists in the Amazon Appstore apart from any Android phone app.
//
// The TV app has its own version number, TV_VERSION. Raise it, not the one in
// app.json, for a TV release: over-the-air updates only reach iPhones whose
// version matches app.json, so raising that without a new iPhone app would cut
// every iPhone off from updates. TVs get no over-the-air updates at all, so
// each TV change needs a new build, and after a release Apple takes only a
// higher number.
const TV_VERSION = '1.0.3';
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
    // No Sign in with Apple, and no notifications: expo-notifications is left
    // out of the TV builds (scripts/tv-skip-updates.js).
    .filter((p) => p !== 'expo-apple-authentication' && p !== 'expo-notifications')
    .map((p) =>
      p === '@react-native-tvos/config-tv'
        ? [p, { appleTVImages: tvImages, androidTVBanner: './assets/android-tv/banner.png', androidTVRequired: true }]
        : p,
    );
}

module.exports = ({ config }) => ({
  ...config,
  ...(isTV
    ? {
        version: TV_VERSION,
        ios: { ...config.ios, bundleIdentifier: 'app.couchclub.tv', usesAppleSignIn: false, supportsTablet: false },
        // Fire TV and Google TV. A TV has no photos to pick from, so the photo
        // permission the phone asks for is left out.
        android: {
          ...config.android,
          package: 'app.couchclub.tv',
          blockedPermissions: ['android.permission.READ_MEDIA_IMAGES', 'android.permission.READ_EXTERNAL_STORAGE', 'android.permission.WRITE_EXTERNAL_STORAGE', 'android.permission.RECORD_AUDIO', 'android.permission.CAMERA', 'android.permission.SYSTEM_ALERT_WINDOW'],
        },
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
