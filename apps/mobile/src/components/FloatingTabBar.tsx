import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps } from 'react';
import { Pressable, View } from 'react-native';

import { colors, depth, spacing, themed } from '@/lib/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

const ICONS: Record<string, [IconName, IconName]> = {
  index: ['people', 'people-outline'],
  watch: ['play-circle', 'play-circle-outline'],
  search: ['search', 'search-outline'],
  saved: ['bookmark', 'bookmark-outline'],
};

/**
 * The phone's tab bar: a floating rounded pill with the four tabs and a
 * gradient + in the middle that opens the post composer.
 */
export function FloatingTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const tabs = state.routes.map((route, index) => {
    const focused = index === state.index;
    const { options } = descriptors[route.key];
    const [on, off] = ICONS[route.name] ?? ['ellipse', 'ellipse-outline'];
    const onPress = () => {
      const event = emitter.emit({
        type: 'tabPress',
        target: route.key,
        canPreventDefault: true,
      });
      if (!focused && !event.defaultPrevented) navigateToTab(route.key);
    };
    return (
      <Pressable
        key={route.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={options.title ?? route.name}
        onPress={onPress}
        style={styles.tab}
      >
        <Ionicons name={focused ? on : off} size={25} color={focused ? colors.accent : colors.textMuted} />
        {focused ? <View style={styles.dot} /> : null}
      </Pressable>
    );
  });
  const half = Math.ceil(tabs.length / 2);

  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom - 6, spacing.sm) }]} pointerEvents="box-none">
      <View style={[styles.pill, depth.card]}>
        {tabs.slice(0, half)}
        <Pressable accessibilityRole="button" accessibilityLabel="New post" onPress={() => router.push('/share')} style={styles.plusTouch}>
          <LinearGradient colors={colors.brandGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.plus, depth.button]}>
            <Ionicons name="add" size={30} color="#FFFFFF" />
          </LinearGradient>
        </Pressable>
        {tabs.slice(half)}
      </View>
    </View>
  );
}

const styles = themed(() => ({
  wrap: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    backgroundColor: 'transparent',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.surface,
    borderWidth: colors.scheme === 'dark' ? 1 : 0,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
  },
  tab: { flex: 1, height: 64, alignItems: 'center', justifyContent: 'center' },
  dot: {
    position: 'absolute',
    bottom: 9,
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.accent,
  },
  plusTouch: { marginHorizontal: spacing.xs },
  plus: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
