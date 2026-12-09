import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View, type ListViewToken } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { useScreen } from '@/lib/layout';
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
        getItemLayout={(_, index) => ({ length: height, offset: height * index, index })}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        windowSize={3}
        renderItem={({ item, index }) => <ReelPage reel={item} active={index === active} height={height} width={width} bottom={insets.bottom} />}
        ListEmptyComponent={
          <View style={[styles.empty, { height }]}>
            {loading ? (
              <ActivityIndicator color={colors.accent} />
            ) : (
              <Text style={styles.emptyText}>
                {mode === 'friends' ? 'When friends post what they are watching, their trailers show up here.' : 'Make a Watch row and its picks show up here as Reels.'}
              </Text>
            )}
          </View>
        }
      />
      <View style={[styles.top, { top: insets.top + spacing.sm }]} pointerEvents="box-none">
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

function ReelPage({ reel, active, height, width, bottom }: { reel: Reel; active: boolean; height: number; width: number; bottom: number }) {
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

  return (
    <View style={{ height, width, backgroundColor: '#000' }}>
      {poster ? <Image source={poster} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={playing ? 30 : 0} /> : null}
      {playing && Platform.OS === 'web' ? (
        <View style={styles.video} pointerEvents="none">
          <iframe
            title="Trailer"
            src={trailerSrc(key, muted)}
            allow="autoplay; encrypted-media; picture-in-picture"
            style={{ width: '100%', height: '100%', border: 0 }}
          />
        </View>
      ) : null}
      {playing && Platform.OS !== 'web' ? (
        <WebView
          source={{ html: trailerHtml(key, muted), baseUrl: 'https://couchclub.app' }}
          style={styles.video}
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

      <View style={[styles.side, { bottom: bottom + 150 }]}>
        <SideButton icon={marks.loved ? 'heart' : 'heart-outline'} color={marks.loved ? '#FF6B5E' : '#fff'} label="Love" onPress={() => actions.setLoved.mutate({ title: reel.title, loved: !marks.loved })} />
        <SideButton icon={marks.saved ? 'bookmark' : 'bookmark-outline'} color={marks.saved ? colors.accent : '#fff'} label="Save" onPress={() => actions.setSaved.mutate({ title: reel.title, saved: !marks.saved })} />
        <SideButton
          icon="paper-plane-outline"
          label="Share"
          onPress={() =>
            router.push({ pathname: '/share', params: { kind: reel.title.kind, id: reel.title.externalId, name: reel.title.name, poster: reel.title.posterPath ?? '', year: reel.title.year ? String(reel.title.year) : '' } })
          }
        />
        <SideButton icon={muted ? 'volume-mute' : 'volume-high'} label={muted ? 'Sound' : 'Mute'} onPress={() => setMuted(!muted)} />
      </View>

      <View style={[styles.bottom, { paddingBottom: bottom + spacing.md }]}>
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
  empty: { alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  emptyText: { color: colors.textMuted, fontSize: 16, textAlign: 'center', lineHeight: 22 },
  top: { position: 'absolute', left: spacing.md, right: spacing.md, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modes: { flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 12, padding: 3 },
  mode: { paddingHorizontal: 14, height: 32, borderRadius: 9, justifyContent: 'center' },
  modeOn: { backgroundColor: colors.accent },
  modeText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  modeTextOn: { color: colors.onAccent },
  close: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  video: { position: 'absolute', left: 0, right: 0, top: '22%', height: '40%', backgroundColor: 'transparent' },
  pausedIcon: { position: 'absolute', top: '45%', alignSelf: 'center', width: 80, height: 80, borderRadius: 40, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  loading: { position: 'absolute', top: '45%', alignSelf: 'center' },
  noTrailer: { position: 'absolute', top: '45%', alignSelf: 'center', color: '#fff', backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, overflow: 'hidden' },
  side: { position: 'absolute', right: spacing.sm, alignItems: 'center', gap: spacing.md },
  sideButton: { alignItems: 'center' },
  sideIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  sideLabel: { color: '#fff', fontSize: 11, fontWeight: '700', marginTop: 2 },
  bottom: { position: 'absolute', left: 0, right: 72, bottom: 0, paddingHorizontal: spacing.md, gap: 4 },
  friendLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  why: { color: colors.accent, fontWeight: '800', fontSize: 13, flexShrink: 1 },
  note: { color: '#fff', fontSize: 14, fontStyle: 'italic' },
  name: { color: '#fff', fontSize: 26, fontWeight: '900', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6 },
  meta: { color: '#E2DFF5', fontSize: 13 },
  watch: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: colors.accent, paddingHorizontal: 18, height: 42, borderRadius: 21, marginTop: spacing.sm },
  watchText: { color: colors.onAccent, fontWeight: '800', fontSize: 15 },
}));
