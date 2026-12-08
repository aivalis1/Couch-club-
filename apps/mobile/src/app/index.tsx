import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Attribution } from '@/components/Attribution';
import { PosterRow } from '@/components/PosterRow';
import { UpNextHero } from '@/components/UpNextHero';
import { sampleBoard } from '@/data/sampleBoard';
import { pickUpNext, toBoardRows } from '@/lib/board';
import { colors } from '@/lib/theme';

/** Home board: Up next hero, then one poster row per shelf. */
export default function HomeBoard() {
  // Phase 1 swaps the sample board for the user's categories from Supabase.
  const rows = toBoardRows(sampleBoard);
  const upNext = pickUpNext(rows);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView>
        {upNext ? <UpNextHero title={upNext} /> : null}
        {rows.map((row) => (
          <PosterRow key={row.key} row={row} />
        ))}
        <Attribution />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
});
