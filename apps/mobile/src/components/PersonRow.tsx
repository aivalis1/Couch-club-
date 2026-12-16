import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '@/components/TvPressable';

import type { Person } from '@/lib/friendsApi';
import { colors, spacing, themed } from '@/lib/theme';
import { Avatar } from './Avatar';

/** A person with their photo, and an action on the right. Tapping the person opens onPress (their profile). */
export function PersonRow({ person, right, onPress, subtitle }: { person: Person; right?: ReactNode; onPress?: () => void; subtitle?: string }) {
  return (
    <View style={styles.row}>
      <Pressable accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={onPress ? `Open ${person.name}'s profile` : undefined} disabled={!onPress} onPress={onPress} style={styles.who}>
        <Avatar name={person.name} url={person.avatarUrl} size={42} />
        <View style={styles.grow}>
          <Text style={styles.name}>{person.name}</Text>
          {subtitle ? (
            <Text style={styles.muted} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : person.username ? (
            <Text style={styles.muted}>@{person.username}</Text>
          ) : null}
        </View>
      </Pressable>
      {right}
    </View>
  );
}

const styles = themed(() => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: 22, padding: spacing.sm, paddingLeft: spacing.md },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  grow: { flex: 1 },
  name: { color: colors.text, fontSize: 16, fontWeight: '700' },
  muted: { color: colors.textMuted, fontSize: 14 },
}));
