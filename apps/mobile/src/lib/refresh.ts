import { useCallback, useSyncExternalStore } from 'react';

import { refKey, type TitleRef } from './watch';

/**
 * How far a row has been refreshed, and every pick it has already shown, so
 * the next refresh brings different ones. Kept in memory for this visit and
 * shared, so a row and the top pick that comes from it stay in step.
 */
export interface RefreshState {
  /** 0 for the row's first picks, then one more for each tap of Refresh. */
  round: number;
  /** Picks shown in earlier rounds, oldest first, without repeats. */
  seen: TitleRef[];
}

const START: RefreshState = { round: 0, seen: [] };
/** Enough to keep refreshing for a long while, small enough to send each time. */
const MAX_SEEN = 300;

const states = new Map<string, RefreshState>();
const listeners = new Set<() => void>();

function set(key: string, state: RefreshState) {
  states.set(key, state);
  listeners.forEach((l) => l());
}

/** The next state after a refresh: one round on, with what was just on screen added to seen. */
export function nextRound(state: RefreshState, onScreen: TitleRef[]): RefreshState {
  const have = new Set(state.seen.map(refKey));
  const added: TitleRef[] = [];
  for (const { kind, externalId } of onScreen) {
    const key = refKey({ kind, externalId });
    if (have.has(key)) continue;
    have.add(key);
    added.push({ kind, externalId });
  }
  return { round: state.round + 1, seen: [...state.seen, ...added].slice(-MAX_SEEN) };
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** A row's refresh state, with refresh (move on from what's on screen) and startOver. */
export function useRefresh(key: string) {
  const state = useSyncExternalStore(subscribe, () => states.get(key) ?? START, () => START);
  const refresh = useCallback((onScreen: TitleRef[]) => set(key, nextRound(states.get(key) ?? START, onScreen)), [key]);
  const startOver = useCallback(() => set(key, START), [key]);
  return { ...state, refresh, startOver };
}
