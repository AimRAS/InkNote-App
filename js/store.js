// Storage + page tree. Everything lives in IndexedDB on this device.
window.App = { tree: null, page: null, tool: 'type', undoStack: [], redoStack: [], sel: null, selObj: null };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const Store = (() => {
  let db = null, mem = null;
  const open = () => new Promise((res, rej) => {
    const r = indexedDB.open('inknote', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('pages'); };
    r.onsuccess = () => { db = r.result; res(); };
    r.onerror = () => rej(r.error);
  });
  const run = (store, mode, fn) => new Promise((res, rej) => {
    const tx = db.transaction(store, mode), rq = fn(tx.objectStore(store));
    tx.oncomplete = () => res(rq.result); tx.onerror = () => rej(tx.error);
  });
  return {
    open,
    useMemory() { mem = { kv: new Map(), pages: new Map() }; },
    get: (s, k) => mem ? Promise.resolve(mem[s].get(k)) : run(s, 'readonly', o => o.get(k)),
    put: (s, k, v) => mem ? Promise.resolve(void mem[s].set(k, v)) : run(s, 'readwrite', o => o.put(v, k)),
    del: (s, k) => mem ? Promise.resolve(void mem[s].delete(k)) : run(s, 'readwrite', o => o.delete(k)),
  };
})();

(() => {
  const A = App;
  const P = (name, tip, color, size, o) => Object.assign({
    name, tip, color, size, op: 100, flow: 100, hard: 100, sp: 12, ang: 45, rnd: 20, smooth: 25,
    pS: 50, pO: 0, gamma: 100, min: 8, tilt: 0, vel: 0, tIn: 0, tOut: 0, sc: 0, sj: 0, blend: 'normal'
  }, o);
  // Tapers, pressure and speed response are tuned so strokes start and end fine, like a real nib.
  A.defaultPens = () => [
    P('Pen', 'round', '#1f1f1f', 3.5, { pS: 65, vel: 30, tIn: 5, tOut: 12, min: 18, smooth: 28 }),
    P('Fountain', 'round', '#17375e', 5.5, { pS: 92, vel: 45, tIn: 12, tOut: 26, min: 10, smooth: 36, gamma: 85 }),
    P('Pencil', 'pencil', '#3b3b3b', 5, { op: 88, flow: 55, pO: 70, pS: 30, tilt: 75, sp: 14, sj: 15, tIn: 4, tOut: 8 }),
    P('Marker', 'round', '#d83b01', 10, { pS: 12, smooth: 20 }),
    P('Highlighter', 'chisel', '#ffe100', 22, { op: 55, ang: 90, rnd: 35, pS: 0, blend: 'multiply' }),
    P('Calligraphy', 'chisel', '#1f1f1f', 12, { ang: 40, rnd: 12, pS: 30, tOut: 6 }),
    P('Brush', 'round', '#0078d4', 16, { hard: 70, flow: 70, pS: 95, pO: 35, tIn: 10, tOut: 34, sp: 6, smooth: 40, vel: 25 }),
    P('Airbrush', 'round', '#e3008c', 44, { hard: 0, flow: 10, sp: 8, pS: 15, pO: 80 }),
    P('Charcoal', 'pencil', '#2b2b2b', 20, { flow: 45, pO: 55, sc: 12, sj: 30, tilt: 60, sp: 10 }),
    A.laserPen(),
  ];
  A.laserPen = () => P('Laser', 'round', '#ff2d2d', 5, { pS: 25, tIn: 0, tOut: 0, smooth: 20, fade: 1.5, glow: true });   // fade = seconds until the ink disappears
  A.newPen = base => P(base.name + ' copy', base.tip, base.color, base.size, JSON.parse(JSON.stringify(base)));
  A.newPage = id => ({ id, created: Date.now(), bg: (A.tree && A.tree.settings.bgDef) || 'none', color: '#ffffff', cam: { x: 48, y: 36, s: 1 }, strokes: [], objs: [], shapes: [], conns: [] });

  const WELCOME = '<p>Click anywhere and start typing. Write with your pen and it turns to ink on its own; click with the mouse to type, or drag with the mouse to select things.</p><p><br></p>' +
    '<p>Type <b>/</b> in any text box for headings, to-do lists, tables, code boxes, equations and ready-made diagrams. Right-click anything for the actions that fit it.</p><p><br></p>' +
    '<p>Pages can live inside other pages: use the <b>+</b> next to a page in the side panel, or drag one page onto another.</p>';

  // Colors are stored as chosen; on a dark page dark inks are shown lightness-flipped.
  const hsl = c => { const r = parseInt(c.slice(1, 3), 16) / 255, g = parseInt(c.slice(3, 5), 16) / 255, b = parseInt(c.slice(5, 7), 16) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; let h = 0; if (d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l]; };
  const hex = (h, s, l) => { const f = n => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); };
  const vcC = new Map(), ok = c => /^#[0-9a-f]{6}$/i.test(c || '');
  A.themeDark = true;   // the app chrome
  A.dark = true;        // the page being shown (white-paper pages stay light in the dark theme)
  A.vc = c => { if (!A.dark || !ok(c)) return c; let v = vcC.get(c); if (!v) { const [h, s, l] = hsl(c); v = l < .5 ? hex(h, s, 1 - l) : c; vcC.set(c, v); } return v; };
  A.pageColor = c => { c = ok(c) ? c : '#ffffff'; if (!A.dark) return c; const [h, s, l] = hsl(c); return l > .5 ? hex(h, s * .6, .115 + (1 - l) * .9) : c; };

  // ---------- add-ons: heavier parts are separate files that load the first time they are needed ----------
  A.ADDONS = {
    math: { name: 'Equations', desc: 'Typeset math formulas', size: '0.6 MB', css: ['addons/math/katex.min.css'], js: ['addons/math/katex.min.js'] },
    code: { name: 'Code colouring', desc: 'Syntax colours in code boxes', size: '0.1 MB', js: ['addons/code/highlight.min.js'] },
    pdf: { name: 'PDF', desc: 'Open and annotate PDF files', size: '1.4 MB', js: ['addons/pdf/pdf.min.js', 'addons/pdf/pdf.worker.min.js'] },
    pdfsave: { name: 'Sharp PDF export', desc: 'Keeps the original PDF pages sharp and selectable when you export', size: '0.5 MB', js: ['addons/pdf/pdf-lib.min.js', 'addons/pdf/canvas2svg.js'] }
  };
  const loading = {};
  A.need = (id, force) => {
    const a = A.ADDONS[id];
    if (!force && A.tree.settings.addons[id] === false) { A.toast && A.toast('The ' + a.name + ' add-on is switched off. Turn it on in File > Add-ons.'); return Promise.reject(new Error('off')); }
    return loading[id] || (loading[id] = (async () => {
      for (const h of a.css || []) await new Promise(res => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = h; l.onload = l.onerror = res; document.head.append(l); });
      for (const s of a.js) await new Promise((res, rej) => { const e = document.createElement('script'); e.src = s; e.onload = res; e.onerror = () => rej(new Error('Could not load ' + s)); document.head.append(e); });
      a.loaded = true; A.onAddon && A.onAddon(id);
    })().catch(e => { delete loading[id]; A.toast && A.toast('The ' + a.name + ' add-on could not be loaded.'); throw e; }));
  };

  // ---------- page tree ----------
  A.walk = (fn, list = A.tree.pages, parent = null, depth = 0) => { for (const n of list.slice()) { fn(n, parent, depth); A.walk(fn, n.children, n, depth + 1); } };
  A.find = id => { let r = null; A.walk((n, p) => { if (n.id === id) r = { node: n, parent: p, list: p ? p.children : A.tree.pages }; }); return r; };
  A.pathTo = id => { const out = [], rec = list => { for (const n of list) { out.push(n); if (n.id === id || rec(n.children)) return true; out.pop(); } return false; }; rec(A.tree.pages); return out; };
  A.curPageMeta = () => (A.find(A.tree.cur) || {}).node;
  A.pen = () => A.tree.pens[A.tree.penIdx] || A.tree.pens[0];
  const subtree = n => { const out = []; A.walk(c => out.push(c), [n]); return out; };

  A.addPage = (parent, title = '', data, after) => {
    const n = { id: uid(), title, children: [], open: true }, list = parent ? parent.children : A.tree.pages;
    const i = after ? list.indexOf(after) : -1; if (i >= 0) list.splice(i + 1, 0, n); else list.push(n);
    if (parent) parent.open = true;
    Store.put('pages', n.id, Object.assign(A.newPage(n.id), data)); return n;
  };
  const dropData = async id => { const p = await Store.get('pages', id); if (p && p.doc) for (const f of new Set(p.doc.sheets.map(s => s.file).concat(p.doc.word && p.doc.word.file).filter(Boolean))) Store.del('kv', 'file:' + f); Store.del('pages', id); };
  A.delPage = async node => {
    const f = A.find(node.id); if (!f) return;
    const ids = subtree(node).map(n => n.id), hadCur = ids.includes(A.tree.cur), i = f.list.indexOf(node);
    if (hadCur) { await A.flush(); A.page = null; }
    for (const id of ids) await dropData(id);
    f.list.splice(i, 1);
    if (!A.tree.pages.length) A.addPage(null, '');
    if (hadCur) await A.select((f.list[i] || f.list[i - 1] || f.parent || A.tree.pages[0]).id); else { A.saveTree(); A.renderNav(); }
  };
  A.movePage = (id, targetId, mode) => {
    const s = A.find(id), t0 = A.find(targetId); if (!s || !t0 || id === targetId || subtree(s.node).includes(t0.node)) return false;
    s.list.splice(s.list.indexOf(s.node), 1);
    const t = A.find(targetId);
    if (mode === 'inside') { t.node.children.push(s.node); t.node.open = true; } else t.list.splice(t.list.indexOf(t.node) + (mode === 'after' ? 1 : 0), 0, s.node);
    A.saveTree(); A.renderNav(); return true;
  };
  A.dupPage = async node => {
    await A.flush(); const src = await Store.get('pages', node.id), f = A.find(node.id); if (!src || src.doc) { A.toast('PDF and document pages cannot be duplicated yet'); return; }
    const copy = JSON.parse(JSON.stringify(src)); delete copy.id;
    const n = A.addPage(f.parent, (node.title || 'Untitled page') + ' (copy)', copy, node);
    if (A.Links) try { await A.Links.remap({ [node.id]: n.id }, [n.id]); } catch (e) { console.warn(e); }   // links inside the copy point at the copy
    await A.select(n.id);
  };

  A.saveTree = () => Store.put('kv', 'tree', A.tree);
  let timer = 0;
  const status = t => { const el = document.getElementById('saveState'); if (el) el.textContent = t; };
  A.dirty = () => { status('Saving…'); clearTimeout(timer); timer = setTimeout(A.flush, 500); };
  A.flush = async () => {
    clearTimeout(timer);
    try {
      if (A.page) { A.page.cam = { x: A.cam.x, y: A.cam.y, s: A.cam.s }; await Store.put('pages', A.page.id, A.page); }
      await A.saveTree(); status(A.noStore ? 'Not saved (storage blocked)' : 'Saved');
    } catch (e) { console.error(e); status('Save failed'); }
  };

  A.select = async id => {
    await A.flush();
    const node = (A.find(id) || {}).node || A.tree.pages[0];
    A.tree.cur = node.id; for (const n of A.pathTo(node.id)) if (n !== node) n.open = true;
    A.page = await Store.get('pages', node.id) || A.newPage(node.id); A.page.id = node.id;
    A.onOpen && A.onOpen(); A.renderNav && A.renderNav(); A.saveTree();
  };

  // ---------- export / import ----------
  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  A.exportPages = async (nodes, fname) => {
    await A.flush(); const pages = {}, files = {}, versions = {}, used = new Set();
    for (const n of nodes.flatMap(subtree)) {
      const p = pages[n.id] = await Store.get('pages', n.id);
      if (p) { if (!p.origin) p.origin = p.id; [...(p.strokes || []), ...(p.objs || []), ...(p.shapes || []), ...(p.comments || [])].forEach(it => { if (it.by) used.add(it.by); if (it.eby) used.add(it.eby); }); for (const m of JSON.stringify(p.objs || []).matchAll(/data-a=\\?"(\w+)/g)) used.add(m[1]); }
      if (A.History) { versions[n.id] = await A.History.pack(n.id); versions[n.id].list.forEach(v => used.add(v.by)); }
      if (p && p.doc) for (const s of p.doc.sheets.concat(p.doc.word ? [p.doc.word] : [])) if (s.file && !files[s.file]) { const d = await Store.get('kv', 'file:' + s.file); if (d) files[s.file] = b64(new Uint8Array(d)); }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'inknote', v: 3, tree: nodes, pages, files, versions, authors: Object.fromEntries(Object.entries(A.tree.authors || {}).filter(([id]) => used.has(id) || id === A.tree.settings.me)), from: A.tree.settings.me })], { type: 'application/json' }));
    a.download = (fname || 'InkNote').replace(/[\\/:*?"<>|]/g, '_') + '.inknote'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  // Older files (and older saved data) used notebooks > sections > pages; turn those into nested pages.
  function fromNotebooks(nbs) {
    const pg = p => ({ id: p.id, title: p.title || '', children: [], open: true });
    const mk = (title, children) => ({ id: uid(), title, children, open: true, fresh: true });
    const secs = nb => nb.sections.map(s => mk(s.name, s.pages.map(pg)));
    if (nbs.length === 1) return nbs[0].sections.length === 1 ? nbs[0].sections[0].pages.map(pg) : secs(nbs[0]);
    return nbs.map(nb => mk(nb.name, secs(nb)));
  }
  const makeFresh = nodes => A.walk(n => { if (n.fresh) { delete n.fresh; Store.put('pages', n.id, A.newPage(n.id)); } }, nodes);
  A.importFile = async file => {
    const d = JSON.parse(await file.text());
    if (d.app !== 'inknote' || !(Array.isArray(d.tree) || Array.isArray(d.notebooks))) throw new Error('Not an InkNote file');
    const nodes = d.tree || fromNotebooks(d.notebooks), fmap = {};
    // the people who worked on it keep their names and colours (your own name is never replaced)
    const au = A.tree.authors = A.tree.authors || {}; for (const id in d.authors || {}) if (!au[id] || (au[id].name === 'Someone' && id !== A.tree.settings.me)) au[id] = d.authors[id];
    A.Review && A.Review.paintAuthors && A.Review.paintAuthors();
    // pages you already have (the same page, shared back to you) can be updated in place, keeping both in Version history
    const mine = new Map(); A.walk(n => mine.set(n.id, n)); const origin = n => { const p = d.pages[n.id]; return p && (p.origin || n.id); };
    const local = new Map(); for (const [id] of mine) { const p = await Store.get('pages', id); if (p) local.set(p.origin || id, id); }
    const inc = []; A.walk(n => inc.push(n), nodes); const matches = [];
    for (const n of inc) { if (n.fresh) continue; const o = origin(n); if (o && local.has(o)) matches.push([n, local.get(o)]); }
    let merge = false;
    if (matches.length) merge = await A.choose('Pages you already have', matches.length + (matches.length > 1 ? ' pages in this file are' : ' page in this file is') + ' already in your notebook (' + matches.slice(0, 3).map(([n]) => '“' + (n.title || 'Untitled page') + '”').join(', ') + (matches.length > 3 ? '…' : '') + '). Update ' + (matches.length > 1 ? 'them' : 'it') + ' with this copy? What you have now is kept in Version history, so you can compare or go back.', 'Update my pages', 'Add as new copies');
    const by = d.from && au[d.from] ? d.from : null, fname = file.name.replace(/\.inknote$/i, '');
    for (const k in d.files || {}) { fmap[k] = uid(); await Store.put('kv', 'file:' + fmap[k], unb64(d.files[k])); }
    const list = []; A.walk(n => list.push(n), nodes);
    const merged = new Set(), idmap = {}, landed = [];   // old page id -> the id it has here, so links between the incoming pages still work
    for (const n of list) {
      if (n.fresh) continue;
      const pg = d.pages[n.id] || A.newPage(n.id), src = n.id; pg.origin = pg.origin || src;
      if (pg.doc) for (const s of pg.doc.sheets.concat(pg.doc.word ? [pg.doc.word] : [])) if (s.file) s.file = fmap[s.file] || s.file;
      const m = merge && matches.find(([x]) => x === n);
      if (m) {   // same page: keep what you had as a version, then take the incoming copy (and its history)
        const lid = m[1], cur = lid === (A.page && A.page.id) ? A.page : await Store.get('pages', lid);
        if (A.History && cur) await A.History.addFor(lid, cur, 'Before “' + fname + '” was opened');
        if (A.History) await A.History.unpack(lid, (d.versions || {})[src]);
        pg.id = lid; pg.origin = (cur && cur.origin) || pg.origin; await Store.put('pages', lid, pg);
        if (A.History) await A.History.addFor(lid, pg, 'From “' + fname + '”', by);
        merged.add(n); if (A.page && A.page.id === lid) A.page = pg;   // the open page now shows the incoming copy
        if (src !== lid) idmap[src] = lid; landed.push(lid);
        continue;
      }
      n.id = pg.id = uid(); await Store.put('pages', n.id, pg); idmap[src] = n.id; landed.push(n.id);
      if (A.History) await A.History.unpack(n.id, (d.versions || {})[src]);
    }
    // nodes that were merged leave the incoming tree (their pages are already in place); their new children stay under the original
    const prune = arr => arr.filter(n => { n.children = prune(n.children || []); if (!merged.has(n)) return true; const lid = matches.find(([x]) => x === n)[1], mn = mine.get(lid); if (mn && n.children.length) mn.children.push(...n.children); return false; });
    const rest = prune(nodes);
    makeFresh(rest); A.tree.pages.push(...rest);
    if (A.Links) try { await A.Links.remap(idmap, landed); } catch (e) { console.warn(e); }
    const first = rest[0] ? rest[0].id : merged.size ? matches[0][1] : null;
    if (first) await A.select(first);
    if (merged.size) A.toast(merged.size + (merged.size > 1 ? ' pages' : ' page') + ' updated. Version history has the copy you had before.');
    return list.length;
  };

  A.load = async () => {
    try { await Store.open(); } catch (e) { Store.useMemory(); A.noStore = true; if (window.inkNative) inkNative.storeFailed(); }
    let t = A.tree = await Store.get('kv', 'tree');
    if (!t) {
      t = A.tree = { v: 3, pages: [], cur: null, pens: A.defaultPens(), penIdx: 0, mathSamples: [], settings: { autoInk: true, touchDraw: false, eraserMode: 'stroke', eraserSize: 18, theme: 'dark', inkMath: false } };
      const n = A.addPage(null, 'Welcome to InkNote'), pg = A.newPage(n.id);
      pg.objs.push({ id: uid(), type: 'text', x: 0, y: 96, k: 1, w: 560, html: WELCOME });
      await Store.put('pages', n.id, pg); t.cur = n.id;
    }
    const st = t.settings;
    if ((t.v || 1) < 2) { t.pens = A.defaultPens(); t.penIdx = 0; st.theme = 'dark'; st.inkMath = false; st.autoInk = true; t.mathSamples = []; }
    if (t.notebooks) { t.pages = fromNotebooks(t.notebooks); makeFresh(t.pages); t.cur = t.cur && t.cur.page; delete t.notebooks; }
    t.v = 3; st.addons = st.addons || {}; st.navW = st.navW || 270;
    A.themeDark = st.theme !== 'light'; document.documentElement.dataset.theme = A.themeDark ? 'dark' : 'light';
    await A.select(t.cur);
  };
})();
