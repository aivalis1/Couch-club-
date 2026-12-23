import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { ScrollView } from '@/components/TvScroll';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Chip } from '@/components/Chip';
import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useAuth } from '@/lib/auth';
import { bigScreen } from '@/lib/layout';
import { NO_BETTING, RESPONSIBLE_GAMING, SPORTSBOOKS, sportsbookById, useSetSportsbook, useSportsbook } from '@/lib/sportsbooks';
import { colors, spacing, themed } from '@/lib/theme';
import { FocusRow } from '@/components/FocusRow';

const isTV = bigScreen;

/**
 * My betting app: pick the sportsbook you use, and games get "Place a bet",
 * which opens it. Nothing to log in to, and only you can see which you picked.
 */
export default function SportsbookScreen() {
  const { session } = useAuth();
  const picked = useSportsbook();
  const set = useSetSportsbook();
  const current = picked.data ?? null;
  const book = sportsbookById(current);

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="My betting app" subtitle={book ? book.name : current === NO_BETTING ? 'Betting hidden' : 'None linked'} />
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.help}>
          Pick the sportsbook you use. Games that haven’t finished get a Place a bet button that opens it. There’s nothing to log in to here: you bet in the
          sportsbook’s own app, and only you can see which one you picked.
        </Text>
        <FocusRow style={styles.chips}>
          {SPORTSBOOKS.map((b) => (
            <Chip key={b.id} label={b.name} on={current === b.id} onPress={() => set.mutate(current === b.id ? null : b.id)} />
          ))}
        </FocusRow>
        <Chip label="Don’t show betting" on={current === NO_BETTING} onPress={() => set.mutate(current === NO_BETTING ? null : NO_BETTING)} />
        {!session ? <Notice text="Sign in to link a betting app." tone="error" /> : null}
        {set.isError ? <Notice text={errorText(set.error)} tone="error" /> : null}
        <Text style={styles.fine}>{RESPONSIBLE_GAMING}</Text>
        <FocusButton label="Done" variant="primary" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.done} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: isTV ? spacing.xl : spacing.lg, gap: spacing.md, maxWidth: 900 },
  help: { color: colors.textMuted, fontSize: isTV ? 22 : 15, lineHeight: isTV ? 30 : 21 },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  fine: { color: colors.textMuted, fontSize: isTV ? 16 : 12, lineHeight: isTV ? 22 : 16 },
  done: { alignSelf: 'flex-start' },
}));
