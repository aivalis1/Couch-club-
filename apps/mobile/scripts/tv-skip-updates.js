// Runs on Expo's build servers before installing (eas-build-pre-install).
// The Apple TV app doesn't use over-the-air updates (they're off in
// app.config.js), so it leaves expo-updates out of the native build. That also
// drops ReachabilitySwift, whose download from cdn.jsdelivr.net has been
// failing on Expo's servers. It leaves expo-notifications out too: the TV apps
// don't show message notifications. Phone builds are untouched.
const fs = require('fs');
const path = require('path');

if (process.env.EXPO_TV !== '1') process.exit(0);
const file = path.join(__dirname, '..', 'package.json');
const pkg = JSON.parse(fs.readFileSync(file, 'utf8'));
pkg.expo = pkg.expo || {};
pkg.expo.autolinking = pkg.expo.autolinking || {};
const exclude = new Set([...(pkg.expo.autolinking.exclude || []), 'expo-updates', 'expo-notifications']);
pkg.expo.autolinking.exclude = [...exclude];
fs.writeFileSync(file, JSON.stringify(pkg, null, 2) + '\n');
console.log('TV build: leaving expo-updates and expo-notifications out of autolinking');
