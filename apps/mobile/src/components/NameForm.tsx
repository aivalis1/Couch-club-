import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { spacing, themed } from '@/lib/theme';
import { FocusButton } from './FocusButton';
import { TextField } from './TextField';

export const NAME_MAX = 40; // matches the database check on categories and shelves

/** Trims a name and checks it fits the 1–40 character rule. */
export function validName(name: string): string | undefined {
  const trimmed = name.trim();
  return trimmed.length >= 1 && trimmed.length <= NAME_MAX ? trimmed : undefined;
}

interface Props {
  initial?: string;
  placeholder: string;
  submitLabel: string;
  busy?: boolean;
  autoFocus?: boolean;
  onSubmit: (name: string) => void;
  onCancel?: () => void;
}

/** A one-line name field with a save button, for adding and renaming. */
export function NameForm({ initial = '', placeholder, submitLabel, busy, autoFocus, onSubmit, onCancel }: Props) {
  const [name, setName] = useState(initial);
  const valid = validName(name);
  const submit = () => {
    if (!valid || busy) return;
    onSubmit(valid);
    if (!initial) setName('');
  };

  return (
    <View style={styles.row}>
      <TextField
        value={name}
        onChangeText={setName}
        placeholder={placeholder}
        maxLength={NAME_MAX}
        autoFocus={autoFocus && !Platform.isTV}
        returnKeyType="done"
        onSubmitEditing={submit}
        accessibilityLabel={placeholder}
        style={styles.field}
      />
      <FocusButton label={submitLabel} variant="primary" size="small" onPress={submit} disabled={!valid} busy={busy} />
      {onCancel ? <FocusButton label="Cancel" size="small" variant="ghost" onPress={onCancel} /> : null}
    </View>
  );
}

const styles = themed(() => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  field: { flex: 1, minWidth: 0 },
}));
