import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '@/components/TvPressable';
import { UnreadBadge } from '@/components/UnreadBadge';

import { colors, depth, spacing, themed } from '@/lib/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

const ICONS: Record<string, [IconName, IconName]> = {
  index: ['people', 'people-outline'],
  watch: ['play-circle', 'play-circle-outline'],
  search: ['search', 'search-outline'],
  saved: ['bookmark', 'bookmark-outline'],
};

/**
 * The phone's tab bar: a floating frosted pill, each tab an icon over its
 * label, with a soft bubble behind the one you're on.
 */
export function FloatingTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom - 8, spacing.sm) }]} pointerEvents="box-none">
      <View style={[styles.pill, depth.card]}>
        {state.routes.map((route, index) => {
          const focused = index === state.index;
          const { options } = descriptors[route.key];
          const label = options.title ?? route.name;
          const [on, off] = ICONS[route.name] ?? ['ellipse', 'ellipse-outline'];
          const tint = focused ? colors.text : colors.textMuted;
          const onPress = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigateToTab(route.key);
          };
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              onPress={onPress}
              style={[styles.tab, focused && styles.tabOn]}
            >
              <View>
                <Ionicons name={focused ? on : off} size={23} color={tint} />
                <UnreadBadge count={Number(options.tabBarBadge) || 0} style={styles.badge} />
              </View>
              <Text style={[styles.label, { color: tint }, focused && styles.labelOn]} numberOfLines={1}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = themed(() => ({
  wrap: { paddingHorizontal: spacing.lg, paddingTop: spacing.xs, backgroundColor: 'transparent' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.tabBar,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    paddingHorizontal: 6,
  },
  tab: { flex: 1, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', gap: 3 },
  tabOn: { backgroundColor: colors.glass },
  label: { fontSize: 12, fontWeight: '600' },
  labelOn: { fontWeight: '800' },
  badge: { position: 'absolute', top: -5, right: -12 },
}));
