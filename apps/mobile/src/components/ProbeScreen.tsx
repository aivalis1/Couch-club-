import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { mark, previousSteps } from '@/lib/probe';

import { CrashGuard } from './CrashGuard';

/**
 * Test-build start screen. Shows how far the last launch got, then loads the
 * real app one step at a time on a press, saving each step first.
 */
export function ProbeScreen() {
  const [last, setLast] = useState<string[] | null>(null);
  const [status, setStatus] = useState('');
  const [go, setGo] = useState(false);

  useEffect(() => {
    previousSteps().then(setLast);
  }, []);

  const open = async () => {
    try {
      setStatus('1 loading Expo');
      await mark('1 loading Expo');
      require('expo');
      setStatus('2 loading screens');
      await mark('2 loading screens');
      require('expo-router/build/qualified-entry');
      await mark('3 drawing the app');
      setGo(true);
    } catch (e) {
      setStatus(`Error: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  if (go) return <CrashGuard />;
  return (
    <View style={styles.page}>
      <Text style={styles.title}>Couch Club test screen: the app started.</Text>
      {last && last.length ? (
        <View style={styles.box}>
          <Text style={styles.label}>Last time it got to:</Text>
          {last.map((s, i) => (
            <Text key={i} style={styles.step}>
              {s}
            </Text>
          ))}
        </View>
      ) : null}
      {status ? <Text style={styles.step}>{status}</Text> : null}
      <Pressable onPress={open} style={({ focused }) => [styles.button, focused && styles.focused]}>
        <Text style={styles.label}>Open the app</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#111418', alignItems: 'center', justifyContent: 'center', gap: 32 },
  title: { color: '#F3F0EA', fontSize: 44, fontWeight: '800' },
  box: { backgroundColor: '#1D2128', padding: 32, borderRadius: 16, gap: 8, minWidth: 900 },
  step: { color: '#FFD27A', fontSize: 30 },
  button: { backgroundColor: '#2A2E35', paddingHorizontal: 48, paddingVertical: 20, borderRadius: 16 },
  focused: { backgroundColor: '#FF6B5E', transform: [{ scale: 1.08 }] },
  label: { color: '#F3F0EA', fontSize: 32, fontWeight: '700' },
});
