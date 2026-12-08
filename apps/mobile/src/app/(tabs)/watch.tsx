import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Attribution } from '@/components/Attribution';
import { Chip } from '@/components/Chip';
import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { PICK_WIDTH, PickPoster } from '@/components/PickPoster';
import { SportsSection } from '@/components/SportsSection';
import { TabHeader } from '@/components/TabHeader';
import { useAuth } from '@/lib/auth';
import { openTitle } from '@/lib/openTitle';
import { colors, spacing } from '@/lib/theme';
import { backdropUrl, rowWhy, type PickTitle, type WatchRow } from '@/lib/watch';
import { useRowPicks, useWatchRows } from '@/lib/watchApi';

const isTV = Platform.isTV;
const SPORTS = 'sports';

/** Watch: rows of watch-next picks, each based on the shows the person loved for it. */
export default function Watch() {
  const { configured } = useAuth();
  const watch = useWatchRows();
  const [filter, setFilter] = useState<string>('all');

  const categories = [...new Map(watch.rows.map((r) => [r.categoryId, r.categoryName])).entries()];
  // A chip the person named "Sports" doubles as the sports chip; otherwise there's a built-in one.
  const sportsChip = categories.find(([, name]) => name.trim().toLowerCase() === 'sports')?.[0] ?? SPORTS;
  const active = filter === SPORTS || categories.some(([id]) => id === filter) ? filter : 'all';
  const inSports = active === sportsChip;
  const visible = watch.rows.filter((r) => active === 'all' || r.categoryId === active);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <TabHeader
        title="Watch"
        right={configured ? <FocusButton label="+ Row" size="small" variant="secondary" onPress={() => router.push('/row')} /> : null}
      />
      <ScrollView contentContainerStyle={styles.body}>
        {!configured ? (
          <View style={styles.pad}>
            <Notice text="Demo mode. Add your Supabase keys to apps/mobile/.env.local to sign in and get real picks." />
          </View>
        ) : null}

        {categories.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <Chip label="All" on={active === 'all'} onPress={() => setFilter('all')} />
            {categories.map(([id, name]) => (
              <Chip key={id} label={name} on={active === id} onPress={() => setFilter(id)} />
            ))}
            {configured && sportsChip === SPORTS ? <Chip label="Sports" on={active === SPORTS} onPress={() => setFilter(SPORTS)} /> : null}
          </ScrollView>
        ) : null}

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
            <Text style={styles.emptyText}>
              Name a row like "Murder mysteries", tick a few you loved, and Couch Club fills it with what to watch next.
            </Text>
            <FocusButton label="Make a row" variant="primary" preferFocus onPress={() => router.push('/row')} style={styles.emptyButton} />
          </View>
        ) : null}

        {!inSports && visible[0] ? <Hero row={visible[0]} /> : null}
        {configured && (active === 'all' || inSports) ? <SportsSection showUpcoming={inSports} /> : null}
        {visible.map((row) => (
          <PickRow key={row.id} row={row} showCategory={active === 'all'} />
        ))}
        {watch.rows.length ? <Attribution /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

/** The big card: the first pick of the first row. */
function Hero({ row }: { row: WatchRow }) {
  const picks = useRowPicks(row);
  const title = picks.data?.find((p) => p.backdropPath) ?? picks.data?.[0];
  if (!title) return null;
  const art = backdropUrl(title.backdropPath);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title.name}, top pick`} onPress={() => openTitle(title, row.id)} style={styles.hero}>
      {art ? <Image source={art} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} /> : null}
      <View style={styles.heroShade} />
      <View style={styles.heroText}>
        <Text style={styles.heroKicker}>TOP PICK · {row.name.toUpperCase()}</Text>
        <Text style={styles.heroTitle} numberOfLines={2}>
          {title.name}
        </Text>
        {title.overview ? (
          <Text style={styles.heroOverview} numberOfLines={2}>
            {title.overview}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

function PickRow({ row, showCategory }: { row: WatchRow; showCategory: boolean }) {
  const picks = useRowPicks(row);
  const tune = () => router.push({ pathname: '/row', params: { id: row.id } });
  return (
    <View style={styles.row}>
      <View style={styles.rowHead}>
        <View style={styles.rowTitles}>
          {showCategory ? <Text style={styles.rowCategory}>{row.categoryName.toUpperCase()}</Text> : null}
          <Text style={styles.rowName} numberOfLines={1}>
            {row.name}
          </Text>
          <Text style={styles.rowWhy} numberOfLines={1}>
            {rowWhy(row.seeds)}
          </Text>
        </View>
        <FocusButton label="Tune" size="small" variant="ghost" onPress={tune} accessibilityLabel={`Tune ${row.name}`} />
      </View>
      {row.seeds.length === 0 ? (
        <Pressable onPress={tune} style={styles.rowEmpty}>
          <Text style={styles.rowEmptyText}>Tap Tune and tick a few you loved to get picks here.</Text>
        </Pressable>
      ) : picks.isPending ? (
        <ActivityIndicator color={colors.accent} style={styles.rowSpinner} />
      ) : picks.error ? (
        <Text style={styles.rowError}>{errorText(picks.error, 'Could not load picks.')}</Text>
      ) : (
        <FlatList<PickTitle>
          horizontal
          data={picks.data ?? []}
          keyExtractor={(t) => `${t.kind}:${t.externalId}`}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.rowList}
          ItemSeparatorComponent={() => <View style={{ width: spacing.sm }} />}
          renderItem={({ item }) => <PickPoster title={item} onPress={() => openTitle(item, row.id)} />}
          ListEmptyComponent={<Text style={styles.rowEmptyText}>No new picks right now. Love a few more to widen it.</Text>}
          getItemLayout={(_, index) => ({ length: PICK_WIDTH + spacing.sm, offset: (PICK_WIDTH + spacing.sm) * index, index })}
        />
      )}
    </View>
  );
}

const pad = isTV ? spacing.xl : spacing.md;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { paddingBottom: spacing.xl },
  pad: { paddingHorizontal: pad },
  chips: { paddingHorizontal: pad, paddingTop: spacing.xs },
  spinner: { marginTop: spacing.xl },
  empty: { padding: pad, paddingTop: spacing.xl, maxWidth: 640 },
  emptyTitle: { color: colors.text, fontSize: isTV ? 44 : 26, fontWeight: '800' },
  emptyText: { color: colors.textMuted, fontSize: isTV ? 24 : 16, marginTop: spacing.sm, lineHeight: isTV ? 34 : 22 },
  emptyButton: { marginTop: spacing.lg, alignSelf: 'flex-start' },
  hero: {
    marginHorizontal: pad,
    marginTop: spacing.sm,
    height: isTV ? 420 : 210,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    justifyContent: 'flex-end',
  },
  heroShade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(10,8,20,0.45)' },
  heroText: { padding: spacing.md },
  heroKicker: { color: colors.accent, fontSize: isTV ? 18 : 11, fontWeight: '800', letterSpacing: 1.5 },
  heroTitle: { color: colors.text, fontSize: isTV ? 44 : 24, fontWeight: '800', marginTop: 4 },
  heroOverview: { color: '#E2DFF5', fontSize: isTV ? 20 : 13, marginTop: 4 },
  row: { marginTop: spacing.lg },
  rowHead: { flexDirection: 'row', alignItems: 'center', paddingLeft: pad, paddingRight: spacing.xs, marginBottom: spacing.sm },
  rowTitles: { flex: 1 },
  rowCategory: { color: colors.accent, fontSize: isTV ? 16 : 10, fontWeight: '800', letterSpacing: 1.5 },
  rowName: { color: colors.text, fontSize: isTV ? 30 : 19, fontWeight: '800' },
  rowWhy: { color: colors.textMuted, fontSize: isTV ? 18 : 12, marginTop: 2 },
  rowList: { paddingHorizontal: pad },
  rowSpinner: { marginVertical: spacing.lg },
  rowError: { color: colors.danger, paddingHorizontal: pad },
  rowEmpty: { marginHorizontal: pad, padding: spacing.md, borderRadius: 12, borderWidth: 1.5, borderColor: colors.border, borderStyle: 'dashed' },
  rowEmptyText: { color: colors.textMuted, fontSize: isTV ? 20 : 14 },
});
