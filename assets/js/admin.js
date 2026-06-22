/* ============================================================
   IRANZA SUITE — admin panel logic
   - Loads ./config.json for a fast first paint
   - Edits live in a local "draft" (autosaved to localStorage)
   - Uploads images straight to Cloudinary (unsigned upload)
   - Publishes by committing config.json to GitHub via the
     Contents API, using a PAT stored only in this browser
   ============================================================ */
(function () {
  'use strict';

  const DRAFT_KEY = 'iranza_admin_draft_v1';
  const CONN_KEY = 'iranza_admin_conn_v1';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  let state = null;      // working draft of config.json
  let conn = {};          // { gh_owner, gh_repo, gh_branch, gh_path, gh_token, cld_cloud, cld_preset }
  let currentProduct = 0; // which product tab is active in the editor

  /* ---------------- utils ---------------- */
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  function utf8ToBase64(str) {
    return btoa(unescape(encodeURIComponent(str)));
  }
  function base64ToUtf8(b64) {
    const clean = b64.replace(/\n/g, '');
    return decodeURIComponent(escape(atob(clean)));
  }
  function setStatus(msg, kind) {
    const el = $('#status-text');
    el.textContent = msg;
    el.classList.remove('ok', 'err');
    if (kind) el.classList.add(kind);
  }
  function saveDraft() {
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(state)); } catch (e) { /* ignore quota errors */ }
  }
  function defaultSkeleton() {
    return {
      site: { title: 'Iranza Suite', tagline: '', whatsapp: '', email: '', logoUrl: '' },
      hero: { eyebrow: '', headlineLine1: '', headlineLine2: '', subheadline: '', ctaPrimaryText: '', ctaPrimaryLink: '#produk', ctaSecondaryText: '', stats: [] },
      products: [],
      testimonials: [],
      faq: [],
      footer: { text: '' },
    };
  }
  function normalize(cfg) {
    cfg = Object.assign(defaultSkeleton(), cfg || {});
    cfg.hero = Object.assign(defaultSkeleton().hero, cfg.hero || {});
    while (cfg.hero.stats.length < 3) cfg.hero.stats.push({ value: '', label: '' });
    cfg.products = (cfg.products || []).map(p => {
      p.screenshots = p.screenshots || [];
      while (p.screenshots.length < 3) p.screenshots.push({ url: '', caption: '' });
      p.features = p.features || [];
      p.pricing = (p.pricing || []).map(t => ({ ...t, features: t.features || [] }));
      return p;
    });
    cfg.testimonials = cfg.testimonials || [];
    cfg.faq = cfg.faq || [];
    cfg.footer = cfg.footer || { text: '' };
    return cfg;
  }

  /* ---------------- connection settings ---------------- */
  function loadConn() {
    try { conn = JSON.parse(localStorage.getItem(CONN_KEY)) || {}; } catch (e) { conn = {}; }
  }
  function saveConn() {
    localStorage.setItem(CONN_KEY, JSON.stringify(conn));
    $('#banner-noconn').classList.toggle('hidden', !!(conn.gh_owner && conn.gh_repo && conn.gh_token));
  }
  function connReady() { return !!(conn.gh_owner && conn.gh_repo && conn.gh_token); }
  function cldReady() { return !!(conn.cld_cloud && conn.cld_preset); }

  function openConnModal() {
    $('#c-gh-owner').value = conn.gh_owner || '';
    $('#c-gh-repo').value = conn.gh_repo || '';
    $('#c-gh-branch').value = conn.gh_branch || 'main';
    $('#c-gh-path').value = conn.gh_path || 'config.json';
    $('#c-gh-token').value = conn.gh_token || '';
    $('#c-cld-cloud').value = conn.cld_cloud || '';
    $('#c-cld-preset').value = conn.cld_preset || '';
    $('#conn-modal').classList.remove('hidden');
  }
  function closeConnModal() { $('#conn-modal').classList.add('hidden'); }

  /* ---------------- Cloudinary ---------------- */
  async function uploadToCloudinary(file) {
    if (!cldReady()) { alert('Setup Cloudinary dulu lewat tombol ⚙️ Koneksi (Cloud Name + Upload Preset).'); return null; }
    const fd = new FormData();
    fd.append('file', file);
    fd.append('upload_preset', conn.cld_preset);
    const res = await fetch(`https://api.cloudinary.com/v1_1/${conn.cld_cloud}/image/upload`, { method: 'POST', body: fd });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message || 'Upload Cloudinary gagal.');
    return data.secure_url;
  }

  function wireImageSlot({ thumbEl, inputEl, btnEl, getUrl, setUrl, onDone }) {
    function paint() {
      const url = getUrl();
      thumbEl.innerHTML = url ? `<img src="${escapeHtml(url)}" alt="">` : 'Belum ada gambar';
    }
    paint();
    btnEl.addEventListener('click', () => inputEl.click());
    inputEl.addEventListener('change', async () => {
      const file = inputEl.files[0];
      if (!file) return;
      const prevLabel = btnEl.textContent;
      btnEl.disabled = true; btnEl.textContent = 'Mengunggah...';
      thumbEl.innerHTML = '<span class="uploading">Mengunggah ke Cloudinary...</span>';
      try {
        const url = await uploadToCloudinary(file);
        if (url) { setUrl(url); saveDraft(); }
      } catch (e) {
        alert(e.message || 'Upload gagal.');
      } finally {
        btnEl.disabled = false; btnEl.textContent = prevLabel;
        paint();
        if (onDone) onDone();
        inputEl.value = '';
      }
    });
    return { repaint: paint };
  }

  /* ---------------- GitHub Contents API ---------------- */
  function ghUrl() {
    return `https://api.github.com/repos/${conn.gh_owner}/${conn.gh_repo}/contents/${conn.gh_path || 'config.json'}`;
  }
  function ghHeaders() {
    return { Authorization: `Bearer ${conn.gh_token}`, Accept: 'application/vnd.github+json' };
  }
  async function ghGetFile() {
    const res = await fetch(`${ghUrl()}?ref=${encodeURIComponent(conn.gh_branch || 'main')}&_=${Date.now()}`, { headers: ghHeaders() });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`GitHub GET gagal (${res.status}). Cek owner/repo/token.`);
    const data = await res.json();
    return { sha: data.sha, content: normalize(JSON.parse(base64ToUtf8(data.content))) };
  }
  async function ghPutFile(jsonStr, sha) {
    const body = {
      message: `Update landing page content — ${new Date().toISOString()}`,
      content: utf8ToBase64(jsonStr),
      branch: conn.gh_branch || 'main',
    };
    if (sha) body.sha = sha;
    const res = await fetch(ghUrl(), { method: 'PUT', headers: { ...ghHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.message || `GitHub PUT gagal (${res.status}).`);
    return data;
  }

  async function publish() {
    if (!connReady()) { openConnModal(); return; }
    setStatus('Mengambil versi terbaru dari GitHub...');
    $('#btn-publish').disabled = true;
    try {
      let sha = null;
      try {
        const current = await ghGetFile();
        if (current) sha = current.sha;
      } catch (e) { /* file may not exist yet — continue without sha */ }
      setStatus('Mempublish ke GitHub...');
      await ghPutFile(JSON.stringify(state, null, 2), sha);
      setStatus('✅ Berhasil dipublish. Tunggu 1–2 menit untuk GitHub Pages build ulang.', 'ok');
    } catch (e) {
      console.error(e);
      setStatus('❌ ' + (e.message || 'Publish gagal.'), 'err');
    } finally {
      $('#btn-publish').disabled = false;
    }
  }

  async function reloadFromGitHub() {
    if (!connReady()) { openConnModal(); return; }
    setStatus('Memuat dari GitHub...');
    try {
      const current = await ghGetFile();
      if (!current) { setStatus('File belum ada di repo — akan dibuat baru saat Publish.', 'err'); return; }
      state = current.content;
      saveDraft();
      renderAll();
      setStatus('Dimuat dari GitHub.', 'ok');
    } catch (e) {
      setStatus('❌ ' + e.message, 'err');
    }
  }

  function downloadJson() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'config.json';
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  }

  /* ---------------- render: site / hero ---------------- */
  function bindSimple(id, getSet) {
    const el = $(id);
    el.value = getSet.get();
    el.addEventListener('input', () => { getSet.set(el.value); saveDraft(); });
  }

  function renderSiteAndHero() {
    bindSimple('#f-site-title', { get: () => state.site.title, set: v => state.site.title = v });
    bindSimple('#f-site-email', { get: () => state.site.email, set: v => state.site.email = v });
    bindSimple('#f-site-tagline', { get: () => state.site.tagline, set: v => state.site.tagline = v });
    bindSimple('#f-site-wa', { get: () => state.site.whatsapp, set: v => state.site.whatsapp = v });

    wireImageSlot({
      thumbEl: $('#slot-logo-thumb'), inputEl: $('#slot-logo-input'), btnEl: $('#slot-logo-btn'),
      getUrl: () => state.site.logoUrl, setUrl: v => state.site.logoUrl = v,
    });

    bindSimple('#f-hero-eyebrow', { get: () => state.hero.eyebrow, set: v => state.hero.eyebrow = v });
    bindSimple('#f-hero-h1a', { get: () => state.hero.headlineLine1, set: v => state.hero.headlineLine1 = v });
    bindSimple('#f-hero-h1b', { get: () => state.hero.headlineLine2, set: v => state.hero.headlineLine2 = v });
    bindSimple('#f-hero-sub', { get: () => state.hero.subheadline, set: v => state.hero.subheadline = v });
    bindSimple('#f-hero-cta1text', { get: () => state.hero.ctaPrimaryText, set: v => state.hero.ctaPrimaryText = v });
    bindSimple('#f-hero-cta2text', { get: () => state.hero.ctaSecondaryText, set: v => state.hero.ctaSecondaryText = v });

    renderHeroStats();
    bindSimple('#f-footer-text', { get: () => state.footer.text, set: v => state.footer.text = v });
  }

  function renderHeroStats() {
    const wrap = $('#hero-stats-list');
    wrap.innerHTML = state.hero.stats.map((s, i) => `
      <div class="grid2" style="margin-bottom:8px">
        <div class="field" style="margin-bottom:0"><input type="text" placeholder="Nilai (cth: 2)" data-stat-v="${i}" value="${escapeHtml(s.value)}"></div>
        <div class="field" style="margin-bottom:0"><input type="text" placeholder="Label" data-stat-l="${i}" value="${escapeHtml(s.label)}"></div>
      </div>`).join('');
    wrap.querySelectorAll('[data-stat-v]').forEach(el => el.addEventListener('input', () => {
      state.hero.stats[+el.dataset.statV].value = el.value; saveDraft();
    }));
    wrap.querySelectorAll('[data-stat-l]').forEach(el => el.addEventListener('input', () => {
      state.hero.stats[+el.dataset.statL].label = el.value; saveDraft();
    }));
  }

  /* ---------------- render: products ---------------- */
  function renderProductTabs() {
    const bar = $('#product-tab-bar');
    bar.innerHTML = state.products.map((p, i) =>
      `<button data-i="${i}" class="${i === currentProduct ? 'active' : ''}">${escapeHtml(p.name || 'Produk ' + (i + 1))}</button>`
    ).join('');
    bar.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
      currentProduct = +b.dataset.i;
      renderProductTabs();
      renderProductForm();
      renderPricingForm();
    }));
  }

  function renderProductForm() {
    const p = state.products[currentProduct];
    const root = $('#product-form');
    if (!p) { root.innerHTML = '<p class="hint">Tidak ada produk.</p>'; return; }
    root.innerHTML = `
      <div class="grid2">
        <div class="field"><label>Nama Produk</label><input type="text" id="p-name"></div>
        <div class="field"><label>Warna Aksen</label>
          <select id="p-accent"><option value="violet">Violet → Cyan</option><option value="gold">Gold → Cyan</option></select>
        </div>
      </div>
      <div class="field"><label>Badge Kecil</label><input type="text" id="p-badge"></div>
      <div class="field"><label>Tagline</label><input type="text" id="p-tagline"></div>
      <div class="field"><label>Deskripsi</label><textarea id="p-desc"></textarea></div>

      <div class="modal-section-title">Fitur</div>
      <div id="feat-list"></div>
      <button class="btn btn-outline add-row" id="btn-add-feat" type="button">+ Tambah Fitur</button>

      <div class="modal-section-title">Screenshot (3 slot — utama, sekunder 1, sekunder 2)</div>
      <div class="shot-slots" id="shot-slots"></div>
    `;

    $('#p-name').value = p.name || ''; $('#p-name').addEventListener('input', e => { p.name = e.target.value; saveDraft(); renderProductTabs(); });
    $('#p-accent').value = p.accent || 'violet'; $('#p-accent').addEventListener('change', e => { p.accent = e.target.value; saveDraft(); });
    $('#p-badge').value = p.badge || ''; $('#p-badge').addEventListener('input', e => { p.badge = e.target.value; saveDraft(); });
    $('#p-tagline').value = p.tagline || ''; $('#p-tagline').addEventListener('input', e => { p.tagline = e.target.value; saveDraft(); });
    $('#p-desc').value = p.description || ''; $('#p-desc').addEventListener('input', e => { p.description = e.target.value; saveDraft(); });

    renderFeatureList();
    $('#btn-add-feat').addEventListener('click', () => { p.features.push({ title: '', description: '' }); saveDraft(); renderFeatureList(); });

    renderShotSlots();
  }

  function renderFeatureList() {
    const p = state.products[currentProduct];
    const wrap = $('#feat-list');
    wrap.innerHTML = p.features.map((f, i) => `
      <div class="repeat-item">
        <button class="btn btn-danger btn-sm del-row" data-i="${i}" type="button">Hapus</button>
        <div class="field"><label>Judul Fitur</label><input type="text" data-ft="${i}" value="${escapeHtml(f.title)}"></div>
        <div class="field" style="margin-bottom:0"><label>Deskripsi</label><textarea data-fd="${i}">${escapeHtml(f.description)}</textarea></div>
      </div>`).join('') || '<p class="hint">Belum ada fitur.</p>';
    wrap.querySelectorAll('[data-ft]').forEach(el => el.addEventListener('input', () => { p.features[+el.dataset.ft].title = el.value; saveDraft(); }));
    wrap.querySelectorAll('[data-fd]').forEach(el => el.addEventListener('input', () => { p.features[+el.dataset.fd].description = el.value; saveDraft(); }));
    wrap.querySelectorAll('.del-row').forEach(el => el.addEventListener('click', () => { p.features.splice(+el.dataset.i, 1); saveDraft(); renderFeatureList(); }));
  }

  function renderShotSlots() {
    const p = state.products[currentProduct];
    const wrap = $('#shot-slots');
    const labels = ['Utama', 'Sekunder 1', 'Sekunder 2'];
    wrap.innerHTML = p.screenshots.map((s, i) => `
      <div class="shot-slot">
        <div class="thumb" id="shot-thumb-${i}"></div>
        <div style="font-size:12px;color:var(--a-muted);margin-bottom:6px">${labels[i]}</div>
        <input type="file" accept="image/*" id="shot-input-${i}">
        <button class="btn btn-outline btn-sm" type="button" id="shot-btn-${i}">Upload</button>
        <input type="text" class="cap-input" id="shot-cap-${i}" placeholder="Caption (opsional)" value="${escapeHtml(s.caption || '')}">
      </div>`).join('');
    p.screenshots.forEach((s, i) => {
      wireImageSlot({
        thumbEl: $(`#shot-thumb-${i}`), inputEl: $(`#shot-input-${i}`), btnEl: $(`#shot-btn-${i}`),
        getUrl: () => p.screenshots[i].url, setUrl: v => p.screenshots[i].url = v,
      });
      $(`#shot-cap-${i}`).addEventListener('input', e => { p.screenshots[i].caption = e.target.value; saveDraft(); });
    });
  }

  /* ---------------- render: pricing ---------------- */
  function renderPricingForm() {
    const p = state.products[currentProduct];
    const wrap = $('#pricing-form');
    wrap.innerHTML = `<p class="hint" style="margin-bottom:14px">Mengedit paket harga untuk <b>${escapeHtml(p.name)}</b>.</p>` +
      p.pricing.map((t, i) => `
      <div class="repeat-item">
        <button class="btn btn-danger btn-sm del-row" data-i="${i}" type="button">Hapus Paket</button>
        <div class="grid3">
          <div class="field"><label>Nama Paket</label><input type="text" data-tn="${i}" value="${escapeHtml(t.name)}"></div>
          <div class="field"><label>Harga</label><input type="text" data-tp="${i}" value="${escapeHtml(t.price)}"></div>
          <div class="field"><label>Periode</label><input type="text" data-tper="${i}" value="${escapeHtml(t.period)}"></div>
        </div>
        <div class="field"><label>Daftar Fitur (1 baris = 1 poin)</label><textarea data-tf="${i}" rows="4">${escapeHtml((t.features || []).join('\n'))}</textarea></div>
        <div class="checkbox-row"><input type="checkbox" data-th="${i}" id="th-${i}" ${t.highlighted ? 'checked' : ''}><label for="th-${i}">Tandai sebagai "Paling Dipilih"</label></div>
      </div>`).join('') +
      `<button class="btn btn-outline add-row" id="btn-add-tier" type="button">+ Tambah Paket</button>`;

    wrap.querySelectorAll('[data-tn]').forEach(el => el.addEventListener('input', () => { p.pricing[+el.dataset.tn].name = el.value; saveDraft(); }));
    wrap.querySelectorAll('[data-tp]').forEach(el => el.addEventListener('input', () => { p.pricing[+el.dataset.tp].price = el.value; saveDraft(); }));
    wrap.querySelectorAll('[data-tper]').forEach(el => el.addEventListener('input', () => { p.pricing[+el.dataset.tper].period = el.value; saveDraft(); }));
    wrap.querySelectorAll('[data-tf]').forEach(el => el.addEventListener('input', () => { p.pricing[+el.dataset.tf].features = el.value.split('\n').map(s => s.trim()).filter(Boolean); saveDraft(); }));
    wrap.querySelectorAll('[data-th]').forEach(el => el.addEventListener('change', () => { p.pricing[+el.dataset.th].highlighted = el.checked; saveDraft(); }));
    wrap.querySelectorAll('.del-row').forEach(el => el.addEventListener('click', () => { p.pricing.splice(+el.dataset.i, 1); saveDraft(); renderPricingForm(); }));
    const addBtn = $('#btn-add-tier');
    if (addBtn) addBtn.addEventListener('click', () => { p.pricing.push({ name: '', price: '', period: '/bulan', features: [], highlighted: false }); saveDraft(); renderPricingForm(); });
  }

  /* ---------------- render: testimonials ---------------- */
  function renderTestimonials() {
    const wrap = $('#testi-form');
    wrap.innerHTML = state.testimonials.map((t, i) => `
      <div class="repeat-item">
        <button class="btn btn-danger btn-sm del-row" data-i="${i}" type="button">Hapus</button>
        <div class="grid2">
          <div class="field"><label>Nama</label><input type="text" data-tn="${i}" value="${escapeHtml(t.name)}"></div>
          <div class="field"><label>Peran / Bisnis</label><input type="text" data-tr="${i}" value="${escapeHtml(t.role || '')}"></div>
        </div>
        <div class="field"><label>Kutipan Testimoni</label><textarea data-tq="${i}">${escapeHtml(t.quote || '')}</textarea></div>
        <div class="shot-slots" style="grid-template-columns:140px">
          <div class="shot-slot">
            <div class="thumb" id="testi-thumb-${i}"></div>
            <input type="file" accept="image/*" id="testi-input-${i}">
            <button class="btn btn-outline btn-sm" type="button" id="testi-btn-${i}">Upload Foto</button>
          </div>
        </div>
      </div>`).join('') || '<p class="hint">Belum ada testimoni.</p>';

    wrap.querySelectorAll('[data-tn]').forEach(el => el.addEventListener('input', () => { state.testimonials[+el.dataset.tn].name = el.value; saveDraft(); }));
    wrap.querySelectorAll('[data-tr]').forEach(el => el.addEventListener('input', () => { state.testimonials[+el.dataset.tr].role = el.value; saveDraft(); }));
    wrap.querySelectorAll('[data-tq]').forEach(el => el.addEventListener('input', () => { state.testimonials[+el.dataset.tq].quote = el.value; saveDraft(); }));
    wrap.querySelectorAll('.del-row').forEach(el => el.addEventListener('click', () => { state.testimonials.splice(+el.dataset.i, 1); saveDraft(); renderTestimonials(); }));
    state.testimonials.forEach((t, i) => {
      wireImageSlot({
        thumbEl: $(`#testi-thumb-${i}`), inputEl: $(`#testi-input-${i}`), btnEl: $(`#testi-btn-${i}`),
        getUrl: () => state.testimonials[i].photoUrl, setUrl: v => state.testimonials[i].photoUrl = v,
      });
    });
  }

  /* ---------------- render: FAQ ---------------- */
  function renderFaqForm() {
    const wrap = $('#faq-form');
    wrap.innerHTML = state.faq.map((f, i) => `
      <div class="repeat-item">
        <button class="btn btn-danger btn-sm del-row" data-i="${i}" type="button">Hapus</button>
        <div class="field"><label>Pertanyaan</label><input type="text" data-fq="${i}" value="${escapeHtml(f.question)}"></div>
        <div class="field" style="margin-bottom:0"><label>Jawaban</label><textarea data-fa="${i}">${escapeHtml(f.answer)}</textarea></div>
      </div>`).join('') || '<p class="hint">Belum ada FAQ.</p>';
    wrap.querySelectorAll('[data-fq]').forEach(el => el.addEventListener('input', () => { state.faq[+el.dataset.fq].question = el.value; saveDraft(); }));
    wrap.querySelectorAll('[data-fa]').forEach(el => el.addEventListener('input', () => { state.faq[+el.dataset.fa].answer = el.value; saveDraft(); }));
    wrap.querySelectorAll('.del-row').forEach(el => el.addEventListener('click', () => { state.faq.splice(+el.dataset.i, 1); saveDraft(); renderFaqForm(); }));
  }

  /* ---------------- render all ---------------- */
  function renderAll() {
    renderSiteAndHero();
    renderProductTabs();
    renderProductForm();
    renderPricingForm();
    renderTestimonials();
    renderFaqForm();
  }

  /* ---------------- side nav active state ---------------- */
  function setupSideNav() {
    const links = $$('#side-nav a');
    const targets = links.map(l => $(l.getAttribute('href')));
    window.addEventListener('scroll', () => {
      let activeIdx = 0;
      targets.forEach((t, i) => { if (t && t.getBoundingClientRect().top <= 140) activeIdx = i; });
      links.forEach((l, i) => l.classList.toggle('active', i === activeIdx));
    });
  }

  /* ---------------- init ---------------- */
  async function init() {
    loadConn();
    $('#banner-noconn').classList.toggle('hidden', connReady());

    // 1) try local draft first (unsaved edits survive refresh)
    const savedDraft = localStorage.getItem(DRAFT_KEY);
    if (savedDraft) {
      try { state = normalize(JSON.parse(savedDraft)); } catch (e) { state = null; }
    }
    // 2) otherwise fast-load the relative config.json shipped with this site
    if (!state) {
      try {
        const res = await fetch('./config.json?v=' + Date.now(), { cache: 'no-store' });
        state = normalize(await res.json());
      } catch (e) {
        state = normalize(defaultSkeleton());
      }
    }
    renderAll();
    setStatus(connReady() ? 'Terhubung. Belum ada perubahan dipublish.' : 'Belum terhubung ke GitHub.');
    setupSideNav();

    $('#btn-conn').addEventListener('click', openConnModal);
    $('#conn-cancel').addEventListener('click', closeConnModal);
    $('#conn-save').addEventListener('click', () => {
      conn = {
        gh_owner: $('#c-gh-owner').value.trim(),
        gh_repo: $('#c-gh-repo').value.trim(),
        gh_branch: $('#c-gh-branch').value.trim() || 'main',
        gh_path: $('#c-gh-path').value.trim() || 'config.json',
        gh_token: $('#c-gh-token').value.trim(),
        cld_cloud: $('#c-cld-cloud').value.trim(),
        cld_preset: $('#c-cld-preset').value.trim(),
      };
      saveConn();
      closeConnModal();
      setStatus('Koneksi tersimpan di browser ini.');
    });
    $('#btn-reload').addEventListener('click', reloadFromGitHub);
    $('#btn-publish').addEventListener('click', publish);
    $('#btn-download').addEventListener('click', downloadJson);
    $('#btn-add-testi').addEventListener('click', () => { state.testimonials.push({ name: '', role: '', quote: '', photoUrl: '' }); saveDraft(); renderTestimonials(); });
    $('#btn-add-faq').addEventListener('click', () => { state.faq.push({ question: '', answer: '' }); saveDraft(); renderFaqForm(); });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
