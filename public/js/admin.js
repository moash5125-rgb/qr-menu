/**
 * SaliS Dine - Executive Admin Command Center
 * Tabs: Reports & Sales | Menu & Importer | Offers | Memories & Reviews | Tables & Dual QR | Appearance & Controls | Hardware
 */

const AdminController = {
  activeTab: 'kitchen',
  chartMetric: 'sales', // 'sales' | 'orders'
  _reportsChart: null,
  allCategories: [],
  allProducts: [],
  allOffers: [],
  adminMemories: [],
  qrTables: [],
  takeawayQr: null,
  qrZoneFilter: 'all',
  qrPreset: 'obsidian', // 'obsidian' | 'alabaster' | 'amber'
  editingOptionGroups: [],
  reportsData: null,
  selectedReportDate: null,
  expandedReportDays: new Set(),

  async onEnter() {
    ['Tajawal', 'Almarai', 'Alexandria', 'Plus Jakarta Sans'].forEach((f) => window.ThemeEngine?.ensureFontLoaded?.(f));
    this.switchTab(this.activeTab);
    window.MenuImporter?.init();
    await this.loadAdminData();
  },

  switchTab(tab) {
    this.activeTab = tab;
    document.querySelectorAll('.admin-subtab-pane').forEach((p) => p.classList.add('hidden'));
    document.querySelectorAll('.admin-subtab-btn').forEach((b) => {
      const isAct = b.dataset.tab === tab;
      b.classList.toggle('bg-primary-container', isAct);
      b.classList.toggle('text-on-primary-container', isAct);
      b.classList.toggle('font-bold', isAct);
      b.classList.toggle('text-on-surface-variant', !isAct);
      b.classList.toggle('hover:bg-surface-container-high', !isAct);
    });

    const target = document.getElementById(`admin-tab-${tab}`);
    if (target) target.classList.remove('hidden');

    if (tab === 'kitchen') {
      window.MiseController?.onEnter?.('miseMountAdmin');
    } else if (window.SaliSApp?.currentView === 'admin') {
      window.MiseController?.onLeave?.();
    }

    if (tab === 'qr') this.loadTablesQrStudio();
    if (tab === 'reports') this.loadReports();
    if (tab === 'offers') this.loadOffers();
    if (tab === 'memories') this.loadAdminMemories();
  },

  async loadAdminData(rerenderTable = true) {
    try {
      const [menuRes, setRes, tblRes] = await Promise.all([
        fetch('/api/menu', { cache: 'no-store' }),
        fetch('/api/settings', { cache: 'no-store' }),
        fetch('/api/tables', { cache: 'no-store' })
      ]);
      const menuData = await menuRes.json();
      const setData = await setRes.json();
      const tblData = await tblRes.json();

      if (menuData.success) {
        this.allCategories = menuData.allCategories || menuData.menu || [];
        this.allProducts = menuData.allProducts || [];
        this.updateMetrics();
        if (rerenderTable) window.MenuImporter?.renderTable();
      }

      if (tblData.success) {
        const badge = document.getElementById('adminQrCountBadge');
        if (badge) badge.textContent = tblData.tables.length;
        const capEl = document.getElementById('adminTopTableCount');
        if (capEl) capEl.textContent = `${tblData.tables.length} طاولة + تيك أواي`;
      }

      if (setData.success && setData.settings) {
        this.populateSettingsForm(setData.settings, setData.ashrafcasio);
      }

      if (this.activeTab === 'reports') this.loadReports();
      if (this.activeTab === 'offers') this.loadOffers();
      if (this.activeTab === 'memories') this.loadAdminMemories();

      // Keep sidebar badges & offer dropdown products fresh across all tabs
      if (this.activeTab !== 'offers') this.loadOffers();
      if (this.activeTab !== 'memories') this.loadAdminMemories();
      if (this.activeTab !== 'reports') this.loadReports();
    } catch (err) {
      console.error('Admin load error:', err);
    }
  },

  updateMetrics() {
    const total = this.allProducts.length;
    const avail = this.allProducts.filter((p) => p.is_available === 1).length;
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('admStatTotal', total);
    setTxt('admStatAvail', avail);
    setTxt('admStatOut', total - avail);
    setTxt('admStatCats', this.allCategories.length);
  },

  esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  },

  fmt(v) {
    return window.ThemeEngine?.formatPrice(v) || `${Number(v || 0).toFixed(2)}`;
  },

  // ================= 1. SALES & PAYMENT REPORTS ================= //
  async loadReports(customMonth, customDay) {
    const monthSel = document.getElementById('repMonthSelect');
    const dayInp = document.getElementById('repDaySelect');
    const month = customMonth !== undefined ? customMonth : (monthSel?.value || '');
    const day = customDay !== undefined ? customDay : (dayInp?.value || '');

    const qs = new URLSearchParams();
    if (month) qs.set('month', month);
    if (day) qs.set('day', day);

    try {
      const res = await fetch(`/api/admin/reports?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!data.success) return;
      this.reportsData = data;

      if (monthSel) {
        const opts = [
          `<option value="all" ${data.selectedMonth === 'all' ? 'selected' : ''}>كل الشهور</option>`,
          ...(data.availableMonths || []).map((m) => `<option value="${m}" ${data.selectedMonth === m ? 'selected' : ''}>${m}</option>`)
        ];
        monthSel.innerHTML = opts.join('');
      }
      if (dayInp && customDay !== undefined) {
        dayInp.value = customDay;
      }
      if (day) {
        this.selectedReportDate = day;
      } else if (!this.selectedReportDate || !(data.dailySummaries || []).some((d) => d.date === this.selectedReportDate)) {
        this.selectedReportDate = (data.dailySummaries && data.dailySummaries[0]?.date) || null;
      }

      this.renderReports();
    } catch (err) {
      console.error('Reports load error:', err);
    }
  },

  filterReportsToday() {
    const today = this.reportsData?.todayKey || new Date().toISOString().slice(0, 10);
    const dayInp = document.getElementById('repDaySelect');
    const monthSel = document.getElementById('repMonthSelect');
    if (dayInp) dayInp.value = today;
    if (monthSel) monthSel.value = today.slice(0, 7);
    this.selectedReportDate = today;
    this.loadReports(today.slice(0, 7), today);
  },

  clearReportDayFilter() {
    const dayInp = document.getElementById('repDaySelect');
    if (dayInp) dayInp.value = '';
    const monthSel = document.getElementById('repMonthSelect');
    this.selectedReportDate = null;
    this.loadReports(monthSel?.value || '', '');
  },

  selectReportDay(dateKey) {
    this.selectedReportDate = dateKey;
    this.renderReports();
  },

  toggleReportDayExpand(dateKey) {
    this.selectReportDay(dateKey);
  },

  renderReports() {
    const data = this.reportsData;
    if (!data) return;

    const s = data.summary || {};
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };

    setTxt('repTodaySales', this.fmt(s.todaySales));
    setTxt('repTodayOrders', `${s.todayOrders || 0} طلب محاسَب عليه`);
    setTxt('adminReportsTodayBadge', String(s.todayOrders || 0));
    setTxt('repMonthSales', this.fmt(s.monthSales));
    setTxt('repMonthOrders', `${s.monthOrders || 0} طلب (${data.selectedMonth === 'all' ? 'الكل' : data.selectedMonth})`);
    setTxt('repAllTimeSales', this.fmt(s.allTimeSales));
    setTxt('repAllTimeOrders', `${s.allTimeOrders || 0} طلب مكتمل`);
    setTxt('repOpenTotal', this.fmt(s.openOrdersTotal));
    setTxt('repOpenCount', `${s.openOrdersCount || 0} طلب قيد العمل / الحساب`);
    setTxt('repPaymentScopeLabel', data.selectedDay ? `يوم ${data.selectedDay}` : (data.selectedMonth === 'all' ? 'كل الأشهر' : `شهر ${data.selectedMonth}`));

    this.renderReportsChartAndZReport(data);

    // Payment methods breakdown for active period
    const payGrid = document.getElementById('repPaymentBreakdownGrid');
    const periodPay = data.paymentBreakdown?.period || {};
    const totalPeriod = Object.values(periodPay).reduce((acc, p) => acc + Number(p?.total || 0), 0);
    const payMeta = [
      { key: 'cash', label: 'نقدي / كاش', icon: 'payments', cls: 'text-emerald-500 bg-emerald-500/15' },
      { key: 'card', label: 'فيزا / كارت', icon: 'credit_card', cls: 'text-sky-500 bg-sky-500/15' },
      { key: 'instapay', label: 'إنستاباي', icon: 'account_balance', cls: 'text-primary bg-primary-container/15' },
      { key: 'wallet', label: 'محفظة كاش', icon: 'account_balance_wallet', cls: 'text-amber-500 bg-amber-500/15' }
    ];

    if (payGrid) {
      payGrid.innerHTML = payMeta.map((pm) => {
        const rec = periodPay[pm.key] || { total: 0, count: 0 };
        const pct = totalPeriod > 0 ? Math.round((rec.total / totalPeriod) * 100) : 0;
        return `
          <div class="p-4 rounded-2xl bg-surface-container-lowest hairline space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <div class="w-9 h-9 rounded-xl ${pm.cls} flex items-center justify-center shrink-0">
                  <span class="material-symbols-outlined text-[19px]">${pm.icon}</span>
                </div>
                <span class="font-extrabold text-xs text-on-surface truncate">${pm.label}</span>
              </div>
              <span class="text-[11px] font-mono font-bold text-on-surface-variant shrink-0">${pct}%</span>
            </div>
            <div class="text-lg font-black text-on-surface tabular-nums">${this.fmt(rec.total)}</div>
            <div class="flex items-center justify-between text-[11px] text-on-surface-variant">
              <span>${rec.count} طلب</span>
              <div class="w-24 h-1.5 rounded-full bg-surface-container-high overflow-hidden">
                <div class="h-full bg-primary-container rounded-full" style="width:${pct}%"></div>
              </div>
            </div>
          </div>
        `;
      }).join('');
    }

    // Monthly Summary List
    const monthlyBox = document.getElementById('repMonthlyList');
    if (monthlyBox) {
      const mList = data.monthlySummaries || [];
      if (!mList.length) {
        monthlyBox.innerHTML = `<div class="p-6 text-center text-xs text-on-surface-variant">لا توجد مبيعات محاسَب عليها بعد.</div>`;
      } else {
        monthlyBox.innerHTML = mList.map((m) => {
          const isSel = data.selectedMonth === m.month;
          return `
            <button type="button" onclick="AdminController.loadReports('${m.month}', '')"
              class="w-full p-3.5 rounded-2xl ${isSel ? 'bg-surface-container ring-2 ring-primary-container' : 'bg-surface-container-lowest hover:bg-surface-container'} hairline text-start space-y-2 transition-all">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <span class="font-mono font-black text-sm text-primary">${m.month}</span>
                  <span class="px-2 py-0.5 rounded-full bg-surface-container-high text-[10px] font-bold">${m.count} طلب</span>
                </div>
                <span class="text-sm font-black text-secondary tabular-nums">${this.fmt(m.total)}</span>
              </div>
              <div class="grid grid-cols-4 gap-1.5 text-[10px] text-on-surface-variant">
                <div class="truncate">كاش: <strong class="text-on-surface tabular-nums">${this.fmt(m.payments.cash.total)}</strong></div>
                <div class="truncate">فيزا: <strong class="text-on-surface tabular-nums">${this.fmt(m.payments.card.total)}</strong></div>
                <div class="truncate">إنستاباي: <strong class="text-on-surface tabular-nums">${this.fmt(m.payments.instapay.total)}</strong></div>
                <div class="truncate">محفظة: <strong class="text-on-surface tabular-nums">${this.fmt(m.payments.wallet.total)}</strong></div>
              </div>
            </button>
          `;
        }).join('');
      }
    }

    // Daily Summary List + Selected Day Orders Breakdown
    const dailyBox = document.getElementById('repDailyList');
    const ordersBox = document.getElementById('repDailyOrdersList');
    const dList = data.dailySummaries || [];

    if (dailyBox) {
      if (!dList.length) {
        dailyBox.innerHTML = `<div class="p-6 text-center text-xs text-on-surface-variant bg-surface-container-lowest rounded-2xl hairline">لا توجد أوردرات محاسَب عليها في الفترة المحددة.</div>`;
      } else {
        if (!this.selectedReportDate || !dList.some((d) => d.date === this.selectedReportDate)) {
          this.selectedReportDate = dList[0].date;
        }
        dailyBox.innerHTML = dList.map((day) => {
          const isSel = day.date === this.selectedReportDate;
          return `
            <button type="button" onclick="AdminController.selectReportDay('${day.date}')"
              class="w-full p-3.5 rounded-2xl ${isSel ? 'bg-surface-container ring-2 ring-primary-container' : 'bg-surface-container-lowest hover:bg-surface-container'} hairline text-start flex flex-wrap items-center justify-between gap-2.5 transition-all">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="w-9 h-9 rounded-xl bg-primary-container/15 text-primary flex items-center justify-center shrink-0">
                  <span class="material-symbols-outlined text-[18px]">calendar_today</span>
                </div>
                <div>
                  <div class="font-black text-xs text-on-surface font-mono">
                    ${day.date}
                    ${day.date === data.todayKey ? '<span class="px-2 py-0.5 ms-1 rounded-full bg-secondary/15 text-secondary text-[10px] font-sans">اليوم</span>' : ''}
                  </div>
                  <div class="text-[11px] text-on-surface-variant">${day.count} طلب مكتمل</div>
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-1.5 text-[10px]">
                <span class="px-2 py-0.5 rounded-lg bg-surface-container-low hairline tabular-nums">كاش ${this.fmt(day.payments.cash.total)}</span>
                <span class="px-2 py-0.5 rounded-lg bg-surface-container-low hairline tabular-nums">كارت ${this.fmt(day.payments.card.total)}</span>
                <span class="px-2.5 py-1 rounded-xl bg-primary-container text-on-primary-container font-black text-xs tabular-nums">${this.fmt(day.total)}</span>
              </div>
            </button>
          `;
        }).join('');
      }
    }

    const activeDay = dList.find((d) => d.date === this.selectedReportDate) || dList[0] || null;
    if (!activeDay) {
      setTxt('repSelectedDayTitle', 'تفاصيل الطلبات اليومية');
      setTxt('repSelectedDayMeta', 'لا توجد طلبات مكتملة');
      if (ordersBox) {
        ordersBox.innerHTML = `<div class="col-span-full p-6 text-center text-xs text-on-surface-variant bg-surface-container-lowest rounded-2xl hairline">عند تأكيد المحاسبة على الطلبات من شاشة المطبخ KDS ستظهر تفاصيل كل يوم هنا تلقائياً.</div>`;
      }
      return;
    }

    setTxt('repSelectedDayTitle', `تفاصيل طلبات يوم ${activeDay.date}${activeDay.date === data.todayKey ? ' (اليوم)' : ''}`);
    setTxt('repSelectedDayMeta', `${activeDay.count} طلب • الإجمالي ${this.fmt(activeDay.total)}`);

    if (ordersBox) {
      const payTag = {
        cash: '💵 كاش',
        card: '💳 فيزا',
        instapay: '📱 إنستاباي',
        wallet: '📲 محفظة'
      };
      const typeTag = (o) => o.order_type === 'delivery'
        ? 'دليفري'
        : (o.order_type === 'takeaway' || String(o.table_number).toLowerCase() === 'takeaway' ? 'تيك أواي' : `طاولة #${o.table_number}`);

      ordersBox.innerHTML = (activeDay.orders || []).map((o) => {
        const timeStr = (() => {
          try {
            const raw = String(o.paid_at || o.created_at || '');
            const norm = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw) ? raw.replace(' ', 'T') + 'Z' : raw;
            return new Date(norm).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
          } catch (_) { return ''; }
        })();
        const itemsSummary = (o.items || []).map((it) => `${it.quantity}× ${it.product_name}`).join('، ');
        return `
          <div class="p-3.5 rounded-xl bg-surface-container-lowest hairline flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div class="space-y-1 min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-mono font-black text-primary">${this.esc(o.order_number)}</span>
                <span class="px-2 py-0.5 rounded-md bg-surface-container text-[11px] font-bold">${this.esc(typeTag(o))}</span>
                <span class="px-2 py-0.5 rounded-md bg-secondary/15 text-secondary text-[11px] font-bold">${payTag[o.pay_method_norm] || payTag.cash}</span>
                ${timeStr ? `<span class="text-[11px] text-on-surface-variant tabular-nums">${timeStr}</span>` : ''}
              </div>
              <div class="text-[11px] text-on-surface font-semibold">
                ${o.customer_name ? `👤 ${this.esc(o.customer_name)}` : ''}
                ${o.customer_phone ? ` • 📞 <span dir="ltr" class="font-mono">${this.esc(o.customer_phone)}</span>` : ''}
              </div>
              ${itemsSummary ? `<div class="text-[11px] text-on-surface-variant line-clamp-2">${this.esc(itemsSummary)}</div>` : ''}
            </div>
            <div class="text-end shrink-0">
              <div class="text-sm font-black text-primary tabular-nums">${this.fmt(o.total)}</div>
            </div>
          </div>
        `;
      }).join('');
    }
  },

  setChartMetric(metric) {
    this.chartMetric = metric === 'orders' ? 'orders' : 'sales';
    const salesBtn = document.getElementById('repChartMetricSalesBtn');
    const ordersBtn = document.getElementById('repChartMetricOrdersBtn');
    if (salesBtn && ordersBtn) {
      const sAct = this.chartMetric === 'sales';
      salesBtn.className = `px-3 py-1 rounded-lg transition-colors ${sAct ? 'bg-primary-container text-on-primary-container font-extrabold' : 'text-on-surface-variant hover:text-on-surface'}`;
      ordersBtn.className = `px-3 py-1 rounded-lg transition-colors ${!sAct ? 'bg-primary-container text-on-primary-container font-extrabold' : 'text-on-surface-variant hover:text-on-surface'}`;
    }
    if (this.reportsData) this.renderReportsChartAndZReport(this.reportsData);
  },

  renderReportsChartAndZReport(data) {
    // 1. Hourly Peak Bar Chart via Chart.js
    const scopeEl = document.getElementById('repChartScopeLabel');
    if (scopeEl && data.chartDateKey) {
      scopeEl.textContent = `أداء الساعات ليوم ${data.chartDateKey}`;
    }
    const canvas = document.getElementById('repHourlyChart');
    if (canvas && window.Chart) {
      const buckets = data.timeBuckets || [];
      const labels = buckets.map((b) => b.slot);
      const values = buckets.map((b) => this.chartMetric === 'orders' ? Number(b.orders || 0) : Number(b.sales || 0));
      const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

      if (this._reportsChart) {
        this._reportsChart.destroy();
        this._reportsChart = null;
      }

      this._reportsChart = new window.Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: {
          labels,
          datasets: [{
            label: this.chartMetric === 'orders' ? 'عدد الطلبات' : 'المبيعات',
            data: values,
            backgroundColor: this.chartMetric === 'orders' ? 'rgba(16, 185, 129, 0.78)' : 'rgba(255, 122, 0, 0.85)',
            borderRadius: 8,
            borderSkipped: false
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: prefersReduced ? false : { duration: 420 },
          plugins: {
            legend: { display: false }
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: { color: '#9ca3af', font: { size: 10, weight: 'bold' } }
            },
            y: {
              beginAtZero: true,
              grid: { color: 'rgba(156, 163, 175, 0.14)' },
              ticks: { color: '#9ca3af', font: { size: 10 } }
            }
          }
        }
      });
    }

    // 2. Best Sellers Horizontal Bars
    const bestEl = document.getElementById('repBestSellersList');
    if (bestEl) {
      const list = data.bestSellers || [];
      if (!list.length) {
        bestEl.innerHTML = `<div class="p-4 text-center text-on-surface-variant bg-surface-container-lowest rounded-xl hairline">لا توجد مبيعات أصناف مسجلة لهذه الفترة.</div>`;
      } else {
        const maxQty = Math.max(1, ...list.map((b) => Number(b.qty || 0)));
        bestEl.innerHTML = list.map((b, idx) => {
          const pct = Math.round((Number(b.qty || 0) / maxQty) * 100);
          return `
            <div class="p-2.5 rounded-xl bg-surface-container-lowest hairline space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="w-5 h-5 rounded-md bg-primary-container/20 text-primary text-[10px] font-black flex items-center justify-center shrink-0">${idx + 1}</span>
                  <span class="font-extrabold text-on-surface truncate">${this.esc(b.name)}</span>
                </div>
                <span class="font-mono font-bold text-secondary shrink-0 tabular-nums">${b.qty}× • ${this.fmt(b.revenue)}</span>
              </div>
              <div class="h-1.5 w-full rounded-full bg-surface-container-high overflow-hidden">
                <div class="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-500" style="width:${pct}%"></div>
              </div>
            </div>
          `;
        }).join('');
      }
    }

    // 3. Serrated Thermal Z-Report Receipt
    const z = data.zReport || {};
    const brandName = window.ThemeEngine?.settings?.brand_name_en || window.ThemeEngine?.settings?.brand_name_ar || 'SALIS DINE POS';
    const titleEl = document.getElementById('zRepBrandTitle');
    const scopeLbl = document.getElementById('zRepScopeLabel');
    const bodyEl = document.getElementById('zRepBody');
    const footEl = document.getElementById('zRepFooterTimestamp');

    if (titleEl) titleEl.textContent = String(brandName).toUpperCase();
    if (scopeLbl) scopeLbl.textContent = `الفترة: ${z.scopeLabel || data.selectedDay || data.selectedMonth || 'الحالي'}`;
    if (footEl) footEl.textContent = `Printed ${new Date().toLocaleString('en-GB')}`;

    if (bodyEl) {
      const p = z.payments || {};
      const row = (lbl, val, bold = false) => `
        <div class="flex items-center justify-between gap-2 ${bold ? 'font-black text-xs pt-1 border-t border-dashed border-black/25' : ''}">
          <span>${lbl}</span>
          <span class="tabular-nums font-bold">${val}</span>
        </div>
      `;
      bodyEl.innerHTML = [
        row('عدد الفواتير المغلقة', String(z.checks || 0)),
        row('إجمالي البيع (Gross)', this.fmt(z.grossSales)),
        row('الضريبة (Tax)', this.fmt(z.taxTotal)),
        row('الخدمة (Service)', this.fmt(z.serviceTotal)),
        row('الخصومات (Discounts)', `-${this.fmt(z.discountTotal)}`),
        row('متوسط الفاتورة (Avg)', this.fmt(z.avgCheck)),
        row('صافي التحصيل (NET)', this.fmt(z.netSales), true),
        '<div class="border-t border-dashed border-black/25 pt-1.5 mt-1 text-[10px] font-bold opacity-80">توزيع التحصيل:</div>',
        row(`كاش (${p.cash?.count || 0})`, this.fmt(p.cash?.total || 0)),
        row(`كارت (${p.card?.count || 0})`, this.fmt(p.card?.total || 0)),
        row(`إنستاباي (${p.instapay?.count || 0})`, this.fmt(p.instapay?.total || 0)),
        row(`محفظة (${p.wallet?.count || 0})`, this.fmt(p.wallet?.total || 0))
      ].join('');
    }
  },

  // ================= 2. OFFERS MANAGER ================= //
  async loadOffers() {
    try {
      const res = await fetch('/api/offers?all=1', { cache: 'no-store' });
      const data = await res.json();
      if (data.success) {
        this.allOffers = data.offers || [];
        const badge = document.getElementById('adminOffersCountBadge');
        if (badge) badge.textContent = String(this.allOffers.length);
        this.renderOffersList();
      }
    } catch (err) {
      console.error('Load offers error:', err);
    }
  },

  async toggleOffersEnabled(checked) {
    const val = checked ? '1' : '0';
    await this.quickSaveSettings(
      { offers_enabled: val },
      checked ? 'تم تفعيل وإظهار كارد العروض للعملاء ✓' : 'تم إخفاء كارد العروض عن العملاء ✓'
    );
  },

  renderOffersList() {
    const grid = document.getElementById('adminOffersGrid');
    if (!grid) return;

    if (!this.allOffers.length) {
      grid.innerHTML = `
        <div class="col-span-full p-10 text-center rounded-2xl bg-surface-container-lowest hairline space-y-3">
          <span class="material-symbols-outlined text-4xl text-primary">local_offer</span>
          <div class="font-extrabold text-sm text-on-surface">لا توجد عروض مضافة حالياً</div>
          <p class="text-xs text-on-surface-variant">اضغط على "إضافة عرض جديد" لإضافة عروضك بصورها وأسعارها قبل وبعد الخصم.</p>
          <button type="button" onclick="AdminController.openOfferModal()" class="px-5 py-2.5 rounded-xl bg-primary-container text-on-primary-container font-extrabold text-xs">+ إضافة عرض الآن</button>
        </div>
      `;
      return;
    }

    grid.innerHTML = this.allOffers.map((o) => {
      const active = Number(o.is_active) === 1;
      return `
        <div class="p-4 rounded-2xl bg-surface-container-lowest hairline flex flex-col justify-between gap-3 ${active ? '' : 'opacity-65'}">
          <div class="flex items-start gap-3">
            <div class="w-20 h-20 rounded-2xl bg-surface-container overflow-hidden shrink-0 hairline flex items-center justify-center">
              ${o.image_url
                ? `<img src="${this.esc(o.image_url)}" alt="" class="w-full h-full object-cover"/>`
                : `<span class="material-symbols-outlined text-3xl text-primary">local_fire_department</span>`}
            </div>
            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex items-center justify-between gap-2">
                <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${active ? 'bg-secondary/15 text-secondary' : 'bg-surface-container-high text-on-surface-variant'}">${active ? 'مفعل' : 'مخفي'}</span>
                ${o.discount_ar ? `<span class="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500 text-[10px] font-black">${this.esc(o.discount_ar)}</span>` : ''}
              </div>
              <h4 class="font-black text-sm text-on-surface line-clamp-1">${this.esc(o.title_ar)}</h4>
              ${o.desc_ar ? `<p class="text-[11px] text-on-surface-variant line-clamp-2">${this.esc(o.desc_ar)}</p>` : ''}
            </div>
          </div>

          <div class="flex items-center justify-between pt-2 border-t border-outline-variant/25">
            <div class="flex items-baseline gap-2">
              <span class="text-base font-black text-primary tabular-nums">${this.fmt(o.price)}</span>
              ${Number(o.old_price) > Number(o.price) ? `<span class="text-xs text-on-surface-variant line-through tabular-nums opacity-70">${this.fmt(o.old_price)}</span>` : ''}
            </div>
            <div class="flex items-center gap-1.5">
              <button type="button" onclick="AdminController.toggleOfferActive(${o.id})" class="px-2.5 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-[11px] font-bold hairline">
                ${active ? 'إخفاء' : 'تفعيل'}
              </button>
              <button type="button" onclick="AdminController.openOfferModal(${o.id})" class="p-1.5 rounded-lg bg-surface-container hover:bg-primary-container hover:text-on-primary-container text-on-surface hairline" title="تعديل">
                <span class="material-symbols-outlined text-[16px]">edit</span>
              </button>
              <button type="button" onclick="AdminController.deleteOffer(${o.id})" class="p-1.5 rounded-lg bg-error-container/30 text-error hover:bg-error hover:text-white" title="حذف">
                <span class="material-symbols-outlined text-[16px]">delete</span>
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');
  },

  openOfferModal(offerId = null) {
    const modal = document.getElementById('offerEditorModal');
    if (!modal) return;
    const offer = offerId ? this.allOffers.find((o) => o.id === offerId) : null;

    const prodSel = document.getElementById('offerEditProductId');
    if (prodSel) {
      prodSel.innerHTML = `<option value="">عرض مستقل (بدون ربط بصنف)</option>` +
        (this.allProducts || []).map((p) => `<option value="${p.id}">${this.esc(p.name_ar || p.name)} — ${this.fmt(p.price)}</option>`).join('');
      prodSel.value = offer?.product_id ? String(offer.product_id) : '';
    }

    const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = v ?? ''; };
    setV('offerEditId', offer ? offer.id : '');
    setV('offerEditTitleAr', offer?.title_ar || '');
    setV('offerEditTitleEn', offer?.title_en || '');
    setV('offerEditBadgeAr', offer?.badge_ar || 'عرض اليوم 🔥');
    setV('offerEditDiscountAr', offer?.discount_ar || '');
    setV('offerEditDescAr', offer?.desc_ar || '');
    setV('offerEditDescEn', offer?.desc_en || '');
    setV('offerEditTagsAr', offer?.tags_ar || 'عرض لفترة محدودة,مكونات طازجة');
    setV('offerEditOldPrice', offer ? Number(offer.old_price || 0) : '');
    setV('offerEditPrice', offer ? Number(offer.price || 0) : '');
    setV('offerEditImgUrl', offer?.image_url || '');

    const prev = document.getElementById('offerEditImgPreview');
    if (prev) prev.src = offer?.image_url || '/images/default_logo.svg';

    const actChk = document.getElementById('offerEditActive');
    if (actChk) actChk.checked = offer ? Number(offer.is_active) === 1 : true;

    const titleEl = document.getElementById('offerEditModalTitle');
    if (titleEl) titleEl.textContent = offer ? 'تعديل العرض' : 'إضافة عرض جديد';

    modal.classList.remove('hidden');
  },

  closeOfferModal() {
    document.getElementById('offerEditorModal')?.classList.add('hidden');
  },

  async uploadOfferImage(file) {
    if (!file) return;
    const fd = new FormData();
    fd.append('image', file);
    const res = await fetch('/api/upload-image', { method: 'POST', body: fd });
    const data = await res.json();
    if (data.success && data.image_url) {
      document.getElementById('offerEditImgUrl').value = data.image_url;
      document.getElementById('offerEditImgPreview').src = data.image_url;
      window.SaliSApp?.toast('تم رفع صورة العرض ✓', 'success', true);
    } else {
      window.SaliSApp?.toast(data.error || 'تعذر رفع الصورة', 'error', true);
    }
  },

  async saveOfferModal() {
    const id = document.getElementById('offerEditId')?.value;
    const title_ar = (document.getElementById('offerEditTitleAr')?.value || '').trim();
    const title_en = (document.getElementById('offerEditTitleEn')?.value || '').trim();
    const price = parseFloat(document.getElementById('offerEditPrice')?.value || '0');
    const old_price = parseFloat(document.getElementById('offerEditOldPrice')?.value || '0') || 0;

    if (!title_ar && !title_en) {
      window.SaliSApp?.toast('يرجى كتابة اسم العرض', 'warn', true);
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      window.SaliSApp?.toast('يرجى كتابة سعر صحيح للعرض بعد الخصم', 'warn', true);
      return;
    }

    const payload = {
      id: id ? parseInt(id, 10) : undefined,
      product_id: document.getElementById('offerEditProductId')?.value || null,
      title_ar: title_ar || title_en,
      title_en: title_en || title_ar,
      badge_ar: document.getElementById('offerEditBadgeAr')?.value || 'عرض خاص 🔥',
      discount_ar: document.getElementById('offerEditDiscountAr')?.value || '',
      desc_ar: document.getElementById('offerEditDescAr')?.value || '',
      desc_en: document.getElementById('offerEditDescEn')?.value || '',
      tags_ar: document.getElementById('offerEditTagsAr')?.value || '',
      old_price,
      price,
      image_url: (document.getElementById('offerEditImgUrl')?.value || '').trim(),
      is_active: document.getElementById('offerEditActive')?.checked ? 1 : 0
    };

    const res = await fetch('/api/offers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.success) {
      this.closeOfferModal();
      window.SaliSApp?.toast('تم حفظ العرض بنجاح ✓', 'success', true);
      await this.loadOffers();
      await window.SaliSApp?.loadOffers?.();
    } else {
      window.SaliSApp?.toast(data.error || 'تعذر حفظ العرض', 'error', true);
    }
  },

  async toggleOfferActive(id) {
    const res = await fetch(`/api/offers/${id}/toggle`, { method: 'PATCH' });
    const data = await res.json();
    if (data.success) {
      await this.loadOffers();
      await window.SaliSApp?.loadOffers?.();
      window.SaliSApp?.toast('تم تحديث حالة العرض ✓', 'success', true);
    }
  },

  async deleteOffer(id) {
    if (!confirm('هل تريد حذف هذا العرض؟')) return;
    const res = await fetch(`/api/offers/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      await this.loadOffers();
      await window.SaliSApp?.loadOffers?.();
      window.SaliSApp?.toast('تم حذف العرض ✓', 'info', true);
    }
  },

  // ================= 3. MEMORIES & GUEST REVIEWS ================= //
  async setMemoriesPlacement(placement) {
    const valid = ['after_menu', 'sidebar', 'hidden'].includes(placement) ? placement : 'after_menu';
    document.querySelectorAll('.mem-place-btn').forEach((c) => {
      const act = c.dataset.memplace === valid;
      c.classList.toggle('ring-2', act);
      c.classList.toggle('ring-primary-container', act);
      c.classList.toggle('bg-surface-container', act);
    });
    await this.quickSaveSettings({ memories_placement: valid }, 'تم تحديث مكان ظهور قسم الذكريات وآراء الناس ✓');
  },

  async loadAdminMemories() {
    try {
      const res = await fetch('/api/admin/guest-moments', { cache: 'no-store' });
      const data = await res.json();
      if (data.success) {
        this.adminMemories = data.moments || [];
        const badge = document.getElementById('adminMemoriesCountBadge');
        if (badge) badge.textContent = String(this.adminMemories.length);
        this.renderAdminMemories();
      }
    } catch (err) {
      console.error('Admin memories load error:', err);
    }
  },

  renderAdminMemories() {
    const box = document.getElementById('adminMemoriesGrid');
    if (!box) return;
    if (!this.adminMemories.length) {
      box.innerHTML = `<div class="col-span-full p-8 text-center text-xs text-on-surface-variant bg-surface-container-lowest rounded-2xl hairline">لا توجد مشاركات أو تقييمات من العملاء بعد.</div>`;
      return;
    }
    box.innerHTML = this.adminMemories.map((m) => {
      const stars = '★'.repeat(Math.min(5, Math.max(1, Number(m.rating || 5))));
      return `
        <div class="p-4 rounded-2xl bg-surface-container-lowest hairline flex flex-col justify-between gap-3">
          <div class="flex items-start gap-3">
            ${m.image_url ? `<img src="${this.esc(m.image_url)}" alt="" class="w-16 h-16 rounded-xl object-cover shrink-0 hairline"/>` : `
              <div class="w-12 h-12 rounded-xl bg-primary-container/15 text-primary flex items-center justify-center shrink-0">
                <span class="material-symbols-outlined">rate_review</span>
              </div>
            `}
            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex items-center justify-between gap-2">
                <span class="font-extrabold text-xs text-on-surface truncate">${this.esc(m.guest_name)}</span>
                <span class="text-amber-400 text-xs shrink-0">${stars}</span>
              </div>
              ${m.table_number ? `<div class="text-[10px] text-primary font-bold">${this.esc(m.table_number)}</div>` : ''}
              ${m.caption ? `<p class="text-xs text-on-surface-variant leading-relaxed">${this.esc(m.caption)}</p>` : ''}
            </div>
          </div>
          <div class="flex items-center justify-between pt-2 border-t border-outline-variant/20 text-[11px]">
            <span class="text-on-surface-variant">❤️ ${m.likes_count || 0} إعجاب</span>
            <button type="button" onclick="AdminController.deleteMemory(${m.id})" class="px-3 py-1 rounded-lg bg-error-container/35 text-error font-bold hover:bg-error hover:text-white transition-colors">حذف المشاركة</button>
          </div>
        </div>
      `;
    }).join('');
  },

  async deleteMemory(id) {
    if (!confirm('حذف هذه المشاركة/التقييم؟')) return;
    const res = await fetch(`/api/guest-moments/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      await this.loadAdminMemories();
      await window.SaliSApp?.loadGuestMoments?.();
      window.SaliSApp?.toast('تم حذف المشاركة ✓', 'info', true);
    }
  },

  // ================= 4. SETTINGS & BRANDING ================= //
  populateSettingsForm(s, ashrafcasio) {
    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val ?? ''; };
    const setChk = (id, cond) => { const el = document.getElementById(id); if (el) el.checked = Boolean(cond); };

    setVal('setRestNameEn', s.restaurant_name);
    setVal('setRestNameAr', s.restaurant_name_ar);
    setVal('setTaglineEn', s.tagline);
    setVal('setTaglineAr', s.tagline_ar);
    setVal('setCurrencyEn', s.currency || '$');
    setVal('setCurrencyAr', s.currency_ar || 'ج.م');
    setVal('setTaxRate', (parseFloat(s.tax_rate || '0.05') * 100).toFixed(1));
    setVal('setServiceRate', (parseFloat(s.service_rate || '0.10') * 100).toFixed(1));
    setVal('setPrimaryColor', s.primary_color || '#FF7A00');
    setVal('setSecondaryColor', s.secondary_color || '#4EDEA3');
    setVal('setQuizCode', s.quiz_code || 'WINNER10');
    setVal('setQuizDiscount', s.quiz_discount_percent || '10');
    setVal('setQuizMinScore', s.quiz_min_score || '4');
    setVal('setGeminiKey', s.gemini_api_key || '');

    this.syncAppearanceForm(s);

    setVal('setQrWelcomeAr', s.qr_welcome_ar);
    setVal('setQrWelcomeEn', s.qr_welcome_en);

    setChk('offersMasterToggle', s.offers_enabled !== '0');
    setChk('setDineInEnabled', s.dine_in_enabled !== '0');
    setChk('setTakeawayEnabled', s.takeaway_enabled !== '0');
    setChk('setDeliveryEnabled', s.delivery_enabled !== '0');
    setChk('setShowTax', s.show_tax !== '0');
    setChk('setShowTaxQuick', s.show_tax !== '0');
    setChk('setShowService', s.show_service !== '0');
    setChk('setShowCartCheckoutBtn', s.show_cart_checkout_btn !== '0');
    setChk('setShowCartWaiterBtn', s.show_cart_waiter_btn !== '0');
    setChk('setShowCartArcadeBtn', s.show_cart_arcade_btn !== '0');

    setChk('setAllowOrderEdit', s.allow_customer_order_edit !== '0');
    setChk('setShowFloatingToasts', s.show_floating_toasts === '1');
    setChk('setWaiterSoundEnabled', s.waiter_sound_enabled !== '0');
    setVal('setWaiterBellTone', s.waiter_bell_tone || 'classic_bell');
    const bellVol = parseInt(s.waiter_bell_volume ?? '80', 10) || 80;
    setVal('setWaiterBellVolume', bellVol);
    const volLbl = document.getElementById('waiterVolValLabel');
    if (volLbl) volLbl.textContent = `${bellVol}%`;
    setVal('setOrderSuccessTitleAr', s.order_success_title_ar || 'شكراً لاختيارك مطعمنا! 💛');
    setVal('setOrderSuccessMsgAr', s.order_success_msg_ar || '');
    setVal('setOrderSuccessTitleEn', s.order_success_title_en || 'Thank you for dining with us! 💛');
    setVal('setOrderSuccessMsgEn', s.order_success_msg_en || '');

    setVal('setInstapayAddress', s.instapay_address || 'salis@instapay');
    setVal('setInstapayPhone', s.instapay_phone || '');
    setVal('setWalletPhone', s.wallet_phone || '');
    setChk('setSoundEffectsEnabled', s.sound_effects_enabled !== '0');
    setVal('setMenuViewLayout', s.menu_view_layout === 'list' ? 'list' : 'grid');

    setChk('setOrderWaEnabled', s.order_whatsapp_enabled === '1');
    setVal('setOrderWaNumber', s.order_whatsapp_number || '');
    setChk('setOrderEmailEnabled', s.order_email_enabled === '1');
    setVal('setOrderEmailTo', s.order_email_to || '');
    setVal('setSmtpHost', s.smtp_host || '');
    setVal('setSmtpPort', s.smtp_port || '587');
    setVal('setSmtpUser', s.smtp_user || '');
    setVal('setSmtpPass', s.smtp_pass || '');

    setVal('setPrinterIp', s.printer_ip);
    setVal('setPrinterPort', s.printer_port || '9100');
    setChk('setPrinterEnabled', s.printer_enabled === '1');

    setVal('setPosIp', s.ashrafcasio_ip || '127.0.0.1');
    setVal('setPosPort', s.ashrafcasio_port || '8888');
    setChk('setPosEnabled', s.ashrafcasio_sync_enabled === '1');

    const statusBadge = document.getElementById('posBridgeStatusBadge');
    const sidePosText = document.getElementById('adminSidePosStatus');
    const isConn = ashrafcasio && ashrafcasio.connected;
    if (statusBadge) {
      statusBadge.className = `px-3 py-1 rounded-full text-xs font-bold ${isConn ? 'bg-secondary/15 text-secondary' : 'bg-primary-container/15 text-primary'}`;
      statusBadge.textContent = isConn ? `Connected (${ashrafcasio.target})` : `Auto-Reconnecting (${ashrafcasio?.target || '127.0.0.1:8888'})`;
    }
    if (sidePosText) {
      sidePosText.textContent = isConn ? 'Sync OK' : 'Standby';
      sidePosText.className = isConn ? 'text-secondary font-bold' : 'text-primary font-bold';
    }
  },

  // ================= TABLES & DUAL QR STUDIO ================= //
  async loadTablesQrStudio() {
    try {
      const origin = encodeURIComponent(window.location.origin);
      const res = await fetch(`/api/tables/qrs?origin=${origin}`, { cache: 'no-store' });
      const data = await res.json();
      if (data.success) {
        this.qrTables = data.tables || [];
        this.takeawayQr = data.takeawayQr || null;
        const countInp = document.getElementById('qrStudioTableCount');
        if (countInp && this.qrTables.length) countInp.value = this.qrTables.length;
        this.renderTakeawayQrCard();
        this.renderQrZonesSidebar();
        this.renderQrCardsGrid();
      }
    } catch (err) {
      console.error('QR Studio error:', err);
    }
  },

  renderTakeawayQrCard() {
    const box = document.getElementById('qrTakeawayCard') || document.getElementById('qrTakeawayCardBox');
    if (!box || !this.takeawayQr) return;
    const t = this.takeawayQr;
    box.innerHTML = `
      <div class="flex flex-col sm:flex-row items-center justify-between gap-4">
        <div class="flex items-center gap-4">
          <div class="bg-white p-2.5 rounded-2xl w-28 h-28 flex items-center justify-center shadow-inner shrink-0">
            <div class="w-full h-full [&>svg]:w-full [&>svg]:h-full">${t.svg}</div>
          </div>
          <div class="space-y-1">
            <span class="px-2.5 py-0.5 rounded-full bg-secondary/15 text-secondary text-[11px] font-extrabold">QR خاص بطلبات التيك أواي</span>
            <h3 class="font-black text-base text-on-surface">كود طلبات التيك أواي (Takeaway)</h3>
            <p class="text-xs text-on-surface-variant leading-relaxed max-w-md">
              عند مسح هذا الكود، يدخل العميل مباشرة على المنيو بوضع التيك أواي، وعند تأكيد الطلب يسجل اسمه ورقم تليفونه وطريقة الدفع فقط بدون أي تشتت.
            </p>
            <div class="text-[11px] font-mono text-primary truncate">${this.esc(t.url)}</div>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <button type="button" onclick="AdminController.downloadTakeawaySvg()" class="px-4 py-2 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-on-surface text-xs font-bold flex items-center gap-1.5 hairline">
            <span class="material-symbols-outlined text-[16px]">download</span>
            <span>تحميل SVG</span>
          </button>
          <button type="button" onclick="SaliSApp.previewTakeawayInSpa()" class="px-4 py-2 rounded-xl bg-secondary text-on-secondary text-xs font-extrabold flex items-center gap-1.5 shadow">
            <span class="material-symbols-outlined text-[16px]">visibility</span>
            <span>تجربة شاشة التيك أواي</span>
          </button>
        </div>
      </div>
    `;
  },

  downloadTakeawaySvg() {
    if (!this.takeawayQr?.svg) return;
    const blob = new Blob([this.takeawayQr.svg], { type: 'image/svg+xml;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'takeaway_order_qr.svg';
    a.click();
    URL.revokeObjectURL(a.href);
  },

  setQrPreset(preset) {
    this.qrPreset = preset;
    document.querySelectorAll('.qr-preset-btn').forEach((b) => {
      const active = b.dataset.preset === preset;
      b.classList.toggle('ring-2', active);
      b.classList.toggle('ring-primary-container', active);
    });
    this.renderQrCardsGrid();
  },

  setQrZoneFilter(zone) {
    this.qrZoneFilter = zone;
    this.renderQrZonesSidebar();
    this.renderQrCardsGrid();
  },

  renderQrZonesSidebar() {
    const container = document.getElementById('qrFloorZonesList');
    if (!container) return;
    const zones = new Map();
    this.qrTables.forEach((t) => {
      const name = t.hall_name || 'Main Dining Hall';
      zones.set(name, (zones.get(name) || 0) + 1);
    });

    let html = `
      <button type="button" onclick="AdminController.setQrZoneFilter('all')" class="flex items-center justify-between w-full p-3 rounded-xl text-xs font-bold transition-colors ${this.qrZoneFilter === 'all' ? 'bg-primary-container/15 text-primary ring-1 ring-primary-container/40' : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant'}">
        <span>كل الصالات / All Zones</span>
        <span class="px-2 py-0.5 rounded-full bg-surface-container-highest text-on-surface tabular-nums">${this.qrTables.length}</span>
      </button>
    `;
    for (const [zone, count] of zones.entries()) {
      const active = this.qrZoneFilter === zone;
      html += `
        <button type="button" onclick="AdminController.setQrZoneFilter('${zone.replace(/'/g, "\\'")}')" class="flex items-center justify-between w-full p-3 rounded-xl text-xs font-bold transition-colors ${active ? 'bg-primary-container/15 text-primary ring-1 ring-primary-container/40' : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant'}">
          <span>${this.esc(zone)}</span>
          <span class="px-2 py-0.5 rounded-full bg-surface-container-highest text-on-surface tabular-nums">${count}</span>
        </button>
      `;
    }
    container.innerHTML = html;
  },

  renderQrCardsGrid() {
    const grid = document.getElementById('qrStudioCardsGrid');
    if (!grid) return;

    const list = this.qrZoneFilter === 'all'
      ? this.qrTables
      : this.qrTables.filter((t) => (t.hall_name || 'Main Dining Hall') === this.qrZoneFilter);

    if (list.length === 0) {
      grid.innerHTML = `<div class="col-span-full p-8 text-center text-on-surface-variant text-sm">لا توجد طاولات مسجلة. حدد العدد واضغط تحديث.</div>`;
      return;
    }

    const welcomeAr = document.getElementById('setQrWelcomeAr')?.value || window.ThemeEngine?.settings?.qr_welcome_ar || 'امسح الكود للطلب فوراً';
    const restName = window.ThemeEngine?.settings?.restaurant_name || 'SaliS Dine';

    const presetStyles = {
      obsidian: {
        card: 'bg-surface-container-lowest text-on-surface hairline',
        pill: 'bg-primary-container/15 text-primary',
        sub: 'text-on-surface-variant'
      },
      alabaster: {
        card: 'bg-white text-slate-900 border border-slate-200',
        pill: 'bg-orange-100 text-orange-700',
        sub: 'text-slate-500'
      },
      amber: {
        card: 'bg-[#1F150B] text-amber-50 border border-amber-500/40',
        pill: 'bg-amber-500 text-slate-950',
        sub: 'text-amber-200/80'
      }
    }[this.qrPreset];

    const frag = document.createDocumentFragment();
    list.forEach((t) => {
      const card = document.createElement('div');
      card.className = `${presetStyles.card} rounded-2xl p-4 flex flex-col justify-between gap-3 shadow-md`;
      card.innerHTML = `
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="flex items-center gap-1.5">
              <span class="text-lg font-black tabular-nums">#${t.table_number}</span>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${presetStyles.pill}">${t.seats || 4} مقاعد</span>
            </div>
            <div class="text-[10px] uppercase tracking-wider font-bold ${presetStyles.sub} mt-0.5">${this.esc(t.hall_name_ar || t.hall_name)}</div>
          </div>
          <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${t.status === 'occupied' ? 'bg-primary-container/20 text-primary' : 'bg-secondary/15 text-secondary'}">
            ${t.status === 'occupied' ? 'مشغولة' : 'متاحة'}
          </span>
        </div>

        <div class="bg-white p-2.5 rounded-xl mx-auto w-36 h-36 flex items-center justify-center shadow-inner">
          <div class="w-full h-full [&>svg]:w-full [&>svg]:h-full">${t.svg}</div>
        </div>

        <div class="text-center space-y-0.5">
          <div class="text-[11px] font-bold truncate">${this.esc(restName)}</div>
          <div class="text-[10px] ${presetStyles.sub} line-clamp-1">${this.esc(welcomeAr)}</div>
          <div class="text-[9px] font-mono opacity-60 truncate">${this.esc(t.url)}</div>
        </div>

        <div class="flex items-center gap-1.5 pt-1">
          <button type="button" onclick="AdminController.downloadTableSvg('${t.table_number}')" class="flex-1 py-1.5 px-2 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface text-[11px] font-bold flex items-center justify-center gap-1">
            <span class="material-symbols-outlined text-[14px]">download</span> SVG
          </button>
          <button type="button" onclick="SaliSApp.previewTableInSpa('${t.table_number}')" class="flex-1 py-1.5 px-2 rounded-lg bg-primary-container text-on-primary-container text-[11px] font-bold flex items-center justify-center gap-1">
            <span class="material-symbols-outlined text-[14px]">visibility</span> فتح
          </button>
        </div>
      `;
      frag.appendChild(card);
    });

    grid.innerHTML = '';
    grid.appendChild(frag);
  },

  async applyBatchTables() {
    const count = parseInt(document.getElementById('qrStudioTableCount')?.value || '20', 10);
    const hallName = document.getElementById('qrStudioHallName')?.value || 'Main Dining Hall';
    const welcomeAr = document.getElementById('setQrWelcomeAr')?.value || '';
    const welcomeEn = document.getElementById('setQrWelcomeEn')?.value || '';

    try {
      await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qr_welcome_ar: welcomeAr, qr_welcome_en: welcomeEn })
      });
      const res = await fetch('/api/admin/batch-tables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ count, hallName, hallNameAr: hallName })
      });
      const data = await res.json();
      if (data.success) {
        window.SaliSApp?.toast(`تم تحديث ${data.tables.length} طاولة وتوليد أكواد QR بنجاح ✓`, 'success', true);
        await this.loadTablesQrStudio();
        await this.loadAdminData(false);
      } else {
        window.SaliSApp?.toast(data.error || 'خطأ في تحديث الطاولات', 'error', true);
      }
    } catch (err) {
      window.SaliSApp?.toast(err.message, 'error', true);
    }
  },

  downloadTableSvg(tableNumber) {
    const tbl = this.qrTables.find((t) => String(t.table_number) === String(tableNumber));
    if (!tbl) return;
    const blob = new Blob([tbl.svg], { type: 'image/svg+xml;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `table_${tbl.table_number}_qr.svg`;
    a.click();
    URL.revokeObjectURL(a.href);
  },

  exportPrintPdf() {
    const printArea = document.getElementById('printableQrArea');
    if (!printArea || !this.qrTables.length) return;

    const restName = window.ThemeEngine?.settings?.restaurant_name || 'SaliS Dine';
    const welcomeAr = document.getElementById('setQrWelcomeAr')?.value || 'امسح الكود لتصفح المنيو والطلب مباشرة';
    const welcomeEn = document.getElementById('setQrWelcomeEn')?.value || 'Scan to explore menu & order instantly';

    const list = this.qrZoneFilter === 'all'
      ? this.qrTables
      : this.qrTables.filter((t) => (t.hall_name || 'Main Dining Hall') === this.qrZoneFilter);

    const takeawayCardHtml = this.takeawayQr ? `
      <div style="border:2px solid #059669;border-radius:20px;padding:24px;text-align:center;page-break-inside:avoid;background:#ffffff;color:#0f172a;font-family:Cairo,sans-serif;">
        <div style="font-size:20px;font-weight:900;margin-bottom:6px;">${this.esc(restName)}</div>
        <div style="display:inline-block;background:#059669;color:#ffffff;padding:4px 18px;border-radius:999px;font-size:16px;font-weight:900;margin-bottom:14px;">
          طلب تيك أواي • Takeaway
        </div>
        <div style="width:190px;height:190px;margin:0 auto 12px;">${this.takeawayQr.svg}</div>
        <p style="font-size:13px;font-weight:700;margin:0 0 4px;">امسح الكود لطلب التيك أواي فوراً</p>
        <p style="font-size:11px;color:#64748b;margin:0 0 6px;">Scan for express Takeaway order</p>
        <div style="font-size:10px;color:#94a3b8;font-family:monospace;">${this.esc(this.takeawayQr.url)}</div>
      </div>
    ` : '';

    printArea.innerHTML = takeawayCardHtml + list.map((t) => `
      <div style="border:2px solid #FF7A00;border-radius:20px;padding:24px;text-align:center;page-break-inside:avoid;background:#ffffff;color:#0f172a;font-family:Cairo,sans-serif;">
        <div style="font-size:20px;font-weight:900;margin-bottom:6px;">${this.esc(restName)}</div>
        <div style="display:inline-block;background:#FF7A00;color:#ffffff;padding:4px 18px;border-radius:999px;font-size:16px;font-weight:900;margin-bottom:14px;">
          طاولة #${t.table_number} • ${this.esc(t.hall_name_ar || t.hall_name)}
        </div>
        <div style="width:190px;height:190px;margin:0 auto 12px;">${t.svg}</div>
        <p style="font-size:13px;font-weight:700;margin:0 0 4px;">${this.esc(welcomeAr)}</p>
        <p style="font-size:11px;color:#64748b;margin:0 0 6px;">${this.esc(welcomeEn)}</p>
        <div style="font-size:10px;color:#94a3b8;font-family:monospace;">${this.esc(t.url)}</div>
      </div>
    `).join('');

    window.print();
  },

  // ================= 5. APPEARANCE, SOLID/GLASS, ORDER TYPES & CONTROLS ================= //
  syncAppearanceForm(s) {
    const mode = s.ui_style_mode === 'solid' ? 'solid' : 'glass';
    const showCart = s.show_cart !== '0';
    const fitMode = (s.bg_fit_mode || 'cover') === 'fit' ? 'fit' : 'cover';
    const parsedAlpha = parseFloat(s.glass_opacity);
    const alpha = Number.isFinite(parsedAlpha) ? Math.min(0.80, Math.max(0.00, parsedAlpha)) : 0.22;
    const clearPct = Math.min(100, Math.max(20, Math.round((1 - alpha) * 100)));
    const parsedBlur = parseInt(s.glass_blur, 10);
    const blur = Number.isFinite(parsedBlur) ? parsedBlur : 10;
    const parsedDim = parseFloat(s.bg_dim);
    const dim = Math.round((Number.isFinite(parsedDim) ? parsedDim : 0.20) * 100);
    const bgUrl = (s.bg_image_url ?? '').trim();

    const fontFam = s.font_family || 'Cairo';
    const fontScale = parseInt(s.font_scale ?? '100', 10) || 100;
    const rawContrast = s.font_contrast !== undefined && s.font_contrast !== '' ? s.font_contrast : (s.font_glow ?? '65');
    const fontContrast = parseInt(rawContrast, 10);
    const safeContrast = Number.isFinite(fontContrast) ? fontContrast : 65;
    const fontColorLight = s.font_color_light || '#000000';
    const fontColorDark = s.font_color_dark || '#FFFFFF';
    const memPlace = s.memories_placement || 'after_menu';

    document.querySelectorAll('.ui-style-card').forEach((c) => {
      const act = c.dataset.style === mode;
      c.classList.toggle('ring-2', act);
      c.classList.toggle('ring-primary-container', act);
      c.classList.toggle('bg-surface-container', act);
    });

    const isDarkTheme = (window.ThemeEngine?.theme || 'dark') === 'dark';
    document.querySelectorAll('.admin-theme-card').forEach((c) => {
      const act = (c.dataset.themeMode === 'dark') === isDarkTheme;
      c.classList.toggle('ring-2', act);
      c.classList.toggle('ring-primary-container', act);
      c.classList.toggle('bg-surface-container', act);
    });

    document.querySelectorAll('.mem-place-btn').forEach((c) => {
      const act = c.dataset.memplace === memPlace;
      c.classList.toggle('ring-2', act);
      c.classList.toggle('ring-primary-container', act);
      c.classList.toggle('bg-surface-container', act);
    });

    document.querySelectorAll('.cart-mode-card').forEach((c) => {
      const act = (c.dataset.cart === '1') === showCart;
      c.classList.toggle('ring-2', act);
      c.classList.toggle('ring-primary-container', act);
      c.classList.toggle('bg-surface-container', act);
    });

    document.querySelectorAll('.bg-fit-btn').forEach((b) => {
      const act = b.dataset.fit === fitMode;
      b.classList.toggle('ring-2', act);
      b.classList.toggle('ring-primary-container', act);
      b.classList.toggle('bg-surface-container', act);
    });

    document.querySelectorAll('.bg-preset-btn').forEach((b) => {
      const act = b.dataset.bg === bgUrl;
      b.classList.toggle('ring-2', act);
      b.classList.toggle('ring-primary-container', act);
    });

    document.querySelectorAll('.font-opt-btn').forEach((b) => {
      const act = b.dataset.font === fontFam;
      b.classList.toggle('ring-2', act);
      b.classList.toggle('ring-primary-container', act);
    });

    document.querySelectorAll('.font-clr-light-btn').forEach((b) => {
      const act = b.dataset.fclrLight?.toLowerCase() === fontColorLight.toLowerCase();
      b.classList.toggle('ring-2', act);
      b.classList.toggle('ring-primary-container', act);
    });
    document.querySelectorAll('.font-clr-dark-btn').forEach((b) => {
      const act = b.dataset.fclrDark?.toLowerCase() === fontColorDark.toLowerCase();
      b.classList.toggle('ring-2', act);
      b.classList.toggle('ring-primary-container', act);
    });

    const logoPrev = document.getElementById('settingsLogoPreview');
    if (logoPrev && s.logo_url) logoPrev.src = s.logo_url;
    const menuImgPrev = document.getElementById('settingsMenuImgPreview');
    if (menuImgPrev && s.menu_theme_image_url) menuImgPrev.src = s.menu_theme_image_url;

    const setEl = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };

    const parsedCartAlpha = parseFloat(s.cart_opacity);
    const cartPct = Math.min(95, Math.max(10, Math.round((Number.isFinite(parsedCartAlpha) ? parsedCartAlpha : 0.55) * 100)));

    setEl('setBgCustomUrl', bgUrl);
    setEl('setGlassOpacitySlider', clearPct);
    setEl('setCartOpacitySlider', cartPct);
    setEl('setGlassBlurSlider', blur);
    setEl('setBgDimSlider', dim);
    setEl('setFontScaleSlider', fontScale);
    setEl('setFontContrastSlider', safeContrast);
    setEl('setFontColorLightHex', fontColorLight);
    setEl('setFontColorLightPicker', fontColorLight);
    setEl('setFontColorDarkHex', fontColorDark);
    setEl('setFontColorDarkPicker', fontColorDark);

    setTxt('glassOpacityValLabel', `${clearPct}% شفاف`);
    setTxt('cartOpacityValLabel', `${cartPct}% غمقان`);
    setTxt('glassBlurValLabel', blur === 0 ? 'صافي (0px)' : `${blur}px`);
    setTxt('bgDimValLabel', `${dim}%`);
    setTxt('fontScaleValLabel', `${fontScale}%`);
    setTxt('fontContrastValLabel', `${safeContrast}%`);

    const solidGradChk = document.getElementById('setSolidGradEnabled');
    if (solidGradChk) solidGradChk.checked = s.solid_bg_gradient_enabled !== '0';
    const gStart = s.bg_grad_start || s.primary_color || '#FF7A00';
    const gEnd = s.bg_grad_end || s.secondary_color || '#4EDEA3';
    const gAngle = parseInt(s.bg_grad_angle ?? '135', 10) || 135;
    const gInt = parseInt(s.bg_grad_intensity ?? '16', 10);
    const cTint = parseInt(s.card_tint_strength ?? '14', 10);
    setEl('setGradStartColor', gStart);
    setEl('setGradEndColor', gEnd);
    setEl('setGradAngleSlider', gAngle);
    setEl('setGradIntensitySlider', Number.isFinite(gInt) ? gInt : 16);
    setEl('setCardTintSlider', Number.isFinite(cTint) ? cTint : 14);
    setTxt('gradAngleValLabel', `${gAngle}°`);
    setTxt('gradIntensityValLabel', `${Number.isFinite(gInt) ? gInt : 16}%`);
    setTxt('cardTintValLabel', `${Number.isFinite(cTint) ? cTint : 14}%`);

    const glassControls = document.getElementById('crystalGlassControlsBox');
    const solidNotice = document.getElementById('solidModeCleanNotice');
    const solidGradBox = document.getElementById('solidGradientControlsBox');
    if (glassControls) glassControls.classList.toggle('hidden', mode !== 'glass');
    if (solidNotice) solidNotice.classList.toggle('hidden', mode === 'glass');
    if (solidGradBox) solidGradBox.classList.toggle('hidden', mode === 'glass');

    // Sync Multi-Venue Hero & 3D Studio
    const heroPreset = s.hero_preset || 'dahab';
    const threeTheme = s.hero_three_theme || 'lounge';
    document.querySelectorAll('.hero-preset-btn').forEach((b) => {
      const act = b.dataset.heroPreset === heroPreset;
      b.classList.toggle('ring-2', act);
      b.classList.toggle('ring-primary-container', act);
      b.classList.toggle('bg-surface-container', act);
    });
    document.querySelectorAll('.three-theme-btn').forEach((b) => {
      const act = b.dataset.threeTheme === threeTheme;
      b.classList.toggle('ring-2', act);
      b.classList.toggle('ring-secondary', act);
    });
    const customHeroBox = document.getElementById('heroCustomPhotosBox');
    if (customHeroBox) customHeroBox.classList.toggle('hidden', heroPreset !== 'custom_photos');
    const threeThemeBox = document.getElementById('heroThreeThemeBox');
    if (threeThemeBox) threeThemeBox.classList.toggle('hidden', heroPreset !== 'three_live');

    const defImgs = ['/images/dahab_desk_1.jpg', '/images/dahab_desk_2.jpg', '/images/dahab_desk_3_yum.jpg'];
    [1, 2, 3].forEach((slot, i) => {
      const url = (s[`hero_img_${slot}`] || '').trim();
      setEl(`setHeroImg${slot}`, url);
      const prev = document.getElementById(`heroImgPrev${slot}`);
      if (prev) prev.src = url || defImgs[i];
      setEl(`setHeroTitle${slot}Ar`, s[`hero_story${slot}_title_ar`] || '');
      setEl(`setHeroTitle${slot}En`, s[`hero_story${slot}_title_en`] || '');
    });
    setEl('setHeroTaglineAr', s.hero_tagline_ar || '');
    setEl('setHeroTaglineEn', s.hero_tagline_en || '');

    const chkMap = [
      ['setHeroThreeEnabled', s.hero_three_enabled !== '0'],
      ['setSpatialOffersEnabled', s.spatial_offers_enabled !== '0'],
      ['setTouchableLensEnabled', s.touchable_lens_enabled !== '0'],
      ['setTaglineRevealEnabled', s.tagline_reveal_enabled !== '0']
    ];
    chkMap.forEach(([id, val]) => {
      const el = document.getElementById(id);
      if (el) el.checked = val;
    });

    const heroBox = document.getElementById('heroStudioBox');
    if (heroBox && !heroBox._boundHeroAutoSave) {
      heroBox._boundHeroAutoSave = true;
      heroBox.addEventListener('change', (e) => {
        if (e.target && e.target.matches('input[type="text"]')) {
          this.saveHeroStudioNow();
        }
      });
    }
  },

  async setThemeColorMode(themeMode) {
    const next = themeMode === 'light' ? 'light' : 'dark';
    localStorage.setItem('rest_theme', next);
    localStorage.setItem('salis_last_server_theme', next);
    window.ThemeEngine?.applyTheme(next);
    this.syncAppearanceForm(window.ThemeEngine?.settings || {});
    await this.quickSaveSettings(
      { default_theme: next },
      next === 'light' ? 'تم التبديل للوضع الفاتح ☀️' : 'تم التبديل للوضع الداكن 🌙',
      { skipLocalApply: true }
    );
  },

  async setUiStyleMode(mode) {
    const next = mode === 'glass' ? 'glass' : 'solid';
    window.ThemeEngine?.applyBrandingSettings({ ui_style_mode: next });
    this.syncAppearanceForm(window.ThemeEngine?.settings || { ui_style_mode: next });
    await this.quickSaveSettings(
      { ui_style_mode: next },
      next === 'glass'
        ? 'تم تفعيل الوضع الزجاجي مع الخلفية ✓'
        : 'تم تفعيل الوضع الصلب الصافي (بدون خلفية صورة) ✓',
      { skipLocalApply: true }
    );
  },

  async saveOrderTypeControlsNow() {
    const dineIn = document.getElementById('setDineInEnabled')?.checked;
    const takeaway = document.getElementById('setTakeawayEnabled')?.checked;
    const delivery = document.getElementById('setDeliveryEnabled')?.checked;
    if (!dineIn && !takeaway && !delivery) {
      window.SaliSApp?.toast('يجب إبقاء نوع طلب واحد على الأقل مفعلاً للعملاء', 'warn', true);
      document.getElementById('setDineInEnabled').checked = true;
      return;
    }
    const patch = {
      dine_in_enabled: dineIn ? '1' : '0',
      takeaway_enabled: takeaway ? '1' : '0',
      delivery_enabled: delivery ? '1' : '0'
    };
    await this.quickSaveSettings(patch, 'تم حفظ إعدادات أنواع الطلبات للعملاء ✓');
  },

  previewGradient() {
    const enabled = document.getElementById('setSolidGradEnabled')?.checked ? '1' : '0';
    const bg_grad_start = document.getElementById('setGradStartColor')?.value || '#FF7A00';
    const bg_grad_end = document.getElementById('setGradEndColor')?.value || '#4EDEA3';
    const bg_grad_angle = String(document.getElementById('setGradAngleSlider')?.value || '135');
    const bg_grad_intensity = String(document.getElementById('setGradIntensitySlider')?.value || '16');
    const card_tint_strength = String(document.getElementById('setCardTintSlider')?.value || '14');
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('gradAngleValLabel', `${bg_grad_angle}°`);
    setTxt('gradIntensityValLabel', `${bg_grad_intensity}%`);
    setTxt('cardTintValLabel', `${card_tint_strength}%`);
    window.ThemeEngine?.applyBrandingSettings({
      solid_bg_gradient_enabled: enabled,
      bg_grad_start,
      bg_grad_end,
      bg_grad_angle,
      bg_grad_intensity,
      card_tint_strength
    });
  },

  async saveGradientNow() {
    this.previewGradient();
    await this.quickSaveSettings({
      solid_bg_gradient_enabled: document.getElementById('setSolidGradEnabled')?.checked ? '1' : '0',
      bg_grad_start: document.getElementById('setGradStartColor')?.value || '#FF7A00',
      bg_grad_end: document.getElementById('setGradEndColor')?.value || '#4EDEA3',
      bg_grad_angle: String(document.getElementById('setGradAngleSlider')?.value || '135'),
      bg_grad_intensity: String(document.getElementById('setGradIntensitySlider')?.value || '16'),
      card_tint_strength: String(document.getElementById('setCardTintSlider')?.value || '14')
    });
  },

  testWaiterBell() {
    const tone = document.getElementById('setWaiterBellTone')?.value || 'classic_bell';
    const vol = parseInt(document.getElementById('setWaiterBellVolume')?.value || '80', 10);
    window.restSocket?.playBellTone(tone, vol, true);
  },

  async saveOrderOpsSettings() {
    const patch = {
      dine_in_enabled: document.getElementById('setDineInEnabled')?.checked ? '1' : '0',
      takeaway_enabled: document.getElementById('setTakeawayEnabled')?.checked ? '1' : '0',
      delivery_enabled: document.getElementById('setDeliveryEnabled')?.checked ? '1' : '0',
      allow_customer_order_edit: document.getElementById('setAllowOrderEdit')?.checked ? '1' : '0',
      show_floating_toasts: document.getElementById('setShowFloatingToasts')?.checked ? '1' : '0',
      waiter_sound_enabled: document.getElementById('setWaiterSoundEnabled')?.checked ? '1' : '0',
      waiter_bell_tone: document.getElementById('setWaiterBellTone')?.value || 'classic_bell',
      waiter_bell_volume: String(document.getElementById('setWaiterBellVolume')?.value || '80'),
      order_success_title_ar: document.getElementById('setOrderSuccessTitleAr')?.value || '',
      order_success_msg_ar: document.getElementById('setOrderSuccessMsgAr')?.value || '',
      order_success_title_en: document.getElementById('setOrderSuccessTitleEn')?.value || '',
      order_success_msg_en: document.getElementById('setOrderSuccessMsgEn')?.value || '',
      instapay_address: document.getElementById('setInstapayAddress')?.value || '',
      instapay_phone: document.getElementById('setInstapayPhone')?.value || '',
      wallet_phone: document.getElementById('setWalletPhone')?.value || '',
      sound_effects_enabled: document.getElementById('setSoundEffectsEnabled')?.checked ? '1' : '0',
      menu_view_layout: document.getElementById('setMenuViewLayout')?.value || 'grid'
    };
    await this.quickSaveSettings(patch, 'تم حفظ إعدادات التشغيل والدفع والأصوات ✓');
  },

  async setCartVisibilityMode(val) {
    const strVal = val === '0' ? '0' : '1';
    window.ThemeEngine?.applyBrandingSettings({ show_cart: strVal });
    this.syncAppearanceForm(window.ThemeEngine?.settings || { show_cart: strVal });
    await this.quickSaveSettings({ show_cart: strVal }, strVal === '1' ? 'تم تفعيل السلة والطلب المباشر ✓' : 'تم تفعيل وضع العرض فقط (بدون سلة) ✓');
  },

  previewCartOpacity() {
    const cartPct = parseInt(document.getElementById('setCartOpacitySlider')?.value || '55', 10);
    const cartAlpha = (cartPct / 100).toFixed(2);
    const lbl = document.getElementById('cartOpacityValLabel');
    if (lbl) lbl.textContent = `${cartPct}% غمقان`;
    window.ThemeEngine?.applyBrandingSettings({ cart_opacity: cartAlpha });
  },

  async saveCartOpacityNow() {
    const cartPct = parseInt(document.getElementById('setCartOpacitySlider')?.value || '55', 10);
    const cartAlpha = (cartPct / 100).toFixed(2);
    await this.quickSaveSettings({ cart_opacity: cartAlpha }, 'تم حفظ غمقان السلة ✓');
  },

  async saveCartControlsNow() {
    const taxOn = Boolean(document.getElementById('setShowTax')?.checked);
    const qTax = document.getElementById('setShowTaxQuick');
    if (qTax) qTax.checked = taxOn;
    const patch = {
      show_tax: taxOn ? '1' : '0',
      show_service: document.getElementById('setShowService')?.checked ? '1' : '0',
      show_cart_checkout_btn: document.getElementById('setShowCartCheckoutBtn')?.checked ? '1' : '0',
      show_cart_waiter_btn: document.getElementById('setShowCartWaiterBtn')?.checked ? '1' : '0',
      show_cart_arcade_btn: document.getElementById('setShowCartArcadeBtn')?.checked ? '1' : '0'
    };
    window.ThemeEngine?.applyBrandingSettings(patch);
    window.SaliSApp?.renderCart();
    await this.quickSaveSettings(patch, 'تم تحديث عناصر وأزرار السلة ✓');
  },

  async toggleTaxQuick(checked) {
    const val = checked ? '1' : '0';
    const mainChk = document.getElementById('setShowTax');
    if (mainChk) mainChk.checked = Boolean(checked);
    window.ThemeEngine?.applyBrandingSettings({ show_tax: val });
    window.SaliSApp?.renderCart();
    await this.quickSaveSettings({ show_tax: val }, checked ? 'تم تفعيل الضريبة في السلة والفاتورة ✓' : 'تم إلغاء وإخفاء الضريبة ✓');
  },

  async setBgFitMode(fitMode) {
    const next = fitMode === 'cover' ? 'cover' : 'fit';
    window.ThemeEngine?.applyBrandingSettings({ ui_style_mode: 'glass', bg_fit_mode: next });
    this.syncAppearanceForm(window.ThemeEngine?.settings || { ui_style_mode: 'glass', bg_fit_mode: next });
    await this.quickSaveSettings(
      { ui_style_mode: 'glass', bg_fit_mode: next },
      next === 'fit' ? 'تم تفعيل التكيّف الذكي الكامل للصورة ✓' : 'تم تفعيل وضع ملء الشاشة بالكامل ✓'
    );
  },

  previewGlassSliders() {
    const clearPct = parseInt(document.getElementById('setGlassOpacitySlider')?.value || '78', 10);
    const alpha = Number(((100 - clearPct) / 100).toFixed(2));
    const blur = parseInt(document.getElementById('setGlassBlurSlider')?.value || '10', 10);
    const dim = parseInt(document.getElementById('setBgDimSlider')?.value || '20', 10) / 100;

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('glassOpacityValLabel', `${clearPct}% شفاف`);
    setTxt('glassBlurValLabel', blur === 0 ? 'صافي (0px)' : `${blur}px`);
    setTxt('bgDimValLabel', `${Math.round(dim * 100)}%`);

    window.ThemeEngine?.applyBrandingSettings({
      ui_style_mode: 'glass',
      glass_opacity: String(alpha),
      glass_blur: String(blur),
      bg_dim: String(dim)
    });
    this.syncAppearanceForm(window.ThemeEngine?.settings || {});
  },

  async saveGlassSlidersNow() {
    const clearPct = parseInt(document.getElementById('setGlassOpacitySlider')?.value || '78', 10);
    const alpha = ((100 - clearPct) / 100).toFixed(2);
    const blur = String(parseInt(document.getElementById('setGlassBlurSlider')?.value || '10', 10));
    const dim = (parseInt(document.getElementById('setBgDimSlider')?.value || '20', 10) / 100).toFixed(2);
    await this.quickSaveSettings({ ui_style_mode: 'glass', glass_opacity: alpha, glass_blur: blur, bg_dim: dim });
  },

  async selectFontFamily(fontFamily) {
    window.ThemeEngine?.applyBrandingSettings({ font_family: fontFamily });
    this.syncAppearanceForm(window.ThemeEngine?.settings || {});
    await this.quickSaveSettings({ font_family: fontFamily }, `تم تفعيل خط ${fontFamily} ✓`);
  },

  async selectModeFontColor(mode, colorVal) {
    const cleanHex = /^#[0-9a-fA-F]{6}$/.test(String(colorVal || '').trim())
      ? String(colorVal).trim().toUpperCase()
      : (mode === 'dark' ? '#FFFFFF' : '#000000');
    const key = mode === 'dark' ? 'font_color_dark' : 'font_color_light';
    window.ThemeEngine?.applyBrandingSettings({ [key]: cleanHex });
    this.syncAppearanceForm(window.ThemeEngine?.settings || {});
    await this.quickSaveSettings({ [key]: cleanHex });
  },

  previewTypography() {
    const scale = parseInt(document.getElementById('setFontScaleSlider')?.value || '100', 10);
    const contrast = parseInt(document.getElementById('setFontContrastSlider')?.value || '65', 10);
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('fontScaleValLabel', `${scale}%`);
    setTxt('fontContrastValLabel', `${contrast}%`);
    window.ThemeEngine?.applyBrandingSettings({
      font_scale: String(scale),
      font_contrast: String(contrast),
      font_glow: String(contrast)
    });
  },

  async saveTypographyNow() {
    const scale = String(parseInt(document.getElementById('setFontScaleSlider')?.value || '100', 10));
    const contrast = String(parseInt(document.getElementById('setFontContrastSlider')?.value || '65', 10));
    await this.quickSaveSettings({ font_scale: scale, font_contrast: contrast, font_glow: contrast });
  },

  async selectBackgroundPreset(url) {
    const customInp = document.getElementById('setBgCustomUrl');
    if (customInp) customInp.value = url;
    const useCustom = url ? '1' : '0';
    window.ThemeEngine?.applyBrandingSettings({ ui_style_mode: 'glass', bg_image_url: url, bg_use_custom: useCustom });
    this.syncAppearanceForm(window.ThemeEngine?.settings || {});
    await this.quickSaveSettings(
      { ui_style_mode: 'glass', bg_image_url: url, bg_use_custom: useCustom },
      url ? 'تم تحديث صورة الخلفية الثابتة ✓' : 'تمت استعادة رحلة شاطئ دهب التفاعلية ✓'
    );
  },

  async applyCustomBgUrl() {
    const url = (document.getElementById('setBgCustomUrl')?.value || '').trim();
    await this.selectBackgroundPreset(url);
  },

  async uploadCustomBackground(file) {
    if (!file) return;
    const fd = new FormData();
    fd.append('image', file);
    const res = await fetch('/api/upload-image', { method: 'POST', body: fd });
    const data = await res.json();
    if (data.success && data.image_url) {
      await this.selectBackgroundPreset(data.image_url);
    }
  },

  async setHeroPreset(preset) {
    const next = ['dahab', 'custom_photos', 'three_live'].includes(preset) ? preset : 'dahab';
    const patch = {
      ui_style_mode: 'glass',
      hero_preset: next,
      bg_use_custom: '0'
    };
    if (next === 'three_live') {
      patch.hero_three_enabled = '1';
    }
    window.ThemeEngine?.applyBrandingSettings(patch);
    this.syncAppearanceForm(window.ThemeEngine?.settings || {});
    const labelMap = {
      dahab: 'تمت استعادة رحلة دهب الأصلية بالـ 6 صور النقية ✓',
      custom_photos: 'تم تفعيل وضع صور الهيرو المخصصة للمطعم ✓',
      three_live: 'تم تفعيل مسرح 3D الواقعي بصور المطعم والأطباق ✓'
    };
    await this.quickSaveSettings(patch, labelMap[next]);
  },

  async setHeroThreeTheme(themeKey) {
    const nextTheme = ['lounge', 'espresso', 'cafe'].includes(themeKey) ? themeKey : 'lounge';
    const patch = { hero_preset: 'three_live', hero_three_theme: nextTheme, ui_style_mode: 'glass', bg_use_custom: '0' };
    window.ThemeEngine?.applyBrandingSettings(patch);
    this.syncAppearanceForm(window.ThemeEngine?.settings || {});
    await this.quickSaveSettings(patch, 'تم تغيير طابع الخلفية الواقعية الثلاثية الأبعاد ✓');
  },

  async uploadHeroStageImage(slot, file) {
    if (!file || ![1, 2, 3].includes(Number(slot))) return;
    const fd = new FormData();
    fd.append('image', file);
    try {
      const res = await fetch('/api/upload-image', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success && data.image_url) {
        const inp = document.getElementById(`setHeroImg${slot}`);
        if (inp) inp.value = data.image_url;
        const prev = document.getElementById(`heroImgPrev${slot}`);
        if (prev) prev.src = data.image_url;
        await this.saveHeroStudioNow({ hero_preset: 'custom_photos', ui_style_mode: 'glass', bg_use_custom: '0' }, `تم رفع صورة المشهد ${slot} وتفعيلها ✓`);
      }
    } catch (_) {
      window.SaliSApp?.toast('تعذر رفع صورة المشهد', 'error', true);
    }
  },

  collectHeroStudioFields() {
    return {
      hero_preset: window.ThemeEngine?.settings?.hero_preset || 'dahab',
      hero_three_theme: window.ThemeEngine?.settings?.hero_three_theme || 'lounge',
      hero_img_1: (document.getElementById('setHeroImg1')?.value || '').trim(),
      hero_img_2: (document.getElementById('setHeroImg2')?.value || '').trim(),
      hero_img_3: (document.getElementById('setHeroImg3')?.value || '').trim(),
      hero_story1_title_ar: (document.getElementById('setHeroTitle1Ar')?.value || '').trim(),
      hero_story1_title_en: (document.getElementById('setHeroTitle1En')?.value || '').trim(),
      hero_story2_title_ar: (document.getElementById('setHeroTitle2Ar')?.value || '').trim(),
      hero_story2_title_en: (document.getElementById('setHeroTitle2En')?.value || '').trim(),
      hero_story3_title_ar: (document.getElementById('setHeroTitle3Ar')?.value || '').trim(),
      hero_story3_title_en: (document.getElementById('setHeroTitle3En')?.value || '').trim(),
      hero_tagline_ar: (document.getElementById('setHeroTaglineAr')?.value || '').trim(),
      hero_tagline_en: (document.getElementById('setHeroTaglineEn')?.value || '').trim(),
      hero_three_enabled: document.getElementById('setHeroThreeEnabled')?.checked ? '1' : '0',
      spatial_offers_enabled: document.getElementById('setSpatialOffersEnabled')?.checked ? '1' : '0',
      touchable_lens_enabled: document.getElementById('setTouchableLensEnabled')?.checked ? '1' : '0',
      tagline_reveal_enabled: document.getElementById('setTaglineRevealEnabled')?.checked ? '1' : '0'
    };
  },

  async saveHeroStudioNow(extraPatch = {}, customToast = 'تم تحديث إعدادات الهيرو والـ 3D بنجاح ✓') {
    const patch = {
      ...this.collectHeroStudioFields(),
      ...extraPatch
    };
    window.ThemeEngine?.applyBrandingSettings(patch);
    this.syncAppearanceForm(window.ThemeEngine?.settings || {});
    await this.quickSaveSettings(patch, customToast);
  },

  async uploadLogoNow(file) {
    if (!file) return;
    const fd = new FormData();
    fd.append('logo', file);
    const res = await fetch('/api/upload-logo', { method: 'POST', body: fd });
    const data = await res.json();
    if (data.success && data.logo_url) {
      const prev = document.getElementById('settingsLogoPreview');
      if (prev) prev.src = data.logo_url;
      window.ThemeEngine?.applyBrandingSettings({ logo_url: data.logo_url });
      window.SaliSApp?.toast('تم رفع اللوجو بنجاح ✓', 'success', true);
    }
  },

  async uploadMenuThemeImage(file) {
    if (!file) return;
    const fd = new FormData();
    fd.append('image', file);
    const res = await fetch('/api/upload-image', { method: 'POST', body: fd });
    const data = await res.json();
    if (data.success && data.image_url) {
      const prev = document.getElementById('settingsMenuImgPreview');
      if (prev) prev.src = data.image_url;
      await this.quickSaveSettings({ menu_theme_image_url: data.image_url }, 'تم رفع صورة الثيم بنجاح ✓');
    }
  },

  async extractAndApplyColors(source) {
    const settings = window.ThemeEngine?.settings || {};
    const imgUrl = source === 'logo'
      ? (settings.logo_url || document.getElementById('settingsLogoPreview')?.src)
      : (settings.menu_theme_image_url || document.getElementById('settingsMenuImgPreview')?.src || settings.bg_image_url);

    if (!imgUrl) {
      window.SaliSApp?.toast(source === 'logo' ? 'يرجى رفع صورة اللوجو أولاً' : 'يرجى رفع صورة الثيم أولاً', 'warn', true);
      return;
    }

    try {
      const palette = await window.ThemeEngine.extractPaletteFromImage(imgUrl);
      const pPicker = document.getElementById('setPrimaryColor');
      const sPicker = document.getElementById('setSecondaryColor');
      if (pPicker) pPicker.value = palette.primary;
      if (sPicker) sPicker.value = palette.secondary;

      const swatchesRow = document.getElementById('extractedSwatchesRow');
      if (swatchesRow) {
        swatchesRow.classList.remove('hidden');
        swatchesRow.innerHTML = `<span class="text-[11px] font-bold text-on-surface-variant">الألوان المستخرجة:</span>` +
          palette.swatches.map((hex) => `
            <button type="button" onclick="AdminController.pickExtractedSwatch('${hex}')" class="w-7 h-7 rounded-full hairline shadow-sm hover:scale-110 transition-transform" style="background:${hex}" title="${hex}"></button>
          `).join('');
      }

      window.ThemeEngine.applyBrandingSettings({
        primary_color: palette.primary,
        secondary_color: palette.secondary,
        color_source: source
      });
      await this.quickSaveSettings(
        { primary_color: palette.primary, secondary_color: palette.secondary, color_source: source },
        'تم تفعيل الألوان المستخرجة على الموقع بنجاح ✓'
      );
    } catch (err) {
      window.SaliSApp?.toast(err.message || 'تعذر تحليل ألوان الصورة', 'error', true);
    }
  },

  async pickExtractedSwatch(hex) {
    const pPicker = document.getElementById('setPrimaryColor');
    if (pPicker) pPicker.value = hex;
    window.ThemeEngine?.applyBrandingSettings({ primary_color: hex });
    await this.quickSaveSettings({ primary_color: hex }, `تم تطبيق اللون ${hex} ✓`);
  },

  async resetBrandColors() {
    const pPicker = document.getElementById('setPrimaryColor');
    const sPicker = document.getElementById('setSecondaryColor');
    if (pPicker) pPicker.value = '#FF7A00';
    if (sPicker) sPicker.value = '#4EDEA3';
    window.ThemeEngine?.applyBrandingSettings({ primary_color: '#FF7A00', secondary_color: '#4EDEA3', color_source: 'custom' });
    await this.quickSaveSettings({ primary_color: '#FF7A00', secondary_color: '#4EDEA3', color_source: 'custom' }, 'تمت استعادة الألوان الافتراضية ✓');
  },

  async quickSaveSettings(partialPayload, toastMsg, opts = {}) {
    try {
      if (window.ThemeEngine) {
        window.ThemeEngine.settings = { ...(window.ThemeEngine.settings || {}), ...partialPayload };
        if (!opts.skipLocalApply) {
          window.ThemeEngine.applyBrandingSettings(window.ThemeEngine.settings);
        }
        try {
          localStorage.setItem('salis_cached_settings', JSON.stringify(window.ThemeEngine.settings));
        } catch (_) {}
      }

      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(partialPayload)
      });
      const data = await res.json();
      if (data.success) {
        const mergedPrev = JSON.stringify(window.ThemeEngine?.settings || {});
        const serverNext = JSON.stringify(data.settings || {});
        window.restSocket?.markSettingsSynced?.(data.settings);
        if (window.ThemeEngine) {
          window.ThemeEngine.settings = data.settings;
          if (mergedPrev !== serverNext) {
            window.ThemeEngine.applyBrandingSettings(data.settings);
          }
        }
        try {
          localStorage.setItem('salis_cached_settings', serverNext);
        } catch (_) {}
        if (toastMsg) window.SaliSApp?.toast(toastMsg, 'success', true);
      } else {
        window.SaliSApp?.toast(data.error || 'تعذر حفظ الإعدادات', 'error', true);
      }
    } catch (err) {
      window.SaliSApp?.toast('تم الحفظ محلياً (انقطع الاتصال بالسيرفر)', 'info', true);
    }
  },

  async saveBrandingSettings() {
    const logoInp = document.getElementById('setLogoFileInput');
    if (logoInp?.files?.length) {
      const fd = new FormData();
      fd.append('logo', logoInp.files[0]);
      await fetch('/api/upload-logo', { method: 'POST', body: fd });
    }

    const clearPct = parseInt(document.getElementById('setGlassOpacitySlider')?.value || '78', 10);
    const alpha = ((100 - clearPct) / 100).toFixed(2);
    const blur = String(parseInt(document.getElementById('setGlassBlurSlider')?.value || '10', 10));
    const dim = (parseInt(document.getElementById('setBgDimSlider')?.value || '20', 10) / 100).toFixed(2);

    const payload = {
      restaurant_name: document.getElementById('setRestNameEn')?.value || 'SaliS Dine',
      restaurant_name_ar: document.getElementById('setRestNameAr')?.value || 'سالس داين',
      tagline: document.getElementById('setTaglineEn')?.value || '',
      tagline_ar: document.getElementById('setTaglineAr')?.value || '',
      currency: document.getElementById('setCurrencyEn')?.value || '$',
      currency_ar: document.getElementById('setCurrencyAr')?.value || 'ج.م',
      tax_rate: String((parseFloat(document.getElementById('setTaxRate')?.value || '5') || 0) / 100),
      service_rate: String((parseFloat(document.getElementById('setServiceRate')?.value || '10') || 0) / 100),
      primary_color: document.getElementById('setPrimaryColor')?.value || '#FF7A00',
      secondary_color: document.getElementById('setSecondaryColor')?.value || '#4EDEA3',
      bg_image_url: (document.getElementById('setBgCustomUrl')?.value ?? '').trim(),
      bg_fit_mode: window.ThemeEngine?.settings?.bg_fit_mode || 'cover',
      glass_opacity: alpha,
      cart_opacity: ((parseInt(document.getElementById('setCartOpacitySlider')?.value || '55', 10)) / 100).toFixed(2),
      show_tax: document.getElementById('setShowTax')?.checked ? '1' : '0',
      show_service: document.getElementById('setShowService')?.checked ? '1' : '0',
      show_cart_checkout_btn: document.getElementById('setShowCartCheckoutBtn')?.checked ? '1' : '0',
      show_cart_waiter_btn: document.getElementById('setShowCartWaiterBtn')?.checked ? '1' : '0',
      show_cart_arcade_btn: document.getElementById('setShowCartArcadeBtn')?.checked ? '1' : '0',
      glass_blur: blur,
      bg_dim: dim,
      font_family: window.ThemeEngine?.settings?.font_family || 'Cairo',
      font_scale: String(parseInt(document.getElementById('setFontScaleSlider')?.value || '100', 10)),
      font_color_light: document.getElementById('setFontColorLightHex')?.value || '#000000',
      font_color_dark: document.getElementById('setFontColorDarkHex')?.value || '#FFFFFF',
      font_contrast: String(parseInt(document.getElementById('setFontContrastSlider')?.value || '65', 10)),
      font_glow: String(parseInt(document.getElementById('setFontContrastSlider')?.value || '65', 10)),
      order_whatsapp_enabled: document.getElementById('setOrderWaEnabled')?.checked ? '1' : '0',
      order_whatsapp_number: (document.getElementById('setOrderWaNumber')?.value || '').trim(),
      order_email_enabled: document.getElementById('setOrderEmailEnabled')?.checked ? '1' : '0',
      order_email_to: (document.getElementById('setOrderEmailTo')?.value || '').trim(),
      smtp_host: (document.getElementById('setSmtpHost')?.value || '').trim(),
      smtp_port: (document.getElementById('setSmtpPort')?.value || '587').trim(),
      smtp_user: (document.getElementById('setSmtpUser')?.value || '').trim(),
      smtp_pass: document.getElementById('setSmtpPass')?.value || '',
      quiz_code: document.getElementById('setQuizCode')?.value || 'WINNER10',
      quiz_discount_percent: document.getElementById('setQuizDiscount')?.value || '10',
      quiz_min_score: document.getElementById('setQuizMinScore')?.value || '4',
      gemini_api_key: document.getElementById('setGeminiKey')?.value || '',
      solid_bg_gradient_enabled: document.getElementById('setSolidGradEnabled')?.checked ? '1' : '0',
      bg_grad_start: document.getElementById('setGradStartColor')?.value || '#FF7A00',
      bg_grad_end: document.getElementById('setGradEndColor')?.value || '#4EDEA3',
      bg_grad_angle: String(document.getElementById('setGradAngleSlider')?.value || '135'),
      bg_grad_intensity: String(document.getElementById('setGradIntensitySlider')?.value || '16'),
      card_tint_strength: String(document.getElementById('setCardTintSlider')?.value || '14'),
      dine_in_enabled: document.getElementById('setDineInEnabled')?.checked ? '1' : '0',
      takeaway_enabled: document.getElementById('setTakeawayEnabled')?.checked ? '1' : '0',
      delivery_enabled: document.getElementById('setDeliveryEnabled')?.checked ? '1' : '0',
      offers_enabled: document.getElementById('offersMasterToggle')?.checked ? '1' : '0',
      allow_customer_order_edit: document.getElementById('setAllowOrderEdit')?.checked ? '1' : '0',
      show_floating_toasts: document.getElementById('setShowFloatingToasts')?.checked ? '1' : '0',
      waiter_sound_enabled: document.getElementById('setWaiterSoundEnabled')?.checked ? '1' : '0',
      waiter_bell_tone: document.getElementById('setWaiterBellTone')?.value || 'classic_bell',
      waiter_bell_volume: String(document.getElementById('setWaiterBellVolume')?.value || '80'),
      order_success_title_ar: document.getElementById('setOrderSuccessTitleAr')?.value || '',
      order_success_msg_ar: document.getElementById('setOrderSuccessMsgAr')?.value || '',
      order_success_title_en: document.getElementById('setOrderSuccessTitleEn')?.value || '',
      order_success_msg_en: document.getElementById('setOrderSuccessMsgEn')?.value || '',
      instapay_address: document.getElementById('setInstapayAddress')?.value || '',
      instapay_phone: document.getElementById('setInstapayPhone')?.value || '',
      wallet_phone: document.getElementById('setWalletPhone')?.value || '',
      sound_effects_enabled: document.getElementById('setSoundEffectsEnabled')?.checked ? '1' : '0',
      menu_view_layout: document.getElementById('setMenuViewLayout')?.value || 'grid',
      ...this.collectHeroStudioFields()
    };

    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.success) {
      window.ThemeEngine?.applyBrandingSettings(data.settings);
      window.SaliSApp?.renderDishes();
      window.SaliSApp?.renderCart();
      window.SaliSApp?.toast('تم حفظ جميع الإعدادات والمظهر بنجاح ✓', 'success', true);
    } else {
      window.SaliSApp?.toast(data.error || 'تعذر حفظ الإعدادات', 'error', true);
    }
  },

  async testOrderEmail() {
    try {
      const res = await fetch('/api/orders/test-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: document.getElementById('setOrderEmailTo')?.value || '',
          host: document.getElementById('setSmtpHost')?.value || '',
          port: document.getElementById('setSmtpPort')?.value || '587',
          user: document.getElementById('setSmtpUser')?.value || '',
          pass: document.getElementById('setSmtpPass')?.value || ''
        })
      });
      const data = await res.json();
      window.SaliSApp?.toast(data.message || data.error || 'Done', data.success ? 'success' : 'error', true);
    } catch (err) {
      window.SaliSApp?.toast(err.message, 'error', true);
    }
  },

  async changeStaffPin() {
    const curInp = document.getElementById('setCurrentStaffPin');
    const newInp = document.getElementById('setNewStaffPin');
    const fb = document.getElementById('adminPinFeedback');
    const showFb = (msg, ok) => {
      if (!fb) return;
      fb.textContent = msg;
      fb.className = `text-xs font-bold p-2.5 rounded-xl text-center ${ok ? 'bg-secondary/15 text-secondary' : 'bg-error-container/40 text-error'}`;
    };

    const currentPassword = (curInp?.value || '').trim();
    const newPassword = (newInp?.value || '').trim();
    if (!currentPassword) {
      showFb('يرجى إدخال كلمة المرور الحالية أولاً', false);
      return;
    }
    if (newPassword.length < 4) {
      showFb('كلمة المرور الجديدة يجب أن تكون 4 أحرف/أرقام على الأقل', false);
      return;
    }

    try {
      const res = await fetch('/api/admin/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword })
      });
      const data = await res.json();
      if (data.success) {
        if (curInp) curInp.value = '';
        if (newInp) newInp.value = '';
        showFb('تم تحديث كلمة مرور الإدارة المشفّرة بنجاح ✓', true);
        window.SaliSApp?.toast('تم تحديث كلمة مرور الإدارة بنجاح ✓', 'success', true);
      } else {
        showFb(data.error || 'تعذر تحديث كلمة المرور', false);
        window.SaliSApp?.toast(data.error || 'تعذر تحديث كلمة المرور', 'error', true);
      }
    } catch (err) {
      showFb('تعذر الاتصال بالسيرفر', false);
    }
  },

  async saveHardwareSettings() {
    const payload = {
      printer_ip: document.getElementById('setPrinterIp')?.value || '',
      printer_port: document.getElementById('setPrinterPort')?.value || '9100',
      printer_enabled: document.getElementById('setPrinterEnabled')?.checked ? '1' : '0',
      ashrafcasio_ip: document.getElementById('setPosIp')?.value || '127.0.0.1',
      ashrafcasio_port: document.getElementById('setPosPort')?.value || '8888',
      ashrafcasio_sync_enabled: document.getElementById('setPosEnabled')?.checked ? '1' : '0'
    };
    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.success) {
      this.populateSettingsForm(data.settings, data.ashrafcasio);
      window.SaliSApp?.toast('تم حفظ إعدادات الطابعات وكاشير Ashrafcasio ✓', 'success', true);
    }
  },

  async sendTestPrint() {
    try {
      const res = await fetch('/api/orders/test-print', { method: 'POST' });
      const data = await res.json();
      window.SaliSApp?.toast(data.message || (data.success ? 'تم إرسال بون الاختبار' : 'تعذر الاتصال بالطابعة'), data.success ? 'success' : 'warn', true);
    } catch (err) {
      window.SaliSApp?.toast('خطأ الطباعة: ' + err.message, 'error', true);
    }
  },

  // ================= 6. SINGLE DISH & MODIFIERS EDITOR MODAL ================= //
  openDishModal(productId = null) {
    const modal = document.getElementById('dishEditorModal');
    const catSelect = document.getElementById('dishEditCategory');
    if (!modal || !catSelect) return;

    catSelect.innerHTML = this.allCategories.map((c) => `<option value="${c.id}">${this.esc(c.name_ar || c.name)} (${this.esc(c.name)})</option>`).join('');

    const prod = productId ? this.allProducts.find((p) => p.id === productId) : null;
    document.getElementById('dishEditId').value = prod ? prod.id : '';
    document.getElementById('dishEditTitle').textContent = prod ? 'تعديل الطبق والإضافات' : 'إضافة طبق جديد للمنيو';
    document.getElementById('dishEditNameEn').value = prod?.name || '';
    document.getElementById('dishEditNameAr').value = prod?.name_ar || '';
    document.getElementById('dishEditSku').value = prod?.sku || '';
    if (prod?.category_id) catSelect.value = prod.category_id;
    document.getElementById('dishEditPrice').value = prod?.price ?? 12;
    document.getElementById('dishEditPrep').value = prod?.prep_time || '10 min';
    document.getElementById('dishEditDescEn').value = prod?.description || '';
    document.getElementById('dishEditDescAr').value = prod?.description_ar || '';
    const cleanProdImg = (prod?.image_url && !String(prod.image_url).includes('dish_placeholder.svg')) ? prod.image_url : '';
    document.getElementById('dishEditImgUrl').value = cleanProdImg;
    document.getElementById('dishEditImgPreview').src = cleanProdImg || '/images/default_logo.svg';

    const tags = prod?.tags || [];
    document.querySelectorAll('input[name="dishEditTag"]').forEach((cb) => {
      cb.checked = tags.includes(cb.value);
    });

    this.editingOptionGroups = this.normalizeDishOptionsForEditor(prod);
    this.renderEditorModifiers();

    modal.classList.remove('hidden');
  },

  normalizeDishOptionsForEditor(prod) {
    if (!prod) return [];
    if (Array.isArray(prod.options) && prod.options.length > 0) {
      return JSON.parse(JSON.stringify(prod.options));
    }
    const groups = [];
    if (Array.isArray(prod.sizes) && prod.sizes.length > 0) {
      groups.push({
        id: `grp_${Date.now()}_s`,
        title: 'Size',
        title_ar: 'الحجم / النوع',
        type: 'single',
        required: true,
        options: prod.sizes.map((s, idx) => ({
          id: `opt_${Date.now()}_s${idx}`,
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
        id: `grp_${Date.now()}_a`,
        title: 'Add-ons',
        title_ar: 'إضافات إضافية',
        type: 'multi',
        required: false,
        options: prod.addons.map((a, idx) => ({
          id: `opt_${Date.now()}_a${idx}`,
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

  closeDishModal() {
    document.getElementById('dishEditorModal')?.classList.add('hidden');
  },

  resolveGroupByPath(pathStr) {
    const parts = pathStr ? pathStr.split('.').map((x) => parseInt(x, 10)) : [];
    let currentGroups = this.editingOptionGroups;
    for (let i = 0; i < parts.length; i += 2) {
      const gIdx = parts[i];
      const oIdx = parts[i + 1];
      if (oIdx === undefined) return { list: currentGroups, index: gIdx, group: currentGroups[gIdx] };
      currentGroups = currentGroups[gIdx]?.options?.[oIdx]?.sub_groups;
      if (!currentGroups) return null;
    }
    return { list: currentGroups, index: -1, group: null };
  },

  addOptionGroup(parentPath = '') {
    const uid = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    const newGroup = {
      id: `grp_${uid}`,
      title: '',
      title_ar: '',
      type: 'single',
      required: true,
      options: []
    };
    if (!parentPath) {
      this.editingOptionGroups.push(newGroup);
    } else {
      const target = this.resolveGroupByPath(parentPath);
      if (target && Array.isArray(target.list)) target.list.push(newGroup);
    }
    this.renderEditorModifiers();
  },

  removeOptionGroup(groupPath) {
    const parts = groupPath.split('.').map((x) => parseInt(x, 10));
    const idx = parts.pop();
    const parentPath = parts.join('.');
    const parentList = parentPath ? this.resolveGroupByPath(parentPath)?.list : this.editingOptionGroups;
    if (Array.isArray(parentList)) parentList.splice(idx, 1);
    this.renderEditorModifiers();
  },

  addOptionItem(groupPath) {
    const info = this.resolveGroupByPath(groupPath);
    if (!info?.group) return;
    const uid = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    info.group.options.push({
      id: `opt_${uid}`,
      name: '',
      name_ar: '',
      price_delta: 0,
      is_default: info.group.type === 'single' && info.group.options.length === 0,
      sub_groups: []
    });
    this.renderEditorModifiers();
  },

  removeOptionItem(groupPath, optIdx) {
    const info = this.resolveGroupByPath(groupPath);
    if (!info?.group) return;
    info.group.options.splice(optIdx, 1);
    this.renderEditorModifiers();
  },

  updateGroupField(groupPath, field, value) {
    const info = this.resolveGroupByPath(groupPath);
    if (info?.group) info.group[field] = value;
  },

  updateOptionField(groupPath, optIdx, field, value) {
    const info = this.resolveGroupByPath(groupPath);
    if (info?.group?.options?.[optIdx]) info.group.options[optIdx][field] = value;
  },

  escapeAttr(str = '') {
    return String(str).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  },

  renderOptionGroupsTree(groups, basePath = '', depth = 0) {
    if (!groups || !groups.length) return '';
    return groups.map((grp, gIdx) => {
      const gPath = basePath ? `${basePath}.${gIdx}` : `${gIdx}`;
      const indentCls = depth > 0 ? 'ms-3 sm:ms-5 border-s-2 border-primary-container/60 ps-3' : '';
      const optsHtml = (grp.options || []).map((opt, oIdx) => {
        const subPath = `${gPath}.${oIdx}`;
        const subGroupsHtml = this.renderOptionGroupsTree(opt.sub_groups || [], subPath, depth + 1);
        return `
          <div class="p-2 rounded-xl bg-surface-container-lowest/90 hairline space-y-2">
            <div class="flex flex-wrap items-center gap-1.5">
              <input type="text" value="${this.escapeAttr(opt.name_ar || '')}" placeholder="اسم الخيار (عربي)" onchange="AdminController.updateOptionField('${gPath}', ${oIdx}, 'name_ar', this.value)" class="flex-1 min-w-[110px] px-2.5 py-1.5 rounded-lg bg-surface-container text-xs hairline"/>
              <input type="text" value="${this.escapeAttr(opt.name || '')}" placeholder="Option (EN)" onchange="AdminController.updateOptionField('${gPath}', ${oIdx}, 'name', this.value)" class="flex-1 min-w-[100px] px-2.5 py-1.5 rounded-lg bg-surface-container text-xs hairline"/>
              <input type="number" step="0.5" value="${Number(opt.price_delta || 0)}" placeholder="+السعر" onchange="AdminController.updateOptionField('${gPath}', ${oIdx}, 'price_delta', parseFloat(this.value)||0)" class="w-20 px-2 py-1.5 rounded-lg bg-surface-container text-xs hairline text-center font-mono" title="السعر الإضافي"/>
              <label class="flex items-center gap-1 px-2 py-1 rounded-lg bg-surface-container text-[10px] font-bold cursor-pointer" title="افتراضي">
                <input type="checkbox" ${opt.is_default ? 'checked' : ''} onchange="AdminController.updateOptionField('${gPath}', ${oIdx}, 'is_default', this.checked)"/>
                <span>افتراضي</span>
              </label>
              <button type="button" onclick="AdminController.addOptionGroup('${subPath}')" class="px-2 py-1.5 rounded-lg bg-secondary/15 text-secondary font-bold text-[10px] hairline shrink-0">+ خيار فرعي متداخل</button>
              <button type="button" onclick="AdminController.removeOptionItem('${gPath}', ${oIdx})" class="px-2 py-1 text-error font-bold">✕</button>
            </div>
            ${subGroupsHtml ? `<div class="space-y-2 pt-1">${subGroupsHtml}</div>` : ''}
          </div>
        `;
      }).join('');

      return `
        <div class="${indentCls}">
          <div class="p-3 rounded-xl bg-surface-container hairline space-y-2.5">
            <div class="flex flex-wrap items-center gap-2">
              <span class="px-2 py-0.5 rounded-md bg-primary-container/15 text-primary font-extrabold text-[10px]">${depth === 0 ? `مجموعة #${gIdx + 1}` : 'مجموعة فرعية'}</span>
              <input type="text" value="${this.escapeAttr(grp.title_ar || '')}" placeholder="عنوان المجموعة (مثال: اختر الحجم / النوع)" onchange="AdminController.updateGroupField('${gPath}', 'title_ar', this.value)" class="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg bg-surface-container-lowest text-xs font-bold hairline"/>
              <input type="text" value="${this.escapeAttr(grp.title || '')}" placeholder="Group Title (EN)" onchange="AdminController.updateGroupField('${gPath}', 'title', this.value)" class="flex-1 min-w-[120px] px-2.5 py-1.5 rounded-lg bg-surface-container-lowest text-xs hairline"/>
              <select onchange="AdminController.updateGroupField('${gPath}', 'type', this.value)" class="px-2 py-1.5 rounded-lg bg-surface-container-lowest text-[11px] font-bold hairline">
                <option value="single" ${grp.type !== 'multi' ? 'selected' : ''}>اختيار واحد</option>
                <option value="multi" ${grp.type === 'multi' ? 'selected' : ''}>اختيار متعدد</option>
              </select>
              <label class="flex items-center gap-1 text-[11px] font-bold cursor-pointer">
                <input type="checkbox" ${grp.required ? 'checked' : ''} onchange="AdminController.updateGroupField('${gPath}', 'required', this.checked)"/>
                <span>مطلوب</span>
              </label>
              <button type="button" onclick="AdminController.addOptionItem('${gPath}')" class="px-2.5 py-1 rounded-lg bg-primary-container text-on-primary-container font-bold text-[11px]">+ خيار</button>
              <button type="button" onclick="AdminController.removeOptionGroup('${gPath}')" class="px-2 py-1 rounded-lg bg-error-container/40 text-error font-bold text-[11px]">حذف</button>
            </div>
            <div class="space-y-2">${optsHtml || '<div class="text-[11px] text-on-surface-variant px-1">أضف خيارات لهذه المجموعة بالضغط على (+ خيار)</div>'}</div>
          </div>
        </div>
      `;
    }).join('');
  },

  renderEditorModifiers() {
    const box = document.getElementById('dishEditOptionGroupsList');
    if (!box) return;
    if (!this.editingOptionGroups || this.editingOptionGroups.length === 0) {
      box.innerHTML = `<div class="p-3 rounded-xl bg-surface-container text-[11px] text-on-surface-variant text-center hairline">لا توجد اختيارات إضافية لهذا الصنف حالياً — الصنف سيُطلب بسعره الأساسي مباشرة أو بالضغط على (+ مجموعة اختيارات).</div>`;
      return;
    }
    box.innerHTML = this.renderOptionGroupsTree(this.editingOptionGroups);
  },

  async uploadDishModalImage(file) {
    if (!file) return;
    const fd = new FormData();
    fd.append('image', file);
    const res = await fetch('/api/upload-image', { method: 'POST', body: fd });
    const data = await res.json();
    if (data.success) {
      document.getElementById('dishEditImgUrl').value = data.image_url;
      document.getElementById('dishEditImgPreview').src = data.image_url;
      window.SaliSApp?.toast('تم رفع صورة الصنف ✓', 'success', true);
    } else {
      window.SaliSApp?.toast(data.error || 'تعذر رفع الصورة', 'error', true);
    }
  },

  clearDishModalImage() {
    document.getElementById('dishEditImgUrl').value = '';
    document.getElementById('dishEditImgPreview').src = '/images/default_logo.svg';
  },

  async createQuickCategory() {
    const nameEn = prompt('اسم القسم الجديد بالإنجليزية (مثال: Grills):');
    if (!nameEn) return;
    const nameAr = prompt('اسم القسم بالعربية (مثال: مشويات):') || nameEn;
    await fetch('/api/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: nameEn.trim(), name_ar: nameAr.trim() })
    });
    await this.loadAdminData(false);
    const catSelect = document.getElementById('dishEditCategory');
    if (catSelect) {
      catSelect.innerHTML = this.allCategories.map((c) => `<option value="${c.id}">${this.esc(c.name_ar || c.name)} (${this.esc(c.name)})</option>`).join('');
      catSelect.selectedIndex = catSelect.options.length - 1;
    }
  },

  cleanOptionsTree(groups) {
    if (!Array.isArray(groups)) return [];
    return groups
      .map((g) => ({
        id: g.id || `grp_${Date.now().toString(36)}`,
        title: (g.title || g.title_ar || '').trim(),
        title_ar: (g.title_ar || g.title || '').trim(),
        type: g.type === 'multi' ? 'multi' : 'single',
        required: Boolean(g.required),
        options: (g.options || [])
          .filter((o) => (o.name || '').trim() || (o.name_ar || '').trim())
          .map((o) => ({
            id: o.id || `opt_${Date.now().toString(36)}`,
            name: (o.name || o.name_ar || '').trim(),
            name_ar: (o.name_ar || o.name || '').trim(),
            price_delta: Number(o.price_delta || 0),
            is_default: Boolean(o.is_default),
            sub_groups: this.cleanOptionsTree(o.sub_groups || [])
          }))
      }))
      .filter((g) => (g.title || g.title_ar) && g.options.length > 0);
  },

  async saveDishModal() {
    const id = document.getElementById('dishEditId').value;
    const tags = Array.from(document.querySelectorAll('input[name="dishEditTag"]:checked')).map((c) => c.value);
    const cleanedOptions = this.cleanOptionsTree(this.editingOptionGroups || []);
    const body = {
      id: id ? parseInt(id, 10) : undefined,
      category_id: parseInt(document.getElementById('dishEditCategory').value, 10) || null,
      sku: document.getElementById('dishEditSku').value.trim(),
      name: document.getElementById('dishEditNameEn').value.trim(),
      name_ar: document.getElementById('dishEditNameAr').value.trim(),
      price: parseFloat(document.getElementById('dishEditPrice').value) || 0,
      prep_time: document.getElementById('dishEditPrep').value.trim() || '10 min',
      description: document.getElementById('dishEditDescEn').value.trim(),
      description_ar: document.getElementById('dishEditDescAr').value.trim(),
      image_url: document.getElementById('dishEditImgUrl').value.trim(),
      tags: tags.join(','),
      options: cleanedOptions,
      sizes: [],
      addons: []
    };

    if (!body.category_id) {
      window.SaliSApp?.toast('يرجى اختيار قسم أو إنشاء قسم أولاً (+ قسم جديد)', 'warn', true);
      return;
    }

    if (!body.name && !body.name_ar) {
      window.SaliSApp?.toast('يرجى كتابة اسم الطبق أولاً', 'warn', true);
      return;
    }
    if (!body.name) body.name = body.name_ar;

    const res = await fetch('/api/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (data.success) {
      this.closeDishModal();
      window.SaliSApp?.toast('تم حفظ الطبق بنجاح ✓', 'success', true);
      await this.loadAdminData();
      await window.SaliSApp?.loadMenu();
    } else {
      window.SaliSApp?.toast(data.error || 'خطأ في الحفظ', 'error', true);
    }
  }
};

window.AdminController = AdminController;
