// ============================================================
// app.js — Mark00s Portfolio (async API version)
// ============================================================

let currentPage = 'home';
let selectedStars = 5;

// Visitor-submitted text must never become markup.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const stars = n => { const k = Math.min(5, Math.max(0, Math.round(+n) || 0)); return '★'.repeat(k) + '☆'.repeat(5 - k); };

// ---- INIT ----
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('yr').textContent = new Date().getFullYear();
  navigate('home');
  initStarPicker();
  initScrollReveal();
});

// ---- NAVIGATION ----
function navigate(page) {
  // never flash the admin shell to someone who hasn't signed in (renderAdmin re-checks with the server)
  if (page === 'admin' && !sessionStorage.getItem('admin_auth')) page = 'admin-login';
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));

  const isAdmin = ['admin-login', 'admin'].includes(page);
  document.getElementById('navbar').style.display     = isAdmin ? 'none' : '';
  document.getElementById('siteFooter').style.display = isAdmin ? 'none' : '';

  const pageEl = document.getElementById('page-' + page);
  if (!pageEl) return;
  pageEl.classList.add('active');
  window.scrollTo(0, 0);
  currentPage = page;

  const navMap = { home: 0, about: 1, works: 2, reviews: 3 };
  const navLinks = document.querySelectorAll('.nav-link');
  if (navMap[page] !== undefined && navLinks[navMap[page]])
    navLinks[navMap[page]].classList.add('active');

  if (page === 'home')    renderHome();
  if (page === 'about')   renderAbout();
  if (page === 'works')   renderWorks();
  if (page === 'reviews') renderReviews();
  if (page === 'admin')   renderAdmin();

  setTimeout(initScrollReveal, 100);
}

// ---- HOME ----
async function renderHome() {
  renderCarousel();   // drawing the book's pages takes a moment; don't hold up the rest of home
  await renderReviewsMarquee();
  await renderHeroStack();
  await renderStats();
  setTimeout(animateStats, 600);
}

async function renderStats() {
  const grid = document.getElementById('statsGrid');
  if (!grid) return;
  try {
    const about = await DB.getAbout();
    const stats = about.stats || [
      { num: 40, suffix: '+',   label: 'Projects Shipped' },
      { num: 98, suffix: '%',   label: 'Client Satisfaction' },
      { num: 5,  suffix: 'yrs', label: 'In The Game' },
      { num: 12, suffix: 'k+',  label: 'Lines Committed' },
    ];
    grid.innerHTML = stats.map(s => `
      <div class="stat-item">
        <div class="stat-bar"></div>
        <span class="stat-num" data-target="${s.num}">0</span>
        <span class="stat-suf">${s.suffix}</span>
        <p>${s.label}</p>
      </div>
    `).join('');
  } catch {
    grid.innerHTML = '';
  }
}

// ---- SCROLL PROGRESS ----
window.addEventListener('scroll', () => {
  const el = document.getElementById('scrollProgress');
  if (!el) return;
  const pct = (window.scrollY / (document.documentElement.scrollHeight - window.innerHeight)) * 100;
  el.style.width = Math.min(pct, 100) + '%';
}, { passive: true });

// ---- HERO STACK ----
async function renderHeroStack() {
  const el = document.getElementById('heroStack');
  if (!el) return;
  try {
    const a = await DB.getAbout();
    const stack = (a.stack || 'React,Node.js,Unity,C#,PostgreSQL,Python,Docker').split(',');
    // two ghost copies follow each chip a beat behind as it flies in: a motion trail (see .sp-wrap in style.css)
    el.innerHTML = stack.map((s, i) => {
      const t = esc(s.trim());
      return `<span class="sp-wrap" style="--i:${i}"><span class="stack-pill sp-ghost g2" aria-hidden="true">${t}</span><span class="stack-pill sp-ghost g1" aria-hidden="true">${t}</span><span class="stack-pill">${t}</span></span>`;
    }).join('');
  } catch {}
}

// ---- SELECTED BUILDS (sketchbook, see sketchbook.js) ----
async function renderCarousel() {
  let items = [];
  try { items = await DB.getFeaturedWorks(); } catch {}
  // admin-picked highlights lead the book, in their chosen order
  items.sort((a, b) => (+a.highlight || 99) - (+b.highlight || 99));
  await window.initSketchbook(items);
}

// ---- STATS ----
// Count-up once the stats are on screen: runs a little past the target, settles back,
// then the card lands with a small shake and a burst.
function animateStats() {
  const grid = document.getElementById('statsGrid');
  if (!grid) return;
  const nums = [...grid.querySelectorAll('.stat-num')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) { nums.forEach(el => { el.textContent = el.dataset.target; }); return; }
  nums.forEach(el => { el.textContent = '0'; });
  const easeOutBack = k => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2; // overshoots ~8%, ends exactly at 1
  const run = (el, delay) => setTimeout(() => {
    const target = parseInt(el.dataset.target) || 0, t0 = performance.now(), ms = 1400;
    // a percentage never shows more than 100 while it overshoots
    const cap = (el.nextElementSibling?.textContent || '').includes('%') ? Math.max(100, target) : Infinity;
    (function f(now) {
      const k = Math.min(1, (now - t0) / ms);
      el.textContent = Math.min(cap, Math.round(target * easeOutBack(k)));
      if (k < 1) return requestAnimationFrame(f);
      const card = el.closest('.stat-item');
      card.classList.remove('land'); void card.offsetWidth; card.classList.add('land');
      const r = el.getBoundingClientRect();
      window.burst?.(r.left + r.width / 2, r.top + r.height / 2, { lines: 10, dots: 6, size: 40 });
    })(t0);
  }, delay);
  const obs = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    obs.disconnect();
    nums.forEach((el, i) => run(el, i * 180));
  }, { threshold: 0.4 });
  obs.observe(grid);
}

// ---- REVIEWS MARQUEE ----
async function renderReviewsMarquee() {
  const marquee = document.getElementById('reviewsMarquee');
  if (!marquee) return;
  try {
    const reviews = (await DB.getReviews()).slice(0, 8);
    const cards = reviews.map(r => `
      <div class="marquee-card" onclick="navigate('reviews')">
        <div class="marquee-stars">${stars(r.rating)}</div>
        <p>"${esc(r.text)}"</p>
        <div class="marquee-author"><strong>${esc(r.name)}</strong><span>${esc(r.role)}</span></div>
      </div>`).join('');
    marquee.innerHTML = cards + cards;
  } catch {}
}

// ---- ABOUT ----
async function renderAbout() {
  try {
    const a = await DB.getAbout();
    setEl('aboutNameDisplay', a.name || 'Mark00s');
    setEl('aboutRoleDisplay', a.role || 'Full Stack & Game Developer');
    const bioEl = document.getElementById('aboutBioDisplay');
    if (bioEl) bioEl.innerHTML = a.bio || '';
    const skillsEl = document.getElementById('skillsDisplay');
    if (skillsEl && a.skills)
      skillsEl.innerHTML = a.skills.split(',').map(s => `<span class="skill-tag">${s.trim()}</span>`).join('');
    const imgEl = document.getElementById('aboutImgDisplay');
    if (imgEl && a.photo) {
      imgEl.style.backgroundImage = `url('${a.photo}')`;
      imgEl.style.backgroundSize = 'cover';
      imgEl.style.backgroundPosition = 'center';
      const ph = imgEl.querySelector('.img-placeholder-text');
      if (ph) ph.style.display = 'none';
    }
    const socialEl = document.getElementById('socialLinksDisplay');
    if (socialEl && a.social)
      socialEl.innerHTML = a.social.split('\n').map(line => {
        const [label, url] = line.split('|');
        return label && url ? `<a href="${url.trim()}" class="social-link" target="_blank">${label.trim()}</a>` : '';
      }).join('');
  } catch (e) { console.error('renderAbout:', e); }
}

// ---- WORKS ----
async function renderWorks() {
  try {
    const works = await DB.getWorks();
    const cats  = [...new Set(works.map(w => w.cat))];
    const filterEl = document.getElementById('worksFilter');
    if (filterEl)
      filterEl.innerHTML =
        `<button class="filter-btn active" data-filter="all" onclick="filterWorks('all',this)">all</button>` +
        cats.map(c => `<button class="filter-btn" data-filter="${c}" onclick="filterWorks('${c}',this)">${c}</button>`).join('');
    renderWorksGrid(works);
  } catch (e) { console.error('renderWorks:', e); }
}

async function filterWorks(cat, btn) {
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  const works = await DB.getWorks();
  renderWorksGrid(cat === 'all' ? works : works.filter(w => w.cat === cat));
}

function renderWorksGrid(works) {
  const grid = document.getElementById('worksGrid');
  if (!grid) return;
  const fallback = 'https://images.unsplash.com/photo-1538481199705-c710c4e965fc?w=800';
  const tagsOf = w => (w.tags || '').split(',').map(t => `<span>${t.trim()}</span>`).join('');
  // works picked as highlights in the admin (#1, #2, …) get the editorial parallax rows;
  // with none picked, the first 3 do. Everything else goes in the grid below.
  const picked = works.filter(w => +w.highlight > 0).sort((a, b) => a.highlight - b.highlight);
  const top = picked.length ? picked : works.slice(0, 3);
  const featured = document.getElementById('worksFeatured');
  if (featured) featured.innerHTML = top.map((w, i) => `
      <article class="feature${i % 2 ? ' flip' : ''}" onclick="openModal('${w._id}')">
        <span class="feature-num" data-speed="0.22" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span>
        <div class="feature-frame">
          <div class="feature-img" data-speed="-0.14" style="background-image:url('${w.img || fallback}')"></div>
        </div>
        <div class="feature-text" data-speed="-0.06">
          <span class="work-cat">${w.cat}</span>
          <h3 class="feature-title">${w.title}</h3>
          <div class="work-tech">${tagsOf(w)}</div>
          <span class="work-view">// view_project →</span>
        </div>
      </article>`).join('');
  const rest = featured ? works.filter(w => !top.includes(w)) : works;
  // portrait (phone) screenshots get their own row: mixed in, they stretch every wide card beside them
  const wide = rest.filter(w => w.imgOrientation !== 'portrait');
  const tall = rest.filter(w => w.imgOrientation === 'portrait');
  grid.innerHTML = (featured && wide.length ? '<span class="section-tag works-more-tag">// more_projects</span>' : '')
    + wide.map(workCard).join('')
    + (tall.length ? `<span class="section-tag works-more-tag">// mobile_apps</span><div class="works-grid-tall">${tall.map(workCard).join('')}</div>` : '');

  function workCard(w) {
    const tags = tagsOf(w);
    return `
      <div class="work-card" onclick="openModal('${w._id}')">
        <div class="work-img${w.imgOrientation === 'portrait' ? ' portrait' : ''}">
          <div class="work-img-bg" data-speed="-0.08" style="background-image:url('${w.img || fallback}')"></div>
          <div class="work-overlay">
            <span class="work-cat">${w.cat}</span>
            <h3>${w.title}</h3>
            <div class="work-tech">${tags}</div>
            <span class="work-view">// view_project →</span>
          </div>
        </div>
      </div>`;
  }
}

// ---- MODAL ----
let _allWorks = [];
async function openModal(id) {
  try {
    if (!_allWorks.length) _allWorks = await DB.getWorks();
    const work = _allWorks.find(w => w._id === id);
    if (!work) return;
    const fallback = 'https://images.unsplash.com/photo-1538481199705-c710c4e965fc?w=800';
    const modalImg = document.getElementById('modalImg');
    modalImg.src = work.img || fallback;
    modalImg.className = work.imgOrientation === 'portrait' ? 'portrait' : '';
    // screenshot gallery: thumbnails swap the big image
    const shots = (work.gallery || []).length ? [...new Set([work.img, ...work.gallery].filter(Boolean))] : [];
    const galleryEl = document.getElementById('modalGallery');
    if (shots.length) modalImg.className = 'shot';
    if (galleryEl) {
      galleryEl.innerHTML = shots.map((s, i) => `<button class="modal-thumb${i ? '' : ' active'}" style="background-image:url('${s}')" aria-label="screenshot ${i + 1}"></button>`).join('');
      galleryEl.querySelectorAll('.modal-thumb').forEach((b, i) => b.onclick = e => {
        e.stopPropagation(); modalImg.src = shots[i];
        galleryEl.querySelectorAll('.modal-thumb').forEach(t => t.classList.toggle('active', t === b));
      });
    }
    document.getElementById('modalTitle').textContent = work.title;
    document.getElementById('modalCat').textContent   = work.cat;
    document.getElementById('modalDesc').textContent  = work.desc;
    const tagsEl = document.getElementById('modalTags');
    if (tagsEl) tagsEl.innerHTML = (work.tags || '').split(',').map(t => `<span>${t.trim()}</span>`).join('');
    document.getElementById('workModal').classList.add('active');
    document.body.style.overflow = 'hidden';
  } catch (e) { console.error('openModal:', e); }
}
function closeModal() {
  document.getElementById('workModal').classList.remove('active');
  document.body.style.overflow = '';
}

// ---- CONTACT MODAL ----
function openContact() {
  document.getElementById('contactModal').classList.add('active');
  document.body.style.overflow = 'hidden';
  document.getElementById('contactFormMsg').textContent = '';
  document.getElementById('cSubmitBtn').disabled = false;
  document.getElementById('cSubmitBtn').innerHTML = '<span class="btn-icon">▶</span> Send Message';
}

function closeContact() {
  document.getElementById('contactModal').classList.remove('active');
  document.body.style.overflow = '';
}

async function submitContact() {
  const name    = document.getElementById('cName').value.trim();
  const email   = document.getElementById('cEmail').value.trim();
  const subject = document.getElementById('cSubject').value.trim();
  const message = document.getElementById('cMessage').value.trim();
  if (!name || !email || !message) {
    flash('contactFormMsg', '// error: name, email, and message are required', 'error');
    return;
  }
  const btn = document.getElementById('cSubmitBtn');
  btn.disabled = true;
  btn.innerHTML = '<span class="btn-icon">▶</span> Sending...';
  try {
    await DB.sendContact({ name, email, subject, message });
    flash('contactFormMsg', '// message sent — I\'ll be in touch soon!', 'success');
    document.getElementById('cName').value    = '';
    document.getElementById('cEmail').value   = '';
    document.getElementById('cSubject').value = '';
    document.getElementById('cMessage').value = '';
    btn.innerHTML = '<span class="btn-icon">▶</span> Send Message';
    setTimeout(closeContact, 2500);
  } catch (e) {
    flash('contactFormMsg', '// ' + (e.message || 'send failed — try again'), 'error');
    btn.disabled = false;
    btn.innerHTML = '<span class="btn-icon">▶</span> Send Message';
  }
}

document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeModal(); closeContact(); } });

// ---- REVIEWS ----
async function renderReviews() {
  try {
    const reviews = await DB.getReviews();
    const avg = await DB.getAvgRating();
    setEl('avgRatingDisplay', avg);
    setEl('avgStarsDisplay', '★'.repeat(Math.round(avg)) + '☆'.repeat(5 - Math.round(avg)));
    setEl('totalReviewsDisplay', `${reviews.length} review${reviews.length !== 1 ? 's' : ''}`);
    const grid = document.getElementById('reviewsFullGrid');
    if (!grid) return;
    grid.innerHTML = reviews.map(r => `
      <div class="review-card">
        <div class="review-stars">${stars(r.rating)}</div>
        <p class="review-text">"${esc(r.text)}"</p>
        <div class="review-author">
          <strong>${esc(r.name)}</strong>
          <span>${esc(r.role)}</span>
          <small>${esc(r.date)}</small>
        </div>
      </div>`).join('');
  } catch (e) { console.error('renderReviews:', e); }
}

// ---- STAR PICKER ----
function initStarPicker() {
  const picker = document.getElementById('starPicker');
  if (!picker) return;
  picker.querySelectorAll('span').forEach(star => {
    star.addEventListener('click', () => {
      selectedStars = parseInt(star.dataset.val);
      picker.querySelectorAll('span').forEach((s, i) => s.classList.toggle('active', i < selectedStars));
    });
    star.addEventListener('mouseenter', () => {
      const val = parseInt(star.dataset.val);
      picker.querySelectorAll('span').forEach((s, i) => s.classList.toggle('hover', i < val));
    });
    star.addEventListener('mouseleave', () => {
      picker.querySelectorAll('span').forEach(s => s.classList.remove('hover'));
    });
  });
  picker.querySelectorAll('span').forEach(s => s.classList.add('active'));
}

async function submitReview() {
  const name = document.getElementById('reviewName').value.trim();
  const role = document.getElementById('reviewRole').value.trim();
  const text = document.getElementById('reviewText').value.trim();
  const msg  = document.getElementById('reviewMsg');
  if (!name || !text) {
    msg.textContent = '// error: name and review text required';
    msg.className = 'form-msg error'; return;
  }
  try {
    await DB.addReview({ name, role, rating: selectedStars, text });
    msg.textContent = '// success: review submitted for approval';
    msg.className = 'form-msg success';
    document.getElementById('reviewName').value = '';
    document.getElementById('reviewRole').value = '';
    document.getElementById('reviewText').value = '';
  } catch (e) {
    msg.textContent = '// error: could not submit review';
    msg.className = 'form-msg error';
  }
}

// ---- ADMIN ----
// The server checks the credentials and sets an HttpOnly session cookie; the flag below only drives the UI.
async function adminLogin() {
  const user = document.getElementById('adminUser').value;
  const pass = document.getElementById('adminPass').value;
  const err  = document.getElementById('loginErr');
  err.textContent = '// verifying…'; err.className = 'form-msg';
  try {
    const res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user, password: pass }) });
    if (res.ok) {
      document.getElementById('adminPass').value = '';
      sessionStorage.setItem('admin_auth', '1');
      err.textContent = '';
      navigate('admin');
      return;
    }
    err.textContent = res.status === 503 ? '// error: admin login is not configured on the server' : '// error: invalid credentials';
  } catch { err.textContent = '// error: could not reach the server'; }
  err.className = 'form-msg error';
}

async function adminLogout() {
  sessionStorage.removeItem('admin_auth');
  await fetch('/api/logout', { method: 'POST' }).catch(() => {});
  navigate('home');
}

let _adminCheck = 0;
async function renderAdmin() {
  const mine = ++_adminCheck; // a slow, older check must not override a newer one (e.g. a fresh login)
  const { admin } = await fetch('/api/session').then(r => r.json()).catch(() => ({ admin: false }));
  if (mine !== _adminCheck) return;
  if (!admin) { sessionStorage.removeItem('admin_auth'); navigate('admin-login'); return; }
  try {
    const works   = await DB.getWorks();
    const reviews = await DB.getAllReviews();
    const avg     = await DB.getAvgRating();
    setEl('dc-works',   works.length);
    setEl('dc-reviews', reviews.length);
    setEl('dc-rating',  avg);

    const a = await DB.getAbout();
    setVal('aName',   a.name);
    setVal('aRole',   a.role);
    setVal('aBio',    a.bio ? a.bio.replace(/<p>/g,'').replace(/<\/p>/g,'\n\n').trim() : '');
    setVal('aSkills', a.skills);
    setVal('aPhoto',  a.photo);
    setVal('aSocial', a.social);
    setVal('aStack',  a.stack);

    const defaultStats = [
      { num: 40, suffix: '+',   label: 'Projects Shipped' },
      { num: 98, suffix: '%',   label: 'Client Satisfaction' },
      { num: 5,  suffix: 'yrs', label: 'In The Game' },
      { num: 12, suffix: 'k+',  label: 'Lines Committed' },
    ];
    const stats = a.stats || defaultStats;
    document.getElementById('statsAdminList').innerHTML = stats.map((s, i) => `
      <div style="display:grid;grid-template-columns:70px 80px 1fr;gap:.5rem;margin-bottom:.5rem;align-items:center">
        <input type="number" id="sNum${i}" value="${s.num}" placeholder="40" style="text-align:center" />
        <input type="text"   id="sSuf${i}" value="${s.suffix}" placeholder="+" style="text-align:center" />
        <input type="text"   id="sLab${i}" value="${s.label}" placeholder="Projects Shipped" />
      </div>
    `).join('');

    const cs = await DB.getSettings();
    setVal('cToEmail',   cs.to_email      || '');
    setVal('cResendKey', cs.resend_api_key || '');

    await renderAdminWorks();
    await renderAdminReviews();
  } catch (e) { console.error('renderAdmin:', e); }
}

function showAdminTab(tab) {
  document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.admin-link').forEach(l => l.classList.remove('active'));
  document.getElementById('admin-tab-' + tab).classList.add('active');
  document.querySelector(`[data-tab="${tab}"]`).classList.add('active');
}

function previewPhoto(input) {
  const file = input.files[0];
  if (!file) return;
  document.getElementById('aPhotoFilename').textContent = file.name;
  const reader = new FileReader();
  reader.onload = e => {
    const preview = document.getElementById('aPhotoPreview');
    preview.style.backgroundImage = `url('${e.target.result}')`;
    preview.style.display = 'block';
  };
  reader.readAsDataURL(file);
}

async function saveAbout() {
  const rawBio = document.getElementById('aBio').value.trim();
  const bio = rawBio.split('\n\n').map(p => `<p>${p.replace(/\n/g,'<br>')}</p>`).join('');
  try {
    let photo = document.getElementById('aPhoto').value.trim();

    const fileInput = document.getElementById('aPhotoFile');
    if (fileInput.files[0]) {
      flash('aboutMsg', '// uploading image...', 'success');
      const fd = new FormData();
      fd.append('file', fileInput.files[0]);
      const res = await fetch('/api/upload', { method: 'POST', body: fd });
      if (!res.ok) { flash('aboutMsg', '// upload failed', 'error'); return; }
      const { url } = await res.json();
      photo = url;
      document.getElementById('aPhoto').value = url;
      fileInput.value = '';
      document.getElementById('aPhotoFilename').textContent = '';
    }

    const stats = [0, 1, 2, 3].map(i => ({
      num:    parseInt(document.getElementById('sNum' + i)?.value) || 0,
      suffix: document.getElementById('sSuf' + i)?.value.trim() || '',
      label:  document.getElementById('sLab' + i)?.value.trim() || '',
    }));

    await DB.saveAbout({
      name:   document.getElementById('aName').value.trim(),
      role:   document.getElementById('aRole').value.trim(),
      bio,
      skills: document.getElementById('aSkills').value.trim(),
      photo,
      social: document.getElementById('aSocial').value.trim(),
      stack:  document.getElementById('aStack').value.trim(),
      stats,
    });
    flash('aboutMsg', '// saved successfully', 'success');
  } catch { flash('aboutMsg', '// error saving', 'error'); }
}

async function saveContactSettings() {
  try {
    await DB.saveSettings({
      to_email:       document.getElementById('cToEmail').value.trim(),
      resend_api_key: document.getElementById('cResendKey').value.trim(),
    });
    flash('contactSettingsMsg', '// settings saved', 'success');
  } catch { flash('contactSettingsMsg', '// error saving', 'error'); }
}

let _editingWorkId = null;

function _workFormValues() {
  return {
    title:    document.getElementById('wTitle').value.trim(),
    cat:      document.getElementById('wCat').value.trim(),
    desc:     document.getElementById('wDesc').value.trim(),
    img:      document.getElementById('wImg').value.trim(),
    tags:     document.getElementById('wTags').value.trim(),
    featured:        document.getElementById('wFeatured').value === 'true',
    highlight:       Number(document.getElementById('wHighlight').value) || 0,
    gallery:         document.getElementById('wGallery').value.split('\n').map(s => s.trim()).filter(Boolean),
    imgOrientation:  document.getElementById('wOrientation').value || 'landscape',
  };
}

function _resetWorkForm() {
  ['wTitle','wCat','wDesc','wImg','wTags'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  document.getElementById('wFeatured').value    = 'true';
  document.getElementById('wHighlight').value   = '0';
  document.getElementById('wGallery').value     = '';
  document.getElementById('wOrientation').value = 'landscape';
  const addBtn = document.querySelector('#admin-tab-works .btn-primary');
  addBtn.innerHTML = '<span class="btn-icon">▶</span> Add Project';
  addBtn.onclick = addWork;
  const cancelBtn = document.getElementById('cancelEditBtn');
  if (cancelBtn) cancelBtn.remove();
  _editingWorkId = null;
}

async function addWork() {
  const { title, cat } = _workFormValues();
  if (!title || !cat) { flash('workMsg','// error: title and category required','error'); return; }
  try {
    await DB.addWork(_workFormValues());
    flash('workMsg','// project added','success');
    _resetWorkForm();
    _allWorks = [];
    await renderAdminWorks();
  } catch { flash('workMsg','// error adding project','error'); }
}

async function editWork(id) {
  const works = await DB.getWorks();
  const w = works.find(w => w._id === id);
  if (!w) return;
  _editingWorkId = id;
  document.getElementById('wTitle').value    = w.title    || '';
  document.getElementById('wCat').value      = w.cat      || '';
  document.getElementById('wDesc').value     = w.desc     || '';
  document.getElementById('wImg').value      = w.img      || '';
  document.getElementById('wTags').value     = w.tags     || '';
  document.getElementById('wFeatured').value    = w.featured ? 'true' : 'false';
  document.getElementById('wHighlight').value   = String(w.highlight || 0);
  document.getElementById('wGallery').value     = (w.gallery || []).join('\n');
  document.getElementById('wOrientation').value = w.imgOrientation || 'landscape';
  const addBtn = document.querySelector('#admin-tab-works .btn-primary');
  addBtn.innerHTML = '<span class="btn-icon">✎</span> Save Changes';
  addBtn.onclick = saveEditWork;
  if (!document.getElementById('cancelEditBtn')) {
    const cancelBtn = document.createElement('button');
    cancelBtn.id        = 'cancelEditBtn';
    cancelBtn.className = 'btn-delete';
    cancelBtn.textContent = 'cancel';
    cancelBtn.onclick   = cancelEditWork;
    addBtn.insertAdjacentElement('afterend', cancelBtn);
  }
  document.getElementById('wTitle').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function cancelEditWork() {
  _resetWorkForm();
}

async function saveEditWork() {
  const { title, cat } = _workFormValues();
  if (!title || !cat) { flash('workMsg','// error: title and category required','error'); return; }
  try {
    await DB.updateWork(_editingWorkId, _workFormValues());
    flash('workMsg','// project updated','success');
    _resetWorkForm();
    _allWorks = [];
    await renderAdminWorks();
  } catch { flash('workMsg','// error updating project','error'); }
}

async function renderAdminWorks() {
  const list = document.getElementById('adminWorksList');
  if (!list) return;
  const works = await DB.getWorks();
  list.innerHTML = works.map(w => `
    <div class="admin-item">
      <div class="admin-item-img" style="background-image:url('${w.img}')"></div>
      <div class="admin-item-info">
        <strong>${w.title}</strong>
        <span>${w.cat}${w.featured ? ' · ⭐ featured' : ''}${w.highlight ? ` · ◆ highlight #${w.highlight}` : ''}</span>
        <p>${(w.tags||'').substring(0,60)}</p>
      </div>
      <div style="display:flex;gap:.4rem;flex-shrink:0">
        <button onclick="editWork('${w._id}')" class="btn-edit">edit</button>
        <button onclick="deleteWork('${w._id}')" class="btn-delete">rm</button>
      </div>
    </div>`).join('');
}

async function deleteWork(id) {
  if (!confirm('Delete this project?')) return;
  await DB.deleteWork(id);
  _allWorks = [];
  await renderAdminWorks();
  flash('workMsg','// project removed','success');
}

async function renderAdminReviews() {
  const list = document.getElementById('adminReviewsList');
  if (!list) return;
  const reviews = await DB.getAllReviews();
  list.innerHTML = reviews.map(r => `
    <div class="admin-item">
      <div class="admin-item-info">
        <strong>${esc(r.name)}</strong> — ${stars(r.rating)}
        <p>"${esc(String(r.text || '').substring(0,100))}..."</p>
        <span>${esc(r.role)} · ${esc(r.date)} · ${r.approved
          ? '<span style="color:var(--green)">approved</span>'
          : '<span style="color:#fb923c">pending</span>'}</span>
      </div>
      <div style="display:flex;gap:.4rem;flex-shrink:0">
        ${!r.approved ? `<button onclick="approveReview('${esc(r._id)}')" class="btn-approve">approve</button>` : ''}
        <button onclick="deleteReview('${esc(r._id)}')" class="btn-delete">rm</button>
      </div>
    </div>`).join('');
}

async function approveReview(id) {
  await DB.approveReview(id);
  await renderAdminReviews();
}
async function deleteReview(id) {
  if (!confirm('Delete?')) return;
  await DB.deleteReview(id);
  await renderAdminReviews();
}

// ---- UTILS ----
function setEl(id, val)  { const el = document.getElementById(id); if (el) el.textContent = val; }
function setVal(id, val) { const el = document.getElementById(id); if (el) el.value = val || ''; }
function flash(id, msg, type) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg; el.className = `form-msg ${type}`;
  setTimeout(() => { el.textContent = ''; }, 3000);
}
function toggleMenu() { document.getElementById('mobileMenu').classList.toggle('open'); }
function initScrollReveal() {
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('visible'); });
  }, { threshold: 0.08 });
  document.querySelectorAll('.section').forEach(s => obs.observe(s));
}
