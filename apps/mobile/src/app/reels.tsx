import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View, type ListViewToken } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { pageZoom, useScreen, wideWeb } from '@/lib/layout';
import { useProfile } from '@/lib/profileApi';
import { useReels, type Reel, type ReelMode } from '@/lib/reels';
import { colors, spacing, themed } from '@/lib/theme';
import { openTitle } from '@/lib/openTitle';
import { pickPoster, refKey } from '@/lib/watch';
import { useMarks, useTitleActions, useTitleInfo } from '@/lib/watchApi';

// tvOS has no web view, so the trailer player is left out of the Apple TV app.
const { WebView } = (Platform.isTV ? {} : require('react-native-webview')) as typeof import('react-native-webview');

/**
 * Reels: full-screen trailers you swipe through. For you comes from your
 * Watch rows; Friends is what friends posted. Each one plays a short slice
 * of the official trailer through YouTube's own player.
 */
export default function Reels() {
  const params = useLocalSearchParams<{ mode?: string; start?: string }>();
  const [mode, setMode] = useState<ReelMode>(params.mode === 'friends' ? 'friends' : 'you');
  const { reels, loading } = useReels(mode);
  const { height, width } = useScreen();
  const insets = useSafeAreaInsets();
  const [active, setActive] = useState(0);
  const list = useRef<FlatList<Reel>>(null);
  // On a computer each reel plays in a phone-shaped stage in the middle of
  // the window, with its buttons beside it, instead of stretching edge to edge.
  const stage = stageWidth(width, height);
  const edge = (width - stage) / 2;
  const startedAt = useRef<string | undefined>(params.start);

  // Open at the reel that was tapped in the strip, once it has loaded.
  useEffect(() => {
    if (!startedAt.current || !reels.length) return;
    const index = reels.findIndex((r) => r.title.externalId === startedAt.current);
    startedAt.current = undefined;
    if (index > 0) {
      setActive(index);
      requestAnimationFrame(() => list.current?.scrollToIndex({ index, animated: false }));
    }
  }, [reels]);

  const onViewable = useRef(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const first = viewableItems.find((v) => v.isViewable);
    if (first?.index != null) setActive(first.index);
  }).current;

  // On a computer: arrow buttons beside the stage and the arrow keys move between reels.
  const goTo = (index: number) => {
    if (index < 0 || index >= reels.length) return;
    setActive(index);
    list.current?.scrollToIndex({ index, animated: true });
  };
  const goToRef = useRef(goTo);
  goToRef.current = goTo;
  const activeRef = useRef(active);
  activeRef.current = active;
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') goToRef.current(activeRef.current + 1);
      else if (e.key === 'ArrowUp') goToRef.current(activeRef.current - 1);
      else if (e.key === 'Escape') router.back();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const switchMode = (m: ReelMode) => {
    setMode(m);
    setActive(0);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  };

  return (
    <View style={styles.screen}>
      <FlatList
        ref={list}
        data={reels}
        keyExtractor={(r) => refKey(r.title)}
        pagingEnabled
        showsVerticalScrollIndicator={false}
        decelerationRate="fast"
        getItemLayout={(_, index) => ({
          length: height,
          offset: height * index,
          index,
        })}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        windowSize={3}
        renderItem={({ item, index }) => <ReelPage reel={item} active={index === active} height={height} width={width} stage={stage} bottom={insets.bottom} />}
        ListEmptyComponent={
          <View style={[styles.empty, { height }]}>
            {loading ? (
              <ActivityIndicator color={colors.accent} />
            ) : (
              <Text style={styles.emptyText}>{mode === 'friends' ? 'When friends post what they are watching, their trailers show up here.' : 'Make a Watch row and its picks show up here as Reels.'}</Text>
            )}
          </View>
        }
      />
      {stage < width && reels.length > 1 ? (
        <View style={[styles.arrows, { left: edge + stage + spacing.md, top: height / 2 - 56 }]}>
          <ArrowButton icon="chevron-up" label="Previous reel" disabled={active === 0} onPress={() => goTo(active - 1)} />
          <ArrowButton icon="chevron-down" label="Next reel" disabled={active >= reels.length - 1} onPress={() => goTo(active + 1)} />
        </View>
      ) : null}
      <View
        style={[
          styles.top,
          {
            top: insets.top + spacing.sm,
            left: edge + spacing.md,
            right: edge + spacing.md,
          },
        ]}
        pointerEvents="box-none"
      >
        <View style={styles.modes}>
          <ModeButton label="For you" on={mode === 'you'} onPress={() => switchMode('you')} />
          <ModeButton label="Friends" on={mode === 'friends'} onPress={() => switchMode('friends')} />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Close reels" onPress={() => router.back()} style={styles.close}>
          <Ionicons name="close" size={24} color="#fff" />
        </Pressable>
      </View>
    </View>
  );
}

/** A 9:16 stage on a wide window; the whole screen on a phone. */
function stageWidth(width: number, height: number) {
  if (!wideWeb) return width;
  return Math.min(width, Math.round((height * 9) / 16));
}

function ArrowButton({ icon, label, disabled, onPress }: { icon: 'chevron-up' | 'chevron-down'; label: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={[styles.arrow, disabled && styles.arrowOff]}>
      <Ionicons name={icon} size={26} color="#fff" />
    </Pressable>
  );
}

function ModeButton({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={onPress} style={[styles.mode, on && styles.modeOn]}>
      <Text style={[styles.modeText, on && styles.modeTextOn]}>{label}</Text>
    </Pressable>
  );
}

/** YouTube's embedded player, muted or not, playing a slice of the trailer on a loop. */
function trailerSrc(key: string, muted: boolean) {
  const q = new URLSearchParams({
    autoplay: '1',
    mute: muted ? '1' : '0',
    playsinline: '1',
    controls: '0',
    rel: '0',
    modestbranding: '1',
    loop: '1',
    playlist: key,
    start: '8',
    end: '38',
  });
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(key)}?${q}`;
}

function trailerHtml(key: string, muted: boolean) {
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}.f{position:absolute;inset:0;display:flex;align-items:center}iframe{width:100%;aspect-ratio:16/9;border:0}</style></head>
<body><div class="f"><iframe src="${trailerSrc(key, muted)}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div></body></html>`;
}

function ReelPage({ reel, active, height, width, stage, bottom }: { reel: Reel; active: boolean; height: number; width: number; stage: number; bottom: number }) {
  const profile = useProfile();
  const info = useTitleInfo(active ? reel.title : undefined, profile.data?.country);
  const marks = useMarks(reel.title);
  const actions = useTitleActions();
  const [paused, setPaused] = useState(false);
  // Browsers only autoplay muted video, so the web starts muted.
  const [muted, setMuted] = useState(Platform.OS === 'web');
  const poster = pickPoster(reel.title, 'w500');
  const key = info.data?.trailerKey;
  const playing = active && !paused && !!key && !Platform.isTV;

  useEffect(() => {
    if (!active) setPaused(false);
  }, [active]);

  const wide = stage < width;
  // The trailer band is exactly 16:9 across the stage, centred a little above the middle.
  const videoHeight = Math.round((stage * 9) / 16);
  const video = {
    position: 'absolute' as const,
    left: 0,
    right: 0,
    height: videoHeight,
    top: Math.round(height * 0.4 - videoHeight / 2),
    backgroundColor: '#000',
  };

  return (
    <View style={{ height, width, backgroundColor: '#000', alignItems: 'center', overflow: 'hidden' }}>
      {wide && poster ? (
        <>
          {/* Scaled up so the blur's soft edges fall outside the window (Safari shows them as white bands). */}
          <Image source={poster} style={[StyleSheet.absoluteFill, styles.backdrop]} contentFit="cover" blurRadius={40} />
          <View style={[StyleSheet.absoluteFill, styles.backdropDim]} />
        </>
      ) : null}
      <View style={{ height, width: stage }}>
        <View style={[StyleSheet.absoluteFill, styles.stage, wide && styles.stageWide]}>
          {poster ? <Image source={poster} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
          {playing ? <View style={[StyleSheet.absoluteFill, styles.playingDim]} /> : null}
          <LinearGradient colors={['rgba(0,0,0,0.45)', 'transparent']} style={styles.scrimTop} pointerEvents="none" />
          <LinearGradient colors={['transparent', 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0.9)']} style={styles.scrimBottom} pointerEvents="none" />
          {playing && Platform.OS === 'web' ? (
            <View style={video} pointerEvents="none">
              <iframe
                title="Trailer"
                src={trailerSrc(key, muted)}
                allow="autoplay; encrypted-media; picture-in-picture"
                // The page is scaled with CSS zoom on a computer. The player gets real pixel
                // sizes with the zoom undone, or Safari draws it small inside a black box.
                style={{ width: `${Math.round(stage * pageZoom())}px`, height: `${Math.round(videoHeight * pageZoom())}px`, border: 0, display: 'block', zoom: 1 / pageZoom() } as React.CSSProperties}
              />
            </View>
          ) : null}
          {playing && Platform.OS !== 'web' ? (
            <WebView
              source={{
                html: trailerHtml(key, muted),
                baseUrl: 'https://couchclub.app',
              }}
              style={video}
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              scrollEnabled={false}
              originWhitelist={['*']}
              javaScriptEnabled
            />
          ) : null}
          <Pressable accessibilityRole="button" accessibilityLabel={paused ? 'Play' : 'Pause'} onPress={() => setPaused(!paused)} style={StyleSheet.absoluteFill}>
            {paused ? (
              <View style={styles.pausedIcon}>
                <Ionicons name="play" size={44} color="#fff" />
              </View>
            ) : null}
          </Pressable>
          {active && info.isLoading ? <ActivityIndicator color="#fff" style={styles.loading} /> : null}
          {active && info.isSuccess && !key ? <Text style={styles.noTrailer}>No trailer for this one yet</Text> : null}
        </View>

        <View style={[styles.side, wide ? { right: 'auto', left: stage + spacing.md } : null, { bottom: bottom + (wide ? spacing.lg : 150) }]}>
          <SideButton
            icon={marks.loved ? 'heart' : 'heart-outline'}
            color={marks.loved ? '#FF6B5E' : '#fff'}
            label="Love"
            onPress={() =>
              actions.setLoved.mutate({
                title: reel.title,
                loved: !marks.loved,
              })
            }
          />
          <SideButton
            icon={marks.saved ? 'bookmark' : 'bookmark-outline'}
            color={marks.saved ? colors.accent : '#fff'}
            label="Save"
            onPress={() =>
              actions.setSaved.mutate({
                title: reel.title,
                saved: !marks.saved,
              })
            }
          />
          <SideButton
            icon="paper-plane-outline"
            label="Share"
            onPress={() =>
              router.push({
                pathname: '/share',
                params: {
                  kind: reel.title.kind,
                  id: reel.title.externalId,
                  name: reel.title.name,
                  poster: reel.title.posterPath ?? '',
                  year: reel.title.year ? String(reel.title.year) : '',
                },
              })
            }
          />
          <SideButton icon={muted ? 'volume-mute' : 'volume-high'} label={muted ? 'Sound' : 'Mute'} onPress={() => setMuted(!muted)} />
        </View>

        <View style={[styles.bottom, wide && styles.bottomWide, { paddingBottom: bottom + spacing.md }]}>
          {reel.friend ? (
            <View style={styles.friendLine}>
              <Avatar name={reel.friend.name} url={reel.friend.avatarUrl} size={26} />
              <Text style={styles.why} numberOfLines={1}>
                {reel.why}
              </Text>
            </View>
          ) : (
            <Text style={styles.why}>{reel.why}</Text>
          )}
          {reel.note ? (
            <Text style={styles.note} numberOfLines={2}>
              “{reel.note}”
            </Text>
          ) : null}
          <Text style={styles.name} numberOfLines={2}>
            {reel.title.name}
          </Text>
          <Text style={styles.meta}>{[reel.title.year, reel.title.kind === 'movie' ? 'Film' : 'Series'].filter(Boolean).join(' · ')}</Text>
          <Pressable accessibilityRole="button" onPress={() => openTitle(reel.title)} style={styles.watch}>
            <Ionicons name="play" size={18} color={colors.onAccent} />
            <Text style={styles.watchText}>Watch</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function SideButton({ icon, label, onPress, color = '#fff' }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.sideButton} hitSlop={6}>
      <View style={styles.sideIcon}>
        <Ionicons name={icon} size={26} color={color} />
      </View>
      <Text style={styles.sideLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: '#000' },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 22,
  },
  top: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modes: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 12,
    padding: 3,
  },
  mode: {
    paddingHorizontal: 14,
    height: 32,
    borderRadius: 9,
    justifyContent: 'center',
  },
  modeOn: { backgroundColor: colors.accent },
  modeText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  modeTextOn: { color: colors.onAccent },
  close: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrows: { position: 'absolute', gap: spacing.sm },
  arrow: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  arrowOff: { opacity: 0.35 },
  backdrop: { transform: [{ scale: 1.25 }] },
  backdropDim: { backgroundColor: 'rgba(0,0,0,0.65)' },
  playingDim: { backgroundColor: 'rgba(0,0,0,0.7)' },
  stage: { overflow: 'hidden', backgroundColor: '#000' },
  stageWide: {
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  scrimTop: { position: 'absolute', left: 0, right: 0, top: 0, height: 120 },
  scrimBottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '45%',
  },
  pausedIcon: {
    position: 'absolute',
    top: '45%',
    alignSelf: 'center',
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loading: { position: 'absolute', top: '45%', alignSelf: 'center' },
  noTrailer: {
    position: 'absolute',
    top: '45%',
    alignSelf: 'center',
    color: '#fff',
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    overflow: 'hidden',
  },
  side: {
    position: 'absolute',
    right: spacing.sm,
    alignItems: 'center',
    gap: spacing.md,
  },
  sideButton: { alignItems: 'center' },
  sideIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideLabel: { color: '#fff', fontSize: 11, fontWeight: '700', marginTop: 2 },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 72,
    bottom: 0,
    paddingHorizontal: spacing.md,
    gap: 4,
  },
  bottomWide: { right: 0, paddingHorizontal: spacing.lg },
  friendLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  why: { color: colors.accent, fontWeight: '800', fontSize: 13, flexShrink: 1, textShadowColor: 'rgba(0,0,0,0.8)', textShadowRadius: 4 },
  note: { color: '#fff', fontSize: 14, fontStyle: 'italic' },
  name: {
    color: '#fff',
    fontSize: 26,
    fontWeight: '900',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 6,
  },
  meta: { color: '#E2DFF5', fontSize: 13 },
  watch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: colors.accent,
    paddingHorizontal: 18,
    height: 42,
    borderRadius: 21,
    marginTop: spacing.sm,
  },
  watchText: { color: colors.onAccent, fontWeight: '800', fontSize: 15 },
}));
