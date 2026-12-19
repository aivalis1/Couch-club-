import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { UnreadBadge } from '@/components/UnreadBadge';
import { LogoMark } from '@/components/Logo';
import { FocusRow } from '@/components/FocusRow';
import { useProfile } from '@/lib/profileApi';
import { colors, spacing, themed, tvFocusInk, tvFocusLook } from '@/lib/theme';
import { pageColumn, realTV } from '@/lib/layout';

/** The TV is seen from the couch, so the bar is bigger there. */
const k = realTV ? 1.15 : 1;

/** The menu's order and names; Search sits on the right as an icon. */
const LINKS: [route: string, label: string][] = [
  ['watch', 'Home'],
  ['index', 'Friends'],
  ['saved', 'Saved'],
];

type Hoverable = { hovered?: boolean; focused?: boolean };

/** Pointed at: the mouse on the website, the remote's focus on a TV. */
const lit = (state: unknown) => !!((state as Hoverable).hovered || (state as Hoverable).focused);

/** On a TV the remote's item turns solid white with dark writing; on the website a soft pill. */
const tvLit = (state: unknown) => realTV && !!(state as Hoverable).focused;
const focusStyle = (state: unknown) => (tvLit(state) ? tvFocusLook.fill : (state as Hoverable).focused && styles.focused);

/**
 * The website's navigation on a computer: one slim bar across the top, like
 * a streaming site. Logo, then the pages, then search and your photo.
 */
export function TopNav({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const profile = useProfile();
  const current = state.routes[state.index]?.name;
  const badgeFor = (name: string) => {
    const route = state.routes.find((r) => r.name === name);
    return route ? Number(descriptors[route.key]?.options.tabBarBadge) || 0 : 0;
  };
  const go = (name: string) => {
    const route = state.routes.find((r) => r.name === name);
    if (!route) return;
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (current !== name && !event.defaultPrevented) navigateToTab(route.key);
  };

  return (
    <View style={styles.bar}>
      <FocusRow style={styles.inner}>
        <Pressable accessibilityRole="link" accessibilityLabel="Couch Club home" onPress={() => go('watch')} style={(state) => [styles.brand, focusStyle(state)]}>
          {(state) => (
            <>
              <LogoMark size={30 * k} />
              <Text style={[styles.brandText, tvLit(state) && tvFocusLook.ink]}>
                COUCH <Text style={styles.brandAccent}>CLUB</Text>
              </Text>
            </>
          )}
        </Pressable>

        <View style={styles.links}>
          {LINKS.map(([name, label]) => {
            const on = current === name;
            return (
              <Pressable
                key={name}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={label}
                onPress={() => go(name)}
                style={(state) => [styles.link, focusStyle(state)]}
              >
                {(state) => (
                  <>
                    <View style={styles.linkRow}>
                      <Text style={[styles.linkText, (on || lit(state)) && styles.linkOn, tvLit(state) && tvFocusLook.ink]}>{label}</Text>
                      <UnreadBadge count={badgeFor(name)} />
                    </View>
                    <View style={[styles.underline, !on && styles.hidden]} />
                  </>
                )}
              </Pressable>
            );
          })}
        </View>

        <View style={styles.right}>
          <Pressable accessibilityRole="tab" accessibilityLabel="Search" accessibilityState={{ selected: current === 'search' }} onPress={() => go('search')} style={(state) => [styles.iconButton, focusStyle(state)]}>
            {(state) => (
              <Ionicons
                name="search-outline"
                size={21 * k}
                color={tvLit(state) ? tvFocusInk() : current === 'search' ? colors.accent : lit(state) ? colors.text : colors.textMuted}
              />
            )}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Your profile" onPress={() => router.push('/profile')} style={(state) => [styles.avatarButton, focusStyle(state)]}>
            <Avatar name={profile.data?.displayName ?? 'You'} url={profile.data?.avatarUrl} size={32 * k} />
          </Pressable>
        </View>
      </FocusRow>
    </View>
  );
}

const styles = themed(() => ({
  // The bar's colour runs edge to edge; its contents line up with the page column.
  bar: {
    height: 76 * k,
    justifyContent: 'center',
    backgroundColor: colors.tabBar,
    borderBottomWidth: 1,
    borderBottomColor: colors.glassBorder,
  },
  inner: { ...pageColumn, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.xl, gap: spacing.xl },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, marginRight: spacing.md, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 12 },
  brandText: { color: colors.text, fontSize: 19 * k, fontWeight: '900', letterSpacing: 0.6 },
  brandAccent: { color: colors.accent },
  links: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  link: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, alignItems: 'center' },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  linkText: { color: colors.textMuted, fontSize: 17 * k, fontWeight: '500' },
  linkOn: { color: colors.text, fontWeight: '700' },
  underline: { marginTop: 6, width: 22 * k, height: 2 * k, borderRadius: 1, backgroundColor: colors.accent },
  hidden: { opacity: 0 },
  right: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  iconButton: { padding: 6, borderRadius: 999 },
  avatarButton: { padding: 4, borderRadius: 999 },
  // The remote's highlight on a TV: a soft pill behind what it points at.
  focused: { backgroundColor: colors.glassBorder, transform: [{ scale: 1.08 }] },
}));
