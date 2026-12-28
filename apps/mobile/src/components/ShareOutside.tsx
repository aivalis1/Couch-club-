import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ComponentProps } from 'react';
import { Image, Linking, Platform, Share, Text, View } from 'react-native';

import { FocusButton } from '@/components/FocusButton';
import { FocusRow } from '@/components/FocusRow';
import { QrCode } from '@/components/QrCode';
import { realTV } from '@/lib/layout';
import { cardFile, pictureFile, useMakePicture } from '@/lib/makePicture';
import { emailLink, outsideText, shareItem, shareOut, smsLink, socialShareLink, type Outside, type SocialShare } from '@/lib/shareOut';
import { colors, spacing, themed } from '@/lib/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];
type PictureApp = 'Instagram' | 'TikTok';

const SOCIAL: { to: SocialShare; name: string; icon: IconName }[] = [
  { to: 'whatsapp', name: 'WhatsApp', icon: 'logo-whatsapp' },
  { to: 'facebook', name: 'Facebook', icon: 'logo-facebook' },
  { to: 'x', name: 'X', icon: 'logo-x' },
  { to: 'threads', name: 'Threads', icon: 'logo-threads' },
];

const PICTURE_APPS: { app: PictureApp; icon: IconName; site: string }[] = [
  { app: 'Instagram', icon: 'logo-instagram', site: 'https://www.instagram.com/' },
  { app: 'TikTok', icon: 'logo-tiktok', site: 'https://www.tiktok.com/' },
];

const onWeb = Platform.OS === 'web';

/** What the phone said went wrong, so a report of a problem says which one. */
const why = (err: unknown) => {
  const said = String((err as Error | null)?.message ?? '').trim();
  return said ? ` (${said.slice(0, 160)})` : '';
};

/** The picture as a file, for a browser's share sheet. */
async function asFile(uri: string): Promise<File> {
  return new File([await (await fetch(uri)).blob()], 'couch-club.jpg', { type: 'image/jpeg' });
}

/** Whether this browser's share sheet takes pictures (phones do; most computers don't). */
function sharesFiles(file: File): boolean {
  return typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [file] }) && window.matchMedia('(pointer: coarse)').matches;
}

/**
 * Share a show, a game or a team with anyone, on Couch Club or not. Most social
 * buttons open a new post there with the link in it, for the person to finish.
 * Instagram and TikTok don't take links that way, so those make a picture:
 * phones hand it over through the share sheet, and a computer saves it. A TV
 * shows a QR code, so a phone can scan it and pass it on.
 */
export function ShareOutside({ item, note }: { item: Outside; note?: string }) {
  const [copied, setCopied] = useState(false);
  const [making, setMaking] = useState<PictureApp | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // On the website: the finished picture, and what it was made from.
  const [picture, setPicture] = useState<{ app: PictureApp; uri: string; file: File; of: string } | null>(null);
  const { make, element } = useMakePicture();

  if (realTV) {
    return (
      <View style={styles.tv}>
        <QrCode value={item.url} size={220} label={`QR code for ${item.name}`} />
        <Text style={styles.help}>Scan with your phone to share {item.name} on social media, by text or by email.</Text>
      </View>
    );
  }

  const open = async (url: string, name: string) => {
    setProblem(null);
    try {
      await Linking.openURL(url);
    } catch (err) {
      setProblem(`Couldn't open ${name}.${onWeb ? '' : ' Try More, and pick it there.'}${why(err)}`);
    }
  };
  const icon = (name: IconName) => <Ionicons name={name} size={16} color={colors.text} />;
  const more = async () => {
    setProblem(null);
    try {
      setCopied((await (onWeb ? shareOut(outsideText(item, note)) : shareItem(item, note))) === 'copied');
    } catch (err) {
      setProblem((onWeb ? "Couldn't copy the link." : "Couldn't open the share menu.") + why(err));
    }
  };
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(item.url);
      setCopied(true);
    } catch {
      setProblem("Couldn't copy the link.");
    }
  };

  const of = JSON.stringify([item.picture, note?.trim() ?? '']);
  const viaPicture = async (app: PictureApp) => {
    if (making) return;
    setProblem(null);
    setMaking(app);
    let failed = "Couldn't make the picture. Try again.";
    try {
      if (onWeb) {
        const uri = await make(item.picture, note);
        setPicture({ app, uri, file: await asFile(uri), of });
        return;
      }
      let drawing: unknown;
      const url = await make(item.picture, note)
        .then(pictureFile)
        // The link's own preview picture instead, and failing that the link, so there's always something to share.
        .catch((err) => ((drawing = err), cardFile(item.url)))
        .catch(() => null);
      if (drawing) setProblem(`Couldn't draw the tall picture, so here's ${url ? 'a wide one' : 'the link'}.${why(drawing)}`);
      failed = "Couldn't open the share menu.";
      if (url) await Share.share({ url });
      else await shareItem(item, note);
    } catch (err) {
      setProblem(failed + why(err));
    } finally {
      setMaking(null);
    }
  };
  // Typing a new note makes the picture out of date, so it goes away.
  const ready = picture?.of === of ? picture : null;
  const handOver = async () => {
    if (!ready) return;
    try {
      await navigator.share({ files: [ready.file] });
    } catch (err) {
      if ((err as Error).name !== 'AbortError') setProblem("Couldn't open the share menu.");
    }
  };
  const save = () => {
    if (!ready) return;
    const a = document.createElement('a');
    a.href = ready.uri;
    a.download = 'couch-club.jpg';
    a.click();
  };

  return (
    <View style={styles.wrap}>
      <FocusRow style={styles.row}>
        {/* An Android phone's share sheet only takes words from the app, so there it's More. */}
        {Platform.OS === 'android'
          ? null
          : PICTURE_APPS.map((p) => (
              <FocusButton key={p.app} label={p.app} size="small" accessibilityLabel={`Share on ${p.app}`} busy={making === p.app} icon={icon(p.icon)} onPress={() => viaPicture(p.app)} style={styles.button} />
            ))}
        {SOCIAL.map((s) => (
          <FocusButton key={s.to} label={s.name} size="small" accessibilityLabel={`Share on ${s.name}`} icon={icon(s.icon)} onPress={() => open(socialShareLink(s.to, item, note), s.name)} style={styles.button} />
        ))}
        <FocusButton label="Text" size="small" icon={icon('chatbubble-outline')} onPress={() => open(smsLink(item, note), 'Messages')} style={styles.button} />
        <FocusButton label="Email" size="small" icon={icon('mail-outline')} onPress={() => open(emailLink(item, note), 'your email')} style={styles.button} />
        <FocusButton label={copied ? 'Copied ✓' : onWeb ? 'Copy link' : 'More'} size="small" icon={icon(onWeb ? 'link-outline' : 'share-outline')} onPress={more} style={styles.button} />
      </FocusRow>
      {problem ? <Text style={styles.problem}>{problem}</Text> : null}
      {ready ? (
        <View style={styles.ready}>
          <Image source={{ uri: ready.uri }} style={styles.picture} accessibilityLabel={`The picture of ${item.name} to share`} />
          <View style={styles.steps}>
            {sharesFiles(ready.file) ? (
              <>
                <Text style={styles.help}>Your picture is ready. Pick {ready.app} in the menu that opens. Copy the link first if you want to add it to your post.</Text>
                <FocusButton label={`Share to ${ready.app}`} size="small" variant="primary" onPress={handOver} style={styles.left} />
              </>
            ) : (
              <>
                <Text style={styles.help}>Save the picture, then add it to a new post on {ready.app}.</Text>
                <FocusButton label="Save picture" size="small" variant="primary" onPress={save} style={styles.left} />
                <FocusButton label={`Open ${ready.app}`} size="small" onPress={() => open(PICTURE_APPS.find((p) => p.app === ready.app)!.site, ready.app)} style={styles.left} />
              </>
            )}
            <FocusButton label={copied ? 'Link copied ✓' : 'Copy the link'} size="small" onPress={copyLink} style={styles.left} />
          </View>
        </View>
      ) : (
        <Text style={styles.help}>
          {copied
            ? 'Paste it anywhere.'
            : onWeb
              ? 'Instagram and TikTok get a picture to post. The others open with the link in them. Nothing is shared until you post it there.'
              : 'Instagram and TikTok get a picture: pick the app in the menu that opens. The others open with the link in them. Nothing is shared until you post it there.'}
        </Text>
      )}
      {element}
    </View>
  );
}

const styles = themed(() => ({
  wrap: { gap: spacing.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  button: { flexGrow: 1 },
  help: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  problem: { color: colors.danger, fontSize: 13 },
  ready: { flexDirection: 'row', gap: spacing.md, backgroundColor: colors.surface, borderRadius: 20, padding: spacing.md, marginTop: spacing.sm },
  picture: { width: 126, height: 224, borderRadius: 12 },
  steps: { flex: 1, gap: spacing.sm, justifyContent: 'center' },
  left: { alignSelf: 'flex-start' },
  tv: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
}));
