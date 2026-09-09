import { supabase } from './supabaseClient';

const listeners = new Set();
let onlineIds = new Set();
let presenceChannel = null;

function notify() {
  listeners.forEach(fn => fn(onlineIds));
}

export function startPresence(userId) {
  presenceChannel = supabase.channel('presence:global', { config: { presence: { key: userId } } });
  presenceChannel
    .on('presence', { event: 'sync' }, () => {
      const state = presenceChannel.presenceState();
      onlineIds = new Set(Object.keys(state));
      notify();
    })
    .subscribe(async status => {
      if (status === 'SUBSCRIBED') await presenceChannel.track({ online_at: Date.now() });
    });
  return () => { supabase.removeChannel(presenceChannel); presenceChannel = null; onlineIds = new Set(); notify(); };
}

export function isOnline(userId) { return onlineIds.has(userId); }
export function getOnlineIds() { return onlineIds; }

export function onPresenceChange(fn) {
  listeners.add(fn);
  fn(onlineIds);
  return () => listeners.delete(fn);
}
