import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { FlatList } from '@/components/TvScroll';
import { Pressable } from '@/components/TvPressable';
import { TextField } from '@/components/TextField';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { FocusRow } from '@/components/FocusRow';
import { Notice, errorText } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SharedItem } from '@/components/SharedItem';
import { timeAgo, useFriends, type Person } from '@/lib/friendsApi';
import { useChat, useMarkChatRead, useMessageActions, type DirectMessage } from '@/lib/messagesApi';
import { colors, spacing, themed } from '@/lib/theme';
import { realTV } from '@/lib/layout';

/**
 * A chat with one friend. Shows and posts they send arrive as cards. Press and
 * hold (or use the flag) on their message to report it; hold your own to unsend it.
 */
export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const friends = useFriends();
  const chat = useChat(id);
  const { send, remove } = useMessageActions();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const messages = chat.data ?? [];
  useMarkChatRead(id, messages[messages.length - 1]?.id);

  const friend: Person | undefined = friends.data?.friends.find((f) => f.id === id);
  const stillFriends = !friends.isSuccess || !!friend;
  const name = friend?.name ?? 'Chat';

  const post = () => {
    if (!text.trim() || !id) return;
    setError(null);
    send.mutate({ to: [id], body: text }, { onSuccess: () => setText(''), onError: (err) => setError(errorText(err, "Couldn't send that.")) });
  };
  const report = (m: DirectMessage) =>
    router.push({ pathname: '/report', params: { kind: 'message', id: m.id, userId: id, name: friend?.name ?? '' } });

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScreenHeader
          title={name}
          right={
            friend ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Open ${name}'s profile`} onPress={() => router.push({ pathname: '/person', params: { id: friend.id } })}>
                <Avatar name={friend.name} url={friend.avatarUrl} size={34} />
              </Pressable>
            ) : null
          }
        />
        {chat.isLoading ? <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.lg }} /> : null}
        {chat.error ? <Notice text={errorText(chat.error)} tone="error" /> : null}
        {/* As wide as the screen, so on a TV the remote can move down into the centred column from Back. */}
        <FocusRow style={styles.screen}>
        <FlatList
          data={[...messages].reverse()}
          inverted
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.chat}
          renderItem={({ item }) => (
            <Bubble
              message={item}
              armed={armed === item.id}
              onLongPress={() => (item.mine ? setArmed(armed === item.id ? null : item.id) : report(item))}
              onReport={() => report(item)}
              onUnsend={() => remove.mutate(item.id, { onSuccess: () => setArmed(null), onError: (err) => setError(errorText(err)) })}
            />
          )}
          ListFooterComponent={
            chat.isSuccess && !messages.length ? <Text style={styles.empty}>Say hi, or send {friend ? friend.name.split(/\s+/)[0] : 'them'} a show from any post or title.</Text> : undefined
          }
        />
        {error ? <Notice text={error} tone="error" /> : null}
        {stillFriends ? (
          <View style={styles.inputRow}>
            <TextField
              value={text}
              onChangeText={setText}
              placeholder="Message"
              style={styles.input}
              multiline
              returnKeyType="send"
              onSubmitEditing={post}
              maxLength={2000}
            />
            <Pressable accessibilityRole="button" accessibilityLabel="Send" disabled={!realTV && (!text.trim() || send.isPending)} onPress={post} style={[styles.send, !text.trim() && styles.sendOff]}>
              <Ionicons name="arrow-up" size={20} color={colors.onAccent} />
            </Pressable>
          </View>
        ) : (
          <Text style={styles.empty}>You can only message friends.</Text>
        )}
        </FocusRow>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Bubble({ message, armed, onLongPress, onReport, onUnsend }: { message: DirectMessage; armed: boolean; onLongPress: () => void; onReport: () => void; onUnsend: () => void }) {
  return (
    <View style={[styles.bubbleRow, message.mine && styles.bubbleRowMine]}>
      <Pressable onLongPress={onLongPress} delayLongPress={400} style={[styles.bubble, message.mine && styles.bubbleMine]}>
        {message.title || message.post ? <SharedItem title={message.title} post={message.post} /> : null}
        {message.body ? <Text style={[styles.bubbleText, message.mine && styles.mineText]}>{message.body}</Text> : null}
        <Text style={[styles.time, message.mine && styles.mineTime]}>{timeAgo(message.createdAt)}</Text>
      </Pressable>
      {!message.mine ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Report message" hitSlop={8} onPress={onReport} style={styles.flag}>
          <Ionicons name="flag-outline" size={14} color={colors.textMuted} />
        </Pressable>
      ) : null}
      {armed ? (
        <Pressable accessibilityRole="button" onPress={onUnsend} style={styles.unsend}>
          <Text style={styles.unsendText}>Unsend</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  chat: { padding: spacing.md, gap: spacing.sm, maxWidth: 720, width: '100%', alignSelf: 'center' },
  empty: { color: colors.textMuted, fontSize: 14, textAlign: 'center', margin: spacing.md },
  bubbleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, maxWidth: '85%' },
  bubbleRowMine: { alignSelf: 'flex-end', flexDirection: 'row-reverse' },
  bubble: { backgroundColor: colors.surface, borderRadius: 20, padding: 10, gap: 6, flexShrink: 1 },
  bubbleMine: { backgroundColor: colors.accent },
  bubbleText: { color: colors.text, fontSize: 15, lineHeight: 20 },
  mineText: { color: colors.onAccent },
  time: { color: colors.textMuted, fontSize: 10, alignSelf: 'flex-end' },
  mineTime: { color: colors.onAccent, opacity: 0.7 },
  flag: { paddingBottom: 6 },
  unsend: { backgroundColor: colors.surfaceRaised, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  unsendText: { color: colors.danger, fontWeight: '700', fontSize: 13 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, maxWidth: 720, width: '100%', alignSelf: 'center' },
  input: { flex: 1, minHeight: 42, maxHeight: 120, backgroundColor: colors.surface, color: colors.text, borderRadius: 21, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontSize: 15 },
  send: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  sendOff: { opacity: 0.4 },
}));
