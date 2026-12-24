// Hidden Grid Dispatch arcade minigame — zero visible hints in the UI.
import { REGIONS } from './data.js';

const HIGH_SCORE_KEY = 'grid_dispatch_hi_v1';
const JOB_TYPES = [
  { code: 'ETL', color: '#7EE2B8', basePts: 100 },
  { code: 'API', color: '#6E8CFF', basePts: 120 },
  { code: 'ML',  color: '#FFFFFF', basePts: 140 },
];

export function initGridDispatch() {
  const WORDS = ['play', 'dispatch'];
  let typed = '';
  let headClicks = 0;
  let headTimer = null;

  let backdrop = null;
  let el = {};
  let raf = null;
  let lastTs = 0;
  let audioCtx = null;
  let muted = false;

  // Game state
  let state = null;

  function beep(freq = 520, dur = 0.08, type = 'triangle', vol = 0.06) {
    if (muted) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.value = vol;
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
      osc.stop(audioCtx.currentTime + dur);
    } catch {
      // Ignore audio errors if blocked by browser policy
    }
  }

  function freshState() {
    let hi = 0;
    try { hi = parseInt(localStorage.getItem(HIGH_SCORE_KEY) || '0', 10) || 0; } catch {}
    return {
      phase: 'playing', // playing | over
      score: 0,
      highScore: hi,
      routed: 0,
      streak: 0,
      bestStreak: 0,
      slaLives: 3,
      totalIntensity: 0,
      elapsed: 0,
      spawnTimer: 0,
      waveTimer: 2.2,
      lanes: REGIONS.map((r, i) => ({
        index: i,
        region: r,
        load: 0,          // 0..100 cooldown load
        full: false,      // overloaded -> routing here loses 1 SLA
        burst: false,     // temporary clean wind/hydro bonus
        flash: 0,         // visual flash timer
        flashColor: '#7EE2B8',
      })),
      queue: [],
      fx: [], // floating popups { text, color, x, y, life }
    };
  }

  function spawnJob(s) {
    const type = JOB_TYPES[(Math.random() * JOB_TYPES.length) | 0];
    const difficulty = Math.min(1, s.routed / 35);
    const maxSla = Math.max(2.6, 5.4 - difficulty * 2.4);
    s.queue.push({
      id: Math.random().toString(36).slice(2, 8),
      type,
      sla: maxSla,
      maxSla,
      createdAt: s.elapsed,
    });
  }

  function addFx(s, text, color, laneIdx) {
    s.fx.push({
      text,
      color,
      laneIdx,
      life: 0.9,
      maxLife: 0.9,
    });
  }

  function buildUI() {
    if (backdrop) return;
    backdrop = document.createElement('div');
    backdrop.className = 'gd-backdrop';
    backdrop.hidden = true;
    backdrop.innerHTML = `
      <div class="gd-cabinet" role="dialog" aria-modal="true" aria-label="Grid Dispatch">
        <span class="gd-bracket tl"></span>
        <span class="gd-bracket tr"></span>
        <span class="gd-bracket bl"></span>
        <span class="gd-bracket br"></span>

        <div class="gd-head">
          <div class="gd-title">
            <span class="gd-dot"></span>
            <span>GRID DISPATCH</span>
            <small>6-Region Router</small>
          </div>
          <div class="gd-head-actions">
            <button type="button" class="gd-icon-btn" id="gdMuteBtn" aria-label="Toggle sound">SFX ON</button>
            <button type="button" class="gd-icon-btn" id="gdRestartBtn" aria-label="Restart game">Restart [R]</button>
            <button type="button" class="gd-icon-btn" id="gdCloseBtn" aria-label="Close game">ESC</button>
          </div>
        </div>

        <div class="gd-hud">
          <div class="gd-stat"><span class="k">Score</span><span class="v" id="gdScore">0</span></div>
          <div class="gd-stat"><span class="k">Streak</span><span class="v hi" id="gdStreak">0×</span></div>
          <div class="gd-stat"><span class="k">Avg gCO₂</span><span class="v" id="gdAvg">—</span></div>
          <div class="gd-stat"><span class="k">High</span><span class="v" id="gdHigh">0</span></div>
          <div class="gd-stat"><span class="k">SLA</span><span class="v sla" id="gdLives">■■■</span></div>
        </div>

        <div class="gd-queue-bar">
          <span class="gd-q-label">ACTIVE JOB</span>
          <div class="gd-queue" id="gdQueue"></div>
        </div>

        <div class="gd-lanes" id="gdLanes"></div>

        <div class="gd-fx-layer" id="gdFxLayer" aria-hidden="true"></div>

        <div class="gd-gameover" id="gdGameOver" hidden>
          <h3>SLA BREACHED</h3>
          <p id="gdOverStats"></p>
          <button type="button" class="gd-play-again" id="gdPlayAgainBtn">Play again [R]</button>
        </div>

        <div class="gd-foot">
          <span>Keys <b>1–6</b> or click lane to route active job</span>
          <span>Avoid <b>FULL</b> · Prefer cleanest open region</span>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    el = {
      score: backdrop.querySelector('#gdScore'),
      streak: backdrop.querySelector('#gdStreak'),
      avg: backdrop.querySelector('#gdAvg'),
      high: backdrop.querySelector('#gdHigh'),
      lives: backdrop.querySelector('#gdLives'),
      queue: backdrop.querySelector('#gdQueue'),
      lanes: backdrop.querySelector('#gdLanes'),
      fx: backdrop.querySelector('#gdFxLayer'),
      over: backdrop.querySelector('#gdGameOver'),
      overStats: backdrop.querySelector('#gdOverStats'),
      muteBtn: backdrop.querySelector('#gdMuteBtn'),
    };

    // Build static lane buttons once for smooth 60fps updates
    el.lanes.innerHTML = REGIONS.map((r, i) => `
      <button type="button" class="gd-lane" data-lane="${i}">
        <div class="gd-lane-top">
          <span class="gd-key">${i + 1}</span>
          <span class="gd-lane-status" data-role="status">OPEN</span>
        </div>
        <div class="gd-lane-code">${r.code}</div>
        <div class="gd-lane-name">${r.name} · ${r.src}</div>
        <div class="gd-lane-ci">~${r.intensity} g/kWh</div>
        <div class="gd-load-track"><div class="gd-load-fill" data-role="load"></div></div>
      </button>
    `).join('');

    el.lanes.addEventListener('click', e => {
      const btn = e.target.closest('.gd-lane');
      if (btn && state?.phase === 'playing') routeToLane(Number(btn.dataset.lane));
    });

    backdrop.querySelector('#gdCloseBtn').addEventListener('click', closeGame);
    backdrop.querySelector('#gdRestartBtn').addEventListener('click', restartGame);
    backdrop.querySelector('#gdPlayAgainBtn').addEventListener('click', restartGame);
    el.muteBtn.addEventListener('click', () => {
      muted = !muted;
      el.muteBtn.textContent = muted ? 'SFX OFF' : 'SFX ON';
    });
    backdrop.addEventListener('click', e => {
      if (e.target === backdrop) closeGame();
    });
  }

  function triggerGameOver() {
    state.phase = 'over';
    if (state.score > state.highScore) {
      state.highScore = state.score;
      try { localStorage.setItem(HIGH_SCORE_KEY, String(state.highScore)); } catch {}
    }
    const avg = state.routed ? Math.round(state.totalIntensity / state.routed) : 0;
    el.overStats.innerHTML = `Score <b>${state.score}</b> · Routed <b>${state.routed}</b> · Best streak <b>${state.bestStreak}×</b> · Avg <b>${avg} gCO₂/kWh</b>`;
    el.over.hidden = false;
    beep(180, 0.25, 'sawtooth', 0.08);
    renderDOM();
  }

  function routeToLane(laneIdx) {
    if (!state || state.phase !== 'playing' || !state.queue.length) return;
    const lane = state.lanes[laneIdx];
    const job = state.queue.shift();

    if (lane.full) {
      state.slaLives = Math.max(0, state.slaLives - 1);
      state.streak = 0;
      lane.flash = 0.45;
      lane.flashColor = '#B23A2E';
      addFx(state, 'OVERLOADED −1 SLA', '#FF7B70', laneIdx);
      beep(160, 0.16, 'sawtooth', 0.07);
      if (state.slaLives <= 0) { triggerGameOver(); return; }
      renderDOM();
      return;
    }

    // Score strictly by carbon rank among currently open lanes
    const openLanes = state.lanes.filter(l => !l.full);
    const minOpenCi = Math.min(...openLanes.map(l => l.region.intensity));
    const isOptimal = lane.region.intensity === minOpenCi;
    const isClean = lane.region.intensity <= 230;

    let pts = job.type.basePts;
    let label = `+${pts}`;
    let color = '#C5D0F0';

    if (lane.burst) {
      pts += 80;
      state.streak++;
      label = `BURST +${pts}`;
      color = '#7EE2B8';
      beep(780, 0.1, 'triangle', 0.07);
    } else if (isOptimal) {
      pts += 60;
      state.streak++;
      label = `OPTIMAL +${pts}`;
      color = '#7EE2B8';
      beep(660, 0.09, 'triangle', 0.06);
    } else if (isClean) {
      state.streak++;
      label = `CLEAN +${pts}`;
      color = '#7EE2B8';
      beep(560, 0.08, 'triangle', 0.05);
    } else {
      state.streak = 0;
      pts = Math.max(40, Math.round(pts * 0.5));
      label = `HIGH CO₂ +${pts}`;
      color = '#F5B971';
      beep(340, 0.08, 'square', 0.04);
    }

    const mult = 1 + Math.floor(state.streak / 3) * 0.5;
    const gained = Math.round(pts * mult);
    state.score += gained;
    state.routed++;
    state.totalIntensity += lane.region.intensity;
    state.bestStreak = Math.max(state.bestStreak, state.streak);

    // Add load cooldown; hitting >= 100 briefly marks lane FULL
    lane.load = Math.min(100, lane.load + 46 + (lane.region.intensity <= 40 ? 18 : 0));
    if (lane.load >= 96) lane.full = true;
    lane.flash = 0.35;
    lane.flashColor = color;
    lane.burst = false;

    const multTag = mult > 1 ? ` (${mult}×)` : '';
    addFx(state, `${label}${multTag}`, color, laneIdx);

    if (state.score > state.highScore) {
      state.highScore = state.score;
      try { localStorage.setItem(HIGH_SCORE_KEY, String(state.highScore)); } catch {}
    }

    if (!state.queue.length) spawnJob(state);
    renderDOM();
  }

  function renderDOM() {
    if (!state) return;
    el.score.textContent = String(state.score);
    el.streak.textContent = `${state.streak}×`;
    el.high.textContent = String(state.highScore);
    const avg = state.routed ? Math.round(state.totalIntensity / state.routed) : null;
    el.avg.textContent = avg != null ? `${avg}` : '—';
    el.lives.innerHTML = [0, 1, 2].map(i =>
      `<span class="${i < state.slaLives ? 'on' : 'off'}">■</span>`
    ).join('');

    // Queue
    const active = state.queue[0];
    el.queue.innerHTML = state.queue.slice(0, 4).map((job, idx) => {
      const pct = Math.max(0, Math.min(100, (job.sla / job.maxSla) * 100));
      const urgent = pct < 32;
      return `
        <div class="gd-job ${idx === 0 ? 'active' : 'next'} ${urgent ? 'urgent' : ''}">
          <span class="gd-job-type" style="color:${job.type.color}">${job.type.code}</span>
          <div class="gd-fuse-track"><div class="gd-fuse-fill" style="width:${pct.toFixed(1)}%"></div></div>
          <span class="gd-job-t">${job.sla.toFixed(1)}s</span>
        </div>
      `;
    }).join('') || `<span class="gd-q-empty">${active ? '' : 'Awaiting job…'}</span>`;

    // Lanes
    const laneBtns = el.lanes.querySelectorAll('.gd-lane');
    state.lanes.forEach((lane, i) => {
      const btn = laneBtns[i];
      if (!btn) return;
      btn.classList.toggle('is-full', lane.full);
      btn.classList.toggle('is-burst', lane.burst);
      btn.classList.toggle('is-flash', lane.flash > 0);
      btn.style.setProperty('--flash-c', lane.flashColor);
      const st = btn.querySelector('[data-role="status"]');
      const ld = btn.querySelector('[data-role="load"]');
      if (st) {
        st.textContent = lane.full ? 'FULL' : lane.burst ? 'BURST' : 'OPEN';
      }
      if (ld) ld.style.width = `${Math.max(0, Math.min(100, lane.load)).toFixed(0)}%`;
    });

    // Floating popups
    el.fx.innerHTML = state.fx.map(f => {
      const prog = 1 - f.life / f.maxLife;
      const col = f.laneIdx % 3;
      const row = Math.floor(f.laneIdx / 3);
      const leftPct = 17 + col * 33;
      const topPct = 52 + row * 22 - prog * 8;
      return `<span class="gd-fx" style="left:${leftPct}%;top:${topPct}%;color:${f.color};opacity:${(1 - prog).toFixed(2)}">${f.text}</span>`;
    }).join('');
  }

  function step(ts) {
    if (!backdrop || backdrop.hidden || !state) return;
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;

    if (state.phase === 'playing') {
      state.elapsed += dt;

      // Cool down region loads
      state.lanes.forEach(lane => {
        if (lane.load > 0) {
          lane.load = Math.max(0, lane.load - dt * (lane.full ? 24 : 18));
          if (lane.full && lane.load <= 28) lane.full = false;
        }
        if (lane.flash > 0) lane.flash = Math.max(0, lane.flash - dt);
      });

      // Dynamic grid wave (random clean burst)
      state.waveTimer -= dt;
      if (state.waveTimer <= 0) {
        state.waveTimer = 4.5 + Math.random() * 2.5;
        state.lanes.forEach(l => { l.burst = false; });
        const candidates = state.lanes.filter(l => !l.full);
        if (candidates.length) {
          const pick = candidates[(Math.random() * candidates.length) | 0];
          pick.burst = true;
        }
      }

      // Spawn jobs faster as score grows
      state.spawnTimer -= dt;
      const interval = Math.max(0.95, 2.3 - Math.min(1.2, state.routed * 0.035));
      if (state.spawnTimer <= 0 && state.queue.length < 4) {
        spawnJob(state);
        state.spawnTimer = interval;
      }

      // Tick job SLA fuses
      const active = state.queue[0];
      if (active) {
        active.sla -= dt;
        if (active.sla <= 0) {
          state.queue.shift();
          state.slaLives = Math.max(0, state.slaLives - 1);
          state.streak = 0;
          addFx(state, 'SLA EXPIRED −1', '#FF7B70', 1);
          beep(190, 0.16, 'sawtooth', 0.07);
          if (state.slaLives <= 0) {
            triggerGameOver();
          } else if (!state.queue.length) {
            spawnJob(state);
          }
        }
      }

      // Decay FX
      state.fx = state.fx.filter(f => {
        f.life -= dt;
        return f.life > 0;
      });

      renderDOM();
    }

    raf = requestAnimationFrame(step);
  }

  function restartGame() {
    state = freshState();
    el.over.hidden = true;
    spawnJob(state);
    state.spawnTimer = 1.6;
    lastTs = 0;
    renderDOM();
    if (raf) cancelAnimationFrame(raf);
    raf = requestAnimationFrame(step);
  }

  function openGame() {
    buildUI();
    backdrop.hidden = false;
    document.body.classList.add('modal-open');
    restartGame();
  }

  function closeGame() {
    if (!backdrop) return;
    backdrop.hidden = true;
    document.body.classList.remove('modal-open');
    if (raf) { cancelAnimationFrame(raf); raf = null; }
  }

  // Hidden triggers (zero UI hints)
  addEventListener('keydown', e => {
    if (backdrop && !backdrop.hidden) {
      if (e.key === 'Escape') { closeGame(); return; }
      if (e.key.toLowerCase() === 'r') { restartGame(); return; }
      if (e.key.toLowerCase() === 'm') {
        muted = !muted;
        el.muteBtn.textContent = muted ? 'SFX OFF' : 'SFX ON';
        return;
      }
      if (state?.phase === 'playing' && /^[1-6]$/.test(e.key)) {
        routeToLane(Number(e.key) - 1);
      }
      return;
    }

    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;
    if (e.key.length === 1) {
      typed = (typed + e.key.toLowerCase()).slice(-8);
      if (WORDS.some(w => typed.endsWith(w))) {
        typed = '';
        openGame();
      }
    }
  });

  const boardHead = document.querySelector('#schedulerBoard .board-head');
  if (boardHead) {
    boardHead.addEventListener('click', () => {
      headClicks++;
      clearTimeout(headTimer);
      headTimer = setTimeout(() => { headClicks = 0; }, 1200);
      if (headClicks >= 3) {
        headClicks = 0;
        openGame();
      }
    });
  }
}
