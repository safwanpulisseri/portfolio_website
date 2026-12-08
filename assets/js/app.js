(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canHover = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const root = document.documentElement;
  const COLOUR_SRC = 'assets/img/safwan_cutout_color.webp';

  /* ---------- Adaptive grid scale-up above 1920px ---------- */
  function applyAdaptiveGrid() {
    const FONT_BASE = 16, baseWidth = 1920, coef = 0.6666;
    const w = window.innerWidth;
    const widthReduction = ((baseWidth - w) / baseWidth) * 100;
    const size = FONT_BASE - (FONT_BASE * (widthReduction * coef)) / 100;
    if (size > FONT_BASE) root.style.fontSize = size + 'px';
    else root.style.removeProperty('font-size');
  }
  applyAdaptiveGrid();
  addEventListener('resize', applyAdaptiveGrid);

  /* ---------- Scroll lock & smooth scroll ---------- */
  let locks = 0;
  window.__touching = false;
  addEventListener('touchstart', () => { window.__touching = true; }, { passive: true, capture: true });
  addEventListener('touchend', () => { window.__touching = false; }, { passive: true, capture: true });
  addEventListener('touchcancel', () => { window.__touching = false; }, { passive: true, capture: true });
  window.__snapTo = top => window.scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' });

  function stopScroll() {
    locks++;
    Object.assign(root.style, { position: 'relative', overflow: 'hidden', height: '100%' });
  }
  function startScroll() {
    locks = Math.max(0, locks - 1);
    if (locks) return;
    root.style.removeProperty('position');
    root.style.removeProperty('overflow');
    root.style.removeProperty('height');
  }
  function scrollToId(id) {
    const el = document.getElementById(id);
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.pageYOffset;
    window.scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' });
  }

  /* ---------- Spring helper & declarative hovers ---------- */
  function spring({ tension, friction }, render) {
    let x = 0, v = 0, target = 0, raf = 0;
    const step = () => {
      const dt = 1 / 60, a = tension * (target - x) - friction * v;
      v += a * dt; x += v * dt; render(x);
      if (Math.abs(target - x) < 0.001 && Math.abs(v) < 0.001) {
        x = target; v = 0; render(x); raf = 0; return;
      }
      raf = requestAnimationFrame(step);
    };
    render(0);
    return { set(t) { target = t; if (!raf) raf = requestAnimationFrame(step); } };
  }

  function bindHovers(scope = document) {
    scope.querySelectorAll('[data-h]').forEach(el => {
      if (el._h) return;
      el._h = 1;
      const props = el.dataset.h.split('|').map(p => {
        const [k, a, b] = p.trim().split(/\s+/);
        return { k, a: +a, b: +b };
      });
      const [tension, friction] = (el.dataset.hs || '320 18').split(/\s+/).map(Number);
      const trig = el.dataset.ht ? el.closest(el.dataset.ht) || el : el;
      const render = p => {
        const v = { s: 1, x: 0, y: 0, r: 0 };
        let o = null;
        props.forEach(({ k, a, b }) => {
          const val = a + (b - a) * p;
          if (k === 'o') o = val; else v[k] = val;
        });
        el.style.transform = `translate(${v.x}px,${v.y}px) rotate(${v.r}deg) scale(${v.s})`;
        if (o !== null) el.style.opacity = o;
      };
      const s = spring({ tension, friction }, render);
      if (!canHover) return;
      trig.addEventListener('mouseenter', () => s.set(1));
      trig.addEventListener('mouseleave', () => s.set(0));
      trig.addEventListener('focusin', () => s.set(1));
      trig.addEventListener('focusout', () => s.set(0));
    });
  }
  bindHovers();

  /* ---------- Sticky header ---------- */
  {
    const hdr = $('.hdr');
    const upd = () => hdr && hdr.classList.toggle('stuck', scrollY > 24);
    addEventListener('scroll', upd, { passive: true });
    upd();
  }

  /* ---------- Live clock ---------- */
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function tickClock() {
    const d = new Date(), h = d.getHours();
    const time = `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`;
    const date = `${d.getDate()} ${MONTHS[d.getMonth()]}, ${d.getFullYear()}`;
    document.querySelectorAll('[data-time], [data-ftime]').forEach(e => e.textContent = time);
    document.querySelectorAll('[data-date]').forEach(e => e.textContent = date);
    document.querySelectorAll('[data-navtime]').forEach(e => e.textContent = ' — ' + time);
    document.querySelectorAll('[data-fyear]').forEach(e => e.textContent = d.getFullYear());
  }
  tickClock();
  setInterval(tickClock, 15000);

  /* ---------- Overlays (Nav menu & Contact modal) ---------- */
  const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  function openLayer(el, onKey) {
    el.hidden = false; stopScroll();
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('open')));
    el._key = e => {
      if (e.key === 'Escape') { onKey(); return; }
      if (e.key !== 'Tab') return;
      const f = [...el.querySelectorAll(FOCUSABLE)].filter(n => n.offsetWidth || n.offsetHeight || n.getClientRects().length);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (!el.contains(document.activeElement)) { e.preventDefault(); first.focus(); return; }
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    addEventListener('keydown', el._key);
  }
  function closeLayer(el, after) {
    if (el.hidden) return;
    el.classList.remove('open'); el.classList.add('closing');
    removeEventListener('keydown', el._key);
    setTimeout(() => { el.hidden = true; el.classList.remove('closing'); startScroll(); after?.(); }, 460);
  }

  /* ---------- Nav Menu ---------- */
  const NAV = [
    ['Home', 'home'],
    ['Mobile App Dev', 0],
    ['Full-Stack Dev', 1],
    ['POS & Payments', 2],
    ['About & Skills', 'overview'],
    ['Experience', 'about'],
    ['Contact', null]
  ];
  const navm = $('#navm');
  $('#navList').innerHTML = NAV.map(([l, _], i) =>
    `<li><button class="navm__item" style="--d:${i * 45 + 80}ms" data-i="${i}"><small>0${i + 1}</small><span>${l}</span></button></li>`
  ).join('');
  const openNav = () => { openLayer(navm, closeNav); setTimeout(() => $('#navClose').focus(), 60); };
  const closeNav = after => closeLayer(navm, typeof after === 'function' ? after : () => $('#menuBtn').focus());
  $('#menuBtn').addEventListener('click', openNav);
  $('#navClose').addEventListener('click', closeNav);
  $('#navList').addEventListener('click', e => {
    const b = e.target.closest('.navm__item');
    if (!b) return;
    const id = NAV[+b.dataset.i][1];
    closeNav(() => typeof id === 'number' ? window.openDoor?.(id) : id ? scrollToId(id) : openModal());
  });
  $('#navStart').addEventListener('click', () => closeNav(() => openModal()));

  /* ---------- Snackbar ---------- */
  function showSnackbar(message, isError = false) {
    const snackbar = $('#snackbar');
    if (!snackbar) return;
    snackbar.textContent = message;
    snackbar.style.borderColor = isError ? 'rgba(255, 80, 70, .75)' : 'rgba(232, 228, 224, .18)';
    snackbar.className = 'show';
    setTimeout(() => { snackbar.className = snackbar.className.replace('show', '').trim(); }, 4000);
  }

  /* ---------- Contact Modal (FormSubmit AJAX + Email/WhatsApp Fallback) ---------- */
  const modal = $('#modal'), form = $('#contact-form'), fallback = $('#contactFallback');
  let lastFocus = null, lastInput = 'mouse';
  addEventListener('pointerdown', () => { lastInput = 'mouse'; }, true);
  addEventListener('keydown', e => { if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ' || e.key.startsWith('Arrow')) lastInput = 'key'; }, true);
  function showFormView() {
    if (form) form.hidden = false;
    if (fallback) fallback.hidden = true;
  }
  function openModal() {
    lastFocus = document.activeElement;
    showFormView();
    openLayer(modal, closeModal);
    setTimeout(() => $('#name')?.focus({ preventScroll: true }), 140);
  }
  function closeModal() {
    closeLayer(modal, () => {
      showFormView();
      if (lastInput === 'key') lastFocus?.focus?.({ preventScroll: true });
      else document.activeElement?.blur?.();
    });
  }
  modal.addEventListener('click', closeModal);
  $('#mPanel').addEventListener('click', e => e.stopPropagation());
  $('#mClose').addEventListener('click', closeModal);

  function showContactFallback(fields) {
    const subject = `Portfolio Enquiry from ${fields.name} (${fields.country})`;
    const body = `Name: ${fields.name}\nEmail: ${fields.email}\nCountry: ${fields.country}\n\nMessage:\n${fields.message}`;
    const mailHref = `mailto:safwanpulisseri123@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    const waHref = `https://wa.me/917902337447?text=${encodeURIComponent(body)}`;
    if ($('#fallbackPreview')) $('#fallbackPreview').textContent = body;
    if ($('#fallbackMail')) $('#fallbackMail').href = mailHref;
    if ($('#fallbackWa')) $('#fallbackWa').href = waHref;
    if (form) form.hidden = true;
    if (fallback) fallback.hidden = false;
    showSnackbar('Server busy — please send via Email or WhatsApp below.');
  }

  $('#fallbackCopy')?.addEventListener('click', () => {
    const text = $('#fallbackPreview')?.textContent || '';
    navigator.clipboard?.writeText(text).then(() => showSnackbar('Message copied!')).catch(() => { });
  });
  $('#fallbackBack')?.addEventListener('click', showFormView);

  if (form) {
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const formData = new FormData(form);
      formData.set('access_key', '8b31ae52-e975-4289-9bf0-5036719b79b5');
      const fields = {
        name: (formData.get('name') || '').toString().trim(),
        email: (formData.get('email') || '').toString().trim(),
        country: (formData.get('country') || '').toString().trim(),
        message: (formData.get('message') || '').toString().trim()
      };
      const btn = $('#contactSubmit');
      const lbl = $('#contactSubmitLbl');
      lbl.textContent = 'Sending...';
      btn.disabled = true;

      if (!navigator.onLine) {
        showSnackbar('No internet connection. Please check your network.', true);
        lbl.textContent = 'Send Message';
        btn.disabled = false;
        return;
      }

      try {
        const response = await fetch('https://api.web3forms.com/submit', {
          method: 'POST',
          body: formData
        });
        const data = await response.json().catch(() => ({}));
        if (response.ok && data.success) {
          form.reset();
          showSnackbar('Your message has been sent successfully!');
          setTimeout(closeModal, 600);
        } else {
          showSnackbar(data.message ? `Error: ${data.message}` : 'Oops! There was a problem submitting your form.', true);
        }
      } catch (err) {
        if (!navigator.onLine) {
          showSnackbar('No internet connection. Please check your network.', true);
        } else {
          showContactFallback(fields);
        }
      } finally {
        lbl.textContent = 'Send Message';
        btn.disabled = false;
      }
    });
  }

  /* ---------- Global Click Routing ---------- */
  document.addEventListener('click', e => {
    const ln = e.target.closest('a[data-door],a[data-go]');
    if (ln) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
      e.preventDefault();
    }
    const c = e.target.closest('[data-contact]');
    if (c) { openModal(); return; }
    const dr = e.target.closest('[data-door]');
    if (dr) { window.openDoor?.(+dr.dataset.door); return; }
    const g = e.target.closest('[data-go]');
    if (g) scrollToId(g.dataset.go);
  });

  /* ---------- Flip Calendar (Roles) ---------- */
  (function flipCalendar() {
    const SKILLS = ['Mobile App Developer', 'Full-Stack Developer', 'Software Developer'];
    const HOLD = 1800, FLIP = 1250;
    const cal = $('#cal');
    if (!cal) return;
    const body = $('.cal__body', cal), leaf = $('.cal__leaf', cal);
    const under = $('[data-under]', cal), face = $('.cal__face', cal);
    const measure = $('.cal__measure', cal), rings = $('.cal__rings', cal);
    const n = SKILLS.length;
    let i = 0, timer = 0, started = false;

    const paint = (page, k) => {
      $('.cal__word', page).textContent = SKILLS[k];
      $('.cal__no', page).textContent = `${String(k + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}`;
    };
    paint(face, 0);
    paint(under, 1);

    function fit() {
      cal.style.fontSize = '';
      const fs = parseFloat(getComputedStyle(cal).fontSize);
      let max = 0;
      for (const w of SKILLS) {
        measure.textContent = w;
        max = Math.max(max, measure.getBoundingClientRect().width);
      }
      const wEm = max / fs + 0.86;
      body.style.setProperty('--cal-w', wEm.toFixed(3) + 'em');
      cal.style.setProperty('--cal-w', wEm.toFixed(3) + 'em');
      const avail = cal.closest('.h1').getBoundingClientRect().width - fs * 0.25;
      const need = wEm * fs;
      if (need > avail) cal.style.fontSize = (fs * avail / need).toFixed(2) + 'px';
      const count = Math.max(5, Math.round((wEm - 0.64) / 0.7) + 1);
      rings.innerHTML = '<i></i>'.repeat(count);
      cal.querySelectorAll('.cal__holes').forEach(h => h.innerHTML = '<i></i>'.repeat(count));
    }
    fit();
    document.fonts?.ready.then(fit);
    addEventListener('resize', () => { clearTimeout(fit._t); fit._t = setTimeout(fit, 120); });

    function flip() {
      if (document.hidden) { timer = setTimeout(flip, 600); return; }
      const next = (i + 1) % n;
      if (reduced) {
        i = next; paint(face, i); paint(under, (i + 1) % n);
        timer = setTimeout(flip, HOLD + 700); return;
      }
      const timing = { duration: FLIP, easing: 'cubic-bezier(.5,.05,.2,1)', fill: 'forwards' };
      face.animate([{ opacity: 1 }, { opacity: 1, offset: .285 }, { opacity: 0, offset: .295 }, { opacity: 0 }], { duration: FLIP, easing: 'linear', fill: 'forwards' });
      $('.cal__rear', leaf).animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.02)', offset: .29 }, { filter: 'brightness(.96)', offset: .45 }, { filter: 'brightness(.9)' }], { duration: FLIP, easing: 'linear', fill: 'forwards' });
      const a = leaf.animate([
        { transform: 'translateZ(.004em) rotateX(0deg)' },
        { transform: 'translateZ(.004em) rotateX(352deg)' }
      ], timing);
      $('.cal__shade', face).animate([{ opacity: 0 }, { opacity: .45, offset: .2 }, { opacity: 0, offset: .275 }, { opacity: 0 }], { duration: FLIP, easing: 'linear', fill: 'forwards' });
      $('.cal__shade', under).animate([{ opacity: .7 }, { opacity: 0 }], { duration: FLIP * .9, easing: 'cubic-bezier(.3,.6,.4,1)', fill: 'forwards' });
      a.onfinish = () => {
        i = next;
        paint(face, i);
        leaf.getAnimations({ subtree: true }).forEach(x => x.cancel());
        cal.querySelectorAll('.cal__shade').forEach(sh => sh.getAnimations().forEach(x => x.cancel()));
        paint(under, (i + 1) % n);
        timer = setTimeout(flip, HOLD);
      };
    }
    const start = () => { if (started) return; started = true; timer = setTimeout(flip, 1300); };
    if (document.body.classList.contains('ready')) start();
    else addEventListener('intro:ready', start, { once: true });
  })();

  /* ---------- LiquidReveal: cursor paints color portrait over B&W ---------- */
  function liquidReveal(stage, canvas, afterSrc, { brushRadius = 143, decay = 0.016 } = {}) {
    if (reduced || !stage || !canvas) { canvas?.remove(); return; }
    const base = stage.querySelector('img');
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const mk = () => { const c = document.createElement('canvas'); return [c, c.getContext('2d')]; };
    const [bwC, bwX] = mk(), [colC, colX] = mk(), [mask, mX] = mk(), [tmp, tX] = mk();
    const bwImg = new Image(), colImg = new Image();
    bwImg.src = base.currentSrc || base.src;
    colImg.src = afterSrc;
    let W = 1, H = 1, radius = brushRadius * dpr;
    const points = [];
    let last = null, idle = 999, running = false, showing = false;

    function fitDraw(x, img) {
      x.clearRect(0, 0, W, H);
      if (!img.naturalWidth) return;
      const s = Math.min(W / img.naturalWidth, H / img.naturalHeight);
      const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
      x.drawImage(img, (W - dw) / 2, H - dh, dw, dh);
    }
    function measure() {
      const r = stage.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width * dpr));
      H = Math.max(1, Math.round(r.height * dpr));
      for (const c of [canvas, bwC, colC, mask, tmp]) { c.width = W; c.height = H; }
      radius = brushRadius * dpr;
      fitDraw(bwX, bwImg);
      fitDraw(colX, colImg);
      hide();
    }
    bwImg.onload = () => fitDraw(bwX, bwImg);
    colImg.onload = () => fitDraw(colX, colImg);

    function stamp(x, y) {
      const g = mX.createRadialGradient(x, y, 0, x, y, radius);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.55, 'rgba(255,255,255,.82)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      mX.globalCompositeOperation = 'source-over';
      mX.fillStyle = g;
      mX.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    function render() {
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(bwC, 0, 0);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.drawImage(mask, 0, 0);
      tX.globalCompositeOperation = 'source-over';
      tX.clearRect(0, 0, W, H);
      tX.drawImage(colC, 0, 0);
      tX.globalCompositeOperation = 'destination-in';
      tX.drawImage(mask, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(tmp, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
    }
    function show() { if (!showing) { showing = true; render(); base.style.visibility = 'hidden'; } }
    function hide() {
      showing = false; base.style.visibility = '';
      ctx.clearRect(0, 0, W, H); mX.clearRect(0, 0, W, H);
    }
    function frame() {
      const drawing = points.length > 0;
      if (drawing) idle = 0; else idle++;
      if (idle >= 120) { hide(); running = false; return; }
      const fade = drawing ? decay : Math.min(decay + idle * 0.004, 0.5);
      mX.globalCompositeOperation = 'destination-out';
      mX.fillStyle = `rgba(0,0,0,${fade})`;
      mX.fillRect(0, 0, W, H);
      if (drawing) { for (const p of points) stamp(p.x, p.y); points.length = 0; }
      render(); show();
      requestAnimationFrame(frame);
    }
    addEventListener('pointermove', e => {
      if (!colImg.naturalWidth || !bwImg.naturalWidth) return;
      const r = stage.getBoundingClientRect();
      const x = (e.clientX - r.left) * dpr, y = (e.clientY - r.top) * dpr;
      if (x < -radius || y < -radius || x > W + radius || y > H + radius) { last = null; return; }
      if (last) {
        const dx = x - last.x, dy = y - last.y, dist = Math.hypot(dx, dy);
        const step = Math.max(radius * 0.3, 1), n = Math.min(Math.ceil(dist / step), 60);
        for (let i = 1; i <= n; i++) points.push({ x: last.x + dx * i / n, y: last.y + dy * i / n });
      } else points.push({ x, y });
      last = { x, y };
      if (!running) { running = true; idle = 0; requestAnimationFrame(frame); }
    }, { passive: true });
    new ResizeObserver(measure).observe(stage);
    measure();
  }
  if (matchMedia('(max-width: 1023.98px), (hover: none)').matches) {
    $('#figCanvas')?.remove();
  } else {
    liquidReveal($('#fig'), $('#figCanvas'), COLOUR_SRC);
  }

  /* ---------- Light / Dark Mode ---------- */
  const MODE_KEY = 'safwan-mode';
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  function getMode() { return root.dataset.mode === 'dark' ? 'dark' : 'light'; }
  function setMode(m, animate = true) {
    if (animate && !reduced && document.startViewTransition) {
      document.startViewTransition(() => setMode(m, false));
      return;
    }
    if (m === 'dark') root.dataset.mode = 'dark'; else delete root.dataset.mode;
    themeMeta?.setAttribute('content', m === 'dark' ? '#1A1818' : '#EEEAE6');
    $('#cordHit')?.setAttribute('aria-checked', String(m === 'dark'));
    try { localStorage.setItem(MODE_KEY, m); } catch (e) { }
  }
  setMode(getMode(), false);
  const toggleMode = () => setMode(getMode() === 'dark' ? 'light' : 'dark');

  /* ---------- Pull Cord (Verlet rope physics) ---------- */
  (function pullCord() {
    const wrap = $('#cord'), cv = $('.cord__cv', wrap), hit = $('#cordHit');
    if (!wrap || !cv || !hit) return;
    const ctx = cv.getContext('2d');
    const N = 26, G = 4600, STEP = 1 / 120, ITER = 16;
    let dpr = 1, W = 300, H = 500;
    let L = 220, EXT_MAX = 46, HIDDEN = 70, seg = 10, ax = 200, thick = 3.2, knobS = 1;
    let pts = [], ext = 0, extV = 0, armed = true;
    let grab = -1, grabOff = { x: 0, y: 0 }, target = null, ptr = null, ptrPrev = null;
    let downAt = 0, downPos = null, moved = 0, acc = 0, lastT = 0, t = 0;
    let dropped = false, live = false;

    function layout() {
      const rem = parseFloat(getComputedStyle(root).fontSize) || 16;
      const vw = innerWidth, vh = innerHeight;
      let offset;
      if (vw >= 1024) { offset = 4.25 * rem; L = Math.min(270, Math.max(190, vh * .3)); EXT_MAX = 72; thick = 3.7; knobS = 1.3; }
      else if (vw >= 640) { offset = 5.9 * rem; L = Math.min(220, Math.max(160, vh * .2)); EXT_MAX = 62; thick = 3.4; knobS = 1.2; }
      else { offset = 5.7 * rem; L = 70; EXT_MAX = 54; thick = 3.1; knobS = 1.1; }
      HIDDEN = EXT_MAX + 18;
      W = Math.min(vw, 340);
      H = Math.round(L + EXT_MAX + 170);
      wrap.style.height = H + 'px';
      dpr = Math.min(devicePixelRatio || 1, 2);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      const ck = document.querySelector('.hdr .clock');
      if (ck && ck.offsetWidth) {
        offset = vw >= 1200 ? Math.max(1.2 * rem, vw - ck.getBoundingClientRect().right - 1.4 * rem) : 2.4 * rem;
      }
      const newAx = W - offset;
      const total = L + HIDDEN;
      seg = total / N;
      if (!pts.length) {
        for (let i = 0; i <= N; i++) {
          const x = newAx, y = -HIDDEN + i * seg;
          pts.push({ x, y, px: x, py: y, w: i === 0 ? 0 : i === N ? .28 : 1 });
        }
      } else {
        const dx = newAx - ax;
        for (const p of pts) { p.x += dx; p.px += dx; }
      }
      ax = newAx;
    }

    function step(dt) {
      if (!dropped) return;
      t += dt;
      if (grab < 0) {
        const K = 760, C = 21;
        extV += (-K * ext - C * extV) * dt;
        ext += extV * dt;
      }
      if (ext > EXT_MAX * .8 && armed && live) { armed = false; toggleMode(); try { navigator.vibrate?.(12); } catch (e) { } }
      if (ext < EXT_MAX * .22) armed = true;

      const a = pts[0];
      a.x = a.px = ax; a.y = a.py = -HIDDEN + ext;
      const wind = reduced ? 0 : (Math.sin(t * .63) * 16 + Math.sin(t * 1.71 + 1.3) * 7);
      const damp = grab >= 0 ? .992 : .9875;
      for (let i = 1; i <= N; i++) {
        if (i === grab) continue;
        const p = pts[i];
        const vx = (p.x - p.px) * damp, vy = (p.y - p.py) * damp;
        p.px = p.x; p.py = p.y;
        p.x += vx + wind * dt * dt * (i / N);
        p.y += vy + G * dt * dt;
      }
      if (grab >= 0 && target) {
        const g = pts[grab];
        g.px = g.x; g.py = g.y;
        g.x = target.x; g.y = target.y;
      }
      for (let k = 0; k < ITER; k++) {
        for (let i = 0; i < N; i++) {
          const p1 = pts[i], p2 = pts[i + 1];
          const w1 = (i === grab) ? 0 : p1.w, w2 = (i + 1 === grab) ? 0 : p2.w;
          const sw = w1 + w2; if (!sw) continue;
          const dx = p2.x - p1.x, dy = p2.y - p1.y;
          const d = Math.hypot(dx, dy) || 1e-6;
          const diff = (d - seg) / d / sw;
          p1.x += dx * diff * w1; p1.y += dy * diff * w1;
          p2.x -= dx * diff * w2; p2.y -= dy * diff * w2;
        }
      }
      for (let i = 1; i <= N; i++) {
        const p = pts[i];
        if (p.x < 14) p.x = 14; else if (p.x > W - 14) p.x = W - 14;
        if (p.y > H - 46) p.y = H - 46;
      }
    }

    function updateDrag() {
      if (grab < 0 || !ptr) return;
      let tx = ptr.x - grabOff.x, ty = ptr.y - grabOff.y;
      const bx = ax, by = -HIDDEN, reach = grab * seg;
      let dx = tx - bx, dy = ty - by, d = Math.hypot(dx, dy) || 1e-6;
      let need = d - reach;
      if (need > EXT_MAX) {
        const over = need - EXT_MAX;
        const allowed = reach + EXT_MAX + over * .14 / (1 + over / 160);
        tx = bx + dx / d * allowed; ty = by + dy / d * allowed;
        need = EXT_MAX;
      }
      const targetExt = Math.max(0, need), prevExt = ext;
      ext += (targetExt - ext) * .55;
      extV = (ext - prevExt) * 60;
      target = { x: Math.max(14, Math.min(W - 14, tx)), y: Math.min(H - 46, ty) };
    }

    const local = e => { const r = wrap.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    function startDrag(e, idx) {
      wake();
      grab = idx;
      const p = local(e), g = pts[idx];
      grabOff = { x: p.x - g.x, y: p.y - g.y };
      ptr = ptrPrev = p; target = { x: g.x, y: g.y };
      downAt = performance.now(); downPos = p; moved = 0;
      wrap.classList.add('dragging');
      addEventListener('pointermove', onMove, { passive: false });
      addEventListener('pointerup', endDrag);
      addEventListener('pointercancel', endDrag);
    }
    function onMove(e) {
      if (grab < 0) return;
      e.preventDefault();
      ptrPrev = ptr; ptr = local(e);
      moved = Math.max(moved, Math.hypot(ptr.x - downPos.x, ptr.y - downPos.y));
    }
    function endDrag() {
      if (grab < 0) return;
      const g = pts[grab];
      if (ptr && ptrPrev) {
        const vx = ptr.x - ptrPrev.x, vy = ptr.y - ptrPrev.y;
        g.px = g.x - vx * .5; g.py = g.y - vy * .5;
      }
      const tap = moved < 6 && performance.now() - downAt < 300;
      grab = -1; target = null; ptr = ptrPrev = null;
      wrap.classList.remove('dragging');
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerup', endDrag);
      removeEventListener('pointercancel', endDrag);
      if (tap) tug();
    }
    function tug() { wake(); extV = EXT_MAX * 44; pts[N].px = pts[N].x + 1.5; }

    hit.addEventListener('pointerdown', e => {
      if (!dropped) return;
      e.preventDefault();
      try { hit.setPointerCapture(e.pointerId); } catch (_) { }
      startDrag(e, N);
    });
    hit.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tug(); } });
    hit.addEventListener('click', e => e.preventDefault());

    document.addEventListener('pointerdown', e => {
      if (!dropped || e.pointerType !== 'mouse' || e.button !== 0 || grab >= 0 || e.target === hit) return;
      const p = local(e);
      if (p.x < 0 || p.y < 0 || p.x > W || p.y > H) return;
      let best = -1, bd = 11;
      for (let i = 2; i <= N; i++) {
        if (pts[i].y < 0) continue;
        const d = Math.hypot(pts[i].x - p.x, pts[i].y - p.y);
        if (d < bd) { bd = d; best = i; }
      }
      if (best > 0) { e.preventDefault(); startDrag(e, best); }
    });
    const brush = { last: null };
    addEventListener('pointermove', e => {
      if (grab >= 0 || e.pointerType !== 'mouse') return;
      const p = local(e);
      if (p.x < -20 || p.y < -20 || p.x > W + 20 || p.y > H + 20) { brush.last = null; return; }
      if (brush.last) {
        wake();
        const vx = p.x - brush.last.x, vy = p.y - brush.last.y;
        for (let i = 2; i <= N; i++) {
          const q = pts[i], d = Math.hypot(q.x - p.x, q.y - p.y);
          if (d < 16) { const f = (1 - d / 16) * .35; q.x += vx * f; q.y += vy * f * .5; }
        }
      }
      brush.last = p;
    }, { passive: true });

    function pathThrough(c, ps) {
      c.beginPath();
      c.moveTo(ps[0].x, ps[0].y);
      for (let i = 1; i < ps.length - 1; i++) {
        const mx = (ps[i].x + ps[i + 1].x) / 2, my = (ps[i].y + ps[i + 1].y) / 2;
        c.quadraticCurveTo(ps[i].x, ps[i].y, mx, my);
      }
      const l = ps[ps.length - 1]; c.lineTo(l.x, l.y);
    }
    function samples(ps, spacing) {
      const out = []; let carry = 0;
      for (let i = 0; i < ps.length - 1; i++) {
        const a = ps[i], b = ps[i + 1], dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1e-6;
        let s = carry;
        while (s < len) { out.push({ x: a.x + dx * s / len, y: a.y + dy * s / len, tx: dx / len, ty: dy / len }); s += spacing; }
        carry = s - len;
      }
      return out;
    }
    function knobPath(c) {
      c.beginPath();
      c.moveTo(-3.1, 6.2);
      c.bezierCurveTo(-3.6, 10.5, -9.6, 13.5, -9.6, 22.5);
      c.bezierCurveTo(-9.6, 30.5, -5.4, 35, 0, 35);
      c.bezierCurveTo(5.4, 35, 9.6, 30.5, 9.6, 22.5);
      c.bezierCurveTo(9.6, 13.5, 3.6, 10.5, 3.1, 6.2);
      c.closePath();
    }
    function drawKnob(c, x, y, ang, shadowOnly) {
      c.save();
      c.translate(x, y); c.rotate(ang - Math.PI / 2); c.scale(knobS, knobS);
      if (shadowOnly) { knobPath(c); c.fill(); c.fillRect(-3.4, -.5, 6.8, 7.5); c.restore(); return; }
      const fg = c.createLinearGradient(-3.6, 0, 3.6, 0);
      fg.addColorStop(0, '#5b4a2c'); fg.addColorStop(.3, '#e8d59e'); fg.addColorStop(.55, '#b0924f'); fg.addColorStop(1, '#4a3a1f');
      c.fillStyle = fg;
      c.beginPath(); c.roundRect ? c.roundRect(-3.5, -.6, 7, 7.6, 1.2) : c.rect(-3.5, -.6, 7, 7.6); c.fill();
      c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(-3.5, 2.6, 7, .7); c.fillRect(-3.5, 4.4, 7, .6);
      knobPath(c);
      const bg = c.createLinearGradient(-9.6, 0, 9.6, 0);
      bg.addColorStop(0, '#24150c'); bg.addColorStop(.22, '#6b3f22'); bg.addColorStop(.4, '#a8693d');
      bg.addColorStop(.58, '#7c4828'); bg.addColorStop(.85, '#3b2213'); bg.addColorStop(1, '#1d110a');
      c.fillStyle = bg; c.fill();
      c.save(); knobPath(c); c.clip();
      c.strokeStyle = 'rgba(30,14,6,.28)'; c.lineWidth = .55;
      for (let k = -3; k <= 3; k++) {
        c.beginPath(); c.moveTo(k * 2.4 - .6, 8); c.bezierCurveTo(k * 2.9 + 1, 16, k * 2.2 - 1, 26, k * 1.6, 35); c.stroke();
      }
      const hl = c.createRadialGradient(-3.6, 17, .5, -3.6, 17, 9);
      hl.addColorStop(0, 'rgba(255,226,190,.42)'); hl.addColorStop(1, 'rgba(255,226,190,0)');
      c.fillStyle = hl; c.fillRect(-10, 6, 20, 30);
      c.restore();
      c.fillStyle = 'rgba(255,240,220,.38)';
      c.beginPath(); c.ellipse(-4.4, 20.5, 1.1, 5.2, -.08, 0, Math.PI * 2); c.fill();
      c.restore();
    }
    function draw() {
      const c = ctx;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, W, H);
      const ps = pts, last = ps[N], prev = ps[N - 1];
      const ang = Math.atan2(last.y - prev.y, last.x - prev.x);
      const sa = parseFloat(getComputedStyle(root).getPropertyValue('--cord-shadow')) || .2;
      c.save();
      c.translate(7, 11);
      if ('filter' in c) c.filter = 'blur(3px)';
      c.strokeStyle = `rgba(0,0,0,${sa * .8})`; c.lineWidth = thick + 1; c.lineCap = 'round';
      pathThrough(c, ps); c.stroke();
      c.fillStyle = `rgba(0,0,0,${sa})`;
      drawKnob(c, last.x, last.y, ang, true);
      c.restore();

      c.lineCap = 'round'; c.lineJoin = 'round';
      pathThrough(c, ps);
      c.strokeStyle = '#6f6455'; c.lineWidth = thick + 1.3; c.stroke();
      c.strokeStyle = '#d6ccba'; c.lineWidth = thick; c.stroke();
      const sm = samples(ps, thick * 1.05);
      c.lineWidth = Math.max(.6, thick * .24);
      c.strokeStyle = 'rgba(96,82,64,.55)';
      c.beginPath();
      for (const q of sm) {
        if (q.y < -2) continue;
        const nx = -q.ty, ny = q.tx, h = thick * .5;
        c.moveTo(q.x - nx * h - q.tx * h * .7, q.y - ny * h - q.ty * h * .7);
        c.lineTo(q.x + nx * h + q.tx * h * .7, q.y + ny * h + q.ty * h * .7);
      }
      c.stroke();
      c.save();
      c.translate(-thick * .2, -thick * .05);
      pathThrough(c, ps);
      c.strokeStyle = 'rgba(255,252,244,.55)'; c.lineWidth = thick * .28; c.stroke();
      c.restore();
      drawKnob(c, last.x, last.y, ang, false);
      const kx = last.x + Math.cos(ang) * 20 * knobS, ky = last.y + Math.sin(ang) * 20 * knobS;
      hit.style.transform = `translate(${kx}px, ${ky}px)`;
    }

    let sleeping = false, still = 0, touchedAt = 0;
    function wake() { still = 0; touchedAt = performance.now(); if (!sleeping) return; sleeping = false; lastT = 0; acc = 0; requestAnimationFrame(loop); }
    function loop(now) {
      if (!lastT) lastT = now;
      const dt = Math.min((now - lastT) / 1000, 1 / 20); lastT = now;
      updateDrag();
      acc += dt;
      while (acc >= STEP) { step(STEP); acc -= STEP; }
      if (dropped && live && grab < 0 && now - touchedAt > 2500) {
        for (const q of pts) { q.px += (q.x - q.px) * .06; q.py += (q.y - q.py) * .06; }
      }
      draw();
      let motion = Math.abs(extV) + Math.abs(ext);
      for (const q of pts) motion = Math.max(motion, Math.abs(q.x - q.px) + Math.abs(q.y - q.py));
      if (dropped && live && grab < 0 && motion < .06) {
        if (++still > 30) { for (const q of pts) { q.px = q.x; q.py = q.y; } sleeping = true; return; }
      } else still = 0;
      requestAnimationFrame(loop);
    }

    layout();
    pts.forEach((p, i) => { p.y = p.py = -HIDDEN - i * seg * .98; p.x = p.px = ax + Math.sin(i * .5) * 1.5; });
    const drop = () => {
      dropped = true;
      for (const p of pts) p.px = p.x - .45;
      setTimeout(() => { live = true; }, 900);
    };
    if (document.body.classList.contains('ready')) drop();
    else addEventListener('intro:ready', () => setTimeout(drop, 650), { once: true });
    addEventListener('resize', () => { wake(); clearTimeout(layout._t); layout._t = setTimeout(() => { layout(); wake(); }, 100); });
    new MutationObserver(wake).observe(root, { attributes: true, attributeFilter: ['data-mode'] });
    requestAnimationFrame(loop);
  })();

  /* ---------- Interactive Ability Card Modal (with 1-shot GIF playback) ---------- */
  (() => {
    const layer = $('#holo'), open = $('#holoOpen'), fig = $('#fig'), hc = $('#hc');
    const hcWin = $('#hcWin'), hcImg = $('#hcImg'), hcCanvas = $('#hcCanvas');
    if (!layer || !open || !hc) return;
    let back = null, isOpen = false, held = false, tx = 0, ty = 0, cx = 0, cy = 0, loop = 0, t0 = 0;
    let gifTimer = 0, gifBlobUrl = null, cachedGif = null;
    const RX = 11, RY = 14, clamp = v => Math.max(-1, Math.min(1, v));

    function makeOneShotGif(buf) {
      const b = new Uint8Array(buf);
      if (b.length < 14 || b[0] !== 0x47 || b[1] !== 0x49 || b[2] !== 0x46) return null;
      // Strip NETSCAPE2.0 / ANIMEXTS1.0 loop extension so the browser natively plays 1 pass and stops on the final frame
      const sig = [0x21, 0xFF, 0x0B];
      let out = b;
      for (let i = 13; i <= b.length - 19; i++) {
        if (b[i] === sig[0] && b[i + 1] === sig[1] && b[i + 2] === sig[2] &&
          b[i + 14] === 0x03 && b[i + 15] === 0x01 && b[i + 18] === 0x00) {
          const tag = String.fromCharCode(...b.subarray(i + 3, i + 14));
          if (tag === 'NETSCAPE2.0' || tag === 'ANIMEXTS1.0') {
            const patched = new Uint8Array(b.length - 19);
            patched.set(b.subarray(0, i), 0);
            patched.set(b.subarray(i + 19), i);
            out = patched;
            break;
          }
        }
      }
      return new Blob([out], { type: 'image/gif' });
    }

    function resetAvatar() {
      clearTimeout(gifTimer);
      if (gifBlobUrl) { URL.revokeObjectURL(gifBlobUrl); gifBlobUrl = null; }
      if (hcCanvas) hcCanvas.hidden = true;
      if (hcImg) {
        hcImg.style.visibility = '';
        hcImg.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
      }
      hcWin?.classList.remove('play-once');
    }

    async function loadGifBlob() {
      if (cachedGif) return cachedGif;
      const resp = await fetch('assets/gif/safwan_cartoon.gif');
      if (!resp.ok) return null;
      const buf = await resp.arrayBuffer();
      const blob = makeOneShotGif(buf);
      if (blob) cachedGif = blob;
      return cachedGif;
    }

    async function playAvatarOnce() {
      resetAvatar();
      if (!hcImg) return;
      try {
        const blob = await loadGifBlob();
        if (blob && isOpen) {
          gifBlobUrl = URL.createObjectURL(blob);
          hcImg.src = gifBlobUrl;
          return;
        }
      } catch (e) { }
      hcImg.src = 'assets/img/safwan_cartoon.jpg';
      void hcWin?.offsetWidth;
      hcWin?.classList.add('play-once');
    }

    // Warm the GIF in the background after intro finishes so opening the card is instant
    addEventListener('intro:ready', () => {
      setTimeout(() => { loadGifBlob().catch(() => { }); }, 1200);
    }, { once: true });

    function step(now) {
      const sway = (held || reduced) ? 0 : 1;
      const t = (now - t0) / 1000;
      cx += ((tx + sway * Math.sin(t * .62) * .34) - cx) * .12;
      cy += ((ty + sway * Math.sin(t * .47 + 1.1) * .22) - cy) * .12;
      const S = hc.style;
      S.setProperty('--px', cx.toFixed(4));
      S.setProperty('--py', cy.toFixed(4));
      S.setProperty('--ry', (cx * RY).toFixed(2) + 'deg');
      S.setProperty('--rx', (-cy * RX).toFixed(2) + 'deg');
      S.setProperty('--lift', Math.min(1, Math.hypot(cx, cy) * 1.3).toFixed(3));
      loop = requestAnimationFrame(step);
    }
    const spin = on => { cancelAnimationFrame(loop); loop = 0; if (on) { t0 = performance.now(); loop = requestAnimationFrame(step); } };

    function show() {
      if (isOpen) return;
      isOpen = true; back = document.activeElement;
      layer.hidden = false; stopScroll();
      hc.classList.remove('flip', 'live');
      playAvatarOnce();
      requestAnimationFrame(() => layer.classList.add('on'));
      spin(true);
      setTimeout(() => hc.focus({ preventScroll: true }), 180);
    }
    function hide() {
      if (!isOpen) return;
      isOpen = false; spin(false); held = false; tx = ty = 0;
      resetAvatar();
      layer.classList.remove('on');
      setTimeout(() => { layer.hidden = true; }, 360);
      startScroll();
      back?.focus?.({ preventScroll: true });
    }

    layer.addEventListener('pointermove', e => {
      const r = hc.getBoundingClientRect(); if (!r.width) return;
      const u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height;
      if (u < -.4 || u > 1.4 || v < -.35 || v > 1.35) { held = false; tx = ty = 0; return; }
      held = true; hc.classList.add('live'); tx = clamp((u - .5) * 2); ty = clamp((v - .5) * 2);
    }, { passive: true });
    layer.addEventListener('pointerleave', () => { held = false; tx = ty = 0; });

    let from = null;
    hc.addEventListener('pointerdown', e => { from = [e.clientX, e.clientY]; });
    hc.addEventListener('pointerup', e => {
      if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 10) hc.classList.toggle('flip');
      from = null;
    });
    hc.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hc.classList.toggle('flip'); } });
    open.addEventListener('click', e => { e.stopPropagation(); show(); });
    fig?.addEventListener('click', e => { if (!e.target.closest('.fig__card')) show(); });
    $('#holoClose').addEventListener('click', hide);
    addEventListener('keydown', e => { if (isOpen && e.key === 'Escape') hide(); });
  })();

  /* ---------- Doors + In-Page Room Showcase ---------- */
  (function doors() {
    const sec = $('#works');
    if (!sec) return;
    const units = [...sec.querySelectorAll('.unit')];
    const ANG = 70;
    let busy = false, inWall = false, cur = 0;

    const doorsState = units.map(u => {
      const door = $('.door', u);
      const s = spring({ tension: 120, friction: 14 }, o => {
        door.style.transform = `rotateY(${Math.max(0, o) * ANG}deg)`;
        u.style.setProperty('--o', Math.max(0, o).toFixed(4));
      });
      return { u, door, s, way: $('.doorway', u) };
    });

    if ('IntersectionObserver' in window && !reduced) {
      sec.classList.add('pre');
      const io = new IntersectionObserver(es => {
        if (es.some(e => e.isIntersecting)) {
          sec.classList.add('in');
          requestAnimationFrame(() => sec.classList.remove('pre'));
          io.disconnect();
        }
      }, { threshold: .18 });
      io.observe(sec);
    }

    const badge = $('#doorCursor');
    let over = false;
    const place = e => { badge.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%)`; };
    const showBadge = on => { over = on; badge.classList.toggle('on', on); };
    if (canHover) {
      addEventListener('pointermove', e => { if (over) place(e); }, { passive: true });
      units.forEach(u => {
        const w = $('.doorway', u);
        w.addEventListener('pointerenter', e => { place(e); if (!busy) showBadge(true); });
        w.addEventListener('pointerleave', () => showBadge(false));
      });
    }

    const INFO = [
      [
        'Mobile App Development',
        'Android, iOS, React Native & Flutter',
        [
          'Android (Kotlin/Java) & iOS (Swift/Xcode)',
          'React Native & Flutter cross-platform',
          'NFC & hardware device integrations',
          'Real-time MQTT & WebSocket communication',
          'App Store & Google Play launches'
        ]
      ],
      [
        'Full-Stack Development',
        'MERN stack, Node.js, React.js & AI',
        [
          'Node.js, Express & MongoDB backend APIs',
          'React.js operational admin dashboards',
          'AI Automations & intelligent workflows',
          'Transaction monitoring & reconciliation',
          'High-performance scalable web systems'
        ]
      ],
      [
        'POS & Payment Systems',
        'Offline-first ticketing & ONDC',
        [
          'Xplor Ticket Machine POS application',
          'Govt. Kochi Metro Feeder Bus live ops',
          'ONDC network API digital commerce',
          'Local transaction queueing & sync',
          'Razorpay, Stripe & GST billing'
        ]
      ],
      [
        'Projects, Skills & AI',
        '20+ production projects delivered',
        [
          'Xplor App (Metro & South India buses)',
          'Duxbe (ERP GST billing software)',
          'Xplor Ticket Machine (POS System)',
          'MERN, Flutter, React Native & AI Automations',
          'Software engineering since 2021'
        ]
      ]
    ];

    const ROOMS = [
      {
        label: 'Door 01 · Mobile App Development',
        title: 'Mobile App Development',
        desc: 'Building performant cross-platform and native mobile applications with Flutter, Android, iOS, and React Native — complete with NFC, MQTT, and store launches.',
        cards: [
          {
            no: '01',
            tag: 'Production Mobility App',
            title: 'Xplor App',
            sub: 'AI-Powered Mobility · Kochi Metro & Bus Ticketing',
            desc: 'Cross-platform consumer mobility application enabling users to book Kochi Metro train tickets via ONDC and private bus tickets across South India with real-time updates.',
            tags: ['Flutter', 'Android & iOS', 'ONDC API', 'MQTT', 'React Native'],
            links: [
              { label: 'Apple App Store', url: 'https://apps.apple.com/in/app/xplor-ai-powered-mobility/id6740231659' },
              { label: 'Google Play Store', url: 'https://play.google.com/store/apps/details?id=com.xplor.xplor_user' }
            ]
          },
          {
            no: '02',
            tag: 'ERP & Billing App',
            title: 'Duxbe Business',
            sub: 'Hancod Digital · GST Billing & Payments',
            desc: 'ERP-integrated billing mobile application featuring full GST compliance, Razorpay payment gateway integration, and WebSocket real-time synchronization.',
            tags: ['Flutter', 'Android & iOS', 'Clean Architecture', 'Razorpay', 'WebSocket'],
            links: [
              { label: 'Apple App Store', url: 'https://apps.apple.com/us/app/duxbe-business/id6502827781' },
              { label: 'Google Play Store', url: 'https://play.google.com/store/apps/details?id=com.hancod.duxbe.business' }
            ]
          }
        ]
      },
      {
        label: 'Door 02 · Full-Stack Development',
        title: 'Full-Stack Development',
        desc: 'Designing and engineering complete web platforms with Node.js, Express, MongoDB, React.js (MERN), and AI Automations for enterprise operations.',
        cards: [
          {
            no: '01',
            tag: 'Enterprise Full-Stack Platform',
            title: 'Xplor Operations & Reconciliation Suite',
            sub: 'Xplor Rides Pvt Ltd · Node.js & React.js',
            desc: 'Full-stack operational dashboard and backend integration layer built for monitoring live public transport transactions, ticket machine health, ONDC settlement flows, and daily reconciliation.',
            tags: ['Node.js', 'React.js', 'MERN Stack', 'REST APIs', 'Analytics UI'],
            links: []
          },
          {
            no: '02',
            tag: 'AI Automations & Backend',
            title: 'AI Automations & Scalable APIs',
            sub: 'Node.js · MongoDB · AI Workflows',
            desc: 'Building automated AI workflows, LLM-powered tooling, backend API services, and responsive web applications focused on reliability and performance.',
            tags: ['AI Automations', 'Node.js', 'MongoDB', 'Express', 'Technical SEO'],
            links: []
          }
        ]
      },
      {
        label: 'Door 03 · POS & Payment Systems',
        title: 'POS & Payment Systems',
        desc: 'Specializing in offline-first secure payment handling, low-network resilience strategies, NFC/hardware integrations, and ONDC-based digital commerce workflows.',
        cards: [
          {
            no: '01',
            tag: 'Live Transit POS',
            title: 'Xplor Ticket Machine (POS System)',
            sub: 'Deployed on Govt. Kochi Metro Feeder Buses',
            desc: 'Dedicated POS application powering live public transport ticketing with NFC/device integrations, local transaction queueing, background sync, and ONDC network APIs.',
            tags: ['Offline-First', 'ONDC Network', 'NFC Integration', 'MQTT', 'POS Hardware'],
            links: []
          },
          {
            no: '02',
            tag: 'Payment Gateways & FinTech',
            title: 'Secure Payment & Billing Flows',
            sub: 'Razorpay · Stripe · GST Compliance',
            desc: 'Engineered reliable payment gateways and fintech transaction pipelines across freelance and enterprise software with strict resilience under low-network conditions.',
            tags: ['Razorpay', 'Stripe', 'Local Queueing', 'Background Sync', 'BLoC'],
            links: []
          }
        ]
      },
      {
        label: 'Door 04 · Projects, Skills & AI',
        title: '20+ Projects & Full-Stack Stack',
        desc: 'Software engineering since 2021 across Mobile App Development, Full-Stack MERN/Node.js systems, POS hardware, and AI Automations.',
        cards: [
          {
            no: '20+',
            tag: 'Key Production Releases',
            title: 'Xplor App, Duxbe & POS Suite',
            sub: 'Mobile, Full-Stack & Public Transport',
            desc: 'Delivered 20+ production projects spanning Flutter, Android, iOS, and React Native apps, dedicated POS ticketing hardware, and full-stack enterprise dashboards.',
            tags: ['Xplor App', 'Duxbe', 'Xplor Ticket Machine', 'Fintech Apps'],
            links: [
              { label: 'Xplor (iOS)', url: 'https://apps.apple.com/in/app/xplor-ai-powered-mobility/id6740231659' },
              { label: 'Duxbe (iOS)', url: 'https://apps.apple.com/us/app/duxbe-business/id6502827781' }
            ]
          },
          {
            no: '02',
            tag: 'Full Engineering Stack',
            title: 'Mobile, Full-Stack & AI Automations',
            sub: 'Android · iOS · React Native · Flutter · MERN · AI',
            desc: 'Proficient in Android (Kotlin/Java), iOS (Swift/Xcode), React Native, Flutter (Dart), Node.js, MERN Stack, React.js, AI Automations, Clean Architecture, MVC, Firebase, ONDC APIs, MQTT, and C.',
            tags: ['Android (Kotlin/Java)', 'iOS (Swift/Xcode)', 'React Native', 'Flutter & Dart', 'MERN / Node.js', 'AI Automations'],
            links: []
          }
        ]
      }
    ];

    const dinfo = $('#dinfo'), wallEl = $('.doors__wall', sec), MOB = matchMedia('(max-width: 639.98px)');
    const setInfo = i => {
      dinfo.querySelector('.dinfo__h').textContent = INFO[i][0];
      dinfo.querySelector('.dinfo__t').textContent = INFO[i][1];
      dinfo.querySelector('.dinfo__p').innerHTML = INFO[i][2].map(s => `<li>${s}</li>`).join('');
    };

    if (canHover) {
      let active = -1, token = 0, px = -1, py = -1;
      const show = i => {
        const my = ++token;
        units.forEach((u, k) => u.classList.toggle('on', k === i));
        sec.classList.add('focus');
        const wr = wallEl.getBoundingClientRect(), r = units[i].getBoundingClientRect();
        const toRight = i < 2 && units[i + 2];
        const a = toRight ? units[i + 1].getBoundingClientRect() : (units[i - 2] || units[i - 1]).getBoundingClientRect();
        const b = toRight ? units[i + 2].getBoundingClientRect() : units[i - 1].getBoundingClientRect();
        const left = Math.min(a.left, b.left), right = Math.max(a.right, b.right);
        const place = () => {
          if (my !== token || active !== i) return;
          setInfo(i);
          const w = Math.min(right - left, 22 * 16);
          dinfo.style.width = w + 'px';
          dinfo.style.left = (left - wr.left + (right - left - w) / 2) + 'px';
          dinfo.style.top = (r.top - wr.top + r.height * .5 - dinfo.offsetHeight / 2) + 'px';
          dinfo.classList.add('on');
        };
        if (dinfo.classList.contains('on')) { dinfo.classList.remove('on'); setTimeout(place, 130); } else place();
      };
      const hide = () => { token++; sec.classList.remove('focus'); units.forEach(u => u.classList.remove('on')); dinfo.classList.remove('on'); };
      const set = i => { if (busy) i = -1; if (i === active) return; active = i; if (i < 0) hide(); else show(i); };
      const under = el => { const w = el?.closest ? el.closest('.doorway') : null; return w ? units.findIndex(u => u.contains(w)) : -1; };
      addEventListener('pointermove', e => { px = e.clientX; py = e.clientY; set(under(e.target)); }, { passive: true });
      addEventListener('scroll', () => { if (px >= 0) set(under(document.elementFromPoint(px, py))); }, { passive: true });
      document.documentElement.addEventListener('pointerleave', () => set(-1));
      addEventListener('blur', () => set(-1));
      window.__doorHover = set;
    } else if (!MOB.matches) {
      dinfo.style.display = 'none';
    }

    // Mobile carousel
    const mRow = $('.doors__row', sec), mDots = $('.doors__dots', sec), mPin = $('.doors__pin', sec);
    let mIdx = 0, mShown = -1, mCur = 0, mRaf = 0, mLast = 0, mSettle = 0, swipeLock = 0;
    const mSpan = () => Math.max(1, sec.offsetHeight - innerHeight);
    const mobY = i => sec.getBoundingClientRect().top + pageYOffset + (Math.min(3, Math.max(0, i)) / 3) * mSpan();
    const mDwell = f => { const i = Math.floor(f), t = f - i, u = Math.min(1, Math.max(0, (t - .2) / .6)); return i + u * u * (3 - 2 * u); };
    const mProgress = () => Math.min(1, Math.max(0, -sec.getBoundingClientRect().top / mSpan()));
    const mTarget = () => mDwell(mProgress() * 3);
    function mShow(i) {
      if (i === mShown) return;
      mShown = i; setInfo(i);
      mDots?.querySelectorAll('i').forEach((d, k) => d.classList.toggle('on', k === Math.min(3, i)));
    }
    function mFrame(now) {
      mRaf = 0;
      if (!MOB.matches) { mRow.style.transform = ''; return; }
      const dt = Math.min(64, now - (mLast || now)); mLast = now;
      const t = mTarget();
      mCur = reduced ? t : mCur + (t - mCur) * Math.min(1, dt / 1000 * 10);
      if (Math.abs(t - mCur) < .001) mCur = t;
      const step = units[1].offsetLeft - units[0].offsetLeft;
      mRow.style.transform = `translate3d(${(-mCur * step).toFixed(2)}px,0,0)`;
      mIdx = Math.round(t); mShow(mIdx);
      if (mCur !== t) mRaf = requestAnimationFrame(mFrame);
    }
    function mApply() { if (!mRaf) mRaf = requestAnimationFrame(mFrame); }
    function mSize() {
      if (!MOB.matches) { mPin.style.removeProperty('--uw'); sec.classList.remove('compact'); return; }
      const fit = () => {
        const pr = mPin.getBoundingClientRect(), rr = mRow.getBoundingClientRect();
        const avail = pr.bottom - rr.top - parseFloat(getComputedStyle(mRow).paddingTop) - 2;
        return Math.min(innerWidth * .6, avail / 2.25);
      };
      sec.classList.remove('compact');
      let w = fit();
      if (w < 150) { sec.classList.add('compact'); w = fit(); }
      mPin.style.setProperty('--uw', Math.max(110, w).toFixed(1) + 'px');
      mApply();
    }
    mSize(); addEventListener('resize', mSize);
    function mFromScroll() {
      if (!MOB.matches || busy) return;
      mApply();
      clearTimeout(mSettle);
      mSettle = setTimeout(() => {
        if (window.__touching || busy || performance.now() < swipeLock) return;
        const r = sec.getBoundingClientRect(); if (r.top > 0 || r.bottom < innerHeight) return;
        const want = mobY(Math.round(mProgress() * 3));
        if (Math.abs(pageYOffset - want) > 2) window.__snapTo(want);
      }, 220);
    }
    addEventListener('scroll', mFromScroll, { passive: true });
    let tx0 = 0, ty0 = 0, i0 = 0;
    sec.addEventListener('touchstart', e => { tx0 = e.touches[0].clientX; ty0 = e.touches[0].clientY; i0 = Math.round(mProgress() * 3); }, { passive: true });
    sec.addEventListener('touchend', e => {
      if (!MOB.matches || busy) return;
      const dx = e.changedTouches[0].clientX - tx0, dy = e.changedTouches[0].clientY - ty0;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
      swipeLock = performance.now() + 700;
      window.__snapTo(mobY(Math.min(3, Math.max(0, i0 + (dx < 0 ? 1 : -1)))));
    }, { passive: true });
    if (MOB.matches) { mShow(0); dinfo.classList.add('on'); mCur = mTarget(); mApply(); }

    // Room view rendering
    const wallv = $('#wallv');
    function renderRoom(i) {
      const data = ROOMS[i] || ROOMS[0];
      $('#roomLbl').textContent = data.label;
      $('#roomTitle').textContent = data.title;
      $('#roomDesc').textContent = data.desc;
      $('#roomCards').innerHTML = data.cards.map(c => `
        <article class="rcard">
          <div>
            <div class="rcard__meta"><span class="no">${c.no}</span><i></i><span>${c.tag}</span></div>
            <h3>${c.title}</h3>
            <p class="sub">${c.sub}</p>
            <p class="desc">${c.desc}</p>
          </div>
          <div>
            <ul class="rcard__tags">${c.tags.map(t => `<li>${t}</li>`).join('')}</ul>
            ${c.links.length ? `<div class="rcard__actions" style="margin-top:1.25rem">${c.links.map(l => `<a class="roomv__chip" href="${l.url}" target="_blank" rel="noopener noreferrer">${l.label} ↗</a>`).join('')}</div>` : ''}
          </div>
        </article>
      `).join('');
    }

    let walkRaf = 0;
    function enter(i) {
      if (busy || inWall) return;
      busy = true; cur = i;
      showBadge(false);
      window.__doorHover?.(-1);
      sec.classList.remove('focus');
      units.forEach(u => u.classList.remove('on'));
      dinfo.classList.remove('on');
      const d = doorsState[i];
      doorsState.forEach((o, k) => { if (k !== i) o.s.set(0); });
      d.u.classList.add('press');
      setTimeout(() => d.u.classList.remove('press'), 380);
      setTimeout(() => d.s.set(1), reduced ? 0 : 160);
      setTimeout(() => through(i), reduced ? 0 : 620);
    }

    function through(i) {
      renderRoom(i);
      const u = units[i];
      const r = $('.opening', u).getBoundingClientRect();
      const dr = $('.door', u).getBoundingClientRect();
      const gapL = Math.min(Math.max(dr.right, r.left), r.right - 6);
      const gw = Math.max(r.right - gapL, 10), gh = r.height;
      const cx = (gapL + r.right) / 2, cy = r.top + gh * .5;
      stopScroll();
      $('#cord')?.classList.add('away');
      $('.hdr')?.classList.add('away');
      const sr = sec.getBoundingClientRect();
      sec.style.transformOrigin = `${cx - sr.left}px ${cy - sr.top}px`;
      sec.classList.add('through', 'lift');
      const tx = innerWidth / 2 - cx, ty = innerHeight / 2 - cy;
      const sEnd = Math.max(innerWidth / gw, innerHeight / gh) * 1.15;
      const ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
      const zoomOf = e => Math.exp(Math.log(sEnd) * e);
      const t0 = performance.now(), D = reduced ? 1 : 900;
      let handed = false;
      const step = now => {
        const p = Math.min(1, (now - t0) / D), e = ease(p), sc = zoomOf(e);
        const f = Math.min(1, e * 1.6);
        sec.style.transform = `translate(${tx * f}px, ${ty * f}px) scale(${sc})`;
        if (!handed && p >= .85) {
          handed = true;
          inWall = true;
          wallv.classList.add('on', 'live');
          wallv.scrollTop = 0;
          setTimeout(() => $('#roomBack')?.focus({ preventScroll: true }), 120);
        }
        if (p < 1) walkRaf = requestAnimationFrame(step);
      };
      walkRaf = requestAnimationFrame(step);
    }

    function leaveWall() {
      if (!inWall) return;
      inWall = false;
      wallv.classList.remove('live');
      setTimeout(() => {
        wallv.classList.remove('on');
        cancelAnimationFrame(walkRaf);
        const from = sec.style.transform;
        const m = /translate\(([-\d.]+)px, ([-\d.]+)px\) scale\(([\d.]+)\)/.exec(from) || [0, 0, 0, 1];
        const X = +m[1], Y = +m[2], S = +m[3], t0 = performance.now(), D = reduced ? 1 : 800;
        const ease = x => 1 - Math.pow(1 - x, 3);
        const step = now => {
          const p = Math.min(1, (now - t0) / D), e = ease(p);
          const sc = Math.exp(Math.log(S) * (1 - e));
          sec.style.transform = `translate(${X * (1 - e)}px, ${Y * (1 - e)}px) scale(${sc})`;
          if (p < 1) requestAnimationFrame(step);
          else {
            sec.style.transform = '';
            sec.classList.remove('through', 'lift');
            sec.style.transformOrigin = '';
            doorsState[cur].s.set(0);
            $('#cord')?.classList.remove('away');
            $('.hdr')?.classList.remove('away');
            busy = false;
            startScroll();
            doorsState[cur].way.focus({ preventScroll: true });
          }
        };
        requestAnimationFrame(step);
      }, reduced ? 0 : 220);
    }

    doorsState.forEach((d, i) => d.way.addEventListener('click', () => enter(i)));
    $('#roomBack')?.addEventListener('click', leaveWall);
    $('#roomHire')?.addEventListener('click', () => { leaveWall(); setTimeout(openModal, 450); });
    addEventListener('keydown', e => { if (e.key === 'Escape' && inWall) leaveWall(); });

    window.openDoor = i => {
      if (busy || inWall) return;
      const top = MOB.matches ? mobY(Math.min(i, 3)) : sec.getBoundingClientRect().top + pageYOffset;
      if (Math.abs(pageYOffset - top) > 10) window.scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' });
      const t0 = performance.now();
      const settle = () => {
        if (Math.abs(pageYOffset - top) > 28 && performance.now() - t0 < 1200) return requestAnimationFrame(settle);
        enter(i);
      };
      requestAnimationFrame(settle);
    };
  })();

  /* ---------- 20+ Projects Counter Animation ---------- */
  (() => {
    const el = $('#projCount');
    if (!el) return;
    let done = false;
    const run = () => {
      if (done) return; done = true;
      if (reduced) { el.textContent = '20'; return; }
      const t0 = performance.now(), D = 900;
      const step = now => {
        const p = Math.min(1, (now - t0) / D);
        const eased = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.round(eased * 20);
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { run(); io.disconnect(); } }, { threshold: .3 });
      io.observe(el);
    } else run();
  })();

  /* ---------- My Story Timeline + Clock Tunnel Canvas ---------- */
  (() => {
    const sec = $('.story');
    if (!sec) return;
    const line = $('.story__line', sec), list = $('.story__list', sec);
    const chs = [...list.querySelectorAll('.ch')], N = chs.length;
    const cols = [...sec.querySelectorAll('.dg__c')], when = $('.story__when', sec), count = $('.story__count', sec);
    const rail = $('.story__rail', sec), cv = $('.story__bg', sec), ctx = cv.getContext('2d');
    let shownYear = '', shown = -1;

    const setYear = y => {
      if (y === shownYear) return;
      shownYear = y;
      String(y).split('').forEach((d, k) => cols[k] && cols[k].style.setProperty('--d', d));
    };
    const show = i => {
      if (i === shown) return;
      shown = i;
      chs.forEach((c, k) => c.classList.toggle('on', k === i));
      setYear(chs[i].dataset.y);
      when.textContent = chs[i].dataset.when;
      count.textContent = String(i + 1).padStart(2, '0');
      sec.classList.toggle('is-now', i === 0);
      sec.dataset.ch = i;
    };

    let W = 0, H = 0, dpr = 1, rgb = '26,24,24';
    const size = () => { dpr = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; };
    const readRgb = () => { rgb = (getComputedStyle(root).getPropertyValue('--fg-rgb') || '26,24,24').trim(); };
    const RINGS = 14, GAP = 340, FOCAL = 520, R = 620, TICKS = 60;
    const dust = Array.from({ length: 60 }, () => ({ a: Math.random() * Math.PI * 2, r: 120 + Math.random() * 760, z: Math.random() * RINGS * GAP, s: .6 + Math.random() * 1.4 }));
    function tunnel(p) {
      if (!W || !H) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const cx = W * .5, cy = H * .55, k = Math.min(W, H) / 900;
      const camZ = p * (N - 1) * GAP * 1.6, spin = -p * Math.PI * 1.5, len = RINGS * GAP;
      ctx.lineCap = 'round';
      for (let i = 0; i < RINGS; i++) {
        const z = ((i * GAP - camZ) % len + len) % len + 60;
        const s = FOCAL / z * k, fog = Math.min(1, Math.max(0, (z - 260) / 1100)) * Math.max(0, 1 - z / len);
        if (fog <= .01) continue;
        const rr = R * s, rot = spin + i * .21;
        ctx.strokeStyle = `rgba(${rgb},${(fog * .12).toFixed(3)})`;
        ctx.lineWidth = Math.max(.5, 1.2 * s);
        ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();
        const T = W < 768 ? 36 : TICKS, every = T / 12;
        for (const hour of [false, true]) {
          const l = (hour ? 46 : 18) * s;
          ctx.beginPath();
          for (let j = 0; j < T; j++) {
            if ((j % every === 0) !== hour) continue;
            const a = rot + j / T * Math.PI * 2, c = Math.cos(a), d = Math.sin(a);
            ctx.moveTo(cx + c * (rr - l), cy + d * (rr - l));
            ctx.lineTo(cx + c * rr, cy + d * rr);
          }
          ctx.strokeStyle = `rgba(${rgb},${(fog * (hour ? .3 : .14)).toFixed(3)})`;
          ctx.lineWidth = Math.max(.5, (hour ? 3 : 1.4) * s);
          ctx.stroke();
        }
      }
      for (const q of dust) {
        const z = ((q.z - camZ * 1.1) % len + len) % len + 40, s = FOCAL / z * k, fog = Math.min(1, Math.max(0, (z - 300) / 900)) * Math.max(0, 1 - z / len);
        const a = q.a + spin * .3;
        ctx.fillStyle = `rgba(${rgb},${(fog * .35).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(cx + Math.cos(a) * q.r * s, cy + Math.sin(a) * q.r * s, Math.max(.4, q.s * s * 2.2), 0, Math.PI * 2); ctx.fill();
      }
    }

    let firstY = 0, lastY = 0, endY = 0;
    const measure = () => {
      const mark = c => list.offsetTop + c.offsetTop + c.firstElementChild.offsetTop + 8;
      firstY = mark(chs[0]);
      lastY = mark(chs[N - 1]);
      const last = chs[N - 1];
      endY = list.offsetTop + last.offsetTop + last.offsetHeight - parseFloat(getComputedStyle(last).paddingBottom);
      for (const el of [rail, sec.querySelector('.story__dtrack'), sec.querySelector('.story__ttrack')]) {
        el.style.setProperty('--r0', firstY + 'px');
        el.style.setProperty('--rh', Math.max(0, endY - firstY) + 'px');
      }
      if (innerWidth >= 768) size();
    };

    let raf = 0;
    function update() {
      raf = 0;
      const lr = line.getBoundingClientRect(), mid = innerHeight * .5;
      const y = Math.min(lastY, Math.max(firstY, mid - lr.top));
      const p = (y - firstY) / Math.max(1, lastY - firstY);
      sec.style.setProperty('--p', p.toFixed(4));
      sec.style.setProperty('--warm', p.toFixed(3));
      sec.classList.toggle('at-start', p < .002);
      let i = 0;
      for (let k = 0; k < N; k++) if (lr.top + list.offsetTop + chs[k].offsetTop < mid + 40) i = k;
      show(i);
      if (innerWidth >= 768 && !reduced) tunnel(p);
    }
    const q = () => { if (!raf) raf = requestAnimationFrame(update); };
    addEventListener('scroll', q, { passive: true });
    addEventListener('resize', () => { measure(); q(); });
    new MutationObserver(() => { readRgb(); q(); }).observe(root, { attributes: true, attributeFilter: ['data-mode'] });
    readRgb(); measure(); show(0); update();
    document.fonts?.ready.then(() => { measure(); q(); });
    addEventListener('load', () => { measure(); q(); });
  })();

  /* ---------- Footer Word Fit, --above sampling & Back-to-Top Ring ---------- */
  (() => {
    const fit = () => document.querySelectorAll('.sf').forEach(f => {
      const w = f.querySelector('.sf__word'); if (!w) return;
      const span = [...w.children].find(s => getComputedStyle(s).display !== 'none'); if (!span) return;
      w.style.setProperty('--wf', '100px');
      const k = (f.clientWidth * .95) / span.getBoundingClientRect().width;
      f.style.setProperty('--wf', (100 * k).toFixed(2) + 'px');
      w.style.removeProperty('--wf');
    });
    fit(); addEventListener('resize', fit); document.fonts?.ready.then(fit);

    const sfw = $('.sfw');
    const above = () => {
      if (!sfw) return;
      const bg = getComputedStyle(document.body).backgroundColor;
      const m = (bg.match(/[\d.]+/g) || [255, 255, 255]).map(Number);
      sfw.classList.toggle('sfw--dark', (.2126 * m[0] + .7152 * m[1] + .0722 * m[2]) / 255 < .25);
    };
    above();
    new MutationObserver(above).observe(root, { attributes: true, attributeFilter: ['data-mode'] });

    const tt = $('.totop');
    if (tt) {
      tt.style.setProperty('--len', (2 * Math.PI * 24).toFixed(2));
      const lum = el => {
        for (let e = el; e && e !== root; e = e.parentElement) {
          const m = getComputedStyle(e).backgroundColor.match(/[\d.]+/g);
          if (!m || (m.length > 3 && +m[3] < .5)) continue;
          return (.2126 * m[0] + .7152 * m[1] + .0722 * m[2]) / 255;
        }
        return root.dataset.mode === 'dark' ? 0 : 1;
      };
      let raf = 0;
      const upd = () => {
        raf = 0;
        const max = root.scrollHeight - innerHeight, y = scrollY;
        const bot = $('.sf__bot');
        tt.classList.toggle('show', y > innerHeight * .8 && !(bot && bot.getBoundingClientRect().top < innerHeight - 8));
        tt.style.setProperty('--p', max > 0 ? Math.min(1, y / max).toFixed(4) : 0);
        const r = tt.getBoundingClientRect();
        tt.style.pointerEvents = 'none';
        const under = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        tt.style.pointerEvents = '';
        if (under) tt.dataset.on = lum(under) < .45 ? 'dark' : 'light';
      };
      const q = () => { if (!raf) raf = requestAnimationFrame(upd); };
      addEventListener('scroll', q, { passive: true });
      addEventListener('resize', q);
      new MutationObserver(q).observe(root, { attributes: true, attributeFilter: ['data-mode'] });
      upd();
    }
  })();

  /* ---------- PageLoader ---------- */
  (() => {
    const loader = $('#loader');
    if (!loader) { document.body.classList.add('ready'); dispatchEvent(new Event('intro:ready')); return; }
    stopScroll();
    let introDone = false;
    const bailOut = () => {
      if (introDone) return;
      introDone = true;
      try { loader.remove(); } catch (e) { }
      document.body.classList.add('ready');
      startScroll();
      dispatchEvent(new Event('intro:ready'));
    };
    setTimeout(bailOut, 4000);

    try {
      const num = $('#ldCount'), pills = [...loader.querySelectorAll('.ld__pill')];
      const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      let ready = .6;
      document.fonts?.ready.then(() => { ready = Math.max(ready, .9); });
      const loaded = () => { ready = 1; };
      if (document.readyState === 'complete') loaded();
      else addEventListener('load', loaded, { once: true });
      setTimeout(loaded, 1400);

      const paint = p => {
        loader.style.setProperty('--p', p.toFixed(3));
        pills.forEach((el, k) => el.classList.toggle('on', p >= k / 6 + .02 || p >= 1));
      };
      const FILL = 950;
      let t0 = null, shown = 0;
      function loadTick(now) {
        if (t0 === null) t0 = now;
        const want = Math.min(ease(Math.min(1, (now - t0) / FILL)), ready);
        shown += (want - shown) * .22;
        if (want - shown < .004) shown = want;
        paint(shown);
        num.textContent = String(Math.round(shown * 100)).padStart(3, '0');
        if (shown < 1) requestAnimationFrame(loadTick);
        else setTimeout(finish, 320);
      }
      function finish() {
        loader.classList.add('out');
        setTimeout(() => document.body.classList.add('ready'), 220);
        setTimeout(bailOut, 1050);
      }
      if (reduced) { num.textContent = '100'; paint(1); setTimeout(finish, 250); }
      else requestAnimationFrame(loadTick);
    } catch (e) { bailOut(); }
  })();
})();
