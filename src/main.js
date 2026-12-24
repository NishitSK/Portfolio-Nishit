import './styles.css';
import { animate, stagger, scrambleText } from 'animejs';
import { gsap } from 'gsap';
import { REGIONS, PROJECTS, SKILL_DETAILS } from './data.js';
import { initGridDispatch } from './easter-game.js';
import { initGravityEgg } from './easter-gravity.js';

initGridDispatch();
initGravityEgg();

const prefersReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Toast feedback ----------
const toastEl = document.getElementById('toast');
let toastTimer = null;
function showToast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
}

// ---------- Scroll progress bar & section spy ----------
(function () {
  const progressBar = document.getElementById('scrollProgressBar');
  const spyEl = document.getElementById('sectionSpy');
  const sections = [...document.querySelectorAll('section[data-section]')];

  const bubbleMenu = document.getElementById('bubbleMenu');
  const darkSections = [...document.querySelectorAll('[data-theme="dark"]')];

  function updateScroll() {
    const docHeight = document.documentElement.scrollHeight - innerHeight;
    const pct = docHeight > 0 ? Math.min(1, Math.max(0, scrollY / docHeight)) : 0;
    if (progressBar) progressBar.style.transform = `scaleX(${pct.toFixed(4)})`;

    if (spyEl) {
      let current = '';
      for (const s of sections) {
        const rect = s.getBoundingClientRect();
        if (rect.top <= innerHeight * 0.35 && rect.bottom > 120) {
          current = s.dataset.section || '';
        }
      }
      if (current && scrollY > 180) {
        spyEl.textContent = current;
        spyEl.classList.add('visible');
      } else {
        spyEl.classList.remove('visible');
      }
    }

    if (bubbleMenu) {
      const overDark = darkSections.some(sec => {
        const r = sec.getBoundingClientRect();
        return r.top <= 48 && r.bottom >= 48;
      });
      bubbleMenu.dataset.navTheme = overDark ? 'dark' : 'light';
    }
  }

  addEventListener('scroll', updateScroll, { passive: true });
  addEventListener('resize', updateScroll, { passive: true });
  updateScroll();
})();

// ---------- Live IST clock (Mangaluru) ----------
(function () {
  const clockEl = document.getElementById('istClock');
  const contactClockEl = document.getElementById('contactIstClock');
  if (!clockEl && !contactClockEl) return;
  const fmt = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  function tick() {
    const val = `${fmt.format(new Date())} IST`;
    if (clockEl) clockEl.textContent = val;
    if (contactClockEl) contactClockEl.textContent = val;
  }
  tick();
  setInterval(tick, 1000);
})();

// ---------- Cursor spotlight on dark surfaces ----------
if (matchMedia('(pointer: fine)').matches && !prefersReduced) {
  document.querySelectorAll('.spotlight-surface').forEach(el => {
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  });
}

// ---------- Heading scramble decode ----------
if (!prefersReduced) {
  const headingObserver = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      animate(e.target, {
        innerHTML: scrambleText({ chars: 'uppercase', revealRate: 45 }),
        duration: 900,
        ease: 'outQuad',
      });
      headingObserver.unobserve(e.target);
    });
  }, { threshold: 0.55 });
  document.querySelectorAll('.sec-head h2').forEach(h => headingObserver.observe(h));
}

// ---------- Countup metrics ----------
function countUpMetrics(root) {
  const els = root.querySelectorAll('.countup');
  if (!els.length || prefersReduced) return;
  els.forEach(el => {
    const to = parseFloat(el.dataset.to);
    const decimals = parseInt(el.dataset.decimals || '0', 10);
    const suffix = el.dataset.suffix || '';
    const sign = to < 0 ? '−' : '';
    const target = Math.abs(to);
    const obj = { v: 0 };
    gsap.to(obj, {
      v: target,
      duration: 1.4,
      ease: 'power2.out',
      onUpdate: () => { el.textContent = sign + obj.v.toFixed(decimals) + suffix; },
    });
  });
}

// ---------- Section reveals ----------
const reveals = new Set(document.querySelectorAll('.reveal'));
function show(el) {
  el.classList.add('in');
  countUpMetrics(el);
  reveals.delete(el);
  io.unobserve(el);
}
const io = new IntersectionObserver(entries => {
  entries.forEach(e => { if (e.isIntersecting) show(e.target); });
}, { threshold: 0.05 });
reveals.forEach(el => io.observe(el));

function sweep() {
  reveals.forEach(el => {
    if (el.getBoundingClientRect().top < innerHeight) show(el);
  });
}
addEventListener('scroll', sweep, { passive: true });
sweep();

// ---------- Hero entrance ----------
const heroEls = document.querySelectorAll('.hero-in');
if (prefersReduced) {
  heroEls.forEach(el => { el.style.opacity = 1; });
} else {
  animate(heroEls, {
    opacity: [0, 1],
    translateY: [16, 0],
    ease: 'outQuad',
    duration: 700,
    delay: stagger(85, { start: 80 }),
  });
}

// ---------- Copy email / phone ----------
document.querySelectorAll('.copy-btn').forEach(btn => {
  btn.addEventListener('click', async () => {
    const value = btn.dataset.copy;
    const label = btn.dataset.label || 'Value';
    try {
      await navigator.clipboard.writeText(value);
      const orig = btn.textContent;
      btn.textContent = 'Copied';
      showToast(`${label} copied: ${value}`);
      setTimeout(() => { btn.textContent = orig; }, 1600);
    } catch {
      showToast(`Copy failed — ${value}`);
    }
  });
});

// ---------- Selected Work: Render, Filter & Dossier Modal ----------
(function () {
  const grid = document.getElementById('projGrid');
  const countEl = document.getElementById('projCount');
  const tabs = [...document.querySelectorAll('.filter-tab')];
  const modal = document.getElementById('projectModal');
  const modalKind = document.getElementById('modalKind');
  const modalBody = document.getElementById('modalBody');
  const modalCloseBtn = document.getElementById('modalCloseBtn');
  if (!grid) return;

  let lastTrigger = null;

  function buildProjectVisual(id) {
    if (id === 'squish') {
      return `
        <div class="proj-visual pv-squish" data-badge="Zero uploads" aria-hidden="true">
          <div class="pv-bar-row"><span>JPEG</span><div class="pv-bar-track"><div class="pv-bar-fill" style="width:100%"></div></div><span>100%</span></div>
          <div class="pv-bar-row"><span>WEBP</span><div class="pv-bar-track"><div class="pv-bar-fill webp" style="width:70%"></div></div><span>−25–34%</span></div>
        </div>
      `;
    }
    if (id === 'medallion') {
      return `
        <div class="proj-visual pv-medallion" data-badge="Lakehouse ETL" aria-hidden="true">
          <div class="pv-tier"><b>BRONZE</b><small>Raw</small></div>
          <span class="pv-arrow">→</span>
          <div class="pv-tier"><b>SILVER</b><small>Clean</small></div>
          <span class="pv-arrow">→</span>
          <div class="pv-tier gold"><b>GOLD</b><small>Delta</small></div>
        </div>
      `;
    }
    if (id === 'pantry') {
      return `
        <div class="proj-visual pv-pantry" data-badge="OCR + Expiry" aria-hidden="true">
          <div class="pv-ocr-box">
            <div class="pv-ocr-line"><span>Labels &amp; receipts</span><span class="exp">OCR</span></div>
            <div class="pv-ocr-line"><span>Shelf-life prediction</span><span class="soon">Alerts</span></div>
          </div>
          <div class="pv-score-pill"><b>Score</b><small>Recipes</small></div>
        </div>
      `;
    }
    return `
      <div class="proj-visual pv-forge" data-badge="GitHub sync" aria-hidden="true">
        <div class="pv-commits">
          <i class="l1"></i><i class="l2"></i><i></i><i class="l3"></i><i class="l1"></i>
          <i></i><i class="l3"></i><i class="l2"></i><i class="l1"></i><i class="l2"></i>
          <i class="l2"></i><i class="l1"></i><i class="l3"></i><i></i><i class="l3"></i>
        </div>
        <div class="pv-wireframe">
          <span class="pv-wf-bar"></span>
          <span class="pv-wf-sub"></span>
          <div class="pv-wf-grid"><span></span><span></span></div>
        </div>
      </div>
    `;
  }

  function renderCards() {
    grid.innerHTML = PROJECTS.map(p => `
      <article class="proj" data-category="${p.category}" data-id="${p.id}">
        ${buildProjectVisual(p.id)}
        <div class="proj-inner">
          <div class="proj-top">
            <p class="kind">${p.kind}</p>
            <span class="p-idx">${p.index}</span>
          </div>
          <h3>${p.title}</h3>
          <p class="proj-desc">${p.summary}</p>
          <p class="foot">${p.foot}</p>
          <div class="links">
            ${p.liveUrl ? `<a href="${p.liveUrl}" target="_blank" rel="noopener">Live ↗</a>` : ''}
            <a href="${p.repoUrl}" target="_blank" rel="noopener">${p.repoLabel || 'Repo ↗'}</a>
            ${p.offlineNote ? `<span class="offline">${p.offlineNote}</span>` : ''}
            <button type="button" class="proj-detail-btn" data-open-project="${p.id}">Architecture</button>
          </div>
        </div>
      </article>
    `).join('');
  }

  function applyFilter(filter) {
    let shown = 0;
    grid.querySelectorAll('.proj').forEach(card => {
      const match = filter === 'all' || card.dataset.category === filter;
      card.hidden = !match;
      if (match) shown++;
    });
    if (countEl) countEl.textContent = `Showing ${shown} of ${PROJECTS.length}`;
    tabs.forEach(t => {
      const active = t.dataset.filter === filter;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
  }

  function openProjectModal(projectId, triggerEl) {
    const p = PROJECTS.find(x => x.id === projectId);
    if (!p || !modal || !modalBody) return;
    lastTrigger = triggerEl || document.activeElement;
    if (modalKind) modalKind.textContent = `${p.index} · ${p.kind}`;
    modalBody.innerHTML = `
      <h3 class="modal-title" id="modalTitle">${p.title}</h3>
      <p class="modal-desc">${p.summary}</p>

      <div class="modal-pipeline" aria-label="System flow diagram">
        ${p.pipeline.map(node => `
          <div class="pipe-node">
            <span class="pn-step">${node.step}</span>
            <span class="pn-label">${node.label}</span>
          </div>
        `).join('')}
      </div>

      <div class="modal-constraint"><strong>Core constraint:</strong> ${p.constraint}</div>

      <ul class="modal-highlights">
        ${p.highlights.map(h => `<li>${h}</li>`).join('')}
      </ul>

      <div class="stack-tags">
        ${p.tags.map(t => `<span>${t}</span>`).join('')}
      </div>

      <div class="modal-foot">
        ${p.liveUrl ? `<a class="btn btn-solid" href="${p.liveUrl}" target="_blank" rel="noopener">Open live ↗</a>` : ''}
        <a class="btn btn-ghost" href="${p.repoUrl}" target="_blank" rel="noopener">View repository ↗</a>
        ${p.offlineNote ? `<span style="font-family:var(--mono);font-size:11.5px;color:var(--slate)">${p.offlineNote}</span>` : ''}
      </div>
    `;
    modal.hidden = false;
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
    modalCloseBtn?.focus();
  }

  function closeModal() {
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('modal-open');
    if (lastTrigger && typeof lastTrigger.focus === 'function') lastTrigger.focus();
  }

  renderCards();
  applyFilter('all');

  tabs.forEach(t => {
    t.addEventListener('click', () => applyFilter(t.dataset.filter));
  });

  grid.addEventListener('click', e => {
    const btn = e.target.closest('[data-open-project]');
    if (btn) openProjectModal(btn.dataset.openProject, btn);
  });

  // Expose modal opener for Command Palette
  window.__openProjectDossier = (id) => openProjectModal(id, document.activeElement);

  modalCloseBtn?.addEventListener('click', closeModal);
  modal?.addEventListener('click', e => {
    if (e.target === modal) closeModal();
  });
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && modal && !modal.hidden) closeModal();
  });
})();

// ---------- Command Palette (Ctrl+K / Cmd+K) ----------
(function () {
  const modal = document.getElementById('cmdModal');
  const openBtn = document.getElementById('cmdOpenBtn');
  const input = document.getElementById('cmdInput');
  const list = document.getElementById('cmdList');
  if (!modal || !input || !list) return;

  const actions = [
    { label: 'Jump to Experience', kind: 'Section', run: () => location.hash = '#experience' },
    { label: 'Jump to Selected Work', kind: 'Section', run: () => location.hash = '#work' },
    { label: 'Jump to Flagship Scheduler', kind: 'Section', run: () => location.hash = '#flagship' },
    { label: 'Jump to Technical Stack', kind: 'Section', run: () => location.hash = '#stack' },
    { label: 'Jump to About', kind: 'Section', run: () => location.hash = '#about' },
    { label: 'Jump to Contact', kind: 'Section', run: () => location.hash = '#contact' },
    ...PROJECTS.map(p => ({
      label: `Open ${p.title} Architecture`,
      kind: 'Dossier',
      run: () => window.__openProjectDossier?.(p.id),
    })),
    {
      label: 'Copy email (nishitsk42@gmail.com)',
      kind: 'Action',
      run: async () => {
        try {
          await navigator.clipboard.writeText('nishitsk42@gmail.com');
          showToast('Email copied: nishitsk42@gmail.com');
        } catch {
          showToast('Copy failed — nishitsk42@gmail.com');
        }
      },
    },
    {
      label: 'Download Resume PDF',
      kind: 'Action',
      run: () => {
        const a = document.createElement('a');
        a.href = 'resume.pdf';
        a.download = 'Nishit_SK_Resume.pdf';
        a.click();
      },
    },
  ];

  let filtered = actions;
  let activeIdx = 0;

  function renderList() {
    if (!filtered.length) {
      list.innerHTML = `<li class="cmd-item" style="color:var(--slate);cursor:default">No matching commands</li>`;
      return;
    }
    list.innerHTML = filtered.map((a, i) => `
      <li class="cmd-item ${i === activeIdx ? 'selected' : ''}" role="option" aria-selected="${i === activeIdx}" data-cmd-idx="${i}">
        <span>${a.label}</span>
        <span class="cmd-kind">${a.kind}</span>
      </li>
    `).join('');
  }

  function openCmd() {
    modal.hidden = false;
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
    input.value = '';
    filtered = actions;
    activeIdx = 0;
    renderList();
    setTimeout(() => input.focus(), 10);
  }

  function closeCmd() {
    modal.hidden = true;
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('modal-open');
  }

  function execute(idx) {
    const item = filtered[idx];
    if (!item) return;
    closeCmd();
    setTimeout(() => item.run(), 0);
  }

  openBtn?.addEventListener('click', openCmd);
  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    filtered = q ? actions.filter(a => a.label.toLowerCase().includes(q) || a.kind.toLowerCase().includes(q)) : actions;
    activeIdx = 0;
    renderList();
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIdx = filtered.length ? (activeIdx + 1) % filtered.length : 0;
      renderList();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIdx = filtered.length ? (activeIdx - 1 + filtered.length) % filtered.length : 0;
      renderList();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      execute(activeIdx);
    } else if (e.key === 'Escape') {
      closeCmd();
    }
  });
  list.addEventListener('click', e => {
    const li = e.target.closest('[data-cmd-idx]');
    if (li) execute(Number(li.dataset.cmdIdx));
  });
  modal.addEventListener('click', e => {
    if (e.target === modal) closeCmd();
  });
  addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      modal.hidden ? openCmd() : closeCmd();
    } else if (e.key === 'Escape' && !modal.hidden) {
      closeCmd();
    }
  });
})();

// ---------- Interactive Region Board (strictly factual data) ----------
(function () {
  const rowsRoot = document.getElementById('boardRows');
  const filterBtns = [...document.querySelectorAll('.sim-pill[data-region-filter]')];
  const sortBtns = [...document.querySelectorAll('.sim-pill[data-region-sort]')];
  const sdRegion = document.getElementById('sdRegion');
  const sdMeta = document.getElementById('sdMeta');
  const sdSavings = document.getElementById('sdSavings');
  const sdCap = document.getElementById('sdCap');
  const inspectNote = document.getElementById('regionInspectNote');
  if (!rowsRoot) return;

  const MIN_INTENSITY = 15;  // Norway
  const MAX_INTENSITY = 710; // Mumbai

  let activeFilter = 'all';
  let activeSort = 'asc';
  let selectedRegionId = 'eu-north-2';

  function render() {
    let list = REGIONS.filter(r => {
      if (activeFilter === 'low') return r.intensity < 300;
      if (activeFilter === 'high') return r.intensity >= 300;
      return true;
    });

    list = [...list].sort((a, b) =>
      activeSort === 'asc' ? a.intensity - b.intensity : b.intensity - a.intensity
    );

    rowsRoot.innerHTML = list.map(r => {
      const isSelected = selectedRegionId === r.id;
      const isLowest = r.id === 'eu-north-2';
      const badgeClass = isLowest ? 'optimal' : r.dirty ? 'filtered' : 'eligible';
      const badgeText = isLowest ? 'Lowest' : r.dirty ? 'High carbon' : 'Lower carbon';

      return `
        <div class="board-row ${isSelected ? 'winner' : ''}" data-region-id="${r.id}" tabindex="0" role="button" aria-label="${r.code} ${r.name}, ${r.src}, approximately ${r.intensity} grams CO2 per kWh">
          <span class="region">${r.code}<small>${r.name}</small></span>
          <span class="src">${r.src}</span>
          <span class="lat">${r.intensity === MIN_INTENSITY ? '1×' : `${(r.intensity / MIN_INTENSITY).toFixed(1)}×`} min</span>
          <div class="bar-track"><div class="bar ${r.dirty ? 'dirty' : ''}" style="width:${r.barPct}%"></div></div>
          <span class="ci">~${r.intensity} g/kWh<span class="row-badge ${badgeClass}">${badgeText}</span></span>
        </div>
      `;
    }).join('');

    const sel = REGIONS.find(x => x.id === selectedRegionId) || REGIONS[0];
    if (sel) {
      sdRegion.textContent = `${sel.code} · ${sel.name}`;
      sdMeta.textContent = `${sel.src} · ~${sel.intensity} gCO₂/kWh`;
      if (sel.id === 'ap-south-1') {
        sdSavings.textContent = '47×';
        if (sdCap) sdCap.textContent = 'higher than Norway (~15)';
      } else {
        const ratio = Math.round(MAX_INTENSITY / sel.intensity);
        sdSavings.textContent = `${ratio}×`;
        if (sdCap) sdCap.textContent = 'cleaner than Mumbai (~710)';
      }
      if (inspectNote) {
        const vsNorway = sel.intensity === MIN_INTENSITY
          ? 'Lowest carbon intensity region on this board.'
          : `${(sel.intensity / MIN_INTENSITY).toFixed(1)}× higher carbon intensity than Norway (~15 gCO₂/kWh).`;
        inspectNote.innerHTML = `<strong>${sel.code} (${sel.name}):</strong> ${vsNorway}`;
      }
    }
  }

  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.regionFilter;
      filterBtns.forEach(b => b.classList.toggle('active', b === btn));
      render();
    });
  });

  sortBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      activeSort = btn.dataset.regionSort;
      sortBtns.forEach(b => b.classList.toggle('active', b === btn));
      render();
    });
  });

  rowsRoot.addEventListener('click', e => {
    const row = e.target.closest('.board-row');
    if (!row) return;
    selectedRegionId = row.dataset.regionId;
    render();
  });

  rowsRoot.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const row = e.target.closest('.board-row');
    if (!row) return;
    e.preventDefault();
    selectedRegionId = row.dataset.regionId;
    render();
  });

  render();
})();

// ---------- ASCII split-flap portrait ----------
(function () {
  const RAMP = ' .`^",:;Il!i><~+_-?][}{1)(|ftjrxnuvczXYUJCLQOZmwqpdbkhao*#MW&8%B@$';
  const CYCLE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+-=[]{}|;:,.<>?';
  const FLIP_STEPS = 1;
  const CELL_ASPECT = 1.18;
  const ROW_STEP_MS = 34;
  const INTRA_ROW_STEP_MS = 2;

  const section = document.getElementById('portrait');
  const stage = document.getElementById('portraitStage');
  const grid = document.getElementById('asciiGrid');
  const img = document.getElementById('portraitSource');
  const statusEl = document.getElementById('portraitStatus');
  const replayBtn = document.getElementById('replayPortraitBtn');
  const togglePhotoBtn = document.getElementById('togglePhotoBtn');
  if (!section || !grid || !img) return;

  function colsForWidth() {
    const w = innerWidth;
    if (w <= 560) return 28;
    if (w <= 900) return 40;
    return 56;
  }

  let tiles = [];
  let cols = 0, rows = 0;
  let animating = false;
  let hasPlayedOnce = false;

  function sampleImage(sourceEl) {
    cols = colsForWidth();
    const aspect = sourceEl.naturalHeight / sourceEl.naturalWidth || 1.25;
    rows = Math.max(1, Math.round((cols * aspect) / CELL_ASPECT));

    const SS = 5;
    const canvas = document.createElement('canvas');
    canvas.width = cols * SS;
    canvas.height = rows * SS;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sourceEl, 0, 0, canvas.width, canvas.height);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);

    const raw = new Array(cols * rows);
    const rgb = new Array(cols * rows);
    let min = 1, max = 0;
    for (let ry = 0; ry < rows; ry++) {
      for (let rx = 0; rx < cols; rx++) {
        let sumR = 0, sumG = 0, sumB = 0;
        for (let sy = 0; sy < SS; sy++) {
          for (let sx = 0; sx < SS; sx++) {
            const px = (rx * SS + sx), py = (ry * SS + sy);
            const idx = (py * canvas.width + px) * 4;
            sumR += data[idx]; sumG += data[idx + 1]; sumB += data[idx + 2];
          }
        }
        const n = SS * SS;
        const r = sumR / n, g = sumG / n, b = sumB / n;
        const brightness = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const i = ry * cols + rx;
        raw[i] = brightness;
        rgb[i] = [r, g, b];
        if (brightness < min) min = brightness;
        if (brightness > max) max = brightness;
      }
    }

    const range = Math.max(max - min, 0.05);
    const chars = new Array(cols * rows);
    const colors = new Array(cols * rows);
    for (let i = 0; i < raw.length; i++) {
      const stretched = Math.min(1, Math.max(0, (raw[i] - min) / range));
      const idx = Math.min(RAMP.length - 1, Math.floor(stretched * RAMP.length));
      chars[i] = RAMP[idx];

      const [r, g, b] = rgb[i];
      const ratio = Math.min(4, stretched / Math.max(raw[i], 0.02));
      colors[i] = `rgb(${Math.min(255, Math.round(r * ratio))},${Math.min(255, Math.round(g * ratio))},${Math.min(255, Math.round(b * ratio))})`;
    }
    return { chars, colors };
  }

  function buildGrid(sample) {
    const { chars, colors } = sample;
    grid.style.setProperty('--cols', cols);
    const cellPx = Math.min(11, Math.max(5.5, Math.floor(390 / cols * 10) / 10));
    grid.style.setProperty('--cell', cellPx + 'px');
    grid.innerHTML = '';
    tiles = new Array(cols * rows);
    const frag = document.createDocumentFragment();
    for (let i = 0; i < chars.length; i++) {
      const span = document.createElement('span');
      span.className = 'flap';
      span.textContent = chars[i];
      span.style.setProperty('--tc', colors[i]);
      frag.appendChild(span);
      tiles[i] = { el: span, char: chars[i], color: colors[i] };
    }
    grid.appendChild(frag);
  }

  function waitTurn(el) {
    return new Promise(resolve => {
      let done = false;
      const finish = () => { if (done) return; done = true; resolve(); };
      el.addEventListener('transitionend', finish, { once: true });
      setTimeout(finish, 200);
    });
  }

  async function flipTile(tile, delay) {
    await new Promise(r => setTimeout(r, delay));
    for (let step = 0; step < FLIP_STEPS; step++) {
      tile.el.classList.add('rot');
      await waitTurn(tile.el);
      const isFinal = step === FLIP_STEPS - 1;
      tile.el.textContent = isFinal ? tile.char : CYCLE_CHARS[(Math.random() * CYCLE_CHARS.length) | 0];
      tile.el.classList.remove('rot');
      await waitTurn(tile.el);
    }
  }

  function playWave() {
    if (animating || prefersReduced || !tiles.length) return;
    if (stage?.classList.contains('show-photo')) {
      stage.classList.remove('show-photo');
      togglePhotoBtn?.setAttribute('aria-pressed', 'false');
    }
    animating = true;
    if (statusEl) statusEl.textContent = `Reconstructing ${rows} layers…`;
    tiles.forEach((tile, i) => {
      const row = Math.floor(i / cols), col = i % cols;
      const layer = rows - 1 - row;
      const sweepCol = layer % 2 === 0 ? col : (cols - 1 - col);
      flipTile(tile, layer * ROW_STEP_MS + sweepCol * INTRA_ROW_STEP_MS);
    });
    const worst = rows * ROW_STEP_MS + cols * INTRA_ROW_STEP_MS + FLIP_STEPS * 2 * 200 + 200;
    setTimeout(() => {
      animating = false;
      if (statusEl) statusEl.textContent = 'Hover to reveal';
    }, worst);
  }

  togglePhotoBtn?.addEventListener('click', () => {
    if (!stage) return;
    const isPhoto = stage.classList.toggle('show-photo');
    togglePhotoBtn.setAttribute('aria-pressed', String(isPhoto));
    if (statusEl) statusEl.textContent = isPhoto ? 'Original photo' : 'Hover to reveal';
  });

  // Interactive cursor X-ray lens revealing the real photo under ASCII
  if (stage && matchMedia('(pointer: fine)').matches) {
    stage.addEventListener('pointermove', e => {
      if (stage.classList.contains('show-photo')) return;
      const r = stage.getBoundingClientRect();
      stage.style.setProperty('--lx', `${e.clientX - r.left}px`);
      stage.style.setProperty('--ly', `${e.clientY - r.top}px`);
      stage.classList.add('lens-active');
    });
    stage.addEventListener('pointerleave', () => {
      stage.classList.remove('lens-active');
    });
  }

  replayBtn?.addEventListener('click', playWave);

  let activeSource = null;
  function init(sourceEl) {
    activeSource = sourceEl;
    buildGrid(sampleImage(sourceEl));
    if (prefersReduced) return;
    grid.addEventListener('click', () => {
      if (!stage) return;
      const isPhoto = stage.classList.toggle('show-photo');
      togglePhotoBtn?.setAttribute('aria-pressed', String(isPhoto));
      if (statusEl) statusEl.textContent = isPhoto ? 'Original photo' : 'Hover to reveal';
    });
    const once = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (e.isIntersecting && !hasPlayedOnce) {
          hasPlayedOnce = true;
          playWave();
          once.disconnect();
        }
      });
    }, { threshold: 0.35 });
    once.observe(section);
  }

  function placeholderSource() {
    const c = document.createElement('canvas');
    c.width = 200; c.height = 250;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 200, 250);
    const grad = ctx.createRadialGradient(100, 95, 10, 100, 95, 70);
    grad.addColorStop(0, '#ddd'); grad.addColorStop(1, '#000');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(100, 95, 55, 0, Math.PI * 2); ctx.fill();
    const ph = new Image();
    ph.onload = () => init(ph);
    ph.src = c.toDataURL();
  }

  let resizeTimer;
  addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const newCols = colsForWidth();
      if (newCols !== cols && activeSource) buildGrid(sampleImage(activeSource));
    }, 200);
  });

  if (img.complete) {
    if (img.naturalWidth) init(img); else placeholderSource();
  } else {
    img.addEventListener('load', () => init(img));
    img.addEventListener('error', placeholderSource);
  }
})();

// ---------- Bubble menu (nav) ----------
(function () {
  const toggle = document.getElementById('menuToggle');
  const overlay = document.getElementById('bubbleMenuItems');
  if (!toggle || !overlay) return;

  const pills = [...overlay.querySelectorAll('.pill-link')];
  const labels = [...overlay.querySelectorAll('.pill-label')];
  let isOpen = false;
  let isAnimating = false;

  pills.forEach(p => {
    p.style.setProperty('--item-rot', `${p.dataset.rotation || 0}deg`);
  });

  function applyRotationForWidth() {
    const isDesktop = innerWidth >= 900;
    pills.forEach(p => {
      p.style.setProperty('--item-rot', isDesktop ? `${p.dataset.rotation || 0}deg` : '0deg');
    });
  }
  applyRotationForWidth();
  addEventListener('resize', applyRotationForWidth);

  function open() {
    if (isAnimating || isOpen) return;
    isAnimating = true;
    isOpen = true;
    document.body.classList.add('menu-open');
    toggle.classList.add('open');
    toggle.setAttribute('aria-expanded', 'true');
    overlay.hidden = false;
    overlay.setAttribute('aria-hidden', 'false');

    if (prefersReduced) {
      gsap.set(pills, { '--pill-scale': 1 });
      gsap.set(labels, { y: 0, autoAlpha: 1 });
      isAnimating = false;
      return;
    }

    gsap.killTweensOf([...pills, ...labels]);
    gsap.set(pills, { '--pill-scale': 0 });
    gsap.set(labels, { y: 24, autoAlpha: 0 });

    pills.forEach((pill, i) => {
      const delay = i * 0.08 + gsap.utils.random(-0.03, 0.03);
      const tl = gsap.timeline({ delay, onComplete: () => { if (i === pills.length - 1) isAnimating = false; } });
      tl.to(pill, { '--pill-scale': 1, duration: 0.45, ease: 'back.out(1.5)' });
      if (labels[i]) {
        tl.to(labels[i], { y: 0, autoAlpha: 1, duration: 0.45, ease: 'power3.out' }, '-=0.4');
      }
    });
  }

  function close() {
    if (isAnimating || !isOpen) return;
    isOpen = false;
    document.body.classList.remove('menu-open');
    toggle.classList.remove('open');
    toggle.setAttribute('aria-expanded', 'false');
    overlay.setAttribute('aria-hidden', 'true');

    if (prefersReduced) {
      overlay.hidden = true;
      return;
    }

    isAnimating = true;
    gsap.killTweensOf([...pills, ...labels]);
    gsap.to(labels, { y: 24, autoAlpha: 0, duration: 0.18, ease: 'power3.in' });
    gsap.to(pills, {
      '--pill-scale': 0,
      duration: 0.18,
      ease: 'power3.in',
      onComplete: () => {
        overlay.hidden = true;
        isAnimating = false;
      },
    });
  }

  toggle.addEventListener('click', () => { isOpen ? close() : open(); });
  pills.forEach(pill => pill.addEventListener('click', close));
  overlay.addEventListener('click', e => {
    if (e.target === overlay) close();
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen) close(); });
})();

// ---------- Coupled Skill Wheel + Stack Grid ----------
(function () {
  const root = document.getElementById('skillWheel');
  const swrGroup = document.getElementById('swrGroup');
  const swrName = document.getElementById('swrName');
  const swrUsed = document.getElementById('swrUsed');
  const stackItems = [...document.querySelectorAll('#stackGrid li[data-skill]')];
  if (!root) return;

  const cfg = {
    fontSize: 1.7,
    spacing: 1.3,
    curve: 1,
    tilt: 8,
    blur: 1.5,
    fade: 0.22,
    minOpacity: 0.08,
    side: 'left',
    loop: true,
    smoothing: 180,
    draggable: true,
  };

  const remPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const rowH = Math.max(cfg.fontSize * cfg.spacing * remPx, 1);
  const n = SKILL_DETAILS.length;

  const itemEls = SKILL_DETAILS.map((skill, i) => {
    const el = document.createElement('div');
    el.className = 'option-wheel__item';
    el.id = `sw-item-${i}`;
    el.setAttribute('role', 'option');
    el.textContent = skill.name;
    el.addEventListener('click', () => { if (!dragMoved) applyTarget(closestEquivalent(i), true); });
    root.appendChild(el);
    return el;
  });

  function syncReadoutAndGrid(idx) {
    const skill = SKILL_DETAILS[idx];
    if (!skill) return;
    if (swrGroup) swrGroup.textContent = skill.group;
    if (swrName) swrName.textContent = skill.name;
    if (swrUsed) swrUsed.textContent = skill.usedIn;
    root.setAttribute('aria-activedescendant', `sw-item-${idx}`);
    stackItems.forEach(li => {
      li.classList.toggle('skill-active', li.dataset.skill === skill.key);
    });
  }

  let pos = 0;
  let target = 0;
  let rafId = null;
  let last = 0;
  let dragState = null;
  let dragMoved = false;
  let wheelTimer = null;

  function runFrame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const tau = Math.max(cfg.smoothing, 1) / 1000;
    const k = 1 - Math.exp(-dt / tau);
    let next = pos + (target - pos) * k;
    const settled = Math.abs(target - next) < 0.001;
    if (settled) next = target;
    pos = next;

    const mirror = cfg.side === 'right' ? -1 : 1;
    const tiltRad = (cfg.tilt * Math.PI) / 180;
    const R = tiltRad > 0.0005 ? rowH / tiltRad : 0;

    itemEls.forEach((el, i) => {
      let d = i - pos;
      if (cfg.loop && n > 1) {
        d = ((d % n) + n) % n;
        if (d > n / 2) d -= n;
      }
      const dist = Math.abs(d);
      let x = 0, y = d * rowH, rot = 0;
      if (R > 0) {
        const ang = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, d * tiltRad));
        y = R * Math.sin(ang);
        x = -mirror * R * (1 - Math.cos(ang)) * cfg.curve;
        rot = (mirror * ang * 180) / Math.PI;
      }
      el.style.transform = `translate(${x.toFixed(2)}px, calc(${y.toFixed(2)}px - 50%)) rotate(${rot.toFixed(3)}deg)`;
      el.style.opacity = String(Math.max(cfg.minOpacity, 1 - dist * cfg.fade));
      el.style.filter = cfg.blur > 0 ? `blur(${(dist * cfg.blur).toFixed(2)}px)` : 'none';
      el.style.setProperty('--ow-p', Math.max(0, 1 - Math.min(dist, 1)).toFixed(4));
    });

    rafId = settled ? null : requestAnimationFrame(runFrame);
  }

  function startLoop() {
    if (rafId != null) cancelAnimationFrame(rafId);
    last = performance.now();
    rafId = requestAnimationFrame(runFrame);
  }

  let selected = -1;
  function closestEquivalent(index) {
    const cur = target;
    let d = index - (((cur % n) + n) % n);
    if (cfg.loop && n > 1) {
      if (d > n / 2) d -= n;
      else if (d < -n / 2) d += n;
    }
    return cur + d;
  }

  function applyTarget(value, snap) {
    let v = value;
    if (!cfg.loop) v = Math.min(Math.max(v, 0), Math.max(n - 1, 0));
    if (snap) v = Math.round(v);
    target = v;
    const idx = ((Math.round(v) % n) + n) % n;
    if (idx !== selected) {
      selected = idx;
      itemEls.forEach((el, i) => {
        el.classList.toggle('option-wheel__item--selected', i === idx);
        el.setAttribute('aria-selected', String(i === idx));
      });
      syncReadoutAndGrid(idx);
    }
    startLoop();
  }

  root.addEventListener('wheel', e => {
    e.preventDefault();
    const delta = e.deltaMode === 1 ? e.deltaY * 24 : e.deltaY;
    const step = Math.max(-1, Math.min(1, delta / rowH));
    applyTarget(target + step, false);
    if (wheelTimer) clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => applyTarget(target, true), 140);
  }, { passive: false });

  root.addEventListener('pointerdown', e => {
    if (!cfg.draggable) return;
    dragState = { y: e.clientY, start: target, id: e.pointerId };
    dragMoved = false;
    root.classList.add('option-wheel--dragging');
  });
  root.addEventListener('pointermove', e => {
    if (!dragState) return;
    const dy = e.clientY - dragState.y;
    if (!dragMoved && Math.abs(dy) > 4) {
      dragMoved = true;
      root.setPointerCapture(dragState.id);
    }
    if (dragMoved) applyTarget(dragState.start - dy / rowH, false);
  });
  function endDrag() {
    if (!dragState) return;
    dragState = null;
    root.classList.remove('option-wheel--dragging');
    if (dragMoved) applyTarget(target, true);
  }
  root.addEventListener('pointerup', endDrag);
  root.addEventListener('pointercancel', endDrag);

  root.addEventListener('keydown', e => {
    let delta = null;
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') delta = -1;
    else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') delta = 1;
    if (delta == null) return;
    e.preventDefault();
    applyTarget(Math.round(target) + delta, true);
  });

  // Bidirectional coupling: clicking a Stack grid item spins the wheel to it
  stackItems.forEach(li => {
    li.addEventListener('click', () => {
      const idx = SKILL_DETAILS.findIndex(s => s.key === li.dataset.skill);
      if (idx !== -1) applyTarget(closestEquivalent(idx), true);
    });
  });

  applyTarget(0, true);
})();

// Hidden interactive module
(function () {
  const SEQ = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  let buf = [];
  let logoClicks = 0;
  let logoTimer = null;
  let overlay = null;
  let outEl = null;
  let inputEl = null;

  function ensureUI() {
    if (overlay) return;
    overlay = document.createElement('div');
    overlay.className = 'sys-egg-backdrop';
    overlay.hidden = true;
    overlay.innerHTML = `
      <div class="sys-egg-term" role="dialog" aria-modal="true" aria-label="Debug console">
        <div class="sys-egg-bar">
          <span>root@portfolio:~# tty0</span>
          <button type="button" class="sys-egg-close">ESC</button>
        </div>
        <div class="sys-egg-out" id="sysEggOut"></div>
        <form class="sys-egg-form" id="sysEggForm" autocomplete="off">
          <span>$&gt;</span>
          <input class="sys-egg-input" id="sysEggInput" type="text" spellcheck="false" aria-label="Terminal input">
        </form>
      </div>
    `;
    document.body.appendChild(overlay);
    outEl = overlay.querySelector('#sysEggOut');
    inputEl = overlay.querySelector('#sysEggInput');
    overlay.querySelector('.sys-egg-close').addEventListener('click', closeEgg);
    overlay.addEventListener('click', e => { if (e.target === overlay) closeEgg(); });
    overlay.querySelector('#sysEggForm').addEventListener('submit', e => {
      e.preventDefault();
      const raw = inputEl.value.trim();
      inputEl.value = '';
      if (!raw) return;
      handleCmd(raw);
    });
  }

  function printLine(html) {
    const div = document.createElement('div');
    div.innerHTML = html;
    outEl.appendChild(div);
    outEl.scrollTop = outEl.scrollHeight;
  }

  function openEgg() {
    ensureUI();
    overlay.hidden = false;
    document.body.classList.add('modal-open');
    if (!outEl.childNodes.length) {
      printLine('<span class="eg-ok">[OK]</span> handshake accepted.');
      printLine('<span class="eg-hi">nishit@mangaluru</span> — backend · cloud · data');
      printLine('type <span class="eg-ok">help</span> for commands.');
    }
    setTimeout(() => inputEl?.focus(), 20);
  }

  function closeEgg() {
    if (!overlay) return;
    overlay.hidden = true;
    document.body.classList.remove('modal-open');
  }

  function handleCmd(raw) {
    const cmd = raw.toLowerCase();
    printLine(`<span class="eg-hi">$&gt;</span> ${raw.replace(/</g, '&lt;')}`);
    if (cmd === 'help') {
      printLine('commands: <span class="eg-ok">whoami</span>, <span class="eg-ok">status</span>, <span class="eg-ok">blueprint</span>, <span class="eg-ok">sudo</span>, <span class="eg-ok">clear</span>, <span class="eg-ok">exit</span>');
    } else if (cmd === 'whoami') {
      printLine('Nishit S K — B.E. CSE \'27, Sahyadri College, Mangaluru.');
    } else if (cmd === 'status') {
      printLine('<span class="eg-ok">EU-NORTH-2</span> ~15 gCO₂/kWh · <span class="eg-warn">AP-SOUTH-1</span> ~710 gCO₂/kWh · gap: 47×');
    } else if (cmd === 'blueprint') {
      const on = document.documentElement.classList.toggle('blueprint-mode');
      printLine(`blueprint mode: <span class="eg-ok">${on ? 'ON' : 'OFF'}</span>`);
    } else if (cmd === 'sudo' || cmd.startsWith('sudo ')) {
      printLine('<span class="eg-warn">nice try.</span> access logged.');
    } else if (cmd === 'clear') {
      outEl.innerHTML = '';
    } else if (cmd === 'exit' || cmd === 'quit') {
      closeEgg();
    } else {
      printLine(`command not found: ${cmd}. try <span class="eg-ok">help</span>.`);
    }
  }

  addEventListener('keydown', e => {
    if (overlay && !overlay.hidden && e.key === 'Escape') {
      closeEgg();
      return;
    }
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    buf.push(key);
    if (buf.length > SEQ.length) buf.shift();
    if (SEQ.every((k, i) => buf[i] === k)) {
      buf = [];
      openEgg();
    }
  });

  const logoTrigger = document.querySelector('.logo-bubble');
  if (logoTrigger) {
    logoTrigger.addEventListener('click', e => {
      logoClicks++;
      clearTimeout(logoTimer);
      logoTimer = setTimeout(() => { logoClicks = 0; }, 2000);
      if (logoClicks >= 2) {
        e.preventDefault();
      }
      if (logoClicks >= 7) {
        logoClicks = 0;
        openEgg();
      }
    });
  }
})();

// Second hidden interactive module
(function () {
  const CHARS = '01CO2gWh~+·/\\|[]#';
  const WORD = 'rain';
  let typed = '';
  let footClicks = 0;
  let footTimer = null;
  let canvas = null;
  let raf = null;

  function stopRain() {
    if (raf) cancelAnimationFrame(raf);
    raf = null;
    if (canvas) {
      canvas.remove();
      canvas = null;
    }
  }

  function startRain() {
    if (canvas) { stopRain(); return; }
    canvas = document.createElement('canvas');
    canvas.className = 'grid-rain-canvas';
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const fontSize = 15;
    let width = (canvas.width = innerWidth);
    let height = (canvas.height = innerHeight);
    let cols = Math.ceil(width / fontSize);
    let drops = Array.from({ length: cols }, () => Math.random() * -40);
    let mx = width / 2;

    const onResize = () => {
      if (!canvas) return;
      width = canvas.width = innerWidth;
      height = canvas.height = innerHeight;
      cols = Math.ceil(width / fontSize);
      drops = Array.from({ length: cols }, (_, i) => drops[i] ?? Math.random() * -40);
    };
    const onMove = e => { mx = e.clientX; };
    addEventListener('resize', onResize);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('click', () => {
      removeEventListener('resize', onResize);
      stopRain();
    });

    function draw() {
      if (!canvas) return;
      ctx.fillStyle = 'rgba(3, 5, 12, 0.08)';
      ctx.fillRect(0, 0, width, height);
      ctx.font = `${fontSize}px "IBM Plex Mono", ui-monospace, monospace`;

      for (let i = 0; i < drops.length; i++) {
        const x = i * fontSize;
        const y = drops[i] * fontSize;
        const nearCursor = Math.abs(x - mx) < 90;
        ctx.fillStyle = nearCursor ? '#7EE2B8' : (i % 5 === 0 ? '#6E8CFF' : '#2544A8');
        const ch = CHARS[(Math.random() * CHARS.length) | 0];
        ctx.fillText(ch, x, y);
        if (y > height && Math.random() > 0.975) drops[i] = 0;
        drops[i] += nearCursor ? 1.25 : 0.72;
      }
      raf = requestAnimationFrame(draw);
    }
    draw();
  }

  addEventListener('keydown', e => {
    if (canvas && e.key === 'Escape') { stopRain(); return; }
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;
    if (e.key.length === 1) {
      typed = (typed + e.key.toLowerCase()).slice(-WORD.length);
      if (typed === WORD) {
        typed = '';
        startRain();
      }
    }
  });

  const footerCopy = document.querySelector('footer.bottom .wrap span');
  if (footerCopy) {
    footerCopy.addEventListener('click', () => {
      footClicks++;
      clearTimeout(footTimer);
      footTimer = setTimeout(() => { footClicks = 0; }, 2000);
      if (footClicks >= 5) {
        footClicks = 0;
        startRain();
      }
    });
  }
})();
