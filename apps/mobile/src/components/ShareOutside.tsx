import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Linking, Platform, Text, View } from 'react-native';

import { FocusButton } from '@/components/FocusButton';
import { QrCode } from '@/components/QrCode';
import { realTV } from '@/lib/layout';
import { emailLink, recommendText, shareOut, smsLink, titleLink } from '@/lib/shareOut';
import { colors, spacing, themed } from '@/lib/theme';
import { FocusRow } from '@/components/FocusRow';

type Shareable = { kind: string; externalId: string; name: string; year?: number };

/**
 * Recommend a title to anyone, on Couch Club or not: Text and Email open a
 * message with the title and its link filled in, and More opens the share
 * sheet (or copies the link on a computer). The link opens the title on the
 * website, where iPhones are offered the app. A TV shows a QR code instead,
 * so a phone can scan it and pass it on.
 */
export function ShareOutside({ title, note }: { title: Shareable; note?: string }) {
  const [copied, setCopied] = useState(false);

  if (realTV) {
    return (
      <View style={styles.tv}>
        <QrCode value={titleLink(title)} size={220} />
        <Text style={styles.help}>Scan with your phone to text or email {title.name} to a friend.</Text>
      </View>
    );
  }

  const open = (url: string) => Linking.openURL(url).catch(() => undefined);
  const onWeb = Platform.OS === 'web';
  return (
    <View style={styles.wrap}>
      <FocusRow style={styles.row}>
        <FocusButton label="Text" size="small" icon={<Ionicons name="chatbubble-outline" size={16} color={colors.text} />} onPress={() => open(smsLink(title, note))} style={styles.button} />
        <FocusButton label="Email" size="small" icon={<Ionicons name="mail-outline" size={16} color={colors.text} />} onPress={() => open(emailLink(title, note))} style={styles.button} />
        <FocusButton
          label={copied ? 'Copied ✓' : onWeb ? 'Copy link' : 'More'}
          size="small"
          icon={<Ionicons name={onWeb ? 'link-outline' : 'share-outline'} size={16} color={colors.text} />}
          onPress={async () => setCopied((await shareOut(recommendText(title, note))) === 'copied')}
          style={styles.button}
        />
      </FocusRow>
      <Text style={styles.help}>
        {copied ? 'Paste it anywhere.' : 'They get a link to it on Couch Club that works with or without the app.'}
      </Text>
    </View>
  );
}

const styles = themed(() => ({
  wrap: { gap: spacing.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  button: { flexGrow: 1 },
  help: { color: colors.textMuted, fontSize: 13 },
  tv: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
}));
