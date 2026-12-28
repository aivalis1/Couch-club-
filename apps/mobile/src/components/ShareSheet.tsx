import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useState, type ComponentProps } from 'react';
import { ActivityIndicator, Modal, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FocusButton } from '@/components/FocusButton';
import { shareItem, type Outside } from '@/lib/shareOut';
import { pictureFile, linkPictures } from '@/lib/storyPicture';
import { colors, spacing, themed } from '@/lib/theme';

export type SheetApp = 'Instagram' | 'Facebook' | 'TikTok';

const APPS: Record<SheetApp, { icon: ComponentProps<typeof Ionicons>['name']; color?: string; places: { label: string; link?: boolean }[] }> = {
  Instagram: { icon: 'logo-instagram', color: '#E1306C', places: [{ label: 'Stories' }, { label: 'Feed' }] },
  // Facebook's feed shows the link's own preview, which opens Couch Club when tapped.
  Facebook: { icon: 'logo-facebook', color: '#1877F2', places: [{ label: 'Stories' }, { label: 'Feed', link: true }] },
  TikTok: { icon: 'logo-tiktok', places: [{ label: 'Share to TikTok' }] },
};

const reason = (err: unknown) => String((err as Error | null)?.message ?? err).slice(0, 160);

/** On an iPhone: the picture that's about to be shared, and where in the app it should go. */
export function ShareSheet({ app, item, note, onClose }: { app: SheetApp; item: Outside; note?: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const pictures = linkPictures(item.url);
  // The wide one takes over if the tall one can't be had.
  const [shape, setShape] = useState<'tall' | 'wide' | 'none'>('tall');
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { icon, color, places } = APPS[app];

  const go = async (label: string, link?: boolean) => {
    setProblem(null);
    setBusy(label);
    try {
      if (link) await Share.share({ url: item.url });
      else {
        let failed: unknown;
        const file = await pictureFile(pictures.tall)
          .catch(() => pictureFile(pictures.wide))
          .catch((err) => ((failed = err), null));
        // Instagram and TikTok don't take a link, but everything else in the menu does.
        if (failed) setProblem(`Couldn't get the picture, so this is the link. (${reason(failed)})`);
        if (file) await Share.share({ url: file });
        else await shareItem(item, note);
      }
    } catch (err) {
      setProblem(`Couldn't open the share menu. (${reason(err)})`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.behind} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}>
        <View style={styles.handle} />
        <View style={styles.header}>
          <Ionicons name={icon} size={30} color={color ?? colors.text} />
          <Text style={styles.title} accessibilityRole="header">
            Share to {app}
          </Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} style={styles.close}>
            <Ionicons name="close" size={22} color={colors.text} />
          </Pressable>
        </View>
        <View style={styles.frame}>
          {shape === 'none' ? (
            <Text style={styles.name}>{item.name}</Text>
          ) : (
            <Image
              source={{ uri: pictures[shape] }}
              cachePolicy="disk"
              contentFit="cover"
              style={shape === 'tall' ? styles.tall : styles.wide}
              onLoad={() => setLoaded(true)}
              onError={() => setShape(shape === 'tall' ? 'wide' : 'none')}
              accessibilityLabel={`The picture of ${item.name} to share`}
            />
          )}
          {shape !== 'none' && !loaded ? <ActivityIndicator color={colors.accent} style={StyleSheet.absoluteFill} /> : null}
        </View>
        <View style={styles.row}>
          {places.map((p) => (
            <FocusButton key={p.label} label={p.label} variant="primary" busy={busy === p.label} disabled={!!busy} onPress={() => go(p.label, p.link)} style={styles.place} />
          ))}
        </View>
        {problem ? <Text style={styles.problem}>{problem}</Text> : <Text style={styles.help}>Pick {app} in the menu that opens. Nothing is shared until you post it there.</Text>}
      </View>
    </Modal>
  );
}

const styles = themed(() => ({
  behind: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { backgroundColor: colors.background, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: spacing.md, paddingTop: spacing.sm, gap: spacing.md, marginTop: -28 },
  handle: { width: 44, height: 5, borderRadius: 3, backgroundColor: colors.border, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  title: { color: colors.text, fontSize: 24, fontWeight: '800' },
  close: { position: 'absolute', right: 0, width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  frame: { alignSelf: 'center', padding: 10, borderRadius: 30, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, minHeight: 120, justifyContent: 'center' },
  tall: { width: 198, height: 352, borderRadius: 20 },
  wide: { width: 300, height: 158, borderRadius: 20 },
  name: { color: colors.text, fontSize: 20, fontWeight: '800', padding: spacing.md, textAlign: 'center' },
  row: { flexDirection: 'row', gap: spacing.sm },
  place: { flex: 1 },
  help: { color: colors.textMuted, fontSize: 13, textAlign: 'center' },
  problem: { color: colors.danger, fontSize: 13, textAlign: 'center' },
}));
