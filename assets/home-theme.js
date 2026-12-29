/* Home page: day/night toggle.
   - Theme persists via the shared `vihaan-theme` localStorage key,
     exactly like the chess pages. Home default (no stored choice)
     is dark — its original look. */
(() => {
  const root = document.documentElement;

  /* ---------- Day / night toggle ---------- */
  const themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) {
    if (root.dataset.theme !== 'dark' && root.dataset.theme !== 'light') root.dataset.theme = 'dark';
    const syncThemeBtn = () => {
      const dark = root.dataset.theme === 'dark';
      themeBtn.innerHTML = '';
      const ic = document.createElement('span');
      ic.className = 'tt-ic'; ic.setAttribute('aria-hidden', 'true');
      ic.textContent = dark ? '☀️' : '🌙';
      const tx = document.createElement('span');
      tx.className = 'tt-tx'; tx.textContent = dark ? 'Light' : 'Dark';
      themeBtn.append(ic, tx);
    };
    syncThemeBtn();
    themeBtn.addEventListener('click', () => {
      root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('vihaan-theme', root.dataset.theme); } catch {}
      syncThemeBtn();
      document.dispatchEvent(new Event('themechange'));
    });
  }
})();
