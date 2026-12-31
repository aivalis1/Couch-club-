import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { FlatList, ScrollView } from '@/components/TvScroll';
import { Pressable } from '@/components/TvPressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Attribution } from '@/components/Attribution';
import { Chip } from '@/components/Chip';
import { FocusButton } from '@/components/FocusButton';
import { FocusRow } from '@/components/FocusRow';
import { Notice, errorText } from '@/components/Notice';
import { PICK_WIDTH, PickPoster } from '@/components/PickPoster';
import { NewCount } from '@/components/NewCount';
import { GameCard, openGame } from '@/components/GameCard';
import { SportsSection } from '@/components/SportsSection';
import { TabHeader } from '@/components/TabHeader';
import { useAuth } from '@/lib/auth';
import { openTitle } from '@/lib/openTitle';
import { openFirst } from '@/lib/openWatch';
import { emptyRules, leaguesToFetch, rankGames, rulesWhy, type RankedGame } from '@/lib/liveSports';
import { useRowNews } from '@/lib/rowNews';
import { useRowMove } from '@/lib/rowMove';
import { useProfile } from '@/lib/profileApi';
import { useFollows, useLiveGames, type Team } from '@/lib/sportsApi';
import { colors, depth, spacing, themed } from '@/lib/theme';
import { SERVICES, backdropUrl, bestWatchOption, pickPoster, refKey, rowWhy, watchUrls, type PickTitle, type WatchRow } from '@/lib/watch';
import { useLibrary, useMarks, useMoreTrending, useMyQueue, useRowPicks, useTitleActions, useTitleInfo, useTrending, useTrendingFilter, useWatchRows } from '@/lib/watchApi';
import { useFriendsTop, useGroupsTop } from '@/lib/friendsApi';
import { bigScreen, landing, pageColumn, realTV, siteLayout, wideWeb } from '@/lib/layout';
import { markOnce } from '@/lib/probe';

const isTV = bigScreen;
const SPORTS = 'sports';

/** Watch: rows of watch-next picks, each based on the shows the person loved for it. */
export default function Watch() {
  markOnce('6 Watch screen');
  landing.onHome = true;
  const { configured } = useAuth();
  const watch = useWatchRows();
  const [filter, setFilter] = useState<string>('all');

  const categories = [...new Map(watch.rows.map((r) => [r.categoryId, r.categoryName])).entries()];
  // A chip the person named "Sports" doubles as the sports chip; otherwise there's a built-in one.
  const sportsChip = categories.find(([, name]) => name.trim().toLowerCase() === 'sports')?.[0] ?? SPORTS;
  const active = filter === SPORTS || categories.some(([id]) => id === filter) ? filter : 'all';
  const inSports = active === sportsChip;
  const visible = watch.rows.filter((r) => active === 'all' || r.categoryId === active);
  const hasLiveRow = watch.rows.some((r) => r.live);
  const followedTeams = useFollows().data;

  const insets = useSafeAreaInsets();
  const profile = useProfile();
  const header = (
    <TabHeader
      title="Watch"
      right={
        !configured ? null : isTV ? (
          <View style={styles.headButtons}>
            {watch.rows.length > 1 ? <FocusButton label="Organize rows" size="small" variant="glass" onPress={() => router.push('/organize')} /> : null}
            <FocusButton label="+ New row" size="small" variant="glass" onPress={() => router.push('/row')} />
          </View>
        ) : (
          <>
            <IconButton icon="tv-outline" text="Link TV" label="Link a TV" onPress={() => router.push('/link-tv')} />
            <IconButton icon="add" text="New row" label="New row" onPress={() => router.push('/row')} />
          </>
        )
      }
    />
  );
  // The top pick takes turns between the first few rows (and their shows).
  const heroRows = !inSports ? visible.filter((r) => !r.live).slice(0, HERO_ROWS) : [];
  const heroRow = heroRows[0];
  const chips =
    categories.length > 0 ? (
      <FocusRow>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        <Chip label="All" on={active === 'all'} onPress={() => setFilter('all')} />
        {categories.map(([id, name]) => (
          <Chip key={id} label={name} on={active === id} onPress={() => setFilter(id)} />
        ))}
        {configured && sportsChip === SPORTS ? <Chip label="Sports" on={active === SPORTS} onPress={() => setFilter(SPORTS)} /> : null}
        {/* Inside a chip, add another row under it. */}
        {configured && active !== 'all' && active !== SPORTS ? (
          <Chip label="+ Subcategory" on={false} onPress={() => router.push({ pathname: '/row', params: { category: active } })} />
        ) : null}
        {configured && watch.rows.length > 1 ? <Chip label="Organize rows" on={false} onPress={() => router.push('/organize')} /> : null}
        </ScrollView>
      </FocusRow>
    ) : null;
  const firstName = profile.data?.displayName?.split(/\s+/)[0];
  // On a TV, moving onto the top pick's buttons brings the whole top back into view.
  const scroller = useRef<ScrollViewInstance>(null);
  const toTop = () => scroller.current?.scrollTo({ y: 0, animated: true });

  return (
    <View style={styles.screen}>
      <ScrollView ref={scroller} contentContainerStyle={[styles.body, pageColumn]}>
        {/* On a TV the top pick runs full width under the header; on a phone it is a rounded card below it. */}
        {/* In a browser the header sits above a framed banner, so it reads in light mode too. */}
        {/* On a TV, moving onto anything up here (the top pick's buttons) shows the page from the very top. */}
        <View {...(realTV ? ({ scrollSnapOffset: 0 } as object) : {})}>
          <View style={{ paddingTop: insets.top }}>{header}</View>
          {heroRow && siteLayout ? <Hero rows={heroRows} topInset={0} onFocusTop={toTop} /> : null}
        </View>
        {!isTV ? chips : null}
        {heroRow && !isTV ? <Hero rows={heroRows} topInset={0} /> : null}
        {!isTV && watch.rows.length ? (
          <Text style={styles.greeting} accessibilityRole="header">
            {greeting()}
            {firstName && firstName !== 'You' ? `, ${firstName}` : ''}
          </Text>
        ) : null}
        {!configured ? (
          <View style={styles.pad}>
            <Notice text="Demo mode. Add your Supabase keys to apps/mobile/.env.local to sign in and get real picks." />
          </View>
        ) : null}

        {isTV ? chips : null}

        {watch.isPending ? <ActivityIndicator color={colors.accent} style={styles.spinner} /> : null}
        {watch.error ? (
          <View style={styles.pad}>
            <Notice text={errorText(watch.error, 'Could not load your rows.')} tone="error" />
            <FocusButton label="Try again" onPress={() => watch.refetch()} />
          </View>
        ) : null}

        {watch.isSuccess && watch.rows.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Make your first row</Text>
            <Text style={styles.emptyText}>Name a row like "Murder mysteries", tick a few you loved, and Couch Club fills it with what to watch next.</Text>
            <FocusButton label="Make a row" variant="primary" preferFocus onPress={() => router.push('/row')} style={styles.emptyButton} />
          </View>
        ) : null}

        {configured ? <DecideCard /> : null}

        {/* Live sports rows first: what's on now can't wait. Everyone gets one, until they make their own. */}
        {visible.filter((row) => row.live).map((row) => (
          <LiveSportsRow key={row.id} row={row} showCategory={active === 'all'} />
        ))}
        {configured && !hasLiveRow && (active === 'all' || inSports) ? (
          <LiveSportsRow row={standardLiveRow(sportsChip, followedTeams)} showCategory={active === 'all'} />
        ) : null}
        {configured && active === 'all' ? <QueueRows /> : null}
        {configured && (active === 'all' || inSports) ? <SportsSection showUpcoming={inSports} /> : null}
        {visible.filter((row) => !row.live).map((row) => (
          <PickRow key={row.id} row={row} showCategory={active === 'all'} />
        ))}
        {watch.rows.length ? <Attribution /> : null}
      </ScrollView>
    </View>
  );
}

/**
 * The top pick, full width: its backdrop runs under the header and fades into the page,
 * with the title and a Watch button that opens the streaming app. Every few seconds it
 * moves on: to the next row's top show, and once round the rows, to each row's next show.
 */
function Hero({ rows, header, topInset, onFocusTop }: { rows: WatchRow[]; header?: ReactNode; topInset: number; onFocusTop?: () => void }) {
  const [turn, setTurn] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => setTurn((t) => t + 1), HERO_SECONDS * 1000);
    return () => clearInterval(timer);
  }, [paused]);
  const turnRow = rows[turn % rows.length] ?? rows[0];
  const picks = useRowPicks(turnRow);
  // Shows with a wide picture first, as they fill the banner.
  const choices = [...(picks.data ?? [])].sort((a, b) => Number(!!b.backdropPath) - Number(!!a.backdropPath)).slice(0, HERO_PER_ROW);
  const fresh = choices.length ? choices[Math.floor(turn / rows.length) % choices.length] : undefined;
  // While the next row's shows load, keep showing the last one rather than flashing blank.
  const last = useRef<{ title: PickTitle; row: WatchRow } | undefined>(undefined);
  if (fresh) last.current = { title: fresh, row: turnRow };
  const shown = fresh ? { title: fresh, row: turnRow } : last.current?.row && rows.some((r) => r.id === last.current?.row.id) ? last.current : undefined;
  const title = shown?.title;
  const row = shown?.row ?? turnRow;
  const profile = useProfile();
  const info = useTitleInfo(title, profile.data?.country);
  const marks = useMarks(title);
  const actions = useTitleActions();
  const art = backdropUrl(title?.backdropPath) ?? (isTV || !title ? undefined : pickPoster(title, 'w500'));
  // A poster already has the title printed on it, so the big title only goes over a backdrop.
  const showName = isTV || !!title?.backdropPath;
  const watch = info.data ? bestWatchOption(info.data.offers, profile.data?.myServices ?? [], profile.data?.country ?? 'US') : undefined;
  const links = title ? watchUrls(watch, title.name, info.data?.watchLink) : [];
  const meta = title
    ? isTV
      ? [title.year, title.kind === 'movie' ? 'Film' : 'Series', info.data?.genres?.slice(0, 2).join(', ')].filter(Boolean).join(' · ')
      : [title.kind === 'movie' ? 'Film' : 'Series', ...(info.data?.genres?.slice(0, 3) ?? [])].join(' · ')
    : '';

  return (
    <View
      // Hold still while the pointer is over it, so Watch opens the show you are looking at.
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      style={[styles.hero, { minHeight: HERO_HEIGHT + topInset }, !isTV && [styles.heroCard, depth.poster], siteLayout && [styles.heroCard, styles.heroBanner, depth.poster]]}
    >
      {art ? (
        <Image source={art} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.heroBlank]} />
      )}
      {/* Dark at the top so the header reads, clear in the middle, then into the page colour. */}
      {header ? <LinearGradient colors={['rgba(11,13,17,0.75)', 'rgba(11,13,17,0)']} style={[styles.heroTopFade, { height: topInset + 120 }]} /> : null}
      <LinearGradient
        colors={siteLayout ? ['rgba(11,13,17,0)', 'rgba(11,13,17,0.35)', 'rgba(11,13,17,0.75)'] : ['rgba(11,13,17,0)', 'rgba(11,13,17,0.55)', 'rgba(11,13,17,0.92)']}
        locations={[0, 0.6, 1]}
        style={styles.heroBottomFade}
      />
      {isTV ? (
        <LinearGradient colors={['rgba(11,13,17,0.9)', 'rgba(11,13,17,0)']} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 0 }} style={StyleSheet.absoluteFill} />
      ) : null}
      {header ? <View style={{ paddingTop: topInset }}>{header}</View> : null}
      {!isTV && title ? <Text style={styles.badge}>Top pick · {row.name}</Text> : null}
      {!isTV && title ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`More about ${title.name}`}
          onPress={() => openTitle(title, row.id)}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <View style={styles.heroSpacer} />
      {title && !isTV ? (
        <View style={styles.cardText}>
          {showName ? (
            <Text style={styles.cardTitle} numberOfLines={2} accessibilityRole="header">
              {title.name.toUpperCase()}
            </Text>
          ) : null}
          {meta ? <Text style={styles.cardMeta}>{meta}</Text> : null}
          <View style={styles.cardButtons}>
            <FocusButton
              label="Watch"
              icon={<Ionicons name="play" size={20} color="#14161C" />}
              variant="light"
              onPress={() => (!realTV && links.length && watch ? (openFirst(links), actions.startWatching.mutate({ title })) : openTitle(title, row.id))}
              accessibilityLabel={watch ? watch.label : `Open ${title.name}`}
              style={styles.cardButton}
            />
            <FocusButton
              label={marks.saved ? 'Saved' : 'Save'}
              icon={<Ionicons name={marks.saved ? 'checkmark' : 'add'} size={22} color="#FFFFFF" />}
              variant="photoGlass"
              busy={actions.setSaved.isPending}
              onPress={() => actions.setSaved.mutate({ title, saved: !marks.saved })}
              style={styles.cardButton}
            />
          </View>
        </View>
      ) : null}
      {title && isTV ? (
        <View style={styles.heroText}>
          <Text style={styles.heroKicker}>TOP PICK · {row.name.toUpperCase()}</Text>
          <Text style={styles.heroTitle} numberOfLines={2} accessibilityRole="header">
            {title.name}
          </Text>
          {meta ? <Text style={styles.heroMeta}>{meta}</Text> : null}
          <FocusRow style={styles.heroButtons}>
            <FocusButton
              label={watch?.label ?? 'Details'}
              variant="light"
              preferFocus
              onPress={() => (!realTV && links.length && watch ? (openFirst(links), actions.startWatching.mutate({ title })) : openTitle(title, row.id))}
              style={styles.heroWatch}
              onFocus={onFocusTop}
            />
            <FocusButton
              label={marks.saved ? 'Saved ✓' : '+ Save'}
              variant="photoGlass"
              busy={actions.setSaved.isPending}
              onPress={() => actions.setSaved.mutate({ title, saved: !marks.saved })}
              onFocus={onFocusTop}
            />
            <FocusButton label="More" variant="photoGlass" onPress={() => openTitle(title, row.id)} accessibilityLabel={`More about ${title.name}`} onFocus={onFocusTop} />
          </FocusRow>
        </View>
      ) : null}
    </View>
  );
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

/** The way in to "What to watch?": a few quick questions that end in one pick. */
function DecideCard() {
  return (
    <FocusRow style={[styles.pad, styles.decideWrap]}>
      <Pressable accessibilityRole="button" accessibilityLabel="What to watch? Answer a few quick questions and get one pick" onPress={() => router.push('/decide')} style={[styles.decide, depth.card]}>
        <Ionicons name="dice-outline" size={isTV ? 40 : 28} color={colors.accent} />
        <View style={styles.decideText}>
          <Text style={styles.decideTitle}>Can't decide what to watch?</Text>
          <Text style={styles.decideWhy}>A few quick questions, then one pick for tonight</Text>
        </View>
        <Ionicons name="chevron-forward" size={isTV ? 30 : 20} color={colors.textMuted} />
      </Pressable>
    </FocusRow>
  );
}

/** A small pill with an icon and a word, so it says what it does. */
function IconButton({ icon, text, label, onPress }: { icon: ComponentProps<typeof Ionicons>['name']; text: string; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} style={styles.iconButton}>
      <Ionicons name={icon} size={16} color={colors.text} />
      <Text style={styles.iconButtonText}>{text}</Text>
    </Pressable>
  );
}

/** A row shows today's picks first, then what you put on it, so the front of the row is new each day. */
function rowTitles(row: WatchRow, picks: PickTitle[] | undefined): PickTitle[] {
  const mine = new Set(row.seeds.map(refKey));
  return [...(picks ?? []).filter((p) => !mine.has(refKey(p))), ...row.seeds];
}

/** The last tile in a row: add more shows and films to it. */
function AddTile({ onPress, label }: { onPress: () => void; label: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.addTile}>
      <Ionicons name="add" size={isTV ? 40 : 30} color={colors.textMuted} />
      <Text style={styles.addTileText}>Add</Text>
    </Pressable>
  );
}

/** Continue watching and Watchlist, from what the person opened and saved. */
function QueueRows() {
  const queue = useMyQueue();
  if (!queue.isSuccess) return null;
  return (
    <>
      {queue.continueWatching.length ? (
        <QueueRow name="Continue watching" why="What you started with Watch. Tap Done watching on a show to clear it." titles={queue.continueWatching} />
      ) : null}
      <QueueRow
        name="Watchlist"
        why="What you saved, ready when you are"
        titles={queue.watchNext}
        empty="Tap Save on any show or film to line it up here."
      />
      <DiscoverRows />
    </>
  );
}

/** Popular with friends, popular in your group chats, and what's trending this week: on your services when you've ticked some. */
function DiscoverRows() {
  const friends = useFriendsTop();
  const groups = useGroupsTop();
  const turnedDown = new Set((useLibrary().data ?? []).filter((e) => e.notForMe).map((e) => refKey(e.title)));
  const trending = useTrending();
  const hasServices = useTrendingFilter().services.length > 0;
  return (
    <>
      {friends.isSuccess ? (
        <QueueRow
          name="Popular with friends"
          why="What your friends are watching and recommending"
          titles={friends.titles}
          newsKey="friends"
          empty="When friends post what they're watching, it shows up here. Tap Add friends on the Friends tab to find them."
        />
      ) : null}
      {groups.data ? (
        <QueueRow
          name="Popular in your group chats"
          why="What your groups are sharing and reacting to"
          titles={groups.data.filter((t) => !turnedDown.has(refKey(t)))}
          newsKey="groups"
          empty="When someone sends a show or film in one of your groups, it shows up here. Start a group on the Friends tab."
        />
      ) : null}
      {trending.data && (trending.data.movies.length || hasServices) ? (
        <TrendingRow kind="movie" name="Trending movies" firstOnServices={trending.data.onServices.movie} first={trending.data.movies} canSwitch={hasServices} />
      ) : null}
      {trending.data && (trending.data.shows.length || hasServices) ? (
        <TrendingRow kind="show" name="Trending shows" firstOnServices={trending.data.onServices.show} first={trending.data.shows} canSwitch={hasServices} />
      ) : null}
    </>
  );
}

type TrendingScope = 'mine' | 'all';

/**
 * A trending row with a Refresh button that brings the next most-watched
 * titles, and, for people who ticked their services, a Your apps / Everywhere
 * switch.
 */
function TrendingRow({
  kind,
  name,
  firstOnServices,
  first,
  canSwitch,
}: {
  kind: 'movie' | 'show';
  name: string;
  firstOnServices: boolean;
  first: PickTitle[];
  canSwitch: boolean;
}) {
  const [scope, setScope] = useState<TrendingScope>(firstOnServices ? 'mine' : 'all');
  const mine = scope === 'mine';
  // The first page came for the other scope: fetch this one's.
  const fetchFirst = mine !== firstOnServices;
  const more = useMoreTrending(kind, mine, fetchFirst);
  const what = kind === 'movie' ? 'films' : 'shows';
  const where = mine ? 'on your apps' : 'on every service';
  const why = `The most-watched ${what} ${where} this week`;
  const { round } = more.more;
  const fromServer = round > 0 || fetchFirst;
  // Until the next page arrives, keep showing what was there.
  const titles = !fromServer || !more.data ? first : more.data;
  const switching = fetchFirst && round === 0 && (more.isPlaceholderData || !more.data) && more.isFetching;
  return (
    <QueueRow
      name={name}
      why={round ? `More of the most-watched ${what} ${where} this week` : why}
      titles={switching ? [] : titles}
      listKey={`${scope}:${round}`}
      newsKey={`trending:${kind}:${scope}`}
      refreshed={round > 0}
      empty={
        switching
          ? 'Loading…'
          : mine
            ? `Nothing trending on your apps right now. Switch to Everywhere to see more.`
            : "That's everything trending for now."
      }
      below={canSwitch ? <ScopeSwitch name={name} scope={scope} onChange={setScope} /> : undefined}
      right={
        <RefreshButton
          name={name}
          busy={fromServer && more.isFetching}
          ended={round > 0 && more.isSuccess && !more.isPlaceholderData && titles.length === 0}
          onRefresh={() => more.more.refresh(titles)}
          onStartOver={more.more.startOver}
        />
      }
    />
  );
}

/** A small two-way switch under a trending row's name: Your apps or Everywhere. */
function ScopeSwitch({ name, scope, onChange }: { name: string; scope: TrendingScope; onChange: (scope: TrendingScope) => void }) {
  const options: [TrendingScope, string][] = [
    ['mine', 'Your apps'],
    ['all', 'Everywhere'],
  ];
  return (
    <View style={styles.scopeSwitch} accessibilityRole="tablist">
      {options.map(([value, label]) => (
        <ScopeOption key={value} label={label} a11y={`${name}: ${label}`} on={scope === value} onPress={() => onChange(value)} />
      ))}
    </View>
  );
}

function ScopeOption({ label, a11y, on, onPress }: { label: string; a11y: string; on: boolean; onPress: () => void }) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={a11y}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      hitSlop={4}
      style={[styles.scopeOption, on && styles.scopeOptionOn, focused && styles.scopeOptionFocused]}
    >
      <Text style={[styles.scopeLabel, on && styles.scopeLabelOn]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Refresh on a row: swaps in new picks. Once there's nothing new left it
 * turns into Start over, which brings back the row's first picks.
 */
function RefreshButton({ name, busy, ended, onRefresh, onStartOver }: { name: string; busy: boolean; ended: boolean; onRefresh: () => void; onStartOver: () => void }) {
  const label = ended ? 'Start over' : 'Refresh';
  const a11y = ended ? `Show the first picks for ${name} again` : `Show new picks for ${name}`;
  const onPress = ended ? onStartOver : onRefresh;
  if (isTV) return <FocusButton label={ended ? '↺ Start over' : '↻ Refresh'} size="small" variant="ghost" busy={busy} onPress={onPress} accessibilityLabel={a11y} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={onPress}
      hitSlop={6}
      style={[styles.iconButton, styles.refreshButton]}
    >
      {busy ? <ActivityIndicator size="small" color={colors.text} /> : <Ionicons name={ended ? 'arrow-undo' : 'refresh'} size={15} color={colors.text} />}
      <Text style={styles.iconButtonText}>{label}</Text>
    </Pressable>
  );
}

function QueueRow({
  name,
  why,
  titles,
  empty,
  right,
  below,
  listKey,
  newsKey,
  refreshed,
}: {
  name: string;
  why: string;
  titles: PickTitle[];
  empty?: string;
  right?: ReactNode;
  /** Under the row's name, above its titles: the trending rows' switch. */
  below?: ReactNode;
  /** Changes when the row's titles are swapped, so the row scrolls back to the start. */
  listKey?: string;
  /** Set on rows whose picks change by themselves: tags what's just out or new to the row. */
  newsKey?: string;
  /** The titles came from Refresh, so they're all new. */
  refreshed?: boolean;
}) {
  const news = useRowNews(newsKey, titles, { refreshed });
  return (
    <View style={styles.row}>
      <View style={styles.rowHead}>
        <View style={styles.rowTitles}>
          <View style={styles.rowNameLine}>
            <Text style={styles.rowName} numberOfLines={1} accessibilityRole="header">
              {name}
            </Text>
            <NewCount count={news.count} />
          </View>
          <Text style={styles.rowWhy} numberOfLines={1}>
            {why}
          </Text>
        </View>
        {right}
      </View>
      {below}
      {titles.length === 0 ? (
        <Text style={[styles.rowEmptyText, styles.pad]}>{empty}</Text>
      ) : (
        <FocusRow>
        <FlatList<PickTitle>
          key={listKey}
          horizontal
          data={titles}
          keyExtractor={(t) => `${t.kind}:${t.externalId}`}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.rowList}
          ItemSeparatorComponent={() => <View style={{ width: spacing.sm }} />}
          renderItem={({ item }) => <PickPoster title={item} tag={news.tagFor(item)} onPress={() => openTitle(item)} />}
        />
        </FocusRow>
      )}
    </View>
  );
}

/**
 * Up and down arrows on a row's header, to put Home in your own order. A row
 * moves within its group (a chip along the top); at the edge of its group,
 * the whole group moves, so on Home the row always goes up or down a step.
 */
function RowMover({ row, withinGroup }: { row: WatchRow; withinGroup: boolean }) {
  const { canUp, canDown, busy, move } = useRowMove(row, withinGroup);
  if (!canUp && !canDown) return null;
  // On a TV a button that turns disabled drops the remote's focus, so there
  // the arrows stay live and do nothing at the ends.
  const off = (can: boolean) => !realTV && (busy || !can);
  return (
    <>
      <FocusButton label="↑" size="small" variant="ghost" disabled={off(canUp)} onPress={() => move(-1)} accessibilityLabel={`Move ${row.name} up`} />
      <FocusButton label="↓" size="small" variant="ghost" disabled={off(canDown)} onPress={() => move(1)} accessibilityLabel={`Move ${row.name} down`} />
    </>
  );
}

function PickRow({ row, showCategory }: { row: WatchRow; showCategory: boolean }) {
  const picks = useRowPicks(row);
  const { round, refresh, startOver } = picks.more;
  const tune = () => router.push({ pathname: '/row', params: { id: row.id } });
  // First time round the row shows today's picks, then what you put on it; after a refresh, only new picks.
  const titles = round === 0 ? rowTitles(row, picks.data) : (picks.data ?? []);
  const news = useRowNews(row.id, picks.data ?? [], { mine: row.seeds, refreshed: round > 0 });
  const loadingNew = round > 0 && picks.isFetching && picks.isPlaceholderData;
  const ended = round > 0 && picks.isSuccess && !picks.isPlaceholderData && titles.length === 0;
  return (
    <View style={styles.row}>
      <View style={styles.rowHead}>
        <View style={styles.rowTitles}>
          {/* A phone has no room next to the name, with this row's buttons there, so the count goes above it. */}
          {showCategory || (!isTV && news.count) ? (
            <View style={styles.rowNameLine}>
              {showCategory ? (
                <Text style={styles.rowCategory} numberOfLines={1}>
                  {row.categoryName.toUpperCase()}
                </Text>
              ) : null}
              {!isTV ? <NewCount count={news.count} /> : null}
            </View>
          ) : null}
          <View style={styles.rowNameLine}>
            <Text style={styles.rowName} numberOfLines={1}>
              {row.name}
            </Text>
            {isTV ? <NewCount count={news.count} /> : null}
          </View>
          <Text style={styles.rowWhy} numberOfLines={1}>
            {round ? `New picks${rowWhy(row.seeds).replace(/^Because/, ', because')}` : rowWhy(row.seeds)}
          </Text>
        </View>
        {row.seeds.length && picks.data ? (
          <RefreshButton name={row.name} busy={loadingNew} ended={ended} onRefresh={() => refresh(picks.data ?? [])} onStartOver={startOver} />
        ) : null}
        <RowMover row={row} withinGroup={!showCategory} />
        <FocusButton label="Edit" size="small" variant="ghost" onPress={tune} accessibilityLabel={`Edit ${row.name}`} />
      </View>
      {row.seeds.length === 0 ? (
        <Pressable onPress={tune} style={styles.rowEmpty}>
          <Text style={styles.rowEmptyText}>Tap Edit and add a few shows or films you loved to get picks here.</Text>
        </Pressable>
      ) : picks.isPending ? (
        <ActivityIndicator color={colors.accent} style={styles.rowSpinner} />
      ) : picks.error && !picks.data ? (
        <Text style={styles.rowError}>{errorText(picks.error, 'Could not load picks.')}</Text>
      ) : ended ? (
        <Pressable accessibilityRole="button" onPress={startOver} style={styles.rowEmpty}>
          <Text style={styles.rowEmptyText}>That's every new pick for now. Tap Start over to see the first picks again, or love a few more to widen the row.</Text>
        </Pressable>
      ) : (
        <FocusRow>
        <FlatList<PickTitle>
          key={String(round)}
          horizontal
          data={titles}
          keyExtractor={(t) => `${t.kind}:${t.externalId}`}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.rowList}
          ItemSeparatorComponent={() => <View style={{ width: spacing.sm }} />}
          renderItem={({ item }) => <PickPoster title={item} tag={news.tagFor(item)} onPress={() => openTitle(item, row.id)} />}
          ListFooterComponent={<AddTile onPress={tune} label={`Add to ${row.name}`} />}
          ListEmptyComponent={<Text style={styles.rowEmptyText}>No new picks right now. Love a few more to widen it.</Text>}
          getItemLayout={(_, index) => ({
            length: PICK_WIDTH + spacing.sm,
            offset: (PICK_WIDTH + spacing.sm) * index,
            index,
          })}
        />
        </FocusRow>
      )}
    </View>
  );
}

const STANDARD_LIVE_ROW = 'standard-live-sports';

/** The Live sports row everyone has before making their own: every game on now, the teams they follow first. */
function standardLiveRow(categoryId: string, teams: Team[] | undefined): WatchRow {
  return {
    id: STANDARD_LIVE_ROW,
    name: 'Live sports',
    categoryId,
    categoryName: 'Sports',
    seeds: [],
    live: { ...emptyRules(), teams: (teams ?? []).map((t) => ({ id: t.externalId, name: t.name, shortName: t.shortName, badgeUrl: t.badgeUrl, leagueName: t.leagueName, sport: t.sport })) },
  };
}

/**
 * A live sports row: games on right now, then the rest of today's and tomorrow's.
 * The teams, leagues and sports picked for it go first, and with services
 * ticked it starts on Your apps. Checks for new games and scores every minute.
 */
function LiveSportsRow({ row, showCategory }: { row: WatchRow; showCategory: boolean }) {
  const rules = row.live!;
  const profile = useProfile();
  const myServices = profile.data?.myServices ?? [];
  const hasServices = myServices.length > 0;
  const [picked, setScope] = useState<TrendingScope | undefined>();
  const scope = picked ?? (hasServices ? 'mine' : 'all');
  const games = useLiveGames(leaguesToFetch(rules));
  const ranked = games.data ? rankGames(games.data, rules, myServices, hasServices && scope === 'mine') : [];
  const liveCount = ranked.filter((r) => r.game.status === 'live').length;
  // The standard row isn't saved yet: Edit makes it the person's own.
  const tune = () => router.push(row.id === STANDARD_LIVE_ROW ? { pathname: '/sports-row' } : { pathname: '/sports-row', params: { id: row.id } });
  const why = games.data ? `${liveCount ? `${liveCount} on now` : 'Nothing on right now'} · ${rulesWhy(rules)}` : rulesWhy(rules);
  const footer = (r: RankedGame) => {
    const names = (r.myApps.length ? r.myApps : r.apps).map((id) => SERVICES.find((s) => s.id === id)?.name).filter(Boolean);
    const where = names.length ? names.slice(0, 2).join(' or ') : r.game.broadcasts[0];
    if (!where) return r.game.status === 'live' ? 'Where to watch' : undefined;
    return r.game.status === 'live' && r.myApps.length ? `Watch on ${where}` : `On ${where}`;
  };
  return (
    <View style={styles.row}>
      <View style={styles.rowHead}>
        <View style={styles.rowTitles}>
          {showCategory ? <Text style={styles.rowCategory}>{row.categoryName.toUpperCase()}</Text> : null}
          <Text style={styles.rowName} numberOfLines={1} accessibilityRole="header">
            {row.name}
          </Text>
          <Text style={styles.rowWhy} numberOfLines={1}>
            {why}
          </Text>
        </View>
        <FocusButton label="Edit" size="small" variant="ghost" onPress={tune} accessibilityLabel={`Edit ${row.name}`} />
      </View>
      {hasServices ? <ScopeSwitch name={row.name} scope={scope} onChange={setScope} /> : null}
      {games.isPending ? (
        <ActivityIndicator color={colors.accent} style={styles.rowSpinner} />
      ) : games.error && !games.data ? (
        <Text style={styles.rowError}>{errorText(games.error, 'Could not load the games.')}</Text>
      ) : ranked.length === 0 ? (
        <Text style={[styles.rowEmptyText, styles.pad]}>
          {hasServices && scope === 'mine'
            ? 'No games on your apps today or tomorrow. Switch to Everywhere to see the rest.'
            : 'No games today or tomorrow. Check back later.'}
        </Text>
      ) : (
        <FlatList<RankedGame>
          key={scope}
          horizontal
          data={ranked}
          keyExtractor={(r) => r.game.externalId}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.rowList}
          ItemSeparatorComponent={() => <View style={{ width: spacing.sm }} />}
          renderItem={({ item }) => (
            <GameCard
              game={item.game}
              live={item.game.status === 'live'}
              clock={item.game.clock}
              footer={footer(item)}
              width={isTV ? 420 : 260}
              onPress={() => openGame(item.game)}
            />
          )}
        />
      )}
    </View>
  );
}

/** How many rows the top pick takes turns between, how many shows from each, and how long each stays. */
const HERO_ROWS = 5;
const HERO_PER_ROW = 4;
const HERO_SECONDS = 8;

const pad = isTV ? spacing.xl : spacing.md;
const HERO_HEIGHT = isTV ? 620 : 480;

const styles = themed(() => ({
  screen: { flex: 1 },
  body: { paddingBottom: spacing.xl * 2 },
  pad: { paddingHorizontal: pad },
  chips: { paddingHorizontal: pad, paddingTop: spacing.sm },
  decideWrap: { marginTop: spacing.lg },
  decide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: isTV ? spacing.lg : spacing.md,
    paddingVertical: isTV ? 20 : 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  decideText: { flex: 1 },
  decideTitle: { color: colors.text, fontSize: isTV ? 26 : 17, fontWeight: '700' },
  decideWhy: { color: colors.textMuted, fontSize: isTV ? 20 : 13, marginTop: 2 },
  spinner: { marginTop: spacing.xl },
  empty: { padding: pad, paddingTop: spacing.xl, maxWidth: 640 },
  emptyTitle: {
    color: colors.text,
    fontSize: isTV ? 44 : 26,
    fontWeight: '800',
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: isTV ? 24 : 16,
    marginTop: spacing.sm,
    lineHeight: isTV ? 34 : 22,
  },
  emptyButton: { marginTop: spacing.lg, alignSelf: 'flex-start' },
  hero: {
    width: '100%',
    backgroundColor: colors.background,
    justifyContent: 'flex-end',
  },
  heroCard: {
    // 'auto', not undefined: on the web undefined leaves width at 100%, so the margins push the card off screen.
    width: 'auto',
    marginHorizontal: pad,
    marginTop: spacing.sm,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    overflow: 'hidden',
    backgroundColor: '#1E1C1B',
  },
  cardText: { paddingHorizontal: 18, paddingBottom: 20, alignItems: 'center', gap: 12 },
  badge: {
    position: 'absolute',
    top: 14,
    left: 14,
    color: '#14161C',
    backgroundColor: '#3FD6B2',
    fontSize: 12,
    fontWeight: '800',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    overflow: 'hidden',
  },
  cardTitle: {
    color: '#F4F1EC',
    fontSize: 40,
    lineHeight: 42,
    fontWeight: '900',
    letterSpacing: -1,
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowRadius: 16,
  },
  cardMeta: { color: 'rgba(244,241,236,0.9)', fontSize: 15, fontWeight: '600', textAlign: 'center' },
  cardButtons: { flexDirection: 'row', gap: 10, alignSelf: 'stretch' },
  cardButton: { flex: 1, minHeight: 50 },
  greeting: { color: colors.text, fontSize: 22, fontWeight: '800', paddingHorizontal: pad, marginTop: spacing.lg, marginBottom: -spacing.sm },
  iconButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 34,
    paddingHorizontal: 10,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  iconButtonText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  refreshButton: { marginRight: spacing.xs },
  scopeSwitch: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    marginLeft: pad,
    marginBottom: spacing.sm,
    padding: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
  },
  scopeOption: {
    paddingHorizontal: isTV ? spacing.md : 12,
    paddingVertical: isTV ? 8 : 5,
    borderRadius: 999,
    borderWidth: isTV ? 2 : 0,
    borderColor: 'transparent',
  },
  scopeOptionOn: { backgroundColor: colors.text },
  scopeOptionFocused: { borderColor: colors.focus },
  scopeLabel: { color: colors.textMuted, fontSize: isTV ? 18 : 12, fontWeight: '700' },
  scopeLabelOn: { color: colors.background },
  heroBlank: { backgroundColor: '#1E1C1B' },
  heroBanner: { width: 'auto', marginTop: spacing.md, borderRadius: 28 },
  heroTopFade: { position: 'absolute', top: 0, left: 0, right: 0 },
  heroBottomFade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '65%',
  },
  heroSpacer: { flex: 1 },
  heroText: {
    paddingHorizontal: pad,
    paddingBottom: spacing.md,
    maxWidth: isTV ? 900 : undefined,
  },
  heroKicker: {
    color: '#FF8A7E',
    fontSize: isTV ? 18 : 11,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  heroTitle: {
    color: '#F4F1EC',
    fontSize: isTV ? 72 : 42,
    lineHeight: isTV ? 76 : 44,
    fontWeight: '900',
    letterSpacing: -1,
    marginTop: 6,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowRadius: 18,
    textShadowOffset: { width: 0, height: 4 },
  },
  heroMeta: {
    color: 'rgba(244,241,236,0.8)',
    fontSize: isTV ? 22 : 14,
    fontWeight: '500',
    marginTop: 6,
  },
  heroButtons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  heroWatch: { flexGrow: isTV ? 0 : 1 },
  row: { marginTop: spacing.lg },
  headButtons: { flexDirection: 'row', gap: spacing.sm },
  rowHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: pad,
    paddingRight: spacing.xs,
    marginBottom: spacing.sm,
  },
  rowTitles: { flex: 1 },
  rowCategory: {
    flexShrink: 1,
    color: colors.accent,
    fontSize: isTV ? 16 : 10,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  rowNameLine: { flexDirection: 'row', alignItems: 'center', gap: isTV ? 12 : spacing.sm },
  rowName: { flexShrink: 1, color: colors.text, fontSize: isTV ? 30 : 19, fontWeight: '800' },
  rowWhy: { color: colors.textMuted, fontSize: isTV ? 18 : 12, marginTop: 2 },
  rowList: { paddingHorizontal: pad },
  rowSpinner: { marginVertical: spacing.lg },
  rowError: { color: colors.danger, paddingHorizontal: pad },
  rowEmpty: {
    marginHorizontal: pad,
    padding: spacing.md,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderStyle: 'dashed',
  },
  rowEmptyText: { color: colors.textMuted, fontSize: isTV ? 20 : 14 },
  addTile: {
    width: PICK_WIDTH,
    height: PICK_WIDTH * 1.5,
    marginLeft: spacing.sm,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.glassBorder,
    backgroundColor: colors.glass,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  addTileText: { color: colors.textMuted, fontSize: isTV ? 18 : 13, fontWeight: '700' },
}));
