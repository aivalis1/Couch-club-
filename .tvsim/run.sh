set -x
ROOT=$PWD
APP=$(ls -d .tvsim/app/*.app)
(cd apps/mobile && npx expo export:embed --platform ios --dev false --reset-cache --entry-file index.js --bundle-output /tmp/main.jsbundle --assets-dest "$ROOT/$APP" 2>&1 | tail -5)
cp /tmp/main.jsbundle "$APP/main.jsbundle"
node .tvsim/mock.js > /tmp/mock.log 2>&1 &
RT=$(xcrun simctl list runtimes | grep -i tvos | tail -1 | sed 's/.* - //')
ID=$(xcrun simctl create tour com.apple.CoreSimulator.SimDeviceType.Apple-TV-1080p "$RT" || xcrun simctl list devices available | grep 'Apple TV' | head -1 | grep -oE '[0-9A-F-]{36}')
xcrun simctl boot "$ID"; xcrun simctl bootstatus "$ID" -b | tail -1
codesign --force --deep -s - "$APP"
xcrun simctl install "$ID" "$APP"
mkdir -p /tmp/shots; cp .tvsim/tour.txt /tmp/tour.txt
(cd .tvsim/uitest && xcodegen generate >/dev/null && xcodebuild test -project Tour.xcodeproj -scheme Tour -destination "id=$ID" > /tmp/test.log 2>&1); echo "test exit $?"
set +x
grep -E "^TOUR [a-z]|error:|failed|Failing" /tmp/test.log | head -120
echo "== mock"; tail -20 /tmp/mock.log
echo "== tree"; sed -n '/TOUR-TREE/,/TOUR-END/p' /tmp/test.log | cut -c1-190 | head -260
for f in /tmp/shots/*.png; do sips -Z 960 -s format jpeg -s formatOptions 60 "$f" --out "${f%.png}.jpg" >/dev/null; echo "SHOT $(basename "$f" .png) $(base64 -i "${f%.png}.jpg" | tr -d '\n')"; done
ls /tmp/shots/*.png
