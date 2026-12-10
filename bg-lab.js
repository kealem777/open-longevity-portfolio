(function () {
  'use strict';

  const canvas = document.getElementById('bio-bg-canvas');
  const dnaLayer = document.getElementById('dna-bg-layer');
  const toggleBtn = document.getElementById('toggle-bg-anim');
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  let enabled = true;
  try {
    const saved = localStorage.getItem('bioBgEnabled');
    if (saved === '0') enabled = false;
    else if (saved === null && reducedMotionQuery.matches) enabled = false;
  } catch (_) {
    // Ignore storage access restrictions
  }

  let width = 0;
  let height = 0;
  let dpr = 1;
  let rafId = 0;
  let lastTime = 0;
  let elapsed = 0;

  const BOKEH_COLORS = [
    '#FFFFFF',
    '#E0F2FE',
    '#BAE6FD',
    '#7DD3FC',
    '#38BDF8',
    '#FDE68A',
  ];

  const specks = [];
  const SPECK_COUNT = 54;

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function seedSpecks() {
    specks.length = 0;
    for (let i = 0; i < SPECK_COUNT; i += 1) {
      const isWarmSparkle = i % 9 === 0;
      const color = isWarmSparkle
        ? '#FDE68A'
        : BOKEH_COLORS[i % (BOKEH_COLORS.length - 1)];
      specks.push({
        x: rand(0, width || 1440),
        y: rand(0, height || 900),
        r: rand(1.0, 3.6),
        vx: rand(-5, 5),
        vy: rand(-12, -3),
        phase: rand(0, Math.PI * 2),
        twinkleSpeed: rand(0.9, 2.2),
        baseAlpha: isWarmSparkle ? rand(0.25, 0.55) : rand(0.14, 0.45),
        color,
      });
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (specks.length === 0) seedSpecks();
  }

  function renderFrame(dt) {
    ctx.clearRect(0, 0, width, height);

    for (const s of specks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;

      if (s.y < -12) s.y = height + 12;
      if (s.x < -12) s.x = width + 12;
      if (s.x > width + 12) s.x = -12;

      const twinkle = 0.6 + 0.4 * Math.sin(elapsed * s.twinkleSpeed + s.phase);
      const alpha = s.baseAlpha * twinkle;

      // Soft outer bokeh halo
      ctx.globalAlpha = alpha * 0.35;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * 2.8, 0, Math.PI * 2);
      ctx.fill();

      // Crisp micro-particle core
      ctx.globalAlpha = alpha;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
  }

  function loop(now) {
    if (!enabled || document.hidden) {
      rafId = 0;
      return;
    }
    if (!lastTime) lastTime = now;
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    elapsed += dt;

    renderFrame(dt);
    rafId = requestAnimationFrame(loop);
  }

  function updateToggleUi() {
    if (dnaLayer) {
      dnaLayer.classList.toggle('is-paused', !enabled);
    }
    if (!toggleBtn) return;
    toggleBtn.setAttribute('aria-pressed', String(enabled));
    toggleBtn.classList.toggle('is-off', !enabled);
    toggleBtn.textContent = enabled ? '✨ Фон: ВКЛ' : '✨ Фон: ВЫКЛ';
  }

  function start() {
    updateToggleUi();
    if (!enabled) {
      ctx.clearRect(0, 0, width, height);
      canvas.style.opacity = '0';
      return;
    }
    canvas.style.opacity = '1';
    if (reducedMotionQuery.matches) {
      renderFrame(0);
      return;
    }
    if (!rafId) {
      lastTime = 0;
      rafId = requestAnimationFrame(loop);
    }
  }

  function stop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      enabled = !enabled;
      try {
        localStorage.setItem('bioBgEnabled', enabled ? '1' : '0');
      } catch (_) {
        // Ignore storage errors
      }
      if (!enabled) stop();
      start();
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stop();
    } else if (enabled) {
      start();
    }
  });

  window.addEventListener('resize', () => {
    resize();
    if (enabled && reducedMotionQuery.matches) {
      renderFrame(0);
    }
  });

  resize();
  start();
})();
