/**
 * 与 /ws 的 WebSocket 连接。消息是 JSON；连接断开后自动重连（重连后会回到主菜单）。
 */
export class Net {
  constructor() {
    this.ws = null;
    this.ready = false;
    this.manualClose = false;
    this.retryTimer = 0;
    this.queue = [];
    this.listeners = new Map();
    this.pingMs = null;
    this._pingTimer = 0;
    this._connectAttempts = 0;
  }

  on(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
    return this;
  }

  emit(type, payload) {
    for (const fn of this.listeners.get(type) || []) {
      try {
        fn(payload);
      } catch (err) {
        console.error('[net listener]', err);
      }
    }
  }

  connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    clearTimeout(this.retryTimer);
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${location.host}/ws`;
    let ws;
    try {
      ws = new WebSocket(url);
    } catch {
      this._scheduleReconnect();
      return;
    }
    this.ws = ws;
    ws.addEventListener('open', () => {
      if (this.ws !== ws) return;
      this.ready = true;
      this._connectAttempts = 0;
      this.emit('open');
      for (const text of this.queue.splice(0)) {
        try {
          ws.send(text);
        } catch {
          // ignore
        }
      }
      this._startPing();
    });
    ws.addEventListener('message', (ev) => {
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;
      if (msg.type === 'pong') {
        if (typeof msg.t === 'number') {
          const rtt = performance.now() - msg.t;
          if (Number.isFinite(rtt) && rtt >= 0 && rtt < 100000) {
            this.pingMs = Math.round(rtt);
            this.emit('ping', this.pingMs);
          }
        }
        return;
      }
      if (msg.type === 'hello') {
        this.emit('hello', msg);
        return;
      }
      this.emit(msg.type, msg);
    });
    ws.addEventListener('close', () => {
      if (this.ws !== ws) return;
      this.ready = false;
      this.ws = null;
      clearInterval(this._pingTimer);
      this.queue = [];
      this.emit('close');
      if (!this.manualClose) this._scheduleReconnect();
    });
    ws.addEventListener('error', () => {
      if (this.ws === ws) this.emit('socketError');
    });
  }

  _scheduleReconnect() {
    if (this.manualClose) return;
    clearTimeout(this.retryTimer);
    const delay = Math.min(8000, 800 + 500 * Math.min(8, this._connectAttempts++));
    this.emit('reconnecting', delay);
    this.retryTimer = setTimeout(() => this.connect(), delay);
  }

  _startPing() {
    clearInterval(this._pingTimer);
    const ping = () => {
      if (this.ready) this.send({ type: 'ping', t: performance.now() });
    };
    ping();
    this._pingTimer = setInterval(ping, 3000);
  }

  send(obj) {
    const text = JSON.stringify(obj);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(text);
      } catch {
        this.queue.push(text);
      }
    } else {
      if (this.queue.length < 40) this.queue.push(text);
      this.connect();
    }
  }

  close() {
    this.manualClose = true;
    clearTimeout(this.retryTimer);
    clearInterval(this._pingTimer);
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
    }
  }
}
