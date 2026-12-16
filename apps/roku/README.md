# Couch Club for Roku

The Roku channel, written in BrightScript and SceneGraph (Roku doesn't run React Native). It talks to the same Supabase backend as the iPhone app, website and Apple TV app, so rows, saves, loves, posts and friends are shared.

## What's in it

- **Sign in with your phone**: a QR code and an 8-letter code. The code works at couchclubtv.com/link-tv or in the app under Profile > Link a TV (the `tv-link` function). Email sign-in with a code is the fallback.
- **Home**: a big top pick that follows the focus, then Live sports (your teams first, scores every minute), Continue watching, Watchlist, Popular with friends, Trending movies and shows, and your Watch rows with picks from `row-suggestions`.
- **Title page**: where to watch (your services first), Watch (opens that streaming channel on the Roku), Save, Loved it, Not for me, Done watching, and Tell friends I'm watching.
- **Game page**: score, clock, and the apps it's on.
- **Friends**: friends' posts and the "friends loved" cards. **Search**: titles and moods. **Saved**, and **Profile** with Sign out.
- **Send to TV** from the phone opens the title on the Roku within a few seconds.
- Deep links: `contentId=movie:603` or `contentId=show:1399` opens that title.

Trailers and reels stay on the phone, as on Apple TV.

## Layout

| Path | What it is |
| --- | --- |
| `manifest`, `source/main.brs` | Channel settings and start-up |
| `components/MainScene.*` | Sign-in, the top menu, its pages, and title or game pages on top |
| `components/tasks/` | `DataTask` (every backend call, off the UI thread) and `Api.brs` (REST, functions, auth and the saved session) |
| `components/lib/` | Shared helpers: services and where to watch (`Util.brs`), live sports ranking (`Live.brs`, kept in step with `apps/mobile/src/lib/liveSports.ts`), rows (`Rows.brs`) and the QR encoder (`Qr.brs`) |
| `components/screens/`, `items/`, `widgets/` | Screens, row tiles and feed cards, buttons and the menu |

## Build, check and test

```sh
cd apps/roku
npm install
npm run check     # BrighterScript compile check and lint
npm test          # draws sign-in QR codes in a BrightScript simulator and decodes them
npm run package   # out/couch-club-roku.zip, ready to side-load or package
```

CI builds the zip on every push; download it from the run's artifacts.

## Try it on a Roku

1. Turn on developer mode: on the Roku remote press Home 3 times, Up 2 times, then Right, Left, Right, Left, Right. Note the address it shows (like `http://192.168.1.20`) and pick a developer password.
2. Open that address in a browser on the same Wi-Fi, sign in as `rokudev` with that password, and upload `couch-club-roku.zip`. It installs and opens.

## Publishing on the Roku Channel Store

1. On the Roku, open `http://<roku address>:8080` with telnet and run `genkey` once; keep the password and DevID it prints.
2. On the Roku's developer page, choose Packager, and package the side-loaded channel with that password. This gives a signed `.pkg`.
3. At developer.roku.com, add a public channel, upload the `.pkg`, and fill in the listing (images in `images/`, the privacy policy at couchclubtv.com).

Updates are the same: bump `build_version` (or `minor_version`) in `manifest`, side-load, package with the same key, and upload the new `.pkg`.
