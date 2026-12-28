import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { ScrollView } from '@/components/TvScroll';
import { Pressable } from '@/components/TvPressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { FocusButton } from '@/components/FocusButton';
import { FocusRow } from '@/components/FocusRow';
import { FriendsList } from '@/components/FriendsList';
import { TeamBadge } from '@/components/GameCard';
import { Notice, errorText } from '@/components/Notice';
import { PickPoster } from '@/components/PickPoster';
import { PostCard } from '@/components/PostCard';
import { SocialLinks } from '@/components/SocialLinks';
import { useAuth } from '@/lib/auth';
import { useFriendActions, useFriends, usePersonPosts } from '@/lib/friendsApi';
import { bigScreen, realTV } from '@/lib/layout';
import { openTeam } from '@/lib/openTeam';
import { openTitle } from '@/lib/openTitle';
import { usePersonPage } from '@/lib/profileApi';
import { useBlockedIds, useSafetyActions } from '@/lib/safetyApi';
import { colors, depth, spacing, themed } from '@/lib/theme';

const isTV = bigScreen;
const POSTER = isTV ? 170 : 92;

/**
 * Someone's profile page: photo, name, About you, favorite shows, and for
 * friends their teams, what they loved and their posts. From here you can
 * add them, message them, report or block them. Your own page has Edit and your friends.
 */
export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const insets = useSafeAreaInsets();
  const mine = id === session?.user.id;
  const page = usePersonPage(id);
  const posts = usePersonPosts(id);
  const friends = useFriends();
  const friendActions = useFriendActions();
  const safety = useSafetyActions();
  const blocked = useBlockedIds().has(id ?? '');
  const [error, setError] = useState<string | null>(null);
  const report = { onError: (err: unknown) => setError(errorText(err)), onSuccess: () => setError(null) };

  const data = page.data;
  const p = data?.person;
  const f = friends.data;
  const status = !p || !f ? 'none' : f.friends.some((x) => x.id === p.id) ? 'friend' : f.incoming.some((x) => x.id === p.id) ? 'incoming' : f.sent.some((x) => x.id === p.id) ? 'sent' : 'none';
  const first = p?.name.split(/\s+/)[0] ?? '';
  const isClose = mine || status === 'friend';

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {/* A gradient cover with the photo sitting on its edge, like the Profile tab. */}
        <LinearGradient colors={colors.brandGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.cover, { paddingTop: insets.top }]}>
          <FocusRow>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back"
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
              style={({ focused }) => [styles.back, focused && styles.backFocused]}
              hitSlop={8}
            >
              <Ionicons name="chevron-back" size={isTV ? 30 : 22} color="#FFFFFF" />
            </Pressable>
          </FocusRow>
        </LinearGradient>

        {page.isLoading ? <ActivityIndicator color={colors.accent} style={styles.loading} /> : null}
        {page.isError ? <Notice text={errorText(page.error)} tone="error" /> : null}
        {page.isSuccess && !data ? (
          <View style={styles.body}>
            <Notice text="This profile isn't available." />
          </View>
        ) : null}

        {data && p ? (
          <>
            <View style={styles.identity}>
              <View style={styles.photoRing}>
                <Avatar name={p.name} url={p.avatarUrl} size={isTV ? 150 : 104} />
              </View>
              <Text style={styles.name} accessibilityRole="header">
                {p.name}
              </Text>
              {p.username ? <Text style={styles.muted}>@{p.username}</Text> : null}
              {data.bio ? <Text style={styles.bio}>{data.bio}</Text> : mine ? <Text style={[styles.muted, styles.bioHint]}>Add a line about you so friends know what you're into.</Text> : null}
              {blocked ? null : <SocialLinks socials={data.socials} name={mine ? 'your' : `${first}'s`} />}
              {mine && !realTV && !Object.keys(data.socials).length ? (
                <FocusButton label="+ Link your social media" size="small" onPress={() => router.push({ pathname: '/link-social', params: { mine: '1' } })} />
              ) : null}
              <View style={styles.stats}>
                <Stat n={data.friends} label={data.friends === 1 ? 'friend' : 'friends'} />
                {data.lovesCount != null ? <Stat n={data.lovesCount} label="loved" /> : null}
                {data.teams ? <Stat n={data.teams.length} label={data.teams.length === 1 ? 'team' : 'teams'} /> : null}
              </View>
            </View>

            <View style={styles.body}>
              <FocusRow style={styles.actions} hasFocusable={!blocked}>
                {mine ? (
                  <>
                    <FocusButton label="Edit profile" size="small" variant="primary" onPress={() => router.push('/edit-profile')} />
                    <FocusButton label="Settings" size="small" onPress={() => router.push('/profile')} />
                  </>
                ) : blocked ? null : status === 'friend' ? (
                  <>
                    <FocusButton label="Message" size="small" variant="primary" onPress={() => router.push({ pathname: '/chat/[id]', params: { id: p.id } })} />
                    <FocusButton label="Unfriend" size="small" onPress={() => friendActions.remove.mutate(p.id, report)} />
                  </>
                ) : status === 'sent' ? (
                  <FocusButton label="Requested" size="small" onPress={() => friendActions.remove.mutate(p.id, report)} />
                ) : status === 'incoming' ? (
                  <FocusButton label="Accept friend request" size="small" variant="primary" busy={friendActions.isSaving(p.id)} onPress={() => friendActions.accept.mutate(p.id, report)} />
                ) : (
                  <FocusButton label="Add friend" size="small" variant="primary" busy={friendActions.isSaving(p.id)} onPress={() => friendActions.request.mutate(p.id, report)} />
                )}
              </FocusRow>
              {mine && !Object.keys(data.socials).length ? (
                <Text style={[styles.muted, styles.bioHint]}>Add your Instagram, TikTok, X and more in Edit profile, so friends can find you there.</Text>
              ) : null}
              {error ? <Notice text={error} tone="error" /> : null}

              {blocked ? (
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>You blocked {p.name}</Text>
                  <Text style={styles.muted}>You don't see their posts, comments, messages or friend requests.</Text>
                  <FocusButton label="Unblock" size="small" busy={safety.unblock.isPending} onPress={() => safety.unblock.mutate(p.id, report)} style={styles.left} />
                </View>
              ) : (
                <>
                  {mine ? <FriendsList /> : null}

                  {data.favorites.length ? (
                    <Section title="Favorite shows">
                      <PosterRow>
                        {data.favorites.map((t) => (
                          <PickPoster key={`${t.kind}:${t.externalId}`} title={t} width={POSTER} onPress={() => openTitle(t)} />
                        ))}
                      </PosterRow>
                    </Section>
                  ) : mine ? (
                    <Section title="Favorite shows">
                      <Text style={styles.muted}>Pick up to six shows and films to show on your page.</Text>
                    </Section>
                  ) : null}

                  {data.teams && data.teams.length ? (
                    <Section title="Teams">
                      <FocusRow style={styles.chips}>
                        {data.teams.map((t) => (
                          <Pressable
                            key={t.externalId}
                            accessibilityRole="button"
                            onPress={() => openTeam(t)}
                            style={({ focused }) => [styles.chip, focused && styles.chipFocused]}
                          >
                            <TeamBadge url={t.badgeUrl} name={t.name} size={isTV ? 32 : 22} />
                            <Text style={styles.chipText} numberOfLines={1}>
                              {t.name}
                            </Text>
                          </Pressable>
                        ))}
                      </FocusRow>
                    </Section>
                  ) : null}

                  {data.loves && data.loves.length ? (
                    <Section title="Recently loved">
                      <PosterRow>
                        {data.loves.map((t) => (
                          <PickPoster key={`${t.kind}:${t.externalId}`} title={t} width={isTV ? 140 : 76} onPress={() => openTitle(t)} />
                        ))}
                      </PosterRow>
                    </Section>
                  ) : null}

                  {!mine && !isClose ? (
                    <Text style={[styles.muted, styles.friendsOnly]}>Add {first} as a friend to see their teams, what they love, and their posts.</Text>
                  ) : null}

                  {posts.data && posts.data.length ? (
                    <Section title="Posts">
                      <View style={styles.posts}>
                        {posts.data.map((post) => (
                          <PostCard key={post.id} post={post} />
                        ))}
                      </View>
                    </Section>
                  ) : null}

                  {!mine ? (
                    <View style={styles.card}>
                      <Text style={styles.cardTitle}>Safety</Text>
                      <Text style={styles.muted}>Blocking hides their posts, comments, messages and friend requests from you, and ends your friendship. They aren't told.</Text>
                      <FocusRow style={styles.safetyRow}>
                        <FocusButton
                          label="Report"
                          size="small"
                          onPress={() => router.push({ pathname: '/report', params: { kind: 'profile', id: p.id, userId: p.id, name: p.name } })}
                        />
                        <FocusButton label="Block" size="small" variant="danger" busy={safety.block.isPending} onPress={() => safety.block.mutate(p.id, report)} />
                      </FocusRow>
                    </View>
                  ) : null}
                </>
              )}
            </View>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statN}>{n}</Text>
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function PosterRow({ children }: { children: React.ReactNode }) {
  return (
    <FocusRow>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.posterRow}>
        {children}
      </ScrollView>
    </FocusRow>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  scroll: { paddingBottom: spacing.xl },
  cover: { height: isTV ? 240 : 170, borderBottomLeftRadius: 36, borderBottomRightRadius: 36 },
  back: {
    marginLeft: spacing.md,
    marginTop: spacing.sm,
    width: isTV ? 56 : 38,
    height: isTV ? 56 : 38,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  backFocused: { borderColor: '#FFFFFF', transform: [{ scale: 1.1 }] },
  loading: { marginTop: spacing.xl },
  identity: { alignItems: 'center', marginTop: isTV ? -80 : -58, paddingHorizontal: spacing.lg },
  photoRing: { padding: 4, borderRadius: 999, backgroundColor: colors.background, ...depth.card },
  name: { color: colors.text, fontSize: isTV ? 40 : 24, fontWeight: '900', marginTop: spacing.sm, textAlign: 'center' },
  muted: { color: colors.textMuted, fontSize: isTV ? 20 : 14, lineHeight: isTV ? 28 : 20 },
  bio: { color: colors.text, fontSize: isTV ? 24 : 15, lineHeight: isTV ? 34 : 21, textAlign: 'center', marginTop: spacing.sm, maxWidth: 560 },
  bioHint: { textAlign: 'center', marginTop: spacing.sm },
  stats: { flexDirection: 'row', gap: isTV ? spacing.xl : spacing.lg, marginTop: spacing.md },
  stat: { alignItems: 'center' },
  statN: { color: colors.text, fontSize: isTV ? 28 : 17, fontWeight: '800' },
  body: { padding: isTV ? spacing.xl : spacing.md, gap: spacing.sm, maxWidth: isTV ? 1400 : 720, width: '100%', alignSelf: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  section: { marginTop: spacing.md, gap: spacing.sm },
  sectionTitle: { color: colors.text, fontSize: isTV ? 28 : 18, fontWeight: '800' },
  posterRow: { gap: isTV ? spacing.md : 10, paddingVertical: isTV ? spacing.sm : 0, paddingHorizontal: isTV ? spacing.sm : 0 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    backgroundColor: colors.glass,
    paddingHorizontal: isTV ? spacing.md : 12,
    paddingVertical: isTV ? spacing.sm : 7,
  },
  chipFocused: { borderColor: colors.focus, borderWidth: 2, transform: [{ scale: 1.05 }] },
  chipText: { color: colors.text, fontSize: isTV ? 22 : 14, fontWeight: '700', maxWidth: isTV ? 320 : 180 },
  friendsOnly: { textAlign: 'center', marginTop: spacing.lg },
  posts: { gap: spacing.md },
  card: { backgroundColor: colors.surface, borderRadius: 22, padding: spacing.md, gap: spacing.sm, marginTop: spacing.lg },
  cardTitle: { color: colors.text, fontSize: isTV ? 26 : 17, fontWeight: '700' },
  safetyRow: { flexDirection: 'row', gap: spacing.sm },
  left: { alignSelf: 'flex-start' },
}));
