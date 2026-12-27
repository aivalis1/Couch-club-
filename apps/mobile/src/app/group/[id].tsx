import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { FlatList, ScrollView } from '@/components/TvScroll';
import { Pressable } from '@/components/TvPressable';
import { TextField } from '@/components/TextField';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { ConfirmButton } from '@/components/ConfirmButton';
import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { ReactButton, ReactionChips, ReactionPicker } from '@/components/MessageReactions';
import { PersonRow } from '@/components/PersonRow';
import { PickPoster } from '@/components/PickPoster';
import { SharedItem } from '@/components/SharedItem';
import { ScreenHeader } from '@/components/ScreenHeader';
import { timeAgo, useFriends, useGroupActions, useGroupChat, useGroupMembers, useGroups, useMarkGroupRead, useReactToMessage, type ChatMessage } from '@/lib/friendsApi';
import { openTitle } from '@/lib/openTitle';
import { myReaction, type ReactionKind } from '@/lib/reactions';
import { colors, spacing, themed } from '@/lib/theme';
import { refKey, type PickTitle } from '@/lib/watch';
import { bigScreen, feedColumn, realTV } from '@/lib/layout';
import { FocusRow } from '@/components/FocusRow';
import { inviteText, shareOut } from '@/lib/shareOut';

const isTV = bigScreen;
const holdToReact = !realTV && Platform.OS !== 'web';
type Tab = 'chat' | 'shows' | 'people';

/** A private group: chat (where shows can be dropped in), the shows shared so far, and who's in it. */
export default function GroupPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const groups = useGroups();
  const group = groups.data?.find((g) => g.id === id);
  const chat = useGroupChat(id);
  const [tab, setTab] = useState<Tab>('chat');
  useMarkGroupRead(id, chat.data?.[0]?.id);

  const shows: PickTitle[] = [];
  const seen = new Set<string>();
  for (const m of [...(chat.data ?? [])].reverse()) {
    if (m.title && !seen.has(refKey(m.title))) {
      seen.add(refKey(m.title));
      shows.push(m.title);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScreenHeader title={group?.name ?? 'Group'} subtitle={group ? `${group.members.length} members · private` : undefined} />
        {/* As wide as the screen, so on a TV the remote can move down into the centred column from Back. */}
        <FocusRow style={styles.grow}>
        <View style={[styles.grow, feedColumn]}>
        <FocusRow style={styles.tabs}>
          {(['chat', 'shows', 'people'] as Tab[]).map((t) => (
            <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} onPress={() => setTab(t)} style={[styles.tab, tab === t && styles.tabOn]}>
              <Text style={[styles.tabText, tab === t && styles.tabTextOn]}>{t === 'chat' ? 'Chat' : t === 'shows' ? `Shows${shows.length ? ` · ${shows.length}` : ''}` : 'People'}</Text>
            </Pressable>
          ))}
        </FocusRow>
        {groups.isLoading || chat.isLoading ? <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.lg }} /> : null}
        {chat.error ? <Notice text={errorText(chat.error)} tone="error" /> : null}
        {tab === 'chat' ? <Chat groupId={id} messages={chat.data ?? []} /> : tab === 'shows' ? <Shows groupId={id} shows={shows} /> : <People groupId={id} />}
        </View>
        </FocusRow>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Chat({ groupId, messages }: { groupId: string; messages: ChatMessage[] }) {
  const [text, setText] = useState('');
  const { send } = useGroupActions();
  const react = useReactToMessage(groupId);
  // The message whose reaction picker is open.
  const [reacting, setReacting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const quick = ['Watching tonight?', 'Loved it', 'No spoilers!'];
  const post = (body: string) => {
    if (!body.trim()) return;
    setError(null);
    send.mutate({ groupId, body }, { onSuccess: () => setText(''), onError: (err) => setError(errorText(err)) });
  };
  // Picking the reaction you already have takes it off.
  const toggleReaction = (message: ChatMessage, kind: ReactionKind) => {
    setError(null);
    setReacting(null);
    react.mutate(
      { messageId: message.id, kind: myReaction(message.reactions) === kind ? null : kind },
      { onError: (err) => setError(errorText(err)) },
    );
  };
  return (
    <View style={styles.grow}>
      <FlatList
        data={[...messages].reverse()}
        inverted
        style={styles.grow}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.chat}
        extraData={reacting}
        renderItem={({ item }) => (
          <Bubble
            message={item}
            picking={reacting === item.id}
            onPick={() => setReacting(reacting === item.id ? null : item.id)}
            onReact={(kind) => toggleReaction(item, kind)}
          />
        )}
        ListFooterComponent={!messages.length ? <Text style={styles.muted}>Say hi, or drop in a show to watch together.</Text> : undefined}
      />
      {error ? <Notice text={error} tone="error" /> : null}
      <FocusRow style={styles.quickRow}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.quickRow} contentContainerStyle={styles.quick} keyboardShouldPersistTaps="handled">
        {quick.map((q) => (
          <Pressable key={q} onPress={() => post(q)} style={styles.quickChip}>
            <Text style={styles.quickText}>{q}</Text>
          </Pressable>
        ))}
      </ScrollView>
      </FocusRow>
      <View style={styles.inputRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Add a show" onPress={() => router.push({ pathname: '/share', params: { group: groupId } })} style={styles.addShow}>
          <Ionicons name="film-outline" size={22} color={colors.accent} />
        </Pressable>
        <TextField
          value={text}
          onChangeText={setText}
          placeholder="Message"
          style={styles.input}
          multiline
          returnKeyType="send"
          onSubmitEditing={() => post(text)}
          maxLength={2000}
        />
        <Pressable accessibilityRole="button" accessibilityLabel="Send" disabled={!realTV && (!text.trim() || send.isPending)} onPress={() => post(text)} style={[styles.send, !text.trim() && styles.sendOff]}>
          <Ionicons name="arrow-up" size={20} color={colors.onAccent} />
        </Pressable>
      </View>
    </View>
  );
}

function Bubble({ message, picking, onPick, onReact }: { message: ChatMessage; picking: boolean; onPick: () => void; onReact: (kind: ReactionKind) => void }) {
  const inside = (
    <>
      {!message.mine ? <Text style={styles.sender}>{message.sender.name}</Text> : null}
      {message.post ? (
        <SharedItem title={message.title} post={message.post} />
      ) : message.title ? (
        <Pressable onPress={() => openTitle(message.title!)} onLongPress={onPick} style={styles.bubbleTitle}>
          <PickPoster title={message.title} width={48} onPress={() => openTitle(message.title!)} />
          <Text style={[styles.bubbleTitleName, message.mine && styles.mineText]} numberOfLines={2}>
            {message.title.name}
          </Text>
        </Pressable>
      ) : null}
      {message.body ? <Text style={[styles.bubbleText, message.mine && styles.mineText]}>{message.body}</Text> : null}
      <Text style={[styles.time, message.mine && styles.mineTime]}>{timeAgo(message.createdAt)}</Text>
    </>
  );
  const bubble = [styles.bubble, message.mine && styles.bubbleMine];
  return (
    <View style={[styles.message, message.mine && styles.messageMine]}>
      <View style={[styles.bubbleRow, message.mine && styles.bubbleRowMine]}>
        {!message.mine ? <Avatar name={message.sender.name} url={message.sender.avatarUrl} size={28} /> : null}
        {/* Hold a message to react on a phone. On the website that would get in the way of selecting text, and on a TV the remote would stop on every message. */}
        {holdToReact ? (
          <Pressable onLongPress={onPick} delayLongPress={350} style={bubble}>
            {inside}
          </Pressable>
        ) : (
          <View style={bubble}>{inside}</View>
        )}
        <ReactButton open={picking} onPress={onPick} />
      </View>
      <View style={!message.mine && styles.underBubble}>
        {picking ? <ReactionPicker reactions={message.reactions} onReact={onReact} /> : null}
        <ReactionChips reactions={message.reactions} mine={message.mine} onReact={onReact} />
      </View>
    </View>
  );
}

function Shows({ groupId, shows }: { groupId: string; shows: PickTitle[] }) {
  return (
    <ScrollView contentContainerStyle={styles.pad}>
      <FocusButton label="+ Add a show" variant="primary" onPress={() => router.push({ pathname: '/share', params: { group: groupId } })} style={styles.addButton} />
      <View style={styles.grid}>
        {shows.map((t) => (
          <PickPoster key={refKey(t)} title={t} width={104} showName onPress={() => openTitle(t)} />
        ))}
      </View>
      {!shows.length ? <Text style={styles.muted}>Shows dropped in the chat collect here.</Text> : null}
    </ScrollView>
  );
}

function People({ groupId }: { groupId: string }) {
  const groups = useGroups();
  const group = groups.data?.find((g) => g.id === groupId);
  const members = useGroupMembers(group);
  const friends = useFriends();
  const actions = useGroupActions();
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const addable = (friends.data?.friends ?? []).filter((f) => !group?.members.includes(f.id));
  return (
    <ScrollView contentContainerStyle={styles.pad}>
      {error ? <Notice text={error} tone="error" /> : null}
      {(members.data ?? []).map((p) => (
        <PersonRow key={p.id} person={p} onPress={() => router.push({ pathname: '/person', params: { id: p.id } })} right={p.id === group?.ownerId ? <Text style={styles.muted}>Owner</Text> : null} />
      ))}
      <Text style={styles.label}>ADD A FRIEND</Text>
      {friends.isSuccess && !addable.length ? (
        <Text style={styles.help}>
          {friends.data.friends.length
            ? 'All your friends are in this group. To add someone new, invite them to Couch Club and add them as a friend first.'
            : 'Groups are for friends on Couch Club. Invite someone, or find them by name, and once you are friends they show up here to add.'}
        </Text>
      ) : null}
      {addable.map((p) => (
        <PersonRow
          key={p.id}
          person={p}
          right={
            <FocusButton
              label="Add"
              size="small"
              variant="primary"
              onPress={() => actions.addMember.mutate({ groupId, userId: p.id }, { onError: (err) => setError(errorText(err)) })}
            />
          }
        />
      ))}
      <FocusRow style={styles.inviteRow}>
        <FocusButton
          label={copied ? 'Invite link copied' : 'Invite to Couch Club'}
          variant={addable.length ? 'secondary' : 'primary'}
          onPress={async () => setCopied((await shareOut(inviteText())) === 'copied')}
        />
        <FocusButton label="Find friends" variant="secondary" onPress={() => router.push('/find')} />
      </FocusRow>
      <View style={styles.leave}>
        <ConfirmButton
          label="Leave group"
          confirmLabel="Tap again to leave"
          onConfirm={() => actions.leave.mutate(groupId, { onSuccess: () => router.back(), onError: (err) => setError(errorText(err)) })}
        />
      </View>
    </ScrollView>
  );
}

const pad = isTV ? spacing.xl : spacing.md;

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  grow: { flex: 1 },
  pad: { padding: pad, gap: spacing.sm },
  muted: { color: colors.textMuted, fontSize: 14, textAlign: 'center', marginVertical: spacing.md },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 1, marginTop: spacing.md },
  help: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  inviteRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  tabs: { flexDirection: 'row', marginHorizontal: pad, backgroundColor: colors.surface, borderRadius: 999, padding: 4 },
  tab: { flex: 1, height: 34, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: colors.accent },
  tabText: { color: colors.textMuted, fontWeight: '700' },
  tabTextOn: { color: colors.onAccent },
  chat: { padding: pad, gap: spacing.sm },
  bubbleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  bubbleRowMine: { flexDirection: 'row-reverse' },
  message: { alignSelf: 'flex-start', alignItems: 'flex-start', gap: 4, maxWidth: '88%' },
  messageMine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  // Lines up with the bubble, past the sender's photo.
  underBubble: { marginLeft: 28 + spacing.sm },
  bubble: { backgroundColor: colors.surface, borderRadius: 20, padding: 10, gap: 4, flexShrink: 1 },
  bubbleMine: { backgroundColor: colors.accent },
  sender: { color: colors.accent, fontSize: 12, fontWeight: '800' },
  bubbleText: { color: colors.text, fontSize: 15, lineHeight: 20 },
  mineText: { color: colors.onAccent },
  bubbleTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  bubbleTitleName: { color: colors.text, fontWeight: '800', fontSize: 15, flexShrink: 1 },
  time: { color: colors.textMuted, fontSize: 10, alignSelf: 'flex-end' },
  mineTime: { color: colors.onAccent, opacity: 0.7 },
  quickRow: { flexGrow: 0, flexShrink: 0 },
  quick: { paddingHorizontal: pad, gap: spacing.sm, paddingBottom: spacing.sm, alignItems: 'center' },
  quickChip: { alignSelf: 'center', borderWidth: 1.5, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  quickText: { color: colors.textMuted, fontWeight: '600', fontSize: 13 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, paddingHorizontal: pad, paddingBottom: spacing.sm },
  addShow: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minHeight: 42, maxHeight: 120, backgroundColor: colors.surface, color: colors.text, borderRadius: 21, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontSize: 15 },
  send: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  sendOff: { opacity: 0.4 },
  addButton: { alignSelf: 'flex-start' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  leave: { marginTop: spacing.xl, alignItems: 'flex-start' },
}));
