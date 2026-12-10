/**
 * SaliS Hybrid Liquid Glass Engine
 * Optical edge-refraction displacement (inspired by lensMap SVG feDisplacementMap)
 * applied selectively to signature hero pills, navbar capsule, floating cart dock,
 * and offer showcases — with automatic crisp frosted-glass fallback for Safari/iOS & Firefox.
 */
(function () {
  const LiquidGlassEngine = {
    initialized: false,
    supported: false,

    detectSupport() {
      try {
        const ua = navigator.userAgent || '';
        const isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Android/i.test(ua);
        const isIOS = /iP(hone|ad|od)/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        if (isSafari || isIOS) return false;
        if (!window.CSS || !CSS.supports('backdrop-filter', 'blur(4px)')) return false;
        const isChromium = /Chrome|Chromium|Edg/i.test(ua);
        return Boolean(isChromium && document.createElementNS);
      } catch (_) {
        return false;
      }
    },

    buildLensDisplacementMap(w = 240, h = 80, radius = 26, bezel = 16, strength = 22) {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return '';

      const img = ctx.createImageData(w, h);
      const data = img.data;
      const hx = w / 2;
      const hy = h / 2;
      const rx = Math.max(1, hx - radius);
      const ry = Math.max(1, hy - radius);

      for (let y = 0; y < h; y++) {
        const dy = Math.abs(y - hy) - ry;
        for (let x = 0; x < w; x++) {
          const dx = Math.abs(x - hx) - rx;
          const qx = Math.max(dx, 0);
          const qy = Math.max(dy, 0);
          const sdf = Math.hypot(qx, qy) + Math.min(Math.max(dx, dy), 0) - radius;

          let r = 128;
          let g = 128;

          if (sdf < 0 && sdf > -bezel) {
            const t = Math.min(1, Math.max(0, (-sdf) / bezel));
            const curve = Math.sqrt(Math.max(0, 1 - t * t));
            // Outward normal vector from rounded-rect SDF
            let nx = 0;
            let ny = 0;
            if (dx > 0 || dy > 0) {
              const len = Math.hypot(qx, qy) || 1;
              nx = (x < hx ? -1 : 1) * (qx / len);
              ny = (y < hy ? -1 : 1) * (qy / len);
            } else if (dx > dy) {
              nx = x < hx ? -1 : 1;
            } else {
              ny = y < hy ? -1 : 1;
            }
            const shift = curve * strength;
            r = Math.max(0, Math.min(255, Math.round(128 - nx * shift)));
            g = Math.max(0, Math.min(255, Math.round(128 - ny * shift)));
          }

          const idx = (y * w + x) * 4;
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = 128;
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      return canvas.toDataURL('image/png');
    },

    mountSvgFilters() {
      if (document.getElementById('salisLiquidGlassSvg')) return;
      const dataUrl = this.buildLensDisplacementMap(260, 72, 24, 15, 24);
      if (!dataUrl) return;

      const svgNS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('id', 'salisLiquidGlassSvg');
      svg.setAttribute('aria-hidden', 'true');
      svg.style.cssText = 'position:fixed;width:0;height:0;pointer-events:none;opacity:0;';

      const defs = document.createElementNS(svgNS, 'defs');
      const filter = document.createElementNS(svgNS, 'filter');
      filter.setAttribute('id', 'salis-liquid-refract');
      filter.setAttribute('x', '0%');
      filter.setAttribute('y', '0%');
      filter.setAttribute('width', '100%');
      filter.setAttribute('height', '100%');
      filter.setAttribute('color-interpolation-filters', 'sRGB');

      const feImg = document.createElementNS(svgNS, 'feImage');
      feImg.setAttribute('href', dataUrl);
      feImg.setAttribute('result', 'lensMap');
      feImg.setAttribute('preserveAspectRatio', 'none');

      const feDisp = document.createElementNS(svgNS, 'feDisplacementMap');
      feDisp.setAttribute('in', 'SourceGraphic');
      feDisp.setAttribute('in2', 'lensMap');
      feDisp.setAttribute('scale', '18');
      feDisp.setAttribute('xChannelSelector', 'R');
      feDisp.setAttribute('yChannelSelector', 'G');

      filter.appendChild(feImg);
      filter.appendChild(feDisp);
      defs.appendChild(filter);
      svg.appendChild(defs);
      document.body.appendChild(svg);
    },

    init() {
      if (this.initialized) return;
      this.initialized = true;
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      this.supported = !reduced && this.detectSupport();
      if (this.supported) {
        this.mountSvgFilters();
        document.documentElement.classList.add('salis-refraction-ready');
      } else {
        document.documentElement.classList.remove('salis-refraction-ready');
      }
    }
  };

  window.LiquidGlassEngine = LiquidGlassEngine;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => LiquidGlassEngine.init());
  } else {
    LiquidGlassEngine.init();
  }
})();
