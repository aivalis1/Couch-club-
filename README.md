# Couch Club

A TV and movie companion app: a customizable TV-style home board, a watch journal, and group spaces for recommending shows to friends. One Expo codebase targets iPhone, Apple TV, Android phones and Google TV.

Couch Club is **completely free**: every feature is unlocked for everyone, with no subscription, paywall or usage limits. It runs on free tiers: Supabase for the backend, TMDB for titles and where-to-watch, TheSportsDB for sports, and Claude Haiku for AI shelves.

## Repository layout

| Path | What it is |
| --- | --- |
| `apps/mobile` | The Expo app (React Native with `react-native-tvos`, Expo Router) |
| `apps/samsung-tv` | The Samsung TV (Tizen) app: the website in TV mode. Try it at couchclubtv.com/samsung-tv/ |
| `supabase/migrations` | Database schema and row-level security |
| `supabase/functions` | Edge Functions; `_shared/providers` holds the data-source adapters |
| `supabase/tests` | Access-rule tests that run on plain Postgres 16 |

## Phase 0 status

- Home board with the Up next hero and poster rows, using sample data; posters grow and outline under TV remote focus.
- Database schema for users, catalog, board, journal, groups and drops, sports, notifications, moderation and privacy requests, with row-level security on every user table.
- No plan limits: anyone can create as many categories, shelves, shelf rules and groups as they like.
- TMDB and JustWatch credit on the home screen, as TMDB's free API terms require.
- Provider adapters for TMDB (search, details, where to watch) and TheSportsDB (teams, upcoming games), behind provider-neutral interfaces.
- A `title-search` Edge Function so the TMDB key stays on the server.

## Phase 1 status

- **Sign-in**: email sign-in code on phones and TVs (no password to type with a remote), plus Sign in with Apple on iPhone and Continue with Google on phones. Signed-out people land on the sign-in screen; Account has sign out.
- **Live title search**: results appear as you type, through the `title-search` function, with posters from TMDB.
- **Your own shelves**: make categories and shelves, rename, reorder and delete them, add titles from search and reorder or remove them. The home board shows your real shelves, on phone and TV.
- Adding a title saves it to the shared catalog through the `catalog-import` function, which fetches the details from TMDB itself, so the app can never write catalog data directly.
- Without Supabase keys the app still runs in demo mode with the sample board.

## New design: stage 1 (Watch)

The app now follows the design preview. The phone has four tabs, **Friends**, **Watch**, **Search** and **Saved**, and opens on Friends.

- **Watch rows**: name a row ("Murder mysteries"), put it under a chip ("Nerdy docs"), and tick a few shows and films you loved that fit it. The row then fills with watch-next picks based on those, from TMDB's recommendations. Edit a row any time: add more shows and films (they show first in the row and teach its picks), take some off, rename it or delete it. Any title page also has **Add to row**, to put it on any of your rows. Under the hood a chip is a category, a row is a shelf, and the loved titles are its shelf items.
- **Title page**: where to watch (your services first), the trailer, and **Save**, **Loved it** (which also teaches the row you came from), **Not for me** (never suggested again) and **Share**. **Copy title** puts the name on the clipboard in one tap, to paste into Netflix or any app's search, or on an Apple TV through the iPhone's remote keyboard (`src/lib/copyText.ts`, no new native code). The picture shows whole, with the description right under it; on a TV and the website they sit on the left and the buttons on the right, and on a TV only the buttons scroll.
- **Saved**: what you saved, and what you loved.
- **Profile**: a profile photo and name for the feed, **My services** (ticks only, no logins), and sign out.
- New Edge Functions: `row-suggestions`, `row-starters` (titles that fit a row's name, from TMDB keywords) and `title-info` (details, where to watch and trailer in one call).

**Fresh picks every day**: each of your own Watch rows keeps most of its picks, and every day five of them rest while five new picks take their places, the same on your phone, the website and the TV. Picks stay on the row's theme (a Horror row only gets horror, from the genres its loved titles share). New picks favour titles friends loved lately, then new releases from this year or last. Anything you've saved, watched, loved or started, or put on another row, is left out, and the row's own titles move to the end. (`row-suggestions` takes `day` and `friendLoved`.)

**Picks match what the row is about**: genres alone are too broad (a Nature row of documentaries used to get any documentary), so `row-suggestions` also takes the row's `name` and `chip`. A name it knows (Nature, World War 2, Political, Travel, Christmas, Horror, Murder mysteries and more, in `_shared/topics.ts`) means every pick must be about that, by its title, description or TMDB keywords, and popular titles tagged with it fill the row. App builds that don't send the name get the topic most of the row's loved titles share. Other names go by genre, as before.

**English by default**: TMDB's popularity is worldwide, so lists sorted by it fill with Korean, Japanese and Chinese titles. Row picks, the ideas when making a row, trending and mood search only bring titles first made in English or the country's own language (`_shared/languages.ts`). A row can still ask for others by its name (K-dramas, Anime, Bollywood, Foreign films), and a language most of its loved titles are in counts too. A row named for a plain genre (Comedy, Action, Romance) gets that genre, films and shows, whatever its loved titles are. `languages.test.ts` fails if a function that suggests titles skips the language rule, so anything new that suggests titles has to use it.

**Trending changes daily too**: Trending movies and Trending shows keep most of the week's top 20 in order, and each day five of them rest while five titles from further down the week's list take their places. Anything you've saved, watched, loved, started or turned down is left out. (`trending` takes `day`.)

**Refresh on rows**: your Watch rows and the Trending movies and Trending shows rows each have a **Refresh** button. It swaps in new picks, never ones the row has already shown, nothing already on one of your rows, and nothing you've saved, watched or turned down. Keep tapping and it digs further: a second page of recommendations for what you loved, then what the earlier picks point to. When there's nothing new left it turns into **Start over**.

## New design: stage 2 (Friends)

- **Feed**: friends' posts about what they're **watching now**, what they **recommend**, or both, with an optional title and description. Like, save or reshare any post.
- **Friends loved**: when friends tap **Loved it** on a show or film, the feed shows one small card per title ("Alex and 2 friends loved Severance") with **Add to my list**. Cards sit between posts, never two in a row and at most six at a time, from the last two weeks. **Share what I love** on Profile turns this off for your own loves. Migration `20261212000001_friend_loves.sql` adds `friend_loves()`, which only returns loves from accepted friends who share them, with no block either way.
- **Share**: from any show, tick Watching now and/or I recommend this, add a title and description if you like, and send it to the feed, to any of your groups, or outside the app.
- **Social media, text or email**: Share, Send and Post a game have **Instagram**, **TikTok**, **WhatsApp**, **Facebook**, **X**, **Threads**, **Text**, **Email** and **More** (the phone's share sheet; **Copy link** on the website). Apart from the first two, each opens a new post or message with your note and a Couch Club link (Facebook takes only the link); nothing goes out until you post it there. Games and teams have no public page, so they link to couchclubtv.com, and only what a post is about goes outside, never its words. Someone who opens a show's link on the website without signing in sees who shared what, with **Open in the app** and **Get the iPhone app** on iPhones. TVs show a QR code of the link instead.
- **Shared links** are `https://share.couchclubtv.com/show/81723/the-gilded-age` (also `/movie/...`, `/game?...`, `/team?...`). The post shows that show's poster and name, or the teams and final score, with Couch Club's logo, and tapping it opens the show on Couch Club; games and teams have no public page, so they open the home page. The app writes the links in `shareOut.ts`; `_shared/shareLinks.ts` reads them and writes the page, and the `share-card` Edge Function draws the picture. Supabase won't serve web pages from its own address, so a small Cloudflare Worker (`share-links/worker.js`, free plan, no secrets) puts it on our domain. Older `couchclubtv.com/title?...` links keep working.
- Deploy **before the app update**: `supabase functions deploy share-card --no-verify-jwt`, then in `share-links` run `npx wrangler deploy` (or paste `worker.js` into a Worker in the Cloudflare dashboard and add `share.couchclubtv.com` as its custom domain). Cloudflare adds the DNS record itself.
- **Instagram and TikTok** have no page that takes a link, so their buttons make a story-sized picture: the poster, or the teams and final score, with your note and couchclubtv.com. Phones hand it over through the share sheet; a computer saves it. `src/lib/sharePicture.ts` draws it on a canvas, which the iPhone app runs in a hidden web view (`makePicture.ios.tsx`), so it needs no new native code.
- **Link your social media** is offered once per device, right after signing in, to anyone with a name and no accounts yet (`src/lib/askSocials.ts`). It can be skipped, and TVs don't ask.
- **My social media**: Edit profile takes a username or pasted link for Instagram, TikTok, X, Facebook, YouTube, Threads and Snapchat, and they show as buttons on your profile page (a QR code on TVs). Anyone on Couch Club can see them, like About you. Only the username is saved, in `profiles.social_links`, so a profile can't link anywhere else (`src/lib/socials.ts`). Migration `20261228000001_social_links.sql` **must be applied before the app update goes out**, or profiles won't load; it also makes taking down a reported profile clear its About you and social accounts.
- **Reels**: full-screen trailers you swipe through. **For you** comes from your Watch rows; **Friends** is what friends posted. They play a 30-second slice of the official trailer through YouTube's embedded player, with Love, Save, Share and Watch.
- **Groups**: private groups with chat (with quick replies), the shows dropped in so far, and members. Members can add their friends.
- **React to a group message**: tap the smiley next to it (or hold the message on a phone) and pick 👍 👎 ❤️ 😂 😮 or 😢. One reaction each; pick another to swap it, or the same one to take it off. Opening the picker shows who reacted. Migration `20261222000001_group_message_reactions.sql` adds `group_message_reactions`; only people who can read a message can see or add its reactions.
- **Popular in your group chats**: a row on Watch, under Popular with friends, of the shows and films people sent in any of your groups in the last 60 days. The ones most people sent or reacted well to come first (each person counts once per title, a 👎 takes one off), then the newest. What only you sent, and anything you marked Not for me, is left out. `src/lib/groupPopular.ts` ranks them; no migration.
- **Find friends**: search by name, accept or decline requests, and invite people who aren't on Couch Club.
- **Profile pages**: tap anyone's name to open their page: photo, name, a short About you (160 characters), up to six favorite shows and films, friend count, and, for friends only, the teams they follow and what they recently loved, plus their posts. Profile and your own page also list your friends (only you see the list; others see just the count). **Edit profile** (from Profile or your own page) sets all of it, with switches for showing your teams and your loves. Migration `20261216000003_profile_page.sql` adds `bio`, `favorites` and `show_teams` to profiles and `profile_page()`, which only hands back teams and loves to friends who are allowed to see them, with no block either way.
- **People you may know**: a row of suggested people on the feed, and a full list on Find friends, each with why they're suggested ("Friends with Alex and 2 others", "In Movie night with you", "Also follows Olympiacos", "Loved 4 shows you loved") and **Add friend**. The ✕ hides someone for good. Migration `20261216000001_people_you_may_know.sql` adds `people_you_may_know()`, which ranks people by mutual friends, shared groups, shared teams and shared loves (only from people who share their loves), and never suggests friends, pending requests, hidden people or anyone with a block either way.
- Migration `20261208000002_friends.sql` adds friendships (request then accept), posts and likes, and group chat, all behind row-level security.

## New design: stage 3 (Sports)

- **Your teams** from any league: browse the big leagues (Premier League, La Liga, Greek Super League, NFL, NBA and more) or search for any team, like Olympiacos.
- **Team pages** with games on now, coming up and recent results, and a Follow button.
- On **Watch**, the All view shows your teams' games that are on now and your teams; the Sports chip adds what's coming up in the next two weeks.
- The `sports` Edge Function talks to TheSportsDB (the free key works; set `THESPORTSDB_KEY` for the paid one, which adds live scores). Migration `20261208000003_team_follows.sql` stores the teams each person follows.

## Live sports rows

Every account gets a **Live sports** row on Watch: games on right now, with the teams they follow first. **Edit** on it (or **New row > Make a live sports row**) saves their own version with their picks.

- Before making it, pick the **sports**, **leagues** (in order) and **teams** that matter; the teams you follow start ticked. The row lists games on now, then the rest of today's and tomorrow's games (through midnight tomorrow on your device): your teams first, then your leagues in the order you picked them, then your sports, then everything else (or nothing else, with **Only my picks**).
- Each game shows the score and clock, and which of your apps has it (**Watch on Peacock**). With services ticked the row starts on **Your apps**, which hides games known to be on apps you don't have (your teams always stay); **Everywhere** shows them all. It checks for new games and scores every minute.
- Games come from ESPN's public scoreboard feed (no key), through the `sports` function's new `live` action (`_shared/liveSports.ts`), cached a minute per league. The channels it lists are US ones; `sportsWatch.ts` turns them into apps, including live TV apps (YouTube TV, Fubo, Sling).
- The row is a shelf whose `rules` say `{type: 'live-sports', ...}`, so no migration. Redeploy with `supabase functions deploy sports`.

## Sports feed

The Friends feed has three tabs: **All** (everything), **Shows & movies**, and **Sports**.

- Only games and teams go in the sports feed. **Post a game** (the Game button, or Post on the Sports tab) lists games on now and today and tomorrow (your teams first), your teams' next games, your teams, and a team search. Pick one, say whether you're watching it, add what you think, and post to friends or everyone.
- Every game page has **Share this game** (or **I'm watching: tell friends** while it's on), and every team page has **Post about** the team, so any game, past or future, can be posted.
- **Past results**: tap any game under Recent results on a team page. A finished game's page leads with **Share the result**, which opens Post the result with the final score already in the title (change it or clear it), plus **Watch the highlights** on phones and the website. Where-to-watch is left off once a game is over.
- Sports posts show the game card (both teams, score or kick-off, league) or the team. Tap it for where to watch. Comments, likes, reports, blocks and sending the post to friends or groups work as for shows.
- **The score keeps up**: a game on a post shows its latest score and clock, checked every minute from kick-off while it's on screen, then the final score, everywhere the post shows (feed, profiles, messages, groups, the game's page). The post itself keeps the copy from when it was posted; `src/lib/gameScores.ts` asks the `sports` function's `scores` action (`_shared/scores.ts`) for the rest: ESPN first, then TheSportsDB for leagues ESPN's list doesn't cover, which may only have the final score. Deploy `sports` **before the app update**.
- Migration `20261218000002_sports_feed.sql` adds `topic` ('shows' or 'sports'), `game` and `team` to posts. The database itself makes sure a sports post is about a game or a team and never a show, and a shows post is about a show or film and never a game.

## Game reminders

Tap a game that hasn't started (from Live sports, Sports or a team page) and its page has **Remind me**: **15 minutes before**, **1 hour before** or **At kick-off**. Games with a reminder show a small bell on their card. Change or cancel it on the same page, on the phone, the website or the TV.

- The reminder goes to your iPhone as a notification ("Olympiacos v PAOK starts in 15 minutes"); tapping it opens the game's page with where to watch. With no iPhone notifications, it comes as an email instead.
- Migration `20261217000001_game_reminders.sql` adds `game_reminders` (your own only; only the server marks them sent) and `claim_game_reminders()`. A reminder resets if the game moves, and one that is over 30 minutes late is dropped, not sent.
- The `game-reminders` Edge Function sends them; deploy it with `--no-verify-jwt` and run `supabase/cron/game-reminders.sql` once so it runs every minute.

## New design: stage 4 (TV)

- **Sign in with your phone**: the TV shows a QR code and an 8-letter code. Scan it, or open Profile > Link a TV on the phone and type it, and the TV signs in. Email sign-in is still there as a fallback.
- The TV opens on **Home** (the Watch rows), with **Friends**, **Search** and **Saved** in a rail on the left. The feed and group chats are there, just not first.
- **Send to TV** on any title on the phone opens it on your signed-in TV a few seconds later.
- On a title, the TV asks **Tell your friends you're watching?** and posts it in one press.
- **Reels** are on Friends, as on the phone, made for the remote: up and down move between reels, left and right along the buttons. tvOS has no web view for YouTube's embedded player, so on the Apple TV and Fire TV each reel is a moving slideshow of the title's pictures (`stills` from `title-info`), and **Play trailer** opens the trailer in the YouTube app. The Samsung TV app plays the trailer in the page.
- The `tv-link` Edge Function hands out and approves codes; deploy it with `--no-verify-jwt`, because the TV calls it before anyone is signed in (it checks the phone's sign-in itself). Migration `20261208000004_tv.sql` adds the code table (server-only) and `tv_casts`.

## Fire TV

The TV app also runs on **Fire TV** (and Google TV): the same code as the Apple TV app, built for Android with `EXPO_TV=1`, so it has the same Home rows, Organize rows, live sports, title and game pages, Friends, Search, Saved, Profile and sign-in with your phone.

- It has its own package name, `app.couchclub.tv`, so it lists in the Amazon Appstore apart from any Android phone app, and asks for no photo, camera or microphone access.
- The app is drawn at the same size as on the Apple TV: about 1370 of the app's units across the screen, whatever the TV reports.
- **Watch** tries the streaming app's own link first (Netflix, Prime Video, Disney+ and the rest), then its website, since a Fire TV would open a web link in its browser. **Trailer** opens in the YouTube app.
- Build a test copy to sideload: `npm run firetv:build` (an APK from Expo). Build for the Amazon Appstore: `npm run firetv:release`.

## What's new in a row

Posters on the trending rows, Popular with friends and your own rows can carry a tag (`src/lib/rowNews.ts`):

- **Just out**: released in the last 30 days (a show counts from its first episode). It needs `releaseDate` from the `trending` and `row-suggestions` functions, so redeploy both; without it the tag just doesn't show.
- **New pick**: the row hasn't shown it before on this device. It stays for that day. Nothing is a new pick the first time a row is seen, or after Refresh, when everything is.

A title that is both says Just out. The count by the row's name ("3 new") is how many titles joined the row that day, whichever tag they carry. What each row has shown is kept on the device, per person.

## Search by mood

Type what you're in the mood for into **Search**, like *murder mystery*, *funny sci-fi*, *true crime* or *time travel*, and above the title matches you get **Recommended for "murder mystery"**: a row of shows and a row of movies. Say *shows* or *movies* to get just one. A title's name, like *Breaking Bad*, still puts that title first.

- The `mood-search` Edge Function (`_shared/moods.ts`) turns genre words (mystery, comedy, scary, sci-fi, documentary and more) into TMDB genres that must all match, and the other words into TMDB keywords (murder, heist, time travel), then asks TMDB for well-rated, popular titles. If that is too narrow it widens to just the keywords, then just the genres. Shows have no horror, thriller or romance genre on TMDB, so those become keywords for shows.
- Deploy: `supabase functions deploy mood-search` (uses the same `TMDB_READ_TOKEN`).

## What to watch?

**Can't decide what to watch?** on Watch asks four quick questions (movie or show, mood, how long, new or classic), then three rounds of "this or that" between real titles (tap a title to open it, **More like this** to narrow it down), and ends on one pick with **Watch**, **Another one**, **Save** and **Seen it**. **Just pick for me** skips the questions. The same on the phone, the website and the TV.

- With services ticked it only picks from those, with an **Everywhere** switch on the first question. It never picks anything you've watched, loved, started or turned down, and leans towards your Watchlist.
- It only picks well-known titles (ones plenty of people have rated on TMDB) made in English, or in the country's own language (TMDB's popularity is worldwide and otherwise fills the list with other languages). The same answers bring a different mix each time, and titles it showed lately on this device stay away while enough others fit (`apps/mobile/src/lib/decideShown.ts`).
- Each mood also leaves out genres that would make it something else (`MOOD_RULES`): "Make me laugh" has no dramas or horror, and documentaries only come up for "Teach me something". Each title's own running time is checked.
- When too little fits (under 12 titles), it lets go of the length, then the age, and only when almost nothing is on your services (under 4), those too. Never the mood. Titles that fit every answer still come first (`fits`), and it says so when one doesn't.
- Each choice between two titles counts for the genres that set them apart, which decides the next pair and the final pick (`apps/mobile/src/lib/decide.ts`).
- The titles come from the `decide` Edge Function (`_shared/decide.ts`). Deploy: `supabase functions deploy decide` (uses the same `TMDB_READ_TOKEN`). No migration.

## Safety and your account

What App Store review asks of an app where people post things:

- **Report**: the flag on any post or comment, and Report on a person's profile (tap their photo or name), sends a report with a reason. The owner sees them under Profile > **Reports** and can take the post down, delete the comment, clear a profile's name and photo, or dismiss the report.
- **Block**: from the report screen or a person's profile. It hides their posts, comments, chat messages and friend requests, and ends any friendship. Profile > **Blocked people** lists them, with Unblock.
- **Delete account**: at the bottom of Profile, with a confirm step. The `delete-account` Edge Function deletes the sign-in, its profile photos, and (through the database's cascades) everything else. Deploy it with `supabase functions deploy delete-account`.
- Migration `20261209000002_report_and_block.sql` adds reports on posts and comments, `block_user`, and the owner's `owner_reports` / `owner_resolve_report`.

## Notifications

Profile > **Notifications** has a switch for each email: **Messages**, **Friend requests** and **Groups**. Everything is on until someone turns it off, and every email links back to that screen.

Message emails work like most chat apps: nothing goes out when a message is sent. If a friend's message is still unread 30 minutes later, one email goes out for that chat, and no more until it's opened. Reading it or replying in time means no email at all, so a back-and-forth never emails.

- Migration `20261210000001_notification_settings.sql` adds `notification_settings`, the server-only `message_email_log`, and `claim_message_emails()`.
- The `message-emails` Edge Function sends them. Deploy it with `supabase functions deploy message-emails --no-verify-jwt`, then run `supabase/cron/message-emails.sql` once (with your project ref) so it runs every 5 minutes.
- `notify` still emails friend requests and groups right away, if the person has them on. It ignores the per-message calls older app versions still make, so redeploy it too.

## Over-the-air updates

`expo-updates` is set up with the runtime following the app version (now 1.0.1), and builds use the `production` channel (`preview` for internal builds). A JavaScript-only change reaches installed apps with `npx eas-cli@latest update --channel production --message "..."`; anything that changes native code, or a new version number, needs a new build.

This is for iPhones only. The Apple TV and Fire TV apps have over-the-air updates turned off, so every TV change needs a new build (`npm run tv:build`). The TV app's version is `TV_VERSION` in `apps/mobile/app.config.js`; raise it after each App Store release.

## Owner page

An owner-only back office, like the Owner tab on Unbuilt. On the owner's account, Profile shows an **Owner** card that opens it.

- **At a glance**: accounts (and new this week and month), people active in the last 7 and 30 days, friendships, and income, expenses and profit this month and this year.
- **Usage**: Watch rows made, titles loved, posts, comments, likes, group chat, groups, friend requests, team follows and sends to TV, this month and all time.
- **Income and expenses** by category (this month, this year, all time) with a bar chart of the last 12 months, plus a form to add an entry and a list of recent entries.
- **By person** and **Latest activity** tables. The owner's own use is left out.

Migration `20261209000001_owner.sql` adds the `income` and `expenses` tables, the `app_owners` list, and the `owner_stats()` function. Only accounts in `app_owners` can read or change any of it, and nobody can add themselves from the app. To make an account the owner, run this once in the Supabase SQL editor:

```sql
insert into public.app_owners (user_id) select id from auth.users where email = '<owner email>';
```

## Run the app

```sh
cd apps/mobile
npm install
cp .env.example .env.local   # optional until Supabase is set up
npx expo start               # phone, in Expo Go or a dev build
```

For Apple TV or Google TV, build with TV mode on:

```sh
EXPO_TV=1 npx expo prebuild --clean
npx expo run:ios      # Apple TV simulator
npx expo run:android  # Android TV emulator
```

`apps/mobile/.npmrc` sets `legacy-peer-deps` because `react-native-tvos` uses prerelease version numbers that npm's peer checks reject.

## Set up Supabase (free tier)

1. Create a project at supabase.com, then install the [Supabase CLI](https://supabase.com/docs/guides/cli).
2. From the repo root: `supabase init` (keeps the existing migrations), `supabase link --project-ref <your-ref>`, then `supabase db push`.
3. Sign-in, under Authentication:
   - **Email**: on by default. Under Emails > Templates, put `{{ .Token }}` in the Magic Link template so the email carries the 6-digit code the app asks for.
   - **Google** (phones): turn on the Google provider with your Google OAuth client, and add `couchclub://auth-callback` to URL Configuration > Redirect URLs. While testing in Expo Go, also add the `exp://…/--/auth-callback` URL that Expo prints.
   - **Apple** (iPhone): turn on the Apple provider and add `app.couchclub` as an authorized client ID.
4. Add the TMDB token and deploy the functions: `supabase secrets set TMDB_READ_TOKEN=<token>`, then deploy each function: `supabase functions deploy title-search`, and the same for `catalog-import`, `row-suggestions`, `row-starters`, `title-info`, `mood-search`, `decide` and `sports`; then `supabase functions deploy tv-link --no-verify-jwt` and `supabase functions deploy delete-account`.
5. Put the project URL and anon key in `apps/mobile/.env.local`.

## Tests

```sh
cd apps/mobile && npm run typecheck && npm test   # app
npm install && npm run test:providers               # adapters (repo root)
DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres npm run test:db
```

CI runs all three on every push and pull request.

## Data sources and attribution

- **TMDB**: free for non-commercial use with attribution, which is how Couch Club uses it today. The app shows TMDB's logo notice and credits JustWatch for where-to-watch data. If Couch Club ever charges money or shows ads, it needs a TMDB commercial license first.
- **TheSportsDB**: free key for development; the paid tier adds full schedules and live scores.

## Website

The same app runs in a browser at **https://couchclubtv.com**, built with Expo's web support (react-native-web) and published to GitHub Pages by `.github/workflows/website.yml` on every push to `main`.

- Sign in with an emailed code or Google. Sign in with Apple stays on iPhone.
- On a computer it gets a menu across the top (Home, Friends, Saved, search and your photo), the big top-pick banner and larger rows, scaled to fit the window. Narrow windows and phones get the phone layout.
- **Watch** opens the streaming service's website, since a browser can't open its app.
- **Reels** play the trailer in the page, starting muted (browsers block sound until you tap); tap Sound to unmute.
- **Share** uses the browser's share sheet where there is one, and otherwise copies the text.
- Build it yourself: `cd apps/mobile && npx expo export --platform web`. Set `WEB_BASE_URL` (like `/Couch-club-`) only when serving from a folder instead of a domain root.
- Google sign-in on the web needs `https://couchclubtv.com/auth-callback` in Supabase under Authentication > URL Configuration > Redirect URLs.

## Messages, and public or friends-only posts

- **Messages**: private chats between friends (the paper plane at the top of Friends, or **Message** on a friend's profile). Text, shows and posts can be sent; unread ones show a badge on the Friends tab.
- **Send to a friend**: the paper plane on any post sends it to one or more friends, with an optional note. A public post arrives in full, with who posted it, so the friend can open their profile and add them. A friends-only post only shows to the author's friends; anyone else just gets the show. Friends get an email for the first unread message (the `notify` function, through Resend).
- **Public or Friends only**: pick who can see a post when you share it. Posts show which one they are.
- Report any message (flag, or press and hold); block hides the whole conversation both ways. Hold your own message to unsend it.
- Migration `20261209000003_direct_messages.sql` (needs `20261209000002_report_and_block.sql` first).

## Samsung TV

The Samsung TV app (`apps/samsung-tv`) is the website in TV mode: it turns on for a Samsung TV's browser (Tizen) or with `?tv=samsung`, and uses the same TV layout as the Apple TV and Fire TV apps. `src/lib/samsungTv.ts` moves between buttons with the remote's arrows, presses with OK, and goes back with Back. On a TV, Watch opens the streaming service's Samsung app. **https://couchclubtv.com/samsung-tv/** is a simulator: a 1920 x 1080 TV screen with a remote, for trying it without a Samsung TV.
