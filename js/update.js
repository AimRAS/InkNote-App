// Updates: new versions are published as "InkNote Setup.exe" on GitHub Releases (the repository is "updateRepo" in
// package.json). InkNote looks a little after it starts and then every few hours; when there is a newer version a
// small card offers it. Update downloads the setup file, InkNote closes, setup installs the new version and opens
// InkNote again. Notebooks are never touched. View > Updates turns the automatic look off or checks right away.
(() => {
  const A = window.App, N = window.inkNative, $ = s => document.querySelector(s);
  const grp = $('#updGroup');
  if (!N || !N.updateCheck) { if (grp) grp.remove(); return; }   // only the desktop app can update itself
  const st = () => { const s = A.tree.settings; s.updates = s.updates || { mode: 'auto' }; return s.updates; };
  let card = null, busy = false, found = null, timer = 0;

  const esc = t => String(t || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const mb = n => (n / 1048576).toFixed(n > 1048576 * 10 ? 0 : 1) + ' MB';
  // release notes are plain text with a little markdown: keep the lines, turn "- " into bullets, drop the rest
  const notesHtml = t => esc(t).split(/\r?\n/).map(l => l.trim()).filter(Boolean).slice(0, 14)
    .map(l => /^[-*]\s+/.test(l) ? '<li>' + l.replace(/^[-*]\s+/, '').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>') + '</li>' : '<p>' + l.replace(/^#+\s*/, '').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>') + '</p>').join('').replace(/(<li>.*?<\/li>)+/g, m => '<ul>' + m + '</ul>');

  function close() { if (!card) return; const c = card; card = null; c.classList.add('out'); setTimeout(() => c.remove(), 220); }
  function show(r) {
    close();
    const c = card = document.createElement('div'); c.className = 'updcard';
    c.innerHTML = '<div class="uhead"><div class="ulogo"><svg viewBox="0 0 24 24"><path d="M7 18V10a4 4 0 0 1 8 0v4.5a2.5 2.5 0 0 0 5 0"/><circle cx="20" cy="14.5" r="1.4"/></svg></div>'
      + '<div class="utxt"><b>InkNote ' + esc(r.version) + ' is here</b><span>You have ' + esc(r.current) + (r.size ? ' · ' + mb(r.size) : '') + '</span></div>'
      + '<button class="ux" title="Later">×</button></div>'
      + (r.notes ? '<div class="unotes" hidden>' + notesHtml(r.notes) + '</div>' : '')
      + '<div class="ubar" hidden><i></i></div><div class="ustate" hidden></div>'
      + '<div class="ubtns">' + (r.notes ? '<button class="ulink" data-k="notes">What\'s new</button>' : '<span></span>') + '<span class="usp"></span>'
      + '<button class="tbtn" data-k="skip" title="Don\'t offer this version again">Skip</button><button class="tbtn upri" data-k="go">Update</button></div>';
    document.body.append(c);
    c.querySelector('.ux').onclick = close;
    c.onclick = e => {
      const k = e.target.dataset && e.target.dataset.k; if (!k) return;
      if (k === 'notes') { const n = c.querySelector('.unotes'); n.hidden = !n.hidden; e.target.textContent = n.hidden ? 'What\'s new' : 'Hide'; }
      if (k === 'skip') { st().skip = r.version; A.dirty(); close(); A.toast('InkNote ' + r.version + ' skipped. View > Updates checks again any time.'); }
      if (k === 'go') install();
    };
  }
  async function install() {
    if (busy || !card) return; busy = true;
    const c = card; c.classList.add('working');
    const bar = c.querySelector('.ubar'), fill = bar.firstChild, state = c.querySelector('.ustate');
    bar.hidden = false; state.hidden = false; state.textContent = 'Saving your work…';
    c.querySelector('.ubtns').hidden = true; c.querySelector('.ux').hidden = true;
    try { if (A.flush) await A.flush(); } catch (e) { }
    state.textContent = 'Downloading…';
    const r = await N.updateInstall();
    if (r && r.ok) { fill.style.width = '100%'; state.textContent = 'Installing. InkNote will open again in a moment.'; return; }
    busy = false; c.classList.remove('working'); bar.hidden = true; c.querySelector('.ubtns').hidden = false; c.querySelector('.ux').hidden = false;
    state.textContent = 'The update could not be downloaded' + (r && r.error ? ': ' + r.error : '') + '. Try again in a little while.';
  }
  N.onUpdateProgress && N.onUpdateProgress(p => {
    if (!card) return; const f = card.querySelector('.ubar i'), s = card.querySelector('.ustate');
    const pct = p.total ? Math.min(100, Math.round(p.got * 100 / p.total)) : 0; f.style.width = pct + '%';
    s.textContent = 'Downloading… ' + (p.total ? pct + '%  ·  ' + mb(p.got) + ' of ' + mb(p.total) : mb(p.got));
  });

  // asked: always says what it found; automatic: speaks only when there is something new
  A.checkUpdates = async asked => {
    if (busy) return;
    const lbl = $('#updVer'), btn = $('#updNow');
    if (asked && btn) { btn.disabled = true; btn.textContent = 'Checking…'; }
    let r; try { r = await N.updateCheck(); } catch (e) { r = { error: String(e) }; }
    if (btn) { btn.disabled = false; btn.textContent = 'Check now'; }
    st().last = Date.now(); A.dirty();
    if (lbl && r && r.current) lbl.textContent = 'Version ' + r.current;
    if (!r || r.error) { if (asked) A.toast(r && r.error === 'noRepo' ? 'Updates are not set up in this copy of InkNote yet.' : 'Could not check for updates. Are you online?'); return; }
    found = r.available ? r : null;
    if (!r.available) { if (asked) A.toast('InkNote ' + r.current + ' is the newest version.'); return; }
    if (!asked && st().skip === r.version) return;
    show(r);
  };
  function plan() {
    clearTimeout(timer); if (st().mode === 'off') return;
    const since = Date.now() - (st().last || 0), every = 6 * 3600e3;
    timer = setTimeout(() => { A.checkUpdates(false); plan(); }, Math.max(8000, every - since));
  }

  const ready = A.onReady; A.onReady = () => {
    ready && ready();
    const sel = $('#setUpdates'), now = $('#updNow');
    if (sel) { sel.value = st().mode; sel.onchange = () => { st().mode = sel.value; A.dirty(); plan(); }; }
    if (now) now.onclick = () => A.checkUpdates(true);
    N.appVersion && N.appVersion().then(v => { const l = $('#updVer'); if (l && v) l.textContent = 'Version ' + v; });
    plan();
  };
})();
