# game-arena-server

This repo contains two separate backends plus mobile and web clients:

- **`server.js`** — the original Game Arena WebSocket server (multiplayer mini-games: Gartic Phone, Alias, UNO, Heist).
- **`chat-server/`** — a new WebSocket + HTTP backend for **NexChat**, a Discord+WhatsApp-style chat app (servers/channels, DMs, media sharing, voice/video calls).
- **`mobile/`** — the NexChat mobile client, an Expo (React Native) app for iOS/Android.
- **`web/`** — the NexChat web client, a Vite + React app that runs in any browser and talks to the same `chat-server`.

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

```bash
cd web
npm install
```

Point it at your backend in `web/src/config.js` (defaults to `ws://localhost:3002`, which works out of the box for local dev since browser and server share the same machine — no LAN IP needed unlike the mobile app). Then:

```bash
npm run dev
```

Open the printed `http://localhost:5173` URL. Unlike the mobile app, voice/video calls work immediately — no native build step — because browsers have WebRTC built in. For production, `npm run build` outputs static files in `web/dist/` that can be served by any static host (the chat-server itself doesn't serve the frontend).

### Architecture notes
- Single WebSocket connection per client; JSON messages with a `type` field route to handlers (mirrors the pattern used in `server.js`).
- Data model is in-memory (`Map`s) with debounced JSON-file persistence — good for a prototype/small deployment, not meant to scale past a single process. Swap in a real database before going further.
- Voice/video calls use a WebRTC **mesh**: each participant opens one `RTCPeerConnection` per other participant, with SDP/ICE relayed through the chat server (`VOICE_SIGNAL`). Fine for small group calls; a large call would need an SFU instead.

## Game Arena (original)

```bash
npm start   # starts the game server on ws://localhost:3001 (override with PORT)
```

See `server.js` for the room/game logic (Gartic Phone, Alias, UNO, Heist).
