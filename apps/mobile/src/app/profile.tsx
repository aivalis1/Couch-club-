import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from '@/components/TvScroll';
import { Pressable } from '@/components/TvPressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { FocusButton } from '@/components/FocusButton';
import { FocusRow } from '@/components/FocusRow';
import { FriendsList } from '@/components/FriendsList';
import { Notice, errorText } from '@/components/Notice';
import { useAuth } from '@/lib/auth';
import { signOut } from '@/lib/authActions';
import { useIsOwner } from '@/lib/ownerApi';
import { useProfile, useProfileActions } from '@/lib/profileApi';
import { NETWORKS } from '@/lib/socials';
import { NO_BETTING, sportsbookById, useSportsbook } from '@/lib/sportsbooks';
import { deleteAccount } from '@/lib/safetyApi';
import { colors, depth, spacing, themed } from '@/lib/theme';
import { SERVICES } from '@/lib/watch';
import { bigScreen, realTV } from '@/lib/layout';

const isTV = bigScreen;

/** Profile: photo and name for the feed, your friends, your services, and sign out. */
export default function ProfileScreen() {
  const { session, configured } = useAuth();
  const profile = useProfile();
  const actions = useProfileActions();
  const isOwner = useIsOwner().data === true;
  const insets = useSafeAreaInsets();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const me = profile.data;
  const services = (me?.myServices ?? []).map((id) => SERVICES.find((s) => s.id === id)?.name).filter(Boolean);
  const linked = NETWORKS.filter((n) => me?.socials[n.id]).map((n) => n.name);
  const shareLoves = me?.shareLoves ?? true;
  const sportsbook = useSportsbook().data;
  const report = { onError: (err: unknown) => setError(errorText(err)) };

  const changePhoto = () => {
    setError(null);
    actions.pickPhoto.mutate(undefined, {
      ...report,
      onSuccess: (changed) => changed && setNotice('Photo updated.'),
    });
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* A gradient cover with the photo sitting on its edge, like a social profile. */}
        <LinearGradient colors={colors.brandGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.cover, { paddingTop: insets.top }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            style={styles.back}
            hitSlop={8}
          >
            <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
          </Pressable>
        </LinearGradient>
        <View style={styles.identity}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change profile photo"
            disabled={!configured || realTV}
            onPress={changePhoto}
            style={styles.photoRing}
          >
            <Avatar name={me?.displayName ?? 'You'} url={me?.avatarUrl} size={isTV ? 140 : 104} />
          </Pressable>
          <Text style={styles.name} accessibilityRole="header">
            {me?.displayName ?? ' '}
          </Text>
          <Text style={styles.muted}>{session?.user.email ?? ''}</Text>
          {!realTV ? (
            <FocusButton
              label={me?.avatarUrl ? 'Change photo' : 'Add a photo'}
              size="small"
              busy={actions.pickPhoto.isPending}
              disabled={!configured}
              onPress={changePhoto}
              style={styles.photoButton}
            />
          ) : null}
        </View>
        {/* On a TV the remote only looks straight down from Back, at the far left,
            so a full-width guide catches it and hands it to the column below. */}
        <FocusRow style={styles.fullWidth}>
        <View style={styles.body}>
          <Text style={[styles.muted, styles.center]}>Your profile page shows your photo, name, a line about you, your favorite shows and, for friends, your teams and what you love.</Text>
          <FocusRow style={styles.pageButtons}>
            <FocusButton
              label="View my profile"
              size="small"
              variant="primary"
              disabled={!session}
              onPress={() => session && router.push({ pathname: '/person', params: { id: session.user.id } })}
            />
            <FocusButton label="Edit profile" size="small" disabled={!configured} onPress={() => router.push('/edit-profile')} />
          </FocusRow>

          {/* Not on a TV, where typing usernames with a remote is slow. */}
          {configured && !realTV ? (
            <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/link-social', params: { mine: '1' } })} style={styles.card}>
              <View style={styles.grow}>
                <Text style={styles.cardTitle}>{linked.length ? 'My social media' : 'Link your social media'}</Text>
                <Text style={styles.muted} numberOfLines={2}>
                  {linked.length ? linked.join(', ') : 'Add Instagram, TikTok, X and more, so friends can find you there'}
                </Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          ) : null}

          {configured ? <FriendsList /> : null}

          <Pressable accessibilityRole="button" onPress={() => router.push('/services')} style={styles.card}>
            <View style={styles.grow}>
              <Text style={styles.cardTitle}>My services</Text>
              <Text style={styles.muted} numberOfLines={2}>
                {services.length ? services.join(', ') : 'Tell us what you pay for, so Watch puts those first'}
              </Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>

          {configured ? (
            <Pressable accessibilityRole="button" onPress={() => router.push('/sportsbook')} style={styles.card}>
              <View style={styles.grow}>
                <Text style={styles.cardTitle}>My betting app</Text>
                <Text style={styles.muted} numberOfLines={2}>
                  {sportsbookById(sportsbook)?.name ?? (sportsbook === NO_BETTING ? 'Betting hidden' : 'Link DraftKings, FanDuel and more, for Place a bet on games')}
                </Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          ) : null}

          {configured ? (
            <Pressable accessibilityRole="button" onPress={() => router.push('/notifications')} style={styles.card}>
              <View style={styles.grow}>
                <Text style={styles.cardTitle}>Notifications</Text>
                <Text style={styles.muted}>Choose which emails you get</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          ) : null}

          {configured ? (
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: shareLoves }}
              accessibilityLabel="Share what I love"
              onPress={() => actions.setShareLoves.mutate(!shareLoves, report)}
              style={({ focused }) => [styles.card, focused && styles.focused]}
            >
              <View style={styles.grow}>
                <Text style={styles.cardTitle}>Share what I love</Text>
                <Text style={styles.muted}>Friends see the shows and films you tap Loved it on, in their feed</Text>
              </View>
              {/* Drawn by hand so it also works with a TV remote. */}
              <View style={[styles.track, shareLoves && styles.trackOn]}>
                <View style={[styles.knob, shareLoves && styles.knobOn]} />
              </View>
            </Pressable>
          ) : null}

          {!realTV ? (
            <Pressable accessibilityRole="button" onPress={() => router.push('/link-tv')} style={styles.card}>
              <View style={styles.grow}>
                <Text style={styles.cardTitle}>Link a TV</Text>
                <Text style={styles.muted}>Sign in on Apple TV or Fire TV with the code on screen</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          ) : null}

          {configured ? (
            <Pressable accessibilityRole="button" onPress={() => router.push('/blocked')} style={styles.card}>
              <View style={styles.grow}>
                <Text style={styles.cardTitle}>Blocked people</Text>
                <Text style={styles.muted}>See who you blocked, and unblock them</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          ) : null}

          {isOwner ? (
            <Pressable accessibilityRole="button" onPress={() => router.push('/reports')} style={styles.card}>
              <View style={styles.grow}>
                <Text style={styles.cardTitle}>Reports</Text>
                <Text style={styles.muted}>Posts, comments and people that members reported. Only you see this.</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          ) : null}

          {isOwner ? (
            <Pressable accessibilityRole="button" onPress={() => router.push('/owner')} style={styles.card}>
              <View style={styles.grow}>
                <Text style={styles.cardTitle}>Owner</Text>
                <Text style={styles.muted}>Income, expenses, sign-ups and activity. Only you see this.</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          ) : null}

          {notice ? <Notice text={notice} tone="success" /> : null}
          {error ? <Notice text={error} tone="error" /> : null}

          <Text style={styles.free}>Couch Club is free. Every feature is unlocked.</Text>
          {configured ? (
            <FocusButton
              label="Sign out"
              variant="danger"
              busy={signingOut}
              onPress={async () => {
                setSigningOut(true);
                try {
                  await signOut();
                } catch (err) {
                  setError(errorText(err));
                  setSigningOut(false);
                }
              }}
              style={styles.signOut}
            />
          ) : null}

          {configured && !confirmDelete ? (
            <FocusButton label="Delete account" variant="ghost" size="small" onPress={() => setConfirmDelete(true)} style={styles.signOut} />
          ) : null}
          {configured && confirmDelete ? (
            <View style={styles.deleteBox}>
              <Text style={styles.cardTitle}>Delete your account?</Text>
              <Text style={styles.muted}>
                This permanently deletes your Couch Club account: your profile and photo, your rows, posts, comments, likes, friends and group messages. It can't be undone.
              </Text>
              <FocusRow style={styles.nameRow}>
                <FocusButton
                  label="Delete my account"
                  variant="danger"
                  busy={deleting}
                  onPress={async () => {
                    setError(null);
                    setDeleting(true);
                    try {
                      await deleteAccount();
                      router.replace('/sign-in');
                    } catch (err) {
                      setError(errorText(err));
                      setDeleting(false);
                    }
                  }}
                />
                <FocusButton label="Cancel" variant="ghost" disabled={deleting} onPress={() => setConfirmDelete(false)} />
              </FocusRow>
            </View>
          ) : null}
        </View>
        </FocusRow>
      </ScrollView>
    </View>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  scroll: { paddingBottom: spacing.xl },
  cover: {
    height: isTV ? 260 : 190,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
  },
  back: {
    marginLeft: spacing.md,
    marginTop: spacing.sm,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0,0,0,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  identity: {
    alignItems: 'center',
    marginTop: isTV ? -76 : -58,
    paddingHorizontal: spacing.lg,
  },
  photoRing: {
    padding: 4,
    borderRadius: 999,
    backgroundColor: colors.background,
    ...depth.card,
  },
  center: { textAlign: 'center' },
  fullWidth: { width: '100%' },
  body: {
    padding: isTV ? spacing.xl : spacing.lg,
    gap: spacing.sm,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  photoButton: { marginTop: spacing.sm },
  name: {
    color: colors.text,
    fontSize: isTV ? 36 : 24,
    fontWeight: '900',
    marginTop: spacing.sm,
  },
  muted: { color: colors.textMuted, fontSize: isTV ? 20 : 14 },
  label: {
    color: colors.textMuted,
    fontSize: isTV ? 20 : 13,
    fontWeight: '700',
    marginTop: spacing.md,
  },
  nameRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  pageButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center', marginTop: spacing.sm },
  grow: { flex: 1 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 22,
    padding: spacing.md,
    marginTop: spacing.md,
    ...depth.card,
  },
  cardTitle: {
    color: colors.text,
    fontSize: isTV ? 26 : 17,
    fontWeight: '700',
  },
  chevron: { color: colors.textMuted, fontSize: 28, marginLeft: spacing.sm },
  focused: { borderWidth: 2, borderColor: colors.focus },
  track: { width: isTV ? 72 : 52, height: (isTV ? 32 : 24) + 6, borderRadius: 999, backgroundColor: colors.surfaceRaised, padding: 3, justifyContent: 'center', marginLeft: spacing.sm },
  trackOn: { backgroundColor: colors.accent },
  knob: { width: isTV ? 32 : 24, height: isTV ? 32 : 24, borderRadius: 999, backgroundColor: '#FFFFFF' },
  knobOn: { alignSelf: 'flex-end' },
  free: {
    color: colors.textMuted,
    fontSize: isTV ? 20 : 14,
    marginTop: spacing.lg,
  },
  signOut: { alignSelf: 'flex-start', marginTop: spacing.sm },
  deleteBox: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    padding: spacing.md,
    gap: spacing.sm,
    marginTop: spacing.md,
  },
}));
