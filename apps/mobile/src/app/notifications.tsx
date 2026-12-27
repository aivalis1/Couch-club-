import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { ScrollView } from '@/components/TvScroll';
import { Pressable } from '@/components/TvPressable';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Notice, errorText } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useAuth } from '@/lib/auth';
import { DEFAULT_NOTIFICATIONS, type NotificationSetting, useNotificationSettings, useSetNotification } from '@/lib/notificationsApi';
import { colors, depth, spacing, themed } from '@/lib/theme';
import { bigScreen } from '@/lib/layout';
import { pushSupported } from '@/lib/push';

const isTV = bigScreen;

type Row = { setting: NotificationSetting; title: string; help: string };

const PUSH_ROWS: Row[] = [
  {
    setting: 'pushMessages',
    title: 'Messages',
    help: 'A banner when a friend or a group messages you, and the number of unread messages on the Couch Club icon.',
  },
  { setting: 'pushFriendRequests', title: 'Friend requests', help: 'A banner when someone asks to be your friend.' },
  { setting: 'pushComments', title: 'Comments', help: 'A banner when someone comments on your post.' },
];

const ROWS: Row[] = [
  {
    setting: 'emailMessages',
    title: 'Messages',
    help: "Friends' messages and group chats, only if still unread after 30 minutes, and just one email per chat until you open it. Nothing while you're chatting.",
  },
  { setting: 'emailFriendRequests', title: 'Friend requests', help: 'When someone asks to be your friend.' },
  { setting: 'emailGroups', title: 'Groups', help: 'When a friend adds you to a group.' },
  { setting: 'emailComments', title: 'Comments', help: 'When someone comments on your post. Comments that come in together share one email.' },
];

/** Notifications: which phone notifications and emails Couch Club sends you. Each switch saves straight away. */
export default function Notifications() {
  const { configured } = useAuth();
  const settings = useNotificationSettings();
  const set = useSetNotification();
  const [error, setError] = useState<string | null>(null);
  const current = settings.data ?? DEFAULT_NOTIFICATIONS;

  const row = ({ setting, title, help }: Row) => {
    const on = current[setting];
    return (
      <Pressable
        key={setting}
        accessibilityRole="switch"
        accessibilityState={{ checked: on, disabled: !configured }}
        accessibilityLabel={title}
        disabled={!configured}
        onPress={() => {
          setError(null);
          set.mutate({ setting, on: !on }, { onError: (err) => setError(errorText(err)) });
        }}
        style={({ focused }) => [styles.row, focused && styles.focused]}
      >
        <View style={styles.grow}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.help}>{help}</Text>
        </View>
        {/* A plain switch, drawn by hand so it also works with a TV remote. */}
        <View style={[styles.track, on && styles.trackOn]}>
          <View style={[styles.knob, on && styles.knobOn]} />
        </View>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="Notifications" />
      <ScrollView contentContainerStyle={styles.body}>
        {settings.isLoading ? <ActivityIndicator color={colors.accent} /> : null}
        {settings.error ? <Notice text={errorText(settings.error)} tone="error" /> : null}
        {pushSupported ? (
          <>
            <Text style={styles.heading}>Notify me on this iPhone about</Text>
            {PUSH_ROWS.map(row)}
            <Text style={styles.help}>If nothing shows up, allow notifications for Couch Club in the iPhone's Settings app.</Text>
          </>
        ) : null}
        <Text style={styles.heading}>Email me about</Text>
        {ROWS.map(row)}
        {error ? <Notice text={error} tone="error" /> : null}
        <Text style={styles.help}>Emails go to the address you signed in with. Every email also has a link back here.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const TRACK_W = isTV ? 72 : 52;
const KNOB = isTV ? 32 : 24;

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: isTV ? spacing.xl : spacing.lg, gap: spacing.md, maxWidth: 640, width: '100%', alignSelf: 'center' },
  heading: { color: colors.textMuted, fontSize: isTV ? 20 : 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: 22,
    padding: spacing.md,
    borderWidth: 2,
    borderColor: 'transparent',
    ...depth.card,
  },
  focused: { borderColor: colors.focus },
  grow: { flex: 1, gap: 4 },
  title: { color: colors.text, fontSize: isTV ? 26 : 17, fontWeight: '700' },
  help: { color: colors.textMuted, fontSize: isTV ? 20 : 14, lineHeight: isTV ? 28 : 20 },
  track: { width: TRACK_W, height: KNOB + 6, borderRadius: KNOB, backgroundColor: colors.surfaceRaised, padding: 3, justifyContent: 'center' },
  trackOn: { backgroundColor: colors.accent },
  knob: { width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: '#FFFFFF' },
  knobOn: { alignSelf: 'flex-end' },
}));
