// Diagramming: shapes, connectors that stay attached, swimlanes, ER entities and sequence lifelines.
// Everything is vector data in page.shapes / page.conns and is drawn on its own canvas.
const Shapes = (() => {
  const A = App, TAU = Math.PI * 2;
  const DEF = { rect: [140, 70], round: [140, 70], pill: [130, 54], ellipse: [130, 80], diamond: [140, 90], para: [150, 70], hex: [150, 80], cyl: [90, 110], note: [130, 90], actor: [70, 120], entity: [190, 124], lifeline: [130, 320], poolh: [560, 300], poolv: [480, 360], text: [140, 40] };
  const TXT = { rect: 'Process', round: 'Step', pill: 'Start', ellipse: 'State', diamond: 'Decision?', para: 'Input', hex: 'Prepare', cyl: 'Database', note: 'Note', actor: 'User', entity: 'Entity\nPK id : int\nname : text\ncreated : date', lifeline: 'Object', poolh: 'Process\nLane 1\nLane 2\nLane 3', poolv: 'Process\nLane 1\nLane 2\nLane 3', text: 'Text' };
  const NAMES = { rect: 'Rectangle', round: 'Rounded', pill: 'Start / End', ellipse: 'Ellipse', diamond: 'Decision', para: 'Input / Output', hex: 'Preparation', cyl: 'Database', note: 'Note', actor: 'Actor', entity: 'ER entity', lifeline: 'Lifeline', poolh: 'Swimlanes (rows)', poolv: 'Swimlanes (columns)', text: 'Label' };
  const ENDS = { none: 'None', arrow: 'Arrow', open: 'Open arrow', diamond: 'Diamond', odiamond: 'Hollow diamond', circle: 'Circle', one: 'One |', many: 'Many (crow)', onemany: 'One or many', zeromany: 'Zero or many', zeroone: 'Zero or one' };
  const HS = [[0, 0], [.5, 0], [1, 0], [1, .5], [1, 1], [.5, 1], [0, 1], [0, .5]];
  const def = { route: 'elbow', sa: 'none', ea: 'arrow', dash: 'solid' };
  let sel = new Set(), selC = null, hov = null, drag = null, edit = null, stagger = 0;

  const P = () => A.page, cam = () => A.cam;
  const byId = id => P().shapes.find(s => s.id === id);
  const isPool = s => s.t === 'poolh' || s.t === 'poolv';
  const pal = () => A.dark
    ? { fill: '#2a2a2e', stroke: '#8e8e96', text: '#ededee', head: A.accentFor(true).pl, sub: A.accentFor(true).sub, page: A.pageColor(P().color), acc: A.accentFor(true).p }
    : { fill: '#f7f7f8', stroke: '#85858d', text: '#1d1d20', head: A.accentFor(false).pl, sub: A.accentFor(false).sub, page: A.pageColor(P().color), acc: A.accentFor(false).p };
  const snapJSON = () => JSON.stringify({ s: P().shapes, c: P().conns });
  function commit(before) {
    const after = snapJSON(); if (after === before) return;
    const put = j => () => { const d = JSON.parse(j); P().shapes = d.s; P().conns = d.c; sel.clear(); selC = null; changed(); };
    A.pushUndo(put(before), put(after)); A.dirty();
  }
  const changed = () => { A.onShapeSel && A.onShapeSel(); A.invalidate(); };

  // ---------- geometry ----------
  // An ER table is an 'entity' shape: its text is the table name, then one field per line ("PK id : int", "FK user : Reference").
  const erRow = l => { const m = /^\s*(?:(PK|FK)\s+)?(.*?)(?:\s*:\s*(.*))?$/i.exec(l || ''); return { key: m[1] ? m[1].toUpperCase() : '', name: (m[2] || '').trim(), type: (m[3] || '').trim() }; };
  const erRows = sh => String(sh.text || '').split('\n').slice(1).map(erRow);
  const rowFy = (sh, i) => Math.min(1, (28 + 22 * (i + .5)) * sh.k / sh.h);
  function rowFix(e, other) {   // an end tied to a field stays on that field's row, on the side facing the other shape
    const sh = e.id && byId(e.id); if (!sh || sh.t !== 'entity' || !e.col) return;
    const i = erRows(sh).findIndex(r => r.name.toLowerCase() === e.col.toLowerCase()); if (i < 0) return; e.fy = rowFy(sh, i);
    if (!e.pin) { const o = other.id && byId(other.id); if (o) { const oc = o.x + o.w / 2; if (oc > sh.x + sh.w) e.fx = 1; else if (oc < sh.x) e.fx = 0; else if (e.fx !== 0 && e.fx !== 1) e.fx = 1; } }
  }
  function endPt(e) {
    const sh = e.id && byId(e.id);
    if (!sh) return { x: e.x || 0, y: e.y || 0, d: null };
    let d = null;
    if (sh.t !== 'lifeline') { const m = Math.min(e.fx, 1 - e.fx, e.fy, 1 - e.fy); d = m === e.fx ? [-1, 0] : m === 1 - e.fx ? [1, 0] : m === e.fy ? [0, -1] : [0, 1]; }
    if (sh.rot || sh.flh || sh.flv) { const p = toWorld(sh, sh.x + e.fx * sh.w, sh.y + e.fy * sh.h); if (d) { const q = toWorld(sh, sh.x + sh.w / 2 + d[0], sh.y + sh.h / 2 + d[1]), vx = q[0] - sh.x - sh.w / 2, vy = q[1] - sh.y - sh.h / 2; d = Math.abs(vx) > Math.abs(vy) ? [Math.sign(vx), 0] : [0, Math.sign(vy)]; } return { x: p[0], y: p[1], d }; }
    return { x: sh.x + e.fx * sh.w, y: sh.y + e.fy * sh.h, d };
  }
  function hh(a, b, da, db, st) { // both ends leave horizontally
    const s1 = a.x + da * st, s2 = b.x + db * st;
    if (da * db < 0) { if ((s2 - s1) * da >= 0) { const m = (s1 + s2) / 2; return [[a.x, a.y], [m, a.y], [m, b.y], [b.x, b.y]]; } const my = (a.y + b.y) / 2; return [[a.x, a.y], [s1, a.y], [s1, my], [s2, my], [s2, b.y], [b.x, b.y]]; }
    const ex = da > 0 ? Math.max(s1, s2) : Math.min(s1, s2); return [[a.x, a.y], [ex, a.y], [ex, b.y], [b.x, b.y]];
  }
  const flip = pts => pts.map(p => [p[1], p[0]]);
  function route(c) {
    rowFix(c.a, c.b); rowFix(c.b, c.a);
    const a = endPt(c.a), b = endPt(c.b), st = 16 * c.k;
    // Snapping > Straighten lines: an elbow line whose two ends are almost level is drawn as one straight line
    const sn = A.tree && A.tree.settings.snap || {};
    if (sn.on !== false && sn.straight !== false && c.route !== 'straight' && c.route !== 'curve' && !(c.pts && c.pts.length) && a.d && b.d) {
      const tol = 12 * c.k;
      if (a.d[0] && b.d[0] && a.d[0] === -b.d[0] && (b.x - a.x) * a.d[0] > 0 && Math.abs(b.y - a.y) <= tol) b.y = a.y;
      else if (a.d[1] && b.d[1] && a.d[1] === -b.d[1] && (b.y - a.y) * a.d[1] > 0 && Math.abs(b.x - a.x) <= tol) b.x = a.x;
    }
    const dx = b.x - a.x, dy = b.y - a.y;
    if (c.pts && c.pts.length) return [[a.x, a.y], ...c.pts.map(p => [p[0], p[1]]), [b.x, b.y]];   // your own bends
    const horiz = Math.abs(dx) >= Math.abs(dy);
    if (!a.d) a.d = horiz ? [Math.sign(dx) || 1, 0] : [0, Math.sign(dy) || 1];
    if (!b.d) b.d = horiz ? [-(Math.sign(dx) || 1), 0] : [0, -(Math.sign(dy) || 1)];
    let pts;
    if (c.route === 'straight') pts = [[a.x, a.y], [b.x, b.y]];
    else if (c.route === 'curve') {
      const L = Math.hypot(dx, dy) * .45, n = 20; pts = [];
      const c1 = [a.x + a.d[0] * L, a.y + a.d[1] * L], c2 = [b.x + b.d[0] * L, b.y + b.d[1] * L];
      for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; pts.push([u * u * u * a.x + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * b.x, u * u * u * a.y + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * b.y]); }
    } else if (a.d[0] && b.d[0]) pts = hh(a, b, a.d[0], b.d[0], st);
    else if (a.d[1] && b.d[1]) pts = flip(hh({ x: a.y, y: a.x }, { x: b.y, y: b.x }, a.d[1], b.d[1], st));
    else if (a.d[0]) pts = (b.x - a.x) * a.d[0] > 0 && (a.y - b.y) * b.d[1] > 0 ? [[a.x, a.y], [b.x, a.y], [b.x, b.y]] : [[a.x, a.y], [a.x + a.d[0] * st, a.y], [a.x + a.d[0] * st, b.y + b.d[1] * st], [b.x, b.y + b.d[1] * st], [b.x, b.y]];
    else pts = (b.y - a.y) * a.d[1] > 0 && (a.x - b.x) * b.d[0] > 0 ? [[a.x, a.y], [a.x, b.y], [b.x, b.y]] : [[a.x, a.y], [a.x, a.y + a.d[1] * st], [b.x + b.d[0] * st, a.y + a.d[1] * st], [b.x + b.d[0] * st, b.y], [b.x, b.y]];
    const out = [];
    for (const p of pts) {
      const n = out.length;
      if (n && Math.hypot(p[0] - out[n - 1][0], p[1] - out[n - 1][1]) < 1e-9 * (1 + Math.abs(p[0]))) continue;
      if (c.route !== 'curve' && n > 1 && Math.abs((out[n - 1][0] - out[n - 2][0]) * (p[1] - out[n - 2][1]) - (out[n - 1][1] - out[n - 2][1]) * (p[0] - out[n - 2][0])) < 1e-9 * c.k) out[n - 1] = p; else out.push(p);
    }
    if (out.length < 2) out.push([b.x, b.y]);
    return out;
  }
  const segD = (x, y, p, q) => { const dx = q[0] - p[0], dy = q[1] - p[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / l)) : 0; return Math.hypot(x - p[0] - dx * t, y - p[1] - dy * t); };
  const lenOf = pts => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; };
  function at(pts, t) { let h = lenOf(pts) * (t == null ? .5 : t); for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (h <= d) { const f = d ? h / d : 0; return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f]; } h -= d; } return pts[pts.length - 1]; }
  function nearT(pts, x, y) { const L = lenOf(pts) || 1; let best = 1e18, bt = .5, run = 0; for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], q = pts[i], dx = q[0] - p[0], dy = q[1] - p[1], l2 = dx * dx + dy * dy, f = l2 ? Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / l2)) : 0, d = Math.hypot(x - p[0] - dx * f, y - p[1] - dy * f), sl = Math.sqrt(l2); if (d < best) { best = d; bt = (run + sl * f) / L; } run += sl; } return bt; }
  const lab = (c, pts, s) => { const m = at(pts, c.lt); return c.lo ? [m[0] + c.lo[0] * s, m[1] + c.lo[1] * s] : m; };   // where a line's label sits: a spot along the line, plus how far you pulled it off the line
  function midOf(pts) { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); let h = L / 2; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (h <= d) { const t = d ? h / d : 0; return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t]; } h -= d; } return pts[0]; }

  function hitShape(wx, wy, pad = 0) {
    const L = P().shapes.filter(s => !A.lyOk || A.lyOk(s)), inb = s => { const [px, py] = toLocal(s, wx, wy); return px >= s.x - pad && px <= s.x + s.w + pad && py >= s.y - pad && py <= s.y + s.h + pad; };
    for (let i = L.length - 1; i >= 0; i--) if (!isPool(L[i]) && inb(L[i])) return L[i];
    for (let i = L.length - 1; i >= 0; i--) if (isPool(L[i]) && inb(L[i])) return L[i];
    return null;
  }
  function hitConn(wx, wy) {
    const r = 6 / cam().s, L = P().conns.filter(c => !A.lyOk || A.lyOk(c));
    for (let i = L.length - 1; i >= 0; i--) { const p = route(L[i]); for (let j = 1; j < p.length; j++) if (segD(wx, wy, p[j - 1], p[j]) < r) return L[i]; }
    return null;
  }
  function attach(sh, wx, wy) { // where on the shape a connector end lands
    [wx, wy] = toLocal(sh, wx, wy);
    let fx = Math.max(0, Math.min(1, (wx - sh.x) / sh.w)), fy = Math.max(0, Math.min(1, (wy - sh.y) / sh.h));
    if (sh.t === 'lifeline') return { id: sh.id, fx: .5, fy: Math.max(.14, fy) };
    const m = Math.min(fx, 1 - fx, fy, 1 - fy);
    if (sh.t === 'entity' && (m === fx || m === 1 - fx)) { const rows = erRows(sh), i = Math.floor(((wy - sh.y) / sh.k - 28) / 22); if (i >= 0 && i < rows.length && rows[i].name) return { id: sh.id, fx: m === fx ? 0 : 1, fy: rowFy(sh, i), col: rows[i].name, pin: true }; }   // onto a field's row
    const free = sh.t === 'rect' || sh.t === 'round' || sh.t === 'entity' || isPool(sh);
    const sn = v => !free || Math.abs(v - .5) < .18 ? .5 : v;
    if (m === fx) return { id: sh.id, fx: 0, fy: sn(fy) }; if (m === 1 - fx) return { id: sh.id, fx: 1, fy: sn(fy) };
    if (m === fy) return { id: sh.id, fx: sn(fx), fy: 0 }; return { id: sh.id, fx: sn(fx), fy: 1 };
  }

  // ---------- drawing ----------
  function wrap(ctx, text, maxW) {
    const out = [];
    for (const para of String(text).split('\n')) {
      let line = '';
      for (const w of para.split(' ')) { const t = line ? line + ' ' + w : w; if (line && ctx.measureText(t).width > maxW) { out.push(line); line = w; } else line = t; }
      out.push(line);
    }
    return out;
  }
  // Typography of the shape being drawn (Properties pane): font, weight, italic, line height, letter spacing, case, decoration, alignment.
  let TS = null, TU = 1;
  function label(ctx, text, x, y, w, h, fs, color, o = {}) {
    if (!text || fs < 3.5 || fs > 3000) return;
    const T = TS || {}, wt = o.bold ? Math.max(600, +T.fw || 600) : (+T.fw || 400);
    ctx.font = (T.fi ? 'italic ' : '') + wt + ' ' + fs + 'px ' + (T.ff ? '"' + T.ff + '",' : '') + '"Segoe UI",system-ui,sans-serif'; ctx.fillStyle = color; ctx.textBaseline = 'middle';
    if ('letterSpacing' in ctx) ctx.letterSpacing = T.ls ? (T.ls / 100 * fs).toFixed(2) + 'px' : '0px';
    if (T.tt === 'upper') text = text.toUpperCase(); else if (T.tt === 'lower') text = text.toLowerCase(); else if (T.tt === 'title') text = text.replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase());
    const al = o.align || (o.main && T.ta && T.ta !== 'justify' ? T.ta : 'center'); ctx.textAlign = al;
    const lines = wrap(ctx, text, Math.max(10, w - fs * .8)), lh = T.lh ? T.lh * TU : fs * 1.3, va = o.main && T.va;
    let ty = o.top || va === 'top' ? y + lh / 2 + fs * .3 : va === 'bottom' ? y + h - fs * .3 - lh / 2 - (lines.length - 1) * lh : y + h / 2 - (lines.length - 1) * lh / 2;
    const tx = al === 'center' ? x + w / 2 : al === 'right' ? x + w - fs * .6 : x + fs * .6;
    for (const l of lines) {
      ctx.fillText(l, tx, ty);
      if (T.td === 'underline' || T.td === 'strike') { const lw = ctx.measureText(l).width, x0 = al === 'center' ? tx - lw / 2 : al === 'right' ? tx - lw : tx, yy = T.td === 'strike' ? ty : ty + fs * .45; ctx.save(); ctx.setLineDash([]); ctx.lineWidth = Math.max(.8, fs / 14); ctx.strokeStyle = color; ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x0 + lw, yy); ctx.stroke(); ctx.restore(); }
      ty += lh;
    }
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  }
  // colour with an extra opacity (fill and stroke opacity)
  const alpha = (c, a) => { if (a == null || a >= 1 || !c) return c; const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c); if (!m) return c; let h = m[1]; if (h.length === 3) h = h.replace(/./g, x => x + x); return 'rgba(' + parseInt(h.slice(0, 2), 16) + ',' + parseInt(h.slice(2, 4), 16) + ',' + parseInt(h.slice(4, 6), 16) + ',' + a + ')'; };
  // turn, flip, blend and effects around the shape; then the shape itself
  function drawShape(ctx, sh, s, tx, ty) {
    if (!sh.rot && !sh.flh && !sh.flv && !sh.efx && !sh.blend && !sh.ts) return drawShape0(ctx, sh, s, tx, ty);
    const u = sh.k * s; ctx.save(); TS = sh.ts || null; TU = u;
    if (sh.rot || sh.flh || sh.flv) { const cx = (sh.x + sh.w / 2) * s + tx, cy = (sh.y + sh.h / 2) * s + ty; ctx.translate(cx, cy); if (sh.rot) ctx.rotate(sh.rot * Math.PI / 180); ctx.scale(sh.flh ? -1 : 1, sh.flv ? -1 : 1); ctx.translate(-cx, -cy); }
    if (sh.blend) ctx.globalCompositeOperation = sh.blend;
    if (sh.efx) for (const f of sh.efx) { if (f.on === false) continue; if (f.t === 'drop') { ctx.shadowColor = alpha(f.c || '#000000', f.a != null ? f.a : .25); ctx.shadowBlur = (f.b || 0) * u; ctx.shadowOffsetX = (f.x || 0) * u; ctx.shadowOffsetY = (f.y || 0) * u; } else if (f.t === 'blur' && f.r) ctx.filter = 'blur(' + (f.r * u).toFixed(2) + 'px)'; }
    try { drawShape0(ctx, sh, s, tx, ty); } finally { ctx.restore(); TS = null; TU = 1; }
  }
  // a point in the shape's own (unturned, unflipped) frame and back
  function toLocal(sh, x, y) { if (!sh.rot && !sh.flh && !sh.flv) return [x, y]; const cx = sh.x + sh.w / 2, cy = sh.y + sh.h / 2, a = -(sh.rot || 0) * Math.PI / 180; let dx = x - cx, dy = y - cy; [dx, dy] = [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)]; if (sh.flh) dx = -dx; if (sh.flv) dy = -dy; return [cx + dx, cy + dy]; }
  function toWorld(sh, x, y) { if (!sh.rot && !sh.flh && !sh.flv) return [x, y]; const cx = sh.x + sh.w / 2, cy = sh.y + sh.h / 2, a = (sh.rot || 0) * Math.PI / 180; let dx = x - cx, dy = y - cy; if (sh.flh) dx = -dx; if (sh.flv) dy = -dy; return [cx + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a)]; }
  function drawShape0(ctx, sh, s, tx, ty) {
    if (edit && edit.sh === sh) ctx.globalAlpha = 1;
    const c = pal(), u = sh.k * s, X = sh.x * s + tx, Y = sh.y * s + ty, W = sh.w * s, H = sh.h * s, fs = (sh.fs || 13) * u;
    if (sh.fill === '#dce8fb' && sh.stroke === '#3f6fc7' && sh.tc === '#16233b') { delete sh.fill; delete sh.stroke; delete sh.tc; }   // 3.8's blue start colours become the theme's
    const fill = sh.noFill || sh.fillOff ? 'rgba(0,0,0,0)' : alpha(sh.fill || c.fill, sh.fo), noS = sh.noStroke || sh.strokeOff || sh.sw === 0, stroke = noS ? 'rgba(0,0,0,0)' : alpha(sh.stroke || c.stroke, sh.so), text = edit && edit.sh === sh ? '' : sh.text, r = Math.min((sh.rad != null ? sh.rad : 10) * u, W / 2, H / 2);
    ctx.globalAlpha = sh.op != null ? sh.op : 1;
    ctx.lineWidth = Math.max(.6, (sh.sw || 1.5) * u); ctx.strokeStyle = stroke; ctx.fillStyle = fill; ctx.lineJoin = sh.join || 'round'; ctx.lineCap = sh.cap || 'butt';
    ctx.setLineDash(sh.dash === 'dashed' ? [7 * u, 5 * u] : sh.dash === 'dotted' ? [2 * u, 4 * u] : []);
    const fin = () => { ctx.fill(); if (noS) return; if (sh.sp === 'inside') { ctx.save(); ctx.clip(); ctx.lineWidth *= 2; ctx.stroke(); ctx.restore(); } else if (sh.sp === 'outside') { ctx.save(); ctx.lineWidth *= 2; ctx.shadowColor = 'transparent'; ctx.stroke(); ctx.restore(); ctx.fill(); } else ctx.stroke(); };
    const radi = sh.radi ? sh.radi.map(v => Math.max(0, Math.min(v * u, W / 2, H / 2))) : null;
    const lines = String(sh.text || '').split('\n');
    ctx.beginPath();
    switch (sh.t) {
      case 'rect': if (radi) ctx.roundRect(X, Y, W, H, radi); else if (sh.rad) ctx.roundRect(X, Y, W, H, r); else ctx.rect(X, Y, W, H); fin(); break;
      case 'round': ctx.roundRect(X, Y, W, H, radi || r); fin(); break;
      case 'pill': ctx.roundRect(X, Y, W, H, Math.min(W, H) / 2); fin(); break;
      case 'ellipse': ctx.ellipse(X + W / 2, Y + H / 2, W / 2, H / 2, 0, 0, TAU); fin(); break;
      case 'diamond': ctx.moveTo(X + W / 2, Y); ctx.lineTo(X + W, Y + H / 2); ctx.lineTo(X + W / 2, Y + H); ctx.lineTo(X, Y + H / 2); ctx.closePath(); fin(); break;
      case 'para': { const o = Math.min(W * .2, H * .4); ctx.moveTo(X + o, Y); ctx.lineTo(X + W, Y); ctx.lineTo(X + W - o, Y + H); ctx.lineTo(X, Y + H); ctx.closePath(); fin(); break; }
      case 'hex': { const o = Math.min(W * .2, H * .5); ctx.moveTo(X + o, Y); ctx.lineTo(X + W - o, Y); ctx.lineTo(X + W, Y + H / 2); ctx.lineTo(X + W - o, Y + H); ctx.lineTo(X + o, Y + H); ctx.lineTo(X, Y + H / 2); ctx.closePath(); fin(); break; }
      case 'cyl': { const ry = Math.min(H * .14, W * .3); ctx.moveTo(X, Y + ry); ctx.ellipse(X + W / 2, Y + ry, W / 2, ry, 0, Math.PI, 0); ctx.lineTo(X + W, Y + H - ry); ctx.ellipse(X + W / 2, Y + H - ry, W / 2, ry, 0, 0, Math.PI); ctx.closePath(); fin(); ctx.beginPath(); ctx.ellipse(X + W / 2, Y + ry, W / 2, ry, 0, 0, Math.PI); ctx.stroke(); label(ctx, text, X, Y + ry, W, H - ry, fs, sh.tc || c.text); return ctx.setLineDash([]); }
      case 'note': { const o = Math.min(16 * u, W / 2, H / 2); ctx.moveTo(X, Y); ctx.lineTo(X + W - o, Y); ctx.lineTo(X + W, Y + o); ctx.lineTo(X + W, Y + H); ctx.lineTo(X, Y + H); ctx.closePath(); fin(); ctx.beginPath(); ctx.moveTo(X + W - o, Y); ctx.lineTo(X + W - o, Y + o); ctx.lineTo(X + W, Y + o); ctx.stroke(); break; }
      case 'actor': {
        const bh = H * .74, cx = X + W / 2, hr = Math.min(bh * .16, W * .3);
        ctx.arc(cx, Y + hr, hr, 0, TAU); fin(); ctx.beginPath();
        ctx.moveTo(cx, Y + hr * 2); ctx.lineTo(cx, Y + bh * .62); ctx.moveTo(cx - W * .4, Y + bh * .36); ctx.lineTo(cx + W * .4, Y + bh * .36);
        ctx.moveTo(cx, Y + bh * .62); ctx.lineTo(cx - W * .34, Y + bh); ctx.moveTo(cx, Y + bh * .62); ctx.lineTo(cx + W * .34, Y + bh); ctx.stroke();
        label(ctx, text, X - W, Y + bh, W * 3, H - bh, fs, sh.tc || c.text); return ctx.setLineDash([]);
      }
      case 'text': label(ctx, text, X, Y, W, H, fs, sh.tc || c.text, { main: true }); return ctx.setLineDash([]);
      case 'lifeline': {
        const hh = Math.min(40 * u, H);
        ctx.roundRect(X, Y, W, hh, Math.min(r, hh / 2)); fin();
        ctx.beginPath(); ctx.setLineDash([6 * u, 5 * u]); ctx.moveTo(X + W / 2, Y + hh); ctx.lineTo(X + W / 2, Y + H); ctx.stroke(); ctx.setLineDash([]);
        return label(ctx, text, X, Y, W, hh, fs, sh.tc || c.text, { bold: true });
      }
      case 'entity': {   // an ER table: name on top, then striped rows with the field on the left and its type on the right
        const hh = 28 * u, rh = 22 * u, rows = erRows(sh), al = ctx.globalAlpha, tcol = sh.tc || c.text;
        ctx.roundRect(X, Y, W, H, r); ctx.fill(); ctx.save(); ctx.clip();
        ctx.fillStyle = tcol; ctx.globalAlpha = .07 * al; for (let i = 1; i < rows.length; i += 2) ctx.fillRect(X, Y + hh + i * rh, W, rh);
        ctx.fillStyle = stroke; ctx.globalAlpha = .2 * al; ctx.fillRect(X, Y, W, hh); ctx.globalAlpha = al;
        ctx.beginPath(); ctx.moveTo(X, Y + hh); ctx.lineTo(X + W, Y + hh); ctx.stroke(); ctx.restore();
        ctx.beginPath(); ctx.roundRect(X, Y, W, H, r); ctx.stroke(); ctx.setLineDash([]);
        if ((edit && edit.sh === sh) || fs < 3.5) return;
        label(ctx, lines[0], X, Y, W, hh, fs * 1.04, tcol, { bold: true });
        ctx.save(); ctx.beginPath(); ctx.rect(X, Y + hh, W, H - hh); ctx.clip(); ctx.textBaseline = 'middle';
        rows.forEach((rw, i) => {
          const cy = Y + hh + (i + .5) * rh; if (cy - rh / 2 > Y + H) return; const key = rw.key;
          ctx.font = (key ? '700 ' : '') + fs + 'px "Segoe UI",system-ui,sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = key === 'PK' ? '#d4a017' : key === 'FK' ? '#5b9bf0' : tcol; ctx.fillText(rw.name, X + 9 * u, cy);
          if (key) { const nw = ctx.measureText(rw.name).width; ctx.font = fs * .78 + 'px "Segoe UI Emoji","Segoe UI",sans-serif'; ctx.fillText(key === 'PK' ? '\ud83d\udd11' : '\ud83d\udd17', X + 9 * u + nw + 5 * u, cy); }
          if (rw.type) { ctx.font = fs + 'px "Segoe UI",system-ui,sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = tcol; ctx.globalAlpha = .6 * al; ctx.fillText(rw.type, X + W - 9 * u, cy); ctx.globalAlpha = al; }
        });
        ctx.restore(); return;
      }
      case 'poolh': case 'poolv': {
        const th = 28 * u, n = Math.max(1, lines.length - 1), col = sh.t === 'poolv', lh = 28 * u;
        ctx.roundRect(X, Y, W, H, r); ctx.fill(); ctx.save(); ctx.clip();
        ctx.fillStyle = sh.fill ? stroke : c.head; ctx.globalAlpha = sh.fill ? .22 : 1; ctx.fillRect(X, Y, W, th); ctx.globalAlpha = 1;
        ctx.fillStyle = c.sub; ctx.globalAlpha = sh.fill ? .5 : 1; if (col) ctx.fillRect(X, Y + th, W, lh); else ctx.fillRect(X, Y + th, lh, H - th); ctx.globalAlpha = 1;
        ctx.beginPath(); ctx.moveTo(X, Y + th); ctx.lineTo(X + W, Y + th);
        if (col) { ctx.moveTo(X, Y + th + lh); ctx.lineTo(X + W, Y + th + lh); for (let i = 1; i < n; i++) { ctx.moveTo(X + W * i / n, Y + th); ctx.lineTo(X + W * i / n, Y + H); } }
        else { ctx.moveTo(X + lh, Y + th); ctx.lineTo(X + lh, Y + H); for (let i = 1; i < n; i++) { ctx.moveTo(X, Y + th + (H - th) * i / n); ctx.lineTo(X + W, Y + th + (H - th) * i / n); } }
        ctx.stroke(); ctx.restore();
        ctx.beginPath(); ctx.roundRect(X, Y, W, H, r); ctx.stroke(); ctx.setLineDash([]);
        if (edit && edit.sh === sh) return;
        label(ctx, lines[0], X, Y, W, th, fs, sh.tc || c.text, { bold: true });
        for (let i = 0; i < n; i++) {
          const t = lines[i + 1] || '';
          if (col) label(ctx, t, X + W * i / n, Y + th, W / n, lh, fs, sh.tc || c.text, { bold: true });
          else { const lw = (H - th) / n, cy = Y + th + lw * (i + .5); ctx.save(); ctx.translate(X + lh / 2, cy); ctx.rotate(-Math.PI / 2); label(ctx, t, -lw / 2, -lh / 2, lw, lh, fs, sh.tc || c.text, { bold: true }); ctx.restore(); }
        }
        return;
      }
    }
    ctx.setLineDash([]);
    label(ctx, text, X, Y, W, H, fs, sh.tc || c.text, sh.t === 'note' && !(sh.ts && (sh.ts.ta || sh.ts.va)) ? { align: 'left', top: true } : { main: true });
  }
  function marker(ctx, type, x, y, ux, uy, z, bg) {
    if (!type || type === 'none') return;
    const nx = -uy, ny = ux, P = (a, b) => [x - ux * a * z + nx * b * z, y - uy * a * z + ny * b * z];
    const poly = (pts, fill) => { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); if (fill !== undefined) { ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); } ctx.stroke(); };
    const bar = a => poly([P(a, .45), P(a, -.45)]), circ = a => { const p = P(a, 0); ctx.beginPath(); ctx.arc(p[0], p[1], z * .32, 0, TAU); ctx.fillStyle = bg; ctx.fill(); ctx.stroke(); };
    const crow = () => { poly([P(1, 0), P(0, .45)]); poly([P(1, 0), P(0, -.45)]); };
    const col = ctx.strokeStyle;
    if (type === 'arrow') poly([P(0, 0), P(1, .38), P(1, -.38)], col);
    else if (type === 'open') poly([P(1, .4), P(0, 0), P(1, -.4)]);
    else if (type === 'diamond') poly([P(0, 0), P(.75, .36), P(1.5, 0), P(.75, -.36)], col);
    else if (type === 'odiamond') poly([P(0, 0), P(.75, .36), P(1.5, 0), P(.75, -.36)], bg);
    else if (type === 'circle') circ(.32);
    else if (type === 'one') bar(.7);
    else if (type === 'many') crow();
    else if (type === 'onemany') { crow(); bar(1.3); }
    else if (type === 'zeromany') { crow(); circ(1.38); }
    else if (type === 'zeroone') { bar(.6); circ(1.2); }
  }
  function drawConn(ctx, c, s, tx, ty) {
    const p = pal(), u = c.k * s, pts = route(c).map(q => [q[0] * s + tx, q[1] * s + ty]), n = pts.length;
    ctx.strokeStyle = alpha(c.stroke || p.stroke, c.so); ctx.lineWidth = Math.max(.6, (c.sw || 1.5) * u); ctx.lineJoin = ctx.lineCap = 'round';
    ctx.setLineDash(c.dash === 'dashed' ? [7 * u, 5 * u] : c.dash === 'dotted' ? [2 * u, 4 * u] : []);
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    if (c.route === 'curve') for (let i = 1; i < n; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    else { for (let i = 1; i < n - 1; i++) { const r = Math.min(8 * u, Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) / 2, Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) / 2); ctx.arcTo(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], r); } ctx.lineTo(pts[n - 1][0], pts[n - 1][1]); }
    ctx.stroke(); ctx.setLineDash([]);
    const z = 11 * u * Math.sqrt((c.sw || 1.5) / 1.5), dir = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
    const de = dir(pts[n - 2], pts[n - 1]), ds = dir(pts[1], pts[0]);
    marker(ctx, c.ea, pts[n - 1][0], pts[n - 1][1], de[0], de[1], z, p.page); marker(ctx, c.sa, pts[0][0], pts[0][1], ds[0], ds[1], z, p.page);
    if (c.text && !(edit && edit.c === c)) {
      const m = lab(c, pts, s), fs = (c.lfs || 12) * u; if (fs < 3.5) return;
      ctx.font = (c.li ? 'italic ' : '') + (c.lb ? '600 ' : '') + fs + 'px "Segoe UI",system-ui,sans-serif'; const w = ctx.measureText(c.text).width + fs * .8, box = c.lbg !== false;
      if (box) { ctx.fillStyle = p.page; ctx.beginPath(); ctx.roundRect(m[0] - w / 2, m[1] - fs * .75, w, fs * 1.5, fs * .3); ctx.fill(); }
      ctx.fillStyle = c.lc ? A.vc(c.lc) : p.text; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(c.text, m[0], box ? m[1] : m[1] - fs * .85);   // without its box the label sits just above the line
    }
  }
  function draw(ctx, W, H, only = () => true) {   // only: which shapes and lines to draw (one layer's)
    const pg = P(); ctx.clearRect(0, 0, W, H); if (!pg || (!pg.shapes.length && !pg.conns.length)) return;
    const s = cam().s, tx = cam().x, ty = cam().y;
    const vis = sh => (sh.x + sh.w * 2) * s + tx > 0 && (sh.x - sh.w) * s + tx < W && (sh.y + sh.h) * s + ty > 0 && sh.y * s + ty < H && Math.max(sh.w, sh.h) * s > 1;
    for (const sh of pg.shapes) if (isPool(sh) && only(sh) && vis(sh)) { drawShape(ctx, sh, s, tx, ty); ctx.globalAlpha = 1; }
    for (const sh of pg.shapes) if (!isPool(sh) && only(sh) && vis(sh)) { drawShape(ctx, sh, s, tx, ty); ctx.globalAlpha = 1; }
    for (const c of pg.conns) if (only(c) && c.k * s > .02) drawConn(ctx, c, s, tx, ty);
  }
  const scr = sh => { const s = cam().s; return [sh.x * s + cam().x, sh.y * s + cam().y, sh.w * s, sh.h * s]; };
  const dots = sh => { const [x, y, w, h] = scr(sh), o = 14; return [[x + w / 2, y - o, .5, 0], [x + w + o, y + h / 2, 1, .5], [x + w / 2, y + h + o, .5, 1], [x - o, y + h / 2, 0, .5]]; };
  function overlay(ctx) {
    if (A.tool !== 'shape' || !P()) return;
    const acc = A.accentFor(A.dark).p, s = cam().s;
    ctx.strokeStyle = acc; ctx.lineWidth = 1.2;
    for (const id of sel) {
      const sh = byId(id); if (!sh) continue; const [x, y, w, h] = scr(sh);
      ctx.setLineDash([5, 4]); ctx.strokeRect(x - 3, y - 3, w + 6, h + 6); ctx.setLineDash([]);
      if (sel.size === 1) for (const [fx, fy] of HS) { ctx.beginPath(); ctx.roundRect(x - 3 + (w + 6) * fx - 4.5, y - 3 + (h + 6) * fy - 4.5, 9, 9, 2.5); ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke(); }
    }
    const c = selC && P().conns.find(c => c.id === selC);
    if (c) {   // bends: squares you can drag; small dots in the middle of a stretch add a new bend
      const R = route(c).map(q => [q[0] * s + cam().x, q[1] * s + cam().y]);
      if (c.route !== 'curve' || c.pts) for (let j = 1; j < R.length; j++) if (Math.hypot(R[j][0] - R[j - 1][0], R[j][1] - R[j - 1][1]) > 34) { ctx.beginPath(); ctx.arc((R[j][0] + R[j - 1][0]) / 2, (R[j][1] + R[j - 1][1]) / 2, 3.5, 0, TAU); ctx.fillStyle = acc; ctx.globalAlpha = .55; ctx.fill(); ctx.globalAlpha = 1; }
      if (c.pts) for (let i = 1; i < R.length - 1; i++) { ctx.beginPath(); ctx.roundRect(R[i][0] - 4.5, R[i][1] - 4.5, 9, 9, 2.5); ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke(); }
    }
    if (c) for (const e of [c.a, c.b]) { const p = endPt(e); ctx.beginPath(); ctx.arc(p.x * s + cam().x, p.y * s + cam().y, 5.5, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke(); }
    if (hov && !drag && byId(hov)) for (const d of dots(byId(hov))) { ctx.beginPath(); ctx.arc(d[0], d[1], 5.5, 0, TAU); ctx.fillStyle = acc; ctx.globalAlpha = .9; ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.strokeStyle = acc; }
    if (drag && drag.type === 'end' && drag.target) { const [x, y, w, h] = scr(drag.target); ctx.lineWidth = 2.5; ctx.strokeRect(x - 2, y - 2, w + 4, h + 4); }
    if (drag && drag.type === 'marquee') { const x = drag.x0 * s + cam().x, y = drag.y0 * s + cam().y, w = (drag.x1 - drag.x0) * s, h = (drag.y1 - drag.y0) * s; ctx.fillStyle = acc; ctx.globalAlpha = .12; ctx.fillRect(x, y, w, h); ctx.globalAlpha = 1; ctx.strokeRect(x, y, w, h); }
  }

  // ---------- interaction ----------
  function down(e, x, y, wx, wy) {
    finishEdit();
    const before = snapJSON(), near = (px, py, r = 9) => Math.hypot(x - px, y - py) < r;
    if (sel.size === 1) {
      const sh = byId([...sel][0]), [sx, sy, sw, shh] = scr(sh);
      for (let i = 0; i < 8; i++) if (near(sx - 3 + (sw + 6) * HS[i][0], sy - 3 + (shh + 6) * HS[i][1])) return A.Snap && A.Snap.begin(new Set([sh.id])), drag = { type: 'resize', h: HS[i], sh, o: { x: sh.x, y: sh.y, w: sh.w, h: sh.h }, sx: wx, sy: wy, before };
    }
    const c0 = selC && P().conns.find(c => c.id === selC);
    if (c0) for (const w of ['a', 'b']) { const p = endPt(c0[w]); if (near(p.x * cam().s + cam().x, p.y * cam().s + cam().y, 10)) return drag = { type: 'end', c: c0, which: w, before }; }
    if (c0) {
      const s = cam().s, R = route(c0), S = R.map(q => [q[0] * s + cam().x, q[1] * s + cam().y]);
      if (c0.pts) for (let i = 0; i < c0.pts.length; i++) if (near(S[i + 1][0], S[i + 1][1], 9)) return drag = { type: 'pt', c: c0, i, before };
      if (c0.route !== 'curve' || c0.pts) for (let j = 1; j < S.length; j++) if (Math.hypot(S[j][0] - S[j - 1][0], S[j][1] - S[j - 1][1]) > 34 && near((S[j][0] + S[j - 1][0]) / 2, (S[j][1] + S[j - 1][1]) / 2, 8)) { c0.pts = R.slice(1, -1).map(p => p.slice()); c0.pts.splice(j - 1, 0, [wx, wy]); return drag = { type: 'pt', c: c0, i: j - 1, before }; }
    }
    { const s = cam().s, L = P().conns.filter(c => c.text && (!A.lyOk || A.lyOk(c)));   // a line's label: drag it along the line, or pull it off the line to sit wherever you like
      for (let i = L.length - 1; i >= 0; i--) { const c = L[i], m = lab(c, route(c).map(q => [q[0] * s + cam().x, q[1] * s + cam().y]), s); if (Math.abs(x - m[0]) < Math.max(16, c.text.length * 3.5 * c.k * s + 5) && Math.abs(y - m[1]) < Math.max(10, 10 * c.k * s)) { selC = c.id; sel.clear(); changed(); return drag = { type: 'label', c, before }; } } }
    if (hov && byId(hov)) for (const d of dots(byId(hov))) if (near(d[0], d[1], 10)) {
      const c = { id: uid(), a: { id: hov, fx: d[2], fy: d[3] }, b: { x: wx, y: wy }, route: def.route, sa: def.sa, ea: def.ea, dash: def.dash, k: byId(hov).k, text: '' };
      P().conns.push(c); sel.clear(); selC = c.id; return drag = { type: 'end', c, which: 'b', fresh: true, x0: x, y0: y, before };
    }
    const sh = hitShape(wx, wy), c = !sh || isPool(sh) ? hitConn(wx, wy) : null;
    if (c) { selC = c.id; sel.clear(); changed(); return drag = { type: 'none', before }; }
    if (sh) {
      if (e.shiftKey) { sel.has(sh.id) ? sel.delete(sh.id) : sel.add(sh.id); } else if (!sel.has(sh.id)) { sel.clear(); sel.add(sh.id); }
      selC = null; const ids = new Set(sel);
      for (const id of sel) { const p = byId(id); if (p && isPool(p)) for (const q of P().shapes) if (!isPool(q) && q.x + q.w / 2 > p.x && q.x + q.w / 2 < p.x + p.w && q.y + q.h / 2 > p.y && q.y + q.h / 2 < p.y + p.h) ids.add(q.id); }
      changed();
      A.Snap && A.Snap.begin(new Set(ids));
      return drag = { type: 'move', sx: wx, sy: wy, items: [...ids].map(byId).filter(Boolean).map(s => ({ s, x: s.x, y: s.y })), free: P().conns.filter(c => (c.a.id ? ids.has(c.a.id) : 0) && (c.b.id ? ids.has(c.b.id) : 0)), fp: P().conns.filter(c => c.pts && c.a.id && c.b.id && ids.has(c.a.id) && ids.has(c.b.id)).map(c => ({ c, o: c.pts.map(p => p.slice()) })), before };
    }
    drag = { type: 'marquee', x0: wx, y0: wy, x1: wx, y1: wy, had: sel.size > 0 || !!selC, px: x, py: y, mouse: e.pointerType === 'mouse', before };
    sel.clear(); selC = null; changed();
  }
  function move(e, x, y, wx, wy) {
    if (!drag) return;
    if (drag.type === 'move') {
      let dx = wx - drag.sx, dy = wy - drag.sy;
      if (A.Snap) { const it = drag.items, b = [Math.min(...it.map(i => i.x)), Math.min(...it.map(i => i.y)), Math.max(...it.map(i => i.x + i.s.w)), Math.max(...it.map(i => i.y + i.s.h))]; const q = A.Snap.fit([b[0] + dx, b[1] + dy, b[2] + dx, b[3] + dy], 'all', 'all', e.altKey); dx += q[0]; dy += q[1]; }
      for (const it of drag.items) { it.s.x = it.x + dx; it.s.y = it.y + dy; }
      for (const f of drag.fp || []) f.c.pts = f.o.map(p => [p[0] + dx, p[1] + dy]);   // bends travel with their shapes
    } else if (drag.type === 'resize') {
      const { sh, o, h } = drag, mn = 20 * sh.k; let dx = wx - drag.sx, dy = wy - drag.sy;
      if (A.Snap) { const mx = h[0] === 0 ? 'l' : h[0] === 1 ? 'r' : '', my = h[1] === 0 ? 't' : h[1] === 1 ? 'b' : ''; const q = A.Snap.fit([o.x + (h[0] === 0 ? dx : 0), o.y + (h[1] === 0 ? dy : 0), o.x + o.w + (h[0] === 1 ? dx : 0), o.y + o.h + (h[1] === 1 ? dy : 0)], mx, my, e.altKey); dx += q[0]; dy += q[1]; }
      if (h[0] === 0) { const w = Math.max(mn, o.w - dx); sh.x = o.x + o.w - w; sh.w = w; } else if (h[0] === 1) sh.w = Math.max(mn, o.w + dx);
      if (h[1] === 0) { const hh = Math.max(mn, o.h - dy); sh.y = o.y + o.h - hh; sh.h = hh; } else if (h[1] === 1) sh.h = Math.max(mn, o.h + dy);
      if ((e.ctrlKey || e.metaKey || e.shiftKey) && h[0] !== .5 && h[1] !== .5) {   // Ctrl: equal sides (square, circle). Shift: keep its proportions.
        const r = e.ctrlKey || e.metaKey ? 1 : o.w / o.h; let w = sh.w, hh = sh.h; if (w / hh > r) hh = w / r; else w = hh * r;
        if (h[0] === 0) sh.x = o.x + o.w - w; if (h[1] === 0) sh.y = o.y + o.h - hh; sh.w = w; sh.h = hh;
      } else if ((e.ctrlKey || e.metaKey) && (h[0] === .5 || h[1] === .5)) { if (h[0] === .5) { const w = sh.h; sh.x = o.x + o.w / 2 - w / 2; sh.w = w; } else { const hh = sh.w; sh.y = o.y + o.h / 2 - hh / 2; sh.h = hh; } }
    } else if (drag.type === 'end') {
      const c = drag.c, other = drag.which === 'a' ? c.b : c.a, t = hitShape(wx, wy, 6 / cam().s);
      drag.target = t && t.id !== other.id ? t : null;
      c[drag.which] = drag.target ? attach(drag.target, wx, wy) : { x: wx, y: wy };
      const os = other.id && byId(other.id);
      if (drag.target && drag.target.t === 'lifeline' && os && os.t === 'lifeline') other.fy = Math.max(.14, Math.min(1, (endPt(c[drag.which]).y - os.y) / os.h));
    } else if (drag.type === 'label') { const c = drag.c, R = route(c); c.lt = Math.max(.04, Math.min(.96, nearT(R, wx, wy))); const m = at(R, c.lt), d = Math.hypot(wx - m[0], wy - m[1]) * cam().s; if (d > 12 && !e.altKey) c.lo = [wx - m[0], wy - m[1]]; else delete c.lo; }
    else if (drag.type === 'pt') {   // a bend lines up with its neighbours when it is close (hold Alt to place it freely)
      const c = drag.c, R = route(c), i = drag.i + 1, tol = 7 / cam().s; let px = wx, py = wy;
      if (!e.altKey) for (const n of [R[i - 1], R[i + 1]]) { if (n && Math.abs(px - n[0]) < tol) px = n[0]; if (n && Math.abs(py - n[1]) < tol) py = n[1]; }
      c.pts[drag.i] = [px, py];
    } else if (drag.type === 'marquee') { drag.x1 = wx; drag.y1 = wy; }
    A.invalidate();
  }
  function up(e, x, y) {
    const d = drag; drag = null; if (!d) return; A.Snap && A.Snap.end();
    if (d.type === 'marquee') {
      const a = Math.min(d.x0, d.x1), b = Math.min(d.y0, d.y1), c = Math.max(d.x0, d.x1), f = Math.max(d.y0, d.y1);
      if (Math.hypot(x - d.px, y - d.py) < 4) { if (!d.had && d.mouse) { A.setTool('type'); A.createText(x, y); } }
      else for (const s of P().shapes) if (s.x >= a && s.y >= b && s.x + s.w <= c && s.y + s.h <= f) sel.add(s.id);
    } else if (d.type === 'end' && d.fresh && !d.c.b.id && Math.hypot(x - d.x0, y - d.y0) < 12) { P().conns = P().conns.filter(c => c !== d.c); selC = null; }
    commit(d.before); changed();
  }
  function hover(x, y) {
    const [wx, wy] = A.toW(x, y), sh = hitShape(wx, wy, 22 / cam().s), id = sh ? sh.id : null;
    if (id !== hov) { hov = id; A.invalidateLive(); }
  }
  function dbl(x, y) {
    if (A.tool !== 'shape') return;
    const [wx, wy] = A.toW(x, y), sh = hitShape(wx, wy), c = !sh || isPool(sh) ? hitConn(wx, wy) : null;
    const c0 = selC && P().conns.find(k => k.id === selC);   // double-click a bend to remove it
    if (c0 && c0.pts) for (let i = 0; i < c0.pts.length; i++) if (Math.hypot((c0.pts[i][0] - wx) * cam().s, (c0.pts[i][1] - wy) * cam().s) < 10) { const b = snapJSON(); c0.pts.splice(i, 1); if (!c0.pts.length) delete c0.pts; commit(b); return changed(); }
    if (c) startEdit(null, c); else if (sh) startEdit(sh);
  }
  function startEdit(sh, c) {
    finishEdit();
    const ta = document.createElement('textarea'), s = cam().s, vp = document.getElementById('viewport'); ta.className = 'shEd'; ta.spellcheck = false;
    if (sh) {
      const [x, y, w, h] = scr(sh), wide = sh.t === 'actor';
      Object.assign(ta.style, { left: (wide ? x - w : x) + 'px', top: y + 'px', width: Math.max(60, wide ? w * 3 : w) + 'px', height: Math.max(28, h) + 'px', fontSize: Math.max(9, (sh.fs || 13) * sh.k * s) + 'px', textAlign: sh.t === 'entity' || sh.t === 'note' ? 'left' : 'center' });
      ta.value = sh.text || ''; ta.placeholder = sh.t === 'entity' ? 'Name, then one field per line (start a line with PK or FK)' : isPool(sh) ? 'Title, then one lane name per line' : '';
      // the words are typed where they sit in the shape: no box, same size, colour and place
      const fpx = Math.max(9, (sh.fs || 13) * sh.k * s), mid = !(sh.t === 'entity' || sh.t === 'note' || isPool(sh) || wide); ta.classList.add('inl'); if (sh.tc) ta.style.color = A.vc(sh.tc);
      const fit = () => { if (mid) ta.style.paddingTop = Math.max(0, (Math.max(28, h) - Math.max(1, ta.value.split('\n').length) * fpx * 1.3) / 2) + 'px'; }; fit(); ta.addEventListener('input', fit);
    } else {
      const m = lab(c, route(c), 1), fpx = Math.max(9, (c.lfs || 12) * c.k * s), box = c.lbg !== false, g = document.createElement('canvas').getContext('2d'), p = pal(); ta.classList.add('inl', 'lbl'); ta.rows = 1; ta.wrap = 'off';
      Object.assign(ta.style, { fontSize: fpx + 'px', fontWeight: c.lb ? 600 : 400, fontStyle: c.li ? 'italic' : 'normal', textAlign: 'center', height: fpx * 1.5 + 'px', lineHeight: fpx * 1.5 + 'px', color: c.lc ? A.vc(c.lc) : p.text, background: box ? p.page : 'transparent', borderRadius: fpx * .3 + 'px' });
      ta.value = c.text || ''; ta.placeholder = 'Label';
      const fit = () => { g.font = (c.li ? 'italic ' : '') + (c.lb ? '600 ' : '') + fpx + 'px "Segoe UI",system-ui,sans-serif'; const w = Math.max(fpx * 2.2, g.measureText(ta.value || ta.placeholder).width + fpx * .9); ta.style.width = w + 'px'; ta.style.left = m[0] * s + cam().x - w / 2 + 'px'; ta.style.top = m[1] * s + cam().y - fpx * .75 - (box ? 0 : fpx * .85) + 'px'; }; fit(); ta.addEventListener('input', fit);
    }
    edit = { sh, c, ta, before: snapJSON() }; vp.append(ta); A.invalidate();
    setTimeout(() => { ta.focus(); ta.select(); }, 0);
    ta.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || (!sh && !e.shiftKey)) )) { e.preventDefault(); finishEdit(); } });
    ta.addEventListener('blur', () => setTimeout(finishEdit, 0));
  }
  function finishEdit() {
    if (!edit) return; const { sh, c, ta, before } = edit; edit = null;
    const v = ta.value.replace(/\s+$/, ''); ta.remove();
    if (sh) { const old = sh.t === 'entity' ? erRows(sh) : null; sh.text = v; if (old) { const nu = erRows(sh); for (const k of P().conns) for (const e of [k.a, k.b]) if (e.id === sh.id && e.col && !nu.some(r => r.name.toLowerCase() === e.col.toLowerCase())) { const i = old.findIndex(r => r.name.toLowerCase() === e.col.toLowerCase()); if (i >= 0 && nu[i] && nu[i].name) e.col = nu[i].name; } fitEntity(sh); } } else c.text = v.replace(/\n/g, ' ');
    A.onErEdit && A.onErEdit();
    commit(before); A.invalidate();
  }

  // ---------- commands ----------
  // New shapes start with your look if you set one ("Set as default"), otherwise the theme's neutral colours.
  const BASE = {};   // no colours of their own: shapes take the neutral colours of the theme (dark on a dark page, light on a light one)
  const styleDef = t => t === 'text' || t === 'lifeline' ? {} : Object.assign({}, BASE, (A.tree && A.tree.settings.shapeDef) || {});
  const STYLE = ['fill', 'stroke', 'tc', 'sw', 'dash', 'fs', 'rad', 'op'];
  function make(t, x, y, k, o) { const d = DEF[t]; return Object.assign({ id: uid(), t, x, y, w: d[0] * k, h: d[1] * k, k, text: TXT[t] }, styleDef(t), o); }
  const meas = document.createElement('canvas').getContext('2d');
  function fitEntity(sh, grow) {   // tall enough for its fields, wide enough for the longest one
    const rows = erRows(sh), fs = sh.fs || 13; meas.font = '700 ' + fs + 'px "Segoe UI",system-ui,sans-serif'; let w = meas.measureText(String(sh.text || '').split('\n')[0]).width + 40;
    for (const r of rows) { meas.font = (r.key ? '700 ' : '') + fs + 'px "Segoe UI",system-ui,sans-serif'; let x = meas.measureText(r.name).width + (r.key ? fs * 1.4 : 0); meas.font = fs + 'px "Segoe UI",system-ui,sans-serif'; x += meas.measureText(r.type).width + 46; w = Math.max(w, x); }
    sh.h = (28 + 22 * Math.max(1, rows.length)) * sh.k; if (grow !== false) sh.w = Math.max(sh.w, w * sh.k); else sh.w = Math.max(170, w) * sh.k;
  }
  // your own ready-made shapes: what is selected, saved with its look, size and connectors
  function presetOf() {
    const S = P().shapes.filter(s => sel.has(s.id)); if (!S.length) return null; const ids = new Set(S.map(s => s.id)), C = P().conns.filter(c => ids.has(c.a.id) && ids.has(c.b.id)), x0 = Math.min(...S.map(s => s.x)), y0 = Math.min(...S.map(s => s.y)), k = S[0].k;
    return JSON.parse(JSON.stringify({ s: S.map(s => ({ ...s, er: undefined, x: (s.x - x0) / k, y: (s.y - y0) / k, w: s.w / k, h: s.h / k, k: s.k / k })), c: C.map(c => ({ ...c, er: undefined, k: c.k / k, pts: c.pts ? c.pts.map(p => [(p[0] - x0) / k, (p[1] - y0) / k]) : undefined })) }));
  }
  function addPreset(p, sx, sy) {   // sx, sy: where its top left corner goes on the screen (otherwise the middle of the view)
    const before = snapJSON(), k = 1 / cam().s, [ox, oy] = sx != null ? A.toW(sx, sy) : A.toW(A.vw() / 2 - 80 + stagger, A.vh() / 2 - 50 + stagger), map = {}, nu = new Set(); if (sx == null) stagger = (stagger + 24) % 144;
    for (const s of p.s) { const c = { ...s, id: uid(), x: ox + s.x * k, y: oy + s.y * k, w: s.w * k, h: s.h * k, k: s.k * k }; map[s.id] = c.id; nu.add(c.id); P().shapes.push(c); }
    for (const c of p.c || []) P().conns.push({ ...c, id: uid(), k: c.k * k, a: { ...c.a, id: map[c.a.id] }, b: { ...c.b, id: map[c.b.id] }, pts: c.pts ? c.pts.map(q => [ox + q[0] * k, oy + q[1] * k]) : undefined });
    A.setTool('shape'); sel = nu; selC = null; commit(before); changed();
  }
  const styleOf = () => { const s = byId([...sel][0]); if (!s) return null; const o = {}; for (const k of STYLE) if (s[k] != null) o[k] = s[k]; return o; };
  function add(t) {
    const before = snapJSON(), k = 1 / cam().s, d = DEF[t], [cx, cy] = A.toW(A.vw() / 2, A.vh() / 2), off = (stagger++ % 6) * 18 * k;
    const sh = make(t, cx - d[0] * k / 2 + off, cy - d[1] * k / 2 + off, k);
    P().shapes.push(sh); A.setTool('shape'); sel = new Set([sh.id]); selC = null; commit(before); changed();
  }
  function del() {
    if (!sel.size && !selC) return false; const before = snapJSON();
    P().conns = P().conns.filter(c => c.id !== selC && !sel.has(c.a.id) && !sel.has(c.b.id)); P().shapes = P().shapes.filter(s => !sel.has(s.id));
    sel.clear(); selC = null; commit(before); changed(); return true;
  }
  function duplicate() {
    if (!sel.size) return; const before = snapJSON(), map = {}, nu = new Set();
    for (const s of P().shapes.filter(s => sel.has(s.id))) { const c = { ...s, id: uid(), x: s.x + 24 * s.k, y: s.y + 24 * s.k }; map[s.id] = c.id; nu.add(c.id); P().shapes.push(c); }
    for (const c of P().conns.slice()) if (map[c.a.id] && map[c.b.id]) P().conns.push({ ...c, id: uid(), a: { ...c.a, id: map[c.a.id] }, b: { ...c.b, id: map[c.b.id] }, pts: c.pts ? c.pts.map(q => [q[0] + 24 * c.k, q[1] + 24 * c.k]) : undefined });
    sel = nu; commit(before); changed();
  }
  function order(front) {
    if (!sel.size) return; const before = snapJSON(), a = P().shapes.filter(s => sel.has(s.id)), b = P().shapes.filter(s => !sel.has(s.id));
    P().shapes = front ? b.concat(a) : a.concat(b); commit(before); changed();
  }
  function setStyle(key, val) {
    if (key in def) def[key] = val;
    const before = snapJSON(), c = selC && P().conns.find(c => c.id === selC);
    if (c && ['route', 'sa', 'ea', 'dash', 'stroke', 'sw', 'lbg', 'lfs', 'lb', 'li', 'lc'].includes(key)) { if (val == null) delete c[key]; else c[key] = val; }
    for (const id of sel) { const s = byId(id); if (!s) continue; if (key === 'fsd') s.fs = Math.max(7, Math.min(60, (s.fs || 13) + val)); else if (key === 'sdash') s.dash = val; else if (key === 'reset') { for (const k of STYLE) delete s[k]; Object.assign(s, styleDef(s.t)); } else if (STYLE.includes(key)) { if (val == null) delete s[key]; else s[key] = val; } if (s.t === 'entity' && (key === 'fsd' || key === 'fs')) fitEntity(s); }
    if (key === 'fsd' && !sel.size) return;
    commit(before); changed();
  }
  function current() { const c = selC && P() && P().conns.find(c => c.id === selC); return { conn: c || null, count: sel.size, def }; }
  function bounds() { let b = null; for (const s of P().shapes) b = b ? [Math.min(b[0], s.x), Math.min(b[1], s.y), Math.max(b[2], s.x + s.w), Math.max(b[3], s.y + s.h)] : [s.x, s.y, s.x + s.w, s.y + s.h]; return b; }
  const clear = () => { sel.clear(); selC = null; hov = null; drag = null; finishEdit(); };

  function template(name) {
    const before = snapJSON(), k = 1 / cam().s, [ox, oy] = A.toW(A.vw() / 2 - 300, A.vh() / 2 - 190), S = [], C = [];
    const sh = (t, x, y, text, o) => { const s = make(t, ox + x * k, oy + y * k, k, Object.assign({ text }, o)); if (o && o.w) s.w = o.w * k; if (o && o.h) s.h = o.h * k; S.push(s); return s; };
    const cn = (a, af, b, bf, o) => C.push(Object.assign({ id: uid(), a: { id: a.id, fx: af[0], fy: af[1] }, b: { id: b.id, fx: bf[0], fy: bf[1] }, route: 'elbow', sa: 'none', ea: 'arrow', dash: 'solid', k, text: '' }, o));
    const R = [1, .5], Lf = [0, .5], T = [.5, 0], B = [.5, 1];
    if (name === 'flow') {
      const a = sh('pill', 205, 0, 'Start'), b = sh('rect', 200, 100, 'Collect input'), c = sh('diamond', 200, 220, 'Valid?'), d = sh('rect', 200, 360, 'Process'), e = sh('pill', 205, 480, 'End'), f = sh('rect', 420, 230, 'Show error');
      cn(a, B, b, T); cn(b, B, c, T); cn(c, B, d, T, { text: 'Yes' }); cn(d, B, e, T); cn(c, R, f, Lf, { text: 'No' }); cn(f, T, b, R);
    } else if (name === 'er') {
      const a = sh('entity', 0, 0, 'Customer\nPK id : int\nname : text\nemail : text'), b = sh('entity', 300, 0, 'Order\nPK id : int\nFK customer_id : int\nplaced : date\ntotal : money', { h: 146 }), c = sh('entity', 300, 240, 'OrderItem\nPK id : int\nFK order_id : int\nFK product_id : int\nqty : int', { h: 146 }), d = sh('entity', 0, 250, 'Product\nPK id : int\nname : text\nprice : money');
      const er = { route: 'elbow' }; cn(a, R, b, Lf, { ...er, sa: 'one', ea: 'zeromany', text: 'places' }); cn(b, B, c, T, { ...er, sa: 'one', ea: 'onemany', text: 'contains' }); cn(d, R, c, Lf, { ...er, sa: 'one', ea: 'zeromany' });
    } else if (name === 'seq') {
      const a = sh('lifeline', 0, 0, 'User'), b = sh('lifeline', 220, 0, 'App'), c = sh('lifeline', 440, 0, 'Server');
      const m = (p, q, fy, text, o) => cn(p, [.5, fy], q, [.5, fy], Object.assign({ route: 'straight', text }, o));
      m(a, b, .25, 'Sign in'); m(b, c, .4, 'Check password'); m(c, b, .55, 'OK', { dash: 'dashed', ea: 'open' }); m(b, a, .7, 'Welcome page', { dash: 'dashed', ea: 'open' });
    } else if (name === 'swim') {
      sh('poolh', 0, 0, 'Order handling\nCustomer\nSales\nWarehouse', { w: 640, h: 330 });
      const a = sh('pill', 60, 55, 'Place order', { w: 120, h: 50 }), b = sh('rect', 230, 150, 'Review order', { w: 120, h: 56 }), c = sh('diamond', 400, 143, 'In stock?', { w: 120, h: 70 }), d = sh('rect', 400, 252, 'Pack & ship', { w: 120, h: 56 }), e = sh('rect', 395, 52, 'Notify customer', { w: 130, h: 56 });
      cn(a, R, b, T); cn(b, R, c, Lf); cn(c, B, d, T, { text: 'Yes' }); cn(c, T, e, B, { text: 'No' });
    }
    P().shapes.push(...S); P().conns.push(...C); A.setTool('shape'); sel = new Set(S.map(s => s.id)); selC = null; commit(before); changed();
  }

  // Used by the page-wide selection and its undo.
  const snap = snapJSON, put = j => { const d = JSON.parse(j); P().shapes = d.s; P().conns = d.c; };
  function delIds(ids) { if (!ids.size) return; P().conns = P().conns.filter(c => !ids.has(c.a.id) && !ids.has(c.b.id)); P().shapes = P().shapes.filter(s => !ids.has(s.id)); }
  function pick(wx, wy) {
    const sh = hitShape(wx, wy), c = !sh || isPool(sh) ? hitConn(wx, wy) : null;
    if (c) { selC = c.id; sel.clear(); } else if (sh) { if (!sel.has(sh.id)) sel = new Set([sh.id]); selC = null; } else return false;
    changed(); return true;
  }
  const FILLS = ['#ffffff', '#ead7f5', '#cfe4fa', '#d5f0d5', '#fff1b8', '#ffd9c7', '#e1dfdd', '#2c2b33'];
  function menu(x, y) {
    const c = selC && P().conns.find(c => c.id === selC);
    if (c) return A.menu(x, y, [['Edit label', () => startEdit(null, c)], ...(c.pts ? [['Remove the bends', () => { const b = snapJSON(); delete c.pts; commit(b); changed(); }]] : []), ...(c.lt != null || c.lo ? [['Label back to the middle', () => { const b = snapJSON(); delete c.lt; delete c.lo; commit(b); changed(); }]] : []), { head: 'Line' }, { row: [['Elbow', () => setStyle('route', 'elbow')], ['Straight', () => setStyle('route', 'straight')], ['Curved', () => setStyle('route', 'curve')]] },
      { row: [['Solid', () => setStyle('dash', 'solid')], ['Dashed', () => setStyle('dash', 'dashed')], ['Dotted', () => setStyle('dash', 'dotted')]] },
      ['Reverse direction', () => { const b = snapJSON(), t = c.a; c.a = c.b; c.b = t; commit(b); changed(); }],
      { head: 'Label' }, { row: [[(c.lbg !== false ? '\u2713 ' : '') + 'Box behind', () => setStyle('lbg', c.lbg !== false ? false : null)], [(c.lb ? '\u2713 ' : '') + 'Bold', () => setStyle('lb', c.lb ? null : true)], [(c.li ? '\u2713 ' : '') + 'Italic', () => setStyle('li', c.li ? null : true)]] },
      { row: [['Smaller', () => setStyle('lfs', Math.max(7, (c.lfs || 12) - 1))], ['Larger', () => setStyle('lfs', Math.min(48, (c.lfs || 12) + 1))]] }, { sw: ['', '#e04848', '#e8912d', '#d4b106', '#3aa655', '#2f8fe0', '#a66be0', '#8a8886'], fn: v => setStyle('lc', v || null) },
      null, ['Delete', del]]);
    const one = sel.size === 1 && byId([...sel][0]), items = [];
    if (one) items.push([one.t === 'entity' ? 'Edit fields' : 'Edit text', () => startEdit(one)]);
    if (one && one.t === 'entity') items.push(['Edit as code\u2026', () => A.editER && A.editER()]);
    items.push(['Use this look for new shapes', () => A.shapeDefault && A.shapeDefault()], ['Save as my shape\u2026', () => A.saveMyShape && A.saveMyShape()]);
    items.push({ head: 'Fill' }, { sw: FILLS, fn: v => setStyle('fill', v) }, { row: [['Smaller text', () => setStyle('fsd', -1)], ['Larger text', () => setStyle('fsd', 1)]] },
      ['Duplicate', duplicate], ['Bring to front', () => order(true)], ['Send to back', () => order(false)], ...(A.selExtra ? A.selExtra() : [null]), ['Delete', del]);
    A.menu(x, y, items);
  }

  // for the Claude connector: make a shape or a connector directly (the caller records the undo step)
  function create(t, x, y, w, h, text, extra) { if (!DEF[t]) t = 'rect'; const sh = make(t, x, y, 1, Object.assign({ w: w || DEF[t][0], h: h || DEF[t][1], text: text == null ? TXT[t] : text }, extra || {})); P().shapes.push(sh); return sh; }
  function connect(a, b, text, extra) {
    const A2 = byId(a), B2 = byId(b); if (!A2 || !B2) return null; const ax = A2.x + A2.w / 2, ay = A2.y + A2.h / 2, bx = B2.x + B2.w / 2, by = B2.y + B2.h / 2, H = Math.abs(bx - ax) > Math.abs(by - ay);
    const ea = H ? (bx > ax ? [1, .5, 0, .5] : [0, .5, 1, .5]) : (by > ay ? [.5, 1, .5, 0] : [.5, 0, .5, 1]);
    const c = Object.assign({ id: uid(), a: { id: a, fx: ea[0], fy: ea[1] }, b: { id: b, fx: ea[2], fy: ea[3] }, route: def.route, sa: 'none', ea: 'arrow', dash: 'solid', k: 1, text: text || '' }, extra || {}); P().conns.push(c); return c;
  }
  function addAt(t, x, y, w, h) { const before = snapJSON(), k = 1 / cam().s, sh = make(t, x, y, k, { w, h }); P().shapes.push(sh); A.setTool('shape'); sel = new Set([sh.id]); selC = null; commit(before); changed(); return sh; }
  // drawing a new shape by dragging: the real shape is on the page from the first move and follows the pointer
  let liveB = null;
  function liveStart(t, x, y) { liveB = snapJSON(); const k = 1 / cam().s, sh = make(t, x, y, k, { w: 1 * k, h: 1 * k }); P().shapes.push(sh); A.setTool('shape'); sel = new Set(); selC = null; A.invalidate(); return sh; }
  function liveSet(sh, x, y, w, h) { sh.x = x; sh.y = y; sh.w = w; sh.h = h; A.invalidate(); }
  function liveEnd(sh, keep) { if (!keep) { P().shapes = P().shapes.filter(x => x !== sh); liveB = null; return changed(); } sel = new Set([sh.id]); selC = null; commit(liveB); liveB = null; changed(); }
  function drawPreset(cv, p) {   // a small picture of a saved shape
    const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, x1 = Math.max(...p.s.map(s => s.x + s.w)), y1 = Math.max(...p.s.map(s => s.y + s.h)), s = Math.min((W - 8) / x1, (H - 8) / y1); ctx.clearRect(0, 0, W, H);
    for (const sh of p.s) { try { drawShape(ctx, { ...sh, text: p.s.length > 1 || sh.t === 'entity' ? '' : sh.text }, s, (W - x1 * s) / 2, (H - y1 * s) / 2); } catch (e) { } ctx.globalAlpha = 1; ctx.setLineDash([]); }
  }
  const oneOf = t => ({ s: [make(t, 0, 0, 1)], c: [] });
  function ghost(p) {   // the shape exactly as it will look on the page at this zoom, for dragging it out of the pane
    const W = Math.max(...p.s.map(s => s.x + s.w)), H = Math.max(...p.s.map(s => s.y + s.h)), d = devicePixelRatio || 1, cv = document.createElement('canvas'), pad = 6;
    cv.width = (W + pad * 2) * d; cv.height = (H + pad * 2) * d; cv.style.width = W + pad * 2 + 'px'; cv.style.height = H + pad * 2 + 'px'; const ctx = cv.getContext('2d'); ctx.scale(d, d);
    for (const sh of p.s) { try { drawShape(ctx, sh, 1, pad, pad); } catch (e) { } ctx.globalAlpha = 1; ctx.setLineDash([]); }
    return { cv, w: W, h: H, pad };
  }
  return { pal, toLocal, oneOf, ghost, drawPreset, snap: snapJSON, restore: j => { const d = JSON.parse(j); P().shapes = d.s; P().conns = d.c; sel.clear(); selC = null; }, erRow, erRows, rowFy, fitEntity, presetOf, addPreset, styleOf, make, uid: () => uid(), select: ids => { sel = new Set(ids); selC = null; changed(); }, commitFrom: b => { commit(b); changed(); }, startEdit: id => { const s = byId(id); if (s) startEdit(s); }, liveStart, liveSet, liveEnd, hitId: (wx, wy) => { const s = hitShape(wx, wy); return s ? s.id : null; }, addAt, defSize: t => DEF[t], create, connect, selected: () => [...sel].map(byId).filter(Boolean), changedOut: () => changed(), snap, put, delIds, pick, menu, draw, overlay, down, move, up, hover, dbl, add, del, duplicate, order, setStyle, current, bounds, clear, template, finishEdit, hit: (wx, wy) => !!(hitShape(wx, wy) || hitConn(wx, wy)), NAMES, ENDS, DEF };
})();
