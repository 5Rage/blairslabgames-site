/* Evenwold Wiki site: nav drawer, theme toggle, search, small helpers. No dependencies. */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement, body = doc.body;
  var siteRoot = body.getAttribute('data-root') || '';

  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function $all(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }

  /* ---- Theme toggle ---- */
  var themeBtn = $('.theme-toggle');
  function currentTheme() {
    return root.getAttribute('data-theme') ||
      (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  }
  function syncThemeBtn() {
    if (!themeBtn) return;
    var light = currentTheme() === 'light';
    themeBtn.setAttribute('aria-label', light ? 'Switch to dark theme' : 'Switch to light theme');
    themeBtn.setAttribute('title', light ? 'Switch to dark theme' : 'Switch to light theme');
    var lab = $('.theme-label', themeBtn);
    if (lab) lab.textContent = light ? 'Switch to dark theme' : 'Switch to light theme';
  }
  if (themeBtn) {
    syncThemeBtn();
    themeBtn.addEventListener('click', function () {
      var next = currentTheme() === 'light' ? 'dark' : 'light';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('bl-theme', next); } catch (e) { /* storage unavailable */ }
      var meta = $('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', next === 'light' ? '#f6efdf' : '#111522');
      syncThemeBtn();
    });
  }

  /* ---- Slide-out navigation (phones) ---- */
  var toggle = $('.nav-toggle'), nav = $('#site-nav'), scrim = $('.scrim');
  /* Scroll the current page into view inside the side list (block nearest), without moving the page. */
  function showActive() {
    var a = nav && $('[aria-current="page"]', nav);
    if (!a || nav.scrollHeight <= nav.clientHeight) return;
    var r = a.getBoundingClientRect(), n = nav.getBoundingClientRect();
    if (r.bottom > n.bottom - 24) nav.scrollTop += r.bottom - n.bottom + 40;
    else if (r.top < n.top) nav.scrollTop -= n.top - r.top + 16;
  }
  /* Bottom fade while the side list has more below it. */
  function sideFade() {
    if (!nav) return;
    nav.classList.toggle('has-more', nav.scrollHeight - nav.scrollTop - nav.clientHeight > 4);
  }
  if (nav) {
    showActive(); sideFade();
    nav.addEventListener('scroll', sideFade, { passive: true });
    window.addEventListener('resize', sideFade);
  }
  function setNav(open) {
    body.classList.toggle('nav-open', open);
    if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open && nav) {
      var first = $('a', nav);
      if (first) first.focus();
      showActive();
    } else if (!open && toggle && doc.activeElement && nav && nav.contains(doc.activeElement)) {
      toggle.focus();
    }
  }
  if (toggle && nav) {
    toggle.addEventListener('click', function () { setNav(!body.classList.contains('nav-open')); });
    $all('.nav-close', nav).forEach(function (b) { b.addEventListener('click', function () { setNav(false); }); });
    if (scrim) scrim.addEventListener('click', function () { setNav(false); });
    window.addEventListener('resize', function () { if (window.innerWidth >= 960) setNav(false); });
  }
  doc.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (body.classList.contains('nav-open')) setNav(false);
      var m = $('.menu[open]');
      if (m) m.removeAttribute('open');
    }
  });
  doc.addEventListener('click', function (e) {
    var m = $('.menu[open]');
    if (m && !m.contains(e.target)) m.removeAttribute('open');
  });

  /* ---- Table of contents: open on wide screens, collapsed on phones ---- */
  var toc = $('details.toc');
  if (toc && window.matchMedia && window.matchMedia('(max-width: 959px)').matches) toc.removeAttribute('open');

  /* ---- Make wide tables keyboard-scrollable ---- */
  var tables = $all('.table-wrap').map(function (w) {
    var hint = doc.createElement('p');
    hint.className = 'table-hint';
    hint.setAttribute('aria-hidden', 'true');
    hint.innerHTML = 'Scroll for more <svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>';
    w.parentNode.insertBefore(hint, w.nextSibling);
    w.addEventListener('scroll', function () { checkTable(w, hint); }, { passive: true });
    return [w, hint];
  });
  function checkTable(w, hint) {
    var wide = w.scrollWidth > w.clientWidth + 1;
    var more = wide && w.scrollLeft + w.clientWidth < w.scrollWidth - 2;
    w.classList.toggle('has-more', more);
    hint.classList.toggle('show', more);
    if (wide) { w.setAttribute('tabindex', '0'); w.setAttribute('role', 'region'); w.setAttribute('aria-label', 'Table, scrolls sideways'); }
  }
  function checkTables() { tables.forEach(function (p) { checkTable(p[0], p[1]); }); }
  checkTables();
  window.addEventListener('resize', checkTables);
  window.addEventListener('load', checkTables);

  /* ---- Search ---- */
  var input = $('.search input'), results = $('.search-results');
  var loading = false, pending = null, active = -1, shown = [];

  function loadIndex(cb) {
    if (window.BL_SEARCH) { cb(); return; }
    pending = cb;
    if (loading) return;
    loading = true;
    var s = doc.createElement('script');
    s.src = siteRoot + 'search-data.js';
    s.onload = function () { var f = pending; pending = null; if (f) f(); };
    s.onerror = function () { loading = false; render([], true); };
    doc.head.appendChild(s);
  }

  function norm(s) { return (s || '').toLowerCase(); }

  function search(q) {
    var terms = norm(q).split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    var out = [];
    window.BL_SEARCH.forEach(function (d) {
      var t = norm(d.t), s = norm(d.s), g = norm(d.g), x = norm(d.x), score = 0, ok = true;
      terms.forEach(function (w) {
        var sc = 0;
        if (t.indexOf(w) === 0) sc += 14; else if (t.indexOf(w) > -1) sc += 10;
        if (s.indexOf(w) > -1) sc += 4;
        if (g.indexOf(w) > -1) sc += 2;
        if (x.indexOf(w) > -1) sc += 1;
        if (!sc) ok = false;
        score += sc;
      });
      if (ok) out.push({ d: d, score: score });
    });
    out.sort(function (a, b) { return b.score - a.score || a.d.t.localeCompare(b.d.t); });
    return out.slice(0, 8).map(function (r) { return r.d; });
  }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function render(list, failed) {
    shown = list; active = -1;
    if (!results) return;
    if (failed) { results.innerHTML = '<li class="r-empty">Search is unavailable right now.</li>'; results.hidden = false; return; }
    if (!list.length) {
      var browse = [];
      try { browse = JSON.parse((input.form && input.form.getAttribute('data-browse')) || '[]'); } catch (e) { browse = []; }
      var links = browse.map(function (b) { return '<li><a href="' + esc(siteRoot + b[1] + 'index.html') + '">' + esc(b[0]) + '</a></li>'; }).join('');
      results.innerHTML = '<li class="r-empty"><p>No pages match &ldquo;' + esc(input.value.trim()) + '&rdquo;. Try a game name, or browse:</p>' + (links ? '<ul>' + links + '</ul>' : '') + '</li>';
      results.hidden = false; return;
    }
    results.innerHTML = list.map(function (d, i) {
      return '<li><a href="' + esc(siteRoot + d.u + 'index.html') + '" data-i="' + i + '"><span class="r-title">' + esc(d.t) +
        '</span><br><span class="r-meta">' + esc(d.g) + (d.sp ? ' · Spoilers' : '') + (d.s ? ' · ' + esc(d.s.length > 90 ? d.s.slice(0, 88) + '…' : d.s) : '') + '</span></a></li>';
    }).join('');
    results.hidden = false;
  }

  function run() {
    var q = input.value.trim();
    if (!q) { if (results) results.hidden = true; shown = []; return; }
    loadIndex(function () { render(search(input.value.trim())); });
  }

  function setActive(i) {
    var links = $all('a', results);
    if (!links.length) return;
    active = (i + links.length) % links.length;
    links.forEach(function (a, n) { a.classList.toggle('active', n === active); });
    links[active].scrollIntoView({ block: 'nearest' });
  }

  if (input && results) {
    input.addEventListener('focus', function () { if (!window.BL_SEARCH) loadIndex(function () {}); });
    input.addEventListener('input', run);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
      else if (e.key === 'Enter') {
        var target = active >= 0 ? shown[active] : shown[0];
        if (target) { e.preventDefault(); window.location.href = siteRoot + target.u + 'index.html'; }
      } else if (e.key === 'Escape') { results.hidden = true; }
    });
    doc.addEventListener('click', function (e) { if (!e.target.closest || !e.target.closest('.search')) results.hidden = true; });
    doc.addEventListener('keydown', function (e) {
      var tag = (e.target.tagName || '').toLowerCase();
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && tag !== 'input' && tag !== 'textarea' && tag !== 'select' && !(e.target.isContentEditable)) { e.preventDefault(); input.focus(); }
    });
    $all('[data-focus-search]').forEach(function (b) { b.addEventListener('click', function () { input.focus(); }); });
    var form = input.form;
    if (form) form.addEventListener('submit', function (e) { e.preventDefault(); });
  }
})();

/* Scroll reveal and picture zoom. Both are extras: the page works without them. */
(function () {
  var doc = document;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if ('IntersectionObserver' in window && !reduce) {
    var items = doc.querySelectorAll('.game-card, .page-card');
    var seen = false;
    var io = new IntersectionObserver(function (entries) {
      seen = true;
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    Array.prototype.forEach.call(items, function (el, n) {
      el.classList.add('reveal');
      el.style.transitionDelay = (n % 3) * 70 + 'ms';
      io.observe(el);
    });
    /* Safety net: after 1.5 s anything still hidden is shown, so no content depends on scrolling or on the observer. */
    setTimeout(function () {
      Array.prototype.forEach.call(doc.querySelectorAll('.reveal:not(.in)'), function (el) { el.classList.add('in'); });
    }, 1500);
  }

  /* Pause the hero's embers and moth once the hero is out of view. */
  var hero = doc.querySelector('.plate-home');
  if (hero && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      hero.classList.toggle('is-away', !es[0].isIntersecting);
    }).observe(hero);
  }

  /* "On this page" rail: mark the section being read. */
  var rail = doc.querySelector('.toc-rail');
  if (rail && 'IntersectionObserver' in window) {
    var links = Array.prototype.slice.call(rail.querySelectorAll('a'));
    var heads = links.map(function (a) { return doc.getElementById(a.getAttribute('href').slice(1)); });
    var spy = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        var i = heads.indexOf(e.target);
        links.forEach(function (a, n) { a.classList.toggle('is-current', n === i); });
      });
    }, { rootMargin: '-72px 0px -70% 0px' });
    heads.forEach(function (h) { if (h) spy.observe(h); });
  }

  var box = null;
  function closeBox() { if (box) { box.remove(); box = null; doc.body.classList.remove('zoom-open'); } }
  doc.addEventListener('click', function (e) {
    var t = e.target;
    if (box) { closeBox(); return; }
    if (!t || t.tagName !== 'IMG' || !t.closest('.prose') || t.closest('a')) return;
    box = doc.createElement('div');
    box.className = 'zoom';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', t.alt || 'Picture');
    var img = doc.createElement('img');
    img.src = t.currentSrc || t.src;
    img.alt = t.alt || '';
    box.appendChild(img);
    doc.body.appendChild(box);
    doc.body.classList.add('zoom-open');
  });
  doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeBox(); });
  /* ---- Hub card groups: open the "Show all" lists on wide screens ---- */
  var wide = window.matchMedia && window.matchMedia('(min-width: 900px)');
  function syncMore() { Array.prototype.forEach.call(doc.querySelectorAll('.more-cards'), function (d) { if (wide.matches) { d.open = true; } }); }
  if (wide) { syncMore(); if (wide.addEventListener) { wide.addEventListener('change', syncMore); } }
})();
