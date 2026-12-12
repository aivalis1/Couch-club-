import React, { Component, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

type Listener = (error: Error) => void;
let listener: Listener | null = null;
let pending: Error | null = null;

// On a TV, a fatal error normally closes the app with no message. Catch it and
// show it instead, so it can be photographed and fixed.
const errorUtils = (globalThis as { ErrorUtils?: { setGlobalHandler: (h: (e: unknown, fatal?: boolean) => void) => void; getGlobalHandler: () => (e: unknown, fatal?: boolean) => void } }).ErrorUtils;
if (Platform.isTV && errorUtils) {
  const previous = errorUtils.getGlobalHandler();
  errorUtils.setGlobalHandler((e, fatal) => {
    const error = e instanceof Error ? e : new Error(String(e));
    if (!fatal) return previous(e, fatal);
    if (listener) listener(error);
    else pending = error;
  });
}

function hideSplash() {
  try {
    (require('expo-splash-screen') as typeof import('expo-splash-screen')).hideAsync().catch(() => {});
  } catch {
    // No splash screen module: nothing to hide.
  }
}

let LoadedApp: React.ComponentType | null = null;

/** Loads Expo and the routes the first time the app draws, so their errors are caught. */
function loadApp(): React.ComponentType {
  if (!LoadedApp) {
    require('expo');
    LoadedApp = (require('expo-router/build/qualified-entry') as typeof import('expo-router/build/qualified-entry')).App;
  }
  return LoadedApp;
}

interface State {
  error: Error | null;
}

/** Wraps the whole app. The routes are loaded inside it, so an error while loading them is caught too. */
export class CrashGuard extends Component<object, State> {
  state: State = { error: pending };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidMount() {
    listener = (error) => this.setState({ error });
  }

  componentWillUnmount() {
    listener = null;
  }

  render(): ReactNode {
    const { error } = this.state;
    if (error) {
      hideSplash();
      return (
        <View style={styles.page}>
          <ScrollView contentContainerStyle={styles.body}>
            <Text style={styles.title}>Couch Club hit a problem</Text>
            <Text style={styles.lead}>Please take a photo of this screen and send it over.</Text>
            <Text style={styles.message}>{error.message}</Text>
            <Text style={styles.stack}>{(error.stack ?? '').split('\n').slice(0, 14).join('\n')}</Text>
          </ScrollView>
        </View>
      );
    }
    const App = loadApp();
    return <App />;
  }
}

const big = Platform.isTV;
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#111418' },
  body: { padding: big ? 80 : 24, gap: big ? 20 : 10 },
  title: { color: '#F3F0EA', fontSize: big ? 48 : 24, fontWeight: '800' },
  lead: { color: '#B8B4AC', fontSize: big ? 28 : 16 },
  message: { color: '#FF6B5E', fontSize: big ? 32 : 18, fontWeight: '700' },
  stack: { color: '#B8B4AC', fontSize: big ? 20 : 12, fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }) },
});
