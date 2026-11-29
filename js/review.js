// Review: who typed what and when, track changes (accept or reject each insertion and deletion), comments on text or on
// any spot of a page, and version history (automatic and named versions you can preview, compare and restore).
//
// How text is marked: every run of typing is wrapped as <span class="au" data-a="author" data-t="time">. While Track
// changes is on, new text is <span class="tins"> and removed text stays as <span class="tdel"> (both with author and time)
// until it is accepted or rejected. Edits go through the browser's own editing commands so Ctrl+Z keeps working as usual.
(() => {
  const A = App, st = () => A.tree.settings, $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const COLORS = ['#2b6fd6', '#c4314b', '#2e8b57', '#b35c00', '#7b3fb2', '#00838f', '#ad1457', '#6b7a00'];
  const RUN = 10 * 60e3;   // typing within ten minutes of a run's start continues that run
  const uidc = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  // ---------- people ----------
  let winName = '';
  try { window.inkNative && window.inkNative.userName && window.inkNative.userName().then(n => { winName = n || ''; const s = A.tree && st(), a = s && authors()[s.me]; if (a && a.name === 'Me' && !s.askedName && winName) { a.name = winName; A.dirty(); } }); } catch (_) { }
  const authors = () => A.tree.authors = A.tree.authors || {};
  function me() {
    const s = st(), a = authors();
    if (!s.me || !a[s.me]) { s.me = 'u' + uidc(); a[s.me] = { name: winName || 'Me', color: COLORS[Object.keys(a).length % COLORS.length] }; paintAuthors(); A.dirty(); }
    return Object.assign({ id: s.me }, a[s.me]);
  }
  const who = id => (authors()[id] || {}).name || 'Someone';
  const colorOf = id => (authors()[id] || {}).color || '#8a8886';
  function paintAuthors() {
    let el = $('#authCss'); if (!el) { el = document.createElement('style'); el.id = 'authCss'; document.head.append(el); }
    el.textContent = Object.entries(authors()).map(([id, a]) => '[data-a="' + id + '"],[data-by="' + id + '"]{--ac:' + a.color + '}').join('');
  }
  // exact date and 24-hour time, e.g. 11 Nov 2026, 19:45 (seconds where it helps tell edits apart)
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], two = n => String(n).padStart(2, '0');
  const stamp = (t, sec) => { if (!t) return ''; const d = new Date(+t); return d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear() + ', ' + two(d.getHours()) + ':' + two(d.getMinutes()) + (sec ? ':' + two(d.getSeconds()) : ''); };
  A.stamp = stamp; A.hhmm = t => { const d = new Date(+t); return two(d.getHours()) + ':' + two(d.getMinutes()); };
  function when(t) { return stamp(t); }
  const full = t => stamp(t, true);
  function askName(first) {
    const cur = me(); document.querySelectorAll('.dlg').forEach(d => d.remove());
    const d = document.createElement('div'); d.className = 'dlg';
    d.innerHTML = '<div class="dcard rvname"><h3>' + (first ? 'Who is writing?' : 'Your name') + '</h3><p>Your name is shown on the text you type, on changes you make while Track changes is on, and on your comments and versions.</p>'
      + '<label>Name <input type="text" maxlength="40"></label><div class="rvcols"></div><div class="row"><span style="flex:1"></span><button class="tbtn pri">Save</button></div></div>';
    const inp = d.querySelector('input'), cols = d.querySelector('.rvcols'); inp.value = cur.name === 'Me' && winName ? winName : cur.name; let col = cur.color;
    for (const c of COLORS) { const b = document.createElement('button'); b.className = 'rvcol' + (c === col ? ' on' : ''); b.style.background = c; b.title = 'Your colour'; b.onclick = () => { col = c; cols.querySelectorAll('.rvcol').forEach(x => x.classList.toggle('on', x === b)); }; cols.append(b); }
    const save = () => { const a = authors()[st().me]; a.name = inp.value.trim() || a.name; a.color = col; st().askedName = 1; paintAuthors(); A.dirty(); A.gone(d, 'out-dlg', () => d.remove()); refresh(); };
    d.querySelector('.pri').onclick = save; inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') save(); };
    d.onclick = e => { if (e.target === d) save(); };
    document.body.append(d); setTimeout(() => { inp.focus(); inp.select(); }, 30);
  }

  // ---------- who made each thing on a page ----------
  let known = new Set();
  const items = p => [...p.strokes, ...p.objs, ...p.shapes, ...(p.conns || [])];
  function stampNew() {   // anything new since the page opened gets your name and the time
    if (!A.page || A.previewing) return; const id = me().id, now = Date.now();
    for (const it of items(A.page)) if (!known.has(it.id)) { known.add(it.id); if (!it.by) { it.by = id; it.at = now; } }
  }
  const stampEdit = o => { o.eby = me().id; o.eat = Date.now(); };

  // ---------- typing ----------
  // InkNote makes these edits itself (rather than through the browser's editing commands, which rewrite marked text in
  // some places) and keeps its own undo history for each text box, so Ctrl+Z and Ctrl+Y step back exactly.
  const objOf = b => { const el = b.closest('.obj.text'); return el && A.page.objs.find(o => o.id === el.dataset.id); };
  const mark = (cls, m, now) => { const s = document.createElement('span'); s.className = cls; s.dataset.a = m; s.dataset.t = now; return s; };
  const edgeSp = t => t.replace(/^ /, ' ').replace(/ $/, ' ');
  const caretTo = (node, off) => { const r = document.createRange(); r.setStart(node, off); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };
  const caretEnd = el => { let t = el; while (t.lastChild) t = t.lastChild; if (t.nodeType === 3) caretTo(t, t.length); else { const r = document.createRange(); r.setStartAfter(el); r.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(r); } };
  function segs(r) {   // the pieces of text a range covers: [text node, start, end]
    const out = [], root = r.commonAncestorContainer;
    if (root.nodeType === 3) { if (r.endOffset > r.startOffset) out.push([root, r.startOffset, r.endOffset]); return out; }
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); for (let t; (t = tw.nextNode());) { if (!r.intersectsNode(t)) continue; const a = t === r.startContainer ? r.startOffset : 0, e = t === r.endContainer ? r.endOffset : t.length; if (e > a) out.push([t, a, e]); }
    return out;
  }
  // Track changes: what is removed stays, struck through, until someone accepts or rejects it. Your own new (not yet
  // accepted) text is simply removed. Returns where the caret should go.
  function markDeleted(b, r, back) {
    const m = me().id, now = Date.now(), list = segs(r), touched = []; let anchor = null;
    for (let [t, a, e] of list) {
      if (e < t.length) t.splitText(e); if (a > 0) t = t.splitText(a);
      const p = t.parentElement;
      if (p.closest('.tdel')) { touched.push(p.closest('.tdel')); continue; }
      const ins = p.closest('.tins');
      if (ins && b.contains(ins) && ins.dataset.a === m) { anchor = anchor || document.createTextNode(''); if (!anchor.parentNode) t.before(anchor); t.remove(); if (!ins.textContent) { if (anchor.parentNode === ins) ins.before(anchor); ins.remove(); } continue; }
      const prev = t.previousSibling, next = t.nextSibling, same = x => x && x.nodeType === 1 && x.classList.contains('tdel') && x.dataset.a === m;
      if (same(prev)) { prev.append(t); touched.push(prev); continue; }
      if (same(next)) { next.prepend(t); next.dataset.t = now; touched.push(next); continue; }
      const d = mark('tdel', m, now); t.before(d); d.append(t); touched.push(d);
    }
    if (touched.length) { const el = back ? touched[0] : touched[touched.length - 1], rr = document.createRange(); if (back) rr.setStartBefore(el); else rr.setStartAfter(el); rr.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(rr); }
    else if (anchor && anchor.parentNode) caretTo(anchor, 0);
    else { r.collapse(back); getSelection().removeAllRanges(); getSelection().addRange(r); }
    return true;
  }
  function stepOutOfDeleted(b) {   // new text never goes inside struck-through text
    const s = getSelection(), n = s.anchorNode, host = n && (n.nodeType === 3 ? n.parentElement : n), del = host && host.closest && host.closest('.tdel');
    if (del && b.contains(del)) { const r = document.createRange(); if (s.anchorOffset === 0 && n === (del.firstChild || del)) r.setStartBefore(del); else r.setStartAfter(del); r.collapse(true); s.removeAllRanges(); s.addRange(r); }
  }
  function insertRun(b, text, track) {
    const sel = getSelection(); if (!sel.rangeCount) return false; const m = me().id, now = Date.now(), cls = track ? 'tins' : 'au';
    let changed = false;
    if (!sel.isCollapsed) { const r = sel.getRangeAt(0); if (track) markDeleted(b, r, false); else { r.deleteContents(); r.collapse(true); } changed = true; }
    if (!changed) {
      const n = sel.anchorNode, run = n && n.nodeType === 3 && b.contains(n) ? n.parentElement.closest('[data-a]') : null;
      if (run && b.contains(run) && run.classList.contains(cls) && run.dataset.a === m && now - (+run.dataset.t || 0) < RUN) return false;   // keep typing into your own run
    }
    stepOutOfDeleted(b);
    const r = getSelection().getRangeAt(0), sp = mark(cls, m, now); sp.textContent = edgeSp(text); r.insertNode(sp); caretEnd(sp); return true;
  }
  function deleteTracked(b, type) {
    const sel = getSelection(); if (!sel.rangeCount) return false;
    if (sel.isCollapsed) {
      const back = /Backward/.test(type), unit = /Word/.test(type) ? 'word' : /Line/.test(type) ? 'lineboundary' : 'character';
      for (let i = 0; i < 60; i++) {   // step over text that is already struck through
        const before = sel.getRangeAt(0).cloneRange(); sel.modify('extend', back ? 'backward' : 'forward', unit);
        if (sel.isCollapsed || (sel.getRangeAt(0).compareBoundaryPoints(Range.START_TO_START, before) === 0 && sel.getRangeAt(0).compareBoundaryPoints(Range.END_TO_END, before) === 0)) return i > 0;   // nothing to strike through here (an empty line): the key works as usual
        const sg = segs(sel.getRangeAt(0)); if (!sg.length) return false;   // only a line break or an empty line: it is simply removed (there are no words to strike through)
        const live = sg.some(([t]) => !t.parentElement.closest('.tdel'));
        if (live) break;
      }
      return markDeleted(b, sel.getRangeAt(0), back);
    }
    if (!segs(sel.getRangeAt(0)).length) return false;   // only empty lines are selected
    return markDeleted(b, sel.getRangeAt(0), true);
  }
  function pasteRun(b, dt, track) {
    const m = me().id, now = Date.now(), cls = track ? 'tins' : 'au', box = document.createElement('div'), html = dt.getData('text/html');
    if (html) {
      const doc = new DOMParser().parseFromString(html, 'text/html'); doc.querySelectorAll('script,style,meta,link,title,iframe,object').forEach(n => n.remove());
      doc.body.querySelectorAll('*').forEach(n => { for (const a of [...n.attributes]) if (/^on|^data-|^id$|^class$/i.test(a.name)) n.removeAttribute(a.name); });
      box.innerHTML = doc.body.innerHTML;
    } else box.innerHTML = esc(dt.getData('text/plain') || '').replace(/\r?\n/g, '<br>');
    const tw = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), ts = []; for (let n; (n = tw.nextNode());) ts.push(n);
    ts.forEach(t => { const w = mark(cls, m, now); t.replaceWith(w); w.append(t); });
    if (!box.childNodes.length) return true;
    const sel = getSelection(); if (!sel.rangeCount) return false;
    if (!sel.isCollapsed) { const r = sel.getRangeAt(0); if (track) markDeleted(b, r, false); else { r.deleteContents(); r.collapse(true); } }
    stepOutOfDeleted(b);
    const last = box.lastChild, f = document.createDocumentFragment(); while (box.firstChild) f.append(box.firstChild);
    getSelection().getRangeAt(0).insertNode(f); caretEnd(last); return true;
  }

  // ---------- undo for text boxes ----------
  const U = new WeakMap(); let kind = 'other';
  function caretOf(b) { const s = getSelection(); if (!s.rangeCount || !b.contains(s.anchorNode)) return null; const r = document.createRange(); r.selectNodeContents(b); try { r.setEnd(s.anchorNode, s.anchorOffset); } catch (_) { return null; } return r.toString().length; }
  function setCaret(b, n) {
    if (n == null) return; const tw = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); let left = n;
    for (let t; (t = tw.nextNode());) { if (left <= t.length) return caretTo(t, left); left -= t.length; }
    const r = document.createRange(); r.selectNodeContents(b); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r);
  }
  const ust = b => { let u = U.get(b); if (!u) U.set(b, u = { u: [], r: [], last: { html: b.innerHTML, caret: caretOf(b) }, t: 0, k: '' }); return u; };
  function record(b) {   // after every change: start a new undo step unless this continues the same burst of typing or deleting
    const u = ust(b), now = Date.now(), html = b.innerHTML; if (html === u.last.html) { kind = 'other'; return; }
    if (kind === 'other' || kind !== u.k || now - u.t > 1500) { u.u.push(u.last); if (u.u.length > 300) u.u.shift(); }
    u.r = []; u.k = kind; u.t = now; u.last = { html, caret: caretOf(b) }; kind = 'other';
  }
  function step(b, back) {
    const u = ust(b), from = back ? u.u : u.r, to = back ? u.r : u.u; if (!from.length) return;
    to.push({ html: b.innerHTML, caret: caretOf(b) }); const s = from.pop(); b.innerHTML = s.html; setCaret(b, s.caret);
    u.last = { html: s.html, caret: s.caret }; u.k = ''; const o = objOf(b); if (o) { o.html = s.html; stampEdit(o); } markChanged(b); A.dirty(); later();
  }
  A.textUndo = (b, back) => step(b, back);
  document.addEventListener('focusin', e => { const b = e.target.closest && e.target.closest('.obj.text > .body'); if (!b) return; const u = ust(b); if (u.last.html !== b.innerHTML) { u.u = []; u.r = []; u.last = { html: b.innerHTML, caret: caretOf(b) }; } });
  document.addEventListener('selectionchange', () => { const a = document.activeElement, b = a && a.closest && a.closest('.obj.text > .body'); if (!b) return; const u = U.get(b); if (u && u.last.html === b.innerHTML) u.last.caret = caretOf(b); });

  document.addEventListener('beforeinput', e => {
    const b = e.target && e.target.closest && e.target.closest('.obj.text > .body'); if (!b || !A.page) return;
    const t = e.inputType;
    if (t === 'historyUndo' || t === 'historyRedo') { e.preventDefault(); step(b, t === 'historyUndo'); return; }
    const o = objOf(b); if (!o) return; kind = /^insertText|^insertReplacementText/.test(t) ? 'type' : /^delete/.test(t) ? 'del' : 'other';
    stampEdit(o); if (o.cover) return; const track = !!st().track, rec = st().record !== false; if (!track && !rec) return;
    let done = false;
    if (t === 'insertText' || t === 'insertReplacementText') { const tx = e.data != null ? e.data : e.dataTransfer && e.dataTransfer.getData('text/plain'); if (tx) done = insertRun(b, tx, track); }
    else if (t === 'insertFromPaste' || t === 'insertFromDrop') { if (e.dataTransfer) done = pasteRun(b, e.dataTransfer, track); }
    else if (track && /^delete/.test(t) && t !== 'deleteByDrag') done = deleteTracked(b, t);
    if (done) { e.preventDefault(); b.dispatchEvent(new Event('input', { bubbles: true })); }
  }, true);
  document.addEventListener('input', e => { const b = e.target && e.target.closest && e.target.closest('.obj.text > .body'); if (b) { record(b); markChanged(b); later(); } }, true);

  // ---------- changes: list, accept, reject ----------
  const markChanged = b => b.parentElement.classList.toggle('chg', !!b.querySelector('.tins,.tdel'));
  function changes() {
    const out = [];
    for (const o of A.page.objs) {
      if (o.type !== 'text') continue; const el = A.objEl(o.id), b = el && el.querySelector('.body'); if (!b) continue;
      if (o.cover) {   // words changed on a PDF: shown as one change, accepted (kept) or rejected (the PDF's own words come back)
        const now = b.textContent.replace(/\u200b/g, '').trim(); if (!o.ok && o.orig != null && now !== String(o.orig).trim()) out.push({ o, b, n: el, kind: 'pdf', a: o.eby || o.by, t: o.eat || o.at || 0, from: o.orig, to: now }); continue;
      }
      b.querySelectorAll('.tins,.tdel').forEach(n => { if (n.parentElement.closest('.tins,.tdel')) return; out.push({ o, b, n, kind: n.classList.contains('tins') ? 'ins' : 'del', a: n.dataset.a, t: +n.dataset.t || 0 }); });
    }
    // things added or removed by Claude, waiting for you to keep or undo them
    const KIND = { text: 'a text box', table: 'a table', image: 'a picture', code: 'a code box' };
    for (const o of A.page.objs) if (o.pend) out.push({ kind: 'add', items: [o], a: o.by, t: o.at || 0, label: KIND[o.type] || 'an item', n: A.objEl(o.id) });
    for (const sh of A.page.shapes || []) if (sh.pend) out.push({ kind: 'add', items: [sh], a: sh.by, t: sh.at || 0, label: 'a shape' + (sh.text ? ' “' + String(sh.text).slice(0, 40) + '”' : ''), w: [sh.x, sh.y, sh.x + sh.w, sh.y + sh.h] });
    const cn = (A.page.conns || []).filter(c => c.pend); if (cn.length) out.push({ kind: 'add', items: cn, a: cn[0].by, t: cn[0].at || 0, label: cn.length > 1 ? cn.length + ' connectors' : 'a connector' });
    const ink = new Map(); for (const st of A.page.strokes) if (st.pend) { if (!ink.has(st.pend)) ink.set(st.pend, []); ink.get(st.pend).push(st); }
    for (const [, list] of ink) { const bb = list.reduce((r, s) => [Math.min(r[0], s.bb[0]), Math.min(r[1], s.bb[1]), Math.max(r[2], s.bb[2]), Math.max(r[3], s.bb[3])], [1e9, 1e9, -1e9, -1e9]); out.push({ kind: 'add', items: list, a: list[0].by, t: list[0].at || 0, label: 'a drawing (' + list.length + (list.length > 1 ? ' strokes)' : ' stroke)'), w: bb }); }
    for (const d of A.page.cdel || []) out.push({ kind: 'cdel', d, a: d.by, t: d.at, label: d.label, w: d.w });
    return out;
  }
  function setHtml(o, b, fn) {   // a change made from the Review pane, undone with Ctrl+Z like any other
    const before = b.innerHTML; fn(); const after = b.innerHTML; if (before === after) return;
    o.html = after; stampEdit(o); markChanged(b);
    const put = h => { const el = A.objEl(o.id), bb = el && el.querySelector('.body'); o.html = h; if (bb) { bb.innerHTML = h; markChanged(bb); } A.dirty(); later(); };
    A.pushUndo(() => put(before), () => put(after)); A.dirty(); later();
  }
  const unwrap = n => { const p = n.parentNode; while (n.firstChild) p.insertBefore(n.firstChild, n); n.remove(); p.normalize && p.normalize(); };
  function resolvePdf(cs, accept) {
    A.txn(() => { for (const c of cs) { if (accept) { c.o.ok = 1; continue; } A.page.objs = A.page.objs.filter(x => x !== c.o); A.page.strokes = A.page.strokes.filter(s => s.id !== c.o.cover); } });
    later();
  }
  function resolveItems(cs, accept) {   // keep or undo things added or removed by Claude
    A.txn(() => {
      for (const c of cs) {
        if (c.kind === 'add') {
          if (accept) { for (const it of c.items) delete it.pend; continue; }
          const ids = new Set(c.items.map(i => i.id)); A.page.objs = A.page.objs.filter(o => !ids.has(o.id)); A.page.shapes = (A.page.shapes || []).filter(o => !ids.has(o.id)); A.page.strokes = A.page.strokes.filter(o => !ids.has(o.id));
          A.page.conns = (A.page.conns || []).filter(o => !ids.has(o.id) && !ids.has(o.a.id) && !ids.has(o.b.id));
        } else if (c.kind === 'cdel') {
          A.page.cdel = (A.page.cdel || []).filter(x => x !== c.d);
          if (!accept) for (const [k, it] of c.d.items) (A.page[k] = A.page[k] || []).push(it);   // bring it back
        }
      }
    });
    later();
  }
  function resolve(c, accept) {
    if (c.kind === 'add' || c.kind === 'cdel') return resolveItems([c], accept);
    if (c.kind === 'pdf') return resolvePdf([c], accept);
    setHtml(c.o, c.b, () => {
      if (c.kind === 'ins') { if (accept) c.n.className = 'au'; else c.n.remove(); }
      else { if (accept) c.n.remove(); else unwrap(c.n); }
    });
  }
  function resolveAll(accept, only) {
    const list = changes().filter(c => !only || c.a === only); if (!list.length) return A.toast('No changes to ' + (accept ? 'accept' : 'reject'));
    const pdf = list.filter(c => c.kind === 'pdf'); if (pdf.length) resolvePdf(pdf, accept);
    const its = list.filter(c => c.kind === 'add' || c.kind === 'cdel'); if (its.length) resolveItems(its, accept);
    const byObj = new Map(); for (const c of list.filter(c => c.kind === 'ins' || c.kind === 'del')) { if (!byObj.has(c.o)) byObj.set(c.o, []); byObj.get(c.o).push(c); }
    const undo = [];
    for (const [o, cs] of byObj) {
      const b = cs[0].b, before = b.innerHTML;
      for (const c of cs) { if (!c.n.isConnected) continue; if (c.kind === 'ins') { if (accept) c.n.className = 'au'; else c.n.remove(); } else { if (accept) c.n.remove(); else unwrap(c.n); } }
      o.html = b.innerHTML; stampEdit(o); markChanged(b); undo.push([o, before, b.innerHTML]);
    }
    const put = k => { for (const u of undo) { const el = A.objEl(u[0].id), bb = el && el.querySelector('.body'); u[0].html = u[k]; if (bb) { bb.innerHTML = u[k]; markChanged(bb); } } A.dirty(); later(); };
    if (undo.length) A.pushUndo(() => put(1), () => put(2)); A.dirty(); later();
    A.toast((accept ? 'Accepted ' : 'Rejected ') + list.length + ' change' + (list.length > 1 ? 's' : ''));
  }
  let curIdx = -1;
  function go(step) {
    const list = changes(); if (!list.length) { A.toast('No changes on this page'); return null; }
    curIdx = ((curIdx + step) % list.length + list.length) % list.length; show(list[curIdx]); return list[curIdx];
  }
  function show(c) {
    if (c.w || !c.n) { const w = c.w || (c.items && c.items[0] && [c.items[0].x || 0, c.items[0].y || 0, (c.items[0].x || 0) + 10, (c.items[0].y || 0) + 10]); if (w) A.centerOn((w[0] + w[2]) / 2, (w[1] + w[3]) / 2); return; }
    const el = A.objEl(c.o.id); if (!el) return; const r = c.n.getBoundingClientRect(), v = $('#viewport').getBoundingClientRect();
    if (r.top < v.top + 40 || r.bottom > v.bottom - 40 || r.left < v.left || r.right > v.right) { const k = A.cam.s; A.centerOn((r.left + r.width / 2 - v.left - A.cam.x) / k, (r.top + r.height / 2 - v.top - A.cam.y) / k); }
    document.querySelectorAll('.rvflash').forEach(n => n.classList.remove('rvflash')); c.n.classList.add('rvflash'); setTimeout(() => c.n.classList.remove('rvflash'), 1600);
  }
  function atCaret() {   // the change the caret is in, or the one picked with Previous/Next
    const s = getSelection(), n = s.anchorNode, el = n && (n.nodeType === 3 ? n.parentElement : n), x = el && el.closest && el.closest('.obj.text .tins,.obj.text .tdel');
    const list = changes(); if (x) return list.find(c => c.n === x); return list[curIdx] || null;
  }
  function one(accept) { const c = atCaret() || go(1); if (!c) return; resolve(c, accept); setTimeout(() => { const l = changes(); if (l.length) { curIdx = Math.min(curIdx, l.length - 1); show(l[Math.max(0, curIdx)]); } }, 0); }

  // ---------- markup ----------
  const MARKUP = [['all', 'All markup'], ['simple', 'Simple markup'], ['none', 'No markup'], ['orig', 'Original']];
  function applyMarkup() {
    const s = st(), m = s.markup || 'all', B = document.body.classList;
    for (const [k] of MARKUP) B.toggle('mk-' + k, k === m);
    B.toggle('mk-auth', !!s.showAuth); B.toggle('mk-nocmt', s.showCmt === false); B.toggle('tracking', !!s.track);
    const sw = pane.querySelector('#rvTrack'); if (sw) sw.checked = !!s.track; const rb = document.getElementById('rbTrack'); if (rb) rb.classList.toggle('on', !!s.track);
    [...document.querySelectorAll('.rvMarkup'), pane.querySelector('.rvMarkup')].forEach(x => { if (x) x.value = m; });
    document.querySelectorAll('.rvAuth').forEach(x => { x.checked = !!s.showAuth; });
  }
  function setTrack(on) {
    const s = st(); s.track = on == null ? !s.track : on; if (s.track && !s.askedName) askName(true);
    applyMarkup(); A.dirty(); A.toast(s.track ? 'Track changes is on: new text is underlined and removed text is struck through' : 'Track changes is off'); refresh();
  }

  // ---------- hover: who typed this ----------
  const tip = document.createElement('div'); tip.id = 'authTip'; tip.hidden = true; document.body.append(tip);
  let tipT = 0, tipFor = null;
  document.addEventListener('pointermove', e => {
    if (!A.tree || e.pointerType === 'pen' || e.buttons || st().authorTip === false || !getSelection().isCollapsed || document.querySelector('#mini:not([hidden]),#cthread:not([hidden]),.menu:not([hidden]),.selpop')) { clearTimeout(tipT); tipFor = null; tip.hidden = true; return; }   // one thing at a time: no card while you select or a bar is open
    const b = e.target.closest && e.target.closest('.obj.text > .body'); const n = b && e.target.closest('[data-a],.cmt');
    if (!b) { clearTimeout(tipT); tipFor = null; if (!tip.hidden) tip.hidden = true; return; }
    if (n === tipFor && !tip.hidden) { place(e); return; }
    tipFor = n; clearTimeout(tipT); tip.hidden = true;
    tipT = setTimeout(() => { const h = tipHtml(b, e.target); if (!h) return; tip.innerHTML = h; tip.hidden = false; place(e); }, 800);
  }, { passive: true });
  const place = e => { const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.min(innerWidth - w - 8, e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 18 + h > innerHeight ? e.clientY - h - 10 : e.clientY + 18) + 'px'; };
  function tipHtml(b, target) {
    if (target.closest('a.xref')) return '';   // references show their own preview
    const o = objOf(b); if (!o) return ''; const rows = [], dot = id => '<i style="background:' + colorOf(id) + '"></i>';
    const ins = target.closest('.tins'), del = target.closest('.tdel'), au = target.closest('.au'), c = target.closest('.cmt');
    if (del) rows.push('<b>' + dot(del.dataset.a) + esc(who(del.dataset.a)) + '</b> deleted this <span>' + esc(when(+del.dataset.t)) + '</span>');
    else if (ins) rows.push('<b>' + dot(ins.dataset.a) + esc(who(ins.dataset.a)) + '</b> inserted this <span>' + esc(when(+ins.dataset.t)) + '</span><small>Not yet accepted</small>');
    else if (au) rows.push('<b>' + dot(au.dataset.a) + esc(who(au.dataset.a)) + '</b> typed this <span>' + esc(when(+au.dataset.t)) + '</span>');
    if (c) { const cm = comments().find(x => x.id === c.dataset.c); if (cm) rows.push('<b>' + dot(cm.by) + esc(who(cm.by)) + '</b> commented: “' + esc(cm.text.slice(0, 80)) + (cm.text.length > 80 ? '…' : '') + '”'); }
    const meta = []; if (o.by) meta.push('Box added by ' + esc(who(o.by)) + ', ' + esc(when(o.at))); if (o.eby) meta.push('last edited by ' + esc(who(o.eby)) + ', ' + esc(when(o.eat)));
    if (!rows.length && !meta.length) return '';
    return rows.join('') + (meta.length ? '<em>' + meta.join(' · ') + '</em>' : '');
  }

  // ---------- comments ----------
  const comments = () => A.page.comments = A.page.comments || [];
  function newComment(at, quiet) {
    if (!at && !quiet && A.commentItems && A.commentItems()) return;   // things are selected: comment on them, right there
    const sel = getSelection(), n = sel.rangeCount && sel.anchorNode, host = n && (n.nodeType === 3 ? n.parentElement : n), b = host && host.closest && host.closest('.obj.text > .body');
    if (!st().askedName) setTimeout(() => askName(true), 50);   // the first time: confirm the name your comments carry
    const c = { id: 'c' + uidc(), by: me().id, at: Date.now(), text: '', replies: [], done: false };
    if (b && !sel.isCollapsed) {
      const o = objOf(b), r = sel.getRangeAt(0), wrap = document.createElement('span'); wrap.className = 'cmt'; wrap.dataset.c = c.id;
      setHtml(o, b, () => { try { r.surroundContents(wrap); } catch (_) { wrap.append(r.extractContents()); r.insertNode(wrap); } });
      c.obj = o.id; c.quote = wrap.textContent.slice(0, 140);
    } else {
      const v = $('#viewport').getBoundingClientRect(), p = at || { x: (v.width / 2 - A.cam.x) / A.cam.s, y: (v.height / 3 - A.cam.y) / A.cam.s }; c.x = p.x; c.y = p.y;
    }
    const list = comments(); A.page.comments = list.concat(c); const after = A.page.comments;
    A.pushUndo(() => { A.page.comments = list; later(); }, () => { A.page.comments = after; later(); });
    if (quiet) { Object.assign(c, quiet); A.dirty(); refresh(); pins(); return c; }
    A.dirty(); openPane('comments'); editing = c.id; refresh(); pins();
  }
  function addComment(c) { const list = comments(); A.page.comments = list.concat(c); const after = A.page.comments; A.pushUndo(() => { A.page.comments = list; later(); pins(); }, () => { A.page.comments = after; later(); pins(); }); A.dirty(); refresh(); pins(); return c; }
  function removeAnchor(c) {
    if (!c.obj) return; const o = A.page.objs.find(x => x.id === c.obj), el = o && A.objEl(o.id), b = el && el.querySelector('.body'), n = b && b.querySelector('.cmt[data-c="' + c.id + '"]');
    if (n) setHtml(o, b, () => unwrap(n));
  }
  function delComment(c) { removeAnchor(c); const before = comments(); A.page.comments = before.filter(x => x !== c); const after = A.page.comments; A.pushUndo(() => { A.page.comments = before; later(); pins(); }, () => { A.page.comments = after; later(); pins(); }); A.dirty(); refresh(); pins(); }
  function markDone(c, done) { c.done = done; const o = c.obj && A.page.objs.find(x => x.id === c.obj), el = o && A.objEl(o.id), n = el && el.querySelector('.cmt[data-c="' + c.id + '"]'); if (n) { n.classList.toggle('done', done); o.html = el.querySelector('.body').innerHTML; } A.dirty(); refresh(); pins(); }
  function showComment(c) {
    if (c.obj) { const el = A.objEl(c.obj), n = el && el.querySelector('.cmt[data-c="' + c.id + '"]'); if (n) { show({ o: { id: c.obj }, n }); return; } }
    if (c.on && A.itemsRect && A.itemsRect(c.on)) { const r = A.itemsRect(c.on); A.centerOn((r[0] + r[2]) / 2, (r[1] + r[3]) / 2); setTimeout(() => A.openThread && A.openThread(c), 60); return; }
    if (c.x != null) { A.centerOn(c.x, c.y); const p = $('#cpins [data-c="' + c.id + '"]'); if (p) { p.classList.add('rvflash'); setTimeout(() => p.classList.remove('rvflash'), 1600); } }
  }
  // pins for comments that are not on text
  const pinBox = document.createElement('div'); pinBox.id = 'cpins';
  function pins() {
    if (!pinBox.isConnected) { const vp = $('#viewport'); vp && vp.append(pinBox); }
    if (!A.page) return; const list = comments().filter(c => (c.x != null || (c.on && c.on.length)) && !c.done && st().showCmt !== false);
    pinBox.innerHTML = '';
    for (const c of list) {
      const p = document.createElement('button'), n = (c.replies || []).length, last = n ? c.replies[n - 1] : c; p.className = 'cpin' + (c.on ? ' on-items' : '') + (c.ai ? ' ai' : ''); p.dataset.c = c.id; p.dataset.by = c.by; p.style.setProperty('--pc', colorOf(last.by));
      p.title = who(c.by) + ': ' + (c.text || 'New comment') + (n ? '\n' + n + (n > 1 ? ' replies' : ' reply') + ' · last from ' + who(last.by) : '') + '\nClick to open';
      p.innerHTML = '<svg viewBox="0 0 20 20"><path d="M4 4h12v9H9l-4 3v-3H4z"/></svg>' + (n ? '<b>' + (n + 1) + '</b>' : '');
      p.onpointerdown = e => e.stopPropagation(); p.onclick = () => { if (A.openThread) A.openThread(c); else { openPane('comments'); focusId = c.id; refresh(); } };
      p.onpointerenter = () => A.threadHover && A.threadHover(c, true); p.onpointerleave = () => A.threadHover && A.threadHover(c, false);
      pinBox.append(p);
    }
    placePins();
  }
  // where a comment's pin sits on screen: beside the top-right corner of the things it is about, or where it was pinned
  function pinAt(c) {
    if (c.on && c.on.length && A.itemsRect) { const r = A.itemsRect(c.on); if (r) { const same = comments().filter(x => x.on && !x.done && x.on.join() === c.on.join()); return [r[2] * A.cam.s + A.cam.x + 6, r[1] * A.cam.s + A.cam.y - 6 + same.indexOf(c) * 30]; } }
    return c.x != null ? [c.x * A.cam.s + A.cam.x - 4, c.y * A.cam.s + A.cam.y - 26] : null;
  }
  function placePins() { for (const p of pinBox.children) { const c = comments().find(x => x.id === p.dataset.c), at = c && pinAt(c); if (!at) { p.style.display = 'none'; continue; } p.style.display = ''; p.style.left = at[0] + 'px'; p.style.top = at[1] + 'px'; } }
  (A.placeHooks = A.placeHooks || []).push(placePins);

  // ---------- the Review pane ----------
  const pane = A.reviewEl = document.createElement('div'); pane.id = 'rvPane'; pane.hidden = true;
  pane.innerHTML = '<div class="rvtop"><label class="rvsw"><input type="checkbox" id="rvTrack"><span></span>Track changes</label><select class="rvMarkup" title="How changes are shown"></select></div>'
    + '<div class="rvtabs"><button data-t="changes">Changes <b></b></button><button data-t="comments">Comments <b></b></button><button data-t="history">History</button></div><div class="rvbody"></div>';
  let tab = 'changes', editing = null, focusId = null;
  pane.querySelectorAll('.rvtabs button').forEach(b => b.onclick = () => { tab = b.dataset.t; refresh(); });
  pane.querySelector('#rvTrack').onchange = e => setTrack(e.target.checked);
  function fillMarkup(s) { s.innerHTML = MARKUP.map(([v, n]) => '<option value="' + v + '">' + n + '</option>').join(''); s.onchange = () => { st().markup = s.value; applyMarkup(); A.dirty(); }; }
  fillMarkup(pane.querySelector('.rvMarkup'));
  function openPane(t) { if (t) tab = t; if (A.Panes && !A.Panes.visible('review')) A.Panes.toggle('review', true); refresh(); }
  const vis = () => A.Panes && A.Panes.visible('review');
  let laterT = 0; function later() { clearTimeout(laterT); laterT = setTimeout(refresh, 250); }
  function refresh() {
    applyMarkup(); if (!A.page) return;
    const cl = changes(), cm = comments(); const tb = pane.querySelectorAll('.rvtabs b'); tb[0].textContent = cl.length || ''; tb[1].textContent = cm.filter(c => !c.done).length || '';
    pane.querySelectorAll('.rvtabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
    if (!vis() || pane.contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA') return;
    const body = pane.querySelector('.rvbody'); body.innerHTML = '';
    if (tab === 'changes') renderChanges(body, cl); else if (tab === 'comments') renderComments(body, cm); else A.History.render(body);
  }
  const head = (id, t, extra) => '<div class="rvh"><i style="background:' + colorOf(id) + '"></i><b>' + esc(who(id)) + '</b><span title="' + esc(full(t)) + '">' + esc(when(t)) + '</span>' + (extra || '') + '</div>';
  function btn(txt, title, fn, cls) { const b = document.createElement('button'); b.className = 'tbtn' + (cls ? ' ' + cls : ''); b.textContent = txt; b.title = title || ''; b.onclick = e => { e.stopPropagation(); fn(); }; return b; }
  function renderChanges(body, list) {
    const bar = document.createElement('div'); bar.className = 'rvbar';
    bar.append(btn('‹', 'Previous change', () => go(-1)), btn('›', 'Next change', () => go(1)), btn('Accept all', 'Accept every change on this page', () => resolveAll(true)), btn('Reject all', 'Reject every change on this page', () => resolveAll(false)));
    const people = [...new Set(list.map(c => c.a))]; if (people.length > 1) bar.append(btn('By person…', 'Accept or reject only one person’s changes', () => { const r = bar.lastChild.getBoundingClientRect(); A.menu(r.left, r.bottom + 4, people.flatMap(p => [{ head: who(p) }, { row: [['Accept all', () => resolveAll(true, p)], ['Reject all', () => resolveAll(false, p)]] }])); }));
    body.append(bar);
    if (!list.length) { body.insertAdjacentHTML('beforeend', '<p class="rvempty">' + (st().track ? 'No changes yet. What you type now is underlined and what you remove is struck through until you accept it.' : 'No tracked changes on this page. Turn on <b>Track changes</b> to mark what you add and remove for review.') + '</p>'); return; }
    list.forEach((c, i) => {
      const it = document.createElement('div'); it.className = 'rvitem ' + c.kind + (i === curIdx ? ' cur' : ''); it.dataset.by = c.a;
      const cut = t => t.length > 120 ? t.slice(0, 120) + '…' : t;
      if (c.kind === 'add' || c.kind === 'cdel') it.innerHTML = head(c.a, c.t) + '<div class="rvtx"><em>' + (c.kind === 'add' ? 'Added' : 'Removed') + '</em> ' + esc(c.label) + '</div>';
      if (c.kind === 'pdf') it.innerHTML = head(c.a, c.t) + '<div class="rvtx"><em>Changed PDF text</em> <del>' + esc(cut(c.from) || '(nothing)') + '</del> → <ins>' + esc(cut(c.to) || '(nothing)') + '</ins></div>';
      const tx = c.kind === 'ins' || c.kind === 'del' ? c.n.textContent.replace(/​/g, '') : ''; if (c.kind === 'ins' || c.kind === 'del') it.innerHTML = head(c.a, c.t) + '<div class="rvtx"><em>' + (c.kind === 'ins' ? 'Inserted' : 'Deleted') + '</em> ' + (c.kind === 'ins' ? '<ins>' : '<del>') + esc(tx.length > 120 ? tx.slice(0, 120) + '…' : tx || '(space)') + (c.kind === 'ins' ? '</ins>' : '</del>') + '</div>';
      const row = document.createElement('div'); row.className = 'rvact'; row.append(btn('✓ Accept', '', () => resolve(c, true)), btn('✕ Reject', '', () => resolve(c, false))); it.append(row);
      it.onclick = () => { curIdx = i; show(c); body.querySelectorAll('.rvitem').forEach(x => x.classList.toggle('cur', x === it)); };
      body.append(it);
    });
  }
  function renderComments(body, list) {
    const bar = document.createElement('div'); bar.className = 'rvbar';
    bar.append(btn('+ New comment', 'Comment on the selected text, or on this spot of the page', () => newComment(), 'pri'));
    const showDone = !!st().cmtDone; const tg = btn(showDone ? 'Hide resolved' : 'Show resolved', '', () => { st().cmtDone = !showDone; A.dirty(); refresh(); }); bar.append(tg); body.append(bar);
    const shown = list.filter(c => showDone || !c.done);
    if (!shown.length) { body.insertAdjacentHTML('beforeend', '<p class="rvempty">No comments' + (list.length ? ' open' : '') + '. Select some text (or nothing, for a note pinned on the page) and press <b>New comment</b>.</p>'); return; }
    for (const c of shown) {
      const it = document.createElement('div'); it.className = 'rvitem cm' + (c.done ? ' done' : '') + (focusId === c.id ? ' cur' : ''); it.dataset.by = c.by;
      it.innerHTML = head(c.by, c.at, c.done ? '<u>Resolved</u>' : '') + (c.quote ? '<div class="rvq">' + esc(c.quote) + '</div>' : c.on ? '<div class="rvq pin">On ' + (c.on.length === 1 ? 'an item' : c.on.length + ' items') + ' on the page</div>' : c.x != null ? '<div class="rvq pin">Pinned on the page</div>' : '');
      const mine = c.by === me().id;
      if (editing === c.id) {
        const ta = document.createElement('textarea'); ta.value = c.text; ta.placeholder = 'Write a comment'; it.append(ta);
        const row = document.createElement('div'); row.className = 'rvact';
        const save = () => { const v = ta.value.trim(); editing = null; if (!v && !c.text) return delComment(c); if (v) { c.text = v; c.edited = c.text && c.at !== Date.now() ? Date.now() : c.edited; } A.dirty(); refresh(); pins(); };
        row.append(btn('Post', '', save, 'pri'), btn('Cancel', '', () => { editing = null; if (!c.text) delComment(c); else refresh(); }));
        ta.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) save(); if (e.key === 'Escape') { editing = null; if (!c.text) delComment(c); else refresh(); } };
        it.append(row); setTimeout(() => ta.focus(), 30);
      } else {
        const p = document.createElement('div'); p.className = 'rvtx'; p.textContent = c.text; it.append(p);
        for (const r of c.replies || []) { const rp = document.createElement('div'); rp.className = 'rvrep'; rp.dataset.by = r.by; rp.innerHTML = head(r.by, r.at); const t = document.createElement('div'); t.className = 'rvtx'; t.textContent = r.text; rp.append(t); it.append(rp); }
        const row = document.createElement('div'); row.className = 'rvact';
        if (!c.done) row.append(btn('Reply', '', () => { const ta = document.createElement('textarea'); ta.placeholder = 'Reply'; row.replaceWith(ta); const go2 = () => { const v = ta.value.trim(); if (v) { (c.replies = c.replies || []).push({ by: me().id, at: Date.now(), text: v }); A.dirty(); } refresh(); }; ta.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go2(); } if (e.key === 'Escape') refresh(); }; ta.onblur = go2; ta.focus(); }));
        row.append(btn(c.done ? 'Reopen' : 'Resolve', '', () => markDone(c, !c.done)));
        if (mine) row.append(btn('Edit', '', () => { editing = c.id; refresh(); }));
        row.append(btn('Delete', '', () => delComment(c)));
        it.append(row);
      }
      it.onclick = e => { if (e.target.closest('button,textarea')) return; focusId = c.id; showComment(c); body.querySelectorAll('.rvitem').forEach(x => x.classList.toggle('cur', x === it)); };
      body.append(it);
    }
    if (focusId) { const f = body.querySelector('.rvitem.cur'); f && f.scrollIntoView({ block: 'nearest' }); }
  }

  // ---------- hooks into the rest of the app ----------
  const dirty = A.dirty; A.dirty = () => { if (A.previewing) return; if (A.page && A.tree) stampNew(); dirty(); if (vis() && tab !== 'history') later(); };
  const opened = A.onOpen; A.onOpen = () => {
    opened && opened(); if (!A.page) return; known = new Set(items(A.page).map(x => x.id)); curIdx = -1; editing = null; focusId = null;
    paintAuthors(); setTimeout(() => { document.getElementById('viewport').querySelectorAll('.obj.text > .body').forEach(markChanged); pins(); refresh(); }, 0);
  };
  const snap = A.pageSnap; A.pageSnap = () => { const j = JSON.parse(snap()); j.comments = A.page.comments || []; return JSON.stringify(j); };
  A.textMenuExtra = el => {
    if (!el.closest('.obj.text')) return [];
    const s = getSelection(), n = s.anchorNode, x = n && (n.nodeType === 3 ? n.parentElement : n), ch = x && x.closest && x.closest('.tins,.tdel'), out = [null, ['New comment', () => newComment()]];
    if (ch) { const c = changes().find(c => c.n === ch); if (c) out.push(['Accept this change', () => resolve(c, true)], ['Reject this change', () => resolve(c, false)]); }
    const o = objOf(el.closest('.obj.text').querySelector('.body')), a = x && x.closest && x.closest('[data-a]');
    if (a) out.push({ head: (a.classList.contains('tdel') ? 'Deleted by ' : a.classList.contains('tins') ? 'Inserted by ' : 'Typed by ') + who(a.dataset.a) + ', ' + when(+a.dataset.t) });
    else if (o && o.by) out.push({ head: 'Added by ' + who(o.by) + ', ' + when(o.at) });
    return out;
  };
  A.itemInfo = it => { if (!it || !it.by) return ''; return 'Added by ' + who(it.by) + ', ' + when(it.at) + (it.eby ? ' · edited by ' + who(it.eby) + ', ' + when(it.eat) : ''); };

  // ---------- edits made by Claude through the connector: always tracked, in Claude's name, typed out where you can see ----------
  const CL = 'claude';
  function ensureClaude() { const a = authors(); if (!a[CL]) { a[CL] = { name: 'Claude', color: '#d97757' }; paintAuthors(); A.dirty(); } return CL; }
  function textMap(b) {   // the visible text of a box (struck-through text left out) and where each piece lives
    const nodes = [], tw = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); let all = '';
    for (let t; (t = tw.nextNode());) { if (t.parentElement.closest('.tdel')) continue; nodes.push([t, all.length]); all += t.nodeValue; }
    return { nodes, all: all.replace(/\u00a0/g, ' ').replace(/\u200b/g, '\u0001') };
  }
  function rangeOf(b, find, nth = 0) {
    const { nodes, all } = textMap(b), needle = String(find).replace(/\u00a0/g, ' '); if (!needle) return null;
    let at = -1, from = 0; for (let k = 0; k <= nth; k++) { at = all.indexOf(needle, from); if (at < 0) return null; from = at + 1; }
    const end = at + needle.length, r = document.createRange();
    const sN = nodes.find(([t, o]) => at >= o && at < o + t.nodeValue.length), eN = nodes.find(([t, o]) => end > o && end <= o + t.nodeValue.length);
    if (!sN || !eN) return null; r.setStart(sN[0], at - sN[1]); r.setEnd(eN[0], end - eN[1]); return r;
  }
  function strike(r, who, now) {
    const out = []; for (let [t, a, e] of segs(r)) {
      if (e < t.length) t.splitText(e); if (a > 0) t = t.splitText(a);
      const p = t.parentElement; if (p.closest('.tdel')) continue;
      const ins = p.closest('.tins'); if (ins && ins.dataset.a === who) { t.remove(); if (!ins.textContent) ins.remove(); continue; }   // Claude's own unaccepted words simply go
      const d = mark('tdel', who, now); t.before(d); d.append(t); out.push(d);
    }
    return out;
  }
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function typeOut(sp, text) {   // shown being written, a few letters at a time
    sp.classList.add('cltyping'); const n = text.length, step = Math.max(1, Math.ceil(n / 60)), wait = Math.min(28, Math.max(6, 1400 / Math.max(1, n / step)));
    for (let i = step; i < n + step; i += step) { sp.textContent = edgeSp(text.slice(0, Math.min(n, i))); await sleep(wait); }
    sp.textContent = edgeSp(text); sp.classList.remove('cltyping');
  }
  function commitBox(o, b, before) {
    const after = b.innerHTML; o.html = after; o.eby = CL; o.eat = Date.now(); markChanged(b);
    const put = h => { const el = A.objEl(o.id), bb = el && el.querySelector('.body'); o.html = h; if (bb) { bb.innerHTML = h; markChanged(bb); } A.dirty(); later(); };
    A.pushUndo(() => put(before), () => put(after)); A.dirty(); later();
  }
  // replace the visible text `find` (or a given range) with `text`, as Claude's tracked change
  async function claudeReplace(o, b, r, text) {
    const who = ensureClaude(), now = Date.now(), before = b.innerHTML;
    const struck = r.collapsed ? [] : strike(r, who, now), sp = mark('tins', who, now);
    if (struck.length) struck[struck.length - 1].after(sp); else { r.collapse(true); r.insertNode(sp); }
    if (text) await typeOut(sp, text); else sp.remove();
    commitBox(o, b, before); return true;
  }
  // write new rich content at the end of a box (or in place of all of it), each new piece marked as Claude's
  async function claudeAppend(o, b, html, replaceAll) {
    const who = ensureClaude(), now = Date.now(), before = b.innerHTML;
    if (replaceAll) { const r = document.createRange(); r.selectNodeContents(b); strike(r, who, now); }
    const box = document.createElement('div'); box.innerHTML = html;
    const tw = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), ts = []; for (let n; (n = tw.nextNode());) ts.push(n);
    ts.forEach(t => { const w = mark('tins', who, now); t.replaceWith(w); w.append(t); });
    for (const el of [...box.childNodes]) { if (el.nodeType === 1) el.classList.add('clnew'); b.append(el); await sleep(110); }
    commitBox(o, b, before); setTimeout(() => b.querySelectorAll('.clnew').forEach(x => x.classList.remove('clnew')), 600); return true;
  }
  // ---------- rewrite a box by changing only what differs (paragraph by paragraph, then word by word) ----------
  const FMT = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', CODE: 'c' }, WRAP = /^(B|STRONG|I|EM|CODE|S|STRIKE|A|U)$/;
  const BLOCK = /^(P|DIV|H[1-6]|PRE|BLOCKQUOTE|TABLE|UL|OL)$/;
  function unitsOf(root, norm) {   // the paragraphs, headings, list items… of a box, in order
    const out = []; let run = [];
    const flush = () => {   // loose text at the top level: put each line in a div of its own (looks the same)
      if (!run.length) return; let cur = [];
      const put = () => { if (cur.length && norm) { const d = document.createElement('div'); cur[0].before(d); cur.forEach(n => d.append(n)); out.push(d); } cur = []; };
      for (const n of run) { if (n.nodeType === 1 && n.tagName === 'BR') { put(); if (norm) n.remove(); } else cur.push(n); } put(); run = [];
    };
    for (const n of [...root.childNodes]) {
      if (n.nodeType === 1 && BLOCK.test(n.tagName)) {
        flush();
        if (n.tagName === 'UL' || n.tagName === 'OL') { for (const li of n.children) if (li.tagName === 'LI') out.push(li); }
        else if (n.tagName === 'DIV' && [...n.children].some(c => BLOCK.test(c.tagName))) out.push(...unitsOf(n, norm));
        else out.push(n);
      } else if (n.nodeType === 3 && !n.nodeValue.trim() && !run.length) continue; else run.push(n);
    }
    flush(); return out;
  }
  const kindOf = u => u.tagName === 'LI' ? 'li:' + u.parentElement.tagName + (u.parentElement.classList.contains('todo') ? 't' : '') : u.tagName === 'DIV' ? 'P' : u.tagName;
  function charMap(u) {   // visible characters of a unit with their formatting; <br> counts as a line break
    const ents = [], ch = []; let n = 0, pre = u.tagName === 'PRE';
    const walk = el => { for (const c of el.childNodes) {
      if (c.nodeType === 3) { const v = c.nodeValue; ents.push([c, n, v.length]); let f = ''; for (let p = c.parentElement; p && p !== u; p = p.parentElement) { const k = FMT[p.tagName]; if (k && !(k === 'c' && pre) && !f.includes(k)) f += k; } for (const x of v) ch.push([x === ' ' ? ' ' : x === '​' ? '\u0001' : x, f]); n += v.length; }
      else if (c.nodeType === 1) { if (c.classList.contains('tdel') || c.classList.contains('cmtpin')) continue; if (c.tagName === 'BR') { ents.push([c, n, 1, 1]); ch.push(['\n', '']); n++; } else if (c.tagName !== 'UL' && c.tagName !== 'OL') walk(c); }
    } };
    walk(u); return { ents, ch, text: ch.map(c => c[0]).join('') };
  }
  function rangeAt(m, s, e, u) {
    const r = document.createRange(), E = m.ents;
    const st = E.find(x => s >= x[1] && s < x[1] + x[2]);
    if (!st) { const l = E[E.length - 1]; if (l) { if (l[3]) r.setStartAfter(l[0]); else r.setStart(l[0], l[2]); } else r.setStart(u, u.childNodes.length); }
    else if (st[3]) r.setStartBefore(st[0]); else r.setStart(st[0], s - st[1]);
    if (e <= s) { r.collapse(true); return r; }
    const en = E.find(x => e > x[1] && e <= x[1] + x[2]); if (en) { if (en[3]) r.setEndAfter(en[0]); else r.setEnd(en[0], e - en[1]); }
    return r;
  }
  function tokens(m) {   // words and the spaces between them, each with its formatting
    const out = [], re = /\s+|[^\s]+/g; let x;
    while ((x = re.exec(m.text))) { const s = x.index, e = s + x[0].length; let k = ''; for (let i = s; i < e; i++) k += m.ch[i][0] === '\u0001' ? '' : m.ch[i][0] + (m.ch[i][1] ? '\u0002' + m.ch[i][1] : ''); out.push({ s, e, k: /^\s+$/.test(x[0]) ? ' ' : k, t: x[0], ch: m.ch.slice(s, e) }); }
    while (out.length && out[0].k === ' ') out.shift(); while (out.length && out[out.length - 1].k === ' ') out.pop();   // spaces at the ends do not count
    return out;
  }
  function lcs(a, b, eq) {   // pairs [i, j] of the longest common run of a and b
    const n = a.length, m = b.length; if (n * m > 4e6) return [];
    const d = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) d[i][j] = eq(a[i], b[j]) ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]);
    const p = []; for (let i = 0, j = 0; i < n && j < m;) { if (eq(a[i], b[j])) { p.push([i, j]); i++; j++; } else if (d[i + 1][j] >= d[i][j + 1]) i++; else j++; }
    return p;
  }
  function fill(sp, chs, pre, newU) {   // put formatted new text in a span (bold, italic, code; line breaks as <br>)
    let i = 0;
    while (i < chs.length) {
      let j = i; while (j < chs.length && chs[j][1] === chs[i][1]) j++;
      const txt = chs.slice(i, j).map(c => c[0]).join('').replace(/\u0001/g, ''), f = chs[i][1]; let host = sp;
      for (const k of f) { const w = document.createElement(k === 'b' ? 'b' : k === 'i' ? 'i' : 'code'); host.append(w); host = w; }
      txt.split('\n').forEach((part, q) => { if (q && !pre) host.append(document.createElement('br')); else if (q) host.append('\n'); if (part) host.append(edgeSp(part)); });
      i = j;
    }
  }
  function liftOut(sp, u, want) {   // a new word should not take on bold/italic it does not have
    for (let p = sp.parentElement; p && p !== u && WRAP.test(p.tagName); p = sp.parentElement) {
      const k = FMT[p.tagName]; if (k && want.includes(k)) break;
      if (sp === p.lastChild) p.after(sp); else if (sp === p.firstChild) p.before(sp); else break;
    }
  }
  async function claudeRewrite(o, b, html) {
    const who = ensureClaude(), now = Date.now(), before = b.innerHTML;
    const tmp = document.createElement('div'); tmp.innerHTML = html;
    const oldU = unitsOf(b, true).filter(u => charMap(u).text.replace(/\u0001/g, '').trim()), newU = unitsOf(tmp, false).filter(u => u.textContent.trim() || u.tagName === 'TABLE');
    const base = b.innerHTML, om = oldU.map(charMap), nm = newU.map(charMap), key = (m, u) => kindOf(u) + '\u0003' + tokens(m).map(t => t.k).join('');
    const pairs = lcs(oldU.map((u, i) => key(om[i], u)), newU.map((u, i) => key(nm[i], u)), (x, y) => x === y);
    const plan = []; let i = 0, j = 0;   // keep / edit / remove / add, in order
    for (const [pi, pj] of pairs.concat([[oldU.length, newU.length]])) {
      while (i < pi && j < pj && kindOf(oldU[i]) === kindOf(newU[j]) && oldU[i].tagName !== 'TABLE') plan.push(['edit', i++, j++]);
      while (i < pi) plan.push(['del', i++]); while (j < pj) plan.push(['add', null, j++]);
      if (pi < oldU.length) plan.push(['keep', i++, j++]);
    }
    const hunksOf = (ot, nt) => {   // word changes inside one paragraph
      const P = lcs(ot, nt, (x, y) => x.k === y.k).concat([[ot.length, nt.length]]), H = []; let a = 0, c = 0;
      for (const [x, y] of P) { if (x > a || y > c) H.push({ s: a < ot.length ? ot[a].s : (ot.length ? ot[ot.length - 1].e : 0), e: x > a ? ot[x - 1].e : (a < ot.length ? ot[a].s : (ot.length ? ot[ot.length - 1].e : 0)), add: nt.slice(c, y).flatMap(t => t.ch) }); a = x + 1; c = y + 1; }
      for (let k = H.length - 1; k > 0; k--) { const g = ot.filter(t => t.s >= H[k - 1].e && t.e <= H[k].s); if (g.length === 1 && g[0].k === ' ') { H[k - 1].e = H[k].e; H[k - 1].add = H[k - 1].add.concat(g[0].ch, H[k].add); H.splice(k, 1); } }   // join changes split by a single space
      return H;
    };
    let total = 0; const jobs = [];
    for (const st of plan) if (st[0] === 'edit') { const H = hunksOf(tokens(om[st[1]]), tokens(nm[st[2]])); total += H.length; jobs.push([st, H]); }
    const animate = total <= 8, typed = [];
    let anchor = null, newList = null;
    const place = (el, nu) => {   // a new paragraph or list item goes after what came before it
      const isLi = nu.tagName === 'LI';
      if (isLi && anchor && anchor.tagName === 'LI' && kindOf(anchor) === kindOf(nu)) { anchor.after(el); }
      else if (isLi && newList && newList.lastElementChild === anchor && kindOf(nu) === 'li:' + newList.tagName + (newList.classList.contains('todo') ? 't' : '')) newList.append(el);
      else {
        let host = el; if (isLi) { newList = document.createElement(nu.parentElement.tagName); if (nu.parentElement.className) newList.className = nu.parentElement.className; newList.append(el); host = newList; }
        const ref = anchor ? (anchor.tagName === 'LI' ? anchor.parentElement : anchor) : null, first = oldU[0] ? (oldU[0].tagName === 'LI' ? oldU[0].parentElement : oldU[0]) : null;
        if (ref) { let top = ref; while (top.parentElement && top.parentElement !== b && !(top.parentElement.tagName === 'DIV' && top.parentElement !== b && BLOCK.test(top.tagName))) top = top.parentElement; ref.after(host); }
        else if (first) first.before(host); else b.append(host);
      }
      anchor = el;
    };
    for (const st of plan) {
      if (st[0] === 'keep') { anchor = oldU[st[1]]; continue; }
      if (st[0] === 'del') { const u = oldU[st[1]], r = document.createRange(); r.selectNodeContents(u); strike(r, who, now); anchor = u; continue; }
      if (st[0] === 'add') {
        const nu = newU[st[2]], el = nu.cloneNode(true), tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), ts = []; for (let t; (t = tw.nextNode());) ts.push(t);
        ts.forEach(t => { const w = mark('tins', who, now); t.replaceWith(w); w.append(t); }); el.classList.add('clnew'); place(el, nu); continue;
      }
      const u = oldU[st[1]], nu = newU[st[2]], H = jobs.find(x => x[0] === st)[1], pre = u.tagName === 'PRE';
      if (u.tagName === 'LI' && u.parentElement.classList.contains('todo')) { if (nu.dataset.done) u.dataset.done = '1'; else delete u.dataset.done; }
      for (let k = H.length - 1; k >= 0; k--) {
        const h = H[k], m = charMap(u), r = rangeAt(m, h.s, h.e, u), struck = h.e > h.s ? strike(r, who, now) : [], sp = mark('tins', who, now);
        if (!h.add.length) continue;
        if (struck.length) struck[struck.length - 1].after(sp); else { r.collapse(true); r.insertNode(sp); }
        const want = h.add.map(c => c[1]).join(''); liftOut(sp, u, want);
        const plain = h.add.every(c => !c[1]) && !h.add.some(c => c[0] === '\n');
        if (animate && plain) typed.push([sp, h.add.map(c => c[0]).join('').replace(/\u0001/g, '')]); else fill(sp, h.add, pre, nu);
      }
      anchor = u;
    }
    for (const [sp, t] of typed) await typeOut(sp, t);
    if (b.innerHTML === base) { b.innerHTML = before; return false; }   // nothing to change (only tidied): leave the box exactly as it was
    commitBox(o, b, before); setTimeout(() => b.querySelectorAll('.clnew').forEach(x => x.classList.remove('clnew')), 600); return true;
  }
  A.Review = { addComment, delComment, markDone, pins, pinAt, placePins, claude: { ensure: ensureClaude, rangeOf, replace: claudeReplace, append: claudeAppend, rewrite: claudeRewrite, textOf: b => textMap(b).all.replace(/\u0001/g, '') }, paintAuthors, me, who, colorOf, when, full, askName, setTrack, applyMarkup, refresh, openPane, newComment, accept: () => one(true), reject: () => one(false), acceptAll: () => resolveAll(true), rejectAll: () => resolveAll(false), next: () => go(1), prev: () => go(-1), changes, comments, MARKUP, fillMarkup, esc };
  // ---------- the Review tab of the toolbar ----------
  const on = (id, fn) => { const b = document.getElementById(id); if (b) { b.addEventListener('mousedown', e => { if (b.tagName === 'BUTTON') e.preventDefault(); }); b.addEventListener('click', fn); } };
  on('rbTrack', () => setTrack()); on('rbPrev', () => go(-1)); on('rbNext', () => go(1)); on('rbAccept', () => one(true)); on('rbReject', () => one(false));
  on('rbAcceptAll', () => resolveAll(true)); on('rbRejectAll', () => resolveAll(false)); on('rbComment', () => newComment());
  on('rbHistory', () => openPane('history')); on('rbPane', () => A.Panes.toggle('review')); on('rbName', () => askName(false));
  on('rbSaveVer', () => { openPane('history'); setTimeout(() => { const b = pane.querySelector('.rvbar .pri'); b && b.click(); }, 260); });
  const sc = document.getElementById('rbShowCmt'); if (sc) sc.onchange = () => { st().showCmt = sc.checked; applyMarkup(); pins(); A.dirty(); };
  const at = document.getElementById('rbAuthTip'); if (at) at.onchange = () => { st().authorTip = at.checked; A.dirty(); };
  const hc = document.getElementById('rbHoverCmt'); if (hc) hc.onchange = () => { st().cmtHover = hc.checked; A.dirty(); };
  document.querySelectorAll('[data-panel=review] .rvMarkup').forEach(fillMarkup);
  document.querySelectorAll('.rvAuth').forEach(x => x.onchange = () => { st().showAuth = x.checked; applyMarkup(); A.dirty(); });

  const ready = A.onReady; A.onReady = () => {
    ready && ready(); paintAuthors(); applyMarkup(); const sc2 = document.getElementById('rbShowCmt'); if (sc2) sc2.checked = st().showCmt !== false; const at2 = document.getElementById('rbAuthTip'); if (at2) at2.checked = st().authorTip !== false; const hc2 = document.getElementById('rbHoverCmt'); if (hc2) hc2.checked = st().cmtHover !== false;
    const s = st(); if (s.markup == null) s.markup = 'all';
  };
})();
