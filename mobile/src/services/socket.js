import { SERVER_WS_URL } from '../config';

// Minimal typed pub-sub WebSocket client with auto-reconnect and a send queue
// so screens don't need to worry about connection timing.
class SocketService {
  constructor() {
    this.ws = null;
    this.listeners = new Map(); // type -> Set<fn>
    this.queue = [];
    this.reconnectDelay = 1000;
    this.shouldReconnect = true;
    this.connected = false;
  }

  connect() {
    this.shouldReconnect = true;
    this._open();
  }

  disconnect() {
    this.shouldReconnect = false;
    this.ws?.close();
  }

  _open() {
    this.ws = new WebSocket(SERVER_WS_URL);
    this.ws.onopen = () => {
      this.connected = true;
      this.reconnectDelay = 1000;
      this._emit('_connected', {});
      this.queue.forEach(o => this._raw(o));
      this.queue = [];
    };
    this.ws.onmessage = ev => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      this._emit(msg.type, msg);
      this._emit('*', msg);
    };
    this.ws.onclose = () => {
      this.connected = false;
      this._emit('_disconnected', {});
      if (this.shouldReconnect) {
        setTimeout(() => this._open(), this.reconnectDelay);
        this.reconnectDelay = Math.min(this.reconnectDelay * 1.5, 10000);
      }
    };
    this.ws.onerror = () => this.ws?.close();
  }

  _raw(obj) {
    this.ws.send(JSON.stringify(obj));
  }

  send(obj) {
    if (this.connected && this.ws?.readyState === 1) this._raw(obj);
    else this.queue.push(obj);
  }

  on(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
    return () => this.listeners.get(type)?.delete(fn);
  }

  _emit(type, payload) {
    this.listeners.get(type)?.forEach(fn => fn(payload));
  }
}

export default new SocketService();
