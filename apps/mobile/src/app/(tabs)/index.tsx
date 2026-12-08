import { router } from 'expo-router';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusButton } from '@/components/FocusButton';
import { TabHeader } from '@/components/TabHeader';
import { colors, spacing } from '@/lib/theme';

const isTV = Platform.isTV;

/** Friends: the feed, Reels and private groups. Built in the next step. */
export default function Friends() {
  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <TabHeader title="Friends" />
      <View style={styles.body}>
        <Text style={styles.title}>Your friends' feed lands here next</Text>
        <Text style={styles.text}>
          Posts about what friends are watching, Reels and private groups are on their way. For now, build your Watch rows.
        </Text>
        <FocusButton label="Go to Watch" variant="primary" onPress={() => router.navigate('/watch')} style={styles.button} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: isTV ? spacing.xl : spacing.lg },
  title: { color: colors.text, fontSize: isTV ? 36 : 22, fontWeight: '800' },
  text: { color: colors.textMuted, fontSize: isTV ? 22 : 15, marginTop: spacing.sm, lineHeight: isTV ? 32 : 21 },
  button: { marginTop: spacing.lg, alignSelf: 'flex-start' },
});
