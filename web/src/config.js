// Public project URL + anon key — safe to expose in client code, access is
// enforced by Postgres row-level security (see chat-server/../supabase migrations).
export const SUPABASE_URL = 'https://ooqdyxftazegqauwxvtg.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9vcWR5eGZ0YXplZ3FhdXd4dnRnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg5NTQ3ODEsImV4cCI6MjEwNDUzMDc4MX0.BZC7fVmSXUg4Xoj-13NjDmtmRL_uab-XFHYcnyQ4lDQ';

// Public STUN server for NAT traversal during calls. For production, add a TURN
// server too (STUN alone won't traverse every network, e.g. symmetric NATs).
export const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }];

export const MAX_MEDIA_BYTES = 3 * 1024 * 1024;
