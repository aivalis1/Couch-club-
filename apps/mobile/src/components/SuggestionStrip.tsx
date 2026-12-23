import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { FocusButton } from '@/components/FocusButton';
import { Pressable } from '@/components/TvPressable';
import { ScrollView } from '@/components/TvScroll';
import { useFriendActions, useFriendSuggestions, useFriends, useHiddenSuggestions, useHideSuggestion, usePeopleSuggestions, type Suggestion } from '@/lib/friendsApi';
import { bigScreen } from '@/lib/layout';
import { useBlockedIds } from '@/lib/safetyApi';
import { colors, depth, spacing, themed } from '@/lib/theme';
import { FocusRow } from '@/components/FocusRow';

const isTV = bigScreen;

/**
 * People you may know, as a row of cards on the feed: who they are, why they're
 * suggested, and Add. Someone brand new with nothing in common yet sees the
 * newest people on Couch Club instead.
 */
export function SuggestionStrip() {
  const suggestions = useFriendSuggestions();
  const newest = usePeopleSuggestions();
  const friends = useFriends();
  const blocked = useBlockedIds();
  const actions = useFriendActions();
  const hide = useHideSuggestion();
  const hidden = useHiddenSuggestions();

  const f = friends.data;
  if (!f || !suggestions.isSuccess) return null;
  const taken = new Set([...f.friends, ...f.incoming, ...f.sent].map((p) => p.id));
  const free = (id: string) => !taken.has(id) && !blocked.has(id) && !hidden.has(id);
  let cards: Suggestion[] = suggestions.data.filter((s) => free(s.person.id));
  if (!cards.length) cards = (newest.data ?? []).filter((p) => free(p.id)).map((person) => ({ person, reason: 'New on Couch Club' }));
  cards = cards.slice(0, 12);
  if (!cards.length) return null;

  return (
    <View style={styles.strip}>
      <FocusRow style={styles.head}>
        <Text style={styles.title}>People you may know</Text>
        <Pressable accessibilityRole="button" onPress={() => router.push('/find')} hitSlop={8}>
          <Text style={styles.link}>See all</Text>
        </Pressable>
      </FocusRow>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.list}>
        {cards.map(({ person, reason }) => (
          <View key={person.id} style={[styles.card, depth.card]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Don't suggest ${person.name}`}
              onPress={() => hide.mutate(person.id)}
              hitSlop={8}
              style={styles.close}
            >
              <Ionicons name="close" size={16} color={colors.textMuted} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open ${person.name}'s profile`}
              onPress={() => router.push({ pathname: '/person', params: { id: person.id } })}
              style={styles.who}
            >
              <Avatar name={person.name} url={person.avatarUrl} size={isTV ? 84 : 64} />
              <Text style={styles.name} numberOfLines={1}>
                {person.name}
              </Text>
              <Text style={styles.reason} numberOfLines={2}>
                {reason}
              </Text>
            </Pressable>
            <FocusButton label="Add friend" size="small" variant="primary" busy={actions.isSaving(person.id)} onPress={() => actions.request.mutate(person.id)} style={styles.add} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = themed(() => ({
  strip: { marginBottom: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  title: { color: colors.text, fontSize: isTV ? 22 : 17, fontWeight: '800' },
  link: { color: colors.accent, fontWeight: '700', fontSize: isTV ? 17 : 13 },
  list: { gap: spacing.sm, paddingTop: 4, paddingBottom: spacing.md, paddingRight: spacing.md },
  card: {
    width: isTV ? 210 : 150,
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: spacing.sm,
    paddingTop: spacing.md,
    alignItems: 'center',
  },
  close: { position: 'absolute', top: 6, right: 6, padding: 4, zIndex: 1 },
  who: { alignItems: 'center', gap: 4, width: '100%' },
  name: { color: colors.text, fontSize: isTV ? 18 : 15, fontWeight: '700', marginTop: spacing.xs, textAlign: 'center' },
  reason: { color: colors.textMuted, fontSize: isTV ? 15 : 12, textAlign: 'center', minHeight: isTV ? 38 : 32 },
  add: { marginTop: spacing.sm, alignSelf: 'stretch' },
}));
