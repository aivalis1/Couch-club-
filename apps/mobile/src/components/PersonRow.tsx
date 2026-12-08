import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Person } from '@/lib/friendsApi';
import { colors, spacing, themed } from '@/lib/theme';
import { Avatar } from './Avatar';

/** A person with their photo, and an action on the right. */
export function PersonRow({ person, right }: { person: Person; right?: ReactNode }) {
  return (
    <View style={styles.row}>
      <Avatar name={person.name} url={person.avatarUrl} size={42} />
      <View style={styles.grow}>
        <Text style={styles.name}>{person.name}</Text>
        {person.username ? <Text style={styles.muted}>@{person.username}</Text> : null}
      </View>
      {right}
    </View>
  );
}

const styles = themed(() => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: 14, padding: spacing.sm, paddingLeft: spacing.md },
  grow: { flex: 1 },
  name: { color: colors.text, fontSize: 16, fontWeight: '700' },
  muted: { color: colors.textMuted, fontSize: 14 },
}));
