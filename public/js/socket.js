// Resilient WebSocket + Cloud Polling Sync Client for SaliS Dine Unified SPA
class RestaurantSocket {
  constructor() {
    this.ws = null;
    this.listeners = new Map();
    this.reconnectInterval = 4000;
    this.muted = localStorage.getItem('salis_sound_muted') === '1';
    this.versions = { menuVersion: null, settingsVersion: null, ordersVersion: null, offersVersion: null };
    this.pollTimer = null;

    const host = window.location.hostname || '';
    const isServerlessHost = /\.vercel\.app$/i.test(host);
    this.wsFailures = 0;

    if (!isServerlessHost) {
      this.connect();
    } else {
      this.emitLocal('connected', true);
    }
    this.startSyncPolling();
  }

  connect() {
    if (this.wsFailures >= 2) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}`;

    try {
      this.ws = new WebSocket(url);

      this.ws.onopen = () => {
        this.wsFailures = 0;
        this.emitLocal('connected', true);
      };

      this.ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.event) {
            if (payload.event === 'SETTINGS_UPDATED' && payload.data) {
              const nextJson = JSON.stringify(payload.data);
              if (nextJson === this._lastSettingsJson) return;
              this._lastSettingsJson = nextJson;
            }
            this.emitLocal(payload.event, payload.data);
          }
        } catch (_) { }
      };

      this.ws.onclose = () => {
        this.wsFailures += 1;
        if (this.wsFailures < 2) {
          setTimeout(() => this.connect(), this.reconnectInterval);
        }
      };

      this.ws.onerror = () => {
        this.wsFailures += 1;
        try { this.ws.close(); } catch (_) { }
      };
    } catch (_) {
      this.wsFailures += 1;
    }
  }

  markSettingsSynced(settings) {
    if (!settings) return;
    try {
      this._lastSettingsJson = JSON.stringify(settings);
    } catch (_) {}
  }

  startSyncPolling() {
    if (this.pollTimer) return;
    const poll = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch('/api/sync-state', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (!data || !data.success) return;

        if (this.versions.menuVersion === null) {
          this.versions.menuVersion = data.menuVersion;
          this.versions.settingsVersion = data.settingsVersion;
          this.versions.ordersVersion = data.ordersVersion;
          this.versions.offersVersion = data.offersVersion;
          return;
        }

        if (data.menuVersion !== this.versions.menuVersion) {
          this.versions.menuVersion = data.menuVersion;
          this.emitLocal('MENU_UPDATED', {});
        }
        if (data.offersVersion && data.offersVersion !== this.versions.offersVersion) {
          this.versions.offersVersion = data.offersVersion;
          this.emitLocal('OFFERS_UPDATED', {});
        }
        if (data.settingsVersion !== this.versions.settingsVersion) {
          this.versions.settingsVersion = data.settingsVersion;
          try {
            const sRes = await fetch('/api/settings', { cache: 'no-store' });
            const sData = await sRes.json();
            if (sData?.settings) {
              const nextJson = JSON.stringify(sData.settings);
              if (nextJson !== this._lastSettingsJson) {
                this._lastSettingsJson = nextJson;
                this.emitLocal('SETTINGS_UPDATED', sData.settings);
              }
            }
          } catch (_) { }
        }
        if (data.ordersVersion !== this.versions.ordersVersion) {
          this.versions.ordersVersion = data.ordersVersion;
          this.emitLocal('ORDER_STATUS_CHANGED', {});
          this.emitLocal('ORDERS_SYNC_PULSE', {});
        }
      } catch (_) { }
    };

    const scheduleNext = () => {
      const app = window.SaliSApp;
      const isUrgent = Boolean(
        app && (app.currentView === 'kds' || app.currentView === 'admin' || app.currentActiveOrder || app.trackedOrder)
      );
      const delay = isUrgent ? 3500 : 6000;
      this.pollTimer = setTimeout(async () => {
        await poll();
        scheduleNext();
      }, delay);
    };

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) poll();
    });
    window.addEventListener('focus', () => poll());
    setTimeout(() => {
      poll().finally(scheduleNext);
    }, 3500);
  }

  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event).push(callback);
  }

  emitLocal(event, data) {
    if (this.listeners.has(event)) {
      this.listeners.get(event).forEach((cb) => {
        try { cb(data); } catch (_) { }
      });
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem('salis_sound_muted', this.muted ? '1' : '0');
    return this.muted;
  }

  playChime(type = 'bell') {
    if (this.muted) return;
    const settings = window.ThemeEngine?.settings || {};
    if (type === 'waiter' || type === 'bell') {
      if (settings.waiter_sound_enabled === '0') return;
      const tone = settings.waiter_bell_tone || 'classic_bell';
      const vol = parseInt(settings.waiter_bell_volume ?? '80', 10);
      this.playBellTone(tone, Number.isFinite(vol) ? vol : 80);
      return;
    }
    this.playBellTone(type === 'alert' ? 'double_ding' : 'hotel_chime', parseInt(settings.waiter_bell_volume ?? '75', 10) || 75);
  }

  playBellTone(tone = 'classic_bell', volumePct = 80, force = false) {
    if (!force && this.muted) return;
    const gainLevel = Math.min(1, Math.max(0.02, (Number(volumePct) || 80) / 100)) * 0.35;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;

      const strike = (freq, startAt, dur, wave = 'sine', amp = gainLevel) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(freq, startAt);
        g.gain.setValueAtTime(0.0001, startAt);
        g.gain.exponentialRampToValueAtTime(amp, startAt + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(startAt);
        osc.stop(startAt + dur + 0.02);
      };

      if (tone === 'hotel_chime') {
        strike(587.33, now, 0.42, 'sine', gainLevel);
        strike(880.0, now + 0.14, 0.55, 'sine', gainLevel * 0.9);
      } else if (tone === 'double_ding') {
        strike(987.77, now, 0.25, 'triangle', gainLevel);
        strike(1318.51, now + 0.16, 0.42, 'sine', gainLevel);
      } else if (tone === 'soft_harp') {
        strike(523.25, now, 0.35, 'sine', gainLevel * 0.85);
        strike(659.25, now + 0.10, 0.38, 'sine', gainLevel * 0.85);
        strike(783.99, now + 0.20, 0.50, 'sine', gainLevel * 0.9);
      } else {
        // classic_bell: clear metallic service bell harmonic pair
        strike(1046.5, now, 0.65, 'sine', gainLevel);
        strike(2093.0, now, 0.38, 'triangle', gainLevel * 0.32);
      }
    } catch (_) { }
  }
}

window.restSocket = new RestaurantSocket();
