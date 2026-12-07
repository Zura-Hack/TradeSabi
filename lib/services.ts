import type { Db } from './types';
import { buildSeed } from './seed';

const KEY = 'tradesabi.db.v1';

/**
 * Demo repository. Everything is stored in localStorage.
 * Swap this object for a Supabase-backed implementation later:
 * same four methods, same Db shape.
 */
export interface TradeSabiRepo {
  load(): Db | null;
  save(db: Db): void;
  reset(): Db;
  clear(): void;
}

export const demoRepo: TradeSabiRepo = {
  load() {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(KEY);
      if (!raw) return null;
      const db = JSON.parse(raw) as Db;
      return db?.version === 2 ? db : null;
    } catch {
      return null;
    }
  },
  save(db) {
    if (typeof window === 'undefined') return;
    try { window.localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* quota */ }
  },
  reset() {
    const db = buildSeed();
    if (typeof window !== 'undefined') window.localStorage.setItem(KEY, JSON.stringify(db));
    return db;
  },
  clear() {
    if (typeof window !== 'undefined') window.localStorage.removeItem(KEY);
  },
};
