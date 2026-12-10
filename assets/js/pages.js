(() => {
  'use strict';

  const root = document.documentElement;
  const themeBtn = document.getElementById('pgThemeToggle');
  const themeMeta = document.querySelector('meta[name="theme-color"]');

  function applyTheme(dark) {
    if (dark) {
      root.dataset.mode = 'dark';
      if (themeMeta) themeMeta.setAttribute('content', '#1A1818');
    } else {
      delete root.dataset.mode;
      if (themeMeta) themeMeta.setAttribute('content', '#EEEAE6');
    }
    if (themeBtn) {
      themeBtn.setAttribute('aria-pressed', String(dark));
      themeBtn.textContent = dark ? 'Light mode' : 'Dark mode';
    }
  }

  applyTheme(root.dataset.mode === 'dark');

  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const next = root.dataset.mode !== 'dark';
      applyTheme(next);
      try {
        localStorage.setItem('safwan-mode', next ? 'dark' : 'light');
      } catch (_) {}
    });
  }

  const menuBtn = document.getElementById('pgMenuBtn');
  const drawer = document.getElementById('pgDrawer');
  if (menuBtn && drawer) {
    menuBtn.addEventListener('click', () => {
      const open = drawer.hidden;
      drawer.hidden = !open;
      menuBtn.setAttribute('aria-expanded', String(open));
    });
  }
})();
