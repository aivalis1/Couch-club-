import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, Text } from 'react-native';
import { ScrollView } from '@/components/TvScroll';
import { Pressable } from '@/components/TvPressable';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { useFriends, useGroupActions } from '@/lib/friendsApi';
import { colors, spacing, themed } from '@/lib/theme';
import { bigScreen, realTV } from '@/lib/layout';

const isTV = bigScreen;

/** A new private group: a name, and which friends are in it. */
export default function NewGroup() {
  const [name, setName] = useState('');
  const [members, setMembers] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const friends = useFriends();
  const { create } = useGroupActions();
  const toggle = (id: string) => setMembers((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="New group" />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <TextField value={name} onChangeText={setName} placeholder='e.g. "Movie night" or "Family"' maxLength={50} autoFocus={!isTV} />
        <Text style={styles.label}>ADD FRIENDS</Text>
        {(friends.data?.friends ?? []).map((p) => {
          const on = members.includes(p.id);
          return (
            <Pressable key={p.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggle(p.id)} style={[styles.row, on && styles.rowOn]}>
              <Avatar name={p.name} url={p.avatarUrl} size={36} />
              <Text style={styles.name}>{p.name}</Text>
              <Text style={[styles.check, on && styles.checkOn]}>{on ? '✓' : ''}</Text>
            </Pressable>
          );
        })}
        {friends.isSuccess && !friends.data.friends.length ? (
          <Text style={styles.muted}>
            You have no friends on Couch Club yet. Make the group now, then open its People tab to invite people. Once they join and you are friends, you can add them.
          </Text>
        ) : null}
        {error ? <Notice text={error} tone="error" /> : null}
        <FocusButton
          label="Make group"
          variant="primary"
          disabled={!name.trim()}
          busy={create.isPending}
          onPress={() =>
            create.mutate(
              { name, memberIds: members },
              { onSuccess: (id) => router.replace({ pathname: '/group/[id]', params: { id } }), onError: (err) => setError(errorText(err)) },
            )
          }
          style={styles.button}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: isTV ? spacing.xl : spacing.md, gap: spacing.sm },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 1, marginTop: spacing.md },
  muted: { color: colors.textMuted, fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: 20, padding: spacing.sm, borderWidth: 1.5, borderColor: 'transparent' },
  rowOn: { borderColor: colors.accent },
  name: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '600' },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: colors.border, textAlign: 'center', color: colors.onAccent, fontWeight: '900', overflow: 'hidden' },
  checkOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  button: { marginTop: spacing.md },
}));
