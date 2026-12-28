import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import { Platform, type ColorValue } from 'react-native';
import { enableScreens } from 'react-native-screens';

import { FloatingTabBar } from '@/components/FloatingTabBar';
import { TopNav } from '@/components/TopNav';
import { GradientBackground } from '@/components/GradientBackground';
import { useTvCasts } from '@/lib/tvApi';
import { useUnreadGroups } from '@/lib/friendsApi';
import { useUnreadMessages } from '@/lib/messagesApi';
import { useProfile } from '@/lib/profileApi';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { colors } from '@/lib/theme';
import { useAuth } from '@/lib/auth';
import { firstAskSocials, shouldAskSocials } from '@/lib/askSocials';
import { bigScreen, realTV, siteLayout } from '@/lib/layout';
import { markOnce } from '@/lib/probe';

type IconName = ComponentProps<typeof Ionicons>['name'];

const icon = (name: IconName) =>
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} color={color as string} size={size} />;
  };

const isTV = bigScreen;
let askedForName = false;

// Tab scenes are see-through over the page gradient. In a browser, screens
// support is what hides the tabs you are not on; without it they show through.
if (Platform.OS === 'web') enableScreens(true);

/**
 * The phone's four tabs, opening on Friends, in a floating bar over the page
 * gradient. On a TV the same screens sit in
 * a rail on the left, Home (Watch) first, and shows sent from the phone open
 * by themselves.
 */
export default function TabsLayout() {
  markOnce('5 tabs');
  useTvCasts();
  const unread = useUnreadGroups();
  const unreadMessages = useUnreadMessages();
  // Anyone without a name yet is asked for one, once per visit.
  const profile = useProfile();
  useEffect(() => {
    if (profile.data && !profile.data.hasName && !askedForName) {
      askedForName = true;
      router.push('/welcome');
    }
  }, [profile.data]);
  // Then, once, whether they want to link their social media. Not on a TV,
  // where typing usernames with a remote is slow.
  const { session } = useAuth();
  const user = session?.user;
  useEffect(() => {
    if (realTV || !user || !profile.data || profile.data.id !== user.id) return;
    if (!shouldAskSocials({ hasName: profile.data.hasName, socials: profile.data.socials, lastSignInAt: user.last_sign_in_at })) return;
    void firstAskSocials(user.id).then((first) => {
      if (first) router.push('/link-social');
    });
  }, [profile.data, user]);
  return (
    <GradientBackground>
      <Tabs
        // Native screens close the app on the Apple TV; plain Views there.
        // (The Samsung TV is the website, where they're fine.)
        detachInactiveScreens={!Platform.isTV || Platform.OS === 'web'}
        // The website and the TV share the slim bar across the top; the phone
        // keeps its floating bar at the bottom.
        tabBar={siteLayout ? (props) => <TopNav {...props} /> : (props) => <FloatingTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          tabBarPosition: siteLayout ? 'top' : 'bottom',
          tabBarActiveTintColor: colors.accent,
          tabBarInactiveTintColor: colors.textMuted,
          sceneStyle: { backgroundColor: 'transparent' },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Friends', tabBarIcon: icon('people'), tabBarBadge: unread.total + unreadMessages || undefined }} />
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
