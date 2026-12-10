/**
 * Mise Hospitality Command Center (Pass / Floor / Menu 86 / Sales)
 * Shared between Admin Kitchen Tab (#miseMountAdmin) and standalone #kds (#miseMountKds).
 * Zero-flicker targeted updates, offline vendor GSAP/Scroll/Print safe, draft-preserving inputs.
 */
const MiseController = {
  mountElId: 'miseMountAdmin',
  isActive: false,
  mode: 'pass', // 'pass' | 'floor' | 'menu86' | 'sales'
  filter: 'all', // 'all' | 'dine_in' | 'takeaway' | 'delivery' | 'pending_edits' | 'history'
  floorFilter: 'all', // 'all' | 'occupied' | 'waiting_bill' | 'available' | 'late'
  menuSearch: '',
  menuCatFilter: 'all',

  orders: [],
  historyOrders: [],
  waiterCalls: [],
  tables: [],
  menuCategories: [],
  menuProducts: [],
  reportsData: null,

  selectedOrderId: null,
  selectedTableNumber: null,
  selectedPayMethod: 'cash',
  checkedItems: new Set(),
  chatOpenOrders: new Set(),
  draftStatusByOrder: {},
  draftChatByOrder: {},
  _knownOrderIds: new Set(),
  _initialOrdersLoaded: false,
  _bumpedTodayCount: 0,
  _timerHandle: null,
  _refreshHandle: null,

  init() {
    try {
      const saved = JSON.parse(localStorage.getItem('salis_kds_checked_v1') || '[]');
      if (Array.isArray(saved)) this.checkedItems = new Set(saved);
    } catch (_) {
      this.checkedItems = new Set();
    }
  },

  async onEnter(targetMountId) {
    if (targetMountId) this.mountElId = targetMountId;
    this.isActive = true;
    this.syncSoundIcon();
    this.startLoops();
    await Promise.all([
      this.fetchOrders({ skipRender: true }),
      this.fetchWaiterCalls({ skipRender: true }),
      this.fetchTables({ skipRender: true }),
      this.fetchMenu({ skipRender: true }),
      this.fetchReportsSummary({ skipRender: true })
    ]);
    this.ensureSelection();
    this.render();
  },

  onLeave() {
    this.isActive = false;
    this.stopLoops();
  },

  startLoops() {
    this.stopLoops();
    this._timerHandle = setInterval(() => this.tickClockAndTimers(), 1000);
    this._refreshHandle = setInterval(() => {
      if (!this.isActive) return;
      this.fetchOrders();
      this.fetchWaiterCalls();
      if (this.mode === 'floor') this.fetchTables();
      if (this.mode === 'sales') this.fetchReportsSummary();
    }, 10000);
  },

  stopLoops() {
    if (this._timerHandle) clearInterval(this._timerHandle);
    if (this._refreshHandle) clearInterval(this._refreshHandle);
    this._timerHandle = null;
    this._refreshHandle = null;
  },

  esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  },

  fmt(v) {
    return window.ThemeEngine?.formatPrice?.(v) || `${Number(v || 0).toFixed(2)}`;
  },

  parseCreatedMs(raw) {
    if (!raw) return Date.now();
    const s = String(raw);
    const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s) ? `${s.replace(' ', 'T')}Z` : s;
    const ms = Date.parse(iso);
    return Number.isNaN(ms) ? Date.now() : ms;
  },

  formatDuration(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  },

  tickClockAndTimers() {
    const clockEl = document.getElementById('miseLiveClock');
    if (clockEl) {
      try {
        clockEl.textContent = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      } catch (_) {
        clockEl.textContent = new Date().toTimeString().slice(0, 8);
      }
    }
    const now = Date.now();
    document.querySelectorAll('[data-mise-timer]').forEach((el) => {
      const ms = Number(el.dataset.miseTimer || 0);
      if (!ms) return;
      const diffSec = Math.floor((now - ms) / 1000);
      el.textContent = this.formatDuration(diffSec);
      const isLate = diffSec >= 720;
      const ticket = el.closest('.mise-ticket');
      if (ticket && ticket.dataset.miseActive === '1') {
        ticket.classList.toggle('is-late', isLate);
      }
    });
  },

  async fetchOrders(opts = {}) {
    try {
      const [activeRes, histRes] = await Promise.all([
        fetch('/api/orders', { cache: 'no-store' }),
        fetch('/api/orders/history', { cache: 'no-store' })
      ]);
      const activeData = await activeRes.json();
      const histData = await histRes.json();

      if (activeData.success && Array.isArray(activeData.orders)) {
        const incoming = activeData.orders;
        const freshIds = [];
        if (this._initialOrdersLoaded) {
          incoming.forEach((o) => {
            if (!this._knownOrderIds.has(o.id)) freshIds.push(o.id);
          });
        }
        incoming.forEach((o) => this._knownOrderIds.add(o.id));
        this._initialOrdersLoaded = true;
        this.orders = incoming;

        if (!opts.skipRender && this.isActive) {
          this.ensureSelection();
          this.render();
          if (freshIds.length) this.animateNewTickets(freshIds);
        }
      }

      if (histData.success && Array.isArray(histData.orders)) {
        this.historyOrders = histData.orders;
        const todayStr = new Date().toISOString().slice(0, 10);
        this._bumpedTodayCount = histData.orders.filter((o) => String(o.paid_at || o.created_at || '').startsWith(todayStr)).length;
      }

      this.updateAdminBadge();
    } catch (err) {
      console.error('Mise fetchOrders error:', err);
    }
  },

  async fetchWaiterCalls(opts = {}) {
    try {
      const res = await fetch('/api/waiter-calls', { cache: 'no-store' });
      const data = await res.json();
      if (data.success) {
        this.waiterCalls = data.calls || [];
        if (!opts.skipRender && this.isActive) this.render();
      }
    } catch (_) {}
  },

  async fetchTables(opts = {}) {
    try {
      const res = await fetch('/api/tables', { cache: 'no-store' });
      const data = await res.json();
      if (data.success) {
        this.tables = data.tables || [];
        if (!this.selectedTableNumber && this.tables.length) {
          this.selectedTableNumber = String(this.tables[0].table_number);
        }
        if (!opts.skipRender && this.isActive && this.mode === 'floor') this.render();
      }
    } catch (_) {}
  },

  async fetchMenu(opts = {}) {
    try {
      const res = await fetch('/api/menu', { cache: 'no-store' });
      const data = await res.json();
      if (data.success) {
        this.menuCategories = data.allCategories || data.menu || [];
        this.menuProducts = data.allProducts || [];
        if (!opts.skipRender && this.isActive && this.mode === 'menu86') this.render();
      }
    } catch (_) {}
  },

  async fetchReportsSummary(opts = {}) {
    try {
      const res = await fetch('/api/admin/reports', { cache: 'no-store' });
      const data = await res.json();
      if (data.success) {
        this.reportsData = data;
        if (!opts.skipRender && this.isActive && this.mode === 'sales') this.render();
      }
    } catch (_) {}
  },

  updateAdminBadge() {
    const badge = document.getElementById('adminKitchenLiveBadge');
    if (badge) badge.textContent = String(this.orders.length);
  },

  ensureSelection() {
    const list = this.getFilteredOrders();
    if (!list.length) {
      this.selectedOrderId = null;
      return;
    }
    if (!list.some((o) => o.id === this.selectedOrderId)) {
      this.selectedOrderId = list[0].id;
    }
  },

  setMode(mode) {
    this.mode = mode;
    if (mode === 'floor') this.fetchTables({ skipRender: true }).then(() => this.render());
    if (mode === 'menu86') this.fetchMenu({ skipRender: true }).then(() => this.render());
    if (mode === 'sales') this.fetchReportsSummary({ skipRender: true }).then(() => this.render());
    this.render();
  },

  setFilter(f) {
    this.filter = f;
    this.ensureSelection();
    this.render();
  },

  setFloorFilter(f) {
    this.floorFilter = f;
    this.render();
  },

  selectOrder(orderId) {
    this.selectedOrderId = Number(orderId);
    this.render();
  },

  selectTable(tableNumber) {
    this.selectedTableNumber = String(tableNumber);
    this.render();
  },

  getFilteredOrders() {
    if (this.filter === 'history') return this.historyOrders;
    return this.orders.filter((o) => {
      if (this.filter === 'all') return true;
      if (this.filter === 'pending_edits') return o.edit_request_status === 'pending';
      if (this.filter === 'dine_in') return o.order_type !== 'takeaway' && o.order_type !== 'delivery' && String(o.table_number) !== 'takeaway';
      if (this.filter === 'takeaway') return o.order_type === 'takeaway' || String(o.table_number) === 'takeaway';
      if (this.filter === 'delivery') return o.order_type === 'delivery';
      return true;
    });
  },

  animateNewTickets(orderIds) {
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (prefersReduced || !window.gsap) return;
    requestAnimationFrame(() => {
      orderIds.forEach((id) => {
        const el = document.querySelector(`.mise-ticket[data-order-id="${id}"]`);
        if (el) {
          window.gsap.fromTo(
            el,
            { y: -34, opacity: 0, rotate: -2.5, scale: 0.94 },
            { y: 0, opacity: 1, rotate: 0, scale: 1, duration: 0.45, ease: 'back.out(1.4)', clearProps: 'transform,opacity' }
          );
        }
      });
    });
  },

  animateBumpToSpindle(orderId, doneCb) {
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const el = document.querySelector(`.mise-ticket[data-order-id="${orderId}"]`);
    const spindle = document.querySelector('.mise-spindle');
    if (prefersReduced || !window.gsap || !el || !spindle) {
      doneCb?.();
      return;
    }
    const rEl = el.getBoundingClientRect();
    const rSp = spindle.getBoundingClientRect();
    const dx = rSp.left - rEl.left;
    const dy = rSp.top - rEl.top;
    window.gsap.to(el, {
      x: dx,
      y: dy,
      scale: 0.35,
      opacity: 0,
      duration: 0.35,
      ease: 'power2.in',
      onComplete: () => doneCb?.()
    });
  },

  render() {
    const host = document.getElementById(this.mountElId);
    if (!host) return;

    // Preserve active input focus + cursor across DOM re-renders
    const activeId = document.activeElement?.id || '';
    const selStart = typeof document.activeElement?.selectionStart === 'number' ? document.activeElement.selectionStart : null;
    const selEnd = typeof document.activeElement?.selectionEnd === 'number' ? document.activeElement.selectionEnd : null;

    const nowClock = (() => {
      try {
        return new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      } catch (_) {
        return new Date().toTimeString().slice(0, 8);
      }
    })();

    const soundEnabled = window.restSocket?.soundEnabled !== false;
    const pendingEditsCount = this.orders.filter((o) => o.edit_request_status === 'pending').length;

    const topBar = `
      <div class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-white/10 bg-[#12151a]">
        <div class="flex flex-wrap items-center gap-3 min-w-0">
          <div class="flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]"></span>
            <span class="font-black text-sm tracking-tight text-white">Mise Kitchen OS</span>
          </div>
          <span class="px-2.5 py-0.5 rounded-full bg-white/10 text-[11px] font-bold text-amber-300 tabular-nums">${this.orders.length} طلب نشط</span>
          ${pendingEditsCount ? `<span class="px-2.5 py-0.5 rounded-full bg-red-500/20 text-red-300 text-[11px] font-extrabold animate-pulse">${pendingEditsCount} تعديل بانتظارك</span>` : ''}
          <span id="miseLiveClock" class="text-[11px] font-mono text-gray-400 tabular-nums hidden sm:inline">${this.esc(nowClock)}</span>
        </div>

        <div class="flex flex-wrap items-center gap-1.5 bg-[#0b0d10] p-1 rounded-xl border border-white/10">
          ${this.renderModePill('pass', 'Pass • التذاكر', 'receipt_long')}
          ${this.renderModePill('floor', 'Floor • الصالة', 'table_restaurant')}
          ${this.renderModePill('menu86', 'Menu 86 • الأصناف', 'restaurant_menu')}
          ${this.renderModePill('sales', 'Sales • المبيعات', 'monitoring')}
        </div>

        <div class="flex items-center gap-1.5">
          <button type="button" onclick="MiseController.toggleSound()"
            class="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-bold flex items-center gap-1.5 text-gray-200 transition-colors">
            <span class="material-symbols-outlined text-[15px] ${soundEnabled ? 'text-emerald-400' : 'text-gray-500'}">${soundEnabled ? 'volume_up' : 'volume_off'}</span>
            <span>${soundEnabled ? 'جرس: شغال' : 'صامت'}</span>
          </button>
          <button type="button" onclick="MiseController.refreshAll()"
            class="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-bold flex items-center gap-1 text-gray-200 transition-colors">
            <span class="material-symbols-outlined text-[15px]">refresh</span>
          </button>
        </div>
      </div>
    `;

    const waiterStrip = this.waiterCalls.length ? `
      <div class="px-4 py-2 bg-amber-500/10 border-b border-amber-500/25 flex flex-wrap items-center gap-2 text-xs">
        <span class="font-extrabold text-amber-300 flex items-center gap-1 shrink-0">
          <span class="material-symbols-outlined text-[17px]">room_service</span>
          نداء طاولة:
        </span>
        <div class="flex flex-wrap items-center gap-2 flex-1">
          ${this.waiterCalls.map((c) => `
            <div class="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#191d23] border border-amber-500/40 text-[11px]">
              <strong class="text-amber-300">طاولة #${this.esc(c.table_number)}</strong>
              <span class="text-gray-300">${this.esc(c.reason || c.note || 'يطلب المساعدة')}</span>
              <button type="button" onclick="MiseController.ackWaiterCall(${c.id})"
                class="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-[10px]">تم ✓</button>
            </div>
          `).join('')}
        </div>
      </div>
    ` : '';

    let bodyHtml = '';
    if (this.mode === 'pass') bodyHtml = this.renderPassMode();
    else if (this.mode === 'floor') bodyHtml = this.renderFloorMode();
    else if (this.mode === 'menu86') bodyHtml = this.renderMenu86Mode();
    else bodyHtml = this.renderSalesMode();

    host.innerHTML = `<div class="mise-shell rounded-2xl overflow-hidden shadow-2xl">${topBar}${waiterStrip}<div class="p-3 sm:p-4 space-y-4">${bodyHtml}</div></div>`;

    if (activeId) {
      const nextFocus = document.getElementById(activeId);
      if (nextFocus) {
        nextFocus.focus({ preventScroll: true });
        if (selStart !== null && typeof nextFocus.setSelectionRange === 'function') {
          try { nextFocus.setSelectionRange(selStart, selEnd ?? selStart); } catch (_) {}
        }
      }
    }
  },

  renderModePill(key, label, icon) {
    const act = this.mode === key;
    return `
      <button type="button" onclick="MiseController.setMode('${key}')"
        class="px-3 py-1.5 rounded-lg text-[11px] font-extrabold flex items-center gap-1.5 transition-all ${act ? 'bg-orange-500 text-black shadow-md' : 'text-gray-300 hover:bg-white/10'}">
        <span class="material-symbols-outlined text-[15px]">${icon}</span>
        <span>${label}</span>
      </button>
    `;
  },

  renderPassMode() {
    const filtered = this.getFilteredOrders();
    const pendingEdits = this.orders.filter((o) => o.edit_request_status === 'pending').length;
    const countNew = this.orders.filter((o) => o.status === 'received').length;
    const countPrep = this.orders.filter((o) => o.status === 'preparing').length;
    const countReady = this.orders.filter((o) => o.status === 'ready').length;
    const totalActive = Math.max(1, this.orders.length);

    const filterBtns = [
      { id: 'all', label: `الكل (${this.orders.length})` },
      { id: 'dine_in', label: 'طاولات الصالة' },
      { id: 'takeaway', label: 'تيك أواي' },
      { id: 'delivery', label: 'دليفري' },
      { id: 'pending_edits', label: `تعديلات (${pendingEdits})` },
      { id: 'history', label: `تم تسليمها (${this.historyOrders.length})` }
    ].map((f) => {
      const act = this.filter === f.id;
      return `<button type="button" onclick="MiseController.setFilter('${f.id}')" class="px-3 py-1.5 rounded-lg text-[11px] font-bold shrink-0 border transition-colors ${act ? 'bg-orange-500 text-black border-orange-400 font-extrabold' : 'bg-[#1a1e24] text-gray-300 border-white/10 hover:bg-white/10'}">${f.label}</button>`;
    }).join('');

    const selectedOrder = filtered.find((o) => o.id === this.selectedOrderId) || filtered[0] || null;
    if (selectedOrder && this.selectedOrderId !== selectedOrder.id) {
      this.selectedOrderId = selectedOrder.id;
    }

    const railTicketsHtml = filtered.length
      ? filtered.map((o) => this.renderHangingTicket(o, selectedOrder && selectedOrder.id === o.id)).join('')
      : `<div class="py-10 w-full text-center text-xs text-gray-300/80 font-bold">لا توجد تذاكر في هذا القسم حالياً — أي طلب جديد سيخرج من الطابعة تلقائياً</div>`;

    const fireNextList = this.orders.filter((o) => o.status === 'received').slice(0, 3);

    return `
      <div class="flex items-center gap-2 overflow-x-auto no-scrollbar">${filterBtns}</div>

      <!-- Metallic Ticket Rail Stage -->
      <div class="mise-rail-stage rounded-2xl border border-white/10">
        <div class="flex items-center justify-between px-3 py-1.5 bg-black/35 border-b border-white/10 text-[10px] font-bold text-gray-300">
          <div class="flex items-center gap-2">
            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#14171c] border border-white/15 text-emerald-300">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
              🖨️ طابعة المطبخ المباشرة • ${filtered.length} تذكرة على الرف
            </span>
            <span class="hidden sm:inline text-gray-400">اضغط على أي تذكرة لفتح تفاصيلها والتحكم بها أسفل الرف</span>
          </div>
          <span class="font-mono text-gray-400">PASS RAIL LIVE</span>
        </div>

        <div class="px-2 pt-3">
          <div class="mise-rail-bar"></div>
        </div>

        <div class="flex items-end gap-2 px-2 pt-1">
          <div class="mise-ticket-rail-track flex-1 no-scrollbar">
            ${railTicketsHtml}
          </div>
          <div class="mise-spindle hidden sm:flex pb-3 pe-2" title="تذاكر منجزة ومؤرشفة اليوم">
            <div class="text-[10px] font-extrabold text-amber-300 mb-1 tabular-nums">${this._bumpedTodayCount} ✓</div>
            <div class="mise-spindle-rod"></div>
            <div class="mise-spindle-stack"></div>
          </div>
        </div>

        <div class="mise-rail-shelf"></div>
      </div>

      <!-- Bottom 4-Pane Command Deck -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        <!-- Left Deck: KPIs + Fire Next + Stations (6 cols) -->
        <div class="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <!-- KPIs -->
          <div class="mise-panel rounded-xl p-3.5 space-y-2.5">
            <div class="flex items-center justify-between text-[11px] font-extrabold text-gray-300">
              <span>ملخص التشغيل</span>
              <span class="text-emerald-400 font-mono">LIVE</span>
            </div>
            <div class="grid grid-cols-2 gap-2 text-center">
              <div class="mise-panel-soft rounded-lg p-2.5">
                <div class="text-[10px] text-amber-300 font-bold">جديدة</div>
                <div class="text-xl font-black text-white tabular-nums">${countNew}</div>
              </div>
              <div class="mise-panel-soft rounded-lg p-2.5">
                <div class="text-[10px] text-orange-400 font-bold">التجهيز</div>
                <div class="text-xl font-black text-white tabular-nums">${countPrep}</div>
              </div>
              <div class="mise-panel-soft rounded-lg p-2.5">
                <div class="text-[10px] text-emerald-400 font-bold">جاهزة للحساب</div>
                <div class="text-xl font-black text-white tabular-nums">${countReady}</div>
              </div>
              <div class="mise-panel-soft rounded-lg p-2.5">
                <div class="text-[10px] text-sky-300 font-bold">مؤرشف اليوم</div>
                <div class="text-xl font-black text-white tabular-nums">${this._bumpedTodayCount}</div>
              </div>
            </div>
          </div>

          <!-- Fire Next -->
          <div class="mise-panel rounded-xl p-3.5 space-y-2.5 flex flex-col">
            <div class="flex items-center justify-between text-[11px] font-extrabold text-gray-300">
              <span>Fire Next • بدء سريع</span>
              <span class="text-orange-400">${fireNextList.length} بانتظارك</span>
            </div>
            <div class="space-y-2 flex-1">
              ${fireNextList.length ? fireNextList.map((o) => `
                <div class="mise-panel-soft rounded-lg p-2 flex items-center justify-between gap-2 text-[11px]">
                  <div class="min-w-0 cursor-pointer" onclick="MiseController.selectOrder(${o.id})">
                    <div class="font-mono font-black text-white truncate">${this.esc(o.order_number)} • ${this.esc(this.channelShort(o))}</div>
                    <div class="text-[10px] text-gray-400 truncate">${(o.items || []).map((i) => `${i.quantity}× ${i.product_name}`).join('، ')}</div>
                  </div>
                  <button type="button" onclick="MiseController.updateStatus(${o.id}, 'preparing')"
                    class="px-2.5 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-black font-extrabold text-[10px] shrink-0">🔥 ابدأ</button>
                </div>
              `).join('') : `<div class="h-full flex items-center justify-center text-[11px] text-gray-500 py-4">كل الطلبات قيد التنفيذ</div>`}
            </div>
          </div>

          <!-- Stations Progress -->
          <div class="mise-panel rounded-xl p-3.5 space-y-2.5 sm:col-span-2">
            <div class="flex items-center justify-between text-[11px] font-extrabold text-gray-300">
              <span>توزيع المحطات والمسارات</span>
              <span class="text-gray-400">${this.orders.length} تذكرة مفتوحة</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px]">
              ${this.renderStationBar('1. استقبال المطبخ', countNew, totalActive, 'bg-amber-400')}
              ${this.renderStationBar('2. على النار / التحضير', countPrep, totalActive, 'bg-orange-500')}
              ${this.renderStationBar('3. الباس / جاهز للتحصيل', countReady, totalActive, 'bg-emerald-400')}
            </div>
          </div>
        </div>

        <!-- Right Deck: Selected Ticket Inspector (6 cols) -->
        <div class="lg:col-span-6 mise-panel rounded-xl p-4 flex flex-col justify-between gap-3">
          ${selectedOrder ? this.renderSelectedInspector(selectedOrder) : `
            <div class="h-full min-h-[260px] flex flex-col items-center justify-center text-center text-gray-400 space-y-2">
              <span class="material-symbols-outlined text-4xl text-gray-600">receipt_long</span>
              <p class="text-xs font-bold">اختر أي تذكرة من الشريط المعدني بالأعلى لعرض الأصناف والتحكم الكامل</p>
            </div>
          `}
        </div>
      </div>
    `;
  },

  renderStationBar(title, count, total, barClass) {
    const pct = Math.min(100, Math.round((count / Math.max(1, total)) * 100));
    return `
      <div class="mise-panel-soft rounded-lg p-2.5 space-y-1.5">
        <div class="flex items-center justify-between">
          <span class="font-bold text-gray-200">${title}</span>
          <span class="font-mono font-black text-white">${count}</span>
        </div>
        <div class="h-1.5 w-full rounded-full bg-black/50 overflow-hidden">
          <div class="h-full ${barClass} rounded-full transition-all duration-300" style="width:${pct}%"></div>
        </div>
      </div>
    `;
  },

  channelShort(o) {
    if (o.order_type === 'delivery') return 'دليفري';
    if (o.order_type === 'takeaway' || String(o.table_number).toLowerCase() === 'takeaway') return 'تيك أواي';
    return `طاولة ${o.table_number}`;
  },

  stageBadgeMeta(status) {
    if (status === 'received') return { text: 'جديد', cls: 'bg-amber-500 text-black' };
    if (status === 'preparing') return { text: 'التجهيز', cls: 'bg-orange-500 text-black' };
    if (status === 'ready') return { text: 'جاهز', cls: 'bg-emerald-500 text-black' };
    return { text: 'مغلق', cls: 'bg-gray-600 text-white' };
  },

  renderHangingTicket(order, isSelected) {
    const createdMs = this.parseCreatedMs(order.created_at);
    const diffSec = Math.floor((Date.now() - createdMs) / 1000);
    const isActiveTicket = ['received', 'preparing', 'ready'].includes(order.status);
    const isLate = isActiveTicket && diffSec >= 720;
    const badge = this.stageBadgeMeta(order.status);
    const items = (order.items || []).slice(0, 4);
    const moreCount = Math.max(0, (order.items || []).length - 4);

    return `
      <div role="button" tabindex="0"
        data-order-id="${order.id}"
        data-mise-active="${isActiveTicket ? '1' : '0'}"
        onclick="MiseController.selectOrder(${order.id})"
        onkeydown="if(event.key==='Enter') MiseController.selectOrder(${order.id})"
        class="mise-ticket shrink-0 ${isSelected ? 'is-selected' : ''} ${isLate ? 'is-late' : ''}">
        <div class="w-3 h-3 rounded-full bg-[#242830] mx-auto -mt-1.5 mb-1.5 border border-black/20"></div>
        <div class="flex items-center justify-between gap-1 border-b border-dashed border-black/20 pb-1">
          <span class="font-mono font-black text-[11px] text-gray-900">${this.esc(order.order_number)}</span>
          <span class="px-1.5 py-0.5 rounded text-[9px] font-black ${badge.cls}">${badge.text}</span>
        </div>
        <div class="flex items-center justify-between text-[10px] font-bold text-gray-700 py-1">
          <span class="truncate">${this.esc(this.channelShort(order))}</span>
          <span class="font-mono tabular-nums ${isLate ? 'text-red-600 font-black' : ''}" data-mise-timer="${createdMs}">${this.formatDuration(diffSec)}</span>
        </div>
        ${order.edit_request_status === 'pending' ? `<div class="mb-1 px-1 py-0.5 rounded bg-red-600 text-white text-[9px] font-black text-center">تعديل جديد!</div>` : ''}
        <div class="space-y-0.5 border-t border-black/10 pt-1 text-[10px] leading-tight text-gray-900">
          ${items.map((it) => `<div class="truncate"><strong>${it.quantity}×</strong> ${this.esc(it.product_name)}</div>`).join('')}
          ${moreCount ? `<div class="text-[9px] font-bold text-gray-500">+ ${moreCount} أصناف أخرى...</div>` : ''}
        </div>
        ${order.special_notes ? `<div class="mt-1 px-1 py-0.5 bg-amber-100 text-amber-900 text-[9px] font-bold rounded truncate">📝 ${this.esc(order.special_notes)}</div>` : ''}
      </div>
    `;
  },

  renderSelectedInspector(order) {
    const badge = this.stageBadgeMeta(order.status);
    const createdMs = this.parseCreatedMs(order.created_at);
    const diffSec = Math.floor((Date.now() - createdMs) / 1000);
    const items = order.items || [];
    const msgs = order.messages || [];
    const draftStatus = this.draftStatusByOrder[order.id] ?? (order.status_label || '');
    const draftChat = this.draftChatByOrder[order.id] ?? '';
    const chatExpanded = this.chatOpenOrders.has(order.id);

    let pendingEditHtml = '';
    if (order.edit_request_status === 'pending' && order.pending_edit_json) {
      let parsed = null;
      try {
        parsed = typeof order.pending_edit_json === 'string' ? JSON.parse(order.pending_edit_json) : order.pending_edit_json;
      } catch (_) {}
      const reqItems = parsed?.items || [];
      pendingEditHtml = `
        <div class="p-2.5 rounded-xl bg-red-500/15 border border-red-400/40 space-y-2 text-[11px]">
          <div class="font-black text-red-300 flex items-center justify-between">
            <span>طلب تعديل من العميل بانتظار موافقتك</span>
            <span class="font-mono text-white">${this.fmt(parsed?.total)}</span>
          </div>
          <div class="text-gray-200 space-y-0.5">
            ${reqItems.map((it) => `<div>• <strong>${it.quantity}×</strong> ${this.esc(it.product_name)}</div>`).join('')}
          </div>
          <div class="flex items-center gap-2">
            <button type="button" onclick="MiseController.reviewEdit(${order.id}, 'approve')" class="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold">✓ موافقة</button>
            <button type="button" onclick="MiseController.reviewEdit(${order.id}, 'reject')" class="flex-1 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-extrabold">✕ رفض</button>
          </div>
        </div>
      `;
    }

    const itemsHtml = items.map((it, idx) => {
      const key = `${order.id}-${it.id || idx}`;
      const checked = this.checkedItems.has(key);
      let modText = '';
      if (it.modifiers_json) {
        try {
          const mods = typeof it.modifiers_json === 'string' ? JSON.parse(it.modifiers_json) : it.modifiers_json;
          const parts = [];
          if (mods?.size?.name) parts.push(mods.size.name);
          if (Array.isArray(mods?.addons) && mods.addons.length) parts.push(mods.addons.map((a) => a.name).join('، '));
          if (parts.length) modText = parts.join(' • ');
        } catch (_) {}
      }
      return `
        <label class="flex items-start gap-2 p-2 rounded-lg mise-panel-soft cursor-pointer text-xs ${checked ? 'opacity-50 line-through' : ''}">
          <input type="checkbox" ${checked ? 'checked' : ''} onchange="MiseController.toggleItemCheck('${key}')" class="mt-0.5 w-4 h-4 accent-emerald-500 rounded shrink-0" />
          <div class="flex-1 min-w-0">
            <div class="font-bold text-white flex items-center justify-between gap-2">
              <span><strong class="text-orange-400">${it.quantity}×</strong> ${this.esc(it.product_name)}</span>
              <span class="font-mono text-[11px] text-gray-300 tabular-nums">${this.fmt(Number(it.unit_price || 0) * Number(it.quantity || 1))}</span>
            </div>
            ${modText ? `<div class="text-[10px] text-gray-400">${this.esc(modText)}</div>` : ''}
            ${it.special_notes ? `<div class="text-[10px] text-amber-300 font-semibold">↳ ${this.esc(it.special_notes)}</div>` : ''}
          </div>
        </label>
      `;
    }).join('');

    const bumpLabel = order.status === 'received'
      ? '✓ بدء التجهيز'
      : (order.status === 'preparing' ? '✓ جاهز للتقديم' : (order.status === 'ready' ? '✓ تحصيل وإنهاء' : 'مكتمل'));

    const recallTarget = order.status === 'ready'
      ? 'preparing'
      : (order.status === 'preparing' ? 'received' : (order.status === 'delivered' ? 'ready' : null));

    return `
      <div class="space-y-3">
        <!-- Header -->
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
          <div class="flex items-center gap-2 min-w-0">
            <span class="font-mono font-black text-base text-white">${this.esc(order.order_number)}</span>
            <span class="px-2 py-0.5 rounded-md bg-white/10 text-xs font-bold text-orange-300">${this.esc(this.channelShort(order))}</span>
            <span class="px-2 py-0.5 rounded-md text-[11px] font-black ${badge.cls}">${badge.text}</span>
          </div>
          <div class="flex items-center gap-2.5 text-xs">
            <span class="font-mono font-black text-amber-300 tabular-nums" data-mise-timer="${createdMs}">${this.formatDuration(diffSec)}</span>
            <span class="font-mono font-black text-emerald-400 text-sm tabular-nums">${this.fmt(order.total)}</span>
          </div>
        </div>

        ${(order.customer_name || order.customer_phone || order.delivery_address || order.special_notes) ? `
          <div class="flex flex-wrap items-center gap-2 text-[11px] text-gray-300 bg-black/30 px-2.5 py-2 rounded-lg">
            ${order.customer_name ? `<span>👤 ${this.esc(order.customer_name)}</span>` : ''}
            ${order.customer_phone ? `<span dir="ltr" class="font-mono text-sky-300">📞 ${this.esc(order.customer_phone)}</span>` : ''}
            ${order.delivery_address ? `<span class="text-emerald-300">📍 ${this.esc(order.delivery_address)}</span>` : ''}
            ${order.special_notes ? `<span class="text-amber-300 font-bold">📝 ${this.esc(order.special_notes)}</span>` : ''}
          </div>
        ` : ''}

        ${pendingEditHtml}

        <!-- Items List -->
        <div class="space-y-1.5 max-h-52 overflow-y-auto pe-1">${itemsHtml}</div>

        <!-- Custom Status + Chat Quick Controls -->
        <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
          <div class="sm:col-span-9 flex items-center gap-1.5">
            <input id="miseCustomStatusInput" type="text"
              value="${this.esc(draftStatus)}"
              oninput="MiseController.draftStatusByOrder[${order.id}] = this.value"
              onkeydown="if(event.key==='Enter') MiseController.applyCustomStatus(${order.id}, '${order.status}')"
              placeholder="رسالة حالة للعميل (مثال: على الشواية الآن)..."
              class="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[#0b0d10] border border-white/10 text-[11px] text-white focus:outline-none focus:border-orange-400" />
            <button type="button" onclick="MiseController.applyCustomStatus(${order.id}, '${order.status}')"
              class="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold shrink-0">تحديث</button>
          </div>
          <div class="sm:col-span-3 flex items-center justify-end gap-1.5">
            <button type="button" onclick="MiseController.toggleChat(${order.id})"
              class="flex-1 sm:flex-none px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold flex items-center justify-center gap-1">
              <span class="material-symbols-outlined text-[15px]">chat</span>
              <span>شـات (${msgs.length})</span>
            </button>
            <button type="button" onclick="MiseController.reprint(${order.id})"
              class="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold" title="طباعة حرارية">🖨️</button>
          </div>
        </div>

        ${chatExpanded ? `
          <div class="p-2.5 rounded-xl bg-black/40 border border-white/10 space-y-2 text-[11px]">
            <div class="max-h-28 overflow-y-auto space-y-1">
              ${msgs.length ? msgs.map((m) => `
                <div class="px-2 py-1 rounded ${m.sender === 'staff' ? 'bg-orange-500/20 text-orange-200 ms-6' : 'bg-white/10 text-gray-200 me-6'}">
                  <strong>${m.sender === 'staff' ? 'المطبخ' : 'العميل'}:</strong> ${this.esc(m.message)}
                </div>
              `).join('') : '<div class="text-gray-500 text-center">لا توجد رسائل بعد</div>'}
            </div>
            <div class="flex items-center gap-1.5">
              <input id="miseChatInput" type="text"
                value="${this.esc(draftChat)}"
                oninput="MiseController.draftChatByOrder[${order.id}] = this.value"
                onkeydown="if(event.key==='Enter') MiseController.sendStaffChat(${order.id})"
                placeholder="اكتب رد سريع للعميل..."
                class="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[#0b0d10] border border-white/10 text-[11px] text-white" />
              <button type="button" onclick="MiseController.sendStaffChat(${order.id})"
                class="px-3 py-1.5 rounded-lg bg-orange-500 text-black font-extrabold text-[11px] shrink-0">إرسال</button>
            </div>
          </div>
        ` : ''}
      </div>

      <!-- Tactile Bottom Action Dock (Bump / Recall / Refire / Pay) -->
      <div class="space-y-2 border-t border-white/10 pt-2.5">
        ${order.status !== 'delivered' ? `
          <div class="flex flex-wrap items-center gap-1.5 text-[10px]">
            <span class="text-gray-400 font-bold">طريقة التحصيل:</span>
            ${[
              { id: 'cash', label: '💵 كاش' },
              { id: 'card', label: '💳 فيزا' },
              { id: 'instapay', label: '📱 إنستاباي' },
              { id: 'wallet', label: '📲 محفظة' }
            ].map((pm) => {
              const act = this.selectedPayMethod === pm.id;
              return `<button type="button" onclick="MiseController.setPayMethod('${pm.id}')" class="px-2 py-1 rounded-md font-bold transition-colors ${act ? 'bg-emerald-500 text-black' : 'bg-white/10 text-gray-300 hover:bg-white/20'}">${pm.label}</button>`;
            }).join('')}
          </div>
        ` : ''}

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-extrabold">
          ${order.status !== 'delivered' ? `
            <button type="button" onclick="MiseController.bumpOrder(${order.id}, '${order.status}')"
              class="py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black shadow-lg active:scale-95 transition-all">
              ${bumpLabel}
            </button>
          ` : `
            <button type="button" onclick="MiseController.updateStatus(${order.id}, 'ready')"
              class="py-2.5 px-3 rounded-xl bg-sky-500 text-black font-black">استرجاع للحساب</button>
          `}

          <button type="button" ${!recallTarget ? 'disabled' : ''} onclick="MiseController.updateStatus(${order.id}, '${recallTarget}')"
            class="py-2.5 px-3 rounded-xl ${recallTarget ? 'bg-white/10 hover:bg-white/20 text-white' : 'bg-white/5 text-gray-600 cursor-not-allowed'} transition-colors">
            ↺ Recall
          </button>

          <button type="button" onclick="MiseController.refireOrder(${order.id})"
            class="py-2.5 px-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-300 transition-colors">
            🔥 Refire
          </button>

          ${order.status !== 'delivered' ? `
            <button type="button" onclick="MiseController.settleOrder(${order.id})"
              class="py-2.5 px-3 rounded-xl bg-orange-500 hover:bg-orange-400 text-black shadow-lg active:scale-95 transition-all">
              💳 تحصيل وإغلاق
            </button>
          ` : `
            <button type="button" onclick="MiseController.reprint(${order.id})"
              class="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white">
              🖨️ إعادة طباعة
            </button>
          `}
        </div>
      </div>
    `;
  },

  renderFloorMode() {
    const activeByTable = new Map();
    const otherActive = [];
    this.orders.forEach((o) => {
      if (o.order_type === 'takeaway' || o.order_type === 'delivery' || String(o.table_number) === 'takeaway') {
        otherActive.push(o);
      } else {
        const key = String(o.table_number);
        if (!activeByTable.has(key)) activeByTable.set(key, []);
        activeByTable.get(key).push(o);
      }
    });

    const filteredTables = this.tables.filter((t) => {
      const ordList = activeByTable.get(String(t.table_number)) || [];
      const firstOrd = ordList[0] || null;
      const isLate = firstOrd && ((Date.now() - this.parseCreatedMs(firstOrd.created_at)) >= 900000);
      if (this.floorFilter === 'all') return true;
      if (this.floorFilter === 'occupied') return Boolean(firstOrd) || t.status === 'occupied';
      if (this.floorFilter === 'waiting_bill') return firstOrd?.status === 'ready';
      if (this.floorFilter === 'available') return !firstOrd && t.status === 'available';
      if (this.floorFilter === 'late') return isLate;
      return true;
    });

    const selTable = this.tables.find((t) => String(t.table_number) === String(this.selectedTableNumber)) || this.tables[0] || null;
    const selOrders = selTable ? (activeByTable.get(String(selTable.table_number)) || []) : [];
    const selActiveOrder = selOrders[0] || null;

    const filterPills = [
      { id: 'all', label: `كل الطاولات (${this.tables.length})` },
      { id: 'occupied', label: 'مشغولة' },
      { id: 'waiting_bill', label: 'بانتظار الحساب' },
      { id: 'available', label: 'متاحة' },
      { id: 'late', label: 'متأخرة (+15د)' }
    ].map((f) => {
      const act = this.floorFilter === f.id;
      return `<button type="button" onclick="MiseController.setFloorFilter('${f.id}')" class="px-3 py-1.5 rounded-lg text-[11px] font-bold border ${act ? 'bg-orange-500 text-black border-orange-400 font-extrabold' : 'bg-[#1a1e24] text-gray-300 border-white/10'}">${f.label}</button>`;
    }).join('');

    const gridHtml = filteredTables.length ? filteredTables.map((t) => {
      const tOrders = activeByTable.get(String(t.table_number)) || [];
      const ord = tOrders[0] || null;
      const totalAmt = tOrders.reduce((s, o) => s + Number(o.total || 0), 0);
      const isLate = ord && ((Date.now() - this.parseCreatedMs(ord.created_at)) >= 900000);
      const isSelected = selTable && String(selTable.table_number) === String(t.table_number);

      let statusStyle = 'border-emerald-500/35 bg-[#151c19] text-emerald-300';
      let statusLabel = t.status === 'reserved' ? 'محجوزة' : 'متاحة';
      if (t.status === 'reserved' && !ord) statusStyle = 'border-amber-500/40 bg-[#1d1a14] text-amber-300';
      if (ord) {
        if (isLate) {
          statusStyle = 'border-red-500/70 bg-[#231517] text-red-300';
          statusLabel = 'متأخرة';
        } else if (ord.status === 'ready') {
          statusStyle = 'border-orange-500/70 bg-[#231b13] text-orange-300';
          statusLabel = 'تنتظر الحساب';
        } else {
          statusStyle = 'border-amber-400/60 bg-[#201d15] text-amber-300';
          statusLabel = ord.status === 'preparing' ? 'قيد التحضير' : 'طلب جديد';
        }
      }

      const pips = Array.from({ length: Math.min(8, Number(t.seats || 4)) }, () => '<span class="w-1.5 h-1.5 rounded-full bg-white/30"></span>').join('');

      return `
        <button type="button" onclick="MiseController.selectTable('${this.esc(t.table_number)}')"
          class="mise-floor-table p-3 text-start border-2 ${statusStyle} ${isSelected ? 'ring-2 ring-white shadow-xl' : ''} flex flex-col justify-between gap-2 min-h-[116px]">
          <div class="flex items-center justify-between gap-1">
            <span class="font-black text-base text-white">#${this.esc(t.table_number)}</span>
            <span class="px-1.5 py-0.5 rounded bg-black/40 text-[10px] font-bold">${this.esc(statusLabel)}</span>
          </div>
          <div class="flex flex-wrap gap-1">${pips}</div>
          <div class="text-[11px] flex items-center justify-between gap-1 border-t border-white/10 pt-1.5">
            ${ord ? `
              <span class="font-mono text-white font-bold">${this.esc(ord.order_number)}</span>
              <span class="font-mono font-black text-emerald-300">${this.fmt(totalAmt)}</span>
            ` : `
              <span class="text-gray-400 text-[10px]">${this.esc(t.hall_name_ar || t.hall_name || 'الصالة')}</span>
              <span class="text-gray-400 text-[10px]">${t.seats || 4} مقاعد</span>
            `}
          </div>
        </button>
      `;
    }).join('') : `<div class="col-span-full py-10 text-center text-xs text-gray-400">لا توجد طاولات مطابقة لهذا الفلتر</div>`;

    return `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1.5">${filterPills}</div>
        ${otherActive.length ? `<span class="text-[11px] font-bold text-sky-300">+ ${otherActive.length} طلب تيك أواي / دليفري نشط</span>` : ''}
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div class="lg:col-span-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">${gridHtml}</div>

        <!-- Floor Check Inspector -->
        <div class="lg:col-span-4 mise-panel rounded-xl p-4 space-y-3">
          ${selTable ? `
            <div class="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div>
                <div class="text-[10px] text-gray-400 font-bold">${this.esc(selTable.hall_name_ar || selTable.hall_name || 'صالة الطعام')}</div>
                <div class="text-lg font-black text-white">طاولة #${this.esc(selTable.table_number)}</div>
              </div>
              <span class="px-2.5 py-1 rounded-lg bg-white/10 text-xs font-bold text-gray-200">${selTable.seats || 4} كراسي</span>
            </div>

            ${selActiveOrder ? `
              <div class="space-y-2.5">
                <div class="flex items-center justify-between text-xs">
                  <span class="font-mono font-black text-orange-400">${this.esc(selActiveOrder.order_number)}</span>
                  <span class="font-mono font-black text-emerald-400 text-sm">${this.fmt(selActiveOrder.total)}</span>
                </div>
                <div class="max-h-44 overflow-y-auto space-y-1 text-[11px]">
                  ${(selActiveOrder.items || []).map((it) => `
                    <div class="flex justify-between gap-2 px-2 py-1.5 rounded mise-panel-soft">
                      <span><strong>${it.quantity}×</strong> ${this.esc(it.product_name)}</span>
                      <span class="font-mono text-gray-300">${this.fmt(Number(it.unit_price || 0) * Number(it.quantity || 1))}</span>
                    </div>
                  `).join('')}
                </div>
                <div class="grid grid-cols-1 gap-2 pt-1 text-xs font-extrabold">
                  <button type="button" onclick="MiseController.settleOrder(${selActiveOrder.id}, '${this.esc(selTable.table_number)}')"
                    class="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black">💳 تحصيل وتفريغ الطاولة</button>
                  <button type="button" onclick="MiseController.openOrderInPass(${selActiveOrder.id})"
                    class="w-full py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white">فتح في شاشة التذاكر (Pass)</button>
                </div>
              </div>
            ` : `
              <div class="py-5 text-center text-xs text-gray-400 space-y-1">
                <div>لا يوجد طلب مفتوح على هذه الطاولة</div>
                <div class="text-[11px] text-gray-500">الحالة المسجلة: ${this.esc(selTable.status)}</div>
              </div>
            `}

            <div class="grid grid-cols-2 gap-2 pt-2 border-t border-white/10 text-[11px] font-bold">
              <button type="button" onclick="MiseController.setTableStatus('${this.esc(selTable.table_number)}', 'available')"
                class="py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300">🟢 تعيين متاحة</button>
              <button type="button" onclick="MiseController.setTableStatus('${this.esc(selTable.table_number)}', 'reserved')"
                class="py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300">🟡 حجز الطاولة</button>
            </div>
          ` : `<div class="text-xs text-gray-400 text-center py-8">اختر طاولة لمعاينتها</div>`}
        </div>
      </div>
    `;
  },

  renderMenu86Mode() {
    const q = (this.menuSearch || '').trim().toLowerCase();
    const catBtns = [
      `<button type="button" onclick="MiseController.setMenuCat('all')" class="px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${this.menuCatFilter === 'all' ? 'bg-orange-500 text-black' : 'bg-white/10 text-gray-300'}">كل الأقسام</button>`,
      ...this.menuCategories.map((c) => {
        const act = String(this.menuCatFilter) === String(c.id);
        return `<button type="button" onclick="MiseController.setMenuCat('${c.id}')" class="px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${act ? 'bg-orange-500 text-black' : 'bg-white/10 text-gray-300'}">${this.esc(c.name_ar || c.name_en)}</button>`;
      })
    ].join('');

    const visibleItems = this.menuProducts.filter((p) => {
      if (this.menuCatFilter !== 'all' && String(p.category_id) !== String(this.menuCatFilter)) return false;
      if (q && !`${p.name_ar || ''} ${p.name_en || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const outCount = this.menuProducts.filter((p) => Number(p.is_available) !== 1).length;

    return `
      <div class="flex flex-wrap items-center justify-between gap-2.5">
        <div class="flex items-center gap-2 flex-1 min-w-[220px]">
          <input id="miseMenuSearchInput" type="search" value="${this.esc(this.menuSearch)}"
            oninput="MiseController.menuSearch = this.value; MiseController.render();"
            placeholder="بحث سريع لإيقاف أو تشغيل صنف (86)..."
            class="w-full max-w-sm px-3 py-2 rounded-xl bg-[#0b0d10] border border-white/10 text-xs text-white focus:outline-none focus:border-orange-400" />
        </div>
        <div class="flex items-center gap-2 text-xs">
          <span class="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 font-bold">متاح: ${this.menuProducts.length - outCount}</span>
          <span class="px-2.5 py-1 rounded-lg bg-red-500/15 text-red-300 font-bold">نفذ 86: ${outCount}</span>
        </div>
      </div>

      <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar">${catBtns}</div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div class="lg:col-span-7 space-y-2 max-h-[540px] overflow-y-auto pe-1">
          ${visibleItems.map((p) => {
            const avail = Number(p.is_available) === 1;
            return `
              <div class="mise-panel-soft rounded-xl p-2.5 flex items-center justify-between gap-3 text-xs ${avail ? '' : 'border-red-500/40 bg-red-950/20'}">
                <div class="min-w-0 flex-1">
                  <div class="font-extrabold text-white truncate ${avail ? '' : 'line-through text-gray-400'}">${this.esc(p.name_ar || p.name_en)}</div>
                  <div class="text-[11px] text-gray-400 font-mono">${this.fmt(p.price)}</div>
                </div>
                <button type="button" onclick="MiseController.toggleStock86(${p.id})"
                  class="px-3.5 py-1.5 rounded-xl font-black text-[11px] shrink-0 transition-all ${avail ? 'bg-emerald-500 text-black hover:bg-emerald-400' : 'bg-red-600 text-white hover:bg-red-500'}">
                  ${avail ? 'متاح ✓' : 'نفذ (86)'}
                </button>
              </div>
            `;
          }).join('') || '<div class="p-8 text-center text-xs text-gray-500">لا توجد أصناف مطابقة</div>'}
        </div>

        <!-- Live Mobile Guest Menu Preview -->
        <div class="lg:col-span-5 flex justify-center">
          <div class="w-full max-w-[300px] rounded-[28px] bg-[#090b0e] border-4 border-[#272b33] p-3 shadow-2xl space-y-2.5">
            <div class="flex items-center justify-between text-[10px] text-gray-400 px-1">
              <span>معاينة شاشة العميل المباشرة</span>
              <span class="text-emerald-400 font-bold">SYNC LIVE</span>
            </div>
            <div class="space-y-2 max-h-[430px] overflow-y-auto pe-0.5">
              ${visibleItems.slice(0, 14).map((p) => {
                const avail = Number(p.is_available) === 1;
                return `
                  <div class="p-2.5 rounded-xl bg-[#14171c] border border-white/10 flex items-center justify-between gap-2 text-[11px] ${avail ? '' : 'opacity-45 grayscale'}">
                    <div class="min-w-0">
                      <div class="font-bold text-white truncate">${this.esc(p.name_ar || p.name_en)}</div>
                      <div class="text-[10px] text-orange-400 font-mono font-bold">${this.fmt(p.price)}</div>
                    </div>
                    <span class="px-2 py-0.5 rounded text-[9px] font-black ${avail ? 'bg-orange-500/20 text-orange-300' : 'bg-red-500/25 text-red-300'}">${avail ? '+ أضف' : 'نفذ'}</span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  },

  renderSalesMode() {
    const s = this.reportsData?.summary || {};
    const z = this.reportsData?.zReport || {};
    const top = (this.reportsData?.bestSellers || []).slice(0, 5);
    const maxQty = Math.max(1, ...top.map((i) => Number(i.qty || 0)));

    return `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div class="lg:col-span-7 space-y-3">
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div class="mise-panel-soft rounded-xl p-3">
              <div class="text-[10px] text-gray-400">مبيعات اليوم</div>
              <div class="text-lg font-black text-orange-400 tabular-nums">${this.fmt(s.todaySales)}</div>
            </div>
            <div class="mise-panel-soft rounded-xl p-3">
              <div class="text-[10px] text-gray-400">طلبات اليوم</div>
              <div class="text-lg font-black text-white tabular-nums">${s.todayOrders || 0}</div>
            </div>
            <div class="mise-panel-soft rounded-xl p-3">
              <div class="text-[10px] text-gray-400">شيكات مفتوحة</div>
              <div class="text-lg font-black text-amber-300 tabular-nums">${this.fmt(s.openOrdersTotal)}</div>
            </div>
            <div class="mise-panel-soft rounded-xl p-3">
              <div class="text-[10px] text-gray-400">متوسط الفاتورة</div>
              <div class="text-lg font-black text-emerald-400 tabular-nums">${this.fmt(z.avgCheck)}</div>
            </div>
          </div>

          <div class="mise-panel rounded-xl p-4 space-y-2.5">
            <div class="flex items-center justify-between text-xs font-extrabold text-white">
              <span>الأكثر مبيعاً (الفترة المحددة)</span>
              <button type="button" onclick="MiseController.openFullReportsTab()"
                class="px-3 py-1 rounded-lg bg-orange-500 text-black text-[11px] font-black">التقارير التفصيلية والرسوم ↗</button>
            </div>
            ${top.length ? top.map((it) => `
              <div class="space-y-1 text-xs">
                <div class="flex items-center justify-between">
                  <span class="font-bold text-gray-200">${this.esc(it.name)}</span>
                  <span class="font-mono text-gray-300">${it.qty}× • ${this.fmt(it.revenue)}</span>
                </div>
                <div class="h-1.5 rounded-full bg-black/50 overflow-hidden">
                  <div class="h-full bg-orange-500 rounded-full" style="width:${Math.round((it.qty / maxQty) * 100)}%"></div>
                </div>
              </div>
            `).join('') : '<div class="text-xs text-gray-500 py-6 text-center">لا توجد مبيعات مسجلة بعد</div>'}
          </div>
        </div>

        <div class="lg:col-span-5">
          <div class="mise-z-receipt rounded-md max-w-xs mx-auto text-[11px] space-y-1.5">
            <div class="text-center border-b border-dashed border-black/30 pb-2">
              <div class="font-black text-sm">SALIS DINE POS</div>
              <div class="font-bold">LIVE Z-REPORT SNAPSHOT</div>
              <div class="text-[10px] opacity-75">${this.esc(z.scopeLabel || 'اليوم')}</div>
            </div>
            <div class="flex justify-between"><span>الفواتير المغلقة</span><strong>${z.checks || 0}</strong></div>
            <div class="flex justify-between"><span>إجمالي المبيعات</span><strong>${this.fmt(z.grossSales)}</strong></div>
            <div class="flex justify-between"><span>الضريبة والخدمة</span><strong>${this.fmt(Number(z.taxTotal || 0) + Number(z.serviceTotal || 0))}</strong></div>
            <div class="flex justify-between"><span>الخصومات</span><strong>-${this.fmt(z.discountTotal)}</strong></div>
            <div class="flex justify-between border-t border-dashed border-black/30 pt-1 font-black text-xs">
              <span>صافي المحصّل</span><span>${this.fmt(z.netSales)}</span>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  openFullReportsTab() {
    if (window.SaliSApp?.currentView !== 'admin') {
      window.SaliSApp?.switchView('admin');
    }
    window.AdminController?.switchTab?.('reports');
  },

  setMenuCat(catId) {
    this.menuCatFilter = catId;
    this.render();
  },

  setPayMethod(method) {
    this.selectedPayMethod = method;
    this.render();
  },

  toggleChat(orderId) {
    if (this.chatOpenOrders.has(orderId)) this.chatOpenOrders.delete(orderId);
    else this.chatOpenOrders.add(orderId);
    this.render();
  },

  toggleItemCheck(key) {
    if (this.checkedItems.has(key)) this.checkedItems.delete(key);
    else this.checkedItems.add(key);
    try {
      localStorage.setItem('salis_kds_checked_v1', JSON.stringify(Array.from(this.checkedItems)));
    } catch (_) {}
    this.render();
  },

  openOrderInPass(orderId) {
    this.mode = 'pass';
    this.filter = 'all';
    this.selectedOrderId = Number(orderId);
    this.render();
  },

  async bumpOrder(orderId, currentStatus) {
    if (currentStatus === 'received') return this.updateStatus(orderId, 'preparing');
    if (currentStatus === 'preparing') return this.updateStatus(orderId, 'ready');
    if (currentStatus === 'ready') return this.settleOrder(orderId);
  },

  async updateStatus(orderId, newStatus) {
    if (!newStatus || newStatus === 'null') return;
    try {
      const doPatch = async () => {
        const res = await fetch(`/api/orders/${orderId}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: newStatus })
        });
        const data = await res.json();
        if (data.success) {
          window.restSocket?.playChime?.('bell');
          await this.fetchOrders();
          window.AdminController?.loadReports?.();
        }
      };
      if (newStatus === 'delivered') {
        this.animateBumpToSpindle(orderId, doPatch);
      } else {
        await doPatch();
      }
    } catch (err) {
      console.error('Mise updateStatus error:', err);
    }
  },

  async settleOrder(orderId, freeTableNum) {
    try {
      const payMethod = this.selectedPayMethod || 'cash';
      this.animateBumpToSpindle(orderId, async () => {
        const res = await fetch(`/api/orders/${orderId}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            status: 'delivered',
            payment_status: 'paid',
            payment_method: payMethod
          })
        });
        const data = await res.json();
        if (data.success) {
          if (freeTableNum) {
            await fetch(`/api/tables/${encodeURIComponent(freeTableNum)}/status`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: 'available' })
            }).catch(() => {});
          }
          window.restSocket?.playChime?.('bell');
          window.SaliSApp?.showToast?.('تم تحصيل الفاتورة وإغلاق التذكرة بنجاح');
          await Promise.all([this.fetchOrders(), this.fetchTables({ skipRender: true })]);
          this.render();
          window.AdminController?.loadReports?.();
        }
      });
    } catch (err) {
      console.error('Mise settleOrder error:', err);
    }
  },

  async refireOrder(orderId) {
    try {
      const res = await fetch(`/api/orders/${orderId}/refire`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        window.restSocket?.playChime?.('alert');
        window.SaliSApp?.showToast?.('🔥 تم إرسال أمر Refire وإرجاع الطلب للتحضير');
        await this.fetchOrders();
      }
    } catch (_) {}
  },

  async setTableStatus(tableNumber, status) {
    try {
      const res = await fetch(`/api/tables/${encodeURIComponent(tableNumber)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      const data = await res.json();
      if (data.success) {
        this.tables = data.tables || this.tables;
        this.render();
      }
    } catch (_) {}
  },

  async toggleStock86(productId) {
    try {
      const res = await fetch(`/api/products/${productId}/toggle-stock`, { method: 'PATCH' });
      const data = await res.json();
      if (data.success) {
        await this.fetchMenu();
        window.AdminController?.loadAdminData?.(true);
        window.SaliSApp?.loadAllData?.();
        window.SaliSApp?.showToast?.(data.is_available ? 'تم تفعيل الصنف ✓' : 'تم تعليم الصنف كـ نفذ (86)');
      }
    } catch (_) {}
  },

  async applyCustomStatus(orderId, currentStatus) {
    const label = (this.draftStatusByOrder[orderId] ?? document.getElementById('miseCustomStatusInput')?.value ?? '').trim();
    try {
      const res = await fetch(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: currentStatus, status_label: label })
      });
      const data = await res.json();
      if (data.success) {
        window.SaliSApp?.showToast?.('تم إرسال تحديث الحالة للعميل');
        await this.fetchOrders();
      }
    } catch (_) {}
  },

  async reviewEdit(orderId, decision) {
    try {
      const res = await fetch(`/api/orders/${orderId}/review-edit`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision })
      });
      const data = await res.json();
      if (data.success) {
        window.restSocket?.playChime?.('bell');
        window.SaliSApp?.showToast?.(decision === 'approve' ? 'تمت الموافقة على تعديل العميل' : 'تم رفض التعديل');
        await this.fetchOrders();
      }
    } catch (_) {}
  },

  async sendStaffChat(orderId) {
    const input = document.getElementById('miseChatInput');
    const msg = (this.draftChatByOrder[orderId] ?? input?.value ?? '').trim();
    if (!msg) return;
    try {
      const res = await fetch(`/api/orders/${orderId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sender: 'staff', message: msg })
      });
      const data = await res.json();
      if (data.success) {
        this.draftChatByOrder[orderId] = '';
        if (input) input.value = '';
        await this.fetchOrders();
      }
    } catch (_) {}
  },

  async reprint(orderId) {
    try {
      const res = await fetch(`/api/orders/${orderId}/reprint`, { method: 'POST' });
      const data = await res.json();
      if (data.success) window.SaliSApp?.showToast?.('🖨️ تم إرسال أمر الطباعة الحرارية');
    } catch (_) {}
  },

  async ackWaiterCall(id) {
    try {
      const res = await fetch(`/api/waiter-calls/${id}/ack`, { method: 'PATCH' });
      const data = await res.json();
      if (data.success) await this.fetchWaiterCalls();
    } catch (_) {}
  },

  async refreshAll() {
    await Promise.all([
      this.fetchOrders({ skipRender: true }),
      this.fetchWaiterCalls({ skipRender: true }),
      this.fetchTables({ skipRender: true }),
      this.fetchMenu({ skipRender: true })
    ]);
    this.ensureSelection();
    this.render();
  },

  toggleSound() {
    if (window.restSocket) {
      window.restSocket.toggleMute();
      this.syncSoundIcon();
      this.render();
    }
  },

  syncSoundIcon() {
    // Icon & label are rendered reactively inside render(); kept for KdsController compatibility.
  }
};

document.addEventListener('DOMContentLoaded', () => MiseController.init());
window.MiseController = MiseController;
