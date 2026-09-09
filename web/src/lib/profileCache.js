import { supabase } from './supabaseClient';

const cache = new Map(); // id -> {id, username, color, emoji}
const inflight = new Map();

export async function getProfile(id) {
  if (cache.has(id)) return cache.get(id);
  if (inflight.has(id)) return inflight.get(id);
  const p = supabase.from('profiles').select('id, username, color, emoji').eq('id', id).single()
    .then(({ data }) => {
      const profile = data || { id, username: '?', color: '#5865F2', emoji: '🙂' };
      cache.set(id, profile);
      inflight.delete(id);
      return profile;
    });
  inflight.set(id, p);
  return p;
}

export function primeProfile(profile) {
  if (profile?.id) cache.set(profile.id, profile);
}
