/**
 * SaliS Dine - Bulk Menu Importer (JSON / Excel / PDF / Image OCR) & Inline Live Editor
 */

const SAMPLE_MENU_JSON = {
  menu_version: '3.4.1',
  currency: '$',
  items: [
    {
      sku: 'BUR-001',
      category: 'Gourmet Burgers',
      category_ar: 'برجر فاخر',
      name: 'Smoked Wagyu Truffle Burger',
      name_ar: 'برجر واجيو بالكمأة المدخنة',
      description: 'Dual wagyu patties, black truffle glaze, house brioche & aged cheddar.',
      description_ar: 'شريحتين لحم واغيو، صوص كمأة سوداء وخبز بريوش محمص.',
      price: 18.5,
      prep_time: '12 min',
      tags: 'chef',
      is_available: true,
      sizes: [
        { name: 'Single Patty', name_ar: 'سنجل', price_delta: 0 },
        { name: 'Double Patty', name_ar: 'دبل', price_delta: 5 }
      ],
      addons: [
        { name: 'Extra Truffle Aioli', name_ar: 'صوص كمأة إضافي', price: 1.5 }
      ]
    },
    {
      sku: 'COF-014',
      category: 'Specialty Coffee',
      category_ar: 'قهوة مختصة',
      name: 'Americano Passion Cold Brew',
      name_ar: 'أمريكانو باشن بارد',
      description: 'Double espresso shot over cold tonic & passion fruit infusion.',
      description_ar: 'إسبريسو مزدوج مع تونيك بارد ونكهة الباشن فروت.',
      price: 5.3,
      prep_time: '4 min',
      tags: 'vegan',
      is_available: true
    }
  ]
};

const MenuImporter = {
  activeMode: 'json',
  stagingItems: null, // null = showing live DB menu; array = staging review mode
  filterCategory: 'all',
  searchQuery: '',

  init() {
    this.setMode(this.activeMode);
  },

  setMode(mode) {
    this.activeMode = mode;
    document.querySelectorAll('.importer-mode-card').forEach((card) => {
      const isSelected = card.dataset.mode === mode;
      card.classList.toggle('ring-2', isSelected);
      card.classList.toggle('ring-primary-container', isSelected);
      card.classList.toggle('bg-surface-container', isSelected);
      card.classList.toggle('bg-surface-container-low', !isSelected);
      const badge = card.querySelector('.mode-active-pill');
      if (badge) badge.classList.toggle('hidden', !isSelected);
    });

    document.querySelectorAll('.importer-drop-panel').forEach((panel) => {
      panel.classList.toggle('hidden', panel.dataset.mode !== mode);
    });
  },

  loadSampleJson() {
    const area = document.getElementById('jsonImportTextarea');
    if (area) area.value = JSON.stringify(SAMPLE_MENU_JSON, null, 2);
  },

  async previewFromJson() {
    const raw = (document.getElementById('jsonImportTextarea')?.value || '').trim();
    if (!raw) {
      window.SaliSApp?.toast('يرجى لصق كود JSON أو اختيار ملف .json أولاً', 'warn');
      return;
    }
    await this.runPreviewRequest({ mode: 'json', rawText: raw });
  },

  async preprocessMenuImage(file) {
    return new Promise((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        try {
          const scale = img.width < 1500 ? Math.min(2.2, 2000 / Math.max(1, img.width)) : Math.min(1, 2200 / img.width);
          const w = Math.round(img.width * scale);
          const h = Math.round(img.height * scale);
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, 0, 0, w, h);

          // Adaptive tile normalization: turns colored paper AND inverted white-on-black price pills into crisp black text on white
          const imgData = ctx.getImageData(0, 0, w, h);
          const d = imgData.data;
          const lum = new Uint8Array(w * h);
          for (let p = 0, i = 0; i < d.length; i += 4, p++) {
            lum[p] = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
          }

          const tile = 28;
          for (let ty = 0; ty < h; ty += tile) {
            const yEnd = Math.min(h, ty + tile);
            for (let tx = 0; tx < w; tx += tile) {
              const xEnd = Math.min(w, tx + tile);
              let sum = 0;
              let cnt = 0;
              let minL = 255;
              let maxL = 0;
              for (let y = ty; y < yEnd; y++) {
                const rowOff = y * w;
                for (let x = tx; x < xEnd; x++) {
                  const v = lum[rowOff + x];
                  sum += v;
                  if (v < minL) minL = v;
                  if (v > maxL) maxL = v;
                  cnt++;
                }
              }
              const avg = sum / Math.max(1, cnt);
              const isUniform = (maxL - minL) < 30;
              const isDarkBox = avg < 105;

              for (let y = ty; y < yEnd; y++) {
                const rowOff = y * w;
                for (let x = tx; x < xEnd; x++) {
                  const idx = (rowOff + x) * 4;
                  const v = lum[rowOff + x];
                  let out = 255;
                  if (!isUniform) {
                    if (isDarkBox) {
                      // Bright text inside dark price box -> black ink on white
                      out = v > avg + 24 ? 0 : 255;
                    } else {
                      // Dark ink on light/yellow paper -> black ink on white
                      out = v < avg - 24 ? 0 : 255;
                    }
                  }
                  d[idx] = d[idx + 1] = d[idx + 2] = out;
                }
              }
            }
          }

          ctx.putImageData(imgData, 0, 0);
          canvas.toBlob((blob) => {
            URL.revokeObjectURL(url);
            resolve(blob ? new File([blob], (file.name || 'menu') + '.png', { type: 'image/png' }) : file);
          }, 'image/png');
        } catch (_) {
          URL.revokeObjectURL(url);
          resolve(file);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(file);
      };
      img.src = url;
    });
  },

  async previewFromFiles(mode, fileList) {
    if (!fileList || fileList.length === 0) return;
    const formData = new FormData();
    formData.append('mode', mode);
    const rawFiles = Array.from(fileList);
    if (mode === 'image') {
      window.SaliSApp?.toast('جاري تحسين وضوح الصور واستخراج الأصناف...', 'info');
      for (const f of rawFiles) {
        const cleanFile = await this.preprocessMenuImage(f);
        formData.append('files', cleanFile);
      }
    } else {
      for (const f of rawFiles) {
        formData.append('files', f);
      }
    }
    await this.runPreviewFormData(formData);
  },

  async previewFromRawText() {
    const raw = (document.getElementById('extractedRawTextArea')?.value || '').trim();
    if (!raw) return;
    await this.runPreviewRequest({ mode: 'text', rawText: raw });
  },

  async runPreviewRequest(body) {
    this.setLoading(true);
    try {
      const res = await fetch('/api/menu/import/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      this.handlePreviewResponse(data);
    } catch (err) {
      window.SaliSApp?.toast('فشل تحليل الملف: ' + err.message, 'error');
    } finally {
      this.setLoading(false);
    }
  },

  async runPreviewFormData(formData) {
    this.setLoading(true);
    try {
      const res = await fetch('/api/menu/import/preview', { method: 'POST', body: formData });
      const data = await res.json();
      this.handlePreviewResponse(data);
    } catch (err) {
      window.SaliSApp?.toast('فشل تحليل الملف: ' + err.message, 'error');
    } finally {
      this.setLoading(false);
    }
  },

  handlePreviewResponse(data) {
    if (!data.success) {
      window.SaliSApp?.toast(data.error || 'تعذر قراءة الملف', 'error');
      return;
    }

    const rawBox = document.getElementById('extractedRawTextBox');
    const rawArea = document.getElementById('extractedRawTextArea');
    if (rawBox && rawArea) {
      if (data.rawText && (this.activeMode === 'pdf' || this.activeMode === 'image')) {
        rawBox.classList.remove('hidden');
        rawArea.value = data.rawText;
      } else {
        rawBox.classList.add('hidden');
      }
    }

    if (data.warnings?.length) {
      window.SaliSApp?.toast(data.warnings[0], 'info');
    }

    if (!data.items || data.items.length === 0) {
      window.SaliSApp?.toast('لم يتم العثور على أصناف واضحة بالأسعار — يمكنك تعديل النص المستخرج وإعادة التحليل.', 'warn');
      return;
    }

    this.stagingItems = data.items;
    this.filterCategory = 'all';
    this.renderTable();
    window.SaliSApp?.toast(`تم تجهيز ${data.items.length} صنف للمراجعة والتعديل قبل النشر`, 'success');
  },

  setLoading(isLoading) {
    const indicator = document.getElementById('importerStatusBadge');
    if (!indicator) return;
    if (isLoading) {
      indicator.innerHTML = '<span class="w-2 h-2 rounded-full bg-primary-container animate-pulse"></span><span>جاري قراءة وتحليل المنيو...</span>';
    } else {
      this.updateStatusHeader();
    }
  },

  updateStatusHeader() {
    const indicator = document.getElementById('importerStatusBadge');
    const stagingBar = document.getElementById('stagingPublishBar');
    if (this.stagingItems) {
      if (indicator) {
        indicator.innerHTML = `<span class="w-2 h-2 rounded-full bg-primary-container"></span><span>وضع المراجعة: ${this.stagingItems.length} صنف جاهز للتعديل والنشر</span>`;
      }
      if (stagingBar) stagingBar.classList.remove('hidden');
    } else {
      const liveCount = window.AdminController?.allProducts?.length || 0;
      if (indicator) {
        indicator.innerHTML = `<span class="w-2 h-2 rounded-full bg-secondary"></span><span>المنيو الحي الحالي (${liveCount} صنف) — تعديل مباشر فوري</span>`;
      }
      if (stagingBar) stagingBar.classList.add('hidden');
    }
  },

  cancelStaging() {
    this.stagingItems = null;
    const rawBox = document.getElementById('extractedRawTextBox');
    if (rawBox) rawBox.classList.add('hidden');
    this.renderTable();
  },

  async commitStaging() {
    if (!this.stagingItems || this.stagingItems.length === 0) return;
    const modeSel = document.getElementById('importCommitMode')?.value || 'merge';
    if (modeSel === 'replace') {
      const ok = confirm('تنبيه: اختيار "استبدال المنيو بالكامل" سيحذف الأصناف القديمة ويضع القائمة الجديدة بدلاً منها. هل تريد المتابعة؟');
      if (!ok) return;
    }

    const btn = document.getElementById('commitStagingBtn');
    if (btn) btn.disabled = true;

    try {
      const res = await fetch('/api/menu/import/commit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: this.stagingItems, mode: modeSel })
      });
      const data = await res.json();
      if (data.success) {
        window.SaliSApp?.toast(`تم نشر المنيو بنجاح! (جديد: ${data.stats.inserted} • محدّث: ${data.stats.updated})`, 'success');
        this.stagingItems = null;
        await window.AdminController?.loadAdminData();
        await window.SaliSApp?.loadMenu();
      } else {
        window.SaliSApp?.toast(data.error || 'فشل حفظ المنيو', 'error');
      }
    } catch (err) {
      window.SaliSApp?.toast('خطأ أثناء النشر: ' + err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  },

  renderTable() {
    this.updateStatusHeader();
    const tbody = document.getElementById('adminMenuTableBody');
    const pillsEl = document.getElementById('adminCategoryFilterPills');
    if (!tbody) return;

    const isStaging = Array.isArray(this.stagingItems);
    const sourceItems = isStaging ? this.stagingItems : (window.AdminController?.allProducts || []);

    // Render category filter pills
    if (pillsEl) {
      const catCounts = new Map();
      sourceItems.forEach((p) => {
        const c = p.category || 'Menu';
        const label = (p.category_ar && p.category_ar !== c) ? `${p.category_ar} (${c})` : (p.category_ar || c);
        if (!catCounts.has(c)) catCounts.set(c, { label, count: 0 });
        catCounts.get(c).count += 1;
      });
      let html = `<button type="button" onclick="MenuImporter.setCategoryFilter('all')" class="px-3 py-1.5 rounded-full text-xs font-bold shrink-0 ${this.filterCategory === 'all' ? 'bg-primary-container text-on-primary-container' : 'bg-surface-container-lowest text-on-surface-variant hover:text-on-surface'}">الكل (${sourceItems.length})</button>`;
      for (const [catName, info] of catCounts.entries()) {
        const active = this.filterCategory === catName;
        html += `<button type="button" onclick="MenuImporter.setCategoryFilter('${catName.replace(/'/g, "\\'")}')" class="px-3 py-1.5 rounded-full text-xs font-bold shrink-0 ${active ? 'bg-primary-container text-on-primary-container' : 'bg-surface-container-lowest text-on-surface-variant hover:text-on-surface'}">${escapeHtml(info.label)} (${info.count})</button>`;
      }
      pillsEl.innerHTML = html;
    }

    const normalizeSearch = (str = '') =>
      String(str || '').toLowerCase().replace(/[\u064B-\u065F]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').trim();

    const q = normalizeSearch(this.searchQuery);
    const filtered = sourceItems.map((item, idx) => ({ item, idx })).filter(({ item }) => {
      if (this.filterCategory !== 'all' && (item.category || 'Menu') !== this.filterCategory) return false;
      if (!q) return true;
      const hay = normalizeSearch(`${item.name || ''} ${item.name_ar || ''} ${item.sku || ''} ${item.category || ''} ${item.category_ar || ''} ${item.description || ''} ${item.description_ar || ''}`);
      return hay.includes(q);
    });

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="p-8 text-center text-on-surface-variant text-sm">لا توجد أطباق مطابقة. يمكنك إضافة طبق جديد أو استيراد ملف منيو كامل.</td></tr>`;
      return;
    }

    const frag = document.createDocumentFragment();
    const categoriesList = window.AdminController?.allCategories || [];

    for (const { item, idx } of filtered) {
      const tr = document.createElement('tr');
      tr.className = `hover:bg-surface-container-high/40 transition-colors ${item.is_available === 0 ? 'opacity-70' : ''}`;

      const optionsGroupsCount = Array.isArray(item.options) ? item.options.length : 0;
      const sizesCount = item.sizes?.length || 0;
      const addonsCount = item.addons?.length || 0;
      const hasRealImg = Boolean(item.image_url && !String(item.image_url).includes('dish_placeholder.svg'));

      const catCellHtml = isStaging
        ? `<input type="text" value="${escapeAttr(item.category || '')}" onchange="MenuImporter.updateStagingField(${idx}, 'category', this.value)" class="w-32 px-2 py-1 rounded-lg bg-surface-container-lowest text-on-surface text-xs hairline"/>`
        : `<select onchange="MenuImporter.inlinePatch(${item.id}, 'category_id', Number(this.value))" class="px-2 py-1 rounded-lg bg-surface-container-lowest text-on-surface text-xs hairline max-w-[140px]">
            ${categoriesList.map((c) => `<option value="${c.id}" ${c.id === item.category_id ? 'selected' : ''}>${escapeHtml(c.name_ar || c.name)}</option>`).join('')}
           </select>`;

      const priceHandler = isStaging
        ? `MenuImporter.updateStagingField(${idx}, 'price', parseFloat(this.value)||0)`
        : `MenuImporter.inlinePatch(${item.id}, 'price', parseFloat(this.value)||0)`;

      const titleEnHandler = isStaging
        ? `MenuImporter.updateStagingField(${idx}, 'name', this.value)`
        : `MenuImporter.inlinePatch(${item.id}, 'name', this.value)`;

      const titleArHandler = isStaging
        ? `MenuImporter.updateStagingField(${idx}, 'name_ar', this.value)`
        : `MenuImporter.inlinePatch(${item.id}, 'name_ar', this.value)`;

      const toggleHandler = isStaging
        ? `MenuImporter.toggleStagingStock(${idx})`
        : `MenuImporter.toggleLiveStock(${item.id})`;

      const isAvail = item.is_available === 1 || item.is_available === true;

      tr.innerHTML = `
        <td class="p-3">
          <label class="relative w-12 h-12 rounded-xl overflow-hidden bg-surface-container block cursor-pointer group shrink-0 hairline border-dashed">
            ${hasRealImg ? `
              <img src="${escapeAttr(item.image_url)}" onerror="this.remove()" class="w-full h-full object-cover ${!isAvail ? 'grayscale' : ''}" loading="lazy"/>
              <span class="absolute inset-0 bg-surface/70 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                <span class="material-symbols-outlined text-[16px] text-on-surface">photo_camera</span>
              </span>
            ` : `
              <span class="w-full h-full flex flex-col items-center justify-center text-primary group-hover:bg-primary-container/15 transition-colors">
                <span class="material-symbols-outlined text-[17px]">add_a_photo</span>
              </span>
            `}
            <input type="file" accept="image/*" class="hidden" onchange="MenuImporter.uploadRowPhoto(${isStaging ? idx : item.id}, ${isStaging}, this.files[0])"/>
          </label>
        </td>
        <td class="p-3 min-w-[210px] space-y-1">
          <input type="text" value="${escapeAttr(item.name || '')}" onchange="${titleEnHandler}" placeholder="Dish Name EN" class="w-full px-2 py-1 rounded-lg bg-transparent hover:bg-surface-container-lowest focus:bg-surface-container-lowest text-on-surface font-bold text-xs outline-none"/>
          <input type="text" dir="rtl" value="${escapeAttr(item.name_ar || '')}" onchange="${titleArHandler}" placeholder="الاسم بالعربي" class="w-full px-2 py-1 rounded-lg bg-transparent hover:bg-surface-container-lowest focus:bg-surface-container-lowest text-on-surface-variant text-xs outline-none"/>
        </td>
        <td class="p-3">${catCellHtml}</td>
        <td class="p-3">
          <input type="number" step="0.5" min="0" value="${Number(item.price || 0).toFixed(2)}" onchange="${priceHandler}" class="w-24 px-2.5 py-1.5 rounded-lg bg-surface-container-lowest text-primary font-bold text-xs tabular-nums hairline text-center"/>
        </td>
        <td class="p-3 text-xs text-on-surface-variant whitespace-nowrap">
          ${optionsGroupsCount > 0
            ? `<span class="px-2 py-0.5 rounded bg-primary-container/15 text-primary font-bold">${optionsGroupsCount} مجموعات اختيارات</span>`
            : (sizesCount > 0 || addonsCount > 0
              ? `<span class="px-2 py-0.5 rounded bg-surface-container-high">${sizesCount} أحجام</span><span class="px-2 py-0.5 rounded bg-surface-container-high ms-1">${addonsCount} إضافات</span>`
              : `<span class="opacity-60">سعر مباشر</span>`)}
        </td>
        <td class="p-3 text-center">
          <button type="button" onclick="${toggleHandler}" class="px-3 py-1 rounded-full text-[11px] font-bold transition-colors ${isAvail ? 'bg-secondary/15 text-secondary' : 'bg-error-container/40 text-error'}">
            ${isAvail ? '✓ متوفر' : '✕ 86 نفد'}
          </button>
        </td>
        <td class="p-3 text-end whitespace-nowrap">
          <div class="inline-flex items-center gap-1">
            ${!isStaging ? `
              <button type="button" onclick="AdminController.openDishModal(${item.id})" class="p-1.5 rounded-lg hover:bg-surface-container-high text-on-surface-variant hover:text-primary" title="تعديل كامل">
                <span class="material-symbols-outlined text-[18px]">tune</span>
              </button>
              <button type="button" onclick="MenuImporter.duplicateLive(${item.id})" class="p-1.5 rounded-lg hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface" title="نسخ">
                <span class="material-symbols-outlined text-[18px]">content_copy</span>
              </button>
              <button type="button" onclick="MenuImporter.deleteLive(${item.id})" class="p-1.5 rounded-lg hover:bg-surface-container-high text-on-surface-variant hover:text-error" title="حذف">
                <span class="material-symbols-outlined text-[18px]">delete</span>
              </button>
            ` : `
              <button type="button" onclick="MenuImporter.removeStagingRow(${idx})" class="p-1.5 rounded-lg hover:bg-surface-container-high text-error" title="إزالة من المعاينة">
                <span class="material-symbols-outlined text-[18px]">delete</span>
              </button>
            `}
          </div>
        </td>
      `;
      frag.appendChild(tr);
    }

    tbody.innerHTML = '';
    tbody.appendChild(frag);
  },

  setCategoryFilter(cat) {
    this.filterCategory = cat;
    this.renderTable();
  },

  setSearchQuery(q) {
    this.searchQuery = q;
    this.renderTable();
  },

  updateStagingField(idx, field, value) {
    if (this.stagingItems && this.stagingItems[idx]) {
      this.stagingItems[idx][field] = value;
      if (field === 'category') this.stagingItems[idx].category_ar = value;
    }
  },

  toggleStagingStock(idx) {
    if (!this.stagingItems?.[idx]) return;
    this.stagingItems[idx].is_available = this.stagingItems[idx].is_available ? 0 : 1;
    this.renderTable();
  },

  removeStagingRow(idx) {
    if (!this.stagingItems) return;
    this.stagingItems.splice(idx, 1);
    this.renderTable();
  },

  async inlinePatch(id, field, value) {
    try {
      const res = await fetch(`/api/products/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: value })
      });
      const data = await res.json();
      if (data.success) {
        window.SaliSApp?.toast('تم التحديث الفوري ✓', 'success');
        await window.AdminController?.loadAdminData(false);
        await window.SaliSApp?.loadMenu();
      }
    } catch (err) {
      window.SaliSApp?.toast('فشل التحديث: ' + err.message, 'error');
    }
  },

  async toggleLiveStock(id) {
    await fetch(`/api/products/${id}/toggle-stock`, { method: 'PATCH' });
    await window.AdminController?.loadAdminData();
    await window.SaliSApp?.loadMenu();
  },

  async duplicateLive(id) {
    await fetch(`/api/products/${id}/duplicate`, { method: 'POST' });
    window.SaliSApp?.toast('تم نسخ الطبق بنجاح', 'success');
    await window.AdminController?.loadAdminData();
    await window.SaliSApp?.loadMenu();
  },

  async deleteLive(id) {
    if (!confirm('حذف هذا الطبق نهائياً من المنيو؟')) return;
    await fetch(`/api/products/${id}`, { method: 'DELETE' });
    await window.AdminController?.loadAdminData();
    await window.SaliSApp?.loadMenu();
  },

  async uploadRowPhoto(idOrIdx, isStaging, file) {
    if (!file) return;
    const fd = new FormData();
    fd.append('image', file);
    try {
      const res = await fetch('/api/upload-image', { method: 'POST', body: fd });
      const data = await res.json();
      if (!data.success) return;
      if (isStaging) {
        this.stagingItems[idOrIdx].image_url = data.image_url;
        this.renderTable();
      } else {
        await this.inlinePatch(idOrIdx, 'image_url', data.image_url);
        await window.AdminController?.loadAdminData();
      }
    } catch (err) {
      window.SaliSApp?.toast('فشل رفع الصورة: ' + err.message, 'error');
    }
  },

  async bulkImportImages(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    const isStaging = Array.isArray(this.stagingItems);
    const targets = isStaging ? this.stagingItems : (window.AdminController?.allProducts || []);
    if (!targets.length) {
      window.SaliSApp?.toast('يرجى إضافة أو استيراد أصناف المنيو أولاً قبل ربط الصور', 'warn');
      return;
    }

    const norm = (s = '') =>
      String(s || '')
        .toLowerCase()
        .replace(/\.[a-z0-9]{2,5}$/i, '')
        .replace(/[_\-.,()]+/g, ' ')
        .replace(/[\u064B-\u065F]/g, '')
        .replace(/[أإآ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي')
        .replace(/\s+/g, ' ')
        .trim();

    window.SaliSApp?.toast(`جاري رفع ومطابقة ${files.length} صورة للمنيو...`, 'info');
    let matchedCount = 0;
    let unmatchedFiles = [];

    for (const file of files) {
      const fKey = norm(file.name);
      const fTokens = fKey.split(' ').filter((w) => w.length >= 2);
      if (!fKey) continue;

      const matchedProducts = [];
      for (const p of targets) {
        const skuKey = norm(p.sku || '');
        const arKey = norm(p.name_ar || '');
        const enKey = norm(p.name || '');

        if (skuKey && (fKey === skuKey || fKey.includes(skuKey))) {
          matchedProducts.push({ p, score: 1000 });
        } else if ((arKey && fKey === arKey) || (enKey && fKey === enKey)) {
          matchedProducts.push({ p, score: 900 });
        } else {
          const hay = `${arKey} ${enKey}`;
          let hits = 0;
          for (const t of fTokens) {
            if (hay.includes(t)) hits++;
          }
          if (hits > 0 && hits >= Math.min(2, fTokens.length)) {
            matchedProducts.push({ p, score: hits * 10 });
          }
        }
      }

      if (matchedProducts.length === 0) {
        unmatchedFiles.push(file.name);
        continue;
      }

      // Upload image once and attach to highest-scoring match (or all strong exact keyword matches)
      matchedProducts.sort((a, b) => b.score - a.score);
      const topScore = matchedProducts[0].score;
      const winners = topScore >= 900 ? [matchedProducts[0]] : matchedProducts.filter((m) => m.score === topScore);

      try {
        const fd = new FormData();
        fd.append('image', file);
        const upRes = await fetch('/api/upload-image', { method: 'POST', body: fd });
        const upData = await upRes.json();
        if (!upData.success || !upData.image_url) continue;

        for (const w of winners) {
          if (isStaging) {
            w.p.image_url = upData.image_url;
          } else {
            await fetch(`/api/products/${w.p.id}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ image_url: upData.image_url })
            });
          }
          matchedCount++;
        }
      } catch (_) {}
    }

    if (isStaging) {
      this.renderTable();
    } else {
      await window.AdminController?.loadAdminData(false);
      await window.SaliSApp?.loadMenu();
    }

    const msg = `✓ تم ربط ${matchedCount} صنف بالصور بنجاح${unmatchedFiles.length ? ` • لم تتطابق: ${unmatchedFiles.slice(0, 3).join('، ')}` : ''}`;
    window.SaliSApp?.toast(msg, matchedCount > 0 ? 'success' : 'warn');
  }
};

function escapeHtml(s = '') {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function escapeAttr(s = '') {
  return escapeHtml(s).replace(/"/g, '&quot;');
}

window.MenuImporter = MenuImporter;

