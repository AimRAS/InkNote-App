// Vector brush engine. A stroke is a list of points [x, y, width, opacity, ...] in world units
// and is re-rendered from that data at whatever zoom the camera is at, so it never pixelates.
const Brush = (() => {
  const TAU = Math.PI * 2, sprites = new Map();
  const rng = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  // Tinted stamp image for soft and textured tips.
  function sprite(color, hard, tip, v) {
    const key = color + '|' + hard + '|' + tip + '|' + v; let c = sprites.get(key); if (c) return c;
    const S = 64; c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
    if (tip === 'pencil') {
      const im = x.createImageData(S, S), r = rng(v * 7919 + 13);
      for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
        const d = Math.hypot(i - 31.5, j - 31.5) / 32, n = r();
        im.data[(j * S + i) * 4 + 3] = d >= 1 ? 0 : (n > .45 ? (n - .45) / .55 : 0) * Math.min(1, (1 - d) * 3) * 255;
      }
      x.putImageData(im, 0, 0);
    } else {
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, '#000'); g.addColorStop(Math.min(.97, hard), '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, S, S);
    }
    x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, S, S);
    if (sprites.size > 400) sprites.clear();
    sprites.set(key, c); return c;
  }

  // Freeze the pen settings that affect rendering into the stroke.
  const snap = p => ({
    tip: p.tip, op: p.op / 100, flow: p.flow / 100, hard: Math.round(p.hard / 5) / 20, sp: Math.max(.02, p.sp / 100),
    ang: p.ang * Math.PI / 180, rnd: p.rnd / 100, sc: p.sc / 100, sj: p.sj / 100, blend: p.blend,
    stamp: p.tip === 'pencil' || (p.tip === 'round' && (p.hard < 95 || p.pO > 0 || p.sc > 0 || p.sj > 0))
  });

  // Width factor and opacity for one input sample.
  function dyn(p, pr, tilt, v, dist) {
    const pp = Math.pow(pr, (p.gamma || 100) / 100);
    let wf = 1 - p.pS / 100 + p.pS / 100 * pp;
    wf *= 1 + p.tilt / 100 * tilt * 2;
    wf *= 1 - p.vel / 100 * Math.min(1, v / 2.5) * .75;
    wf = Math.max(p.min / 100, wf);
    if (p.tIn > 0) wf *= Math.min(1, (dist + p.tIn * .06) / p.tIn);
    return { wf, o: 1 - p.pO / 100 + p.pO / 100 * pp };
  }

  function bounds(st) {
    const p = st.pts; let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity, m = 0;
    for (let i = 0; i < p.length; i += 4) { if (p[i] < a) a = p[i]; if (p[i] > c) c = p[i]; if (p[i + 1] < b) b = p[i + 1]; if (p[i + 1] > d) d = p[i + 1]; if (p[i + 2] > m) m = p[i + 2]; }
    st.bb = [a, b, c, d]; st.mw = m; return st;
  }

  function taperOut(st, len) {
    if (!(len > 0)) return; const p = st.pts; let d = 0;
    for (let i = p.length - 4; i >= 0; i -= 4) {
      if (i < p.length - 4) d += Math.hypot(p[i] - p[i + 4], p[i + 1] - p[i + 5]);
      if (d >= len) break;
      p[i + 2] *= Math.max(.06, d / len);
    }
  }

  // Even out digitizer jitter and pressure steps so edges stay clean when zoomed far in. level 1 = normal, 2 = strong.
  function smooth(st, level) {
    const p = st.pts, n = p.length >> 2; if (n < 5 || !level) return st;
    const pass = (o, k) => { for (let r = 0; r < k; r++) { let prev = p[o]; for (let i = 1; i < n - 1; i++) { const cur = p[i * 4 + o]; p[i * 4 + o] = (prev + 2 * cur + p[i * 4 + 4 + o]) / 4; prev = cur; } } };
    const k = level > 1 ? 6 : 2; pass(0, k); pass(1, k); pass(2, k * 3); pass(3, k);
    return bounds(st);
  }

  // Screen-space point buffers, refilled for every stroke drawn.
  let DX = new Float64Array(8192), DY = new Float64Array(8192), DW = new Float64Array(8192), DO = new Float64Array(8192);
  function grow() { for (const k of [0, 1, 2, 3]) { const o = [DX, DY, DW, DO][k], n = new Float64Array(o.length * 2); n.set(o); if (k === 0) DX = n; else if (k === 1) DY = n; else if (k === 2) DW = n; else DO = n; } }
  const off = (x1, y1, x2, y2, m, W, H) => Math.max(x1, x2) + m < 0 || Math.min(x1, x2) - m > W || Math.max(y1, y2) + m < 0 || Math.min(y1, y2) - m > H;

  // World points -> screen points, with curve subdivision where the stroke is on screen.
  function densify(st, s, tx, ty, W, H) {
    const p = st.pts, n = p.length >> 2; let c = 0;
    const put = (x, y, w, o) => { if (c >= DX.length) grow(); DX[c] = x; DY[c] = y; DW[c] = w; DO[c] = o; c++; };
    put(p[0] * s + tx, p[1] * s + ty, p[2] * s, p[3]);
    for (let i = 1; i < n; i++) {
      const a = (i - 1) * 4, b = i * 4, x1 = p[a] * s + tx, y1 = p[a + 1] * s + ty, x2 = p[b] * s + tx, y2 = p[b + 1] * s + ty;
      const L = Math.hypot(x2 - x1, y2 - y1), m = Math.max(p[a + 2], p[b + 2]) * s;
      const k = off(x1, y1, x2, y2, m, W, H) ? 1 : Math.min(256, Math.ceil(L / 5));
      if (k > 1) {
        const z = Math.max(0, i - 2) * 4, e = Math.min(n - 1, i + 1) * 4;
        const x0 = p[z] * s + tx, y0 = p[z + 1] * s + ty, x3 = p[e] * s + tx, y3 = p[e + 1] * s + ty;
        for (let j = 1; j < k; j++) {
          const t = j / k, t2 = t * t, t3 = t2 * t;
          put(.5 * (2 * x1 + (x2 - x0) * t + (2 * x0 - 5 * x1 + 4 * x2 - x3) * t2 + (3 * x1 - x0 - 3 * x2 + x3) * t3),
            .5 * (2 * y1 + (y2 - y0) * t + (2 * y0 - 5 * y1 + 4 * y2 - y3) * t2 + (3 * y1 - y0 - 3 * y2 + y3) * t3),
            (p[a + 2] + (p[b + 2] - p[a + 2]) * t) * s, p[a + 3] + (p[b + 3] - p[a + 3]) * t);
        }
      }
      put(x2, y2, p[b + 2] * s, p[b + 3]);
    }
    return c;
  }

  // All sub-shapes are wound the same way so one non-zero fill gives a clean, even stroke.
  function quad(ctx, ax, ay, bx, by, cx, cy, dx, dy) {
    const ar = (ax * by - bx * ay) + (bx * cy - cx * by) + (cx * dy - dx * cy) + (dx * ay - ax * dy);
    ctx.moveTo(ax, ay);
    if (ar >= 0) { ctx.lineTo(bx, by); ctx.lineTo(cx, cy); ctx.lineTo(dx, dy); } else { ctx.lineTo(dx, dy); ctx.lineTo(cx, cy); ctx.lineTo(bx, by); }
    ctx.closePath();
  }

  function ribbon(ctx, c, b) {
    ctx.globalAlpha = b.op; ctx.beginPath();
    for (let i = 0; i < c; i++) {
      const x = DX[i], y = DY[i], r = Math.max(.2, DW[i] / 2);
      ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU);
      if (i) {
        const px = DX[i - 1], py = DY[i - 1], pr = Math.max(.2, DW[i - 1] / 2), dx = x - px, dy = y - py, L = Math.hypot(dx, dy);
        if (L > .01) { const nx = -dy / L, ny = dx / L; quad(ctx, px - nx * pr, py - ny * pr, x - nx * r, y - ny * r, x + nx * r, y + ny * r, px + nx * pr, py + ny * pr); }
      }
    }
    ctx.fill();
  }

  const SX = [1, -1, -1, 1], SY = [1, 1, -1, -1];
  function chisel(ctx, c, b) {
    const ux = Math.cos(b.ang), uy = Math.sin(b.ang); let P = new Float64Array(8), Q = new Float64Array(8);
    ctx.globalAlpha = b.op; ctx.beginPath();
    for (let i = 0; i < c; i++) {
      const hw = Math.max(.25, DW[i] / 2), hh = Math.max(.25, hw * b.rnd);
      for (let j = 0; j < 4; j++) { Q[j * 2] = DX[i] + ux * hw * SX[j] - uy * hh * SY[j]; Q[j * 2 + 1] = DY[i] + uy * hw * SX[j] + ux * hh * SY[j]; }
      quad(ctx, Q[0], Q[1], Q[2], Q[3], Q[4], Q[5], Q[6], Q[7]);
      if (i) for (let j = 0; j < 4; j++) { const k = (j + 1) % 4; quad(ctx, P[j * 2], P[j * 2 + 1], P[k * 2], P[k * 2 + 1], Q[k * 2], Q[k * 2 + 1], Q[j * 2], Q[j * 2 + 1]); }
      const t = P; P = Q; Q = t;
    }
    ctx.fill();
  }

  function stamps(ctx, st, c, b, W, H, col) {
    const r = rng(st.seed), pen = b.tip === 'pencil';
    const put = (x, y, w, o) => {
      const ww = w * (1 - b.sj * r()), a = r() * TAU, d = b.sc * w * r(), v = pen ? (r() * 4) | 0 : 0;
      x += Math.cos(a) * d; y += Math.sin(a) * d;
      if (ww < .05 || x + ww < 0 || y + ww < 0 || x - ww > W || y - ww > H) return;
      ctx.globalAlpha = Math.min(1, b.op * b.flow * o);
      ctx.drawImage(sprite(col, b.hard, b.tip, v), x - ww / 2, y - ww / 2, ww, ww);
    };
    put(DX[0], DY[0], DW[0], DO[0]);
    let acc = 0;
    for (let i = 1; i < c; i++) {
      const x0 = DX[i - 1], y0 = DY[i - 1], x1 = DX[i], y1 = DY[i], L = Math.hypot(x1 - x0, y1 - y0);
      if (L <= 0) continue;
      const step = Math.max(.75, b.sp * (DW[i - 1] + DW[i]) / 2);
      if (off(x0, y0, x1, y1, Math.max(DW[i - 1], DW[i]) * (1 + b.sc), W, H)) { acc = (acc + L) % step; continue; }
      let d = step - acc;
      while (d <= L) { const t = d / L; put(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, DW[i - 1] + (DW[i] - DW[i - 1]) * t, DO[i - 1] + (DO[i] - DO[i - 1]) * t); d += step; }
      acc = L - (d - step);
    }
  }

  function draw(ctx, st, s, tx, ty, W, H, col) {
    col = col || st.c;
    const b = st.b, p = st.pts, n = p.length >> 2; if (!n) return;
    if (b.tip === 'fill') {   // a filled area made by the bucket: the points are its outline
      ctx.globalAlpha = b.op; ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(p[0] * s + tx, p[1] * s + ty);
      for (let i = 4; i < p.length; i += 4) ctx.lineTo(p[i] * s + tx, p[i + 1] * s + ty);
      ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1; return;
    }
    const sw = st.mw * s;
    ctx.fillStyle = ctx.strokeStyle = col;
    if (sw < 1.3) { // far away: a hairline is indistinguishable and much cheaper
      ctx.globalAlpha = b.op * (b.stamp ? Math.min(1, b.flow * 1.5 + .2) : 1) * Math.min(1, .35 + sw);
      ctx.lineWidth = Math.max(.5, sw * .8); ctx.lineCap = ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(p[0] * s + tx, p[1] * s + ty);
      if (n === 1) ctx.lineTo(p[0] * s + tx + .01, p[1] * s + ty);
      for (let i = 4; i < p.length; i += 4) ctx.lineTo(p[i] * s + tx, p[i + 1] * s + ty);
      ctx.stroke(); ctx.globalAlpha = 1; return;
    }
    const c = densify(st, s, tx, ty, W, H);
    if (b.stamp) stamps(ctx, st, c, b, W, H, col); else if (b.tip === 'chisel') chisel(ctx, c, b); else ribbon(ctx, c, b);
    ctx.globalAlpha = 1;
  }

  const segDist = (x, y, x1, y1, x2, y2) => {
    const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / l2)) : 0;
    return Math.hypot(x - x1 - dx * t, y - y1 - dy * t);
  };
  function hit(st, x, y, r) {
    const p = st.pts;
    if (st.b.tip === 'fill') { let ins = false; for (let i = 0, j = p.length - 4; i < p.length; j = i, i += 4) if ((p[i + 1] > y) !== (p[j + 1] > y) && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) ins = !ins; return ins; }
    if (p.length === 4) return Math.hypot(x - p[0], y - p[1]) <= r + p[2] / 2;
    for (let i = 4; i < p.length; i += 4) if (segDist(x, y, p[i - 4], p[i - 3], p[i], p[i + 1]) <= r + (p[i - 2] + p[i + 2]) / 4) return true;
    return false;
  }
  // Cut the part of a stroke under the eraser and return the remaining pieces.
  function split(st, x, y, r) {
    if (st.b.tip === 'fill') return [];
    const p = st.pts, res = [], step = r * .5; let cur = [];
    const add = (px, py, w, o) => { if (Math.hypot(px - x, py - y) < r) { if (cur.length) { res.push(cur); cur = []; } } else cur.push(px, py, w, o); };
    for (let a = 0; a < p.length; a += 4) {
      if (a) {
        const z = a - 4, L = Math.hypot(p[a] - p[z], p[a + 1] - p[z + 1]);
        if (L > step && segDist(x, y, p[z], p[z + 1], p[a], p[a + 1]) < r * 2) {
          const k = Math.min(400, Math.ceil(L / step));
          for (let j = 1; j < k; j++) { const t = j / k; add(p[z] + (p[a] - p[z]) * t, p[z + 1] + (p[a + 1] - p[z + 1]) * t, p[z + 2] + (p[a + 2] - p[z + 2]) * t, p[z + 3] + (p[a + 3] - p[z + 3]) * t); }
        }
      }
      add(p[a], p[a + 1], p[a + 2], p[a + 3]);
    }
    if (cur.length) res.push(cur);
    return res.map(pts => bounds({ ...st, id: uid(), pts }));
  }

  // A sample S-curve with rising and falling pressure, for the settings preview.
  function sample(pen, W, H) {
    const st = { id: 'p', c: pen.color, b: snap(pen), pts: [], seed: 7 }; let dist = 0, lx = 0, ly = 0;
    const size = Math.min(pen.size, H * .7);
    for (let i = 0; i <= 80; i++) {
      const t = i / 80, x = 24 + t * (W - 48), y = H / 2 - Math.sin(t * TAU) * H * .22;
      if (i) dist += Math.hypot(x - lx, y - ly); lx = x; ly = y;
      const d = dyn(pen, .12 + .88 * Math.pow(Math.sin(t * Math.PI), .8), .3, .6, dist);
      st.pts.push(x, y, size * d.wf, d.o);
    }
    taperOut(st, pen.tOut); return bounds(st);
  }

  // For vector export: the stroke as a few smooth lines of nearly even width (round ends and joins), instead of the
  // hundreds of overlapping dabs used on screen. Same look on paper, a tiny fraction of the size.
  function vector(ctx, st, s, tx, ty, W, H, col) {
    const b = st.b; col = col || st.c;
    if (b.tip === 'fill' || b.stamp || b.tip === 'chisel' || (st.pts.length >> 2) < 2) return draw(ctx, st, s, tx, ty, W, H, col);
    const c = densify(st, s, tx, ty, Infinity, Infinity); if (c < 2) return draw(ctx, st, s, tx, ty, W, H, col);
    ctx.globalAlpha = b.op; ctx.strokeStyle = col; ctx.lineCap = ctx.lineJoin = 'round';
    const simp = (xs, tol) => {   // fewer points along nearly straight stretches
      if (xs.length < 3) return xs; const keep = new Uint8Array(xs.length); keep[0] = keep[xs.length - 1] = 1; const stk = [[0, xs.length - 1]];
      while (stk.length) { const [a, z] = stk.pop(), [x1, y1] = xs[a], [x2, y2] = xs[z], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1e-9; let m = 0, at = -1;
        for (let i = a + 1; i < z; i++) { const d = L < 1e-6 ? Math.hypot(xs[i][0] - x1, xs[i][1] - y1) : Math.abs(dy * xs[i][0] - dx * xs[i][1] + x2 * y1 - y2 * x1) / L; if (d > m) { m = d; at = i; } }
        if (m > tol && at > 0) { keep[at] = 1; stk.push([a, at], [at, z]); } }
      return xs.filter((_, i) => keep[i]);
    };
    const line = (pts, w) => { const q = simp(pts, .3); ctx.lineWidth = Math.max(.3, w); ctx.beginPath(); ctx.moveTo(q[0][0], q[0][1]); if (q.length === 1) ctx.lineTo(q[0][0] + .01, q[0][1]); for (let i = 1; i < q.length; i++) ctx.lineTo(q[i][0], q[i][1]); ctx.stroke(); };
    if (b.op < .999) { let sw = 0; for (let i = 0; i < c; i++) sw += DW[i]; line(Array.from({ length: c }, (_, i) => [DX[i], DY[i]]), sw / c); ctx.globalAlpha = 1; return; }   // see-through ink: one line, so overlaps do not darken
    const bucket = w => Math.round(Math.log(Math.max(.3, w)) / Math.log(1.14));   // widths within about 14% share one line
    let run = [[DX[0], DY[0]]], bk = bucket(DW[0]), ws = DW[0], wn = 1;
    for (let i = 1; i < c; i++) {
      const k = bucket(DW[i]); run.push([DX[i], DY[i]]); ws += DW[i]; wn++;
      if (k !== bk) { line(run, ws / wn); run = [[DX[i], DY[i]]]; bk = k; ws = DW[i]; wn = 1; }
    }
    if (run.length) line(run, ws / wn);
    ctx.globalAlpha = 1;
  }
  return { snap, dyn, bounds, taperOut, smooth, draw, vector, hit, split, sample };
})();
