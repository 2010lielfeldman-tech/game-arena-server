import { supabase } from './supabaseClient';
import { getProfile, primeProfile } from './profileCache';

const genInviteCode = () => {
  const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 7; i++) s += c[Math.floor(Math.random() * c.length)];
  return s;
};

function serverPub(row) {
  return {
    id: row.id, name: row.name, icon: row.icon, ownerId: row.owner_id,
    inviteCode: row.invite_code,
    memberCount: row.server_members?.[0]?.count ?? 0,
    channels: (row.channels || []).map(c => ({ id: c.id, name: c.name, type: c.type })),
  };
}

// ── servers ──────────────────────────────────────────────────────────────
export async function listMyServers(userId) {
  const { data: memberRows, error: mErr } = await supabase
    .from('server_members').select('server_id').eq('user_id', userId);
  if (mErr || !memberRows?.length) return [];
  const ids = memberRows.map(r => r.server_id);
  const { data, error } = await supabase
    .from('servers')
    .select('*, channels(id, name, type), server_members(count)')
    .in('id', ids);
  if (error) throw error;
  return data.map(serverPub);
}

export async function createServer(userId, name, icon = '💬') {
  const invite_code = genInviteCode();
  const { data: server, error } = await supabase
    .from('servers').insert({ name: name.trim().slice(0, 40) || 'My Server', icon, owner_id: userId, invite_code })
    .select().single();
  if (error) throw error;
  await supabase.from('server_members').insert({ server_id: server.id, user_id: userId });
  const { data: channels } = await supabase.from('channels').insert([
    { server_id: server.id, type: 'text', name: 'general' },
    { server_id: server.id, type: 'voice', name: 'General Voice' },
  ]).select();
  return serverPub({ ...server, channels, server_members: [{ count: 1 }] });
}

export async function joinServerByInvite(userId, inviteCode) {
  const { data: server, error } = await supabase
    .from('servers').select('*, channels(id,name,type), server_members(count)')
    .eq('invite_code', inviteCode.trim().toUpperCase()).maybeSingle();
  if (error) throw error;
  if (!server) throw new Error('NO_SERVER');
  await supabase.from('server_members').upsert({ server_id: server.id, user_id: userId }, { onConflict: 'server_id,user_id' });
  return serverPub(server);
}

export async function createChannel(serverId, name, type) {
  const { data, error } = await supabase
    .from('channels').insert({ server_id: serverId, name: name.trim().slice(0, 30) || 'new-channel', type })
    .select().single();
  if (error) throw error;
  return { id: data.id, name: data.name, type: data.type };
}

export async function listServerMembers(serverId) {
  const { data, error } = await supabase
    .from('server_members').select('profiles(id, username, color, emoji)').eq('server_id', serverId);
  if (error) throw error;
  return data.map(r => r.profiles).filter(Boolean);
}

export function subscribeServerChannels(serverId, onChannelCreated) {
  const ch = supabase.channel(`server-channels:${serverId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'channels', filter: `server_id=eq.${serverId}` },
      payload => onChannelCreated({ id: payload.new.id, name: payload.new.name, type: payload.new.type }))
    .subscribe();
  return () => supabase.removeChannel(ch);
}

// ── DMs ──────────────────────────────────────────────────────────────────
function dmPub(row, onlineIds) {
  const members = (row.channel_members || []).map(m => m.profiles).filter(Boolean);
  return {
    id: row.id, isGroup: row.is_group, name: row.name || null,
    members,
    online: members.some(m => onlineIds?.has(m.id)),
  };
}

export async function listMyDms(userId, onlineIds) {
  const { data: memberRows } = await supabase.from('channel_members').select('channel_id').eq('user_id', userId);
  const ids = (memberRows || []).map(r => r.channel_id);
  if (!ids.length) return [];
  const { data, error } = await supabase
    .from('channels').select('*, channel_members(profiles(id, username, color, emoji))')
    .in('id', ids).eq('type', 'dm');
  if (error) throw error;
  return data.map(row => dmPub(row, onlineIds));
}

async function fetchDmById(channelId) {
  const { data, error } = await supabase
    .from('channels').select('*, channel_members(profiles(id, username, color, emoji))')
    .eq('id', channelId).single();
  if (error) throw error;
  return dmPub(data);
}

export async function openDm(myId, otherUsername) {
  const { data: channelId, error } = await supabase.rpc('create_dm', { other_username: otherUsername });
  if (error) throw new Error(error.message?.includes('BAD_USER') ? 'BAD_USER' : error.message);
  return fetchDmById(channelId);
}

export async function createGroupDm(usernames, name) {
  const { data: channelId, error } = await supabase.rpc('create_group_dm', { other_usernames: usernames, group_name: name || null });
  if (error) throw new Error(error.message?.includes('NEED_MORE_MEMBERS') ? 'NEED_MORE_MEMBERS' : error.message);
  return fetchDmById(channelId);
}

export function subscribeMyDms(userId, onNewMembership) {
  const ch = supabase.channel(`my-dms:${userId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'channel_members', filter: `user_id=eq.${userId}` },
      () => onNewMembership())
    .subscribe();
  return () => supabase.removeChannel(ch);
}

// ── messages ─────────────────────────────────────────────────────────────
function messagePub(row, senderProfile) {
  return {
    id: row.id, channelId: row.channel_id, sender: row.sender_id,
    senderName: senderProfile?.username || '?', senderColor: senderProfile?.color, senderEmoji: senderProfile?.emoji || '🙂',
    text: row.text || '', media: row.media || null, ts: new Date(row.created_at).getTime(),
  };
}

export async function fetchHistory(channelId) {
  const { data, error } = await supabase
    .from('messages')
    .select('*, sender:profiles!messages_sender_id_fkey(id, username, color, emoji)')
    .eq('channel_id', channelId).order('created_at', { ascending: true }).limit(100);
  if (error) throw error;
  data.forEach(row => row.sender && primeProfile(row.sender));
  return data.map(row => messagePub(row, row.sender));
}

export async function sendMessage(channelId, senderId, text, media) {
  const { error } = await supabase.from('messages').insert({ channel_id: channelId, sender_id: senderId, text: text || '', media: media || null });
  if (error) throw error;
}

export function subscribeMessages(channelId, onMessage) {
  const ch = supabase.channel(`messages:${channelId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `channel_id=eq.${channelId}` },
      async payload => {
        const profile = await getProfile(payload.new.sender_id);
        onMessage(messagePub(payload.new, profile));
      })
    .subscribe();
  return () => supabase.removeChannel(ch);
}

// ── typing indicator (ephemeral broadcast, not persisted) ─────────────────
export function subscribeTyping(channelId, onTyping) {
  const ch = supabase.channel(`typing:${channelId}`)
    .on('broadcast', { event: 'typing' }, ({ payload }) => onTyping(payload.username))
    .subscribe();
  return {
    notifyTyping: (username) => ch.send({ type: 'broadcast', event: 'typing', payload: { username } }),
    unsubscribe: () => supabase.removeChannel(ch),
  };
}
