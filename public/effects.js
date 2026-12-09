// ============================================================
// effects.js — Animations & Immersive Effects
// ============================================================

// ---- TEXT SCRAMBLE ----
class TextScramble {
  constructor(el) {
    this.el = el;
    this.chars = '!<>-_\\/[]{}=+*^?#01アカシタナ';
    this.update = this.update.bind(this);
  }
  setText(newText) {
    const len = newText.length;
    const promise = new Promise(resolve => this.resolve = resolve);
    this.queue = [];
    for (let i = 0; i < len; i++) {
      const start = Math.floor(Math.random() * 10);
      const end   = start + Math.floor(Math.random() * 10) + 4;
      this.queue.push({ to: newText[i], start, end, char: '' });
    }
    cancelAnimationFrame(this.raf);
    this.frame = 0;
    this.update();
    return promise;
  }
  update() {
    let output = '';
    let complete = 0;
    for (let i = 0; i < this.queue.length; i++) {
      const q = this.queue[i];
      if (this.frame >= q.end) {
        complete++;
        output += q.to === ' ' ? ' ' : `<span>${q.to}</span>`;
      } else if (this.frame >= q.start) {
        if (!q.char || Math.random() < 0.28) {
          q.char = this.chars[Math.floor(Math.random() * this.chars.length)];
        }
        output += `<span class="scramble-rand">${q.char}</span>`;
      } else {
        output += q.to === ' ' ? ' ' : `<span class="scramble-dim">${q.to}</span>`;
      }
    }
    this.el.innerHTML = output;
    if (complete === this.queue.length) {
      this.resolve();
    } else {
      this.raf = requestAnimationFrame(this.update);
      this.frame++;
    }
  }
}

function initScramble() {
  document.querySelectorAll('.hero-title .title-line').forEach((line, i) => {
    const text = line.textContent.trim();
    const scrambler = new TextScramble(line);
    setTimeout(() => scrambler.setText(text), 600 + i * 250);
  });
}

// ---- 3D CARD TILT ----
function initCardTilt() {
  document.querySelectorAll('.work-card').forEach(card => {
    card.addEventListener('mousemove', e => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width  - 0.5;
      const y = (e.clientY - r.top)  / r.height - 0.5;
      card.style.transform   = `perspective(700px) rotateY(${x * 10}deg) rotateX(${-y * 10}deg) translateZ(12px)`;
      card.style.transition  = 'transform 0.08s ease, border-color 0.28s, box-shadow 0.28s';
    });
    card.addEventListener('mouseleave', () => {
      card.style.transform  = '';
      card.style.transition = 'transform 0.55s cubic-bezier(0.23,1,0.32,1), border-color 0.28s, box-shadow 0.28s';
    });
  });
}

// ---- MAGNETIC BUTTONS ----
function initMagneticBtns() {
  document.querySelectorAll('.btn-primary, .btn-ghost, .nav-cta').forEach(btn => {
    btn.addEventListener('mousemove', e => {
      const r = btn.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width  / 2)) * 0.3;
      const dy = (e.clientY - (r.top  + r.height / 2)) * 0.3;
      btn.style.transform  = `translate(${dx}px, ${dy}px)`;
      btn.style.transition = 'transform 0.1s ease';
    });
    btn.addEventListener('mouseleave', () => {
      btn.style.transform  = '';
      btn.style.transition = 'transform 0.5s cubic-bezier(0.23,1,0.32,1)';
    });
  });
}

const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- BURST: lines and dots shoot out from a point (clicks, page changes, stats landing) ----
function burst(x, y, { lines = 10, dots = 8, size = 46, colors = ['var(--blue)', 'var(--green)'] } = {}) {
  if (REDUCED_MOTION) return;
  const b = document.createElement('div');
  b.className = 'fx-burst';
  b.style.left = x + 'px'; b.style.top = y + 'px';
  for (let i = 0; i < lines + dots; i++) {
    const isDot = i >= lines, a = (i / (isDot ? dots : lines)) * 360 + (isDot ? 18 : 0) + Math.random() * 8;
    const s = document.createElement('i');
    s.className = isDot ? 'fx-dot' : 'fx-line';
    s.style.setProperty('--a', a + 'deg');
    s.style.setProperty('--d', (size * (isDot ? 1.25 : 1) * (0.8 + Math.random() * 0.4)) + 'px');
    s.style.setProperty('--c', colors[i % colors.length]);
    b.appendChild(s);
  }
  document.body.appendChild(b);
  setTimeout(() => b.remove(), 750);
}
window.burst = burst;

// ---- PAGE TRANSITION: a circle grows from where you clicked, then the next page opens inside a growing hole ----
let _lastPointer = null;
addEventListener('pointerdown', e => { _lastPointer = { x: e.clientX, y: e.clientY, t: performance.now() }; }, true);
function initPageTransition() {
  const overlay = document.getElementById('pageTransOverlay');
  if (!overlay || window._ptWrapped) return;
  window._ptWrapped = true;
  const _orig = window.navigate;
  const tween = (ms, ease, step) => new Promise(done => {
    const t0 = performance.now();
    (function f(now) { const k = Math.min(1, (now - t0) / ms); step(ease(k)); k < 1 ? requestAnimationFrame(f) : done(); })(t0);
  });
  const easeIn = k => k * k * k, easeOut = k => 1 - (1 - k) ** 3;
  let busy = false;
  window.navigate = async function (page) {
    if (REDUCED_MOTION || busy) { _orig(page); setTimeout(() => { initCardTilt(); initMagneticBtns(); }, 80); return; }
    busy = true;
    const W = innerWidth, H = innerHeight;
    // start from the click that triggered this (if recent), otherwise from the top centre
    const p = _lastPointer && performance.now() - _lastPointer.t < 800 ? _lastPointer : { x: W / 2, y: 0 };
    const far = (x, y) => Math.hypot(Math.max(x, W - x), Math.max(y, H - y));
    burst(p.x, p.y, { lines: 12, dots: 10, size: 60 });
    overlay.classList.add('mask');
    overlay.style.webkitMaskImage = overlay.style.maskImage = 'none';
    await tween(320, easeIn, k => { overlay.style.clipPath = `circle(${(far(p.x, p.y) * k).toFixed(1)}px at ${p.x}px ${p.y}px)`; });
    _orig(page);
    overlay.style.clipPath = 'none';
    const cx = W / 2, cy = H * 0.45, R = far(cx, cy);
    await tween(560, easeOut, k => {
      const r = (R * k).toFixed(1);
      overlay.style.webkitMaskImage = overlay.style.maskImage =
        `radial-gradient(circle ${r}px at ${cx}px ${cy}px, transparent calc(100% - 2px), #000 100%)`;
    });
    overlay.classList.remove('mask');
    overlay.style.webkitMaskImage = overlay.style.maskImage = overlay.style.clipPath = '';
    busy = false;
    setTimeout(() => { initCardTilt(); initMagneticBtns(); }, 80);
  };
}

// ---- KINETIC TITLES: section titles flip in letter by letter when their section comes into view ----
function initKineticTitles() {
  if (REDUCED_MOTION) return;
  document.querySelectorAll('.section-title').forEach(title => {
    if (title.dataset.kinetic) return;
    title.dataset.kinetic = '1';
    title.setAttribute('aria-label', title.textContent.trim().replace(/\s+/g, ' '));
    let i = 0;
    const split = node => {
      [...node.childNodes].forEach(n => {
        if (n.nodeType === Node.ELEMENT_NODE) { split(n); return; }
        if (n.nodeType !== Node.TEXT_NODE || !n.textContent.trim()) return;
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
          const word = document.createElement('span');
          word.className = 'kt-w'; word.setAttribute('aria-hidden', 'true');
          for (const ch of part) {
            const l = document.createElement('span');
            l.className = 'kt-l'; l.textContent = ch; l.style.setProperty('--i', i++);
            word.appendChild(l);
          }
          frag.appendChild(word);
        });
        n.replaceWith(frag);
      });
    };
    split(title);
  });
}

// ---- BUTTON BURST: primary buttons fire a small burst where they're clicked ----
function initButtonBursts() {
  document.addEventListener('click', e => {
    const btn = e.target.closest('.btn-primary, .nav-cta');
    if (!btn || btn.closest('#page-admin, #page-admin-login')) return;
    if ((btn.getAttribute('onclick') || '').includes('navigate')) return; // the page transition bursts for these
    burst(e.clientX, e.clientY, { lines: 8, dots: 6, size: 34 });
  });
}

// ---- WORKS GRID STAGGER (MutationObserver) ----
function initWorksObserver() {
  const grid = document.getElementById('worksGrid');
  if (!grid) return;
  let firstRun = true;
  const obs = new MutationObserver(() => {
    const cards = grid.querySelectorAll('.work-card');
    if (!cards.length) return;
    if (!firstRun) return;
    firstRun = false;
    cards.forEach((card, i) => {
      card.style.opacity   = '0';
      card.style.transform = 'translateY(18px) scale(0.86)'; // pop in, overshoot, settle
      setTimeout(() => {
        card.style.transition = 'opacity 0.35s ease, transform 0.6s cubic-bezier(0.34,1.56,0.64,1), border-color 0.28s, box-shadow 0.28s';
        card.style.opacity    = '1';
        card.style.transform  = '';
      }, 60 + i * 75);
    });
    setTimeout(initCardTilt, cards.length * 75 + 100);
    firstRun = true; // allow re-stagger on filter
  });
  obs.observe(grid, { childList: true });
}

// ---- WORKS PARALLAX: layers drift at their data-speed relative to the viewport centre ----
function initWorksParallax() {
  const page = document.getElementById('page-works');
  if (!page || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // featured rows wipe in once when they reach the viewport
  const reveal = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); reveal.unobserve(e.target); }
  }), { threshold: 0.2 });
  const featured = document.getElementById('worksFeatured');
  if (featured) new MutationObserver(() => featured.querySelectorAll('.feature:not(.in)').forEach(f => reveal.observe(f)))
    .observe(featured, { childList: true });
  let ticking = false;
  const update = () => {
    ticking = false;
    if (!page.classList.contains('active')) return;
    const vh = innerHeight, k = innerWidth < 700 ? 0.5 : 1; // gentler on phones
    page.querySelectorAll('[data-speed]').forEach(el => {
      const r = el.parentElement.getBoundingClientRect(); // parent is unaffected by el's own transform
      const off = r.top + r.height / 2 - vh / 2;
      if (Math.abs(off) > vh * 1.5) return;
      el.style.transform = `translate3d(0, ${(off * el.dataset.speed * k).toFixed(1)}px, 0)`;
    });
  };
  const queue = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  // re-run when the page is shown or the grid is re-rendered (filtering)
  new MutationObserver(queue).observe(page, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
}

// ---- STAT GLOW ON HOVER ----
function initStatGlow() {
  document.querySelectorAll('.stat-item').forEach(item => {
    item.addEventListener('mouseenter', () => {
      const n = item.querySelector('.stat-num');
      if (n) n.style.textShadow = '0 0 24px var(--blue)';
    });
    item.addEventListener('mouseleave', () => {
      const n = item.querySelector('.stat-num');
      if (n) n.style.textShadow = '';
    });
  });
}

// ---- NAV LOGO CHROMATIC ABERRATION ----
function initNavChroma() {
  const logo = document.querySelector('.nav-logo');
  if (!logo) return;
  logo.addEventListener('mouseenter', () => {
    logo.classList.add('chroma');
  });
  logo.addEventListener('animationend', () => logo.classList.remove('chroma'));
}

// ---- MARQUEE PAUSE + LIFT ----
function initMarqueeLift() {
  document.querySelectorAll('.marquee-card').forEach(card => {
    card.style.transition = 'transform 0.28s ease, border-color 0.28s, box-shadow 0.28s';
    card.addEventListener('mouseenter', () => { card.style.transform = 'translateY(-5px)'; });
    card.addEventListener('mouseleave', () => { card.style.transform = ''; });
  });
}

// ---- ABOUT IMAGE SCAN SWEEP ----
function initImageScan() {
  const frame = document.querySelector('.about-img-frame');
  if (!frame) return;
  frame.addEventListener('mouseenter', () => frame.classList.add('scanning'));
  frame.addEventListener('animationend', () => frame.classList.remove('scanning'));
}

// ---- HERO AURORA BLOBS ----
// ---- REVEAL CHILDREN (CTA banner + anything not covered by .section observer) ----
function initRevealChildren() {
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        e.target.classList.add('visible');
        obs.unobserve(e.target);
      }
    });
  }, { threshold: 0.12 });
  const cta = document.querySelector('.cta-banner');
  if (cta) obs.observe(cta);
}

// ---- INIT ----
function initAllEffects() {
  initMagneticBtns();
  initNavChroma();
  initStatGlow();
  initWorksObserver();
  initWorksParallax();
  initMarqueeLift();
  initImageScan();
  initPageTransition();
  initRevealChildren();
  initKineticTitles();
  initButtonBursts();
}

document.addEventListener('DOMContentLoaded', () => {
  initAllEffects();
  setTimeout(initScramble, 400);
});
