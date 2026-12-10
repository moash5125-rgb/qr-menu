/**
 * SaliS Dine Theme, Adaptive Color Contrast, Palette Extractor & Crystal Glass Engine
 */
function parseHexRgb(hex) {
  if (!hex || typeof hex !== 'string') return null;
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  const n = parseInt(full, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHex({ r, g, b }) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return '#' + [clamp(r), clamp(g), clamp(b)].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
}

function rgbTriplet({ r, g, b }) {
  return `${Math.round(r)} ${Math.round(g)} ${Math.round(b)}`;
}

function relativeLuminance({ r, g, b }) {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function mixRgb(rgb, targetRgb, ratio) {
  return {
    r: rgb.r + (targetRgb.r - rgb.r) * ratio,
    g: rgb.g + (targetRgb.g - rgb.g) * ratio,
    b: rgb.b + (targetRgb.b - rgb.b) * ratio
  };
}

function colorDistance(a, b) {
  return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
}

const ThemeEngine = {
  theme: localStorage.getItem('rest_theme') || (() => {
    try {
      const cs = JSON.parse(localStorage.getItem('salis_cached_settings') || '{}');
      if (cs?.default_theme === 'light' || cs?.default_theme === 'dark') return cs.default_theme;
    } catch (_) {}
    return 'dark';
  })(),
  settings: {},
  _loadedFonts: new Set(['Cairo']),
  _syncChannel: typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('salis_theme_sync') : null,
  _transTimer: null,
  _lastCartSig: '',

  _suppressTransitions() {
    const root = document.documentElement;
    root.classList.add('salis-theme-switching');
    clearTimeout(this._transTimer);
    requestAnimationFrame(() => {
      this._transTimer = setTimeout(() => {
        root.classList.remove('salis-theme-switching');
      }, 45);
    });
  },

  ensureFontLoaded(fontFamily) {
    const clean = String(fontFamily || '').trim();
    if (!clean || this._loadedFonts.has(clean)) return;
    const allowed = ['Tajawal', 'Almarai', 'Alexandria', 'Plus Jakarta Sans'];
    if (!allowed.includes(clean)) return;
    this._loadedFonts.add(clean);
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(clean)}:wght@400;600;700;800&display=swap`;
    document.head.appendChild(link);
  },

  async init() {
    // Instant 0ms Cache Load (Stale-While-Revalidate) for Zero-Lag Startup
    try {
      const cached = localStorage.getItem('salis_cached_settings');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && typeof parsed === 'object') {
          this.settings = parsed;
          if (!localStorage.getItem('rest_theme') && (parsed.default_theme === 'light' || parsed.default_theme === 'dark')) {
            this.theme = parsed.default_theme;
          }
          this.applyTheme(this.theme, { broadcast: false });
          this.applyBrandingSettings(parsed, { broadcast: false });
        } else {
          this.applyTheme(this.theme, { broadcast: false });
        }
      } else {
        this.applyTheme(this.theme, { broadcast: false });
      }
    } catch (_) {
      this.applyTheme(this.theme, { broadcast: false });
    }

    await this.refreshSettings();
    this.bindButtons();

    window.addEventListener('storage', (e) => {
      if (e.key === 'rest_theme' && e.newValue && e.newValue !== this.theme) {
        this.applyTheme(e.newValue, { broadcast: false });
      } else if (e.key === 'salis_cached_settings' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (parsed && typeof parsed === 'object') {
            this.applyBrandingSettings(parsed, { broadcast: false, applyServerTheme: true });
            window.SaliSApp?.handleLiveSettingsSync?.(parsed);
          }
        } catch (_) {}
      }
    });

    if (this._syncChannel) {
      this._syncChannel.addEventListener('message', (e) => {
        const msg = e?.data;
        if (!msg) return;
        if (msg.type === 'theme' && msg.theme && msg.theme !== this.theme) {
          localStorage.setItem('rest_theme', msg.theme);
          this.applyTheme(msg.theme, { broadcast: false });
        } else if (msg.type === 'settings' && msg.settings) {
          this.applyBrandingSettings(msg.settings, { broadcast: false, applyServerTheme: true });
          window.SaliSApp?.handleLiveSettingsSync?.(msg.settings);
        }
      });
    }
  },

  isGlassMode() {
    const mode = this.settings?.ui_style_mode;
    if (mode === 'solid') return false;
    if (mode === 'glass') return true;
    return !document.documentElement.classList.contains('solid-ui');
  },

  _syncServerThemeDefault(settings) {
    const srvTheme = settings?.default_theme;
    if (srvTheme !== 'light' && srvTheme !== 'dark') return;
    const lastSeen = localStorage.getItem('salis_last_server_theme');
    if (srvTheme !== lastSeen) {
      localStorage.setItem('salis_last_server_theme', srvTheme);
      if (srvTheme !== this.theme) {
        localStorage.setItem('rest_theme', srvTheme);
        this.applyTheme(srvTheme, { broadcast: false });
      }
    }
  },

  async refreshSettings() {
    try {
      const prevJson = JSON.stringify(this.settings || {});
      const res = await fetch('/api/settings', { cache: 'no-store' });
      const data = await res.json();
      if (data.success && data.settings) {
        const merged = { ...this.settings, ...data.settings };
        const nextJson = JSON.stringify(merged);
        this._syncServerThemeDefault(merged);
        if (nextJson === prevJson && Object.keys(this.settings || {}).length > 0) {
          return; // Skip redundant CSS/DOM re-apply when settings haven't changed
        }
        this.settings = merged;
        try {
          localStorage.setItem('salis_cached_settings', nextJson);
        } catch (_) {}
        this.applyBrandingSettings(this.settings, { broadcast: false });
        window.dispatchEvent(new CustomEvent('settingsLoaded', { detail: data }));
      }
    } catch (e) {
      console.warn('[ThemeEngine] Offline/default theme active:', e.message);
    }
  },

  toggleTheme() {
    this.theme = this.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('rest_theme', this.theme);
    this.applyTheme(this.theme);
  },

  applyTheme(theme, opts = {}) {
    const nextTheme = theme === 'light' ? 'light' : 'dark';
    const root = document.documentElement;
    const isDark = nextTheme === 'dark';
    const wasDark = root.classList.contains('dark');
    this.theme = nextTheme;

    if (wasDark !== isDark) {
      this._suppressTransitions();
    }

    root.classList.toggle('dark', isDark);

    document.querySelectorAll('#themeToggleIcon, #sidebarThemeIcon, .theme-icon').forEach((icon) => {
      icon.textContent = isDark ? 'light_mode' : 'dark_mode';
    });

    let metaTheme = document.querySelector('meta[name="theme-color"]');
    if (!metaTheme) {
      metaTheme = document.createElement('meta');
      metaTheme.name = 'theme-color';
      document.head.appendChild(metaTheme);
    }
    metaTheme.content = isDark ? '#0C1016' : '#EEF2F7';

    // Re-apply adaptive brand colors for the new light/dark contrast rules
    if (this.settings && (this.settings.primary_color || this.settings.secondary_color)) {
      this.applyAdaptiveColors(this.settings.primary_color, this.settings.secondary_color);
    }
    this.applyVisualSurfaceMode(this.settings);

    if (opts.broadcast !== false && this._syncChannel) {
      try { this._syncChannel.postMessage({ type: 'theme', theme: this.theme }); } catch (_) {}
    }

    window.dispatchEvent(new CustomEvent('themeChanged', { detail: { theme: this.theme } }));
  },

  /**
   * Adapts Primary & Secondary brand colors dynamically across BOTH Light and Dark modes
   * so buttons, text prices, and badges remain crisp and high-contrast without washing out.
   */
  applyAdaptiveColors(primaryHex, secondaryHex) {
    const root = document.documentElement;
    const isDark = this.theme === 'dark';

    const pRgb = parseHexRgb(primaryHex || '#FF7A00');
    if (pRgb) {
      const lum = relativeLuminance(pRgb);
      // Button container keeps the authentic brand hue
      root.style.setProperty('--salis-primary-container', rgbTriplet(pRgb));
      root.style.setProperty('--salis-tertiary-container', rgbTriplet(mixRgb(pRgb, { r: 255, g: 255, b: 255 }, 0.1)));
      // Contrast text inside primary buttons
      root.style.setProperty('--salis-on-primary-container', lum > 0.62 ? '15 23 42' : '255 255 255');
      root.style.setProperty('--salis-on-primary', lum > 0.62 ? '15 23 42' : '255 255 255');

      // Primary text/icon color adapted to current background mode
      let textAccent = pRgb;
      if (!isDark && lum > 0.56) {
        textAccent = mixRgb(pRgb, { r: 15, g: 23, b: 42 }, 0.36); // darken bright hues on white cards
      } else if (isDark && lum < 0.34) {
        textAccent = mixRgb(pRgb, { r: 255, g: 255, b: 255 }, 0.42); // brighten deep hues on obsidian cards
      }
      root.style.setProperty('--salis-primary', rgbTriplet(textAccent));
    }

    const sRgb = parseHexRgb(secondaryHex || '#4EDEA3');
    if (sRgb) {
      const sLum = relativeLuminance(sRgb);
      root.style.setProperty('--salis-secondary-container', rgbTriplet(sRgb));
      root.style.setProperty('--salis-on-secondary', sLum > 0.6 ? '15 23 42' : '255 255 255');

      let secAccent = sRgb;
      if (!isDark && sLum > 0.55) {
        secAccent = mixRgb(sRgb, { r: 6, g: 78, b: 59 }, 0.48); // rich emerald readability in light mode
      } else if (isDark && sLum < 0.32) {
        secAccent = mixRgb(sRgb, { r: 255, g: 255, b: 255 }, 0.38);
      }
      root.style.setProperty('--salis-secondary', rgbTriplet(secAccent));
    }
  },

  /**
   * Switches cleanly between Classic Solid & Ethanol-style Crystal Glass + Fixed Background
   */
  applyVisualSurfaceMode(settings = {}) {
    const s = (settings && Object.keys(settings).length) ? settings : (this.settings || {});
    const root = document.documentElement;
    const isGlass = (s.ui_style_mode ?? 'glass') !== 'solid';
    const isDark = this.theme === 'dark';
    const wasGlass = root.classList.contains('glass-ui');

    if (wasGlass !== isGlass) {
      this._suppressTransitions();
    }

    root.classList.toggle('glass-ui', isGlass);
    root.classList.toggle('solid-ui', !isGlass);

    const parsedAlpha = parseFloat(s.glass_opacity);
    const alpha = Number.isFinite(parsedAlpha) ? Math.min(0.85, Math.max(0.00, parsedAlpha)) : 0.22;
    const tileAlpha = Math.min(0.90, Number((alpha + 0.05).toFixed(2)));
    const parsedCartAlpha = parseFloat(s.cart_opacity);
    const cartAlpha = Number.isFinite(parsedCartAlpha) ? Math.min(0.98, Math.max(0.05, parsedCartAlpha)) : 0.55;
    const parsedBlur = parseInt(s.glass_blur, 10);
    const blur = Number.isFinite(parsedBlur) ? Math.min(24, Math.max(0, parsedBlur)) : 10;
    const parsedDim = parseFloat(s.bg_dim);
    const dim = Number.isFinite(parsedDim) ? Math.min(0.75, Math.max(0, parsedDim)) : 0.20;

    root.classList.toggle('glass-no-blur', !isGlass || blur <= 0);

    root.style.setProperty('--salis-glass-alpha', String(alpha));
    root.style.setProperty('--salis-glass-tile-alpha', String(tileAlpha));
    root.style.setProperty('--salis-cart-alpha', String(cartAlpha));
    root.style.setProperty('--salis-glass-blur', `${blur}px`);
    root.style.setProperty('--salis-bg-dim', String(dim));

    // Dynamic Typography Family, Scale (80-130%), Light/Dark Color & Neutral Contrast (Zero Neon)
    const fontFamily = (s.font_family || 'Cairo').trim();
    this.ensureFontLoaded(fontFamily);
    const scaleNum = Math.min(130, Math.max(80, parseInt(s.font_scale ?? '100', 10) || 100));
    const rawContrast = s.font_contrast !== undefined && s.font_contrast !== '' ? s.font_contrast : (s.font_glow ?? '65');
    const contrastNum = Math.min(100, Math.max(0, parseInt(rawContrast, 10) || 0));

    const modeColorRaw = isDark
      ? (s.font_color_dark || (s.font_color && s.font_color !== 'auto' ? s.font_color : '#FFFFFF'))
      : (s.font_color_light || (s.font_color && s.font_color !== 'auto' ? s.font_color : '#000000'));
    const modeColor = String(modeColorRaw || (isDark ? '#FFFFFF' : '#000000')).trim();

    root.style.setProperty('--salis-font-family', `'${fontFamily}'`);
    root.style.setProperty('--salis-font-scale', String(scaleNum / 100));

    let textIsBright = isDark;
    if (modeColor !== 'auto') {
      const customRgb = parseHexRgb(modeColor);
      if (customRgb) {
        const lum = relativeLuminance(customRgb);
        textIsBright = lum > 0.45;
        root.style.setProperty('--salis-on-surface', rgbTriplet(customRgb));
        const variantTarget = textIsBright ? { r: 226, g: 232, b: 240 } : { r: 51, g: 65, b: 85 };
        root.style.setProperty('--salis-on-surface-variant', rgbTriplet(mixRgb(customRgb, variantTarget, 0.25)));
      }
    } else {
      root.style.removeProperty('--salis-on-surface');
      root.style.removeProperty('--salis-on-surface-variant');
    }

    if (contrastNum === 0) {
      root.style.setProperty('--salis-text-crisp', 'none');
    } else {
      const ratio = contrastNum / 100;
      const haloAlpha = Number((0.25 + ratio * 0.70).toFixed(2));
      const blur = Math.max(1, Math.round(1 + ratio * 4));
      if (textIsBright) {
        // Pure neutral dark backing shadow (Ethanol style — zero neon)
        root.style.setProperty(
          '--salis-text-crisp',
          `0 1px 2px rgba(0, 0, 0, ${haloAlpha}), 0 2px ${blur}px rgba(0, 0, 0, ${Number((haloAlpha * 0.75).toFixed(2))})`
        );
      } else {
        // Subtle clean white backing for dark/black text on glass (zero thick white halo)
        root.style.setProperty(
          '--salis-text-crisp',
          `0 1px 2px rgba(255, 255, 255, ${Number((haloAlpha * 0.65).toFixed(2))})`
        );
      }
    }

    const stage = document.getElementById('salisBgStage');
    const stickyStage = document.getElementById('journeyStickyStage');
    const journeyImgs = [
      document.getElementById('journeyImgStreet'),
      document.getElementById('journeyImgBoardwalk'),
      document.getElementById('journeyImgFacade')
    ].filter(Boolean);
    const ambientImg = document.getElementById('salisBgAmbient');
    const bgImg = document.getElementById('salisBgImage');
    const customWrap = document.getElementById('salisBgCustomWrap');
    const vignetteLayer = document.getElementById('salisBgVignette');
    const dimLayer = document.getElementById('salisBgDimLayer');
    const fitMode = (s.bg_fit_mode || 'cover') === 'fit' ? 'fit' : 'cover';
    const isFit = fitMode === 'fit';
    const targetUrl = (s.bg_image_url || '').trim();
    const heroPreset = s.hero_preset || 'dahab';
    const useCustomBg = isGlass && s.bg_use_custom === '1' && Boolean(targetUrl);
    const isThreeLive = isGlass && heroPreset === 'three_live';
    const isCustomHeroPhotos = isGlass && heroPreset === 'custom_photos';
    const showLegacyCustom = useCustomBg && heroPreset === 'dahab';

    const DAHAB_DEFAULTS = [
      { id: 'journeyImgStreet', desk: '/images/dahab_desk_1.jpg', mob: '/images/dahab_mob_1.jpg' },
      { id: 'journeyImgBoardwalk', desk: '/images/dahab_desk_2.jpg', mob: '/images/dahab_mob_2.jpg' },
      { id: 'journeyImgFacade', desk: '/images/dahab_desk_3_yum.jpg', mob: '/images/dahab_mob_3_yum.jpg' }
    ];
    const customStageUrls = [
      (s.hero_img_1 || '').trim() || targetUrl || DAHAB_DEFAULTS[0].desk,
      (s.hero_img_2 || '').trim() || (s.hero_img_1 || '').trim() || targetUrl || DAHAB_DEFAULTS[1].desk,
      (s.hero_img_3 || '').trim() || (s.hero_img_2 || '').trim() || (s.hero_img_1 || '').trim() || targetUrl || DAHAB_DEFAULTS[2].desk
    ];

    DAHAB_DEFAULTS.forEach((def, idx) => {
      const pic = document.getElementById(def.id);
      if (!pic) return;
      const srcEl = pic.querySelector('source');
      const imgEl = pic.querySelector('img');
      const nextDesk = isCustomHeroPhotos ? customStageUrls[idx] : def.desk;
      const nextMob = isCustomHeroPhotos ? customStageUrls[idx] : def.mob;
      if (srcEl && srcEl.getAttribute('srcset') !== nextDesk) srcEl.setAttribute('srcset', nextDesk);
      if (imgEl && imgEl.getAttribute('src') !== nextMob) imgEl.setAttribute('src', nextMob);
    });

    if (stage) {
      // Solid Mode removes background photography completely; Glass Mode displays the stage
      stage.classList.toggle('hidden', !isGlass);
    }
    if (!isGlass) {
      if (stickyStage) stickyStage.style.visibility = '';
      if (customWrap) {
        customWrap.classList.add('hidden');
        customWrap.dataset.hasCustomBg = '0';
        customWrap.style.opacity = '';
      }
      journeyImgs.forEach((el) => {
        el.style.transform = '';
        el.style.opacity = '';
      });
    } else {
      const hidePictures = showLegacyCustom || isThreeLive;
      journeyImgs.forEach((el, idx) => {
        el.classList.toggle('hidden', hidePictures);
        el.style.transform = '';
        if (hidePictures) {
          el.style.opacity = '0';
        } else {
          el.style.opacity = idx === 0 ? '1' : '0';
        }
      });
      if (customWrap) {
        customWrap.classList.toggle('hidden', !showLegacyCustom);
        customWrap.dataset.hasCustomBg = showLegacyCustom ? '1' : '0';
        customWrap.style.opacity = showLegacyCustom ? '1' : '';
      }
      if (stickyStage) stickyStage.style.visibility = showLegacyCustom ? '' : 'visible';
      if (bgImg && targetUrl) {
        if (bgImg.getAttribute('src') !== targetUrl) {
          bgImg.setAttribute('src', targetUrl);
        }
        bgImg.classList.toggle('object-contain', isFit);
        bgImg.classList.toggle('bg-fit-feather', isFit);
        bgImg.classList.toggle('object-cover', !isFit);
      }
      if (ambientImg && targetUrl) {
        if (ambientImg.getAttribute('src') !== targetUrl) {
          ambientImg.setAttribute('src', targetUrl);
        }
        ambientImg.classList.toggle('hidden', !isFit);
      }
    }
    if (vignetteLayer) {
      vignetteLayer.className = `absolute inset-0 ${isDark ? 'salis-vignette-dark' : 'salis-vignette-light'}`;
      vignetteLayer.style.opacity = String(isDark ? Math.max(0.18, dim) : Math.max(0.08, dim * 0.45));
    }
    if (dimLayer) {
      dimLayer.style.backgroundColor = isDark ? '#020617' : '#F8FAFC';
      dimLayer.style.opacity = String(isDark ? Math.max(0.08, dim * 0.55) : Math.max(0.04, dim * 0.30));
    }

    // Configure optional WebGL Three.js layer behind dimLayer (auto-pauses on Solid or non-menu)
    window.SalisThreeStage?.configure?.(s, window.SaliSApp?.currentView || 'menu');

    // Toggle hero scrollytelling stage visibility cleanly based on Solid vs Glass & Hero Preset
    window.SaliSApp?.syncHeroModeVisibility?.();

    // Solid Mode Harmonious Gradient Studio + Soft Image-Free Card Palettes
    const solidGradOn = s.solid_bg_gradient_enabled !== '0';
    const baseRgb = isDark ? { r: 12, g: 16, b: 22 } : { r: 241, g: 245, b: 249 };
    const cardBaseRgb = isDark ? { r: 20, g: 25, b: 33 } : { r: 255, g: 255, b: 255 };
    const gStartRgb = parseHexRgb(s.bg_grad_start || s.primary_color || '#FF7A00') || { r: 255, g: 122, b: 0 };
    const gEndRgb = parseHexRgb(s.bg_grad_end || s.secondary_color || '#4EDEA3') || { r: 78, g: 222, b: 163 };
    const angle = Math.min(360, Math.max(0, parseInt(s.bg_grad_angle ?? '135', 10) || 135));
    const intensityPct = Math.min(60, Math.max(0, parseInt(s.bg_grad_intensity ?? '16', 10) || 0));
    const cardTintPct = Math.min(40, Math.max(0, parseInt(s.card_tint_strength ?? '14', 10) || 0));

    if (!isGlass && solidGradOn && intensityPct > 0) {
      const mixRatio = (intensityPct / 100) * (isDark ? 0.42 : 0.36);
      const stop1 = rgbToHex(mixRgb(baseRgb, gStartRgb, mixRatio));
      const stopMid = rgbToHex(mixRgb(baseRgb, mixRgb(gStartRgb, gEndRgb, 0.5), mixRatio * 0.45));
      const stop2 = rgbToHex(mixRgb(baseRgb, gEndRgb, mixRatio));
      root.style.setProperty('--salis-solid-bg', `linear-gradient(${angle}deg, ${stop1} 0%, ${stopMid} 52%, ${stop2} 100%)`);
    } else {
      root.style.setProperty('--salis-solid-bg', 'none');
    }

    const cardRatio = (cardTintPct / 100) * (isDark ? 0.34 : 0.24);
    const c1Top = rgbToHex(mixRgb(cardBaseRgb, gStartRgb, cardRatio));
    const c1Bot = rgbToHex(mixRgb(cardBaseRgb, gEndRgb, cardRatio * 0.45));
    const c2Top = rgbToHex(mixRgb(cardBaseRgb, gEndRgb, cardRatio));
    const c2Bot = rgbToHex(mixRgb(cardBaseRgb, gStartRgb, cardRatio * 0.45));
    root.style.setProperty('--salis-card-soft-bg', `linear-gradient(155deg, ${c1Top} 0%, ${rgbToHex(cardBaseRgb)} 62%, ${c1Bot} 100%)`);
    root.style.setProperty('--salis-card-soft-bg-alt', `linear-gradient(155deg, ${c2Top} 0%, ${rgbToHex(cardBaseRgb)} 62%, ${c2Bot} 100%)`);
    const borderRgb = mixRgb(cardBaseRgb, gStartRgb, Math.max(0.14, cardRatio * 1.45));
    root.style.setProperty('--salis-card-soft-border', `rgba(${Math.round(borderRgb.r)}, ${Math.round(borderRgb.g)}, ${Math.round(borderRgb.b)}, ${isDark ? 0.42 : 0.68})`);
  },

  applyLanguageBranding() {
    const s = this.settings || {};
    const isAr = (window.I18N && window.I18N.currentLang === 'ar') || document.documentElement.dir === 'rtl';
    const brandName = (isAr && s.restaurant_name_ar)
      ? s.restaurant_name_ar
      : (s.restaurant_name || 'SaliS Dine');
    const tagline = (isAr && s.tagline_ar)
      ? s.tagline_ar
      : (s.tagline || 'Smart QR Dine-In');

    document.querySelectorAll('.brand-name').forEach((el) => {
      el.textContent = brandName;
    });
    document.querySelectorAll('.brand-tagline').forEach((el) => {
      el.textContent = tagline;
    });
    document.title = `${brandName} — Smart QR & Operations`;
    this.syncHeroStoryCopy(s, isAr, brandName, tagline);
    window.SaliSApp?.renderTaglineReveal?.();
  },

  syncHeroStoryCopy(s = {}, isAr = true, brandName = '', tagline = '') {
    const preset = s.hero_preset || 'dahab';
    const slots = [
      { idx: 1, cardId: 'journeyCardStreet', defTitleKey: 'story1_title', defDescKey: 'story1_desc' },
      { idx: 2, cardId: 'journeyCardBoardwalk', defTitleKey: 'story2_title', defDescKey: 'story2_desc' },
      { idx: 3, cardId: 'journeyCardFacade', defTitleKey: 'story3_title', defDescKey: 'story3_desc' }
    ];
    slots.forEach(({ idx, cardId, defTitleKey, defDescKey }) => {
      const card = document.getElementById(cardId);
      if (!card) return;
      const hEl = card.querySelector('h1, h2');
      const pEl = card.querySelector('p');
      if (preset === 'dahab') {
        if (hEl && window.I18N?.t) hEl.textContent = window.I18N.t(defTitleKey);
        if (pEl && window.I18N?.t) pEl.textContent = window.I18N.t(defDescKey);
        return;
      }
      const customT = isAr
        ? (s[`hero_story${idx}_title_ar`] || s[`hero_story${idx}_title_en`] || '').trim()
        : (s[`hero_story${idx}_title_en`] || s[`hero_story${idx}_title_ar`] || '').trim();
      if (hEl) {
        if (customT) hEl.textContent = customT;
        else if (idx === 1 && brandName) hEl.textContent = brandName;
        else if (idx === 3 && brandName) hEl.textContent = isAr ? `أهلاً بكم في ${brandName}` : `Welcome to ${brandName}`;
        else if (window.I18N?.t) hEl.textContent = window.I18N.t(defTitleKey);
      }
      if (pEl) {
        const customD = isAr
          ? (s[`hero_story${idx}_desc_ar`] || s[`hero_story${idx}_desc_en`] || '').trim()
          : (s[`hero_story${idx}_desc_en`] || s[`hero_story${idx}_desc_ar`] || '').trim();
        if (customD) pEl.textContent = customD;
        else if (idx === 1 && tagline) pEl.textContent = tagline;
        else if (window.I18N?.t) pEl.textContent = window.I18N.t(defDescKey);
      }
    });
  },

  applyBrandingSettings(settings, opts = {}) {
    if (!settings) return;
    this.settings = { ...this.settings, ...settings };

    if (opts.applyServerTheme) {
      this._syncServerThemeDefault(this.settings);
    }

    this.applyAdaptiveColors(this.settings.primary_color, this.settings.secondary_color);
    this.applyVisualSurfaceMode(this.settings);

    const isAr = (window.I18N && window.I18N.currentLang === 'ar') || document.documentElement.dir === 'rtl';
    const brandName = (isAr && this.settings.restaurant_name_ar)
      ? this.settings.restaurant_name_ar
      : (this.settings.restaurant_name || 'SaliS Dine');

    const tagline = (isAr && this.settings.tagline_ar)
      ? this.settings.tagline_ar
      : (this.settings.tagline || 'Smart QR Dine-In');

    document.querySelectorAll('.brand-name').forEach((el) => {
      if (el.textContent !== brandName) el.textContent = brandName;
    });
    document.querySelectorAll('.brand-tagline').forEach((el) => {
      if (el.textContent !== tagline) el.textContent = tagline;
    });
    document.title = `${brandName} — Smart QR & Operations`;

    if (this.settings.logo_url) {
      document.querySelectorAll('.brand-logo').forEach((img) => {
        if (img.getAttribute('src') !== this.settings.logo_url) img.src = this.settings.logo_url;
      });
    }

    if (window.SaliSApp) {
      const cartSig = JSON.stringify([
        this.settings.show_cart,
        this.settings.show_tax,
        this.settings.show_service,
        this.settings.show_cart_checkout_btn,
        this.settings.show_cart_waiter_btn,
        this.settings.show_cart_arcade_btn,
        this.settings.tax_rate,
        this.settings.service_rate,
        this.settings.currency,
        this.settings.currency_ar,
        this.settings.memories_placement,
        this.settings.offers_enabled,
        this.settings.hero_preset,
        this.settings.hero_three_theme,
        this.settings.hero_three_enabled,
        this.settings.spatial_offers_enabled,
        this.settings.touchable_lens_enabled,
        this.settings.tagline_reveal_enabled,
        this.settings.hero_tagline_ar,
        this.settings.hero_tagline_en,
        this.settings.hero_story1_title_ar,
        this.settings.hero_story1_title_en,
        this.settings.hero_story2_title_ar,
        this.settings.hero_story2_title_en,
        this.settings.hero_story3_title_ar,
        this.settings.hero_story3_title_en
      ]);
      this.syncHeroStoryCopy?.(this.settings, isAr, brandName, tagline);
      if (cartSig !== this._lastCartSig) {
        this._lastCartSig = cartSig;
        window.SaliSApp.applyCartVisibilityMode(this.settings.show_cart !== '0');
        window.SaliSApp.applyCartControls?.(this.settings);
        window.SaliSApp.applySettingsState?.(this.settings);
        window.SaliSApp.renderCart?.();
      }
    }

    if (opts.broadcast !== false && this._syncChannel) {
      try { this._syncChannel.postMessage({ type: 'settings', settings: this.settings }); } catch (_) {}
    }
  },

  /**
   * Client-side <canvas> color quantization extracting vibrant Primary, Secondary & Swatches
   * from Logo or Menu/Background image with zero server overhead.
   */
  extractPaletteFromImage(imageUrl) {
    return new Promise((resolve, reject) => {
      if (!imageUrl) return reject(new Error('No image provided'));
      const img = new Image();
      if (/^https?:\/\//i.test(imageUrl) && !imageUrl.startsWith(window.location.origin)) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const size = 64;
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, 0, 0, size, size);
          const data = ctx.getImageData(0, 0, size, size).data;

          const buckets = new Map();
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
            if (a < 128) continue;
            const max = Math.max(r, g, b), min = Math.min(r, g, b);
            const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
            if (lum < 0.08 || lum > 0.94) continue; // skip near-black & near-white background
            const sat = max === 0 ? 0 : (max - min) / max;

            const qr = Math.round(r / 24) * 24;
            const qg = Math.round(g / 24) * 24;
            const qb = Math.round(b / 24) * 24;
            const key = `${qr},${qg},${qb}`;
            const cur = buckets.get(key) || { rSum: 0, gSum: 0, bSum: 0, count: 0, score: 0 };
            cur.rSum += r;
            cur.gSum += g;
            cur.bSum += b;
            cur.count += 1;
            // Favor vibrant saturated brand colors over dull grays
            cur.score += (0.35 + sat * 2.4);
            buckets.set(key, cur);
          }

          if (buckets.size === 0) {
            return resolve({ primary: '#FF7A00', secondary: '#10B981', swatches: ['#FF7A00', '#10B981'] });
          }

          const ranked = Array.from(buckets.values())
            .map((b) => ({
              rgb: { r: b.rSum / b.count, g: b.gSum / b.count, b: b.bSum / b.count },
              score: b.score
            }))
            .sort((a, b) => b.score - a.score);

          const chosen = [];
          for (const candidate of ranked) {
            if (chosen.every((c) => colorDistance(c, candidate.rgb) > 58)) {
              chosen.push(candidate.rgb);
              if (chosen.length >= 5) break;
            }
          }

          if (chosen.length === 1) {
            // Complementary fallback if monochrome logo
            const c = chosen[0];
            chosen.push({ r: 255 - c.r * 0.4, g: 185, b: 130 });
          }

          const swatches = chosen.map(rgbToHex);
          resolve({
            primary: swatches[0] || '#FF7A00',
            secondary: swatches[1] || '#10B981',
            swatches
          });
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error('تعذر قراءة ألوان الصورة (تأكد من صلاحية الصورة أو رابطها)'));
      img.src = imageUrl;
    });
  },

  getCurrency() {
    const isAr = window.I18N && window.I18N.currentLang === 'ar';
    if (isAr && this.settings?.currency_ar) return this.settings.currency_ar;
    return this.settings?.currency || '$';
  },

  formatPrice(amount) {
    const num = Number(amount || 0).toFixed(2);
    const cur = this.getCurrency();
    return cur === '$' || cur === '€' || cur === '£' ? `${cur}${num}` : `${num} ${cur}`;
  },

  bindButtons() {
    document.querySelectorAll('#themeToggleBtn, .theme-toggle-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.toggleTheme());
    });
  }
};

window.ThemeEngine = ThemeEngine;
window.addEventListener('DOMContentLoaded', () => ThemeEngine.init());
