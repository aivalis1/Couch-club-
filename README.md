# Couch Club

A TV and movie companion app: a customizable TV-style home board, a watch journal, and group spaces for recommending shows to friends. One Expo codebase targets iPhone, Apple TV, Android phones and Google TV.

Couch Club is **completely free**: every feature is unlocked for everyone, with no subscription, paywall or usage limits. It runs on free tiers: Supabase for the backend, TMDB for titles and where-to-watch, TheSportsDB for sports, and Claude Haiku for AI shelves.

## Repository layout

| Path | What it is |
| --- | --- |
| `apps/mobile` | The Expo app (React Native with `react-native-tvos`, Expo Router) |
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
3. Turn on Apple, Google and email sign-in under Authentication > Providers.
4. Add the TMDB token and deploy search: `supabase secrets set TMDB_READ_TOKEN=<token>` and `supabase functions deploy title-search`.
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
