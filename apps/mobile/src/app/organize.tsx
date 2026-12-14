import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusButton } from '@/components/FocusButton';
import { FocusRow } from '@/components/FocusRow';
import { Notice, errorText } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ScrollView } from '@/components/TvScroll';
import { useBoard, useBoardActions } from '@/lib/boardApi';
import { bigScreen, feedColumn, realTV } from '@/lib/layout';
import { colors, spacing, themed } from '@/lib/theme';

const isTV = bigScreen;

/**
 * Put your rows in the order you want them on Home. Rows sit in groups (the
 * chips along the top of Home), so you can move a row within its group, and
 * move whole groups up or down.
 */
export default function OrganizeRows() {
  const board = useBoard();
  const { moveCategory, moveShelf } = useBoardActions();
  const [error, setError] = useState<string | null>(null);
  const busy = moveCategory.isPending || moveShelf.isPending || board.isFetching;
  const groups = board.data ?? [];
  const onError = (err: unknown) => setError(errorText(err));
  // On a TV a button that turns disabled drops the remote's focus, so there the
  // end buttons stay live (moving past the end does nothing) and presses made
  // while a move is saving are ignored instead.
  const off = (atEnd: boolean) => !realTV && (busy || atEnd);
  const run = (fn: () => void) => () => {
    if (!busy) fn();
  };

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="Organize rows" subtitle="The order they show on Home" />
      <ScrollView contentContainerStyle={[styles.body, feedColumn]}>
        {board.isPending ? <ActivityIndicator color={colors.accent} /> : null}
        {error ? <Notice text={error} tone="error" /> : null}
        {board.isSuccess && !groups.some((g) => g.shelves.length) ? <Text style={styles.help}>You haven't made any rows yet.</Text> : null}
        {groups.map((group, gi) => (
          <View key={group.id} style={styles.group}>
            {groups.length > 1 ? (
              <FocusRow style={styles.line}>
                <Text style={styles.groupName} numberOfLines={1}>
                  {group.name.toUpperCase()}
                </Text>
                <FocusButton
                  label="↑ Group"
                  size="small"
                  variant="ghost"
                  disabled={off(gi === 0)}
                  accessibilityLabel={`Move the ${group.name} group up`}
                  onPress={run(() => moveCategory.mutate({ index: gi, delta: -1 }, { onError }))}
                />
                <FocusButton
                  label="↓ Group"
                  size="small"
                  variant="ghost"
                  disabled={off(gi === groups.length - 1)}
                  accessibilityLabel={`Move the ${group.name} group down`}
                  onPress={run(() => moveCategory.mutate({ index: gi, delta: 1 }, { onError }))}
                />
              </FocusRow>
            ) : null}
            {group.shelves.map((shelf, si) => (
              <FocusRow key={shelf.id} style={[styles.line, styles.row]}>
                <Text style={styles.rowName} numberOfLines={1}>
                  {shelf.name}
                </Text>
                <FocusButton
                  label="↑ Up"
                  size="small"
                  disabled={off(si === 0)}
                  accessibilityLabel={`Move ${shelf.name} up`}
                  onPress={run(() => moveShelf.mutate({ categoryId: group.id, index: si, delta: -1 }, { onError }))}
                />
                <FocusButton
                  label="↓ Down"
                  size="small"
                  disabled={off(si === group.shelves.length - 1)}
                  accessibilityLabel={`Move ${shelf.name} down`}
                  onPress={run(() => moveShelf.mutate({ categoryId: group.id, index: si, delta: 1 }, { onError }))}
                />
              </FocusRow>
            ))}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: isTV ? spacing.xl : spacing.md, gap: spacing.md },
  help: { color: colors.textMuted, fontSize: 15 },
  group: { gap: spacing.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  groupName: { flex: 1, color: colors.textMuted, fontSize: 13, fontWeight: '800', letterSpacing: 1 },
  row: { backgroundColor: colors.surface, borderRadius: 14, paddingVertical: spacing.sm, paddingHorizontal: spacing.md },
  rowName: { flex: 1, color: colors.text, fontSize: 17, fontWeight: '700' },
}));
