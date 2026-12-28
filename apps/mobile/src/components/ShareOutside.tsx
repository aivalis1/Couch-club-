import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ComponentProps } from 'react';
import { Linking, Platform, Text, View } from 'react-native';

import { FocusButton } from '@/components/FocusButton';
import { QrCode } from '@/components/QrCode';
import { realTV } from '@/lib/layout';
import { emailLink, outsideText, shareItem, shareOut, smsLink, socialShareLink, type Outside, type SocialShare } from '@/lib/shareOut';
import { colors, spacing, themed } from '@/lib/theme';
import { FocusRow } from '@/components/FocusRow';

type IconName = ComponentProps<typeof Ionicons>['name'];

const SOCIAL: { to: SocialShare; name: string; icon: IconName }[] = [
  { to: 'whatsapp', name: 'WhatsApp', icon: 'logo-whatsapp' },
  { to: 'facebook', name: 'Facebook', icon: 'logo-facebook' },
  { to: 'x', name: 'X', icon: 'logo-x' },
  { to: 'threads', name: 'Threads', icon: 'logo-threads' },
];

/**
 * Share a show, a game or a team with anyone, on Couch Club or not. Each social
 * button opens a new post there with the link in it, for the person to finish.
 * Instagram has no such page, so on phones it goes through the share sheet;
 * a computer copies the link instead. A TV shows a QR code, so a phone can
 * scan it and pass it on.
 */
export function ShareOutside({ item, note }: { item: Outside; note?: string }) {
  const [copied, setCopied] = useState(false);

  if (realTV) {
    return (
      <View style={styles.tv}>
        <QrCode value={item.url} size={220} label={`QR code for ${item.name}`} />
        <Text style={styles.help}>Scan with your phone to share {item.name} on social media, by text or by email.</Text>
      </View>
    );
  }

  const open = (url: string) => Linking.openURL(url).catch(() => undefined);
  const onWeb = Platform.OS === 'web';
  const icon = (name: IconName) => <Ionicons name={name} size={16} color={colors.text} />;
  const more = async () => {
    const result = await (onWeb ? shareOut(outsideText(item, note)) : shareItem(item, note)).catch(() => 'failed' as const);
    setCopied(result === 'copied');
  };
  return (
    <View style={styles.wrap}>
      <FocusRow style={styles.row}>
        {SOCIAL.map((s) => (
          <FocusButton key={s.to} label={s.name} size="small" accessibilityLabel={`Share on ${s.name}`} icon={icon(s.icon)} onPress={() => open(socialShareLink(s.to, item, note))} style={styles.button} />
        ))}
        <FocusButton label="Text" size="small" icon={icon('chatbubble-outline')} onPress={() => open(smsLink(item, note))} style={styles.button} />
        <FocusButton label="Email" size="small" icon={icon('mail-outline')} onPress={() => open(emailLink(item, note))} style={styles.button} />
        <FocusButton
          label={copied ? 'Copied ✓' : onWeb ? 'Copy link' : 'Instagram and more'}
          size="small"
          icon={icon(onWeb ? 'link-outline' : 'logo-instagram')}
          onPress={more}
          style={styles.button}
        />
      </FocusRow>
      <Text style={styles.help}>
        {copied ? 'Paste it anywhere, like Instagram or TikTok.' : 'Opens a new post with the link in it. Nothing is shared until you post it there.'}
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
