import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, Platform, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Attribution } from '@/components/Attribution';
import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { useProfile } from '@/lib/profileApi';
import { colors, spacing } from '@/lib/theme';
import { backdropUrl, bestWatchOption, pickPoster, serviceNames, type PickTitle } from '@/lib/watch';
import { useMarks, useTitleActions, useTitleInfo, useWatchRows } from '@/lib/watchApi';

const isTV = Platform.isTV;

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

  const title: PickTitle = {
    ...ref,
    name: info.data?.name ?? p.name ?? '',
    year: info.data?.year ?? (p.year ? Number(p.year) : undefined),
    posterPath: info.data?.posterPath ?? (p.poster || undefined),
    backdropPath: info.data?.backdropPath ?? (p.backdrop || undefined),
  };
  const watch = info.data ? bestWatchOption(info.data.offers, profile.data?.myServices ?? []) : undefined;
  const also = info.data ? serviceNames(info.data.offers) : [];
  const meta = [title.year, kind === 'movie' ? 'Film' : 'Series', info.data?.runtimeMinutes ? `${info.data.runtimeMinutes} min` : null, info.data?.genres?.slice(0, 2).join(', ')]
    .filter(Boolean)
    .join(' · ');
  const report = { onError: (err: unknown) => setError(errorText(err)) };
  const art = backdropUrl(title.backdropPath) ?? pickPoster(title, 'w500');

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.art}>
          {art ? <Image source={art} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} /> : null}
          <View style={styles.artShade} />
          <FocusButton label="Close" size="small" variant="secondary" onPress={() => router.back()} style={styles.close} />
        </View>

        <View style={styles.content}>
          <Text style={styles.name} accessibilityRole="header">
            {title.name}
          </Text>
          {meta ? <Text style={styles.meta}>{meta}</Text> : null}

          {info.isPending ? <ActivityIndicator color={colors.accent} style={styles.spinner} /> : null}
          {info.error ? <Notice text={errorText(info.error, 'Could not load the details.')} tone="error" /> : null}

          <View style={styles.mainButtons}>
            <FocusButton
              label={watch?.label ?? 'Where to watch'}
              variant="primary"
              preferFocus
              disabled={!info.data?.watchLink}
              onPress={() => info.data?.watchLink && Linking.openURL(info.data.watchLink)}
              style={styles.grow}
            />
            {info.data?.trailerKey ? (
              <FocusButton
                label="Trailer"
                onPress={() => Linking.openURL(`https://www.youtube.com/watch?v=${info.data!.trailerKey}`)}
              />
            ) : null}
          </View>
          {info.data && !watch ? <Text style={styles.note}>Not streaming in your country right now.</Text> : null}
          {watch && !watch.mine && profile.data?.myServices.length ? (
            <Text style={styles.note}>Not on your services. Tap to see every way to watch.</Text>
          ) : null}
          {also.length ? <Text style={styles.note}>Streaming on {also.slice(0, 4).join(', ')}</Text> : null}

          <View style={styles.marks}>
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
                  { ...report, onSuccess: () => !marks.notForMe && router.back() },
                )
              }
              style={styles.mark}
            />
            <FocusButton
              label="Share"
              size="small"
              onPress={() =>
                Share.share({
                  message: `${title.name}${title.year ? ` (${title.year})` : ''} is worth a watch. https://www.themoviedb.org/${kind === 'movie' ? 'movie' : 'tv'}/${ref.externalId}`,
                })
              }
              style={styles.mark}
            />
          </View>
          {row ? (
            <Text style={styles.note}>
              {marks.loved ? `Your ${row.name} row is learning from this.` : `"Loved it" teaches your ${row.name} row.`}
            </Text>
          ) : null}
          {error ? <Notice text={error} tone="error" /> : null}

          {info.data?.overview ? <Text style={styles.overview}>{info.data.overview}</Text> : null}
        </View>
        <Attribution />
      </ScrollView>
    </SafeAreaView>
  );
}

const pad = isTV ? spacing.xl : spacing.md;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { paddingBottom: spacing.xl },
  art: { height: isTV ? 480 : 240, backgroundColor: colors.surface },
  artShade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(10,8,20,0.25)' },
  close: { position: 'absolute', top: spacing.md, right: spacing.md },
  content: { paddingHorizontal: pad, paddingTop: spacing.md, maxWidth: 900 },
  name: { color: colors.text, fontSize: isTV ? 48 : 26, fontWeight: '800' },
  meta: { color: colors.textMuted, fontSize: isTV ? 22 : 14, marginTop: 4 },
  spinner: { marginVertical: spacing.md },
  mainButtons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  grow: { flex: 1 },
  note: { color: colors.textMuted, fontSize: isTV ? 20 : 13, marginTop: spacing.sm },
  marks: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  mark: { flexGrow: 1 },
  overview: { color: '#DCD9EE', fontSize: isTV ? 24 : 15, lineHeight: isTV ? 34 : 22, marginTop: spacing.lg },
});
