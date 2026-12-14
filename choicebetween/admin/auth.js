// Sign in with your own GitHub token. No ID, password or secret is stored in this code.
// Publishing is checked by GitHub, so unhiding the screen with Inspect gives no access.
(async () => {
  'use strict';
  const REPO = 'ChoiceBetween/ChoiceBetween';
  const $ = (id) => document.getElementById(id);
  const unlock = () => document.body.classList.remove('locked');
  const forget = () => { for (const s of ['sessionStorage', 'localStorage']) { try { window[s].removeItem('cb_token'); window[s].removeItem('cb_auth'); } catch {} } };
  const canWrite = async (token) => {
    const r = await fetch('https://api.github.com/repos/' + REPO, { headers: { Authorization: 'Bearer ' + token } });
    return r.ok && !!(await r.json()).permissions?.push;
  };
  $('logoutBtn').addEventListener('click', () => { forget(); location.reload(); });
  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const token = $('loginToken').value.trim(), msg = $('loginMsg');
    msg.textContent = 'Checking...';
    try {
      if (!(await canWrite(token))) { msg.textContent = 'This token cannot write to the repository.'; return; }
      sessionStorage.setItem('cb_token', token);
      location.reload();
    } catch { msg.textContent = 'Could not reach GitHub. Please try again.'; }
  });
  let token = null;
  try { token = sessionStorage.getItem('cb_token'); } catch {}
  if (token) { try { if (await canWrite(token)) unlock(); else forget(); } catch {} }
})();
