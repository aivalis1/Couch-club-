import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { ScrollView } from '@/components/TvScroll';
import { Pressable } from '@/components/TvPressable';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { FocusButton } from '@/components/FocusButton';
import { FocusRow } from '@/components/FocusRow';
import { Notice, errorText } from '@/components/Notice';
import { PickPoster } from '@/components/PickPoster';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SearchResultRow } from '@/components/SearchResultRow';
import { TextField } from '@/components/TextField';
import { useAuth } from '@/lib/auth';
import { searchResultKey } from '@/lib/catalog';
import { bigScreen, realTV } from '@/lib/layout';
import { BIO_MAX, MAX_FAVORITES, useProfile, useProfileActions } from '@/lib/profileApi';
import { isSearchable, useTitleSearch } from '@/lib/search';
import { colors, spacing, themed } from '@/lib/theme';
import { NETWORKS, readSocials, type SocialId } from '@/lib/socials';
import { fromSearchResult, refKey, type PickTitle } from '@/lib/watch';

const isTV = bigScreen;

/** Edit profile: photo, name, About you, favorite shows, and what friends see. */
export default function EditProfileScreen() {
  const { session, configured } = useAuth();
  const profile = useProfile();
  const actions = useProfileActions();
  const me = profile.data;
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [favorites, setFavorites] = useState<PickTitle[]>([]);
  const [showTeams, setShowTeams] = useState(true);
  const [shareLoves, setShareLoves] = useState(true);
  // As typed: a username, an @username or a pasted link. Read into usernames on Save.
  const [socials, setSocials] = useState<Partial<Record<SocialId, string>>>({});
  const [loaded, setLoaded] = useState(false);
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const search = useTitleSearch(adding ? query : '');

  useEffect(() => {
    if (!me || loaded) return;
    setName(me.hasName ? me.displayName : '');
    setBio(me.bio);
    setFavorites(me.favorites);
    setShowTeams(me.showTeams);
    setShareLoves(me.shareLoves);
    setSocials(me.socials);
    setLoaded(true);
  }, [me, loaded]);

  const full = favorites.length >= MAX_FAVORITES;
  const picked = new Set(favorites.map(refKey));
  const addFavorite = (t: PickTitle) => {
    setFavorites((list) => (list.some((x) => refKey(x) === refKey(t)) || list.length >= MAX_FAVORITES ? list : [...list, t]));
    setQuery('');
    setAdding(false);
  };
  const removeFavorite = (t: PickTitle) => setFavorites((list) => list.filter((x) => refKey(x) !== refKey(t)));

  const save = () => {
    const read = readSocials(socials);
    if (read.wrong.length) {
      setError(`Check your ${read.wrong.map((n) => n.name).join(' and ')} username. Type just the username, or paste the link to your profile.`);
      return;
    }
    setError(null);
    actions.saveDetails.mutate(
      { name, bio, favorites, showTeams, shareLoves, socials: read.socials },
      {
        onError: (err) => setError(errorText(err)),
        onSuccess: () => (router.canGoBack() ? router.back() : session ? router.replace({ pathname: '/person', params: { id: session.user.id } }) : router.replace('/')),
      },
    );
  };

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader
        title="Edit profile"
        right={<FocusButton label="Save" size="small" variant="primary" busy={actions.saveDetails.isPending} disabled={!configured || !loaded || !name.trim()} onPress={save} />}
      />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.grow}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {!loaded ? <ActivityIndicator color={colors.accent} /> : null}

          <View style={styles.photo}>
            <Avatar name={name || me?.displayName || 'You'} url={me?.avatarUrl} size={isTV ? 130 : 96} />
            {!realTV ? (
              <FocusButton
                label={me?.avatarUrl ? 'Change photo' : 'Add a photo'}
                size="small"
                variant="ghost"
                busy={actions.pickPhoto.isPending}
                disabled={!configured}
                onPress={() => actions.pickPhoto.mutate(undefined, { onError: (err) => setError(errorText(err)) })}
              />
            ) : null}
          </View>

          <Text style={styles.label}>Name</Text>
          <TextField value={name} onChangeText={setName} maxLength={50} placeholder="Your name" />

          <Text style={styles.label}>About you</Text>
          <TextField
            value={bio}
            onChangeText={setBio}
            maxLength={BIO_MAX}
            multiline
            placeholder="What do you love to watch? Who do you cheer for?"
            style={styles.bioField}
          />
          <Text style={styles.count}>
            {bio.length} / {BIO_MAX}
          </Text>

          <Text style={styles.label}>Favorite shows · up to {MAX_FAVORITES}</Text>
          <FocusRow>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.posterRow}>
              {favorites.map((t) => (
                <View key={refKey(t)} style={styles.favorite}>
                  <PickPoster title={t} width={isTV ? 140 : 84} onPress={() => removeFavorite(t)} />
                  <Text style={styles.remove}>Remove</Text>
                </View>
              ))}
              {!full ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Add a favorite show" onPress={() => setAdding(true)} style={styles.add}>
                  <Text style={styles.addPlus}>+</Text>
                </Pressable>
              ) : null}
            </ScrollView>
          </FocusRow>

          {adding ? (
            <View style={styles.searchBox}>
              <TextField value={query} onChangeText={setQuery} placeholder="Search shows and films" autoFocus={!isTV} autoCorrect={false} returnKeyType="search" />
              {search.isFetching ? <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.sm }} /> : null}
              {(isSearchable(query) ? (search.data ?? []) : []).slice(0, 8).map((r) => {
                const t = fromSearchResult(r);
                const already = picked.has(refKey(t));
                return <SearchResultRow key={searchResultKey(r)} result={r} action={already ? 'Added' : 'Add'} actionTone={already ? 'muted' : 'accent'} disabled={already} onPress={() => addFavorite(t)} />;
              })}
              <FocusButton label="Cancel" size="small" variant="ghost" onPress={() => { setAdding(false); setQuery(''); }} style={styles.left} />
            </View>
          ) : null}

          <Text style={styles.label}>My social media</Text>
          {realTV ? (
            <Text style={styles.muted}>Add your Instagram, TikTok, X and more from Edit profile on your phone or couchclubtv.com. They show on your page here too.</Text>
          ) : (
            NETWORKS.map((n) => (
              <View key={n.id} style={styles.social}>
                <Ionicons name={n.icon} size={isTV ? 30 : 22} color={colors.text} />
                <TextField
                  value={socials[n.id] ?? ''}
                  onChangeText={(v) => setSocials((all) => ({ ...all, [n.id]: v }))}
                  placeholder={`${n.name} username or link`}
                  accessibilityLabel={`${n.name} username or link`}
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={200}
                  style={styles.grow}
                />
              </View>
            ))
          )}

          <Text style={styles.label}>Friends see on my profile</Text>
          <Toggle title="My teams" detail="The teams you follow on Sports" on={showTeams} onPress={() => setShowTeams((v) => !v)} />
          <Toggle title="What I love" detail="Shows and films you tap Loved it on. Also turns off loves in friends' feeds." on={shareLoves} onPress={() => setShareLoves((v) => !v)} />
          <Text style={styles.muted}>Anyone on Couch Club can see your photo, name, About you, social media and favorite shows. Only friends see your teams, loves and posts (unless a post is public).</Text>

          {error ? <Notice text={error} tone="error" /> : null}
          <FocusButton label="Save" variant="primary" busy={actions.saveDetails.isPending} disabled={!configured || !loaded || !name.trim()} onPress={save} style={styles.saveBottom} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Toggle({ title, detail, on, onPress }: { title: string; detail: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={title} onPress={onPress} style={styles.card}>
      <View style={styles.grow}>
        <Text style={styles.cardTitle}>{title}</Text>
        <Text style={styles.muted}>{detail}</Text>
      </View>
      {/* Drawn by hand so it also works with a TV remote. */}
      <View style={[styles.track, on && styles.trackOn]}>
        <View style={[styles.knob, on && styles.knobOn]} />
      </View>
    </Pressable>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  grow: { flex: 1 },
  body: { padding: isTV ? spacing.xl : spacing.md, gap: spacing.sm, paddingBottom: spacing.xl * 2, maxWidth: 720, width: '100%', alignSelf: 'center' },
  photo: { alignItems: 'center', gap: spacing.sm },
  label: { color: colors.textMuted, fontSize: isTV ? 20 : 13, fontWeight: '700', marginTop: spacing.md, textTransform: 'uppercase', letterSpacing: 0.5 },
  bioField: { minHeight: isTV ? undefined : 88, textAlignVertical: 'top' },
  count: { color: colors.textMuted, fontSize: isTV ? 18 : 12, textAlign: 'right' },
  social: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  posterRow: { gap: 10, paddingVertical: isTV ? spacing.sm : 0, paddingHorizontal: isTV ? spacing.sm : 0, alignItems: 'flex-start' },
  favorite: { alignItems: 'center', gap: 4 },
  remove: { color: colors.textMuted, fontSize: isTV ? 16 : 11 },
  add: {
    width: isTV ? 140 : 84,
    height: (isTV ? 140 : 84) * 1.5,
    borderRadius: 12,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPlus: { color: colors.textMuted, fontSize: isTV ? 48 : 32 },
  searchBox: { gap: spacing.xs ?? 4, marginTop: spacing.sm },
  muted: { color: colors.textMuted, fontSize: isTV ? 18 : 13, lineHeight: isTV ? 26 : 18 },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 18, padding: spacing.md, marginBottom: spacing.sm },
  cardTitle: { color: colors.text, fontSize: isTV ? 24 : 16, fontWeight: '700' },
  track: { width: isTV ? 72 : 52, height: (isTV ? 32 : 24) + 6, borderRadius: 999, backgroundColor: colors.surfaceRaised, padding: 3, justifyContent: 'center', marginLeft: spacing.sm },
  trackOn: { backgroundColor: colors.accent },
  knob: { width: isTV ? 32 : 24, height: isTV ? 32 : 24, borderRadius: 999, backgroundColor: '#FFFFFF' },
  knobOn: { alignSelf: 'flex-end' },
  left: { alignSelf: 'flex-start' },
  saveBottom: { marginTop: spacing.lg, alignSelf: 'flex-start' },
}));
