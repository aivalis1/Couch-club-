import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { FocusButton } from '@/components/FocusButton';
import { QrCode } from '@/components/QrCode';
import { useAuth } from '@/lib/auth';
import { bigScreen, realTV } from '@/lib/layout';
import { openFirst } from '@/lib/openWatch';
import type { Fixture } from '@/lib/sportsApi';
import { NO_BETTING, RESPONSIBLE_GAMING, canBet, formatOdds, sportsbookById, useBetLink, useSportsbook, type GameOdds } from '@/lib/sportsbooks';
import { colors, spacing, themed } from '@/lib/theme';

const isTV = bigScreen;

/**
 * The odds, and Place a bet, on a game that hasn't finished. Place a bet opens this game in your linked
 * betting app (or the app's front page when it doesn't list the game).
 * With no app linked it offers to link one; "Don't show betting" hides it all.
 * The TV has no betting apps, so there it shows a QR code to bet on your phone.
 */
export function PlaceBet({ game }: { game: Fixture }) {
  const { session } = useAuth();
  const picked = useSportsbook();
  const [qr, setQr] = useState(false);
  const book = sportsbookById(picked.data);
  // The game's own page in the sportsbook when it lists it, else its home page.
  const link = useBetLink(game, book, !!session && !picked.isLoading && picked.data !== NO_BETTING);
  if (!session || !canBet(game) || picked.isLoading || picked.data === NO_BETTING) return null;
  const odds = link.data?.odds ? <Odds odds={link.data.odds} game={game} /> : null;

  if (!book) {
    return (
      <View style={styles.box}>
        {odds}
        <FocusButton
        label="Place a bet: link your betting app"
        size="small"
        variant="ghost"
        icon={<Ionicons name="cash-outline" size={isTV ? 20 : 16} color={colors.textMuted} />}
        onPress={() => router.push('/sportsbook')}
        />
      </View>
    );
  }

  const url = link.data?.url ?? book.url;
  const icon = <Ionicons name="cash-outline" size={isTV ? 22 : 18} color={colors.text} />;
  return (
    <View style={styles.box}>
      {odds}
      <FocusButton
        label={realTV ? (qr ? 'Hide code' : `Place a bet on ${book.name}`) : `Place a bet on ${book.name}`}
        icon={icon}
        onPress={() => (realTV ? setQr((on) => !on) : void openFirst([url]))}
      />
      {realTV && qr ? (
        <View style={styles.qr}>
          <QrCode value={url} size={200} />
          <Text style={styles.help}>{link.data?.url ? `Scan with your phone to open this game on ${book.name}.` : `Scan with your phone to open ${book.name}.`}</Text>
        </View>
      ) : null}
      <Text style={styles.fine}>{RESPONSIBLE_GAMING}</Text>
    </View>
  );
}

/** The match-winner odds: each team (and the draw, in soccer), with who has them. */
function Odds({ odds, game }: { odds: GameOdds; game: Fixture }) {
  const cell = (label: string, price: number) => (
    <View key={label} style={styles.cell}>
      <Text style={styles.team} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[styles.price, price < 0 && styles.fav]}>{formatOdds(price)}</Text>
    </View>
  );
  return (
    <View style={styles.odds} accessibilityLabel={`Odds from ${odds.book}`}>
      <Text style={styles.label}>ODDS TO WIN · {odds.book.toUpperCase()}</Text>
      {/* Plain text, not a focus row: the remote has nothing to land on here, and a focus row would stop it moving down. */}
      <View style={styles.cells}>
        {cell(game.homeTeamName, odds.home)}
        {odds.draw !== undefined ? cell('Draw', odds.draw) : null}
        {cell(game.awayTeamName, odds.away)}
      </View>
    </View>
  );
}

const styles = themed(() => ({
  odds: { gap: spacing.xs, marginBottom: spacing.xs },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  cells: { flexDirection: 'row', gap: spacing.sm },
  cell: { flex: 1, backgroundColor: colors.surface, borderRadius: 10, paddingVertical: spacing.sm, paddingHorizontal: spacing.sm, alignItems: 'center', gap: 2 },
  team: { color: colors.textMuted, fontSize: isTV ? 18 : 13 },
  price: { color: colors.text, fontSize: isTV ? 28 : 20, fontWeight: '800' },
  fav: { color: colors.accent },
  box: { gap: spacing.xs, marginTop: spacing.sm },
  qr: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  help: { color: colors.textMuted, fontSize: isTV ? 20 : 14, flexShrink: 1 },
  fine: { color: colors.textMuted, fontSize: isTV ? 16 : 12, lineHeight: isTV ? 22 : 16 },
}));
