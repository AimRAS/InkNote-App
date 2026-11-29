// Cross-references. A link can point to a page, to one thing on a page (a text box, a few words, a table, a picture,
// a shape, some ink), to a page of a PDF, or to a spot. Links are copied from the right-click menu and pasted as a
// reference in text (its words follow the target's name), onto words you selected, or onto a shape or picture.
// Also here: the preview shown when the pointer rests on a link, Back / Forward, the References pane (what links
// here, what this page links to, broken links) and the quick picker that opens when you type [[ or @.
(() => {
  const A = App, $ = s => document.querySelector(s), vp = $('#viewport'), st = () => A.tree.settings;
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const svg = d => '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
  const IC = {
    link: 'M8.5 11.5a3.2 3.2 0 004.5 0l3-3a3.2 3.2 0 00-4.5-4.5l-1 1M11.5 8.5a3.2 3.2 0 00-4.5 0l-3 3a3.2 3.2 0 004.5 4.5l1-1',
    page: 'M5 2h7l4 4v12H5zM12 2v4h4', text: 'M4 6V4h12v2M10 4v12M7.5 16h5', table: 'M3 4h14v12H3zM3 8h14M3 12h14M8 4v12M13 4v12',
    image: 'M3 4h14v12H3zM3 13l4-4 3 3 3-3 4 4M7 7.5h.01', code: 'M7 6l-4 4 4 4M13 6l4 4-4 4', shape: 'M3 4h8v7H3zM14.5 10.5a3 3 0 110 6 3 3 0 010-6z',
    ink: 'M3 15c2-6 4-9 6-6s1 6 3 4 2-7 5-8', sheet: 'M5 2h10v16H5zM8 7h4M8 10h4M8 13h3', spot: 'M10 18s5-5.2 5-9a5 5 0 00-10 0c0 3.800 5 9 5 9zM10 7.500a1.500 1.500 0 110 3 1.500 1.500 0 010-3z',
    warn: 'M10 3l8 14H2zM10 8v4M10 14.500h.01', back: 'M12 5l-5 5 5 5', plus: 'M10 4v12M4 10h12', find: 'M9 3a6 6 0 110 12A6 6 0 019 3zM13.500 13.500L18 18'
  };
  const KIND_IC = { page: 'page', obj: 'text', text: 'text', shape: 'shape', ink: 'ink', area: 'ink', sheet: 'sheet', spot: 'spot' };

  // ---------- link addresses ----------
  // inknote://go?p=<page>[&o=<object>][&a=<words inside it>][&s=<shape>][&i=<ink ids>][&r=<area>][&n=<pdf page>&y=<down the page>][&at=<x,y,zoom>][&l=<name when copied>]
  const PRE = 'inknote://go?';
  const num = v => +(+v).toPrecision(9);
  const enc = t => {
    const q = new URLSearchParams(); q.set('p', t.p);
    for (const k of ['o', 'a', 's']) if (t[k]) q.set(k, t[k]);
    if (t.i && t.i.length) q.set('i', t.i.slice(0, 40).join('.'));
    if (t.r) q.set('r', t.r.map(num).join(','));
    if (t.n != null) { q.set('n', t.n); if (t.y) q.set('y', Math.round(t.y)); }
    if (t.at) q.set('at', t.at.map(num).join(','));
    if (t.l) q.set('l', String(t.l).slice(0, 60));
    return PRE + q.toString();
  };
  const dec = url => {
    if (typeof url !== 'string' || !url.startsWith(PRE)) return null;
    let q; try { q = new URLSearchParams(url.slice(PRE.length)); } catch (e) { return null; }
    const p = q.get('p'); if (!p) return null; const t = { p };
    for (const k of ['o', 'a', 's', 'l']) if (q.get(k)) t[k] = q.get(k);
    if (q.get('i')) t.i = q.get('i').split('.');
    if (q.get('r')) { const r = q.get('r').split(',').map(Number); if (r.length === 4 && r.every(isFinite)) t.r = r; }
    if (q.get('n') != null) { t.n = +q.get('n') || 0; t.y = +q.get('y') || 0; }
    if (q.get('at')) { const a = q.get('at').split(',').map(Number); if (a.length >= 2 && a.every(isFinite)) t.at = a; }
    return t;
  };
  const kindOf = t => t.a ? 'text' : t.o ? 'obj' : t.s ? 'shape' : t.i ? 'ink' : t.r ? 'area' : t.n != null ? 'sheet' : t.at ? 'spot' : 'page';
  // the same target, whatever name it was copied with
  const keyOf = t => { const c = Object.assign({}, t); delete c.l; if (c.i) { delete c.r; } return enc(c); };

  // ---------- reading a target ----------
  const pcache = new Map();
  const pageData = async id => {
    if (A.page && id === A.page.id) return A.page;
    if (!pcache.has(id)) pcache.set(id, await Store.get('pages', id) || null);
    return pcache.get(id);
  };
  const plain = html => { const t = document.createElement('template'); t.innerHTML = html || ''; return t.content; };
  const words = (s, n) => { s = String(s || '').replace(/[\s\u200b]+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
  const TYPE_NAME = { text: 'Text', table: 'Table', code: 'Code box', image: 'Picture', er: 'ER diagram' };
  const objText = o => o.type === 'text' ? plain(o.html).textContent : o.type === 'code' ? (o.text || '') : '';
  const objLabel = o => o.nm || words(objText(o), 48) || TYPE_NAME[o.type] || 'Item';
  const shapeLabel = s => s.nm || words(s.text, 48) || (Shapes.NAMES && Shapes.NAMES[s.t]) || 'Shape';
  const title = id => { const f = A.find(id); return f ? (f.node.title || 'Untitled page') : ''; };
  const pathText = id => A.pathTo(id).map(n => n.title || 'Untitled page').join(' › ');
  function sheetsOf(pg) {   // where the sheets of a PDF or paper page sit, the same way the canvas lays them out
    const d = pg && pg.doc; if (!d) return []; const v = d.view || (d.cont ? 'continuous' : 'pages'), out = []; let y = 0;
    if (v === 'two') { for (let i = 0; i < d.sheets.length; i += 2) { const a = d.sheets[i], b = d.sheets[i + 1]; out.push({ i, x: 0, y, w: a.w, h: a.h, file: a.file, n: a.n }); if (b) out.push({ i: i + 1, x: a.w + 18, y, w: b.w, h: b.h, file: b.file, n: b.n }); y += Math.max(a.h, b ? b.h : 0) + 28; } return out; }
    return d.sheets.map((sh, i) => { const r = { i, x: 0, y, w: sh.w, h: sh.h, file: sh.file, n: sh.n }; y += sh.h + (v === 'continuous' ? 0 : 28); return r; });
  }
  const sheetOf = (pg, r) => { if (!r) return -1; const cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2; const s = sheetsOf(pg).find(s => cx >= s.x && cx <= s.x + s.w && cy >= s.y && cy <= s.y + s.h); return s ? s.i : -1; };
  const objBox = (pg, o) => {
    if (pg === A.page && A.objEl(o.id)) return A.objRect(o);
    const w = o.type === 'image' ? o.w : o.w || 360, h = o.type === 'image' ? o.h : o.type === 'text' ? Math.max(24, Math.ceil(objText(o).length / 48) * 22) : 140;
    return [o.x, o.y, o.x + w * o.k, o.y + h * o.k];
  };
  const union = (a, b) => !a ? b.slice() : [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
  // What a link points to right now: { ok, kind, label, rect (page units), obj, shape, sheet }.
  function resolve(t, pg) {
    const kind = kindOf(t), bad = why => ({ ok: false, kind, label: t.l || 'Missing', why });
    if (!A.find(t.p)) return bad('The page this link points to was deleted.');
    if (kind === 'page') return { ok: true, kind, label: title(t.p) };
    if (!pg) return bad('The page this link points to could not be read.');
    if (kind === 'obj' || kind === 'text') {
      const o = (pg.objs || []).find(o => o.id === t.o); if (!o) return bad('The linked item was deleted.');
      let rect = objBox(pg, o), label = objLabel(o);
      if (kind === 'text') {
        const live = pg === A.page && A.objEl(o.id), el = live && live.querySelector('[data-anc="' + t.a + '"]'), an = el || plain(o.html).querySelector('[data-anc="' + t.a + '"]');
        if (!an) return bad('The linked words were deleted.');
        label = words(an.textContent, 48) || label;
        if (el) { const b = el.getBoundingClientRect(), v = vp.getBoundingClientRect(), p = A.toW(b.left - v.left, b.top - v.top), q = A.toW(b.right - v.left, b.bottom - v.top); if (b.width) rect = [p[0], p[1], q[0], q[1]]; }
      }
      return { ok: true, kind, label, rect, obj: o };
    }
    if (kind === 'shape') { const s = (pg.shapes || []).find(s => s.id === t.s); return s ? { ok: true, kind, label: shapeLabel(s), rect: [s.x, s.y, s.x + s.w, s.y + s.h], shape: s } : bad('The linked shape was deleted.'); }
    if (kind === 'ink') {
      const ids = new Set(t.i); let rect = null;
      for (const s of pg.strokes || []) if (ids.has(s.id)) { const m = (s.mw || 0) / 2; rect = union(rect, [s.bb[0] - m, s.bb[1] - m, s.bb[2] + m, s.bb[3] + m]); }
      return rect ? { ok: true, kind, label: t.l || 'Handwriting', rect } : bad('The linked handwriting was erased.');
    }
    if (kind === 'area') return { ok: true, kind, label: t.l || 'Area', rect: t.r };
    if (kind === 'sheet') {
      const sh = sheetsOf(pg)[t.n]; if (!sh) return bad('That page of the document is no longer there.');
      const y = Math.min(t.y || 0, sh.h - 40);
      return { ok: true, kind, label: 'Page ' + (t.n + 1), rect: [sh.x, sh.y + y, sh.x + sh.w, sh.y + Math.min(sh.h, y + (t.y ? 160 : sh.h))], sheet: sh };
    }
    return { ok: true, kind, label: t.l || 'A place', rect: [t.at[0], t.at[1], t.at[0], t.at[1]], at: t.at };
  }
  // The words a reference shows: the target's name, where it is, or both.
  function refText(t, r, pg, mode) {
    if (!r.ok) return null;
    const k = r.kind === 'sheet' ? t.n : pg && r.rect ? sheetOf(pg, r.rect) : -1, where = title(t.p) + (k >= 0 && r.kind !== 'sheet' ? ', page ' + (k + 1) : '');
    if (r.kind === 'page') return mode === 'name' ? r.label : pathText(t.p);
    if (r.kind === 'sheet') return mode === 'page' ? title(t.p) : (mode === 'full' ? pathText(t.p) : title(t.p)) + ', ' + r.label.toLowerCase();
    return mode === 'name' ? r.label : mode === 'page' ? where : r.label + ' (' + where + ')';
  }

  // ---------- going to a link, and back ----------
  const hist = [], fwd = []; let flashR = null, flashEl = null, flashT = 0, backT = 0;
  const here = () => ({ p: A.tree.cur, x: A.cam.x, y: A.cam.y, s: A.cam.s });
  const backBtn = document.createElement('button'); backBtn.id = 'xback'; backBtn.hidden = true; vp.append(backBtn);
  backBtn.onclick = () => back();
  function showBack() {
    const h = hist[hist.length - 1]; if (!h) { backBtn.hidden = true; return; }
    backBtn.innerHTML = svg(IC.back) + '<span></span><kbd>Alt+←</kbd>'; backBtn.querySelector('span').textContent = 'Back to ' + words(title(h.p) || 'where you were', 30);
    backBtn.hidden = false; backBtn.classList.remove('out'); clearTimeout(backT); backT = setTimeout(() => { backBtn.classList.add('out'); setTimeout(() => { if (backBtn.classList.contains('out')) backBtn.hidden = true; }, 220); }, 9000);
  }
  function frame(r, rect) {   // bring the target into view at a comfortable size
    const W = A.vw(), H = A.vh(), rw = Math.max(rect[2] - rect[0], 1e-12), rh = Math.max(rect[3] - rect[1], 1e-12), cx = (rect[0] + rect[2]) / 2;
    let nat = A.cam.s;
    if (r.obj) nat = 1 / r.obj.k; else if (r.sheet) nat = Math.max(.2, Math.min(1.3, (W - 90) / r.sheet.w)); else if (r.kind === 'spot') nat = r.at && r.at[2] ? r.at[2] : A.cam.s;
    const fit = Math.min(W * .7 / rw, H * .6 / rh), big = Math.max(rw, rh) * nat;
    const s = r.kind === 'spot' || (rw * nat <= W * .9 && rh * nat <= H * .85 && big >= 28) ? nat : r.sheet ? nat : fit;
    A.cam.s = Math.min(1e8, Math.max(1e-8, s));
    const tall = rh * A.cam.s > H * .55;
    A.stopGlide && A.stopGlide(); A.centerOn(cx, tall ? rect[1] + (H * .4 - 70) / A.cam.s : (rect[1] + rect[3]) / 2);
  }
  function flash(rect) {
    if (!flashEl) { flashEl = document.createElement('div'); flashEl.className = 'xflash'; vp.append(flashEl); }
    flashR = rect; flashEl.hidden = false; flashEl.classList.remove('go'); void flashEl.offsetWidth; flashEl.classList.add('go'); placeFlash();
    clearTimeout(flashT); flashT = setTimeout(() => { flashR = null; flashEl.hidden = true; }, 1900);
  }
  function placeFlash() {
    if (!flashR || !flashEl) return; const c = A.cam, x = flashR[0] * c.s + c.x, y = flashR[1] * c.s + c.y, w = (flashR[2] - flashR[0]) * c.s, h = (flashR[3] - flashR[1]) * c.s, m = w < 6 && h < 6 ? 18 : 6;
    flashEl.style.transform = 'translate(' + (x - m) + 'px,' + (y - m) + 'px)'; flashEl.style.width = w + m * 2 + 'px'; flashEl.style.height = h + m * 2 + 'px'; flashEl.classList.toggle('dot', w < 6 && h < 6);
  }
  async function go(t, o = {}) {
    if (typeof t === 'string') t = dec(t); if (!t) return false;
    if (!A.find(t.p)) { A.toast('The page this link points to was deleted.'); return false; }
    hidePrev();
    const from = here();
    if (t.p !== A.tree.cur) await A.select(t.p);
    const r = resolve(t, A.page);
    if (!o.noHist) { hist.push(from); if (hist.length > 60) hist.shift(); fwd.length = 0; showBack(); }
    if (!r.ok) { A.toast(r.why + ' This is the page it was on.'); return false; }
    if (r.rect) { frame(r, r.rect); flash(r.rect); }
    return true;
  }
  async function jump(h) { if (!A.find(h.p)) return; if (h.p !== A.tree.cur) await A.select(h.p); A.setCam(h.x, h.y, h.s); }
  async function back() { const h = hist.pop(); if (!h) return A.toast('Nothing to go back to'); fwd.push(here()); await jump(h); if (hist.length) showBack(); else backBtn.hidden = true; }
  async function forward() { const h = fwd.pop(); if (!h) return A.toast('Nothing to go forward to'); hist.push(here()); await jump(h); showBack(); }

  // ---------- copying a link ----------
  let clip = null;   // the link copied last (also on the system clipboard as text)
  const clipLabel = () => { const t = clip && dec(clip); return t ? words(t.l || 'the copied link', 28) : ''; };
  function copy(t, label) {
    t = Object.assign({}, t); if (label && !t.l) t.l = words(label, 60); clip = enc(t);
    const name = t.l || title(t.p) || 'InkNote link', html = '<a href="' + esc(clip) + '">' + esc(name) + '</a>';
    try { navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([clip], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })]).catch(() => navigator.clipboard.writeText(clip).catch(() => { })); }
    catch (e) { try { navigator.clipboard.writeText(clip).catch(() => { }); } catch (_) { } }
    A.toast('Link to “' + words(name, 36) + '” copied. Paste it into text, onto the page, or right-click a shape or picture to link it.');
    renderPane();
  }
  // what is selected right now, as a link target
  function selTarget() {
    const p = A.page.id, shs = A.tool === 'shape' ? Shapes.selected() : [];
    if (A.selObj) return { t: { p, o: A.selObj.id }, label: objLabel(A.selObj), item: A.selObj };
    if (shs.length === 1) return { t: { p, s: shs[0].id }, label: shapeLabel(shs[0]), item: shs[0] };
    if (shs.length > 1) { let r = null; for (const s of shs) r = union(r, [s.x, s.y, s.x + s.w, s.y + s.h]); return { t: { p, r }, label: shs.length + ' shapes' }; }
    const s = A.sel; if (!s) return null;
    const objs = [...s.objs], shapes = A.page.shapes.filter(x => s.shapes.has(x.id)), ink = A.page.strokes.filter(x => s.ids.has(x.id));
    if (objs.length === 1 && !shapes.length && !ink.length) return { t: { p, o: objs[0].id }, label: objLabel(objs[0]), item: objs[0] };
    if (shapes.length === 1 && !objs.length && !ink.length) return { t: { p, s: shapes[0].id }, label: shapeLabel(shapes[0]), item: shapes[0] };
    let r = null; for (const x of ink) { const m = (x.mw || 0) / 2; r = union(r, [x.bb[0] - m, x.bb[1] - m, x.bb[2] + m, x.bb[3] + m]); }
    if (ink.length && !objs.length && !shapes.length) return { t: { p, i: ink.map(x => x.id), r }, label: 'Handwriting' };
    for (const o of objs) r = union(r, A.objRect(o)); for (const x of shapes) r = union(r, [x.x, x.y, x.x + x.w, x.y + x.h]);
    return r ? { t: { p, r }, label: (objs.length + shapes.length + (ink.length ? 1 : 0)) + ' items' } : null;
  }
  function copySel() {
    const ae = document.activeElement, host = ae && ae.closest && ae.closest('.obj.text > .body');
    if (host && !getSelection().isCollapsed) return copyWords(host);
    if (ae && ae.classList && ae.classList.contains('t')) return copy({ p: A.page.id }, title(A.page.id));
    if (host) { const o = objOfEl(host); if (o) return copy({ p: A.page.id, o: o.id }, objLabel(o)); }
    const c = selTarget(); if (c) return copy(c.t, c.label);
    copy({ p: A.page.id }, title(A.page.id));
  }
  const objOfEl = el => { const oe = el && el.closest('.obj[data-id]'); return oe ? A.page.objs.find(o => o.id === oe.dataset.id) : null; };
  // a link to the selected words: they get an invisible mark so the link follows them when the text changes
  function copyWords(host) {
    const s = getSelection(); if (!s.rangeCount || s.isCollapsed) return; const r = s.getRangeAt(0), o = objOfEl(host); if (!o) return;
    const inside = n => { const e = n && (n.nodeType === 1 ? n : n.parentElement); return e && e.closest('[data-anc]'); };
    let an = inside(r.startContainer); if (an && an !== inside(r.endContainer)) an = null;
    if (!an) {
      an = document.createElement('span'); an.className = 'xanc'; an.dataset.anc = 'a' + uid();
      try { r.surroundContents(an); } catch (e) { an.append(r.extractContents()); r.insertNode(an); }
      o.html = host.innerHTML; A.dirty();
    }
    copy({ p: A.page.id, o: o.id, a: an.dataset.anc }, words(an.textContent, 60));
  }

  // ---------- pasting a link ----------
  const chip = (url, mode, text) => '<a class="xref" contenteditable="false" data-go="' + esc(url) + '" data-m="' + (mode || 'name') + '">' + esc(text) + '</a>';
  function chipFor(url, mode) { const t = dec(url), pg = t.p === A.page.id ? A.page : pcache.get(t.p), r = resolve(t, pg || null); return chip(url, mode || defMode(), (r.ok && pg !== undefined ? refText(t, r, pg, mode || defMode()) : null) || t.l || title(t.p) || 'Link'); }
  const defMode = () => st().xrefMode || 'name';
  let saved = null;   // the last place the cursor was in text, for menu actions that take the focus away
  document.addEventListener('selectionchange', () => { const s = getSelection(), n = s.rangeCount && s.anchorNode, e = n && (n.nodeType === 1 ? n : n.parentElement); if (e && e.closest && e.closest('.body,.cell')) saved = s.getRangeAt(0).cloneRange(); });
  const hostNow = () => { const s = getSelection(), n = s.rangeCount && s.anchorNode, e = n && (n.nodeType === 1 ? n : n.parentElement); return e && e.closest ? e.closest('.body,.cell') : null; };
  function restoreSel() { let h = hostNow(); if (!h && saved && document.contains(saved.startContainer)) { const e = saved.startContainer.nodeType === 1 ? saved.startContainer : saved.startContainer.parentElement; h = e.closest('.body,.cell'); if (h) { h.focus(); const s = getSelection(); s.removeAllRanges(); s.addRange(saved); } } return h; }
  // put a reference where the cursor is (done by hand: the browser's own insert sometimes pushes it out of the paragraph)
  function putAtCaret(html) {
    const s = getSelection(); if (!s.rangeCount) return; const r = s.getRangeAt(0); r.deleteContents();
    const t = document.createElement('template'); t.innerHTML = html; const last = t.content.lastChild; r.insertNode(t.content);
    const c = document.createRange(); c.setStartAfter(last); c.collapse(true); s.removeAllRanges(); s.addRange(c);
  }
  function pasteInText(url, host) {
    const s = getSelection(), t = dec(url); if (!t) return;
    if (!s.isCollapsed && s.rangeCount) {   // onto the selected words: they become the link and keep their wording
      const fr = s.getRangeAt(0).cloneContents(), blocky = fr.querySelector && fr.querySelector('p,div,li,h1,h2,h3,table,blockquote'), tmp = document.createElement('div'); tmp.append(fr);
      tmp.querySelectorAll('a.xref').forEach(a => a.replaceWith(...a.childNodes));
      document.execCommand('insertHTML', false, '<a class="xref" data-go="' + esc(url) + '" data-m="custom">' + (blocky ? esc(s.toString()) : tmp.innerHTML) + '</a>');
    } else putAtCaret(chipFor(url) + '\u200b');
    host.dispatchEvent(new Event('input', { bubbles: true })); A.toast('Linked to “' + words(t.l || title(t.p), 40) + '”'); later();
  }
  let mx = 0, my = 0, overVp = false;
  addEventListener('pointermove', e => { const r = vp.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top; overVp = mx >= 0 && my >= 0 && mx <= r.width && my <= r.height; }, true);
  async function pasteOnPage(url, sx, sy) {
    const t = dec(url); if (!t) return; await pageData(t.p);
    if (sx == null) { sx = overVp ? mx : A.vw() / 2 - 60; sy = overVp ? my : A.vh() * .4; }
    A.setTool('type'); const o = A.createText(sx, sy, '<p>' + chipFor(url) + '</p>', 0, true); A.rebuildObj(o); A.selectObj(o); A.dirty(); later();
  }
  async function paste(url, sx, sy) { url = url || clip; if (!dec(url)) return A.toast('Copy a link first: right-click something and choose Copy link.'); await pageData(dec(url).p); const h = sx == null && restoreSel(); if (h) pasteInText(url, h); else pasteOnPage(url, sx, sy); }
  addEventListener('paste', e => {   // on the window, so it runs before the other paste handlers
    const s = e.clipboardData && e.clipboardData.getData('text/plain').trim(); if (!s || !dec(s)) return;
    const ae = document.activeElement, field = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || (ae.isContentEditable && !ae.closest('.body,.cell')));
    if (field) return;
    e.preventDefault(); e.stopImmediatePropagation(); clip = s;
    const host = ae && ae.closest && ae.closest('.body,.cell');
    pageData(dec(s).p).then(() => host ? pasteInText(s, host) : pasteOnPage(s));
  }, true);

  // ---------- links on shapes, pictures and other items ----------
  function setItemLink(item, url) {
    const isShape = A.page.shapes.includes(item);
    const set = () => { if (url) item.link = url; else delete item.link; };
    if (isShape) { const b = Shapes.snap(); set(); Shapes.commitFrom(b); } else { const before = JSON.stringify(item); set(); A.undoable(item, before); }
    A.dirty(); badges(); later();
  }
  const bx = document.createElement('div'); bx.id = 'xbadges'; vp.append(bx); const bEls = new Map();
  function badges() {
    if (!A.page) return; const c = A.cam, W = A.vw(), H = A.vh(), seen = new Set(), ly = it => { try { const l = A.layers().find(l => l.id === A.lyOf(it)); return !l || !l.hidden; } catch (e) { return true; } };
    const put = (it, r) => {
      if (!it.link || !ly(it)) return; const x = r[2] * c.s + c.x, y = r[1] * c.s + c.y, w = (r[2] - r[0]) * c.s, h = (r[3] - r[1]) * c.s;
      if (x < 0 || y < -20 || x - w > W || y > H || Math.max(w, h) < 26) return;
      let b = bEls.get(it.id); if (!b) { b = document.createElement('button'); b.className = 'xbadge'; b.innerHTML = svg(IC.link); b.dataset.id = it.id; bx.append(b); bEls.set(it.id, b); }
      b.dataset.go = it.link; b.style.transform = 'translate(' + (Math.min(x, W - 4) - 11) + 'px,' + (Math.max(y, 4) - 11) + 'px)'; seen.add(it.id);
    };
    for (const o of A.page.objs) if (o.link) put(o, A.objRect(o));
    for (const s of A.page.shapes) if (s.link) put(s, [s.x, s.y, s.x + s.w, s.y + s.h]);
    for (const [id, b] of bEls) if (!seen.has(id)) { b.remove(); bEls.delete(id); }
  }
  A.placeHooks.push(() => { badges(); placeFlash(); }); A.liveHooks.push(() => { if (bEls.size || A.page.shapes.some(s => s.link)) badges(); });
  bx.addEventListener('pointerdown', e => e.stopPropagation());
  bx.addEventListener('click', e => { const b = e.target.closest('.xbadge'); if (b) go(b.dataset.go); });
  bx.addEventListener('contextmenu', e => {
    const b = e.target.closest('.xbadge'); if (!b) return; e.preventDefault(); e.stopPropagation();
    const it = A.page.objs.find(o => o.id === b.dataset.id) || A.page.shapes.find(s => s.id === b.dataset.id); if (!it) return;
    A.menu(e.clientX, e.clientY, [['Open link', () => go(it.link)], ['Copy this link', () => { const t = dec(it.link); copy(t, t.l); }], ['Remove link', () => setItemLink(it, null)]]);
  });

  // ---------- a small dialog that asks for a line of text ----------
  const askText = (head, text, value, okLabel) => new Promise(res => {
    const d = document.createElement('div'); d.className = 'dlg';
    d.innerHTML = '<div class="dcard xask"><h3></h3><p></p><input type="text" spellcheck="false"><div class="row" style="justify-content:flex-end;gap:8px;margin-top:14px"><button class="tbtn" data-v="0">Cancel</button><button class="tbtn pri" data-v="1"></button></div></div>';
    d.querySelector('h3').textContent = head; d.querySelector('p').textContent = text; d.querySelector('.pri').textContent = okLabel || 'OK'; const inp = d.querySelector('input'); inp.value = value || '';
    const end = v => { const out = v ? inp.value.trim() : null; (A.gone ? A.gone(d, 'out-dlg', () => d.remove()) : d.remove()); res(out); };
    d.onclick = e => { const b = e.target.closest('[data-v]'); if (b) end(b.dataset.v === '1'); else if (e.target === d) end(false); };
    inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') end(true); if (e.key === 'Escape') end(false); };
    document.body.append(d); inp.focus(); inp.select();
  });
  async function nameItem(item) {
    const isShape = A.page.shapes.includes(item), v = await askText('Name this item', 'References to it show this name, and you can find it by name when you type [[ in text. Leave it empty to go back to the automatic name.', item.nm || '', 'Save');
    if (v === null) return;
    if (isShape) { const b = Shapes.snap(); if (v) item.nm = v; else delete item.nm; Shapes.commitFrom(b); } else { const before = JSON.stringify(item); if (v) item.nm = v; else delete item.nm; A.undoable(item, before); }
    A.dirty(); later(); refreshChips();
  }

  // ---------- right-click menus ----------
  function itemItems() {   // for a selected text box, table, picture, shape or ink
    const c = selTarget(); if (!c) return [];
    const row = [['Copy link', () => copy(c.t, c.label)]]; if (c.item) row.push(['Name…', () => nameItem(c.item)]);
    const n = backTo(c.t).length; row.push([n ? 'Linked from ' + n : 'Linked from…', () => { pane.dataset.tab = 'to'; A.Panes.toggle('refs', true); renderPane(); }]);
    const out = [{ row }];
    if (c.item && c.item.type !== 'text') {
      if (c.item.link) out.push({ row: [['Open its link', () => go(c.item.link)], ['Remove its link', () => setItemLink(c.item, null)]] });
      if (clip && clip !== c.item.link) out.push(['Link this to “' + clipLabel() + '”', () => setItemLink(c.item, clip)]);
    }
    out.push(null); return out;
  }
  const selExtra = A.selExtra; A.selExtra = () => { const base = selExtra ? selExtra() : [null]; return [...base, ...itemItems()]; };
  A.pageMenuExtra = (wx, wy, sx, sy) => {
    const pg = A.page, sh = A.sheets().find(s => wx >= s.x && wx <= s.x + s.w && wy >= s.y && wy <= s.y + s.h);
    const t = sh ? { p: pg.id, n: sh.i, y: Math.max(0, wy - sh.y) } : { p: pg.id, at: [wx, wy, A.cam.s] };
    const out = [null, [sh ? 'Copy link to this place (page ' + (sh.i + 1) + ')' : 'Copy link to this spot', () => copy(t, sh ? title(pg.id) + ', page ' + (sh.i + 1) : 'A place on ' + title(pg.id))], ['Copy link to this page', () => copy({ p: pg.id }, title(pg.id))]];
    if (clip) out.push(['Paste link to “' + clipLabel() + '” here', () => paste(clip, sx, sy)]);
    return out;
  };
  A.navMenuExtra = n => [['Copy link to this page', () => copy({ p: n.id }, n.title || 'Untitled page')]];
  const tmx = A.textMenuExtra; let menuAt = null;
  addEventListener('contextmenu', e => { menuAt = e.target; }, true);
  A.textMenuExtra = el => {
    const out = tmx ? tmx(el) : [], a = menuAt && menuAt.closest && menuAt.closest('a.xref'), body = el.closest('.obj.text > .body') ? el : null, selText = !getSelection().isCollapsed;
    if (el.classList.contains('t')) return [...out, null, ['Copy link to this page', () => copy({ p: A.page.id }, title(A.page.id))]];
    out.push(null);
    if (a) {
      const url = a.dataset.go, host = a.closest('.body,.cell'), done = () => { host.dispatchEvent(new Event('input', { bubbles: true })); later(); };
      const show = m => () => { a.dataset.m = m; a.contentEditable = 'false'; done(); refreshChips(); st().xrefMode = m; A.dirty(); };
      out.push({ head: 'Reference' }, { row: [['Open', () => go(url)], ['Copy', () => { const t = dec(url); copy(t, t.l); }], ['Remove', () => { a.replaceWith(...a.childNodes); done(); }]] },
        { head: 'Show as' }, { row: [['Name', show('name')], ['Location', show('page')], ['Both', show('full')]] },
        ['My own words…', () => {   // typed right inside the reference; Enter keeps it, Esc puts the old words back
          const old = a.textContent; a.contentEditable = 'true'; a.classList.add('editing'); a.focus(); const r = document.createRange(); r.selectNodeContents(a); const g = getSelection(); g.removeAllRanges(); g.addRange(r);
          let fin = false; const end = keep => { if (fin) return; fin = true; a.classList.remove('editing'); a.contentEditable = 'false'; const v = a.textContent.trim(); if (keep && v && v !== old) { a.textContent = v; a.dataset.m = 'custom'; done(); } else a.textContent = old; a.removeEventListener('keydown', key, true); };
          const key = e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); end(true); } else if (e.key === 'Escape') { e.preventDefault(); end(false); } };
          a.addEventListener('keydown', key, true); a.addEventListener('blur', () => end(true), { once: true });
        }]);
    } else {
      if (body && selText) out.push(['Copy link to these words', () => { restoreSel(); copyWords(body); }]);
      else if (body) out.push(['Copy link to this text box', () => { const o = objOfEl(body); o && copy({ p: A.page.id, o: o.id }, objLabel(o)); }]);
      if (clip) out.push([selText ? 'Turn these words into a link to “' + clipLabel() + '”' : 'Paste link to “' + clipLabel() + '”', () => { const h = restoreSel(); h && pasteInText(clip, h); }]);
      out.push(['Insert a reference… ( [[ )', () => { const h = restoreSel(); if (h) { document.execCommand('insertText', false, '[['); pickUpdate(); } }]);
    }
    return out;
  };

  // ---------- following links and the preview when the pointer rests on one ----------
  document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a.xref'); if (!a || !a.dataset.go) return; if (a.closest('#xprev')) return; e.preventDefault(); go(a.dataset.go); }, true);
  const prev = document.createElement('div'); prev.id = 'xprev'; prev.hidden = true; document.body.append(prev); let prevT = 0, prevFor = null, prevSeq = 0;
  function hidePrev() { clearTimeout(prevT); prevFor = null; prevSeq++; prev.hidden = true; }
  document.addEventListener('mouseover', e => {
    const a = e.target.closest && e.target.closest('a.xref,.xbadge,.xrow[data-go]'); if (a === prevFor) return; if (!a) { if (prevFor && !(e.target.closest && e.target.closest('#xprev'))) hidePrev(); return; }
    hidePrev(); prevFor = a; prevT = setTimeout(() => showPrev(a), 420);
  });
  document.addEventListener('pointerdown', () => hidePrev(), true); addEventListener('wheel', () => hidePrev(), { capture: true, passive: true });
  async function showPrev(a) {
    const seq = ++prevSeq, t = dec(a.dataset.go); prevFor = a; if (!t) return;
    const pg = await pageData(t.p); if (seq !== prevSeq || !a.isConnected) return;
    const r = resolve(t, pg), k = r.ok && r.rect && pg ? (r.kind === 'sheet' ? t.n : sheetOf(pg, r.rect)) : -1;
    prev.innerHTML = '<div class="xph"><i>' + svg(IC[r.ok ? KIND_IC[r.kind] : 'warn']) + '</i><div><b></b><small></small></div></div>';
    prev.classList.toggle('bad', !r.ok); prev.querySelector('b').textContent = r.ok ? r.label : 'This link is broken';
    prev.querySelector('small').textContent = r.ok ? (r.kind === 'page' ? pathText(t.p) : pathText(t.p) + (k >= 0 && r.kind !== 'sheet' ? ' · page ' + (k + 1) : '')) : r.why;
    if (r.ok && pg) { const cv = picture(pg, r); if (cv) prev.append(cv); }
    if (r.ok) { const f = document.createElement('div'); f.className = 'xpf'; f.textContent = 'Click to go there'; prev.append(f); }
    prev.hidden = false; const b = a.getBoundingClientRect(), w = prev.offsetWidth, h = prev.offsetHeight;
    prev.style.left = Math.max(8, Math.min(b.left, innerWidth - w - 8)) + 'px'; prev.style.top = (b.bottom + 8 + h > innerHeight ? Math.max(8, b.top - h - 8) : b.bottom + 8) + 'px';
  }
  // A small picture of the target and what is around it, drawn from the page's own ink, shapes, text and pictures.
  const imgs = new Map();
  function picture(pg, r) {
    const PW = 320, PH = 180, dpr = Math.min(2, devicePixelRatio || 1); let rect = r.rect;
    if (!rect) {   // a whole page: its top, or everything on it when that is small
      const sh = sheetsOf(pg)[0]; if (sh) rect = [sh.x, sh.y, sh.x + sh.w, sh.y + sh.w * PH / PW];
      else { for (const s of pg.strokes || []) rect = union(rect, s.bb); for (const o of pg.objs || []) rect = union(rect, objBox(pg, o)); for (const s of pg.shapes || []) rect = union(rect, [s.x, s.y, s.x + s.w, s.y + s.h]); }
      if (!rect) return null;
    }
    const cv = document.createElement('canvas'); cv.width = PW * dpr; cv.height = PH * dpr; cv.className = 'xpc'; const c = cv.getContext('2d'); c.scale(dpr, dpr);
    const whole = !r.rect, rw = Math.max(rect[2] - rect[0], 1e-12), rh = Math.max(rect[3] - rect[1], 1e-12), pad = whole ? 1.06 : r.kind === 'sheet' ? 1 : 1.9;
    let s = Math.min(PW / (rw * pad), PH / (rh * pad)); if (r.obj && !whole) s = Math.min(s, 1.15 / r.obj.k); if (r.kind === 'spot') s = (r.at && r.at[2] || A.cam.s) * .45;
    const tx = PW / 2 - (rect[0] + rect[2]) / 2 * s, ty = r.kind === 'sheet' || (whole && pg.doc) ? -rect[1] * s + 4 : PH / 2 - (rect[1] + rect[3]) / 2 * s;
    const wasDark = A.dark, wasPage = A.page, wasCam = A.cam, dark = pg.doc ? false : A.themeDark && !pg.light;
    try {
      A.dark = dark; c.fillStyle = pg.doc ? (A.themeDark ? '#141413' : '#e6e4e2') : A.pageColor(pg.color); c.fillRect(0, 0, PW, PH);
      for (const sh of sheetsOf(pg)) {
        const x = sh.x * s + tx, y = sh.y * s + ty, w = sh.w * s, h = sh.h * s; if (x > PW || y > PH || x + w < 0 || y + h < 0) continue;
        c.fillStyle = '#ffffff'; c.fillRect(x, y, w, h);
        if (sh.file && A.Pdf && window.pdfjsLib) try { A.Pdf.paint(c, sh, x, y, w, h); } catch (e) { }
      }
      const seen = b => b[2] * s + tx > 0 && b[0] * s + tx < PW && b[3] * s + ty > 0 && b[1] * s + ty < PH;
      for (const st of pg.strokes || []) if (st.bb && seen(st.bb) && !st.cv) try { Brush.draw(c, st, s, tx, ty, PW, PH, A.vc(st.c)); } catch (e) { }
      c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      if ((pg.shapes || []).length) try { const lay = document.createElement('canvas'); lay.width = cv.width; lay.height = cv.height; const lc = lay.getContext('2d'); lc.scale(dpr, dpr); A.page = pg; A.cam = { s, x: tx, y: ty }; Shapes.draw(lc, PW, PH); c.drawImage(lay, 0, 0, PW, PH); } catch (e) { } finally { A.page = wasPage; A.cam = wasCam; }
      c.globalAlpha = 1;
      const ink = dark ? '#e8e6e3' : '#201f1e';
      for (const o of pg.objs || []) {
        const b = objBox(pg, o); if (!seen(b)) continue; const x = b[0] * s + tx, y = b[1] * s + ty, w = (b[2] - b[0]) * s, h = (b[3] - b[1]) * s;
        if (o.type === 'image') {
          let im = imgs.get(o.src); if (!im) { im = new Image(); im.src = o.src; imgs.set(o.src, im); if (imgs.size > 40) imgs.delete(imgs.keys().next().value); im.onload = () => { if (cv.isConnected) { const g = cv.getContext('2d'); g.drawImage(im, x, y, w, h); mark(g); } }; }
          if (im.complete && im.naturalWidth) c.drawImage(im, x, y, w, h); else { c.fillStyle = dark ? '#3a3837' : '#e1dfdd'; c.fillRect(x, y, w, h); }
        } else if (o.type === 'text') {
          const fs = 14.67 * o.k * s; c.fillStyle = ink;
          if (fs < 3.2) { c.globalAlpha = .35; const n = Math.max(1, Math.min(40, Math.round(h / Math.max(2, fs * 1.5)))); for (let i = 0; i < n; i++) c.fillRect(x, y + i * (h / n) + 1, w * (i === n - 1 ? .6 : 1), Math.max(1, fs * .5)); c.globalAlpha = 1; }
          else { c.font = fs + 'px Calibri,"Segoe UI",Arial,sans-serif'; c.textBaseline = 'top'; let ly = y + fs * .35; const maxW = Math.max(40, w - fs * .6);
            for (const para of [...plain(o.html).children].map(e => e.textContent).concat(plain(o.html).children.length ? [] : [objText(o)])) { let line = ''; for (const wd of para.split(/\s+/)) { const tryL = line ? line + ' ' + wd : wd; if (line && c.measureText(tryL).width > maxW) { c.fillText(line, x + fs * .3, ly); ly += fs * 1.42; line = wd; } else line = tryL; if (ly > PH) break; } if (line) c.fillText(line, x + fs * .3, ly); ly += fs * 1.42; if (ly > PH) break; } }
        } else {
          c.fillStyle = dark ? '#2d2c2b' : '#f3f2f1'; c.strokeStyle = dark ? '#55524f' : '#c8c6c4'; c.lineWidth = 1; c.beginPath(); c.roundRect(x, y, Math.max(8, w), Math.max(8, h), 5); c.fill(); c.stroke();
          const fs = Math.max(8, Math.min(12, h * .3)); c.fillStyle = dark ? '#b3b0ad' : '#605e5c'; c.font = fs + 'px "Segoe UI",Arial,sans-serif'; c.textBaseline = 'top'; if (w > 30) c.fillText(o.nm || TYPE_NAME[o.type] || 'Item', x + 6, y + 5, w - 10);
        }
      }
      const mark = g => { if (whole || r.kind === 'sheet') return; const x = rect[0] * s + tx, y = rect[1] * s + ty, w = rw * s, h = rh * s, m = 4; g.save(); g.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--p').trim() || '#c9a0e8'; g.lineWidth = 1.6; g.setLineDash(r.kind === 'spot' ? [] : [5, 3]); g.beginPath(); if (r.kind === 'spot') g.arc(x, y, 7, 0, 7); else g.roundRect(x - m, y - m, w + m * 2, h + m * 2, 6); g.stroke(); g.restore(); };
      mark(c);
    } finally { A.dark = wasDark; A.page = wasPage; A.cam = wasCam; }
    return cv;
  }

  // ---------- the list of all links (so "what links here" is instant) ----------
  // kv 'xrefs': { out: { <page id>: [{ go, o | s, t }] }, names: { <page id>: [{ o | s, nm }] } }
  let IX = null, ixT = 0;
  function scan(pg) {
    const out = [], names = [];
    const inText = (html, src) => { if (typeof html !== 'string' || html.indexOf('data-go') < 0) return; plain(html).querySelectorAll('[data-go]').forEach(a => out.push(Object.assign({ go: a.dataset.go, t: words(a.textContent, 60) }, src))); };
    const walk = (v, src, d) => { if (typeof v === 'string') inText(v, src); else if (v && typeof v === 'object' && d < 6) for (const k in v) if (k !== 'src' && k !== 'link') walk(v[k], src, d + 1); };
    for (const o of pg.objs || []) { if (o.link) out.push({ go: o.link, o: o.id, t: objLabel(o), on: 1 }); walk(o, { o: o.id }, 0); if (o.nm) names.push({ o: o.id, nm: o.nm }); }
    for (const s of pg.shapes || []) { if (s.link) out.push({ go: s.link, s: s.id, t: shapeLabel(s), on: 1 }); if (s.nm) names.push({ s: s.id, nm: s.nm }); }
    return { out, names };
  }
  function index(pg) {
    if (!IX || !pg) return false; const r = scan(pg), a = JSON.stringify([IX.out[pg.id] || [], IX.names[pg.id] || []]), b = JSON.stringify([r.out, r.names]); if (a === b) return false;
    if (r.out.length) IX.out[pg.id] = r.out; else delete IX.out[pg.id]; if (r.names.length) IX.names[pg.id] = r.names; else delete IX.names[pg.id]; return true;
  }
  const saveIx = () => { clearTimeout(ixT); ixT = setTimeout(() => Store.put('kv', 'xrefs', IX).catch(() => { }), 400); };
  async function build(ids) {
    if (!ids) { IX = { v: 1, out: {}, names: {} }; ids = []; A.walk(n => ids.push(n.id)); }
    for (const id of ids) { const pg = id === (A.page && A.page.id) ? A.page : await Store.get('pages', id); if (pg) { pg.id = id; index(pg); } }
    saveIx(); renderPane();
  }
  const later = () => { clearTimeout(later.t); later.t = setTimeout(() => { if (A.page && index(A.page)) saveIx(); renderPane(); }, 250); };
  const delPage = A.delPage; A.delPage = async n => { await delPage(n); if (IX) { let ch = false; for (const k of ['out', 'names']) for (const id in IX[k]) if (!A.find(id)) { delete IX[k][id]; ch = true; } if (ch) saveIx(); } pcache.clear(); refreshChips(); renderPane(); };
  const flush = A.flush; A.flush = async () => { await flush(); if (A.page && index(A.page)) { saveIx(); renderPane(); } refreshChips(); };
  // everything that points at this target: [{ from: <page id>, e: entry }]
  function backTo(t) {
    if (!IX) return []; const key = keyOf(t), wholePage = kindOf(t) === 'page', out = [];
    for (const pid in IX.out) { if (!A.find(pid)) continue; for (const e of IX.out[pid]) { const d = dec(e.go); if (!d || d.p !== t.p) continue; if (wholePage || keyOf(d) === key || (t.o && d.o === t.o && !t.a) ) out.push({ from: pid, e, d }); } }
    return out;
  }
  // After pages are copied in (import, duplicate) their links to each other must point at the new copies.
  async function remap(map, ids) {
    const re = new RegExp('(inknote://go\\?p=)(' + Object.keys(map).map(k => k.replace(/[^\w]/g, '')).filter(Boolean).join('|') + ')(?![\\w])', 'g'); if (!Object.keys(map).length) return;
    for (const id of ids) { const pg = await Store.get('pages', id); if (!pg) continue; const j = JSON.stringify(pg); if (j.indexOf('inknote://go?') < 0) { continue; } const k = j.replace(re, (m, a, b) => a + (map[b] || b)); if (k !== j) { const np = JSON.parse(k); await Store.put('pages', id, np); if (A.page && A.page.id === id) { Object.assign(A.page, np); } } }
    pcache.clear(); await build(ids);
  }

  // ---------- keeping the words of references up to date ----------
  async function refreshChips() {
    const pg = A.page; if (!pg) return; const els = [...vp.querySelectorAll('a.xref[data-go]')]; if (!els.length) return; const touched = new Set();
    for (const a of els) {
      const t = dec(a.dataset.go); if (!t) continue; const tp = await pageData(t.p); if (A.page !== pg) return; if (!a.isConnected) continue;
      const r = resolve(t, tp), bad = !r.ok; let ch = false;
      if (a.classList.contains('broken') !== bad) { a.classList.toggle('broken', bad); ch = true; }
      const m = a.dataset.m || 'custom'; if (!bad && m !== 'custom') { const txt = refText(t, r, tp, m); if (txt && a.textContent !== txt) { a.textContent = txt; ch = true; } }
      if (ch) touched.add(a.closest('.body,.cell'));
    }
    for (const h of touched) { if (!h) continue; const o = h.classList.contains('body') && objOfEl(h); if (o && o.type === 'text') { o.html = h.innerHTML; A.dirty(); } else h.dispatchEvent(new Event('input', { bubbles: true })); }
  }

  // ---------- References pane ----------
  const pane = A.refsEl = document.createElement('div'); pane.id = 'xrPane'; pane.hidden = true; pane.dataset.tab = 'to';
  pane.innerHTML = '<div class="xseg"><button data-tab="to">Links to here</button><button data-tab="from">Links on this page</button></div><div class="xlist"></div>';
  pane.querySelector('.xseg').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) { pane.dataset.tab = b.dataset.tab; renderPane(); } };
  const vis = () => A.Panes && A.Panes.visible('refs');
  const row = (ic, main, sub, url, bad) => { const d = document.createElement('button'); d.className = 'xrow' + (bad ? ' bad' : ''); if (url) d.dataset.go = url; d.innerHTML = '<i>' + svg(IC[ic] || IC.link) + '</i><span><b></b><small></small></span>'; d.querySelector('b').textContent = main; d.querySelector('small').textContent = sub; return d; };
  const head = (t, n) => { const h = document.createElement('div'); h.className = 'xhead'; h.textContent = t; if (n != null) { const c = document.createElement('span'); c.textContent = n; h.append(c); } return h; };
  const note = t => { const p = document.createElement('p'); p.className = 'xnote'; p.textContent = t; return p; };
  let paneSeq = 0;
  async function renderPane() {
    if (!vis() || !A.page) return; const seq = ++paneSeq, list = pane.querySelector('.xlist'), tab = pane.dataset.tab, pid = A.page.id, top = list.scrollTop;
    pane.querySelectorAll('.xseg button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    const fr = document.createDocumentFragment();
    if (!IX) fr.append(note('Looking through your pages…'));
    else if (tab === 'to') {
      const c = selTarget(), all = backTo({ p: pid });
      const src = b => row(b.e.s ? 'shape' : 'text', b.e.t || 'Link', pathText(b.from), enc(b.e.s ? { p: b.from, s: b.e.s } : { p: b.from, o: b.e.o }));
      if (c) { const mine = backTo(c.t); fr.append(head('To the selected ' + (kindOf(c.t) === 'ink' ? 'handwriting' : 'item'), mine.length)); if (mine.length) mine.forEach(b => fr.append(src(b))); else fr.append(note('Nothing links to “' + words(c.label, 30) + '” yet.')); }
      fr.append(head('To this page and the things on it', all.length));
      if (!all.length) fr.append(note('Nothing links here yet. Right-click a page, a text box, a shape, a picture or some handwriting and choose Copy link, then paste it where you want the reference.'));
      for (const b of all) { const r = src(b), k = kindOf(b.d); if (k !== 'page') { const tr = resolve(b.d, A.page); r.querySelector('small').textContent += '  →  ' + (tr.ok ? tr.label : 'missing item'); } fr.append(r); }
    } else {
      const mine = (IX.out[pid] || scan(A.page).out), bad = [], good = [];
      for (const e of mine) { const d = dec(e.go); if (!d) continue; const tp = await pageData(d.p); if (seq !== paneSeq) return; const r = resolve(d, tp); (r.ok ? good : bad).push({ e, d, r }); }
      if (bad.length) { fr.append(head('Broken links', bad.length)); for (const x of bad) { const r = row('warn', x.e.t || 'Link', x.r.why, enc(x.e.s ? { p: pid, s: x.e.s } : { p: pid, o: x.e.o }), true); r.title = 'Shows where this broken link is, so you can remove or replace it'; fr.append(r); } }
      fr.append(head('Links on this page', good.length));
      if (!good.length && !bad.length) fr.append(note('This page has no links yet. Type [[ in any text to link to a page or an item, or paste a copied link.'));
      for (const x of good) fr.append(row(KIND_IC[x.r.kind], x.r.label, x.r.kind === 'page' ? pathText(x.d.p) : 'on ' + pathText(x.d.p), x.e.go));
    }
    if (clip && dec(clip)) { const t = dec(clip); fr.append(head('Copied link')); fr.append(row(KIND_IC[kindOf(t)], t.l || title(t.p) || 'Link', 'Ctrl+V pastes it; in text it becomes a reference', clip)); }
    list.innerHTML = ''; list.append(fr); list.scrollTop = top;
  }
  pane.addEventListener('click', e => { const r = e.target.closest('.xrow[data-go]'); if (r) go(r.dataset.go); });
  A.paneHooks && A.paneHooks.push(() => renderPane());
  vp.addEventListener('pointerup', () => { if (vis()) setTimeout(renderPane, 60); });

  // ---------- quick picker: type [[ or @ in text ----------
  const pk = document.createElement('div'); pk.id = 'xpick'; pk.hidden = true;   // it is a 'menu' only while it is open, so other parts of the app do not mistake it for an open menu document.body.append(pk); let ps = null;
  function pickCtx() {
    const s = getSelection(); if (!s.rangeCount || !s.isCollapsed) return null; const n = s.anchorNode; if (!n || n.nodeType !== 3) return null;
    const e = n.parentElement; if (!e || !e.closest('.body,.cell') || e.closest('a.xref')) return null;
    const m = /(?:^|[\s(\u200b\u00a0])(\[\[|@)([^\[\]@\n]{0,40})$/.exec(n.textContent.slice(0, s.anchorOffset)); if (!m) return null;
    return { node: n, start: s.anchorOffset - m[2].length - m[1].length, end: s.anchorOffset, q: m[2].toLowerCase().trim(), at: m[1] === '@' };
  }
  function cands(q) {
    const out = [], ws = q.split(/\s+/).filter(Boolean), hit = s => { s = s.toLowerCase(); return ws.every(w => s.includes(w)); }, pid = A.page.id, pg = A.page;
    const add = (ic, name, sub, t, grp) => { if (out.length < 40 && hit(name + ' ' + (grp || ''))) out.push({ ic, name, sub, t }); };
    if (clip && dec(clip) && !q) { const t = dec(clip); out.push({ ic: 'link', name: t.l || title(t.p) || 'Link', sub: 'The link you copied', url: clip }); }
    for (const o of pg.objs) if (o.nm) add('text', o.nm, 'Named item on this page', { p: pid, o: o.id });
    for (const s of pg.shapes) if (s.nm) add('shape', s.nm, 'Named shape on this page', { p: pid, s: s.id });
    if (IX) for (const id in IX.names) if (id !== pid && A.find(id)) for (const n of IX.names[id]) add(n.s ? 'shape' : 'text', n.nm, 'Named item on ' + title(id), n.s ? { p: id, s: n.s } : { p: id, o: n.o });
    A.walk(n => { if (n.id !== pid) add('page', n.title || 'Untitled page', A.pathTo(n.id).slice(0, -1).map(x => x.title || 'Untitled page').join(' › ') || 'Page', { p: n.id }); });
    const marks = (l, d) => { for (const b of l || []) { add('sheet', b.t || 'Bookmark', 'Bookmark, page ' + (b.i + 1), { p: pid, n: b.i, y: b.y || 0 }, 'bookmark'); marks(b.kids, d + 1); } }; if (pg.doc) marks(pg.doc.bm, 0);
    const pn = /^(?:page|p)?\s*(\d{1,5})$/.exec(q); if (pg.doc && pn && pg.doc.sheets[pn[1] - 1]) out.unshift({ ic: 'sheet', name: 'Page ' + pn[1], sub: 'Of this document', t: { p: pid, n: pn[1] - 1 } });
    if (q) {
      for (const o of pg.objs) if (!o.nm && (o.type !== 'text' || objText(o).trim())) add(o.type === 'text' ? 'text' : o.type === 'table' ? 'table' : o.type === 'image' ? 'image' : 'code', objLabel(o), (TYPE_NAME[o.type] || 'Item') + ' on this page', { p: pid, o: o.id }, TYPE_NAME[o.type]);
      for (const s of pg.shapes) if (!s.nm && words(s.text, 5)) add('shape', shapeLabel(s), 'Shape on this page', { p: pid, s: s.id }, 'shape');
    }
    out.splice(12);
    if (q && !out.some(x => x.t && kindOf(x.t) === 'page' && x.name.toLowerCase() === q)) out.push({ ic: 'plus', name: 'New page “' + words(ps ? ps.raw : q, 40) + '”', sub: 'Makes a page inside this one and links to it', make: true });
    return out;
  }
  function pickUpdate() {
    const c = pickCtx(); if (!c) return pickClose();
    c.raw = c.node.textContent.slice(c.start + (c.at ? 1 : 2), c.end).trim(); ps = Object.assign(c, { idx: ps && ps.q === c.q ? ps.idx : 0, items: [] });
    const items = cands(c.q); if (!items.length || (c.at && c.q && !items.some(x => !x.make))) return pickClose();   // "@" only stays open while something matches, so writing an e-mail address is not interrupted
    ps.items = items; ps.idx = Math.min(ps.idx, items.length - 1);
    pk.innerHTML = '<div class="mhead">Link to…</div>'; items.forEach((it, i) => {
      const b = document.createElement('button'); b.className = i === ps.idx ? 'on' : ''; b.innerHTML = '<span class="sic">' + svg(IC[it.ic] || IC.link) + '</span><span><b></b><small></small></span>'; b.querySelector('b').textContent = it.name; b.querySelector('small').textContent = it.sub;
      b.addEventListener('mousedown', e => { e.preventDefault(); pickRun(i); }); pk.append(b);
    });
    const r = document.createRange(); r.setStart(c.node, c.start); r.setEnd(c.node, c.end); const b = r.getBoundingClientRect(); if (!pk.isConnected) document.body.append(pk); pk.classList.add('menu'); pk.hidden = false; const h = pk.offsetHeight;
    pk.style.left = Math.max(8, Math.min(b.left, innerWidth - pk.offsetWidth - 8)) + 'px'; pk.style.top = (b.bottom + 6 + h > innerHeight ? Math.max(8, b.top - h - 6) : b.bottom + 6) + 'px';
    const on = pk.querySelector('.on'); on && on.scrollIntoView({ block: 'nearest' });
  }
  function pickClose() { ps = null; pk.hidden = true; pk.classList.remove('menu'); }
  async function pickRun(i) {
    const it = ps.items[i], c = ps, host = c.node.parentElement.closest('.body,.cell'); pickClose(); let url = it.url;
    if (it.make) { const cur = A.find(A.tree.cur), n = A.addPage(cur ? cur.node : null, c.raw.slice(0, 80)); A.saveTree(); A.renderNav(); url = enc({ p: n.id, l: n.title }); }
    else if (!url) { const pg = await pageData(it.t.p), r = resolve(it.t, pg); url = enc(Object.assign({}, it.t, { l: r.ok ? r.label : it.name })); }
    const r = document.createRange(); r.setStart(c.node, c.start); r.setEnd(c.node, Math.min(c.end, c.node.length)); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    putAtCaret(chipFor(url, 'name') + '\u200b'); host && host.dispatchEvent(new Event('input', { bubbles: true })); later();
  }
  document.addEventListener('input', e => { const t = e.target; if (t.classList && (t.classList.contains('body') || t.classList.contains('cell'))) { pickUpdate(); later(); } });
  document.addEventListener('selectionchange', () => { if (ps && !pickCtx()) pickClose(); });
  document.addEventListener('keydown', e => {
    if (!ps) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); ps.idx = (ps.idx + (e.key === 'ArrowDown' ? 1 : ps.items.length - 1)) % ps.items.length; const bs = [...pk.querySelectorAll('button')]; bs.forEach((b, i) => b.classList.toggle('on', i === ps.idx)); bs[ps.idx].scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); pickRun(ps.idx); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); pickClose(); }
  }, true);
  // Backspace next to a reference removes the whole reference, like any other single character.
  document.addEventListener('keydown', e => {
    if (e.key !== 'Backspace' || ps) return; const s = getSelection(); if (!s.rangeCount || !s.isCollapsed) return; const n = s.anchorNode; if (!n || n.nodeType !== 3 || s.anchorOffset !== 1 || n.textContent[0] !== '\u200b') return;
    const a = n.previousSibling; if (a && a.nodeType === 1 && a.matches('a.xref[contenteditable="false"]')) { e.preventDefault(); const h = a.closest('.body,.cell'); a.remove(); n.deleteData(0, 1); h && h.dispatchEvent(new Event('input', { bubbles: true })); later(); }
  }, true);

  // ---------- start ----------
  const opened = A.onOpen; A.onOpen = () => { opened && opened(); pcache.clear(); hidePrev(); pickClose(); for (const [, b] of bEls) b.remove(); bEls.clear(); flashR = null; if (flashEl) flashEl.hidden = true; setTimeout(() => { badges(); refreshChips(); renderPane(); }, 30); };
  const ready = A.onReady; A.onReady = () => {
    ready && ready();
    Store.get('kv', 'xrefs').then(ix => { if (ix && ix.out && ix.names) { IX = ix; if (A.page) index(A.page); renderPane(); } else build(); }).catch(() => build());
    setTimeout(() => { badges(); refreshChips(); }, 60);
  };
  A.Links = { go, back, forward, copy, copySel, paste, enc, dec, resolve, remap, build, refresh: refreshChips, insert: () => { const h = restoreSel(); if (!h) return A.toast('Click into some text first, then type [[ to pick what to link to.'); document.execCommand('insertText', false, '[['); pickUpdate(); }, pane: () => A.Panes.toggle('refs'), has: () => !!clip, state: () => ({ hist: hist.length, fwd: fwd.length, ix: IX }) };
})();
