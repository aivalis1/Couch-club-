import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { FocusButton } from '@/components/FocusButton';
import { canRemind, leadLabel, leadsLeft, useGameReminders, useSetGameReminder } from '@/lib/gameReminders';
import { bigScreen } from '@/lib/layout';
import { pushSupported } from '@/lib/push';
import type { Fixture } from '@/lib/sportsApi';
import { useAuth } from '@/lib/auth';
import { colors, spacing, themed } from '@/lib/theme';
import { FocusRow } from '@/components/FocusRow';

const isTV = bigScreen;

/**
 * Remind me, on a game that hasn't started: 15 minutes before (the default), an
 * hour before, or at kick-off. The reminder is a notification on the person's
 * iPhone, or an email if they don't have the app there, so it works the same
 * whether they set it on the phone, the website or the TV.
 */
export function RemindMe({ game }: { game: Fixture }) {
  const { session } = useAuth();
  const reminders = useGameReminders();
  const setReminder = useSetGameReminder();
  const [choosing, setChoosingState] = useState(false);
  // After a press here the buttons swap. On a TV the new ones take the remote,
  // or it would be dropped and jump to the top of the page.
  const [acted, setActed] = useState(false);
  const setChoosing = (on: boolean) => {
    setActed(true);
    setChoosingState(on);
  };
  if (!session || !canRemind(game)) return null;

  const current = reminders.data?.[game.externalId];
  const leads = leadsLeft(game.startsAt);
  const bell = (name: 'notifications' | 'notifications-outline', color: string) => <Ionicons name={name} size={isTV ? 22 : 18} color={color} />;
  const pick = (minutes: (typeof leads)[number]['minutes'] | null) => {
    setChoosing(false);
    setReminder.mutate({ game, minutes });
  };
  const where = pushSupported
    ? 'You’ll get a notification on this iPhone.'
    : 'It goes to your iPhone as a notification, or to your email if you don’t have the app there.';

  if (current !== undefined && !choosing) {
    return (
      <View style={styles.box}>
        <View style={styles.row}>
          {bell('notifications', colors.accent)}
          <Text style={styles.set}>Reminder set: {leadLabel(current).toLowerCase()}</Text>
        </View>
        <FocusRow style={styles.buttons}>
          {leads.length > 1 ? <FocusButton label="Change" size="small" preferFocus={acted} onPress={() => setChoosing(true)} /> : null}
          <FocusButton label="Cancel reminder" size="small" variant="ghost" preferFocus={acted && leads.length <= 1} onPress={() => pick(null)} />
        </FocusRow>
      </View>
    );
  }

  if (!choosing) {
    return (
      <View style={styles.box}>
        <FocusButton
          label="Remind me"
          variant="primary"
          preferFocus={acted}
          icon={bell('notifications-outline', colors.onAccent)}
          busy={setReminder.isPending}
          onPress={() => (leads.length > 1 ? setChoosing(true) : pick(leads[0]?.minutes ?? 0))}
        />
        {setReminder.isError ? <Text style={styles.error}>Couldn’t save the reminder. Try again.</Text> : null}
      </View>
    );
  }

  return (
    <View style={styles.box}>
      <Text style={styles.label}>REMIND ME</Text>
      <FocusRow style={styles.buttons}>
        {leads.map((l, i) => (
          <FocusButton
            key={l.minutes}
            label={l.label}
            variant={(current ?? leads[0].minutes) === l.minutes ? 'primary' : 'secondary'}
            preferFocus={i === 0}
            onPress={() => pick(l.minutes)}
          />
        ))}
      </FocusRow>
      <Text style={styles.help}>{where}</Text>
      <FocusButton label="Not now" size="small" variant="ghost" onPress={() => setChoosing(false)} />
    </View>
  );
}

const styles = themed(() => ({
  box: { gap: spacing.sm, marginTop: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  set: { color: colors.text, fontWeight: '800', fontSize: isTV ? 20 : 15 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  help: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  error: { color: '#FF5A5A', fontSize: 14 },
}));
