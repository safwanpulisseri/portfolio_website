/**
 * Lightweight, non-blocking same-origin telemetry (/api/visit).
 * - Runs after intro/idle so FCP, LCP, and TTI are untouched.
 * - Uses navigator.sendBeacon / keepalive POST to same-origin /api/visit
 *   so ad-blockers (e.g. Brave Shields) do not break third-party IP lookups.
 * - Wrapped defensively so network/storage restrictions never affect the site.
 * - Never collects sensitive form values or keystrokes.
 */
(() => {
  'use strict';

  try {
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;

    const ENDPOINT = '/api/visit';
    const startPerf = performance.now();
    const LOAD_TS = Date.now();

    function randId(len) {
      try {
        if (window.crypto && crypto.getRandomValues) {
          const buf = new Uint8Array(len);
          crypto.getRandomValues(buf);
          return Array.from(buf, (b) => (b % 36).toString(36)).join('');
        }
      } catch (_) {}
      return Math.random().toString(36).slice(2, 2 + len);
    }

    function safeStorage(store, key, fallback) {
      try {
        return store.getItem(key);
      } catch (_) {
        return fallback;
      }
    }

    function safeSetStorage(store, key, val) {
      try {
        store.setItem(key, val);
      } catch (_) {}
    }

    // Returning visitor & session identifiers without CPU-heavy fingerprinting
    let sessionId = safeStorage(sessionStorage, 'sp_sid', '');
    const isNewSession = !sessionId;
    if (!sessionId) {
      sessionId = randId(10);
      safeSetStorage(sessionStorage, 'sp_sid', sessionId);
    }

    let visitorId = safeStorage(localStorage, 'sp_vid', '');
    if (!visitorId) {
      visitorId = randId(12);
      safeSetStorage(localStorage, 'sp_vid', visitorId);
    }

    let visitCount = parseInt(safeStorage(localStorage, 'sp_vc', '0'), 10) || 0;
    if (isNewSession || visitCount === 0) {
      visitCount += 1;
      safeSetStorage(localStorage, 'sp_vc', String(visitCount));
    }

    function getOsAndDevice() {
      const ua = navigator.userAgent || '';
      const plat = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
      const isTablet = /iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua));
      const isMobile = !isTablet && /Mobi|Android|iPhone|iPod/i.test(ua);
      const device = isTablet ? 'Tablet' : isMobile ? 'Mobile' : 'Desktop';

      let os = plat || 'Unknown';
      if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
      else if (/Android/i.test(ua)) os = 'Android';
      else if (/Mac/i.test(plat || ua)) os = 'macOS';
      else if (/Win/i.test(plat || ua)) os = 'Windows';
      else if (/Linux/i.test(plat || ua)) os = 'Linux';

      return `${device} / ${os}`;
    }

    function getReferrerWithUtm() {
      const ref = document.referrer || 'Direct';
      try {
        const sp = new URLSearchParams(location.search);
        const utm = ['utm_source', 'utm_medium', 'utm_campaign']
          .map((k) => (sp.get(k) ? `${k.replace('utm_', '')}=${sp.get(k)}` : ''))
          .filter(Boolean)
          .join('&');
        return utm ? `${ref} (${utm})` : ref;
      } catch (_) {
        return ref;
      }
    }

    function getBaseContext() {
      const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      const net = conn
        ? [conn.effectiveType, conn.downlink ? `${conn.downlink}Mbps` : '', conn.saveData ? 'saveData' : '']
            .filter(Boolean)
            .join(' ')
        : '';
      const cores = navigator.hardwareConcurrency ? `${navigator.hardwareConcurrency}c` : '';
      const ram = navigator.deviceMemory ? `${navigator.deviceMemory}GB` : '';
      const tz = (() => {
        try {
          return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
        } catch (_) {
          return '';
        }
      })();
      const langs = (navigator.languages && navigator.languages.slice(0, 2).join(',')) || navigator.language || '';

      return {
        visitorId,
        visitCount,
        sessionId,
        url: location.href,
        referrer: getReferrerWithUtm(),
        deviceOs: getOsAndDevice(),
        hardware: [cores, ram].filter(Boolean).join(' / ') || 'Unknown',
        screen: `${screen.width}x${screen.height} (vp ${innerWidth}x${innerHeight}, ${screen.colorDepth || 24}b)`,
        locale: [tz, langs].filter(Boolean).join(' | '),
        connection: net || 'Unknown',
        userAgent: navigator.userAgent || ''
      };
    }

    function sendBeaconSafe(payload) {
      try {
        const body = JSON.stringify(payload);
        if (navigator.sendBeacon) {
          // Using text/plain prevents any CORS preflight overhead while server parses JSON safely.
          const ok = navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'text/plain;charset=UTF-8' }));
          if (ok) return;
        }
        fetch(ENDPOINT, {
          method: 'POST',
          keepalive: true,
          headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
          body
        }).catch(() => {});
      } catch (_) {}
    }

    // 1) Passive pageview metadata once initial UI is ready & browser is idle
    let pageviewSent = false;
    function sendPageview() {
      if (pageviewSent) return;
      pageviewSent = true;
      const base = getBaseContext();
      base.event = 'pageview';
      base.engagement = `load:${Math.round(performance.now())}ms | vis:${document.visibilityState}`;
      sendBeaconSafe(base);
    }

    function schedulePageview() {
      if (pageviewSent) return;
      if ('requestIdleCallback' in window) {
        requestIdleCallback(sendPageview, { timeout: 2000 });
      } else {
        setTimeout(sendPageview, 250);
      }
    }

    if (document.body && document.body.classList.contains('ready')) {
      schedulePageview();
    } else {
      window.addEventListener('intro:ready', schedulePageview, { once: true });
      setTimeout(schedulePageview, 3000);
    }

    // 2) Passive behavioral & safe interaction tracking (no form values read)
    let firstInteractionMs = null;
    let maxScrollPct = 0;
    let scrollRaf = 0;
    let activeMs = 0;
    let visibleSince = document.visibilityState === 'visible' ? performance.now() : null;
    let formInteracted = false;
    const clicks = [];
    let engagementSent = false;

    function markFirstInteraction() {
      if (firstInteractionMs !== null) return;
      firstInteractionMs = Math.round(performance.now() - startPerf);
      window.removeEventListener('pointerdown', markFirstInteraction, true);
      window.removeEventListener('keydown', markFirstInteraction, true);
      window.removeEventListener('scroll', markFirstInteraction, true);
    }

    window.addEventListener('pointerdown', markFirstInteraction, { passive: true, capture: true });
    window.addEventListener('keydown', markFirstInteraction, { passive: true, capture: true });
    window.addEventListener('scroll', markFirstInteraction, { passive: true, capture: true });

    function updateScrollDepth() {
      scrollRaf = 0;
      const doc = document.documentElement;
      const maxScrollable = Math.max(1, doc.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.max(0, Math.round((window.scrollY / maxScrollable) * 100)));
      if (pct > maxScrollPct) maxScrollPct = pct;
    }

    window.addEventListener(
      'scroll',
      () => {
        if (!scrollRaf) scrollRaf = requestAnimationFrame(updateScrollDepth);
      },
      { passive: true }
    );

    document.addEventListener(
      'click',
      (e) => {
        if (clicks.length >= 10) return;
        const target = e.target && e.target.closest ? e.target.closest('a, button, [role="button"]') : null;
        if (!target) return;
        const sec = target.closest('section[id]');
        const tag =
          target.getAttribute('data-track') ||
          target.getAttribute('aria-label') ||
          (target.getAttribute('href') && target.getAttribute('href').startsWith('#')
            ? target.getAttribute('href')
            : '') ||
          (target.id ? `#${target.id}` : '') ||
          (sec ? `#${sec.id}:${(target.textContent || '').trim().slice(0, 14)}` : (target.textContent || '').trim().slice(0, 18));
        const cleanTag = String(tag || '').replace(/\s+/g, ' ').trim();
        if (cleanTag && clicks[clicks.length - 1] !== cleanTag) {
          clicks.push(cleanTag);
        }
      },
      { passive: true, capture: true }
    );

    document.addEventListener(
      'focusin',
      (e) => {
        if (formInteracted) return;
        const el = e.target;
        if (el && el.closest && el.closest('#contact-form')) {
          formInteracted = true;
        }
      },
      { passive: true, capture: true }
    );

    function flushEngagement() {
      if (engagementSent) return;
      if (visibleSince !== null) {
        activeMs += performance.now() - visibleSince;
        visibleSince = null;
      }
      const activeSec = Math.round(activeMs / 1000);
      // Skip empty exit beacon if page closed immediately before any activity or second elapsed
      if (activeSec < 1 && maxScrollPct === 0 && clicks.length === 0 && !formInteracted) return;

      engagementSent = true;
      if (!pageviewSent) sendPageview();

      const base = getBaseContext();
      base.event = 'engagement';
      base.engagement = `active:${activeSec}s | scroll:${maxScrollPct}% | first:${
        firstInteractionMs !== null ? `${firstInteractionMs}ms` : 'none'
      } | open:${Math.round((Date.now() - LOAD_TS) / 1000)}s`;
      base.clicks = clicks;
      base.formInteracted = formInteracted;
      sendBeaconSafe(base);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        flushEngagement();
      } else {
        visibleSince = performance.now();
      }
    });

    window.addEventListener('pagehide', flushEngagement, { capture: true });
  } catch (_) {}
})();
