// Version history: InkNote keeps versions of each page as you work (thinned out over time) and any versions you save
// with a name. Preview a version on the canvas, compare it with now, restore it (undoable), or open it as a new page.
(() => {
  const A = App, st = () => A.tree.settings, R = () => A.Review, $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const idx = new Map();
  const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + ':' + s.length; };
  const bodyOf = p => { const o = Object.assign({}, p); delete o.cam; delete o.id; return JSON.stringify(o); };
  async function list(pid) { if (!idx.has(pid)) idx.set(pid, (await Store.get('kv', 'vers:' + pid)) || []); return idx.get(pid); }
  const saveIdx = pid => Store.put('kv', 'vers:' + pid, idx.get(pid));
  // the words a reader sees: removed (struck-through) text does not count
  function textOf(html) {
    const d = document.createElement('div'); d.innerHTML = html || ''; d.querySelectorAll('.tdel,del,.grip,.rz').forEach(n => n.remove());
    let out = ''; const walk = n => { for (const c of n.childNodes) { if (c.nodeType === 3) out += c.nodeValue; else if (c.nodeType === 1) { if (c.tagName === 'BR') out += '\n'; walk(c); if (/^(P|DIV|LI|H[1-6]|TR|BLOCKQUOTE)$/.test(c.tagName)) out += '\n'; } } };
    walk(d); return out.replace(/ /g, ' ').replace(/​/g, '').replace(/\n{3,}/g, '\n\n').trim();
  }
  const words = p => p.objs.filter(o => o.type === 'text').reduce((n, o) => n + (textOf(o.html).match(/\S+/g) || []).length, 0);
  const stats = p => ({ w: words(p), s: p.strokes.length, o: p.objs.length, sh: (p.shapes || []).length, c: (p.comments || []).length });

  let opened = null;   // the page as it was when opened, so the first version shows where you started
  async function save(name, auto, from) {
    if (!A.page || A.previewing) return null; const p = A.page, pid = p.id, j = from ? from.j : bodyOf(p), h = hash(j), L = await list(pid);
    if (auto && L[0] && L[0].h === h) return null;
    const v = { id: 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: from ? from.at : Date.now(), by: R().me().id, name: name || '', auto: !!auto, h, st: from ? from.st : stats(p) };
    await Store.put('kv', 'ver:' + v.id, j); L.unshift(v); L.sort((a, b) => b.at - a.at); thin(pid); await saveIdx(pid); later(); return v;
  }
  function thin(pid) {   // every version from the last 2 hours, then one an hour for a week, one a day for 3 months, one a week after that
    const L = idx.get(pid), now = Date.now(), seen = new Set(), keep = [];
    for (const v of L) {
      if (!v.auto || v.name) { keep.push(v); continue; }
      const age = now - v.at, k = age < 72e5 ? v.id : age < 6048e5 ? 'h' + Math.floor(v.at / 36e5) : age < 7776e6 ? 'd' + Math.floor(v.at / 864e5) : 'w' + Math.floor(v.at / 6048e5);
      if (seen.has(k)) Store.del('kv', 'ver:' + v.id); else { seen.add(k); keep.push(v); }
    }
    idx.set(pid, keep);
  }
  async function auto(leaving) {
    if (!A.page || A.previewing || A.page.id === '__preview') return; const every = (st().verEvery == null ? 10 : st().verEvery) * 6e4; if (every <= 0) return;
    const L = await list(A.page.id), last = L[0];
    if (!last && opened && opened.id === A.page.id) {   // the first change to a page: keep how it was before
      const j = opened.j; if (hash(j) !== hash(bodyOf(A.page))) { await save('', true, opened); return; }
    }
    if (last && Date.now() - last.at < (leaving ? 6e4 : every)) return;
    if (last || leaving) await save('', true);
  }
  const flush = A.flush; A.flush = async () => {
    if (A.previewing) { const pv = A.page; A.page = real; try { await flush(); } finally { A.page = pv; } return; }   // what is saved is always the real page
    await flush(); try { await auto(false); } catch (e) { console.warn('version', e); }
  };
  const select = A.select; A.select = async id => {
    if (A.previewing) closePreview();
    try { await auto(true); } catch (_) { }
    await select(id);
  };
  const onOpen = A.onOpen; A.onOpen = () => { onOpen && onOpen(); if (A.page && !A.previewing) { const p = A.page; opened = { id: p.id, j: bodyOf(p), at: Date.now(), st: stats(p) }; } later(); };

  // ---------- previewing a version on the canvas ----------
  let real = null, realU = null;
  const block = document.createElement('div'); block.id = 'vblock';
  const banner = document.createElement('div'); banner.id = 'vbanner';
  banner.addEventListener('pointerdown', e => e.stopPropagation());   // its buttons are not part of the canvas
  block.addEventListener('pointerdown', e => {   // look around (drag to move, wheel to scroll and zoom) but change nothing
    e.stopPropagation(); e.preventDefault(); const x0 = e.clientX, y0 = e.clientY, c0 = { x: A.cam.x, y: A.cam.y }; block.setPointerCapture(e.pointerId);
    const mv = ev => { A.cam.x = c0.x + ev.clientX - x0; A.cam.y = c0.y + ev.clientY - y0; A.redraw(); };
    const up = () => { block.removeEventListener('pointermove', mv); block.removeEventListener('pointerup', up); };
    block.addEventListener('pointermove', mv); block.addEventListener('pointerup', up);
  });
  block.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); });
  addEventListener('keydown', e => {
    if (!A.previewing) return; if (e.target.closest && e.target.closest('#rvPane,.dlg,#vbanner')) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePreview(); return; }
    if ((e.ctrlKey && /^[-=+0]$/.test(e.key)) || /^(PageUp|PageDown|Home|End|F11)$/.test(e.key)) return;
    e.stopPropagation(); e.preventDefault();
  }, true);
  const label = v => v.name || (v.first ? 'Before your edits' : 'Version');
  async function preview(v) {
    const j = await Store.get('kv', 'ver:' + v.id); if (!j) return A.toast('This version could not be found');
    if (!A.previewing) { await A.flush(); real = A.page; realU = [A.undoStack, A.redoStack]; }
    const pv = JSON.parse(j); pv.id = '__preview'; pv.cam = { x: A.cam.x, y: A.cam.y, s: A.cam.s };
    A.previewing = v; A.page = pv; A.onOpen(); document.body.classList.add('previewing');
    const vp = $('#viewport'); vp.append(block, banner);
    banner.innerHTML = '<div><b>' + esc(v.name || 'Version') + '</b><span>' + esc(R().full(v.at)) + ' · ' + esc(R().who(v.by)) + '</span></div>';
    const b = (t, fn, pri) => { const x = document.createElement('button'); x.className = 'tbtn' + (pri ? ' pri' : ''); x.textContent = t; x.onclick = fn; banner.append(x); };
    b('Restore this version', () => restore(v), true); b('Compare with now', () => compare(v)); if (!real.doc) b('Open as a new page', () => asCopy(v)); b('Back to now', closePreview);
    later();
  }
  function closePreview() {
    if (!A.previewing) return; const cam = { x: A.cam.x, y: A.cam.y, s: A.cam.s };
    A.previewing = null; real.cam = cam; A.page = real; A.onOpen(); [A.undoStack, A.redoStack] = realU; real = null;
    block.remove(); banner.remove(); document.body.classList.remove('previewing'); later();
  }
  function apply(j) {   // put a version's content into the open page, keeping where you are looking and your undo steps
    const o = JSON.parse(j), p = A.page, U = [A.undoStack, A.redoStack];
    for (const k of Object.keys(p)) if (k !== 'id' && k !== 'cam' && !(k in o)) delete p[k];
    Object.assign(p, o); p.cam = { x: A.cam.x, y: A.cam.y, s: A.cam.s }; A.onOpen(); A.undoStack = U[0]; A.redoStack = U[1]; A.dirty();
  }
  async function restore(v) {
    const j = await Store.get('kv', 'ver:' + v.id); if (!j) return; closePreview();
    await save('Before restoring the ' + A.stamp(v.at) + ' version', false);
    const before = bodyOf(A.page); apply(j); A.pushUndo(() => apply(before), () => apply(j));
    A.toast('Restored. Your work just before is kept as a version, and Ctrl+Z undoes this.');
  }
  async function asCopy(v) {
    const j = await Store.get('kv', 'ver:' + v.id); if (!j) return; const pid = (real || A.page).id; closePreview();
    const f = A.find(pid), data = JSON.parse(j), title = ((f && f.node.title) || 'Untitled page') + ' (' + A.stamp(v.at) + ')';
    const n = A.addPage(f ? f.parent : null, title, data, f ? f.node : null); await A.select(n.id); A.toast('Opened the version as a new page');
  }

  // ---------- comparing a version with now ----------
  function diffWords(a, b) {
    const x = a.split(/(\s+)/).filter(Boolean), y = b.split(/(\s+)/).filter(Boolean);
    if (x.length * y.length > 4e6) return '<del>' + esc(a) + '</del> <ins>' + esc(b) + '</ins>';
    const n = x.length, m = y.length, L = new Uint16Array((n + 1) * (m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i * (m + 1) + j] = x[i] === y[j] ? L[(i + 1) * (m + 1) + j + 1] + 1 : Math.max(L[(i + 1) * (m + 1) + j], L[i * (m + 1) + j + 1]);
    let i = 0, j = 0, out = ''; const put = (t, s) => { out += t ? '<' + t + '>' + esc(s) + '</' + t + '>' : esc(s); };
    while (i < n && j < m) { if (x[i] === y[j]) { put('', x[i]); i++; j++; } else if (L[(i + 1) * (m + 1) + j] >= L[i * (m + 1) + j + 1]) put('del', x[i++]); else put('ins', y[j++]); }
    while (i < n) put('del', x[i++]); while (j < m) put('ins', y[j++]);
    return out.replace(/<\/del><del>/g, '').replace(/<\/ins><ins>/g, '');
  }
  async function compare(v) {
    const j = await Store.get('kv', 'ver:' + v.id); if (!j) return; const old = JSON.parse(j), cur = JSON.parse(bodyOf(A.previewing ? real : A.page));
    const T = p => new Map(p.objs.filter(o => o.type === 'text').map(o => [o.id, textOf(o.html)])), a = T(old), b = T(cur), rows = [];
    for (const [id, t] of b) { if (!a.has(id)) { if (t) rows.push(['Added', '<ins>' + esc(t) + '</ins>']); } else if (a.get(id) !== t) rows.push(['Changed', diffWords(a.get(id), t)]); }
    for (const [id, t] of a) if (!b.has(id) && t) rows.push(['Removed', '<del>' + esc(t) + '</del>']);
    const ids = l => new Set(l.map(x => x.id)), cnt = (l1, l2) => { const s1 = ids(l1), s2 = ids(l2); return [[...s2].filter(x => !s1.has(x)).length, [...s1].filter(x => !s2.has(x)).length]; };
    const sum = [], add = (name, [p, m]) => { if (p || m) sum.push(name + ': ' + (p ? '+' + p : '') + (p && m ? ' ' : '') + (m ? '−' + m : '')); };
    add('Drawings', cnt(old.strokes, cur.strokes)); add('Shapes', cnt(old.shapes || [], cur.shapes || [])); add('Pictures and boxes', cnt(old.objs.filter(o => o.type !== 'text'), cur.objs.filter(o => o.type !== 'text'))); add('Comments', cnt(old.comments || [], cur.comments || []));
    document.querySelectorAll('.dlg').forEach(d => d.remove()); const d = document.createElement('div'); d.className = 'dlg';
    d.innerHTML = '<div class="dcard vcmp"><h3>Compare with now</h3><p>From <b>' + esc(label(v)) + '</b> (' + esc(R().full(v.at)) + ') to the page now. <ins>Added</ins> and <del>removed</del> words are marked.</p>'
      + (sum.length ? '<div class="vsum">' + sum.map(esc).join(' · ') + '</div>' : '') + '<div class="vrows">' + (rows.length ? rows.map(r => '<div class="vrow"><small>' + r[0] + '</small><div>' + r[1].replace(/\n/g, '<br>') + '</div></div>').join('') : '<p class="rvempty">No text changed.</p>') + '</div>'
      + '<div class="row"><span style="flex:1"></span><button class="tbtn pri">Close</button></div></div>';
    d.querySelector('.pri').onclick = () => A.gone(d, 'out-dlg', () => d.remove()); d.onclick = e => { if (e.target === d) A.gone(d, 'out-dlg', () => d.remove()); };
    document.body.append(d);
  }

  // ---------- the History tab of the Review pane ----------
  let host = null, laterT = 0, naming = false;
  const later = () => { clearTimeout(laterT); laterT = setTimeout(() => { if (host && host.isConnected) render(host); else A.Review && A.Review.refresh(); }, 120); };
  function delta(v, older) {
    if (!older || !v.st || !older.st) return ''; const out = [], d = (k, n) => { const x = v.st[k] - older.st[k]; if (x) out.push((x > 0 ? '+' : '−') + Math.abs(x) + ' ' + n + (Math.abs(x) === 1 ? '' : 's')); };
    d('w', 'word'); d('s', 'stroke'); d('o', 'box'); d('sh', 'shape'); d('c', 'comment'); return out.join(', ');
  }
  async function render(box) {
    host = box; if (!A.page) return; const pid = (real || A.page).id, L = await list(pid); if (host !== box || !box.isConnected) return;
    box.innerHTML = ''; const bar = document.createElement('div'); bar.className = 'rvbar';
    const sv = document.createElement('button'); sv.className = 'tbtn pri'; sv.textContent = '+ Save a version'; sv.title = 'Keep how the page looks now under a name';
    sv.onclick = () => { const inp = document.createElement('input'); inp.className = 'lname'; inp.placeholder = 'Name, e.g. Draft 1'; sv.replaceWith(inp); inp.focus(); let fin = false; const end = async ok => { if (fin) return; fin = true; if (ok && inp.value.trim()) { if (!st().askedName) R().askName(true); await save(inp.value.trim(), false); A.toast('Version saved'); } later(); }; inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') end(true); if (e.key === 'Escape') end(false); }; inp.onblur = () => end(true); };
    const ev = document.createElement('select'); ev.title = 'How often InkNote keeps a version while you work'; [[5, 'Every 5 min'], [10, 'Every 10 min'], [30, 'Every 30 min'], [60, 'Every hour'], [0, 'Only when I save']].forEach(([x, t]) => { const o = document.createElement('option'); o.value = x; o.textContent = t; ev.append(o); });
    ev.value = st().verEvery == null ? 10 : st().verEvery; ev.onchange = () => { st().verEvery = +ev.value; A.dirty(); };
    bar.append(sv, ev); box.append(bar);
    if (A.previewing) box.insertAdjacentHTML('beforeend', '<p class="rvnote">Previewing a version. Nothing you do here changes the page. <a href="#">Back to now</a></p>'), box.querySelector('.rvnote a').onclick = e => { e.preventDefault(); closePreview(); };
    if (!L.length) { box.insertAdjacentHTML('beforeend', '<p class="rvempty">No versions yet. InkNote keeps one as soon as you change this page, then more as you work. Save your own with a name at any time.</p>'); return; }
    let day = '';
    L.forEach((v, i) => {
      const d = new Date(v.at).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }); if (d !== day) { day = d; box.insertAdjacentHTML('beforeend', '<div class="vday">' + esc(d) + '</div>'); }
      const it = document.createElement('div'); it.className = 'rvitem ver' + (v.name ? ' named' : '') + (A.previewing && A.previewing.id === v.id ? ' cur' : ''); it.dataset.by = v.by;
      const dl = delta(v, L[i + 1]);
      it.innerHTML = '<div class="rvh"><i style="background:' + R().colorOf(v.by) + '"></i><b>' + esc(A.hhmm(v.at)) + '</b><span>' + esc(v.name || (i === L.length - 1 && v.auto ? 'Before your edits' : 'Automatic')) + '</span></div>'
        + '<div class="rvtx">' + esc(R().who(v.by)) + (dl ? ' · ' + esc(dl) : '') + '</div>';
      const row = document.createElement('div'); row.className = 'rvact';
      const b = (t, fn, ti) => { const x = document.createElement('button'); x.className = 'tbtn'; x.textContent = t; x.title = ti || ''; x.onclick = e => { e.stopPropagation(); fn(); }; row.append(x); };
      b('Preview', () => preview(v), 'Show this version on the canvas'); b('Compare', () => compare(v), 'See what changed between this version and now'); b('Restore', () => restore(v), 'Bring the page back to this version (undoable)');
      b('⋯', () => { const r = row.lastChild.getBoundingClientRect(); A.menu(r.left, r.bottom + 4, [{ head: v.name || 'Version' }, [v.name ? 'Rename' : 'Give it a name', () => { const nm = prompt2(it, v.name, async val => { v.name = val; v.auto = !val && v.auto; await saveIdx(pid); later(); }); void nm; }], ...((real || A.page).doc ? [] : [['Open as a new page', () => asCopy(v)]]), null, ['Delete this version', async () => { idx.set(pid, L.filter(x => x !== v)); await Store.del('kv', 'ver:' + v.id); await saveIdx(pid); later(); }]]); });
      it.append(row); it.onclick = () => preview(v); box.append(it);
    });
  }
  function prompt2(it, val, done) {
    const inp = document.createElement('input'); inp.className = 'lname'; inp.value = val || ''; inp.placeholder = 'Name'; it.querySelector('.rvh span').replaceWith(inp); inp.focus(); inp.select(); let fin = false;
    const end = ok => { if (fin) return; fin = true; if (ok) done(inp.value.trim()); else later(); };
    inp.onclick = e => e.stopPropagation(); inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') end(true); if (e.key === 'Escape') end(false); }; inp.onblur = () => end(true);
  }
  // versions of any page (not only the open one): used when notebooks are shared
  async function addFor(pid, p, name, by, at) {
    const j = bodyOf(p), L = await list(pid), v = { id: 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: at || Date.now(), by: by || R().me().id, name: name || '', auto: false, h: hash(j), st: stats(p) };
    await Store.put('kv', 'ver:' + v.id, j); L.unshift(v); L.sort((a, b) => b.at - a.at); await saveIdx(pid); return v;
  }
  async function pack(pid) { const L = await list(pid), bodies = {}; for (const v of L) { const j = await Store.get('kv', 'ver:' + v.id); if (j) bodies[v.id] = j; } return { list: L.filter(v => bodies[v.id]), bodies }; }
  async function unpack(pid, d) {   // versions that came with a shared page join its history (ones already there are skipped)
    if (!d || !d.list) return; const L = await list(pid), have = new Set(L.map(v => v.h));
    for (const v of d.list) { if (have.has(v.h) || !d.bodies[v.id]) continue; const nv = Object.assign({}, v, { id: 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) }); await Store.put('kv', 'ver:' + nv.id, d.bodies[v.id]); L.push(nv); have.add(v.h); }
    L.sort((a, b) => b.at - a.at); await saveIdx(pid);
  }
  A.History = { render, save, preview, closePreview, compare, restore, list, addFor, pack, unpack };
})();
