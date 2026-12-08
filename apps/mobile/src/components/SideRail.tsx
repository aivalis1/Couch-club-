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
      <LogoMark size={44} style={styles.logo} />
      {routes.map((route) => {
        const focused = state.routes[state.index]?.key === route.key;
        const label = descriptors[route.key].options.title ?? route.name;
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
            style={(state) => [styles.tab, (state as { hovered?: boolean }).hovered && styles.tabHover, focused && styles.tabOn]}
          >
            <Ionicons name={focused ? on : off} size={30} color={focused ? colors.accent : tint} />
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
    width: 132,
    paddingVertical: spacing.xl,
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.tabBar,
    borderRightWidth: 1,
    borderRightColor: colors.glassBorder,
  },
  logo: { marginBottom: spacing.lg },
  tab: { width: 104, paddingVertical: 14, borderRadius: 22, alignItems: 'center', gap: 6 },
  tabHover: { backgroundColor: colors.glass },
  tabOn: { backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder },
  label: { fontSize: 17, fontWeight: '600' },
  labelOn: { fontWeight: '800' },
  spacer: { flex: 1 },
  brand: {
    color: colors.accent,
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 4,
    transform: [{ rotate: '-90deg' }],
    width: 220,
    textAlign: 'center',
    marginBottom: 100,
  },
}));
