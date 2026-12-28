import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Linking, Text, View } from 'react-native';

import { FocusButton } from '@/components/FocusButton';
import { FocusRow } from '@/components/FocusRow';
import { QrCode } from '@/components/QrCode';
import { realTV } from '@/lib/layout';
import { NETWORKS, type Network, type Socials } from '@/lib/socials';
import { colors, spacing, themed } from '@/lib/theme';

/**
 * Someone's social accounts on their profile page. Tap one to open it there.
 * A TV has no browser, so it shows a QR code to open it on a phone.
 */
export function SocialLinks({ socials, name }: { socials: Socials; /** "your" or "Alex's", for screen readers and the TV. */ name: string }) {
  const [shown, setShown] = useState<Network | undefined>();
  const list = NETWORKS.filter((n) => socials[n.id]);
  if (!list.length) return null;
  const shownUser = shown && socials[shown.id];
  return (
    <View style={styles.wrap}>
      <FocusRow style={styles.row}>
        {list.map((n) => (
          <FocusButton
            key={n.id}
            label={socials[n.id]!}
            size="small"
            accessibilityLabel={`Open ${name} ${n.name}, ${socials[n.id]}`}
            icon={<Ionicons name={n.icon} size={realTV ? 24 : 16} color={colors.text} />}
            onPress={() => (realTV ? setShown((s) => (s?.id === n.id ? undefined : n)) : void Linking.openURL(n.link(socials[n.id]!)).catch(() => undefined))}
          />
        ))}
      </FocusRow>
      {shown && shownUser ? (
        <View style={styles.qr}>
          <QrCode value={shown.link(shownUser)} size={220} label={`QR code for ${name} ${shown.name}`} />
          <Text style={styles.help}>
            Scan with your phone to open {name} {shown.name}.
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = themed(() => ({
  // As wide as the page, so the TV remote lands here moving down from the Back button at the left.
  wrap: { alignSelf: 'stretch', marginTop: spacing.md, gap: spacing.md, alignItems: 'center' },
  row: { alignSelf: 'stretch', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  qr: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  help: { color: colors.textMuted, fontSize: 20 },
}));
