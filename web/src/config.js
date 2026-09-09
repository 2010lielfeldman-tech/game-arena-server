// Point this at your running chat-server instance.
export const SERVER_WS_URL = 'ws://localhost:3002';

// Public STUN server for NAT traversal during calls. For production, add a TURN
// server too (STUN alone won't traverse every network, e.g. symmetric NATs).
export const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }];

export const MAX_MEDIA_BYTES = 3 * 1024 * 1024;
