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
mkdir -p /tmp/shots; { echo 'let tourSteps = """'; cat .tvsim/tour.txt; echo '"""'; } > .tvsim/uitest/Steps.swift
(cd .tvsim/uitest && xcodegen generate >/dev/null && xcodebuild test -project Tour.xcodeproj -scheme Tour -destination "id=$ID" -resultBundlePath /tmp/tour.xcresult > /tmp/test.log 2>&1); echo "test exit $?"
set +x
xcrun simctl io "$ID" screenshot /tmp/shots/99-end.png
xcrun xcresulttool export attachments --path /tmp/tour.xcresult --output-path /tmp/att
node -e '
const fs=require("fs");const m=JSON.parse(fs.readFileSync("/tmp/att/manifest.json"));
for(const t of m)for(const a of t.attachments){const n=(a.suggestedHumanReadableName||"x").split("_")[0];if(a.exportedFileName.endsWith(".png"))fs.copyFileSync("/tmp/att/"+a.exportedFileName,"/tmp/shots/"+n+".png")}'
grep -vE "^    (cd|export|/)" /tmp/test.log | tail -60 | cut -c1-300
grep -E "^TOUR [a-z]|error:|failed|Failing" /tmp/test.log | head -120
echo "== mock"; tail -20 /tmp/mock.log
echo "== tree"; sed -n '/TOUR-TREE/,/TOUR-END/p' /tmp/test.log | cut -c1-190 | head -260
for f in /tmp/shots/*.png; do sips -Z 960 -s format jpeg -s formatOptions 60 "$f" --out "${f%.png}.jpg" >/dev/null; echo "SHOT $(basename "$f" .png) $(base64 -i "${f%.png}.jpg" | tr -d '\n')"; done
ls /tmp/shots/*.png
exit 0
