import { FlashList } from '@shopify/flash-list';
import { Platform, StyleSheet, Text, View } from 'react-native';

import type { BoardRow, BoardTitle } from '@/lib/board';
import { colors, spacing } from '@/lib/theme';
import { Poster } from './Poster';

interface Props {
  row: BoardRow;
  onPressTitle?: (title: BoardTitle) => void;
}

/** One horizontal shelf of posters, labelled "Category · Shelf". */
export function PosterRow({ row, onPressTitle }: Props) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>
        <Text style={styles.category}>{row.categoryName} · </Text>
        {row.shelfName}
      </Text>
      <FlashList
        horizontal
        data={row.items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <Poster title={item} onPress={onPressTitle} />}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.list}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { marginBottom: Platform.isTV ? spacing.xl : spacing.lg },
  label: {
    color: colors.text,
    fontSize: Platform.isTV ? 26 : 17,
    fontWeight: '700',
    marginLeft: spacing.md,
    marginBottom: spacing.sm,
  },
  category: { color: colors.textMuted, fontWeight: '500' },
  list: { paddingHorizontal: spacing.md },
});
