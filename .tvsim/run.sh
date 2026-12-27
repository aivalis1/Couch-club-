set -x
ROOT=$PWD
APP=$(ls -d .tvsim/app/*.app)
(cd apps/mobile && npx expo export:embed --platform ios --dev false --reset-cache --entry-file index.js --bundle-output /tmp/main.jsbundle --assets-dest "$ROOT/$APP" 2>&1 | tail -5)
cp /tmp/main.jsbundle "$APP/main.jsbundle"
node .tvsim/mock.js >> /tmp/mock.log 2>&1 &
RT=$(xcrun simctl list runtimes | grep -i tvos | tail -1 | sed 's/.* - //')
ID=$(xcrun simctl create tour com.apple.CoreSimulator.SimDeviceType.Apple-TV-1080p "$RT" || xcrun simctl list devices available | grep 'Apple TV' | head -1 | grep -oE '[0-9A-F-]{36}')
xcrun simctl boot "$ID"; xcrun simctl bootstatus "$ID" -b | tail -1
codesign --force --deep -s - "$APP"
xcrun simctl install "$ID" "$APP"
mkdir -p /tmp/shots; { echo 'let tourSteps = """'; cat .tvsim/tour.txt; echo '"""'; } > .tvsim/uitest/Steps.swift
K=0
say() { K=$((K+1)); echo "$K|$1|$2" > /tmp/cmd; echo "-- $1 $2" >> /tmp/mock.log; sleep 6; xcrun simctl io "$ID" screenshot "/tmp/shots/$3.png" 2>/dev/null; }
xcrun simctl launch "$ID" app.couchclub.tv; sleep 25
xcrun simctl io "$ID" screenshot /tmp/shots/a0-launch.png
say go / a1-friends
say seg groups a2-groups
say go /group/g1 a5-group
xcrun simctl terminate "$ID" app.couchclub.tv
: > /tmp/cmd
echo "== mock a"; cat /tmp/mock.log | head -220
for try in 1 2 3; do
  rm -rf /tmp/tour.xcresult
  (cd .tvsim/uitest && xcodegen generate >/dev/null && xcodebuild test -project Tour.xcodeproj -scheme Tour -destination "id=$ID" -resultBundlePath /tmp/tour.xcresult > /tmp/test.log 2>&1); E=$?; echo "test exit $E try $try"
  [ $E = 0 ] && break
  C=$(ls -t ~/Library/Logs/DiagnosticReports/Tour-Runner*.ips 2>/dev/null | head -1)
  [ -n "$C" ] && python3 -c 'import json,sys
t=open(sys.argv[1]).read().split("\n",1)[1]; d=json.loads(t); print("CRASHINFO",d.get("exception"),d.get("termination"),d.get("asi"),str(d.get("lastExceptionBacktrace"))[:600]); th=d["threads"][d.get("faultingThread",0)]["frames"][:14]; print([f.get("symbol") for f in th])' "$C"
done
set +x
xcrun simctl io "$ID" screenshot /tmp/shots/99-end.png
xcrun xcresulttool export attachments --path /tmp/tour.xcresult --output-path /tmp/att
node -e '
const fs=require("fs");const m=JSON.parse(fs.readFileSync("/tmp/att/manifest.json"));
for(const t of m)for(const a of t.attachments){const n=(a.suggestedHumanReadableName||"x").split("_")[0];if(a.exportedFileName.endsWith(".png"))fs.copyFileSync("/tmp/att/"+a.exportedFileName,"/tmp/shots/"+n+".png")}'
grep -vE "^    (cd|export|/)" /tmp/test.log | grep -vE 'builtin|^Copy|^$' | tail -45 | cut -c1-300
grep -E "^TOUR [a-z]|error:|failed|Failing" /tmp/test.log | head -220
for c in $(ls -t ~/Library/Logs/DiagnosticReports/*.ips 2>/dev/null | head -4); do echo "CRASH $c"; done
echo "== mock"; tail -60 /tmp/mock.log
echo "== tree"; sed -n '/TOUR-TREE/,/TOUR-END/p' /tmp/test.log | cut -c1-190 | head -260
for f in /tmp/shots/*.png; do sips -Z 960 -s format jpeg -s formatOptions 60 "$f" --out "${f%.png}.jpg" >/dev/null; echo "SHOT $(basename "$f" .png) $(base64 -i "${f%.png}.jpg" | tr -d '\n')"; done
ls /tmp/shots/*.png
exit 0
