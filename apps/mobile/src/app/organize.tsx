import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConfirmButton } from '@/components/ConfirmButton';
import { FocusButton } from '@/components/FocusButton';
import { FocusRow } from '@/components/FocusRow';
import { Notice, errorText } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ScrollView } from '@/components/TvScroll';
import { bigScreen, feedColumn, realTV } from '@/lib/layout';
import { useRowMove } from '@/lib/rowMove';
import { colors, spacing, themed } from '@/lib/theme';
import type { WatchRow } from '@/lib/watch';
import { useRowActions, useWatchRows } from '@/lib/watchApi';

const isTV = bigScreen;

/**
 * Your rows in the order they show on Home, each with up, down and delete.
 * Up and down move a row one step on Home (taking its group along when it is
 * the group's only row), so every press does something you can see.
 */
export default function OrganizeRows() {
  const watch = useWatchRows();
  const [error, setError] = useState<string | null>(null);
  // Live sports rows always show first on Home, so they're listed first here too.
  const rows = [...watch.rows.filter((r) => r.live), ...watch.rows.filter((r) => !r.live)];

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="Organize rows" subtitle="Move rows up or down Home, or delete them" />
      <ScrollView contentContainerStyle={[styles.body, feedColumn]}>
        {watch.isPending ? <ActivityIndicator color={colors.accent} /> : null}
        {error ? <Notice text={error} tone="error" /> : null}
        {watch.isSuccess && !rows.length ? <Text style={styles.help}>You haven't made any rows yet.</Text> : null}
        {rows.map((row) => (
          <RowLine key={row.id} row={row} onError={(err) => setError(errorText(err))} />
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function RowLine({ row, onError }: { row: WatchRow; onError: (err: unknown) => void }) {
  const { canUp, canDown, busy, move } = useRowMove(row);
  const { deleteRow } = useRowActions();
  // On a TV a button that turns disabled drops the remote's focus, so there the
  // arrows stay live and do nothing at the ends.
  const off = (can: boolean) => !realTV && (busy || !can);
  return (
    <FocusRow style={styles.row}>
      <View style={styles.names}>
        <Text style={styles.rowName} numberOfLines={1}>
          {row.name}
        </Text>
        {row.categoryName !== row.name ? (
          <Text style={styles.group} numberOfLines={1}>
            {row.categoryName}
          </Text>
        ) : null}
      </View>
      <FocusButton label="↑ Up" size="small" disabled={off(canUp)} accessibilityLabel={`Move ${row.name} up`} onPress={() => move(-1, onError)} />
      <FocusButton label="↓ Down" size="small" disabled={off(canDown)} accessibilityLabel={`Move ${row.name} down`} onPress={() => move(1, onError)} />
      <ConfirmButton
        label="Delete"
        confirmLabel="Press again"
        busy={deleteRow.isPending}
        onConfirm={() => deleteRow.mutate({ row }, { onError })}
      />
    </FocusRow>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: isTV ? spacing.xl : spacing.md, gap: spacing.sm },
  help: { color: colors.textMuted, fontSize: 15 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: 14,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  names: { flex: 1 },
  rowName: { color: colors.text, fontSize: 17, fontWeight: '700' },
  group: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
}));
