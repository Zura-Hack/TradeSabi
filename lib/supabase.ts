import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Supabase is optional: without the two public env vars the app runs entirely
 * on localStorage, which is what the GitHub Pages demo does today.
 */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
export const hasSupabase = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (!hasSupabase) throw new Error('Supabase is not configured');
  client ??= createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  return client;
}

export async function currentUserId(): Promise<string | null> {
  if (!hasSupabase) return null;
  const { data } = await supabase().auth.getUser();
  return data.user?.id ?? null;
}
