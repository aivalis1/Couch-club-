import { router } from 'expo-router';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Attribution } from '@/components/Attribution';
import { FocusButton } from '@/components/FocusButton';
import { NavBar } from '@/components/NavBar';
import { Notice, errorText } from '@/components/Notice';
import { PosterRow } from '@/components/PosterRow';
import { UpNextHero } from '@/components/UpNextHero';
import { useAuth } from '@/lib/auth';
import { pickUpNext, toBoardRows } from '@/lib/board';
import { useBoard } from '@/lib/boardApi';
import { colors, spacing } from '@/lib/theme';

const isTV = Platform.isTV;

/** Home board: Up next hero, then one poster row per shelf. */
export default function HomeBoard() {
  const { configured } = useAuth();
  const board = useBoard();
  const rows = toBoardRows(board.data ?? []);
  const upNext = pickUpNext(rows);
  const hasShelves = (board.data ?? []).some((c) => c.shelves.length > 0);

  return (
    <SafeAreaView style={[styles.screen, isTV && styles.tvScreen]} edges={['top']}>
      <NavBar enabled={configured} />
      <ScrollView style={styles.board}>
        {!configured ? (
          <View style={styles.pad}>
            <Notice text="Demo board. Add your Supabase keys to apps/mobile/.env.local to sign in and build your own shelves." />
          </View>
        ) : null}

        {board.isPending ? <ActivityIndicator color={colors.accent} style={styles.spinner} /> : null}
        {board.error ? (
          <View style={styles.pad}>
            <Notice text={errorText(board.error, 'Could not load your board.')} tone="error" />
            <FocusButton label="Try again" onPress={() => board.refetch()} />
          </View>
        ) : null}

        {board.isSuccess && rows.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>{hasShelves ? 'Your shelves are empty' : 'Build your first shelf'}</Text>
            <Text style={styles.emptyText}>
              {hasShelves
                ? 'Search for a show or film and add it to a shelf.'
                : 'Make a category like "Nerdy docs", give it shelves like "WW2 docs", then fill them from search.'}
            </Text>
            <FocusButton
              label={hasShelves ? 'Search titles' : 'Make a shelf'}
              variant="primary"
              preferFocus
              onPress={() => router.push(hasShelves ? '/search' : '/shelves')}
              style={styles.emptyButton}
            />
          </View>
        ) : null}

        {upNext ? <UpNextHero title={upNext} /> : null}
        {rows.map((row) => (
          <PosterRow key={row.key} row={row} />
        ))}
        <Attribution />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  tvScreen: { flexDirection: 'row' },
  board: { flex: 1 },
  pad: { paddingHorizontal: spacing.md },
  spinner: { marginTop: spacing.xl },
  empty: { padding: isTV ? spacing.xl : spacing.lg, alignItems: 'flex-start', maxWidth: 720 },
  emptyTitle: { color: colors.text, fontSize: isTV ? 44 : 26, fontWeight: '800' },
  emptyText: { color: colors.textMuted, fontSize: isTV ? 24 : 16, marginTop: spacing.sm },
  emptyButton: { marginTop: spacing.lg },
});
