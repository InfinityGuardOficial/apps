/* Cloud layer: Google login (Supabase), access check (bought via Paddle) and per-user cloud sync.
   Each customer's data lives in its own row, protected by Row Level Security: nobody can read another person's data. */
const Cloud = (() => {
  const C = window.CLOUD_CONFIG || {};
  const enabled = !!C.enabled;
  let sb = null, user = null, appId = '', pushT = null, lastPush = '';
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = src => new Promise((ok, no) => { if (document.querySelector(`script[src="${src}"]`)) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });

  /* ---------- backend (real = Supabase; mock = local test double) ---------- */
  const real = {
    async init() { await load('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2'); sb = window.supabase.createClient(C.supabaseUrl, C.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } }); },
    async user() { const { data } = await sb.auth.getSession(); return data.session ? data.session.user : null; },
    signIn() { return sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.href.split('#')[0].split('?')[0] } }); },
    signOut() { return sb.auth.signOut(); },
    async access(id) { const { data, error } = await sb.from('entitlements').select('app_id,status,expires_at').in('app_id', [id, 'all']); if (error) throw error; const now = new Date().toISOString(); return (data || []).some(e => e.status === 'active' && (!e.expires_at || e.expires_at > now)); },
    async get(id) { const { data, error } = await sb.from('app_data').select('data,updated_at').eq('app_id', id).maybeSingle(); if (error) throw error; return data; },
    async put(id, d) { const { error } = await sb.from('app_data').upsert({ user_id: user.id, app_id: id, data: d, updated_at: new Date().toISOString() }); if (error) throw error; },
    async erase(id) { await sb.from('app_data').delete().eq('app_id', id); }
  };
  const mock = {
    async init() { },
    async user() { return JSON.parse(localStorage.getItem('mock:user') || 'null'); },
    signIn() { const email = prompt('MOCK login — type a test email', 'tester@example.com'); if (email) { localStorage.setItem('mock:user', JSON.stringify({ id: 'u-' + email, email })); location.reload(); } },
    async signOut() { localStorage.removeItem('mock:user'); },
    async access(id) { const a = JSON.parse(localStorage.getItem('mock:ent:' + user.id) || '[]'); return a.includes(id) || a.includes('all'); },
    async get(id) { return JSON.parse(localStorage.getItem('mock:data:' + user.id + ':' + id) || 'null'); },
    async put(id, d) { localStorage.setItem('mock:data:' + user.id + ':' + id, JSON.stringify({ data: d, updated_at: new Date().toISOString() })); },
    async erase(id) { localStorage.removeItem('mock:data:' + user.id + ':' + id); },
    buy(id) { const a = JSON.parse(localStorage.getItem('mock:ent:' + user.id) || '[]'); a.push(id); localStorage.setItem('mock:ent:' + user.id, JSON.stringify(a)); }
  };
  const B = C.mock ? mock : real;

  /* ---------- screens ---------- */
  function screen(cfg, inner) {
    document.documentElement.style.setProperty('--accent', cfg.accent || '#3b6cf6');
    document.title = cfg.name;
    document.body.innerHTML = `<div class="wrap"><header class="top"><div class="logo">${cfg.icon}</div><div><h1>${E(cfg.name)}</h1><p>${E(cfg.tagline)}</p></div></header>${inner}
    <footer class="foot"><p><a href="${C.siteUrl || '../'}terms.html">Terms</a> · <a href="${C.siteUrl || '../'}privacy.html">Privacy</a> · <a href="${C.siteUrl || '../'}refund.html">Refunds</a>${C.supportEmail ? ' · ' + E(C.supportEmail) : ''}</p><p class="brandline"><a href="${C.siteUrl || '../'}">${E(C.brand || 'OneFix')}</a> · one app, one real problem fixed</p></footer></div>`;
  }
  const G_ICON = '<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
  const feats = cfg => (cfg.help || []).slice(0, 4).map(h => `<li><span>${h}</span></li>`).join('');
  const trust = '<div class="trust"><span>🔒 Private to your account</span><span>☁️ Syncs across devices</span><span>📱 Installable</span></div>';
  function loginScreen(cfg) {
    screen(cfg, `<div class="card gate"><h2 style="text-align:center">What ${E(cfg.name)} does for you</h2><ul class="feat">${feats(cfg)}</ul>
      <button class="gbtn" onclick="Cloud.signIn()">${G_ICON} Continue with Google</button>
      <p class="small muted" style="text-align:center;margin:10px 0 0">Free to sign in. You only pay if you decide to unlock the app.</p>${trust}
      ${C.mock ? '<p class="pill warn" style="margin-top:10px">Test mode (mock)</p>' : ''}</div>`);
  }
  function paywall(cfg) {
    const pa = C.prices || {}, one = pa[cfg.id], all = pa.all;
    screen(cfg, `<div class="card gate" style="text-align:center"><h2>Unlock ${E(cfg.name)}</h2><p class="muted">${E(cfg.tagline)}</p><ul class="feat">${feats(cfg)}</ul>
      <div style="display:grid;gap:10px;margin-top:14px">
       ${one || C.mock ? `<button class="btn" style="padding:14px" onclick="Cloud.buy('${cfg.id}')">Get ${E(cfg.name)} · ${E((C.priceText || {}).app || '')}</button>` : ''}
       ${all || C.mock ? `<button class="btn ghost" style="padding:14px" onclick="Cloud.buy('all')">All Access: every app · ${E((C.priceText || {}).all || '')}</button>` : ''}
       ${!one && !all && !C.mock ? `<p class="pill warn" style="justify-self:center">Opening soon — your account is ready. Purchases open in the next days.</p>` : ''}
      </div>
      <p class="small muted" style="margin-top:14px">Signed in as <b>${E(user.email)}</b>. Secure checkout by Paddle · cancel anytime · 14-day refund.</p>
      <div class="row" style="justify-content:center"><button class="btn ghost sm" onclick="location.reload()">I already paid — check again</button><button class="btn ghost sm" onclick="Cloud.signOut()">Use another account</button></div></div>`);
  }
  function waiting(cfg) { screen(cfg, `<div class="card" style="max-width:440px;margin:24px auto;text-align:center"><h2>Payment received 🎉</h2><p class="muted">Activating your access… this takes a few seconds.</p><div class="bar"><i style="width:60%"></i></div></div>`); }

  /* ---------- purchase ---------- */
  let current = null, startApp = null;
  async function buy(id) {
    if (C.mock) { mock.buy(id); return location.reload(); }
    const price = (C.prices || {})[id]; if (!price) return alert('This plan is not available yet.');
    await load('https://cdn.paddle.com/paddle/v2/paddle.js');
    if (!buy.ready) {
      if (C.paddleEnvironment === 'sandbox') window.Paddle.Environment.set('sandbox');
      window.Paddle.Initialize({ token: C.paddleClientToken, eventCallback: ev => { if (ev.name === 'checkout.completed') { window.Paddle.Checkout.close(); pollAccess(); } } });
      buy.ready = true;
    }
    window.Paddle.Checkout.open({ items: [{ priceId: price, quantity: 1 }], customer: { email: user.email }, customData: { user_id: user.id, app_id: id } });
  }
  async function pollAccess() {
    waiting(current);
    for (let i = 0; i < 30; i++) { await new Promise(r => setTimeout(r, 2000)); try { if (await B.access(current.id)) { cacheAccess(true); return location.reload(); } } catch { } }
    paywall(current); alert('Payment received, but activation is taking longer than usual. Tap "check again" in a minute, or contact support.');
  }

  /* ---------- offline grace: remember access for 7 days ---------- */
  const accKey = () => 'acc:' + current.id + ':' + user.id;
  function cacheAccess(ok) { if (ok) localStorage.setItem(accKey(), String(Date.now())); else localStorage.removeItem(accKey()); }
  const cachedAccess = () => Date.now() - Number(localStorage.getItem(accKey()) || 0) < 7 * 864e5;

  /* ---------- gate: runs before the app mounts ---------- */
  async function gate(cfg, start) {
    current = cfg; startApp = start;
    screen(cfg, '<div class="card empty">Loading…</div>');
    try { await B.init(); user = await B.user(); } catch (e) { user = null; }
    if (!user) {
      const off = !navigator.onLine && JSON.parse(localStorage.getItem('lastUser') || 'null');
      if (off) { user = off; if (cachedAccess()) return start(storageKey(cfg)); }
      return loginScreen(cfg);
    }
    localStorage.setItem('lastUser', JSON.stringify({ id: user.id, email: user.email }));
    let ok = false;
    try { ok = await B.access(cfg.id); cacheAccess(ok); } catch { ok = cachedAccess(); }
    if (!ok) return paywall(cfg);
    const key = storageKey(cfg);
    try { // cloud wins if newer than this device's copy
      const row = await B.get(cfg.id), localAt = localStorage.getItem(key + ':at') || '';
      if (row && row.data && row.updated_at > localAt) { localStorage.setItem(key, JSON.stringify(row.data)); localStorage.setItem(key + ':at', row.updated_at); }
      else if (!row && localStorage.getItem(key)) push(cfg.id, JSON.parse(localStorage.getItem(key)), key);
    } catch { }
    start(key);
  }
  const storageKey = cfg => 'app:' + cfg.id + ':' + user.id;

  /* ---------- sync on every save (debounced) ---------- */
  function push(id, data, key) {
    clearTimeout(pushT);
    pushT = setTimeout(async () => {
      const s = JSON.stringify(data); if (s === lastPush) return;
      try { await B.put(id, data); lastPush = s; localStorage.setItem(key + ':at', new Date().toISOString()); setStatus('Synced'); }
      catch { setStatus('Offline — will sync later'); }
    }, 1200);
  }
  function setStatus(t) { const el = document.querySelector('#syncStatus'); if (el) el.textContent = t; }
  window.addEventListener('online', () => { if (user && typeof Kit !== 'undefined' && Kit.state) push(current.id, Kit.state, storageKey(current)); });

  async function signIn() { await B.signIn(); }
  async function signOut() { await B.signOut(); localStorage.removeItem('lastUser'); location.reload(); }
  async function erase() { try { await B.erase(current.id); } catch { } }
  const account = () => user ? `<p>Signed in as <b>${E(user.email)}</b> · <span id="syncStatus">Synced</span> · <a href="#" onclick="Cloud.signOut();return false">Sign out</a></p>` : '';

  return { enabled, gate, push, buy, signIn, signOut, erase, account, get user() { return user; } };
})();
