import { forwardRef, useImperativeHandle, useRef, type ComponentProps, type ReactElement, type Ref, type RefObject } from 'react';
import { FlatList as RNFlatList, Platform, ScrollView as RNScrollView, Text, View, type FlatListProps, type ScrollViewInstance } from 'react-native';

import { Pressable } from '@/components/TvPressable';
import { colors, spacing, themed } from '@/lib/theme';
import { FocusGuide } from '@/components/FocusGuide';
import { FocusRow } from '@/components/FocusRow';

/**
 * On a TV the remote scrolls a page only by moving between things it can
 * select, so text or pictures below the last button could never be reached.
 * These drop-in ScrollView and FlatList add a "Back to top" button at the very
 * end of every up-and-down list on a TV: moving down onto it brings the bottom
 * of the page into view, and pressing it jumps back up. Elsewhere, and for
 * sideways lists, they are exactly React Native's own.
 *
 * On a TV these lists also follow the remote: whatever it moves onto (every
 * button and tile marks itself with scrollSnapAlign "center") is scrolled to
 * the middle of the screen, so the next thing down is always in view and
 * nothing ends up hidden at the bottom edge. And they never take buttons that
 * are off screen out of the page (Android's removeClippedSubviews), because
 * the remote can only move to buttons that are there.
 *
 * On a TV each list also sits in a focus guide as wide as the list, so the
 * remote can move down into it from the Back button even when the list's
 * buttons are in a narrower centred column (the TV only looks straight down).
 *
 * React Native for TV puts its own unstyled box around every FlatList. That box
 * shrinks to the room it's given, but a list inside it with flex: 1 or a fixed
 * height comes out with no height at all, and the page looks empty. So on a TV
 * the size of an up-and-down FlatList is left alone, and a box around it fills
 * the space instead.
 */
function BackToTop({ onPress }: { onPress: () => void }) {
  return (
    // As wide as the page, so moving down from a button at either side lands here.
    <FocusRow style={styles.end}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to top" onPress={onPress} style={styles.button}>
        <Text style={styles.text}>↑ Back to top</Text>
      </Pressable>
    </FocusRow>
  );
}

/**
 * On a TV, a sideways row keeps the remote when you press past either end.
 * Otherwise the Apple TV looks anywhere further left or right on the screen,
 * which at the end of a row is the menu at the top, so the remote jumped up
 * there and you lost your place.
 */
function SideTrap({ children }: { children: ReactElement }) {
  return (
    <FocusGuide trapFocusLeft trapFocusRight>
      {children}
    </FocusGuide>
  );
}

type ScrollProps = ComponentProps<typeof RNScrollView>;

export const ScrollView = forwardRef<ScrollViewInstance, ScrollProps>(function ScrollView({ children, ...props }, ref) {
  const inner = useRef<ScrollViewInstance>(null);
  useImperativeHandle(ref, () => inner.current as ScrollViewInstance);
  if (!Platform.isTV) return <RNScrollView ref={inner} {...props}>{children}</RNScrollView>;
  if (props.horizontal) {
    return (
      <SideTrap>
        <RNScrollView ref={inner} {...props}>{children}</RNScrollView>
      </SideTrap>
    );
  }
  return (
    <FocusGuide autoFocus style={styles.guide}>
      <RNScrollView ref={inner} snapToAlignment="item" removeClippedSubviews={false} {...props}>
        {children}
        <BackToTop onPress={() => inner.current?.scrollTo({ y: 0, animated: true })} />
      </RNScrollView>
    </FocusGuide>
  );
}) as unknown as typeof RNScrollView;

/**
 * A chat (an inverted list) on a TV: newest at the bottom, opening there. The
 * list itself isn't turned upside down as on a phone, because the Apple TV
 * works out from the scroll position whether the remote may leave a list, and
 * in an upside-down one that is backwards: it could never get down to the
 * message box or up to the buttons above. All the messages are drawn (a few
 * hundred at most), because a list also holds the remote while it has more to draw.
 */
function TvChat<T>({ listRef, ...props }: FlatListProps<T> & { listRef: RefObject<RNFlatList<T> | null> }) {
  const data = Array.from(props.data ?? []).reverse();
  // Stay on the newest message as messages arrive, unless you've moved up to older ones.
  const atEnd = useRef(true);
  const last = useRef({ y: 0, height: 0 });
  const toEnd = () => {
    // The scroll view's own scrollToEnd: the list's works from sizes it may not have measured yet.
    if (atEnd.current) listRef.current?.getScrollResponder()?.scrollToEnd({ animated: false });
  };
  return (
    <View style={styles.chat}>
      <RNFlatList
        // Starts over once the messages have loaded, so they're all drawn at once.
        key={data.length ? 'messages' : 'empty'}
        removeClippedSubviews={false}
        snapToAlignment="item"
        {...props}
        ref={listRef}
        inverted={false}
        data={data}
        initialNumToRender={Math.max(data.length, 1)}
        windowSize={201}
        style={undefined}
        ListHeaderComponent={props.ListFooterComponent}
        ListFooterComponent={props.ListHeaderComponent}
        onContentSizeChange={toEnd}
        onLayout={toEnd}
        onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
          const { y } = contentOffset;
          if (y + layoutMeasurement.height >= contentSize.height - 80) atEnd.current = true;
          // Only moving up counts as leaving: more messages arriving also leaves the end further away.
          else if (y < last.current.y && contentSize.height === last.current.height) atEnd.current = false;
          last.current = { y, height: contentSize.height };
        }}
      />
    </View>
  );
}

function TvFlatList<T>(props: FlatListProps<T>, ref: Ref<RNFlatList<T>>) {
  const inner = useRef<RNFlatList<T>>(null);
  useImperativeHandle(ref, () => inner.current as RNFlatList<T>);
  if (!Platform.isTV) return <RNFlatList ref={inner} {...props} />;
  if (props.inverted) return <TvChat {...props} listRef={inner} />;
  if (props.horizontal) {
    return (
      <SideTrap>
        <RNFlatList ref={inner} {...props} />
      </SideTrap>
    );
  }
  const Footer = props.ListFooterComponent;
  const footer = Footer ? (typeof Footer === 'function' ? <Footer /> : Footer) : null;
  return (
    <FocusGuide autoFocus style={styles.guide}>
    <RNFlatList
      ref={inner}
      snapToAlignment="item"
      removeClippedSubviews={false}
      {...props}
      ListFooterComponent={
        <>
          {footer as ReactElement | null}
          <BackToTop onPress={() => inner.current?.scrollToOffset({ offset: 0, animated: true })} />
        </>
      }
    />
    </FocusGuide>
  );
}

export const FlatList = forwardRef(TvFlatList) as unknown as typeof RNFlatList;

const styles = themed(() => ({
  guide: { flex: 1, width: '100%' },
  // A short chat sits just above the message box, as on a phone.
  chat: { flex: 1, width: '100%', justifyContent: 'flex-end' },
  // The extra room underneath keeps the last thing on the page clear of the
  // bottom edge of the TV, where some sets crop the picture.
  end: { alignItems: 'center', paddingTop: spacing.lg, paddingBottom: 90, width: '100%' },
  button: { borderRadius: 999, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: 18, paddingVertical: 8 },
  text: { color: colors.textMuted, fontWeight: '700', fontSize: 14 },
}));
