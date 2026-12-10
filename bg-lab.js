(function () {
  'use strict';

  const canvas = document.getElementById('bio-bg-canvas');
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const toggleBtn = document.getElementById('toggle-bg-anim');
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

  const NUCLEOTIDE_COLORS = ['#00D9F5', '#00F5A0', '#C084FC', '#F472B6'];

  // Floating translucent cells
  const cells = [];
  const CELL_COUNT = 22;

  // Molecular network micro-particles
  const particles = [];
  const PARTICLE_COUNT = 30;

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function seedScene() {
    cells.length = 0;
    for (let i = 0; i < CELL_COUNT; i += 1) {
      const palette = i % 3 === 0 ? '#00F5A0' : i % 3 === 1 ? '#00D9F5' : '#C084FC';
      cells.push({
        x: rand(0, width || 1440),
        y: rand(0, height || 900),
        r: rand(16, 46),
        vx: rand(-11, 11),
        vy: rand(-14, -4),
        phase: rand(0, Math.PI * 2),
        pulseSpeed: rand(0.8, 1.8),
        color: palette,
        alpha: rand(0.11, 0.24),
      });
    }

    particles.length = 0;
    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      particles.push({
        x: rand(0, width || 1440),
        y: rand(0, height || 900),
        vx: rand(-14, 14),
        vy: rand(-12, 12),
        r: rand(1.4, 3.0),
        color: NUCLEOTIDE_COLORS[i % NUCLEOTIDE_COLORS.length],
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
    if (cells.length === 0) seedScene();
  }

  function drawDnaHelix(cx, centerY, spanHeight, radiusX, tiltAngle, phaseShift, opacityScale) {
    const steps = 34;
    const stepY = spanHeight / steps;

    ctx.save();
    ctx.translate(cx, centerY);
    ctx.rotate(tiltAngle);

    const strandA = [];
    const strandB = [];

    for (let i = 0; i <= steps; i += 1) {
      const y = -spanHeight / 2 + i * stepY;
      const theta = i * 0.34 + elapsed * 1.15 + phaseShift;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const xA = cosT * radiusX;
      const zA = sinT; // -1..1 depth
      const xB = -cosT * radiusX;
      const zB = -sinT;

      strandA.push({ x: xA, y, z: zA, colorIdx: i % NUCLEOTIDE_COLORS.length });
      strandB.push({ x: xB, y, z: zB, colorIdx: (i + 2) % NUCLEOTIDE_COLORS.length });
    }

    // Draw base-pair rungs sorted by average depth
    for (let i = 0; i <= steps; i += 1) {
      const a = strandA[i];
      const b = strandB[i];
      const avgZ = (a.z + b.z) * 0.5;
      const alpha = (0.16 + (avgZ + 1) * 0.14) * opacityScale;

      const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
      grad.addColorStop(0, '#00D9F5');
      grad.addColorStop(0.5, '#C084FC');
      grad.addColorStop(1, '#00F5A0');

      ctx.strokeStyle = grad;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // Draw smooth backbone curves
    function strokeBackbone(points, color) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.6;
      ctx.globalAlpha = 0.36 * opacityScale;
      ctx.beginPath();
      points.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
    }

    strokeBackbone(strandA, '#00D9F5');
    strokeBackbone(strandB, '#00F5A0');

    // Draw luminous nucleotide beads sorted back-to-front
    const beads = [];
    for (let i = 0; i <= steps; i += 1) {
      beads.push({ ...strandA[i], backbone: '#00D9F5' });
      beads.push({ ...strandB[i], backbone: '#00F5A0' });
    }
    beads.sort((p1, p2) => p1.z - p2.z);

    for (const bead of beads) {
      const depth = (bead.z + 1) * 0.5; // 0..1
      const r = 2.4 + depth * 3.4;
      const alpha = (0.28 + depth * 0.55) * opacityScale;

      // Outer glow halo
      ctx.globalAlpha = alpha * 0.32;
      ctx.fillStyle = NUCLEOTIDE_COLORS[bead.colorIdx];
      ctx.beginPath();
      ctx.arc(bead.x, bead.y, r * 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Core bead
      ctx.globalAlpha = alpha;
      ctx.fillStyle = bead.backbone;
      ctx.beginPath();
      ctx.arc(bead.x, bead.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawCells(dt) {
    for (const c of cells) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;

      if (c.y < -c.r * 2) c.y = height + c.r * 2;
      if (c.x < -c.r * 2) c.x = width + c.r * 2;
      if (c.x > width + c.r * 2) c.x = -c.r * 2;

      const pulse = 1 + Math.sin(elapsed * c.pulseSpeed + c.phase) * 0.08;
      const r = c.r * pulse;

      // Outer glowing membrane
      const glow = ctx.createRadialGradient(c.x, c.y, r * 0.15, c.x, c.y, r);
      glow.addColorStop(0, `${c.color}38`);
      glow.addColorStop(0.7, `${c.color}14`);
      glow.addColorStop(1, `${c.color}00`);

      ctx.globalAlpha = c.alpha * 1.4;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = c.alpha * 1.25;
      ctx.strokeStyle = c.color;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r * 0.88, 0, Math.PI * 2);
      ctx.stroke();

      // Cell nucleus
      ctx.globalAlpha = c.alpha * 1.8;
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.arc(c.x + Math.cos(c.phase) * r * 0.14, c.y + Math.sin(c.phase) * r * 0.14, r * 0.24, 0, Math.PI * 2);
      ctx.fill();

      // Tiny organelle dot
      ctx.globalAlpha = c.alpha * 1.4;
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.arc(c.x - Math.sin(c.phase) * r * 0.38, c.y + Math.cos(c.phase) * r * 0.32, Math.max(1.5, r * 0.07), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawMolecularNetwork(dt) {
    for (const p of particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < 0) p.x = width;
      if (p.x > width) p.x = 0;
      if (p.y < 0) p.y = height;
      if (p.y > height) p.y = 0;
    }

    const maxDist = 145;
    for (let i = 0; i < particles.length; i += 1) {
      const a = particles[i];
      for (let j = i + 1; j < particles.length; j += 1) {
        const b = particles[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dist = Math.hypot(dx, dy);
        if (dist < maxDist) {
          ctx.globalAlpha = (1 - dist / maxDist) * 0.18;
          ctx.strokeStyle = '#00D9F5';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }

    for (const p of particles) {
      ctx.globalAlpha = 0.48;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function renderFrame(dt) {
    ctx.clearRect(0, 0, width, height);

    drawMolecularNetwork(dt);
    drawCells(dt);

    // Primary rotating 3D DNA helix on the right side
    const rightX = width > 900 ? width * 0.87 : width * 0.82;
    drawDnaHelix(rightX, height * 0.52, height * 1.15, width > 700 ? 54 : 36, 0.16, 0, 0.92);

    // Secondary subtle DNA helix on the far left on wider viewports
    if (width >= 1080) {
      drawDnaHelix(width * 0.08, height * 0.45, height * 0.95, 38, -0.18, Math.PI * 0.7, 0.55);
    }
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
    if (!toggleBtn) return;
    toggleBtn.setAttribute('aria-pressed', String(enabled));
    toggleBtn.classList.toggle('is-off', !enabled);
    toggleBtn.textContent = enabled ? '🧬 Фон: ВКЛ' : '🧬 Фон: ВЫКЛ';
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
