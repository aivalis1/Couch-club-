import type { ReactNode } from "react";
import {
  Platform,
  View,
  type AccessibilityRole,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { FocusGuide } from '@/components/FocusGuide';

/**
 * A row of things the remote can move between. On a TV, moving up or down
 * into the row always lands on something in it (the one used last, if any),
 * even when nothing sits exactly above or below. Elsewhere it is a plain View.
 *
 * It must hold at least one button or tile. On the Apple TV a focus area with
 * nothing to land on still catches the remote, so pressing down onto it does
 * nothing and the page can't be scrolled past it. Pass hasFocusable={false}
 * when what's inside can be only text (it is then a plain View).
 */
export function FocusRow({
  children,
  style,
  accessibilityRole,
  hasFocusable = true,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityRole?: AccessibilityRole;
  hasFocusable?: boolean;
}) {
  if (!Platform.isTV || !hasFocusable) return <View style={style} accessibilityRole={accessibilityRole}>{children}</View>;
  return (
    <FocusGuide autoFocus style={style} accessibilityRole={accessibilityRole}>
      {children}
    </FocusGuide>
  );
}
