// Apple TV stand-in for react-native-safe-area-context. Its native views close
// the TV app as soon as they're drawn (react-native-safe-area-context 5.11 on
// tvOS 27), and a TV screen has no notch or home bar anyway, so on Apple TV
// metro.config.js points the package here: every inset is 0 and the views are
// plain Views. Same exports as the real package.
import { createContext, forwardRef, useContext, type ComponentType, type ReactNode } from 'react';
import { Dimensions, View, type ViewProps } from 'react-native';

export type EdgeInsets = { top: number; right: number; bottom: number; left: number };
export type Rect = { x: number; y: number; width: number; height: number };
export type Metrics = { insets: EdgeInsets; frame: Rect };

const zero: EdgeInsets = { top: 0, right: 0, bottom: 0, left: 0 };
const frame = (): Rect => {
  const { width, height } = Dimensions.get('window');
  return { x: 0, y: 0, width, height };
};

export const initialWindowMetrics: Metrics = { insets: zero, frame: frame() };
export const initialWindowSafeAreaInsets = zero;

export const SafeAreaInsetsContext = createContext<EdgeInsets | null>(zero);
export const SafeAreaFrameContext = createContext<Rect | null>(initialWindowMetrics.frame);
export const SafeAreaCornerAdaptedInsetsContext = createContext<null>(null);
export const SafeAreaContext = SafeAreaInsetsContext;
export const SafeAreaConsumer = SafeAreaInsetsContext.Consumer;

export function SafeAreaProvider({ children, style, ...others }: ViewProps & { children?: ReactNode; initialMetrics?: unknown; initialSafeAreaInsets?: unknown }) {
  return (
    <SafeAreaInsetsContext.Provider value={zero}>
      <SafeAreaFrameContext.Provider value={frame()}>
        <View style={[{ flex: 1 }, style]} {...others}>
          {children}
        </View>
      </SafeAreaFrameContext.Provider>
    </SafeAreaInsetsContext.Provider>
  );
}

export function SafeAreaListener({ children, style, ...others }: ViewProps & { onChange: unknown }) {
  const { onChange: _ignored, ...rest } = others as ViewProps & { onChange?: unknown };
  return (
    <View style={style} {...rest}>
      {children}
    </View>
  );
}

export const SafeAreaView = // eslint-disable-next-line @typescript-eslint/no-explicit-any
  forwardRef<any, ViewProps & { edges?: unknown; mode?: unknown }>(function SafeAreaView(
  { edges: _edges, mode: _mode, ...props },
  ref,
) {
  return <View ref={ref} {...props} />;
});

export function useSafeAreaInsets(): EdgeInsets {
  return useContext(SafeAreaInsetsContext) ?? zero;
}
export const useSafeArea = useSafeAreaInsets;

export function useSafeAreaFrame(): Rect {
  return useContext(SafeAreaFrameContext) ?? frame();
}

export function withSafeAreaInsets<T extends object>(Wrapped: ComponentType<T & { insets: EdgeInsets }>) {
  return forwardRef<unknown, T>(function WithSafeAreaInsets(props, ref) {
    return <Wrapped {...(props as T)} insets={zero} ref={ref} />;
  });
}
