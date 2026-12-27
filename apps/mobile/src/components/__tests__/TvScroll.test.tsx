import { act } from 'react';
import { Platform, StyleSheet, Text } from 'react-native';
import { createRoot } from 'test-renderer';

import { FlatList } from '../TvScroll';

type Node = { type: string; props: Record<string, any>; children: (Node | string)[] };

const find = (node: Node, match: (n: Node) => boolean): Node | undefined => {
  if (match(node)) return node;
  for (const c of node.children) {
    const hit = typeof c === 'string' ? undefined : find(c, match);
    if (hit) return hit;
  }
  return undefined;
};

/** Draws a list, tells it how much room it has, and returns the scrolling view's final style. */
async function listStyle(props: object, room: number) {
  const root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });
  await act(async () => {
    root.render(<FlatList data={['a', 'b']} keyExtractor={(m) => m} renderItem={({ item }) => <Text>{item}</Text>} {...props} />);
  });
  const all = root.container as unknown as Node;
  const outer = find(all, (n) => typeof n.props?.onLayout === 'function' && StyleSheet.flatten(n.props.style)?.flex === 1);
  await act(async () => outer?.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 850, height: room } } }));
  const scroll = find(root.container as unknown as Node, (n) => /ScrollView/.test(n.type));
  const style = StyleSheet.flatten(scroll?.props.style);
  await act(async () => root.unmount());
  return style;
}

const real = Platform.isTV;
const setTV = (on: boolean) => Object.defineProperty(Platform, 'isTV', { value: on, configurable: true, writable: true });

describe('FlatList on a TV', () => {
  // The first list drawn also loads and compiles React Native's list code,
  // which takes longer than a test's 5 seconds on a machine with no cache.
  beforeAll(async () => {
    setTV(true);
    await listStyle({}, 1);
  }, 60_000);
  beforeEach(() => setTV(true));
  afterEach(() => setTV(real));

  // React Native for TV wraps every FlatList in an unstyled box, where flex: 1
  // means no height at all, so the group chat's messages didn't show.
  it('gives a chat the height it has room for', async () => {
    expect(await listStyle({ inverted: true, style: { flex: 1 } }, 590)).toMatchObject({ height: 590, flexBasis: 590, flexGrow: 0, flexShrink: 0 });
  });

  it('gives an ordinary list the height it has room for', async () => {
    expect(await listStyle({}, 590)).toMatchObject({ height: 590, flexBasis: 590, flexGrow: 0, flexShrink: 0 });
  });
});
