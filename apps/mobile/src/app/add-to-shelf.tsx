import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useBoard, useBoardActions } from '@/lib/boardApi';
import { colors, spacing } from '@/lib/theme';

const isTV = Platform.isTV;

/** Picks the shelf for a search result, then saves it there. */
export default function AddToShelf() {
  const params = useLocalSearchParams<{ kind: string; externalId: string; name: string; year?: string }>();
  const board = useBoard();
  const { addToShelf } = useBoardActions();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const kind = params.kind === 'movie' ? 'movie' : 'show';
  const categories = (board.data ?? []).filter((c) => c.shelves.length > 0);

  const add = (shelfId: string) => {
    setPending(shelfId);
    setError(null);
    addToShelf.mutate(
      { shelfId, result: { kind, externalId: String(params.externalId) } },
      {
        onSuccess: () => router.back(),
        onError: (err) => setError(errorText(err, 'Could not add that title.')),
        onSettled: () => setPending(null),
      },
    );
  };

  let first = true;
  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="Add to a shelf" subtitle={[params.name, params.year].filter(Boolean).join(' · ')} />
      <ScrollView contentContainerStyle={styles.body}>
        {error ? <Notice text={error} tone="error" /> : null}
        {board.isSuccess && categories.length === 0 ? (
          <>
            <Text style={styles.text}>You don't have any shelves yet.</Text>
            <FocusButton label="Make a shelf" variant="primary" preferFocus onPress={() => router.replace('/shelves')} />
          </>
        ) : null}
        {categories.map((category) => (
          <View key={category.id} style={styles.category}>
            <Text style={styles.categoryName}>{category.name}</Text>
            <View style={styles.shelves}>
              {category.shelves.map((shelf) => {
                const preferFocus = first;
                first = false;
                return (
                  <FocusButton
                    key={shelf.id}
                    label={shelf.name}
                    preferFocus={preferFocus}
                    busy={pending === shelf.id}
                    disabled={!!pending}
                    onPress={() => add(shelf.id)}
                  />
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: isTV ? spacing.xl : spacing.md },
  text: { color: colors.textMuted, fontSize: isTV ? 24 : 16, marginBottom: spacing.md },
  category: { marginBottom: spacing.lg },
  categoryName: { color: colors.textMuted, fontSize: isTV ? 22 : 14, fontWeight: '700', marginBottom: spacing.sm },
  shelves: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
