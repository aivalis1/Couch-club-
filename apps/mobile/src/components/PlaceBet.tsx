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
import { NO_BETTING, RESPONSIBLE_GAMING, canBet, sportsbookById, useBetLink, useSportsbook } from '@/lib/sportsbooks';
import { colors, spacing, themed } from '@/lib/theme';

const isTV = bigScreen;

/**
 * Place a bet, on a game that hasn't finished: opens this game in your linked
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
  const link = useBetLink(game, book);
  if (!session || !canBet(game) || picked.isLoading || picked.data === NO_BETTING) return null;

  if (!book) {
    return (
      <FocusButton
        label="Place a bet: link your betting app"
        size="small"
        variant="ghost"
        icon={<Ionicons name="cash-outline" size={isTV ? 20 : 16} color={colors.textMuted} />}
        onPress={() => router.push('/sportsbook')}
      />
    );
  }

  const url = link.data ?? book.url;
  const icon = <Ionicons name="cash-outline" size={isTV ? 22 : 18} color={colors.text} />;
  return (
    <View style={styles.box}>
      <FocusButton
        label={realTV ? (qr ? 'Hide code' : `Place a bet on ${book.name}`) : `Place a bet on ${book.name}`}
        icon={icon}
        onPress={() => (realTV ? setQr((on) => !on) : void openFirst([url]))}
      />
      {realTV && qr ? (
        <View style={styles.qr}>
          <QrCode value={url} size={200} />
          <Text style={styles.help}>{link.data ? `Scan with your phone to open this game on ${book.name}.` : `Scan with your phone to open ${book.name}.`}</Text>
        </View>
      ) : null}
      <Text style={styles.fine}>{RESPONSIBLE_GAMING}</Text>
    </View>
  );
}

const styles = themed(() => ({
  box: { gap: spacing.xs, marginTop: spacing.sm },
  qr: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  help: { color: colors.textMuted, fontSize: isTV ? 20 : 14, flexShrink: 1 },
  fine: { color: colors.textMuted, fontSize: isTV ? 16 : 12, lineHeight: isTV ? 22 : 16 },
}));
