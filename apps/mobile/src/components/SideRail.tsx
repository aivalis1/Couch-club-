import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import { Pressable, Text, View } from 'react-native';

import { LogoMark } from '@/components/Logo';
import { colors, spacing, themed } from '@/lib/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

const ICONS: Record<string, [IconName, IconName]> = {
  watch: ['home', 'home-outline'],
  index: ['people', 'people-outline'],
  search: ['search', 'search-outline'],
  saved: ['bookmark', 'bookmark-outline'],
};

/** Home first, as on the TV. */
const ORDER = ['watch', 'index', 'search', 'saved'];

/**
 * The website's navigation: a frosted rail down the left, like the TV's,
 * with the logo on top and the Couch Club name running up the bottom.
 */
export function SideRail({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const routes = [...state.routes].sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name));
  return (
    <View style={styles.rail}>
      <LogoMark size={34} style={styles.logo} />
      {routes.map((route) => {
        const focused = state.routes[state.index]?.key === route.key;
        const label = descriptors[route.key].options.title ?? route.name;
        const [, off] = ICONS[route.name] ?? ['ellipse', 'ellipse-outline'];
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
            style={(state) => [styles.tab, (state as { hovered?: boolean }).hovered && styles.tabHover, focused && styles.tabOn]}
          >
            {focused ? <View style={styles.marker} /> : null}
            <Ionicons name={off} size={22} color={focused ? colors.accent : tint} />
            <Text style={[styles.label, { color: tint }, focused && styles.labelOn]} numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        );
      })}
      <View style={styles.spacer} />
      <Text style={styles.brand}>COUCH CLUB</Text>
    </View>
  );
}

const styles = themed(() => ({
  rail: {
    width: 96,
    paddingVertical: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.tabBar,
    borderRightWidth: 1,
    borderRightColor: colors.glassBorder,
  },
  logo: { marginBottom: spacing.lg },
  tab: { width: 96, paddingVertical: 12, alignItems: 'center', gap: 5 },
  tabHover: { opacity: 0.8 },
  tabOn: {},
  // A slim accent line on the rail's edge marks where you are.
  marker: { position: 'absolute', left: 0, top: 12, bottom: 12, width: 3, borderRadius: 2, backgroundColor: colors.accent },
  label: { fontSize: 13, fontWeight: '500', letterSpacing: 0.2 },
  labelOn: { fontWeight: '700' },
  spacer: { flex: 1 },
  brand: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 5,
    transform: [{ rotate: '-90deg' }],
    width: 220,
    textAlign: 'center',
    marginBottom: 100,
  },
}));
