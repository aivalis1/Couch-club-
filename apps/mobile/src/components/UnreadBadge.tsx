import { Text } from 'react-native';

import { colors, themed } from '@/lib/theme';

/** A small coral count, for unread messages. Nothing when there are none. */
export function UnreadBadge({ count, style }: { count: number; style?: object }) {
  if (!count) return null;
  return (
    <Text style={[styles.badge, style]} accessibilityLabel={`${count} unread`}>
      {count > 99 ? '99+' : count}
    </Text>
  );
}

const styles = themed(() => ({
  badge: {
    minWidth: 18,
    height: 18,
    lineHeight: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    overflow: 'hidden',
    backgroundColor: colors.accent,
    color: colors.onAccent,
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'center',
  },
}));
