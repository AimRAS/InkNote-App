// The Text pane (fonts, exact sizes, alignment, spacing), math as you type, multi-line callouts, and drawing shapes by dragging.
(() => {
  const A = App, $ = s => document.querySelector(s), st = () => A.tree.settings;
  const bodyOf = n => { const e = n && (n.nodeType === 1 ? n : n.parentElement); return e && e.closest ? e.closest('.obj.text > .body, .obj .body[contenteditable]') : null; };

  // ---------- fonts: every font installed on this PC, typed or picked ----------
  const BASE = ['Calibri', 'Segoe UI', 'Arial', 'Times New Roman', 'Georgia', 'Cambria', 'Consolas', 'Ink Free', 'Comic Sans MS', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Courier New', 'Garamond', 'Candara', 'Corbel', 'Constantia', 'Segoe Print', 'Segoe Script', 'Impact'];
  let fonts = BASE.slice(), asked = false;
  async function loadFonts() {
    if (asked) return; asked = true;
    try { if (window.queryLocalFonts) { const l = await window.queryLocalFonts(), s = new Set(); for (const f of l) s.add(f.family); if (s.size) { fonts = [...s].sort((a, b) => a.localeCompare(b)); const sel = $('#fFont'); if (sel) { const v = sel.value; sel.innerHTML = ''; for (const f of fonts) { const o = document.createElement('option'); o.textContent = f; sel.append(o); } sel.value = v; } } } } catch (e) { asked = false; }
  }
  // a small drop-down list under a text field
  let list = null;
  function closeList() { if (list) { list.el.remove(); list = null; } }
  function openList(box, items, pick, style) {
    closeList(); if (!items.length) return; const el = document.createElement('div'); el.className = 'selpop combolist';
    items.slice(0, 400).forEach((t, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'selopt'; b.innerHTML = '<span></span>'; b.firstChild.textContent = t; if (style) b.style.fontFamily = "'" + t + "'"; b.onmousedown = e => e.preventDefault(); b.onclick = () => { pick(t); closeList(); }; b.onpointermove = () => mark(i); el.append(b); });
    document.body.append(el); const r = box.getBoundingClientRect(), below = innerHeight - r.bottom - 10;
    el.style.minWidth = r.width + 'px'; el.style.left = Math.max(8, Math.min(innerWidth - el.offsetWidth - 8, r.left)) + 'px'; el.style.maxHeight = Math.max(140, Math.min(340, below)) + 'px'; el.style.top = r.bottom + 4 + 'px';
    list = { el, box, cur: -1, items: items.slice(0, 400), pick };
  }
  function mark(i) { if (!list) return; list.cur = Math.max(0, Math.min(list.items.length - 1, i)); [...list.el.children].forEach((b, k) => b.classList.toggle('on', k === list.cur)); }
  addEventListener('pointerdown', e => { if (list && !list.el.contains(e.target) && !list.box.contains(e.target)) closeList(); }, true);
  function combo(box, all, apply, style) {
    const inp = box.querySelector('input'), btn = box.querySelector('.cbtn');
    const show = q => { const l = all(), f = q ? l.filter(x => String(x).toLowerCase().includes(q.toLowerCase())) : l; f.sort((a, b) => q ? (String(b).toLowerCase().startsWith(q.toLowerCase()) - String(a).toLowerCase().startsWith(q.toLowerCase())) : 0); openList(box, f, v => { inp.value = v; apply(v); }, style); };
    inp.onfocus = () => { loadFonts().then(() => { if (document.activeElement === inp && style) show(''); }); inp.select(); if (!style) show(''); };
    inp.oninput = () => { show(inp.value.trim()); if (list) mark(0); };
    inp.onkeydown = e => {
      e.stopPropagation();
      if (e.key === 'ArrowDown') { e.preventDefault(); if (!list) show(''); mark((list ? list.cur : -1) + 1); list && list.el.children[list.cur] && list.el.children[list.cur].scrollIntoView({ block: 'nearest' }); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (list) { mark(list.cur - 1); list.el.children[list.cur].scrollIntoView({ block: 'nearest' }); } }
      else if (e.key === 'Enter') { e.preventDefault(); const v = list && list.cur >= 0 ? list.items[list.cur] : inp.value.trim(); if (v !== '') { inp.value = v; apply(v); } closeList(); inp.blur(); }
      else if (e.key === 'Escape') { e.preventDefault(); closeList(); inp.blur(); }
    };
    inp.onblur = () => setTimeout(() => { if (document.activeElement !== inp) closeList(); }, 150);
    btn.onmousedown = e => e.preventDefault(); btn.onclick = () => { if (list && list.box === box) return closeList(); loadFonts().then(() => show('')); };
  }
  combo($('#fFontBox'), () => fonts.slice(), v => { const m = fonts.find(f => f.toLowerCase() === String(v).toLowerCase()) || v; $('#fFontIn').value = m; A.fmt('fontName', m); }, true);
  const SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 60, 72, 96];
  const applySize = v => { const n = parseFloat(String(v).replace(',', '.')); if (!n || n < 1 || n > 600) return A.toast('Type a size between 1 and 600'); $('#fSizeIn').value = n; A.setSize(n + 'pt'); };
  combo($('#fSizeBox'), () => SIZES.slice(), applySize, false);
  // the fields show the font and size where the cursor is
  const blockOf = (n, body) => { let e = n && (n.nodeType === 1 ? n : n.parentElement); while (e && e !== body && !/^(P|DIV|LI|H1|H2|H3|BLOCKQUOTE)$/.test(e.tagName)) e = e.parentElement; return e || body; };
  let rT = 0;
  document.addEventListener('selectionchange', () => { clearTimeout(rT); rT = setTimeout(reflect, 120); });
  function reflect() {
    const s = getSelection(), n = s.rangeCount ? s.getRangeAt(0).startContainer : null, body = bodyOf(n); if (!body) return;
    const e = n.nodeType === 1 ? n : n.parentElement, cs = getComputedStyle(e), b = blockOf(n, body), bs = getComputedStyle(b);
    if (document.activeElement !== $('#fFontIn')) $('#fFontIn').value = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim();
    if (document.activeElement !== $('#fSizeIn')) $('#fSizeIn').value = Math.round(parseFloat(cs.fontSize) * .75 * 10) / 10;
    const al = { left: 'justifyLeft', center: 'justifyCenter', right: 'justifyRight', end: 'justifyRight', justify: 'justifyFull' }[bs.textAlign] || 'start'; if ($('#pAlign').value !== al) $('#pAlign').value = al;
    const lh = b.style.lineHeight || ''; if ($('#pLine').value !== lh && [...$('#pLine').options].some(o => o.value === lh)) $('#pLine').value = lh;
  }

  // ---------- paragraph ----------
  const blocksIn = () => {   // the paragraphs the selection touches (loose lines are made into real paragraphs first)
    const s = getSelection(); if (!s.rangeCount) return []; const r = s.getRangeAt(0), body = bodyOf(r.startContainer); if (!body) return [];
    const pick = (c, o, end) => c === body ? (body.childNodes[end ? Math.max(0, o - 1) : Math.min(o, body.childNodes.length - 1)] || body) : c, n1 = pick(r.startContainer, r.startOffset, false), n2 = pick(r.endContainer, r.endOffset, !r.collapsed);
    // wrapped by hand: the browser's own command would split a line around a fraction
    const BLK = /^(P|DIV|UL|OL|LI|H1|H2|H3|BLOCKQUOTE|TABLE|HR|PRE)$/; let run = [];
    const flush = () => { if (!run.length) return; if (run.some(n => n.nodeType !== 3 || n.data.trim())) { const d = document.createElement('div'); run[0].before(d); run.forEach(n => d.append(n)); } run = []; };
    for (const n of [...body.childNodes]) { if (n.nodeType === 1 && BLK.test(n.tagName)) flush(); else if (n.nodeName === 'BR') { run.push(n); flush(); } else run.push(n); } flush();
    const leaves = [...body.querySelectorAll('p,div,li,h1,h2,h3,blockquote')].filter(b => !b.closest('[contenteditable=false]') && !b.querySelector('p,div,li,h1,h2,h3,blockquote'));
    const b1 = blockOf(n1, body), b2 = blockOf(n2, body), i1 = leaves.indexOf(b1), i2 = leaves.indexOf(b2); if (i1 < 0 && i2 < 0) return leaves.length === 1 ? leaves : [];
    const a = Math.max(0, Math.min(i1 < 0 ? i2 : i1, i2 < 0 ? i1 : i2)), z = Math.max(i1, i2), out = leaves.slice(a, z + 1);
    try { const c = document.createRange(); if (r.collapsed) { c.selectNodeContents(out[0]); c.collapse(false); } else { c.setStart(out[0], 0); c.setEnd(out[out.length - 1], out[out.length - 1].childNodes.length); } s.removeAllRanges(); s.addRange(c); } catch (e) { }
    return out;
  };
  $('#pAlign').onchange = e => A.fmt(() => { const v = { start: '', justifyLeft: 'left', justifyCenter: 'center', justifyRight: 'right', justifyFull: 'justify' }[e.target.value]; blocksIn().forEach(b => { b.style.textAlign = v; }); });
  A.blocksIn = blocksIn;
  $('#pLine').onchange = e => A.fmt(() => blocksIn().forEach(b => { b.style.lineHeight = e.target.value; }));
  $('#pAfter').onchange = e => A.fmt(() => blocksIn().forEach(b => { b.style.marginBottom = +e.target.value ? e.target.value + 'px' : ''; }));
  const caseOf = up => A.fmt(() => { const s = getSelection(); if (!s.rangeCount || s.isCollapsed) return A.toast('Select some text first'); const t = s.toString(); document.execCommand('insertText', false, up ? t.toUpperCase() : t.toLowerCase()); });
  document.querySelectorAll('[data-tx]').forEach(b => {
    b.onmousedown = e => e.preventDefault();
    b.onclick = () => { const k = b.dataset.tx; if (k === 'bigger' || k === 'smaller') { const v = parseFloat($('#fSizeIn').value) || 11, i = SIZES.findIndex(x => x >= v); applySize(k === 'bigger' ? (SIZES.find(x => x > v) || v + 8) : (SIZES[Math.max(0, (i < 0 ? SIZES.length : i) - 1)])); } else if (k === 'upper' || k === 'lower') caseOf(k === 'upper'); else A.fmt(k); };
  });

  // ---------- math as you type ----------
  const SYM = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', omega: 'ω', Delta: 'Δ', Sigma: 'Σ', Omega: 'Ω', Pi: 'Π', Theta: 'Θ', Phi: 'Φ', Gamma: 'Γ', Lambda: 'Λ', inf: '∞', infty: '∞', sum: '∑', prod: '∏', int: '∫', sqrt: '√', pm: '±', times: '×', div: '÷', cdot: '·', neq: '≠', leq: '≤', geq: '≥', approx: '≈', to: '→', deg: '°', partial: '∂', in: '∈', forall: '∀', exists: '∃', therefore: '∴' };
  const OPS = { '->': '→', '<-': '←', '<->': '↔', '=>': '⇒', '<=': '≤', '>=': '≥', '!=': '≠', '+-': '±', '~=': '≈', '...': '…' };
  const unp = s => /^\(.*\)$/.test(s) ? s.slice(1, -1) : s;
  const atom = s => /^(\d+([.,]\d+)?[a-zA-Z]{0,2}|[a-zA-Z]{1,2}\d*|\([^()]*(\([^()]*\)[^()]*)*\)|[α-ωΑ-Ω∞π]\w?)$/.test(s);
  const span = (cls, text) => { const e = document.createElement('span'); e.className = cls; e.textContent = text; return e; };
  function convert(tok) {   // what a typed word becomes, or null
    if (tok[0] === '\\' && SYM[tok.slice(1)]) return [document.createTextNode(SYM[tok.slice(1)])];
    if (OPS[tok]) return [document.createTextNode(OPS[tok])];
    let m = tok.match(/^sqrt\((.+)\)$/); if (m) { const r = span('mroot', ''); r.contentEditable = 'false'; r.dataset.src = tok; r.title = 'Double-click to edit'; r.append('√', span('mrad', m[1])); return [r]; }
    // a fraction: exactly one slash outside brackets, simple things on both sides
    let depth = 0, at = -1, n = 0; for (let i = 0; i < tok.length; i++) { const c = tok[i]; if (c === '(') depth++; else if (c === ')') depth--; else if (c === '/' && !depth) { at = i; n++; } }
    if (n === 1 && at > 0 && at < tok.length - 1) { const a = tok.slice(0, at), b = tok.slice(at + 1); if (atom(a) && atom(b) && !/^[a-zA-Z]{2}$/.test(a + b)) { const f = span('frac', ''); f.contentEditable = 'false'; f.dataset.src = tok; f.title = 'Double-click to edit'; f.append(span('fn', unp(a)), span('fd', unp(b))); return [f]; } }
    m = tok.match(/^(.*[\w)α-ω])\^(-?\w+|\([^()]+\))$/); if (m && m[1].length <= 12) { const s = document.createElement('sup'); s.textContent = unp(m[2]); return [document.createTextNode(m[1]), s]; }
    m = tok.match(/^([a-zA-Zα-ω])_(\w{1,3}|\([^()]+\))$/); if (m) { const s = document.createElement('sub'); s.textContent = unp(m[2]); return [document.createTextNode(m[1]), s]; }
    return null;
  }
  let last = null;   // the newest change, so Backspace can put the typed text back
  document.addEventListener('input', e => {
    const was = last; last = null;
    if (!A.tree || st().mathType === false || e.inputType !== 'insertText' || !/^[\s]$/.test(e.data || '') || !e.target.classList || !e.target.classList.contains('body')) return;
    const s = getSelection(); if (!s.rangeCount || !s.isCollapsed) return; const node = s.anchorNode, off = s.anchorOffset; if (!node || node.nodeType !== 3 || off < 2) return;
    if (node.parentElement.closest('.frac,code,pre,a')) return;
    const text = node.data.slice(0, off - 1), i = Math.max(text.lastIndexOf(' '), text.lastIndexOf(' '), text.lastIndexOf('\n')) + 1, tok = text.slice(i); if (tok.length < 2 || tok.length > 40) return;
    const made = convert(tok); if (!made) return;
    const r = document.createRange(); r.setStart(node, i); r.setEnd(node, off - 1); r.deleteContents(); const frag = document.createDocumentFragment(); made.forEach(x => frag.append(x)); r.insertNode(frag);
    const end = made[made.length - 1], sp = end.nextSibling; const c = document.createRange(); if (sp && sp.nodeType === 3) c.setStart(sp, Math.min(1, sp.length)); else c.setStartAfter(end); c.collapse(true); s.removeAllRanges(); s.addRange(c);
    last = { made, tok, space: sp }; void was;
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Backspace' || !last || !last.made[0].isConnected) return;
    e.preventDefault(); e.stopPropagation(); const { made, tok, space } = last; last = null;
    const t = document.createTextNode(tok + ' '); made[0].before(t); made.forEach(x => x.remove()); if (space && space.nodeType === 3 && /^[\s ]/.test(space.data)) space.deleteData(0, 1);
    const c = document.createRange(); c.setStart(t, t.length); c.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(c);
    const b = bodyOf(t); b && b.dispatchEvent(new Event('input', { bubbles: true }));
  }, true);
  // double-click a fraction or root to get back what was typed, ready to edit
  document.addEventListener('dblclick', e => { const f = e.target.closest && e.target.closest('.body .frac, .body .mroot'); if (!f) return; e.preventDefault(); e.stopPropagation(); const src = f.dataset.src || (f.classList.contains('frac') ? f.children[0].textContent + '/' + f.children[1].textContent : 'sqrt(' + f.lastChild.textContent + ')'), t = document.createTextNode(src), b = bodyOf(f); f.replaceWith(t); const c = document.createRange(); c.selectNodeContents(t); const s = getSelection(); s.removeAllRanges(); s.addRange(c); b && b.dispatchEvent(new Event('input', { bubbles: true })); }, true);
  $('#setMathType').onchange = e => { st().mathType = e.target.checked; A.dirty(); };

  // ---------- pasting text: the words and simple formatting come along, colours and backgrounds from elsewhere do not ----------
  document.addEventListener('paste', e => {
    const body = bodyOf(e.target); if (!body || !e.clipboardData) return; const html = e.clipboardData.getData('text/html'); if (!html || [...e.clipboardData.files].some(f => f.type.startsWith('image/'))) return;
    e.preventDefault(); e.stopPropagation(); const t = document.createElement('template'); t.innerHTML = html.replace(/<!--[\s\S]*?-->/g, '');
    t.content.querySelectorAll('meta,style,script,link,title').forEach(x => x.remove());
    t.content.querySelectorAll('*').forEach(x => { if (x.style) { for (const p of ['background', 'background-color', 'color', 'font-family', 'font-size', 'line-height', 'white-space', 'letter-spacing', 'margin', 'padding', 'border', 'width', 'height', 'position']) x.style.removeProperty(p); if (!x.getAttribute('style')) x.removeAttribute('style'); } const ref = x.tagName === 'A' && x.classList.contains('xref') && x.hasAttribute('data-go'); if (ref) x.className = 'xref'; else if (!/^(frac|fn|fd|mroot|mrad|callout|todo)$/.test(x.className)) x.removeAttribute('class'); for (const a of [...x.attributes]) if (/^(data-|id$|bgcolor$|color$|face$|size$)/i.test(a.name) && !(ref && /^data-(go|m)$/.test(a.name))) x.removeAttribute(a.name); });
    t.content.querySelectorAll('span:not([style]):not([class]),font').forEach(x => x.replaceWith(...x.childNodes));
    document.execCommand('insertHTML', false, t.innerHTML);
  }, true);

  // ---------- callouts hold several lines: Enter adds a line, Enter on an empty line leaves the callout ----------
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return; const s = getSelection(); if (!s.rangeCount) return;
    const n = s.anchorNode, el = n && (n.nodeType === 1 ? n : n.parentElement), co = el && el.closest && el.closest('.callout'); if (!co || !bodyOf(co) || document.querySelector('#slash:not([hidden])')) return;
    e.preventDefault(); e.stopPropagation();
    const r = s.getRangeAt(0), tail = document.createRange(); tail.selectNodeContents(co); tail.setStart(r.endContainer, r.endOffset);
    const atEnd = !tail.toString().replace(/\u200b/g, '').length;
    const before = () => { let c = r.startContainer, o = r.startOffset; if (c.nodeType === 3) { if (c.data.slice(0, o).replace(/\u200b/g, '').length) return null; let p = c.previousSibling; while (!p && c.parentNode !== co && c !== co) { c = c.parentNode; p = c.previousSibling; } return p; } let p = c.childNodes[o - 1] || null; while (!p && c !== co) { p = c.previousSibling; c = c.parentNode; } while (p && p.nodeType === 1 && p.nodeName !== 'BR' && p.lastChild) p = p.lastChild; return p; };
    const pb = r.collapsed && atEnd ? before() : null, emptyLine = !!pb && pb.nodeName === 'BR' && co.textContent.replace(/\u200b/g, '').trim().length > 0;
    if (!e.shiftKey && emptyLine) {   // leave the callout
      let x = pb; const kill = []; while (x && x.nodeName === 'BR') { kill.push(x); x = x.nextSibling; } kill.forEach(k => k.remove());
      let p = co.nextElementSibling; if (!p || p.classList.contains('callout') || p.textContent.trim()) { p = document.createElement('p'); p.innerHTML = '<br>'; co.after(p); }
      const c = document.createRange(); c.setStart(p, 0); c.collapse(true); s.removeAllRanges(); s.addRange(c);
    } else {
      r.deleteContents(); const br = document.createElement('br'); r.insertNode(br);
      if (!br.nextSibling || (br.nextSibling.nodeType === 3 && !br.nextSibling.data.length && !br.nextSibling.nextSibling)) br.after(document.createElement('br'));   // a last line needs a second break to show
      const c = document.createRange(); c.setStartAfter(br); c.collapse(true); s.removeAllRanges(); s.addRange(c);
    }
    const b = bodyOf(co); b && b.dispatchEvent(new Event('input', { bubbles: true }));
  }, true);

  // ---------- shapes: pick one, then drag on the page to draw it at the size you want ----------
  let arm = null;
  A.armShape = (t, btn) => {
    if (arm) { arm.ov.remove(); arm.btn && arm.btn.classList.remove('armed'); removeEventListener('keydown', arm.esc, true); const same = arm.t === t; arm = null; if (same) return; }
    if (!t) return;
    const vp = $('#viewport'), ov = document.createElement('div'); ov.className = 'shapearm'; ov.innerHTML = '<i></i><span>Drag to draw the ' + Shapes.NAMES[t].toLowerCase() + ' · Shift keeps the sides equal · click for the usual size · Esc cancels</span>'; vp.append(ov);
    const esc = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); A.armShape(null); } };
    arm = { t, ov, btn, esc }; btn && btn.classList.add('armed'); addEventListener('keydown', esc, true);
    const down = e => {
      if (!arm || arm.ov !== ov) return removeEventListener('pointerdown', down, true); if (e.button || !ov.contains(e.target)) return; e.preventDefault(); e.stopImmediatePropagation(); try { ov.setPointerCapture(e.pointerId); } catch (_) { }
      const v = vp.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, k = A.cam.s, toW = (x, y) => [(x - v.left - A.cam.x) / k, (y - v.top - A.cam.y) / k]; ov.classList.add('drawing');
      const tt = t, [wx0, wy0] = toW(x0, y0), sh = Shapes.liveStart(tt, wx0, wy0);
      const rect = ev => { let w = Math.abs(ev.clientX - x0), h = Math.abs(ev.clientY - y0); if (ev.shiftKey || ev.ctrlKey) w = h = Math.max(w, h); const x = ev.clientX < x0 ? x0 - w : x0, y = ev.clientY < y0 ? y0 - h : y0, [wx, wy] = toW(x, y); return [wx, wy, w / k, h / k, w, h]; };
      const mv = ev => { const r = rect(ev); Shapes.liveSet(sh, r[0], r[1], Math.max(1 / k, r[2]), Math.max(1 / k, r[3])); };
      const fin = ev => {
        removeEventListener('pointermove', mv, true); removeEventListener('pointerup', fin, true); removeEventListener('pointercancel', fin, true); ev.stopImmediatePropagation(); const r = rect(ev), d = Shapes.defSize(tt); A.armShape(null);
        if (ev.type === 'pointercancel') return Shapes.liveEnd(sh, false);
        if (r[4] < 8 && r[5] < 8) Shapes.liveSet(sh, wx0 - d[0] / k / 2, wy0 - d[1] / k / 2, d[0] / k, d[1] / k); else Shapes.liveSet(sh, r[0], r[1], Math.max(12, r[4]) / k, Math.max(12, r[5]) / k);
        Shapes.liveEnd(sh, true);
      };
      addEventListener('pointermove', mv, true); addEventListener('pointerup', fin, true); addEventListener('pointercancel', fin, true);
    };
    addEventListener('pointerdown', down, true);
  };

  const ready = A.onReady; A.onReady = () => { ready && ready(); $('#setMathType').checked = st().mathType !== false; };
})();
