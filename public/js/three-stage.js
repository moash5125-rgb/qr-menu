/**
 * Photorealistic 3D Hospitality Stage (SalisThreeStage)
 * - In photo modes ('dahab' & 'custom_photos'): STRICTLY OFF so 100% pure photography renders with zero rings/dots/overlays.
 * - In 'three_live' mode: Photorealistic WebGL 3D depth diorama built from real venue photography & menu dish photos
 *   with perspective parallax, soft natural shadows, and scroll-linked camera dolly push (zero wireframes or polygons).
 */
const HERO_THREE_BACKDROPS = {
  lounge: '/images/bg_luxury_lounge.jpg',
  espresso: '/images/bg_espresso_velvet.jpg',
  cafe: '/images/bg_sunlit_cafe.jpg'
};

const SalisThreeStage = {
  canvas: null,
  renderer: null,
  scene: null,
  camera: null,
  rootGroup: null,
  bgMesh: null,
  cardSlots: [],
  shadowTex: null,
  loader: null,
  textureCache: new Map(),
  menuPhotos: [],
  activeBackdropUrl: HERO_THREE_BACKDROPS.lounge,
  rafId: null,
  isRunning: false,
  mode: 'off', // 'off' | 'showcase'
  progress: 0,
  pointerX: 0,
  pointerY: 0,
  _bound: false,
  _lastTime: 0,
  _lastPhotoSig: '',

  supportsWebGL() {
    try {
      const c = document.createElement('canvas');
      return Boolean(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl')));
    } catch (_) {
      return false;
    }
  },

  makeSoftShadowTexture() {
    if (this.shadowTex || !window.THREE) return this.shadowTex;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
      grad.addColorStop(0, 'rgba(0,0,0,0.52)');
      grad.addColorStop(0.65, 'rgba(0,0,0,0.20)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
    }
    this.shadowTex = new window.THREE.CanvasTexture(c);
    return this.shadowTex;
  },

  makeRoundedPhotoAlphaMask() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, 256, 256);
      const r = 26;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(r, 0);
      ctx.lineTo(256 - r, 0);
      ctx.quadraticCurveTo(256, 0, 256, r);
      ctx.lineTo(256, 256 - r);
      ctx.quadraticCurveTo(256, 256, 256 - r, 256);
      ctx.lineTo(r, 256);
      ctx.quadraticCurveTo(0, 256, 0, 256 - r);
      ctx.lineTo(0, r);
      ctx.quadraticCurveTo(0, 0, r, 0);
      ctx.closePath();
      ctx.fill();
    }
    return new window.THREE.CanvasTexture(c);
  },

  loadTexture(url) {
    if (!url || !window.THREE) return null;
    if (this.textureCache.has(url)) return this.textureCache.get(url);
    if (!this.loader) {
      this.loader = new window.THREE.TextureLoader();
      this.loader.setCrossOrigin('anonymous');
    }
    const tex = this.loader.load(url, (loaded) => {
      if (loaded && 'colorSpace' in loaded && window.THREE.SRGBColorSpace) {
        loaded.colorSpace = window.THREE.SRGBColorSpace;
      }
      loaded.needsUpdate = true;
    });
    if ('colorSpace' in tex && window.THREE.SRGBColorSpace) {
      tex.colorSpace = window.THREE.SRGBColorSpace;
    }
    this.textureCache.set(url, tex);
    return tex;
  },

  init() {
    this.canvas = document.getElementById('salisThreeCanvas');
    if (!this.canvas || !window.THREE) return false;
    if (this.renderer) return true;
    if (!this.supportsWebGL()) return false;

    const THREE = window.THREE;
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance'
      });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      if ('outputColorSpace' in this.renderer && THREE.SRGBColorSpace) {
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      }
      this.renderer.setSize(window.innerWidth || 1280, window.innerHeight || 720, false);

      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(44, (window.innerWidth || 1280) / Math.max(1, window.innerHeight || 720), 0.1, 80);
      this.camera.position.set(0, 0, 7.2);

      this.rootGroup = new THREE.Group();
      this.scene.add(this.rootGroup);

      // Panoramic photorealistic room backdrop plane (covers full screen with room for parallax travel)
      const bgGeo = new THREE.PlaneGeometry(18.5, 10.6);
      const bgMat = new THREE.MeshBasicMaterial({
        map: this.loadTexture(this.activeBackdropUrl),
        transparent: false
      });
      this.bgMesh = new THREE.Mesh(bgGeo, bgMat);
      this.bgMesh.position.set(0, 0, -3.4);
      this.rootGroup.add(this.bgMesh);

      // 4 Photorealistic Depth Gallery Plates arranged cleanly around the center copy (never covering text!)
      const alphaMask = this.makeRoundedPhotoAlphaMask();
      const shadowTex = this.makeSoftShadowTexture();
      const layouts = [
        { x: -3.35, y: 1.35, z: 0.35, rz: 0.06, ry: 0.18, rx: 0.04, phase: 0.2 },
        { x: 3.45, y: 1.25, z: 0.55, rz: -0.05, ry: -0.18, rx: 0.04, phase: 1.7 },
        { x: -3.20, y: -1.45, z: 0.75, rz: -0.04, ry: 0.15, rx: -0.05, phase: 3.1 },
        { x: 3.30, y: -1.35, z: 0.45, rz: 0.05, ry: -0.16, rx: -0.04, phase: 4.5 }
      ];

      this.cardSlots = layouts.map((cfg) => {
        const holder = new THREE.Group();
        holder.position.set(cfg.x, cfg.y, cfg.z);
        holder.rotation.set(cfg.rx, cfg.ry, cfg.rz);

        const shGeo = new THREE.PlaneGeometry(2.55, 1.85);
        const shMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.72, depthWrite: false });
        const shMesh = new THREE.Mesh(shGeo, shMat);
        shMesh.position.set(0.08, -0.12, -0.06);
        holder.add(shMesh);

        const photoGeo = new THREE.PlaneGeometry(2.15, 1.48);
        const photoMat = new THREE.MeshBasicMaterial({
          map: this.loadTexture(HERO_THREE_BACKDROPS.cafe),
          alphaMap: alphaMask,
          transparent: true,
          opacity: 0.96
        });
        const photoMesh = new THREE.Mesh(photoGeo, photoMat);
        holder.add(photoMesh);

        this.rootGroup.add(holder);
        return { holder, photoMesh, cfg };
      });

      this.updateLayoutResponsiveness();
      this.applyPhotoDeck();
      this.bindEvents();
      return true;
    } catch (_) {
      this.renderer = null;
      return false;
    }
  },

  updateLayoutResponsiveness() {
    if (!this.camera || !this.bgMesh || !this.cardSlots.length) return;
    const w = window.innerWidth || 1280;
    const h = Math.max(1, window.innerHeight || 720);
    const aspect = w / h;
    const scaleX = Math.max(1, aspect / 1.55);
    const scaleY = Math.max(1, 1.15 / aspect);
    this.bgMesh.scale.set(scaleX, scaleY, 1);

    const spreadX = w < 640 ? 0.54 : (w < 1024 ? 0.78 : 1);
    const spreadY = w < 640 ? 1.12 : 1;
    const cardScale = w < 640 ? 0.62 : (w < 1024 ? 0.82 : 1);
    this.cardSlots.forEach(({ holder, cfg }) => {
      holder.position.x = cfg.x * spreadX;
      holder.position.y = cfg.y * spreadY;
      holder.scale.setScalar(cardScale);
    });
  },

  bindEvents() {
    if (this._bound) return;
    this._bound = true;

    window.addEventListener('resize', () => {
      if (!this.renderer || !this.camera) return;
      const w = window.innerWidth || 1280;
      const h = Math.max(1, window.innerHeight || 720);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
      this.updateLayoutResponsiveness();
    }, { passive: true });

    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const w = window.innerWidth || 1280;
      const h = Math.max(1, window.innerHeight || 720);
      this.pointerX = (e.clientX / w - 0.5) * 2;
      this.pointerY = (e.clientY / h - 0.5) * 2;
    }, { passive: true });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.pause();
      else if (this.mode !== 'off') this.startLoop();
    });
  },

  setMenuPhotos(urls = []) {
    const clean = (Array.isArray(urls) ? urls : [])
      .map((u) => String(u || '').trim())
      .filter((u) => u && !u.includes('default_logo') && !u.includes('dish_placeholder'));
    this.menuPhotos = clean.slice(0, 6);
    if (this.renderer) this.applyPhotoDeck();
  },

  applyPhotoDeck() {
    if (!this.renderer) return;
    if (this.bgMesh && this.activeBackdropUrl) {
      const nextTex = this.loadTexture(this.activeBackdropUrl);
      if (nextTex && this.bgMesh.material.map !== nextTex) {
        this.bgMesh.material.map = nextTex;
        this.bgMesh.material.needsUpdate = true;
      }
    }

    const fallbacks = [
      HERO_THREE_BACKDROPS.espresso,
      HERO_THREE_BACKDROPS.cafe,
      HERO_THREE_BACKDROPS.lounge,
      '/images/bg_espresso_velvet.jpg'
    ];
    const pool = this.menuPhotos.length ? this.menuPhotos : fallbacks;
    this.cardSlots.forEach(({ photoMesh }, idx) => {
      const url = pool[idx % pool.length] || fallbacks[idx % fallbacks.length];
      const tex = this.loadTexture(url);
      if (tex && photoMesh.material.map !== tex) {
        photoMesh.material.map = tex;
        photoMesh.material.needsUpdate = true;
      }
    });
  },

  configure(settings = {}, view = 'menu') {
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const isGlass = (settings.ui_style_mode ?? 'glass') !== 'solid';
    const preset = settings.hero_preset || 'dahab';

    // STRICT: Zero 3D/rings overlays when using Dahab photos or Custom restaurant photos!
    if (preset !== 'three_live' || prefersReduced || !isGlass || view !== 'menu') {
      this.setMode('off');
      return;
    }

    const themeKey = settings.hero_three_theme || 'lounge';
    this.activeBackdropUrl = (settings.hero_img_1 || '').trim()
      || HERO_THREE_BACKDROPS[themeKey]
      || HERO_THREE_BACKDROPS.lounge;

    if (!window.THREE) return;
    if (!this.init()) return;
    this.applyPhotoDeck();
    this.setMode('showcase');
  },

  setMode(mode) {
    this.mode = mode;
    if (!this.canvas) this.canvas = document.getElementById('salisThreeCanvas');
    if (this.canvas) {
      this.canvas.classList.toggle('hidden', mode !== 'showcase');
    }
    if (mode !== 'showcase') {
      this.pause();
      return;
    }
    this.startLoop();
  },

  setProgress(p) {
    this.progress = Math.min(1, Math.max(0, Number(p) || 0));
  },

  startLoop() {
    if (this.isRunning || this.mode !== 'showcase' || !this.renderer || document.hidden) return;
    this.isRunning = true;
    this._lastTime = performance.now();
    const tick = (now) => {
      if (!this.isRunning) return;
      const dt = Math.min(0.05, (now - this._lastTime) / 1000);
      this._lastTime = now;
      this.renderFrame(now * 0.001, dt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  },

  pause() {
    this.isRunning = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  },

  renderFrame(t) {
    if (!this.renderer || !this.scene || !this.camera || !this.rootGroup) return;

    // Camera pushes realistically forward through the gallery frames toward backdrop as user scrolls
    const targetZ = 7.2 - this.progress * 3.4;
    this.camera.position.z += (targetZ - this.camera.position.z) * 0.11;
    this.camera.position.x += (this.pointerX * 0.45 - this.camera.position.x) * 0.07;
    this.camera.position.y += (-this.pointerY * 0.28 - this.camera.position.y) * 0.07;
    this.camera.lookAt(0, 0, -1.6);

    const cardOpacity = Math.max(0, Math.min(0.96, 0.96 - this.progress * 0.85));
    this.cardSlots.forEach(({ holder, photoMesh, cfg }) => {
      const floatY = Math.sin(t * 0.75 + cfg.phase) * 0.09;
      holder.position.y = (cfg.y * ((window.innerWidth || 1280) < 640 ? 1.12 : 1)) + floatY;
      holder.position.z = cfg.z + this.progress * 1.45;
      holder.rotation.y = cfg.ry + this.pointerX * 0.08 + Math.sin(t * 0.45 + cfg.phase) * 0.03;
      holder.rotation.x = cfg.rx - this.pointerY * 0.06;
      photoMesh.material.opacity = cardOpacity;
      holder.visible = cardOpacity > 0.03;
    });

    this.renderer.render(this.scene, this.camera);
  }
};

window.SalisThreeStage = SalisThreeStage;
window.addEventListener('salis:three-ready', () => {
  const st = window.ThemeEngine?.settings || {};
  const view = window.SaliSApp?.currentView || 'menu';
  const prods = window.SaliSApp?.allProducts || [];
  if (prods.length) {
    SalisThreeStage.setMenuPhotos(prods.map((p) => p.image_url));
  }
  SalisThreeStage.configure(st, view);
});
