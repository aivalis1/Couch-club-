import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { mark, previousSteps } from '@/lib/probe';

import { CrashGuard } from './CrashGuard';

/**
 * Test-build start screen. Shows how far the last launch got, and has one
 * button per part of the app, so a part that closes the app can be found.
 * Each test saves "started" before drawing and "OK" three seconds later.
 */

function Note({ text }: { text: string }) {
  return <Text style={styles.big}>{text}</Text>;
}

function stackTest(header: boolean, sync: boolean): () => ReactNode {
  return () => {
    const screens = require('react-native-screens') as typeof import('react-native-screens');
    if (sync) {
      screens.featureFlags.experiment.synchronousScreenUpdatesEnabled = true;
      screens.featureFlags.experiment.synchronousHeaderConfigUpdatesEnabled = true;
      screens.featureFlags.experiment.synchronousHeaderSubviewUpdatesEnabled = true;
    }
    const { ScreenStack, ScreenStackItem } = screens;
    return (
      <ScreenStack style={{ flex: 1 }}>
        <ScreenStackItem
          screenId="probe"
          activityState={2}
          headerConfig={header ? { title: 'Test header', hidden: false } : { hidden: true }}
          style={StyleSheet.absoluteFill}>
          <View style={styles.center}>
            <Note text="Screen stack drawn" />
          </View>
        </ScreenStackItem>
      </ScreenStack>
    );
  };
}

const TESTS: { id: string; label: string; draw: () => ReactNode }[] = [
  {
    id: 'A',
    label: 'A: safe area',
    draw: () => (
      <SafeAreaProvider>
        <SafeAreaView style={styles.center}>
          <Note text="Safe area drawn" />
        </SafeAreaView>
      </SafeAreaProvider>
    ),
  },
  { id: 'B', label: 'B: screens', draw: stackTest(false, false) },
  { id: 'C', label: 'C: screens + header', draw: stackTest(true, false) },
  { id: 'D', label: 'D: screens, router settings', draw: stackTest(false, true) },
  {
    id: 'E',
    label: 'E: pictures',
    draw: () => (
      <View style={styles.center}>
        <LinearGradient colors={['#FF6B5E', '#111418']} style={{ width: 400, height: 120, borderRadius: 16 }} />
        <Image source="https://image.tmdb.org/t/p/w342/xUWUODKPIilQoFUzjHM6wKJkP3Y.jpg" style={{ width: 200, height: 300 }} />
        <Note text="Pictures drawn" />
      </View>
    ),
  },
];

export function ProbeScreen() {
  const [last, setLast] = useState<string[] | null>(null);
  const [status, setStatus] = useState('');
  const [test, setTest] = useState<string | null>(null);
  const [go, setGo] = useState(false);

  useEffect(() => {
    previousSteps().then(setLast);
  }, []);

  useEffect(() => {
    if (!test) return;
    const t = setTimeout(() => {
      void mark(`Test ${test}: OK`);
      setTest(null);
      setStatus(`Test ${test} worked`);
    }, 3000);
    return () => clearTimeout(t);
  }, [test]);

  const run = async (id: string) => {
    await mark(`Test ${id}: started`);
    setTest(id);
  };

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
  const current = TESTS.find((t) => t.id === test);
  if (current) return <View style={{ flex: 1, backgroundColor: '#111418' }}>{current.draw()}</View>;

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.body}>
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
      <View style={styles.row}>
        {TESTS.map((t) => (
          <Pressable key={t.id} onPress={() => run(t.id)} style={({ focused }) => [styles.button, focused && styles.focused]}>
            <Text style={styles.label}>{t.label}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable onPress={open} style={({ focused }) => [styles.button, focused && styles.focused]}>
        <Text style={styles.label}>Open the app</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#111418' },
  body: { alignItems: 'center', justifyContent: 'center', gap: 28, padding: 60 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 24, backgroundColor: '#111418' },
  title: { color: '#F3F0EA', fontSize: 44, fontWeight: '800' },
  big: { color: '#F3F0EA', fontSize: 44, fontWeight: '800' },
  box: { backgroundColor: '#1D2128', padding: 28, borderRadius: 16, gap: 6, minWidth: 900 },
  step: { color: '#FFD27A', fontSize: 28 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 20, justifyContent: 'center' },
  button: { backgroundColor: '#2A2E35', paddingHorizontal: 36, paddingVertical: 18, borderRadius: 16 },
  focused: { backgroundColor: '#FF6B5E', transform: [{ scale: 1.08 }] },
  label: { color: '#F3F0EA', fontSize: 28, fontWeight: '700' },
});
