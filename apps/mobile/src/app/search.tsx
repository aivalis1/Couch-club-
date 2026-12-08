import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Attribution } from '@/components/Attribution';
import { Notice, errorText } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SearchResultRow } from '@/components/SearchResultRow';
import { TextField } from '@/components/TextField';
import { useBoard, useBoardActions } from '@/lib/boardApi';
import { findShelf, type SearchResult, searchResultKey } from '@/lib/catalog';
import { isSearchable, useTitleSearch } from '@/lib/search';
import { colors, spacing } from '@/lib/theme';

const isTV = Platform.isTV;

type RowState = 'adding' | 'added' | 'failed';

/**
 * Live title search. Opened from a shelf, tapping a result adds it to that
 * shelf; opened from the home board, it asks which shelf.
 */
export default function Search() {
  const { shelfId } = useLocalSearchParams<{ shelfId?: string }>();
  const [query, setQuery] = useState('');
  const search = useTitleSearch(query);
  const board = useBoard();
  const { addToShelf } = useBoardActions();
  const [rowState, setRowState] = useState<Record<string, RowState>>({});
  const [error, setError] = useState<string | null>(null);

  const target = shelfId && board.data ? findShelf(board.data, shelfId) : undefined;
  const alreadyOnShelf = new Set(target?.shelf.items.map((t) => t.name.toLowerCase() + '|' + (t.year ?? '')));

  const onPick = (result: SearchResult) => {
    const key = searchResultKey(result);
    if (!shelfId) {
      router.push({
        pathname: '/add-to-shelf',
        params: {
          kind: result.kind,
          externalId: result.externalId,
          name: result.name,
          year: result.year ? String(result.year) : '',
        },
      });
      return;
    }
    setRowState((s) => ({ ...s, [key]: 'adding' }));
    setError(null);
    addToShelf.mutate(
      { shelfId, result },
      {
        onSuccess: () => setRowState((s) => ({ ...s, [key]: 'added' })),
        onError: (err) => {
          setRowState((s) => ({ ...s, [key]: 'failed' }));
          setError(errorText(err, 'Could not add that title.'));
        },
      },
    );
  };

  const actionFor = (result: SearchResult): { text: string; tone: 'accent' | 'muted' | 'error' } => {
    const state = rowState[searchResultKey(result)];
    if (state === 'adding') return { text: 'Adding…', tone: 'muted' };
    if (state === 'added' || alreadyOnShelf.has(result.name.toLowerCase() + '|' + (result.year ?? ''))) {
      return { text: 'On shelf ✓', tone: 'muted' };
    }
    if (state === 'failed') return { text: 'Retry', tone: 'error' };
    return { text: shelfId ? '+ Add' : 'Add to…', tone: 'accent' };
  };

  const results = search.data ?? [];
  const searching = isSearchable(query) && search.isFetching;

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader
        title={target ? `Add to ${target.shelf.name}` : 'Search'}
        subtitle={target ? target.category.name : 'Shows and films from TMDB'}
      />
      <View style={styles.body}>
        <TextField
          value={query}
          onChangeText={setQuery}
          placeholder="Search shows and films"
          autoFocus={!isTV}
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
          accessibilityLabel="Search shows and films"
        />
        {error ? <Notice text={error} tone="error" /> : null}
        {search.error ? <Notice text={errorText(search.error, 'Search is unavailable right now.')} tone="error" /> : null}

        <FlatList
          data={results}
          keyExtractor={searchResultKey}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.list}
          renderItem={({ item }) => {
            const action = actionFor(item);
            return (
              <SearchResultRow
                result={item}
                action={action.text}
                actionTone={action.tone}
                disabled={rowState[searchResultKey(item)] === 'adding'}
                onPress={() => onPick(item)}
              />
            );
          }}
          ListHeaderComponent={searching ? <ActivityIndicator color={colors.accent} style={styles.spinner} /> : undefined}
          ListEmptyComponent={
            !searching && isSearchable(query) && search.isSuccess ? (
              <Text style={styles.empty}>Nothing found for “{query.trim()}”.</Text>
            ) : !isSearchable(query) ? (
              <Text style={styles.empty}>Type at least two letters.</Text>
            ) : undefined
          }
          ListFooterComponent={results.length ? <Attribution /> : undefined}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { flex: 1, paddingHorizontal: isTV ? spacing.xl : spacing.md },
  list: { paddingTop: spacing.md, paddingBottom: spacing.xl },
  spinner: { marginVertical: spacing.md },
  empty: { color: colors.textMuted, fontSize: isTV ? 24 : 15, textAlign: 'center', marginTop: spacing.lg },
});
