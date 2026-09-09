// Point this at your running chat-server instance.
// Local dev on a physical device/simulator: use your computer's LAN IP, not "localhost".
// Example: 'ws://192.168.1.42:3002'
export const SERVER_WS_URL = 'ws://localhost:3002';

// Public STUN server for NAT traversal during calls. For production, add a TURN
// server too (STUN alone won't traverse every network, e.g. symmetric NATs).
export const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }];
