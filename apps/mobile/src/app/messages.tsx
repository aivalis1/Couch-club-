import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { FlatList } from '@/components/TvScroll';
import { Pressable } from '@/components/TvPressable';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { PersonRow } from '@/components/PersonRow';
import { ScreenHeader } from '@/components/ScreenHeader';
import { UnreadBadge } from '@/components/UnreadBadge';
import { timeAgo, useFriends } from '@/lib/friendsApi';
import { preview, useConversations } from '@/lib/messagesApi';
import { colors, spacing, themed } from '@/lib/theme';

/** Messages: your chats with friends, newest first, and a way to start one. */
export default function MessagesScreen() {
  const conversations = useConversations();
  const friends = useFriends();
  const [picking, setPicking] = useState(false);
  const open = (id: string) => router.push({ pathname: '/chat/[id]', params: { id } });
  const talking = new Set((conversations.data ?? []).map((c) => c.friend.id));
  const others = (friends.data?.friends ?? []).filter((f) => !talking.has(f.id));

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader
        title="Messages"
        right={<FocusButton label={picking ? 'Close' : 'New message'} size="small" variant={picking ? 'ghost' : 'primary'} onPress={() => setPicking(!picking)} />}
      />
      <FlatList
        data={picking ? [] : (conversations.data ?? [])}
        keyExtractor={(c) => c.friend.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.gap}>
            {conversations.error ? <Notice text={errorText(conversations.error)} tone="error" /> : null}
            {conversations.isLoading ? <ActivityIndicator color={colors.accent} /> : null}
            {picking ? (
              <>
                <Text style={styles.label}>START A CHAT WITH</Text>
                {[...(conversations.data ?? []).map((c) => c.friend), ...others].map((f) => (
                  <Pressable key={f.id} accessibilityRole="button" onPress={() => open(f.id)}>
                    <PersonRow person={f} right={<Ionicons name="chatbubble-outline" size={20} color={colors.accent} style={styles.icon} />} />
                  </Pressable>
                ))}
                {friends.isSuccess && !friends.data.friends.length ? (
                  <>
                    <Text style={styles.muted}>You can message your friends on Couch Club. Add some first.</Text>
                    <FocusButton label="Find friends" variant="primary" onPress={() => router.push('/find')} style={styles.left} />
                  </>
                ) : null}
              </>
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" accessibilityLabel={`Chat with ${item.friend.name}`} onPress={() => open(item.friend.id)} style={styles.row}>
            <Avatar name={item.friend.name} url={item.friend.avatarUrl} size={48} />
            <View style={styles.grow}>
              <View style={styles.top}>
                <Text style={[styles.name, item.unread > 0 && styles.bold]} numberOfLines={1}>
                  {item.friend.name}
                </Text>
                <Text style={styles.time}>{timeAgo(item.last.createdAt)}</Text>
              </View>
              <Text style={[styles.muted, item.unread > 0 && styles.unreadText]} numberOfLines={1}>
                {preview(item.last)}
              </Text>
            </View>
            <UnreadBadge count={item.unread} />
          </Pressable>
        )}
        ListEmptyComponent={
          conversations.isSuccess && !picking ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>No messages yet</Text>
              <Text style={styles.muted}>Send a friend a show or a post with the paper plane on any post, or start a chat with New message.</Text>
            </View>
          ) : undefined
        }
      />
    </SafeAreaView>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { padding: spacing.md, gap: spacing.sm, maxWidth: 720, width: '100%', alignSelf: 'center' },
  gap: { gap: spacing.sm },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: 22, padding: spacing.sm, paddingRight: spacing.md },
  grow: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '600' },
  bold: { fontWeight: '800' },
  time: { color: colors.textMuted, fontSize: 12 },
  muted: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  unreadText: { color: colors.text, fontWeight: '600' },
  icon: { marginRight: spacing.sm },
  left: { alignSelf: 'flex-start' },
  empty: { paddingTop: spacing.lg, gap: spacing.sm },
  emptyTitle: { color: colors.text, fontSize: 22, fontWeight: '800' },
}));
