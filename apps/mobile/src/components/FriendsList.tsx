import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { FocusButton } from '@/components/FocusButton';
import { FocusRow } from '@/components/FocusRow';
import { Notice, errorText } from '@/components/Notice';
import { Pressable } from '@/components/TvPressable';
import { useFriends } from '@/lib/friendsApi';
import { bigScreen } from '@/lib/layout';
import { colors, spacing, themed } from '@/lib/theme';

const isTV = bigScreen;

/** How many friends show before "Show all": two rows on a phone, one on a TV. */
const FIRST = 8;

/**
 * Your own friends, as photos and names, on your profile page. Tap one to open
 * their page. Only ever yours: other people's friends stay private.
 */
export function FriendsList() {
  const friends = useFriends();
  const [all, setAll] = useState(false);
  const list = friends.data?.friends;
  const shown = all ? list : list?.slice(0, FIRST);

  return (
    <View style={styles.section}>
      <FocusRow style={styles.head}>
        <Text style={styles.title}>Friends{list?.length ? ` · ${list.length}` : ''}</Text>
        <FocusButton label="Find friends" size="small" onPress={() => router.push('/find')} />
      </FocusRow>
      {friends.isLoading ? <ActivityIndicator color={colors.accent} /> : null}
      {friends.isError ? <Notice text={errorText(friends.error)} tone="error" /> : null}
      {list && !list.length ? <Text style={styles.muted}>No friends yet. Find people you know and add them.</Text> : null}
      {shown?.length ? (
        <FocusRow style={styles.grid}>
          {shown.map((p) => (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityLabel={`Open ${p.name}'s profile`}
              onPress={() => router.push({ pathname: '/person', params: { id: p.id } })}
              style={({ focused }) => [styles.friend, focused && styles.friendFocused]}
            >
              <Avatar name={p.name} url={p.avatarUrl} size={isTV ? 96 : 60} />
              <Text style={styles.name} numberOfLines={1}>
                {p.name}
              </Text>
            </Pressable>
          ))}
        </FocusRow>
      ) : null}
      {list && list.length > FIRST ? (
        <FocusRow style={styles.more}>
          <FocusButton label={all ? 'Show fewer' : `Show all ${list.length}`} size="small" onPress={() => setAll(!all)} />
        </FocusRow>
      ) : null}
    </View>
  );
}

const styles = themed(() => ({
  section: { marginTop: spacing.md, gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.text, fontSize: isTV ? 28 : 18, fontWeight: '800' },
  muted: { color: colors.textMuted, fontSize: isTV ? 20 : 14, lineHeight: isTV ? 28 : 20 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  friend: { width: isTV ? 140 : 76, alignItems: 'center', gap: 6, paddingVertical: 8, borderRadius: 18, borderWidth: 2, borderColor: 'transparent' },
  friendFocused: { borderColor: colors.focus, transform: [{ scale: 1.05 }] },
  name: { color: colors.text, fontSize: isTV ? 19 : 13, fontWeight: '700', maxWidth: '100%', textAlign: 'center' },
  more: { flexDirection: 'row' },
}));
