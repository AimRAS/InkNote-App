// Sync between PCs through a folder that OneDrive, Google Drive or Dropbox keeps in step (free, no account in InkNote).
// The folder "InkNote Sync" holds: tree.json (the page list and which pages were deleted), pages/<id>.json (one file
// per page, so only changed pages travel) and files/<id> (PDFs and Word files, sent once). InkNote looks for changes
// when it starts, every 20 seconds, when its window comes to the front, and a few seconds after you change something.
// If the same page was changed on two PCs before they caught up, nothing is lost: the other PC's version is kept as a
// copy next to it ("… (from PC-NAME)").
(() => {
  const A = window.App, N = window.inkNative;
  if (!N || !N.syncRoot) return;   // only the desktop app can reach folders
  const $ = s => document.querySelector(s);
  const put0 = Store.put, del0 = Store.del;   // the real ones; the wrapped ones below also note what changed
  let st = null, applying = 0, busy = false, again = false, err = null, timer = 0, soon = 0, host = 'this PC';
  const dirty = new Set(), pending = new Set(), edited = new Set();   // dirty: saved; edited: really changed by you (opening a page also saves it)

  // ---------- small helpers ----------
  const hash = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36) + '.' + s.length.toString(36); };
  const save = () => put0('kv', 'sync', Object.assign({}, st, { dirty: [...dirty], pending: [...pending], edited: [...edited] })).catch(() => { });
  const readJSON = async rel => { const t = await N.syncRead(rel, true); if (!t) return null; try { return JSON.parse(t); } catch (e) { return undefined; } };   // undefined: half-arrived, try later
  const write = async (rel, data) => { const r = await N.syncWrite(rel, data); if (r && r.error) throw new Error(r.error); };
  const struct = list => (list || []).map(n => ({ id: n.id, title: n.title || '', children: struct(n.children) }));
  const allIds = (list, out = new Set()) => { for (const n of list || []) { out.add(n.id); allIds(n.children, out); } return out; };
  const body = pg => { const c = JSON.parse(JSON.stringify(pg)); delete c.cam; delete c.id; for (const k of Object.keys(c)) if (k[0] === '_') delete c[k]; return c; };
  const filesOf = pg => { const d = pg && pg.doc; if (!d) return []; return [...new Set((d.sheets || []).map(s => s.file).concat(d.word && d.word.file).filter(Boolean))]; };
  const emptyPage = pg => !pg || (!(pg.strokes || []).length && !(pg.objs || []).length && !(pg.shapes || []).length && !pg.doc);

  // ---------- notice local changes ----------
  Store.put = (s, k, v) => {
    if (st && st.dir && !applying && s === 'pages') { dirty.add(k); if (!A.page || A.page.id !== k) edited.add(k); later(4000); }   // a page changed in the background (import, links) is a real change
    return put0(s, k, v);
  };
  const dirty0 = A.dirty; A.dirty = (...a) => { if (st && st.dir && !applying && A.page) edited.add(A.page.id); return dirty0.apply(A, a); };   // the open page: changed when you change it
  Store.del = (s, k) => {
    if (st && st.dir && !applying && s === 'pages') { st.gone = st.gone || {}; st.gone[k] = Date.now(); dirty.delete(k); edited.delete(k); later(2000); }
    return del0(s, k);
  };
  function later(ms) { if (!st || !st.dir) return; clearTimeout(soon); soon = setTimeout(run, ms); save(); }

  // ---------- one round: the page list, then pages that came in, then pages to send ----------
  async function run() {
    if (!st || !st.dir) return;
    if (busy) { again = true; return; }
    busy = true; err = null; show();
    try {
      if (A.flush) await A.flush();
      await treeRound();
      await pullRound();
      await pushRound();
      st.last = Date.now(); st.first = false;
    } catch (e) { err = String(e && e.message || e); console.warn('sync', e); }
    finally { busy = false; save(); show(); if (again) { again = false; later(1500); } }
  }

  async function treeRound() {
    let rt = await readJSON('tree.json'); if (rt === undefined) return;   // being written by the cloud app: next time
    const now = Date.now(), gone = Object.assign({}, rt && rt.gone), mine = st.gone || {};
    for (const id in mine) if (!gone[id] || gone[id] < mine[id]) gone[id] = mine[id];
    for (const id in gone) if (now - gone[id] > 120 * 864e5) delete gone[id];   // forgotten after four months
    st.gone = gone;
    // pages deleted on another PC go here too
    let curGone = false;
    for (const id in gone) { const f = A.find(id); if (!f) continue; if (A.tree.cur === id) curGone = true; f.list.splice(f.list.indexOf(f.node), 1); applying++; try { await del0('pages', id); } finally { applying--; } dirty.delete(id); }
    const local = struct(A.tree.pages), lh = hash(JSON.stringify(local));
    const localChanged = lh !== st.treeHash, remoteChanged = !!rt && rt.h !== st.treeHash;
    let result = local;
    if (rt && remoteChanged) {
      const base = localChanged && (st.treeAt || 0) > (rt.at || 0) ? local : rt.pages, other = base === local ? rt.pages : local, inBase = allIds(base);
      result = JSON.parse(JSON.stringify(base));
      const findIn = (list, id) => { for (const n of list) { if (n.id === id) return n; const c = findIn(n.children, id); if (c) return c; } return null; };
      const addMissing = (list, parent) => { for (const n of list) { if (!inBase.has(n.id) && !gone[n.id]) { const into = parent && findIn(result, parent) ? findIn(result, parent).children : result; into.push(JSON.parse(JSON.stringify(n))); inBase.add(n.id); allIds(n.children, inBase); } else addMissing(n.children, n.id); } };
      addMissing(other, null);
      const strip = list => list.filter(n => !gone[n.id]).map(n => Object.assign(n, { children: strip(n.children) })); result = strip(result);
      // put the merged list in place, keeping which pages are folded open on this PC
      const had = new Map(); A.walk(n => had.set(n.id, n));   // keep what this PC knows about each page (folded open, and so on)
      const make = list => list.map(n => { const o = had.get(n.id) || { open: false }; const x = Object.assign({}, o, { id: n.id, title: n.title, children: make(n.children) }); return x; });
      const before = allIds(A.tree.pages); A.tree.pages = make(result);
      for (const id of allIds(A.tree.pages)) if (!before.has(id)) pending.add(id);   // new from another PC: its page is on the way
      if (!A.tree.pages.length) A.addPage(null, '');
      curGone = curGone || !A.find(A.tree.cur);
      applying++; try { await A.saveTree(); } finally { applying--; }
      A.renderNav && A.renderNav();
    } else if (curGone) { A.renderNav && A.renderNav(); }
    if (curGone) await A.select(A.tree.pages[0].id);
    const rh = hash(JSON.stringify(struct(A.tree.pages)));
    const goneChanged = JSON.stringify(gone) !== JSON.stringify((rt && rt.gone) || {});
    if (!rt || rh !== rt.h || goneChanged) { await write('tree.json', JSON.stringify({ v: 1, pages: struct(A.tree.pages), gone, at: now, by: st.name, h: rh })); st.treeAt = now; }
    st.treeHash = rh;
    for (const id in gone) N.syncDel('pages/' + id + '.json');
  }

  async function pullRound() {
    const list = await N.syncList('pages'); if (!list || list.error) throw new Error(list ? list.error : 'The sync folder cannot be read');
    st.seen = st.seen || {}; st.known = st.known || {};
    for (const f of list) {
      const id = f.n.replace(/\.json$/i, ''); if (id === f.n || (st.gone || {})[id] || st.seen[id] === f.t) continue;
      const rp = await readJSON('pages/' + f.n); if (rp === undefined) continue; if (!rp) continue;
      st.seen[id] = f.t;
      if (rp._h === st.known[id]) { pending.delete(id); continue; }
      const node = A.find(id); if (!node) continue;   // not in the page list (yet): the list decides
      const lp = A.page && A.page.id === id ? A.page : await Store.get('pages', id);
      const mineChanged = edited.has(id) && lp && !emptyPage(lp) && hash(JSON.stringify(body(lp))) !== st.known[id] && !pending.has(id);
      await pullFiles(rp);
      if (mineChanged) {   // changed here and there: keep both
        const c = body(rp); const n = A.addPage(node.parent, (node.node.title || 'Untitled page') + ' (from ' + (rp._byName || 'another PC') + ')', c, node.node);
        dirty.add(n.id); edited.add(n.id); A.renderNav && A.renderNav(); A.saveTree();
        A.toast('"' + (node.node.title || 'Untitled page') + '" was changed on two PCs. The other version is next to it.');
      } else await apply(id, rp);
      st.known[id] = rp._h; pending.delete(id);
    }
  }
  async function apply(id, rp) {
    const c = body(rp);
    applying++;
    try {
      const old = A.page && A.page.id === id ? A.page : await Store.get('pages', id);
      const pg = Object.assign(A.newPage(id), c, { cam: old && old.cam || { x: 48, y: 36, s: 1 } });
      await put0('pages', id, pg);
      if (A.page && A.page.id === id && A.restorePage) { A.restorePage(JSON.stringify(c)); }
    } finally { applying--; }
    dirty.delete(id); edited.delete(id);
  }
  async function pullFiles(pg) {
    for (const fid of filesOf(pg)) {
      if (await Store.get('kv', 'file:' + fid)) continue;
      const b = await N.syncRead('files/' + fid); if (b) { applying++; try { await put0('kv', 'file:' + fid, b.buffer ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : b); } finally { applying--; } }
    }
  }

  async function pushRound() {
    // only what you changed, and pages never sent; a page that was just opened (and so saved) stays as it is
    const ids = st.first ? [...allIds(A.tree.pages)] : [...new Set([...edited, ...[...dirty].filter(id => !st.known[id])])];
    for (const id of ids) {
      if (!A.find(id)) { dirty.delete(id); continue; }
      const pg = A.page && A.page.id === id ? A.page : await Store.get('pages', id);
      if (!pg) { dirty.delete(id); continue; }
      if (pending.has(id) && emptyPage(pg)) continue;   // opened before it arrived: do not send the empty page over the real one
      const c = body(pg), h = hash(JSON.stringify(c));
      if (h !== st.known[id]) {
        for (const fid of filesOf(pg)) if (!(await N.syncHas('files/' + fid))) { const b = await Store.get('kv', 'file:' + fid); if (b) await write('files/' + fid, new Uint8Array(b)); }
        await write('pages/' + id + '.json', JSON.stringify(Object.assign(c, { _h: h, _by: st.device, _byName: st.name, _at: Date.now() })));
        st.known[id] = h;
      }
      dirty.delete(id); edited.delete(id); pending.delete(id);
    }
    dirty.clear();
  }

  // ---------- turning it on and off ----------
  async function begin(folder) {
    const r = await N.syncRoot(folder); if (!r || r.error) { A.toast('That folder cannot be used: ' + (r && r.error || 'unknown')); return false; }
    st = { dir: r.dir, picked: folder, device: (st && st.device) || uid(), name: host, known: {}, seen: {}, gone: {}, treeHash: '', first: true };
    await save(); show(); run(); plan(); return true;
  }
  async function end() { if (N.p2pSet) try { await N.p2pSet(false); } catch (e) { } await N.syncRoot(null); st = { device: st && st.device }; dirty.clear(); pending.clear(); edited.clear(); await save(); clearInterval(timer); show(); }
  function plan() { clearInterval(timer); if (st && st.dir) timer = setInterval(run, 20000); }
  addEventListener('focus', () => { if (st && st.dir && Date.now() - (st.last || 0) > 5000) run(); });
  A.Sync = { run, begin, end, state: () => st };

  // ---------- the Sync window (File > Sync) ----------
  const ago = t => { if (!t) return 'not yet'; const s = Math.round((Date.now() - t) / 1000); return s < 10 ? 'just now' : s < 60 ? s + ' seconds ago' : s < 3600 ? Math.round(s / 60) + ' min ago' : new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }); };
  let dlg = null;
  function show() {
    const b = $('#syncBtn span'); if (b) b.textContent = st && st.dir ? (busy ? 'Syncing…' : err ? 'Sync problem' : 'Synced') : 'Sync';
    const bt = $('#syncBtn'); if (bt) { bt.classList.toggle('on', !!(st && st.dir)); bt.classList.toggle('bad', !!err); bt.title = st && st.dir ? 'Sync: ' + st.dir + ' · last ' + ago(st.last) : 'Keep your pages the same on your PCs'; }
    if (dlg) draw();
  }
  async function draw() {
    const c = dlg.querySelector('.syncbody');
    if (st && st.dir) {
      c.innerHTML = '<p class="synclead">Your pages are kept the same on every PC that syncs with this folder.</p><div class="syncrow"><span>Folder</span><b class="syncdir"></b></div><div class="syncrow"><span>This PC</span><b></b></div><div class="syncrow"><span>Last synced</span><b></b></div>'
        + (err ? '<p class="syncerr"></p>' : '') + '<div class="syncbtns"><button class="tbtn" data-k="stop">Stop syncing</button><button class="tbtn" data-k="open">Open folder</button><span></span><button class="tbtn pri" data-k="now">Sync now</button></div>';
      const v = c.querySelectorAll('.syncrow b'); v[0].textContent = st.dir; v[1].textContent = st.name; v[2].textContent = busy ? 'Syncing now…' : ago(st.last);
      if (err) c.querySelector('.syncerr').textContent = 'Last try did not finish: ' + err + '. InkNote keeps trying.';
      if (N.p2pState) { const sec = document.createElement('div'); sec.className = 'syncp2p'; c.append(sec); drawP2P(); }
    } else {
      const { places, local } = await N.syncPlaces();
      c.innerHTML = '<p class="synclead">Choose a folder that OneDrive or Google Drive keeps in step on your PCs. InkNote puts its pages there, and the cloud app carries them to your other PCs. It is free and nothing extra is needed.</p><div class="syncplaces"></div><p class="syncnote">Do the same on your other PC and pick the same cloud folder. Pages from both PCs are put together.</p>';
      const box = c.querySelector('.syncplaces');
      for (const p of places) { const b = document.createElement('button'); b.className = 'syncplace'; b.innerHTML = '<b></b><small></small>'; b.querySelector('b').textContent = 'Use ' + p.name; b.querySelector('small').textContent = p.path + '\\InkNote Sync'; b.onclick = () => begin(p.path); box.append(b); }
      if (!places.length) { const n = document.createElement('p'); n.className = 'syncnote'; n.textContent = 'No OneDrive or Google Drive folder was found on this PC. Install one of them and sign in, or choose any folder that another sync app keeps in step.'; box.append(n); }
      if (N.p2pState && local) { const l = document.createElement('button'); l.className = 'syncplace other'; l.innerHTML = '<b>No cloud: only PC-to-PC</b><small>Pages stay on your PCs and travel directly between them on the same Wi-Fi</small>'; l.onclick = () => begin(local); box.append(l); }
      const o = document.createElement('button'); o.className = 'syncplace other'; o.innerHTML = '<b>Choose another folder…</b><small>Any folder your cloud app syncs</small>'; o.onclick = async () => { const p = await N.syncPick(); if (p) begin(p); }; box.append(o);
    }
  }
  // ---------- PC-to-PC (same Wi-Fi). Off unless switched on here; while off no network port is opened. ----------
  let p2p = null;
  async function drawP2P() {
    const sec = dlg && dlg.querySelector('.syncp2p'); if (!sec) return;
    try { p2p = await N.p2pState(); } catch (e) { p2p = null; } if (!p2p || p2p.error) { sec.remove(); return; }
    const on = p2p.on;
    sec.innerHTML = '<div class="p2phead"><div><b>PC-to-PC on the same Wi-Fi</b><small></small></div><button class="syncsw" role="switch" data-k="p2p"><i></i></button></div><div class="p2plist"></div>';
    const sw = sec.querySelector('.syncsw'); sw.setAttribute('aria-checked', on); sw.classList.toggle('on', on); sw.title = on ? 'Turn PC-to-PC off' : 'Turn PC-to-PC on';
    sec.querySelector('.p2phead small').textContent = on ? 'On · this PC is visible as ' + p2p.name + ' (code ' + p2p.fp.slice(0, 4).toUpperCase() + ')' : 'Off · changes arrive in about a second instead of waiting for the cloud. Only PCs you pair can sync, and everything sent is encrypted.';
    const list = sec.querySelector('.p2plist'); if (!on) return;
    const row = (name, info, btn, k, id) => { const r = document.createElement('div'); r.className = 'p2prow'; r.innerHTML = '<i></i><div><b></b><small></small></div>' + (btn ? '<button class="tbtn"></button>' : ''); r.querySelector('b').textContent = name; r.querySelector('small').textContent = info; if (btn) { const b = r.querySelector('button'); b.textContent = btn; b.dataset.k = k; b.dataset.id = id; } list.append(r); return r; };
    for (const p of p2p.peers) row(p.name, p.connected ? 'Paired · connected now' : p.here ? 'Paired · connecting…' : 'Paired · not on this network right now', 'Forget', 'p2pforget', p.id).classList.toggle('live', p.connected);
    for (const n of p2p.nearby) row(n.name, 'Nearby, not paired', 'Pair', 'p2ppair', n.id).classList.add('near');
    if (!p2p.peers.length && !p2p.nearby.length) { const n = document.createElement('p'); n.className = 'syncnote'; n.textContent = 'Looking for your other PC… Open Sync on it, pick a folder, and turn PC-to-PC on there too. If Windows asks, allow InkNote on private networks.'; list.append(n); }
  }
  let pairDlg = null;
  function pairPrompt(m) {
    if (pairDlg) pairDlg.remove();
    pairDlg = document.createElement('div'); pairDlg.className = 'dlg pairdlg';
    pairDlg.innerHTML = '<div class="dcard paircard"><b class="pairt"></b><p class="synclead"></p><div class="paircode"></div><p class="syncnote">Only say yes if the same code shows on both screens. If the codes differ, someone else may be trying to connect.</p><div class="syncbtns"><button class="tbtn" data-a="no">Cancel</button><span></span><button class="tbtn pri" data-a="yes">Codes match</button></div></div>';
    pairDlg.querySelector('.pairt').textContent = m.incoming ? m.name + ' wants to pair with this PC' : 'Pairing with ' + m.name;
    pairDlg.querySelector('.synclead').textContent = 'Check that ' + m.name + ' shows this same code:';
    pairDlg.querySelector('.paircode').textContent = m.code.slice(0, 3) + ' ' + m.code.slice(3);
    pairDlg.addEventListener('click', e => { const a = e.target.dataset && e.target.dataset.a; if (!a) return; N.p2pConfirm(m.pid, a === 'yes'); if (a === 'yes') { e.target.disabled = true; e.target.textContent = 'Waiting for ' + m.name + '…'; } });
    document.body.append(pairDlg);
  }
  if (N.onP2P) N.onP2P(m => {
    if (m.type === 'pair') pairPrompt(m);
    else if (m.type === 'pair-done') { if (pairDlg) { const d = pairDlg; pairDlg = null; d.classList.add('out-dlg'); setTimeout(() => d.remove(), 170); } A.toast(m.msg); if (m.ok) later(500); }
    else if (m.type === 'state') { if (dlg) drawP2P(); if (st && st.dir) later(800); }
  });
  if (N.onSyncChanged) N.onSyncChanged(() => { if (st && st.dir) later(300); });   // a file in the sync folder changed: another PC or the cloud app brought something

  A.openSync = () => {
    if (dlg) return;
    dlg = document.createElement('div'); dlg.className = 'dlg syncdlg';
    dlg.innerHTML = '<div class="dcard synccard"><div class="synchead"><b>Sync between your PCs</b><button class="syncx" title="Close">×</button></div><div class="syncbody"></div></div>';
    document.body.append(dlg);
    const close = () => { const d = dlg; dlg = null; d.classList.add('out-dlg'); setTimeout(() => d.remove(), 170); };
    dlg.querySelector('.syncx').onclick = close; dlg.addEventListener('pointerdown', e => { if (e.target === dlg) close(); });
    dlg.addEventListener('click', async e => {
      const k = e.target.dataset && e.target.dataset.k; if (!k) return;
      if (k === 'now') run(); if (k === 'open') N.syncOpen();
      if (k === 'p2p') { const on = !(p2p && p2p.on); await N.p2pSet(on); A.toast(on ? 'PC-to-PC is on' : 'PC-to-PC is off. No network connections are open.'); drawP2P(); }
      if (k === 'p2ppair') { const r = await N.p2pPair(e.target.dataset.id); if (r && r.error) A.toast(r.error); else { e.target.disabled = true; e.target.textContent = 'Pairing…'; } }
      if (k === 'p2pforget') { if (confirm('Forget this PC? It will no longer sync with this one until you pair again.')) { await N.p2pForget(e.target.dataset.id); drawP2P(); } }
      if (k === 'stop') { await end(); A.toast('Sync is off. Your pages stay on this PC and in the folder.'); }
    });
    draw();
  };

  // ---------- start ----------
  const ready = A.onReady; A.onReady = async () => {
    ready && ready();
    try { host = (await N.syncPlaces()).host || host; } catch (e) { }
    st = (await Store.get('kv', 'sync')) || {};
    if (!st.device) st.device = uid();
    for (const id of st.dirty || []) dirty.add(id); for (const id of st.pending || []) pending.add(id); for (const id of st.edited || []) edited.add(id);
    if (st.dir) { const r = await N.syncRoot(st.picked || st.dir); if (r && r.ok) { st.dir = r.dir; st.name = host; setTimeout(run, 1500); plan(); } else err = 'The sync folder is not there right now (' + st.dir + ')'; }
    show();
  };
})();
