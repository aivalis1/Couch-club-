import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { FlatList } from '@/components/TvScroll';
import { Pressable } from '@/components/TvPressable';
import { TextField } from '@/components/TextField';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Notice, errorText } from '@/components/Notice';
import { PostCard } from '@/components/PostCard';
import { ScreenHeader } from '@/components/ScreenHeader';
import { timeAgo, useCommentActions, useFeed, usePostComments, type Comment } from '@/lib/friendsApi';
import { colors, spacing, themed } from '@/lib/theme';
import { feedColumn, realTV, siteLayout } from '@/lib/layout';

/** One post with its comments, and a box to add yours. Your own posts too. */
export default function PostPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const feed = useFeed();
  const post = feed.data?.find((p) => p.id === id);
  const comments = usePostComments(id);
  const actions = useCommentActions(id);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const input = useRef<ComponentRef<typeof TextField>>(null);

  const send = () => {
    if (!text.trim()) return;
    setError(null);
    actions.add.mutate(text, { onSuccess: () => setText(''), onError: (err) => setError(errorText(err)) });
  };

  // On the website and the TV the box sits right under the post, like Facebook; on a phone it stays at the bottom by the keyboard.
  const commentBox = (
    <View style={[styles.inputRow, siteLayout ? styles.inputUnder : feedColumn]}>
      <TextField
        ref={input}
        value={text}
        onChangeText={setText}
        placeholder="Add a comment"
        style={styles.input}
        multiline
        returnKeyType="send"
        onSubmitEditing={send}
        maxLength={500}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Post comment"
        disabled={!realTV && (!text.trim() || actions.add.isPending)}
        onPress={send}
        style={[styles.send, !text.trim() && styles.sendOff]}
      >
        <Ionicons name="arrow-up" size={20} color={colors.onAccent} />
      </Pressable>
    </View>
  );

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScreenHeader title="Comments" />
        <FlatList
          data={comments.data ?? []}
          keyExtractor={(c) => c.id}
          contentContainerStyle={[styles.list, feedColumn]}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <View style={styles.header}>
              {post ? <PostCard post={post} onComment={() => input.current?.focus()} /> : null}
              {post && siteLayout ? commentBox : null}
              {feed.isLoading || comments.isLoading ? <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.md }} /> : null}
              {!feed.isLoading && !post ? <Notice text="This post was deleted." /> : null}
              {comments.error ? <Notice text={errorText(comments.error)} tone="error" /> : null}
            </View>
          }
          renderItem={({ item }) => <CommentRow comment={item} canRemove={item.mine || !!post?.mine} onRemove={() => actions.remove.mutate(item.id)} />}
          ListEmptyComponent={comments.isSuccess && post ? <Text style={styles.muted}>No comments yet. Say what you think.</Text> : undefined}
        />
        {error ? <View style={feedColumn}><Notice text={error} tone="error" /></View> : null}
        {post && !siteLayout ? commentBox : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function CommentRow({ comment, canRemove, onRemove }: { comment: Comment; canRemove: boolean; onRemove: () => void }) {
  return (
    <View style={styles.comment}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${comment.mine ? 'your' : `${comment.author.name}'s`} profile`}
        onPress={() => (comment.mine ? router.push('/profile') : router.push({ pathname: '/person', params: { id: comment.author.id } }))}
      >
        <Avatar name={comment.author.name} url={comment.author.avatarUrl} size={30} />
      </Pressable>
      <View style={styles.grow}>
        <Text style={styles.commentHead}>
          <Text style={styles.bold}>{comment.mine ? 'You' : comment.author.name}</Text>
          <Text style={styles.muted}>  {timeAgo(comment.createdAt)}</Text>
        </Text>
        <Text style={styles.body}>{comment.body}</Text>
      </View>
      {canRemove ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Delete comment" hitSlop={8} onPress={onRemove}>
          <Ionicons name="trash-outline" size={16} color={colors.textMuted} />
        </Pressable>
      ) : null}
      {!comment.mine ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Report or block"
          hitSlop={8}
          onPress={() => router.push({ pathname: '/report', params: { kind: 'comment', id: comment.id, userId: comment.author.id, name: comment.author.name } })}
        >
          <Ionicons name="flag-outline" size={16} color={colors.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  grow: { flex: 1 },
  list: { paddingHorizontal: spacing.md, paddingBottom: spacing.lg, gap: spacing.md },
  header: { gap: spacing.md, marginBottom: spacing.sm },
  comment: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  commentHead: { fontSize: 14 },
  bold: { color: colors.text, fontWeight: '800', fontSize: 14 },
  muted: { color: colors.textMuted, fontSize: 13 },
  body: { color: colors.text, fontSize: 15, lineHeight: 21, marginTop: 2 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.surfaceRaised },
  input: { flex: 1, color: colors.text, backgroundColor: colors.surface, borderRadius: 18, paddingHorizontal: 14, paddingTop: 9, paddingBottom: 9, fontSize: 15, maxHeight: 120 },
  inputUnder: { borderTopWidth: 0, paddingHorizontal: 0 },
  send: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  sendOff: { opacity: 0.4 },
}));
