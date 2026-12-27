import Ionicons from '@expo/vector-icons/Ionicons';
import { Text, View } from 'react-native';

import { FocusRow } from '@/components/FocusRow';
import { Pressable } from '@/components/TvPressable';
import { bigScreen } from '@/lib/layout';
import { REACTIONS, groupReactions, myReaction, type MessageReaction, type ReactionKind } from '@/lib/reactions';
import { colors, depth, spacing, themed } from '@/lib/theme';

/** The small smiley next to a message that opens its reaction picker. */
export function ReactButton({ open, onPress }: { open: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={open ? 'Close reactions' : 'React to message'}
      accessibilityState={{ expanded: open }}
      hitSlop={8}
      onPress={onPress}
      style={styles.button}
    >
      <Ionicons name={open ? 'close' : 'happy-outline'} size={bigScreen ? 22 : 18} color={colors.textMuted} />
    </Pressable>
  );
}

/** The six reactions to pick from, and who has reacted so far. */
export function ReactionPicker({ reactions, onReact }: { reactions: MessageReaction[]; onReact: (kind: ReactionKind) => void }) {
  const mine = myReaction(reactions);
  const groups = groupReactions(reactions);
  return (
    <View style={[styles.picker, depth.card]}>
      <FocusRow style={styles.choices}>
        {REACTIONS.map((r) => (
          <Pressable
            key={r.kind}
            accessibilityRole="button"
            accessibilityLabel={r.label}
            accessibilityState={{ selected: mine === r.kind }}
            onPress={() => onReact(r.kind)}
            style={[styles.choice, mine === r.kind && styles.choiceOn]}
          >
            <Text style={styles.choiceEmoji}>{r.emoji}</Text>
          </Pressable>
        ))}
      </FocusRow>
      {groups.map((g) => (
        <Text key={g.kind} style={styles.who}>
          {g.emoji} {g.names.join(', ')}
        </Text>
      ))}
    </View>
  );
}

/** The reactions on a message with their counts. Tapping one adds yours to it, or takes yours off. */
export function ReactionChips({ reactions, mine, onReact }: { reactions: MessageReaction[]; mine: boolean; onReact: (kind: ReactionKind) => void }) {
  const groups = groupReactions(reactions);
  if (!groups.length) return null;
  return (
    <FocusRow style={[styles.chips, mine && styles.chipsMine]}>
      {groups.map((g) => (
        <Pressable
          key={g.kind}
          accessibilityRole="button"
          accessibilityLabel={`${g.label}, ${g.count}: ${g.names.join(', ')}`}
          accessibilityState={{ selected: g.mine }}
          hitSlop={4}
          onPress={() => onReact(g.kind)}
          style={[styles.chip, g.mine && styles.chipOn]}
        >
          <Text style={styles.chipEmoji}>{g.emoji}</Text>
          <Text style={[styles.chipCount, g.mine && styles.chipCountOn]}>{g.count}</Text>
        </Pressable>
      ))}
    </FocusRow>
  );
}

const choice = bigScreen ? 52 : 42;

const styles = themed(() => ({
  button: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  picker: { backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border, borderRadius: 24, padding: 5, gap: 4, marginBottom: 4 },
  choices: { flexDirection: 'row' },
  choice: { width: choice, height: choice, borderRadius: choice / 2, alignItems: 'center', justifyContent: 'center' },
  choiceOn: { backgroundColor: colors.glass, borderWidth: 1.5, borderColor: colors.accent },
  choiceEmoji: { fontSize: bigScreen ? 28 : 24 },
  who: { color: colors.textMuted, fontSize: 13, paddingHorizontal: spacing.sm, paddingBottom: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  chipsMine: { justifyContent: 'flex-end' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 8, paddingVertical: 3 },
  chipOn: { borderColor: colors.accent },
  chipEmoji: { fontSize: 14 },
  chipCount: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
  chipCountOn: { color: colors.accent },
}));
