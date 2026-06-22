/* ============================================================
   IRANZA SUITE — landing page renderer
   Reads ./config.json (same Pages site) and builds every section.
   No build step, no framework — vanilla JS only.
   ============================================================ */
(function () {
  'use strict';

  const ICON_CHECK =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
  const ICON_CHEVRON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
  const ICON_WA =
    '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.6 6.32A7.85 7.85 0 0 0 4.2 16.1L3 21l5.05-1.32a7.86 7.86 0 0 0 11.9-6.82 7.8 7.8 0 0 0-2.35-5.54zM12 19a6.9 6.9 0 0 1-3.5-.96l-.25-.15-2.6.68.7-2.53-.17-.26A6.9 6.9 0 1 1 12 19zm3.8-5.17c-.2-.1-1.2-.6-1.4-.66-.18-.07-.32-.1-.45.1-.13.2-.5.66-.62.8-.11.13-.23.14-.42.05a5.6 5.6 0 0 1-1.65-1.02 6.2 6.2 0 0 1-1.14-1.42c-.12-.2 0-.32.1-.43.13-.13.27-.32.4-.48.13-.16.17-.27.26-.45.08-.18.04-.32-.04-.45-.08-.13-.5-1.2-.69-1.65-.18-.43-.37-.37-.5-.38h-.43c-.15 0-.4.06-.6.3-.2.24-.78.76-.78 1.85s.8 2.15.91 2.3c.11.13 1.55 2.37 3.77 3.23 1.87.73 2.25.6 2.66.55.4-.04 1.3-.53 1.48-1.04.18-.5.18-.94.13-1.04-.06-.1-.2-.16-.4-.27z"/></svg>';

  let CONFIG = null;
  const $ = (sel, root) => (root || document).querySelector(sel);

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function waLink(number, text) {
    const n = (number || '').replace(/\D/g, '');
    const t = encodeURIComponent(text || 'Halo, saya mau tanya soal produk Iranza.');
    return `https://wa.me/${n}?text=${t}`;
  }

  function mockMedia(screenshots, idx) {
    const shot = screenshots && screenshots[idx];
    if (shot && shot.url) {
      return `<img class="mock-img" src="${escapeHtml(shot.url)}" alt="${escapeHtml(shot.caption || 'Screenshot produk')}" loading="lazy">`;
    }
    return `
      <div class="mock-placeholder">
        <div class="mock-skeleton">
          <div class="row"><div class="bar b1"></div><div class="bar b3" style="margin-left:auto"></div></div>
          <div class="row"><div class="box"></div><div class="box"></div><div class="box"></div></div>
          <div class="bar b2"></div><div class="bar b1"></div>
        </div>
      </div>`;
  }

  function mockFrame(screenshots, idx, tall) {
    return `<div class="mock-frame">
      <div class="mock-chrome"><span></span><span></span><span></span></div>
      ${mockMedia(screenshots, idx)}
    </div>`;
  }

  /* ---------------- Hero / signature switcher ---------------- */
  function renderHero() {
    const h = CONFIG.hero;
    $('#hero-eyebrow').textContent = h.eyebrow;
    $('#hero-h1').innerHTML = `${escapeHtml(h.headlineLine1)} <span class="grad">${escapeHtml(h.headlineLine2)}</span>`;
    $('#hero-lead').textContent = h.subheadline;
    $('#hero-cta-primary').textContent = h.ctaPrimaryText;
    $('#hero-cta-primary').href = h.ctaPrimaryLink || '#produk';
    $('#hero-cta-secondary').textContent = h.ctaSecondaryText;
    $('#hero-cta-secondary').href = waLink(CONFIG.site.whatsapp, 'Halo, saya mau tanya soal Iranza Suite.');

    const statsWrap = $('#hero-stats');
    statsWrap.innerHTML = (h.stats || []).map(s => `
      <div class="stat-item">
        <div class="stat-value">${escapeHtml(s.value)}</div>
        <div class="stat-label">${escapeHtml(s.label)}</div>
      </div>`).join('');

    renderSwitcher();
  }

  function renderSwitcher() {
    const products = CONFIG.products || [];
    const pills = $('#switcher-pills');
    const body = $('#switcher-body');
    let active = 0;

    function paint() {
      const p = products[active];
      const gradClass = p.accent === 'gold' ? 'var(--grad-gold)' : 'var(--grad-violet)';
      pills.querySelectorAll('.switcher-pill').forEach((el, i) => el.classList.toggle('active', i === active));
      const thumb = $('#switcher-thumb');
      const activeEl = pills.querySelectorAll('.switcher-pill')[active];
      if (activeEl) {
        thumb.style.width = activeEl.offsetWidth + 'px';
        thumb.style.transform = `translateX(${activeEl.offsetLeft - 5}px)`;
        thumb.style.background = gradClass;
      }
      const feats = (p.features || []).slice(0, 4);
      body.innerHTML = `
        <div class="switcher-feats">
          <div class="tag mono">${escapeHtml(p.badge)}</div>
          <div class="ttl display">${escapeHtml(p.tagline)}</div>
          <ul class="mini-list">
            ${feats.map(f => `<li>${ICON_CHECK}<span>${escapeHtml(f.title)}</span></li>`).join('')}
          </ul>
        </div>
        <div>${mockFrame(p.screenshots, 0)}</div>
      `;
    }

    pills.innerHTML = `<div class="switcher-thumb" id="switcher-thumb"></div>` +
      products.map((p, i) => `<button class="switcher-pill" data-i="${i}">${escapeHtml(p.name)}</button>`).join('');

    pills.querySelectorAll('.switcher-pill').forEach((el, i) => {
      el.addEventListener('click', () => { active = i; paint(); });
    });

    requestAnimationFrame(paint);
    window.addEventListener('resize', paint);
  }

  /* ---------------- Product sections ---------------- */
  function renderProducts() {
    const wrap = $('#products-wrap');
    wrap.innerHTML = (CONFIG.products || []).map((p, i) => `
      <div class="section product-section accent-${p.accent}" id="prod-${p.id}">
        <div class="container">
          <div class="product-head reveal">
            <span class="eyebrow ${p.accent === 'gold' ? 'gold' : ''}">${escapeHtml(p.badge)}</span>
            <h2 class="display">${escapeHtml(p.name)} — ${escapeHtml(p.tagline)}</h2>
            <p class="lead center">${escapeHtml(p.description)}</p>
          </div>
          <div class="feat-grid reveal">
            ${(p.features || []).map((f, fi) => `
              <div class="feat-card">
                <div class="feat-icon">${fi + 1}</div>
                <h4>${escapeHtml(f.title)}</h4>
                <p>${escapeHtml(f.description)}</p>
              </div>`).join('')}
          </div>
          <div class="shots-row reveal">
            ${mockFrame(p.screenshots, 0)}
            <div class="shot-col">
              ${mockFrame(p.screenshots, 1)}
              ${mockFrame(p.screenshots, 2)}
            </div>
          </div>
          <div class="product-cta reveal">
            <a class="btn ${p.accent === 'gold' ? 'btn-gold' : 'btn-primary'}" href="#harga-${p.id}">Lihat Harga ${escapeHtml(p.name)}</a>
            <a class="btn btn-ghost" href="${waLink(CONFIG.site.whatsapp, `Halo, saya mau tanya soal ${p.name}.`)}" target="_blank" rel="noopener">${ICON_WA} Tanya di WhatsApp</a>
          </div>
        </div>
      </div>
    `).join('');
  }

  /* ---------------- Pricing ---------------- */
  function renderPricing() {
    const wrap = $('#pricing-wrap');
    wrap.innerHTML = (CONFIG.products || []).map(p => `
      <div class="reveal" id="harga-${p.id}" style="margin-bottom:64px">
        <div class="product-head" style="margin-bottom:8px">
          <span class="eyebrow ${p.accent === 'gold' ? 'gold' : ''}">${escapeHtml(p.name)}</span>
          <h2 class="display" style="font-size:30px;margin-top:14px">Harga ${escapeHtml(p.name)}</h2>
        </div>
        <div class="pricing-grid accent-${p.accent}">
          ${(p.pricing || []).map(t => `
            <div class="price-card ${t.highlighted ? 'highlight' : ''}">
              ${t.highlighted ? '<div class="price-tag">PALING DIPILIH</div>' : ''}
              <div class="price-name">${escapeHtml(t.name)}</div>
              <div class="price-amount"><span class="num display">${escapeHtml(t.price)}</span><span class="period">${escapeHtml(t.period)}</span></div>
              <ul class="price-feats">
                ${(t.features || []).map(f => `<li>${ICON_CHECK}<span>${escapeHtml(f)}</span></li>`).join('')}
              </ul>
              <a class="btn btn-block ${p.accent === 'gold' ? 'btn-gold' : 'btn-primary'}" href="${waLink(CONFIG.site.whatsapp, `Halo, saya mau berlangganan ${p.name} paket ${t.name}.`)}" target="_blank" rel="noopener">Pilih Paket</a>
            </div>`).join('')}
        </div>
      </div>
    `).join('');
  }

  /* ---------------- Testimonials ---------------- */
  function renderTestimonials() {
    const section = $('#testimonials-section');
    const list = CONFIG.testimonials || [];
    if (!list.length) { section.classList.add('hidden'); return; }
    section.classList.remove('hidden');
    $('#testi-grid').innerHTML = list.map(t => `
      <div class="testi-card">
        <p class="testi-quote">&ldquo;${escapeHtml(t.quote)}&rdquo;</p>
        <div class="testi-person">
          ${t.photoUrl ? `<img src="${escapeHtml(t.photoUrl)}" alt="${escapeHtml(t.name)}">` : `<div style="width:42px;height:42px;border-radius:50%;background:var(--navy-light)"></div>`}
          <div><div class="nm">${escapeHtml(t.name)}</div><div class="rl">${escapeHtml(t.role || '')}</div></div>
        </div>
      </div>`).join('');
  }

  /* ---------------- FAQ ---------------- */
  function renderFaq() {
    const list = CONFIG.faq || [];
    $('#faq-list').innerHTML = list.map((f, i) => `
      <div class="faq-item" data-i="${i}">
        <button class="faq-q">${escapeHtml(f.question)}${ICON_CHEVRON}</button>
        <div class="faq-a">${escapeHtml(f.answer)}</div>
      </div>`).join('');
    $('#faq-list').querySelectorAll('.faq-item').forEach(item => {
      item.querySelector('.faq-q').addEventListener('click', () => item.classList.toggle('open'));
    });
  }

  /* ---------------- CTA band / footer / nav ---------------- */
  function renderMisc() {
    $('#cta-wa').href = waLink(CONFIG.site.whatsapp, 'Halo, saya mau tanya soal Iranza Suite.');
    $('#footer-text').textContent = CONFIG.footer.text;
    $('#footer-wa').href = waLink(CONFIG.site.whatsapp);
    $('#footer-email').href = `mailto:${CONFIG.site.email || ''}`;
    $('#footer-email').textContent = CONFIG.site.email || '';
    document.title = `${CONFIG.site.title} — ${CONFIG.site.tagline}`;

    document.querySelectorAll('[data-brand-name]').forEach(el => { el.textContent = CONFIG.site.title; });
    if (CONFIG.site.logoUrl) {
      document.querySelectorAll('[data-brand-logo]').forEach(el => {
        el.innerHTML = `<img src="${escapeHtml(CONFIG.site.logoUrl)}" alt="${escapeHtml(CONFIG.site.title)} logo">` + el.innerHTML;
      });
    }
  }

  function setupNav() {
    const nav = $('#nav');
    window.addEventListener('scroll', () => {
      nav.classList.toggle('scrolled', window.scrollY > 12);
    });
    const burger = $('#nav-burger');
    const mobile = $('#nav-mobile');
    burger.addEventListener('click', () => mobile.classList.toggle('open'));
    mobile.querySelectorAll('a').forEach(a => a.addEventListener('click', () => mobile.classList.remove('open')));
  }

  function setupReveal() {
    const els = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('in')); return; }
    const obs = new IntersectionObserver((entries) => {
      entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); obs.unobserve(e.target); } });
    }, { threshold: 0.12 });
    els.forEach(e => obs.observe(e));
  }

  async function loadConfig() {
    const res = await fetch('./config.json?v=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('Gagal memuat config.json');
    return res.json();
  }

  async function init() {
    try {
      CONFIG = await loadConfig();
    } catch (e) {
      console.error(e);
      return;
    }
    renderHero();
    renderProducts();
    renderPricing();
    renderTestimonials();
    renderFaq();
    renderMisc();
    setupNav();
    // Reveal observer must run after DOM is built
    requestAnimationFrame(setupReveal);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
