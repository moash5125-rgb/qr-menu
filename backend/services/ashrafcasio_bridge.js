const WebSocket = require('ws');

class AshrafcasioBridge {
  constructor(ip = '127.0.0.1', port = 8888, enabled = true) {
    this.ip = ip;
    this.port = port;
    this.enabled = enabled;
    this.ws = null;
    this.isConnected = false;
    this.reconnectTimer = null;
    this.deviceId = 'qr_menu_hub_' + Math.random().toString(36).substring(2, 8);
    this.deviceName = 'Smart QR Table System';

    if (this.enabled) {
      this.connect();
    }
  }

  connect() {
    if (!this.enabled) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const targetUrl = `ws://${this.ip}:${this.port}`;
    console.log(`[Ashrafcasio Bridge] Connecting to POS at ${targetUrl}...`);

    try {
      this.ws = new WebSocket(targetUrl);

      this.ws.on('open', () => {
        this.isConnected = true;
        console.log(`[Ashrafcasio Bridge] ✓ Connected successfully to Ashrafcasio on port ${this.port}`);

        // Send initial device announcement event matching Ashrafcasio's network_event protocol
        this.sendEvent('deviceAnnouncement', {
          mode: 'clientHall',
          app: 'QR Menu System',
          version: '1.0.0'
        });
      });

      this.ws.on('message', (data) => {
        try {
          const parsed = JSON.parse(data.toString());
          // Can handle incoming POS events here (e.g. table status changes or item stock updates)
        } catch (_) {}
      });

      this.ws.on('close', () => {
        this.isConnected = false;
        this.scheduleReconnect();
      });

      this.ws.on('error', (err) => {
        this.isConnected = false;
        // Quietly handle POS disconnects; POS might not be open yet
        this.scheduleReconnect();
      });
    } catch (e) {
      this.isConnected = false;
      this.scheduleReconnect();
    }
  }

  scheduleReconnect() {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.enabled) {
        this.connect();
      }
    }, 10000); // Try reconnecting every 10 seconds
  }

  sendEvent(eventType, payload) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }

    const eventPacket = {
      type: eventType,
      senderDeviceId: this.deviceId,
      senderDeviceName: this.deviceName,
      timestamp: new Date().toISOString(),
      payload: payload || {}
    };

    try {
      this.ws.send(JSON.stringify(eventPacket));
      return true;
    } catch (err) {
      console.error('[Ashrafcasio Bridge] Error sending event:', err.message);
      return false;
    }
  }

  /**
   * Forwards a customer order directly into Ashrafcasio POS
   */
  forwardOrder(order) {
    if (!this.isConnected) {
      return { forwarded: false, reason: 'POS offline or sync disabled' };
    }

    const success = this.sendEvent('orderCreated', {
      orderId: order.order_number,
      tableNumber: order.table_number,
      subtotal: order.subtotal,
      tax: order.tax,
      total: order.total,
      notes: order.notes,
      items: order.items,
      createdAt: order.created_at
    });

    return { forwarded: success };
  }

  updateConfig(ip, port, enabled) {
    this.ip = ip;
    this.port = port;
    this.enabled = enabled;
    if (!enabled && this.ws) {
      try { this.ws.close(); } catch (_) {}
      this.isConnected = false;
    } else if (enabled) {
      this.connect();
    }
  }

  getStatus() {
    return {
      enabled: this.enabled,
      connected: this.isConnected,
      target: `${this.ip}:${this.port}`
    };
  }
}

module.exports = AshrafcasioBridge;

