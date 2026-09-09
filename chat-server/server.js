// Chat Server — Discord + WhatsApp style backend (servers/channels, DMs, media, WebRTC calls)
const WebSocket = require('ws');
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, 'data.json');
const MAX_MEDIA_BYTES = 3 * 1024 * 1024; // ~3MB base64 payload cap per message
const MAX_HISTORY = 300;

// ── persisted state ──────────────────────────────────────────────────────────
let users = new Map();     // username(lower) -> {username, passHash, color, emoji, avatar, createdAt}
let servers = new Map();   // serverId -> {id, name, icon, ownerUsername, inviteCode, members:[username], channels:[{id,name,type}]}
let dms = new Map();       // dmId -> {id, members:[username], isGroup, name}
let messages = new Map();  // channelId (server-channel id OR dmId) -> [{id,channelId,sender,senderName,text,media,ts}]

function loadState() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const j = JSON.parse(raw);
    users = new Map(j.users || []);
    servers = new Map(j.servers || []);
    dms = new Map(j.dms || []);
    messages = new Map(j.messages || []);
    console.log(`Loaded state: ${users.size} users, ${servers.size} servers, ${dms.size} dms`);
  } catch {
    console.log('No existing data file, starting fresh.');
  }
}
let dirty = false;
function markDirty() { dirty = true; }
function saveState() {
  if (!dirty) return;
  dirty = false;
  const j = {
    users: [...users.entries()],
    servers: [...servers.entries()],
    dms: [...dms.entries()],
    messages: [...messages.entries()],
  };
  fs.writeFile(DATA_FILE, JSON.stringify(j), err => { if (err) console.error('save failed', err); });
}
setInterval(saveState, 5000);
loadState();

// ── http + ws ─────────────────────────────────────────────────────────────
const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ status: 'ok', users: users.size, servers: servers.size, dms: dms.size }));
});
const wss = new WebSocket.Server({ server });

const clients = new Map();   // ws -> {id, username}
const sockets = new Map();   // username -> Set<ws>  (multiple devices/tabs)
const sessions = new Map();  // token -> username
const voiceRooms = new Map(); // channelId -> Set<username> currently in the call

const hashPw = p => crypto.createHash('sha256').update(p + 'chat_v1_salt').digest('hex');
const genTok = () => crypto.randomBytes(24).toString('hex');
const genId = () => crypto.randomBytes(12).toString('hex');
const send = (ws, o) => { if (ws?.readyState === 1) ws.send(JSON.stringify(o)); };
const genInvite = () => { const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 7; i++) s += c[~~(Math.random() * c.length)]; return s; };

function safeUser(u) { return u ? { username: u.username, color: u.color, emoji: u.emoji, avatar: u.avatar || null } : null; }
function socketsFor(username) { return sockets.get(username) || new Set(); }
function sendToUser(username, obj) { socketsFor(username).forEach(ws => send(ws, obj)); }
function isOnline(username) { return socketsFor(username).size > 0; }

function dmIdFor(usernamesSorted) { return 'dm_' + usernamesSorted.join('+'); }

function findServer(id) { return servers.get(id); }
function serverPub(s) {
  return {
    id: s.id, name: s.name, icon: s.icon, ownerUsername: s.ownerUsername,
    inviteCode: s.inviteCode, memberCount: s.members.length,
    channels: s.channels.map(c => ({ id: c.id, name: c.name, type: c.type })),
  };
}
function dmPub(d) {
  return {
    id: d.id, isGroup: d.isGroup, name: d.name || null,
    members: d.members.map(u => safeUser(users.get(u))),
    online: d.members.some(u => isOnline(u)),
  };
}

function pushHistory(channelId, msg) {
  const arr = messages.get(channelId) || [];
  arr.push(msg);
  if (arr.length > MAX_HISTORY) arr.splice(0, arr.length - MAX_HISTORY);
  messages.set(channelId, arr);
  markDirty();
}

function broadcastToServerMembers(s, obj, excludeUsername) {
  s.members.forEach(u => { if (u !== excludeUsername) sendToUser(u, obj); });
}
function broadcastToDmMembers(d, obj, excludeUsername) {
  d.members.forEach(u => { if (u !== excludeUsername) sendToUser(u, obj); });
}

wss.on('connection', ws => {
  const id = genId();
  clients.set(ws, { id, username: null });
  send(ws, { type: 'HELLO', id });

  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    const cl = clients.get(ws); if (!cl) return;
    const handler = H[m.type];
    if (handler) handler(ws, cl, m);
  });

  ws.on('close', () => {
    const cl = clients.get(ws);
    if (cl?.username) {
      const set = sockets.get(cl.username);
      if (set) { set.delete(ws); if (!set.size) { sockets.delete(cl.username); onUserOffline(cl.username); } }
    }
    clients.delete(ws);
  });
  ws.on('error', () => ws.close());
});

function onUserOffline(username) {
  // leave any voice rooms
  voiceRooms.forEach((members, channelId) => {
    if (members.has(username)) {
      members.delete(username);
      relayVoicePeersLeft(channelId, username);
    }
  });
  // tell servers/dms this user belongs to
  servers.forEach(s => { if (s.members.includes(username)) broadcastToServerMembers(s, { type: 'PRESENCE', username, online: false }, username); });
  dms.forEach(d => { if (d.members.includes(username)) broadcastToDmMembers(d, { type: 'PRESENCE', username, online: false }, username); });
}
function onUserOnline(username) {
  servers.forEach(s => { if (s.members.includes(username)) broadcastToServerMembers(s, { type: 'PRESENCE', username, online: true }, username); });
  dms.forEach(d => { if (d.members.includes(username)) broadcastToDmMembers(d, { type: 'PRESENCE', username, online: true }, username); });
}

const H = {
  PING(ws) { send(ws, { type: 'PONG' }); },

  // ── auth ──────────────────────────────────────────────────────────────
  REGISTER(ws, cl, msg) {
    const un = (msg.username || '').trim().toLowerCase();
    if (!un || un.length < 2 || un.length > 20) return send(ws, { type: 'AUTH_ERR', code: 'BAD_NAME' });
    if (!msg.password || msg.password.length < 4) return send(ws, { type: 'AUTH_ERR', code: 'BAD_PASS' });
    if (users.has(un)) return send(ws, { type: 'AUTH_ERR', code: 'NAME_TAKEN' });
    const u = { username: msg.username.trim(), passHash: hashPw(msg.password), color: msg.color || '#5865F2', emoji: msg.emoji || '🙂', avatar: null, createdAt: Date.now() };
    users.set(un, u); markDirty();
    const tok = genTok(); sessions.set(tok, un);
    authSuccess(ws, cl, un, u, tok);
  },
  LOGIN(ws, cl, msg) {
    const un = (msg.username || '').trim().toLowerCase();
    const u = users.get(un);
    if (!u || u.passHash !== hashPw(msg.password || '')) return send(ws, { type: 'AUTH_ERR', code: 'WRONG_CREDS' });
    const tok = genTok(); sessions.set(tok, un);
    authSuccess(ws, cl, un, u, tok);
  },
  RESUME(ws, cl, msg) {
    const un = sessions.get(msg.token);
    const u = un && users.get(un);
    if (!u) return send(ws, { type: 'AUTH_ERR', code: 'EXPIRED' });
    authSuccess(ws, cl, un, u, msg.token);
  },
  UPDATE_PROFILE(ws, cl, msg) {
    if (!cl.username) return;
    const u = users.get(cl.username); if (!u) return;
    if (msg.color) u.color = msg.color;
    if (msg.emoji) u.emoji = msg.emoji;
    if (msg.avatar !== undefined) u.avatar = msg.avatar;
    markDirty();
    send(ws, { type: 'PROFILE_UPDATED', user: safeUser(u) });
  },

  // ── servers (guilds) ─────────────────────────────────────────────────
  CREATE_SERVER(ws, cl, msg) {
    if (!cl.username) return send(ws, { type: 'ERR', code: 'NOT_AUTH' });
    const id = genId();
    const general = { id: genId(), name: 'general', type: 'text' };
    const voice = { id: genId(), name: 'General Voice', type: 'voice' };
    const s = { id, name: (msg.name || 'My Server').trim().slice(0, 40), icon: msg.icon || '💬', ownerUsername: cl.username, inviteCode: genInvite(), members: [cl.username], channels: [general, voice] };
    servers.set(id, s); markDirty();
    send(ws, { type: 'SERVER_CREATED', server: serverPub(s) });
  },
  JOIN_SERVER(ws, cl, msg) {
    if (!cl.username) return send(ws, { type: 'ERR', code: 'NOT_AUTH' });
    const code = (msg.inviteCode || '').trim().toUpperCase();
    const s = [...servers.values()].find(x => x.inviteCode === code);
    if (!s) return send(ws, { type: 'ERR', code: 'NO_SERVER' });
    if (!s.members.includes(cl.username)) { s.members.push(cl.username); markDirty(); broadcastToServerMembers(s, { type: 'MEMBER_JOINED', username: cl.username, server: serverPub(s) }, cl.username); }
    send(ws, { type: 'SERVER_JOINED', server: serverPub(s) });
  },
  LIST_SERVERS(ws, cl) {
    if (!cl.username) return send(ws, { type: 'ERR', code: 'NOT_AUTH' });
    const list = [...servers.values()].filter(s => s.members.includes(cl.username)).map(serverPub);
    send(ws, { type: 'MY_SERVERS', servers: list });
  },
  SERVER_MEMBERS(ws, cl, msg) {
    const s = findServer(msg.serverId); if (!s || !s.members.includes(cl.username)) return;
    send(ws, { type: 'SERVER_MEMBERS', serverId: s.id, members: s.members.map(u => ({ ...safeUser(users.get(u)), online: isOnline(u) })) });
  },
  CREATE_CHANNEL(ws, cl, msg) {
    const s = findServer(msg.serverId); if (!s || s.ownerUsername !== cl.username) return send(ws, { type: 'ERR', code: 'NOT_OWNER' });
    const c = { id: genId(), name: (msg.name || 'new-channel').trim().slice(0, 30), type: msg.channelType === 'voice' ? 'voice' : 'text' };
    s.channels.push(c); markDirty();
    broadcastToServerMembers(s, { type: 'CHANNEL_CREATED', serverId: s.id, channel: c }, null);
  },

  // ── channel / dm messaging (shared by channelId) ───────────────────────
  JOIN_CHANNEL(ws, cl, msg) {
    const channelId = msg.channelId;
    if (!authorizedForChannel(cl.username, channelId)) return send(ws, { type: 'ERR', code: 'NO_ACCESS' });
    send(ws, { type: 'CHANNEL_HISTORY', channelId, messages: (messages.get(channelId) || []).slice(-100) });
  },
  SEND_MESSAGE(ws, cl, msg) {
    if (!cl.username) return send(ws, { type: 'ERR', code: 'NOT_AUTH' });
    const channelId = msg.channelId;
    if (!authorizedForChannel(cl.username, channelId)) return send(ws, { type: 'ERR', code: 'NO_ACCESS' });
    const text = (msg.text || '').slice(0, 2000);
    let media = msg.media || null;
    if (media && typeof media.data === 'string' && media.data.length > MAX_MEDIA_BYTES) return send(ws, { type: 'ERR', code: 'MEDIA_TOO_LARGE' });
    if (!text && !media) return;
    const u = users.get(cl.username);
    const m = { id: genId(), channelId, sender: cl.username, senderName: u.username, senderColor: u.color, senderEmoji: u.emoji, text, media, ts: Date.now() };
    pushHistory(channelId, m);
    deliverToChannel(channelId, { type: 'MESSAGE', message: m });
  },

  // ── direct messages ──────────────────────────────────────────────────
  OPEN_DM(ws, cl, msg) {
    if (!cl.username) return send(ws, { type: 'ERR', code: 'NOT_AUTH' });
    const other = (msg.username || '').trim().toLowerCase();
    if (!other || !users.has(other) || other === cl.username) return send(ws, { type: 'ERR', code: 'BAD_USER' });
    const key = dmIdFor([cl.username, other].sort());
    let d = dms.get(key);
    if (!d) { d = { id: key, members: [cl.username, other], isGroup: false, name: null }; dms.set(key, d); markDirty(); }
    send(ws, { type: 'DM_OPENED', dm: dmPub(d) });
    sendToUser(other, { type: 'DM_OPENED', dm: dmPub(d) });
  },
  CREATE_GROUP_DM(ws, cl, msg) {
    if (!cl.username) return send(ws, { type: 'ERR', code: 'NOT_AUTH' });
    const others = (msg.usernames || []).map(u => (u || '').trim().toLowerCase()).filter(u => u && users.has(u) && u !== cl.username);
    const members = [...new Set([cl.username, ...others])];
    if (members.length < 3) return send(ws, { type: 'ERR', code: 'NEED_MORE_MEMBERS' });
    const id = 'gdm_' + genId();
    const d = { id, members, isGroup: true, name: (msg.name || members.slice(0, 3).join(', ')).slice(0, 40) };
    dms.set(id, d); markDirty();
    members.forEach(u => sendToUser(u, { type: 'DM_OPENED', dm: dmPub(d) }));
  },
  LIST_DMS(ws, cl) {
    if (!cl.username) return send(ws, { type: 'ERR', code: 'NOT_AUTH' });
    const list = [...dms.values()].filter(d => d.members.includes(cl.username)).map(dmPub);
    send(ws, { type: 'MY_DMS', dms: list });
  },

  // ── typing indicator ─────────────────────────────────────────────────
  TYPING(ws, cl, msg) {
    if (!cl.username || !authorizedForChannel(cl.username, msg.channelId)) return;
    deliverToChannel(msg.channelId, { type: 'TYPING', channelId: msg.channelId, username: cl.username }, cl.username);
  },

  // ── WebRTC call signaling (mesh) ─────────────────────────────────────
  CALL_INVITE(ws, cl, msg) {
    if (!cl.username) return;
    const d = dms.get(msg.dmId); if (!d || !d.members.includes(cl.username)) return;
    broadcastToDmMembers(d, { type: 'CALL_INCOMING', dmId: d.id, from: cl.username, video: !!msg.video }, cl.username);
  },
  CALL_DECLINE(ws, cl, msg) {
    const d = dms.get(msg.dmId); if (!d) return;
    broadcastToDmMembers(d, { type: 'CALL_DECLINED', dmId: d.id, by: cl.username }, cl.username);
  },
  VOICE_JOIN(ws, cl, msg) {
    if (!cl.username || !authorizedForChannel(cl.username, msg.channelId)) return;
    const channelId = msg.channelId;
    let room = voiceRooms.get(channelId);
    if (!room) { room = new Set(); voiceRooms.set(channelId, room); }
    const existingPeers = [...room];
    room.add(cl.username);
    send(ws, { type: 'VOICE_PEERS', channelId, peers: existingPeers });
    existingPeers.forEach(u => sendToUser(u, { type: 'VOICE_PEER_JOINED', channelId, username: cl.username }));
  },
  VOICE_LEAVE(ws, cl, msg) {
    const room = voiceRooms.get(msg.channelId); if (!room) return;
    room.delete(cl.username);
    relayVoicePeersLeft(msg.channelId, cl.username);
  },
  VOICE_SIGNAL(ws, cl, msg) {
    // relay SDP offer/answer or ICE candidate to a specific peer
    if (!cl.username || !msg.to || !msg.data) return;
    sendToUser(msg.to, { type: 'VOICE_SIGNAL', channelId: msg.channelId, from: cl.username, data: msg.data });
  },
};

function relayVoicePeersLeft(channelId, username) {
  const room = voiceRooms.get(channelId);
  if (room && !room.size) voiceRooms.delete(channelId);
  const targets = room ? [...room] : [];
  targets.forEach(u => sendToUser(u, { type: 'VOICE_PEER_LEFT', channelId, username }));
}

function authSuccess(ws, cl, un, u, tok) {
  cl.username = un;
  let set = sockets.get(un); if (!set) { set = new Set(); sockets.set(un, set); }
  const wasOffline = set.size === 0;
  set.add(ws);
  send(ws, { type: 'AUTH_OK', token: tok, user: safeUser(u) });
  if (wasOffline) onUserOnline(un);
}

function authorizedForChannel(username, channelId) {
  if (!username || !channelId) return false;
  if (dms.has(channelId)) return dms.get(channelId).members.includes(username);
  for (const s of servers.values()) {
    if (s.members.includes(username) && s.channels.some(c => c.id === channelId)) return true;
  }
  return false;
}

function deliverToChannel(channelId, obj, excludeUsername) {
  if (dms.has(channelId)) { broadcastToDmMembers(dms.get(channelId), obj, excludeUsername); return; }
  for (const s of servers.values()) {
    if (s.channels.some(c => c.id === channelId)) { broadcastToServerMembers(s, obj, excludeUsername); return; }
  }
}

process.on('SIGTERM', () => { markDirty(); saveState(); process.exit(0); });
process.on('SIGINT', () => { markDirty(); saveState(); process.exit(0); });

const PORT = process.env.CHAT_PORT || 3002;
server.listen(PORT, () => console.log(`💬 Chat server (Discord+WhatsApp) — port ${PORT}`));
