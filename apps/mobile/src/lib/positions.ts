export interface PositionChange {
  id: string;
  position: number;
}

/**
 * Moves the item at `index` by `delta` places and renumbers the list 0..n-1.
 * Returns only the rows whose position changed, so the app saves as little
 * as possible. Moving past either end does nothing.
 */
export function moveAndRenumber(
  items: { id: string; position: number }[],
  index: number,
  delta: number,
): PositionChange[] {
  const order = reorder(items.map((i) => i.id), index, delta);
  const before = new Map(items.map((i) => [i.id, i.position]));
  return order
    .map((id, position) => ({ id, position }))
    .filter(({ id, position }) => before.get(id) !== position);
}

/** The position for something added to the end of a list. */
export const nextPosition = (items: { position: number }[]) =>
  items.reduce((max, i) => Math.max(max, i.position + 1), 0);

/** Moves the item at `index` by `delta` places; out-of-range moves change nothing. */
export function reorder<T>(items: T[], index: number, delta: number): T[] {
  const target = index + delta;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) return items;
  const next = [...items];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  return next;
}
