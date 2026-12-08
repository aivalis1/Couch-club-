import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, View, useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, authRedirect, useAuth } from '@/lib/auth';
import { colors, setScheme, themed } from '@/lib/theme';

// Closes the Google sign-in popup when the app runs on the web.
WebBrowser.maybeCompleteAuthSession();

/** Sends signed-out people to sign-in, and signed-in people away from it. */
function AuthGate() {
  const auth = useAuth();
  const segments = useSegments();
  const onSignIn = segments[0] === 'sign-in';
  const next = authRedirect(auth, onSignIn);

  useEffect(() => {
    if (next === 'sign-in') router.replace('/sign-in');
    if (next === 'home') router.replace(Platform.isTV ? '/watch' : '/');
  }, [next]);

  if (auth.loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.accent} size="large" />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="title" options={{ presentation: 'modal' }} />
      <Stack.Screen name="row" options={{ presentation: 'modal' }} />
      <Stack.Screen name="share" options={{ presentation: 'modal' }} />
      <Stack.Screen name="reels" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(() => new QueryClient());
  // The phone's light or dark setting picks the palette; the TV stays dark.
  // Styles are read when screens render, so a change re-mounts the screens.
  const scheme = useColorScheme() === 'light' ? 'light' : 'dark';
  setScheme(scheme);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <SafeAreaProvider>
          <StatusBar style={colors.scheme === 'dark' ? 'light' : 'dark'} />
          {Platform.OS === 'web' ? (
            // On a wide browser window the app stays phone-width, centered.
            <View style={styles.webPage}>
              <View style={styles.webColumn}>
                <AuthGate key={colors.scheme} />
              </View>
            </View>
          ) : (
            <AuthGate key={colors.scheme} />
          )}
        </SafeAreaProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

const styles = themed(() => ({
  webPage: { flex: 1, backgroundColor: colors.background, alignItems: 'center' },
  webColumn: { flex: 1, width: '100%', maxWidth: 560, overflow: 'hidden' },
  loading: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
}));
