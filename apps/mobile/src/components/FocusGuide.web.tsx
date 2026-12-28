import { forwardRef, type ComponentProps } from 'react';
import { View } from 'react-native';

type Props = ComponentProps<typeof View> & {
  autoFocus?: boolean;
  trapFocusUp?: boolean;
  trapFocusDown?: boolean;
  trapFocusLeft?: boolean;
  trapFocusRight?: boolean;
  destinations?: unknown[];
  dataSet?: Record<string, string>;
};

/**
 * The website's focus guide, for the Samsung TV app: a View that the remote
 * handling in src/lib/samsungTv.ts knows by its data-tv-guide mark, so moving
 * into it lands on whatever was used last inside it. It never takes the remote
 * itself: a page that did would leave nothing highlighted and the arrows dead.
 */
export const FocusGuide = forwardRef<unknown, Props>(function FocusGuide(
  { autoFocus: _autoFocus, trapFocusUp: _u, trapFocusDown: _d, trapFocusLeft: _l, trapFocusRight: _r, destinations: _dest, focusable: _f, dataSet, ...props },
  ref,
) {
  return <View ref={ref as never} {...props} {...({ dataSet: { tvGuide: '', ...dataSet } } as object)} />;
});
