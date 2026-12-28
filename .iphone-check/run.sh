#!/bin/bash
# Temporary: opens the app five times in a simulator, printing what happened and small screenshots.
APP=$1
xcrun simctl list runtimes | grep iOS
ID=$(xcrun simctl list devices available -j | python3 -c "import json,sys; d=json.load(sys.stdin)['devices']; print([x['udid'] for k in sorted(d) if 'iOS' in k for x in d[k] if x['name'].startswith('iPhone')][-1])")
xcrun simctl boot "$ID"; xcrun simctl bootstatus "$ID"
xcrun simctl install "$ID" "$APP"
xcrun simctl spawn "$ID" log stream --level debug --style compact --predicate 'eventMessage CONTAINS "PROBE" OR (process == "CouchClub" AND messageType == error)' > app.log 2>&1 &
LOG=$!
for n in 0 1 2 3 4; do
  xcrun simctl launch --terminate-running-process "$ID" app.couchclub
  sleep "${WAIT:-25}"; xcrun simctl io "$ID" screenshot "shot-$n-a.png"
  sleep 15; xcrun simctl io "$ID" screenshot "shot-$n-b.png"
done
kill $LOG
grep PROBE app.log | cut -c1-400
echo "--- errors"; grep -v PROBE app.log | cut -c1-260 | head -80
for f in shot-*.png; do
  sips -Z 700 -s format jpeg -s formatOptions 45 "$f" --out "${f%.png}.jpg" > /dev/null
  echo "SHOT ${f%.png}"; base64 -i "${f%.png}.jpg" | fold -w 4000; echo "ENDSHOT"
done
