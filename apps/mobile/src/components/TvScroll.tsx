import { forwardRef, useImperativeHandle, useRef, type ComponentProps, type ReactElement, type Ref } from 'react';
import { FlatList as RNFlatList, Platform, ScrollView as RNScrollView, Text, View, type FlatListProps, type ScrollViewInstance } from 'react-native';

import { Pressable } from '@/components/TvPressable';
import { colors, spacing, themed } from '@/lib/theme';

/**
 * On a TV the remote scrolls a page only by moving between things it can
 * select, so text or pictures below the last button could never be reached.
 * These drop-in ScrollView and FlatList add a "Back to top" button at the very
 * end of every up-and-down list on a TV: moving down onto it brings the bottom
 * of the page into view, and pressing it jumps back up. Elsewhere, and for
 * sideways or chat (inverted) lists, they are exactly React Native's own.
 */
function BackToTop({ onPress }: { onPress: () => void }) {
  return (
    <View style={styles.end}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to top" onPress={onPress} style={styles.button}>
        <Text style={styles.text}>↑ Back to top</Text>
      </Pressable>
    </View>
  );
}

type ScrollProps = ComponentProps<typeof RNScrollView>;

export const ScrollView = forwardRef<ScrollViewInstance, ScrollProps>(function ScrollView({ children, ...props }, ref) {
  const inner = useRef<ScrollViewInstance>(null);
  useImperativeHandle(ref, () => inner.current as ScrollViewInstance);
  if (!Platform.isTV || props.horizontal) return <RNScrollView ref={inner} {...props}>{children}</RNScrollView>;
  return (
    <RNScrollView ref={inner} {...props}>
      {children}
      <BackToTop onPress={() => inner.current?.scrollTo({ y: 0, animated: true })} />
    </RNScrollView>
  );
}) as unknown as typeof RNScrollView;

function TvFlatList<T>(props: FlatListProps<T>, ref: Ref<RNFlatList<T>>) {
  const inner = useRef<RNFlatList<T>>(null);
  useImperativeHandle(ref, () => inner.current as RNFlatList<T>);
  if (!Platform.isTV || props.horizontal || props.inverted) return <RNFlatList ref={inner} {...props} />;
  const Footer = props.ListFooterComponent;
  const footer = Footer ? (typeof Footer === 'function' ? <Footer /> : Footer) : null;
  return (
    <RNFlatList
      ref={inner}
      {...props}
      ListFooterComponent={
        <>
          {footer as ReactElement | null}
          <BackToTop onPress={() => inner.current?.scrollToOffset({ offset: 0, animated: true })} />
        </>
      }
    />
  );
}

export const FlatList = forwardRef(TvFlatList) as unknown as typeof RNFlatList;

const styles = themed(() => ({
  // The extra room underneath keeps the last thing on the page clear of the
  // bottom edge of the TV, where some sets crop the picture.
  end: { alignItems: 'center', paddingTop: spacing.lg, paddingBottom: 90, width: '100%' },
  button: { borderRadius: 999, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: 18, paddingVertical: 8 },
  text: { color: colors.textMuted, fontWeight: '700', fontSize: 14 },
}));
