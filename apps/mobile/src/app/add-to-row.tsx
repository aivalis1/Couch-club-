import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { ScrollView } from '@/components/TvScroll';
import { Pressable } from '@/components/TvPressable';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import { bigScreen } from '@/lib/layout';
import { colors, spacing, themed } from '@/lib/theme';
import { refKey, type PickTitle, type WatchRow } from '@/lib/watch';
import { useRowActions, useWatchRows } from '@/lib/watchApi';

const isTV = bigScreen;

/** Put a show or film on any of your rows, or take it off. Each tap saves. */
export default function AddToRow() {
  const p = useLocalSearchParams<{ kind: string; id: string; name?: string; year?: string; poster?: string; backdrop?: string }>();
  const title: PickTitle = {
    kind: p.kind === 'movie' ? 'movie' : 'show',
    externalId: String(p.id),
    name: p.name ?? '',
    year: p.year ? Number(p.year) : undefined,
    posterPath: p.poster || undefined,
    backdropPath: p.backdrop || undefined,
  };
  const key = refKey(title);
  const watch = useWatchRows();
  const actions = useRowActions();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggle = (row: WatchRow) => {
    const on = row.seeds.some((s) => refKey(s) === key);
    if (on && row.seeds.length === 1) {
      setError(`"${row.name}" needs at least one title. Add another first, or delete the row.`);
      return;
    }
    setError(null);
    setBusy(row.id);
    const picks = on ? row.seeds.filter((s) => refKey(s) !== key) : [...row.seeds, title];
    actions.updateRow.mutate(
      { row, draft: { name: row.name, categoryId: row.categoryId, picks } },
      { onSettled: () => setBusy(null), onError: (err) => setError(errorText(err, 'Could not change that row.')) },
    );
  };

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="Add to a row" subtitle={title.name} />
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.help}>Tick the rows it belongs on. It shows up in that row and helps pick what comes next.</Text>
        {watch.isLoading ? <ActivityIndicator color={colors.accent} /> : null}
        {watch.rows.filter((row) => !row.live).map((row) => {
          const on = row.seeds.some((s) => refKey(s) === key);
          return (
            <Pressable
              key={row.id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              onPress={() => toggle(row)}
              disabled={!!busy}
              style={[styles.row, on && styles.rowOn]}
            >
              <View style={styles.grow}>
                <Text style={styles.rowCategory}>{row.categoryName.toUpperCase()}</Text>
                <Text style={styles.rowName}>{row.name}</Text>
                <Text style={styles.rowCount}>{row.seeds.length} on this row</Text>
              </View>
              {busy === row.id ? (
                <ActivityIndicator color={colors.accent} />
              ) : (
                <Ionicons name={on ? 'checkmark-circle' : 'add-circle-outline'} size={isTV ? 34 : 26} color={on ? colors.accent : colors.textMuted} />
              )}
            </Pressable>
          );
        })}
        {error ? <Notice text={error} tone="error" /> : null}
        <FocusButton label="New row" onPress={() => router.push('/row')} style={styles.gap} />
        <FocusButton label="Done" variant="primary" onPress={() => router.back()} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: isTV ? spacing.xl : spacing.md, paddingBottom: spacing.xl * 2, gap: spacing.sm, maxWidth: isTV ? 900 : undefined, width: '100%', alignSelf: 'center' },
  help: { color: colors.textMuted, fontSize: isTV ? 20 : 14, lineHeight: isTV ? 28 : 20, marginBottom: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: isTV ? spacing.lg : spacing.md,
    borderRadius: 18,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.glassBorder,
  },
  rowOn: { borderColor: colors.accent },
  grow: { flex: 1 },
  rowCategory: { color: colors.accent, fontSize: isTV ? 14 : 11, fontWeight: '800', letterSpacing: 0.6 },
  rowName: { color: colors.text, fontSize: isTV ? 24 : 17, fontWeight: '700', marginTop: 2 },
  rowCount: { color: colors.textMuted, fontSize: isTV ? 16 : 12, marginTop: 2 },
  gap: { marginTop: spacing.md },
}));
