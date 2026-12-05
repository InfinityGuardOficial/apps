/* Shared kit for all apps: storage on this device, layout, helpers. */
const Kit = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  const pad = n => String(n).padStart(2, '0');
  const ymd = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => ymd();
  const addDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
  const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
  const fmtDate = s => s ? new Date(s + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
  const money = (n, c = '$') => (n < 0 ? '-' : '') + c + Math.abs(Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const num = id => { const v = parseFloat(String(($('#' + id) || {}).value || '').replace(',', '.')); return isNaN(v) ? 0 : v; };
  const val = id => String((($('#' + id) || {}).value) || '').trim();
  let cfg, state, tab, key;

  const cloudOn = () => typeof Cloud !== 'undefined' && Cloud.enabled;
  function save() { localStorage.setItem(key, JSON.stringify(state)); if (cloudOn() && Cloud.user) Cloud.push(cfg.id, state, key); }
  function toast(msg) { let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); } t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 1800); }

  function render() {
    const main = $('#main');
    main.innerHTML = cfg.view(tab, state);
    document.querySelectorAll('nav.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
    if (cfg.after) cfg.after(tab, state);
  }
  function go(t) { tab = t; render(); window.scrollTo(0, 0); }
  function update(fn, msg) { fn(state); save(); render(); if (msg) toast(msg); }

  function backup() {
    const blob = new Blob([JSON.stringify({ app: cfg.id, at: new Date().toISOString(), data: state }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = cfg.id + '-backup-' + today() + '.json'; a.click();
  }
  function restore() {
    const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
    i.onchange = async () => { try { const j = JSON.parse(await i.files[0].text()); if (j.app !== cfg.id) throw 0; state = Object.assign(structuredClone(cfg.defaults), j.data); save(); render(); toast('Backup restored'); } catch { toast('This file is not a backup of this app'); } };
    i.click();
  }
  function reset() { if (confirm(cloudOn() ? 'Erase all data of this app, on this device and in your account? This cannot be undone.' : 'Erase all data of this app on this device? This cannot be undone.')) { state = structuredClone(cfg.defaults); save(); render(); toast('All data erased'); } }

  /* Install (PWA) + offline */
  let deferred = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; const b = $('#installBtn'); if (b) b.hidden = false; });
  window.addEventListener('appinstalled', () => { const b = $('#installBtn'); if (b) b.hidden = true; toast('Installed! Open it from your home screen.'); });
  async function install() {
    if (deferred) { deferred.prompt(); await deferred.userChoice; deferred = null; $('#installBtn').hidden = true; return; }
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    alert(ios ? 'On iPhone/iPad: tap the Share button in Safari, then "Add to Home Screen".' : 'Open the browser menu (⋮) and choose "Install app" or "Add to Home screen".');
  }
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

  /* File helpers */
  function download(name, text, type = 'text/plain') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); }
  function csv(rows) { return rows.map(r => r.map(v => { v = String(v ?? ''); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')).join('\n'); }

  function mount(c) {
    if (cloudOn()) return Cloud.gate(c, k => start(c, k));
    start(c, 'app:' + c.id);
  }
  function start(c, k) {
    cfg = c; key = k;
    try { state = Object.assign(structuredClone(c.defaults), JSON.parse(localStorage.getItem(key)) || {}); } catch { state = structuredClone(c.defaults); }
    if (c.migrate) c.migrate(state);
    tab = c.tabs[0][0];
    if (c.help) {
      c.tabs = [...c.tabs, ['help', 'How to use']];
      const seenKey = 'seen:' + c.id;
      if (!localStorage.getItem(seenKey)) { tab = 'help'; localStorage.setItem(seenKey, '1'); }
    }
    document.documentElement.style.setProperty('--accent', c.accent || '#3b6cf6');
    document.title = c.name;
    const cv = c.view; c.view = (t, s) => t === 'help' ? helpView(c) : cv(t, s);
    document.body.innerHTML = `<div class="wrap">
      <header class="top"><div class="logo">${c.icon}</div><div style="flex:1"><h1>${esc(c.name)}</h1><p>${esc(c.tagline)}</p></div><button class="btn sm" id="installBtn" onclick="Kit.install()" ${standalone() ? 'hidden' : ''}>Install</button></header>
      ${c.tabs.length > 1 ? `<nav class="tabs">${c.tabs.map(([t, l]) => `<button data-t="${t}" onclick="Kit.go('${t}')">${esc(l)}</button>`).join('')}</nav>` : ''}
      <main id="main"></main>
      <footer class="foot">${c.note ? `<p>${c.note}</p>` : ''}${cloudOn() ? Cloud.account() + '<p>Your data is private to your account and synced across your devices.</p><p><a href="../terms.html">Terms</a> · <a href="../privacy.html">Privacy</a> · <a href="../refund.html">Refunds</a></p>' : '<p>Your data stays only on this device. Nothing is sent to any server.</p>'}
        <div class="row"><button class="btn ghost sm" onclick="Kit.backup()">Download backup</button><button class="btn ghost sm" onclick="Kit.restore()">Restore backup</button><button class="btn ghost sm" onclick="Kit.reset()">Erase data</button></div><p class="brandline"><a href="${(window.CLOUD_CONFIG && CLOUD_CONFIG.siteUrl) || '../'}">${esc((window.CLOUD_CONFIG && CLOUD_CONFIG.brand) || 'OneFix')}</a> · one app, one real problem fixed</p></footer></div>`;
    render();
  }

  function helpView(c) {
    return `<div class="card"><h2>Welcome to ${esc(c.name)} 👋</h2><p class="muted" style="margin-top:-4px">${esc(c.tagline)}</p><ol style="padding-left:20px;display:grid;gap:10px;margin:0">${c.help.map(h => `<li>${h}</li>`).join('')}</ol><br><button class="btn" onclick="Kit.go('${c.tabs[0][0]}')">Start using ${esc(c.name)} →</button></div>
    <div class="card"><h2>Install it like an app</h2><p class="small">Tap <b>Install</b> at the top (Chrome, Edge, Android). On iPhone: Safari → Share → <b>Add to Home Screen</b>. After installing, it opens full screen and works offline.</p></div>
    <div class="card"><h2>Your data</h2><p class="small">${cloudOn() ? 'Your data is saved in your private account and syncs to every device where you sign in with the same Google account. Nobody else can read it. You can still download a backup anytime.' : 'Everything is saved only on this device, in this browser. Use <b>Download backup</b> regularly, and <b>Restore backup</b> to move your data to a new phone or computer.'}</p></div>`;
  }

  /* Simple bar chart (SVG). values: numbers, labels: strings */
  function bars(values, labels, opts = {}) {
    const w = 600, h = opts.h || 180, n = values.length || 1, max = Math.max(...values, opts.min || 0, 1), bw = w / n;
    const fmt = opts.fmt || (v => Math.round(v));
    return `<svg class="chart" viewBox="0 0 ${w} ${h + 34}" role="img">${values.map((v, i) => { const bh = (v / max) * h; return `<rect x="${i * bw + bw * .15}" y="${h - bh}" width="${bw * .7}" height="${bh}" rx="5" fill="var(--accent)"/><text x="${i * bw + bw / 2}" y="${h + 14}" text-anchor="middle" font-size="12" fill="var(--muted)">${esc(labels[i] || '')}</text>${v ? `<text x="${i * bw + bw / 2}" y="${Math.max(h - bh - 4, 12)}" text-anchor="middle" font-size="11" fill="var(--ink)">${esc(fmt(v))}</text>` : ''}`; }).join('')}</svg>`;
  }
  /* Line chart (SVG) for one series */
  function line(values, labels, opts = {}) {
    const w = 600, h = opts.h || 180, n = values.length; if (!n) return '';
    const max = Math.max(...values, 1), min = Math.min(...values, 0), sx = i => n === 1 ? w / 2 : 20 + i * (w - 40) / (n - 1), sy = v => h - ((v - min) / (max - min || 1)) * (h - 10);
    const step = Math.ceil(n / 8);
    return `<svg class="chart" viewBox="0 0 ${w} ${h + 30}"><polyline fill="none" stroke="var(--accent)" stroke-width="3" points="${values.map((v, i) => sx(i) + ',' + sy(v)).join(' ')}"/>${values.map((v, i) => `<circle cx="${sx(i)}" cy="${sy(v)}" r="3.5" fill="var(--accent)"/>${i % step === 0 || i === n - 1 ? `<text x="${sx(i)}" y="${h + 18}" text-anchor="middle" font-size="12" fill="var(--muted)">${esc(labels[i] || '')}</text>` : ''}`).join('')}</svg>`;
  }
  const progress = (p) => `<div class="bar"><i style="width:${Math.max(0, Math.min(100, p))}%"></i></div>`;

  return { mount, go, update, save, render, toast, backup, restore, reset, install, download, csv, bars, line, progress, esc, uid, today, ymd, addDays, daysBetween, fmtDate, money, num, val, get state() { return state; } };
})();
