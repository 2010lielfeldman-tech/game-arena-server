import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
});

export function emailForUsername(username) {
  return `${username.trim().toLowerCase()}@nexchat.local`;
}

// Fire-and-forget broadcast to a specific user's personal realtime channel —
// used for things that must reach someone regardless of what screen they're on
// (an incoming call, a call being declined).
export function sendToUser(userId, event, payload) {
  const ch = supabase.channel(`user:${userId}`);
  ch.subscribe(status => {
    if (status === 'SUBSCRIBED') {
      ch.send({ type: 'broadcast', event, payload });
      setTimeout(() => supabase.removeChannel(ch), 400);
    }
  });
}
