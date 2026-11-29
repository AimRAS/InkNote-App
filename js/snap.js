// Snapping and arranging: while you move or resize text boxes, pictures, shapes or a selection, their edges and centres
// snap to other items, to the edges and middle of PDF pages, to equal spacing between neighbours and to the canvas grid,
// with guides that show why. With two or more things selected, a small bar offers align and distribute.
// Hold Alt while dragging to move freely.
(() => {
  const A = App, $ = s => document.querySelector(s);
  const DEF = { on: true, objects: true, ink: true, centers: true, spacing: true, page: true, margin: 8, grid: true, resize: true, straight: true, labels: true, dist: 7, bar: true, nudge: 1, color: '#f0447a' };
  const S = () => { const s = A.tree.settings; if (!s.snap) s.snap = {}; for (const k in DEF) if (s.snap[k] === undefined) s.snap[k] = DEF[k]; return s.snap; };   // fills in missing options, keeps the same object
  const vp = $('#viewport'), NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); svg.id = 'guides'; vp.append(svg);
  let T = null;   // what can be snapped to, gathered when a drag starts

  // ---------- what is on the page ----------
  const shapeRect = s => [s.x, s.y, s.x + s.w, s.y + s.h];
  function itemRects(skip) {
    const out = [];
    for (const o of A.page.objs) if (!skip.has(o.id)) { const r = A.objRect && A.objRect(o); if (r && r[2] > r[0]) out.push(r); }
    for (const s of A.page.shapes || []) if (!skip.has(s.id) && s.t !== 'pool') out.push(shapeRect(s));
    if (S().ink) out.push(...inkGroups(A.page.strokes.filter(t => !skip.has(t.id))).map(g => g.r));
    return out;
  }
  // handwriting and drawings as whole groups (strokes that touch), so a written word is one thing to line up with
  function inkGroups(strokes, pad = 14) {
    const box = s => [s.bb[0] - pad, s.bb[1] - pad, s.bb[2] + pad, s.bb[3] + pad], groups = [];
    for (const s of strokes) {
      if (!s.bb || s.cv) continue; const b = box(s), touch = groups.filter(g => g.b[0] < b[2] && g.b[2] > b[0] && g.b[1] < b[3] && g.b[3] > b[1]); const g = { list: [s], b };
      for (const t of touch) { g.list.push(...t.list); g.b = [Math.min(g.b[0], t.b[0]), Math.min(g.b[1], t.b[1]), Math.max(g.b[2], t.b[2]), Math.max(g.b[3], t.b[3])]; groups.splice(groups.indexOf(t), 1); }
      groups.push(g);
    }
    for (const g of groups) g.r = [g.b[0] + pad, g.b[1] + pad, g.b[2] - pad, g.b[3] - pad];
    return groups;
  }
  function begin(skip) {
    const v = vp.getBoundingClientRect(), k = A.cam.s, view = [-A.cam.x / k - 400, -A.cam.y / k - 400, (v.width - A.cam.x) / k + 400, (v.height - A.cam.y) / k + 400];
    const near = r => r[2] > view[0] && r[0] < view[2] && r[3] > view[1] && r[1] < view[3];
    T = { items: itemRects(skip || new Set()).filter(near), pages: A.page.doc ? A.sheets().map(s => [s.x, s.y, s.x + s.w, s.y + s.h, s]).filter(near) : [] };
  }
  function end() { T = null; svg.innerHTML = ''; }

  // the grid a point would snap to: world spacing and origin (per PDF page, or the whole canvas)
  function grid(wx, wy) {
    const t = A.page.bg; if (!t || t === 'none' || t === 'hex' || t === 'staff' || t === 'calli') return null;
    const g = A.gridOf(), sub = Math.max(1, g.sub | 0), f = sub > 1 ? sub : 5; let P = g.size * A.cam.s;
    if (g.mode === 'adapt') { const lo = sub > 1 ? g.detail * sub : g.detail * 2.5; while (P < lo) P *= f; while (P >= lo * f) P /= f; }
    const s2 = P / sub, step = (sub > 1 && s2 >= 3 ? s2 : P) / A.cam.s; let ox = 0, oy = 0;
    if (A.page.doc && A.page.pdfGrid !== 'canvas') { const sh = A.sheets().find(s => wx >= s.x && wx <= s.x + s.w && wy >= s.y && wy <= s.y + s.h) || A.sheets()[0]; if (sh) { ox = sh.x; oy = sh.y; } }
    const ruled = t === 'lines' || t === 'ruledm' || t === 'cornell';
    return { step, ox, oy, x: !ruled && t !== 'iso' && t !== 'isodots', y: t !== 'iso' };
  }

  // ---------- snapping a rectangle ----------
  // r: where the thing would be; mx / my: which of its edges move ('all' for a move, or 'l' / 'r' / 't' / 'b' for a resize)
  function fit(r, mx = 'all', my = 'all', free = false) {
    const st = S(); svg.innerHTML = ''; svg.style.setProperty('--gc', st.color || DEF.color); if (!T || !st.on || free || ((mx !== 'all' || my !== 'all') && !st.resize)) return [0, 0];
    const tol = st.dist / A.cam.s, cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2;
    const px = mx === 'all' ? (st.centers ? [r[0], cx, r[2]] : [r[0], r[2]]) : mx === 'l' ? [r[0]] : mx === 'r' ? [r[2]] : [];
    const py = my === 'all' ? (st.centers ? [r[1], cy, r[3]] : [r[1], r[3]]) : my === 't' ? [r[1]] : my === 'b' ? [r[3]] : [];
    let bx = null, by = null;
    const tryX = (v, kind, extra) => { for (const m of px) { const d = v - m; if (Math.abs(d) <= tol && (!bx || Math.abs(d) < Math.abs(bx.d) - 1e-6)) bx = { d, kind, extra }; } };
    const tryY = (v, kind, extra) => { for (const m of py) { const d = v - m; if (Math.abs(d) <= tol && (!by || Math.abs(d) < Math.abs(by.d) - 1e-6)) by = { d, kind, extra }; } };
    if (st.objects) for (const t of T.items) { (st.centers ? [t[0], (t[0] + t[2]) / 2, t[2]] : [t[0], t[2]]).forEach(v => tryX(v, 'obj')); (st.centers ? [t[1], (t[1] + t[3]) / 2, t[3]] : [t[1], t[3]]).forEach(v => tryY(v, 'obj')); }
    if (st.page) for (const p of T.pages) {
      const m = Math.min(p[2] - p[0], p[3] - p[1]) * (st.margin || 0) / 100;   // a comfortable margin inside the page
      [p[0], p[0] + m, (p[0] + p[2]) / 2, p[2] - m, p[2]].forEach(v => tryX(v, 'page', p)); [p[1], p[1] + m, (p[1] + p[3]) / 2, p[3] - m, p[3]].forEach(v => tryY(v, 'page', p));
    }
    if (A.rulerGuides) for (const g of A.rulerGuides()) { if (g.a === 'x') tryX(g.p, 'guide'); else tryY(g.p, 'guide'); }   // ruler guides
    // equal spacing between neighbours in a row or a column
    const gaps = [];
    if (st.spacing && mx === 'all') {
      const w = r[2] - r[0], row = T.items.filter(t => t[3] > r[1] && t[1] < r[3]);
      const L = row.filter(t => t[2] <= r[0] + tol).sort((a, b) => b[2] - a[2]), R = row.filter(t => t[0] >= r[2] - tol).sort((a, b) => a[0] - b[0]);
      const cand = [];
      if (L[0] && R[0]) cand.push({ x: (L[0][2] + R[0][0] - w) / 2, segs: () => [[L[0][2], 'L'], [R[0][0], 'R']] });
      if (L[0] && L[1] && L[1][2] < L[0][0]) { const g = L[0][0] - L[1][2]; cand.push({ x: L[0][2] + g, g, pair: [L[1], L[0]] }); }
      if (R[0] && R[1] && R[1][0] > R[0][2]) { const g = R[1][0] - R[0][2]; cand.push({ x: R[0][0] - g - w, g, pair: [R[0], R[1]], right: true }); }
      for (const c of cand) { const d = c.x - r[0]; if (Math.abs(d) <= tol && (!bx || Math.abs(d) < Math.abs(bx.d) - 1e-6)) bx = { d, kind: 'gapx', c, L: L[0], R: R[0] }; }
      const h = r[3] - r[1], col = T.items.filter(t => t[2] > r[0] && t[0] < r[2]);
      const U = col.filter(t => t[3] <= r[1] + tol).sort((a, b) => b[3] - a[3]), D = col.filter(t => t[1] >= r[3] - tol).sort((a, b) => a[1] - b[1]);
      const cy2 = [];
      if (U[0] && D[0]) cy2.push({ y: (U[0][3] + D[0][1] - h) / 2 });
      if (U[0] && U[1] && U[1][3] < U[0][1]) { const g = U[0][1] - U[1][3]; cy2.push({ y: U[0][3] + g, g, pair: [U[1], U[0]] }); }
      if (D[0] && D[1] && D[1][1] > D[0][3]) { const g = D[1][1] - D[0][3]; cy2.push({ y: D[0][1] - g - h, g, pair: [D[0], D[1]] }); }
      for (const c of cy2) { const d = c.y - r[1]; if (Math.abs(d) <= tol && (!by || Math.abs(d) < Math.abs(by.d) - 1e-6)) by = { d, kind: 'gapy', c, U: U[0], D: D[0] }; }
    }
    // the canvas grid comes last: only when nothing else is close
    if (st.grid) {
      const g = grid(r[0], r[1]);
      if (g) {
        const sn = (v, o) => o + Math.round((v - o) / g.step) * g.step;
        if (!bx && g.x && px.length) { const m = px[0], d = sn(m, g.ox) - m; if (Math.abs(d) <= Math.max(tol, g.step / 2)) bx = { d, kind: 'grid' }; }
        if (!by && g.y && py.length) { const m = py[0], d = sn(m, g.oy) - m; if (Math.abs(d) <= Math.max(tol, g.step / 2)) by = { d, kind: 'grid' }; }
      }
    }
    const dx = bx ? bx.d : 0, dy = by ? by.d : 0, R2 = [r[0] + dx, r[1] + dy, r[2] + dx, r[3] + dy];
    draw(R2, bx, by, px.map(v => v + dx), py.map(v => v + dy));
    return [dx, dy];
  }

  // ---------- guides ----------
  function draw(r, bx, by, xs, ys) {
    const k = A.cam.s, X = x => x * k + A.cam.x, Y = y => y * k + A.cam.y, eps = .5 / k; let h = '';
    const line = (x1, y1, x2, y2, cls) => { h += '<line class="' + (cls || 'g') + '" x1="' + X(x1).toFixed(1) + '" y1="' + Y(y1).toFixed(1) + '" x2="' + X(x2).toFixed(1) + '" y2="' + Y(y2).toFixed(1) + '"/>'; };
    const pill = (x, y, t) => { if (!S().labels) return; h += '<g class="pill" transform="translate(' + X(x).toFixed(1) + ',' + Y(y).toFixed(1) + ')"><rect x="-' + (t.length * 3.4 + 7) + '" y="-9" width="' + (t.length * 6.8 + 14) + '" height="18" rx="9"/><text text-anchor="middle" y="4">' + t + '</text></g>'; };
    const all = [...T.items, ...(S().page ? T.pages : [])];
    if (bx && bx.kind !== 'grid' && bx.kind !== 'gapx') for (const v of xs) {   // every item lined up with the same x
      const hits = all.filter(t => [t[0], (t[0] + t[2]) / 2, t[2]].some(q => Math.abs(q - v) < eps) || (t[4] && Math.abs(t[0] + Math.min(t[2] - t[0], t[3] - t[1]) * (S().margin || 0) / 100 - v) < eps) || (t[4] && Math.abs(t[2] - Math.min(t[2] - t[0], t[3] - t[1]) * (S().margin || 0) / 100 - v) < eps));
      if (!hits.length) continue; const y0 = Math.min(r[1], ...hits.map(t => t[4] ? r[1] - 30 : t[1])), y1 = Math.max(r[3], ...hits.map(t => t[4] ? r[3] + 30 : t[3])); line(v, y0, v, y1, hits.some(t => t[4]) ? 'g pg' : 'g');
    }
    if (by && by.kind !== 'grid' && by.kind !== 'gapy') for (const v of ys) {
      const hits = all.filter(t => [t[1], (t[1] + t[3]) / 2, t[3]].some(q => Math.abs(q - v) < eps) || (t[4] && Math.abs(t[1] + Math.min(t[2] - t[0], t[3] - t[1]) * (S().margin || 0) / 100 - v) < eps) || (t[4] && Math.abs(t[3] - Math.min(t[2] - t[0], t[3] - t[1]) * (S().margin || 0) / 100 - v) < eps));
      if (!hits.length) continue; const x0 = Math.min(r[0], ...hits.map(t => t[4] ? r[0] - 30 : t[0])), x1 = Math.max(r[2], ...hits.map(t => t[4] ? r[2] + 30 : t[2])); line(x0, v, x1, v, hits.some(t => t[4]) ? 'g pg' : 'g');
    }
    const gapMark = (a, b, y, vert) => { if (vert) { line(y, a, y, b, 'gap'); pill(y, (a + b) / 2, String(Math.round(b - a))); } else { line(a, y, b, y, 'gap'); pill((a + b) / 2, y, String(Math.round(b - a))); } };
    if (bx && bx.kind === 'gapx') {
      const my = (r[1] + r[3]) / 2, c = bx.c;
      if (c.pair) { gapMark(c.pair[0][2], c.pair[1][0], (Math.max(c.pair[0][1], c.pair[1][1]) + Math.min(c.pair[0][3], c.pair[1][3])) / 2); if (c.right) gapMark(r[2], bx.R[0], my); else gapMark(bx.L[2], r[0], my); }
      else { gapMark(bx.L[2], r[0], my); gapMark(r[2], bx.R[0], my); }
    }
    if (by && by.kind === 'gapy') {
      const mx = (r[0] + r[2]) / 2, c = by.c;
      if (c.pair) { gapMark(c.pair[0][3], c.pair[1][1], (Math.max(c.pair[0][0], c.pair[1][0]) + Math.min(c.pair[0][2], c.pair[1][2])) / 2, true); if (by.D && c.pair[0] === by.D) gapMark(r[3], by.D[1], mx, true); else gapMark(by.U[3], r[1], mx, true); }
      else { gapMark(by.U[3], r[1], mx, true); gapMark(r[3], by.D[1], mx, true); }
    }
    if ((bx && bx.kind === 'grid') || (by && by.kind === 'grid')) h += '<circle class="gdot" cx="' + X(r[0]).toFixed(1) + '" cy="' + Y(r[1]).toFixed(1) + '" r="3.5"/>';
    svg.innerHTML = h;
  }

  // ---------- align and distribute ----------
  // The things to arrange: text boxes, pictures and shapes one by one; ink in groups that touch (so a handwritten word
  // stays one word).
  function units() {
    const out = [], sel = A.sel, shSel = Shapes.selected ? Shapes.selected() : [];
    if (sel) {
      for (const o of sel.objs) { const r = A.objRect(o); out.push({ r, mv: (dx, dy) => { o.x += dx; o.y += dy; } }); }
      for (const s of A.page.shapes) if (sel.shapes.has(s.id)) out.push({ r: shapeRect(s), mv: (dx, dy) => { s.x += dx; s.y += dy; }, s });
      for (const g of inkGroups(A.page.strokes.filter(s => sel.ids.has(s.id)))) { const r = g.r; out.push({ r, mv: (dx, dy) => { for (const s of g.list) { const p = s.pts; for (let i = 0; i < p.length; i += 4) { p[i] += dx; p[i + 1] += dy; } Brush.bounds(s); } } }); }
    } else for (const s of shSel) out.push({ r: shapeRect(s), mv: (dx, dy) => { s.x += dx; s.y += dy; }, s });
    return out;
  }
  function arrange(kind) {
    const u = units(); if (u.length < 2) return;
    A.txn(() => {
      const L = Math.min(...u.map(x => x.r[0])), Tp = Math.min(...u.map(x => x.r[1])), R = Math.max(...u.map(x => x.r[2])), B = Math.max(...u.map(x => x.r[3]));
      const CX = (L + R) / 2, CY = (Tp + B) / 2;
      for (const x of u) {
        const r = x.r, w = r[2] - r[0], h = r[3] - r[1];
        if (kind === 'left') x.mv(L - r[0], 0); if (kind === 'hcenter') x.mv(CX - (r[0] + w / 2), 0); if (kind === 'right') x.mv(R - r[2], 0);
        if (kind === 'top') x.mv(0, Tp - r[1]); if (kind === 'vcenter') x.mv(0, CY - (r[1] + h / 2)); if (kind === 'bottom') x.mv(0, B - r[3]);
      }
      if (kind === 'hdist' || kind === 'vdist') {
        const H = kind === 'hdist', s = u.slice().sort((a, b) => H ? a.r[0] - b.r[0] : a.r[1] - b.r[1]), size = x => H ? x.r[2] - x.r[0] : x.r[3] - x.r[1];
        const span = H ? R - L : B - Tp, gap = (span - s.reduce((n, x) => n + size(x), 0)) / (s.length - 1); let at = H ? L : Tp;
        for (const x of s) { x.mv(H ? at - x.r[0] : 0, H ? 0 : at - x.r[1]); at += size(x) + gap; }
      }
      if (kind === 'samew' || kind === 'sameh') { const sh = u.filter(x => x.s), m = Math.max(...sh.map(x => kind === 'samew' ? x.s.w : x.s.h)); for (const x of sh) x.s[kind === 'samew' ? 'w' : 'h'] = m; }
    });
    Shapes.changedOut && Shapes.changedOut(); A.invalidate && A.invalidate(); A.redraw(); place();
  }

  // ---------- the arrange bar ----------
  const IC = {
    left: 'M4 3v14M7 6h9v3H7zM7 11h5v3H7z', hcenter: 'M10 3v14M5 6h10v3H5zM7 11h6v3H7z', right: 'M16 3v14M4 6h9v3H4zM8 11h5v3H8z',
    top: 'M3 4h14M6 7h3v9H6zM11 7h3v5h-3z', vcenter: 'M3 10h14M6 5h3v10H6zM11 7h3v6h-3z', bottom: 'M3 16h14M6 4h3v9H6zM11 8h3v5h-3z',
    hdist: 'M3 4v12M17 4v12M8 6h4v8H8z', vdist: 'M4 3h12M4 17h12M6 8h8v4H6z', samew: 'M4 6h12v3H4zM4 12h12v3H4zM2 4v13M18 4v13', sameh: 'M5 4h3v12H5zM11 4h3v12h-3zM3 2h13M3 18h13'
  };
  const bar = document.createElement('div'); bar.id = 'arrbar'; bar.hidden = true; document.body.append(bar);
  const B = [['left', 'Align left edges'], ['hcenter', 'Align centres'], ['right', 'Align right edges'], null, ['top', 'Align tops'], ['vcenter', 'Align middles'], ['bottom', 'Align bottoms'], null, ['hdist', 'Spread out evenly across'], ['vdist', 'Spread out evenly down'], null, ['samew', 'Same width (shapes)'], ['sameh', 'Same height (shapes)']];
  for (const b of B) {
    if (!b) { const i = document.createElement('i'); if (bar.querySelector('[data-k=vdist]')) i.className = 'sepw'; bar.append(i); continue; }
    const e = document.createElement('button'); e.dataset.k = b[0]; e.title = b[1]; e.innerHTML = '<svg viewBox="0 0 20 20"><path d="' + IC[b[0]] + '"/></svg>';
    e.onpointerdown = ev => ev.preventDefault(); e.onclick = () => arrange(b[0]); bar.append(e);
  }
  function place() {
    const u = A.page && (A.sel || (Shapes.selected && Shapes.selected().length)) ? units() : [];
    if (u.length < 2 || A.dragging || !S().bar) { if (!bar.hidden) A.gone(bar, 'out-pop', () => { bar.hidden = true; }); return; }
    const k = A.cam.s, v = vp.getBoundingClientRect(), L = Math.min(...u.map(x => x.r[0])), Tp = Math.min(...u.map(x => x.r[1])), R = Math.max(...u.map(x => x.r[2]));
    const shapesOnly = u.every(x => x.s); bar.querySelectorAll('[data-k=samew],[data-k=sameh]').forEach(b => { b.hidden = !shapesOnly; }); bar.querySelector('.sepw').hidden = !shapesOnly;
    const was = bar.hidden; bar.hidden = false; const w = bar.offsetWidth;
    bar.style.left = Math.max(v.left + 8, Math.min(v.right - w - 8, v.left + ((L + R) / 2) * k + A.cam.x - w / 2)) + 'px';
    bar.style.top = Math.max(v.top + 8, v.top + Tp * k + A.cam.y - 58) + 'px';
    if (was) { bar.classList.remove('in'); void bar.offsetWidth; bar.classList.add('in'); }
  }
  let pt = 0; const later = () => { clearTimeout(pt); pt = setTimeout(place, 30); };
  addEventListener('pointerup', later, true); addEventListener('keyup', later, true); addEventListener('wheel', later, { passive: true });

  // ---------- moving the selection with the arrow keys ----------
  addEventListener('keydown', e => {
    if (!/^Arrow/.test(e.key) || e.ctrlKey || e.altKey || e.metaKey || !A.page) return;
    const t = document.activeElement; if (t && (t.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(t.tagName))) return;
    const u = A.sel || (Shapes.selected && Shapes.selected().length) ? units() : []; if (!u.length) return;
    e.preventDefault(); e.stopPropagation(); const st = S();
    let step = st.nudge === 'grid' ? ((grid(u[0].r[0], u[0].r[1]) || { step: 10 }).step) : +st.nudge || 1; if (e.shiftKey) step *= 10;
    const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0, dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
    A.txn(() => { for (const x of u) x.mv(dx, dy); }); Shapes.changedOut && Shapes.changedOut(); A.redraw(); later();
  }, true);

  // ---------- the magnet button on the zoom bar, with its options next to it ----------
  let grp = null;
  function button() {   // the magnet and its options arrow, as one item that can sit on any bar or on the tool panel
    if (grp) return grp; grp = document.createElement('span'); grp.className = 'snapg'; grp.dataset.item = 'snap';
    const b = document.createElement('button'); b.id = 'snapBtn';
    b.innerHTML = '<svg viewBox="0 0 20 20"><path d="M5 3v7a5 5 0 0010 0V3h-3.4v7a1.6 1.6 0 01-3.2 0V3zM5 6.4h3.4M11.6 6.4H15"/></svg>';
    const more = document.createElement('button'); more.id = 'snapMore'; more.title = 'Snapping options'; more.innerHTML = '<svg viewBox="0 0 20 20"><path d="M6 8l4 4 4-4"/></svg>';
    const upd = () => { if (!A.tree) return; b.classList.toggle('on', S().on); b.title = 'Snapping is ' + (S().on ? 'on' : 'off') + '. Click to switch it ' + (S().on ? 'off' : 'on') + ' (Ctrl+Shift+;). Hold Alt while dragging to move freely.'; };
    b.onclick = () => { const st = S(); st.on = !st.on; A.dirty(); upd(); A.toast('Snapping ' + (st.on ? 'on' : 'off')); const p = document.querySelector('.snappop input[data-k=on]'); if (p) p.checked = st.on; };
    b.oncontextmenu = e => { e.preventDefault(); options(b); }; more.onclick = () => document.querySelector('.snappop') ? A.gone(document.querySelector('.snappop'), 'out-pop', () => document.querySelectorAll('.snappop').forEach(x => x.remove())) : options(b);
    grp.append(b, more); A.snapUpd = upd; setTimeout(upd); return grp;
  }
  A.snapItem = button;
  function options(btn) {
    document.querySelectorAll('.snappop').forEach(x => x.remove());
    const c = document.createElement('div'); c.className = 'dpop snappop'; const st = S();
    c.innerHTML = '<h4>Snapping</h4>';
    let into = c; const add = el => { into.append(el); return el; };
    const sec = t => { const h = document.createElement('div'); h.className = 'snsec'; h.textContent = t; add(h); };
    const tog = (k, t, sub) => { const l = document.createElement('label'); l.className = 'chk'; const i = document.createElement('input'); i.type = 'checkbox'; i.dataset.k = k; i.checked = !!st[k]; i.onchange = () => { st[k] = i.checked; A.dirty(); A.invalidate && A.invalidate(); A.snapUpd && A.snapUpd(); dim(); place(); }; const s = document.createElement('span'); s.innerHTML = '<b></b><small></small>'; s.firstChild.textContent = t; s.lastChild.textContent = sub; l.append(i, s); return add(l); };
    const row = (t, el) => { const l = document.createElement('label'); l.className = 'rngrow'; const sp = document.createElement('span'); sp.textContent = t; l.append(sp, el); return add(l); };
    const range = (k, min, max, fmt) => { const w = document.createElement('span'); w.className = 'rng'; const r = document.createElement('input'), o = document.createElement('output'); r.type = 'range'; r.min = min; r.max = max; r.value = st[k]; const sh = () => o.textContent = fmt(+r.value); sh(); r.oninput = () => { st[k] = +r.value; sh(); A.dirty(); }; w.append(r, o); return w; };
    const select = (k, opts) => { const s = document.createElement('select'); for (const [v, t] of opts) { const o = document.createElement('option'); o.value = v; o.textContent = t; s.append(o); } s.value = String(st[k]); s.onchange = () => { st[k] = /^\d+$/.test(s.value) ? +s.value : s.value; A.dirty(); }; return s; };
    tog('on', 'Snapping', 'Hold Alt while dragging to move freely');
    const body = add(document.createElement('div')); body.className = 'snbody'; into = body;
    sec('Snap to'); tog('objects', 'Other items', 'Text boxes, pictures, tables and shapes'); tog('ink', 'Handwriting and drawings', 'Each written word or drawing as one item'); tog('centers', 'Centres as well as edges', 'Line up middles, not only sides'); tog('spacing', 'Equal spacing', 'Keep the same gap between neighbours'); tog('page', 'PDF pages', 'Edges, middle and a margin inside each page'); tog('grid', 'The canvas grid', 'When a grid, dots or lines are shown');
    row('Page margin', range('margin', 0, 20, v => v ? v + '%' : 'off'));
    sec('Behaviour'); tog('straight', 'Straighten lines', 'A connector whose ends are almost level is drawn as one straight line'); tog('resize', 'Snap while resizing', 'Edges being dragged also snap'); tog('labels', 'Show distances', 'Numbers on spacing guides'); tog('bar', 'Arrange bar', 'Align and distribute when several things are selected');
    row('Magnet strength', range('dist', 3, 20, v => v < 6 ? 'Gentle' : v < 11 ? 'Medium' : 'Strong'));
    row('Arrow keys move by', select('nudge', [[1, '1 point'], [2, '2 points'], [5, '5 points'], [10, '10 points'], ['grid', 'One grid step']]));
    const col = document.createElement('input'); col.type = 'color'; col.value = st.color || DEF.color; col.oninput = () => { st.color = col.value; A.dirty(); }; row('Guide colour', col);
    into = c; const foot = add(document.createElement('div')); foot.className = 'row'; const rs = document.createElement('button'); rs.className = 'tbtn'; rs.textContent = 'Reset'; rs.onclick = () => { A.tree.settings.snap = {}; S(); A.dirty(); A.snapUpd && A.snapUpd(); options(btn); }; foot.append(rs);
    function dim() { body.style.opacity = st.on ? '' : '.45'; body.style.pointerEvents = st.on ? '' : 'none'; }
    dim(); document.body.append(c); const q = btn.getBoundingClientRect(); c.style.left = Math.max(8, Math.min(innerWidth - c.offsetWidth - 8, q.right - c.offsetWidth)) + 'px'; c.style.top = (q.top - c.offsetHeight - 8 > 8 ? q.top - c.offsetHeight - 8 : Math.min(innerHeight - c.offsetHeight - 8, q.bottom + 8)) + 'px';
    setTimeout(() => addEventListener('pointerdown', function h(ev) { if (!c.isConnected) return removeEventListener('pointerdown', h, true); if (!c.contains(ev.target) && ev.target.closest && !ev.target.closest('#snapBtn,#snapMore')) { A.gone(c, 'out-pop', () => c.remove()); removeEventListener('pointerdown', h, true); } }, true));
  }
  A.Snap = { begin, fit, end, arrange, place, options: () => { const b = button().firstChild; options(b.isConnected && b.offsetWidth ? b : document.querySelector('#viewport')); }, toggle: () => button().firstChild.click() };
  const ready = A.onReady; A.onReady = () => { ready && ready(); A.snapUpd && A.snapUpd(); };
})();
