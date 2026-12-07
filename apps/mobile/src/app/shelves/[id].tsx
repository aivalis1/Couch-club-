import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConfirmButton } from '@/components/ConfirmButton';
import { FocusButton } from '@/components/FocusButton';
import { NameForm } from '@/components/NameForm';
import { Notice, errorText } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useBoard, useBoardActions } from '@/lib/boardApi';
import { findShelf } from '@/lib/catalog';
import { colors, spacing } from '@/lib/theme';

const isTV = Platform.isTV;
const THUMB_W = isTV ? 80 : 48;

/** One shelf: rename it, add titles from search, reorder or remove them. */
export default function ShelfDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const board = useBoard();
  const actions = useBoardActions();
  const [renaming, setRenaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const found = board.data ? findShelf(board.data, id) : undefined;
  const onError = (err: unknown) => setError(errorText(err));

  if (!found) {
    return (
      <SafeAreaView style={styles.screen}>
        <ScreenHeader title="Shelf" />
        <View style={styles.body}>
          {board.isPending ? <ActivityIndicator color={colors.accent} /> : <Notice text="This shelf no longer exists." />}
        </View>
      </SafeAreaView>
    );
  }

  const { category, shelf } = found;
  const addTitles = () => router.push({ pathname: '/search', params: { shelfId: shelf.id } });

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader
        title={shelf.name}
        subtitle={category.name}
        right={<FocusButton label="+ Add titles" variant="primary" size="small" preferFocus onPress={addTitles} />}
      />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {error ? <Notice text={error} tone="error" /> : null}

        {renaming ? (
          <NameForm
            initial={shelf.name}
            placeholder="Shelf name"
            submitLabel="Save"
            autoFocus
            busy={actions.renameShelf.isPending}
            onCancel={() => setRenaming(false)}
            onSubmit={(name) => actions.renameShelf.mutate({ id: shelf.id, name }, { onError, onSuccess: () => setRenaming(false) })}
          />
        ) : (
          <View style={styles.buttons}>
            <FocusButton label="Rename shelf" size="small" onPress={() => setRenaming(true)} />
            <ConfirmButton
              label="Delete shelf"
              confirmLabel="Press again to delete"
              busy={actions.deleteShelf.isPending}
              onConfirm={() => actions.deleteShelf.mutate({ id: shelf.id }, { onError, onSuccess: () => router.back() })}
            />
          </View>
        )}

        {shelf.items.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>Nothing here yet. Search for shows and films to pin them to this shelf.</Text>
            <FocusButton label="Search titles" variant="primary" onPress={addTitles} style={styles.emptyButton} />
          </View>
        ) : null}

        {shelf.items.map((title, index) => (
          <View key={title.id} style={styles.item}>
            {title.posterUrl ? (
              <Image source={title.posterUrl} style={styles.thumb} contentFit="cover" />
            ) : (
              <View style={[styles.thumb, styles.noThumb]} />
            )}
            <View style={styles.itemText}>
              <Text style={styles.itemName} numberOfLines={2}>
                {title.name}
              </Text>
              <Text style={styles.itemMeta}>
                {[title.year, title.kind === 'movie' ? 'Film' : 'Series'].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <FocusButton label="↑" size="small" accessibilityLabel={`Move ${title.name} up`} disabled={index === 0 || actions.moveInShelf.isPending}
              onPress={() => actions.moveInShelf.mutate({ shelfId: shelf.id, index, delta: -1 }, { onError })} />
            <FocusButton label="↓" size="small" accessibilityLabel={`Move ${title.name} down`}
              disabled={index === shelf.items.length - 1 || actions.moveInShelf.isPending}
              onPress={() => actions.moveInShelf.mutate({ shelfId: shelf.id, index, delta: 1 }, { onError })} />
            <FocusButton label="Remove" size="small" variant="danger" accessibilityLabel={`Remove ${title.name}`}
              busy={actions.removeFromShelf.isPending && actions.removeFromShelf.variables?.titleId === title.id}
              onPress={() => actions.removeFromShelf.mutate({ shelfId: shelf.id, titleId: title.id }, { onError })} />
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: isTV ? spacing.xl : spacing.md, paddingBottom: spacing.xl * 2, maxWidth: 1100, width: '100%' },
  buttons: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  empty: { backgroundColor: colors.surface, borderRadius: 16, padding: spacing.lg, alignItems: 'flex-start' },
  emptyText: { color: colors.textMuted, fontSize: isTV ? 24 : 16 },
  emptyButton: { marginTop: spacing.md },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  thumb: { width: THUMB_W, height: THUMB_W * 1.5, borderRadius: 6 },
  noThumb: { backgroundColor: colors.surfaceRaised },
  itemText: { flex: 1, marginLeft: spacing.xs },
  itemName: { color: colors.text, fontSize: isTV ? 26 : 16, fontWeight: '700' },
  itemMeta: { color: colors.textMuted, fontSize: isTV ? 20 : 13 },
});
