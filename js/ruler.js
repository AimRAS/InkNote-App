// Rulers along the top and left of the page (Shift+R). The selected item's left/right and top/bottom are highlighted on
// them with their exact values, the pointer is tracked, and guides can be dragged out of either ruler (items snap to them).
// Drag from the corner square to move the zero point, double-click it to put it back; click it for all ruler settings.
(() => {
  const A = App, $ = s => document.querySelector(s), vp = $('#viewport');
  const DEF = { on: false, unit: 'px', size: 20, density: 'normal', numbers: true, sel: true, selLines: false, cursor: true, cross: false, guides: true, lockGuides: false, snapGuides: true, origin: 'canvas', ox: 0, oy: 0, guideColor: '#00b4d8', hiColor: '', bg: 'solid', labels: true };
  const S = () => { const s = A.tree.settings; if (!s.ruler) s.ruler = {}; for (const k in DEF) if (s.ruler[k] === undefined) s.ruler[k] = DEF[k]; return s.ruler; };
  const UNITS = { px: [1, 'Pixels'], pt: [72 / 96, 'Points'], mm: [25.4 / 96, 'Millimetres'], cm: [2.54 / 96, 'Centimetres'], in: [1 / 96, 'Inches'] };
  const uf = () => (UNITS[S().unit] || UNITS.px)[0];   // units per world point (a world point is a CSS pixel at 100%)

  // ---------- the parts ----------
  const box = document.createElement('div'); box.id = 'rulers'; box.hidden = true;
  box.innerHTML = '<canvas class="rtop"></canvas><canvas class="rleft"></canvas><div class="rcorner" title="Ruler settings. Drag to move the zero point; double-click to reset it."><svg viewBox="0 0 20 20"><path d="M4 16V4h12" /><path d="M4 8h3M4 12h2M8 4v3M12 4v2"/></svg></div>';
  vp.append(box);
  const [cTop, cLeft] = box.querySelectorAll('canvas'), corner = box.querySelector('.rcorner');
  let raf = 0, cur = null, drag = null, hoverG = null;
  const on = () => !!(A.tree && A.page && S().on);
  const req = () => { if (!raf && on()) raf = requestAnimationFrame(() => { raf = 0; draw(); }); };
  const cam = () => A.cam;
  const sz = () => S().size;

  // the zero point in world coordinates
  function origin() {
    const s = S();
    if (s.origin === 'custom') return [s.ox || 0, s.oy || 0];
    if (s.origin === 'page' && A.page.doc && A.sheets) {
      const L = A.sheets(); if (L.length) { const [cx, cy] = A.toW(vp.clientWidth / 2, vp.clientHeight / 2); const sh = L.find(q => cx >= q.x && cx <= q.x + q.w && cy >= q.y && cy <= q.y + q.h) || L.reduce((b, q) => Math.abs(q.y + q.h / 2 - cy) < Math.abs(b.y + b.h / 2 - cy) ? q : b, L[0]); return [sh.x, sh.y]; }
    }
    return [0, 0];
  }
  // what is selected, as a rectangle on the page
  function selRect() {
    if (!A.page) return null;
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; const g = q => { if (!q) return; a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[2]); d = Math.max(d, q[3]); };
    if (A.sel) {
      for (const s of A.page.strokes) if (A.sel.ids.has(s.id)) { const m = s.mw / 2; g([s.bb[0] - m, s.bb[1] - m, s.bb[2] + m, s.bb[3] + m]); }
      for (const o of A.sel.objs) g(A.objRect(o));
      for (const s of A.page.shapes) if (A.sel.shapes.has(s.id)) g([s.x, s.y, s.x + s.w, s.y + s.h]);
    } else if (A.selObj) g(A.objRect(A.selObj));
    else {
      const ae = document.activeElement, oe = ae && ae.closest && ae.closest('#viewport .obj[data-id]'), o = oe && A.page.objs.find(x => x.id === oe.dataset.id);
      if (o) g(A.objRect(o));
      else if (A.tool === 'shape' && window.Shapes) for (const s of Shapes.selected()) g([s.x, s.y, s.x + s.w, s.y + s.h]);
    }
    return a < c ? [a, b, c, d] : null;
  }
  const nice = v => { const p = Math.pow(10, Math.floor(Math.log10(v))), m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; };
  const fmt = v => { const r = Math.abs(v) < 1e-9 ? 0 : v; const t = Math.abs(r) >= 100 ? r.toFixed(0) : Math.abs(r) >= 10 ? (+r.toFixed(1)).toString() : (+r.toFixed(2)).toString(); return t.replace('-', '−'); };
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const accent = () => S().hiColor || (A.accentFor ? A.accentFor(A.dark).p : css('--p'));
  // rounding while dragging a guide: whole units when zoomed out, tenths when zoomed in
  const qStep = () => { const ppu = cam().s / uf(); return ppu >= 25 ? .1 : ppu >= 2.5 ? 1 : nice(4 / ppu); };

  // ---------- drawing ----------
  function draw() {
    const show = on(); box.hidden = !show; vp.classList.toggle('rulers', show); if (!show) return;
    const s = S(), T = sz(); box.style.setProperty('--rs', T + 'px'); box.classList.toggle('see', s.bg === 'see');
    const W = vp.clientWidth, H = vp.clientHeight, R = selRect(), O = origin();
    axis(cTop, W - T, T, false, O[0], R && s.sel ? [R[0], R[2]] : null);
    axis(cLeft, H - T, T, true, O[1], R && s.sel ? [R[1], R[3]] : null);
  }
  function axis(cv, len, T, vert, o0, band) {
    const dpr = devicePixelRatio || 1, w = vert ? T : len, h = vert ? len : T;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = w + 'px'; cv.style.height = h + 'px'; }
    const c = cv.getContext('2d'), s = S(), k = cam().s, off = vert ? cam().y : cam().x, f = uf();
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h); c._v = vert; c._d = dpr;
    if (vert) c.transform(0, 1, 1, 0, 0, 0);   // the left ruler is the top one mirrored along its diagonal: one drawing routine for both (text is turned upright in txt)
    const L = len, sc = wv => wv * k + off - T;          // world → position along this ruler
    const tx = css('--tx2') || '#999', line = css('--g3') || '#555', acc = accent();
    // ticks
    const ppu = k / f, gap = { low: 110, normal: 72, high: 48 }[s.density] || 72, step = nice(gap / ppu), lead = Math.round(step / Math.pow(10, Math.floor(Math.log10(step) + 1e-9)));
    let sub = lead === 1 ? 10 : lead === 2 ? 4 : 5; while (sub > 1 && step / sub * ppu < 5) sub = sub === 10 ? 5 : sub === 5 ? (lead === 5 ? 1 : 2) : sub === 4 ? 2 : 1;
    const v0 = ((T - off) / k - o0) * f, v1 = ((T + L - off) / k - o0) * f, ms = step / sub;
    // selection band
    let e0 = null, e1 = null;
    if (band) { e0 = sc(band[0]); e1 = sc(band[1]); c.fillStyle = acc; c.globalAlpha = .2; c.fillRect(e0, 0, e1 - e0, T); c.globalAlpha = 1; }
    c.strokeStyle = line; c.lineWidth = 1; c.beginPath();
    c.font = '500 9.5px "Segoe UI",system-ui,sans-serif'; c.textBaseline = 'middle'; c.textAlign = 'left';
    const labels = [];
    for (let i = Math.floor(v0 / ms) - 1, n = 0; i * ms <= v1 + ms && n < 4000; i++, n++) {
      const v = i * ms, x = Math.round(sc(o0 + v / f)) + .5, major = Math.abs(v / step - Math.round(v / step)) < 1e-6, half = sub % 2 === 0 && Math.abs((v / step * 2) - Math.round(v / step * 2)) < 1e-6;
      const th = major ? T * .55 : half ? T * .35 : T * .22; c.moveTo(x, T); c.lineTo(x, T - th);
      if (major && s.numbers) labels.push([x, v]);
    }
    c.stroke();
    c.fillStyle = tx;
    for (const [x, v] of labels) { if (band && x > e0 - 30 && x < e1 + 30 && (Math.abs(x - e0) < 34 || Math.abs(x - e1) < 34)) continue; txt(c, fmt(v), x + 3, T * .36, 'left'); }
    // guides on the ruler
    if (s.guides && A.page.guides) { c.fillStyle = s.guideColor; for (const g of A.page.guides) if ((g.a === 'y') === vert) { const x = sc(g.p); if (x < -6 || x > L + 6) continue; c.beginPath(); c.moveTo(x - 4, T); c.lineTo(x + 4, T); c.lineTo(x, T - 5); c.closePath(); c.fill(); } }
    // selection edges with their values
    if (band) {
      c.strokeStyle = acc; c.lineWidth = 1; c.beginPath(); c.moveTo(Math.round(e0) + .5, 0); c.lineTo(Math.round(e0) + .5, T); c.moveTo(Math.round(e1) - .5, 0); c.lineTo(Math.round(e1) - .5, T); c.stroke();
      if (s.labels) { const a = (band[0] - o0) * f, b = (band[1] - o0) * f; pill(c, e0, T, fmt(a), acc, 'r'); pill(c, e1, T, fmt(b), acc, 'l'); if (e1 - e0 > 90) { c.globalAlpha = .9; pill(c, (e0 + e1) / 2, T, fmt(b - a), acc, 'c', true); c.globalAlpha = 1; } }
    }
    // the pointer
    if (s.cursor && cur) { const x = Math.round((vert ? cur.y : cur.x) - T) + .5; if (x > 0 && x < L) { c.strokeStyle = css('--tx') || '#fff'; c.globalAlpha = .75; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, T); c.stroke(); c.globalAlpha = 1; } }
    // a guide being dragged: its value
    if (drag && drag.g && (drag.g.a === 'y') === vert) pill(c, sc(drag.g.p), T, fmt((drag.g.p - o0) * f), s.guideColor, 'c');
  }
  function pill(c, x, T, t, col, side, soft) {   // a value in a small rounded label, beside x
    c.font = '600 9.5px "Segoe UI",system-ui,sans-serif'; const w = c.measureText(t).width + 8, h = Math.min(14, T - 4), y = (T - h) / 2;
    const x0 = side === 'r' ? x - w - 2 : side === 'l' ? x + 2 : x - w / 2;
    c.fillStyle = soft ? css('--g1') || '#222' : col; c.beginPath(); c.roundRect(x0, y, w, h, h / 2); c.fill();
    if (soft) { c.strokeStyle = col; c.lineWidth = 1; c.stroke(); }
    c.fillStyle = soft ? col : (light(col) ? '#111' : '#fff'); c.textBaseline = 'middle'; txt(c, t, x0 + w / 2, y + h / 2 + .5, 'center'); c.textAlign = 'left';
  }
  // text along the ruler; on the left ruler it is turned to read upwards, like Figma
  const txt = (c, t, x, y, al) => { if (!c._v) { c.textAlign = al; c.fillText(t, x, y); return; } c.save(); c.setTransform(c._d, 0, 0, c._d, 0, 0); c.translate(y, x); c.rotate(-Math.PI / 2); c.textAlign = al === 'left' ? 'right' : al === 'right' ? 'left' : al; c.fillText(t, 0, 0); c.restore(); };
  const light = c => { const m = /^#?([0-9a-f]{6})$/i.exec(c || ''); if (!m) return false; const n = parseInt(m[1], 16); return ((n >> 16) * .299 + ((n >> 8) & 255) * .587 + (n & 255) * .114) > 160; };

  // guides, selection edge lines and the crosshair, on the page itself
  A.liveHooks.push(c => {
    if (!on()) return; const s = S(), k = cam().s, W = vp.clientWidth, H = vp.clientHeight, T = sz();
    if (s.guides && A.page.guides) for (const g of A.page.guides) {
      const p = g.a === 'x' ? g.p * k + cam().x : g.p * k + cam().y; c.save(); c.strokeStyle = s.guideColor; c.lineWidth = g === hoverG || (drag && drag.g === g) ? 2 : 1; c.globalAlpha = s.lockGuides ? .55 : .95; c.setLineDash([]);
      c.beginPath(); if (g.a === 'x') { c.moveTo(Math.round(p) + .5, T); c.lineTo(Math.round(p) + .5, H); } else { c.moveTo(T, Math.round(p) + .5); c.lineTo(W, Math.round(p) + .5); } c.stroke(); c.restore();
    }
    const R = s.selLines && selRect();
    if (R) { c.save(); c.strokeStyle = accent(); c.globalAlpha = .55; c.setLineDash([3, 3]); c.lineWidth = 1; c.beginPath(); for (const x of [R[0], R[2]]) { const X = Math.round(x * k + cam().x) + .5; c.moveTo(X, T); c.lineTo(X, R[1] * k + cam().y); } for (const y of [R[1], R[3]]) { const Y = Math.round(y * k + cam().y) + .5; c.moveTo(T, Y); c.lineTo(R[0] * k + cam().x, Y); } c.stroke(); c.restore(); }
    if (s.cross && cur && !drag) { c.save(); c.strokeStyle = css('--tx2') || '#888'; c.globalAlpha = .4; c.setLineDash([2, 3]); c.beginPath(); c.moveTo(Math.round(cur.x) + .5, T); c.lineTo(Math.round(cur.x) + .5, H); c.moveTo(T, Math.round(cur.y) + .5); c.lineTo(W, Math.round(cur.y) + .5); c.stroke(); c.restore(); }
    if (drag && drag.origin) { c.save(); c.strokeStyle = accent(); c.setLineDash([4, 3]); c.beginPath(); c.moveTo(drag.sx + .5, 0); c.lineTo(drag.sx + .5, H); c.moveTo(0, drag.sy + .5); c.lineTo(W, drag.sy + .5); c.stroke(); c.restore(); }
  });
  // items snap to guides (used by Snapping)
  A.rulerGuides = () => on() && S().guides && S().snapGuides && A.page.guides ? A.page.guides : [];

  // ---------- guides: drag out of a ruler, move, double-click to type a value, right-click for more ----------
  const local = e => { const r = vp.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const guideAt = (x, y) => { if (!on() || !S().guides || !A.page.guides) return null; const k = cam().s, T = sz(); if (x < T || y < T) return null; let best = null, bd = 5; for (const g of A.page.guides) { const d = g.a === 'x' ? Math.abs(g.p * k + cam().x - x) : Math.abs(g.p * k + cam().y - y); if (d < bd) { bd = d; best = g; } } return best; };
  function snapP(g, p) {   // whole units, or an edge or the middle of the selection when close
    const o = origin()[g.a === 'x' ? 0 : 1], f = uf(), q = qStep(), R = selRect(), tol = 6 / cam().s;
    if (R) for (const v of g.a === 'x' ? [R[0], (R[0] + R[2]) / 2, R[2]] : [R[1], (R[1] + R[3]) / 2, R[3]]) if (Math.abs(v - p) < tol) return v;
    return o + Math.round((p - o) * f / q) * q / f;
  }
  function startGuideDrag(e, g, fresh) {
    drag = { g, fresh, moved: false }; e.preventDefault(); e.stopPropagation(); document.body.classList.add(g.a === 'x' ? 'rcol' : 'rrow');
    const mv = ev => { const p = local(ev), k = cam().s, raw = g.a === 'x' ? (p.x - cam().x) / k : (p.y - cam().y) / k; g.p = ev.altKey ? raw : snapP(g, raw); drag.moved = true; drag.over = g.a === 'x' ? p.x < sz() : p.y < sz(); A.invalidateLive(); req(); };
    const up = ev => {
      removeEventListener('pointermove', mv, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); document.body.classList.remove('rcol', 'rrow');
      const p = local(ev), back = g.a === 'x' ? p.x < sz() : p.y < sz();
      if (back || (fresh && !drag.moved)) A.page.guides = A.page.guides.filter(x => x !== g);   // dropped back on the ruler: gone
      if (!A.page.guides.length) delete A.page.guides;
      drag = null; A.dirty(); A.invalidateLive(); req();
    };
    addEventListener('pointermove', mv, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
  }
  function rulerDown(e, a) {   // the top ruler gives a horizontal guide, the left one a vertical guide
    if (e.button || !on()) return; if (!S().guides) { S().guides = true; A.dirty(); }
    if (S().lockGuides) return A.toast && A.toast('Guides are locked. Unlock them in the ruler settings.');
    const p = local(e), k = cam().s, g = { a, p: a === 'x' ? (p.x - cam().x) / k : (p.y - cam().y) / k };
    (A.page.guides = A.page.guides || []).push(g); startGuideDrag(e, g, true);
  }
  addEventListener('pointerdown', e => {   // the rulers and the corner first; then grabbing a guide on the page (mouse, or the pen with the Select tool)
    if (on() && box.contains(e.target)) { e.stopPropagation(); if (e.target === cTop) rulerDown(e, 'y'); else if (e.target === cLeft) rulerDown(e, 'x'); else if (corner.contains(e.target)) cornerDown(e); return; }
    if (!on() || drag || e.button || S().lockGuides || !vp.contains(e.target)) return;
    if (!(e.pointerType === 'mouse' || (e.pointerType === 'pen' && A.tool === 'lasso'))) return;
    const p = local(e), g = guideAt(p.x, p.y); if (g) startGuideDrag(e, g, false);
  }, true);
  vp.addEventListener('pointermove', e => {
    if (!on()) return; const p = local(e); if (e.pointerType !== 'touch') cur = p;
    const g = !drag && e.pointerType === 'mouse' && !S().lockGuides ? guideAt(p.x, p.y) : null;
    if (g !== hoverG) { hoverG = g; vp.style.cursor = g ? (g.a === 'x' ? 'col-resize' : 'row-resize') : ''; A.invalidateLive(); }
    if (S().cross) A.invalidateLive(); req();
  });
  vp.addEventListener('pointerleave', () => { cur = null; if (hoverG) { hoverG = null; vp.style.cursor = ''; } if (on()) { req(); if (S().cross) A.invalidateLive(); } });
  addEventListener('dblclick', e => { if (!on() || !vp.contains(e.target)) return; const p = local(e), g = guideAt(p.x, p.y); if (!g) return; e.preventDefault(); e.stopPropagation(); askPos(g, e.clientX, e.clientY); }, true);
  addEventListener('contextmenu', e => {
    if (!on() || !vp.contains(e.target)) return; const p = local(e), g = guideAt(p.x, p.y); if (!g) return; e.preventDefault(); e.stopPropagation();
    menu(e.clientX, e.clientY, [['Set position…', () => askPos(g, e.clientX, e.clientY)], ['Delete this guide', () => { A.page.guides = A.page.guides.filter(x => x !== g); A.dirty(); A.invalidateLive(); req(); }], ['Delete all guides', clearGuides], [S().lockGuides ? 'Unlock guides' : 'Lock guides', () => { S().lockGuides = !S().lockGuides; A.dirty(); A.invalidateLive(); }], ['Hide guides', () => { S().guides = false; A.dirty(); A.invalidateLive(); req(); }]]);
  }, true);
  const clearGuides = () => { delete A.page.guides; A.dirty(); A.invalidateLive(); req(); };
  function askPos(g, x, y) {   // type the exact place of a guide, in the ruler's unit
    document.querySelectorAll('.rulask').forEach(q => q.remove());
    const o = origin()[g.a === 'x' ? 0 : 1], f = uf(), d = document.createElement('div'); d.className = 'dpop rulask';
    d.innerHTML = '<b></b><div class="row"><input type="text" spellcheck="false"><span></span></div>'; d.querySelector('b').textContent = (g.a === 'x' ? 'Vertical' : 'Horizontal') + ' guide'; d.querySelector('span').textContent = S().unit;
    const i = d.querySelector('input'); i.value = fmt((g.p - o) * f).replace('−', '-'); document.body.append(d);
    d.style.left = Math.min(innerWidth - d.offsetWidth - 8, x + 8) + 'px'; d.style.top = Math.min(innerHeight - d.offsetHeight - 8, y + 8) + 'px'; setTimeout(() => { i.focus(); i.select(); });
    const done = ok => { if (ok) { const t = i.value.replace(/,/g, '.').replace(/[^\d+\-*/().]/g, ''); let v = null; try { v = t && /^[\d+\-*/().]+$/.test(t) ? Function('return (' + t + ')')() : null; } catch (er) { } if (v != null && isFinite(v)) { g.p = o + v / f; A.dirty(); A.invalidateLive(); req(); } } d.remove(); };
    i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); };
    i.onblur = () => done(true);
  }
  function menu(x, y, items) {
    document.querySelectorAll('.rulmenu').forEach(q => q.remove());
    const m = document.createElement('div'); m.className = 'selpop rulmenu';
    for (const [t, fn] of items) { const b = document.createElement('button'); b.className = 'selopt'; b.innerHTML = '<span></span>'; b.firstChild.textContent = t; b.onclick = () => { m.remove(); fn(); }; m.append(b); }
    document.body.append(m); m.style.left = Math.min(innerWidth - m.offsetWidth - 8, x) + 'px'; m.style.top = Math.min(innerHeight - m.offsetHeight - 8, y) + 'px';
    setTimeout(() => addEventListener('pointerdown', function h(ev) { if (!m.contains(ev.target)) { m.remove(); removeEventListener('pointerdown', h, true); } }, true));
  }

  // ---------- the corner: settings, and dragging the zero point ----------
  function cornerDown(e) {
    if (e.button) return; e.preventDefault(); const x0 = e.clientX, y0 = e.clientY; let moved = false;
    const mv = ev => { if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return; moved = true; const p = local(ev); drag = { origin: true, sx: p.x, sy: p.y }; A.invalidateLive(); };
    const up = ev => {
      removeEventListener('pointermove', mv, true); removeEventListener('pointerup', up, true);
      if (moved) { const p = local(ev), [wx, wy] = A.toW(p.x, p.y), s = S(), q = qStep() / uf(); s.origin = 'custom'; s.ox = Math.round(wx / q) * q; s.oy = Math.round(wy / q) * q; A.dirty(); A.toast && A.toast('Zero point moved. Double-click the corner to put it back.'); }
      else options(corner);
      drag = null; A.invalidateLive(); req();
    };
    addEventListener('pointermove', mv, true); addEventListener('pointerup', up, true);
  }
  addEventListener('contextmenu', e => { if (on() && box.contains(e.target)) { e.preventDefault(); e.stopPropagation(); options(corner); } }, true);
  addEventListener('dblclick', e => { if (on() && box.contains(e.target)) { e.preventDefault(); e.stopPropagation(); if (corner.contains(e.target)) resetZero(); } }, true);
  const resetZero = () => { const s = S(); s.origin = A.page.doc ? 'page' : 'canvas'; s.ox = s.oy = 0; A.dirty(); req(); document.querySelectorAll('.rulpop').forEach(q => q.remove()); };

  function options(anchor) {
    if (document.querySelector('.rulpop')) { document.querySelectorAll('.rulpop').forEach(q => q.remove()); return; }
    const c = document.createElement('div'); c.className = 'dpop snappop rulpop'; const st = S(); c.innerHTML = '<h4>Rulers</h4>';
    const ch = () => { A.dirty(); req(); A.invalidateLive(); upd(); };
    const sec = t => { const h = document.createElement('div'); h.className = 'snsec'; h.textContent = t; c.append(h); };
    const tog = (k, t, sub, inv) => { const l = document.createElement('label'); l.className = 'chk'; const i = document.createElement('input'); i.type = 'checkbox'; i.checked = inv ? !st[k] : !!st[k]; i.onchange = () => { st[k] = inv ? !i.checked : i.checked; ch(); }; const s = document.createElement('span'); s.innerHTML = '<b></b><small></small>'; s.firstChild.textContent = t; s.lastChild.textContent = sub || ''; l.append(i, s); c.append(l); return l; };
    const row = (t, el) => { const l = document.createElement('label'); l.className = 'rngrow'; const sp = document.createElement('span'); sp.textContent = t; l.append(sp, el); c.append(l); return l; };
    const select = (k, opts, fn) => { const s = document.createElement('select'); for (const [v, t] of opts) { const o = document.createElement('option'); o.value = v; o.textContent = t; s.append(o); } s.value = String(st[k]); s.onchange = () => { st[k] = /^\d+$/.test(s.value) ? +s.value : s.value; fn && fn(); ch(); }; return s; };
    const color = (k, def) => { const i = document.createElement('input'); i.type = 'color'; i.value = st[k] || def; i.oninput = () => { st[k] = i.value; ch(); }; return i; };
    const btn = (t, fn) => { const b = document.createElement('button'); b.className = 'tbtn'; b.textContent = t; b.onclick = fn; return b; };
    tog('on', 'Show rulers', 'Shift+R');
    sec('Measure');
    row('Units', select('unit', Object.entries(UNITS).map(([k, v]) => [k, v[1]])));
    const zr = row('Zero point', select('origin', [['canvas', 'Canvas'], ['page', 'PDF or Word page in view'], ['custom', 'Custom (drag from the corner)']]));
    const zb = btn('Reset zero point', () => { st.origin = A.page.doc ? 'page' : 'canvas'; st.ox = st.oy = 0; ch(); zr.querySelector('select').value = st.origin; }); c.append(zb); void zr;
    sec('Look');
    row('Size', select('size', [[16, 'Small'], [20, 'Medium'], [26, 'Large']]));
    row('Marks', select('density', [['low', 'Fewer'], ['normal', 'Normal'], ['high', 'More']]));
    row('Background', select('bg', [['solid', 'Solid'], ['see', 'See-through']]));
    tog('numbers', 'Numbers', 'Values beside the long marks');
    sec('Selection and pointer');
    tog('sel', 'Highlight the selection', 'Its width and height shaded on the rulers');
    tog('labels', 'Edge values', 'Exact start, end and size of the selection');
    tog('selLines', 'Edge lines on the page', 'Dashed lines from the selection to the rulers');
    row('Highlight colour', color('hiColor', A.accentFor ? A.accentFor(A.dark).p : '#c9a0e8'));
    const hr = btn('Use the app accent', () => { st.hiColor = ''; ch(); document.querySelectorAll('.rulpop').forEach(q => q.remove()); options(anchor); }); c.append(hr);
    tog('cursor', 'Pointer position', 'A mark that follows the pointer');
    tog('cross', 'Crosshair', 'Faint lines across the page at the pointer');
    sec('Guides');
    tog('guides', 'Show guides', 'Drag from a ruler to add one; drag it back to remove');
    tog('snapGuides', 'Snap to guides', 'Items you move line up with guides');
    tog('lockGuides', 'Lock guides', 'They stay put and cannot be dragged');
    row('Guide colour', color('guideColor', DEF.guideColor));
    const n = (A.page.guides || []).length, cl = btn(n ? 'Delete all ' + n + ' guides' : 'No guides on this page', () => { clearGuides(); cl.textContent = 'No guides on this page'; cl.disabled = true; }); cl.disabled = !n; c.append(cl);
    const foot = document.createElement('div'); foot.className = 'row'; foot.append(btn('Reset settings', () => { const keep = st.on; A.tree.settings.ruler = { on: keep }; S(); ch(); document.querySelectorAll('.rulpop').forEach(q => q.remove()); options(anchor); })); c.append(foot);
    const body = [...c.children].slice(2);
    function upd() { body.forEach(x => { x.style.opacity = st.on ? '' : '.45'; x.style.pointerEvents = st.on ? '' : 'none'; }); syncBtn(); }
    upd(); document.body.append(c);
    const q = anchor.getBoundingClientRect(); c.style.left = Math.max(8, Math.min(innerWidth - c.offsetWidth - 8, q.left)) + 'px'; c.style.top = Math.max(8, Math.min(innerHeight - c.offsetHeight - 8, q.bottom + 6)) + 'px';
    setTimeout(() => addEventListener('pointerdown', function h(ev) { if (!c.isConnected) return removeEventListener('pointerdown', h, true); if (!c.contains(ev.target) && !anchor.contains(ev.target) && !(ev.target.closest && ev.target.closest('.selpop'))) { A.gone ? A.gone(c, 'out-pop', () => c.remove()) : c.remove(); removeEventListener('pointerdown', h, true); } }, true));
  }

  // ---------- on / off ----------
  const syncBtn = () => { const b = $('#rbRuler'); if (b && A.tree) b.classList.toggle('on', !!S().on); };
  function toggle(v) { const s = S(); s.on = v == null ? !s.on : !!v; A.dirty(); syncBtn(); draw(); A.invalidateLive(); A.toast && A.toast(s.on ? 'Rulers on. Drag from a ruler to add a guide; click the corner for settings.' : 'Rulers off'); }
  A.Ruler = { toggle, options: () => options(on() ? corner : ($('#rbRuler') && $('#rbRuler').offsetParent ? $('#rbRuler') : vp)), redraw: req, clearGuides };
  const oc = A.onCam; A.onCam = () => { oc && oc(); req(); };
  const os = A.onObjSel; A.onObjSel = () => { os && os(); req(); };
  const oo = A.onOpen; A.onOpen = () => { oo && oo(); req(); };
  A.placeHooks.push(req);
  addEventListener('pointerup', req, true); addEventListener('keyup', req, true); addEventListener('resize', req);
  if (window.ResizeObserver) new ResizeObserver(req).observe(vp);
  new MutationObserver(req).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
  const ready = A.onReady; A.onReady = () => {
    try { ready && ready(); } catch (e) { console.error(e); }
    const b = $('#rbRuler'); if (b) { b.onclick = () => toggle(); b.oncontextmenu = e => { e.preventDefault(); options(b); }; }
    syncBtn(); draw();
  };
})();
