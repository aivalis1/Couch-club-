# Couch Club for Samsung TVs

Samsung TVs run Tizen apps, which are web pages. This app is a small page
(`index.html`) that shows **https://couchclubtv.com** in TV mode, full screen.
The website does the TV work itself (`apps/mobile/src/lib/samsungTv.ts`):
the TV layout from the Apple TV and Fire TV apps, the remote's arrows, OK and
Back, and sign-in with a code from your phone. So every website update is in
the Samsung app at once, with nothing new to submit.

## Try it without a Samsung TV

Open **https://couchclubtv.com/samsung-tv/**: a 1920 x 1080 TV screen running
the app, with a remote. Arrow keys move, Enter is OK, Esc or Backspace is Back.
Any browser can also open **https://couchclubtv.com/?tv=samsung** to see the
TV mode on its own (`?tv=off` turns it off again).

## Build the app file (.wgt)

1. Install Tizen Studio with the TV Extensions, and in its Certificate Manager
   make a **Samsung** certificate (it asks you to sign in with a Samsung account).
2. Package and sign: `tizen package -t wgt -s <certificate profile> -- apps/samsung-tv`
3. Put it on a TV in Developer Mode, or submit it in Samsung Apps TV Seller Office.

Samsung's own TV emulator only runs on Intel computers, so on an Apple Silicon
Mac use the simulator page above.
