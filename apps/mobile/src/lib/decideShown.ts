import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { useAuth } from './auth';

/** Many evenings' worth, small enough to keep on the device. */
export const MAX_SHOWN = 200;

/** The list with these titles last, as the most recently shown. */
export function addShown(shown: string[], keys: string[]): string[] {
  return [...shown.filter((k) => !keys.includes(k)), ...keys].slice(-MAX_SHOWN);
}

const storageKey = (person: string) => `couchclub-decide-shown:${person}`;
// Each person's list, read from the device once and then kept in memory.
const people = new Map<string, string[]>();

async function load(person: string) {
  if (people.has(person)) return;
  let shown: string[] = [];
  try {
    const saved: unknown = JSON.parse((await AsyncStorage.getItem(storageKey(person))) ?? '[]');
    if (Array.isArray(saved)) shown = saved.filter((k): k is string => typeof k === 'string');
  } catch {
    // Unreadable: start again, with nothing shown.
  }
  if (!people.has(person)) people.set(person, shown);
}

/**
 * The titles "What to watch?" has shown this person on this device, oldest
 * first, so it can offer others. Undefined until it has been read.
 */
export function useDecideShown() {
  const person = useAuth().session?.user.id ?? 'demo';
  const [ready, setReady] = useState<string>();
  useEffect(() => {
    void load(person).then(() => setReady(person));
  }, [person]);
  const note = useCallback(
    (keys: string[]) => {
      const next = addShown(people.get(person) ?? [], keys);
      people.set(person, next);
      void AsyncStorage.setItem(storageKey(person), JSON.stringify(next)).catch(() => {});
    },
    [person],
  );
  return { shown: ready === person ? people.get(person) : undefined, note };
}
