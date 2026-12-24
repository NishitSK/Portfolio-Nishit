// Hidden Gravity Mode — detaches visible elements and lets you grab, fling, and blast them.
// Zero visible hints anywhere in the UI.

export function initGravityEgg() {
  const WORDS = ['boom', 'drop'];
  let typed = '';
  let headlineClicks = 0;
  let headlineTimer = null;

  let active = false;
  let raf = null;
  let bodies = [];
  let grabbed = null;
  let lastPointer = { x: 0, y: 0, t: 0 };
  let clones = [];
  let styleEl = null;
  let audioCtx = null;

  function thud(freq = 110, dur = 0.18, vol = 0.08) {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(28, audioCtx.currentTime + dur);
      gain.gain.setValueAtTime(vol, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + dur);
    } catch {}
  }

  function injectStyle() {
    if (styleEl) return;
    styleEl = document.createElement('style');
    styleEl.textContent = `
      .gv-shake { animation: gv-shake 0.24s cubic-bezier(.36,.07,.19,.97); }
      @keyframes gv-shake {
        0%, 100% { transform: translate(0, 0); }
        20% { transform: translate(-6px, 4px); }
        40% { transform: translate(6px, -4px); }
        60% { transform: translate(-4px, 3px); }
        80% { transform: translate(4px, -2px); }
      }
      .gv-ghost { visibility: hidden !important; }
      .gv-body {
        position: fixed !important;
        margin: 0 !important;
        z-index: 9500 !important;
        cursor: grab !important;
        user-select: none !important;
        touch-action: none !important;
        will-change: transform;
        box-sizing: border-box !important;
        transition: none !important;
      }
      .gv-body.gv-dragging {
        cursor: grabbing !important;
        z-index: 9999 !important;
        box-shadow: 0 22px 48px rgba(10, 22, 51, 0.35) !important;
      }
      .gv-reset-btn {
        position: fixed;
        top: 18px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 10001;
        background: #0A1633;
        color: #7EE2B8;
        border: 2px solid #4F7BFF;
        box-shadow: 4px 4px 0 #1B44D8;
        font-family: "IBM Plex Mono", ui-monospace, monospace;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        padding: 9px 16px;
        cursor: pointer;
      }
      .gv-reset-btn:hover { background: #1B44D8; color: #fff; }
    `;
    document.head.appendChild(styleEl);
  }

  function collectTargets() {
    const selectors = [
      '.bubble-menu .bubble',
      '.hero-eyebrow',
      '.hero h1 .hero-in',
      '.hero-sub',
      '.hero-ctas .btn',
      '.dispatch-card',
      '.proj',
      '.xp-meta',
      '.xp-body li',
      '.flag-copy',
      '.metric',
      '.board-row',
      '.stack-col',
      '.principle-cell',
      '.fact-list li',
      '.contact-spec',
      '.contact-links a',
    ];
    const nodes = new Set();
    selectors.forEach(sel => {
      document.querySelectorAll(sel).forEach(el => {
        const r = el.getBoundingClientRect();
        // Only grab elements currently inside or very close to the viewport
        if (r.width >= 20 && r.height >= 16 && r.bottom > -40 && r.top < innerHeight + 40) {
          nodes.add(el);
        }
      });
    });
    return [...nodes].slice(0, 32);
  }

  let resetBtn = null;

  function start() {
    if (active) {
      blast();
      return;
    }
    injectStyle();
    const targets = collectTargets();
    if (!targets.length) return;

    active = true;
    document.body.classList.add('gv-shake');
    setTimeout(() => document.body.classList.remove('gv-shake'), 260);
    thud(140, 0.28, 0.12);

    bodies = [];
    clones = [];

    targets.forEach(orig => {
      const r = orig.getBoundingClientRect();
      const cs = getComputedStyle(orig);
      const clone = orig.cloneNode(true);
      clone.classList.add('gv-body');
      clone.style.left = `${r.left}px`;
      clone.style.top = `${r.top}px`;
      clone.style.width = `${r.width}px`;
      clone.style.height = `${r.height}px`;
      clone.style.background = cs.backgroundColor === 'rgba(0, 0, 0, 0)' ? 'transparent' : cs.backgroundColor;
      clone.style.color = cs.color;
      clone.style.fontFamily = cs.fontFamily;
      clone.style.fontSize = cs.fontSize;
      clone.style.fontWeight = cs.fontWeight;
      clone.style.lineHeight = cs.lineHeight;
      clone.style.border = cs.border;
      clone.style.borderRadius = cs.borderRadius;
      clone.style.padding = cs.padding;
      clone.style.display = cs.display;
      clone.style.alignItems = cs.alignItems;
      clone.style.justifyContent = cs.justifyContent;
      clone.style.textTransform = cs.textTransform;
      clone.style.letterSpacing = cs.letterSpacing;
      clone.style.opacity = '1';

      // Prevent links/buttons inside fallen clones from navigating
      clone.addEventListener('click', e => e.preventDefault());

      const body = {
        el: clone,
        orig,
        x: r.left,
        y: r.top,
        w: r.width,
        h: r.height,
        vx: (Math.random() - 0.5) * 420,
        vy: -120 - Math.random() * 260,
        rot: (Math.random() - 0.5) * 14,
        vr: (Math.random() - 0.5) * 180,
      };

      clone.addEventListener('pointerdown', e => {
        e.preventDefault();
        grabbed = body;
        body.vx = 0;
        body.vy = 0;
        body.vr = 0;
        clone.classList.add('gv-dragging');
        clone.setPointerCapture(e.pointerId);
        lastPointer = { x: e.clientX, y: e.clientY, t: performance.now() };
      });

      clone.addEventListener('pointermove', e => {
        if (grabbed !== body) return;
        const now = performance.now();
        const dt = Math.max(0.008, (now - lastPointer.t) / 1000);
        const dx = e.clientX - lastPointer.x;
        const dy = e.clientY - lastPointer.y;
        body.x += dx;
        body.y += dy;
        body.vx = dx / dt;
        body.vy = dy / dt;
        body.vr = Math.max(-320, Math.min(320, body.vx * 0.25));
        lastPointer = { x: e.clientX, y: e.clientY, t: now };
      });

      const release = () => {
        if (grabbed === body) {
          clone.classList.remove('gv-dragging');
          // Clamp insane fling speeds
          body.vx = Math.max(-1400, Math.min(1400, body.vx));
          body.vy = Math.max(-1400, Math.min(1400, body.vy));
          grabbed = null;
          thud(180 + Math.random() * 80, 0.08, 0.04);
        }
      };
      clone.addEventListener('pointerup', release);
      clone.addEventListener('pointercancel', release);

      orig.classList.add('gv-ghost');
      document.body.appendChild(clone);
      bodies.push(body);
      clones.push(clone);
    });

    resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'gv-reset-btn';
    resetBtn.textContent = 'Space: blast · Drag to fling · Esc: restore';
    resetBtn.addEventListener('click', stop);
    document.body.appendChild(resetBtn);

    let last = performance.now();
    const tick = now => {
      if (!active) return;
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      const W = innerWidth;
      const H = innerHeight;
      const G = 1450;

      // Gravity + wall/floor collisions
      for (const b of bodies) {
        if (b !== grabbed) {
          b.vy += G * dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.rot += b.vr * dt;

          // Floor
          if (b.y + b.h > H) {
            b.y = H - b.h;
            if (Math.abs(b.vy) > 120) {
              b.vy = -b.vy * 0.42;
              b.vr *= 0.65;
              thud(75 + Math.random() * 45, 0.07, Math.min(0.045, Math.abs(b.vy) / 9000));
            } else {
              b.vy = 0;
              b.vr *= 0.85;
            }
            b.vx *= 0.86;
          }
          // Ceiling
          if (b.y < 0) {
            b.y = 0;
            b.vy = Math.abs(b.vy) * 0.45;
          }
          // Walls
          if (b.x < 0) {
            b.x = 0;
            b.vx = Math.abs(b.vx) * 0.55;
            b.vr *= -0.7;
          } else if (b.x + b.w > W) {
            b.x = W - b.w;
            b.vx = -Math.abs(b.vx) * 0.55;
            b.vr *= -0.7;
          }
        }
      }

      // Light block-to-block bounce so they spread organically instead of stacking dead-flat
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          const a = bodies[i];
          const b = bodies[j];
          const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
          const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
          if (overlapX > 0 && overlapY > 0) {
            if (overlapY < overlapX) {
              const push = overlapY * 0.28;
              if (a.y < b.y) {
                if (a !== grabbed) a.y -= push;
                if (b !== grabbed) b.y += push * 0.4;
                if (a !== grabbed && a.vy > 0) a.vy *= 0.35;
              } else {
                if (b !== grabbed) b.y -= push;
                if (a !== grabbed) a.y += push * 0.4;
                if (b !== grabbed && b.vy > 0) b.vy *= 0.35;
              }
            } else {
              const push = overlapX * 0.16;
              if (a.x < b.x) {
                if (a !== grabbed) { a.x -= push; a.vx -= 18; }
                if (b !== grabbed) { b.x += push; b.vx += 18; }
              } else {
                if (a !== grabbed) { a.x += push; a.vx += 18; }
                if (b !== grabbed) { b.x -= push; b.vx -= 18; }
              }
            }
          }
        }
      }

      for (const b of bodies) {
        b.el.style.left = `${b.x.toFixed(1)}px`;
        b.el.style.top = `${b.y.toFixed(1)}px`;
        b.el.style.transform = `rotate(${b.rot.toFixed(1)}deg)`;
      }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  function blast() {
    if (!active) return;
    document.body.classList.add('gv-shake');
    setTimeout(() => document.body.classList.remove('gv-shake'), 240);
    thud(165, 0.22, 0.1);
    for (const b of bodies) {
      if (b === grabbed) continue;
      b.vy = -520 - Math.random() * 580;
      b.vx = (Math.random() - 0.5) * 900;
      b.vr = (Math.random() - 0.5) * 340;
    }
  }

  function stop() {
    if (!active) return;
    active = false;
    grabbed = null;
    if (raf) { cancelAnimationFrame(raf); raf = null; }
    clones.forEach(c => c.remove());
    bodies.forEach(b => b.orig.classList.remove('gv-ghost'));
    if (resetBtn) { resetBtn.remove(); resetBtn = null; }
    bodies = [];
    clones = [];
  }

  addEventListener('keydown', e => {
    if (active) {
      if (e.key === 'Escape' || e.key.toLowerCase() === 'r') {
        stop();
        return;
      }
      if (e.key === ' ') {
        e.preventDefault();
        blast();
        return;
      }
      return;
    }

    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;
    if (e.key.length === 1) {
      typed = (typed + e.key.toLowerCase()).slice(-4);
      if (WORDS.some(w => typed.endsWith(w))) {
        typed = '';
        start();
      }
    }
  });

  const headlineEm = document.querySelector('.hero h1 em');
  if (headlineEm) {
    headlineEm.addEventListener('click', () => {
      headlineClicks++;
      clearTimeout(headlineTimer);
      headlineTimer = setTimeout(() => { headlineClicks = 0; }, 1600);
      if (headlineClicks >= 5) {
        headlineClicks = 0;
        start();
      }
    });
  }
}
