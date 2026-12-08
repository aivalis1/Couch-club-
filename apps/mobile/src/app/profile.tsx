import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { useAuth } from '@/lib/auth';
import { signOut } from '@/lib/authActions';
import { useProfile, useProfileActions } from '@/lib/profileApi';
import { colors, spacing, themed } from '@/lib/theme';
import { SERVICES } from '@/lib/watch';

const isTV = Platform.isTV;

/** Profile: photo and name for the feed, your services, and sign out. */
export default function ProfileScreen() {
  const { session, configured } = useAuth();
  const profile = useProfile();
  const actions = useProfileActions();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (profile.data) setName(profile.data.displayName);
  }, [profile.data?.displayName]); // eslint-disable-line react-hooks/exhaustive-deps

  const me = profile.data;
  const services = (me?.myServices ?? []).map((id) => SERVICES.find((s) => s.id === id)?.name).filter(Boolean);
  const report = { onError: (err: unknown) => setError(errorText(err)) };

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="Profile" />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.photoRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change profile photo"
            disabled={!configured || isTV}
            onPress={() => {
              setError(null);
              actions.pickPhoto.mutate(undefined, { ...report, onSuccess: (changed) => changed && setNotice('Photo updated.') });
            }}
          >
            <Avatar name={me?.displayName ?? 'You'} url={me?.avatarUrl} size={isTV ? 140 : 96} />
          </Pressable>
          <View style={styles.photoText}>
            <Text style={styles.name}>{me?.displayName ?? ' '}</Text>
            <Text style={styles.muted}>{session?.user.email ?? ''}</Text>
            {!isTV ? (
              <FocusButton
                label={me?.avatarUrl ? 'Change photo' : 'Add a photo'}
                size="small"
                busy={actions.pickPhoto.isPending}
                disabled={!configured}
                onPress={() => actions.pickPhoto.mutate(undefined, { ...report, onSuccess: (changed) => changed && setNotice('Photo updated.') })}
                style={styles.photoButton}
              />
            ) : null}
          </View>
        </View>
        <Text style={styles.muted}>Your photo and name show on your posts in the Friends feed.</Text>

        <Text style={styles.label}>Name</Text>
        <View style={styles.nameRow}>
          <TextField value={name} onChangeText={setName} maxLength={50} style={styles.grow} placeholder="Your name" />
          <FocusButton
            label="Save"
            busy={actions.setName.isPending}
            disabled={!configured || !name.trim() || name.trim() === me?.displayName}
            onPress={() => actions.setName.mutate(name, { ...report, onSuccess: () => setNotice('Name saved.') })}
          />
        </View>

        <Pressable accessibilityRole="button" onPress={() => router.push('/services')} style={styles.card}>
          <View style={styles.grow}>
            <Text style={styles.cardTitle}>My services</Text>
            <Text style={styles.muted} numberOfLines={2}>
              {services.length ? services.join(', ') : 'Tell us what you pay for, so Watch puts those first'}
            </Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>

        {!isTV ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/link-tv')} style={styles.card}>
            <View style={styles.grow}>
              <Text style={styles.cardTitle}>Link a TV</Text>
              <Text style={styles.muted}>Sign in on Apple TV or Google TV with the code on screen</Text>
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
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: isTV ? spacing.xl : spacing.lg, gap: spacing.sm, maxWidth: 720 },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  photoText: { flex: 1 },
  photoButton: { alignSelf: 'flex-start', marginTop: spacing.sm },
  name: { color: colors.text, fontSize: isTV ? 36 : 22, fontWeight: '800' },
  muted: { color: colors.textMuted, fontSize: isTV ? 20 : 14 },
  label: { color: colors.textMuted, fontSize: isTV ? 20 : 13, fontWeight: '700', marginTop: spacing.md },
  nameRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  grow: { flex: 1 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  cardTitle: { color: colors.text, fontSize: isTV ? 26 : 17, fontWeight: '700' },
  chevron: { color: colors.textMuted, fontSize: 28, marginLeft: spacing.sm },
  free: { color: colors.textMuted, fontSize: isTV ? 20 : 14, marginTop: spacing.lg },
  signOut: { alignSelf: 'flex-start', marginTop: spacing.sm },
}));
