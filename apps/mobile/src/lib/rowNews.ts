import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useSyncExternalStore } from 'react';

import { useAuth } from './auth';
import { refKey, type PickTitle } from './watch';
import { localDay } from './watchApi';

/** The tag on a poster: just released, or a new pick for this row. */
export type PosterTag = 'out' | 'new';

/** How long after its release a title counts as just out. */
export const JUST_OUT_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** True from the day a title is released until 30 days later. Never before its release. */
export function justOut(releaseDate: string | undefined, today: string): boolean {
  if (!releaseDate) return false;
  const days = (Date.parse(today) - Date.parse(releaseDate)) / DAY_MS;
  return days >= 0 && days <= JUST_OUT_DAYS;
}

/** What one row has shown on this device. */
export interface RowRecord {
  /** The last day the row was seen, as YYYY-MM-DD. */
  day: string;
  /** Titles it had shown before that day, oldest first. */
  known: string[];
  /** Titles it first showed that day: the new ones. */
  fresh: string[];
}

/** Plenty for months of daily picks, small enough to keep on the device. */
const MAX_KNOWN = 400;

/**
 * The row's record after showing these titles. The first time a row is seen
 * nothing in it is new, as everything would be. After that, a title the row
 * hasn't shown before is new for the rest of that day. Titles in `quiet` are
 * remembered without counting as new (what Refresh brings, and what the
 * person put on the row).
 * Returns the same record when nothing changed.
 */
export function noteRow(record: RowRecord | undefined, day: string, titles: string[], quiet: string[] = []): RowRecord {
  if (!record) return { day, known: [...new Set([...titles, ...quiet])].slice(-MAX_KNOWN), fresh: [] };
  const sameDay = record.day === day;
  const known = sameDay ? record.known : [...record.known, ...record.fresh];
  const have = new Set([...known, ...(sameDay ? record.fresh : [])]);
  const add = (keys: string[]) => keys.filter((k) => !have.has(k) && !!have.add(k));
  const hushed = add(quiet);
  const arrived = add(titles);
  if (sameDay && !hushed.length && !arrived.length) return record;
  return { day, known: [...known, ...hushed].slice(-MAX_KNOWN), fresh: [...(sameDay ? record.fresh : []), ...arrived] };
}

// Each person's rows, read from the device once and then kept in memory.
type Records = Record<string, RowRecord>;
const people = new Map<string, Records>();
const loading = new Set<string>();
const listeners = new Set<() => void>();
const storageKey = (person: string) => `couchclub-row-news:${person}`;
const changed = () => listeners.forEach((l) => l());

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

async function load(person: string) {
  if (people.has(person) || loading.has(person)) return;
  loading.add(person);
  let records: Records = {};
  try {
    const saved: unknown = JSON.parse((await AsyncStorage.getItem(storageKey(person))) ?? '{}');
    if (saved && typeof saved === 'object') records = saved as Records;
  } catch {
    // Unreadable: start again, with nothing new.
  }
  people.set(person, records);
  loading.delete(person);
  changed();
}

function note(person: string, row: string, day: string, titles: string[], quiet: string[]) {
  const records = people.get(person);
  if (!records) return;
  const next = noteRow(records[row], day, titles, quiet);
  if (next === records[row]) return;
  const all = { ...records, [row]: next };
  people.set(person, all);
  void AsyncStorage.setItem(storageKey(person), JSON.stringify(all)).catch(() => {});
  changed();
}

const NONE: PickTitle[] = [];

/**
 * Which posters in a row get a tag, and how many titles are new to the row
 * today. Leave `rowKey` out for rows that don't get tags. After a Refresh
 * everything is new, so `refreshed` leaves out the New pick tags.
 */
export function useRowNews(rowKey: string | undefined, picks: PickTitle[], { mine = NONE, refreshed = false }: { mine?: PickTitle[]; refreshed?: boolean } = {}) {
  const person = useAuth().session?.user.id ?? 'demo';
  const records = useSyncExternalStore(subscribe, () => people.get(person), () => undefined);
  const day = localDay();
  const record = rowKey ? records?.[rowKey] : undefined;
  // As text, so the effect only runs when the titles really change.
  const shown = picks.map(refKey).join(',');
  const own = mine.map(refKey).join(',');

  useEffect(() => {
    if (rowKey) void load(person);
  }, [person, rowKey]);
  const ready = !!records;
  useEffect(() => {
    if (!rowKey || !ready || !shown) return;
    const keys = shown.split(',');
    const quiet = own ? own.split(',') : [];
    note(person, rowKey, day, refreshed ? [] : keys, refreshed ? [...quiet, ...keys] : quiet);
  }, [person, rowKey, ready, day, shown, own, refreshed]);

  return useMemo(() => {
    const fresh = new Set(!refreshed && record?.day === day ? record.fresh : []);
    const tagFor = (t: PickTitle): PosterTag | undefined =>
      !rowKey ? undefined : justOut(t.releaseDate, day) ? 'out' : fresh.has(refKey(t)) ? 'new' : undefined;
    const count = shown ? shown.split(',').filter((k) => fresh.has(k)).length : 0;
    return { tagFor, count };
  }, [rowKey, record, day, refreshed, shown]);
}
