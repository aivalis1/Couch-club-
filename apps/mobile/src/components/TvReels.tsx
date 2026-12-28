import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { FocusButton } from '@/components/FocusButton';
import { FocusRow } from '@/components/FocusRow';
import { Notice, errorText } from '@/components/Notice';
import { appleTV } from '@/lib/layout';
import { openTitle } from '@/lib/openTitle';
import { openTrailer } from '@/lib/openWatch';
import { useProfile } from '@/lib/profileApi';
import { trailerSrc, useReels, type Reel, type ReelMode } from '@/lib/reels';
import { colors, spacing, themed } from '@/lib/theme';
import { useRemoteUpDown } from '@/lib/tvRemote';
import { backdropUrl, pickPoster, refKey } from '@/lib/watch';
import { useMarks, useTitleActions, useTitleInfo } from '@/lib/watchApi';

/** The Samsung TV app is a web page, so it can play YouTube's embedded player. */
const plays = Platform.OS === 'web';
const SLIDE_MS = 5000;

/**
 * Reels on a TV. Up and down on the remote move between reels; left and right
 * move along one row of buttons, which stays put so the remote never loses
 * its place. An Apple TV has no web view for YouTube's embedded player (and
 * YouTube allows no other), so there each reel is a moving slideshow of the
 * title's pictures and Play trailer opens the trailer in the YouTube app.
 */
export function TvReels() {
  const params = useLocalSearchParams<{ mode?: string; start?: string }>();
  const [mode, setMode] = useState<ReelMode>(params.mode === 'friends' ? 'friends' : 'you');
  const { reels, loading } = useReels(mode);
  const [at, setAt] = useState<string | undefined>();
  const [startId, setStartId] = useState(params.start);
  const [muted, setMuted] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const onTop = useIsFocused();
  const profile = useProfile();
  const country = profile.data?.country;

  // Kept by title, not by number: reels arrive row by row, which shifts the numbers.
  const found = reels.findIndex((r) => (at ? refKey(r.title) === at : r.title.externalId === startId));
  const index = Math.max(0, found);
  const reel: Reel | undefined = reels[index];
  const info = useTitleInfo(reel?.title, country);
  // Has the next one's pictures and trailer ready before you get there.
  const next = useTitleInfo(reels[index + 1]?.title, country);
  const nextBackdrop = backdropUrl(next.data?.backdropPath, 'w1280');
  useEffect(() => {
    if (nextBackdrop) void Image.prefetch(nextBackdrop);
  }, [nextBackdrop]);

  const marks = useMarks(reel?.title ?? { kind: 'movie', externalId: '' });
  const actions = useTitleActions();
  const report = { onError: (err: unknown) => setMessage(errorText(err)) };

  const move = (by: 1 | -1) => {
    const to = reels[index + by];
    if (!to) return;
    setMessage(null);
    setAt(refKey(to.title));
  };
  useRemoteUpDown(move, onTop);

  const switchMode = () => {
    setMode(mode === 'you' ? 'friends' : 'you');
    setAt(undefined);
    setStartId(undefined);
    setMessage(null);
  };

  const key = info.data?.trailerKey;
  const pictures = useMemo(() => {
    if (!reel) return [];
    const main = info.data?.backdropPath ?? reel.title.backdropPath;
    const paths = [...new Set([main, ...(info.data?.stills ?? [])].filter((p): p is string => !!p))];
    return paths.map((p) => backdropUrl(p, 'w1280')!);
  }, [reel, info.data]);
  const overview = info.data?.overview ?? reel?.title.overview;
  const meta = reel ? [reel.title.year, reel.title.kind === 'movie' ? 'Film' : 'Series', info.data?.genres?.slice(0, 2).join(', ')].filter(Boolean).join(' · ') : '';
  const otherMode = mode === 'you' ? "Friends' reels" : 'Reels for you';

  return (
    <View style={styles.screen}>
      {reel ? (
        <>
          <Slideshow key={refKey(reel.title)} pictures={pictures} poster={pickPoster(reel.title, 'w500')} running={onTop} />
          {plays && onTop && key ? (
            <View style={StyleSheet.absoluteFill} pointerEvents="none">
              <iframe
                title="Trailer"
                src={trailerSrc(key, muted)}
                allow="autoplay; encrypted-media"
                tabIndex={-1}
                style={{ width: '100%', height: '100%', border: 0, display: 'block' }}
              />
            </View>
          ) : null}
        </>
      ) : null}
      <LinearGradient colors={['transparent', 'rgba(0,0,0,0.6)', 'rgba(0,0,0,0.94)']} style={styles.scrim} pointerEvents="none" />

      {reel ? (
        <View style={styles.place} pointerEvents="none">
          <Ionicons name="chevron-up" size={30} color="#fff" style={index === 0 && styles.off} />
          <Text style={styles.placeText}>
            {index + 1} of {reels.length}
          </Text>
          <Ionicons name="chevron-down" size={30} color="#fff" style={index >= reels.length - 1 && styles.off} />
        </View>
      ) : (
        <View style={styles.empty}>
          {loading ? (
            <ActivityIndicator color={colors.accent} size="large" />
          ) : (
            <Text style={styles.emptyText}>{mode === 'friends' ? 'When friends post what they are watching, their reels show up here.' : 'Make a row on Home and its picks show up here as reels.'}</Text>
          )}
        </View>
      )}

      <View style={styles.bottom}>
        {reel ? (
          <View style={styles.words}>
            <View style={styles.whyLine}>
              {reel.friend ? <Avatar name={reel.friend.name} url={reel.friend.avatarUrl} size={34} /> : null}
              <Text style={styles.why} numberOfLines={1}>
                {reel.why}
              </Text>
            </View>
            <Text style={styles.name} numberOfLines={2} accessibilityRole="header">
              {reel.title.name}
            </Text>
            <Text style={styles.meta}>{meta}</Text>
            {reel.note ? (
              <Text style={styles.note} numberOfLines={2}>
                “{reel.note}”
              </Text>
            ) : overview ? (
              <Text style={styles.overview} numberOfLines={3}>
                {overview}
              </Text>
            ) : null}
          </View>
        ) : null}
        {message ? <Notice text={message} tone="error" /> : null}
        {/* Always the same buttons in the same places, so the remote stays where it is from reel to reel. */}
        <FocusRow style={styles.buttons}>
          {plays ? (
            <FocusButton label={muted ? 'Sound on' : 'Mute'} size="small" variant="photoGlass" preferFocus onPress={() => setMuted(!muted)} />
          ) : (
            <FocusButton
              label={info.isSuccess && !key ? 'No trailer yet' : 'Play trailer'}
              size="small"
              variant="primary"
              icon={<Ionicons name="play" size={22} color={colors.onAccent} />}
              preferFocus
              disabled={!key}
              onPress={async () => {
                setMessage(null);
                if (key && !(await openTrailer(key))) setMessage('Trailers play in the YouTube app. Install YouTube on this TV, then try again.');
              }}
            />
          )}
          <FocusButton label="Where to watch" size="small" variant="photoGlass" disabled={!reel} onPress={() => reel && openTitle(reel.title)} />
          <FocusButton label={marks.loved ? 'Loved ✓' : 'Love'} size="small" variant="photoGlass" disabled={!reel} onPress={() => reel && actions.setLoved.mutate({ title: reel.title, loved: !marks.loved }, report)} />
          <FocusButton label={marks.saved ? 'Saved ✓' : 'Save'} size="small" variant="photoGlass" disabled={!reel} onPress={() => reel && actions.setSaved.mutate({ title: reel.title, saved: !marks.saved }, report)} />
          <FocusButton
            label="Share"
            size="small"
            variant="photoGlass"
            disabled={!reel}
            onPress={() =>
              reel &&
              router.push({
                pathname: '/share',
                params: { kind: reel.title.kind, id: reel.title.externalId, name: reel.title.name, poster: reel.title.posterPath ?? '', year: reel.title.year ? String(reel.title.year) : '' },
              })
            }
          />
          <FocusButton label={otherMode} size="small" variant="photoGlass" onPress={switchMode} />
        </FocusRow>
        <Text style={styles.hint}>
          Press up or down for more reels{plays ? '' : `. Trailers open in the YouTube app${appleTV ? '; press the TV button to come back' : ''}`}.
        </Text>
      </View>
    </View>
  );
}

/** The title's pictures, one after another, each drifting slowly closer. */
function Slideshow({ pictures, poster, running }: { pictures: string[]; poster?: string; running: boolean }) {
  const [slide, setSlide] = useState(0);
  const [zoom] = useState(() => new Animated.Value(1));
  const count = pictures.length;

  useEffect(() => {
    if (!running || count < 2) return;
    const t = setInterval(() => setSlide((s) => s + 1), SLIDE_MS);
    return () => clearInterval(t);
  }, [running, count]);

  const drift = useCallback(() => {
    const to = (toValue: number) => Animated.timing(zoom, { toValue, duration: SLIDE_MS * 2, easing: Easing.inOut(Easing.quad), useNativeDriver: Platform.OS !== 'web' });
    return Animated.loop(Animated.sequence([to(1.1), to(1)]));
  }, [zoom]);
  useEffect(() => {
    if (!running) return;
    const a = drift();
    a.start();
    return () => a.stop();
  }, [running, drift]);

  const source = count ? pictures[slide % count] : undefined;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: zoom }] }]} pointerEvents="none">
      {source ? (
        <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" transition={900} />
      ) : poster ? (
        <Image source={poster} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={30} />
      ) : null}
    </Animated.View>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: '#000', overflow: 'hidden' },
  scrim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '75%' },
  place: { position: 'absolute', right: spacing.xl, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  placeText: { color: '#fff', fontSize: 18, fontWeight: '700', textShadowColor: 'rgba(0,0,0,0.8)', textShadowRadius: 6 },
  off: { opacity: 0.25 },
  empty: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', padding: 120 },
  emptyText: { color: '#fff', fontSize: 26, textAlign: 'center', lineHeight: 36 },
  bottom: { position: 'absolute', left: spacing.xl, right: spacing.xl, bottom: 34, gap: spacing.md },
  words: { gap: 6, maxWidth: 860 },
  whyLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  why: { color: colors.accent, fontSize: 20, fontWeight: '800', flexShrink: 1 },
  name: { color: '#fff', fontSize: 50, fontWeight: '900' },
  meta: { color: '#E2DFF5', fontSize: 20 },
  note: { color: '#fff', fontSize: 22, fontStyle: 'italic', lineHeight: 30 },
  overview: { color: '#fff', fontSize: 20, lineHeight: 28 },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  hint: { color: 'rgba(255,255,255,0.7)', fontSize: 16 },
}));
