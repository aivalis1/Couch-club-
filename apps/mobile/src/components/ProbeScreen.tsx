import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CrashGuard } from './CrashGuard';

/**
 * Test-build start screen: plain text first, then the real app on a press.
 * If this text shows, the app itself starts fine on the device.
 */
export function ProbeScreen() {
  const [go, setGo] = useState(false);
  if (go) return <CrashGuard />;
  return (
    <View style={styles.page}>
      <Text style={styles.title}>Couch Club test screen: the app started.</Text>
      <Pressable onPress={() => setGo(true)} style={({ focused }) => [styles.button, focused && styles.focused]}>
        <Text style={styles.label}>Open the app</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#111418', alignItems: 'center', justifyContent: 'center', gap: 40 },
  title: { color: '#F3F0EA', fontSize: 48, fontWeight: '800' },
  button: { backgroundColor: '#2A2E35', paddingHorizontal: 48, paddingVertical: 20, borderRadius: 16 },
  focused: { backgroundColor: '#FF6B5E', transform: [{ scale: 1.08 }] },
  label: { color: '#F3F0EA', fontSize: 32, fontWeight: '700' },
});
