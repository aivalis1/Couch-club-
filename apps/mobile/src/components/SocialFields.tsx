import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { TextField } from '@/components/TextField';
import { bigScreen } from '@/lib/layout';
import { NETWORKS, type SocialId } from '@/lib/socials';
import { colors, spacing, themed } from '@/lib/theme';

/** What's typed in each box: a username, an @username or a pasted link. readSocials() turns it into usernames. */
export type TypedSocials = Partial<Record<SocialId, string>>;

/** One box for each social site, on Edit profile and after signing in. */
export function SocialFields({ value, onChange }: { value: TypedSocials; onChange: (next: TypedSocials) => void }) {
  return (
    <View style={styles.list}>
      {NETWORKS.map((n) => (
        <View key={n.id} style={styles.social}>
          <Ionicons name={n.icon} size={bigScreen ? 30 : 22} color={colors.text} />
          <TextField
            value={value[n.id] ?? ''}
            onChangeText={(v) => onChange({ ...value, [n.id]: v })}
            placeholder={`${n.name} username or link`}
            accessibilityLabel={`${n.name} username or link`}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={200}
            style={styles.grow}
          />
        </View>
      ))}
    </View>
  );
}

const styles = themed(() => ({
  list: { gap: spacing.sm },
  social: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  grow: { flex: 1 },
}));
