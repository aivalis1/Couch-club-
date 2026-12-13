import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { sampleBoard } from '@/data/sampleBoard';
import type { Category } from './board';
import { type CategoryRow, type SearchResult, toCategories } from './catalog';
import { moveAndRenumber, nextPosition, reorder } from './positions';
import { requireSupabase, supabase } from './supabase';

export const boardKey = ['board'] as const;

const BOARD_SELECT = `
  id, name, position,
  shelves (
    id, name, position, rules,
    shelf_items ( position, added_at, titles ( id, kind, name, year, poster_path, external_ids ( provider, external_id ) ) )
  )
`;

async function fetchBoard(): Promise<Category[]> {
  const { data, error } = await requireSupabase().from('categories').select(BOARD_SELECT);
  if (error) throw error;
  return toCategories((data ?? []) as unknown as CategoryRow[]);
}

/** The signed-in person's categories, shelves and titles; the sample board in demo mode. */
export function useBoard() {
  return useQuery({
    queryKey: boardKey,
    queryFn: supabase ? fetchBoard : async () => sampleBoard,
  });
}

async function check<T extends { error: unknown }>(op: PromiseLike<T>): Promise<T> {
  const result = await op;
  if (result.error) throw result.error;
  return result;
}

async function userId(): Promise<string> {
  const { data } = await requireSupabase().auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('Sign in first');
  return id;
}

async function savePositions(table: 'categories' | 'shelves' | 'shelf_items', changes: { id: string; position: number }[], shelfId?: string) {
  const db = requireSupabase();
  await Promise.all(
    changes.map(({ id, position }) => {
      if (table === 'shelf_items') {
        return check(db.from('shelf_items').update({ position }).eq('shelf_id', shelfId!).eq('title_id', id));
      }
      return check(db.from(table).update({ position }).eq('id', id));
    }),
  );
}

/** Saves a search result to the shared catalog and returns its title ID. */
export async function importTitle(result: Pick<SearchResult, 'kind' | 'externalId'>): Promise<string> {
  const { data, error } = await requireSupabase().functions.invoke<{ titleId: string }>('catalog-import', {
    body: { kind: result.kind, externalId: result.externalId },
  });
  if (error) throw error;
  if (!data?.titleId) throw new Error('Could not save that title');
  return data.titleId;
}

/**
 * Every change to the board. Each one refreshes the board when it finishes,
 * so the home screen, editor and search all stay in step.
 */
function useBoardMutation<A, R>(fn: (args: A) => Promise<R>) {
  const queryClient = useQueryClient();
  // Returning the refetch keeps the mutation pending until the board is
  // fresh, so a second quick move works from the new order.
  return useMutation({ mutationFn: fn, onSettled: () => queryClient.invalidateQueries({ queryKey: boardKey }) });
}

export function useBoardActions() {
  const queryClient = useQueryClient();
  const board = () => queryClient.getQueryData<Category[]>(boardKey) ?? [];
  const mutation = useBoardMutation;
  const db = () => requireSupabase();

  return {
    createCategory: mutation(async ({ name }: { name: string }) => {
      const { data } = await check(
        db()
          .from('categories')
          .insert({ user_id: await userId(), name: name.trim(), position: nextPosition(board()) })
          .select('id')
          .single(),
      );
      return data as { id: string };
    }),
    renameCategory: mutation(({ id, name }: { id: string; name: string }) =>
      check(db().from('categories').update({ name: name.trim() }).eq('id', id)),
    ),
    deleteCategory: mutation(({ id }: { id: string }) => check(db().from('categories').delete().eq('id', id))),
    moveCategory: mutation(({ index, delta }: { index: number; delta: number }) =>
      savePositions('categories', moveAndRenumber(board(), index, delta)),
    ),

    createShelf: mutation(async ({ categoryId, name }: { categoryId: string; name: string }) => {
      const shelves = board().find((c) => c.id === categoryId)?.shelves ?? [];
      const { data } = await check(
        db()
          .from('shelves')
          .insert({ user_id: await userId(), category_id: categoryId, name: name.trim(), position: nextPosition(shelves) })
          .select('id')
          .single(),
      );
      return data as { id: string };
    }),
    renameShelf: mutation(({ id, name }: { id: string; name: string }) =>
      check(db().from('shelves').update({ name: name.trim() }).eq('id', id)),
    ),
    deleteShelf: mutation(({ id }: { id: string }) => check(db().from('shelves').delete().eq('id', id))),
    moveShelf: mutation(({ categoryId, index, delta }: { categoryId: string; index: number; delta: number }) => {
      const shelves = board().find((c) => c.id === categoryId)?.shelves ?? [];
      return savePositions('shelves', moveAndRenumber(shelves, index, delta));
    }),

    addToShelf: mutation(async ({ shelfId, result }: { shelfId: string; result: Pick<SearchResult, 'kind' | 'externalId'> }) => {
      const titleId = await importTitle(result);
      await check(db().rpc('add_to_shelf', { p_shelf: shelfId, p_title: titleId }));
      return titleId;
    }),
    removeFromShelf: mutation(({ shelfId, titleId }: { shelfId: string; titleId: string }) =>
      check(db().from('shelf_items').delete().eq('shelf_id', shelfId).eq('title_id', titleId)),
    ),
    moveInShelf: mutation(({ shelfId, index, delta }: { shelfId: string; index: number; delta: number }) => {
      const shelf = board().flatMap((c) => c.shelves).find((s) => s.id === shelfId);
      // Stored item positions can tie, so save the whole new order as shown.
      const order = reorder((shelf?.items ?? []).map((t) => t.id), index, delta);
      return savePositions('shelf_items', order.map((id, position) => ({ id, position })), shelfId);
    }),
  };
}
