import { useBoard, useBoardActions } from './boardApi';
import type { WatchRow } from './watch';

/**
 * Moves a row one step up or down Home. A row moves within its group (a chip
 * along the top); at the edge of its group, or when it is the group's only
 * row, the whole group moves, so on Home the row always goes up or down a
 * step. With `withinGroup` (inside a chip) it only moves within the group.
 */
export function useRowMove(row: WatchRow, withinGroup = false) {
  const board = useBoard();
  const { moveCategory, moveShelf } = useBoardActions();
  const groups = board.data ?? [];
  const gi = groups.findIndex((g) => g.id === row.categoryId);
  const shelves = groups[gi]?.shelves ?? [];
  const si = shelves.findIndex((s) => s.id === row.id);
  const busy = moveCategory.isPending || moveShelf.isPending || board.isFetching;

  const how = (delta: number): 'row' | 'group' | null => {
    if (gi < 0 || si < 0) return null;
    const next = si + delta;
    if (next >= 0 && next < shelves.length) return 'row';
    const nextGroup = gi + delta;
    return !withinGroup && nextGroup >= 0 && nextGroup < groups.length ? 'group' : null;
  };
  const move = (delta: number, onError?: (err: unknown) => void) => {
    if (busy) return;
    const kind = how(delta);
    if (kind === 'row') moveShelf.mutate({ categoryId: row.categoryId, index: si, delta }, { onError });
    else if (kind === 'group') moveCategory.mutate({ index: gi, delta }, { onError });
  };
  return { canUp: !!how(-1), canDown: !!how(1), busy, move };
}
