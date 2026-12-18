import type { ReactNode } from "react";
import {
  Platform,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { FocusGuide } from '@/components/FocusGuide';

/**
 * A row of things the remote can move between. On a TV, moving up or down
 * into the row always lands on something in it (the one used last, if any),
 * even when nothing sits exactly above or below. Elsewhere it is a plain View.
 */
export function FocusRow({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  if (!Platform.isTV) return <View style={style}>{children}</View>;
  return (
    <FocusGuide autoFocus style={style}>
      {children}
    </FocusGuide>
  );
}
