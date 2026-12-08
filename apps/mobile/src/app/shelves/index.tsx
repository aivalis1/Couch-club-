import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConfirmButton } from '@/components/ConfirmButton';
import { FocusButton } from '@/components/FocusButton';
import { NameForm } from '@/components/NameForm';
import { Notice, errorText } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import type { Category } from '@/lib/board';
import { useBoard, useBoardActions } from '@/lib/boardApi';
import { colors, spacing } from '@/lib/theme';

const isTV = Platform.isTV;

/**
 * The shelf editor: categories hold shelves, shelves hold titles. Everything
 * can be added, renamed, reordered and deleted, with no limits.
 */
export default function Shelves() {
  const board = useBoard();
  const actions = useBoardActions();
  const [error, setError] = useState<string | null>(null);
  const categories = board.data ?? [];

  // Shared error reporting for every change on this screen.
  const report = { onError: (err: unknown) => setError(errorText(err)) };

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="My shelves" subtitle="Categories hold shelves; shelves hold titles" />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {error ? <Notice text={error} tone="error" /> : null}
        {board.isPending ? <ActivityIndicator color={colors.accent} /> : null}

        {categories.map((category, index) => (
          <CategoryCard
            key={category.id}
            category={category}
            index={index}
            count={categories.length}
            onError={report.onError}
            actions={actions}
          />
        ))}

        <View style={styles.newCategory}>
          <Text style={styles.sectionLabel}>{categories.length ? 'New category' : 'Start with a category, like "Nerdy docs"'}</Text>
          <NameForm
            placeholder="Category name"
            submitLabel="Add category"
            busy={actions.createCategory.isPending}
            onSubmit={(name) => {
              setError(null);
              actions.createCategory.mutate({ name }, report);
            }}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function CategoryCard({
  category,
  index,
  count,
  actions,
  onError,
}: {
  category: Category;
  index: number;
  count: number;
  actions: ReturnType<typeof useBoardActions>;
  onError: (err: unknown) => void;
}) {
  const [renaming, setRenaming] = useState(false);

  return (
    <View style={styles.card}>
      {renaming ? (
        <NameForm
          initial={category.name}
          placeholder="Category name"
          submitLabel="Save"
          autoFocus
          busy={actions.renameCategory.isPending}
          onCancel={() => setRenaming(false)}
          onSubmit={(name) =>
            actions.renameCategory.mutate({ id: category.id, name }, { onError, onSuccess: () => setRenaming(false) })
          }
        />
      ) : (
        <View style={styles.cardHeader}>
          <Text style={styles.categoryName} numberOfLines={1}>
            {category.name}
          </Text>
          <View style={styles.buttons}>
            <FocusButton label="↑" size="small" accessibilityLabel={`Move ${category.name} up`} disabled={index === 0 || actions.moveCategory.isPending}
              onPress={() => actions.moveCategory.mutate({ index, delta: -1 }, { onError })} />
            <FocusButton label="↓" size="small" accessibilityLabel={`Move ${category.name} down`} disabled={index === count - 1 || actions.moveCategory.isPending}
              onPress={() => actions.moveCategory.mutate({ index, delta: 1 }, { onError })} />
            <FocusButton label="Rename" size="small" onPress={() => setRenaming(true)} />
            <ConfirmButton
              label="Delete"
              confirmLabel={category.shelves.length ? `Delete ${category.shelves.length} shelves?` : 'Sure?'}
              busy={actions.deleteCategory.isPending && actions.deleteCategory.variables?.id === category.id}
              onConfirm={() => actions.deleteCategory.mutate({ id: category.id }, { onError })}
            />
          </View>
        </View>
      )}

      {category.shelves.map((shelf, shelfIndex) => (
        <View key={shelf.id} style={styles.shelfRow}>
          <FocusButton
            label={`${shelf.name}  ·  ${shelf.items.length} ${shelf.items.length === 1 ? 'title' : 'titles'}`}
            accessibilityLabel={`Open ${shelf.name}, ${shelf.items.length} titles`}
            style={styles.shelfName}
            onPress={() => router.push({ pathname: '/shelves/[id]', params: { id: shelf.id } })}
          />
          <FocusButton label="↑" size="small" accessibilityLabel={`Move ${shelf.name} up`} disabled={shelfIndex === 0 || actions.moveShelf.isPending}
            onPress={() => actions.moveShelf.mutate({ categoryId: category.id, index: shelfIndex, delta: -1 }, { onError })} />
          <FocusButton label="↓" size="small" accessibilityLabel={`Move ${shelf.name} down`}
            disabled={shelfIndex === category.shelves.length - 1 || actions.moveShelf.isPending}
            onPress={() => actions.moveShelf.mutate({ categoryId: category.id, index: shelfIndex, delta: 1 }, { onError })} />
        </View>
      ))}

      <View style={styles.addShelf}>
        <NameForm
          placeholder={`New shelf in ${category.name}`}
          submitLabel="Add shelf"
          busy={actions.createShelf.isPending && actions.createShelf.variables?.categoryId === category.id}
          onSubmit={(name) =>
            actions.createShelf.mutate(
              { categoryId: category.id, name },
              {
                onError,
                // Go straight to the new shelf so it can be filled.
                onSuccess: (shelf) => router.push({ pathname: '/shelves/[id]', params: { id: shelf.id } }),
              },
            )
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: isTV ? spacing.xl : spacing.md, paddingBottom: spacing.xl * 2, maxWidth: 1100, width: '100%' },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: isTV ? spacing.lg : spacing.md, marginBottom: spacing.md },
  cardHeader: { flexDirection: isTV ? 'row' : 'column', alignItems: isTV ? 'center' : 'stretch', gap: spacing.sm },
  categoryName: { flex: isTV ? 1 : undefined, color: colors.text, fontSize: isTV ? 32 : 20, fontWeight: '800' },
  buttons: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  shelfRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  shelfName: { flex: 1, alignItems: 'flex-start' },
  addShelf: { marginTop: spacing.md },
  newCategory: { marginTop: spacing.md },
  sectionLabel: { color: colors.textMuted, fontSize: isTV ? 22 : 14, marginBottom: spacing.sm },
});
