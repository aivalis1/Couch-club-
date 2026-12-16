import { useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { FlatList } from '@/components/TvScroll';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Attribution } from '@/components/Attribution';
import { PICK_WIDTH, PickPoster } from '@/components/PickPoster';
import { Notice, errorText } from '@/components/Notice';
import { SearchResultRow } from '@/components/SearchResultRow';
import { TabHeader } from '@/components/TabHeader';
import { TextField } from '@/components/TextField';
import { searchResultKey } from '@/lib/catalog';
import { openTitle } from '@/lib/openTitle';
import { isSearchable, moodFirst, moodLabel, normalizeQuery, useMoodSearch, useTitleSearch, type MoodResults } from '@/lib/search';
import { colors, spacing, themed } from '@/lib/theme';
import { fromSearchResult, refKey, type PickTitle } from '@/lib/watch';
import { useLibrary } from '@/lib/watchApi';
import { bigScreen, pageColumn, realTV } from '@/lib/layout';

const isTV = bigScreen;

/**
 * Search every show and film by name, or by what it's like ("murder mystery"):
 * a mood search adds a row of recommended shows and a row of films.
 */
export default function Search() {
  const [query, setQuery] = useState('');
  const search = useTitleSearch(query);
  const library = useLibrary();
  const saved = new Set((library.data ?? []).filter((e) => e.saved).map((e) => refKey(e.title)));
  const results = search.data ?? [];
  const mood = useMoodSearch(query);
  const moodData = isSearchable(query) ? mood.data : undefined;
  const hasMood = !!moodData && (moodData.shows.length > 0 || moodData.movies.length > 0);
  const moodOnTop = hasMood && moodFirst(normalizeQuery(query), moodData, results);
  const moodRows = hasMood ? <MoodRows query={normalizeQuery(query)} mood={moodData} /> : null;
  const searching = isSearchable(query) && (search.isFetching || (mood.isFetching && !results.length));

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <TabHeader title="Search" />
      <View style={styles.body}>
        <TextField
          value={query}
          onChangeText={setQuery}
          placeholder="A show, a film, or a mood like murder mystery"
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
          accessibilityLabel="Search shows and films by name or mood"
        />
        {search.error ? <Notice text={errorText(search.error, 'Search is unavailable right now.')} tone="error" /> : null}
        <FlatList
          data={results}
          keyExtractor={searchResultKey}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <SearchResultRow
              result={item}
              action={saved.has(refKey(item)) ? 'Saved' : 'Open'}
              actionTone={saved.has(refKey(item)) ? 'muted' : 'accent'}
              onPress={() => openTitle(fromSearchResult(item))}
            />
          )}
          ListHeaderComponent={
            <>
              {searching ? <ActivityIndicator color={colors.accent} style={styles.spinner} /> : null}
              {moodOnTop ? moodRows : null}
              {moodOnTop && results.length ? <Text style={styles.section}>Titles matching “{query.trim()}”</Text> : null}
            </>
          }
          ListEmptyComponent={
            hasMood ? undefined : !searching && isSearchable(query) && search.isSuccess ? (
              <Text style={styles.empty}>Nothing found for “{query.trim()}”.</Text>
            ) : !isSearchable(query) ? (
              <Text style={styles.empty}>
                Find any show or film by name, or type what you're in the mood for, like murder mystery, funny sci-fi or
                true crime, for recommended shows and movies.
              </Text>
            ) : undefined
          }
          ListFooterComponent={
            results.length || hasMood ? (
              <>
                {hasMood && !moodOnTop ? moodRows : null}
                <Attribution />
              </>
            ) : undefined
          }
        />
      </View>
    </SafeAreaView>
  );
}

/** Recommended shows and films for a mood search, one row each. */
function MoodRows({ query, mood }: { query: string; mood: MoodResults }) {
  return (
    <View style={styles.mood}>
      <Text style={styles.moodTitle} accessibilityRole="header">
        Recommended for “{query}”
      </Text>
      <Text style={styles.moodWhy}>{moodLabel(mood.understood)}</Text>
      <MoodRow label="Shows" titles={mood.shows.map(fromSearchResult)} />
      <MoodRow label="Movies" titles={mood.movies.map(fromSearchResult)} />
    </View>
  );
}

function MoodRow({ label, titles }: { label: string; titles: PickTitle[] }) {
  if (!titles.length) return null;
  return (
    <View style={styles.moodRow}>
      <Text style={styles.section}>{label}</Text>
      <FlatList<PickTitle>
        horizontal
        data={titles}
        keyExtractor={refKey}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        ItemSeparatorComponent={() => <View style={{ width: spacing.sm }} />}
        renderItem={({ item }) => <PickPoster title={item} showName onPress={() => openTitle(item)} />}
        getItemLayout={(_, index) => ({ length: PICK_WIDTH + spacing.sm, offset: (PICK_WIDTH + spacing.sm) * index, index })}
      />
    </View>
  );
}

const styles = themed(() => ({
  screen: { flex: 1 },
  body: { flex: 1, paddingHorizontal: isTV ? spacing.xl : spacing.md, ...pageColumn },
  list: { paddingTop: spacing.md, paddingBottom: spacing.xl },
  spinner: { marginVertical: spacing.md },
  mood: { marginBottom: spacing.md },
  moodTitle: { color: colors.text, fontSize: isTV ? 30 : 20, fontWeight: '700' },
  moodWhy: { color: colors.textMuted, fontSize: isTV ? 20 : 13, marginTop: 2, marginBottom: spacing.sm },
  moodRow: { marginBottom: spacing.md },
  section: { color: colors.text, fontSize: isTV ? 24 : 16, fontWeight: '600', marginBottom: spacing.sm },
  empty: { color: colors.textMuted, fontSize: isTV ? 24 : 15, textAlign: 'center', marginTop: spacing.lg },
}));
