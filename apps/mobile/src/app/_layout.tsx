import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, View, useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { appleTV, bigScreen } from '@/lib/layout';
import { watchAppFocus } from '@/lib/appFocus';
import { AuthProvider, authRedirect, useAuth } from '@/lib/auth';
import { rememberReturnTo, takeReturnTo } from '@/lib/returnTo';
import { colors, setScheme, themed } from '@/lib/theme';
import { markOnce } from '@/lib/probe';
import { usePushNotifications } from '@/lib/push';
import { TvStack } from '@/components/TvStack';
import { TvScale } from '@/components/TvScale';

// The native screen stack closes the app on the Apple TV, so the Apple TV uses
// a plain one with the same screens. The Fire TV and Google TV keep the native
// stack: there a screen underneath is taken off the page, so the remote can't
// wander onto it. In the plain stack it is only see-through, and Android's
// remote still moves onto its buttons.
const AppStack = (appleTV ? TvStack : Stack) as typeof Stack;

// Closes the Google sign-in popup when the app runs on the web.
if (!Platform.isTV) (require('expo-web-browser') as typeof import('expo-web-browser')).maybeCompleteAuthSession();

// Reload data when the app comes back to the front.
watchAppFocus();

/** Sends signed-out people to sign-in, and signed-in people away from it. */
function AuthGate() {
  markOnce('4 root layout: sign-in check');
  const auth = useAuth();
  const segments = useSegments();
  const onSignIn = segments[0] === 'sign-in';
  const next = authRedirect(auth, onSignIn);
  // Message notifications and the unread number on the iPhone's app icon.
  usePushNotifications(auth.session?.user.id);

  useEffect(() => {
    if (next === 'sign-in') {
      rememberReturnTo();
      router.replace('/sign-in');
    }
    if (next === 'home') {
      const back = takeReturnTo();
      router.replace((back ?? (bigScreen ? '/watch' : '/')) as never);
    }
  }, [next]);

  if (auth.loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.accent} size="large" />
      </View>
    );
  }

  return (
    <AppStack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <AppStack.Screen name="(tabs)" />
      <AppStack.Screen name="title" options={{ presentation: 'modal' }} />
      <AppStack.Screen name="row" options={{ presentation: 'modal' }} />
      <AppStack.Screen name="organize" options={{ presentation: 'modal' }} />
      <AppStack.Screen name="sports-row" options={{ presentation: 'modal' }} />
      <AppStack.Screen name="share" options={{ presentation: 'modal' }} />
      <AppStack.Screen name="share-sports" options={{ presentation: 'modal' }} />
      <AppStack.Screen name="add-to-row" options={{ presentation: 'modal' }} />
      <AppStack.Screen name="game" options={{ presentation: 'modal' }} />
      <AppStack.Screen name="welcome" options={{ presentation: 'modal' }} />
      <AppStack.Screen name="report" options={{ presentation: 'modal' }} />
      <AppStack.Screen name="send" options={{ presentation: 'modal' }} />
      <AppStack.Screen name="reels" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
    </AppStack>
  );
}

export default function RootLayout() {
  markOnce('4 root layout');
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
          <TvScale>
            <AuthGate key={colors.scheme} />
          </TvScale>
        </SafeAreaProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

const styles = themed(() => ({
  loading: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
}));
