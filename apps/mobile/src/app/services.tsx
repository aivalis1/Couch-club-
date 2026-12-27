import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from '@/components/TvScroll';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Chip } from '@/components/Chip';
import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useAuth } from '@/lib/auth';
import { useProfile, useProfileActions } from '@/lib/profileApi';
import { colors, spacing, themed } from '@/lib/theme';
import { SERVICES } from '@/lib/watch';
import { bigScreen, realTV } from '@/lib/layout';
import { FocusRow } from '@/components/FocusRow';

const isTV = bigScreen;

/**
 * My services: just ticks, no logins. Couch Club never signs in to your
 * streaming accounts; it uses this list to say "Watch on Netflix" first.
 */
export default function Services() {
  const { configured } = useAuth();
  const profile = useProfile();
  const { setServices } = useProfileActions();
  const [mine, setMine] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (profile.data) setMine(profile.data.myServices);
  }, [profile.data?.myServices.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (id: string) => {
    setSaved(false);
    setMine((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  };

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="My services" subtitle={`${mine.length} picked`} />
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.help}>
          Tick what you pay for. There's nothing to log in to: when you tap Watch, the show opens in that service's own app.
        </Text>
        <FocusRow style={styles.chips}>
          {SERVICES.map((s) => (
            <Chip key={s.id} label={s.name} on={mine.includes(s.id)} onPress={() => toggle(s.id)} />
          ))}
        </FocusRow>
        {error ? <Notice text={error} tone="error" /> : null}
        {saved ? <Notice text="Saved." tone="success" /> : null}
        <FocusButton
          label="Save"
          variant="primary"
          busy={setServices.isPending}
          disabled={!configured}
          onPress={() => {
            setError(null);
            setServices.mutate(mine, { onSuccess: () => setSaved(true), onError: (err) => setError(errorText(err)) });
          }}
          style={styles.save}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: isTV ? spacing.xl : spacing.lg, gap: spacing.md, maxWidth: 900 },
  help: { color: colors.textMuted, fontSize: isTV ? 22 : 15, lineHeight: isTV ? 30 : 21 },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  save: { alignSelf: 'flex-start' },
}));
