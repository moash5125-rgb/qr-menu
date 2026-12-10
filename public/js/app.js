/**
 * SaliS Dine - Master Unified Single-Link SPA Controller
 * Zero reloads, zero lag, Obsidian Amber Hospitality Design System
 */

const SoundEngine = {
  ctx: null,
  enabled: true,

  init() {
    const saved = localStorage.getItem('salis_sound_enabled');
    if (saved !== null) {
      this.enabled = saved === '1';
    } else {
      const s = window.ThemeEngine?.settings;
      this.enabled = s?.sound_effects_enabled !== '0';
    }
    this.updateIcon();
  },

  getCtx() {
    if (!this.ctx && typeof AudioContext !== 'undefined') {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  },

  toggle() {
    this.enabled = !this.enabled;
    localStorage.setItem('salis_sound_enabled', this.enabled ? '1' : '0');
    this.updateIcon();
    if (this.enabled) this.playTap();
    if (window.SaliSApp) {
      window.SaliSApp.toast(this.enabled ? 'تم تفعيل الأصوات التفاعلية 🔔' : 'تم كتم الأصوات 🔕', 'info');
    }
    return this.enabled;
  },

  updateIcon() {
    document.querySelectorAll('.sound-toggle-icon').forEach((icon) => {
      icon.textContent = this.enabled ? 'volume_up' : 'volume_off';
    });
  },

  playTap() {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      if (!c) return;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, c.currentTime);
      osc.frequency.exponentialRampToValueAtTime(140, c.currentTime + 0.04);
      gain.gain.setValueAtTime(0.08, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.04);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start();
      osc.stop(c.currentTime + 0.045);
    } catch (_) {}
  },

  playAddToCart() {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      if (!c) return;
      const now = c.currentTime;
      [587.33, 880.00].forEach((freq, i) => {
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.05);
        gain.gain.setValueAtTime(0.12, now + i * 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.22);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(now + i * 0.05);
        osc.stop(now + i * 0.05 + 0.23);
      });
    } catch (_) {}
  },

  playTab() {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      if (!c) return;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, c.currentTime);
      osc.frequency.exponentialRampToValueAtTime(660, c.currentTime + 0.06);
      gain.gain.setValueAtTime(0.06, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.07);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start();
      osc.stop(c.currentTime + 0.075);
    } catch (_) {}
  },

  playOrderSuccess() {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      if (!c) return;
      const now = c.currentTime;
      [523.25, 659.25, 783.99, 1046.50].forEach((freq, i) => {
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.08);
        gain.gain.setValueAtTime(0.15, now + i * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.45);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 0.46);
      });
    } catch (_) {}
  },

  playPageFlip() {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      if (!c) return;
      const duration = 0.16;
      const bufferSize = Math.floor(c.sampleRate * duration);
      const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
      }
      const noise = c.createBufferSource();
      noise.buffer = buffer;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(650, c.currentTime);
      filter.Q.setValueAtTime(1.8, c.currentTime);
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.08, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      noise.start();
    } catch (_) {}
  }
};
window.SoundEngine = SoundEngine;

/* ==========================================================================
   PARTICLE FX (CELEBRATORY CANVAS CONFETTI)
   ========================================================================== */
const ParticleFx = {
  fireCelebration(x, y) {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
    if (typeof window.confetti === 'function') {
      try {
        window.confetti({
          particleCount: 55,
          spread: 72,
          origin: {
            x: x ? Math.min(0.95, Math.max(0.05, x / (window.innerWidth || 1))) : 0.5,
            y: y ? Math.min(0.9, Math.max(0.1, y / (window.innerHeight || 1))) : 0.6
          },
          colors: ['#ff7a00', '#ffd166', '#10b981', '#ffffff']
        });
        return;
      } catch (_) {}
    }
    const canvas = document.getElementById('salisConfettiCanvas');
    if (!canvas) return;
    canvas.classList.remove('hidden');
    const ctx = canvas.getContext('2d');
    const width = canvas.width = window.innerWidth;
    const height = canvas.height = window.innerHeight;

    const colors = ['#ff7a00', '#ffd166', '#06d6a0', '#118ab2', '#ef476f', '#ffffff'];
    const particles = [];
    const originX = x || width / 2;
    const originY = y || height / 2;

    for (let i = 0; i < 65; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 9 + 4;
      particles.push({
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2,
        size: Math.random() * 6 + 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        alpha: 1,
        decay: Math.random() * 0.02 + 0.015,
        tilt: Math.random() * 10,
        tiltSpeed: Math.random() * 0.2 - 0.1
      });
    }

    let animId;
    const render = () => {
      ctx.clearRect(0, 0, width, height);
      let active = 0;
      particles.forEach((p) => {
        if (p.alpha <= 0) return;
        active++;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.22;
        p.alpha -= p.decay;
        p.tilt += p.tiltSpeed;

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.tilt);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
        ctx.restore();
      });

      if (active > 0) {
        animId = requestAnimationFrame(render);
      } else {
        cancelAnimationFrame(animId);
        ctx.clearRect(0, 0, width, height);
        canvas.classList.add('hidden');
      }
    };
    render();
  }
};
window.ParticleFx = ParticleFx;

/* ==========================================================================
   ATMOSPHERE CANVAS ENGINE (FLOATING GOURMET LINE-ART & WARM AMBER BOKEH)
   ========================================================================== */
const AtmosphereCanvasEngine = {
  init() {},
  loop() {}
};
window.AtmosphereCanvasEngine = AtmosphereCanvasEngine;

const SaliSApp = {
  currentView: 'menu',
  pendingStaffView: null,
  isStaffUnlocked: false,
  tableNumber: '',
  qrMode: 'none', // 'table' | 'takeaway' | 'none'
  menuData: [],
  allProducts: [],
  activeCategory: 'all',
  activeDietary: 'all',
  searchQuery: '',
  menuLayout: 'grid', // 'grid' | 'list'
  cart: [],
  activeProduct: null,
  customizerQty: 1,
  selectedDoneness: '',
  selectedOptionMap: new Map(),
  checkoutOrderType: 'dine_in',
  checkoutPaymentMethod: 'cash',
  cartTab: 'quick',
  trackerTab: 'stages',
  currentActiveOrder: null,
  trackedOrder: null,
  trackedEditItems: [],
  myOrderNumbers: [],
  lastPlacedOrderNumber: '',
  appliedCoupon: null,
  isSubmittingOrder: false,
  searchTimer: null,
  showCart: true,
  welcomeActive: false,
  welcomeDismissed: false,
  welcomeScrollHandler: null,
  heroActive: false,
  heroDismissed: false,

  init() {
    const params = new URLSearchParams(window.location.search);
    const urlMode = (params.get('mode') || '').trim().toLowerCase();
    const urlTable = (params.get('table') || '').trim();

    if (urlMode === 'takeaway' || urlTable.toLowerCase() === 'takeaway') {
      this.tableNumber = 'takeaway';
      this.qrMode = 'takeaway';
      this.isQrLocked = true;
      sessionStorage.setItem('customer_table', 'takeaway');
      sessionStorage.setItem('salis_qr_mode', 'takeaway');
      sessionStorage.setItem('salis_qr_locked', '1');
    } else if (urlTable && urlTable.toLowerCase() !== 'online') {
      this.tableNumber = String(urlTable);
      this.qrMode = 'table';
      this.isQrLocked = true;
      sessionStorage.setItem('customer_table', this.tableNumber);
      sessionStorage.setItem('salis_qr_mode', 'table');
      sessionStorage.setItem('salis_qr_locked', '1');
    } else if (urlTable.toLowerCase() === 'online') {
      this.tableNumber = '';
      this.qrMode = 'none';
      this.isQrLocked = false;
      sessionStorage.removeItem('customer_table');
      sessionStorage.removeItem('salis_qr_mode');
      sessionStorage.removeItem('salis_qr_locked');
    } else {
      this.tableNumber = sessionStorage.getItem('customer_table') || '';
      const savedMode = sessionStorage.getItem('salis_qr_mode') || '';
      this.isQrLocked = sessionStorage.getItem('salis_qr_locked') === '1';
      if (savedMode === 'takeaway' || this.tableNumber === 'takeaway') {
        this.qrMode = 'takeaway';
        this.tableNumber = 'takeaway';
      } else if (savedMode === 'table' && this.tableNumber) {
        this.qrMode = 'table';
      } else {
        this.qrMode = 'none';
        this.isQrLocked = false;
      }
    }

    try {
      const savedCart = localStorage.getItem('salis_cart');
      if (savedCart) this.cart = JSON.parse(savedCart) || [];
    } catch (_) { this.cart = []; }

    try {
      const savedOrders = localStorage.getItem('salis_my_orders');
      if (savedOrders) this.myOrderNumbers = JSON.parse(savedOrders) || [];
    } catch (_) { this.myOrderNumbers = []; }

    this.bindGlobalControls();
    this.bindWebSockets();
    this.updateStaffUiState();
    this.updateTableLabels();

    const savedLayout = localStorage.getItem('salis_menu_layout');
    if (savedLayout === 'list') {
      this.menuLayout = 'list';
    } else if (savedLayout === 'grid') {
      this.menuLayout = 'grid';
    } else {
      const defLayout = window.ThemeEngine?.settings?.menu_view_layout;
      this.menuLayout = defLayout === 'list' ? 'list' : 'grid';
    }

    this.renderCart();
    this.initWelcomeExperience();
    this.loadMenu();
    this.initTurntableInteraction();
    this.initSignatureOffers();
    this.loadOffers();
    this.applySettingsState(window.ThemeEngine?.settings || {});

    // Defer bottom-of-page guest wall & background staff auth check so customer menu paints cleanly
    const idleRun = window.requestIdleCallback || ((fn) => setTimeout(fn, 450));
    idleRun(() => this.loadGuestMoments());

    window.addEventListener('settingsLoaded', () => {
      const st = window.ThemeEngine?.settings || {};
      if (!localStorage.getItem('salis_menu_layout') && st.menu_view_layout) {
        this.menuLayout = st.menu_view_layout === 'list' ? 'list' : 'grid';
      }
      this.applySettingsState(st);
      this.updateLayoutToggleButtons();
      this.renderDishes();
      this.syncHeroModeVisibility();
    });

    window.addEventListener('themeChanged', () => {
      this._lastProgress = -1;
      this.handleContinuousScroll();
      if (this.currentView === 'admin' && window.AdminController) {
        window.AdminController.syncAppearanceForm(window.ThemeEngine?.settings || {});
      }
    });

    const hashView = (window.location.hash || '#menu').replace('#', '').toLowerCase();
    const initialView = ['menu', 'memories', 'arcade', 'admin', 'kds'].includes(hashView) ? hashView : 'menu';
    if (initialView === 'kds' || initialView === 'admin') {
      this.checkAdminSession().then(() => {
        if (!this.isStaffUnlocked) {
          this.pendingStaffView = initialView;
          this.switchView('menu', false);
          this.openStaffPinModal();
        } else {
          this.switchView(initialView, false);
        }
      });
    } else {
      this.switchView(initialView, false);
      if (this.tableNumber && this.tableNumber !== 'takeaway') {
        this.checkActiveTableOrder();
      } else if (this.myOrderNumbers.length) {
        this.refreshLatestTrackedOrder(true);
      }
      this.updateTrackOrderHeaderBadge();
      setTimeout(() => this.checkAdminSession(), 1500);
    }

    window.addEventListener('hashchange', () => {
      const v = (window.location.hash || '#menu').replace('#', '').toLowerCase();
      if (['menu', 'memories', 'arcade', 'admin', 'kds'].includes(v) && v !== this.currentView) {
        this.switchView(v, false);
      }
    });

    this.startClock();
  },

  startClock() {
    const tick = () => {
      const d = new Date();
      const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const el = document.getElementById('headerLiveClock');
      if (el) el.textContent = timeStr;
      const sideEl = document.getElementById('sidebarLiveClock');
      if (sideEl) sideEl.textContent = timeStr;
    };
    tick();
    setInterval(tick, 30000);
  },

  bindGlobalControls() {
    // Ctrl+K / Cmd+K focus search
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (this.currentView !== 'menu') this.switchView('menu');
        document.getElementById('dishSearchInput')?.focus();
      }
    });

    // Debounced search (protected against browser password/port autofill)
    const searchInp = document.getElementById('dishSearchInput');
    const clearBtn = document.getElementById('clearSearchBtn');
    if (searchInp) {
      searchInp.value = '';
      this.searchQuery = '';
      setTimeout(() => {
        if (document.activeElement !== searchInp && searchInp.value && /^\d{2,5}$/.test(searchInp.value.trim())) {
          searchInp.value = '';
          this.searchQuery = '';
          clearBtn?.classList.add('hidden');
          this.renderDishes();
        }
      }, 450);
      searchInp.addEventListener('input', (e) => {
        const val = e.target.value;
        clearBtn?.classList.toggle('hidden', !val);
        clearTimeout(this.searchTimer);
        this.searchTimer = setTimeout(() => {
          this.searchQuery = val.trim();
          this.renderDishes();
        }, 150);
      });
    }
    if (clearBtn) {
      clearBtn.onclick = () => {
        if (searchInp) searchInp.value = '';
        clearBtn.classList.add('hidden');
        this.searchQuery = '';
        this.renderDishes();
      };
    }

    // Unified instant bilingual toggle (zero flicker, full page coverage)
    document.querySelectorAll('#langToggleBtn, #sidebarLangToggleBtn, .lang-toggle-btn').forEach((btn) => {
      btn.onclick = () => this.toggleLanguage();
    });

    // Block touch scroll bleed through drawer/sidebar & modal backdrops on mobile iOS/Android
    ['salisCartBackdrop', 'salisSidebarBackdrop'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('touchmove', (ev) => ev.preventDefault(), { passive: false });
      }
    });
    document.querySelectorAll('[id$="Modal"]').forEach((modalEl) => {
      modalEl.addEventListener('touchmove', (ev) => {
        if (ev.target === modalEl) ev.preventDefault();
      }, { passive: false });
    });

    // Staff PIN Enter key
    const pinInp = document.getElementById('staffPinInput');
    if (pinInp) {
      pinInp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') this.submitStaffPin();
      });
    }

    // Customizer qty controls
    const qtyPlus = document.getElementById('modalQtyPlus');
    const qtyMinus = document.getElementById('modalQtyMinus');
    if (qtyPlus) qtyPlus.onclick = () => { this.customizerQty++; this.syncCustomizerModalTotals(); };
    if (qtyMinus) qtyMinus.onclick = () => { if (this.customizerQty > 1) { this.customizerQty--; this.syncCustomizerModalTotals(); } };
    const addBtn = document.getElementById('modalAddToCartBtn');
    if (addBtn) addBtn.onclick = () => this.confirmAddFromCustomizer();

    // Horizontal Shift+wheel glide on categories rail (never trap normal vertical page scroll)
    const catRail = document.getElementById('categorySlider');
    if (catRail) {
      catRail.addEventListener('wheel', (e) => {
        if (e.shiftKey && Math.abs(e.deltaY) > 0) {
          e.preventDefault();
          catRail.scrollBy({ left: e.deltaY * 1.5, behavior: 'smooth' });
        }
      }, { passive: false });
    }

    // Stealth Brand Logo 10-tap gate (navbar, side rail, mobile header — zero visual clickable cues)
    document.querySelectorAll('[data-brand-mark]').forEach((el) => {
      if (el._stealthBound) return;
      el._stealthBound = true;
      el.addEventListener('click', (e) => {
        this.handleBrandLogoTap(e);
      });
    });
  },

  bindWebSockets() {
    if (!window.restSocket) return;
    window.restSocket.on('MENU_UPDATED', () => {
      this.loadMenu();
      if (this.currentView === 'admin') window.AdminController?.loadAdminData();
    });
    window.restSocket.on('OFFERS_UPDATED', () => {
      this.loadOffers();
      if (this.currentView === 'admin') window.AdminController?.loadOffers?.();
    });
    window.restSocket.on('GUEST_MOMENT_ADDED', () => {
      this.loadGuestMoments();
      if (this.currentView === 'admin') window.AdminController?.loadAdminMemories?.();
    });
    window.restSocket.on('GUEST_MOMENT_LIKED', (payload) => {
      if (!payload?.id) return;
      const counterEl = document.getElementById(`momentLikes_${payload.id}`);
      if (counterEl && Number.isFinite(Number(payload.likes_count))) {
        counterEl.textContent = String(payload.likes_count);
      }
    });
    window.restSocket.on('GUEST_MOMENT_DELETED', (payload) => {
      if (payload?.id) {
        this.guestMoments = (this.guestMoments || []).filter((m) => Number(m.id) !== Number(payload.id));
        this.renderGuestMoments();
      }
      if (this.currentView === 'admin') window.AdminController?.loadAdminMemories?.();
    });
    window.restSocket.on('SETTINGS_UPDATED', (s) => {
      this.handleLiveSettingsSync(s, { applyServerTheme: true });
    });
    window.restSocket.on('NEW_ORDER', (order) => {
      if (order && String(order.table_number) === String(this.tableNumber)) {
        this.checkActiveTableOrder();
      }
      const inMise = this.currentView === 'kds' || (this.currentView === 'admin' && window.AdminController?.activeTab === 'kitchen');
      if (inMise) {
        window.MiseController?.fetchOrders();
        window.restSocket.playChime('waiter');
      }
    });
    window.restSocket.on('ORDER_STATUS_CHANGED', (order) => {
      if (order && (String(order.table_number) === String(this.tableNumber) || (this.currentActiveOrder && order.id === this.currentActiveOrder.id) || (this.trackedOrder && order.id === this.trackedOrder.id))) {
        this.checkActiveTableOrder();
        this.refreshLatestTrackedOrder(false);
        window.restSocket.playChime('bell');
      }
      const inMise = this.currentView === 'kds' || (this.currentView === 'admin' && window.AdminController?.activeTab === 'kitchen');
      if (inMise) window.MiseController?.fetchOrders();
      if (this.currentView === 'admin') window.AdminController?.loadReports?.();
    });
    window.restSocket.on('ORDERS_SYNC_PULSE', () => {
      if (this.currentActiveOrder || this.trackedOrder || this.myOrderNumbers.length) {
        this.refreshLatestTrackedOrder(true);
      }
      if (this.tableNumber && this.tableNumber !== 'takeaway') {
        this.checkActiveTableOrder();
      }
      const inMise = this.currentView === 'kds' || (this.currentView === 'admin' && window.AdminController?.activeTab === 'kitchen');
      if (inMise) window.MiseController?.fetchOrders();
    });
    window.restSocket.on('ORDER_EDIT_REQUESTED', () => {
      const inMise = this.currentView === 'kds' || (this.currentView === 'admin' && window.AdminController?.activeTab === 'kitchen');
      if (inMise) {
        window.MiseController?.fetchOrders();
        window.restSocket.playChime('alert');
      }
    });
    window.restSocket.on('ORDER_CHAT_MESSAGE', (payload) => {
      if (this.trackedOrder && payload && payload.order_id === this.trackedOrder.id) {
        this.refreshLatestTrackedOrder(false);
      }
      const inMise = this.currentView === 'kds' || (this.currentView === 'admin' && window.AdminController?.activeTab === 'kitchen');
      if (inMise) {
        window.MiseController?.fetchOrders();
        if (payload?.message?.sender === 'customer') window.restSocket.playChime('alert');
      }
    });
    window.restSocket.on('WAITER_CALLED', () => {
      const inMise = this.currentView === 'kds' || (this.currentView === 'admin' && window.AdminController?.activeTab === 'kitchen');
      if (inMise) {
        window.MiseController?.fetchWaiterCalls();
        window.restSocket.playChime('waiter');
      }
    });
    window.restSocket.on('WAITER_CALL_ACKED', () => {
      const inMise = this.currentView === 'kds' || (this.currentView === 'admin' && window.AdminController?.activeTab === 'kitchen');
      if (inMise) window.MiseController?.fetchWaiterCalls();
    });
  },

  handleLiveSettingsSync(s, opts = {}) {
    const nextSettings = s || window.ThemeEngine?.settings || {};
    const prevSt = this._lastSettingsStructSig || '';
    const nextSt = JSON.stringify([
      nextSettings.show_cart,
      nextSettings.currency,
      nextSettings.currency_ar,
      nextSettings.menu_view_layout,
      nextSettings.offers_enabled
    ]);
    this._lastSettingsStructSig = nextSt;

    window.ThemeEngine?.applyBrandingSettings(nextSettings, {
      broadcast: false,
      applyServerTheme: Boolean(opts.applyServerTheme)
    });
    this.applySettingsState(nextSettings);

    if (prevSt && prevSt !== nextSt) {
      if (!localStorage.getItem('salis_menu_layout') && nextSettings.menu_view_layout) {
        this.menuLayout = nextSettings.menu_view_layout === 'list' ? 'list' : 'grid';
      }
      this.renderDishes();
      this.renderCart();
      this.renderSignatureOffer();
    }
    this.syncHeroModeVisibility();
    if (this.currentView === 'admin' && window.AdminController) {
      window.AdminController.syncAppearanceForm(window.ThemeEngine?.settings || nextSettings);
    }
  },

  toggleThemeMode() {
    if (this.currentView === 'admin' && this.isStaffUnlocked && window.AdminController?.setThemeColorMode) {
      const next = (window.ThemeEngine?.theme || 'dark') === 'dark' ? 'light' : 'dark';
      window.AdminController.setThemeColorMode(next);
      return;
    }
    window.ThemeEngine?.toggleTheme();
  },

  // ================= UNIFIED SINGLE-LINK ROUTER ================= //
  switchView(view, updateHash = true) {
    if ((view === 'admin' || view === 'kds') && !this.isStaffUnlocked) {
      view = 'menu';
      updateHash = true;
    }

    if (this.currentView === 'arcade') window.ArcadeController?.onLeave();
    if (this.currentView === 'kds' || this.currentView === 'admin') window.MiseController?.onLeave();

    this.currentView = view;
    if (updateHash && window.location.hash !== `#${view}`) {
      history.replaceState(null, '', `#${view}`);
    }

    const isStaffScreen = view === 'admin' || view === 'kds';
    document.body.classList.toggle('staff-screen-active', isStaffScreen);

    document.querySelectorAll('.spa-view').forEach((sec) => {
      sec.classList.toggle('hidden', sec.id !== `view-${view}`);
    });

    this._cancelSmoothWheel?.();
    window.scrollTo({ top: 0, behavior: 'instant' });
    this._lastProgress = -1;
    this._lastHeroVisible = null;
    window.SalisThreeStage?.configure?.(window.ThemeEngine?.settings || {}, view);
    this.syncHeroModeVisibility();
    this.toggleSidebar(false);
    this.updateStaffUiState();

    // Update rail & top bar active highlights
    document.querySelectorAll('[data-nav-view]').forEach((el) => {
      const act = el.dataset.navView === view;
      el.classList.toggle('bg-primary-container', act);
      el.classList.toggle('text-on-primary-container', act);
      el.classList.toggle('font-bold', act);
      el.classList.toggle('text-on-surface-variant', !act);
    });

    // Mobile cart dock only on menu view when cart enabled and items exist
    const mobBar = document.getElementById('mobileFloatingCartBar');
    if (mobBar) {
      const showMob = (view === 'menu') && this.showCart && (this.cart || []).length > 0 && !document.body.classList.contains('hero-visible');
      mobBar.classList.toggle('hidden', !showMob);
    }

    if (view === 'menu') {
      requestAnimationFrame(() => {
        this._measureHeroDist?.();
        this._lastProgress = -1;
        this.handleContinuousScroll(true);
      });
    }

    if (view === 'memories') this.renderGuestMoments();
    if (view === 'arcade') window.ArcadeController?.onEnter();
    if (view === 'admin') window.AdminController?.onEnter();
    if (view === 'kds') window.KdsController?.onEnter();
  },

  previewTableInSpa(tableNum) {
    this.qrMode = 'table';
    this.isQrLocked = true;
    sessionStorage.setItem('salis_qr_mode', 'table');
    sessionStorage.setItem('salis_qr_locked', '1');
    this.setCustomerTable(tableNum);
    this.switchView('menu');
    this.toast(`تم تفعيل معاينة الطاولة #${tableNum} ✓`, 'info', true);
  },

  previewTakeawayInSpa() {
    this.qrMode = 'takeaway';
    this.isQrLocked = true;
    this.tableNumber = 'takeaway';
    sessionStorage.setItem('customer_table', 'takeaway');
    sessionStorage.setItem('salis_qr_mode', 'takeaway');
    sessionStorage.setItem('salis_qr_locked', '1');
    this.updateTableLabels();
    this.syncWelcomeExperience();
    this.switchView('menu');
    this.toast('تم تفعيل معاينة شاشة التيك أواي ✓', 'info', true);
  },

  // ================= SERVER-ENFORCED ADMIN AUTH ================= //
  async checkAdminSession() {
    try {
      const res = await fetch('/api/admin/session');
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) {
        throw new Error(`استجابة غير متوقعة من السيرفر (${res.status}) — يرجى إعادة المحاولة`);
      }
      const data = await res.json();
      this.isStaffUnlocked = Boolean(data.success && data.authenticated);
    } catch (_) {
      this.isStaffUnlocked = false;
    }
    this.updateStaffUiState();
    return this.isStaffUnlocked;
  },

  handleStaffButtonClick() {
    if (this.isStaffUnlocked) {
      this.lockStaffMode();
    }
  },

  sidebarLogoTaps: 0,
  sidebarLogoTimer: null,
  handleBrandLogoTap(e) {
    if (e) e.stopPropagation();
    this.sidebarLogoTaps = (this.sidebarLogoTaps || 0) + 1;
    clearTimeout(this.sidebarLogoTimer);

    if (this.sidebarLogoTaps >= 10) {
      this.sidebarLogoTaps = 0;
      this.toggleSidebar(false);
      if (this.isStaffUnlocked) {
        this.switchView('admin');
      } else {
        this.pendingStaffView = 'admin';
        this.openStaffPinModal();
      }
      return;
    }

    this.sidebarLogoTimer = setTimeout(() => {
      this.sidebarLogoTaps = 0;
    }, 3500);
  },

  openStaffPinModal() {
    this.dismissHeroCover();
    const err = document.getElementById('staffPinError');
    const inp = document.getElementById('staffPinInput');
    if (err) err.classList.add('hidden');
    if (inp) { inp.value = ''; inp.type = 'password'; }
    document.getElementById('staffPinModal')?.classList.remove('hidden');
    this.syncBodyScrollLock();
    setTimeout(() => inp?.focus(), 150);
  },

  closeStaffPinModal() {
    document.getElementById('staffPinModal')?.classList.add('hidden');
    this.syncBodyScrollLock();
    this.pendingStaffView = null;
  },

  async submitStaffPin() {
    const inp = document.getElementById('staffPinInput');
    const err = document.getElementById('staffPinError');
    const btn = document.getElementById('staffPinSubmitBtn');
    const pass = (inp?.value || '').trim();

    if (!pass) {
      if (err) { err.textContent = 'يرجى إدخال كلمة المرور'; err.classList.remove('hidden'); }
      return;
    }

    if (btn) btn.disabled = true;
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: pass })
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) {
        throw new Error(`استجابة غير متوقعة من السيرفر (${res.status}) — يرجى إعادة المحاولة`);
      }
      const data = await res.json();
      if (data.success) {
        this.isStaffUnlocked = true;
        this.updateStaffUiState();
        const dest = this.pendingStaffView || 'admin';
        this.closeStaffPinModal();
        this.switchView(dest);
        this.toast('تم تفعيل صلاحية الإدارة والمطبخ ✓', 'success');
      } else {
        if (err) { err.textContent = data.error || 'كلمة المرور غير صحيحة'; err.classList.remove('hidden'); }
      }
    } catch (_) {
      if (err) { err.textContent = 'تعذر الاتصال بالسيرفر'; err.classList.remove('hidden'); }
    } finally {
      if (btn) btn.disabled = false;
    }
  },

  async lockStaffMode() {
    try { await fetch('/api/admin/logout', { method: 'POST' }); } catch (_) { }
    this.isStaffUnlocked = false;
    this.updateStaffUiState();
    if (this.currentView === 'admin' || this.currentView === 'kds') {
      this.switchView('menu');
    }
    this.toast('تم قفل وضع الإدارة والعودة لوضع الضيف', 'info');
  },

  updateStaffUiState() {
    document.querySelectorAll('.staff-only-nav').forEach((el) => {
      el.classList.toggle('hidden', !this.isStaffUnlocked);
    });
    const icons = document.querySelectorAll('#staffBtnIcon, #sidebarStaffIcon');
    icons.forEach((ic) => { ic.textContent = this.isStaffUnlocked ? 'lock_open' : 'lock'; });
    const lbls = document.querySelectorAll('#staffBtnLabel, #sidebarStaffLabel');
    const txt = this.isStaffUnlocked ? (window.I18N?.t('lock_staff') || 'Lock Staff') : (window.I18N?.t('staff_pin') || 'Staff PIN');
    lbls.forEach((lb) => { lb.textContent = txt; });
  },

  // ================= TABLE PICKER & WAITER ================= //
  updateTableLabels() {
    const isAr = window.I18N?.currentLang === 'ar';
    const headerLabel = document.getElementById('headerTableLabel');
    const headerZone = document.getElementById('headerTableZone');
    const sidebarLabel = document.getElementById('sidebarTableLabel');
    const sidebarZone = document.getElementById('sidebarTableZone');
    const billSubtitle = document.getElementById('billTableSubtitle');
    const mobTbl = document.getElementById('mobileCartTableLabel');

    let lbl = '';
    let zone = '';
    let billSub = '';
    let mob = '';

    if (!this.tableNumber) {
      lbl = isAr ? 'طلب أونلاين' : 'Online Order';
      zone = isAr ? 'تصفح المنيو' : 'Delivery / Pickup';
      billSub = isAr ? 'طلب أونلاين (توصيل / استلام)' : 'Online Order';
      mob = isAr ? 'أونلاين' : 'Online';
    } else if (this.tableNumber === 'takeaway') {
      lbl = isAr ? 'تيك أواي 🛍️' : 'Takeaway 🛍️';
      zone = isAr ? 'استلام ذاتي' : 'Pickup';
      billSub = isAr ? 'طلب خارجي (تيك أواي)' : 'Takeaway Order';
      mob = isAr ? 'تيك أواي' : 'Takeaway';
    } else {
      lbl = isAr ? `طاولة #${this.tableNumber}` : `Table #${this.tableNumber}`;
      zone = isAr ? 'الصالة الرئيسية' : 'Main Lounge';
      billSub = isAr ? `طاولة #${this.tableNumber} • الصالة` : `Table #${this.tableNumber} • Dining Hall`;
      mob = isAr ? `طاولة #${this.tableNumber}` : `Table #${this.tableNumber}`;
    }

    if (headerLabel) headerLabel.textContent = lbl;
    if (headerZone) headerZone.textContent = zone;
    if (sidebarLabel) sidebarLabel.textContent = lbl;
    if (sidebarZone) sidebarZone.textContent = zone;
    if (billSubtitle) billSubtitle.textContent = billSub;
    if (mobTbl) mobTbl.textContent = mob;
  },

  async openTablePickerModal() {
    const modal = document.getElementById('tablePickerModal');
    const grid = document.getElementById('tablePickerGrid');
    if (!modal || !grid) return;
    modal.classList.remove('hidden');
    this.syncBodyScrollLock();
    const isAr = window.I18N?.currentLang === 'ar';
    grid.innerHTML = `<div class="col-span-4 text-center py-4 text-xs text-on-surface-variant">${isAr ? 'جاري تحميل الطاولات...' : 'Loading tables...'}</div>`;

    let tables = [];
    try {
      const res = await fetch('/api/tables');
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();
      if (data.success && data.tables?.length) tables = data.tables;
    } catch (_) { }

    if (!tables.length) {
      tables = Array.from({ length: 16 }, (_, i) => ({ table_number: String(i + 1).padStart(2, '0'), hall_name_ar: 'الصالة الرئيسية', hall_name: 'Main Lounge' }));
    }

    const frag = document.createDocumentFragment();
    tables.forEach((t) => {
      const num = String(t.table_number);
      const selected = String(this.tableNumber) === num;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `py-3 px-2 rounded-xl flex flex-col items-center justify-center transition-colors hairline ${selected ? 'bg-primary-container text-on-primary-container font-bold' : 'bg-surface-container hover:bg-surface-container-high text-on-surface'
        }`;
      const hallTxt = isAr ? (t.hall_name_ar || t.hall_name || 'صالة') : (t.hall_name || t.hall_name_ar || 'Lounge');
      btn.innerHTML = `<span class="text-sm font-black tabular-nums">#${num}</span><span class="text-[10px] opacity-75 truncate max-w-full">${hallTxt}</span>`;
      btn.onclick = () => this.setCustomerTable(num);
      frag.appendChild(btn);
    });
    grid.innerHTML = '';
    grid.appendChild(frag);
  },

  closeTablePickerModal() {
    document.getElementById('tablePickerModal')?.classList.add('hidden');
    this.syncBodyScrollLock();
  },

  setCustomerTable(num) {
    const clean = String(num || '').trim();
    this.tableNumber = clean;
    if (clean === 'takeaway') {
      this.qrMode = 'takeaway';
      sessionStorage.setItem('salis_qr_mode', 'takeaway');
    } else if (clean) {
      this.qrMode = 'table';
      sessionStorage.setItem('salis_qr_mode', 'table');
    } else {
      this.qrMode = 'none';
      sessionStorage.removeItem('salis_qr_mode');
    }
    sessionStorage.setItem('customer_table', this.tableNumber);
    const quickTblInp = document.getElementById('cartQuickTableInput');
    if (quickTblInp) quickTblInp.value = clean && clean !== 'takeaway' ? clean : '';
    if (clean === 'takeaway') this.setFastOrderType('takeaway');
    else if (clean) this.setFastOrderType('dine_in');
    this.updateTableLabels();
    this.syncWelcomeExperience();
    this.syncFastCartControls?.();
    this.closeTablePickerModal();
    if (clean && clean !== 'takeaway') this.checkActiveTableOrder();
  },

  // ================= LUXURY HERO COVER & SOLID/GLASS MODE ================= //
  initHeroCover() {
    this.syncHeroModeVisibility();
    this.syncHeroCover();
    this.initHeroContinuousScroll();
  },

  syncHeroModeVisibility() {
    const st = window.ThemeEngine?.settings || {};
    const isGlass = window.ThemeEngine?.isGlassMode?.() ?? false;
    const heroPreset = st.hero_preset || 'dahab';
    const useCustomBg = st.bg_use_custom === '1' && Boolean((st.bg_image_url || '').trim());
    const isLegacyStaticBg = heroPreset === 'dahab' && useCustomBg;
    const isStaffScreen = this.currentView === 'admin' || this.currentView === 'kds';
    const isCustomerMenu = this.currentView === 'menu';
    const hero = document.getElementById('salisHeroJourney') || document.getElementById('salisHeroCover');
    const bgStage = document.getElementById('salisBgStage');
    const stickyStage = document.getElementById('journeyStickyStage');
    const showHero = isGlass && !isLegacyStaticBg && isCustomerMenu && !this.heroDismissed;

    this.heroActive = showHero;
    if (hero) {
      hero.classList.toggle('hidden', !showHero);
    }
    if (bgStage) {
      bgStage.classList.toggle('hidden', !isGlass || isStaffScreen);
    }
    if (stickyStage) {
      stickyStage.style.visibility = showHero ? 'visible' : '';
      stickyStage.style.opacity = showHero ? '1' : '';
    }
    document.body.classList.toggle('hero-active', showHero);

    if (showHero && hero && this._scrollRefs) {
      this._measureHeroDist?.();
      const vh = this._scrollRefs.stickyStage?.offsetHeight || window.innerHeight || 800;
      if (hero.offsetHeight > vh) {
        this._heroScrollDist = hero.offsetHeight - vh;
      }
    }
    this._lastProgress = -1;
    this._lastHeroVisible = null;
    this.handleContinuousScroll(true);
  },

  _bindSmoothWheelScroll() {
    // Native scrolling kept 100% raw & immediate from pixel 0 (zero wheel hijacking or double-lerp)
    this._cancelSmoothWheel = () => {};
  },

  initHeroContinuousScroll() {
    if (this._continuousScrollBound) return;
    this._continuousScrollBound = true;
    this._bindSmoothWheelScroll();

    this._scrollRefs = {
      journeySection: document.getElementById('salisHeroJourney') || document.getElementById('salisHeroCover'),
      stickyStage: document.getElementById('journeyStickyStage'),
      mobBar: document.getElementById('mobileFloatingCartBar'),
      slideNav: document.getElementById('salisSlideNavbar'),
      progressBar: document.getElementById('heroJourneyProgressBar'),
      imgStreet: document.getElementById('journeyImgStreet'),
      imgBoardwalk: document.getElementById('journeyImgBoardwalk'),
      imgFacade: document.getElementById('journeyImgFacade'),
      customWrap: document.getElementById('salisBgCustomWrap'),
      dimLayer: document.getElementById('salisBgDimLayer'),
      cardStreet: document.getElementById('journeyCardStreet'),
      cardBoardwalk: document.getElementById('journeyCardBoardwalk'),
      cardFacade: document.getElementById('journeyCardFacade')
    };

    // Eagerly decode entrance frames off the main interaction path so the first swipe never stutters
    [this._scrollRefs.imgStreet, this._scrollRefs.imgBoardwalk, this._scrollRefs.imgFacade].forEach((img) => {
      if (img && typeof img.decode === 'function') {
        img.decode().catch(() => {});
      }
    });

    const measure = (force = false) => {
      const r = this._scrollRefs;
      const winW = window.innerWidth || 375;
      const winH = window.innerHeight || 800;
      if (!force && this._heroScrollDist && this._lastWinW && this._lastWinH &&
          Math.abs(winW - this._lastWinW) <= 40 && Math.abs(winH - this._lastWinH) <= 110) {
        return;
      }
      this._lastWinW = winW;
      this._lastWinH = winH;
      if (!r.journeySection || r.journeySection.classList.contains('hidden')) return;
      const vh = r.stickyStage?.offsetHeight || winH;
      const totalH = r.journeySection.offsetHeight;
      if (totalH > vh) {
        this._heroScrollDist = totalH - vh;
      }
    };
    this._measureHeroDist = () => measure(true);
    measure(true);
    window.addEventListener('resize', () => measure(false), { passive: true });
    window.addEventListener('orientationchange', () => setTimeout(() => { measure(true); window.ScrollTrigger?.refresh?.(); }, 220), { passive: true });

    // Use GSAP ScrollTrigger when available for ultra-smooth 1:1 scrub from pixel 0
    if (window.gsap && window.ScrollTrigger && this._scrollRefs.journeySection) {
      try {
        window.gsap.registerPlugin(window.ScrollTrigger);
        this._heroScrollTrigger?.kill?.();
        this._heroScrollTrigger = window.ScrollTrigger.create({
          trigger: this._scrollRefs.journeySection,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.12,
          onUpdate: (self) => {
            if (!this.heroActive) return;
            this._renderHeroProgress(self.progress);
          }
        });
      } catch (_) {}
    }

    let scrollTicking = false;
    window.addEventListener('scroll', () => {
      if (!scrollTicking) {
        scrollTicking = true;
        requestAnimationFrame(() => {
          this.handleContinuousScroll(true);
          scrollTicking = false;
        });
      }
    }, { passive: true });
    this.handleContinuousScroll(true);
  },

  handleContinuousScroll(immediate = false) {
    const r = this._scrollRefs || {};
    const journeySection = r.journeySection;
    const { stickyStage, mobBar, slideNav, customWrap } = r;

    const st = window.ThemeEngine?.settings || {};
    const isGlass = window.ThemeEngine?.isGlassMode?.() ?? false;
    const heroPreset = st.hero_preset || 'dahab';
    const useCustomBg = st.bg_use_custom === '1' && Boolean((st.bg_image_url || '').trim());
    const isLegacyStaticBg = heroPreset === 'dahab' && useCustomBg;
    const isStaffScreen = this.currentView === 'admin' || this.currentView === 'kds';

    if (!isGlass || isLegacyStaticBg || this.currentView !== 'menu' || this.heroDismissed || !journeySection || journeySection.classList.contains('hidden')) {
      if (slideNav) {
        const showNav = !isStaffScreen;
        if (slideNav.classList.contains('is-visible') !== showNav) {
          slideNav.classList.toggle('is-visible', showNav);
        }
      }
      if (stickyStage) {
        if (stickyStage.style.visibility) stickyStage.style.visibility = '';
        if (stickyStage.style.opacity) stickyStage.style.opacity = '';
      }
      if (customWrap) {
        if (isGlass && useCustomBg) customWrap.style.opacity = '1';
        else if (customWrap.style.opacity) customWrap.style.opacity = '';
      }
      if (this._lastHeroVisible !== false) {
        this._lastHeroVisible = false;
        document.body.classList.remove('hero-visible');
      }
      if (mobBar && this.currentView === 'menu') {
        const shouldHide = !this.showCart || (this.cart || []).length === 0;
        if (mobBar.classList.contains('hidden') !== shouldHide) mobBar.classList.toggle('hidden', shouldHide);
      }
      return;
    }

    const vh = stickyStage?.offsetHeight || window.innerHeight || 800;
    const totalH = journeySection.offsetHeight;
    if (totalH > vh && (!this._heroScrollDist || this._heroScrollDist < 20)) {
      this._heroScrollDist = totalH - vh;
    }
    const scrollDist = Math.max(100, this._heroScrollDist || (totalH - vh) || 320);
    const rectTop = journeySection.getBoundingClientRect().top;
    const targetProgress = Math.min(1, Math.max(0, -rectTop / scrollDist));
    this._renderHeroProgress(targetProgress);
  },

  _renderHeroProgress(progress) {
    const r = this._scrollRefs || {};
    const { stickyStage, mobBar, slideNav, progressBar, imgStreet, imgBoardwalk, imgFacade, customWrap, dimLayer, cardStreet, cardBoardwalk, cardFacade } = r;

    if (progress === 1 && this._lastProgress === 1 && this._lastNavView === this.currentView) {
      return;
    }
    this._lastProgress = progress;
    this._lastNavView = this.currentView;

    if (progressBar) {
      progressBar.style.width = `${Math.max(8, Math.round(progress * 100))}%`;
    }
    window.SalisThreeStage?.setProgress?.(progress);

    const heroPreset = window.ThemeEngine?.settings?.hero_preset || 'dahab';
    const dollyMotionOn = window.ThemeEngine?.settings?.hero_three_enabled !== '0'
      && !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const zoomScale = dollyMotionOn ? `scale(${(1 + progress * 0.055).toFixed(4)})` : 'scale(1)';
    // Immediate response from pixel 1 (zero dead-zone) across 3 scenic layers — 100% pure photography (zero overlays)
    if (heroPreset !== 'three_live' && imgStreet && imgBoardwalk && imgFacade) {
      if (progress <= 0.36) {
        const p1 = progress / 0.36;
        imgStreet.style.opacity = Math.max(0, 1 - p1 * 0.45).toFixed(3);
        imgStreet.style.transform = zoomScale;
        imgBoardwalk.style.opacity = Math.min(1, p1 * 1.15).toFixed(3);
        imgBoardwalk.style.transform = zoomScale;
        if (imgFacade.style.opacity !== '0') imgFacade.style.opacity = '0';
      } else if (progress <= 0.72) {
        const p2 = (progress - 0.36) / 0.36;
        imgStreet.style.opacity = Math.max(0, 0.55 * (1 - p2 * 1.8)).toFixed(3);
        imgBoardwalk.style.opacity = Math.max(0, 1 - p2 * 0.4).toFixed(3);
        imgBoardwalk.style.transform = zoomScale;
        imgFacade.style.opacity = Math.min(1, p2 * 1.25).toFixed(3);
        imgFacade.style.transform = zoomScale;
      } else {
        const p3 = (progress - 0.72) / 0.28;
        if (imgStreet.style.opacity !== '0') imgStreet.style.opacity = '0';
        imgBoardwalk.style.opacity = Math.max(0, 0.6 * (1 - p3 * 1.8)).toFixed(3);
        imgFacade.style.opacity = '1';
        imgFacade.style.transform = 'scale(1)';
      }
    }

    if (customWrap && customWrap.dataset.hasCustomBg === '1') {
      const bgAlpha = progress < 0.60 ? 0 : Math.min(1, (progress - 0.60) / 0.25);
      customWrap.style.opacity = bgAlpha.toFixed(3);
    }

    if (dimLayer) {
      const isDark = (window.ThemeEngine?.theme || 'dark') === 'dark';
      const baseDim = isDark ? 0.12 : 0.04;
      const menuDim = isDark ? 0.48 : 0.20;
      const targetDim = progress < 0.68
        ? baseDim.toFixed(3)
        : (baseDim + ((progress - 0.68) / 0.32) * (menuDim - baseDim)).toFixed(3);
      dimLayer.style.backgroundColor = isDark ? '#020617' : '#F8FAFC';
      if (dimLayer.style.opacity !== targetDim) dimLayer.style.opacity = targetDim;
    }

    const hideStageCards = progress >= 0.985;
    if (stickyStage) {
      const stageAlpha = progress < 0.78 ? 1 : Math.max(0, 1 - (progress - 0.78) / 0.19);
      stickyStage.style.opacity = stageAlpha.toFixed(3);
      const nextVis = hideStageCards ? 'hidden' : 'visible';
      if (stickyStage.style.visibility !== nextVis) stickyStage.style.visibility = nextVis;
    }

    if (cardStreet && cardBoardwalk && cardFacade && !hideStageCards) {
      if (progress < 0.28) {
        const p1 = progress / 0.28;
        cardStreet.style.opacity = Math.max(0, 1 - p1 * 1.15).toFixed(3);
        cardStreet.style.transform = `translate3d(0, -${(p1 * 22).toFixed(1)}px, 0)`;
        cardBoardwalk.style.opacity = Math.max(0, (p1 - 0.45) * 1.2).toFixed(3);
        cardFacade.style.opacity = '0';
      } else if (progress < 0.62) {
        cardStreet.style.opacity = '0';
        const bProg = (progress - 0.28) / 0.34;
        const safeAlpha = bProg < 0.5 ? Math.min(1, 0.55 + bProg * 0.9) : Math.max(0, (1 - bProg) * 2);
        cardBoardwalk.style.opacity = safeAlpha.toFixed(3);
        cardBoardwalk.style.transform = `translate3d(0, -${((bProg - 0.5) * 18).toFixed(1)}px, 0)`;
        cardFacade.style.opacity = Math.max(0, (bProg - 0.6) * 2).toFixed(3);
      } else {
        cardStreet.style.opacity = '0';
        cardBoardwalk.style.opacity = '0';
        const fProg = (progress - 0.62) / 0.36;
        const safeAlpha = progress > 0.80 ? Math.max(0, 1 - (progress - 0.80) / 0.16) : Math.min(1, 0.6 + fProg * 1.2);
        cardFacade.style.opacity = safeAlpha.toFixed(3);
        cardFacade.style.transform = `translate3d(0, -${((1 - Math.min(1, fProg)) * 14).toFixed(1)}px, 0)`;
      }
    }

    const shouldShowNavbar = progress >= 0.74;
    if (slideNav && slideNav.classList.contains('is-visible') !== shouldShowNavbar) {
      slideNav.classList.toggle('is-visible', shouldShowNavbar);
    }

    const isHeroVisible = progress < 0.74;
    if (this._lastHeroVisible !== isHeroVisible) {
      this._lastHeroVisible = isHeroVisible;
      document.body.classList.toggle('hero-visible', isHeroVisible);
    }

    if (mobBar && this.currentView === 'menu') {
      const hasItems = (this.cart || []).length > 0;
      const shouldHide = isHeroVisible || !this.showCart || !hasItems;
      if (mobBar.classList.contains('hidden') !== shouldHide) {
        mobBar.classList.toggle('hidden', shouldHide);
      }
    }
  },

  syncBodyScrollLock() {
    const cartOpen = document.getElementById('salisCartSlideOver')?.classList.contains('is-open');
    const sideOpen = document.getElementById('salisSideRail')?.classList.contains('is-open');
    const modalIds = [
      'customizerModal', 'cartModal', 'checkoutModal', 'orderTrackerModal',
      'tablePickerModal', 'waiterActionModal', 'staffPinModal',
      'dishEditorModal', 'offerEditorModal', 'guestSelfieModal', 'venueMediaLightboxModal'
    ];
    const anyModalOpen = modalIds.some((id) => {
      const el = document.getElementById(id);
      return el && !el.classList.contains('hidden');
    });
    const shouldLock = Boolean(cartOpen || sideOpen || anyModalOpen);
    document.documentElement.classList.toggle('salis-scroll-locked', shouldLock);
    document.body.classList.toggle('salis-scroll-locked', shouldLock);
  },

  toggleLanguage() {
    const next = window.I18N.currentLang === 'ar' ? 'en' : 'ar';
    window.I18N.setLang(next);
    window.ThemeEngine?.applyLanguageBranding?.();
    this.updateTableLabels();
    this.renderCategories();
    this.renderDishes();
    this.renderSignatureOffer();
    this.renderGuestMoments();
    this.renderCart();
    if (this.currentActiveOrder) this.renderLiveOrderTimeline(this.currentActiveOrder);
    if (!document.getElementById('orderTrackerModal')?.classList.contains('hidden') && this.trackedOrder) {
      this.renderTrackedOrderView();
      this.renderRecentOrdersChips();
    }
    if (this.currentView === 'arcade') window.ArcadeController?.onEnter();
  },

  toggleCartDrawer(open) {
    const drawer = document.getElementById('salisCartSlideOver');
    const backdrop = document.getElementById('salisCartBackdrop');
    if (!drawer) return;
    const isCurrentlyOpen = drawer.classList.contains('is-open');
    const shouldOpen = open !== undefined ? Boolean(open) : !isCurrentlyOpen;

    drawer.classList.toggle('is-open', shouldOpen);
    if (backdrop) {
      backdrop.classList.toggle('is-open', shouldOpen);
      backdrop.classList.toggle('hidden', !shouldOpen);
    }
    if (shouldOpen) {
      window.applyAutoAnimate?.('#desktopCartItemsList');
      if (this.cart.length > 0) {
        this.resetCartDrawerToOrder(false);
      }
      this.syncFastCartControls();
    }
    this.syncBodyScrollLock();
    window.SoundEngine?.playTap();
  },

  switchCartTab(tab = 'quick') {
    this.cartTab = tab === 'details' ? 'details' : 'quick';
    const isQuick = this.cartTab === 'quick';
    const btnQ = document.getElementById('cartTabBtnQuick');
    const btnD = document.getElementById('cartTabBtnDetails');
    const panQ = document.getElementById('cartPanelQuick');
    const panD = document.getElementById('cartPanelDetails');

    if (btnQ) {
      btnQ.setAttribute('aria-selected', String(isQuick));
      btnQ.className = `cart-tab-btn py-2 px-2.5 rounded-lg text-[11px] sm:text-xs flex items-center justify-center gap-1.5 transition-all ${isQuick ? 'bg-primary-container text-on-primary-container font-extrabold' : 'text-on-surface-variant hover:text-on-surface font-bold'}`;
    }
    if (btnD) {
      btnD.setAttribute('aria-selected', String(!isQuick));
      btnD.className = `cart-tab-btn py-2 px-2.5 rounded-lg text-[11px] sm:text-xs flex items-center justify-center gap-1.5 transition-all ${!isQuick ? 'bg-primary-container text-on-primary-container font-extrabold' : 'text-on-surface-variant hover:text-on-surface font-bold'}`;
    }
    if (panQ) {
      panQ.hidden = !isQuick;
      panQ.classList.toggle('hidden', !isQuick);
    }
    if (panD) {
      panD.hidden = isQuick;
      panD.classList.toggle('hidden', isQuick);
    }
    window.SoundEngine?.playTab?.();
  },

  syncFastCartControls() {
    const isAr = window.I18N?.currentLang === 'ar';
    const st = window.ThemeEngine?.settings || {};
    const dineInOn = st.dine_in_enabled !== '0';
    const takeawayOn = st.takeaway_enabled !== '0';
    const deliveryOn = st.delivery_enabled !== '0';

    const qrTableLocked = this.isQrLocked && this.qrMode === 'table' && this.tableNumber && this.tableNumber !== 'takeaway';
    const qrTakeawayLocked = this.isQrLocked && this.qrMode === 'takeaway';

    const lockedPill = document.getElementById('cartLockedContextPill');
    const lockedIcon = document.getElementById('cartLockedIcon');
    const lockedText = document.getElementById('cartLockedText');
    const typeGrid = document.getElementById('cartTypeGrid');
    const tableRow = document.getElementById('cartQuickTableRow');
    const tblInp = document.getElementById('cartQuickTableInput');

    // Prefill optional details silently if saved earlier
    try {
      const savedProf = JSON.parse(localStorage.getItem('salis_customer_profile') || 'null');
      const nameEl = document.getElementById('cartCustomerName');
      const phoneEl = document.getElementById('cartCustomerPhone');
      if (nameEl && !nameEl.value && savedProf?.name) nameEl.value = savedProf.name;
      if (phoneEl && !phoneEl.value && savedProf?.phone) phoneEl.value = savedProf.phone;
    } catch (_) {}

    if (qrTableLocked || qrTakeawayLocked) {
      typeGrid?.classList.add('hidden');
      lockedPill?.classList.remove('hidden');
      tableRow?.classList.add('hidden');
      if (qrTableLocked) {
        if (lockedIcon) lockedIcon.textContent = 'table_restaurant';
        if (lockedText) lockedText.textContent = isAr ? `طلب طاولة #${this.tableNumber} • مسجّل تلقائياً` : `Dine-In Table #${this.tableNumber} • Auto-locked`;
        if (tblInp) tblInp.value = this.tableNumber;
        this.setFastOrderType('dine_in', true);
      } else {
        if (lockedIcon) lockedIcon.textContent = 'shopping_bag';
        if (lockedText) lockedText.textContent = isAr ? 'طلب تيك أواي سريع • مسجّل تلقائياً' : 'Takeaway Express • Auto-locked';
        this.setFastOrderType('takeaway', true);
      }
    } else {
      lockedPill?.classList.add('hidden');
      const btnMap = {
        dine_in: document.getElementById('cartTypeDineInBtn'),
        takeaway: document.getElementById('cartTypeTakeawayBtn'),
        delivery: document.getElementById('cartTypeDeliveryBtn')
      };
      const enabledMap = { dine_in: dineInOn, takeaway: takeawayOn, delivery: deliveryOn };
      let visibleCount = 0;
      Object.entries(btnMap).forEach(([k, btn]) => {
        const show = enabledMap[k];
        if (btn) btn.classList.toggle('hidden', !show);
        if (show) visibleCount++;
      });
      if (typeGrid) {
        const colsClass = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3' }[visibleCount] || 'grid-cols-3';
        typeGrid.className = `${visibleCount <= 1 ? 'hidden ' : ''}grid ${colsClass} gap-1.5`;
      }
      if (tblInp && this.tableNumber && this.tableNumber !== 'takeaway' && !tblInp.value) {
        tblInp.value = this.tableNumber;
      }
      const curType = this.checkoutOrderType;
      const preferred = (curType && enabledMap[curType])
        ? curType
        : ((this.tableNumber && this.tableNumber !== 'takeaway' && dineInOn) ? 'dine_in' : (takeawayOn ? 'takeaway' : 'delivery'));
      this.setFastOrderType(preferred, false);
    }

    this.setCheckoutPaymentMethod(this.checkoutPaymentMethod || 'cash');
  },

  setFastOrderType(otype, isLocked = false) {
    this.checkoutOrderType = otype;
    document.querySelectorAll('.cart-otype-btn').forEach((b) => {
      const act = b.dataset.otype === otype;
      b.classList.toggle('bg-primary-container', act);
      b.classList.toggle('text-on-primary-container', act);
      b.classList.toggle('font-extrabold', act);
      b.classList.toggle('bg-surface-container', !act);
      b.classList.toggle('text-on-surface-variant', !act);
    });
    const qrLockedTable = this.isQrLocked && this.qrMode === 'table';
    document.getElementById('cartQuickTableRow')?.classList.toggle('hidden', otype !== 'dine_in' || isLocked || qrLockedTable);
    document.getElementById('cartAddressGroup')?.classList.toggle('hidden', otype !== 'delivery');
  },

  syncQuickTableInput(val) {
    const clean = String(val || '').trim();
    if (!this.isQrLocked && this.checkoutOrderType === 'dine_in') {
      this.tableNumber = clean;
      if (clean) sessionStorage.setItem('customer_table', clean);
      this.updateTableLabels();
    }
  },

  resetCartDrawerToOrder(clearError = true) {
    document.getElementById('cartTabsNav')?.classList.remove('hidden');
    document.getElementById('cartDrawerFooter')?.classList.remove('hidden');
    document.getElementById('cartSuccessPanel')?.classList.add('hidden');
    if (clearError) {
      const errEl = document.getElementById('cartInlineError');
      if (errEl) { errEl.classList.add('hidden'); errEl.textContent = ''; }
    }
    this.switchCartTab('quick');
  },

  openTrackerFromCartSuccess() {
    this.toggleCartDrawer(false);
    this.openOrderTrackerModal(this.lastPlacedOrderNumber || this.currentActiveOrder?.order_number || '');
  },

  async confirmFastCartOrder() {
    if (this.isSubmittingOrder) return;
    const isAr = window.I18N?.currentLang === 'ar';
    if (!this.cart.length) {
      this.toast(isAr ? 'سلة الطلبات فارغة حالياً' : 'Your cart is empty', 'warn', true);
      return;
    }

    const errEl = document.getElementById('cartInlineError');
    const showErr = (msg) => {
      if (errEl) { errEl.textContent = msg; errEl.classList.remove('hidden'); }
    };
    if (errEl) { errEl.classList.add('hidden'); errEl.textContent = ''; }

    const tableInput = (document.getElementById('cartQuickTableInput')?.value || '').trim();
    const custName = (document.getElementById('cartCustomerName')?.value || '').trim();
    const custPhone = (document.getElementById('cartCustomerPhone')?.value || '').trim();
    const custAddr = (document.getElementById('cartCustomerAddress')?.value || '').trim();
    const custEmail = (document.getElementById('cartCustomerEmail')?.value || '').trim();
    const orderNotes = (document.getElementById('cartOrderNotes')?.value || '').trim();

    if (this.checkoutOrderType === 'dine_in' && !tableInput && !(this.tableNumber && this.tableNumber !== 'takeaway')) {
      this.switchCartTab('quick');
      showErr(isAr ? 'يرجى كتابة رقم الطاولة أو اختيار تيك أواي' : 'Please enter your table number or select Takeaway');
      document.getElementById('cartQuickTableInput')?.focus();
      return;
    }
    if (this.checkoutOrderType === 'delivery' && !custAddr) {
      this.switchCartTab('details');
      showErr(isAr ? 'يرجى كتابة عنوان التوصيل لإرسال طلب الدليفري' : 'Please enter your delivery address');
      document.getElementById('cartCustomerAddress')?.focus();
      return;
    }

    if (custName || custPhone) {
      try {
        localStorage.setItem('salis_customer_profile', JSON.stringify({ name: custName, phone: custPhone }));
      } catch (_) {}
    }

    let finalNotes = orderNotes;
    if (this.checkoutPaymentMethod === 'instapay') {
      const sender = (document.getElementById('cartInstapaySender')?.value || '').trim();
      if (sender) finalNotes = `[إنستاباي - المحول: ${sender}] ${finalNotes}`.trim();
    } else if (this.checkoutPaymentMethod === 'wallet') {
      const sender = (document.getElementById('cartWalletSender')?.value || '').trim();
      if (sender) finalNotes = `[محفظة كاش - رقم: ${sender}] ${finalNotes}`.trim();
    }

    const resolvedTable = this.checkoutOrderType === 'dine_in'
      ? (tableInput || this.tableNumber || '01')
      : (this.checkoutOrderType === 'takeaway' ? 'takeaway' : 'delivery');

    this.isSubmittingOrder = true;
    const btn = document.getElementById('cartCheckoutBtn');
    if (btn) btn.disabled = true;

    try {
      const sub = this.cart.reduce((s, i) => s + i.unit_price * i.quantity, 0);
      const discount = this.appliedCoupon ? (sub * ((this.appliedCoupon.discountPercent || 10) / 100)) : 0;

      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          table_number: resolvedTable,
          order_type: this.checkoutOrderType,
          customer_name: custName,
          customer_phone: custPhone,
          customer_email: custEmail,
          customer_address: custAddr,
          payment_method: this.checkoutPaymentMethod || 'cash',
          notes: finalNotes,
          items: this.cart,
          discount,
          coupon_code: this.appliedCoupon?.code || ''
        })
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) {
        throw new Error(`استجابة غير متوقعة (${res.status})`);
      }
      const data = await res.json();
      if (data.success && data.order) {
        window.restSocket?.playChime('alert');
        window.SoundEngine?.playOrderSuccess();
        window.ParticleFx?.fireCelebration(window.innerWidth / 2, window.innerHeight * 0.45);
        this.cart = [];
        this.persistCart();
        this.renderCart();
        this.currentActiveOrder = data.order;
        this.trackedOrder = data.order;
        this.lastPlacedOrderNumber = data.order.order_number;
        this.rememberCustomerOrderNumber(data.order.order_number);
        this.renderLiveOrderTimeline(data.order);

        const st = window.ThemeEngine?.settings || {};
        const titleEl = document.getElementById('cartSuccessTitle');
        const msgEl = document.getElementById('cartSuccessMessage');
        if (titleEl) titleEl.textContent = isAr ? (st.order_success_title_ar || 'شكراً لاختيارك مطعمنا! 💛') : (st.order_success_title_en || 'Thank you for your order! 💛');
        if (msgEl) msgEl.textContent = isAr ? (st.order_success_msg_ar || 'تم استلام طلبك بنجاح وجارٍ تجهيزه.') : (st.order_success_msg_en || 'Order received and being prepared.');

        const payLabelsAr = { cash: 'نقدي / كاش', card: 'فيزا / كارت', wallet: 'محفظة كاش', instapay: 'إنستاباي' };
        const payLabelsEn = { cash: 'Cash', card: 'Card', wallet: 'Wallet', instapay: 'InstaPay' };
        const payBadge = document.getElementById('cartSuccessPayBadge');
        if (payBadge) {
          const pm = data.order.payment_method || 'cash';
          payBadge.textContent = isAr ? (payLabelsAr[pm] || payLabelsAr.cash) : (payLabelsEn[pm] || payLabelsEn.cash);
        }
        const codeEl = document.getElementById('cartSuccessCode');
        if (codeEl) codeEl.textContent = data.order.order_number;

        const waLink = document.getElementById('cartWhatsappLink');
        if (waLink) {
          if (data.whatsapp_url) {
            waLink.href = data.whatsapp_url;
            waLink.classList.remove('hidden');
          } else {
            waLink.classList.add('hidden');
          }
        }

        document.getElementById('cartTabsNav')?.classList.add('hidden');
        document.getElementById('cartPanelQuick')?.classList.add('hidden');
        document.getElementById('cartPanelDetails')?.classList.add('hidden');
        document.getElementById('cartDrawerFooter')?.classList.add('hidden');
        document.getElementById('cartSuccessPanel')?.classList.remove('hidden');
      } else {
        showErr(data.error || 'تعذر تسجيل الطلب، حاول مرة أخرى');
      }
    } catch (err) {
      showErr('خطأ اتصال بالسيرفر: ' + err.message);
    } finally {
      this.isSubmittingOrder = false;
      if (btn) btn.disabled = false;
    }
  },

  toggleSidebar(open) {
    const sideRail = document.getElementById('salisSideRail');
    const backdrop = document.getElementById('salisSidebarBackdrop');
    const shouldOpen = open !== undefined ? Boolean(open) : !sideRail?.classList.contains('is-open');
    if (sideRail) {
      sideRail.classList.toggle('is-open', shouldOpen);
    }
    if (backdrop) {
      backdrop.classList.toggle('is-open', shouldOpen);
    }
    this.syncBodyScrollLock();
    window.SoundEngine?.playTap();
  },

  scrollToMenu() {
    window.SoundEngine?.playTap();
    this._cancelSmoothWheel?.();
    const isGlass = window.ThemeEngine?.isGlassMode?.() ?? false;
    const hero = document.getElementById('salisHeroJourney');
    if (isGlass && hero && hero.offsetHeight > 0) {
      window.scrollTo({ top: Math.max(0, hero.offsetHeight - 16), behavior: 'smooth' });
      return;
    }
    const target = document.getElementById('view-menu');
    if (target) target.scrollIntoView({ behavior: 'smooth' });
  },

  scrollToTop() {
    window.SoundEngine?.playTap();
    this._cancelSmoothWheel?.();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },

  dismissHeroCover() {
    // Graceful backward-compatible smooth scroll
    this.scrollToMenu();
  },

  handleDishPlusClick(e, id) {
    e.stopPropagation();
    const prod = (this.allProducts || []).find((p) => p.id === Number(id));
    if (!prod) return;
    const btn = e.currentTarget;
    if (this.hasDishOptions(prod)) {
      this.openCustomizerModal(id);
    } else {
      this.animateAddToCart(btn);
      this.quickAddDish(id);
    }
  },

  animateAddToCart(sourceBtn) {
    if (!sourceBtn) return;
    window.SoundEngine?.playAddToCart();

    const targetEl = document.getElementById('mobileFloatingCartBar') && !document.getElementById('mobileFloatingCartBar').classList.contains('hidden')
      ? document.getElementById('mobileCartBadge')
      : (document.getElementById('desktopTotal') || document.querySelector('[data-nav-view="menu"]'));

    const startRect = sourceBtn.getBoundingClientRect();
    const targetRect = targetEl ? targetEl.getBoundingClientRect() : { left: window.innerWidth - 50, top: 50, width: 24, height: 24 };

    const startX = startRect.left + startRect.width / 2;
    const startY = startRect.top + startRect.height / 2;
    const endX = targetRect.left + (targetRect.width || 24) / 2;
    const endY = targetRect.top + (targetRect.height || 24) / 2;

    const fly = document.createElement('div');
    fly.className = 'salis-flying-orb';
    fly.style.cssText = `
      position: fixed;
      left: ${startX}px;
      top: ${startY}px;
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: radial-gradient(circle, #ffb066 10%, #ff7a00 80%);
      box-shadow: 0 0 16px rgba(255, 122, 0, 0.8), 0 0 28px rgba(255, 176, 102, 0.6);
      z-index: 9999;
      pointer-events: none;
      transform: translate(-50%, -50%) scale(1);
      transition: transform 0.62s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.62s ease;
    `;
    document.body.appendChild(fly);

    requestAnimationFrame(() => {
      fly.style.transform = `translate(${endX - startX}px, ${endY - startY}px) scale(0.35)`;
      fly.style.opacity = '0.25';
    });

    setTimeout(() => {
      fly.remove();
      if (targetEl) {
        targetEl.classList.remove('cart-bounce-pop');
        void targetEl.offsetWidth;
        targetEl.classList.add('cart-bounce-pop');
      }
    }, 620);
  },

  syncHeroCover() {
    const isAr = window.I18N?.currentLang !== 'en';
    const tablePill = document.getElementById('heroTablePill');
    const tableText = document.getElementById('heroTableText');
    const navTablePill = document.getElementById('navTablePill');
    const navTableText = document.getElementById('navTableText');
    if (this.tableNumber) {
      tablePill?.classList.remove('hidden');
      navTablePill?.classList.remove('hidden');
      const label = this.tableNumber === 'takeaway'
        ? (isAr ? 'تيك أواي' : 'Takeaway')
        : (isAr ? `طاولة #${this.tableNumber}` : `Table #${this.tableNumber}`);
      if (tableText) tableText.textContent = label;
      if (navTableText) navTableText.textContent = label;
    } else {
      tablePill?.classList.add('hidden');
      navTablePill?.classList.add('hidden');
    }

    const langTxt = document.getElementById('heroLangText');
    const navLangTxt = document.getElementById('navLangText');
    if (langTxt) langTxt.textContent = isAr ? 'English' : 'العربية';
    if (navLangTxt) navLangTxt.textContent = isAr ? 'English' : 'العربية';
  },

  applySettingsState(s = {}) {
    const st = s || window.ThemeEngine?.settings || {};
    this.applyCartVisibilityMode(st.show_cart !== '0');
    this.applyCartControls(st);

    const memPlace = ['after_menu', 'sidebar', 'hidden'].includes(st.memories_placement) ? st.memories_placement : 'after_menu';
    const guestWall = document.getElementById('salisGuestWall');
    const sideMemBtn = document.getElementById('sidebarMemoriesNavBtn');
    if (guestWall) guestWall.classList.toggle('hidden', memPlace !== 'after_menu');
    if (sideMemBtn) sideMemBtn.classList.toggle('hidden', memPlace !== 'sidebar');
    if (memPlace === 'hidden' && this.currentView === 'memories') {
      this.switchView('menu');
    }

    this.syncSignatureVisibility();
    this.renderTaglineReveal?.();
    this.initTouchableLensHandlers?.();
    this.renderSignatureOffer?.();
  },

  initTouchableLensHandlers() {
    if (this._touchLensBound) return;
    this._touchLensBound = true;
    const menuRoot = document.getElementById('view-menu');
    if (!menuRoot) return;
    let rafLock = false;
    const updateLens = (target, clientX, clientY) => {
      if (window.ThemeEngine?.settings?.touchable_lens_enabled === '0') return;
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
      if (rafLock) return;
      rafLock = true;
      requestAnimationFrame(() => {
        rafLock = false;
        const r = target.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const x = `${Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100)).toFixed(1)}%`;
        const y = `${Math.max(0, Math.min(100, ((clientY - r.top) / r.height) * 100)).toFixed(1)}%`;
        target.style.setProperty('--lx', x);
        target.style.setProperty('--ly', y);
        target.classList.add('is-lens-active');
      });
    };
    menuRoot.addEventListener('pointermove', (e) => {
      const lens = e.target.closest?.('.salis-touch-lens');
      if (lens) updateLens(lens, e.clientX, e.clientY);
    }, { passive: true });
    menuRoot.addEventListener('pointerleave', (e) => {
      const lens = e.target.closest?.('.salis-touch-lens');
      if (lens) lens.classList.remove('is-lens-active');
    }, true);
  },

  renderTaglineReveal() {
    const sec = document.getElementById('salisTaglineReveal');
    const txtEl = document.getElementById('salisTaglineText');
    if (!sec || !txtEl) return;
    const st = window.ThemeEngine?.settings || {};
    if (st.tagline_reveal_enabled === '0') {
      sec.classList.add('hidden');
      return;
    }
    const isAr = window.I18N?.currentLang === 'ar';
    const raw = (isAr
      ? (st.hero_tagline_ar || st.tagline_ar || 'نكهة أصيلة، طلب أسرع من طاولتك، ومطبخ يعمل بدقة لأجلك')
      : (st.hero_tagline_en || st.tagline || 'Crafted fresh to order, delivered straight from our kitchen to your table')).trim();
    if (!raw) {
      sec.classList.add('hidden');
      return;
    }
    sec.classList.remove('hidden');

    const words = raw.split(/\s+/).filter(Boolean);
    const sig = `${isAr ? 'ar' : 'en'}::${raw}`;
    if (txtEl.dataset.taglineSig !== sig) {
      txtEl.dataset.taglineSig = sig;
      txtEl.innerHTML = words.map((w, idx) => `<span class="salis-reveal-word" style="transition-delay:${Math.min(idx * 55, 420)}ms">${w.replace(/</g, '&lt;')}</span>`).join(' ');
    }

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const spans = txtEl.querySelectorAll('.salis-reveal-word');
    if (prefersReduced || !('IntersectionObserver' in window)) {
      spans.forEach((sp) => sp.classList.add('is-lit'));
      return;
    }

    if (this._taglineObserver) this._taglineObserver.disconnect();
    this._taglineObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          spans.forEach((sp) => sp.classList.add('is-lit'));
          this._taglineObserver?.disconnect();
        }
      });
    }, { threshold: 0.25 });
    this._taglineObserver.observe(sec);
  },

  // Backward-compatibility delegates
  initWelcomeExperience() {
    this.initHeroCover();
  },

  syncWelcomeExperience() {
    this.syncHeroCover();
  },

  dismissWelcome() {
    this.dismissHeroCover();
  },

  advanceWelcomeStory() {
    this.dismissHeroCover();
  },

  openWaiterModal() {
    document.getElementById('waiterActionModal')?.classList.remove('hidden');
    this.syncBodyScrollLock();
  },

  closeWaiterModal() {
    document.getElementById('waiterActionModal')?.classList.add('hidden');
    this.syncBodyScrollLock();
  },

  async sendWaiterCall(type, label) {
    this.closeWaiterModal();
    window.restSocket?.playChime('waiter');
    try {
      await fetch('/api/waiter-call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ table_number: this.tableNumber || 'General', type, notes: label })
      });
    } catch (_) { }
  },

  // ================= CUSTOMER MENU RENDERING ================= //
  async loadMenu(attempt = 1) {
    // Instant Cache Render (Stale-While-Revalidate) for 0ms load
    if (attempt === 1 && (!this.menuData || this.menuData.length === 0)) {
      try {
        const cached = localStorage.getItem('salis_cached_menu_data');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed && Array.isArray(parsed.menu) && parsed.menu.length > 0) {
            this._renderedMenuJson = cached;
            this.menuData = parsed.menu;
            this.allProducts = parsed.allProducts || [];
            this.renderCategories();
            this.renderDishes();
            this.syncSignatureShowcaseDish();
          }
        }
      } catch (_) { }
    }

    try {
      const res = await fetch(`/api/menu?_=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) {
        throw new Error(`استجابة غير متوقعة من السيرفر (${res.status}) — يرجى إعادة المحاولة`);
      }
      const data = await res.json();
      if (data.success) {
        let menuCats = data.menu || [];
        const allProds = data.allProducts || [];
        const menuProdCount = menuCats.reduce((s, c) => s + (c.products?.length || 0), 0);
        // Defensive fallback: if categories filter yielded 0 yet products exist in DB, build categories from allProducts
        if (menuProdCount === 0 && allProds.length > 0) {
          const grouped = new Map();
          for (const p of allProds) {
            const key = p.category || 'Menu';
            if (!grouped.has(key)) {
              grouped.set(key, { id: p.category_id || 0, name: key, name_ar: p.category_ar || key, icon: 'restaurant_menu', products: [] });
            }
            grouped.get(key).products.push(p);
          }
          menuCats = Array.from(grouped.values());
        }
        this.menuData = menuCats;
        this.allProducts = allProds;
        window.SalisThreeStage?.setMenuPhotos?.(allProds.map((p) => p.image_url));

        const nextPayload = JSON.stringify({ menu: menuCats, allProducts: allProds });
        const menuUnchanged = nextPayload === this._renderedMenuJson;

        if (!menuUnchanged) {
          this._renderedMenuJson = nextPayload;
          try {
            localStorage.setItem('salis_cached_menu_data', nextPayload);
          } catch (_) { }

          if (this.activeCategory !== 'all' && !this.menuData.some((c) => c.name === this.activeCategory)) {
            this.activeCategory = 'all';
          }
          this.renderCategories();
          this.renderDishes();
          this.syncSignatureShowcaseDish();
          this.syncHeroCover();
        }
      } else if (attempt < 3) {
        setTimeout(() => this.loadMenu(attempt + 1), 900);
      }
    } catch (e) {
      console.error('Failed to load menu:', e);
      if (attempt < 3) {
        setTimeout(() => this.loadMenu(attempt + 1), 900);
      } else if (!this.menuData || this.menuData.length === 0) {
        const container = document.getElementById('dishesList');
        if (container) {
          container.innerHTML = `<div class="col-span-full py-10 px-4 text-center bg-surface-container-low rounded-2xl hairline space-y-3"><p class="text-sm font-bold text-on-surface">تعذر تحميل المنيو — يرجى إعادة المحاولة</p><button type="button" onclick="SaliSApp.loadMenu(1)" class="px-5 py-2.5 rounded-xl bg-primary-container text-on-primary-container text-xs font-extrabold">تحديث المنيو الآن</button></div>`;
        }
      }
    }
  },

  hasRealImage(url) {
    const clean = String(url || '').trim();
    return Boolean(clean && !clean.includes('dish_placeholder.svg'));
  },

  scrollCategorySlider(dir) {
    const slider = document.getElementById('categorySlider');
    if (!slider) return;
    const isRtl = document.documentElement.dir === 'rtl';
    const delta = (isRtl ? -dir : dir) * 320;
    slider.scrollBy({ left: delta, behavior: 'smooth' });
  },

  renderCategories(animateScrollIntoView = false) {
    const slider = document.getElementById('categorySlider');
    const countLabel = document.getElementById('menuCategoryCountLabel');
    if (!slider) return;

    const isAr = window.I18N?.currentLang === 'ar';
    const totalDishes = this.menuData.reduce((s, c) => s + (c.products?.length || 0), 0);
    if (countLabel) countLabel.textContent = isAr ? `${totalDishes} صنف متاح` : `${totalDishes} curated items`;

    const frag = document.createDocumentFragment();
    let activeBtnRef = null;
    let idx = 0;

    const mkBtn = (key, label, icon, countNum) => {
      const active = this.activeCategory === key;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.style.animationDelay = `${Math.min(idx * 18, 200)}ms`;
      idx++;
      btn.className = `salis-cat-card group flex items-center gap-2 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-full shrink-0 transition-all ${active
        ? 'bg-primary-container text-on-primary-container shadow-md font-extrabold'
        : 'bg-surface-container-low hover:bg-surface-container text-on-surface hairline font-bold'
        }`;
      btn.innerHTML = `
        <span class="material-symbols-outlined text-[16px] sm:text-[18px] ${active ? '' : 'text-primary'}">${icon || 'restaurant'}</span>
        <span class="text-xs whitespace-nowrap leading-none">${label}</span>
        <span class="px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${active ? 'bg-black/20 text-white' : 'bg-surface-container text-on-surface-variant'}">${countNum}</span>
      `;
      btn.onclick = () => {
        this.activeCategory = key;
        this.renderCategories(true);
        this.renderDishes();
        const dishesEl = document.getElementById('dishesList');
        const stickyBar = document.getElementById('menuCategoryStickyBar');
        if (dishesEl && stickyBar) {
          const stickyTop = stickyBar.getBoundingClientRect().top;
          if (stickyTop > 160 || dishesEl.getBoundingClientRect().top < 90) {
            const destY = window.scrollY + dishesEl.getBoundingClientRect().top - 150;
            window.scrollTo({ top: Math.max(0, destY), behavior: 'smooth' });
          }
        }
      };
      if (active) activeBtnRef = btn;
      return btn;
    };

    frag.appendChild(mkBtn('all', window.I18N?.t('all_menu') || 'All Menu', 'restaurant_menu', totalDishes));
    this.menuData.forEach((cat) => {
      const label = isAr && cat.name_ar ? cat.name_ar : cat.name;
      frag.appendChild(mkBtn(cat.name, label, cat.icon || 'restaurant', cat.products?.length || 0));
    });

    slider.innerHTML = '';
    slider.appendChild(frag);
    if (animateScrollIntoView && activeBtnRef) {
      activeBtnRef.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  },

  setDietaryFilter(filter) {
    this.activeDietary = filter;
    document.querySelectorAll('.dietary-chip').forEach((btn) => {
      const act = btn.dataset.filter === filter;
      btn.classList.toggle('bg-primary-container', act);
      btn.classList.toggle('text-on-primary-container', act);
      btn.classList.toggle('font-bold', act);
      btn.classList.toggle('bg-surface-container', !act);
      btn.classList.toggle('text-on-surface-variant', !act);
    });
    this.renderDishes();
  },

  applyCartVisibilityMode(show) {
    const next = Boolean(show);
    const changed = this.showCart !== next;
    this.showCart = next;

    const viewMenu = document.getElementById('view-menu');
    if (viewMenu) {
      viewMenu.classList.toggle('has-fixed-cart', next);
    }
    const deskBar = document.getElementById('desktopBillSidebar');
    if (deskBar) {
      deskBar.classList.toggle('is-cart-active', next);
      deskBar.classList.add('hidden');
    }
    const mobBar = document.getElementById('mobileFloatingCartBar');
    if (mobBar) {
      const showMob = (this.currentView === 'menu') && next && (this.cart || []).length > 0 && !document.body.classList.contains('hero-visible');
      mobBar.classList.toggle('hidden', !showMob);
    }
    const custFooter = document.getElementById('customizerCartFooter');
    const custNotes = document.getElementById('modalNotesSection');
    if (custFooter) custFooter.classList.toggle('hidden', !next);
    if (custNotes) custNotes.classList.toggle('hidden', !next);

    if (changed) this.renderDishes();
  },

  applyCartControls(s = {}) {
    const showTax = s.show_tax !== '0';
    const showServ = s.show_service !== '0';
    const showCheckout = s.show_cart_checkout_btn !== '0';
    const showWaiter = s.show_cart_waiter_btn !== '0';
    const showArcade = s.show_cart_arcade_btn !== '0';

    document.getElementById('desktopTaxRow')?.classList.toggle('hidden', !showTax);
    document.getElementById('mobileTaxRow')?.classList.toggle('hidden', !showTax);
    document.getElementById('desktopServiceRow')?.classList.toggle('hidden', !showServ);
    document.getElementById('mobileServiceRow')?.classList.toggle('hidden', !showServ);
    document.getElementById('cartCheckoutBtn')?.classList.toggle('hidden', !showCheckout);
    document.getElementById('mobileCartCheckoutBtn')?.classList.toggle('hidden', !showCheckout);

    const wBtn = document.getElementById('cartWaiterBtn');
    const aBtn = document.getElementById('cartArcadeBtn');
    const grid = document.getElementById('cartButtonsGrid');
    if (wBtn) wBtn.classList.toggle('hidden', !showWaiter);
    if (aBtn) aBtn.classList.toggle('hidden', !showArcade);
    if (grid) {
      const visibleCount = (showWaiter ? 1 : 0) + (showArcade ? 1 : 0);
      grid.classList.toggle('hidden', visibleCount === 0);
      grid.classList.toggle('grid-cols-2', visibleCount === 2);
      grid.classList.toggle('grid-cols-1', visibleCount === 1);
    }
  },

  normalizeSearchText(s = '') {
    return String(s || '')
      .toLowerCase()
      .replace(/[\u064B-\u065F]/g, '')
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .trim();
  },

  setMenuLayout(mode) {
    this.menuLayout = (mode === 'list' || mode === 'book') ? 'list' : 'grid';
    localStorage.setItem('salis_menu_layout', this.menuLayout);
    this.updateLayoutToggleButtons();
    this.renderDishes();
    window.SoundEngine?.playTab();
  },

  updateLayoutToggleButtons() {
    const isList = this.menuLayout === 'list' || this.menuLayout === 'book';
    const gridBtn = document.getElementById('menuLayoutGridBtn');
    const listBtn = document.getElementById('menuLayoutListBtn') || document.getElementById('menuLayoutBookBtn');
    if (gridBtn) {
      gridBtn.classList.toggle('bg-primary-container', !isList);
      gridBtn.classList.toggle('text-on-primary-container', !isList);
      gridBtn.classList.toggle('text-on-surface-variant', isList);
    }
    if (listBtn) {
      listBtn.classList.toggle('bg-primary-container', isList);
      listBtn.classList.toggle('text-on-primary-container', isList);
      listBtn.classList.toggle('text-on-surface-variant', !isList);
    }
  },

  _dishActionsHtml(p, isAr) {
    const hasOpts = this.hasDishOptions(p);
    return `
      <div class="flex items-center gap-1.5 shrink-0">
        ${hasOpts ? `
          <button type="button" onclick="event.stopPropagation(); SaliSApp.openCustomizerModal(${p.id})" class="p-1.5 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface-variant hairline transition-all" title="${isAr ? 'خيارات وملاحظات' : 'Options'}">
            <span class="material-symbols-outlined text-[15px]">tune</span>
          </button>
        ` : ''}
        ${this.showCart ? `
          <button type="button" onclick="event.stopPropagation(); SaliSApp.handleDishPlusClick(event, ${p.id})" class="salis-add-plus-btn" aria-label="${isAr ? 'إضافة إلى السلة' : 'Add to cart'}" title="${isAr ? 'أضف للطلب' : 'Add to order'}">
            <span class="material-symbols-outlined text-[18px] sm:text-[20px] pointer-events-none">add</span>
          </button>
        ` : `
          <button type="button" onclick="event.stopPropagation(); SaliSApp.openCustomizerModal(${p.id})" class="p-1.5 rounded-full bg-surface-container-high hover:bg-primary-container hover:text-on-primary-container text-on-surface hairline transition-all" title="${isAr ? 'عرض التفاصيل' : 'View'}">
            <span class="material-symbols-outlined text-[16px]">visibility</span>
          </button>
        `}
      </div>
    `;
  },

  _buildDishCard(p, cat, catLabel, mode, isAr, revealCls) {
    const name = (isAr && p.name_ar ? p.name_ar : p.name) || '';
    const desc = (isAr && p.description_ar ? p.description_ar : p.description) || '';
    const hasImg = this.hasRealImage(p.image_url);
    const priceFmt = window.ThemeEngine ? window.ThemeEngine.formatPrice(p.price) : `$${Number(p.price).toFixed(2)}`;
    const isChef = (p.tags || []).includes('chef');
    const actionsHtml = this._dishActionsHtml(p, isAr);
    const card = document.createElement('article');

    if (mode === 'spotlight' || mode === 'list') {
      card.className = `salis-dish-card salis-spotlight-card group bg-surface-container-low p-3 sm:p-3.5 hairline shadow-sm${hasImg ? '' : ' no-img-card'}${revealCls}`;
      card.innerHTML = `
        ${hasImg ? `
          <div class="salis-card-media salis-touch-lens relative w-24 h-24 sm:w-28 sm:h-28 overflow-hidden bg-surface-container shrink-0 cursor-pointer hairline" onclick="SaliSApp.openCustomizerModal(${p.id})">
            <img src="${p.image_url}" alt="${name.replace(/"/g, '&quot;')}" loading="lazy" decoding="async" onerror="this.parentElement.remove()" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"/>
            <div class="salis-touch-lens-glint"></div>
            ${isChef ? `<span class="absolute top-1.5 start-1.5 px-1.5 py-0.5 rounded-md bg-primary-container text-on-primary-container text-[9px] font-black shadow">★ ${isAr ? 'مميز' : 'Pick'}</span>` : ''}
          </div>
        ` : `
          <div class="w-14 h-14 rounded-2xl bg-primary-container/15 text-primary flex items-center justify-center shrink-0 cursor-pointer hairline self-center" onclick="SaliSApp.openCustomizerModal(${p.id})">
            <span class="material-symbols-outlined text-[24px]">${cat.icon || 'restaurant'}</span>
          </div>
        `}
        <div class="flex-1 min-w-0 flex flex-col justify-between gap-2">
          <div class="cursor-pointer space-y-1" onclick="SaliSApp.openCustomizerModal(${p.id})">
            <div class="flex items-center gap-1.5 flex-wrap">
              ${isChef && !hasImg ? `<span class="px-1.5 py-0.5 rounded-full bg-primary-container/20 text-primary text-[9px] font-black">★ ${isAr ? 'اختيار الشيف' : 'Chef Pick'}</span>` : ''}
              ${p.prep_time ? `<span class="text-[10px] text-on-surface-variant font-semibold opacity-80">⏱ ${p.prep_time}</span>` : ''}
            </div>
            <h4 class="font-extrabold text-sm sm:text-base text-on-surface leading-snug line-clamp-1 group-hover:text-primary transition-colors">${name}</h4>
            ${desc ? `<p class="text-[11px] sm:text-xs text-on-surface-variant line-clamp-2 opacity-90 leading-relaxed">${desc}</p>` : ''}
          </div>
          <div class="flex items-center justify-between gap-2 pt-1.5 border-t border-outline-variant/15">
            <span class="text-sm sm:text-base font-black text-primary tabular-nums">${priceFmt}</span>
            ${actionsHtml}
          </div>
        </div>
      `;
      return card;
    }

    const isCarousel = mode === 'carousel';
    card.className = `salis-dish-card ${isCarousel ? 'salis-h-card' : ''} group flex flex-col bg-surface-container-low p-2.5 sm:p-3.5 hairline shadow-sm${hasImg ? '' : ' no-img-card min-h-[126px]'}${revealCls}`;
    card.innerHTML = `
      ${hasImg ? `
        <div class="salis-card-media ${isCarousel ? 'salis-touch-lens' : ''} relative w-full ${isCarousel ? 'h-32 sm:h-36' : 'h-28 sm:h-36'} overflow-hidden bg-surface-container mb-2 cursor-pointer hairline" onclick="SaliSApp.openCustomizerModal(${p.id})">
          <img src="${p.image_url}" alt="${name.replace(/"/g, '&quot;')}" loading="lazy" decoding="async" onerror="this.parentElement.remove()" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"/>
          ${isCarousel ? '<div class="salis-touch-lens-glint"></div>' : ''}
          ${isChef ? `
            <div class="absolute top-1.5 start-1.5 px-1.5 py-0.5 rounded-md bg-primary-container text-on-primary-container text-[9px] sm:text-[10px] font-bold flex items-center gap-0.5 shadow">
              <span class="material-symbols-outlined text-[11px]">hotel_class</span>
              <span>${window.I18N?.t('bestseller') || 'Bestseller'}</span>
            </div>
          ` : ''}
        </div>
      ` : `
        <div class="flex items-center justify-between gap-1.5 pb-1.5 mb-1.5 border-b border-outline-variant/25 cursor-pointer" onclick="SaliSApp.openCustomizerModal(${p.id})">
          <span class="px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant text-[9px] sm:text-[10px] font-bold truncate hairline">${catLabel}</span>
          ${isChef ? `<span class="px-1.5 py-0.5 rounded-full bg-primary-container text-on-primary-container text-[9px] font-extrabold shrink-0">★</span>` : ''}
        </div>
      `}
      <div class="flex-1 min-w-0 mb-2 cursor-pointer" onclick="SaliSApp.openCustomizerModal(${p.id})">
        <h4 class="font-extrabold text-xs sm:text-sm text-on-surface leading-snug line-clamp-2 group-hover:text-primary transition-colors">${name}</h4>
        ${desc ? `<p class="text-[10px] sm:text-[11px] text-on-surface-variant line-clamp-1 mt-0.5 leading-relaxed opacity-85">${desc}</p>` : ''}
      </div>
      <div class="mt-auto pt-2 flex items-center justify-between gap-1.5 border-t border-outline-variant/15">
        <span class="text-sm sm:text-base font-black text-primary tabular-nums tracking-tight truncate">${priceFmt}</span>
        ${actionsHtml}
      </div>
    `;
    return card;
  },

  renderDishes() {
    this.updateLayoutToggleButtons();
    const container = document.getElementById('dishesList');
    if (!container) return;

    const isAr = window.I18N?.currentLang === 'ar';
    const isList = this.menuLayout === 'list' || this.menuLayout === 'book';
    const q = this.normalizeSearchText(this.searchQuery);
    const sections = [];
    let count = 0;

    this.menuData.forEach((cat) => {
      if (this.activeCategory !== 'all' && cat.name !== this.activeCategory) return;
      const filteredProds = (cat.products || []).filter((p) => {
        if (!q) return true;
        const hay = this.normalizeSearchText(`${p.name || ''} ${p.name_ar || ''} ${p.description || ''} ${p.description_ar || ''} ${cat.name || ''} ${cat.name_ar || ''}`);
        return hay.includes(q);
      });
      if (filteredProds.length > 0) {
        count += filteredProds.length;
        sections.push({ cat, products: filteredProds });
      }
    });

    container.className = 'space-y-7 sm:space-y-8';
    container.innerHTML = '';

    if (count === 0) {
      const noCatalogYet = this.allProducts.length === 0;
      container.innerHTML = `
        <div class="py-12 px-4 text-center bg-surface-container-low rounded-2xl hairline space-y-3">
          <span class="material-symbols-outlined text-4xl text-primary mb-1">${noCatalogYet ? 'restaurant_menu' : 'search_off'}</span>
          <p class="text-sm font-extrabold text-on-surface">${noCatalogYet ? (isAr ? 'القائمة قيد الإعداد حالياً' : 'Menu is currently being prepared') : (isAr ? 'لا توجد أطباق مطابقة للبحث حالياً' : 'No dishes match your filter')}</p>
          <p class="text-xs text-on-surface-variant">${noCatalogYet ? (isAr ? 'يمكن لإدارة المطعم إضافة الأقسام والأصناف الآن من لوحة التحكم لتظهر فوراً للجميع.' : 'Menu items added from the dashboard will appear here immediately.') : ''}</p>
          ${!noCatalogYet ? `<button type="button" onclick="SaliSApp.resetSearchAndFilters()" class="px-5 py-2.5 rounded-xl bg-primary-container text-on-primary-container text-xs font-extrabold">${isAr ? 'مسح البحث وعرض كل الأطباق' : 'Clear search & show all dishes'}</button>` : ''}
        </div>
      `;
      return;
    }

    const frag = document.createDocumentFragment();
    const allowReveal = typeof IntersectionObserver !== 'undefined' &&
      !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const revealCls = allowReveal ? ' salis-reveal-ready' : '';

    sections.forEach(({ cat, products }, secIdx) => {
      const sec = document.createElement('section');
      sec.className = 'space-y-3.5 scroll-mt-36';
      const catLabel = isAr && cat.name_ar ? cat.name_ar : cat.name;

      // Clean Category Section Header Bar
      const header = document.createElement('div');
      header.className = 'flex items-center justify-between gap-2 pb-1.5 border-b border-outline-variant/25';
      header.innerHTML = `
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="w-8 h-8 rounded-xl bg-primary-container/15 text-primary flex items-center justify-center shrink-0 hairline">
            <span class="material-symbols-outlined text-[18px]">${cat.icon || 'restaurant'}</span>
          </div>
          <h3 class="text-sm sm:text-base font-black text-on-surface truncate">${catLabel}</h3>
        </div>
        <span class="px-2.5 py-0.5 rounded-full bg-surface-container text-[10px] sm:text-[11px] font-bold text-on-surface-variant tabular-nums hairline shrink-0">
          ${products.length} ${isAr ? 'صنف' : 'items'}
        </span>
      `;
      sec.appendChild(header);

      if (isList) {
        const listGrid = document.createElement('div');
        listGrid.className = 'grid grid-cols-1 md:grid-cols-2 gap-2.5';
        products.forEach((p) => listGrid.appendChild(this._buildDishCard(p, cat, catLabel, 'list', isAr, revealCls)));
        sec.appendChild(listGrid);
      } else {
        // Diversified Luxury Editorial Rhythm per Category:
        // Tier 1: Horizontal Carousel -> Tier 2: Vertical Spotlight Cards -> Tier 3: 2-Column Paired Grid
        const ordered = [...products].sort((a, b) => {
          const ac = (a.tags || []).includes('chef') ? 0 : 1;
          const bc = (b.tags || []).includes('chef') ? 0 : 1;
          return ac - bc;
        });

        let carouselItems = [];
        let spotlightItems = [];
        let gridItems = [];

        if (ordered.length >= 6) {
          carouselItems = ordered.slice(0, 4);
          spotlightItems = ordered.slice(4, 6);
          gridItems = ordered.slice(6);
        } else if (ordered.length >= 4) {
          carouselItems = ordered.slice(0, 3);
          const rem = ordered.slice(3);
          if (rem.length === 1) spotlightItems = rem;
          else gridItems = rem;
        } else if (ordered.length >= 2) {
          if (secIdx % 2 === 0) {
            spotlightItems = ordered.slice(0, 1);
            gridItems = ordered.slice(1);
          } else {
            carouselItems = ordered;
          }
        } else {
          spotlightItems = ordered;
        }

        if (carouselItems.length) {
          const trackWrap = document.createElement('div');
          trackWrap.className = 'space-y-1.5';
          trackWrap.setAttribute('role', 'region');
          trackWrap.setAttribute('aria-roledescription', 'carousel');
          trackWrap.setAttribute('aria-label', catLabel);
          const track = document.createElement('div');
          track.className = 'salis-h-carousel no-scrollbar';
          carouselItems.forEach((p) => track.appendChild(this._buildDishCard(p, cat, catLabel, 'carousel', isAr, revealCls)));
          trackWrap.appendChild(track);
          sec.appendChild(trackWrap);
        }

        if (spotlightItems.length) {
          const spotStack = document.createElement('div');
          spotStack.className = 'grid grid-cols-1 lg:grid-cols-2 gap-2.5 sm:gap-3';
          spotlightItems.forEach((p) => spotStack.appendChild(this._buildDishCard(p, cat, catLabel, 'spotlight', isAr, revealCls)));
          sec.appendChild(spotStack);
        }

        if (gridItems.length) {
          const pairGrid = document.createElement('div');
          pairGrid.className = 'grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3.5';
          gridItems.forEach((p) => pairGrid.appendChild(this._buildDishCard(p, cat, catLabel, 'grid', isAr, revealCls)));
          sec.appendChild(pairGrid);
        }
      }

      frag.appendChild(sec);
    });

    container.appendChild(frag);
    this._observeDishCardReveals(container);
  },

  _observeDishCardReveals(container) {
    if (this._dishRevealObserver) {
      this._dishRevealObserver.disconnect();
      this._dishRevealObserver = null;
    }
    const cards = container.querySelectorAll('.salis-dish-card.salis-reveal-ready');
    if (!cards.length) return;

    if (typeof IntersectionObserver === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
      cards.forEach((c) => c.classList.remove('salis-reveal-ready'));
      return;
    }

    // Commit initial salis-reveal-ready state before observing so visible cards animate smoothly
    void container.offsetHeight;

    const obs = new IntersectionObserver((entries) => {
      let batchIdx = 0;
      const toReveal = [];
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const card = entry.target;
        obs.unobserve(card);
        const delay = Math.min(batchIdx * 45, 225);
        batchIdx++;
        card.style.transitionDelay = `${delay}ms`;
        toReveal.push({ card, delay });
      });

      if (!toReveal.length) return;
      requestAnimationFrame(() => {
        toReveal.forEach(({ card, delay }) => {
          card.classList.remove('salis-reveal-ready');
          card.classList.add('salis-reveal-in');
          setTimeout(() => {
            card.style.transitionDelay = '';
            card.classList.remove('salis-reveal-in');
          }, delay + 640);
        });
      });
    }, { rootMargin: '0px 0px -24px 0px', threshold: 0.05 });

    cards.forEach((card) => obs.observe(card));
    this._dishRevealObserver = obs;
  },

  // ================= 3D REALISTIC LUXURY BOOKLET SPREAD STUDIO ================= //
  currentBookletSpreadIdx: 0,
  bookletSpreads: [],
  isFlippingBooklet: false,

  renderTorusMagazineView() {
    const stage = document.getElementById('salisBookletStage');
    const rightPageEl = document.getElementById('bookletPageRight');
    const leftPageEl = document.getElementById('bookletPageLeft');
    const dotsWrap = document.getElementById('torusPageDots');
    const titleBadge = document.getElementById('torusPageTitleBadge');
    const counterBadge = document.getElementById('torusPageCounter');
    if (!stage || !rightPageEl || !leftPageEl) return;

    const isAr = window.I18N?.currentLang === 'ar';
    const q = this.normalizeSearchText(this.searchQuery);

    if (dotsWrap) dotsWrap.innerHTML = '';

    // Filter visible categories
    const visibleCategories = this.menuData.filter((cat) => {
      if (this.activeCategory !== 'all' && cat.name !== this.activeCategory) return false;
      const prods = (cat.products || []).filter((p) => {
        if (!q) return true;
        const hay = this.normalizeSearchText(`${p.name || ''} ${p.name_ar || ''} ${p.description || ''} ${p.description_ar || ''} ${cat.name || ''} ${cat.name_ar || ''}`);
        return hay.includes(q);
      });
      return prods.length > 0;
    });

    if (visibleCategories.length === 0) {
      rightPageEl.innerHTML = `
        <div class="w-full py-16 px-4 text-center bg-surface-container-low rounded-3xl space-y-3">
          <span class="material-symbols-outlined text-4xl text-primary">search_off</span>
          <p class="text-sm font-extrabold text-on-surface">${isAr ? 'لا توجد أطباق مطابقة للبحث حالياً' : 'No dishes match your search'}</p>
          <button type="button" onclick="SaliSApp.resetSearchAndFilters()" class="px-5 py-2.5 rounded-xl bg-primary-container text-on-primary-container text-xs font-extrabold">${isAr ? 'عرض كل الأطباق' : 'Show all dishes'}</button>
        </div>
      `;
      leftPageEl.innerHTML = `
        <div class="h-full flex flex-col items-center justify-center text-center p-8 border border-dashed border-outline-variant/30 rounded-2xl opacity-40">
          <img src="/images/default_logo.svg" alt="SaliS" class="w-12 h-12 mb-2"/>
          <span class="text-xs font-bold text-on-surface-variant">SaliS Dine Catalog</span>
        </div>
      `;
      if (titleBadge) titleBadge.textContent = isAr ? 'لا توجد نتائج' : 'No Results';
      if (counterBadge) counterBadge.textContent = '0 / 0';
      this.bookletSpreads = [];
      return;
    }

    // Responsive Page Generation: Single Page on Mobile, Dual Pages on Desktop
    const isMobile = window.innerWidth < 768;
    const pageSize = isMobile ? 3 : 4;

    const pages = [];
    visibleCategories.forEach((cat) => {
      const catLabel = isAr && cat.name_ar ? cat.name_ar : cat.name;
      const prods = (cat.products || []).filter((p) => {
        if (!q) return true;
        const hay = this.normalizeSearchText(`${p.name || ''} ${p.name_ar || ''} ${p.description || ''} ${p.description_ar || ''} ${cat.name || ''} ${cat.name_ar || ''}`);
        return hay.includes(q);
      });

      for (let i = 0; i < prods.length; i += pageSize) {
        pages.push({
          categoryName: catLabel,
          categoryIcon: cat.icon || 'restaurant',
          products: prods.slice(i, i + pageSize),
          partIndex: Math.floor(i / pageSize) + 1,
          totalParts: Math.ceil(prods.length / pageSize)
        });
      }
    });

    const spreads = [];
    if (isMobile) {
      // 1 Page per spread on Mobile
      pages.forEach((page, idx) => {
        spreads.push({
          spreadIndex: idx,
          rightPage: page,
          leftPage: null
        });
      });
    } else {
      // 2 Pages per spread on Desktop
      for (let i = 0; i < pages.length; i += 2) {
        spreads.push({
          spreadIndex: Math.floor(i / 2),
          rightPage: pages[i] || null,
          leftPage: pages[i + 1] || null
        });
      }
    }

    this.bookletSpreads = spreads;
    this.currentBookletSpreadIdx = Math.min(this.currentBookletSpreadIdx || 0, Math.max(0, spreads.length - 1));

    // Build pagination dots
    if (dotsWrap) {
      spreads.forEach((_, idx) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = `torus-page-dot ${idx === this.currentBookletSpreadIdx ? 'active' : ''}`;
        dot.setAttribute('aria-label', `Page ${idx + 1}`);
        dot.onclick = () => this.goToBookletSpread(idx);
        dotsWrap.appendChild(dot);
      });
    }

    this.renderCurrentBookletSpread();
  },

  buildBookletPageHtml(pageData, pageNumber, totalPages) {
    if (!pageData) {
      return `
        <div class="h-full min-h-[420px] flex flex-col items-center justify-center text-center p-6 border border-dashed border-outline-variant/30 rounded-2xl">
          <div class="w-14 h-14 rounded-2xl bg-surface-container flex items-center justify-center p-3 mb-2.5 hairline shadow-inner">
            <img src="/images/default_logo.svg" alt="SaliS" class="w-full h-full object-contain opacity-40"/>
          </div>
          <h3 class="brand-name font-black text-sm text-on-surface/60">SaliS Dine</h3>
          <p class="text-[11px] text-on-surface-variant/60 mt-1 max-w-xs leading-relaxed">أشهى المأكولات والمشروبات المحضرة بشغف</p>
        </div>
      `;
    }

    const isAr = window.I18N?.currentLang === 'ar';
    let dishesHtml = '';

    (pageData.products || []).forEach((p) => {
      const name = (isAr && p.name_ar ? p.name_ar : p.name) || '';
      const desc = (isAr && p.description_ar ? p.description_ar : p.description) || '';
      const priceFmt = window.ThemeEngine ? window.ThemeEngine.formatPrice(p.price) : `$${Number(p.price).toFixed(2)}`;
      const hasImg = this.hasRealImage(p.image_url);
      const isChef = (p.tags || []).includes('chef');

      dishesHtml += `
        <article class="salis-booklet-dish-item group flex items-start gap-3 p-2.5 rounded-2xl bg-surface-container/60 hover:bg-surface-container hairline shadow-xs transition-all duration-200 cursor-pointer"
          onclick="SaliSApp.openCustomizerModal(${p.id})">
          ${hasImg ? `
            <div class="relative w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-surface-container-high shrink-0 hairline shadow-xs">
              <img src="${p.image_url}" alt="${name.replace(/"/g, '&quot;')}" loading="lazy" decoding="async" onerror="this.parentElement.remove()" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
              ${isChef ? `
                <div class="absolute top-1 start-1 px-1.5 py-0.5 rounded-md bg-primary-container text-on-primary-container text-[8px] font-black flex items-center gap-0.5 shadow">
                  <span class="material-symbols-outlined text-[10px]">hotel_class</span>
                </div>
              ` : ''}
            </div>
          ` : ''}

          <div class="flex-1 flex flex-col justify-between min-w-0 h-full">
            <div>
              <div class="flex items-center justify-between gap-1">
                <h4 class="font-black text-xs sm:text-sm text-on-surface group-hover:text-primary transition-colors truncate">${name}</h4>
              </div>
              ${desc ? `<p class="text-[11px] text-on-surface-variant line-clamp-2 mt-0.5 leading-snug opacity-90">${desc}</p>` : ''}
            </div>

            <div class="mt-2 pt-1.5 flex items-center justify-between gap-1 border-t border-outline-variant/15">
              <span class="text-xs sm:text-sm font-black text-primary tabular-nums">${priceFmt}</span>
              <div class="flex items-center gap-1 shrink-0">
                ${this.hasDishOptions(p) ? `
                  <button type="button" onclick="event.stopPropagation(); SaliSApp.openCustomizerModal(${p.id})" class="p-1 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface-variant hairline transition-all" title="${isAr ? 'خيارات وملاحظات' : 'Options'}">
                    <span class="material-symbols-outlined text-[15px]">tune</span>
                  </button>
                ` : ''}
                ${this.showCart ? `
                  <button type="button" onclick="event.stopPropagation(); SaliSApp.handleDishPlusClick(event, ${p.id})" class="w-7 h-7 rounded-lg bg-primary text-on-primary flex items-center justify-center hover:scale-105 active:scale-95 transition-transform shadow-xs" title="${isAr ? 'أضف للطلب' : 'Add'}">
                    <span class="material-symbols-outlined text-[16px]">add</span>
                  </button>
                ` : `
                  <button type="button" onclick="event.stopPropagation(); SaliSApp.openCustomizerModal(${p.id})" class="p-1 rounded-lg bg-surface-container hover:bg-primary-container hover:text-on-primary-container text-on-surface hairline transition-all" title="${isAr ? 'عرض' : 'View'}">
                    <span class="material-symbols-outlined text-[15px]">visibility</span>
                  </button>
                `}
              </div>
            </div>
          </div>
        </article>
      `;
    });

    return `
      <div class="flex flex-col h-full justify-between space-y-3">
        <!-- Page Header -->
        <div class="flex items-center justify-between pb-2.5 border-b border-outline-variant/25">
          <div class="flex items-center gap-2 min-w-0">
            <div class="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 hairline">
              <span class="material-symbols-outlined text-[18px]">${pageData.categoryIcon}</span>
            </div>
            <div class="min-w-0">
              <h3 class="font-extrabold text-xs sm:text-sm text-on-surface truncate">${pageData.categoryName}</h3>
              <span class="text-[10px] text-on-surface-variant">${pageData.products.length} أصناف طازجة</span>
            </div>
          </div>
          <span class="text-[10px] font-mono font-bold text-on-surface-variant px-2 py-0.5 rounded-full bg-surface-container hairline">${pageNumber} / ${totalPages}</span>
        </div>

        <!-- Dishes Grid -->
        <div class="flex-1 grid grid-cols-1 gap-2.5 min-w-0">
          ${dishesHtml}
        </div>
      </div>
    `;
  },

  renderCurrentBookletSpread() {
    const rightPageEl = document.getElementById('bookletPageRight');
    const leftPageEl = document.getElementById('bookletPageLeft');
    const titleBadge = document.getElementById('torusPageTitleBadge');
    const counterBadge = document.getElementById('torusPageCounter');
    const dots = document.querySelectorAll('.torus-page-dot');
    if (!this.bookletSpreads.length || !rightPageEl) return;

    const spread = this.bookletSpreads[this.currentBookletSpreadIdx];
    if (!spread) return;

    const isAr = window.I18N?.currentLang === 'ar';
    const totalSpreads = this.bookletSpreads.length;
    const isMobile = window.innerWidth < 768;

    if (isMobile) {
      rightPageEl.innerHTML = this.buildBookletPageHtml(spread.rightPage, this.currentBookletSpreadIdx + 1, totalSpreads);
      if (leftPageEl) leftPageEl.innerHTML = '';
      if (counterBadge) {
        counterBadge.textContent = isAr
          ? `صفحة ${this.currentBookletSpreadIdx + 1} من ${totalSpreads}`
          : `Page ${this.currentBookletSpreadIdx + 1} of ${totalSpreads}`;
      }
    } else {
      const pageRightNum = this.currentBookletSpreadIdx * 2 + 1;
      const pageLeftNum = this.currentBookletSpreadIdx * 2 + 2;
      const totalPages = totalSpreads * 2;

      rightPageEl.innerHTML = this.buildBookletPageHtml(spread.rightPage, pageRightNum, totalPages);
      if (leftPageEl) {
        leftPageEl.innerHTML = this.buildBookletPageHtml(spread.leftPage, pageLeftNum, totalPages);
      }
      if (counterBadge) {
        counterBadge.textContent = isAr
          ? `صفحة ${pageRightNum} - ${pageLeftNum} من ${totalPages}`
          : `Page ${pageRightNum} - ${pageLeftNum} of ${totalPages}`;
      }
    }

    if (titleBadge && spread.rightPage) {
      titleBadge.textContent = spread.rightPage.categoryName;
    }

    dots.forEach((d, idx) => d.classList.toggle('active', idx === this.currentBookletSpreadIdx));
  },

  flipBookletSpread(delta) {
    if (this.isFlippingBooklet) return;
    if (!this.bookletSpreads.length) return;

    const newIdx = this.currentBookletSpreadIdx + delta;
    if (newIdx < 0 || newIdx >= this.bookletSpreads.length) {
      return;
    }

    this.isFlippingBooklet = true;

    if (window.SoundEngine?.playPageFlip) {
      window.SoundEngine.playPageFlip();
    } else {
      window.SoundEngine?.playTap();
    }

    const spreadEl = document.getElementById('salisBookletSpread');
    if (spreadEl) {
      spreadEl.classList.remove('booklet-slide-next', 'booklet-slide-prev');
      const isRtl = document.documentElement.dir === 'rtl' || window.I18N?.currentLang === 'ar';
      const animClass = (delta > 0) ? (isRtl ? 'booklet-slide-prev' : 'booklet-slide-next') : (isRtl ? 'booklet-slide-next' : 'booklet-slide-prev');
      spreadEl.classList.add(animClass);
    }

    this.currentBookletSpreadIdx = newIdx;
    this.renderCurrentBookletSpread();

    setTimeout(() => {
      if (spreadEl) {
        spreadEl.classList.remove('booklet-slide-next', 'booklet-slide-prev');
      }
      this.isFlippingBooklet = false;
    }, 280);
  },

  goToBookletSpread(idx) {
    if (this.isFlippingBooklet || idx === this.currentBookletSpreadIdx) return;
    const delta = idx > this.currentBookletSpreadIdx ? 1 : -1;
    this.currentBookletSpreadIdx = Math.max(0, Math.min(idx - delta, this.bookletSpreads.length - 1));
    this.flipBookletSpread(delta);
  },

  // Backward compatible aliases
  scrollTorusPage(delta) {
    this.flipBookletSpread(delta);
  },

  goToTorusPage(index) {
    this.goToBookletSpread(index);
  },

  // ================= 360° TURNTABLE PLATTER INTERACTION ================= //
  initTurntableInteraction() {
    const stage = document.getElementById('salisTurntableStage');
    const disc = document.getElementById('salisTurntableDisc');
    if (!stage || !disc) return;

    let rot = 0;
    let isHovered = false;
    let animId = null;

    const spinStep = () => {
      if (isHovered) {
        rot += 0.85;
        disc.style.transform = `rotate(${rot}deg) scale(1.04)`;
        animId = requestAnimationFrame(spinStep);
      }
    };

    stage.addEventListener('mouseenter', () => {
      isHovered = true;
      cancelAnimationFrame(animId);
      animId = requestAnimationFrame(spinStep);
    });

    stage.addEventListener('mouseleave', () => {
      isHovered = false;
      cancelAnimationFrame(animId);
      const snapRot = Math.round(rot / 360) * 360;
      disc.style.transform = `rotate(${snapRot}deg) scale(1)`;
      rot = snapRot % 360;
    });

    // Touch support for mobile devices: starts spinning when touched, and rotates on drag
    let touchStartX = 0;
    stage.addEventListener('touchstart', (e) => {
      isHovered = true;
      cancelAnimationFrame(animId);
      animId = requestAnimationFrame(spinStep);
      if (e.touches[0]) touchStartX = e.touches[0].clientX;
    }, { passive: true });

    stage.addEventListener('touchmove', (e) => {
      if (e.touches[0]) {
        const delta = e.touches[0].clientX - touchStartX;
        rot += delta * 0.5;
        disc.style.transform = `rotate(${rot}deg) scale(1.04)`;
        touchStartX = e.touches[0].clientX;
      }
    }, { passive: true });

    stage.addEventListener('touchend', () => {
      isHovered = false;
      cancelAnimationFrame(animId);
      disc.style.transform = `rotate(${rot}deg) scale(1)`;
    }, { passive: true });

    disc.addEventListener('click', () => {
      const rect = disc.getBoundingClientRect();
      const clickX = rect.left + rect.width / 2;
      const clickY = rect.top + rect.height / 2;
      window.ParticleFx?.fireCelebration(clickX, clickY);
      window.SoundEngine?.playOrderSuccess();
      const isAr = window.I18N?.currentLang === 'ar';
      this.toast(isAr ? '⭐ طبق التوقيع الفاخر اليوم من اختيار الشيف!' : "⭐ Chef's Signature Selection Today!", 'info');
    });
  },

  // ================= DYNAMIC OFFERS CAROUSEL & 360° TURNTABLE ================= //
  currentSignatureOfferIdx: 0,
  signatureOffers: [],

  async loadOffers() {
    try {
      const res = await fetch('/api/offers', { cache: 'no-store' });
      const data = await res.json();
      if (data && data.success) {
        this.signatureOffers = Array.isArray(data.offers) ? data.offers : [];
        if (this.currentSignatureOfferIdx >= this.signatureOffers.length) {
          this.currentSignatureOfferIdx = 0;
        }
      }
    } catch (_) {
      this.signatureOffers = [];
    }
    this.initSignatureOffers();
  },

  syncSignatureVisibility() {
    const showcase = document.getElementById('salisSignatureShowcase');
    if (!showcase) return;
    const enabled = window.ThemeEngine?.settings?.offers_enabled !== '0';
    const hasOffers = Array.isArray(this.signatureOffers) && this.signatureOffers.length > 0;
    showcase.classList.toggle('hidden', !(enabled && hasOffers));
  },

  initSignatureOffers() {
    this.syncSignatureVisibility();
    const total = this.signatureOffers.length;
    const nav = document.getElementById('signatureCarouselNav');
    if (nav) nav.classList.toggle('hidden', total <= 1);

    const dotsWrap = document.getElementById('signatureOfferDots');
    if (dotsWrap) {
      dotsWrap.innerHTML = this.signatureOffers.map((_, idx) => `
        <button type="button" class="signature-offer-dot ${idx === this.currentSignatureOfferIdx ? 'active' : ''}"
          onclick="SaliSApp.goToSignatureOffer(${idx})" title="عرض ${idx + 1}" aria-label="عرض ${idx + 1}"></button>
      `).join('');
    }

    const showcase = document.getElementById('salisSignatureShowcase');
    if (showcase && !showcase._swipeBound) {
      showcase._swipeBound = true;
      let startX = 0;
      let startY = 0;
      showcase.addEventListener('touchstart', (e) => {
        if (e.touches && e.touches[0]) {
          startX = e.touches[0].clientX;
          startY = e.touches[0].clientY;
        }
      }, { passive: true });

      showcase.addEventListener('touchend', (e) => {
        if (!e.changedTouches || !e.changedTouches[0] || this.signatureOffers.length <= 1) return;
        const diffX = e.changedTouches[0].clientX - startX;
        const diffY = e.changedTouches[0].clientY - startY;
        if (Math.abs(diffX) > 40 && Math.abs(diffX) > Math.abs(diffY)) {
          const isRtl = document.documentElement.dir === 'rtl' || window.I18N?.currentLang === 'ar';
          if (diffX > 0) {
            SaliSApp.switchSignatureOffer(isRtl ? 1 : -1);
          } else {
            SaliSApp.switchSignatureOffer(isRtl ? -1 : 1);
          }
        }
      }, { passive: true });
    }

    this.renderSignatureOffer();
  },

  goToSignatureOffer(index) {
    if (index === this.currentSignatureOfferIdx) return;
    const delta = index > this.currentSignatureOfferIdx ? 1 : -1;
    this.currentSignatureOfferIdx = index;
    this.renderSignatureOffer(delta);
  },

  switchSignatureOffer(delta) {
    const total = this.signatureOffers.length;
    if (total <= 1) return;
    window.SoundEngine?.playTap();
    this.currentSignatureOfferIdx = (this.currentSignatureOfferIdx + delta + total) % total;
    this.renderSignatureOffer(delta);
  },

  renderSignatureOffer(delta = 1) {
    this.syncSignatureVisibility();
    const offer = this.signatureOffers[this.currentSignatureOfferIdx];
    if (!offer) return;

    const isAr = window.I18N?.currentLang === 'ar';
    const total = this.signatureOffers.length;

    const bodyEl = document.getElementById('signatureOfferBody');
    if (bodyEl) {
      bodyEl.classList.remove('signature-slide-next', 'signature-slide-prev');
      void bodyEl.offsetWidth;
      const isRtl = document.documentElement.dir === 'rtl' || isAr;
      const animClass = (delta > 0)
        ? (isRtl ? 'signature-slide-prev' : 'signature-slide-next')
        : (isRtl ? 'signature-slide-next' : 'signature-slide-prev');
      bodyEl.classList.add(animClass);
      setTimeout(() => bodyEl.classList.remove('signature-slide-next', 'signature-slide-prev'), 300);
    }

    const idxBadge = document.getElementById('signatureOfferIndexBadge');
    if (idxBadge) {
      idxBadge.textContent = isAr
        ? `عرض ${this.currentSignatureOfferIdx + 1} من ${total}`
        : `Offer ${this.currentSignatureOfferIdx + 1} of ${total}`;
    }

    const discountTxt = isAr ? (offer.discount_ar || offer.discount_en || '') : (offer.discount_en || offer.discount_ar || '');
    const discountBadge = document.getElementById('signatureOfferDiscountBadge');
    const discountText = document.getElementById('signatureDiscountText');
    if (discountBadge) discountBadge.classList.toggle('hidden', !discountTxt);
    if (discountText) discountText.textContent = discountTxt;

    const badgeEl = document.getElementById('signatureOfferBadge');
    if (badgeEl) badgeEl.textContent = isAr ? (offer.badge_ar || offer.badge_en || 'عرض خاص') : (offer.badge_en || offer.badge_ar || 'Special Offer');

    const ratingEl = document.getElementById('signatureOfferRating');
    if (ratingEl) ratingEl.textContent = offer.rating || '5.0 ★';

    const titleEl = document.getElementById('signatureDishTitle');
    if (titleEl) titleEl.textContent = isAr ? (offer.title_ar || offer.title_en || '') : (offer.title_en || offer.title_ar || '');

    const descEl = document.getElementById('signatureDishDesc');
    if (descEl) descEl.textContent = isAr ? (offer.desc_ar || offer.desc_en || '') : (offer.desc_en || offer.desc_ar || '');

    const tagsEl = document.getElementById('signatureOfferTags');
    if (tagsEl) {
      const rawTags = isAr ? (offer.tags_ar || offer.tags_en || '') : (offer.tags_en || offer.tags_ar || '');
      const tagList = Array.isArray(rawTags)
        ? rawTags
        : String(rawTags).split(',').map((t) => t.trim()).filter(Boolean);
      tagsEl.innerHTML = tagList.map((t) => `
        <span class="px-2.5 py-1 rounded-xl bg-surface-container flex items-center gap-1 hairline shadow-xs">
          <span class="material-symbols-outlined text-[13px] text-primary">verified</span>
          <span>${t}</span>
        </span>
      `).join('');
    }

    const priceNum = Number(offer.price || 0);
    const oldNum = Number(offer.old_price || 0);
    const priceEl = document.getElementById('signatureDishPrice');
    if (priceEl) {
      priceEl.textContent = window.ThemeEngine ? window.ThemeEngine.formatPrice(priceNum) : `${priceNum} ج.م`;
    }

    const oldPriceEl = document.getElementById('signatureDishOldPrice');
    if (oldPriceEl) {
      const showOld = oldNum > priceNum;
      oldPriceEl.classList.toggle('hidden', !showOld);
      oldPriceEl.textContent = showOld
        ? (window.ThemeEngine ? window.ThemeEngine.formatPrice(oldNum) : `${oldNum} ج.م`)
        : '';
    }

    const imgEl = document.getElementById('signatureDishImage');
    if (imgEl) {
      imgEl.src = (offer.image_url || '').trim() || '/images/default_logo.svg';
    }

    // Spatial Browsing Depth Peeks (Previous / Next Offers orbiting center)
    const spatialOn = window.ThemeEngine?.settings?.spatial_offers_enabled !== '0';
    const prevWrap = document.getElementById('signatureSpatialPrev');
    const nextWrap = document.getElementById('signatureSpatialNext');
    const prevImg = document.getElementById('signatureSpatialPrevImg');
    const nextImg = document.getElementById('signatureSpatialNextImg');
    if (prevWrap && nextWrap) {
      const showSpatial = spatialOn && total > 1;
      prevWrap.classList.toggle('hidden', !showSpatial);
      nextWrap.classList.toggle('hidden', !showSpatial);
      if (showSpatial) {
        const prevOffer = this.signatureOffers[(this.currentSignatureOfferIdx - 1 + total) % total];
        const nextOffer = this.signatureOffers[(this.currentSignatureOfferIdx + 1) % total];
        if (prevImg) prevImg.src = (prevOffer?.image_url || '').trim() || '/images/default_logo.svg';
        if (nextImg) nextImg.src = (nextOffer?.image_url || '').trim() || '/images/default_logo.svg';
      }
    }

    const linkedProd = offer.product_id ? (this.allProducts || []).find((p) => Number(p.id) === Number(offer.product_id)) : null;
    const custBtn = document.getElementById('signatureCustomizeBtn');
    if (custBtn) {
      custBtn.classList.toggle('hidden', !linkedProd);
    }

    const addBtn = document.getElementById('signatureQuickAddBtn');
    if (addBtn) {
      addBtn.classList.toggle('hidden', !this.showCart);
    }

    document.querySelectorAll('.signature-offer-dot').forEach((d, idx) => {
      d.classList.toggle('active', idx === this.currentSignatureOfferIdx);
    });
  },

  syncSignatureShowcaseDish() {
    this.renderSignatureOffer();
  },

  quickAddSignatureDish(e) {
    const offer = this.signatureOffers[this.currentSignatureOfferIdx];
    if (!offer) return;
    const isAr = window.I18N?.currentLang === 'ar';
    const linkedProd = offer.product_id ? (this.allProducts || []).find((p) => Number(p.id) === Number(offer.product_id)) : null;

    if (linkedProd && this.hasDishOptions(linkedProd)) {
      this.openCustomizerModal(linkedProd.id);
      return;
    }

    const title = isAr ? (offer.title_ar || offer.title_en) : (offer.title_en || offer.title_ar);
    const badge = isAr ? (offer.badge_ar || 'عرض مميز') : (offer.badge_en || 'Special Offer');
    const unitPrice = Number(offer.price || 0);
    const pid = linkedProd ? linkedProd.id : null;

    this._upsertCartItem({
      product_id: pid,
      offer_id: offer.id || null,
      name: title,
      image_url: offer.image_url || linkedProd?.image_url || '',
      unit_price: unitPrice,
      quantity: 1,
      size_name: badge,
      addons: [],
      doneness: '',
      notes: isAr ? 'طلب عرض خاص' : 'Special Offer'
    });

    this.persistCart();
    this.renderCart();

    if (e) {
      this.animateAddToCart(e.currentTarget || document.getElementById('signatureQuickAddBtn'));
    } else {
      window.SoundEngine?.playAddToCart();
    }
    window.ParticleFx?.fireCelebration(window.innerWidth / 2, window.innerHeight / 2);
    this.toast(isAr ? `⭐ تمت إضافة العرض "${title}" للسلة بنجاح ✓` : `⭐ Added "${title}" to your order ✓`, 'success');
  },

  customizeSignatureDish() {
    const offer = this.signatureOffers[this.currentSignatureOfferIdx];
    if (!offer) return;
    const existingProd = offer.product_id ? (this.allProducts || []).find((p) => Number(p.id) === Number(offer.product_id)) : null;
    if (existingProd) {
      this.openCustomizerModal(existingProd.id);
    } else {
      this.quickAddSignatureDish();
    }
  },

  // ================= GUEST MEMORIES & REAL REVIEWS (NO DEMO DATA) ================= //
  guestMoments: [],
  selectedGuestPhotoBase64: '',
  guestRating: 5,

  async loadGuestMoments() {
    try {
      const res = await fetch('/api/guest-moments', { cache: 'no-store' });
      const data = await res.json();
      if (data && data.success && Array.isArray(data.moments)) {
        this.guestMoments = data.moments;
      } else {
        this.guestMoments = [];
      }
    } catch (_) {
      this.guestMoments = [];
    }
    this.renderGuestMoments();
  },

  setGuestRating(stars) {
    this.guestRating = Math.min(5, Math.max(1, parseInt(stars, 10) || 5));
    document.querySelectorAll('.guest-star-btn').forEach((btn) => {
      const s = parseInt(btn.dataset.star, 10);
      btn.classList.toggle('text-amber-400', s <= this.guestRating);
      btn.classList.toggle('text-on-surface-variant/30', s > this.guestRating);
    });
  },

  renderGuestMoments() {
    const targets = [
      document.getElementById('guestMomentsTrack'),
      document.getElementById('memoriesViewTrack')
    ].filter(Boolean);
    if (!targets.length) return;
    const isAr = window.I18N?.currentLang === 'ar';

    const emptyHtml = `
      <div class="col-span-full py-10 px-4 text-center rounded-2xl bg-surface-container-low hairline space-y-2">
        <span class="material-symbols-outlined text-3xl text-primary">reviews</span>
        <p class="text-on-surface text-xs sm:text-sm font-extrabold">
          ${isAr ? 'لا توجد ذكريات أو تقييمات مضافة بعد — كن أول من يشارك تجربته معنا!' : 'No memories or reviews yet — be the first to share your experience!'}
        </p>
      </div>
    `;

    if (!this.guestMoments.length) {
      targets.forEach((t) => { t.innerHTML = emptyHtml; });
      return;
    }

    const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const html = this.guestMoments.map((m) => {
      const gName = esc(isAr ? m.guest_name : (m.guest_name_en || m.guest_name));
      const gCap = esc(isAr ? m.caption : (m.caption_en || m.caption));
      const gTbl = esc(isAr ? m.table_number : (m.table_number_en || m.table_number || ''));
      const starsCount = Math.min(5, Math.max(1, parseInt(m.rating || '5', 10) || 5));
      const starsStr = '★'.repeat(starsCount) + '☆'.repeat(5 - starsCount);
      const hasPhoto = Boolean((m.image_url || '').trim());

      return `
        <article class="salis-guest-card flex flex-col justify-between gap-2.5">
          ${hasPhoto ? `
            <div class="salis-polaroid-frame cursor-pointer" onclick="SaliSApp.openMediaLightbox('image', '${esc(m.image_url)}', '${gName}')">
              <img src="${esc(m.image_url)}" alt="${gName}" class="w-full h-full object-cover" loading="lazy" />
              ${gTbl ? `<div class="salis-polaroid-watermark"><span>${gTbl}</span></div>` : ''}
            </div>
          ` : `
            <div class="flex items-center justify-between gap-2 pt-1">
              <div class="w-9 h-9 rounded-xl bg-primary-container/15 text-primary flex items-center justify-center shrink-0">
                <span class="material-symbols-outlined text-[19px]">format_quote</span>
              </div>
              <span class="text-amber-400 text-sm tracking-tight" aria-label="${starsCount} stars">${starsStr}</span>
            </div>
          `}

          <div class="space-y-1 min-w-0 flex-1">
            <div class="flex items-center justify-between gap-2">
              <h4 class="font-black text-xs text-on-surface truncate">${gName}</h4>
              ${hasPhoto ? `<span class="text-amber-400 text-[11px] shrink-0">${starsStr}</span>` : ''}
            </div>
            ${!hasPhoto && gTbl ? `<div class="text-[10px] font-bold text-primary truncate">${gTbl}</div>` : ''}
            ${gCap ? `<p class="text-xs text-on-surface-variant leading-relaxed line-clamp-3">${gCap}</p>` : ''}
          </div>

          <div class="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant/20">
            <span class="text-[10px] text-on-surface-variant">${hasPhoto ? (isAr ? 'ذكرى وصورة' : 'Photo Memory') : (isAr ? 'تقييم عميل' : 'Guest Review')}</span>
            <button type="button" onclick="SaliSApp.likeGuestMoment(${m.id})"
              class="flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-container hover:bg-red-500/10 hover:text-red-500 text-on-surface-variant text-[11px] font-bold hairline transition-colors shrink-0"
              title="${isAr ? 'أعجبني' : 'Like'}">
              <span class="material-symbols-outlined text-[14px] text-red-500">favorite</span>
              <span id="momentLikes_${m.id}" class="tabular-nums">${m.likes_count || 0}</span>
            </button>
          </div>
        </article>
      `;
    }).join('');

    targets.forEach((t) => { t.innerHTML = html; });
  },

  openGuestSelfieModal() {
    const modal = document.getElementById('guestSelfieModal');
    if (modal) {
      this.setGuestRating(5);
      modal.classList.remove('hidden');
      this.syncBodyScrollLock();
      window.SoundEngine?.playTap();
    }
  },

  closeGuestSelfieModal() {
    const modal = document.getElementById('guestSelfieModal');
    if (modal) {
      modal.classList.add('hidden');
    }
    this.syncBodyScrollLock();
    this.selectedGuestPhotoBase64 = '';
    const preview = document.getElementById('guestPhotoPreviewImg');
    const placeholder = document.getElementById('guestPhotoPlaceholder');
    if (preview) { preview.src = ''; preview.classList.add('hidden'); }
    if (placeholder) { placeholder.classList.remove('hidden'); }
  },

  handleGuestPhotoSelect(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      this.selectedGuestPhotoBase64 = evt.target.result;
      const preview = document.getElementById('guestPhotoPreviewImg');
      const placeholder = document.getElementById('guestPhotoPlaceholder');
      if (preview) {
        preview.src = evt.target.result;
        preview.classList.remove('hidden');
      }
      if (placeholder) {
        placeholder.classList.add('hidden');
      }
      window.SoundEngine?.playTap();
    };
    reader.readAsDataURL(file);
  },

  async submitGuestMoment() {
    const isAr = window.I18N?.currentLang === 'ar';
    const nameInput = document.getElementById('guestMomentNameInput');
    const captionInput = document.getElementById('guestMomentCaptionInput');
    const tableInput = document.getElementById('guestMomentTableInput');
    const submitBtn = document.getElementById('guestMomentSubmitBtn');

    const guest_name = (nameInput?.value || '').trim();
    const caption = (captionInput?.value || '').trim();
    const table_number = (tableInput?.value || '').trim() || (this.tableNumber && this.tableNumber !== 'takeaway' ? `طاولة #${this.tableNumber}` : '');

    if (!guest_name) {
      this.toast(isAr ? 'يرجى كتابة اسمك الكريم' : 'Please enter your name', 'warn', true);
      nameInput?.focus();
      return;
    }

    if (!this.selectedGuestPhotoBase64 && !caption) {
      this.toast(isAr ? 'يرجى كتابة رأيك أو إرفاق صورة على الأقل' : 'Please write a review or attach a photo', 'warn', true);
      captionInput?.focus();
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = `<span class="material-symbols-outlined text-[18px] animate-spin">sync</span><span>${isAr ? 'جاري النشر...' : 'Publishing...'}</span>`;
    }

    try {
      const res = await fetch('/api/guest-moments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guest_name,
          caption,
          table_number,
          rating: this.guestRating || 5,
          image_base64: this.selectedGuestPhotoBase64 || ''
        })
      });
      const data = await res.json();
      if (data && data.success && data.moment) {
        this.guestMoments.unshift(data.moment);
        this.renderGuestMoments();
        this.closeGuestSelfieModal();
        window.SoundEngine?.playOrderSuccess();
        window.ParticleFx?.fireCelebration(window.innerWidth / 2, window.innerHeight / 2);
        this.toast(isAr ? '🎉 شكراً لك! تم نشر مشاركتك في قسم الذكريات والآراء ✓' : '🎉 Published to Memories & Reviews!', 'success', true);
        if (nameInput) nameInput.value = '';
        if (captionInput) captionInput.value = '';
        if (tableInput) tableInput.value = '';
      } else {
        this.toast(data?.error || 'تعذر نشر المشاركة', 'error', true);
      }
    } catch (err) {
      this.toast(isAr ? 'تعذر الاتصال بالسيرفر، حاول مرة أخرى' : 'Network error, please try again', 'error', true);
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = `<span class="material-symbols-outlined text-[18px]">publish</span><span>${isAr ? 'نشر في الذكريات والآراء' : 'Publish Memory & Review'}</span>`;
      }
    }
  },

  async likeGuestMoment(id) {
    window.SoundEngine?.playTap();
    const counterEl = document.getElementById(`momentLikes_${id}`);
    if (counterEl) {
      const current = parseInt(counterEl.textContent, 10) || 0;
      counterEl.textContent = String(current + 1);
      counterEl.parentElement?.classList.add('text-red-500', 'scale-110');
      setTimeout(() => counterEl.parentElement?.classList.remove('scale-110'), 250);
    }

    try {
      await fetch(`/api/guest-moments/${id}/like`, { method: 'POST' });
    } catch (e) {
      // Optimistic update succeeded
    }
  },

  // ================= CINEMATIC MEDIA LIGHTBOX ================= //
  openMediaLightbox(type, src, title) {
    window.SoundEngine?.playTap();
    const modal = document.getElementById('venueMediaLightboxModal');
    const content = document.getElementById('lightboxMediaContent');
    const titleEl = document.getElementById('lightboxMediaTitle');

    if (!modal || !content) return;

    if (titleEl) titleEl.textContent = title || 'سالس داين • SaliS Dine';

    if (type === 'video') {
      content.innerHTML = `
        <video src="${src}" controls autoplay playsinline class="max-h-[75vh] max-w-full rounded-2xl shadow-2xl bg-black outline-none"></video>
      `;
    } else {
      content.innerHTML = `
        <img src="${src}" alt="${title || 'Venue'}" class="max-h-[75vh] max-w-full object-contain rounded-2xl shadow-2xl" />
      `;
    }

    modal.classList.remove('hidden');
    this.syncBodyScrollLock();
  },

  closeMediaLightbox() {
    const modal = document.getElementById('venueMediaLightboxModal');
    const content = document.getElementById('lightboxMediaContent');
    if (modal) {
      modal.classList.add('hidden');
    }
    this.syncBodyScrollLock();
    if (content) {
      // Pause any playing video
      const vid = content.querySelector('video');
      if (vid) vid.pause();
      content.innerHTML = '';
    }
  },

  resetSearchAndFilters() {
    const inp = document.getElementById('dishSearchInput');
    const clearBtn = document.getElementById('clearSearchBtn');
    if (inp) inp.value = '';
    if (clearBtn) clearBtn.classList.add('hidden');
    this.searchQuery = '';
    this.activeCategory = 'all';
    this.renderCategories();
    this.renderDishes();
  },

  hasDishOptions(prod) {
    return Boolean(
      (Array.isArray(prod?.options) && prod.options.length > 0) ||
      (Array.isArray(prod?.sizes) && prod.sizes.length > 0) ||
      (Array.isArray(prod?.addons) && prod.addons.length > 0)
    );
  },

  getEffectiveOptionGroups(prod) {
    if (!prod) return [];
    if (Array.isArray(prod.options) && prod.options.length > 0) {
      return prod.options;
    }
    const groups = [];
    if (Array.isArray(prod.sizes) && prod.sizes.length > 0) {
      groups.push({
        id: 'legacy_sizes',
        title: 'Size',
        title_ar: 'اختر الحجم / النوع',
        type: 'single',
        required: true,
        options: prod.sizes.map((s, idx) => ({
          id: `ls_${s.id || idx}`,
          name: s.name || s.name_ar || '',
          name_ar: s.name_ar || s.name || '',
          price_delta: Number(s.price_delta || 0),
          is_default: Boolean(s.is_default || idx === 0),
          sub_groups: []
        }))
      });
    }
    if (Array.isArray(prod.addons) && prod.addons.length > 0) {
      groups.push({
        id: 'legacy_addons',
        title: 'Add-ons',
        title_ar: 'إضافات اختيارية',
        type: 'multi',
        required: false,
        options: prod.addons.map((a, idx) => ({
          id: `la_${a.id || idx}`,
          name: a.name || a.name_ar || '',
          name_ar: a.name_ar || a.name || '',
          price_delta: Number(a.price || 0),
          is_default: Boolean(a.is_selected_default),
          sub_groups: []
        }))
      });
    }
    return groups;
  },

  buildDefaultSelectionMap(groups, map = new Map()) {
    if (!Array.isArray(groups)) return map;
    for (const grp of groups) {
      const selected = new Set();
      const opts = grp.options || [];
      if (grp.type === 'multi') {
        for (const o of opts) {
          if (o.is_default) {
            selected.add(o.id);
            this.buildDefaultSelectionMap(o.sub_groups || [], map);
          }
        }
      } else {
        const defOpt = opts.find((o) => o.is_default) || (grp.required && opts.length ? opts[0] : null);
        if (defOpt) {
          selected.add(defOpt.id);
          this.buildDefaultSelectionMap(defOpt.sub_groups || [], map);
        }
      }
      map.set(grp.id, selected);
    }
    return map;
  },

  collectSelectedSummary(groups, map, isAr) {
    const labels = [];
    let delta = 0;
    const walk = (gList) => {
      for (const grp of gList || []) {
        const selSet = map.get(grp.id);
        if (!selSet || selSet.size === 0) continue;
        for (const opt of grp.options || []) {
          if (selSet.has(opt.id)) {
            const oLabel = (isAr && opt.name_ar) ? opt.name_ar : (opt.name || opt.name_ar);
            if (oLabel) labels.push(oLabel);
            delta += Number(opt.price_delta || 0);
            if (Array.isArray(opt.sub_groups) && opt.sub_groups.length > 0) {
              walk(opt.sub_groups);
            }
          }
        }
      }
    };
    walk(groups);
    return { labels, delta };
  },

  // ================= QUICK ADD & PROGRESSIVE NESTED OPTIONS MODAL ================= //
  _upsertCartItem(entry) {
    const qtyToAdd = Math.max(1, parseInt(entry.quantity || 1, 10) || 1);
    const normStr = (v) => String(v ?? '').trim();
    const normArr = (a) => JSON.stringify(Array.isArray(a) ? a : []);
    const existing = this.cart.find((i) =>
      Number(i.product_id || 0) === Number(entry.product_id || 0) &&
      Number(i.offer_id || 0) === Number(entry.offer_id || 0) &&
      normStr(i.name) === normStr(entry.name) &&
      Number(i.unit_price || 0) === Number(entry.unit_price || 0) &&
      normStr(i.size_name) === normStr(entry.size_name) &&
      normStr(i.doneness) === normStr(entry.doneness) &&
      normStr(i.notes) === normStr(entry.notes) &&
      normArr(i.addons) === normArr(entry.addons)
    );
    if (existing) {
      existing.quantity = (parseInt(existing.quantity || 1, 10) || 1) + qtyToAdd;
      return existing;
    }
    this.cart.push({ ...entry, quantity: qtyToAdd });
    return this.cart[this.cart.length - 1];
  },

  quickAddDish(productId) {
    if (!this.showCart) return;
    const prod = this.allProducts.find((p) => p.id === productId);
    if (!prod) return;
    const isAr = window.I18N?.currentLang === 'ar';
    const dishName = (isAr && prod.name_ar) ? prod.name_ar : prod.name;

    const groups = this.getEffectiveOptionGroups(prod);
    const defMap = this.buildDefaultSelectionMap(groups);
    const { labels, delta } = this.collectSelectedSummary(groups, defMap, isAr);

    this._upsertCartItem({
      product_id: prod.id,
      name: dishName,
      image_url: this.hasRealImage(prod.image_url) ? prod.image_url : '',
      unit_price: (Number(prod.price) || 0) + delta,
      quantity: 1,
      size_name: labels.join(' • '),
      addons: [],
      doneness: '',
      notes: ''
    });

    this.persistCart();
    this.renderCart();
    this.toast(isAr ? `تمت إضافة "${dishName}" للسلة ✓` : `Added "${dishName}" to cart ✓`, 'success');
  },

  openCustomizerModal(productId) {
    const prod = this.allProducts.find((p) => p.id === productId);
    if (!prod) return;
    this.activeProduct = prod;
    this.customizerQty = 1;
    this.selectedDoneness = '';

    const isAr = window.I18N?.currentLang === 'ar';
    const dishTitle = (isAr && prod.name_ar) ? prod.name_ar : prod.name;
    const hasImg = this.hasRealImage(prod.image_url);

    document.getElementById('modalDishTitle').textContent = dishTitle;
    document.getElementById('modalNoImgTitle').textContent = dishTitle;
    document.getElementById('modalDishDesc').textContent = (isAr && prod.description_ar) ? prod.description_ar : (prod.description || '');
    document.getElementById('modalSpecialNotes').value = '';

    const imgHeaderBox = document.getElementById('modalImgHeaderBox');
    const noImgBar = document.getElementById('modalNoImgHeaderBar');
    const imgEl = document.getElementById('modalDishImg');
    if (hasImg && imgEl) {
      imgHeaderBox?.classList.remove('hidden');
      noImgBar?.classList.add('hidden');
      imgEl.src = prod.image_url;
      imgEl.onerror = () => {
        imgHeaderBox?.classList.add('hidden');
        noImgBar?.classList.remove('hidden');
      };
    } else {
      imgHeaderBox?.classList.add('hidden');
      noImgBar?.classList.remove('hidden');
      if (imgEl) imgEl.removeAttribute('src');
    }

    // Dynamic Progressive Option Groups (Zero fixed options)
    const groups = this.getEffectiveOptionGroups(prod);
    this.activeOptionGroups = groups;
    this.selectedOptionMap = this.buildDefaultSelectionMap(groups);
    this.renderCustomizerOptionGroups();

    const noteSec = document.getElementById('modalNotesSection');
    const footerSec = document.getElementById('customizerCartFooter');
    if (noteSec) noteSec.classList.toggle('hidden', !this.showCart);
    if (footerSec) footerSec.classList.toggle('hidden', !this.showCart);

    this.syncCustomizerModalTotals();
    document.getElementById('customizerModal')?.classList.remove('hidden');
    this.syncBodyScrollLock();
  },

  renderCustomizerOptionGroups() {
    const container = document.getElementById('modalDynamicOptionsContainer');
    if (!container) return;
    const groups = this.activeOptionGroups || [];
    if (groups.length === 0) {
      container.classList.add('hidden');
      container.innerHTML = '';
      return;
    }
    container.classList.remove('hidden');
    const isAr = window.I18N?.currentLang === 'ar';
    const fmt = (v) => window.ThemeEngine?.formatPrice(v) || `${Number(v).toFixed(2)}`;

    const renderGroupHtml = (grp, depth = 0) => {
      const gTitle = (isAr && grp.title_ar) ? grp.title_ar : (grp.title || grp.title_ar);
      const selSet = this.selectedOptionMap.get(grp.id) || new Set();
      const inputType = grp.type === 'multi' ? 'checkbox' : 'radio';
      const wrapperCls = depth > 0
        ? 'mt-2 ms-3 ps-3 border-s-2 border-primary-container/60 space-y-2'
        : 'p-3 rounded-2xl bg-surface-container/60 hairline space-y-2';

      const optsHtml = (grp.options || []).map((opt) => {
        const isChecked = selSet.has(opt.id);
        const oName = (isAr && opt.name_ar) ? opt.name_ar : (opt.name || opt.name_ar);
        const delta = Number(opt.price_delta || 0);
        const deltaTxt = delta > 0 ? `+${fmt(delta)}` : (delta < 0 ? fmt(delta) : '');
        const subHtml = (isChecked && Array.isArray(opt.sub_groups) && opt.sub_groups.length > 0)
          ? opt.sub_groups.map((sg) => renderGroupHtml(sg, depth + 1)).join('')
          : '';

        return `
          <div class="space-y-1">
            <label class="flex items-center justify-between p-2.5 rounded-xl ${isChecked ? 'bg-primary-container/15 ring-1 ring-primary-container' : 'bg-surface-container hover:bg-surface-container-high'} cursor-pointer hairline text-xs transition-all">
              <div class="flex items-center gap-2.5 min-w-0">
                <input type="${inputType}" name="opt_${grp.id}" ${isChecked ? 'checked' : ''} onchange="SaliSApp.toggleCustomizerOption('${grp.id}', '${opt.id}', '${grp.type || 'single'}')" class="accent-orange-500 w-4 h-4 shrink-0"/>
                <span class="font-bold text-on-surface truncate">${oName}</span>
              </div>
              ${deltaTxt ? `<span class="font-extrabold text-primary tabular-nums shrink-0">${deltaTxt}</span>` : ''}
            </label>
            ${subHtml}
          </div>
        `;
      }).join('');

      return `
        <div class="${wrapperCls}">
          <div class="flex items-center justify-between gap-2">
            <span class="font-extrabold text-xs text-on-surface">${gTitle}</span>
            <span class="text-[10px] font-bold ${grp.required ? 'text-primary' : 'text-on-surface-variant'}">${grp.required ? (isAr ? 'مطلوب' : 'Required') : (isAr ? 'اختياري' : 'Optional')}</span>
          </div>
          <div class="space-y-1.5">${optsHtml}</div>
        </div>
      `;
    };

    container.innerHTML = groups.map((g) => renderGroupHtml(g, 0)).join('');
  },

  toggleCustomizerOption(groupId, optionId, groupType) {
    let set = this.selectedOptionMap.get(groupId);
    if (!set) {
      set = new Set();
      this.selectedOptionMap.set(groupId, set);
    }
    if (groupType === 'multi') {
      if (set.has(optionId)) set.delete(optionId);
      else set.add(optionId);
    } else {
      set.clear();
      set.add(optionId);
    }
    // Seed defaults for newly opened sub_groups
    const findOpt = (groups) => {
      for (const g of groups || []) {
        if (g.id === groupId) return (g.options || []).find((o) => o.id === optionId);
        for (const o of g.options || []) {
          const found = findOpt(o.sub_groups || []);
          if (found) return found;
        }
      }
      return null;
    };
    const chosen = findOpt(this.activeOptionGroups);
    if (chosen && Array.isArray(chosen.sub_groups)) {
      chosen.sub_groups.forEach((sg) => {
        if (!this.selectedOptionMap.has(sg.id)) {
          this.buildDefaultSelectionMap([sg], this.selectedOptionMap);
        }
      });
    }
    this.renderCustomizerOptionGroups();
    this.syncCustomizerModalTotals();
  },

  closeCustomizerModal() {
    document.getElementById('customizerModal')?.classList.add('hidden');
    this.syncBodyScrollLock();
  },

  syncCustomizerModalTotals() {
    if (!this.activeProduct) return;
    const isAr = window.I18N?.currentLang === 'ar';
    const { delta } = this.collectSelectedSummary(this.activeOptionGroups || [], this.selectedOptionMap, isAr);
    const unit = (Number(this.activeProduct.price) || 0) + delta;

    const total = unit * this.customizerQty;
    const fmtUnit = window.ThemeEngine?.formatPrice(unit) || `$${unit.toFixed(2)}`;
    document.getElementById('modalQtyDisplay').textContent = this.customizerQty;
    document.getElementById('modalDishBasePrice').textContent = fmtUnit;
    const noImgPrice = document.getElementById('modalNoImgBasePrice');
    if (noImgPrice) noImgPrice.textContent = fmtUnit;
    document.getElementById('modalFinalPrice').textContent = window.ThemeEngine?.formatPrice(total) || `$${total.toFixed(2)}`;
  },

  confirmAddFromCustomizer() {
    if (!this.activeProduct) return;
    const isAr = window.I18N?.currentLang === 'ar';
    const { labels, delta } = this.collectSelectedSummary(this.activeOptionGroups || [], this.selectedOptionMap, isAr);
    const dishName = (isAr && this.activeProduct.name_ar) ? this.activeProduct.name_ar : this.activeProduct.name;

    this._upsertCartItem({
      product_id: this.activeProduct.id,
      name: dishName,
      image_url: this.hasRealImage(this.activeProduct.image_url) ? this.activeProduct.image_url : '',
      unit_price: (Number(this.activeProduct.price) || 0) + delta,
      quantity: this.customizerQty,
      size_name: labels.join(' • '),
      addons: [],
      doneness: '',
      notes: document.getElementById('modalSpecialNotes')?.value.trim() || ''
    });

    this.persistCart();
    this.renderCart();
    this.closeCustomizerModal();
    this.toast(isAr ? `تمت إضافة "${dishName}" للفاتورة ✓` : `Added "${dishName}" to bill ✓`, 'success');
  },

  persistCart() {
    try { localStorage.setItem('salis_cart', JSON.stringify(this.cart)); } catch (_) { }
  },

  // ================= PERSISTENT TABLE BILL + MOBILE CART ================= //
  renderCart() {
    const isAr = window.I18N?.currentLang === 'ar';
    const fmt = (v) => window.ThemeEngine?.formatPrice(v) || `$${Number(v).toFixed(2)}`;

    const totalCount = this.cart.reduce((s, i) => s + i.quantity, 0);
    const sub = this.cart.reduce((s, i) => s + i.unit_price * i.quantity, 0);
    const s = window.ThemeEngine?.settings || {};
    const taxRate = s.show_tax === '0' ? 0 : parseFloat(s.tax_rate || '0.05');
    const servRate = s.show_service === '0' ? 0 : parseFloat(s.service_rate || '0.00');
    const serv = sub * servRate;
    const tax = sub * taxRate;

    let discount = 0;
    this.appliedCoupon = null;
    try {
      const savedCoupon = localStorage.getItem('rest_won_coupon');
      if (savedCoupon && sub > 0) {
        const c = JSON.parse(savedCoupon);
        this.appliedCoupon = c;
        discount = sub * ((c.discountPercent || 10) / 100);
      }
    } catch (_) { }

    const grand = Math.max(0, sub + serv + tax - discount);

    // Update Mobile Floating Bar
    const mCount = document.getElementById('mobileCartBadge');
    const mItems = document.getElementById('mobileCartItemsText');
    const mPrice = document.getElementById('mobileCartTotalText');
    const dCount = document.getElementById('desktopCartCountBadge');
    const navCount = document.getElementById('navCartCountBadge');
    if (mCount) mCount.textContent = totalCount;
    if (mItems) mItems.textContent = `${totalCount} ${isAr ? 'أصناف' : 'Items'}`;
    if (mPrice) mPrice.textContent = fmt(grand);
    if (dCount) dCount.textContent = `${totalCount} ${isAr ? 'أصناف' : 'Active'}`;
    if (navCount) navCount.textContent = totalCount;

    // Mobile floating cart dock sync (Hide when empty)
    const mobBar = document.getElementById('mobileFloatingCartBar');
    if (mobBar && this.currentView === 'menu') {
      const isHero = document.body.classList.contains('hero-visible');
      const show = this.showCart && totalCount > 0 && !isHero;
      mobBar.classList.toggle('hidden', !show);
    }

    const itemsHtml = this.cart.length === 0
      ? `<div class="py-8 text-center text-xs text-on-surface-variant">${window.I18N?.t('empty_cart')}</div>`
      : this.cart.map((item, idx) => `
          <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-surface-container hairline text-xs">
            <div class="min-w-0 flex-1">
              <div class="font-bold text-on-surface truncate">${item.name}</div>
              <div class="text-[10px] text-on-surface-variant flex flex-wrap gap-1 mt-0.5">
                ${item.size_name ? `<span class="px-1.5 py-0.5 rounded bg-surface-container-high">${item.size_name}</span>` : ''}
                ${item.doneness ? `<span class="px-1.5 py-0.5 rounded bg-primary-container/15 text-primary">${item.doneness}</span>` : ''}
                ${item.addons?.length ? `<span class="px-1.5 py-0.5 rounded bg-secondary/15 text-secondary">+${item.addons.join(', ')}</span>` : ''}
              </div>
              ${item.notes ? `<div class="text-[10px] text-primary mt-0.5">📝 ${item.notes}</div>` : ''}
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <span class="font-extrabold text-on-surface tabular-nums">${fmt(item.unit_price * item.quantity)}</span>
              <div class="flex items-center bg-surface-container-lowest rounded-lg hairline">
                <button type="button" onclick="SaliSApp.changeCartQty(${idx}, -1)" class="w-6 h-6 flex items-center justify-center font-bold hover:text-primary">-</button>
                <span class="w-5 text-center font-bold tabular-nums">${item.quantity}</span>
                <button type="button" onclick="SaliSApp.changeCartQty(${idx}, 1)" class="w-6 h-6 flex items-center justify-center font-bold hover:text-primary">+</button>
              </div>
            </div>
          </div>
        `).join('');

    const dList = document.getElementById('desktopCartItemsList');
    const mList = document.getElementById('mobileCartItemsList');
    if (dList) dList.innerHTML = itemsHtml;
    if (mList) mList.innerHTML = itemsHtml;

    // Coupon Banner & Breakdowns (both desktop sidebar & mobile drawer)
    ['desktop', 'mobile'].forEach((prefix) => {
      const couponBox = document.getElementById(`${prefix}CouponRow`);
      if (couponBox) {
        couponBox.classList.toggle('hidden', !(this.appliedCoupon && sub > 0));
        const lbl = document.getElementById(`${prefix}CouponLabel`);
        const amt = document.getElementById(`${prefix}DiscountAmount`);
        if (lbl && this.appliedCoupon) lbl.textContent = `${this.appliedCoupon.label || 'Coupon'} (${this.appliedCoupon.code})`;
        if (amt) amt.textContent = `-${fmt(discount)}`;
      }
      const setT = (suf, v) => { const el = document.getElementById(`${prefix}${suf}`); if (el) el.textContent = v; };
      setT('Subtotal', fmt(sub));
      setT('Service', fmt(serv));
      setT('Tax', fmt(tax));
      setT('Total', fmt(grand));
    });
  },

  changeCartQty(idx, delta) {
    if (!this.cart[idx]) return;
    this.cart[idx].quantity += delta;
    if (this.cart[idx].quantity <= 0) this.cart.splice(idx, 1);
    this.persistCart();
    this.renderCart();
  },

  startNewOrderCart() {
    this.cart = [];
    this.persistCart();
    this.renderCart();
    const isAr = window.I18N?.currentLang === 'ar';
    this.toast(isAr ? 'تم تفريغ السلة — ابدأ طلب جديد ✓' : 'Cart cleared — Ready for a new order ✓', 'info');
  },

  openCartModal() {
    this.renderCart();
    this.toggleCartDrawer(true);
  },

  closeCartModal() {
    this.toggleCartDrawer(false);
    document.getElementById('cartModal')?.classList.add('hidden');
  },

  openCheckoutModal() {
    if (!this.cart.length) return;
    this.toggleCartDrawer(true);
    this.syncFastCartControls();
  },

  closeCheckoutModal() {
    document.getElementById('checkoutModal')?.classList.add('hidden');
    this.syncBodyScrollLock();
  },

  setCheckoutOrderType(otype, isLocked = false) {
    this.checkoutOrderType = otype;
    document.querySelectorAll('.checkout-type-btn').forEach((b) => {
      const act = b.dataset.otype === otype;
      b.classList.toggle('bg-primary-container', act);
      b.classList.toggle('text-on-primary-container', act);
      b.classList.toggle('font-extrabold', act);
      b.classList.toggle('bg-surface-container', !act);
      b.classList.toggle('text-on-surface-variant', !act);
    });
    document.getElementById('checkoutAddressGroup')?.classList.toggle('hidden', otype !== 'delivery');
    document.getElementById('checkoutTableGroup')?.classList.toggle('hidden', otype !== 'dine_in' || isLocked);
  },

  setCheckoutPaymentMethod(method) {
    this.checkoutPaymentMethod = ['cash', 'card', 'wallet', 'instapay'].includes(method) ? method : 'cash';
    document.querySelectorAll('.checkout-pay-btn').forEach((b) => {
      const act = b.dataset.pay === this.checkoutPaymentMethod;
      b.classList.toggle('bg-primary-container', act);
      b.classList.toggle('text-on-primary-container', act);
      b.classList.toggle('font-extrabold', act);
      b.classList.toggle('bg-surface-container', !act);
      b.classList.toggle('text-on-surface-variant', !act);
    });

    const box = document.getElementById('checkoutPayDetailsBox');
    const pInsta = document.getElementById('payDetailsInstapay');
    const pWallet = document.getElementById('payDetailsWallet');
    const pCard = document.getElementById('payDetailsCard');
    const miniBox = document.getElementById('cartPayDetailsMini');
    const mInsta = document.getElementById('cartPayInstapayMini');
    const mWallet = document.getElementById('cartPayWalletMini');
    const mCard = document.getElementById('cartPayCardMini');
    const isDetails = ['instapay', 'wallet', 'card'].includes(this.checkoutPaymentMethod);

    if (box) box.classList.toggle('hidden', !isDetails);
    if (pInsta) pInsta.classList.toggle('hidden', this.checkoutPaymentMethod !== 'instapay');
    if (pWallet) pWallet.classList.toggle('hidden', this.checkoutPaymentMethod !== 'wallet');
    if (pCard) pCard.classList.toggle('hidden', this.checkoutPaymentMethod !== 'card');
    if (miniBox) miniBox.classList.toggle('hidden', !isDetails);
    if (mInsta) mInsta.classList.toggle('hidden', this.checkoutPaymentMethod !== 'instapay');
    if (mWallet) mWallet.classList.toggle('hidden', this.checkoutPaymentMethod !== 'wallet');
    if (mCard) mCard.classList.toggle('hidden', this.checkoutPaymentMethod !== 'card');

    const st = window.ThemeEngine?.settings || {};
    const ipaStr = st.instapay_address || 'salis@instapay';
    const walStr = st.wallet_phone || st.instapay_phone || '01012345678';
    const ipaDisp = document.getElementById('instapayIpaDisplay');
    if (ipaDisp) ipaDisp.textContent = ipaStr;
    const walDisp = document.getElementById('walletPhoneDisplay');
    if (walDisp) walDisp.textContent = walStr;
    const cIpa = document.getElementById('cartInstapayIpaDisplay');
    if (cIpa) cIpa.textContent = ipaStr;
    const cWal = document.getElementById('cartWalletPhoneDisplay');
    if (cWal) cWal.textContent = walStr;
  },

  async confirmCheckoutOrder() {
    if (this.isSubmittingOrder) return;
    const isAr = window.I18N?.currentLang === 'ar';
    if (!this.cart.length) return;

    const errEl = document.getElementById('checkoutInlineError');
    const showErr = (msg) => {
      if (errEl) { errEl.textContent = msg; errEl.classList.remove('hidden'); }
    };
    if (errEl) { errEl.classList.add('hidden'); errEl.textContent = ''; }

    const custName = (document.getElementById('checkoutCustomerName')?.value || '').trim();
    const custPhone = (document.getElementById('checkoutCustomerPhone')?.value || '').trim();
    const custEmail = (document.getElementById('checkoutCustomerEmail')?.value || '').trim();
    const custAddr = (document.getElementById('checkoutCustomerAddress')?.value || '').trim();
    const tableInput = (document.getElementById('checkoutTableInput')?.value || '').trim();
    const orderNotes = (document.getElementById('checkoutOrderNotes')?.value || '').trim();

    if (this.checkoutOrderType === 'delivery' && !custAddr) {
      showErr(isAr ? 'يرجى كتابة عنوان التوصيل لإرسال طلب الدليفري' : 'Please enter your delivery address');
      document.getElementById('checkoutCustomerAddress')?.focus();
      return;
    }
    if (this.checkoutOrderType === 'dine_in' && !tableInput && !(this.tableNumber && this.tableNumber !== 'takeaway')) {
      showErr(isAr ? 'يرجى إدخال رقم الطاولة' : 'Please enter your table number');
      document.getElementById('checkoutTableInput')?.focus();
      return;
    }

    try {
      localStorage.setItem('salis_customer_profile', JSON.stringify({ name: custName, phone: custPhone }));
    } catch (_) {}

    let finalNotes = orderNotes;
    if (this.checkoutPaymentMethod === 'instapay') {
      const sender = (document.getElementById('checkoutInstapaySender')?.value || '').trim();
      if (sender) finalNotes = `[إنستاباي - المحول: ${sender}] ${finalNotes}`.trim();
    } else if (this.checkoutPaymentMethod === 'wallet') {
      const sender = (document.getElementById('checkoutWalletSender')?.value || '').trim();
      if (sender) finalNotes = `[محفظة كاش - رقم: ${sender}] ${finalNotes}`.trim();
    }

    const resolvedTable = this.checkoutOrderType === 'dine_in'
      ? (tableInput || this.tableNumber || '01')
      : (this.checkoutOrderType === 'takeaway' ? 'takeaway' : 'delivery');

    this.isSubmittingOrder = true;
    const btn = document.getElementById('checkoutConfirmBtn');
    if (btn) btn.disabled = true;

    try {
      const sub = this.cart.reduce((s, i) => s + i.unit_price * i.quantity, 0);
      const discount = this.appliedCoupon ? (sub * ((this.appliedCoupon.discountPercent || 10) / 100)) : 0;

      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          table_number: resolvedTable,
          order_type: this.checkoutOrderType,
          customer_name: custName,
          customer_phone: custPhone,
          customer_email: custEmail,
          customer_address: custAddr,
          payment_method: this.checkoutPaymentMethod || 'cash',
          notes: finalNotes,
          items: this.cart,
          discount,
          coupon_code: this.appliedCoupon?.code || ''
        })
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) {
        throw new Error(`استجابة غير متوقعة من السيرفر (${res.status}) — يرجى إعادة المحاولة`);
      }
      const data = await res.json();
      if (data.success && data.order) {
        window.restSocket?.playChime('alert');
        window.SoundEngine?.playOrderSuccess();
        this.cart = [];
        this.persistCart();
        this.renderCart();
        this.currentActiveOrder = data.order;
        this.trackedOrder = data.order;
        this.lastPlacedOrderNumber = data.order.order_number;
        this.rememberCustomerOrderNumber(data.order.order_number);
        this.renderLiveOrderTimeline(data.order);

        const st = window.ThemeEngine?.settings || {};
        const titleEl = document.getElementById('checkoutSuccessTitle');
        const msgEl = document.getElementById('checkoutSuccessMessage');
        if (titleEl) {
          titleEl.textContent = isAr
            ? (st.order_success_title_ar || 'شكراً لاختيارك مطعمنا! 💛')
            : (st.order_success_title_en || 'Thank you for your order! 💛');
        }
        if (msgEl) {
          msgEl.textContent = isAr
            ? (st.order_success_msg_ar || 'تم استلام طلبك بنجاح وجارٍ تجهيزه بكل عناية.')
            : (st.order_success_msg_en || 'Your order has been received and is being prepared fresh.');
        }

        const payLabelsAr = { cash: 'نقدي / كاش', card: 'فيزا / كارت', wallet: 'محفظة إلكترونية كاش', instapay: 'إنستاباي (InstaPay)' };
        const payLabelsEn = { cash: 'Cash', card: 'Card / Visa', wallet: 'Mobile Wallet', instapay: 'InstaPay' };
        const payEl = document.getElementById('checkoutSuccessPayBadge');
        if (payEl) {
          const pm = data.order.payment_method || 'cash';
          payEl.textContent = isAr ? (payLabelsAr[pm] || payLabelsAr.cash) : (payLabelsEn[pm] || payLabelsEn.cash);
        }

        document.getElementById('checkoutFormBody')?.classList.add('hidden');
        document.getElementById('checkoutConfirmBtn')?.classList.add('hidden');
        document.getElementById('checkoutSuccessBox')?.classList.remove('hidden');

        const codeEl = document.getElementById('checkoutSuccessCode');
        if (codeEl) codeEl.textContent = data.order.order_number;

        const mailBadge = document.getElementById('checkoutEmailBadge');
        if (mailBadge) mailBadge.classList.toggle('hidden', !data.email_sent);

        const gmailInp = document.getElementById('checkoutPostOrderGmail');
        if (gmailInp) gmailInp.value = custEmail || '';
        const gmailStatus = document.getElementById('checkoutPostOrderEmailStatus');
        if (gmailStatus) { gmailStatus.classList.add('hidden'); gmailStatus.textContent = ''; }
        const gmailToggle = document.getElementById('checkoutSendToGmailToggle');
        if (gmailToggle) gmailToggle.checked = true;
        document.getElementById('checkoutPostOrderGmailWrap')?.classList.remove('hidden');

        const waLink = document.getElementById('checkoutWhatsappLink');
        if (waLink) {
          if (data.whatsapp_url) {
            waLink.href = data.whatsapp_url;
            waLink.classList.remove('hidden');
          } else {
            waLink.classList.add('hidden');
          }
        }
      } else {
        showErr(data.error || 'تعذر تسجيل الطلب، حاول مرة أخرى');
      }
    } catch (err) {
      showErr('خطأ اتصال بالسيرفر: ' + err.message);
    } finally {
      this.isSubmittingOrder = false;
      if (btn) btn.disabled = false;
    }
  },

  rememberCustomerOrderNumber(orderNumber) {
    if (!orderNumber) return;
    const clean = String(orderNumber).trim().toUpperCase();
    this.myOrderNumbers = [clean, ...this.myOrderNumbers.filter((n) => n !== clean)].slice(0, 6);
    localStorage.setItem('salis_my_orders', JSON.stringify(this.myOrderNumbers));
    this.updateTrackOrderHeaderBadge();
  },

  updateTrackOrderHeaderBadge() {
    const isAr = window.I18N?.currentLang === 'ar';
    const active = Boolean(this.currentActiveOrder && !['completed', 'cancelled'].includes(this.currentActiveOrder.status));
    const orderNum = this.currentActiveOrder?.order_number || '';
    const st = this.currentActiveOrder?.status;
    const defaultLbl = st === 'received'
      ? (isAr ? 'تم الاستلام' : 'Received')
      : st === 'preparing'
        ? (isAr ? 'قيد التجهيز 🔥' : 'Preparing 🔥')
        : st === 'ready'
          ? (isAr ? 'جاهز للحساب ✨' : 'Ready ✨')
          : (isAr ? 'نشط' : 'Active');
    const statusLabel = this.currentActiveOrder?.status_label || defaultLbl;

    const navTrackBtn = document.getElementById('navTrackOrderBtn');
    const navTrackTxt = document.getElementById('navTrackOrderText');
    const navTrackStatus = document.getElementById('navTrackOrderStatus');
    if (navTrackBtn) navTrackBtn.classList.toggle('hidden', !active);
    if (navTrackTxt) navTrackTxt.textContent = orderNum || (isAr ? 'طلبي' : 'Order');
    if (navTrackStatus) navTrackStatus.textContent = statusLabel ? `• ${statusLabel}` : '';

    const menuStrip = document.getElementById('menuLiveOrderStrip');
    if (menuStrip) {
      menuStrip.classList.toggle('hidden', !active);
      const numEl = document.getElementById('menuStripOrderNum');
      const stEl = document.getElementById('menuStripOrderStatus');
      const subEl = document.getElementById('menuStripOrderSub');
      if (numEl) numEl.textContent = orderNum;
      if (stEl) {
        stEl.textContent = st === 'received'
          ? (isAr ? 'تم استلام طلبك بنجاح وبانتظار التجهيز 📋' : 'Order received — awaiting kitchen prep')
          : st === 'preparing'
            ? (isAr ? 'طلبك بيتعمل حالياً في المطبخ 🔥' : 'Your order is being freshly prepared 🔥')
            : st === 'ready'
              ? (isAr ? 'طلبك جاهز! يمكنك الاستلام / الحساب الآن ✨' : 'Your order is ready — proceed to serve/settle! ✨')
              : statusLabel;
      }
      if (subEl) {
        subEl.textContent = this.currentActiveOrder?.status_label
          ? `📣 ${this.currentActiveOrder.status_label}`
          : (st === 'ready'
            ? (isAr ? 'سيقوم الكاشير بتأكيد المحاسبة وإغلاق الفاتورة' : 'Cashier will confirm settlement shortly')
            : (isAr ? 'تحديث مباشر لحظة بلحظة من المطبخ' : 'Live sync from the kitchen'));
      }
      const stepIdx = st === 'delivered' || st === 'completed' ? 4 : (st === 'ready' ? 3 : (st === 'preparing' ? 2 : 1));
      for (let i = 1; i <= 4; i++) {
        const sEl = document.getElementById(`menuStripStep-${i}`);
        if (!sEl) continue;
        const isCurrent = i === stepIdx;
        const isDone = i < stepIdx;
        sEl.className = `flex items-center gap-1 px-2 py-1 rounded-lg hairline transition-all ${
          isCurrent
            ? 'bg-primary text-on-primary font-black shadow-xs'
            : (isDone ? 'bg-secondary/20 text-secondary font-extrabold' : 'bg-surface-container text-on-surface-variant opacity-50')
        }`;
      }
    }

    const dot = document.getElementById('headerTrackDot');
    if (dot) dot.classList.toggle('hidden', !active);
    const chip = document.getElementById('headerTrackOrderChip');
    if (chip) {
      chip.textContent = orderNum;
      chip.classList.toggle('hidden', !active);
    }

    const sideWrap = document.getElementById('sidebarActiveOrderWrap');
    if (sideWrap) {
      sideWrap.classList.toggle('hidden', !active);
      const sNum = document.getElementById('sidebarOrderNum');
      if (sNum) sNum.textContent = orderNum;
      const sStat = document.getElementById('sidebarOrderStatus');
      if (sStat) sStat.textContent = statusLabel;
    }
  },

  openTrackerFromSuccess() {
    this.closeCheckoutModal();
    this.openOrderTrackerModal(this.lastPlacedOrderNumber || this.currentActiveOrder?.order_number || '');
  },

  async sendPostOrderInvoiceToGmail() {
    const order = this.trackedOrder || this.currentActiveOrder;
    const inp = document.getElementById('checkoutPostOrderGmail');
    const st = document.getElementById('checkoutPostOrderEmailStatus');
    const btn = document.getElementById('checkoutSendGmailBtn');
    const email = (inp?.value || '').trim();
    const showStatus = (msg, ok) => {
      if (!st) return;
      st.textContent = msg;
      st.className = `text-[11px] font-bold p-2 rounded-lg ${ok ? 'bg-secondary/15 text-secondary' : 'bg-error-container/30 text-error'}`;
    };

    if (!order) { showStatus('لا يوجد طلب حالي لإرساله', false); return; }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showStatus('يرجى كتابة بريد Gmail صحيح أولاً', false);
      inp?.focus();
      return;
    }
    if (btn) btn.disabled = true;
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(order.order_number)}/send-invoice-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) {
        throw new Error(`استجابة غير متوقعة من السيرفر (${res.status}) — يرجى إعادة المحاولة`);
      }
      const data = await res.json();
      if (data.success && data.sent) {
        if (data.order) { this.currentActiveOrder = data.order; this.trackedOrder = data.order; }
        showStatus(`✓ تم إرسال إشعار الاستلام وصورة الفاتورة (${order.order_number}) إلى ${email} بنجاح!`, true);
      } else {
        showStatus(data.error || 'تعذر إرسال الإيميل حالياً — يمكنك حفظ صورة الفاتورة بالأسفل.', false);
      }
    } catch (err) {
      showStatus('خطأ اتصال: ' + err.message, false);
    } finally {
      if (btn) btn.disabled = false;
    }
  },

  downloadCurrentInvoiceImage() {
    const o = this.trackedOrder || this.currentActiveOrder;
    if (!o) return;
    const st = window.ThemeEngine?.settings || {};
    const brand = st.restaurant_name_ar || st.restaurant_name || 'SaliS Dine';
    const cur = st.currency_ar || st.currency || 'ج.م';
    const items = o.items || [];
    const height = Math.max(460, 290 + items.length * 42);
    const canvas = document.createElement('canvas');
    canvas.width = 680;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const grad = ctx.createLinearGradient(0, 0, canvas.width, 130);
    grad.addColorStop(0, '#FF7A00');
    grad.addColorStop(1, '#EA580C');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, 130);

    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 30px Cairo, Arial, sans-serif';
    ctx.fillText(brand, 645, 52);
    ctx.font = 'bold 20px Cairo, Arial, sans-serif';
    ctx.fillText(`فاتورة استلام طلب رقم: ${o.order_number}`, 645, 92);

    ctx.fillStyle = '#334155';
    ctx.font = '18px Cairo, Arial, sans-serif';
    const payMap = { cash: 'نقدي / كاش', card: 'فيزا / ماكينة', wallet: 'إنستاباي / محفظة' };
    ctx.fillText(`النوع: ${o.order_type === 'delivery' ? 'دليفري' : (o.order_type === 'takeaway' ? 'تيك أواي' : 'داخل المطعم #' + o.table_number)}  •  الدفع: ${payMap[o.payment_method] || payMap.cash}`, 645, 165);

    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(35, 185); ctx.lineTo(645, 185); ctx.stroke();

    let y = 220;
    for (const it of items) {
      const qty = Number(it.quantity || 1);
      const name = it.product_name || it.name || '';
      const lineTotal = ((Number(it.unit_price ?? it.price ?? 0)) * qty).toFixed(2);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 18px Cairo, Arial, sans-serif';
      ctx.fillText(`${qty}× ${name}`, 645, y);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#EA580C';
      ctx.fillText(`${lineTotal} ${cur}`, 35, y);
      y += 40;
    }

    ctx.beginPath(); ctx.moveTo(35, y); ctx.lineTo(645, y); ctx.stroke();
    y += 42;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 24px Cairo, Arial, sans-serif';
    ctx.fillText('الإجمالي النهائي:', 645, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#047857';
    ctx.fillText(`${Number(o.total || 0).toFixed(2)} ${cur}`, 35, y);

    const link = document.createElement('a');
    link.download = `invoice-${String(o.order_number || 'order').replace('#', '')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  },

  async submitOrderToKitchen() {
    this.openCheckoutModal();
  },

  // ================= LIVE 4-STEP ORDER TRACKER + CUSTOMER LOOKUP / EDIT / CHAT ================= //
  async checkActiveTableOrder() {
    if (!this.tableNumber) return;
    try {
      const res = await fetch(`/api/orders/active/${encodeURIComponent(this.tableNumber)}`);
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) {
        throw new Error(`استجابة غير متوقعة من السيرفر (${res.status}) — يرجى إعادة المحاولة`);
      }
      const data = await res.json();
      if (data.success && data.order) {
        this.currentActiveOrder = data.order;
        this.renderLiveOrderTimeline(data.order);
      } else if (!this.myOrderNumbers.length) {
        this.currentActiveOrder = null;
        document.getElementById('liveOrderBanner')?.classList.add('hidden');
      }
      this.updateTrackOrderHeaderBadge();
    } catch (_) { }
  },

  async refreshLatestTrackedOrder(silent = true) {
    const num = this.trackedOrder?.order_number || this.currentActiveOrder?.order_number || this.myOrderNumbers[0];
    if (!num) return;
    try {
      const res = await fetch(`/api/orders/lookup?q=${encodeURIComponent(num)}`, { cache: 'no-store' });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) {
        throw new Error(`استجابة غير متوقعة من السيرفر (${res.status}) — يرجى إعادة المحاولة`);
      }
      const data = await res.json();
      if (!data.success || !data.orders?.length) return;
      const fresh = data.orders[0];
      const prev = this.trackedOrder && this.trackedOrder.id === fresh.id ? this.trackedOrder : this.currentActiveOrder;
      const statusChanged = prev && (prev.status !== fresh.status || (prev.status_label || '') !== (fresh.status_label || '') || prev.edit_request_status !== fresh.edit_request_status);
      const newChatArrived = prev && (fresh.messages?.length || 0) > (prev.messages?.length || 0);

      this.currentActiveOrder = fresh;
      this.renderLiveOrderTimeline(fresh);
      this.updateTrackOrderHeaderBadge();

      if ((statusChanged || newChatArrived) && !silent) {
        window.restSocket?.playChime('bell');
      }
      if (!document.getElementById('orderTrackerModal')?.classList.contains('hidden')) {
        if (!this.trackedOrder || this.trackedOrder.id === fresh.id) {
          this.trackedOrder = fresh;
          this.renderTrackedOrderView();
        }
      }
    } catch (_) { }
  },

  renderLiveOrderTimeline(order) {
    if (!order) {
      this.updateTrackOrderHeaderBadge();
      return;
    }
    const isCompleted = ['completed', 'cancelled'].includes(order.status);
    if (isCompleted) {
      this.currentActiveOrder = null;
      this.updateTrackOrderHeaderBadge();
      return;
    }

    const isAr = window.I18N?.currentLang === 'ar';
    const map = {
      received: { step: 1, ar: 'تم الاستلام في المطبخ 👨‍🍳', en: 'Order Placed • Received' },
      preparing: { step: 2, ar: 'قيد التحضير والطهي الآن 🔥', en: 'Cooking in Progress 🔥' },
      ready: { step: 3, ar: 'جاهز الآن ✨', en: 'Ready Now ✨' },
      delivered: { step: 4, ar: 'تم التسليم بالهناء والشفاء ✨', en: 'Delivered • Enjoy ✨' },
      completed: { step: 4, ar: 'تم الانتهاء ✨', en: 'Completed ✨' }
    };
    const info = map[order.status] || map.received;

    // Update trackers across sidebar, header & mobile dock
    this.updateTrackOrderHeaderBadge();

    const banner = document.getElementById('liveOrderBanner');
    if (banner) banner.classList.remove('hidden');

    const numEl = document.getElementById('bannerOrderNumber');
    const stEl = document.getElementById('bannerOrderStatus');
    const tblEl = document.getElementById('bannerOrderTable');
    const customEl = document.getElementById('bannerCustomLabel');

    if (numEl) numEl.textContent = `${order.order_number}`;
    if (tblEl) {
      tblEl.textContent = order.order_type === 'delivery'
        ? (isAr ? 'دليفري' : 'Delivery')
        : (order.table_number === 'takeaway' ? (isAr ? 'تيك أواي' : 'Takeaway') : `${isAr ? 'طاولة' : 'Table'} #${order.table_number}`);
    }
    if (stEl) stEl.textContent = order.status_label || (isAr ? info.ar : info.en);
    if (customEl) {
      if (order.status_label) {
        customEl.textContent = `📣 تحديث المطعم: ${order.status_label}`;
        customEl.classList.remove('hidden');
      } else {
        customEl.classList.add('hidden');
      }
    }

    for (let i = 1; i <= 4; i++) {
      const el = document.getElementById(`tracker-step-${i}`);
      if (!el) continue;
      const done = i <= info.step;
      el.classList.toggle('bg-primary-container/15', done);
      el.classList.toggle('text-primary', done);
      el.classList.toggle('bg-surface-container-low', !done);
      el.classList.toggle('opacity-50', !done);
    }
  },

  async openOrderTrackerModal(prefillNumber = '') {
    document.getElementById('orderTrackerModal')?.classList.remove('hidden');
    this.syncBodyScrollLock();
    this.renderRecentOrdersChips();
    const q = prefillNumber || this.trackedOrder?.order_number || this.currentActiveOrder?.order_number || this.myOrderNumbers[0] || '';
    const inp = document.getElementById('orderLookupInput');
    if (inp && q) inp.value = q;
    if (q) {
      await this.searchOrderForTracking(q);
    }
  },

  closeOrderTrackerModal() {
    document.getElementById('orderTrackerModal')?.classList.add('hidden');
    this.syncBodyScrollLock();
  },

  renderRecentOrdersChips() {
    const box = document.getElementById('myRecentOrdersChips');
    if (!box) return;
    if (!this.myOrderNumbers.length) {
      box.innerHTML = '';
      return;
    }
    const isAr = window.I18N?.currentLang === 'ar';
    box.innerHTML = `<span class="text-[11px] text-on-surface-variant font-bold self-center">${isAr ? 'طلباتك الأخيرة:' : 'Recent Orders:'}</span>` +
      this.myOrderNumbers.map((num) => `
        <button type="button" onclick="SaliSApp.searchOrderForTracking('${num}')" class="px-2.5 py-1 rounded-full bg-surface-container hover:bg-primary-container hover:text-on-primary-container text-[11px] font-extrabold font-mono hairline transition-colors">${num}</button>
      `).join('');
  },

  async searchOrderForTracking(forcedQuery = '') {
    const isAr = window.I18N?.currentLang === 'ar';
    const inp = document.getElementById('orderLookupInput');
    const q = String(forcedQuery || inp?.value || '').trim();
    const box = document.getElementById('trackerBodyContent');
    if (!q || !box) return;
    if (inp && forcedQuery) inp.value = forcedQuery;

    box.innerHTML = `<div class="p-6 text-center text-on-surface-variant">${isAr ? 'جاري البحث عن الفاتورة...' : 'Looking up your order...'}</div>`;
    try {
      const res = await fetch(`/api/orders/lookup?q=${encodeURIComponent(q)}`, { cache: 'no-store' });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) {
        throw new Error(isAr ? `استجابة غير متوقعة من السيرفر (${res.status}) — يرجى إعادة المحاولة` : `Unexpected server response (${res.status})`);
      }
      const data = await res.json();
      if (!data.success || !data.orders?.length) {
        this.trackedOrder = null;
        box.innerHTML = `<div class="p-5 text-center rounded-2xl bg-error-container/30 text-error font-bold hairline">${isAr ? `لم يتم العثور على فاتورة مطابقة لـ "${q}". تأكد من رقم الفاتورة أو رقم الهاتف.` : `No matching order found for "${q}". Check order # or phone number.`}</div>`;
        return;
      }
      this.trackedOrder = data.orders[0];
      this.rememberCustomerOrderNumber(this.trackedOrder.order_number);
      this.trackedEditItems = (this.trackedOrder.items || []).map((it) => ({
        product_id: it.product_id,
        product_name: it.product_name,
        quantity: Number(it.quantity || 1),
        unit_price: Number(it.unit_price || 0),
        size_name: it.size_name || '',
        doneness: it.doneness || '',
        notes: it.notes || ''
      }));
      this.renderTrackedOrderView();
    } catch (err) {
      box.innerHTML = `<div class="p-4 rounded-xl bg-error-container/30 text-error font-bold">${err.message}</div>`;
    }
  },

  switchTrackerTab(tab = 'stages') {
    this.trackerTab = ['stages', 'edit', 'chat'].includes(tab) ? tab : 'stages';
    this.renderTrackedOrderView();
    window.SoundEngine?.playTab?.();
  },

  renderTrackedOrderView() {
    const box = document.getElementById('trackerBodyContent');
    const o = this.trackedOrder;
    if (!box || !o) return;
    const isAr = window.I18N?.currentLang === 'ar';
    const fmt = (v) => window.ThemeEngine?.formatPrice(v) || `${Number(v || 0).toFixed(2)}`;
    const st = window.ThemeEngine?.settings || {};
    const allowEdit = st.allow_customer_order_edit !== '0' && !['completed', 'cancelled', 'delivered'].includes(o.status);

    if (this.trackerTab === 'edit' && !allowEdit) this.trackerTab = 'stages';
    const activeTab = this.trackerTab || 'stages';

    const stepMap = { received: 1, preparing: 2, ready: 3, delivered: 4, completed: 4 };
    const currentStep = o.status === 'cancelled' ? 0 : (stepMap[o.status] || 1);

    const statusBadgeMap = isAr ? {
      received: 'تم الاستلام في المطبخ',
      preparing: 'جاري التحضير الآن 🔥',
      ready: 'جاهز للتقديم / الاستلام ✨',
      delivered: 'تم التسليم بالهناء ✨',
      completed: 'مكتمل ومُحاسَب ✓',
      cancelled: 'ملغي ✕'
    } : {
      received: 'Order Received',
      preparing: 'Cooking Now 🔥',
      ready: 'Ready to Serve ✨',
      delivered: 'Delivered ✨',
      completed: 'Completed ✓',
      cancelled: 'Cancelled ✕'
    };
    const payLabels = isAr
      ? { cash: 'نقدي / كاش', card: 'فيزا / ماكينة', wallet: 'محفظة كاش', instapay: 'إنستاباي' }
      : { cash: 'Cash', card: 'Card POS', wallet: 'Wallet', instapay: 'InstaPay' };

    const stageDefs = [
      { idx: 1, icon: 'receipt_long', label: isAr ? 'تم الاستلام' : 'Received' },
      { idx: 2, icon: 'skillet', label: isAr ? 'التحضير' : 'Preparing' },
      { idx: 3, icon: 'room_service', label: isAr ? 'جاهز' : 'Ready' },
      { idx: 4, icon: 'verified', label: isAr ? 'تم التسليم' : 'Delivered' }
    ];

    const stageStepperHtml = o.status === 'cancelled'
      ? `<div class="p-3 rounded-xl bg-error-container/30 text-error font-extrabold text-center">${statusBadgeMap.cancelled}</div>`
      : `
        <div class="grid grid-cols-4 gap-2 pt-1">
          ${stageDefs.map((s) => {
            const isDone = currentStep > s.idx || currentStep === 4;
            const isCurr = currentStep === s.idx && currentStep < 4;
            return `
              <div class="flex flex-col items-center text-center gap-1.5">
                <div class="salis-stage-node w-10 h-10 rounded-2xl flex items-center justify-center hairline ${
                  isCurr
                    ? 'is-active bg-primary text-on-primary'
                    : (isDone ? 'is-done bg-secondary text-on-secondary' : 'bg-surface-container-lowest text-on-surface-variant opacity-50')
                }">
                  <span class="material-symbols-outlined text-[19px]">${isDone && !isCurr ? 'check' : s.icon}</span>
                </div>
                <span class="text-[10px] font-extrabold leading-tight ${isCurr ? 'text-primary' : (isDone ? 'text-secondary' : 'text-on-surface-variant opacity-60')}">${s.label}</span>
              </div>
            `;
          }).join('')}
        </div>
      `;

    const editBanner = o.edit_request_status === 'pending'
      ? `<div class="p-2.5 rounded-xl bg-amber-500/15 text-amber-400 font-bold text-center border border-amber-500/30">${isAr ? '⏳ طلب تعديل الفاتورة بانتظار موافقة المطعم' : '⏳ Edit request awaiting approval'}</div>`
      : o.edit_request_status === 'approved'
        ? `<div class="p-2.5 rounded-xl bg-secondary/15 text-secondary font-bold text-center">${isAr ? '✓ تمت الموافقة على تعديلك وتحديث الفاتورة' : '✓ Your edit was approved'}</div>`
        : '';

    const msgCount = (o.messages || []).length;
    const readOnlyRows = (o.items || []).map((it) => `
      <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-surface-container-lowest hairline">
        <div class="min-w-0 flex-1">
          <div class="font-bold text-on-surface truncate">${it.quantity}× ${it.product_name}</div>
          ${it.size_name ? `<div class="text-[10px] text-on-surface-variant truncate">${it.size_name}</div>` : ''}
        </div>
        <span class="font-extrabold text-primary tabular-nums">${fmt(Number(it.unit_price || 0) * Number(it.quantity || 1))}</span>
      </div>
    `).join('');

    const itemsEditRows = this.trackedEditItems.map((it, idx) => `
      <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-surface-container-lowest hairline">
        <div class="min-w-0 flex-1">
          <div class="font-bold text-on-surface truncate">${it.product_name}</div>
          <div class="text-[11px] text-primary font-bold tabular-nums">${fmt(it.unit_price)}</div>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" onclick="SaliSApp.changeTrackedEditQty(${idx}, -1)" class="w-7 h-7 rounded-lg bg-surface-container-high font-bold">-</button>
          <span class="w-5 text-center font-extrabold tabular-nums">${it.quantity}</span>
          <button type="button" onclick="SaliSApp.changeTrackedEditQty(${idx}, 1)" class="w-7 h-7 rounded-lg bg-surface-container-high font-bold">+</button>
        </div>
      </div>
    `).join('');

    const productOptions = (this.allProducts || []).map((p) =>
      `<option value="${p.id}">${isAr && p.name_ar ? p.name_ar : p.name} (${fmt(p.price)})</option>`
    ).join('');

    const chatHtml = msgCount
      ? o.messages.map((m) => `
          <div class="flex ${m.sender === 'customer' ? 'justify-end' : 'justify-start'}">
            <div class="max-w-[82%] px-3 py-2 rounded-2xl text-xs ${m.sender === 'customer' ? 'bg-primary-container text-on-primary-container font-bold' : 'bg-surface-container-highest text-on-surface hairline'}">
              <div class="text-[9px] opacity-75 mb-0.5">${m.sender === 'customer' ? (isAr ? 'أنت' : 'You') : (isAr ? 'المطعم' : 'Kitchen / Staff')}</div>
              <div>${String(m.message || '').replace(/</g, '&lt;')}</div>
            </div>
          </div>
        `).join('')
      : `<div class="text-center text-[11px] text-on-surface-variant py-4">${isAr ? 'اكتب رسالتك هنا للتواصل المباشر مع المطعم بخصوص هذا الطلب...' : 'Write a message below to chat directly with our team...'}</div>`;

    box.innerHTML = `
      <!-- Clean Hero Stage Card -->
      <div class="p-4 rounded-2xl bg-surface-container hairline space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="font-black text-base text-primary font-mono">${o.order_number}</span>
            <span class="px-2.5 py-0.5 rounded-full bg-surface-container-high text-[10px] font-bold hairline">${payLabels[o.payment_method] || payLabels.cash}</span>
          </div>
          <span class="px-3 py-1 rounded-full bg-secondary/15 text-secondary font-extrabold text-[11px]">${o.status_label || statusBadgeMap[o.status] || o.status}</span>
        </div>
        ${stageStepperHtml}
        <div class="flex items-center justify-between pt-2 border-t border-outline-variant/25 text-[11px] text-on-surface-variant">
          <span>${o.order_type === 'delivery' ? (isAr ? 'دليفري' : 'Delivery') : (o.table_number === 'takeaway' ? (isAr ? 'تيك أواي' : 'Takeaway') : `${isAr ? 'طاولة' : 'Table'} #${o.table_number}`)}</span>
          <span>${isAr ? 'الإجمالي:' : 'Total:'} <strong class="text-primary text-sm tabular-nums">${fmt(o.total)}</strong></span>
        </div>
        ${editBanner}
      </div>

      <!-- Distraction-Free 3 Sub-Tabs (Stages Overview | Edit Order | Live Chat) -->
      <div role="tablist" class="grid ${allowEdit ? 'grid-cols-3' : 'grid-cols-2'} gap-1.5 p-1 rounded-xl bg-surface-container hairline">
        <button type="button" role="tab" aria-selected="${activeTab === 'stages'}" onclick="SaliSApp.switchTrackerTab('stages')"
          class="py-2 px-2 rounded-lg text-[11px] font-extrabold transition-all ${activeTab === 'stages' ? 'bg-primary-container text-on-primary-container' : 'text-on-surface-variant hover:text-on-surface'}">
          ${isAr ? 'تفاصيل الطلب' : 'Order Details'}
        </button>
        ${allowEdit ? `
          <button type="button" role="tab" aria-selected="${activeTab === 'edit'}" onclick="SaliSApp.switchTrackerTab('edit')"
            class="py-2 px-2 rounded-lg text-[11px] font-extrabold transition-all ${activeTab === 'edit' ? 'bg-primary-container text-on-primary-container' : 'text-on-surface-variant hover:text-on-surface'}">
            ${isAr ? 'تعديل الأصناف' : 'Edit Items'}
          </button>
        ` : ''}
        <button type="button" role="tab" aria-selected="${activeTab === 'chat'}" onclick="SaliSApp.switchTrackerTab('chat')"
          class="py-2 px-2 rounded-lg text-[11px] font-extrabold flex items-center justify-center gap-1 transition-all ${activeTab === 'chat' ? 'bg-primary-container text-on-primary-container' : 'text-on-surface-variant hover:text-on-surface'}">
          <span>${isAr ? 'تواصل مباشر' : 'Live Chat'}</span>
          ${msgCount ? `<span class="px-1.5 py-0.2 rounded-full bg-black/20 text-[10px] tabular-nums">${msgCount}</span>` : ''}
        </button>
      </div>

      ${activeTab === 'stages' ? `
        <div class="p-3.5 rounded-2xl bg-surface-container hairline space-y-2.5">
          <div class="space-y-1.5">${readOnlyRows}</div>
          <button type="button" onclick="SaliSApp.downloadCurrentInvoiceImage()"
            class="w-full py-2.5 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-extrabold text-[11px] flex items-center justify-center gap-1.5 hairline">
            <span class="material-symbols-outlined text-[16px] text-primary">download</span>
            <span>${isAr ? 'حفظ صورة الفاتورة' : 'Save Invoice Image'}</span>
          </button>
        </div>
      ` : ''}

      ${activeTab === 'edit' && allowEdit ? `
        <div class="p-3.5 rounded-2xl bg-surface-container hairline space-y-2.5">
          <div class="space-y-1.5">${itemsEditRows}</div>
          <div class="flex gap-2 pt-1">
            <select id="trackerAddDishSelect" class="flex-1 p-2 rounded-xl bg-surface-container-lowest hairline">${productOptions}</select>
            <button type="button" onclick="SaliSApp.addDishToTrackedEdit()" class="px-3 py-2 rounded-xl bg-surface-container-high font-bold hover:bg-primary-container hover:text-on-primary-container">${isAr ? '+ إضافة' : '+ Add'}</button>
          </div>
          <input id="trackerEditNoteInput" type="text" placeholder="${isAr ? 'ملاحظة للتعديل (اختياري)...' : 'Note for edit (optional)...'}" class="w-full p-2 rounded-xl bg-surface-container-lowest hairline"/>
          <button type="button" onclick="SaliSApp.submitTrackedEditRequest()" class="w-full py-2.5 rounded-xl bg-primary-container text-on-primary-container font-extrabold">${isAr ? 'إرسال طلب تعديل الفاتورة' : 'Request Update Approval'}</button>
          <p id="trackerEditFeedback" class="hidden text-center font-bold p-2 rounded-xl"></p>
        </div>
      ` : ''}

      ${activeTab === 'chat' ? `
        <div class="p-3.5 rounded-2xl bg-surface-container hairline space-y-2.5">
          <div id="trackerChatMessages" class="max-h-48 overflow-y-auto space-y-2 p-2 rounded-xl bg-surface-container-lowest hairline">${chatHtml}</div>
          <div class="flex gap-2">
            <input id="trackerChatInput" type="text" placeholder="${isAr ? 'اكتب رسالتك للمطعم...' : 'Write a message...'}" onkeydown="if(event.key==='Enter') SaliSApp.sendTrackerChatMessage()" class="flex-1 p-2.5 rounded-xl bg-surface-container-lowest hairline"/>
            <button type="button" onclick="SaliSApp.sendTrackerChatMessage()" class="px-4 py-2 rounded-xl bg-secondary text-on-secondary font-extrabold shrink-0">${isAr ? 'إرسال' : 'Send'}</button>
          </div>
        </div>
      ` : ''}
    `;
    const chatBox = document.getElementById('trackerChatMessages');
    if (chatBox) chatBox.scrollTop = chatBox.scrollHeight;
  },

  changeTrackedEditQty(idx, delta) {
    if (!this.trackedEditItems[idx]) return;
    this.trackedEditItems[idx].quantity += delta;
    if (this.trackedEditItems[idx].quantity <= 0) {
      if (this.trackedEditItems.length <= 1) return;
      this.trackedEditItems.splice(idx, 1);
    }
    this.renderTrackedOrderView();
  },

  addDishToTrackedEdit() {
    const sel = document.getElementById('trackerAddDishSelect');
    const pid = parseInt(sel?.value || '0', 10);
    const p = this.allProducts.find((x) => x.id === pid);
    if (!p) return;
    const isAr = window.I18N?.currentLang === 'ar';
    const name = (isAr && p.name_ar ? p.name_ar : p.name) || p.name;
    const existing = this.trackedEditItems.find((it) => it.product_id === p.id);
    if (existing) existing.quantity += 1;
    else this.trackedEditItems.push({ product_id: p.id, product_name: name, quantity: 1, unit_price: Number(p.price), size_name: '', notes: '' });
    this.renderTrackedOrderView();
  },

  async submitTrackedEditRequest() {
    if (!this.trackedOrder) return;
    const note = (document.getElementById('trackerEditNoteInput')?.value || '').trim();
    const fb = document.getElementById('trackerEditFeedback');
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(this.trackedOrder.order_number)}/request-edit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: this.trackedEditItems, note })
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) {
        throw new Error(`استجابة غير متوقعة من السيرفر (${res.status}) — يرجى إعادة المحاولة`);
      }
      const data = await res.json();
      if (data.success && data.order) {
        this.trackedOrder = data.order;
        this.renderTrackedOrderView();
      } else if (fb) {
        fb.textContent = data.error || 'تعذر إرسال طلب التعديل';
        fb.className = 'text-center font-bold p-2 rounded-xl bg-error-container/30 text-error';
      }
    } catch (err) {
      if (fb) {
        fb.textContent = err.message;
        fb.className = 'text-center font-bold p-2 rounded-xl bg-error-container/30 text-error';
      }
    }
  },

  async sendTrackerChatMessage() {
    if (!this.trackedOrder) return;
    const inp = document.getElementById('trackerChatInput');
    const message = (inp?.value || '').trim();
    if (!message) return;
    inp.value = '';
    try {
      const res = await fetch(`/api/orders/${this.trackedOrder.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sender: 'customer', order_number: this.trackedOrder.order_number, message })
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) {
        throw new Error(`استجابة غير متوقعة من السيرفر (${res.status}) — يرجى إعادة المحاولة`);
      }
      const data = await res.json();
      if (data.success && data.message) {
        this.trackedOrder.messages = [...(this.trackedOrder.messages || []), data.message];
        this.renderTrackedOrderView();
      }
    } catch (_) { }
  },

  // ================= LIGHTWEIGHT TOAST (SUPPRESSED BY DEFAULT ON CUSTOMER VIEW) ================= //
  toast(message, type = 'info', force = false) {
    const allow = window.ThemeEngine?.settings?.show_floating_toasts === '1';
    const isStaffScreen = this.currentView === 'admin' || this.currentView === 'kds';
    if (!allow && !force && !isStaffScreen) return;
    const stack = document.getElementById('salisToastContainer');
    if (!stack) return;
    const colors = {
      success: 'bg-secondary text-on-secondary',
      warn: 'bg-primary-container text-on-primary-container',
      error: 'bg-error-container text-error',
      info: 'bg-surface-container-highest text-on-surface hairline'
    };
    const el = document.createElement('div');
    el.className = `px-4 py-2.5 rounded-xl shadow-xl text-xs font-bold flex items-center gap-2 ${colors[type] || colors.info}`;
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => el.remove(), 3500);
  }
};

window.SaliSApp = SaliSApp;
window.addEventListener('DOMContentLoaded', () => SaliSApp.init());

