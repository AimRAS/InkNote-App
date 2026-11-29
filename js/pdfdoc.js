// Document-style pages: sheets of paper stacked on the canvas. Covers PDF import, sharp PDF drawing at any zoom,
// blank paper documents, and PDF export (through the system print dialog, which keeps typed text as real text).
(() => {
  const A = App, $ = s => document.querySelector(s), PT = 96 / 72;   // sheet sizes are in CSS pixels; PDFs use points
  const docs = new Map(), cache = new Map(); let timer = 0, working = false;

  const getDoc = id => {
    if (!docs.has(id)) docs.set(id, (window.pdfjsLib ? Promise.resolve() : A.need('pdf')).then(() => Store.get('kv', 'file:' + id)).then(d => { if (!d) throw new Error('The PDF file is missing'); return pdfjsLib.getDocument({ data: new Uint8Array(d), isEvalSupported: false }).promise; }));
    docs.get(id).catch(() => docs.delete(id));   // a failed open can be tried again later
    return docs.get(id);
  };
  const entry = sh => { const k = sh.file + ':' + sh.n; let e = cache.get(k); if (!e) cache.set(k, e = {}); e.used = performance.now(); return e; };
  async function render(sh, res, x0, y0, x1, y1, hold) {   // res = pixels per sheet unit; the box is in sheet units; hold.task can cancel it
    const page = await (await getDoc(sh.file)).getPage(sh.n), cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.ceil((x1 - x0) * res)); cv.height = Math.max(1, Math.ceil((y1 - y0) * res));
    const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
    const task = page.render({ canvasContext: ctx, viewport: page.getViewport({ scale: PT * res }), transform: [1, 0, 0, 1, -x0 * res, -y0 * res] }); if (hold) hold.task = task;
    await task.promise; return cv;
  }
  // ---------- page looks: dark and reading themes that recolour the text and drawings of a PDF but leave its pictures ----------
  // Every colour is moved between the look's background (for white) and its text colour (for black), keeping part of its
  // hue, so coloured headings stay coloured. Pictures are found from the page's drawing instructions and drawn as they are
  // (or dimmed, tinted or grey), so photos are never turned into negatives.
  const LOOKS = {
    original: { name: 'Original' },
    paper: { name: 'Paper', bg: '#f6f1e7', fg: '#2a2723', keep: 90, img: 'keep', imgB: 100 },
    sepia: { name: 'Sepia', bg: '#efe0c0', fg: '#4b3a26', keep: 70, img: 'tint', imgB: 96 },
    mint: { name: 'Mint', bg: '#e1ede0', fg: '#1f2a21', keep: 80, img: 'keep', imgB: 100 },
    dusk: { name: 'Dusk', bg: '#3b3734', fg: '#ebe5da', keep: 85, img: 'dim', imgB: 90 },
    dark: { name: 'Dark', bg: '#1f1f1f', fg: '#dedede', keep: 85, img: 'dim', imgB: 85 },
    amber: { name: 'Amber night', bg: '#1c1710', fg: '#e9d3a6', keep: 55, img: 'dim', imgB: 75 },
    slate: { name: 'Slate', bg: '#1b2230', fg: '#cfd8e3', keep: 85, img: 'dim', imgB: 85 },
    black: { name: 'Black', bg: '#000000', fg: '#cccccc', keep: 85, img: 'dim', imgB: 80 },
    contrast: { name: 'High contrast', bg: '#000000', fg: '#ffffff', keep: 100, img: 'keep', imgB: 100 }
  };
  const LS = () => { const s = A.tree.settings; if (!s.pdfLook) s.pdfLook = { light: 'original', dark: 'dark', over: {} }; s.pdfLook.over = s.pdfLook.over || {}; return s.pdfLook; };
  let lookOff = false, lookVer = 1, fEl = null;
  function look() {
    if (lookOff || !A.tree) return null; const n = LS()[A.themeDark ? 'dark' : 'light'] || 'original';
    return n === 'original' || !LOOKS[n] ? null : Object.assign({ id: n }, LOOKS[n], LS().over[n]);
  }
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const lum = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
  function matrix(L) {   // out = fg + k·c − (fg − bg + k)·luminance, per colour channel: a straight line, so one colour matrix does it
    const B = rgb(L.bg), F = rgb(L.fg), k = (L.keep == null ? 85 : L.keep) / 100, Y = [.2126, .7152, .0722], rows = [];
    for (let i = 0; i < 3; i++) { const D = F[i] - B[i] + k; rows.push(Y.map((y, j) => (i === j ? k : 0) - D * y).concat(0, F[i])); }
    rows.push([0, 0, 0, 1, 0]); return rows;
  }
  function mapColor(c) {
    const L = look(); if (!L || !/^#[0-9a-f]{6}/i.test(c || '')) return c; const v = rgb(c), M = matrix(L);
    return '#' + M.slice(0, 3).map(r => Math.round(Math.max(0, Math.min(1, r[0] * v[0] + r[1] * v[1] + r[2] * v[2] + r[4])) * 255).toString(16).padStart(2, '0')).join('');
  }
  let fFor = '';
  function ensureFilter(L) {   // the colour matrix lives in a hidden SVG filter, used by the page pictures, covers and thumbnails
    if (!fEl) { const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'); svg.setAttribute('width', 0); svg.setAttribute('height', 0); svg.style.position = 'absolute';
      svg.innerHTML = '<filter id="pdfLookF" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0"/></filter>'; document.body.append(svg); fEl = svg.querySelector('feColorMatrix'); }
    const k = L ? JSON.stringify(L) : ''; if (k !== fFor) { fFor = k; lookVer++; if (L) fEl.setAttribute('values', matrix(L).map(r => r.map(v => +v.toFixed(5)).join(' ')).join(' ')); }
  }
  function syncLook() {
    const L = look(); ensureFilter(L);
    const vp = document.getElementById('viewport'), on = !!(L && A.page && A.page.doc);
    vp.classList.toggle('pdflook', on); document.body.classList.toggle('pdflookon', !!L); vp.style.setProperty('--look-bg', L ? L.bg : '');
    A.applyPaper && A.applyPaper(); A.redraw && A.redraw();
  }
  function setLook(o) { const s = LS(); if (o.which) s[o.which] = o.id; if (o.over) { s.over[o.over] = Object.assign({}, s.over[o.over], o.vals); } if (o.reset) delete s.over[o.reset]; A.dirty(); syncLook(); }
  // where the pictures are, as fractions of the page, from the page's drawing instructions
  const imgRects = new Map(), imgLoad = new Map();
  function loadRects(sh) {
    const k = sh.file + ':' + sh.n; if (imgLoad.has(k)) return imgLoad.get(k);
    const p = (async () => {
      const out = [];
      try {
        const page = await (await getDoc(sh.file)).getPage(sh.n), ops = await page.getOperatorList(), v = page.getViewport({ scale: 1 }), O = pdfjsLib.OPS;
        const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
        let ctm = v.transform.slice(); const stack = [];
        for (let i = 0; i < ops.fnArray.length; i++) {
          const f = ops.fnArray[i], a = ops.argsArray[i];
          if (f === O.save) stack.push(ctm); else if (f === O.restore) ctm = stack.pop() || ctm;
          else if (f === O.transform) ctm = mul(ctm, a);
          else if (f === O.paintFormXObjectBegin) { stack.push(ctm); if (a && a[0]) ctm = mul(ctm, a[0]); }
          else if (f === O.paintFormXObjectEnd) ctm = stack.pop() || ctm;
          else if (f === O.paintImageXObject || f === O.paintInlineImageXObject || f === O.paintImageXObjectRepeat) {
            const pts = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => [ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]]);
            const xs = pts.map(q => q[0] / v.width), ys = pts.map(q => q[1] / v.height), r = [Math.max(0, Math.min(...xs)), Math.max(0, Math.min(...ys)), Math.min(1, Math.max(...xs)), Math.min(1, Math.max(...ys))];
            if (r[2] - r[0] > .004 && r[3] - r[1] > .004) out.push(r);
          }
        }
      } catch (err) { console.warn('pictures', err); }
      imgRects.set(k, out); A.invalidate && A.invalidate();
    })();
    imgLoad.set(k, p); return p;
  }
  const tcache = new WeakMap();
  function themed(src, sh, x0, y0, x1, y1) {   // the page picture in the current look; null while its pictures are being found
    const L = look(); if (!L) return src; ensureFilter(L); const t = tcache.get(src); if (t && t.v === lookVer) return t.cv;
    const rects = imgRects.get(sh.file + ':' + sh.n); if (!rects) { loadRects(sh); return null; }
    const cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height; const c = cv.getContext('2d');
    c.filter = 'url(#pdfLookF)'; c.drawImage(src, 0, 0); c.filter = 'none';
    const sx = cv.width / (x1 - x0), sy = cv.height / (y1 - y0), b = (L.imgB == null ? 100 : L.imgB) / 100;
    const f = L.img === 'grey' ? 'grayscale(1) brightness(' + b + ')' : L.img === 'keep' ? 'none' : 'brightness(' + b + ')';
    for (const r of rects) {
      let a = Math.floor((r[0] * sh.w - x0) * sx), q = Math.floor((r[1] * sh.h - y0) * sy), e = Math.ceil((r[2] * sh.w - x0) * sx), d = Math.ceil((r[3] * sh.h - y0) * sy);
      a = Math.max(0, a); q = Math.max(0, q); e = Math.min(cv.width, e); d = Math.min(cv.height, d); if (e - a < 1 || d - q < 1) continue;
      c.clearRect(a, q, e - a, d - q); c.filter = f; c.drawImage(src, a, q, e - a, d - q, a, q, e - a, d - q); c.filter = 'none';
      if (L.img === 'tint') { c.globalCompositeOperation = 'multiply'; c.globalAlpha = .4; c.fillStyle = L.bg; c.fillRect(a, q, e - a, d - q); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; }
    }
    tcache.set(src, { v: lookVer, cv }); return cv;
  }
  A.syncLook = syncLook;

  // ---------- loading pages: what you see first, quickly, then sharper, then the pages around it ----------
  // 1. a small preview of each visible page (a few milliseconds each, shown slightly soft)
  // 2. the full picture of each visible page, nearest the middle of the window first
  // 3. previews, then full pictures, of the next few pages in the direction you are moving (and one behind)
  // 4. once the view stops, an extra-sharp picture of just the visible part when zoomed in
  // Work for pages that have scrolled far away is cancelled; old pictures are dropped to keep memory in check.
  const LOW = 200, AHEAD = 4, BEHIND = 2; let lastMove = 0, lastY = 0, dir = 1, curJob = null, again = false;
  const near = () => {
    const cam = A.cam, W = A.vw(), H = A.vh(), all = A.sheets().filter(s => s.file), vis = [], cy = (H / 2 - cam.y) / cam.s;
    for (const sh of all) { const sx = sh.x * cam.s + cam.x, sy = sh.y * cam.s + cam.y; if (!(sx > W || sy > H || sx + sh.w * cam.s < 0 || sy + sh.h * cam.s < 0)) vis.push(sh); }
    vis.sort((a, b) => Math.abs(a.y + a.h / 2 - cy) - Math.abs(b.y + b.h / 2 - cy));
    const idx = vis.map(s => all.indexOf(s)), lo = Math.min(...idx), hi = Math.max(...idx), around = [];
    if (vis.length) { for (let k = 1; k <= AHEAD; k++) { const a = all[dir > 0 ? hi + k : lo - k]; a && around.push(a); } for (let k = 1; k <= BEHIND; k++) { const a = all[dir > 0 ? lo - k : hi + k]; a && around.push(a); } }
    return { vis, around };
  };
  function nextJob() {
    const { vis, around } = near(), cam = A.cam, dpr = A.dpr(), W = A.vw(), H = A.vh(), lowRes = sh => LOW / sh.w, baseRes = sh => Math.min(2, 1300 / Math.max(sh.w, sh.h));
    for (const sh of vis) if (!entry(sh).low) return { sh, kind: 'low', res: lowRes(sh) };
    for (const sh of vis) if (!entry(sh).base) return { sh, kind: 'base', res: baseRes(sh) };
    if (performance.now() - lastMove > 160) for (const sh of vis) {   // sharper detail once the view settles
      const e = entry(sh), want = Math.min(cam.s * dpr, 48); if (want <= e.res * 1.15) { e.tile = null; continue; }
      const x0 = Math.max(0, (0 - cam.x) / cam.s - sh.x), y0 = Math.max(0, (0 - cam.y) / cam.s - sh.y), x1 = Math.min(sh.w, (W - cam.x) / cam.s - sh.x), y1 = Math.min(sh.h, (H - cam.y) / cam.s - sh.y), t = e.tile;
      if (x1 > x0 && y1 > y0 && !(t && t.res >= want * .9 && t.x0 <= x0 + .5 && t.y0 <= y0 + .5 && t.x1 >= x1 - .5 && t.y1 >= y1 - .5)) return { sh, kind: 'tile', res: want, box: [x0, y0, x1, y1] };
    }
    for (const sh of around) if (!entry(sh).low) return { sh, kind: 'low', res: lowRes(sh) };
    for (const sh of around) if (!entry(sh).base) return { sh, kind: 'base', res: baseRes(sh) };
    return null;
  }
  function trim() {   // keep about 18 full pictures and 600 previews
    const list = [...cache.values()], bases = list.filter(e => e.base).sort((a, b) => b.used - a.used);
    for (const e of bases.slice(18)) { e.base = null; e.tile = null; }
    const lows = list.filter(e => e.low).sort((a, b) => b.used - a.used); for (const e of lows.slice(600)) e.low = null;
  }
  async function work() {
    if (working) { again = true; return; } if (!A.page || !window.pdfjsLib) return; working = true;
    const id = A.page.id;
    try {
      for (let job; A.page && A.page.id === id && (job = nextJob());) {
        const hold = {}; curJob = { job, hold }; const e = entry(job.sh);
        try {
          if (job.kind === 'tile') { const [x0, y0, x1, y1] = job.box; e.tile = { cv: await render(job.sh, job.res, x0, y0, x1, y1, hold), x0, y0, x1, y1, res: job.res }; }
          else { const cv = await render(job.sh, job.res, 0, 0, job.sh.w, job.sh.h, hold); if (job.kind === 'base') { e.base = cv; e.res = job.res; } else e.low = cv; }
          A.invalidate();
        } catch (err) { if (!/cancel/i.test(err && (err.name + err.message))) { console.error(err); e[job.kind] = e[job.kind] || 'failed'; } }
        curJob = null; trim(); await new Promise(r => setTimeout(r, 0));   // let the screen update between pages
      }
    } finally { working = false; curJob = null; }
    if (again) { again = false; work(); }
  }
  function schedule() {
    const now = performance.now(), cy = A.cam.y; if (cy !== lastY) { dir = cy < lastY ? 1 : -1; lastY = cy; lastMove = now; }
    if (curJob && curJob.job.kind !== 'low') { const { vis, around } = near(); if (![...vis, ...around].includes(curJob.job.sh) && !vis.some(s => s.n === curJob.job.sh.n && s.file === curJob.job.sh.file)) try { curJob.hold.task && curJob.hold.task.cancel(); } catch (_) { } }   // that page is gone from view
    if (!working) setTimeout(work, 0); else again = true;
    clearTimeout(timer); timer = setTimeout(() => { if (!working) work(); else again = true; }, 200);   // for the sharp detail after the view settles
  }
  A.Pdf = {
    text: async sh => { await A.need('pdf', true); const t = await textOf(sh); return [...new Set(t.map(i => i.line))].filter(Boolean).sort((a, b) => a.b - b.b || a.x0 - b.x0).map(l => l.text).join('\n'); },   // the words on a PDF page, line by line
    paint(c, sh, x, y, w, h) {
      if (!window.pdfjsLib) return;
      const e = entry(sh), cam = A.cam, L = look(), T = cv => themed(cv, sh, 0, 0, sh.w, sh.h);
      const base = e.base && e.base !== 'failed' ? T(e.base) : null, low = !base && e.low && e.low !== 'failed' ? T(e.low) : null;
      if (base) c.drawImage(base, x, y, w, h);
      else if (low) { c.imageSmoothingQuality = 'high'; c.drawImage(low, x, y, w, h); }
      else {   // not ready yet: a quiet outline of a page instead of an empty sheet
        c.save(); c.fillStyle = L ? L.fg + '14' : 'rgba(0,0,0,.06)'; const m = w * .1, lh = Math.max(2, h * .012), gap = h * .035;
        for (let k = 0, yy = y + h * .1; yy < y + h * .85 && k < 22; k++, yy += gap) c.fillRect(x + m, yy, (w - m * 2) * (k % 5 === 4 ? .55 : k === 0 ? .6 : .92), lh);
        c.fillStyle = '#a19f9d'; c.font = Math.max(10, Math.min(13, w * .025)) + 'px "Segoe UI",sans-serif'; c.textAlign = 'center'; c.fillText(String(sh.i + 1), x + w / 2, y + h - Math.min(24, h * .04)); c.restore();
      }
      const t = e.tile, tc = t && t.res > (e.res || 0) && themed(t.cv, sh, t.x0, t.y0, t.x1, t.y1); if (tc) c.drawImage(tc, (sh.x + t.x0) * cam.s + cam.x, (sh.y + t.y0) * cam.s + cam.y, (t.x1 - t.x0) * cam.s, (t.y1 - t.y0) * cam.s);
      schedule();
    },
    look: () => look(), ensure: () => ensureFilter(look()), looks: () => LOOKS, mapColor: c => mapColor(c), setLook: (o) => setLook(o),
    state: sh => { const e = entry(sh); return { low: !!e.low, base: !!e.base, tile: !!e.tile }; },
    preview: async sh => { const e = entry(sh); if (!e.low) e.low = await render(sh, LOW / sh.w, 0, 0, sh.w, sh.h); return e.low; }
  };

  // ---------- creating document pages ----------
  const docCam = sh => { const W = A.vw(), s = Math.max(.2, Math.min(1.3, (W - 90) / sh.w)); return { s, x: (W - sh.w * s) / 2, y: 100 * s + 14 }; };
  const place = (title, data) => { const cur = A.find(A.tree.cur), n = A.addPage(cur ? cur.parent : null, title, data, cur && cur.node); return A.select(n.id); };
  A.importPdf = async file => {
    try {
      await A.need('pdf'); A.toast('Opening ' + file.name + '…');
      const id = uid(); let bytes = new Uint8Array(await file.arrayBuffer());
      const back = await readInk(bytes); if (back) bytes = new Uint8Array(back.bytes);   // saved by InkNote: its drawings come back editable
      await Store.put('kv', 'file:' + id, bytes);
      const path = file.inkPath || (window.inkNative && inkNative.pathOf ? inkNative.pathOf(file) : '');
      const doc = await getDoc(id), sheets = [];
      for (let i = 1; i <= doc.numPages; i += 24) { const vs = await Promise.all(Array.from({ length: Math.min(24, doc.numPages - i + 1) }, (_, k) => doc.getPage(i + k).then(p => p.getViewport({ scale: PT })))); vs.forEach((v, k) => sheets.push({ w: Math.round(v.width), h: Math.round(v.height), file: id, n: i + k })); }   // page sizes, many at a time
      if (back && !back.data.page.doc) {   // a note page saved as PDF: it comes back as the same free canvas page
        const pg = back.data.page, au = A.tree.authors = A.tree.authors || {}; for (const k in back.data.authors || {}) if (!au[k]) au[k] = back.data.authors[k];
        await Store.del('kv', 'file:' + id); await place(back.data.title || file.name.replace(/\.pdf$/i, ''), Object.assign(pg, { cam: { x: 48, y: 36, s: 1 } }));
        A.Review && A.Review.paintAuthors && A.Review.paintAuthors();
        return A.toast('Opened with your InkNote drawings and notes, ready to edit.');
      }
      if (back) {
        const old = back.data.page.doc.sheets || []; old.forEach((o, i) => { if (o && o.f === 0 && sheets[i]) sheets[i] = { w: o.w, h: o.h }; });   // pages that were plain sheets stay plain sheets
        if (!sheets.some(x => x.file)) await Store.del('kv', 'file:' + id);
        const pg = back.data.page, au = A.tree.authors = A.tree.authors || {}; for (const k in back.data.authors || {}) if (!au[k]) au[k] = back.data.authors[k];
        const d = Object.assign({}, pg.doc, { sheets, path }); delete pg.doc;
        await place(back.data.title || file.name.replace(/\.pdf$/i, ''), Object.assign(pg, { light: true, doc: d, cam: docCam(sheets[0]) }));
        A.Review && A.Review.paintAuthors && A.Review.paintAuthors();
        return A.toast('Opened with your InkNote drawings and notes, ready to edit.');
      }
      await place(file.name.replace(/\.pdf$/i, ''), { light: true, doc: { sheets, path }, cam: docCam(sheets[0]) });
      A.toast(doc.numPages + (doc.numPages === 1 ? ' page' : ' pages') + ' ready. Write, highlight and type anywhere on them. Ctrl+S saves into the PDF.');
    } catch (e) { if (e.message !== 'off') { console.error(e); A.toast('That PDF could not be opened.'); } }
  };
  A.newDocPage = () => { const sh = { w: 794, h: 1123 }; return place('Untitled document', { light: true, doc: { sheets: [sh] }, cam: docCam(sh) }); };
  A.addSheet = () => { const d = A.page.doc; if (!d) return; const l = d.sheets[d.sheets.length - 1]; d.sheets.push({ w: l.w, h: l.h }); A.redraw(); A.dirty(); };
  const addBtn = document.createElement('button'); addBtn.className = 'sheetAdd'; addBtn.textContent = '+ Add a sheet'; addBtn.hidden = true; addBtn.onclick = () => A.addSheet(); $('#viewport').append(addBtn);
  A.placeHooks.push(() => {
    const sh = A.sheets(), l = sh[sh.length - 1]; addBtn.hidden = !l || !!(A.page.doc && A.page.doc.word); if (addBtn.hidden) return;
    const w = l.w * A.cam.s; addBtn.style.display = w < 150 ? 'none' : '';
    addBtn.style.left = l.x * A.cam.s + A.cam.x + 'px'; addBtn.style.top = (l.y + l.h) * A.cam.s + A.cam.y + 12 + 'px'; addBtn.style.width = w + 'px';
  });

  // ---------- PDF text: select, copy, highlight, search, and edit by covering and retyping ----------
  const tl = $('#pdfText'), texts = new Map(), tlEls = new Map(); let tlPage = null, tlSig = 0;
  const esc = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const meas = document.createElement('canvas').getContext('2d');
  const mw = (t, h, fam) => { meas.font = h + 'px ' + fam; return meas.measureText(t).width; };
  const fallback = (real, fam) => {
    const n = (real || '').toLowerCase();
    return /mono|courier|consol/.test(n) || fam === 'monospace' ? "'Cascadia Code',Consolas,'Courier New',monospace"
      : /times|roman|georgia|cambria|garamond|minion|serif/.test(n.replace('sans', '')) || fam === 'serif' ? "'Times New Roman',Cambria,Georgia,serif"
      : /calibri/.test(n) ? 'Calibri,Carlito,sans-serif' : /segoe/.test(n) ? "'Segoe UI',Arial,sans-serif" : "Arial,'Segoe UI',Helvetica,sans-serif";
  };
  // The words on a PDF page with their positions in sheet units, the font the PDF itself carries (when its letters map to
  // normal characters), and the lines and paragraphs they form.
  function textOf(sh) {
    const k = sh.file + ':' + sh.n;
    if (!texts.has(k)) texts.set(k, (async () => {
      const page = await (await getDoc(sh.file)).getPage(sh.n); await page.getOperatorList();   // this loads the page's fonts
      await document.fonts.ready; const faces = new Set(); document.fonts.forEach(f => { if (f.status === 'loaded') faces.add(f.family.replace(/["']/g, '')); });
      const tc = await page.getTextContent(), v = page.getViewport({ scale: PT }), out = [];
      for (const it of tc.items) {
        if (!('str' in it) || !it.str) continue;
        const t = pdfjsLib.Util.transform(v.transform, it.transform), h = Math.hypot(t[2], t[3]), st = tc.styles[it.fontName] || {};
        const asc = st.ascent ? st.ascent : st.descent ? 1 + st.descent : .82, w = (st.vertical ? it.height : it.width) * PT;
        let real = ''; try { const f = page.commonObjs.has(it.fontName) && page.commonObjs.get(it.fontName); real = (f && f.name) || ''; } catch (_) { }
        const fb = fallback(real, st.fontFamily); let css = fb, ls = 0;
        if (faces.has(it.fontName)) {   // use the PDF's own font if it draws these letters at the right width
          const m = mw(it.str, h, "'" + it.fontName + "'"), r = w / (m || 1);
          if (m > 0 && r > .85 && r < 1.15) { css = "'" + it.fontName + "'," + fb; ls = it.str.length > 1 ? (w - m) / it.str.length : 0; }
        }
        if (css === fb) { const m = mw(it.str, h, fb); ls = it.str.length > 1 && m ? Math.max(-h * .1, Math.min(h * .3, (w - m) / it.str.length)) : 0; }
        out.push({ s: it.str, fn: it.fontName, x: t[4], y: t[5] - h * asc, b: t[5], h, w, a: Math.atan2(t[1], t[0]), css, ls, real, dir: it.dir, eol: !!it.hasEOL });
      }
      // lines: words on the same baseline that follow each other
      const order = out.map((_, i) => i).sort((p, q) => out[p].b - out[q].b || out[p].x - out[q].x), lines = [];
      for (const i of order) {
        const it = out[i], l = lines.find(l => Math.abs(l.b - it.b) < it.h * .3 && Math.abs(l.h - it.h) < it.h * .35 && it.x - l.x1 < it.h * 1.6 && it.x + it.w > l.x0 - it.h * 1.6);
        if (l) { l.items.push(i); l.x0 = Math.min(l.x0, it.x); l.x1 = Math.max(l.x1, it.x + it.w); l.y0 = Math.min(l.y0, it.y); } else lines.push({ items: [i], x0: it.x, x1: it.x + it.w, y0: it.y, b: it.b, h: it.h });
      }
      lines.sort((p, q) => p.b - q.b || p.x0 - q.x0);
      for (const l of lines) {
        l.items.sort((p, q) => out[p].x - out[q].x); let t = '';
        l.items.forEach((i, n) => { const it = out[i]; it.nx = l.items[n + 1]; if (n) { const pv = out[l.items[n - 1]]; if (!/\s$/.test(t) && !/^\s/.test(it.s) && it.x - (pv.x + pv.w) > it.h * .12) t += ' '; } t += it.s; it.line = l; });
        l.text = t;
      }
      // paragraphs: lines of the same size, starting at the same place, evenly spaced
      let para = null;
      lines.forEach((l, n) => {
        const pv = lines[n - 1], gap = pv && l.b - pv.b;
        if (para && out[l.items[0]].fn === out[pv.items[0]].fn && Math.abs(l.h - pv.h) < l.h * .15 && Math.abs(l.x0 - pv.x0) < l.h * 1.2 && gap > l.h * .85 && gap < l.h * 2.2 && (!para.gap || Math.abs(gap - para.gap) < l.h * .3)) { para.lines.push(l); para.gap = para.gap || gap; }
        else para = { lines: [l], gap: 0 };
        l.para = para;
      });
      return out;
    })().catch(e => { texts.delete(k); throw e; }));
    return texts.get(k);
  }
  // words already replaced by an edit are left out of selection and search
  const covered = (sh, it) => A.page.strokes.some(st => st.cv && st.bb[0] <= sh.x + it.x + it.w / 2 && st.bb[2] >= sh.x + it.x + it.w / 2 && st.bb[1] <= sh.y + it.y + it.h / 2 && st.bb[3] >= sh.y + it.y + it.h / 2);
  async function buildTL(sh) {
    const el = document.createElement('div'); el.className = 'pts'; el.dataset.i = sh.i; el.style.width = sh.w + 'px'; el.style.height = sh.h + 'px';
    const items = await textOf(sh), frag = document.createDocumentFragment();
    items.forEach((it, i) => {
      if (covered(sh, it)) return;
      // Each word reaches to the start of the next one on its line, so a selection runs on without gaps.
      const nx = items[it.nx], next = nx && nx.x - (it.x + it.w) < it.h * 1.6 && nx.x > it.x ? nx : null;   // the word to its right on the same line
      const pad = next && !/\s$/.test(it.s) && !/^\s/.test(next.s) && next.x - (it.x + it.w) > it.h * .12, t = it.s + (pad ? ' ' : ''), tw = next ? next.x - it.x : it.w;
      const brk = !next && !/\s$/.test(it.s);   // the last word of a line gets a space too, so copied lines don't run together
      const sp = document.createElement('span'); sp.textContent = t + (brk ? ' ' : ''); sp.dataset.i = i; if (it.dir === 'rtl') sp.dir = 'rtl';
      const m = mw(t, it.h, it.css) || 1;
      const ln = it.line;   // every word on a line shares the line's top and height, so selected lines read as one even band
      sp.style.cssText = 'left:' + it.x + 'px;top:' + ln.y0 + 'px;font-size:' + it.h + 'px;line-height:' + (ln.b - ln.y0 + ln.h * .26) + 'px;font-family:' + it.css + ';transform:rotate(' + it.a + 'rad) scaleX(' + (tw / m) + ')';
      frag.append(sp); if (it.eol) frag.append(document.createElement('br'));
    });
    el.append(frag); return el;
  }
  const dropTL = i => { const e = tlEls.get(i); if (e && e.el) e.el.remove(); tlEls.delete(i); };
  A.placeHooks.push(() => {
    const pg = A.page; if (!pg) return;
    const sig = pg.strokes.reduce((n, st) => n + (st.cv ? 1 : 0), 0);   // an edit was made or undone: rebuild the selectable words
    if (tlPage !== pg.id || sig !== tlSig) { if (tlPage !== pg.id) findReset(); tlPage = pg.id; tlSig = sig; tl.innerHTML = ''; tlEls.clear(); }
    if (!pg.doc || !window.pdfjsLib) return;
    const cam = A.cam, W = A.vw(), H = A.vh();
    for (const sh of A.sheets()) {
      if (!sh.file) continue;
      const sx = sh.x * cam.s + cam.x, sy = sh.y * cam.s + cam.y, on = !(sx > W || sy > H || sx + sh.w * cam.s < 0 || sy + sh.h * cam.s < 0) && cam.s < 60;
      let e = tlEls.get(sh.i);
      if (on && !e) { e = { el: null }; tlEls.set(sh.i, e); buildTL(sh).then(el => { if (tlPage !== pg.id) return; e.el = el; tl.append(el); A.redraw(); }).catch(() => tlEls.delete(sh.i)); }
      if (e && e.el) { e.el.hidden = !on; if (on) e.el.style.transform = 'translate(' + sx + 'px,' + sy + 'px) scale(' + cam.s + ')'; }
    }
  });
  // In the Type tool (mouse) or the Select text tool, pressing on PDF words selects them instead of starting a box.
  A.pdfTextDown = e => {
    if (e.pointerType === 'touch' || e.button !== 0 || A.space) return false;
    if (A.tool === 'text') return true;
    return A.tool === 'type' && e.pointerType !== 'pen' && !!e.target.closest('#pdfText span');
  };
  const sheetOf = el => { const p = el && el.closest && el.closest('.pts'); return p ? A.sheets()[+p.dataset.i] : null; };
  const selInPdf = () => { const s = getSelection(); return s.rangeCount && !s.isCollapsed && tl.contains(s.anchorNode) ? s : null; };
  // Selected words as rectangles in page units, one per run of words on a line.
  function selRects() {
    const s = selInPdf(); if (!s) return []; const R = $('#viewport').getBoundingClientRect(), rs = [];
    for (const c of s.getRangeAt(0).getClientRects()) if (c.width > .5 && c.height > .5) { const [x0, y0] = A.toW(c.left - R.left, c.top - R.top), [x1, y1] = A.toW(c.right - R.left, c.bottom - R.top); rs.push([x0, y0, x1, y1]); }
    rs.sort((a, b) => a[1] - b[1] || a[0] - b[0]); const out = [];
    for (const r of rs) {
      const l = out.find(o => Math.abs((o[1] + o[3]) / 2 - (r[1] + r[3]) / 2) < (r[3] - r[1]) * .45 && r[0] <= o[2] + (r[3] - r[1]) * 1.2 && r[2] >= o[0] - (r[3] - r[1]) * 1.2);
      if (l) { l[0] = Math.min(l[0], r[0]); l[1] = Math.min(l[1], r[1]); l[2] = Math.max(l[2], r[2]); l[3] = Math.max(l[3], r[3]); } else out.push(r.slice());
    }
    return out;
  }
  const rectStroke = (r, c, op, blend) => Brush.bounds({ id: uid(), ly: A.curLy().id, c, b: { ...Brush.snap(A.pen()), tip: 'fill', op, blend, stamp: false }, pts: [r[0], r[1], 0, 1, r[2], r[1], 0, 1, r[2], r[3], 0, 1, r[0], r[3], 0, 1], seed: 0, bb: [0, 0, 0, 0], mw: 0 });
  function mark(kind) {
    const rs = selRects(); if (!rs.length || !A.curOk()) return; const S = A.tree.settings;
    const list = rs.map(r => {
      const h = r[3] - r[1];
      if (kind === 'hl') return rectStroke(r, S.pdfHl || '#ffe100', .5, 'multiply');
      const t = Math.max(.8, h * .07), y = kind === 'ul' ? r[3] - h * .1 : (r[1] + r[3]) / 2 + h * .05;
      return rectStroke([r[0], y - t / 2, r[2], y + t / 2], S.pdfLine || '#d13438', 1, 'normal');
    });
    A.txn(() => { A.page.strokes = A.page.strokes.concat(list); }); getSelection().removeAllRanges(); hideBar();
  }
  // Colours inside a box of the page: the background (most common colour around its edge) and the ink (least like it).
  async function colours(sh, x0, y0, x1, y1, h) {
    const m = h * .25, cv = await render(sh, 3, Math.max(0, x0 - m), Math.max(0, y0 - m), Math.min(sh.w, x1 + m), Math.min(sh.h, y1 + m)), g = cv.getContext('2d'), d = g.getImageData(0, 0, cv.width, cv.height).data, W = cv.width, H = cv.height;
    const count = new Map(); const add = (x, y) => { const i = (y * W + x) * 4, k = (d[i] >> 3) + ',' + (d[i + 1] >> 3) + ',' + (d[i + 2] >> 3), e = count.get(k) || [0, 0, 0, 0]; e[0]++; e[1] += d[i]; e[2] += d[i + 1]; e[3] += d[i + 2]; count.set(k, e); };
    for (let x = 0; x < W; x++) { add(x, 0); add(x, H - 1); } for (let y = 0; y < H; y++) { add(0, y); add(W - 1, y); }
    const e = [...count.values()].sort((a, b) => b[0] - a[0])[0], top = [e[1], e[2], e[3]].map(v => Math.round(v / e[0])), hex = c => '#' + c.map(v => Math.min(255, v).toString(16).padStart(2, '0')).join('');
    let best = 0, ink = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) { const dd = Math.abs(d[i] - top[0]) + Math.abs(d[i + 1] - top[1]) + Math.abs(d[i + 2] - top[2]); if (dd > best) { best = dd; ink = [d[i], d[i + 1], d[i + 2]]; } }
    return { bg: hex(top), fg: best > 60 ? hex(ink) : '#000000' };
  }
  // Edit a paragraph (or the paragraphs a selection touches): the old words are covered with the background colour and
  // the same words are placed on top, in the PDF's own font, size, colour, line spacing and width, ready to type into.
  async function editAt(sh, i, j, pt) {
    if (!A.curOk()) return; hideBar(); getSelection().removeAllRanges();
    const items = await textOf(sh), paras = [];
    for (const k of [i, j == null ? i : j]) { const p = items[k].line.para; if (!paras.includes(p)) paras.push(p); }
    let lines = paras.flatMap(p => p.lines); const L0 = items[i].line.para.lines; lines = [...new Set(lines)].sort((p, q) => p.b - q.b);
    const first = items[lines[0].items[0]], h = first.h, x0 = Math.min(...lines.map(l => l.x0)), x1 = Math.max(...lines.map(l => l.x1)), y0 = Math.min(...lines.map(l => l.y0)), y1 = Math.max(...lines.map(l => l.b + l.h * .3));
    const gap = lines.length > 1 ? (lines[lines.length - 1].b - lines[0].b) / (lines.length - 1) : h * 1.2;
    let text = ''; lines.forEach((l, n) => { if (n) text += /-$/.test(text) && /[a-z]$/i.test(text.slice(-2, -1)) ? '' : ' '; text += l.text.trim(); });
    const c = await colours(sh, x0, y0, x1, y1, h), p = h * .15;
    const cover = rectStroke([sh.x + x0 - p, sh.y + y0 - p, sh.x + x1 + p, sh.y + y1 + p], c.bg, 1, 'normal'); cover.cv = 1;
    const n = (first.real || '').toLowerCase(), own = first.css.startsWith("'");
    const style = 'font-size:' + h.toFixed(2) + 'px;line-height:' + gap.toFixed(2) + 'px;font-family:' + first.css + ';color:' + c.fg + (first.ls ? ';letter-spacing:' + first.ls.toFixed(3) + 'px' : '')
      + (!own && /bold|black|heavy|semibold/.test(n) ? ';font-weight:700' : '') + (!own && /italic|oblique/.test(n) ? ';font-style:italic' : '');
    const o = { id: uid(), ly: A.curLy().id, type: 'text', x: sh.x + x0, y: sh.y + y0, k: 1, w: Math.ceil(x1 - x0 + h * .4), html: '<div style="' + style + '"' + (first.dir === 'rtl' ? ' dir="rtl"' : '') + '>' + esc(text) + '</div>', cover: cover.id, orig: text };
    A.txn(() => { A.page.strokes = A.page.strokes.concat(cover); A.page.objs = A.page.objs.concat(o); });
    dropTL(sh.i); A.setTool('type'); A.redraw();
    const el = A.objEl(o.id), dv = el && el.querySelector('.body > div');
    if (dv) {   // line the first letter's baseline up with the original exactly
      const inner = dv.getBoundingClientRect().width / A.cam.s, want = x1 - x0 + h * .4;   // the box's inner width matches the paragraph's, so lines break where they did
      if (Math.abs(inner - want) > .5) { o.w += want - inner; A.redraw(); }
      const mk = document.createElement('i'); mk.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'; dv.prepend(mk);
      const R = $('#viewport').getBoundingClientRect(), b = mk.getBoundingClientRect(); mk.remove();
      const [wx, wy] = A.toW(b.left - R.left, b.bottom - R.top); o.x += sh.x + first.x - wx; o.y += sh.y + lines[0].b - wy; A.redraw();
      dv.closest('.body').focus(); let r = pt && document.caretRangeFromPoint(pt.x, pt.y);   // the cursor goes where you clicked
      if (!r || !dv.contains(r.startContainer)) { r = document.createRange(); r.selectNodeContents(dv); r.collapse(false); }
      const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    }
    A.toast('Edit the text in place. The original words are covered underneath.');
  }
  // Small bar of actions above selected PDF text.
  const bar = document.createElement('div'); bar.id = 'pbar'; bar.hidden = true; document.body.append(bar);
  bar.innerHTML = '<button data-k="copy">Copy</button><button data-k="hl"><i class="hlc"></i>Highlight</button><button data-k="ul">Underline</button><button data-k="st">Strikethrough</button><button data-k="edit">Edit text</button>';
  bar.addEventListener('mousedown', e => e.preventDefault());
  bar.onclick = async e => {
    const k = e.target.closest('button') && e.target.closest('button').dataset.k; if (!k) return; const s = selInPdf(); if (!s) return hideBar();
    if (k === 'copy') { const t = s.toString(); try { await navigator.clipboard.writeText(t); } catch (_) { document.execCommand('copy'); } A.toast('Copied'); hideBar(); }
    else if (k === 'edit') { const sp = n => (n.nodeType === 3 ? n.parentNode : n).closest('span[data-i]'), a = sp(s.anchorNode), b = sp(s.focusNode), sh = sheetOf(a); if (a && sh) { const rr = s.getRangeAt(0).getClientRects()[0]; editAt(sh, +a.dataset.i, b && sheetOf(b) === sh ? +b.dataset.i : null, rr && { x: rr.left + 1, y: rr.top + rr.height / 2 }); } }
    else mark(k);
  };
  const hideBar = () => { if (!bar.hidden && !bar.classList.contains('out-pop')) A.gone(bar, 'out-pop', () => bar.hidden = true); };
  function placeBar() {
    const s = selInPdf(); if (!s) return hideBar();
    const r = s.getRangeAt(0).getBoundingClientRect(); bar.hidden = false; bar.querySelector('.hlc').style.background = A.tree.settings.pdfHl || '#ffe100';
    bar.style.left = Math.max(8, Math.min(innerWidth - bar.offsetWidth - 8, r.left + r.width / 2 - bar.offsetWidth / 2)) + 'px'; bar.style.top = Math.max(8, r.top - bar.offsetHeight - 10) + 'px';
  }
  document.addEventListener('pointerup', () => setTimeout(placeBar, 0));
  A.placeHooks.push(() => { if (!bar.hidden) placeBar(); });
  // The selection is painted by InkNote as one even band per line (the browser's own highlight follows each word's font,
  // which leaves uneven slivers where a PDF mixes fonts).
  let selBand = [];
  document.addEventListener('selectionchange', () => { if (!bar.hidden && !selInPdf()) hideBar(); const had = selBand.length; selBand = selInPdf() ? selRects() : []; if (had || selBand.length) A.invalidateLive(); });
  A.liveHooks.push(c => { if (!selBand.length) return; const cam = A.cam; c.fillStyle = 'rgba(0,120,215,.3)'; for (const r of selBand) c.fillRect(r[0] * cam.s + cam.x, r[1] * cam.s + cam.y, (r[2] - r[0]) * cam.s, (r[3] - r[1]) * cam.s); });
  A.placeHooks.push(() => { if (selBand.length) selBand = selInPdf() ? selRects() : []; });
  tl.addEventListener('dblclick', e => { const sp = e.target.closest('span[data-i]'), sh = sheetOf(sp); if (sp && sh && (A.tool === 'type' || A.tool === 'text')) { e.preventDefault(); editAt(sh, +sp.dataset.i, null, { x: e.clientX, y: e.clientY }); } });

  // ---------- find on the page (PDF words and typed text) ----------
  const fb = document.createElement('div'); fb.id = 'findBar'; fb.hidden = true;
  fb.innerHTML = '<input type="search" placeholder="Find on this page" spellcheck="false"><span class="fc"></span><button data-k="prev" title="Previous (Shift+Enter)">↑</button><button data-k="next" title="Next (Enter)">↓</button><button data-k="x" title="Close (Esc)">×</button>';
  document.body.append(fb);
  const fin = fb.querySelector('input'), fcount = fb.querySelector('.fc'); let hits = [], cur = -1, fq = '', ftimer = 0;
  // where character k of a PDF word starts, measured in a similar font and scaled to the word's real width
  const cx = (it, k) => (mw(it.s.slice(0, k), it.h, it.css) * it.w / (mw(it.s, it.h, it.css) || 1));
  function findReset() { hits = []; cur = -1; fq = ''; fcount.textContent = ''; A.invalidateLive && A.invalidateLive(); }
  async function find(q) {
    q = q.trim().toLowerCase().replace(/\s+/g, ' '); fq = q; hits = []; cur = -1; if (!q || !A.page) { fcount.textContent = ''; return A.invalidateLive(); }
    const pg = A.page, out = [];
    if (pg.doc && window.pdfjsLib) for (const sh of A.sheets()) {
      if (!sh.file) continue; let items; try { items = await textOf(sh); } catch (_) { continue; } if (fq !== q || A.page !== pg) return;
      let text = ''; const map = [];
      items.forEach((it, i) => { if (covered(sh, it)) { map.push(null); text += ' '; return; } for (let c = 0; c < it.s.length; c++) map.push([i, c]); text += it.s; if (it.eol || (i < items.length - 1 && !/\s$/.test(it.s) && Math.abs(items[i + 1].y - it.y) > it.h * .5)) { map.push(null); text += ' '; } });
      const low = text.toLowerCase().replace(/\s/g, ' ');
      for (let at = low.indexOf(q); at >= 0; at = low.indexOf(q, at + 1)) {
        const segs = new Map();
        for (let c = at; c < at + q.length; c++) { const m = map[c]; if (!m) continue; const s = segs.get(m[0]) || [m[1], m[1]]; s[0] = Math.min(s[0], m[1]); s[1] = Math.max(s[1], m[1]); segs.set(m[0], s); }
        const rects = [...segs].map(([i, [a, b]]) => { const it = items[i]; return [sh.x + it.x + cx(it, a), sh.y + it.y, sh.x + it.x + cx(it, b + 1), sh.y + it.y + it.h]; });
        if (rects.length) out.push({ rects, y: rects[0][1], x: rects[0][0] });
      }
    }
    for (const o of pg.objs) {
      const el = A.objEl(o.id); if (!el || !A.lyOk(o)) continue; const t = (el.innerText || '').toLowerCase().replace(/\s+/g, ' '); let n = 0;
      for (let at = t.indexOf(q); at >= 0; at = t.indexOf(q, at + 1)) n++;
      for (let k = 0; k < n; k++) out.push({ rects: [[o.x, o.y, o.x + el.offsetWidth * o.k, o.y + el.offsetHeight * o.k]], y: o.y, x: o.x, obj: true });
    }
    out.sort((a, b) => a.y - b.y || a.x - b.x); hits = out; cur = hits.length ? 0 : -1; show();
  }
  function show() {
    fcount.textContent = fq ? (hits.length ? (cur + 1) + ' of ' + hits.length : 'No matches') : '';
    if (cur >= 0) { const r = hits[cur].rects[0]; A.centerOn((r[0] + r[2]) / 2, (r[1] + r[3]) / 2, r[3] - r[1]); }
    A.invalidateLive();
  }
  const step = d => { if (!hits.length) return; cur = (cur + d + hits.length) % hits.length; show(); };
  fin.oninput = () => { clearTimeout(ftimer); ftimer = setTimeout(() => find(fin.value), 160); };
  fin.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { if (fin.value.trim().toLowerCase().replace(/\s+/g, ' ') !== fq) find(fin.value); else step(e.shiftKey ? -1 : 1); } if (e.key === 'Escape') closeFind(); };
  fb.onclick = e => { const k = e.target.dataset.k; if (k === 'prev') step(-1); if (k === 'next') step(1); if (k === 'x') closeFind(); };
  function closeFind() { A.gone(fb, 'out-pop', () => fb.hidden = true); findReset(); }
  A.openFind = () => {
    fb.hidden = false; const v = $('#viewport').getBoundingClientRect(); fb.style.left = v.left + v.width / 2 - fb.offsetWidth / 2 + 'px'; fb.style.top = v.top + 10 + 'px';
    const s = getSelection(), t = s && !s.isCollapsed ? s.toString().trim() : ''; if (t && t.length < 80) fin.value = t;
    fin.focus(); fin.select(); if (fin.value) find(fin.value);
  };
  A.liveHooks.push(c => {
    if (!hits.length) return; const cam = A.cam;
    hits.forEach((h, i) => { c.fillStyle = i === cur ? 'rgba(255,140,0,.45)' : 'rgba(255,214,0,.32)'; for (const r of h.rects) c.fillRect(r[0] * cam.s + cam.x - 1, r[1] * cam.s + cam.y - 1, (r[2] - r[0]) * cam.s + 2, (r[3] - r[1]) * cam.s + 2); });
    const h = hits[cur]; if (h) { c.strokeStyle = '#ff8c00'; c.lineWidth = 1.5; for (const r of h.rects) c.strokeRect(r[0] * cam.s + cam.x - 2, r[1] * cam.s + cam.y - 2, (r[2] - r[0]) * cam.s + 4, (r[3] - r[1]) * cam.s + 4); }
  });

  // ---------- pages of a document: go to a page, thumbnails, bookmarks and the PDF's own contents ----------
  const BMSVG = '<svg viewBox="0 0 20 20"><path d="M5.5 2.5h9v15L10 13.5l-4.5 4z"/></svg>';   // the usual bookmark ribbon
  const nav = document.createElement('div'); nav.id = 'sheetNav'; nav.hidden = true; $('#viewport').append(nav);
  nav.innerHTML = '<button data-k="prev" title="Previous page (Page Up)">‹</button><button data-k="num" class="num" title="Pages, bookmarks and contents (Ctrl+G)"></button><button data-k="next" title="Next page (Page Down)">›</button><button data-k="mark" class="mk" title="Bookmark this page (Ctrl+Shift+B)">' + BMSVG + '</button>';
  nav.addEventListener('pointerdown', e => e.stopPropagation());
  // Bookmarks: a tree like a PDF's own outline (title, page, place on the page, children). PDFs bring theirs in when opened,
  // and exports write the tree back as the PDF's bookmarks.
  const bm = () => { const d = A.page && A.page.doc; if (!d) return []; if (!d.bm) { d.bm = (d.marks || []).map(m => ({ id: uid(), t: m.name, i: m.i, kids: [] })); delete d.marks; } return d.bm; };
  const walkBm = (fn, list = bm(), parent = null) => { for (const b of list.slice()) { fn(b, parent, list); walkBm(fn, b.kids || [], b); } };
  const bmOn = i => { let on = false; walkBm(b => { if (b.i === i) on = true; }); return on; };
  A.curSheet = () => { const sh = A.sheets(); if (!sh.length) return -1; const cy = (A.vh() * .4 - A.cam.y) / A.cam.s; let best = 0; sh.forEach((s, i) => { if (cy >= s.y - 14) best = i; }); return best; };
  A.goSheet = (i, y) => { const sh = A.sheets()[i]; if (!sh) return; A.stopGlide && A.stopGlide(); A.centerOn(sh.x + sh.w / 2, sh.y + Math.max(0, (y || 0) - 24 / A.cam.s) + (A.vh() * .4 - 16) / A.cam.s); };
  A.stepSheet = d => { const n = A.sheets().length; if (n) A.goSheet(Math.max(0, Math.min(n - 1, A.curSheet() + d))); };
  // where the view is now: the page, the place on it, and the first line of PDF text from there (a good default name)
  async function here() {
    const i = A.curSheet(), sh = A.sheets()[i], y = Math.max(0, Math.min(sh.h, -A.cam.y / A.cam.s - sh.y + 30 / A.cam.s));
    let t = 'Page ' + (i + 1);
    if (sh.file && window.pdfjsLib) try { const items = await textOf(sh), l = [...new Set(items.map(it => it.line))].find(l => l.b >= y && l.text.trim()); if (l) t = l.text.trim().slice(0, 70); } catch (_) { }
    return { id: uid(), t, i, y: Math.round(y), kids: [] };
  }
  async function addBm(where) {   // where: 'after' the selected one (or at the end), or 'inside' it
    const b = await here(), sel = selBm && findBm(selBm);
    if (where === 'inside' && sel) { sel.b.kids = sel.b.kids || []; sel.b.kids.push(b); sel.b.open = true; } else if (sel) sel.list.splice(sel.list.indexOf(sel.b) + 1, 0, b); else bm().push(b);
    selBm = b.id; A.dirty(); A.invalidateLive(); syncNav(); renderPane(); setTimeout(() => renameBm(b.id), 30); return b;
  }
  A.toggleMark = async () => {
    if (!A.page || !A.page.doc) return; const i = A.curSheet(); let found = null; walkBm((b, p, list) => { if (b.star && b.i === i) found = { b, list }; });
    if (found) { found.list.splice(found.list.indexOf(found.b), 1); A.toast('Bookmark removed'); } else { const b = await here(); b.star = 1; bm().push(b); A.toast('Bookmarked: ' + b.t); }
    A.dirty(); A.invalidateLive(); syncNav(); renderPane();
  };
  const findBm = id => { let r = null; walkBm((b, p, list) => { if (b.id === id) r = { b, parent: p, list }; }); return r; };
  // the PDF's own outline, converted to bookmarks
  async function outlineBm() {
    const sh0 = A.sheets().find(s => s.file); if (!sh0) return [];
    const doc = await getDoc(sh0.file), o = await doc.getOutline(); if (!o) return [];
    const at = async dest => {
      try {
        const d = typeof dest === 'string' ? await doc.getDestination(dest) : dest; if (!d) return null;
        const n = typeof d[0] === 'object' ? await doc.getPageIndex(d[0]) : d[0], i = A.sheets().findIndex(s => s.file === sh0.file && s.n === n + 1); if (i < 0) return null;
        const kind = d[1] && d[1].name, top = kind === 'XYZ' ? d[3] : kind === 'FitH' || kind === 'FitBH' ? d[2] : null; let y = 0;
        if (typeof top === 'number') { const v = (await doc.getPage(n + 1)).getViewport({ scale: PT }); y = Math.max(0, Math.round(v.convertToViewportPoint(0, top)[1])); }
        return { i, y };
      } catch (_) { return null; }
    };
    const walk = async list => { const out = []; for (const it of list) { const a = await at(it.dest); out.push({ id: uid(), t: (it.title || '').trim() || 'Untitled', i: a ? a.i : 0, y: a ? a.y : 0, open: (it.count || 0) > 0, kids: it.items && it.items.length ? await walk(it.items) : [] }); } return out; };
    return walk(o);
  }
  async function importBm(ask) {
    const list = await outlineBm().catch(() => []);
    if (!list.length) { if (ask) A.toast('This PDF has no bookmarks of its own'); return; }
    if (ask && bm().length && !confirm('Add the PDF\'s ' + list.length + ' top-level bookmarks to yours?')) return;
    A.page.doc.bm = bm().concat(list); A.dirty(); A.invalidateLive(); renderPane(); if (ask) A.toast('Bookmarks brought in from the PDF');
  }
  let bmPage = null;
  A.placeHooks.push(() => {   // the first time a PDF page is opened, its own bookmarks come in
    const d = A.page && A.page.doc; if (!d || bmPage === A.page.id) return; bmPage = A.page.id;
    if (!d.bmInit && d.sheets.some(s => s.file)) { d.bmInit = 1; A.need('pdf', true).then(() => { if (!bm().length) importBm(false); }).catch(() => { }); }
  });
  function syncNav() {
    const sh = A.page && A.page.doc ? A.sheets() : []; nav.hidden = sh.length < 1; if (nav.hidden) return;
    const i = A.curSheet(); nav.querySelector('.num').textContent = (i + 1) + ' / ' + sh.length;
    const on = bmOn(i), mk = nav.querySelector('.mk'); mk.classList.toggle('on', on); mk.title = on ? 'This page has a bookmark. Click to remove the one made here (Ctrl+Shift+B)' : 'Bookmark this page (Ctrl+Shift+B)';
    if (vis('thumbs')) { const c = thumbsEl.querySelector('.dpth.on'); if (!c || +c.dataset.i !== i) { thumbsEl.querySelectorAll('.dpth').forEach(t => t.classList.toggle('on', +t.dataset.i === i)); const g = thumbsEl.querySelector('.dpgo input[type=number]'); if (g && document.activeElement !== g) g.value = i + 1; } }
  }
  A.placeHooks.push(syncNav);
  nav.onclick = e => { const k = e.target.closest('[data-k]') && e.target.closest('[data-k]').dataset.k; if (k === 'prev') A.stepSheet(-1); if (k === 'next') A.stepSheet(1); if (k === 'mark') A.toggleMark(); if (k === 'num') A.Panes.toggle('thumbs'); };
  A.liveHooks.push(c => {   // a small ribbon on bookmarked pages
    if (!A.page || !A.page.doc) return; const cam = A.cam, sh = A.sheets(), seen = new Set();
    walkBm(b => { if (seen.has(b.i)) return; seen.add(b.i); const s = sh[b.i]; if (!s) return; const x = (s.x + s.w) * cam.s + cam.x - 34, y = s.y * cam.s + cam.y; if (x < -30 || y > A.vh() || y < -40) return;
      c.fillStyle = '#d13438'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 18, y); c.lineTo(x + 18, y + 26); c.lineTo(x + 9, y + 19); c.lineTo(x, y + 26); c.closePath(); c.fill(); });
  });

  // ---------- two panes (placed by panes.js): page thumbnails, and the bookmark tree ----------
  const thumbsEl = A.thumbsEl = document.createElement('div'); thumbsEl.className = 'dpbody thumbsp';
  let reo = false;
  const marksEl = A.marksEl = document.createElement('div'); marksEl.className = 'dpbody marksp';
  const thumbs = new Map(); let selBm = null, dragBm = null, bmSeen = null;
  const vis = id => A.Panes && A.Panes.visible(id);
  function renderPane() { renderThumbs(); renderMarks(); }
  function renderThumbs() {
    if (!vis('thumbs')) return; const body = thumbsEl, top = body.scrollTop; body.innerHTML = '';
    if (!reo && A.reorder) { reo = true; A.reorder(thumbsEl, '.dpth', 'grid', (it, list) => A.moveSheet(+it.dataset.i, list.indexOf(it))); }   // drag thumbnails to reorder pages
    if (!A.page || !A.page.doc) { body.innerHTML = '<p class="dpempty">Open a PDF (File > Open PDF) to see its pages here.</p>'; return; }
    const sh = A.sheets(), cur = A.curSheet(), d = A.page.doc;
    const go = document.createElement('div'); go.className = 'dpgo'; go.innerHTML = 'Page <input type="number" min="1"> of ' + sh.length + '<select class="view" title="How the pages are laid out"><option value="pages">Separate pages</option><option value="continuous">Continuous</option><option value="two">Two pages side by side</option></select>'; body.append(go);
    const gi = go.querySelector('input[type=number]'); gi.value = cur + 1; gi.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') A.goSheet(Math.max(1, Math.min(sh.length, +gi.value || 1)) - 1); };
    const vw = go.querySelector('.view'); vw.value = A.sheetView(); vw.onchange = () => A.setView(vw.value);
    const grid = document.createElement('div'); grid.className = 'dpgrid'; body.append(grid);
    const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); fillThumb(e.target); } }, { root: body });
    sh.forEach((s, i) => {
      const b = document.createElement('button'); b.className = 'dpth' + (i === cur ? ' on' : '') + (bmOn(i) ? ' marked' : ''); b.dataset.i = i; b.style.animationDelay = Math.min(i, 12) * 18 + 'ms';
      const box = document.createElement('div'); box.className = 'tb'; box.style.aspectRatio = s.w + '/' + s.h; const n = document.createElement('span'); n.textContent = i + 1; b.append(box, n);
      b.onclick = () => A.goSheet(i); b.oncontextmenu = e => { e.preventDefault(); A.menu(e.clientX, e.clientY, [{ head: 'Page ' + (i + 1) }, ['Go to this page', () => A.goSheet(i)], ['Bookmark this page', () => { A.goSheet(i); setTimeout(() => addBm('after'), 320); }], null, ['Move up', () => A.moveSheet(i, i - 1)], ['Move down', () => A.moveSheet(i, i + 1)], ['Add a blank page after', () => A.insertSheet(i + 1)], null, ['Remove this page', () => A.removeSheet(i)]]); };
      grid.append(b); io.observe(b);
    });
    if (!top) { const on = grid.querySelector('.on'); on && on.scrollIntoView({ block: 'center' }); } else body.scrollTop = top;
  }
  function renderMarks() {
    if (!vis('marks')) return; const body = marksEl, top = body.scrollTop; body.innerHTML = '';
    if (!A.page || !A.page.doc) { body.innerHTML = '<p class="dpempty">Open a PDF (File > Open PDF) to see and add its bookmarks here.</p>'; return; }
    const bar = document.createElement('div'); bar.className = 'bmbar';
    const btn = (t, tip, fn) => { const b = document.createElement('button'); b.className = 'tbtn'; b.textContent = t; b.title = tip; b.onclick = fn; bar.append(b); };
    btn('+ Bookmark', 'Bookmark the place you are looking at (after the selected bookmark)', () => addBm('after'));
    btn('+ Inside', 'Add a bookmark inside the selected one', () => addBm('inside'));
    btn('From PDF', 'Bring in the bookmarks stored in the PDF file', () => importBm(true));
    body.append(bar);
    const tree = document.createElement('div'); tree.className = 'bmtree'; body.append(tree); const seen = new Set();
    if (!bm().length) tree.innerHTML = '<p class="dpempty">No bookmarks yet. Go to a place in the document and press <b>+ Bookmark</b> (or the bookmark button on the page bar). Drag bookmarks onto each other to nest them. They are saved into the PDF when you export it.</p>';
    const clear = () => tree.querySelectorAll('.dz-before,.dz-after,.dz-in').forEach(x => x.classList.remove('dz-before', 'dz-after', 'dz-in'));
    const rec = (list, depth, anc = []) => {
      list.forEach((b, i) => {
        const last = i === list.length - 1;
        const r = document.createElement('div'); r.className = 'it bmrow' + (b.id === selBm ? ' on' : '') + (bmSeen && !bmSeen.has(b.id) ? ' fresh' : ''); seen.add(b.id); r.dataset.id = b.id; r.style.paddingLeft = 4 + depth * 16 + 'px'; r.draggable = true;
        const has = b.kids && b.kids.length, car = document.createElement('button'); car.className = 'tw' + (has ? (b.open ? ' open' : '') : ' none'); car.textContent = '›';
        car.onclick = e => { e.stopPropagation(); b.open = !b.open; A.dirty(); renderMarks(); };
        const ic = document.createElement('i'); ic.className = 'bmic'; ic.innerHTML = BMSVG;
        const t = document.createElement('span'); t.className = 'lb'; t.textContent = b.t; const n = document.createElement('small'); n.textContent = b.i + 1;
        r.append(car, ic, t, n); A.thread(r, anc, depth, last, has && b.open ? b.id : null, id => { const f = findBm(id); if (f) { f.b.open = !f.b.open; A.dirty(); renderMarks(); } });
        r.onclick = () => { selBm = b.id; tree.querySelectorAll('.bmrow.on').forEach(x => x.classList.remove('on')); r.classList.add('on'); A.goSheet(b.i, b.y); };
        r.ondblclick = () => renameBm(b.id);
        r.oncontextmenu = e => { e.preventDefault(); selBm = b.id; A.menu(e.clientX, e.clientY, [{ head: b.t.slice(0, 40) }, ['Go to', () => A.goSheet(b.i, b.y)], ['Rename', () => renameBm(b.id)], ['Point it at the place on screen', async () => { const h = await here(); b.i = h.i; b.y = h.y; A.dirty(); renderMarks(); }], null, ['Add a bookmark after', () => addBm('after')], ['Add a bookmark inside', () => addBm('inside')], null, ['Delete', () => delBm(b.id)]]); };
        r.ondragstart = e => { dragBm = b.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', b.id); };
        r.ondragover = e => { if (!dragBm || dragBm === b.id) return; e.preventDefault(); const q = r.getBoundingClientRect(), f = (e.clientY - q.top) / q.height; clear(); r.classList.add(f < .28 ? 'dz-before' : f > .72 ? 'dz-after' : 'dz-in'); };
        r.ondrop = e => { e.preventDefault(); const mode = r.classList.contains('dz-before') ? 'before' : r.classList.contains('dz-after') ? 'after' : 'inside'; clear(); if (dragBm) moveBm(dragBm, b.id, mode); dragBm = null; };
        r.ondragend = () => { dragBm = null; clear(); };
        tree.append(r); if (has && b.open) rec(b.kids, depth + 1, A.threadNext(anc, depth, last, b.id));
      });
    };
    rec(bm(), 0); body.scrollTop = top; bmSeen = seen;
  }
  function moveBm(id, target, mode) {
    const a = findBm(id); if (!a) return; let inside = false; walkBm(x => { if (x.id === target) inside = true; }, a.b.kids || []); if (inside) return;   // not into itself
    a.list.splice(a.list.indexOf(a.b), 1); const t = findBm(target); if (!t) return;
    if (mode === 'inside') { t.b.kids = t.b.kids || []; t.b.kids.push(a.b); t.b.open = true; } else t.list.splice(t.list.indexOf(t.b) + (mode === 'after' ? 1 : 0), 0, a.b);
    A.dirty(); renderMarks();
  }
  function delBm(id) { const f = findBm(id); if (!f) return; const n = (f.b.kids || []).length; if (n && !confirm('Delete "' + f.b.t + '" and the ' + n + ' bookmarks inside it?')) return; f.list.splice(f.list.indexOf(f.b), 1); A.dirty(); A.invalidateLive(); syncNav(); renderPane(); }
  function renameBm(id) {
    if (!vis('marks')) return; const f = findBm(id), lb = marksEl.querySelector('.bmrow[data-id="' + id + '"] .lb'); if (!f || !lb) return;
    const inp = document.createElement('input'); inp.className = 'ren'; inp.value = f.b.t; lb.replaceWith(inp); inp.focus(); inp.select(); let fin = false;
    const done = ok => { if (fin) return; fin = true; const v = inp.value.trim(); if (ok && v) { f.b.t = v; A.dirty(); } renderMarks(); };
    inp.onblur = () => done(true); inp.onclick = e => e.stopPropagation(); inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); };
  }
  marksEl.tabIndex = -1;
  marksEl.addEventListener('keydown', e => { if (e.key === 'Delete' && selBm && !e.target.closest('input')) { e.preventDefault(); delBm(selBm); } if (e.key === 'F2' && selBm) renameBm(selBm); });
  async function fillThumb(b) {
    const i = +b.dataset.i, s = A.sheets()[i]; if (!s || !s.file) return; const k = s.file + ':' + s.n;
    try { if (!thumbs.has(k)) thumbs.set(k, A.Pdf.preview(s)); const cv = await thumbs.get(k); const box = b.querySelector('.tb'); if (box && !box.firstChild) { const im = document.createElement('img'); im.draggable = false; im.src = cv.toDataURL('image/jpeg', .8); box.append(im); } } catch (_) { }
  }
  A.docPanel = (on, t) => A.Panes.toggle(t === 'marks' ? 'marks' : 'thumbs', on);
  let paneFor = null;
  A.placeHooks.push(() => {   // PDF panes are only offered on PDF and document pages
    if (!A.page || paneFor === A.page.id) return; paneFor = A.page.id; const doc = !!A.page.doc;
    if (A.Panes) { A.Panes.avail('thumbs', doc); A.Panes.avail('marks', doc); } renderPane();
  });
  (A.paneHooks = A.paneHooks || []).push(renderPane);
  // ---------- rearranging the pages of a document: move, add a blank page, remove ----------
  // Ink, text and shapes on a page travel with it; bookmarks follow their page. All of it can be undone.
  // the sheet a thing belongs to: the one under its middle, or the nearest one
  function sheetAt(list, x0, y0, x1, y1) { const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; let best = 0, bd = Infinity; list.forEach((s, k) => { const dx = Math.max(s.x - cx, 0, cx - s.x - s.w), dy = Math.max(s.y - cy, 0, cy - s.y - s.h), d = dx * dx + dy * dy; if (d < bd) { bd = d; best = k; } }); return best; }
  // which sheet each drawn, typed or placed thing sits on (index into list)
  function tagItems(list) { const pg = A.page; for (const st of pg.strokes) st.__k = sheetAt(list, st.bb[0], st.bb[1], st.bb[2], st.bb[3]); for (const o of pg.objs) { const el = A.objEl(o.id); o.__k = sheetAt(list, o.x, o.y, o.x + (el ? el.offsetWidth * o.k : 20), o.y + (el ? el.offsetHeight * o.k : 20)); } for (const sh of pg.shapes) sh.__k = sheetAt(list, sh.x, sh.y, sh.x + sh.w, sh.y + sh.h); }
  // move everything by how its sheet moved (move(k) gives [dx, dy] or null)
  function shiftItems(move) {
    const pg = A.page;
    for (const st of pg.strokes) { const m = move(st.__k); if (m && (m[0] || m[1])) { for (let i = 0; i < st.pts.length; i += 4) { st.pts[i] += m[0]; st.pts[i + 1] += m[1]; } Brush.bounds(st); } delete st.__k; }
    for (const o of pg.objs) { const m = move(o.__k); if (m) { o.x += m[0]; o.y += m[1]; } delete o.__k; }
    for (const sh of pg.shapes) { const m = move(sh.__k); if (m) { sh.x += m[0]; sh.y += m[1]; } delete sh.__k; }
  }
  function rearrange(order, removed) {   // order: old sheet indexes in their new sequence (a removed sheet is left out)
    const d = A.page.doc, pg = A.page, before = A.sheets(), newAt = {}; order.forEach((o, n) => { if (o >= 0) newAt[o] = n; });
    d.sheets = order.map(o => o >= 0 ? d.sheets[o] : { w: (d.sheets[0] || { w: 794 }).w, h: (d.sheets[0] || { h: 1123 }).h });
    const after = A.sheets();
    const keep = it => { const k = it.__k; return newAt[k] != null; };
    tagItems(before);
    if (removed != null) { pg.strokes = pg.strokes.filter(keep); pg.objs = pg.objs.filter(keep); const gone = new Set(pg.shapes.filter(x => !keep(x)).map(x => x.id)); pg.shapes = pg.shapes.filter(keep); pg.conns = pg.conns.filter(c => !gone.has(c.a && c.a.id) && !gone.has(c.b && c.b.id)); }
    shiftItems(k => newAt[k] == null ? null : [after[newAt[k]].x - before[k].x, after[newAt[k]].y - before[k].y]);
    const fix = list => { const out = []; for (const b of list) { const kids = fix(b.kids || []); if (newAt[b.i] == null) { out.push(...kids); continue; } b.i = newAt[b.i]; b.kids = kids; out.push(b); } return out; };   // a removed page's bookmark goes; the ones inside it stay
    if (d.bm) d.bm = fix(d.bm);
  }
  A.moveSheet = (from, to) => { const n = A.page.doc.sheets.length; if (from === to || to < 0 || to >= n) return; const o = [...Array(n).keys()]; o.splice(to, 0, o.splice(from, 1)[0]); A.docTxn(() => rearrange(o)); A.toast('Page ' + (from + 1) + ' moved to ' + (to + 1)); };
  A.insertSheet = at => { const n = A.page.doc.sheets.length, o = [...Array(n).keys()]; o.splice(at, 0, -1); A.docTxn(() => rearrange(o)); A.goSheet(at); };
  A.removeSheet = i => {
    const n = A.page.doc.sheets.length; if (n < 2) return A.toast('A document keeps at least one page');
    if (!confirm('Remove page ' + (i + 1) + ' and everything drawn or typed on it? (Ctrl+Z brings it back)')) return;
    const o = [...Array(n).keys()].filter(k => k !== i); A.docTxn(() => rearrange(o, i));
  };
  A.onDocChange = () => { tlPage = null; renderPane(); };
  // the sheets changed size or number (a Word document was typed in): everything on a sheet stays on its sheet
  A.docResize = list => { const d = A.page.doc, before = A.sheets(); tagItems(before); d.sheets = list; const after = A.sheets(); shiftItems(k => { const b = before[k], a = after[Math.min(k, after.length - 1)]; return b && a ? [a.x - b.x, a.y - b.y] : null; }); tlPage = null; A.dirty(); A.redraw(); renderThumbs(); syncNav(); };
  // Continuous pages (no gaps) or separate sheets. Everything drawn or placed on a sheet moves with it.
  A.setView = v => {
    const d = A.page && A.page.doc; if (!d || A.sheetView() === v) return;
    const k = A.curSheet(), before = A.sheets(); tagItems(before); d.view = v; delete d.cont; const after = A.sheets();
    shiftItems(i => [after[i].x - before[i].x, after[i].y - before[i].y]);
    if (before[k]) { A.cam.y += (before[k].y - after[k].y) * A.cam.s; A.cam.x += (before[k].x - after[k].x) * A.cam.s; }
    tlPage = null; A.dirty(); A.redraw(); renderThumbs(); if (v === 'two') setTimeout(() => {   // zoom out so both pages of the pair fit across the screen
      const sh = A.sheets(), a = sh[k - k % 2], b = sh[k - k % 2 + 1] || a, w = b.x + b.w - a.x, vw = A.vw ? A.vw() : innerWidth;
      const s = Math.min(A.cam.s, (vw - 80) / w); A.cam.s = s; A.centerOn(a.x + w / 2, sh[k].y + (A.vh() * .4 - 16) / s);
    }, 0);
    A.toast(v === 'continuous' ? 'Continuous pages' : v === 'two' ? 'Two pages side by side' : 'Separate pages');
  };
  A.setContinuous = on => A.setView(on ? 'continuous' : 'pages');
  // right-click on a document: bookmark the page there, and change how the pages are laid out
  A.docMenuItems = (wx, wy) => {
    const sh = A.sheets(), k = sheetAt(sh, wx, wy, wx, wy), v = A.sheetView(), mark = n => (v === n ? '✓ ' : '');
    return [{ head: 'Page ' + (k + 1) }, ['Bookmark this place', async () => { const b = { id: uid(), t: 'Page ' + (k + 1), i: k, y: Math.max(0, Math.round(wy - sh[k].y)), kids: [] };
      if (sh[k].file && window.pdfjsLib) try { const l = [...new Set((await textOf(sh[k])).map(it => it.line))].find(l => l.b >= b.y && l.text.trim()); if (l) b.t = l.text.trim().slice(0, 70); } catch (_) { }
      bm().push(b); A.dirty(); A.invalidateLive(); syncNav(); renderPane(); A.toast('Bookmarked: ' + b.t); }],
      ['Go to page…', () => A.Panes.toggle('thumbs', true)], null, { head: 'View' }, [mark('pages') + 'Separate pages', () => A.setView('pages')], [mark('continuous') + 'Continuous', () => A.setView('continuous')], [mark('two') + 'Two pages side by side', () => A.setView('two')], null, ['Page look…', () => A.lookCard()]];
  };
  // ---------- the Page look card: pick a look for when InkNote is light and for when it is dark, and adjust it ----------
  A.lookCard = btn => {
    document.querySelectorAll('.lookpop').forEach(x => x.remove());
    const c = document.createElement('div'); c.className = 'dpop lookpop'; let which = A.themeDark ? 'dark' : 'light';
    const draw = () => {
      const S = LS(), cur = S[which] || 'original', L = cur === 'original' ? null : Object.assign({}, LOOKS[cur], S.over[cur]);
      c.innerHTML = '<h4>Page look for PDFs</h4><div class="seg"><button data-w="light">When InkNote is light</button><button data-w="dark">When InkNote is dark</button></div><div class="looks"></div>'
        + (L ? '<div class="ladj"><label>Background <input type="color" data-k="bg"></label><label>Text <input type="color" data-k="fg"></label>'
          + '<label>Colour <input type="range" min="0" max="100" data-k="keep"><output></output></label>'
          + '<label>Pictures <select data-k="img"><option value="keep">As they are</option><option value="dim">Dimmed</option><option value="tint">Tinted to the page</option><option value="grey">Grey</option></select></label>'
          + '<label>Picture brightness <input type="range" min="40" max="100" data-k="imgB"><output></output></label>'
          + '<div class="row"><span class="hint">Your drawings and notes keep their colours; pictures are never inverted.</span><button class="tbtn" data-k="reset">Reset</button></div></div>' : '<p class="hint">The PDF exactly as it is.</p>');
      c.querySelectorAll('.seg button').forEach(b => { b.classList.toggle('on', b.dataset.w === which); b.onclick = () => { which = b.dataset.w; draw(); }; });
      const box = c.querySelector('.looks');
      for (const id in LOOKS) {
        const o = Object.assign({}, LOOKS[id], S.over[id]), t = document.createElement('button'); t.className = 'look' + (id === cur ? ' on' : ''); t.title = o.name;
        t.innerHTML = '<i><b>Aa</b><s></s><u></u></i><span></span>'; t.lastChild.textContent = o.name;
        const i = t.firstChild; i.style.background = o.bg || '#fff'; i.style.color = o.fg || '#111'; i.querySelector('s').style.background = id === 'original' ? '#c4314b' : mapWith(o, '#c4314b'); i.querySelector('u').style.background = 'linear-gradient(135deg,#3a7bd5,#f5b041)';
        t.onclick = () => { setLook({ which, id }); draw(); }; box.append(t);
      }
      if (L) c.querySelectorAll('.ladj [data-k]').forEach(inp => {
        const k = inp.dataset.k; if (k === 'reset') { inp.onclick = () => { setLook({ reset: cur }); draw(); }; return; }
        inp.value = L[k]; const out = inp.nextElementSibling; if (out && out.tagName === 'OUTPUT') out.textContent = inp.value + '%';
        const ch = () => { if (out && out.tagName === 'OUTPUT') out.textContent = inp.value + '%'; setLook({ over: cur, vals: { [k]: inp.type === 'range' ? +inp.value : inp.value } }); };
        inp.oninput = ch; inp.onchange = () => { ch(); draw(); };
      });
    };
    const mapWith = (o, col) => { const v = rgb(col), B = rgb(o.bg), F = rgb(o.fg), k = (o.keep == null ? 85 : o.keep) / 100, y = lum(v);   // a coloured word in that look
      return '#' + [0, 1, 2].map(i => Math.round(Math.max(0, Math.min(1, F[i] + k * v[i] - (F[i] - B[i] + k) * y)) * 255).toString(16).padStart(2, '0')).join(''); };
    draw(); document.body.append(c);
    const r = btn ? btn.getBoundingClientRect() : { left: innerWidth / 2 - 170, bottom: 120 };
    c.style.left = Math.max(8, Math.min(innerWidth - c.offsetWidth - 8, r.left)) + 'px'; c.style.top = Math.max(8, Math.min(r.bottom + 8, innerHeight - c.offsetHeight - 8)) + 'px';
    setTimeout(() => addEventListener('pointerdown', function h(ev) { if (!c.isConnected) return removeEventListener('pointerdown', h, true); if (!c.contains(ev.target) && !(btn && btn.contains(ev.target)) && !ev.target.closest('.ctx')) { A.gone(c, 'out-pop', () => c.remove()); removeEventListener('pointerdown', h, true); } }, true));
  };
  // bookmarks written into an exported PDF as its outline (the standard PDF bookmarks every reader shows)
  function writeOutline(pdf, tree) {
    if (!tree || !tree.length) return; const P = PDFLib, ctx = pdf.context, N = n => P.PDFName.of(n), pages = pdf.getPages(), root = ctx.nextRef();
    const dest = b => { const p = pages[Math.max(0, Math.min(pages.length - 1, b.i))], box = p.getCropBox(), rot = p.getRotation().angle % 360;
      return rot ? ctx.obj([p.ref, N('Fit')]) : ctx.obj([p.ref, N('XYZ'), P.PDFNull, P.PDFNumber.of(box.y + box.height - (b.y || 0) / PT), P.PDFNull]); };
    const level = (list, parent) => {
      const refs = list.map(() => ctx.nextRef()); let count = 0;
      list.forEach((b, k) => {
        const d = ctx.obj({}); d.set(N('Title'), P.PDFHexString.fromText(b.t || 'Bookmark')); d.set(N('Parent'), parent); d.set(N('Dest'), dest(b));
        if (k) d.set(N('Prev'), refs[k - 1]); if (k < list.length - 1) d.set(N('Next'), refs[k + 1]);
        let n = 0; if (b.kids && b.kids.length) { const r = level(b.kids, refs[k]); d.set(N('First'), r.first); d.set(N('Last'), r.last); n = r.count; d.set(N('Count'), P.PDFNumber.of(b.open ? n : -n)); }
        ctx.assign(refs[k], d); count += 1 + (b.open ? n : 0);
      });
      return { first: refs[0], last: refs[refs.length - 1], count };
    };
    const r = level(tree, root), o = ctx.obj({}); o.set(N('Type'), N('Outlines')); o.set(N('First'), r.first); o.set(N('Last'), r.last); o.set(N('Count'), P.PDFNumber.of(r.count)); ctx.assign(root, o);
    pdf.catalog.set(N('Outlines'), root); pdf.catalog.set(N('PageMode'), N('UseOutlines'));
  }

  // ---------- export ----------
  // Each visible layer becomes its own stack in the printed sheet: shapes, then objects, then ink. Highlighter ink is
  // blended into the paper (or, for a sharp PDF export, kept as its own picture that is multiplied onto the original page).
  const root = document.createElement('div'); root.id = 'printRoot'; root.className = 'paper'; document.body.append(root);
  const rule = document.createElement('style'); document.head.append(rule);
  // Drawing to SVG instead of pixels, so exported ink and diagrams stay sharp at any zoom (canvas2svg, with the few
  // drawing calls it lacks added here).
  function svgCtx(w, h) {
    if (!window.C2S) return null; const P = C2S.prototype;
    if (!P.__ink) {
      P.__ink = 1;
      P.clearRect = function () { };   // canvas2svg paints clearRect white; on a see-through overlay it must clear nothing
      P.setLineDash = function (a) { this.__dash = a && a.length ? a.slice() : null; }; P.getLineDash = function () { return this.__dash || []; };
      const st0 = P.stroke; P.stroke = function () { st0.apply(this, arguments); if (this.__dash && this.__currentElement) this.__currentElement.setAttribute('stroke-dasharray', this.__dash.join(' ')); };
      const sv = P.save, rs = P.restore; P.save = function () { (this.__dashes = this.__dashes || []).push(this.__dash); sv.apply(this, arguments); }; P.restore = function () { this.__dash = (this.__dashes || []).pop() || null; rs.apply(this, arguments); };
      P.ellipse = function (x, y, rx, ry, rot, a0, a1, ccw) {
        let d = a1 - a0; if (ccw && d > 0) d -= Math.PI * 2; if (!ccw && d < 0) d += Math.PI * 2; const n = Math.max(12, Math.ceil(Math.abs(d) / (Math.PI / 24))), c = Math.cos(rot || 0), s = Math.sin(rot || 0);
        for (let i = 0; i <= n; i++) { const t = a0 + d * i / n, px = rx * Math.cos(t), py = ry * Math.sin(t), X = x + px * c - py * s, Y = y + px * s + py * c; if (i === 0 && this.__currentElement && this.__currentElement.nodeName === 'path' && (this.__currentElement.getAttribute('d') || '').length) this.lineTo(X, Y); else if (i === 0) this.moveTo(X, Y); else this.lineTo(X, Y); }
      };
      P.roundRect = function (x, y, w, h, r) {
        let q = Array.isArray(r) ? r[0] : r; q = Math.max(0, Math.min(+q || 0, Math.abs(w) / 2, Math.abs(h) / 2)); if (!q) return this.rect(x, y, w, h);
        this.moveTo(x + q, y); this.lineTo(x + w - q, y); this.quadraticCurveTo(x + w, y, x + w, y + q); this.lineTo(x + w, y + h - q); this.quadraticCurveTo(x + w, y + h, x + w - q, y + h);
        this.lineTo(x + q, y + h); this.quadraticCurveTo(x, y + h, x, y + h - q); this.lineTo(x, y + q); this.quadraticCurveTo(x, y, x + q, y); this.closePath();
      };
    }
    return new C2S(w, h);
  }
  // Smaller vector files: round coordinates and drop points that make no visible difference (ink outlines have very many)
  function slimPath(d, tol) {
    const out = [], R = v => Math.round(v * 10) / 10, cmds = d.match(/[MLCQAZHV][^MLCQAZHV]*/gi) || [];
    let run = [];
    const flush = () => {
      if (!run.length) return; const keep = new Uint8Array(run.length); keep[0] = keep[run.length - 1] = 1;
      const st = [[0, run.length - 1]];
      while (st.length) { const [a, b] = st.pop(); let mx = 0, at = -1; const [x1, y1] = run[a], [x2, y2] = run[b], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1e-9;
        for (let i = a + 1; i < b; i++) { const dd = L < 1e-6 ? Math.hypot(run[i][0] - x1, run[i][1] - y1) : Math.abs(dy * run[i][0] - dx * run[i][1] + x2 * y1 - y2 * x1) / L; if (dd > mx) { mx = dd; at = i; } }   // a closed loop measures from its start
        if (mx > tol && at > 0) { keep[at] = 1; st.push([a, at], [at, b]); } }
      run.forEach((q, i) => { if (keep[i]) out.push((i === 0 && q.m ? 'M' : 'L') + R(q[0]) + ' ' + R(q[1])); }); run = [];
    };
    for (const c of cmds) {
      const k = c[0].toUpperCase(), n = (c.slice(1).match(/-?[\d.]+(?:e-?\d+)?/gi) || []).map(Number);
      if (k === 'M' || k === 'L') { for (let i = 0; i + 1 < n.length; i += 2) { const q = [n[i], n[i + 1]]; if (k === 'M' && i === 0) { flush(); q.m = 1; } run.push(q); } }
      else { flush(); out.push(k + n.map(R).join(' ')); }
    }
    flush(); return out.join('');
  }
  function slim(svg, tol = .35) { for (const p of svg.querySelectorAll('path')) { const d = p.getAttribute('d'); if (d) p.setAttribute('d', slimPath(d, tol)); } return svg; }
  const svgOf = (cx, w, h, pw, ph) => { const g = slim(cx.getSvg()); g.setAttribute('viewBox', '0 0 ' + pw + ' ' + ph); g.setAttribute('preserveAspectRatio', 'none'); g.setAttribute('class', 'psvg'); g.style.cssText = 'position:absolute;left:0;top:0;width:' + w + 'px;height:' + h + 'px;overflow:hidden'; return g; };
  const stampy = st => !!st.b.stamp;   // textured brushes (pencil, airbrush) stay as a picture: thousands of dabs are not worth vectors

  async function build(opt = {}) {
    const pg = A.page; let sheets = A.sheets().map(s => ({ ...s, f: 1 }));
    if (!sheets.length) {   // a free canvas page becomes one sheet that wraps everything on it
      const b = A.contentBounds() || [0, 0, 400, 200], t = A.objEl('title'), x0 = Math.min(b[0], 0) - 40, y0 = Math.min(b[1], 0) - 40, x1 = Math.max(b[2], t ? t.offsetWidth : 300) + 40, y1 = Math.max(b[3], 80) + 40, m = Math.max(x1 - x0, y1 - y0);
      sheets = [{ x: x0, y: y0, w: x1 - x0, h: y1 - y0, f: m > 5000 ? 5000 / m : m < 300 ? 800 / m : 1 }];
    }
    root.innerHTML = ''; let css = ''; const hls = [];
    const L = A.layers().filter(l => !l.hidden), on = id => it => A.lyOf(it) === id;
    const keep = { cam: { ...A.cam }, dark: A.dark }; lookOff = true;   // export the original colours
    try {
      for (let i = 0; i < sheets.length; i++) {
        const sh = sheets[i], f = sh.f, w = sh.w * f, h = sh.h * f, Rr = Math.min(2, Math.sqrt(12e6 / (w * h))), s = f * Rr, tx = -sh.x * s, ty = -sh.y * s, pw = Math.ceil(w * Rr), ph = Math.ceil(h * Rr);
        const sharp = !!opt.vector;   // the original PDF page (or a plain page) is made separately; only our additions are printed
        if (sheets.length > 3) A.toast('Preparing page ' + (i + 1) + ' of ' + sheets.length + '…');
        const mk = () => { const c = document.createElement('canvas'); c.width = pw; c.height = ph; return c; };
        const bg = mk(), c = bg.getContext('2d'), tmp = mk(), tc = tmp.getContext('2d'), hlc = sharp ? mk() : null;
        if (!sharp) { c.fillStyle = /^#[0-9a-f]{6}$/i.test(pg.color || '') ? pg.color : '#ffffff'; c.fillRect(0, 0, pw, ph); if (sh.file) c.drawImage(await render(sh, Rr, 0, 0, sh.w, sh.h), 0, 0, pw, ph); }
        A.dark = false; Object.assign(A.cam, { x: tx, y: ty, s });           // draw with the export camera, on white paper
        let anyHl = false, anyStamp = false; const hlv = sharp && !opt.raster ? svgCtx(pw, ph) : null, stc = hlv ? mk() : null;
        for (const ly of L) {   // highlighter of every visible layer, multiplied onto the paper
          const hl = pg.strokes.filter(t => t.b.blend === 'multiply' && on(ly.id)(t)); if (!hl.length) continue; anyHl = true;
          const a = ly.op == null ? 1 : ly.op;
          if (hlv) { hlv.globalAlpha = 1; for (const st of hl.filter(x => !stampy(x))) Brush.vector(hlv, st, s, tx, ty, pw, ph, st.c); const sp = hl.filter(stampy); if (sp.length) { anyStamp = true; tc.clearRect(0, 0, pw, ph); for (const st of sp) Brush.draw(tc, st, s, tx, ty, pw, ph, st.c); const q = stc.getContext('2d'); q.globalAlpha = a; q.drawImage(tmp, 0, 0); q.globalAlpha = 1; } }
          tc.clearRect(0, 0, pw, ph); for (const st of hl) Brush.draw(tc, st, s, tx, ty, pw, ph, st.c);
          const dst = sharp ? hlc.getContext('2d') : c; dst.globalAlpha = a; if (!sharp) dst.globalCompositeOperation = 'multiply'; dst.drawImage(tmp, 0, 0); dst.globalCompositeOperation = 'source-over'; dst.globalAlpha = 1;
        }
        Object.assign(A.cam, keep.cam); A.dark = keep.dark;
        hls.push(sharp && anyHl ? { all: hlc.toDataURL('image/png'), stamps: anyStamp ? stc.toDataURL('image/png') : null, svg: hlv ? new XMLSerializer().serializeToString(slim(hlv.getSvg())) : null, pw, ph } : null);
        const el = document.createElement('div'); el.className = 'psheet' + (sharp ? ' clear' : ''); el.style.cssText = 'width:' + w + 'px;height:' + h + 'px;page:p' + i;
        css += '@page p' + i + '{size:' + w + 'px ' + h + 'px;margin:0}';
        const im = src => { const g = new Image(); g.src = src; g.className = 'pimg'; return g; };
        if (!sharp) el.append(im(bg.toDataURL('image/jpeg', .92)));
        if (A.Word && A.Word.printEl) { const we = A.Word.printEl(i, f); if (we) el.append(we); }   // the text of a Word document, as real text
        const clone = (o, src) => {
          if (!src) return; const ow = src.offsetWidth * o.k, oh = src.offsetHeight * o.k;
          if (o.x > sh.x + sh.w || o.y > sh.y + sh.h || o.x + ow < sh.x || o.y + oh < sh.y) return;
          const cl = src.cloneNode(true); cl.classList.remove('sel', 'fresh'); cl.style.visibility = '';
          cl.querySelectorAll('.grip,.rz,.thandles,textarea,.ccopy').forEach(n => n.remove());
          cl.style.transform = 'translate(' + (o.x - sh.x) * f + 'px,' + (o.y - sh.y) * f + 'px) scale(' + o.k * f + ')'; return cl;
        };
        if (!pg.doc) { const t = clone({ x: 0, y: 0, k: 1 }, A.objEl('title')); t && el.append(t); }
        for (const ly of L) {
          const has = on(ly.id), wrap = document.createElement('div'); wrap.className = 'plyr'; if (ly.op != null && ly.op < 1) wrap.style.opacity = ly.op;
          A.dark = false; Object.assign(A.cam, { x: tx, y: ty, s });
          const fills = pg.strokes.filter(t => t.b.blend !== 'multiply' && t.b.tip === 'fill' && has(t)), vec = !opt.raster && svgCtx(1, 1) ? true : false;
          if (fills.length || pg.shapes.some(has) || pg.conns.some(has)) {
            if (vec) { const v = svgCtx(pw, ph); Shapes.draw(v, pw, ph, has); for (const st of fills) Brush.draw(v, st, s, tx, ty, pw, ph, st.c); wrap.append(svgOf(v, w, h, pw, ph)); }
            else { tc.clearRect(0, 0, pw, ph); Shapes.draw(tc, pw, ph, has); for (const st of fills) Brush.draw(tc, st, s, tx, ty, pw, ph, st.c); wrap.append(im(tmp.toDataURL('image/png'))); }
          }
          const ink = pg.strokes.filter(t => t.b.blend !== 'multiply' && t.b.tip !== 'fill' && has(t));
          let inkImg = null;
          if (ink.length) {
            const flat = vec ? ink.filter(stampy) : ink, line = vec ? ink.filter(x => !stampy(x)) : [];
            const box = document.createElement('div'); box.className = 'pinkbox';
            if (flat.length) { tc.clearRect(0, 0, pw, ph); for (const st of flat) Brush.draw(tc, st, s, tx, ty, pw, ph, st.c); box.append(im(tmp.toDataURL('image/png'))); }
            if (line.length) { const v = svgCtx(pw, ph); for (const st of line) Brush.vector(v, st, s, tx, ty, pw, ph, st.c); box.append(svgOf(v, w, h, pw, ph)); }
            inkImg = box;
          }
          Object.assign(A.cam, keep.cam); A.dark = keep.dark;
          for (const o of pg.objs) if (has(o)) { const cl = clone(o, A.objEl(o.id)); cl && wrap.append(cl); }
          if (inkImg) wrap.append(inkImg);
          if (wrap.childNodes.length) el.append(wrap);
        }
        root.append(el);
      }
    } finally { Object.assign(A.cam, keep.cam); A.dark = keep.dark; lookOff = false; }
    rule.textContent = '@page{size:' + sheets[0].w * sheets[0].f + 'px ' + sheets[0].h * sheets[0].f + 'px;margin:0}' + css;
    await Promise.all([...root.querySelectorAll('img.pimg')].map(g => g.decode ? g.decode().catch(() => { }) : 0));
    return { n: sheets.length, sheets, hls };
  }
  // Sharp export for PDF pages (desktop app): the original pages are copied untouched and everything added in InkNote is
  // laid on top as real vector content, in its own PDF layer ("InkNote drawings") that other PDF apps can show or hide.
  // The page's InkNote data rides along inside the file, so opening it in InkNote again brings everything back editable.
  async function makePdf() {
    await A.need('pdfsave', true); const P = PDFLib;
    const res = await build({ vector: true }); document.documentElement.classList.add('printclear');
    let bytes; try { bytes = await inkNative.printBytes(); } finally { document.documentElement.classList.remove('printclear'); root.innerHTML = ''; }
    const out = await P.PDFDocument.create(), ov = await P.PDFDocument.load(bytes), src = {}, streams = [];
    const ocg = out.context.register(out.context.obj({ Type: 'OCG', Name: P.PDFHexString.fromText('InkNote drawings') }));
    out.catalog.set(P.PDFName.of('OCProperties'), out.context.obj({ OCGs: [ocg], D: { Order: [ocg], ON: [ocg] } }));
    const hex = c => { const m = /^#?([0-9a-f]{6})$/i.exec(c || ''); if (m) { const n = parseInt(m[1], 16); return P.rgb((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); } const q = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/.exec(c || ''); return q ? P.rgb(q[1] / 255, q[2] / 255, q[3] / 255) : P.rgb(1, 1, 0); };
    for (let i = 0; i < res.sheets.length; i++) {
      const sh = res.sheets[i], ovp = ov.getPage(i); let p, o;
      if (sh.file) {
        if (!src[sh.file]) src[sh.file] = await P.PDFDocument.load(await Store.get('kv', 'file:' + sh.file), { ignoreEncryption: true });
        [p] = await out.copyPages(src[sh.file], [sh.n - 1]); out.addPage(p);
        const box = p.getCropBox(), rot = ((p.getRotation().angle % 360) + 360) % 360, side = rot === 90 || rot === 270;
        const dw = side ? box.height : box.width, dh = side ? box.width : box.height;
        const at = rot === 90 ? [box.x + box.width, box.y] : rot === 180 ? [box.x + box.width, box.y + box.height] : rot === 270 ? [box.x, box.y + box.height] : [box.x, box.y];
        o = { x: at[0], y: at[1], width: dw, height: dh, rotate: P.degrees(rot), rot };
      } else {
        p = out.addPage([ovp.getWidth(), ovp.getHeight()]); o = { x: 0, y: 0, width: ovp.getWidth(), height: ovp.getHeight(), rotate: P.degrees(0), rot: 0 };
        const col = /^#[0-9a-f]{6}$/i.test(A.page.color || '') ? A.page.color : '#ffffff'; if (col.toLowerCase() !== '#ffffff') p.drawRectangle({ x: 0, y: 0, width: o.width, height: o.height, color: hex(col) });   // the paper colour, part of the page itself
      }
      p.node.normalize(); const R = p.node.Resources(); let pr = R.lookup(P.PDFName.of('Properties')); if (!(pr instanceof P.PDFDict)) { pr = out.context.obj({}); R.set(P.PDFName.of('Properties'), pr); } pr.set(P.PDFName.of('InkNoteOC'), ocg);
      p.pushOperators(P.PDFOperator.of('BDC', [P.PDFName.of('OC'), P.PDFName.of('InkNoteOC')]));
      const h = res.hls[i];
      if (h) {
        let vecOk = false;
        if (h.svg && o.rot === 0) {   // highlighter as vector shapes, multiplied onto the page
          const doc = new DOMParser().parseFromString(h.svg, 'image/svg+xml'), k = o.width / h.pw;
          for (const el of doc.querySelectorAll('path')) {
            const d = el.getAttribute('d'); if (!d) continue; const op = +(el.getAttribute('opacity') || 1) * +(el.getAttribute('fill-opacity') || 1), f = el.getAttribute('fill'), sk = el.getAttribute('stroke');
            const opt = { x: o.x, y: o.y + o.height, scale: k, blendMode: P.BlendMode.Multiply };
            if (f && f !== 'none') p.drawSvgPath(d, { ...opt, color: hex(f), opacity: op, borderWidth: 0 });
            else if (sk && sk !== 'none') p.drawSvgPath(d, { ...opt, borderColor: hex(sk), borderOpacity: op, borderWidth: +(el.getAttribute('stroke-width') || 1) * k, borderLineCap: P.LineCapStyle.Round });
          }
          vecOk = true;
        }
        const png = vecOk ? h.stamps : h.all; if (png) p.drawImage(await out.embedPng(png), { x: o.x, y: o.y, width: o.width, height: o.height, rotate: o.rotate, blendMode: P.BlendMode.Multiply });
      }
      p.drawPage(await out.embedPage(ovp), { x: o.x, y: o.y, width: o.width, height: o.height, rotate: o.rotate });
      p.pushOperators(P.PDFOperator.of('EMC'));
      if (p.contentStreamRef) streams.push([i, p.contentStreamRef.objectNumber]);
    }
    writeOutline(out, A.page.doc && A.page.doc.bm);
    const keep = JSON.parse(JSON.stringify(A.page, (k, v) => typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 100) / 100 : v)); delete keep.id; delete keep.cam;
    if (keep.doc) keep.doc.sheets = keep.doc.sheets.map(s => ({ w: s.w, h: s.h, f: s.file ? 1 : 0 }));
    const data = { app: 'inknote', v: 1, title: A.curPageMeta().title, saved: Date.now(), by: A.Review ? A.Review.me().id : '', authors: A.tree.authors || {}, page: keep, streams };
    await out.attach(new TextEncoder().encode(JSON.stringify(data)), 'inknote.json', { mimeType: 'application/json', description: 'InkNote drawings and notes for this PDF. Open the file in InkNote to edit them.', creationDate: new Date(), modificationDate: new Date() });
    out.setProducer('InkNote'); out.setModificationDate(new Date());
    await out.flush(); gc(out);   // pdf-lib keeps copies nothing points to (the overlay's page content, for one): leave them out
    return out.save();
  }
  function gc(doc) {
    const P = PDFLib, ctx = doc.context, seen = new Set(), stack = [ctx.trailerInfo.Root, ctx.trailerInfo.Info].filter(Boolean);
    while (stack.length) {
      let o = stack.pop();
      if (o instanceof P.PDFRef) { if (seen.has(o.tag)) continue; seen.add(o.tag); o = ctx.lookup(o); if (!o) continue; }
      if (o instanceof P.PDFDict) for (const [, v] of o.entries()) stack.push(v);
      else if (o instanceof P.PDFArray) for (let i = 0; i < o.size(); i++) stack.push(o.get(i));
      else if (o && o.dict instanceof P.PDFDict) for (const [, v] of o.dict.entries()) stack.push(v);
    }
    for (const [ref] of ctx.enumerateIndirectObjects()) if (!seen.has(ref.tag)) ctx.delete(ref);
  }
  // Opening a PDF that InkNote saved: take InkNote's layer back out of the pages (it comes back as editable ink and text)
  async function readInk(bytes) {
    let att = null;
    try { const d = await pdfjsLib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise; const a = await d.getAttachments(); if (a) for (const k in a) if (a[k].filename === 'inknote.json') att = a[k].content; d.destroy(); } catch (_) { }
    if (!att) return null;
    let data; try { data = JSON.parse(new TextDecoder().decode(att)); } catch (_) { return null; } if (!data || data.app !== 'inknote' || !data.page) return null;
    try {
      await A.need('pdfsave', true); const P = PDFLib, pdf = await P.PDFDocument.load(bytes, { ignoreEncryption: true }), pages = pdf.getPages(), has = st => { try { return new TextDecoder('latin1').decode(st instanceof P.PDFRawStream ? P.decodePDFRawStream(st).decode() : st.getContents()).includes('InkNoteOC'); } catch (_) { return false; } };
      for (const [i, num] of data.streams || []) {
        const pg = pages[i]; if (!pg) continue; const C = pg.node.get(P.PDFName.of('Contents'));
        const arr = C instanceof P.PDFArray ? C : null; if (!arr) continue;
        for (let k = arr.size() - 1; k >= 0; k--) { const ref = arr.get(k); if (ref instanceof P.PDFRef && ref.objectNumber === num && has(pdf.context.lookup(ref))) { arr.remove(k); pdf.context.delete(ref); } }
      }
      pdf.catalog.delete(P.PDFName.of('OCProperties'));
      const N = pdf.catalog.lookup(P.PDFName.of('Names')); if (N instanceof P.PDFDict) N.delete(P.PDFName.of('EmbeddedFiles'));
      return { data, bytes: await pdf.save() };
    } catch (e) { console.warn('InkNote layer', e); return { data, bytes }; }
  }
  // Ctrl+S on a PDF page saves into the PDF file itself, like a PDF editor (Save a copy picks a new file)
  A.savePdfFile = async asCopy => {
    if (A.Word && A.Word.is(A.page)) return A.Word.save(asCopy);
    if (!A.page || !A.page.doc || !A.page.doc.sheets.some(s => s.file)) { await A.flush(); A.toast(A.page && A.page.doc ? 'Saved. Use File > Export as PDF to make a PDF file.' : 'Saved. Notes save by themselves as you work.'); return; }
    if (!window.inkNative || !inkNative.writeFile) { A.toast('Saving into the PDF works in the InkNote app.'); return; }
    try {
      Shapes.finishEdit(); await A.flush(); await A.need('pdf', true);
      const d = A.page.doc; let path = !asCopy && d.path;
      if (!path) { path = await inkNative.pickSave(A.curPageMeta().title, d.path || ''); if (!path) return A.toast('Not saved.'); }
      A.toast('Saving into ' + path.split(/[\\/]/).pop() + '…'); await new Promise(r => setTimeout(r, 30));
      const bytes = await makePdf(), r = await inkNative.writeFile(path, bytes);
      if (r && r.error) return A.toast(r.error === 'EBUSY' || r.error === 'EPERM' ? 'The file is open in another app or read-only. Close it there, or use Save a copy (Ctrl+Shift+S).' : 'Could not save: ' + r.error);
      if (!asCopy || !d.path) { d.path = path; A.dirty(); }
      A.toast('Saved into ' + path.split(/[\\/]/).pop());
    } catch (e) { console.error(e); A.toast('The PDF could not be saved.'); }
  };
  A.buildPrint = build;
  A.exportPdf = async () => {
    try {
      Shapes.finishEdit(); await A.flush(); if (A.page.doc && A.page.doc.sheets.some(s => s.file)) await A.need('pdf', true);
      A.toast('Preparing the PDF…'); await new Promise(r => setTimeout(r, 30));
      if (window.inkNative && inkNative.printBytes) {   // every kind of page: sharp vectors, and it opens editable in InkNote again
        try { const f = await inkNative.saveBytes(A.curPageMeta().title, await makePdf()); return A.toast(f ? 'Saved ' + f : 'Not saved.'); }
        catch (e) { console.error(e); A.toast('Sharp export failed; saving a picture-based PDF instead.'); await new Promise(r => setTimeout(r, 400)); }
      }
      await build();
      if (window.inkNative && inkNative.printBytes && A.page.doc && (A.page.doc.bm || []).length) {   // a document without PDF pages, but with bookmarks
        try { await A.need('pdfsave', true); const bytes = await inkNative.printBytes(); root.innerHTML = ''; const pdf = await PDFLib.PDFDocument.load(bytes); writeOutline(pdf, A.page.doc.bm); const f = await inkNative.saveBytes(A.curPageMeta().title, await pdf.save()); return A.toast(f ? 'Saved ' + f : 'Not saved.'); }
        catch (e) { console.error(e); await build(); }
      }
      if (window.inkNative) {
        let f = null; try { f = await inkNative.savePdf(A.curPageMeta().title); } finally { root.innerHTML = ''; }
        return A.toast(f ? 'Saved ' + f : 'Not saved.');
      }
      const old = document.title; document.title = (A.curPageMeta().title || 'InkNote page');
      A.toast('In the window that opens, choose "Save as PDF" and press Save.');
      await new Promise(r => setTimeout(r, 60));
      const done = () => { removeEventListener('afterprint', done); root.innerHTML = ''; document.title = old; };
      addEventListener('afterprint', done); window.print();
    } catch (e) { console.error(e); A.toast('The PDF could not be prepared.'); }
  };
})();
