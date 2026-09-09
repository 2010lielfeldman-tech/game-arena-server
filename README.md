# game-arena-server

This repo contains two separate backends plus mobile and web clients:

- **`server.js`** — the original Game Arena WebSocket server (multiplayer mini-games: Gartic Phone, Alias, UNO, Heist).
- **`chat-server/`** — a WebSocket + HTTP backend for **NexChat**, a Discord+WhatsApp-style chat app (servers/channels, DMs, media sharing, voice/video calls). Used by the mobile app.
- **`mobile/`** — the NexChat mobile client, an Expo (React Native) app for iOS/Android. Talks to `chat-server`.
- **`web/`** — the NexChat web client, a Vite + React app that runs in any browser. Talks to a **live Supabase backend** (Postgres + Auth + Realtime), not `chat-server` — see below.

## NexChat — Discord + WhatsApp style chat app

### Features (MVP)
- Accounts (register/login, session resume via token)
- **Servers & channels** (Discord-style): create a server, invite others with a code, add text and voice channels
- **Direct messages** (WhatsApp-style): 1:1 and group DMs
- **Media sharing**: images (and generic file attachments) sent inline as messages
- **Presence**: online/offline status, typing indicators
- **Voice & video calls**: WebRTC calls in voice channels (group, mesh) and DM calls (1:1, with ringing/accept/decline)
- Message history persisted to disk (`chat-server/data.json`), so restarts don't lose data

### Running the backend

```bash
npm install
npm run start:chat          # starts chat-server on ws://localhost:3002 (override with CHAT_PORT)
```

The server keeps everything in memory and periodically flushes to `chat-server/data.json`. Delete that file to reset all data.

### Running the mobile app

```bash
cd mobile
npm install
```

Before starting, point the app at your backend in `mobile/src/config.js`:

```js
export const SERVER_WS_URL = 'ws://<your-computer-LAN-IP>:3002';
```

Use your machine's LAN IP (not `localhost`) so a physical device or simulator can reach it — e.g. `ws://192.168.1.42:3002`.

Then:

```bash
npx expo start
```

Scan the QR code with Expo Go, or press `a`/`i` for an Android/iOS emulator.

**⚠️ Important — voice/video calls need a custom dev build.** `react-native-webrtc` is a native module and is **not** supported inside the plain Expo Go app. To test calls you need to build a custom dev client once:

```bash
npx expo prebuild
npx expo run:android   # or: npx expo run:ios
```

Everything else (auth, servers, channels, DMs, media messages) works fine in plain Expo Go — only the call feature needs the native build.

For real-world use across different networks/NATs, add a TURN server to `ICE_SERVERS` in `mobile/src/config.js` (the current setup only has a public STUN server, which won't traverse every network, e.g. symmetric NATs behind strict corporate/mobile networks).

### Running the web app

The web app is **already wired to a live, hosted backend** — a real Supabase project (Postgres + Auth + Realtime), not a local server you need to run yourself. Anyone with the deployed URL can sign up and chat with anyone else; there is no local setup required to *use* it.

```bash
cd web
npm install
npm run dev
```

Open the printed `http://localhost:5173` URL — it talks straight to the live Supabase project (`web/src/config.js`), so you're on the real, shared backend from the first run. Voice/video calls work immediately with no native build step, since browsers have WebRTC built in.

**Deploying it to a public URL** is one command once you're authenticated with a static host:

```bash
npm run build              # outputs web/dist/
npx vercel deploy --prod   # or: drag web/dist/ into Netlify's dashboard, or `netlify deploy --prod`
```

This session tried to deploy it automatically (Vercel and Netlify are both connected) but every path — Vercel's GitHub project linking, Vercel's direct-file deploy API, and the Netlify CLI upload — was rejected by that account's own permissions (a "no login connection to GitHub" error on Vercel's linking flow, then a 403 "no permission to create a Production/Preview Deployment" on the same Vercel team even for direct uploads, and a 403 from Netlify's own upload endpoint). None of that is a code problem — the app builds cleanly (`npm run build` succeeds) and every backend flow was verified directly against the live database (see below). Whoever owns the Vercel/Netlify account needs to sort out that team's deploy permissions (or just run the one command above from a machine logged into the account) — after that, shipping this app is a single deploy command away.

### Architecture notes (web app / Supabase backend)
- **Auth**: Supabase Auth with synthetic emails (`<username>@nexchat.local`) so sign-up feels username/password-only. A `signup` Edge Function (`web/supabase/functions/signup`) creates the account with `email_confirm: true` via the service-role key, since hosted Supabase projects require email confirmation by default and a fake address could never receive one.
- **Data**: Postgres tables (`profiles`, `servers`, `server_members`, `channels`, `channel_members`, `messages`) under Row Level Security — see `web/supabase/migrations/0001_schema.sql` for the full schema and policies. Every RLS policy and the DM-creation RPCs were tested directly against the database (multiple simulated users, read/write/impersonation checks) before shipping.
- **Realtime**: `postgres_changes` subscriptions push new messages and new channels live; **Presence** tracks who's online; **Broadcast** carries typing indicators and WebRTC call signaling (mesh — one `RTCPeerConnection` per pair, SDP/ICE relayed over a per-call Realtime channel) and personal per-user channels for call invites, so an incoming call reaches someone regardless of what screen they're on.
- This is a materially different architecture from `chat-server/` (which the mobile app still uses) — the web app talks to Supabase directly from the browser, with no server of its own to run or deploy.

## Game Arena (original)

```bash
npm start   # starts the game server on ws://localhost:3001 (override with PORT)
```

See `server.js` for the room/game logic (Gartic Phone, Alias, UNO, Heist).
