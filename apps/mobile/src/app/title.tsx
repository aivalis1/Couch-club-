import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, Platform, Share, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from '@/components/TvScroll';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Attribution } from '@/components/Attribution';
import { FocusButton } from '@/components/FocusButton';
import { FocusRow } from '@/components/FocusRow';
import { Notice, errorText } from '@/components/Notice';
import { useProfile } from '@/lib/profileApi';
import { colors, spacing, themed } from '@/lib/theme';
import { backdropUrl, bestWatchOption, pickPoster, serviceNames, watchOptions, watchUrls, type PickTitle, type WatchOption } from '@/lib/watch';
import { useShare } from '@/lib/friendsApi';
import { useHasLinkedTv, useSendToTv } from '@/lib/tvApi';
import { openFirst } from '@/lib/openWatch';
import { useAppleTvPage } from '@/lib/appleTv';
import { useMarks, useTitleActions, useTitleInfo, useWatchRows } from '@/lib/watchApi';
import { androidTV, appleTV, bigScreen, pageColumn, realTV, tvLinks } from '@/lib/layout';

const isTV = bigScreen;
/** The remote's voice button: Siri on an Apple TV, Alexa on a Fire TV. */
const voiceButton = androidTV ? 'Alexa' : 'Siri';

/**
 * A title's page: where to watch it, its trailer, and the person's marks:
 * Save, Loved it (which teaches the row it came from) and Not for me.
 */
export default function TitlePage() {
  const p = useLocalSearchParams<{ kind: string; id: string; name?: string; year?: string; poster?: string; backdrop?: string; row?: string }>();
  const kind = p.kind === 'movie' ? 'movie' : 'show';
  const ref = { kind, externalId: String(p.id) } as const;
  const profile = useProfile();
  const info = useTitleInfo(ref, profile.data?.country);
  const marks = useMarks(ref);
  const actions = useTitleActions();
  const rows = useWatchRows();
  const row = p.row ? rows.rows.find((r) => r.id === p.row) : undefined;
  const [error, setError] = useState<string | null>(null);
  // The TV can only open apps that are installed and accept links.
  const [cantOpen, setCantOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const sendToTv = useSendToTv();
  const hasTv = useHasLinkedTv();
  const tellFriends = useShare();
  // A shared link opens this page first, with nothing to go back to.
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const title: PickTitle = {
    ...ref,
    name: info.data?.name ?? p.name ?? '',
    year: info.data?.year ?? (p.year ? Number(p.year) : undefined),
    posterPath: info.data?.posterPath ?? (p.poster || undefined),
    backdropPath: info.data?.backdropPath ?? (p.backdrop || undefined),
  };
  const watch = info.data ? bestWatchOption(info.data.offers, profile.data?.myServices ?? [], profile.data?.country ?? 'US') : undefined;
  const also = info.data ? serviceNames(info.data.offers) : [];
  // When it plays in more than one place, the others get their own buttons.
  const others = info.data ? watchOptions(info.data.offers, profile.data?.myServices ?? [], profile.data?.country ?? 'US').filter((o) => o.serviceId !== watch?.serviceId || o.provider !== watch?.provider).slice(0, 3) : [];
  const serviceName = (o: WatchOption) => o.label.replace(/^(Watch on|On|Free on) /, '');
  const watchLinks = watchUrls(watch, title.name, info.data?.watchLink, tvLinks);
  const meta = [title.year, kind === 'movie' ? 'Film' : 'Series', info.data?.runtimeMinutes ? `${info.data.runtimeMinutes} min` : null, info.data?.genres?.slice(0, 2).join(', ')]
    .filter(Boolean)
    .join(' · ');
  // On the Apple TV, Prime Video, Max and the rest don't take links to a show,
  // but Apple's TV app does and plays it in them. Netflix and YouTube aren't in it.
  const viaAppleTv = appleTV && !!watch?.serviceId && !['netflix', 'youtube'].includes(watch.serviceId);
  const anyViaAppleTv = appleTV && [watch, ...others].some((o) => !!o?.serviceId && !['netflix', 'youtube'].includes(o.serviceId));
  const appleTvPage = useAppleTvPage(title.name, kind, title.year, anyViaAppleTv);
  const openLinks = viaAppleTv && appleTvPage.data ? [appleTvPage.data, ...watchLinks] : watchLinks;
  const linksFor = (o: WatchOption) => {
    const urls = watchUrls(o, title.name, info.data?.watchLink, tvLinks);
    const apple = appleTV && appleTvPage.data && o.serviceId && !['netflix', 'youtube'].includes(o.serviceId);
    return apple ? [appleTvPage.data!, ...urls] : urls;
  };
  const openOption = async (urls: string[]) => {
    setCantOpen(false);
    if (await openFirst(urls)) actions.startWatching.mutate({ title });
    else setCantOpen(true);
  };
  const report = { onError: (err: unknown) => setError(errorText(err)) };
  const backdrop = backdropUrl(title.backdropPath, isTV ? 'w1280' : 'w780');
  const art = backdrop ?? pickPoster(title, 'w500');
  const overview = info.data?.overview ?? '';

  const close = <FocusButton label="Close" size="small" variant="secondary" onPress={leave} style={isTV ? styles.closeBig : styles.close} />;
  // The whole picture, never cropped, with what it's about right under it.
  const about = (
    <>
      <View style={[styles.art, realTV && !!art && styles.artClear]}>
        {art ? <Image source={art} style={StyleSheet.absoluteFill} contentFit="contain" contentPosition={realTV ? 'top left' : 'center'} transition={200} /> : null}
        {isTV ? null : close}
      </View>
      <View style={styles.words}>
        <Text style={[styles.name, isTV && title.name.length > 26 && styles.nameLong]} accessibilityRole="header">
          {title.name}
        </Text>
        {meta ? <Text style={styles.meta}>{meta}</Text> : null}
        {overview ? <Text style={[styles.overview, realTV && overview.length > 300 && (overview.length > 520 ? styles.overviewLongest : styles.overviewLong)]}>{overview}</Text> : null}
      </View>
    </>
  );
  const buttons = (
    <>
      {info.isPending ? <ActivityIndicator color={colors.accent} style={styles.spinner} /> : null}
      {info.error ? <Notice text={errorText(info.error, 'Could not load the details.')} tone="error" /> : null}

      <FocusRow style={styles.mainButtons}>
        <FocusButton
          label={watch?.label ?? 'Where to watch'}
          variant="primary"
          preferFocus
          disabled={!watchLinks.length}
          onPress={() => openOption(openLinks)}
          style={styles.grow}
        />
        {info.data?.trailerKey ? (
          <FocusButton
            label="Trailer"
            onPress={async () => {
              const key = info.data!.trailerKey;
              // On a TV the YouTube app plays it; there's no browser.
              if (!(await openFirst(
                  androidTV
                    ? [`vnd.youtube:${key}`, `https://www.youtube.com/watch?v=${key}`]
                    : realTV
                      ? [`youtube://www.youtube.com/watch?v=${key}`]
                      : [`https://www.youtube.com/watch?v=${key}`],
                ))) setCantOpen(true);
            }}
          />
        ) : null}
      </FocusRow>
      {viaAppleTv && appleTvPage.data ? <Text style={styles.note}>Opens in Apple's TV app. Choose Play there to watch it in {watch?.label.replace(/^(Watch on|On|Free on) /, '')}.</Text> : null}
      {others.length ? (
        <FocusRow style={styles.marks}>
          {others.map((o) => (
            <FocusButton key={o.serviceId ?? o.provider} label={`Open in ${serviceName(o)}`} size="small" onPress={() => openOption(linksFor(o))} style={styles.mark} />
          ))}
        </FocusRow>
      ) : null}
      {/* If the app opens without the show, paste the name into its search. */}
      {!realTV && watchLinks.length ? (
        <FocusButton label={copied ? 'Copied' : 'Copy title'} size="small" variant="ghost" onPress={() => copyName(title.name).then(setCopied)} style={styles.copy} />
      ) : null}
      {realTV && watch && watch.serviceId !== 'netflix' ? (
        <Text style={styles.note}>Didn't land on the show? Search for "{title.name}" in the app, or hold the {voiceButton} button and say it.</Text>
      ) : null}
      {realTV && watch?.serviceId === 'netflix' ? (
        <Text style={styles.note}>Netflix opens on its home screen. Search for "{title.name}" there, or hold the {voiceButton} button and say "{title.name} on Netflix".</Text>
      ) : null}
      {cantOpen ? (
        <Notice text={`Couldn't open it from here. Open ${watch?.label.replace(/^Watch on /, '') ?? 'the app'} on your TV and search for "${title.name}".`} />
      ) : null}
      {info.data && !watch ? <Text style={styles.note}>Not streaming in your country right now.</Text> : null}
      {watch?.abroad ? <Text style={styles.note}>Streams in {watch.abroad}. It may not play outside {watch.abroad}.</Text> : null}
      {watch && !watch.mine && !watch.abroad && profile.data?.myServices.length ? (
        <Text style={styles.note}>Not on your services. Tap to see every way to watch.</Text>
      ) : null}
      {also.length ? <Text style={styles.note}>Streaming on {also.slice(0, 4).join(', ')}</Text> : null}

      <FocusRow style={styles.marks}>
        {marks.watching ? (
          <FocusButton
            label="Done watching"
            size="small"
            busy={actions.finishWatching.isPending}
            onPress={() => actions.finishWatching.mutate({ title }, report)}
            style={styles.mark}
          />
        ) : null}
        <FocusButton
          label={marks.saved ? 'Saved ✓' : 'Save'}
          size="small"
          busy={actions.setSaved.isPending}
          onPress={() => actions.setSaved.mutate({ title, saved: !marks.saved }, report)}
          style={styles.mark}
        />
        <FocusButton
          label={marks.loved ? 'Loved it ✓' : 'Loved it'}
          size="small"
          busy={actions.setLoved.isPending}
          onPress={() => actions.setLoved.mutate({ title, loved: !marks.loved, rowId: row?.id }, report)}
          style={styles.mark}
        />
        <FocusButton
          label={marks.notForMe ? 'Not for me ✓' : 'Not for me'}
          size="small"
          busy={actions.setNotForMe.isPending}
          onPress={() =>
            actions.setNotForMe.mutate(
              { title, notForMe: !marks.notForMe },
              { ...report, onSuccess: () => !marks.notForMe && leave() },
            )
          }
          style={styles.mark}
        />
        <FocusButton
          label="Add to row"
          size="small"
          onPress={() =>
            router.push({
              pathname: '/add-to-row',
              params: { kind, id: ref.externalId, name: title.name, poster: title.posterPath ?? '', backdrop: title.backdropPath ?? '', year: title.year ? String(title.year) : '' },
            })
          }
          style={styles.mark}
        />
        <FocusButton
          label="Share"
          size="small"
          onPress={() =>
            router.push({
              pathname: '/share',
              params: { kind, id: ref.externalId, name: title.name, poster: title.posterPath ?? '', year: title.year ? String(title.year) : '' },
            })
          }
          style={styles.mark}
        />
      </FocusRow>
      {realTV ? (
        <FocusRow style={styles.tvPrompt}>
          <Text style={styles.tvPromptText}>{tellFriends.isSuccess ? 'Posted. Your friends can see you are watching.' : 'Tell your friends you are watching?'}</Text>
          {/* Stays after posting (as Posted), so the remote isn't dropped and sent to the top of the page. */}
          <FocusButton
            label={tellFriends.isSuccess ? 'Posted ✓' : 'Yes, post it'}
            variant={tellFriends.isSuccess ? 'secondary' : 'primary'}
            size="small"
            busy={tellFriends.isPending}
            disabled={tellFriends.isSuccess}
            onPress={() => tellFriends.mutate({ title, watching: true, recommend: false, headline: '', body: '', groupIds: [] }, report)}
          />
        </FocusRow>
      ) : null}
      {!realTV && hasTv ? (
        <FocusButton
          label={sendToTv.isSuccess ? 'Sent to your TV ✓' : 'Send to TV'}
          size="small"
          variant="ghost"
          busy={sendToTv.isPending}
          onPress={() => sendToTv.mutate(title, report)}
          style={styles.toTv}
        />
      ) : null}
      {row ? (
        <Text style={styles.note}>
          {marks.loved ? `Your ${row.name} row is learning from this.` : `"Loved it" teaches your ${row.name} row.`}
        </Text>
      ) : null}
      {error ? <Notice text={error} tone="error" /> : null}
    </>
  );

  // On a TV the picture and description stay put on the left while the remote
  // moves through the buttons on the right, so scrolling never cuts them off.
  if (realTV) {
    return (
      <SafeAreaView style={[styles.screen, styles.columns]}>
        <View style={styles.aboutColumn}>{about}</View>
        <View style={styles.buttonColumn}>
          <ScrollView contentContainerStyle={styles.tvButtons} showsVerticalScrollIndicator={false}>
            <FocusRow>{close}</FocusRow>
            {buttons}
            <Attribution />
          </ScrollView>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.body}>
        {isTV ? (
          <View style={[styles.columns, pageColumn]}>
            <View style={styles.aboutColumn}>{about}</View>
            <View style={styles.buttonColumn}>
              {close}
              {buttons}
              <Attribution />
            </View>
          </View>
        ) : (
          <>
            {about}
            <View style={styles.content}>{buttons}</View>
            <Attribution />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * Puts a title's name where it can be pasted into a streaming app's search.
 * Browsers copy it straight away; on a phone the share sheet opens with Copy.
 * Returns true once it is on the clipboard (browsers only).
 */
async function copyName(name: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    try {
      await navigator.clipboard.writeText(name);
      return true;
    } catch {
      return false;
    }
  }
  await Share.share({ message: name });
  return false;
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { paddingBottom: spacing.xl },
  // Pictures are 16:9. On a TV this one gives up some height when the words under it need the room.
  art: realTV
    ? { height: 388, flexShrink: 1, minHeight: 200, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.surface }
    : { width: '100%', aspectRatio: 16 / 9, backgroundColor: colors.surface, borderRadius: isTV ? 18 : 0, overflow: 'hidden' },
  artClear: { backgroundColor: 'transparent' },
  close: { position: 'absolute', top: spacing.md, right: spacing.md },
  closeBig: { alignSelf: 'flex-end' },
  // Big screens: picture and description on the left, buttons on the right.
  columns: { flexDirection: 'row', gap: spacing.xl, padding: isTV ? spacing.xl : 0, paddingVertical: realTV ? 28 : spacing.xl },
  aboutColumn: { flex: 1.25 },
  buttonColumn: { flex: 1 },
  tvButtons: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  words: { paddingHorizontal: isTV ? 0 : spacing.md, paddingTop: spacing.md },
  content: { paddingHorizontal: spacing.md },
  name: { color: colors.text, fontSize: isTV ? 48 : 26, fontWeight: '800' },
  nameLong: { fontSize: 34 },
  meta: { color: colors.textMuted, fontSize: isTV ? 22 : 14, marginTop: 4 },
  spinner: { marginVertical: spacing.md },
  mainButtons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  grow: { flex: 1 },
  tvWatch: { color: colors.accent, fontSize: 26, fontWeight: '800' },
  toTv: { alignSelf: 'flex-start', marginTop: spacing.sm },
  tvPrompt: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: 22, padding: spacing.md, marginTop: spacing.md },
  tvPromptText: { color: colors.text, fontSize: 22, flex: 1 },
  note: { color: colors.textMuted, fontSize: isTV ? 20 : 13, marginTop: spacing.sm },
  marks: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  mark: { flexGrow: 1 },
  copy: { alignSelf: 'flex-start' },
  overview: { color: colors.text, fontSize: isTV ? 24 : 15, lineHeight: isTV ? 34 : 22, marginTop: 12 },
  overviewLong: { fontSize: 20, lineHeight: 28 },
  overviewLongest: { fontSize: 18, lineHeight: 25 },
}));
