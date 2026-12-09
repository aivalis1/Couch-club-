import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { PersonRow } from '@/components/PersonRow';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { useFriendActions, useFriends, usePeopleSearch, usePeopleSuggestions, type Person } from '@/lib/friendsApi';
import { useBlockedIds } from '@/lib/safetyApi';
import { appLink, shareOut } from '@/lib/shareOut';
import { colors, spacing, themed } from '@/lib/theme';
import { bigScreen, realTV } from '@/lib/layout';

const isTV = bigScreen;

/** Find friends: requests waiting for you, search by name, invite people who aren't on Couch Club yet. */
export default function FindFriends() {
  const [query, setQuery] = useState('');
  const friends = useFriends();
  const search = usePeopleSearch(query);
  const suggestions = usePeopleSuggestions();
  const actions = useFriendActions();
  const blockedIds = useBlockedIds();
  const open = (p: Person) => () => router.push({ pathname: '/person', params: { id: p.id } });
  const [error, setError] = useState<string | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);
  const report = { onError: (err: unknown) => setError(errorText(err)) };

  const f = friends.data;
  const status = (p: Person) =>
    f?.friends.some((x) => x.id === p.id) ? 'friend' : f?.incoming.some((x) => x.id === p.id) ? 'incoming' : f?.sent.some((x) => x.id === p.id) ? 'sent' : 'none';

  const actionFor = (p: Person) => {
    const s = status(p);
    if (s === 'friend') return <Text style={styles.muted}>Friends</Text>;
    if (s === 'sent') return <FocusButton label="Requested" size="small" onPress={() => actions.remove.mutate(p.id, report)} />;
    if (s === 'incoming')
      return <FocusButton label="Accept" size="small" variant="primary" onPress={() => actions.accept.mutate(p.id, report)} />;
    return <FocusButton label="Add" size="small" variant="primary" onPress={() => actions.request.mutate(p.id, report)} />;
  };

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="Find friends" />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <TextField value={query} onChangeText={setQuery} placeholder="Search everyone on Couch Club by name" autoCorrect={false} autoCapitalize="none" returnKeyType="search" />
        {error ? <Notice text={error} tone="error" /> : null}

        {query.trim().length >= 2 ? (
          <>
            <Text style={styles.label}>RESULTS</Text>
            {search.isFetching ? <ActivityIndicator color={colors.accent} /> : null}
            {(search.data ?? []).map((p) => (
              <PersonRow key={p.id} person={p} onPress={open(p)} right={actionFor(p)} />
            ))}
            {search.isSuccess && !search.data.length ? <Text style={styles.muted}>No one by that name yet. Invite them below.</Text> : null}
          </>
        ) : null}

        {f?.incoming.length ? (
          <>
            <Text style={styles.label}>WANT TO BE FRIENDS</Text>
            {f.incoming.map((p) => (
              <PersonRow
                key={p.id}
                person={p}
                onPress={open(p)}
                right={
                  <View style={styles.pair}>
                    <FocusButton label="Accept" size="small" variant="primary" onPress={() => actions.accept.mutate(p.id, report)} />
                    <FocusButton label="No" size="small" variant="ghost" onPress={() => actions.remove.mutate(p.id, report)} />
                  </View>
                }
              />
            ))}
          </>
        ) : null}

        {query.trim().length < 2 && suggestions.data?.some((p) => status(p) === 'none' && !blockedIds.has(p.id)) ? (
          <>
            <Text style={styles.label}>PEOPLE ON COUCH CLUB</Text>
            {suggestions.data
              .filter((p) => status(p) === 'none' && !blockedIds.has(p.id))
              .slice(0, 20)
              .map((p) => (
                <PersonRow key={p.id} person={p} onPress={open(p)} right={actionFor(p)} />
              ))}
          </>
        ) : null}

        <Text style={styles.label}>INVITE</Text>
        <FocusButton
          label={inviteCopied ? 'Invite link copied' : 'Invite friends to Couch Club'}
          onPress={async () => {
            const result = await shareOut(`Join me on Couch Club so we can share what we are watching: ${appLink()}`);
            setInviteCopied(result === 'copied');
          }}
        />

        {f?.sent.length ? (
          <>
            <Text style={styles.label}>REQUESTED</Text>
            {f.sent.map((p) => (
              <PersonRow key={p.id} person={p} onPress={open(p)} right={<FocusButton label="Cancel" size="small" variant="ghost" onPress={() => actions.remove.mutate(p.id, report)} />} />
            ))}
          </>
        ) : null}

        <Text style={styles.label}>YOUR FRIENDS{f ? ` · ${f.friends.length}` : ''}</Text>
        {friends.isLoading ? <ActivityIndicator color={colors.accent} /> : null}
        {f?.friends.map((p) => <PersonRow key={p.id} person={p} onPress={open(p)} right={<Text style={styles.muted}>Friends</Text>} />)}
        {f && !f.friends.length ? <Text style={styles.muted}>No friends yet. Search for them by name above.</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: isTV ? spacing.xl : spacing.md, gap: spacing.sm, paddingBottom: spacing.xl },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 1, marginTop: spacing.md },
  muted: { color: colors.textMuted, fontSize: 14 },
  pair: { flexDirection: 'row', gap: 4 },
}));
