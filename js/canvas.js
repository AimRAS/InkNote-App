// The page: infinite camera, ink input, eraser, selection, and the objects (text, images, tables, code) on top of it.
(() => {
  const A = App, $ = s => document.querySelector(s);
  const vp = $('#viewport'), lyBox = $('#layers'), tbox = $('#tbox');
  const cv = { bg: $('#cBg'), frz: $('#cFrz'), wet: $('#cWet'), live: $('#cLive') }, cx = {};
  // the two canvases the pen draws on skip the browser's usual frame queue, so ink appears sooner under the nib
  // (Windows shows such canvases as a separate overlay, and only one window may have them: with two pages side by side
  // the second one would turn black or flicker, so then both sides use the usual frame queue.)
  const QK = ['live', 'frz', 'wet']; let quick = !window.INK_SIDE;
  for (const k in cv) cx[k] = cv[k].getContext('2d', quick && QK.includes(k) ? { desynchronized: true } : {});
  A.fastInk = on => {
    on = !!on && !window.INK_SIDE; if (on === quick) return; quick = on;
    for (const k of QK) { const n = cv[k].cloneNode(false); cv[k].replaceWith(n); cv[k] = n; cx[k] = n.getContext('2d', on ? { desynchronized: true } : {}); }
    resize(); A.redraw && A.redraw();
  };
  const cam = A.cam = { x: 48, y: 36, s: 1 }, MINS = 1e-8, MAXS = 1e8;
  let W = 1, H = 1, dpr = 1, raf = 0, lraf = 0, act = null, R = null, hover = null, penUntil = 0, tap = null, lastPT = 'mouse';
  const touches = new Map();
  const toW = A.toW = (x, y) => [(x - cam.x) / cam.s, (y - cam.y) / cam.s];
  const S = () => A.tree.settings;
  A.vw = () => W; A.vh = () => H; A.dpr = () => dpr;
  A.objTypes = {}; A.placeHooks = []; A.liveHooks = [];
  const titlePos = () => A.page.doc ? { x: 0, y: -84, k: 1 } : { x: 0, y: 0, k: 1 };

  // ---------- drawing ----------
  function resize() {
    const r = vp.getBoundingClientRect(); R = null;
    W = Math.max(1, r.width); H = Math.max(1, r.height); dpr = window.devicePixelRatio || 1;
    for (const k in cv) sizeCanvas(cv[k], cx[k]);
    for (const d of LD.values()) for (const k in d.c) sizeCanvas(d.c[k].el, d.c[k].x);
    if (A.page) drawAll();
  }
  function sizeCanvas(el, c) { el.width = Math.round(W * dpr); el.height = Math.round(H * dpr); el.style.width = W + 'px'; el.style.height = H + 'px'; c.setTransform(dpr, 0, 0, dpr, 0, 0); }

  // ---------- layers: each one holds its own shapes, objects and ink, stacked bottom to top ----------
  const LD = new Map();   // layer id -> { el, lo (its objects), c: canvases, made only when the layer needs them }
  const lys = A.layers = () => { const p = A.page; if (!p.layers || !p.layers.length) p.layers = [{ id: 'l' + uid(), name: 'Layer 1', op: 1 }]; return p.layers; };
  const lyById = id => lys().find(l => l.id === id);
  const lyOf = A.lyOf = it => (it.ly && lyById(it.ly)) ? it.ly : lys()[0].id;
  A.curLy = () => { const l = lys(); return l.find(x => x.id === A.page.curLy) || l[l.length - 1]; };
  const lyOk = A.lyOk = it => { const l = lyById(lyOf(it)); return !l.hidden && !l.locked; };   // can be selected, erased or moved
  const lyVis = it => !lyById(lyOf(it)).hidden;
  function syncLayers() {
    const l = lys(), keep = new Set(l.map(x => x.id));
    for (const [id, d] of LD) if (!keep.has(id)) { d.el.remove(); LD.delete(id); }
    for (const ly of l) {
      let d = LD.get(ly.id);
      if (!d) { const el = document.createElement('div'), lo = document.createElement('div'); el.className = 'lyr'; el.dataset.ly = ly.id; lo.className = 'lo'; el.append(lo); d = { el, lo, c: {} }; LD.set(ly.id, d); }
      d.el.hidden = !!ly.hidden; d.el.classList.toggle('locked', !!ly.locked); d.el.style.opacity = ly.op == null || ly.op >= 1 ? '' : ly.op;
      lyBox.append(d.el);
    }
  }
  A.syncLayers = syncLayers;
  function lcv(id, k) {   // a layer's canvas: 's' shapes (under its objects), 'i' ink and 'h' highlighter (over them)
    const d = LD.get(id) || (syncLayers(), LD.get(id)); let c = d.c[k];
    if (!c) {
      const el = document.createElement('canvas'); el.className = 'lc' + k; c = d.c[k] = { el, x: el.getContext('2d') }; sizeCanvas(el, c.x);
      if (k === 's') d.el.prepend(el); else if (k === 'i') d.lo.after(el); else d.el.append(el);
    }
    return c.x;
  }
  // fills (bucket, PDF text covers, underlines) sit under the layer's objects; highlighter is multiplied over everything
  const inkCol = st => st.cv && A.Pdf && A.Pdf.look() ? A.Pdf.mapColor(st.c) : A.vc(st.c);   // covers over PDF words follow the page look
  const inkKey = st => st.b.blend === 'multiply' ? 'h' : st.b.tip === 'fill' ? 's' : 'i';
  const lyInk = st => lcv(lyOf(st), inkKey(st));
  const loOf = o => { const id = lyOf(o); return (LD.get(id) || (syncLayers(), LD.get(id))).lo; };
  A.curOk = () => curOk();
  function curOk() {
    const l = A.curLy(); if (!l.hidden && !l.locked) return true;
    A.toast('"' + l.name + '" is ' + (l.hidden ? 'hidden' : 'locked') + '. Pick another layer or ' + (l.hidden ? 'show' : 'unlock') + ' it in Layers.'); return false;
  }
  new ResizeObserver(resize).observe(vp);

  const invalidate = A.invalidate = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; drawAll(); }); };
  const invalidateLive = A.invalidateLive = () => { if (!lraf) lraf = requestAnimationFrame(() => { lraf = 0; drawLive(); }); };

  function drawAll() {
    if (!A.page) return;
    drawBg();
    const pg = A.page, s = cam.s, L = lys(), M = new Map(L.map(l => [l.id, l])), cur = A.curLy().id;
    for (const it of pg.shapes) if (!it.ly) it.ly = cur;
    for (const it of pg.conns) if (!it.ly) it.ly = cur;
    if (LD.size !== L.length) syncLayers();
    for (const d of LD.values()) for (const k in d.c) d.c[k].x.clearRect(0, 0, W, H);
    for (const ly of L) if (!ly.hidden) {
      const f = it => (M.has(it.ly) ? it.ly : L[0].id) === ly.id;
      if (pg.shapes.some(f) || pg.conns.some(f)) Shapes.draw(lcv(ly.id, 's'), W, H, f);
    }
    for (const st of pg.strokes) {
      if (!st.ly) st.ly = cur;
      const ly = M.get(st.ly) || L[0]; if (ly.hidden) continue;
      const m = st.mw / 2, b = st.bb;
      if ((b[2] + m) * s + cam.x < 0 || (b[0] - m) * s + cam.x > W || (b[3] + m) * s + cam.y < 0 || (b[1] - m) * s + cam.y > H) continue;
      if ((b[2] - b[0] + b[3] - b[1] + st.mw) * s < .3) continue;
      Brush.draw(lcv(ly.id, inkKey(st)), st, s, cam.x, cam.y, W, H, inkCol(st));
    }
    positionObjs(); drawLive();
    const p = s * 100;
    (document.getElementById('zoomLbl') || {}).textContent = (p >= 1e5 || p < .01 ? p.toExponential(1) : p >= 100 ? Math.round(p) : +p.toPrecision(2)) + '%';
  }

  // Sheets of a document-style page (PDF or blank paper), stacked downwards in world units.
  // How a document's sheets are laid out: 'pages' (one below the other with gaps), 'continuous' (joined) or 'two' (side by side).
  A.sheetView = () => { const d = A.page && A.page.doc; return !d ? '' : d.view || (d.cont ? 'continuous' : 'pages'); };
  A.sheets = () => {
    const d = A.page && A.page.doc; if (!d) return []; const v = A.sheetView(), out = []; let y = 0;
    if (v === 'two') { for (let i = 0; i < d.sheets.length; i += 2) { const a = d.sheets[i], b = d.sheets[i + 1]; out.push({ i, x: 0, y, w: a.w, h: a.h, file: a.file, n: a.n }); if (b) out.push({ i: i + 1, x: a.w + 18, y, w: b.w, h: b.h, file: b.file, n: b.n }); y += Math.max(a.h, b ? b.h : 0) + 28; } return out; }
    return d.sheets.map((sh, i) => { const r = { i, x: 0, y, w: sh.w, h: sh.h, file: sh.file, n: sh.n }; y += sh.h + (v === 'continuous' ? 0 : 28); return r; });
  };

  // Canvas layout: ruled, ruled with a margin, grid, dots, crosses, isometric, isometric dots, hexagons, music staves,
  // handwriting guide or Cornell notes. Primary lines repeat every 'size'; 'sub' secondary lines divide each gap ('sub' 1 =
  // primary lines only). 'adapt' keeps the spacing readable at any zoom by merging or adding levels; 'fixed' stays tied
  // to the page like printed paper.
  A.gridOf = () => {
    const g = Object.assign({ size: 120, sub: 5, mode: 'adapt', detail: 14, opP: 100, opS: 60, op: 100, w: 1, color: '' }, S().gridDef, A.page && A.page.grid);
    if (g.major !== undefined && g.sub === undefined) { g.sub = g.major > 1 ? g.major : 1; g.size = g.size * (g.major > 1 ? g.major : 1); }   // settings from version 2.1
    return g;
  };
  function lines(c, t, x0, y0, x1, y1, org) {
    const g = A.gridOf(), sub = Math.max(1, g.sub | 0), f = sub > 1 ? sub : 5, o = org || { x: cam.x, y: cam.y };
    let P = g.size * cam.s;   // primary spacing on screen
    if (g.mode === 'adapt') { const lo = sub > 1 ? g.detail * sub : g.detail * 2.5; while (P < lo) P *= f; while (P >= lo * f) P /= f; }
    else if (P < 2.5) return;
    const s2 = P / sub, showS = sub > 1 && s2 >= 3, col = g.color || (A.dark ? '#8a8784' : '#a8a6a4'), ruledCol = g.color || (A.dark ? '#5c7aa6' : '#7da7dd');
    const base = Math.min(1, (g.op || 100) / 100) * (A.dark ? .5 : .55), aP = Math.min(1, base * g.opP / 100 * 1.6), aS = Math.min(1, base * g.opS / 100);
    c.save(); c.beginPath(); c.rect(x0, y0, x1 - x0, y1 - y0); c.clip();
    const step = showS ? s2 : P, per = showS ? sub : 1, first = (a0, oo) => Math.ceil((a0 - oo) / step), R = v => Math.round(v) + .5;
    const pass = (fn, color) => { for (const prim of [false, true]) { if (!prim && !showS) continue; c.globalAlpha = prim ? aP : aS; c.strokeStyle = c.fillStyle = color; c.lineWidth = g.w * (prim ? 1.25 : 1); c.beginPath(); fn(prim); c.stroke(); if (fn.fill) c.fill(); } };
    const isP = k => ((k % per) + per) % per === 0;
    const hl = prim => { for (let j = first(y0, o.y), y; (y = o.y + j * step) <= y1; j++) if (isP(j) === prim) { c.moveTo(x0, R(y)); c.lineTo(x1, R(y)); } };
    const vl = prim => { for (let k = first(x0, o.x), x; (x = o.x + k * step) <= x1; k++) if (isP(k) === prim) { c.moveTo(R(x), y0); c.lineTo(R(x), y1); } };
    const margin = (fx, color) => { const x = org && org.w ? o.x + org.w * fx : o.x; if (x < x0 || x > x1) return; c.globalAlpha = Math.min(1, aP * 1.4); c.strokeStyle = color; c.lineWidth = g.w * 1.2; c.beginPath(); c.moveTo(R(x), y0); c.lineTo(R(x), y1); c.stroke(); };
    const red = A.dark ? '#c0645f' : '#e0807a';
    if (t === 'lines' || t === 'ruledm' || t === 'cornell') {
      pass(hl, ruledCol);
      if (t === 'ruledm') margin(.12, red);
      if (t === 'cornell') { margin(.28, red); if (org && org.h) { const y = o.y + org.h * .8; if (y > y0 && y < y1) { c.globalAlpha = Math.min(1, aP * 1.4); c.strokeStyle = red; c.beginPath(); c.moveTo(x0, R(y)); c.lineTo(x1, R(y)); c.stroke(); } } }
    } else if (t === 'grid') { pass(p => { hl(p); vl(p); }, col); }
    else if (t === 'dots' || t === 'cross') {
      for (const prim of [false, true]) {
        if (!prim && !showS) continue; c.globalAlpha = Math.min(1, (prim ? aP : aS) * 1.5); c.fillStyle = c.strokeStyle = col; c.lineWidth = g.w; c.beginPath();
        const r = g.w * (prim ? 1.1 : .75), arm = Math.min(step * .25, 5 * g.w);
        for (let j = first(y0, o.y), y; (y = o.y + j * step) <= y1 + 1; j++) for (let k = first(x0, o.x), x; (x = o.x + k * step) <= x1 + 1; k++) {
          if ((isP(j) && isP(k)) !== prim) continue;
          if (t === 'cross' && prim) { c.moveTo(R(x) - arm, R(y)); c.lineTo(R(x) + arm, R(y)); c.moveTo(R(x), R(y) - arm); c.lineTo(R(x), R(y) + arm); } else c.rect(x - r, y - r, r * 2, r * 2);
        }
        if (t === 'cross' && prim) c.stroke(); else c.fill();
      }
    } else if (t === 'iso' || t === 'isodots') {
      const d = step * Math.sqrt(3) / 2, diag = Math.hypot(x1 - x0, y1 - y0) + step * 2;
      if (t === 'isodots') { c.globalAlpha = Math.min(1, aP * 1.3); c.fillStyle = col; c.beginPath(); for (let j = Math.ceil((y0 - o.y) / d), y; (y = o.y + j * d) <= y1 + 1; j++) { const sh = (j & 1) ? step / 2 : 0; for (let k = Math.ceil((x0 - o.x - sh) / step), x; (x = o.x + sh + k * step) <= x1 + 1; k++) c.rect(x - g.w, y - g.w, g.w * 2, g.w * 2); } c.fill(); }
      else for (const ang of [0, Math.PI / 3, 2 * Math.PI / 3]) {
        const nx = -Math.sin(ang), ny = Math.cos(ang), ux = Math.cos(ang), uy = Math.sin(ang), pr = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => ((x - o.x) * nx + (y - o.y) * ny) / d);
        c.globalAlpha = aP * .8; c.strokeStyle = col; c.lineWidth = g.w; c.beginPath();
        for (let k = Math.ceil(Math.min(...pr)); k <= Math.floor(Math.max(...pr)); k++) { const px = o.x + nx * k * d, py = o.y + ny * k * d, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, tt = (cx - px) * ux + (cy - py) * uy; c.moveTo(px + ux * (tt - diag), py + uy * (tt - diag)); c.lineTo(px + ux * (tt + diag), py + uy * (tt + diag)); }
        c.stroke();
      }
    } else if (t === 'hex') {
      const r = step / 2, w = r * 1.5, h = r * Math.sqrt(3); c.globalAlpha = aP * .8; c.strokeStyle = col; c.lineWidth = g.w; c.beginPath();
      for (let i = Math.floor((x0 - o.x) / w) - 1, x; (x = o.x + i * w) <= x1 + r; i++) for (let j = Math.floor((y0 - o.y) / h) - 1, y; (y = o.y + j * h + ((i & 1) ? h / 2 : 0)) <= y1 + h; j++) {
        for (let q = 0; q <= 6; q++) { const a = q * Math.PI / 3, px = x + r * Math.cos(a), py = y + r * Math.sin(a); if (q) c.lineTo(px, py); else c.moveTo(px, py); }
      }
      c.stroke();
    } else if (t === 'staff' || t === 'calli') {
      const G = P, parts = t === 'staff' ? [0, .1, .2, .3, .4].map(v => [v + .3, 1, 0]) : [[.25, 0, 0], [.45, 0, 1], [.65, 1, 0], [.85, 0, 0]];   // [where in the group, strong, dashed]
      if (G * .1 >= 2) for (let j = Math.floor((y0 - o.y) / G), gy; (gy = o.y + j * G) <= y1; j++) for (const [v, strong, dash] of parts) {
        const y = R(gy + v * G); if (y < y0 || y > y1) continue; c.globalAlpha = strong ? aP : aS * 1.3; c.strokeStyle = t === 'calli' && strong ? ruledCol : col; c.lineWidth = g.w * (strong ? 1.2 : 1); c.setLineDash(dash ? [4, 4] : []); c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke();
      }
      c.setLineDash([]);
    }
    c.restore();
  }
  function drawBg() {
    const c = cx.bg, t = A.page.bg; c.clearRect(0, 0, W, H);
    if (!A.page.doc) { vp.style.background = A.pageColor(A.page.color); if (t && t !== 'none') lines(c, t, 0, 0, W, H); return; }
    vp.style.background = A.themeDark ? '#141413' : '#e6e4e2';
    const all = A.sheets(), cont = A.sheetView() === 'continuous';
    const L = A.Pdf && A.Pdf.look(), fill = sh => (sh.file || A.page.doc.word) && L ? L.bg : A.pageColor(A.page.color);
    if (cont && all.length) {   // one shadow around the joined pages, following their own widths
      c.beginPath(); for (const s of all) c.rect(s.x * cam.s + cam.x, s.y * cam.s + cam.y, s.w * cam.s, s.h * cam.s + .5);
      c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 14; c.shadowOffsetY = 3; c.fillStyle = fill(all[0]); c.fill(); c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetY = 0;
    }
    for (const sh of all) {
      const x = sh.x * cam.s + cam.x, y = sh.y * cam.s + cam.y, w = sh.w * cam.s, h = sh.h * cam.s;
      if (x > W || y > H || x + w < 0 || y + h < 0) continue;
      if (!cont) { c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 14; c.shadowOffsetY = 3; }
      c.fillStyle = fill(sh); c.fillRect(x, y, w, h); c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetY = 0;

      if (sh.file) A.Pdf && A.Pdf.paint(c, sh, x, y, w, h);
      if (t && t !== 'none' && A.page.pdfGrid !== 'canvas') lines(c, t, Math.max(0, x), Math.max(0, y), Math.min(W, x + w), Math.min(H, y + h), { x, y, w, h });   // lines over each page, starting at its corner
    }
    if (t && t !== 'none' && A.page.pdfGrid === 'canvas') lines(c, t, 0, 0, W, H);   // one grid across the whole canvas, pages included
    if (cont) { c.fillStyle = 'rgba(0,0,0,.14)'; for (const sh of all) if (sh.i) { const y = sh.y * cam.s + cam.y; if (y > -2 && y < H + 2) c.fillRect(sh.x * cam.s + cam.x, y - .5, sh.w * cam.s, 1); } }   // a fine line where pages meet
  }

  // ---------- selection (ink, objects and shapes together) ----------
  const newSel = () => ({ ids: new Set(), objs: new Set(), shapes: new Set() });
  const selCount = s => s ? s.ids.size + s.objs.size + s.shapes.size : 0;
  const objRect = A.objRect = o => { const el = objEl(o.id); return [o.x, o.y, o.x + (el ? el.offsetWidth : 60) * o.k, o.y + (el ? el.offsetHeight : 30) * o.k]; };
  function selBounds() {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; const g = (x0, y0, x1, y1) => { a = Math.min(a, x0); b = Math.min(b, y0); c = Math.max(c, x1); d = Math.max(d, y1); };
    for (const st of A.page.strokes) if (A.sel.ids.has(st.id)) { const m = st.mw / 2; g(st.bb[0] - m, st.bb[1] - m, st.bb[2] + m, st.bb[3] + m); }
    for (const o of A.sel.objs) g(...objRect(o));
    for (const s of A.page.shapes) if (A.sel.shapes.has(s.id)) g(s.x, s.y, s.x + s.w, s.y + s.h);
    return [a, b, c, d];
  }
  const selScreen = () => { const b = selBounds(); return [b[0] * cam.s + cam.x - 6, b[1] * cam.s + cam.y - 6, b[2] * cam.s + cam.x + 6, b[3] * cam.s + cam.y + 6]; };
  const markSel = () => { for (const el of vp.querySelectorAll('#tbox > [data-id], .lo > [data-id]')) { const id = el.dataset.id; el.classList.toggle('sel', (!!A.selObj && A.selObj.id === id) || (!!A.sel && [...A.sel.objs].some(o => o.id === id))); } };
  function setSel(s) { A.sel = selCount(s) ? s : null; markSel(); return A.sel; }

  // The stroke being drawn. Opaque pens draw only the newest part each time: the settled part is added once to a second
  // canvas underneath, so the work per update stays small however long the stroke gets. The predicted next few
  // points (from Windows Ink) are drawn ahead of the nib and replaced as the real points arrive.
  function drawStroke(c) {
    const a = act, st = a.st, col = A.vc(st.c), n = st.pts.length >> 2, lv = S().smoothInk == null ? 1 : +S().smoothInk;
    let tail = st.pts;
    if (!a.snap && !st.b.stamp && st.b.op >= .99) {
      const stable = n - ((lv > 1 ? 6 : lv ? 2 : 0) * 3 + 3); a.fz = a.fz || 0;
      if (stable - a.fz >= 6) { Brush.draw(cx.frz, { ...st, pts: st.pts.slice(Math.max(0, a.fz - 2) * 4, stable * 4) }, cam.s, cam.x, cam.y, W, H, col); a.fz = stable; }
      if (a.fz) tail = st.pts.slice(Math.max(0, a.fz - 3) * 4);
    } else if (a.fz) { cx.frz.clearRect(0, 0, W, H); a.fz = 0; }
    if (a.pred && a.pred.length && !a.snap && n) { tail = tail.slice(); const w = st.pts[n * 4 - 2], o = st.pts[n * 4 - 1]; for (const q of a.pred) tail.push((q[0] - cam.x) / cam.s, (q[1] - cam.y) / cam.s, w, o); }
    Brush.draw(c, tail === st.pts ? st : { ...st, pts: tail }, cam.s, cam.x, cam.y, W, H, col);
    return tail;
  }
  // The wet end of the stroke has a canvas to itself. Each pen report clears and redraws only the small patch around the
  // newest points, so nothing else on the page (selection, handles, guides) is repainted while you write.
  let wetR = null;
  function clearWet() { if (wetR) { cx.wet.clearRect(0, 0, W, H); wetR = null; } }
  function drawWet() {
    const c = cx.wet; if (wetR) c.clearRect(wetR[0], wetR[1], wetR[2], wetR[3]);
    const t = drawStroke(c); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, mw = 0;
    for (let i = 0; i < t.length; i += 4) { const x = t[i] * cam.s + cam.x, y = t[i + 1] * cam.s + cam.y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (t[i + 2] > mw) mw = t[i + 2]; }
    const pad = mw * cam.s * 1.6 + 12; wetR = t.length ? [Math.floor(x0 - pad), Math.floor(y0 - pad), Math.ceil(x1 - x0 + pad * 2) + 1, Math.ceil(y1 - y0 + pad * 2) + 1] : null;
  }
  function drawLive() {
    const c = cx.live; c.clearRect(0, 0, W, H); if (!A.page) return;
    if (act && act.type === 'stroke') { if (act.fade) drawStroke(c); else drawWet(); } else clearWet();
    const acc = A.accentFor(A.dark).p;
    c.lineWidth = 1.2; c.strokeStyle = acc; c.fillStyle = '#fff';
    if (act && act.type === 'lasso') {
      const p = act.pts; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(p[0] * cam.s + cam.x, p[1] * cam.s + cam.y);
      for (let i = 2; i < p.length; i += 2) c.lineTo(p[i] * cam.s + cam.x, p[i + 1] * cam.s + cam.y);
      c.stroke(); c.setLineDash([]);
    }
    if (act && act.type === 'marq' && act.on) {
      const x = Math.min(act.x0, act.x1) * cam.s + cam.x, y = Math.min(act.y0, act.y1) * cam.s + cam.y, w = Math.abs(act.x1 - act.x0) * cam.s, h = Math.abs(act.y1 - act.y0) * cam.s;
      c.fillStyle = acc; c.globalAlpha = .12; c.fillRect(x, y, w, h); c.globalAlpha = 1; c.strokeRect(x, y, w, h); c.fillStyle = '#fff';
    }
    if (A.sel) {
      const b = selScreen(); c.setLineDash([5, 4]); c.beginPath(); c.roundRect(b[0], b[1], b[2] - b[0], b[3] - b[1], 6); c.stroke(); c.setLineDash([]);
      c.beginPath(); c.arc(b[2], b[3], 6, 0, 7); c.fill(); c.stroke();
    }
    if (A.tool === 'gap' && ((act && act.type === 'gap') || (hover && !act))) {
      const g = act && act.type === 'gap' ? act : null, m = S().gapDir || 'auto';
      c.save(); c.setLineDash([6, 4]); c.strokeStyle = acc; c.fillStyle = acc;
      const hl = y => { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }, vl = x => { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); };
      if (g && g.ax) {
        const Y = g.ax === 'y', L = Y ? g.y0 * cam.s + cam.y : g.x0 * cam.s + cam.x, d = g.d * cam.s;
        c.globalAlpha = .1; if (Y) c.fillRect(0, Math.min(L, L + d), W, Math.abs(d)); else c.fillRect(Math.min(L, L + d), 0, Math.abs(d), H);
        c.globalAlpha = 1; if (Y) { hl(L); hl(L + d); } else { vl(L); vl(L + d); }
      } else {
        const hx = g ? g.px : hover.x, hy = g ? g.py : hover.y; c.globalAlpha = .55;
        if (m !== 'h') hl(hy); if (m !== 'v') vl(hx);
      }
      c.restore();
    }
    Shapes.overlay(c);
    drawFades(c);
    for (const f of A.liveHooks) f(c);
    if (hover && !act && A.tool === 'eraser') { const r = S().eraserSize / 2; c.strokeStyle = A.dark ? 'rgba(255,255,255,.5)' : 'rgba(0,0,0,.45)'; c.beginPath(); c.arc(hover.x, hover.y, r, 0, 7); c.stroke(); }
    if (hover && !act && lastPT === 'pen' && penInks() && !(A.pen().glow)) drawNib(c, hover.x, hover.y);
  }
  // The pen's real tip under the hovering pen: its size at full pressure, its shape and angle, in its colour.
  // A hovering pen shows its tip whenever touching down would write: with the pen tool, or with the smart pen in Type or Select.
  const penInks = () => A.tool === 'pen' || (S().autoInk && (A.tool === 'type' || A.tool === 'lasso'));
  function drawNib(c, x, y) {
    const p = A.pen(), b = Brush.snap(p), w = Math.max(1, p.size), col = A.vc(p.color), edge = A.dark ? 'rgba(255,255,255,.75)' : 'rgba(0,0,0,.6)';
    c.save(); c.translate(x, y); c.beginPath();
    if (b.tip === 'chisel') { c.rotate(b.ang); const hh = Math.max(.5, w / 2 * b.rnd); c.rect(-w / 2, -hh, w, hh * 2); }
    else c.arc(0, 0, w / 2, 0, 7);
    c.globalAlpha = Math.min(.55, Math.max(.25, b.op * .5)); c.fillStyle = col; c.fill(); c.globalAlpha = 1;
    c.lineWidth = 1; c.strokeStyle = edge; c.stroke();
    if (w < 5) { c.setTransform(dpr, 0, 0, dpr, x * dpr, y * dpr); c.fillStyle = edge; c.fillRect(-.5, -.5, 1, 1); }
    c.restore();
  }

  // ---------- disappearing ink (laser and any pen set to fade): a trail that thins out and vanishes, never saved ----------
  let fades = [];
  function drawFade(c, f, now) {
    const p = f.st.pts, n = Math.min(p.length >> 2, f.t.length), q = [];
    for (let i = 0; i < n; i++) { const k = 1 - (now - f.t[i]) / f.life; if (k > 0) q.push(p[i * 4], p[i * 4 + 1], p[i * 4 + 2] * Math.pow(k, .7), p[i * 4 + 3]); }
    if (!q.length) return false;
    const col = A.vc(f.st.c), tmp = Brush.bounds({ ...f.st, pts: q });
    if (!f.glow) { Brush.draw(c, tmp, cam.s, cam.x, cam.y, W, H, col); return true; }
    c.save(); c.shadowColor = col; c.shadowBlur = 16; Brush.draw(c, tmp, cam.s, cam.x, cam.y, W, H, col); c.shadowBlur = 0;
    Brush.draw(c, Brush.bounds({ ...f.st, pts: q.map((v, i) => i % 4 === 2 ? v * .3 : v) }), cam.s, cam.x, cam.y, W, H, '#fff'); c.restore();
    return true;
  }
  function drawFades(c) {
    const now = performance.now();
    if (act && act.type === 'stroke' && act.fade) drawFade(c, { st: act.st, t: act.fade.t, life: act.fade.life, glow: act.fade.glow }, now);
    fades = fades.filter(f => drawFade(c, f, now));
    const pen = A.tool === 'pen' && A.pen();
    if (pen && pen.glow && hover && (!act || act.type === 'stroke')) { const col = A.vc(pen.color); c.save(); c.shadowColor = col; c.shadowBlur = 18; c.fillStyle = col; c.beginPath(); c.arc(hover.x, hover.y, 5, 0, 7); c.fill(); c.shadowBlur = 0; c.fillStyle = '#fff'; c.beginPath(); c.arc(hover.x, hover.y, 2, 0, 7); c.fill(); c.restore(); }
    if (fades.length || (act && act.type === 'stroke' && act.fade)) invalidateLive();
  }

  // ---------- hold still at the end of a stroke to turn it into a clean line, ellipse or rectangle ----------
  let holdT = 0;
  const shapePts = (list, w) => { const o = []; for (const q of list) o.push((q[0] - cam.x) / cam.s, (q[1] - cam.y) / cam.s, w, 1); return o; };
  function setLine(a, x, y) { const n = 16, l = []; for (let i = 0; i <= n; i++) l.push([a.snap.x0 + (x - a.snap.x0) * i / n, a.snap.y0 + (y - a.snap.y0) * i / n]); a.st.pts = shapePts(l, a.snap.w); Brush.bounds(a.st); }
  function holdSnap() {
    const a = act; if (!a || a.type !== 'stroke' || a.snap || a.fade || a.dist < 40) return;
    const p = a.st.pts, n = p.length >> 2; if (n < 4) return;
    const X = i => p[i * 4] * cam.s + cam.x, Y = i => p[i * 4 + 1] * cam.s + cam.y, ws = [];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, per = 0, dev = 0;
    const ax = X(0), ay = Y(0), bx = X(n - 1), by = Y(n - 1), ch = Math.hypot(bx - ax, by - ay);
    for (let i = 0; i < n; i++) {
      const x = X(i), y = Y(i); ws.push(p[i * 4 + 2]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      if (i) per += Math.hypot(x - X(i - 1), y - Y(i - 1));
      if (ch > 1) dev = Math.max(dev, Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / ch);
    }
    ws.sort((u, v) => u - v); const w = ws[n >> 1];
    if (ch > 30 && dev < Math.max(7, ch * .1) && per < ch * 1.25) { a.snap = { type: 'line', x0: ax, y0: ay, w }; setLine(a, a.lx, a.ly); }
    else if (ch < per * .25) {
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2; if (rx < 8 || ry < 8) return;
      let eE = 0, eR = 0; for (let i = 0; i < n; i++) { const u = (X(i) - mx) / rx, v = (Y(i) - my) / ry; eE += Math.abs(Math.hypot(u, v) - 1); eR += Math.max(0, Math.min(1 - Math.abs(u), 1 - Math.abs(v))); }
      eE /= n; eR /= n; const l = [];
      if (eE <= eR && eE < .16) { for (let i = 0; i <= 72; i++) { const t = i / 72 * Math.PI * 2; l.push([mx + Math.cos(t) * rx, my + Math.sin(t) * ry]); } }
      else if (eR < .13) { const c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]; for (let i = 0; i < 4; i++) { const u = c[i], v = c[i + 1]; l.push(u, u, u); for (let k = 1; k < 6; k++) l.push([u[0] + (v[0] - u[0]) * k / 6, u[1] + (v[1] - u[1]) * k / 6]); l.push(v, v); } }
      else return;
      a.snap = { type: 'shape' }; a.st.pts = shapePts(l, w); Brush.bounds(a.st);
    } else return;
    invalidateLive();
  }

  // ---------- bucket: fill the closed area under the pointer ----------
  function fillAt(x, y) {
    const w = Math.round(W), h = Math.round(H), cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const g = cvs.getContext('2d', { willReadFrequently: true });
    for (const st of A.page.strokes) if (st.b.tip !== 'fill' && lyVis(st)) Brush.draw(g, st, cam.s, cam.x, cam.y, w, h, '#000');
    const d = g.getImageData(0, 0, w, h).data, M = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] > 24) M[i] = 1;
    const grow = (from, into, mark, passes) => { for (let pass = 0; pass < passes; pass++) { const add = []; for (let py = 1; py < h - 1; py++) for (let px = 1; px < w - 1; px++) { const i = py * w + px; if (into(M[i]) && (from(M[i - 1]) || from(M[i + 1]) || from(M[i - w]) || from(M[i + w]))) add.push(i); } for (const i of add) M[i] = mark; } };
    grow(v => v === 1 || v === 3, v => v === 0, 3, 3);   // thicken the ink a little so small gaps where a line does not quite meet itself still hold the colour
    const sx = Math.floor(x), sy = Math.floor(y); if (sx < 0 || sy < 0 || sx >= w || sy >= h) return;
    if (M[sy * w + sx]) return A.toast('Click inside the empty area you want to fill');
    const stack = [sy * w + sx]; let open = false, cnt = 0; M[sy * w + sx] = 2;
    while (stack.length) {
      const i = stack.pop(), px = i % w, py = (i - px) / w; cnt++;
      if (px === 0 || py === 0 || px === w - 1 || py === h - 1) { open = true; break; }
      for (const j of [i - 1, i + 1, i - w, i + w]) if (!M[j]) { M[j] = 2; stack.push(j); }
    }
    if (open) return A.toast('That area is not closed, or part of it is off the screen. Close the gap or zoom out, then try again.');
    if (cnt < 12) return A.toast('That area is too small to fill at this zoom');
    grow(v => v === 2, v => v === 1 || v === 3, 2, 5);   // then let the colour spread back out and tuck just under the ink
    const F = (px, py) => px >= 0 && py >= 0 && px < w && py < h && M[py * w + px] === 2;
    let i0 = M.indexOf(2), cx0 = i0 % w, cy0 = (i0 - cx0) / w, px = cx0, py = cy0, dir = 0, first = -1; const out = [[px, py]];
    const DX = [1, 1, 0, -1, -1, -1, 0, 1], DY = [0, 1, 1, 1, 0, -1, -1, -1];
    for (let guard = 0; guard < 400000; guard++) {
      let k = 0, nd = 0; for (; k < 8; k++) { nd = (dir + k) % 8; if (F(px + DX[nd], py + DY[nd])) break; }
      if (k === 8) break;
      if (px === cx0 && py === cy0) { if (first < 0) first = nd; else if (nd === first) break; }
      px += DX[nd]; py += DY[nd]; dir = (nd + 6) % 8; out.push([px, py]);
    }
    if (out.length < 6) return;
    // keep only the corners that matter (Douglas-Peucker)
    const keep = new Uint8Array(out.length); keep[0] = keep[out.length - 1] = 1; const seg = [[0, out.length - 1]];
    while (seg.length) {
      const [a, b] = seg.pop(); let m = 0, mi = -1; const ax = out[a][0], ay = out[a][1], bx = out[b][0], by = out[b][1], L = Math.hypot(bx - ax, by - ay) || 1;
      for (let i = a + 1; i < b; i++) { const dd = L > 1 ? Math.abs((bx - ax) * (ay - out[i][1]) - (ax - out[i][0]) * (by - ay)) / L : Math.hypot(out[i][0] - ax, out[i][1] - ay); if (dd > m) { m = dd; mi = i; } }
      if (m > .7) { keep[mi] = 1; seg.push([a, mi], [mi, b]); }
    }
    const pts = []; out.forEach((q, i) => { if (keep[i]) pts.push((q[0] + .5 - cam.x) / cam.s, (q[1] + .5 - cam.y) / cam.s, 0, 1); });
    const fl = S().fill || {}, st = Brush.bounds({ id: uid(), ly: A.curLy().id, c: fl.c || '#ffb900', b: { ...Brush.snap(A.pen()), tip: 'fill', op: (fl.op || 100) / 100, blend: 'normal', stamp: false }, pts, seed: 0, bb: [0, 0, 0, 0], mw: 0 });
    const before = A.page.strokes; let at = 0; while (at < before.length && before[at].b.tip === 'fill') at++;
    A.page.strokes = before.slice(0, at).concat(st, before.slice(at)); commitInk(before); drawAll();
  }

  // ---------- camera ----------
  let camT = 0, anim = 0;
  A.centerOn = (wx, wy, minPx) => { if (minPx && minPx * cam.s < 12) cam.s = Math.min(8, 14 / minPx); cam.x = W / 2 - wx * cam.s; cam.y = H * .4 - wy * cam.s; camChanged(); };
  const camChanged = () => { Shapes.finishEdit(); A.onCam && A.onCam(); invalidate(); clearTimeout(camT); camT = setTimeout(A.dirty, 800); };
  A.setCam = (x, y, s) => { cam.x = x; cam.y = y; cam.s = Math.min(MAXS, Math.max(MINS, s)); camChanged(); };
  A.zoomAt = (sx, sy, f) => {
    const ns = Math.min(MAXS, Math.max(MINS, cam.s * f)); f = ns / cam.s;
    cam.x = sx - (sx - cam.x) * f; cam.y = sy - (sy - cam.y) * f; cam.s = ns; camChanged();
  };
  // Glide to a camera position (used by the zoom buttons and Fit).
  function animTo(t) {
    cancelAnimationFrame(anim); const f = { x: cam.x, y: cam.y, s: cam.s }, t0 = performance.now(), cxs = W / 2, cys = H / 2;
    const wx = (cxs - f.x) / f.s, wy = (cys - f.y) / f.s, wx2 = (cxs - t.x) / t.s, wy2 = (cys - t.y) / t.s;
    const step = now => {
      let u = Math.min(1, (now - t0) / 220); u = 1 - Math.pow(1 - u, 3);
      cam.s = Math.exp(Math.log(f.s) + (Math.log(t.s) - Math.log(f.s)) * u);
      cam.x = cxs - (wx + (wx2 - wx) * u) * cam.s; cam.y = cys - (wy + (wy2 - wy) * u) * cam.s;
      camChanged(); if (u < 1) anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  }
  A.zoomBy = f => { const s = Math.min(MAXS, Math.max(MINS, cam.s * f)), k = s / cam.s; animTo({ s, x: W / 2 - (W / 2 - cam.x) * k, y: H / 2 - (H / 2 - cam.y) * k }); };
  A.zoomTo = s => A.zoomBy(s / cam.s);
  A.contentBounds = () => {
    let b = null; const g = (x0, y0, x1, y1) => { b = b ? [Math.min(b[0], x0), Math.min(b[1], y0), Math.max(b[2], x1), Math.max(b[3], y1)] : [x0, y0, x1, y1]; };
    for (const st of A.page.strokes) g(st.bb[0] - st.mw / 2, st.bb[1] - st.mw / 2, st.bb[2] + st.mw / 2, st.bb[3] + st.mw / 2);
    for (const o of A.page.objs) g(...objRect(o));
    const sb = Shapes.bounds(); if (sb) g(sb[0], sb[1], sb[2], sb[3]);
    for (const sh of A.sheets()) g(sh.x, sh.y, sh.x + sh.w, sh.y + sh.h);
    return b;
  };
  A.fit = () => {
    const cb = A.contentBounds() || [0, 0, 400, 80], t = titlePos(), a = Math.min(cb[0], t.x), b = Math.min(cb[1], t.y), c = Math.max(cb[2], 400), d = Math.max(cb[3], 80);
    const s = Math.min(MAXS, Math.max(MINS, Math.min((W - 80) / (c - a), (H - 80) / (d - b), 4)));
    animTo({ s, x: (W - (c - a) * s) / 2 - a * s, y: (H - (d - b) * s) / 2 - b * s });
  };
  vp.addEventListener('wheel', e => {
    if (e.target.closest('.cwrap,.shEd') && !e.ctrlKey) return;
    e.preventDefault(); const r = vp.getBoundingClientRect(), u = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? H : 1;
    let dx = e.deltaX * u, dy = e.deltaY * u; if (e.shiftKey && !dx) { dx = dy; dy = 0; }
    // A mouse wheel moves in big steps (often 100 px a notch, many per second on a free-spinning wheel); those steps are
    // spread over the next few frames so the page glides. Touchpads already send small, smooth steps and pass straight through.
    const glide = S().smoothScroll !== false && (e.deltaMode !== 0 || Math.abs(dx) >= 40 || Math.abs(dy) >= 40);
    if (e.ctrlKey || e.metaKey) {
      const z = -Math.max(-60, Math.min(60, dy)) * .01;
      if (!glide) return A.zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(z));
      wq.z += z; wq.zx = e.clientX - r.left; wq.zy = e.clientY - r.top;
    } else { if (!glide) { cam.x -= dx; cam.y -= dy; return camChanged(); } wq.x += dx; wq.y += dy; }
    if (!wq.raf) { wq.t = performance.now(); wq.raf = requestAnimationFrame(glideStep); }
  }, { passive: false });
  const wq = { x: 0, y: 0, z: 0, zx: 0, zy: 0, raf: 0, t: 0 };
  function glideStep(now) {
    const k = 1 - Math.exp(-Math.min(50, now - wq.t) / 75); wq.t = now;   // about 90% of the way within 170 ms
    const ux = wq.x * k, uy = wq.y * k, uz = wq.z * k; wq.x -= ux; wq.y -= uy; wq.z -= uz;
    if (uz) A.zoomAt(wq.zx, wq.zy, Math.exp(uz)); if (ux || uy) { cam.x -= ux; cam.y -= uy; camChanged(); }
    if (Math.abs(wq.x) < .3 && Math.abs(wq.y) < .3 && Math.abs(wq.z) < 5e-4) { cam.x -= wq.x; cam.y -= wq.y; if (wq.z) A.zoomAt(wq.zx, wq.zy, Math.exp(wq.z)); wq.x = wq.y = wq.z = 0; wq.raf = 0; camChanged(); return; }
    wq.raf = requestAnimationFrame(glideStep);
  }
  A.stopGlide = () => { wq.x = wq.y = wq.z = 0; };

  // ---------- undo ----------
  A.pushUndo = (u, r) => { A.undoStack.push({ u, r }); if (A.undoStack.length > 300) A.undoStack.shift(); A.redoStack = []; };
  const refresh = () => { A.sel = null; syncLayers(); syncObjs(); drawAll(); A.dirty(); A.onLayers && A.onLayers(); };
  A.undo = () => { const a = A.undoStack.pop(); if (a) { a.u(); A.redoStack.push(a); refresh(); } };
  A.redo = () => { const a = A.redoStack.pop(); if (a) { a.r(); A.undoStack.push(a); refresh(); } };
  const commitInk = before => { const after = A.page.strokes; if (after === before) return; A.pushUndo(() => { A.page.strokes = before; }, () => { A.page.strokes = after; }); A.dirty(); };
  // Undo for an object edited in place: pass the JSON taken before the change.
  A.undoable = (o, before) => {
    const after = JSON.stringify(o); if (after === before) return;
    const put = j => () => { for (const k in o) delete o[k]; Object.assign(o, JSON.parse(j)); A.rebuildObj(o); };
    A.pushUndo(put(before), put(after)); A.dirty();
  };
  // One undo step for a change that may touch ink, objects and shapes at once.
  const snapAll = () => ({ st: A.page.strokes, ob: A.page.objs, sh: Shapes.snap(), ly: JSON.stringify(lys()), cur: A.page.curLy });
  const putAll = s => { A.page.strokes = s.st; A.page.objs = s.ob; Shapes.put(s.sh); A.page.layers = JSON.parse(s.ly); A.page.curLy = s.cur; syncLayers(); };
  A.txnBegin = () => { const b = snapAll(); return () => { const a = snapAll(); A.pushUndo(() => putAll(b), () => putAll(a)); A.dirty(); }; };   // live changes first, one undo step at the end
  A.txn = fn => { const b = snapAll(); fn(); const a = snapAll(); A.pushUndo(() => putAll(b), () => putAll(a)); syncLayers(); syncObjs(); drawAll(); A.dirty(); A.onLayers && A.onLayers(); };

  // ---------- ink ----------
  function startStroke(e, x, y) {
    const pen = A.pen();
    if (!curOk()) return;
    act = { type: 'stroke', pn: pen, st: { id: uid(), ly: A.curLy().id, c: pen.color, b: Brush.snap(pen), pts: [], seed: (Math.random() * 1e9) | 0, bb: [0, 0, 0, 0], mw: 0 }, sx: x, sy: y, lx: x, ly: y, lt: e.timeStamp, dist: 0, lw: null, v: 0, lp: e.pointerType === 'pen' ? .3 : .9, fade: pen.fade > 0 ? { life: pen.fade * 1000, glow: !!pen.glow, t: [] } : null, hx: x, hy: y };
    cv.wet.style.mixBlendMode = cv.live.style.mixBlendMode = cv.frz.style.mixBlendMode = pen.blend === 'multiply' ? 'var(--hl)' : 'normal'; cx.frz.clearRect(0, 0, W, H); wetR = [0]; clearWet();
    addPt(e, x, y, true);
  }
  function addPt(e, x, y, force, snapTo) {
    const a = act, p = a.pn, k = snapTo || S().penFast !== false ? 1 : 1 - Math.min(.95, p.smooth / 100 * .95);   // the stabilizer trails the nib, so Fastest response skips it
    if (a.snap) { if (a.snap.type === 'line') { a.lx = x; a.ly = y; setLine(a, x, y); } return; }
    if (!a.fade && S().inkShape !== false && (Math.hypot(x - a.hx, y - a.hy) > 7 || !holdT)) { a.hx = x; a.hy = y; clearTimeout(holdT); holdT = setTimeout(holdSnap, 600); }
    a.sx += (x - a.sx) * k; a.sy += (y - a.sy) * k;
    const d = Math.hypot(a.sx - a.lx, a.sy - a.ly);
    if (!force && d < .6) return;
    const dt = Math.max(1, e.timeStamp - a.lt); a.v = a.v * .7 + d / dt * .3;
    let pr;
    if (e.pointerType === 'pen') pr = e.pressure > 0 ? Math.max(.02, e.pressure) : a.lp;
    else pr = a.lp * .8 + Math.max(.3, Math.min(1, 1 - a.v * .3)) * .2;   // no pressure sensor: faster strokes come out lighter
    a.lp = pr;
    const dy = Brush.dyn(p, pr, Math.hypot(e.tiltX || 0, e.tiltY || 0) / 90, a.v, a.dist + d);
    let w = p.size * dy.wf; if (a.lw != null) w = a.lw * .55 + w * .45; a.lw = w;
    a.st.pts.push((a.sx - cam.x) / cam.s, (a.sy - cam.y) / cam.s, w / cam.s, dy.o);
    if (w / cam.s > a.st.mw) a.st.mw = w / cam.s;
    a.dist += d; a.lx = a.sx; a.ly = a.sy; a.lt = e.timeStamp;
    if (a.fade) return void a.fade.t.push(performance.now());
    // smooth while drawing: each new point settles the few points just behind it, so nothing jumps when the pen lifts
    const lv = S().smoothInk == null ? 1 : +S().smoothInk, q = a.st.pts, n = q.length >> 2, K = lv > 1 ? 6 : lv ? 2 : 0;
    for (let r = 1; r <= K * 3; r++) {
      const i = (n - 1 - r) * 4; if (i < 4) break;
      if (r <= K) { q[i] = (q[i - 4] + 2 * q[i] + q[i + 4]) / 4; q[i + 1] = (q[i - 3] + 2 * q[i + 1] + q[i + 5]) / 4; }
      q[i + 2] = (q[i - 2] + 2 * q[i + 2] + q[i + 6]) / 4;
    }
  }
  function endStroke(e, x, y) {
    const st = act.st;
    if (act.nat && NI.live === act.nat) natDrop(true);
    clearTimeout(holdT); holdT = 0;
    if (!act.snap) { if (e.type === 'pointerup' && Math.hypot(x - act.lx, y - act.ly) > .5) addPt(e, x, y, true, true); Brush.taperOut(st, act.pn.tOut / cam.s); }
    Brush.bounds(st); cv.live.style.mixBlendMode = 'normal'; wetR = [0]; clearWet(); cv.wet.style.mixBlendMode = 'normal';
    if (act.fade) { cx.frz.clearRect(0, 0, W, H); fades.push({ st, t: act.fade.t, life: act.fade.life, glow: act.fade.glow }); return invalidateLive(); }
    const before = A.page.strokes; A.page.strokes = before.concat(st); commitInk(before);
    Brush.draw(lyInk(st), st, cam.s, cam.x, cam.y, W, H, inkCol(st));
    cx.frz.clearRect(0, 0, W, H); cv.live.style.mixBlendMode = cv.frz.style.mixBlendMode = 'normal';
    A.onInk && A.onInk(st);
  }

  function eraseAt(wx, wy) {
    const r = S().eraserSize / 2 / cam.s, out = []; let ch = false;
    for (const st of A.page.strokes) {
      const m = r + st.mw / 2, b = st.bb;
      if (!lyOk(st)) { out.push(st); continue; }
      if (wx < b[0] - m || wx > b[2] + m || wy < b[1] - m || wy > b[3] + m || !Brush.hit(st, wx, wy, r)) { out.push(st); continue; }
      ch = true; if (S().eraserMode === 'partial') out.push(...Brush.split(st, wx, wy, r));
    }
    if (ch) { A.page.strokes = out; invalidate(); }
  }

  function inPoly(x, y, p) {
    let c = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > y) !== (p[j + 1] > y) && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c;
    return c;
  }
  // Strokes are replaced by copies before they are changed, so undo can keep the old array.
  function cloneSel() {
    const before = A.page.strokes, ids = A.sel.ids, nu = new Set(), list = [];
    A.page.strokes = before.map(s => { if (!ids.has(s.id)) return s; const c = { ...s, id: uid(), pts: s.pts.slice(), bb: s.bb.slice() }; nu.add(c.id); list.push(c); return c; });
    A.sel.ids = nu; return { before, list };
  }
  // Insert space (like OneNote): drag from a line to push everything after it further away, or drag back to close up empty space.
  // Up/down moves what starts below the line; left/right moves what starts to the right of it.
  function gapMove(a, ex, ey, wx, wy) {
    if (!a.ax) {
      if (Math.hypot(ex - a.px, ey - a.py) < 6) return;
      const m = S().gapDir || 'auto', Y = m === 'v' || (m !== 'h' && Math.abs(ey - a.py) >= Math.abs(ex - a.px));
      a.ax = Y ? 'y' : 'x'; const L = Y ? a.y0 : a.x0, s = newSel(); let mn = Infinity; const at = v => { if (v >= L) { mn = Math.min(mn, v); return true; } };
      for (const st of A.page.strokes) if (lyOk(st) && at(Y ? st.bb[1] - st.mw / 2 : st.bb[0] - st.mw / 2)) s.ids.add(st.id);
      for (const o of A.page.objs) if (lyOk(o)) { const r = objRect(o); if (at(Y ? r[1] : r[0])) s.objs.add(o); }
      for (const sh of A.page.shapes) if (lyOk(sh) && at(Y ? sh.y : sh.x)) s.shapes.add(sh.id);
      a.room = mn - L;   // how far things can come back before they reach the line
      if (selCount(s)) { const keep = A.sel; A.sel = s; a.xf = beginXform(); A.sel = keep; }
    }
    const Y = a.ax === 'y'; let d = Y ? wy - a.y0 : wx - a.x0; if (isFinite(a.room)) d = Math.max(d, -a.room);
    a.d = d; if (a.xf) applyXform(a.xf, 1, 0, 0, Y ? 0 : d, Y ? d : 0);
  }
  function beginXform() {
    const { before, list } = cloneSel();
    return { before, list, orig: list.map(s => s.pts.slice()), objs: [...A.sel.objs].map(o => ({ o, x: o.x, y: o.y, k: o.k })), shJ: A.sel.shapes.size ? Shapes.snap() : null, shs: A.page.shapes.filter(s => A.sel.shapes.has(s.id)).map(s => ({ s, x: s.x, y: s.y, w: s.w, h: s.h, k: s.k })) };
  }
  function applyXform(a, f, ax, ay, dx, dy) { // scale by f around (ax, ay), then shift by (dx, dy)
    const X = x => ax + (x - ax) * f + dx, Y = y => ay + (y - ay) * f + dy;
    a.list.forEach((st, n) => { const o = a.orig[n], p = st.pts; for (let i = 0; i < p.length; i += 4) { p[i] = X(o[i]); p[i + 1] = Y(o[i + 1]); p[i + 2] = o[i + 2] * f; } Brush.bounds(st); });
    for (const r of a.objs) { r.o.x = X(r.x); r.o.y = Y(r.y); r.o.k = r.k * f; }
    for (const r of a.shs) { r.s.x = X(r.x); r.s.y = Y(r.y); r.s.w = r.w * f; r.s.h = r.h * f; r.s.k = r.k * f; }
  }
  function commitXform(a) {
    const afterS = A.page.strokes, oa = a.objs.map(r => ({ o: r.o, x: r.o.x, y: r.o.y, k: r.o.k })), shA = a.shJ ? Shapes.snap() : null;
    const put = (st, objs, sh) => () => { A.page.strokes = st; objs.forEach(r => Object.assign(r.o, { x: r.x, y: r.y, k: r.k })); if (sh) Shapes.put(sh); };
    A.pushUndo(put(a.before, a.objs, a.shJ), put(afterS, oa, shA)); A.dirty();
  }
  function pick(test) { // test(x, y) says whether a point is inside the selection area
    const s = newSel();
    for (const st of A.page.strokes) { if (!lyOk(st)) continue; let n = 0; for (let i = 0; i < st.pts.length; i += 4) if (test(st.pts[i], st.pts[i + 1])) n++; if (n / (st.pts.length / 4) >= .6) s.ids.add(st.id); }
    for (const o of A.page.objs) { if (!lyOk(o)) continue; const r = objRect(o); if (test((r[0] + r[2]) / 2, (r[1] + r[3]) / 2)) s.objs.add(o); }
    for (const sh of A.page.shapes) if (lyOk(sh) && test(sh.x + sh.w / 2, sh.y + sh.h / 2)) s.shapes.add(sh.id);
    return s;
  }
  function endLasso(x, y) {
    const p = act.pts, [wx, wy] = toW(x, y);
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); }
    if ((c - a + d - b) * cam.s < 8) { // a tap selects the stroke under it
      const s = newSel(), st = strokeAt(wx, wy); if (st) s.ids.add(st.id); return setSel(s);
    }
    return setSel(pick((px, py) => px >= a && px <= c && py >= b && py <= d && inPoly(px, py, p)));
  }
  const strokeAt = (wx, wy) => { for (let i = A.page.strokes.length - 1; i >= 0; i--) if (lyOk(A.page.strokes[i]) && Brush.hit(A.page.strokes[i], wx, wy, 5 / cam.s)) return A.page.strokes[i]; return null; };
  const objAt = (wx, wy) => { for (let i = A.page.objs.length - 1; i >= 0; i--) { if (!lyOk(A.page.objs[i])) continue; const r = objRect(A.page.objs[i]); if (wx >= r[0] && wx <= r[2] && wy >= r[1] && wy <= r[3]) return A.page.objs[i]; } return null; };

  A.deleteSel = () => {
    if (A.tool === 'shape' && Shapes.del()) return true;
    if (A.sel) {
      const s = A.sel; A.sel = null;
      A.txn(() => { A.page.strokes = A.page.strokes.filter(x => !s.ids.has(x.id)); A.page.objs = A.page.objs.filter(o => !s.objs.has(o)); Shapes.delIds(s.shapes); });
      markSel(); return true;
    }
    if (A.selObj) { removeObj(A.selObj, true); return true; }
  };
  A.recolorSel = color => { if (!A.sel || !A.sel.ids.size) return; const { before, list } = cloneSel(); list.forEach(s => s.c = color); commitInk(before); drawAll(); };
  A.smoothSel = () => { if (!A.sel || !A.sel.ids.size) return; const { before, list } = cloneSel(); for (const s of list) Brush.smooth(s, 2); commitInk(before); drawAll(); };
  A.weightSel = f => { if (!A.sel || !A.sel.ids.size) return; const { before, list } = cloneSel(); for (const s of list) { for (let i = 2; i < s.pts.length; i += 4) s.pts[i] *= f; Brush.bounds(s); } commitInk(before); drawAll(); };
  A.dupSel = () => {
    if (!A.sel && !A.selObj) { const ae = document.activeElement, oe = ae && ae.closest && ae.closest('.obj[data-id]:not(.title)'), fo = oe && A.page.objs.find(x => x.id === oe.dataset.id); if (fo) { ae.blur(); A.selObj = fo; } }   // typing in a box: Ctrl+D copies that box
    if (!A.sel) { if (A.selObj) { const c = JSON.parse(JSON.stringify(A.selObj)); c.id = uid(); c.x += 24 / cam.s; c.y += 24 / cam.s; A.addObj(c); selectObj(c); } return; }
    const s = A.sel, n = newSel(), d = 24 / cam.s;
    A.txn(() => {
      const add = A.page.strokes.filter(x => s.ids.has(x.id)).map(x => { const c = { ...x, id: uid(), pts: x.pts.slice() }; for (let i = 0; i < c.pts.length; i += 4) { c.pts[i] += d; c.pts[i + 1] += d; } Brush.bounds(c); n.ids.add(c.id); return c; });
      A.page.strokes = A.page.strokes.concat(add);
      const oc = [...s.objs].map(o => { const c = JSON.parse(JSON.stringify(o)); c.id = uid(); c.x += d; c.y += d; n.objs.add(c); return c; });
      A.page.objs = A.page.objs.concat(oc);
      const map = {}; for (const sh of (A.page.shapes || []).filter(x => s.shapes.has(x.id))) { const c = { ...sh, id: uid(), x: sh.x + d, y: sh.y + d }; map[sh.id] = c.id; n.shapes.add(c.id); A.page.shapes.push(c); }
      for (const c of (A.page.conns || []).slice()) if (map[c.a.id] && map[c.b.id]) A.page.conns.push({ ...c, id: uid(), a: { ...c.a, id: map[c.a.id] }, b: { ...c.b, id: map[c.b.id] } });
    });
    setSel(n); drawLive();
  };
  // ---------- copy, cut and paste of anything on the page (ink, text boxes, pictures, tables, shapes with their connectors) ----------
  const MARK = '\u29c9 InkNote items';
  A.clipCopy = () => {
    const P = A.page; let strokes = [], objs = [], shapes = [];
    if (A.tool === 'shape' && Shapes.selected().length) shapes = Shapes.selected();
    else if (A.sel) { strokes = P.strokes.filter(x => A.sel.ids.has(x.id)); objs = [...A.sel.objs]; shapes = (P.shapes || []).filter(x => A.sel.shapes.has(x.id)); }
    else if (A.selObj && A.selObj.id !== 'title') objs = [A.selObj];
    if (!strokes.length && !objs.length && !shapes.length) return null;
    const ids = new Set(shapes.map(x => x.id)), conns = (P.conns || []).filter(c => ids.has(c.a.id) && ids.has(c.b.id));
    let x0 = Infinity, y0 = Infinity; for (const st of strokes) { x0 = Math.min(x0, st.bb[0]); y0 = Math.min(y0, st.bb[1]); } for (const o of objs.concat(shapes)) { x0 = Math.min(x0, o.x); y0 = Math.min(y0, o.y); }
    A.clip = JSON.parse(JSON.stringify({ strokes, objs, shapes, conns })); A.clip.x0 = x0; A.clip.y0 = y0; A.clip.n = 0; A.clip.page = P.id; return A.clip;
  };
  A.clipPaste = at => {   // at: a point on the page for the top-left corner; without it, a little down and right of the original
    const c = A.clip; if (!c || !A.page) return false; c.n++; const step = 24 * c.n / cam.s, dx = at ? at[0] - c.x0 : step, dy = at ? at[1] - c.y0 : step, n = newSel();
    A.txn(() => {
      for (const st of c.strokes) { const k = { ...st, id: uid(), pts: st.pts.slice() }; for (let i = 0; i < k.pts.length; i += 4) { k.pts[i] += dx; k.pts[i + 1] += dy; } Brush.bounds(k); n.ids.add(k.id); A.page.strokes.push(k); }
      A.page.objs = A.page.objs.concat(c.objs.map(o => { const k = JSON.parse(JSON.stringify(o)); k.id = uid(); k.x += dx; k.y += dy; n.objs.add(k); return k; }));
      const map = {}; A.page.shapes = A.page.shapes || []; A.page.conns = A.page.conns || [];
      for (const sh of c.shapes) { const k = { ...sh, id: uid(), x: sh.x + dx, y: sh.y + dy }; map[sh.id] = k.id; n.shapes.add(k.id); A.page.shapes.push(k); }
      for (const cn of c.conns) A.page.conns.push({ ...JSON.parse(JSON.stringify(cn)), id: uid(), a: { ...cn.a, id: map[cn.a.id] }, b: { ...cn.b, id: map[cn.b.id] } });
    });
    A.setTool('lasso'); setSel(n); drawLive(); return true;
  };
  // Ctrl+click adds a thing to the selection, or takes it out: text boxes, pictures, tables, shapes and ink together
  addEventListener('pointerdown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.button || !A.page || !e.target.closest || !e.target.closest('#viewport') || e.target.closest('.shapearm,.barbox,#dock,.cpin,.erth') || !['type', 'lasso', 'shape'].includes(A.tool)) return;
    const r = vp.getBoundingClientRect(), [wx, wy] = toW(e.clientX - r.left, e.clientY - r.top), oe = e.target.closest('.obj:not(.title)');
    let o = oe ? A.page.objs.find(x => x.id === oe.dataset.id) : null; const shId = o ? null : Shapes.hitId(wx, wy), st = o || shId ? null : strokeAt(wx, wy); if (!o && !shId && !st) o = objAt(wx, wy);
    if (!o && !shId && !st) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const s = newSel(); if (A.sel) { A.sel.ids.forEach(x => s.ids.add(x)); A.sel.objs.forEach(x => s.objs.add(x)); A.sel.shapes.forEach(x => s.shapes.add(x)); } else { if (A.selObj) s.objs.add(A.selObj); if (A.tool === 'shape') for (const x of Shapes.selected()) s.shapes.add(x.id); }
    const flip = (set, v) => { if (set.has(v)) set.delete(v); else set.add(v); }; if (o) flip(s.objs, o); else if (shId) flip(s.shapes, shId); else flip(s.ids, st.id);
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); A.selObj = null; A.setTool('lasso'); setSel(s); drawLive();
  }, true);
  const freeForItems = () => !A.ui.editing() && getSelection().isCollapsed && !document.querySelector('.dlg,.qs');
  document.addEventListener('copy', e => { if (!freeForItems() || !A.clipCopy()) return; e.clipboardData.setData('text/plain', MARK); e.preventDefault(); lastAt = hover ? { x: hover.x, y: hover.y } : null; A.toast('Copied. Ctrl+V pastes it at the pointer.'); });
  document.addEventListener('cut', e => { if (!freeForItems() || !A.clipCopy()) return; e.clipboardData.setData('text/plain', MARK); e.preventDefault(); A.deleteSel(); A.toast('Cut'); });
  document.addEventListener('paste', e => { if (!e.clipboardData || e.clipboardData.getData('text/plain') !== MARK) return; e.preventDefault(); e.stopImmediatePropagation(); if (!A.clip) return; if (A.ui.editing()) document.activeElement.blur(); const moved = hover && (!lastAt || Math.hypot(hover.x - lastAt.x, hover.y - lastAt.y) > 30); lastAt = hover ? { x: hover.x, y: hover.y } : null; A.clipPaste(moved ? toW(hover.x, hover.y) : null); }, true);
  let lastAt = null;
  A.copySel = () => { if (!A.clipCopy()) return A.toast('Select something first'); navigator.clipboard && navigator.clipboard.writeText(MARK).catch(() => { }); A.toast('Copied'); };
  A.cutSel = () => { if (!A.clipCopy()) return; navigator.clipboard && navigator.clipboard.writeText(MARK).catch(() => { }); A.deleteSel(); };
  // Ctrl+C / Ctrl+X / Ctrl+V straight from the keys. The browser only sends copy, cut and paste events when text is
  // selected or something editable has the focus, so with a box, shape or ink selected those keys did nothing.
  const boxInEdit = () => { const ae = document.activeElement, oe = ae && ae.closest && ae.closest('.obj[data-id]:not(.title)'); return oe && getSelection().isCollapsed ? A.page.objs.find(x => x.id === oe.dataset.id) || null : null; };
  addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || !A.page || document.querySelector('.dlg,.qs')) return;
    const k = (e.key || '').toLowerCase(); if (k !== 'c' && k !== 'x' && k !== 'v') return;
    if (k === 'v') {
      if (A.ui.editing()) return;   // typing in text: the normal paste runs
      e.preventDefault(); e.stopImmediatePropagation();
      const sx = hover ? hover.x : W / 2, sy = hover ? hover.y : H / 2;
      const go = t => { if (t === MARK && A.clip) { const moved = hover && (!lastAt || Math.hypot(hover.x - lastAt.x, hover.y - lastAt.y) > 30); lastAt = hover ? { x: hover.x, y: hover.y } : null; return A.clipPaste(moved ? toW(hover.x, hover.y) : null); } A.pasteAt(sx, sy); };
      if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(go, () => go('')); else go('');
      return;
    }
    if (A.ui.editing() || !getSelection().isCollapsed) {   // a caret in a box with nothing highlighted: copy or cut the whole box
      const o = boxInEdit(); if (!o || A.sel) return; document.activeElement.blur(); A.selObj = o;
    }
    if (!A.clipCopy()) return;
    e.preventDefault(); e.stopImmediatePropagation();
    navigator.clipboard && navigator.clipboard.writeText(MARK).catch(() => { });
    if (k === 'x') { A.deleteSel(); A.toast('Cut. Ctrl+V pastes it at the pointer.'); }
    else { lastAt = hover ? { x: hover.x, y: hover.y } : null; A.toast('Copied. Ctrl+V pastes it at the pointer.'); }
  }, true);
  A.selectAll = () => { A.setTool('lasso'); setSel(pick(() => true)); drawLive(); };

  // A mouse click means "I want to type here".
  function typeAt(cx_, cy_, x, y) {
    A.setTool('type');
    if (!curOk()) return;
    const el = document.elementFromPoint(cx_, cy_), ob = el && el.closest('.obj');
    if (!ob) return A.createText(x, y);
    const ed = el.closest('[contenteditable=true],textarea');
    if (ed) {
      ed.focus();
      const r = ed.isContentEditable && document.caretRangeFromPoint && document.caretRangeFromPoint(cx_, cy_);
      if (r) { const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
    } else { const o = A.page.objs.find(o => o.id === ob.dataset.id); o && selectObj(o); }
  }

  // ---------- pointer input ----------
  vp.addEventListener('pointerdown', e => {
    if (e.target.closest('.zoombar,.shEd,.mchip,.sheetAdd,#focusBtn,#vbanner,#vblock,.cpin') || !A.page) return;
    lastPT = e.pointerType;
    if (A.pdfTextDown && A.pdfTextDown(e)) return;   // selecting PDF text: let the browser do it
    R = vp.getBoundingClientRect(); const x = e.clientX - R.left, y = e.clientY - R.top, onObj = e.target.closest('.obj');
    let tool = A.tool; const [wx, wy] = toW(x, y), smart = S().autoInk;
    if (e.pointerType === 'touch' && tool !== 'gap' && !(S().touchDraw && (tool === 'pen' || tool === 'eraser' || tool === 'lasso'))) {
      if ((act && act.pen) || performance.now() < penUntil) return;                    // palm rejection
      if (tool === 'type' && e.target.closest('.grip,.rz,.obj.image,.ch,.rh') && !selFirst(e, e.target)) return;  // let the selected object drag; an unselected one pans the page
      touches.set(e.pointerId, { x, y });
      tap = touches.size === 1 ? { t: performance.now(), x, y, ok: true, onObj: !!onObj, ob: onObj, tgt: e.target } : null;
      return;
    }
    if (act) return;
    if (e.pointerType === 'mouse' && e.button === 2) return;                    // right-click: the context menu handles it
    const inSel = () => { if (!A.sel) return 0; const b = selScreen(); return Math.hypot(x - b[2], y - b[3]) < 12 ? 2 : x > b[0] && x < b[2] && y > b[1] && y < b[3] ? 1 : 0; };
    if (e.pointerType === 'pen') {
      penUntil = performance.now() + 300;
      if (e.button === 5 || (e.buttons & 32)) tool = 'eraser';                  // eraser end of the pen
      else if (tool !== 'shape' && (e.button === 2 || (e.buttons & 2))) tool = 'lasso';   // barrel button
      else if (smart && (tool === 'type' || (tool === 'lasso' && !inSel()))) { A.setTool('pen'); tool = 'pen'; }
    }
    const panning = e.button === 1 || A.space || tool === 'pan';
    const box = e.pointerType === 'mouse' && S().mouseSel !== 'lasso';   // a mouse always selects with a box unless Freehand is chosen for the Select tool
    if (!panning && e.pointerType === 'mouse' && smart && tool === 'pen' && !(A.pen().fade > 0)) tool = box ? 'marq' : 'lasso';   // mouse drag selects, mouse click types
    if (!panning && tool === 'type') {
      if (onObj || e.button !== 0) return;
      if (Shapes.hit(wx, wy)) { A.setTool('shape'); tool = 'shape'; } else { selectObj(null); tool = box || e.pointerType !== 'mouse' ? 'marq' : 'lasso'; }
    }
    e.preventDefault(); e.stopPropagation(); try { vp.setPointerCapture(e.pointerId); } catch (_) { }
    const ae = document.activeElement; if (ae && ae !== document.body && ae.blur && !ae.classList.contains('shEd')) ae.blur();
    if (panning) act = { type: 'pan', lx: x, ly: y };
    else if (tool === 'marq') act = { type: 'marq', x0: wx, y0: wy, x1: wx, y1: wy, px: x, py: y, on: false };
    else if (tool === 'pen') { startStroke(e, x, y); if (!act) return; }
    else if (tool === 'eraser') { act = { type: 'erase', before: A.page.strokes }; hover = { x, y }; eraseAt(wx, wy); }
    else if (tool === 'shape') { act = { type: 'shape' }; Shapes.down(e, x, y, wx, wy); }
    else if (tool === 'fill') return curOk() && fillAt(x, y);
    else if (tool === 'gap') act = { type: 'gap', x0: wx, y0: wy, px: x, py: y, ax: null, d: 0 };
    else {
      const hit = inSel();
      if (hit) { const wb = selBounds(); act = Object.assign(beginXform(), { type: hit === 2 ? 'scale' : 'move', ax: wb[0], ay: wb[1], wb, d0: Math.hypot(wx - wb[0], wy - wb[1]) || 1, sx: wx, sy: wy }); if (hit !== 2) A.Snap && A.Snap.begin(new Set([...A.sel.objs].map(o => o.id).concat([...A.sel.shapes], [...A.sel.ids]))); }
      else if (box) { setSel(null); act = { type: 'marq', x0: wx, y0: wy, x1: wx, y1: wy, px: x, py: y, on: false }; }
      else { setSel(null); act = { type: 'lasso', pts: [wx, wy], px: x, py: y }; }
    }
    act.id = e.pointerId; act.pen = e.pointerType === 'pen'; act.mouse = e.pointerType === 'mouse'; drawLive();
  }, true);

  // Pen points as soon as Windows delivers them (pointerrawupdate), instead of once per screen frame.
  let lastDraw = 0, wraf = 0;
  function feedStroke(e) {
    if (!R) R = vp.getBoundingClientRect();
    let evs = e.getCoalescedEvents ? e.getCoalescedEvents() : []; if (!evs.length) evs = [e];
    const a = act;
    for (const ev of evs) {
      const ex = ev.clientX - R.left, ey = ev.clientY - R.top, dt = ev.timeStamp - (a.pt || 0); hover = { x: ex, y: ey };
      if (a.pt && dt > 0 && dt < 60) { a.vx = (a.vx || 0) * .55 + (ex - a.px) / dt * .45; a.vy = (a.vy || 0) * .55 + (ey - a.py) / dt * .45; }   // how fast the nib is moving, for the predicted tip
      if (dt > 0 || !a.pt) { a.px = ex; a.py = ey; a.pt = ev.timeStamp; }
      addPt(ev, ex, ey);
    }
    // The ink tip: the stretch between the last point we have and where the nib really is by the time it shows on screen.
    //   Windows   Windows draws it itself in the screen compositor (what Edge does)
    //   Predicted InkNote draws ahead along the direction and speed of the nib
    //   Both, or Off. Draw > Ink tip.
    const fast = S().penFast !== false, mode = S().inkTip || 'windows', plain = !a.fade && !a.snap;
    const nat = NI.ready && !!natApi && !!S().nativeInk && plain && e.isTrusted && !a.natOff && a.st.b.blend !== 'multiply';   // native ink: the Windows helper draws the wet stroke
    if (!nat && a.nat) { if (NI.live === a.nat) natDrop(false); a.nat = 0; a.natOff = true; }
    const useTrail = !nat && fast && quick && plain && e.isTrusted && !!inkPres && !PS.dead && (mode === 'windows' || mode === 'both') && a.st.b.blend !== 'multiply';
    const usePred = !nat && fast && plain && (mode === 'predict' || mode === 'both' || (mode === 'windows' && !useTrail));
    a.pred = [];
    if (usePred) {
      const lead = S().predMs != null ? +S().predMs : 3, sp = Math.hypot(a.vx || 0, a.vy || 0);   // how many milliseconds ahead
      if (lead > 0 && sp * lead > .8 && e.timeStamp - (a.pt || 0) < 30) a.pred = [[a.px + a.vx * lead * .5, a.py + a.vy * lead * .5], [a.px + a.vx * lead, a.py + a.vy * lead]];
    }
    const now = performance.now(), meas = !!S().penStats; if (meas) { PS.n++; if (a !== PS.a) { PS.a = a; PS.t0 = now; } PS.ms += now - PS.t0; PS.t0 = now; }   // pen measuring is optional: Draw > Measure pen
    if (nat) { natFeed(a, e); if (!wraf) wraf = requestAnimationFrame(() => { wraf = 0; if (act && act.type === 'stroke') { if (act.fade || act.snap) drawLive(); else drawWet(); } }); }   // the page's own wet ink follows once per frame underneath
    else if (now - lastDraw > 2) { lastDraw = now; if (!plain) drawLive(); else drawWet(); if (meas) { PS.d += performance.now() - now; PS.k++; } } else if (!wraf) wraf = requestAnimationFrame(() => { wraf = 0; if (act && act.type === 'stroke') { if (act.fade || act.snap) drawLive(); else drawWet(); } });
    if (useTrail) trail(e);
  }
  function trail(e) {
    const st = act.st, n = st.pts.length >> 2; if (!n) return;
    try { inkPres.updateInkTrailStartPoint(e, { color: A.vc(st.c), diameter: Math.max(1, st.pts[n * 4 - 2] * cam.s) }); PS.ok++; }
    catch (err) { PS.fail++; PS.err = String(err && err.message || err).slice(0, 90); if (PS.fail > 30 && !PS.ok) PS.dead = true; }   // not working on this PC: fall back to the predicted tip
  }
  const PS = A.penStat = { n: 0, t0: 0, ms: 0, d: 0, k: 0, ok: 0, fail: 0, err: '', dead: false, raw: false, ink: () => !!inkPres };   // for the pen speed check
  // ---------- native ink (test): a small Windows helper draws the wet stroke above the page, ahead of the browser engine ----------
  // The page still collects the points and draws the stroke as before; the helper only covers the delay while the pen is down.
  const NI = A.natInk = { ready: false, id: 0, live: 0 };
  const natApi = !window.INK_SIDE && window.inkNative && inkNative.wetSend ? inkNative : null;
  A.natInkSet = on => {
    if (!natApi) return;
    if (!on) { natApi.wetStop(); NI.ready = false; NI.live = 0; return; }
    natApi.wetStart().then(r => { if (r && r.error) { NI.ready = false; A.toast && A.toast('Native ink could not start: ' + r.error); } else if (r && r.ready) NI.ready = true; }).catch(() => { });
  };
  if (natApi) natApi.onWetState(m => { const was = NI.ready; NI.ready = !!(m && m.ready); if (!NI.ready) NI.live = 0; if (NI.ready && !was && A.toast) A.toast('Native ink is on'); });
  function natDrop(later) {   // the stroke is finished (or handed back to the page): wipe it from the helper once the page shows it
    const id = NI.live; if (!id || !natApi) return; NI.live = 0; natApi.wetSend('E ' + id);
    if (later) requestAnimationFrame(() => requestAnimationFrame(() => natApi.wetSend('C ' + id))); else natApi.wetSend('C ' + id);
  }
  function natRGB(col) {
    const c = cx.live, old = c.fillStyle; c.fillStyle = '#000'; c.fillStyle = col; const v = String(c.fillStyle); c.fillStyle = old;
    let m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(v); if (m) return parseInt(m[1], 16) + ' ' + parseInt(m[2], 16) + ' ' + parseInt(m[3], 16);
    m = /rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/.exec(v); return m ? Math.round(m[1]) + ' ' + Math.round(m[2]) + ' ' + Math.round(m[3]) : '255 255 255';
  }
  function natFeed(a, e) {
    const q = a.st.pts, n = q.length >> 2; if (!n) return;
    const k = window.devicePixelRatio || 1, ox = R.left, oy = R.top;
    if (!a.nat) {
      if (NI.live) natDrop(false);
      a.nat = NI.live = ++NI.id; a.natN = 0;
      natApi.wetSend('S ' + a.nat + ' ' + natRGB(inkCol(a.st)) + ' ' + Math.round(ox * k) + ' ' + Math.round(oy * k) + ' ' + Math.round(R.width * k) + ' ' + Math.round(R.height * k));
    }
    // smoothing still settles the last few points, so those are sent again each time
    const i0 = Math.max(0, Math.min(a.natN, n) - 20); let s = 'P ' + a.nat + ' ' + i0 + ' ' + (n - i0);
    for (let i = i0; i < n; i++) s += ' ' + ((q[i * 4] * cam.s + cam.x + ox) * k).toFixed(1) + ' ' + ((q[i * 4 + 1] * cam.s + cam.y + oy) * k).toFixed(1) + ' ' + (q[i * 4 + 2] * cam.s * k).toFixed(2);
    // the nib itself, and a short reach ahead of it along its direction of travel
    const lead = S().natLead != null ? +S().natLead : 14, sp = Math.hypot(a.vx || 0, a.vy || 0); let nx = a.px, ny = a.py, tx = nx, ty = ny;
    if (sp > 0 && sp * lead > 1.5 && e.timeStamp - (a.pt || 0) < 30) { const d = Math.min(sp * lead, 40) / sp; tx = nx + a.vx * d; ty = ny + a.vy * d; }
    s += ' T ' + ((nx + ox) * k).toFixed(1) + ' ' + ((ny + oy) * k).toFixed(1) + ' ' + ((tx + ox) * k).toFixed(1) + ' ' + ((ty + oy) * k).toFixed(1);
    a.natN = n; natApi.wetSend(s);
  }
  let inkPres = null;   // the delegated ink trail, when Windows and the graphics driver support it
  if (!window.INK_SIDE && navigator.ink && navigator.ink.requestPresenter) navigator.ink.requestPresenter({ presentationArea: vp }).then(p => { inkPres = p; }).catch(() => { });
  vp.addEventListener('pointerrawupdate', e => {
    if (!act || act.id !== e.pointerId || act.type !== 'stroke' || S().penFast === false) return;
    act.raw = true; PS.raw = true; if (e.pointerType === 'pen') penUntil = performance.now() + 250; feedStroke(e);
  });
  vp.addEventListener('pointermove', e => {
    if (!R) R = vp.getBoundingClientRect();
    const x = e.clientX - R.left, y = e.clientY - R.top;
    if (e.pointerType === 'pen') penUntil = performance.now() + 250;
    if (touches.has(e.pointerId)) return touchMove(e.pointerId, x, y);
    if (!act || act.id !== e.pointerId) {
      if (e.pointerType !== 'touch') { const was = lastPT; hover = { x, y }; lastPT = e.pointerType; const ph = e.pointerType === 'pen' && (penInks() || A.tool === 'eraser'); vp.classList.toggle('penhov', ph); if (ph || was === 'pen' || A.tool === 'gap') invalidateLive(); else if (A.tool === 'shape') Shapes.hover(x, y); }
      return;
    }
    if (act.type === 'stroke') { if (!act.raw) feedStroke(e); else if (!act.nat && e.isTrusted && quick && inkPres && !PS.dead && !act.fade && !act.snap && S().penFast !== false && ['windows', 'both'].includes(S().inkTip || 'windows') && act.st.b.blend !== 'multiply') trail(e); return; }
    let evs = e.getCoalescedEvents ? e.getCoalescedEvents() : []; if (!evs.length) evs = [e];
    for (const ev of evs) {
      const ex = ev.clientX - R.left, ey = ev.clientY - R.top, [wx, wy] = toW(ex, ey);
      if (act.type === 'stroke') { hover = { x: ex, y: ey }; addPt(ev, ex, ey); }
      else if (act.type === 'erase') { hover = { x: ex, y: ey }; eraseAt(wx, wy); }
      else if (act.type === 'lasso') act.pts.push(wx, wy);
      else if (act.type === 'marq') { act.x1 = wx; act.y1 = wy; if (Math.hypot(ex - act.px, ey - act.py) > 5) act.on = true; }
      else if (act.type === 'shape') Shapes.move(ev, ex, ey, wx, wy);
      else if (act.type === 'gap') gapMove(act, ex, ey, wx, wy);
      else if (act.type === 'pan') { cam.x += ex - act.lx; cam.y += ey - act.ly; act.lx = ex; act.ly = ey; }
      else if (act.type === 'move') { act.moved = true; let dx = wx - act.sx, dy = wy - act.sy; const b = act.wb; if (A.Snap) { const q = A.Snap.fit([b[0] + dx, b[1] + dy, b[2] + dx, b[3] + dy], 'all', 'all', e.altKey); dx += q[0]; dy += q[1]; } applyXform(act, 1, 0, 0, dx, dy); }
      else if (act.type === 'scale') { act.moved = true; applyXform(act, Math.max(.02, Math.hypot(wx - act.ax, wy - act.ay) / act.d0), act.ax, act.ay, 0, 0); }
    }
    if (act.type === 'pan') camChanged(); else if (act.type === 'stroke' || act.type === 'lasso' || act.type === 'erase' || act.type === 'marq') invalidateLive(); else invalidate();
  });

  function touchMove(id, x, y) {
    const t = touches.get(id);
    if (touches.size === 1) {
      if (tap && Math.hypot(x - tap.x, y - tap.y) > 8) tap.ok = false;
      if (!tap || !tap.ok) { cam.x += x - t.x; cam.y += y - t.y; camChanged(); }
      t.x = x; t.y = y; return;
    }
    tap = null;
    const [a, b] = [...touches.values()];
    const c0x = (a.x + b.x) / 2, c0y = (a.y + b.y) / 2, d0 = Math.hypot(a.x - b.x, a.y - b.y);
    t.x = x; t.y = y;
    const c1x = (a.x + b.x) / 2, c1y = (a.y + b.y) / 2, d1 = Math.hypot(a.x - b.x, a.y - b.y);
    cam.x += c1x - c0x; cam.y += c1y - c0y;
    if (d0 > 0 && d1 > 0) A.zoomAt(c1x, c1y, d1 / d0); else camChanged();
  }

  const onUp = e => {
    if (e.pointerType === 'pen') penUntil = performance.now() + 250;
    if (touches.has(e.pointerId)) {
      touches.delete(e.pointerId);
      if (tap && tap.ok && e.type === 'pointerup' && performance.now() - tap.t < 400 && tap.onObj && A.tool === 'type' && !tap.tgt.closest('[contenteditable=true],textarea,input,select,button')) { const o = A.page.objs.find(x => x.id === tap.ob.dataset.id); if (o) selectObj(o); }
      else if (tap && tap.ok && e.type === 'pointerup' && performance.now() - tap.t < 400 && !tap.onObj && (A.tool === 'type' || ((A.tool === 'pen' || A.tool === 'lasso') && S().autoInk && !S().touchDraw))) { A.setTool('type'); A.createText(tap.x, tap.y, '', 80); }
      tap = null; return;
    }
    if (!act || act.id !== e.pointerId) return;
    if (!R) R = vp.getBoundingClientRect();
    const x = e.clientX - R.left, y = e.clientY - R.top, a = act; act = null;
    if (a.type === 'marq') {
      if (!a.on && A.tool === 'lasso') { const s = newSel(), st = strokeAt(a.x0, a.y0); if (st) { s.ids.add(st.id); setSel(s); return drawAll(); } }
      if (!a.on) { setSel(null); drawLive(); if (e.type === 'pointerup' && (A.tool !== 'lasso' || S().autoInk)) typeAt(e.clientX, e.clientY, x, y); return; }
      const x0 = Math.min(a.x0, a.x1), y0 = Math.min(a.y0, a.y1), x1 = Math.max(a.x0, a.x1), y1 = Math.max(a.y0, a.y1);
      const s = pick((px, py) => px >= x0 && px <= x1 && py >= y0 && py <= y1);
      if (selCount(s)) { A.setTool('lasso'); setSel(s); }
      return drawAll();
    }
    if (a.type === 'stroke') { act = a; endStroke(e, x, y); act = null; return drawLive(); }
    if (a.type === 'lasso') {
      act = a; const s = endLasso(x, y); act = null;
      if (!s && a.mouse && S().autoInk && e.type === 'pointerup' && Math.hypot(x - a.px, y - a.py) < 5) { drawLive(); return typeAt(e.clientX, e.clientY, x, y); }
    }
    else if (a.type === 'shape') Shapes.up(e, x, y);
    else if (a.type === 'move' || a.type === 'scale') { A.Snap && A.Snap.end(); if (a.moved) commitXform(a); }
    else if (a.type === 'gap') { if (a.xf && a.d) commitXform(a.xf); }
    else if (a.before) commitInk(a.before);
    drawAll();
  };
  vp.addEventListener('pointerup', onUp); vp.addEventListener('pointercancel', onUp);
  vp.addEventListener('pointerleave', () => { hover = null; invalidateLive(); });
  vp.addEventListener('dblclick', e => { if (A.tool !== 'shape' || e.target.closest('.shEd')) return; const r = vp.getBoundingClientRect(); Shapes.dbl(e.clientX - r.left, e.clientY - r.top); });

  // ---------- context menus: each kind of thing gets its own ----------
  const INK = ['#1f1f1f', '#7f7f7f', '#c00000', '#d83b01', '#ffb900', '#107c10', '#0078d4', '#7719aa', '#e3008c'];
  function selMenu(x, y) {
    const s = A.sel, items = [];
    if (s.ids.size) items.push({ head: 'Ink color' }, { sw: INK, show: A.vc, fn: c => A.recolorSel(c) }, { row: [['Thinner', () => A.weightSel(.8)], ['Thicker', () => A.weightSel(1.25)], ['Smoother', () => A.smoothSel()]] }, ['Solve as math', () => A.solveSel()], null);
    items.push(['Duplicate', A.dupSel], ['Move to layer…', () => layerMenu(x, y)], ...(A.selExtra ? A.selExtra() : []), ['Delete', A.deleteSel]);
    A.menu(x, y, items);
  }
  function objMenu(x, y, o) {
    const el = objEl(o.id), items = [], focus = sel => { A.setTool('type'); const t = objEl(o.id).querySelector(sel); t && t.focus(); };
    if (A.tool !== 'type') A.setTool('type'); selectObj(o);
    if (o.type === 'text') items.push(['Edit text', () => focus('.body')]);
    if (o.type === 'code') items.push(['Edit code', () => focus('textarea')], ['Copy code', () => navigator.clipboard && navigator.clipboard.writeText(o.text || '')]);
    if (o.type === 'table') items.push(['Edit table', () => focus('.cell')]);
    if (o.type === 'er') items.push(['Edit the code…', () => A.editER(o)], ['Tidy the tables', () => { const before = JSON.stringify(o); o.pos = {}; A.undoable(o, before); A.rebuildObj(o); }]);
    if (o.type === 'image') items.push(['Edit picture… (crop, shape, shadow, glow)', () => A.editPicture(o)], [(o.fx ? '\u2713 ' : '') + 'Shadow', () => { const before = JSON.stringify(o); if (o.fx) delete o.fx; else o.fx = { t: 'shadow', s: 1 }; A.undoable(o, before); A.rebuildObj(o); }], ['Original size', () => { const before = JSON.stringify(o), im = el.querySelector('img'); o.h = o.w * im.naturalHeight / im.naturalWidth; o.k = 1 / cam.s; A.undoable(o, before); positionObjs(); }]);
    items.push(['Duplicate', () => { const c = JSON.parse(JSON.stringify(o)); c.id = uid(); c.x += 24 * o.k; c.y += 24 * o.k; A.addObj(c); selectObj(c); }],
      ['Bring to front', () => order(o, true)], ['Send to back', () => order(o, false)], ['Move to layer…', () => layerMenu(x, y, [o])], ...(A.selExtra ? A.selExtra() : [null]), ['Delete', () => removeObj(o, true)]);
    A.menu(x, y, items);
  }
  function pageMenu(x, y, sx, sy) {
    const [wx, wy] = toW(sx, sy), at = fn => () => { A.setTool('type'); A.nextSpot = { x: wx, y: wy, k: 1 / cam.s }; fn(); };
    const items = [['Type here', () => typeAt(x, y, sx, sy)], ['Paste', () => A.pasteAt(sx, sy)], null,
      ['Table', at(() => A.insertTable())], ['Code box', at(() => A.insertCode())], ['Equation', () => { A.setTool('type'); A.createText(sx, sy, '', 0, true); setTimeout(() => { const lo = LD.get(A.curLy().id), b = lo && lo.lo.lastElementChild && lo.lo.lastElementChild.querySelector('.body'); b && b.focus(); A.openEquation(); }, 20); }],
      ['Picture', () => { A.nextImg = { x: sx, y: sy }; $('#imgFile').click(); }], ['Camera', () => A.openCamera && A.openCamera({ x: sx, y: sy })], null, ['Select all', A.selectAll], ['Fit everything in view', A.fit]];
    if (A.pageMenuExtra) items.push(...A.pageMenuExtra(wx, wy, sx, sy));
    if (A.page.doc) items.push(null, ['Add a sheet', () => A.addSheet()], null, ...(A.docMenuItems ? A.docMenuItems(wx, wy) : []));
    A.menu(x, y, items);
  }
  function order(o, front) {
    const before = A.page.objs, rest = before.filter(x => x !== o); A.page.objs = front ? rest.concat(o) : [o].concat(rest); const after = A.page.objs;
    A.pushUndo(() => { A.page.objs = before; }, () => { A.page.objs = after; }); reorderDom(); A.dirty();
  }
  const reorderDom = () => { for (const o of A.page.objs) { const el = objEl(o.id); el && loOf(o).append(el); } };
  vp.addEventListener('contextmenu', e => {
    if (e.target.closest('.shEd,.mchip,textarea,.cell')) return;
    e.preventDefault(); if (lastPT === 'pen' || !A.page) return;
    const r = vp.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, [wx, wy] = toW(x, y);
    const txt = e.target.closest('.body,.t'); if (txt) return A.textMenu(e.clientX, e.clientY, txt);
    if (A.sel) { const b = selScreen(); if (x > b[0] && x < b[2] && y > b[1] && y < b[3]) return selMenu(e.clientX, e.clientY); }
    const oe = e.target.closest('.obj:not(.title)'), o = oe ? A.page.objs.find(o => o.id === oe.dataset.id) : (A.tool !== 'shape' && objAt(wx, wy));
    if (o) return objMenu(e.clientX, e.clientY, o);
    if (Shapes.hit(wx, wy)) { A.setTool('shape'); Shapes.pick(wx, wy); return Shapes.menu(e.clientX, e.clientY); }
    const st = strokeAt(wx, wy);
    if (st) { A.setTool('lasso'); const s = newSel(); s.ids.add(st.id); setSel(s); drawLive(); return selMenu(e.clientX, e.clientY); }
    pageMenu(e.clientX, e.clientY, x, y);
  });

  // ---------- objects ----------
  const objEl = A.objEl = id => vp.querySelector('#tbox > [data-id="' + id + '"], .lo > [data-id="' + id + '"]');
  const isEmpty = b => !b.textContent.replace(/[\s\u200b]/g, '') && !b.querySelector('img,hr,table,.fx');

  function place(el, o) {
    const sc = o.k * cam.s, x = o.x * cam.s + cam.x, y = o.y * cam.s + cam.y;
    if (o.type === 'text') { el.style.width = o.w ? o.w + 'px' : ''; el.style.maxWidth = o.w || o.aw ? 'none' : ''; el.style.height = o.h && o.w ? o.h + 'px' : ''; }
    else if (o.type === 'image') { el.style.width = o.w + 'px'; el.style.height = o.h + 'px'; A.picFx && A.picFx(el, o); }
    else if (o.type === 'code') el.style.minWidth = (o.w || 460) + 'px';
    const w = el.offsetWidth * sc, h = el.offsetHeight * sc, foc = el.contains(document.activeElement);
    const hide = !foc && (x > W || y > H || x + w < 0 || y + h < 0 || Math.max(w, h) < 1.5 || sc > 4000);
    el.style.visibility = hide ? 'hidden' : '';
    if (!hide) { let t = 'translate(' + x.toFixed(3) + 'px,' + y.toFixed(3) + 'px) scale(' + sc + ')'; if (o.rot || o.fh || o.fv) { const cw = el.offsetWidth / 2, ch = el.offsetHeight / 2; t += ' translate(' + cw + 'px,' + ch + 'px)' + (o.rot ? ' rotate(' + o.rot + 'deg)' : '') + (o.fh || o.fv ? ' scale(' + (o.fh ? -1 : 1) + ',' + (o.fv ? -1 : 1) + ')' : '') + ' translate(' + -cw + 'px,' + -ch + 'px)'; } el.style.transform = t; }
  }
  function positionObjs() {
    const t = objEl('title'); if (t) place(t, titlePos());
    for (const o of A.page.objs) { const el = objEl(o.id); if (el) place(el, o); }
    for (const f of A.placeHooks) f();
  }
  A.positionObjs = positionObjs;
  function selectObj(o) { A.selObj = o || null; markSel(); A.onObjSel && A.onObjSel(); }
  A.selectObj = selectObj;
  function removeObj(o, undoable) {
    const before = A.page.objs; if (!before.includes(o)) return;
    A.page.objs = before.filter(x => x !== o);
    if (undoable) { const after = A.page.objs; A.pushUndo(() => { A.page.objs = before; }, () => { A.page.objs = after; }); }
    if (A.selObj === o) A.selObj = null;
    syncObjs(); A.dirty();
  }
  A.removeObj = removeObj;
  A.addObj = o => {
    const before = A.page.objs; A.page.objs = before.concat(o); const after = A.page.objs;
    A.pushUndo(() => { A.page.objs = before; }, () => { A.page.objs = after; });
    syncObjs(); positionObjs(); A.dirty();
    const el = objEl(o.id); if (el) { el.classList.add('fresh'); setTimeout(() => el.classList.remove('fresh'), 400); }
  };
  A.rebuildObj = o => { const old = objEl(o.id), el = makeObj(o); if (old) old.replaceWith(el); else loOf(o).append(el); place(el, o); return el; };

  // Boxes move only once they are selected (Settings: Move boxes), so a finger panning the page never drags one by mistake.
  function selFirst(e, t) {
    const m = S().selMove || 'touch'; if (m === 'off' || (m === 'touch' && e.pointerType !== 'touch')) return false;
    const ob = t && t.closest && t.closest('.obj[data-id]'); return !ob || !A.selObj || A.selObj.id !== ob.dataset.id;
  }
  function dragObj(e, o, el, mode) {
    if (A.tool !== 'type' || e.button > 0) return;
    if (selFirst(e, el)) { if (e.pointerType !== 'touch') { e.preventDefault(); e.stopPropagation(); selectObj(o); } return; }   // the first tap or click only selects
    e.preventDefault(); e.stopPropagation(); selectObj(o); try { el.setPointerCapture(e.pointerId); } catch (_) { }
    const st = { x: o.x, y: o.y, w: o.w, h: o.h }, sx = e.clientX, sy = e.clientY, w0 = o.w || el.offsetWidth, r0 = objRect(o); let moved = false;
    A.Snap && A.Snap.begin(new Set([o.id]));
    const mv = ev => {
      if (ev.pointerId !== e.pointerId) return;
      let dx = (ev.clientX - sx) / cam.s, dy = (ev.clientY - sy) / cam.s; moved = true;
      if (mode === 'move') { if (A.Snap) { const q = A.Snap.fit([r0[0] + dx, r0[1] + dy, r0[2] + dx, r0[3] + dy], 'all', 'all', ev.altKey); dx += q[0]; dy += q[1]; } o.x = st.x + dx; o.y = st.y + dy; }
      else if (mode === 'w') { if (A.Snap) dx += A.Snap.fit([r0[0], r0[1], r0[2] + dx, r0[3]], 'r', '', ev.altKey)[0]; o.w = Math.max(o.type === 'code' ? 200 : 40, w0 + dx / o.k); }
      else { const f = Math.max(.05, (st.w + dx / o.k) / st.w); o.w = st.w * f; o.h = st.h * f; }
      positionObjs();
    };
    const up = ev => {
      if (ev.pointerId !== e.pointerId) return;
      el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); A.Snap && A.Snap.end();
      if (moved) { const en = { x: o.x, y: o.y, w: o.w, h: o.h }; A.pushUndo(() => Object.assign(o, st), () => Object.assign(o, en)); A.dirty(); }
    };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }
  A.dragObj = dragObj;

  function makeObj(o) {
    const el = document.createElement('div'); el.dataset.id = o.id;
    if (A.objTypes[o.type]) { el.className = 'obj ' + o.type; A.objTypes[o.type].make(o, el); }
    else if (o.type === 'text') {
      el.className = 'obj text' + (o.cover ? ' covtext' : '');
      el.innerHTML = '<div class="grip"></div><div class="body" contenteditable="true" spellcheck="false"></div><div class="rz"></div>';
      const b = el.children[1]; b.innerHTML = o.html || '<p><br></p>'; if (o.dir === 'rtl') b.dir = 'rtl';
      b.addEventListener('input', () => {
        // right-to-left boxes (Arabic…) keep their right edge and grow to the left; the first letters typed decide the box's direction
        const d = A.Bidi && A.Bidi.boxDir(b);
        if (d && d !== (o.dir || 'ltr')) turnBox(o, el, b, d, !o.w && (b.textContent.match(/\p{L}/gu) || []).length <= 1);
        else { const nw = el.offsetWidth; if (o.dir === 'rtl' && !o.w && el._lw && nw !== el._lw) { o.x -= (nw - el._lw) * o.k; place(el, o); } el._lw = nw; }
        o.html = b.innerHTML; A.dirty();
      });
      b.addEventListener('focus', () => { el._lw = el.offsetWidth; selectObj(null); });
      b.addEventListener('blur', e => {
        const to = e.relatedTarget; if (to && to.closest && to.closest('#ribbon,#tabs,#fxEd,#slash,#mini,.menu')) return;
        setTimeout(() => { if (isEmpty(b) && document.activeElement !== b && $('#fxEd').hidden && !document.querySelector('.menu:not(#slash)')) removeObj(o, false); }, 0);
      });
      el.children[0].addEventListener('pointerdown', e => dragObj(e, o, el, 'move'));
      el.children[2].addEventListener('pointerdown', e => dragObj(e, o, el, 'w'));
    } else {
      el.className = 'obj image'; el.innerHTML = '<img draggable="false" alt=""><div class="rz"></div>'; el.firstChild.src = o.src;
      el.addEventListener('pointerdown', e => dragObj(e, o, el, e.target.classList.contains('rz') ? 'size' : 'move'));
    }
    A.objDeco && A.objDeco(o, el);   // look set in the Properties pane: opacity, effects, typography, border
    return el;
  }
  // A text box turns to read right to left (or back). Just after it was made (fresh), the side the caret started on
  // moves to the other edge, so the text still begins where you clicked; otherwise the box stays where it is.
  function turnBox(o, el, b, d, fresh) {
    const w0 = el._lw || el.offsetWidth, x0 = o.x;
    if (d === 'rtl') { o.dir = 'rtl'; b.dir = 'rtl'; } else { delete o.dir; b.removeAttribute('dir'); }
    const w1 = el.offsetWidth;
    if (fresh) o.x = d === 'rtl' ? x0 + (14 - w1) * o.k : x0 + (w0 - 14) * o.k;
    place(el, o); el._lw = w1;
  }
  // the keyboard language changed while an empty new box waits for text: turn it to match
  A.onTypeDir = d => {
    const a = document.activeElement, el = a && a.classList && a.classList.contains('body') && a.closest('.obj.text'); if (!el || !isEmpty(a)) return;
    const o = A.page.objs.find(x => x.id === el.dataset.id); if (!o || o.w || (o.dir || 'ltr') === d) return;
    a.querySelectorAll('[dir]').forEach(n => { if (!n.dataset.dl) n.removeAttribute('dir'); });
    turnBox(o, el, a, d, true); o.html = a.innerHTML;
  };
  function makeTitle() {
    const m = A.curPageMeta(), el = document.createElement('div'); el.className = 'obj title'; el.dataset.id = 'title';
    el.innerHTML = '<div class="t" contenteditable="true" spellcheck="false" data-ph="Untitled page"></div><div class="d"></div>';
    const t = el.firstChild; t.textContent = m.title || ''; t.dir = 'auto';
    el.lastChild.textContent = new Date(A.page.created || Date.now()).toLocaleString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hourCycle: 'h23', hour: '2-digit', minute: '2-digit' });
    t.addEventListener('input', () => { m.title = t.textContent.trim(); A.renderNav(); A.dirty(); });
    t.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); t.blur(); } });
    return el;
  }
  function syncObjs() {
    const keep = new Set(A.page.objs.map(o => o.id)); keep.add('title');
    for (const el of [...vp.querySelectorAll('.lo > [data-id]')]) if (!keep.has(el.dataset.id)) el.remove();
    if (!objEl('title')) tbox.prepend(makeTitle());
    const cur = A.curLy().id;
    for (const o of A.page.objs) { if (!o.ly) o.ly = cur; const lo = loOf(o), el = objEl(o.id); if (!el) lo.append(makeObj(o)); else if (el.parentNode !== lo) lo.append(el); }
    markSel();
  }

  A.createText = (sx, sy, html = '', delay = 0, noFocus) => {
    const [x, y] = toW(sx - 7, sy - 26), o = { id: uid(), type: 'text', x, y, k: 1 / cam.s, html };
    if (!html && A.typeDir && A.typeDir() === 'rtl') o.dir = 'rtl';   // typing Arabic (or another right-to-left language): the box opens to the left of the click
    A.page.objs = A.page.objs.concat(o); syncObjs();
    if (o.dir === 'rtl') { const el = objEl(o.id); o.x = toW(sx + 7, 0)[0] - el.offsetWidth * o.k; el._lw = el.offsetWidth; }
    positionObjs();
    const b = objEl(o.id).querySelector('.body');
    const put = () => { b.focus(); if (html) { const s = getSelection(); s.selectAllChildren(b); s.collapseToEnd(); } };
    if (!noFocus) { if (!delay) put(); setTimeout(() => { if (document.activeElement !== b || !delay) { if (document.activeElement !== b) put(); } }, delay); }   // focused at once, so the first letters typed right after the click are not lost
    return o;
  };
  A.insertImage = (file, sx, sy) => {
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        let src = fr.result, w = img.naturalWidth, h = img.naturalHeight; const M = 2400;
        if (Math.max(w, h) > M) {
          const f = M / Math.max(w, h), c = document.createElement('canvas'); c.width = Math.round(w * f); c.height = Math.round(h * f);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); src = c.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', .9); w = c.width; h = c.height;
        }
        const f = Math.min(1, 520 / w, H * .7 / h), dw = w * f, dh = h * f;
        if (sx == null) { sx = W / 2 - dw / 2; sy = H / 2 - dh / 2; }
        const [x, y] = toW(sx, sy), o = { id: uid(), type: 'image', x, y, k: 1 / cam.s, w: dw, h: dh, src }; if (S().imgShadow) o.fx = { t: 'shadow', s: .6 };
        A.setTool('type'); A.addObj(o); selectObj(o);
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  };
  A.pasteAt = async (sx, sy) => {
    try {
      for (const it of await navigator.clipboard.read()) {
        const t = it.types.find(t => t.startsWith('image/'));
        if (t) return A.insertImage(new File([await it.getType(t)], 'pasted', { type: t }), sx, sy);
        if (it.types.includes('text/plain')) { const s = await (await it.getType('text/plain')).text(); if (s === MARK && A.clip) return A.clipPaste(sx != null ? toW(sx, sy) : null); A.setTool('type'); const o = A.createText(sx, sy, '', 0, true); o.html = s.split('\n').map(l => '<p>' + (l.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])) || '<br>') + '</p>').join(''); A.rebuildObj(o); A.dirty(); return; }
      }
      A.toast('Nothing to paste');
    } catch (e) { A.toast('Press Ctrl+V to paste here'); }
  };
  document.addEventListener('paste', e => {
    const f = [...(e.clipboardData ? e.clipboardData.files : [])].find(f => f.type.startsWith('image/'));
    if (f) { e.preventDefault(); A.insertImage(f, hover ? hover.x : null, hover ? hover.y : null); }
  });
  vp.addEventListener('dragover', e => e.preventDefault());
  vp.addEventListener('drop', e => {
    e.preventDefault(); const r = vp.getBoundingClientRect(); let n = 0;
    for (const f of e.dataTransfer.files) {
      if (f.type.startsWith('image/')) { A.insertImage(f, e.clientX - r.left + n * 24, e.clientY - r.top + n * 24); n++; }
      else if (/\.docx?$/i.test(f.name)) A.importDocx(f);
      else if (f.type === 'application/pdf') A.importPdf(f);
    }
  });

  // ---------- layer operations (used by the Layers panel) ----------
  const allItems = () => [...A.page.strokes, ...A.page.objs, ...A.page.shapes, ...A.page.conns];
  // For changes that only move things between layers or edit the list: undo restores the list and every item's layer.
  function lyTxn(fn) {
    const items = allItems(), L0 = JSON.stringify(lys()), y0 = items.map(it => it.ly), c0 = A.page.curLy;
    fn();
    const L1 = JSON.stringify(lys()), y1 = items.map(it => it.ly), c1 = A.page.curLy;
    const put = (L, y, c) => () => { A.page.layers = JSON.parse(L); items.forEach((it, i) => it.ly = y[i]); A.page.curLy = c; };
    A.pushUndo(put(L0, y0, c0), put(L1, y1, c1)); refresh();
  }
  function layerMenu(x, y, only) {
    const s = A.sel, list = only || [...A.page.strokes.filter(t => s && s.ids.has(t.id)), ...(s ? [...s.objs] : []), ...A.page.shapes.filter(t => s && s.shapes.has(t.id))];
    if (!list.length) return;
    A.menu(x, y, [{ head: 'Move to layer' }, ...lys().slice().reverse().map(l => [(l.id === lyOf(list[0]) ? '✓ ' : '') + l.name, () => A.Ly.moveItems(list, l.id)])]);
  }
  const nextName = () => { let n = 0; for (const l of lys()) { const m = /^Layer (\d+)$/.exec(l.name); if (m) n = Math.max(n, +m[1]); } return 'Layer ' + (n + 1); };
  A.Ly = {
    list: lys, cur: () => A.curLy(), count: id => allItems().filter(it => lyOf(it) === id).length,
    use(id) { A.page.curLy = id; A.dirty(); A.onLayers && A.onLayers(); },
    set(id, props) { const l = lyById(id); if (!l) return; Object.assign(l, props); syncLayers(); if ('hidden' in props || 'locked' in props) { A.sel = null; drawAll(); } A.dirty(); A.onLayers && A.onLayers(); },
    add() { lyTxn(() => { const l = lys(), n = { id: 'l' + uid(), name: nextName(), op: 1 }; l.splice(l.indexOf(A.curLy()) + 1, 0, n); A.page.curLy = n.id; }); },
    rename(id, name) { const l = lyById(id); if (!l || !name || l.name === name) return; lyTxn(() => { l.name = name; }); },
    move(id, to) { lyTxn(() => { const l = lys(), i = l.findIndex(x => x.id === id); if (i < 0) return; const [x] = l.splice(i, 1); l.splice(Math.max(0, Math.min(l.length, to)), 0, x); }); },
    mergeDown(id) {
      const l = lys(), i = l.findIndex(x => x.id === id); if (i < 1) return A.toast('There is no layer below to merge into');
      const below = l[i - 1]; lyTxn(() => { for (const it of allItems()) if (lyOf(it) === id) it.ly = below.id; l.splice(i, 1); A.page.curLy = below.id; });
    },
    moveItems(list, id) { lyTxn(() => { for (const it of list) it.ly = id; }); A.sel = null; },
    del(id) {
      const l = lys(); if (l.length < 2) return A.toast('A page keeps at least one layer');
      const ly = lyById(id), n = A.Ly.count(id); if (n && !confirm('Delete "' + ly.name + '" and the ' + n + (n === 1 ? ' thing' : ' things') + ' on it?')) return;
      A.txn(() => {
        const on = it => lyOf(it) === id, i = l.indexOf(ly);
        A.page.strokes = A.page.strokes.filter(t => !on(t)); A.page.objs = A.page.objs.filter(t => !on(t));
        Shapes.delIds(new Set(A.page.shapes.filter(on).map(t => t.id))); A.page.conns = A.page.conns.filter(t => !on(t));
        l.splice(i, 1); A.page.curLy = (l[i - 1] || l[0]).id;
      });
    },
    dup(id) {
      const l = lys(), ly = lyById(id); if (!ly) return;
      A.txn(() => {
        const n = { ...ly, id: 'l' + uid(), name: ly.name + ' copy' }, on = it => lyOf(it) === id, map = {}, J = x => JSON.parse(JSON.stringify(x));
        l.splice(l.indexOf(ly) + 1, 0, n);
        A.page.strokes = A.page.strokes.concat(A.page.strokes.filter(on).map(t => ({ ...t, id: uid(), ly: n.id, pts: t.pts.slice() })));
        A.page.objs = A.page.objs.concat(A.page.objs.filter(on).map(t => Object.assign(J(t), { id: uid(), ly: n.id })));
        A.page.shapes = A.page.shapes.concat(A.page.shapes.filter(on).map(t => { const c = Object.assign(J(t), { id: uid(), ly: n.id }); map[t.id] = c.id; return c; }));
        A.page.conns = A.page.conns.concat(A.page.conns.filter(on).map(t => { const c = Object.assign(J(t), { id: uid(), ly: n.id }); if (c.a && map[c.a.id]) c.a.id = map[c.a.id]; if (c.b && map[c.b.id]) c.b.id = map[c.b.id]; return c; }));
        A.page.curLy = n.id;
      });
    }
  };

  // Whole-page snapshots, for changes that rearrange a document (moving, adding or removing PDF pages).
  A.pageSnap = () => JSON.stringify({ strokes: A.page.strokes, objs: A.page.objs, shapes: A.page.shapes, conns: A.page.conns, doc: A.page.doc, layers: A.page.layers });
  A.restorePage = j => { Object.assign(A.page, JSON.parse(j)); A.sel = null; A.selObj = null; for (const el of [...vp.querySelectorAll('.lo > [data-id]')]) el.remove(); syncLayers(); syncObjs(); drawAll(); A.dirty(); A.onDocChange && A.onDocChange(); };
  A.docTxn = fn => { const b = A.pageSnap(); fn(); const a = A.pageSnap(); A.pushUndo(() => A.restorePage(b), () => A.restorePage(a)); for (const el of [...vp.querySelectorAll('.lo > [data-id]')]) el.remove(); syncObjs(); drawAll(); A.dirty(); A.onDocChange && A.onDocChange(); };

  // ---------- public ----------
  A.setTool = t => {
    const was = A.tool; A.tool = t; lyBox.classList.toggle('inert', t !== 'type'); tbox.classList.toggle('inert', t !== 'type'); vp.dataset.tool = t;
    if (t !== 'lasso') A.sel = null;
    if (t !== 'type') A.selObj = null;
    markSel();
    if (t !== 'shape' && was === 'shape') Shapes.clear();
    invalidate(); A.onTool && A.onTool();
  };
  A.redraw = drawAll;
  // White-paper pages (and every PDF or document page) stay light even in the dark theme.
  A.applyPaper = () => {
    const L = A.page.doc && A.Pdf && A.Pdf.look(), ld = L ? (parseInt(L.bg.slice(1, 3), 16) * .3 + parseInt(L.bg.slice(3, 5), 16) * .59 + parseInt(L.bg.slice(5, 7), 16) * .11) < 128 : null;
    A.dark = L ? ld : A.themeDark && !A.page.light;   // with a dark page look, ink is shown light like on a dark page
    if (A.Pdf) { A.Pdf.ensure(); document.body.classList.toggle('pdflookon', !!(A.Pdf.look())); }
    vp.classList.toggle('paper', !A.dark && (A.themeDark || !!L)); vp.classList.toggle('lookdark', !!L && ld && !A.themeDark); vp.classList.toggle('doc', !!A.page.doc); vp.classList.toggle('pdflook', !!L);
  };
  A.onOpen = () => {
    const p = A.page; Object.assign(cam, p.cam || { x: 48, y: 36, s: 1 });
    p.shapes = p.shapes || []; p.conns = p.conns || []; A.applyPaper();
    A.undoStack = []; A.redoStack = []; A.sel = null; A.selObj = null; A.tsel = null; act = null; touches.clear(); Shapes.clear(); A.mathReset && A.mathReset();
    p.objs = p.objs.filter(o => o.type !== 'text' || /<(img|hr|table)|class="fx"/.test(o.html || '') || (o.html || '').replace(/<[^>]*>|&nbsp;|\s/g, ''));
    if (p.objs.some(o => /class="fx"/.test(o.html || '') || (o.type === 'table' && /class=\\?"fx/.test(JSON.stringify(o.cells))))) A.need('math', true).catch(() => { });
    if (p.doc && p.doc.sheets.some(s => s.file)) A.need('pdf', true).then(invalidate).catch(() => { });
    for (const d of LD.values()) d.el.remove(); LD.clear(); tbox.innerHTML = '';
    const first = lys()[0].id; for (const it of [...p.strokes, ...p.objs, ...p.shapes, ...p.conns]) if (!it.ly) it.ly = first;   // pages from before layers: everything starts on the first one
    syncLayers(); syncObjs(); resize(); A.onLayers && A.onLayers();
    vp.classList.remove('pagein'); if (!A.quietOpen) { void vp.offsetWidth; vp.classList.add('pagein'); }
  };
})();
