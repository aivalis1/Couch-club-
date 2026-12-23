import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { FlatList } from '@/components/TvScroll';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Chip } from '@/components/Chip';
import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { PickPoster } from '@/components/PickPoster';
import { TabHeader } from '@/components/TabHeader';
import { openTitle } from '@/lib/openTitle';
import { colors, spacing, themed } from '@/lib/theme';
import { refKey } from '@/lib/watch';
import { useLibrary } from '@/lib/watchApi';
import { PAGE_MAX, bigScreen, pageColumn, realTV, useScreen, siteLayout } from '@/lib/layout';
import { FocusRow } from '@/components/FocusRow';

const isTV = bigScreen;
const COLUMNS = isTV ? 6 : 3;

/** Saved: what the person wants to watch (or watch again), and what they loved. */
export default function Saved() {
  const library = useLibrary();
  const [tab, setTab] = useState<'saved' | 'loved'>('saved');
  const screen = useScreen();
  const width = siteLayout ? Math.min(screen.width, PAGE_MAX) : screen.width;
  const pad = isTV ? spacing.xl : spacing.md;
  const tile = Math.floor((width - pad * 2 - spacing.sm * (COLUMNS - 1)) / COLUMNS) - 6;
  const list = (library.data ?? []).filter((e) => (tab === 'saved' ? e.saved : e.loved));

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <TabHeader title="Saved" />
      <FocusRow style={[styles.chips, pageColumn, { paddingHorizontal: pad }]}>
        <Chip label="Saved" on={tab === 'saved'} onPress={() => setTab('saved')} />
        <Chip label="Loved" on={tab === 'loved'} onPress={() => setTab('loved')} />
      </FocusRow>
      {library.isPending ? <ActivityIndicator color={colors.accent} style={styles.spinner} /> : null}
      {library.error ? (
        <View style={[pageColumn, { paddingHorizontal: pad }]}>
          <Notice text={errorText(library.error)} tone="error" />
        </View>
      ) : null}
      <FlatList
        key={COLUMNS}
        data={list}
        numColumns={COLUMNS}
        keyExtractor={(e) => refKey(e.title)}
        contentContainerStyle={[pageColumn, { paddingHorizontal: pad, paddingBottom: spacing.xl }]}
        columnWrapperStyle={{ gap: spacing.sm }}
        renderItem={({ item }) => (
          <View style={{ marginBottom: spacing.md }}>
            <PickPoster title={item.title} width={tile} showName onPress={() => openTitle(item.title)} />
          </View>
        )}
        ListEmptyComponent={
          library.isSuccess ? (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>
                {tab === 'saved'
                  ? 'Nothing saved yet. Tap Save on any show or film to keep it here.'
                  : 'Tap "Loved it" on a show or film and it shows up here.'}
              </Text>
              <FocusButton label="Find something" onPress={() => router.navigate('/search')} style={styles.emptyButton} />
            </View>
          ) : undefined
        }
      />
    </SafeAreaView>
  );
}

const styles = themed(() => ({
  screen: { flex: 1 },
  chips: { flexDirection: 'row', paddingBottom: spacing.sm },
  spinner: { marginTop: spacing.xl },
  empty: { paddingTop: spacing.xl, alignItems: 'flex-start' },
  emptyText: { color: colors.textMuted, fontSize: isTV ? 24 : 15 },
  emptyButton: { marginTop: spacing.md },
}));
