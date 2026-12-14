import type { AuthEvent, Db, User } from './types';
import { buildSeed } from './seed';
import { hasSupabase, supabase, currentUserId } from './supabase';

const KEY = 'tradesabi.db.v1';

/** Bump when the persisted shape changes and add a step to `migrate`. */
export const DB_VERSION = 3;

type LegacyUser = Omit<User, 'id' | 'createdAt' | 'loginCount'> &
  Partial<Pick<User, 'id' | 'createdAt' | 'lastLoginAt' | 'loginCount'>>;

type LegacyDb = Omit<Db, 'version' | 'user' | 'authEvents'> & {
  version: number;
  user: LegacyUser;
  authEvents?: AuthEvent[];
};

/**
 * Upgrade an older saved workspace in place so existing traders keep their
 * books. Migration is pure: it returns a new object and never touches storage.
 */
export function migrate(input: Db): Db {
  if (input.version >= DB_VERSION) return input;

  const legacy = input as unknown as LegacyDb;
  const { user: oldUser, authEvents = [], ...rest } = legacy;
  const logins = authEvents.filter(e => e.kind === 'login' && e.success).length;

  const user: User = {
    id: oldUser.id ?? 'USR-001',
    name: oldUser.name,
    email: oldUser.email,
    role: oldUser.role,
    phone: oldUser.phone,
    location: oldUser.location,
    timezone: oldUser.timezone ?? 'Africa/Lagos',
    createdAt: oldUser.createdAt ?? new Date().toISOString(),
    lastLoginAt: oldUser.lastLoginAt,
    loginCount: oldUser.loginCount ?? logins,
  };

  return {
    ...(rest as unknown as Omit<Db, 'version' | 'user' | 'authEvents'>),
    version: DB_VERSION,
    user,
    authEvents,
  };
}

/**
 * Demo repository. Everything is stored in localStorage.
 * Swap this object for a Supabase-backed implementation later:
 * same four methods, same Db shape.
 */
export interface TradeSabiRepo {
  load(): Db | null;
  /** Async load for remote backends. Demo reads are already synchronous. */
  ready(): Promise<Db | null>;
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
      const saved = JSON.parse(raw) as Db;
      if (!saved || typeof saved.version !== 'number') return null;
      const db = migrate(saved);
      return db.version === DB_VERSION ? db : null;
    } catch {
      return null;
    }
  },
  async ready() { return this.load(); },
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

const TABLE = 'workspaces';
let cache: Db | null = null;
let userId: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

/** Debounced upsert: one write per burst of edits, not per keystroke. */
function persist(db: Db) {
  cache = db;
  if (!userId) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    const id = userId;
    if (!id) return;
    supabase()
      .from(TABLE)
      .upsert({ user_id: id, data: db, updated_at: new Date().toISOString() })
      .then(({ error }) => { if (error) console.error('supabase save failed:', error.message); });
  }, 800);
}

/**
 * Supabase repository. One jsonb row per account: the whole Db shape is saved
 * as-is, so every page keeps working and swapping backends stays a one-file job.
 */
export const supabaseRepo: TradeSabiRepo & { watch(cb: (db: Db | null) => void): () => void } = {
  load() { return cache; },
  async ready() {
    userId = await currentUserId();
    if (!userId) return null;
    const { data, error } = await supabase().from(TABLE).select('data').eq('user_id', userId).maybeSingle();
    if (error) { console.error('supabase load failed:', error.message); return null; }
    if (!data?.data) return null;
    const db = migrate(data.data as Db);
    cache = db.version === DB_VERSION ? db : null;
    return cache;
  },
  save(db) { persist(db); },
  reset() {
    const db = buildSeed();
    persist(db);
    return db;
  },
  clear() {
    cache = null;
    if (!userId) return;
    void supabase().from(TABLE).delete().eq('user_id', userId);
  },
  watch(cb) {
    if (!hasSupabase) return () => {};
    const { data } = supabase().auth.onAuthStateChange(async (event) => {
      if (event !== 'SIGNED_IN' && event !== 'SIGNED_OUT' && event !== 'INITIAL_SESSION') return;
      cb(await supabaseRepo.ready());
    });
    return () => data.subscription.unsubscribe();
  },
};

export const activeRepo: TradeSabiRepo = hasSupabase ? supabaseRepo : demoRepo;
export const remoteSync = hasSupabase;
