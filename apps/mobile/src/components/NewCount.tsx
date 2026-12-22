import { Text } from 'react-native';

import { bigScreen } from '@/lib/layout';
import { colors, themed } from '@/lib/theme';

/** "4 new" next to a row's name: how many titles joined the row since the last visit. */
export function NewCount({ count }: { count: number }) {
  if (!count) return null;
  return (
    <Text style={styles.count} numberOfLines={1}>
      {count} new
    </Text>
  );
}

const styles = themed(() => ({
  count: {
    flexShrink: 0,
    color: colors.teal,
    backgroundColor: colors.scheme === 'dark' ? 'rgba(63,214,178,0.16)' : 'rgba(15,140,112,0.13)',
    fontSize: bigScreen ? 18 : 11,
    fontWeight: '700',
    paddingHorizontal: bigScreen ? 12 : 8,
    paddingVertical: bigScreen ? 4 : 3,
    borderRadius: bigScreen ? 15 : 10,
    overflow: 'hidden',
  },
}));
