import { useState } from 'react';
import { ActivityIndicator, FlatList, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Attribution } from '@/components/Attribution';
import { Notice, errorText } from '@/components/Notice';
import { SearchResultRow } from '@/components/SearchResultRow';
import { TabHeader } from '@/components/TabHeader';
import { TextField } from '@/components/TextField';
import { searchResultKey } from '@/lib/catalog';
import { openTitle } from '@/lib/openTitle';
import { isSearchable, useTitleSearch } from '@/lib/search';
import { colors, spacing, themed } from '@/lib/theme';
import { fromSearchResult, refKey } from '@/lib/watch';
import { useLibrary } from '@/lib/watchApi';
import { bigScreen, pageColumn, realTV } from '@/lib/layout';

const isTV = bigScreen;

/** Search every show and film; tapping one opens its page. */
export default function Search() {
  const [query, setQuery] = useState('');
  const search = useTitleSearch(query);
  const library = useLibrary();
  const saved = new Set((library.data ?? []).filter((e) => e.saved).map((e) => refKey(e.title)));
  const results = search.data ?? [];
  const searching = isSearchable(query) && search.isFetching;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <TabHeader title="Search" />
      <View style={styles.body}>
        <TextField
          value={query}
          onChangeText={setQuery}
          placeholder="Shows and films"
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
          accessibilityLabel="Search shows and films"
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
          ListHeaderComponent={searching ? <ActivityIndicator color={colors.accent} style={styles.spinner} /> : undefined}
          ListEmptyComponent={
            !searching && isSearchable(query) && search.isSuccess ? (
              <Text style={styles.empty}>Nothing found for “{query.trim()}”.</Text>
            ) : !isSearchable(query) ? (
              <Text style={styles.empty}>Find any show or film, then save it, love it or share it.</Text>
            ) : undefined
          }
          ListFooterComponent={results.length ? <Attribution /> : undefined}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = themed(() => ({
  screen: { flex: 1 },
  body: { flex: 1, paddingHorizontal: isTV ? spacing.xl : spacing.md, ...pageColumn },
  list: { paddingTop: spacing.md, paddingBottom: spacing.xl },
  spinner: { marginVertical: spacing.md },
  empty: { color: colors.textMuted, fontSize: isTV ? 24 : 15, textAlign: 'center', marginTop: spacing.lg },
}));
