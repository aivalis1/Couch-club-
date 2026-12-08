import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Chip } from '@/components/Chip';
import { ConfirmButton } from '@/components/ConfirmButton';
import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { PickPoster } from '@/components/PickPoster';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { isSearchable, useTitleSearch } from '@/lib/search';
import { colors, spacing, themed } from '@/lib/theme';
import { fromSearchResult, refKey, type PickTitle } from '@/lib/watch';
import { useRowActions, useRowStarters, useWatchRows } from '@/lib/watchApi';
import { bigScreen, realTV } from '@/lib/layout';

const isTV = bigScreen;
const TILE = isTV ? 160 : 100;
const NEW = 'new';

/**
 * Make or tune a row. Step 1: name it and pick its chip. Step 2: tick the
 * shows and films you loved that fit it; the row's picks come from those.
 */
export default function RowSetup() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const watch = useWatchRows();
  const existing = id ? watch.rows.find((r) => r.id === id) : undefined;
  const categories = [...new Map(watch.rows.map((r) => [r.categoryId, r.categoryName])).entries()];
  const actions = useRowActions();

  const [step, setStep] = useState<1 | 2>(id ? 2 : 1);
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState<string>(NEW);
  const [newCategory, setNewCategory] = useState('');
  const [picks, setPicks] = useState<PickTitle[]>([]);
  const [query, setQuery] = useState('');
  const [loaded, setLoaded] = useState(!id);
  const [error, setError] = useState<string | null>(null);

  // Fill the form from the row being tuned, once it has loaded.
  useEffect(() => {
    if (loaded || !existing) return;
    setName(existing.name);
    setCategoryId(existing.categoryId);
    setPicks(existing.seeds);
    setLoaded(true);
  }, [existing, loaded]);
  // A new row goes in the first chip unless the person makes a new one.
  useEffect(() => {
    if (!id && categoryId === NEW && categories[0] && !newCategory) setCategoryId(categories[0][0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categories.length]);

  const starters = useRowStarters(step === 2 ? name : '');
  const search = useTitleSearch(query);
  const picked = new Set(picks.map(refKey));
  const toggle = (t: PickTitle) =>
    setPicks((list) => (list.some((p) => refKey(p) === refKey(t)) ? list.filter((p) => refKey(p) !== refKey(t)) : [...list, t]));

  const searching = isSearchable(query);
  const options: PickTitle[] = searching ? (search.data ?? []).map(fromSearchResult) : (starters.data ?? []);
  // Ticked titles stay in view even when they are not in the current list.
  const shown = [...picks.filter((p) => !options.some((o) => refKey(o) === refKey(p))), ...options];

  const draft = {
    name,
    categoryId: categoryId === NEW ? undefined : categoryId,
    newCategory: categoryId === NEW ? newCategory : undefined,
    picks,
  };
  const saving = actions.createRow.isPending || actions.updateRow.isPending;
  const save = () => {
    setError(null);
    const done = { onSuccess: () => router.back(), onError: (err: unknown) => setError(errorText(err, 'Could not save the row.')) };
    if (existing) actions.updateRow.mutate({ row: existing, draft }, done);
    else actions.createRow.mutate(draft, done);
  };

  if (id && !loaded) {
    return (
      <SafeAreaView style={styles.screen}>
        <ScreenHeader title="Edit row" />
        <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.xl }} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScreenHeader
          title={existing ? `Edit ${existing.name}` : step === 1 ? 'New row' : name}
          subtitle={existing ? `${picks.length} on this row` : step === 1 ? 'Step 1 of 2: name it' : 'Step 2 of 2: tick what you loved'}
        />
        {step === 1 ? (
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <Text style={styles.label}>What is this row about?</Text>
            <TextField
              value={name}
              onChangeText={setName}
              placeholder='e.g. "Murder mysteries" or "WW2 docs"'
              autoFocus={!isTV}
              maxLength={40}
              returnKeyType="next"
              onSubmitEditing={() => name.trim() && setStep(2)}
            />
            <Text style={[styles.label, styles.gap]}>Which chip does it go under?</Text>
            <View style={styles.chips}>
              {categories.map(([cid, cname]) => (
                <Chip key={cid} label={cname} on={categoryId === cid} onPress={() => setCategoryId(cid)} />
              ))}
              <Chip label="+ New chip" on={categoryId === NEW} onPress={() => setCategoryId(NEW)} />
            </View>
            {categoryId === NEW ? (
              <TextField value={newCategory} onChangeText={setNewCategory} placeholder='e.g. "Nerdy docs"' maxLength={40} />
            ) : null}
            <FocusButton
              label="Next: pick what you loved"
              variant="primary"
              disabled={!name.trim() || (categoryId === NEW && !newCategory.trim())}
              onPress={() => setStep(2)}
              style={styles.gap}
            />
          </ScrollView>
        ) : (
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <Text style={styles.help}>
              {existing
                ? `Everything ticked is on "${name.trim()}" and shows first in the row. Search to add more shows and films, or untick one to take it off. The more you add, the better the picks.`
                : `Tick a few you loved that fit "${name.trim()}". The more you tick, the better the picks. Can't see one? Search for it.`}
            </Text>
            <TextField
              value={query}
              onChangeText={setQuery}
              placeholder={existing ? 'Search to add a show or film' : 'Search for a show or film'}
              autoCorrect={false}
              returnKeyType="search"
              clearButtonMode="while-editing"
            />
            <Text style={styles.label}>
              {searching ? 'Search results' : existing ? `On this row, and more that fit "${name.trim()}"` : `Fits "${name.trim()}"`} · {picks.length} ticked
            </Text>
            {(searching ? search.isFetching : starters.isFetching) ? <ActivityIndicator color={colors.accent} /> : null}
            {starters.error && !searching ? <Notice text={errorText(starters.error)} tone="error" /> : null}
            {!searching && starters.isSuccess && options.length === 0 ? (
              <Text style={styles.help}>No ideas for that name. Search above for a few you loved instead.</Text>
            ) : null}
            <View style={styles.grid}>
              {shown.map((t) => (
                <PickPoster key={refKey(t)} title={t} width={TILE} ticked={picked.has(refKey(t))} showName onPress={() => toggle(t)} />
              ))}
            </View>
            {error ? <Notice text={error} tone="error" /> : null}
            <View style={styles.footer}>
              {!existing ? <FocusButton label="Back" onPress={() => setStep(1)} /> : null}
              {existing ? <FocusButton label="Rename" onPress={() => setStep(1)} /> : null}
              <FocusButton
                label={existing ? 'Save changes' : picks.length ? 'Make my row' : 'Tick at least one'}
                variant="primary"
                busy={saving}
                disabled={!picks.length}
                onPress={save}
                style={styles.grow}
              />
            </View>
            {existing ? (
              <ConfirmButton
                label="Delete this row"
                confirmLabel="Tap again to delete"
                onConfirm={() =>
                  actions.deleteRow.mutate(
                    { row: existing },
                    { onSuccess: () => router.back(), onError: (err) => setError(errorText(err)) },
                  )
                }
              />
            ) : null}
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: isTV ? spacing.xl : spacing.md, paddingBottom: spacing.xl * 2, gap: spacing.sm },
  label: { color: colors.textMuted, fontSize: isTV ? 22 : 14, fontWeight: '700', marginTop: spacing.sm },
  help: { color: colors.textMuted, fontSize: isTV ? 22 : 14, lineHeight: isTV ? 30 : 20 },
  gap: { marginTop: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  footer: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  grow: { flex: 1 },
}));
