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

/** Draws a list and returns the scrolling view's final style. */
async function listStyle(props: object) {
  const root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });
  await act(async () => {
    root.render(<FlatList data={['a', 'b']} keyExtractor={(m) => m} renderItem={({ item }) => <Text>{item}</Text>} {...props} />);
  });
  const scroll = find(root.container as unknown as Node, (n) => /ScrollView/.test(n.type));
  if (!scroll) throw new Error('no list drawn');
  const style = StyleSheet.flatten(scroll.props.style) ?? {};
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
    await listStyle({});
  }, 60_000);
  beforeEach(() => setTV(true));
  afterEach(() => setTV(real));

  // React Native for TV wraps every FlatList in an unstyled box, where flex: 1
  // or a fixed height means no height at all: first the group chat's messages
  // didn't show, then every list. Seen in the Apple TV simulator.
  it.each([
    ['a chat', { inverted: true, style: { flex: 1 } }],
    ['an ordinary list', {}],
  ])('leaves the size of %s alone', async (_name, props) => {
    const style = await listStyle(props);
    for (const size of ['flex', 'flexBasis', 'height']) expect(style).not.toHaveProperty(size);
  });

  // Upside down, the Apple TV wouldn't let the remote out of a long chat.
  it('draws a chat the right way up, newest last', async () => {
    const root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });
    await act(async () => {
      root.render(<FlatList inverted data={['new', 'old']} keyExtractor={(m) => m} renderItem={({ item }) => <Text>{item}</Text>} />);
    });
    const container = root.container as unknown as Node;
    const words = (n: Node): string[] => n.children.flatMap((c) => (typeof c === 'string' ? [c] : words(c)));
    expect(words(container)).toEqual(['old', 'new']);
    expect(find(container, (n) => !!StyleSheet.flatten(n.props?.style)?.transform)).toBeUndefined();
    await act(async () => root.unmount());
  });
});
