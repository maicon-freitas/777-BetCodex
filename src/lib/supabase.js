import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = url && key ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } }) : null;

export async function savePrediction(entry) {
  if (!supabase) return { synced: false };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { synced: false, reason: 'auth-required' };
  const { error } = await supabase.from('predictions').insert({ user_id: user.id, match: entry.match, sport: entry.sport, market: entry.market, odd: entry.odd, stake: entry.stake, result: entry.result });
  return error ? { synced: false, reason: error.message } : { synced: true };
}
