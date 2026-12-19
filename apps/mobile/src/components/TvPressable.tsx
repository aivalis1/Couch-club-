import { forwardRef, useState } from 'react';
import { Platform, Pressable as RNPressable, type PressableProps, type PressableStateCallbackType } from 'react-native';

import { colors } from '@/lib/theme';
import { useTVFocusMemory } from '@/lib/tvFocus';

/**
 * React Native's Pressable, plus a clear highlight on a TV when the remote is
 * on it: a thick white outline, a glow and a lift. Elsewhere it is
 * exactly the plain Pressable.
 */
export const Pressable = forwardRef<any, PressableProps>(function Pressable({ style, onFocus, onBlur, ...rest }, ref) {
  const [focused, setFocused] = useState(false);
  const memory = useTVFocusMemory();
  if (!Platform.isTV) return <RNPressable ref={ref} style={style} onFocus={onFocus} onBlur={onBlur} {...rest} />;
  return (
    <RNPressable
      ref={(node) => {
        memory.setRef(node);
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      }}
      // When the remote lands here, the page scrolls to bring it to the middle of the screen.
      {...({ scrollSnapAlign: 'center' } as object)}
      {...rest}
      onFocus={(e) => {
        setFocused(true);
        memory.noteFocus();
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
      style={(state: PressableStateCallbackType) => [
        typeof style === 'function' ? style(state) : style,
        focused && { outlineColor: colors.focus, outlineWidth: 6, outlineOffset: 4, outlineStyle: 'solid' as const, shadowColor: colors.focus, shadowOpacity: 1, shadowRadius: 22, shadowOffset: { width: 0, height: 0 }, transform: [{ scale: 1.06 }] },
      ]}
    />
  );
});
