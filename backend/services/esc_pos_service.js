const net = require('node:net');

class EscPosPrinterService {
  /**
   * Sends raw buffer to thermal printer over TCP/IP socket
   * @param {string} ip Printer IP
   * @param {number} port Default 9100
   * @param {Buffer} buffer Raw ESC/POS commands
   * @returns {Promise<{success: boolean, message: string}>}
   */
  static sendRaw(ip, port = 9100, buffer) {
    return new Promise((resolve) => {
      const client = new net.Socket();
      client.setTimeout(4000);

      client.connect(port, ip, () => {
        client.write(buffer, () => {
          client.end();
          resolve({ success: true, message: `Ticket sent to ${ip}:${port}` });
        });
      });

      client.on('error', (err) => {
        client.destroy();
        resolve({ success: false, message: `Printer error: ${err.message}` });
      });

      client.on('timeout', () => {
        client.destroy();
        resolve({ success: false, message: `Printer timeout connecting to ${ip}:${port}` });
      });
    });
  }

  /**
   * Builds an ESC/POS receipt for a kitchen ticket or customer receipt
   */
  static buildOrderTicket(order, restaurantName = 'Sunlit Bistro') {
    const ESC = 0x1B;
    const GS = 0x1D;
    const parts = [];

    // Initialize printer
    parts.push(Buffer.from([ESC, 0x40]));

    // Center header
    parts.push(Buffer.from([ESC, 0x61, 0x01])); // Align center
    parts.push(Buffer.from([ESC, 0x45, 0x01])); // Bold ON
    parts.push(Buffer.from(`${restaurantName}\n`, 'utf8'));
    parts.push(Buffer.from('*** KITCHEN ORDER ***\n', 'utf8'));
    parts.push(Buffer.from([ESC, 0x45, 0x00])); // Bold OFF

    // Big Table Number
    parts.push(Buffer.from([GS, 0x21, 0x11])); // Double width + double height
    parts.push(Buffer.from(`TABLE #${order.table_number}\n`, 'utf8'));
    parts.push(Buffer.from([GS, 0x21, 0x00])); // Normal text

    // Order Info
    parts.push(Buffer.from([ESC, 0x61, 0x00])); // Align left
    parts.push(Buffer.from(`Order: ${order.order_number}\n`, 'utf8'));
    parts.push(Buffer.from(`Time:  ${new Date(order.created_at || Date.now()).toLocaleTimeString()}\n`, 'utf8'));
    parts.push(Buffer.from('--------------------------------\n', 'utf8'));

    // Items list
    if (Array.isArray(order.items)) {
      for (const item of order.items) {
        parts.push(Buffer.from([ESC, 0x45, 0x01])); // Bold
        parts.push(Buffer.from(`${item.quantity}x ${item.product_name || item.name}\n`, 'utf8'));
        parts.push(Buffer.from([ESC, 0x45, 0x00])); // Unbold

        if (item.size_name) {
          parts.push(Buffer.from(`   Size: ${item.size_name}\n`, 'utf8'));
        }
        if (item.doneness) {
          parts.push(Buffer.from(`   Temp: ${item.doneness}\n`, 'utf8'));
        }
        if (item.addons_json) {
          try {
            const addons = typeof item.addons_json === 'string' ? JSON.parse(item.addons_json) : item.addons_json;
            if (Array.isArray(addons) && addons.length > 0) {
              const addonNames = addons.map(a => typeof a === 'string' ? a : (a.name || '')).join(', ');
              parts.push(Buffer.from(`   + ${addonNames}\n`, 'utf8'));
            }
          } catch (_) {}
        }
        if (item.notes) {
          parts.push(Buffer.from(`   Note: ${item.notes}\n`, 'utf8'));
        }
        parts.push(Buffer.from('\n', 'utf8'));
      }
    }

    parts.push(Buffer.from('--------------------------------\n', 'utf8'));
    parts.push(Buffer.from(`Subtotal: $${Number(order.subtotal || 0).toFixed(2)}\n`, 'utf8'));
    parts.push(Buffer.from(`Tax (5%): $${Number(order.tax || 0).toFixed(2)}\n`, 'utf8'));
    parts.push(Buffer.from([ESC, 0x45, 0x01])); // Bold
    parts.push(Buffer.from(`TOTAL:    $${Number(order.total || 0).toFixed(2)}\n`, 'utf8'));
    parts.push(Buffer.from([ESC, 0x45, 0x00])); // Bold OFF

    // Footer & Cut
    parts.push(Buffer.from('\n\n\n', 'utf8'));
    parts.push(Buffer.from([GS, 0x56, 0x41, 0x10])); // Cut paper

    return Buffer.concat(parts);
  }
}

module.exports = EscPosPrinterService;

