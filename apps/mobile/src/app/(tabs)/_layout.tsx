import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import { Platform, type ColorValue } from 'react-native';

import { FloatingTabBar } from '@/components/FloatingTabBar';
import { GradientBackground } from '@/components/GradientBackground';
import { useTvCasts } from '@/lib/tvApi';
import { colors } from '@/lib/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

const icon = (name: IconName) =>
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} color={color as string} size={size} />;
  };

const isTV = Platform.isTV;

/**
 * The phone's four tabs, opening on Friends, in a floating bar over the page
 * gradient. On a TV the same screens sit in
 * a rail on the left, Home (Watch) first, and shows sent from the phone open
 * by themselves.
 */
export default function TabsLayout() {
  useTvCasts();
  return (
    <GradientBackground>
      <Tabs
        tabBar={isTV ? undefined : (props) => <FloatingTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          tabBarPosition: isTV ? 'left' : 'bottom',
          tabBarLabelStyle: isTV ? { fontSize: 22, fontWeight: '700' } : undefined,
          tabBarActiveTintColor: colors.accent,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarStyle: isTV
            ? {
                backgroundColor: colors.surface,
                borderRightColor: colors.border,
                width: 240,
                paddingTop: 40,
              }
            : undefined,
          sceneStyle: { backgroundColor: 'transparent' },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Friends', tabBarIcon: icon('people') }} />
        <Tabs.Screen
          name="watch"
          options={{
            title: isTV ? 'Home' : 'Watch',
            tabBarIcon: icon(isTV ? 'home' : 'play-circle'),
          }}
        />
        <Tabs.Screen name="search" options={{ title: 'Search', tabBarIcon: icon('search') }} />
        <Tabs.Screen name="saved" options={{ title: 'Saved', tabBarIcon: icon('bookmark') }} />
      </Tabs>
    </GradientBackground>
  );
}
