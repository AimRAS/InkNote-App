// Claude in InkNote: the Claude desktop app reaches InkNote through a local connector (an MCP server that comes with
// InkNote). Claude can read the open page and your selection, edit text, add text boxes, tables, diagrams, ink and
// comments, all while you watch. Everything Claude does is in Claude's name in Review: text as tracked changes, new or
// removed things as changes you keep or undo.
(() => {
  const A = App, $ = s => document.querySelector(s), R = () => A.Review.claude, CL = 'claude';
  const r0 = v => Math.round(v), sleep = ms => new Promise(r => setTimeout(r, ms));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- presence: a small "Claude is working" sign and a glow on what Claude is touching ----------
  const pill = document.createElement('div'); pill.id = 'clpill'; pill.hidden = true; pill.innerHTML = '<i></i><span>Claude is working…</span>'; document.body.append(pill);
  let offT = 0, last = 0;
  function busy(text) { last = Date.now(); pill.lastChild.textContent = text || 'Claude is working…'; if (pill.hidden) { pill.hidden = false; pill.classList.remove('in'); void pill.offsetWidth; pill.classList.add('in'); } clearTimeout(offT); offT = setTimeout(() => A.gone(pill, 'out-pop', () => { pill.hidden = true; }), 2200); A.claudeSeen && A.claudeSeen(); }
  function glow(el) { if (!el) return; el.classList.add('clwork'); setTimeout(() => el.classList.remove('clwork'), 1600); }
  const show = (x0, y0, x1, y1) => {   // bring Claude's work into view if it is off screen
    const k = A.cam.s, W = A.vw(), H = A.vh(), sx0 = x0 * k + A.cam.x, sy0 = y0 * k + A.cam.y, sx1 = x1 * k + A.cam.x, sy1 = y1 * k + A.cam.y;
    if (sx0 < 0 || sy0 < 0 || sx1 > W || sy1 > H) { A.centerOn((x0 + x1) / 2, (y0 + y1) / 2); A.redraw(); }
  };

  // ---------- where things are ----------
  function view() { const k = A.cam.s; return [-A.cam.x / k, -A.cam.y / k, (A.vw() - A.cam.x) / k, (A.vh() - A.cam.y) / k]; }
  function spot(w, h) {   // a free place in view: below what is there, at the left of the visible area
    const v = view(), b = A.contentBounds && A.contentBounds(), x = v[0] + Math.min(80, (v[2] - v[0]) * .08);
    let y = b ? Math.max(v[1] + 60, b[3] + 40) : v[1] + 80; if (A.page.doc) { const sh = A.sheets().find(s => s.y + s.h > v[1] + 40) || A.sheets()[0]; if (sh && !b) y = sh.y + 60; }
    return [x, y];
  }
  const objEl = id => A.objEl(id), bodyOf = id => { const el = objEl(id); return el && el.querySelector('.body'); };
  const objById = id => A.page.objs.find(o => o.id === id);

  // ---------- text: markdown in, markdown out ----------
  function inline(t) {
    return esc(t).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/__([^_]+)__/g, '<b>$1</b>')
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>').replace(/~~([^~]+)~~/g, '<s>$1</s>').replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>');
  }
  function mdToHtml(md) {
    const L = String(md || '').replace(/\r/g, '').split('\n'), out = []; let i = 0;
    while (i < L.length) {
      const l = L[i];
      if (!l.trim()) { i++; continue; }
      if (/^```/.test(l)) { const code = []; i++; while (i < L.length && !/^```/.test(L[i])) code.push(L[i++]); i++; out.push('<pre><code>' + esc(code.join('\n')) + '</code></pre>'); continue; }
      const h = /^(#{1,3})\s+(.*)$/.exec(l); if (h) { out.push('<h' + h[1].length + '>' + inline(h[2]) + '</h' + h[1].length + '>'); i++; continue; }
      if (/^\s*\|.*\|\s*$/.test(l)) {   // a table
        const rows = []; while (i < L.length && /^\s*\|.*\|\s*$/.test(L[i])) { if (!/^\s*\|[\s:|-]+\|\s*$/.test(L[i])) rows.push(L[i].trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim())); i++; }
        out.push('<table class="mdt">' + rows.map((r, n) => '<tr>' + r.map(c => n ? '<td>' + inline(c) + '</td>' : '<th>' + inline(c) + '</th>').join('') + '</tr>').join('') + '</table>'); continue;
      }
      if (/^\s*[-*]\s+\[[ xX]\]\s+/.test(l)) { const it = []; while (i < L.length && /^\s*[-*]\s+\[[ xX]\]\s+/.test(L[i])) { const m = /^\s*[-*]\s+\[([ xX])\]\s+(.*)$/.exec(L[i]); it.push('<li' + (m[1] !== ' ' ? ' data-done="1"' : '') + '>' + inline(m[2]) + '</li>'); i++; } out.push('<ul class="todo">' + it.join('') + '</ul>'); continue; }
      if (/^\s*[-*•]\s+/.test(l)) { const it = []; while (i < L.length && /^\s*[-*•]\s+/.test(L[i]) && !/^\s*[-*]\s+\[[ xX]\]\s+/.test(L[i])) it.push('<li>' + inline(L[i++].replace(/^\s*[-*•]\s+/, '')) + '</li>'); out.push('<ul>' + it.join('') + '</ul>'); continue; }
      if (/^\s*\d+[.)]\s+/.test(l)) { const it = []; while (i < L.length && /^\s*\d+[.)]\s+/.test(L[i])) it.push('<li>' + inline(L[i++].replace(/^\s*\d+[.)]\s+/, '')) + '</li>'); out.push('<ol>' + it.join('') + '</ol>'); continue; }
      if (/^>\s?/.test(l)) { const q = []; while (i < L.length && /^>\s?/.test(L[i])) q.push(inline(L[i++].replace(/^>\s?/, ''))); out.push('<blockquote>' + q.join('<br>') + '</blockquote>'); continue; }
      const p = []; while (i < L.length && L[i].trim() && !/^(#{1,3}\s|```|\s*[-*•]\s|\s*\d+[.)]\s|>|\s*\|)/.test(L[i])) p.push(inline(L[i++])); out.push('<p>' + p.join('<br>') + '</p>');
    }
    return out.join('') || '<p><br></p>';
  }
  function toMd(b) {   // what a text box says, as markdown (removed, struck-through text left out)
    const w = (n, ctx) => {
      if (n.nodeType === 3) return n.nodeValue.replace(/ /g, ' ').replace(/​/g, '');
      if (n.nodeType !== 1 || n.classList.contains('tdel') || n.classList.contains('grip')) return '';
      const kids = () => [...n.childNodes].map(c => w(c, ctx)).join(''), t = n.tagName;
      if (/^H[1-6]$/.test(t)) return '#'.repeat(Math.min(3, +t[1])) + ' ' + kids().trim() + '\n\n';
      if (t === 'P' || t === 'DIV') return kids().trim() ? kids().replace(/\s+$/, '') + '\n\n' : '';
      if (t === 'BR') return '\n';
      if (t === 'B' || t === 'STRONG') return '**' + kids() + '**'; if (t === 'I' || t === 'EM') return '*' + kids() + '*'; if (t === 'CODE' && n.parentElement.tagName !== 'PRE') return '`' + kids() + '`';
      if (t === 'PRE') return '```\n' + n.textContent + '\n```\n\n';
      if (t === 'UL' || t === 'OL') return [...n.children].map((li, k) => (n.classList.contains('todo') ? '- [' + (li.dataset.done ? 'x' : ' ') + '] ' : t === 'OL' ? (k + 1) + '. ' : '- ') + w(li, ctx).trim()).join('\n') + '\n\n';
      if (t === 'LI') return kids();
      if (t === 'TABLE') return [...n.rows].map((r, k) => '| ' + [...r.cells].map(c => c.textContent.trim()).join(' | ') + ' |' + (k === 0 ? '\n|' + [...r.cells].map(() => ' --- |').join('') : '')).join('\n') + '\n\n';
      return kids();
    };
    return [...b.childNodes].map(c => w(c)).join('').replace(/\n{3,}/g, '\n\n').trim();
  }

  // ---------- your selection, remembered while you switch to the Claude app ----------
  let selText = null, paneDown = 0;
  document.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('#clPane')) paneDown = Date.now(); }, true);
  document.addEventListener('selectionchange', () => {
    const s = getSelection(), ae = document.activeElement, inPane = (ae && ae.closest && ae.closest('#clPane')) || Date.now() - paneDown < 500;
    if (!s.rangeCount || s.isCollapsed) { if (selText && !inPane) selText = null; return; }   // clicked away on the page: the selection is gone
    const n = s.anchorNode, host = n && (n.nodeType === 3 ? n.parentElement : n), b = host && host.closest && host.closest('.obj.text > .body');
    if (!b) { if (!inPane) selText = null; return; }
    const el = b.closest('.obj'); selText = { id: el.dataset.id, text: s.toString(), range: s.getRangeAt(0).cloneRange(), at: Date.now() };
  });

  // ---------- adding things (each one an undo step and a change in Review) ----------
  const stamp = it => Object.assign(it, { by: CL, at: Date.now(), pend: 1 });
  function addObj(o) { R().ensure(); A.txn(() => { A.page.objs = A.page.objs.concat(o); }); return o; }
  async function reveal(el) {   // blocks fade in one after another, as if being written
    const b = el && el.querySelector('.body'); if (!b) return; const blocks = [...b.children]; blocks.forEach(x => x.classList.add('clhide'));
    for (const x of blocks) { x.classList.remove('clhide'); x.classList.add('clnew'); await sleep(Math.min(160, 1200 / blocks.length)); }
    setTimeout(() => blocks.forEach(x => x.classList.remove('clnew')), 500);
  }
  function inkStroke(pts, color, width, batch) {
    const pen = A.tree.pens.find(p => p.blend !== 'multiply' && !Brush.snap(p).stamp) || A.tree.pens[0];
    const st = { id: uid(), ly: A.curLy().id, c: color || '#1f6feb', b: Brush.snap(pen), pts: [], seed: (Math.random() * 1e9) | 0, bb: [0, 0, 0, 0], mw: 0 };
    for (const [x, y] of pts) st.pts.push(x, y, width || 2.5, 1); Brush.bounds(st); stamp(st); st.pend = batch; return st;
  }
  function pathPoints(d) {   // points along an SVG path, so Claude can draw curves and shapes
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); svg.append(p); svg.style.cssText = 'position:absolute;width:0;height:0'; document.body.append(svg);
    const out = []; try { const L = p.getTotalLength(), n = Math.max(2, Math.min(2000, Math.ceil(L / 2))); for (let i = 0; i <= n; i++) { const q = p.getPointAtLength(L * i / n); out.push([q.x, q.y]); } } catch (_) { } svg.remove(); return out;
  }

  // ---------- the tools Claude calls ----------
  const T = {
    async get_context() {
      const meta = A.curPageMeta(), v = view(), sel = A.sel;
      let selection = null;
      if (selText && objById(selText.id) && Date.now() - selText.at < 30 * 60e3) selection = { kind: 'text', box_id: selText.id, text: selText.text };
      else if (sel) selection = { kind: 'items', ids: [...sel.objs].map(o => o.id).concat([...sel.shapes], [...sel.ids]) };
      const n = { text_boxes: A.page.objs.filter(o => o.type === 'text' && o.id !== 'title').length, tables: A.page.objs.filter(o => o.type === 'table').length, shapes: (A.page.shapes || []).length, ink_strokes: A.page.strokes.length };
      return { page: { id: A.page.id, title: meta.title || 'Untitled page', kind: A.page.doc ? (A.page.doc.sheets.some(s => s.file) ? 'PDF document' : 'document with sheets') : 'note page (free canvas)', sheets: A.page.doc ? A.page.doc.sheets.length : 0 }, visible_area: v.map(r0), selection, counts: n, coordinates: 'Page units; x grows to the right, y grows down. visible_area is [left, top, right, bottom].' };
    },
    async list_pages() { const out = []; A.walk((n, p, d) => out.push({ id: n.id, title: n.title || 'Untitled page', depth: d, parent_id: p ? p.id : null, current: n.id === A.page.id })); return out; },
    async open_page({ page_id }) { if (!A.find(page_id)) throw new Error('No page with that id. Use list_pages.'); await A.select(page_id); await sleep(300); return T.get_context(); },
    async read_page({ page_id, include_ink } = {}) {
      if (page_id && page_id !== A.page.id) await T.open_page({ page_id });
      const items = [];
      for (const o of A.page.objs) {
        if (o.id === 'title') continue; const r = A.objRect(o).map(r0), base = { id: o.id, x: r[0], y: r[1], w: r[2] - r[0], h: r[3] - r[1], by: A.Review.who(o.by), pending: !!o.pend };
        if (o.type === 'text') { const b = bodyOf(o.id); items.push(Object.assign({ type: o.cover ? 'pdf_text_edit' : 'text_box', markdown: b ? toMd(b) : '', tracked_changes: b ? b.querySelectorAll('.tins,.tdel').length : 0 }, base)); }
        else if (o.type === 'table') items.push(Object.assign({ type: 'table', header: !!o.header, style: o.style, rows: o.cells.map(row => row.map(c => (c.t || '').replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, ''))) }, base));
        else items.push(Object.assign({ type: o.type }, base));
      }
      for (const s of A.page.shapes || []) items.push({ id: s.id, type: 'shape', shape: s.t, text: s.text || '', x: r0(s.x), y: r0(s.y), w: r0(s.w), h: r0(s.h), pending: !!s.pend });
      for (const c of A.page.conns || []) items.push({ id: c.id, type: 'connector', from: c.a.id || null, to: c.b.id || null, text: c.text || '' });
      const out = { page: (await T.get_context()).page, items };
      const groups = []; for (const st of A.page.strokes) { if (st.cv) continue; const b = st.bb, g = groups.find(g => g[0] < b[2] + 20 && g[2] > b[0] - 20 && g[1] < b[3] + 20 && g[3] > b[1] - 20); if (g) { g[0] = Math.min(g[0], b[0]); g[1] = Math.min(g[1], b[1]); g[2] = Math.max(g[2], b[2]); g[3] = Math.max(g[3], b[3]); g[4]++; } else groups.push([b[0], b[1], b[2], b[3], 1]); }
      out.ink = { strokes: A.page.strokes.length, areas: groups.slice(0, include_ink ? 400 : 40).map(g => ({ x: r0(g[0]), y: r0(g[1]), w: r0(g[2] - g[0]), h: r0(g[3] - g[1]), strokes: g[4] })), note: 'Handwriting and drawings cannot be read as text here; call look to see them.' };
      out.comments = (A.page.comments || []).map(c => ({ id: c.id, by: A.Review.who(c.by), text: c.text, quote: c.quote || null, box_id: c.obj || null, item_ids: c.on || null, done: !!c.done, replies: (c.replies || []).map(r => ({ by: A.Review.who(r.by), text: r.text })) }));
      if (A.page.doc) out.sheets = A.sheets().map(s => ({ n: s.i + 1, x: r0(s.x), y: r0(s.y), w: r0(s.w), h: r0(s.h), pdf_page: s.file ? s.n : null }));
      return out;
    },
    async read_pdf_text({ pages } = {}) {
      if (!A.page.doc) throw new Error('This page is not a PDF document.'); const sh = A.sheets().filter(s => s.file), want = pages && pages.length ? sh.filter(s => pages.includes(s.i + 1)) : sh.slice(0, 5), out = [];
      for (const s of want.slice(0, 30)) out.push({ sheet: s.i + 1, text: await A.Pdf.text(s) });
      return out;
    },
    async view_rect() { const r = $('#viewport').getBoundingClientRect(); busy('Claude is looking…'); return { x: r.x, y: r.y, width: r.width, height: r.height }; },
    async edit_text({ box_id, find, replace, occurrence }) {
      const o = objById(box_id), b = bodyOf(box_id); if (!o || !b) throw new Error('No text box with that id. Use read_page.');
      const r = R().rangeOf(b, find, occurrence || 0); if (!r) throw new Error('That text was not found in the box. Its current text is:\n' + R().textOf(b));
      busy('Claude is editing…'); glow(objEl(box_id)); const q = A.objRect(o); show(...q);
      await R().replace(o, b, r, replace || ''); return { ok: true, box_id, note: 'Shown to the user as a tracked change by Claude.' };
    },
    async replace_selection({ text }) {
      if (!selText) throw new Error('Nothing is selected in InkNote. Ask the user to select some text in a text box first.');
      const o = objById(selText.id), b = bodyOf(selText.id); if (!o || !b) throw new Error('The selected text box is gone.');
      let r = selText.range; if (!r || !b.contains(r.startContainer) || r.toString() !== selText.text) r = R().rangeOf(b, selText.text, 0);
      if (!r) throw new Error('The selected text has changed since it was selected.');
      busy('Claude is editing…'); glow(objEl(o.id)); show(...A.objRect(o));
      await R().replace(o, b, r, text || ''); selText = null; return { ok: true, box_id: o.id };
    },
    async rewrite_text_box({ box_id, markdown }) {   // only what differs changes: the rest of the box stays as it is
      const o = objById(box_id), b = bodyOf(box_id); if (!o || !b) throw new Error('No text box with that id.');
      busy('Claude is editing…'); glow(objEl(box_id)); show(...A.objRect(o));
      const changed = await R().rewrite(o, b, mdToHtml(markdown));
      return { ok: true, box_id, note: changed ? 'Edited in place: only the words that differ are shown as Claude\'s tracked changes.' : 'The box already says that; nothing changed.' };
    },
    async append_to_text_box({ box_id, markdown }) {
      const o = objById(box_id), b = bodyOf(box_id); if (!o || !b) throw new Error('No text box with that id.');
      busy('Claude is writing…'); glow(objEl(box_id)); await R().append(o, b, mdToHtml(markdown), false); show(...A.objRect(o)); return { ok: true, box_id };
    },
    async add_text_box({ markdown, x, y, width }) {
      busy('Claude is writing…'); const p = x == null || y == null ? spot(width || 420, 120) : [x, y];
      const o = stamp({ id: uid(), type: 'text', x: p[0], y: p[1], k: 1, ly: A.curLy().id, html: mdToHtml(markdown) }); if (width) o.w = width;
      addObj(o); const el = objEl(o.id); show(...A.objRect(o)); await reveal(el); glow(el); return { ok: true, id: o.id, rect: A.objRect(o).map(r0) };
    },
    async add_table({ rows, header = true, x, y }) {
      if (!Array.isArray(rows) || !rows.length) throw new Error('rows must be a list of rows, each a list of cell texts.');
      busy('Claude is making a table…'); const nc = Math.max(...rows.map(r => r.length)), t = A.newTable(rows.length, nc);
      rows.forEach((r, i) => r.forEach((c, j) => { t.cells[i][j].t = esc(String(c == null ? '' : c)); }));
      t.cols = Array.from({ length: nc }, (_, j) => Math.max(70, Math.min(280, 16 + 7.4 * Math.max(...rows.map(r => String(r[j] || '').length))))); t.header = !!header;
      const p = x == null || y == null ? spot(t.cols.reduce((a, b) => a + b, 0), rows.length * 30) : [x, y];
      const o = stamp(Object.assign(t, { id: uid(), x: p[0], y: p[1], k: 1, ly: A.curLy().id })); addObj(o); const el = objEl(o.id);
      if (el) { el.classList.add('clnew'); setTimeout(() => el.classList.remove('clnew'), 600); glow(el); } show(...A.objRect(o)); return { ok: true, id: o.id };
    },
    async edit_table({ table_id, rows, cells = [], header, style, first_column, total_row, accent }) {   // change a table in place
      const o = objById(table_id); if (!o || o.type !== 'table') throw new Error('No table with that id. Use read_page to find table ids.');
      busy('Claude is editing the table…'); const before = JSON.stringify(o), T = A.Table, txt = c => (c && c.t || '').replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim();
      const put = (r, c, v) => { const cell = o.cells[r][c], nv = String(v == null ? '' : v).trim(); if (txt(cell) === nv) return; cell.t = inline(nv).replace(/\n/g, '<br>'); hit.push(r + ':' + c); };
      const hit = [], same = (a, b) => a.length === b.length && a.every((x, k) => x === b[k]);
      const lcsP = (a, b, eq) => { const n = a.length, m = b.length, d = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1)); for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) d[i][j] = eq(a[i], b[j]) ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]); const p = []; for (let i = 0, j = 0; i < n && j < m;) { if (eq(a[i], b[j])) { p.push([i, j]); i++; j++; } else if (d[i + 1][j] >= d[i][j + 1]) i++; else j++; } return p; };
      if (Array.isArray(rows) && rows.length) {
        const nc = Math.max(...rows.map(r => r.length)), want = rows.map(r => Array.from({ length: nc }, (_, k) => String(r[k] == null ? '' : r[k]).trim()));
        // columns: match by the first row (the header) so a new column goes where it belongs and the others keep their widths
        if (nc !== o.cols.length) {
          const P = lcsP(o.cells[0].map(txt), want[0], (x, y) => x && x === y);
          if (P.length) { const keepO = new Set(P.map(p => p[0])); for (let c = o.cols.length - 1; c >= 0; c--) if (!keepO.has(c)) T.delCol(o, c); const keepN = new Set(P.map(p => p[1])); for (let c = 0; c < nc; c++) if (!keepN.has(c)) { T.insCol(o, Math.min(c, o.cols.length), Math.max(70, Math.min(280, 16 + 7.4 * Math.max(...want.map(r => r[c].length))))); for (let r = 0; r < o.rows.length; r++) hit.push(r + ':' + c); } }
          while (o.cols.length < nc) T.insCol(o, o.cols.length, Math.max(70, Math.min(280, 16 + 7.4 * Math.max(...want.map(r => r[o.cols.length].length)))));
          while (o.cols.length > nc) T.delCol(o, o.cols.length - 1);
        }
        // rows: unchanged rows stay, changed rows are edited cell by cell, new rows go in where they belong
        const P = lcsP(o.cells.map(r => r.map(txt)), want, same).concat([[o.cells.length, want.length]]); let i = 0, j = 0, cur = 0;
        for (const [pi, pj] of P) {
          while (i < pi && j < pj) { want[j].forEach((v, c) => put(cur, c, v)); i++; j++; cur++; }
          while (i < pi) { T.delRow(o, cur); i++; }
          while (j < pj) { T.insRow(o, cur); want[j].forEach((v, c) => put(cur, c, v)); j++; cur++; }
          if (pi < P[P.length - 1][0]) { i++; j++; cur++; }
        }
      }
      for (const c of cells) { if (c.row == null || c.col == null) continue; while (c.row >= o.rows.length) T.insRow(o, o.rows.length); while (c.col >= o.cols.length) T.insCol(o, o.cols.length); put(c.row, c.col, c.text); }
      if (header != null) o.header = !!header; if (first_column != null) o.fcol = !!first_column; if (total_row != null) o.total = !!total_row;
      if (style) o.style = style; if (accent !== undefined) { if (accent) o.ac = accent; else delete o.ac; }
      if (JSON.stringify(o) === before) return { ok: true, id: o.id, note: 'The table already looks like that; nothing changed.' };
      o.eby = CL; o.eat = Date.now(); A.undoable(o, before); const el = A.rebuildObj(o); glow(el); show(...A.objRect(o));
      if (el) for (const k of hit) { const [r, c] = k.split(':'), td = el.querySelector('td[data-r="' + r + '"][data-c="' + c + '"]'); if (td) { td.classList.add('clcell'); setTimeout(() => td.classList.remove('clcell'), 2200); } }
      return { ok: true, id: o.id, cells_changed: hit.length, rows: o.rows.length, columns: o.cols.length };
    },
    async edit_shapes({ shapes = [] }) {   // change diagram shapes in place
      busy('Claude is editing the diagram…'); const ids = new Set(shapes.map(s => s.id)), found = (A.page.shapes || []).filter(s => ids.has(s.id));
      if (!found.length) throw new Error('No shapes with those ids. Use read_page to find shape ids.');
      A.txn(() => { for (const ch of shapes) { const s = found.find(x => x.id === ch.id); if (!s) continue; for (const k of ['text', 'fill', 'stroke', 'tc', 'fs', 'x', 'y', 'w', 'h']) if (ch[k] != null) s[k] = ch[k]; if (ch.type) s.t = ch.type; s.eby = CL; s.eat = Date.now(); } });
      A.invalidate(); show(Math.min(...found.map(s => s.x)), Math.min(...found.map(s => s.y)), Math.max(...found.map(s => s.x + s.w)), Math.max(...found.map(s => s.y + s.h)));
      return { ok: true, edited: found.length };
    },
    async add_diagram({ shapes = [], connectors = [] }) {
      busy('Claude is drawing a diagram…'); R().ensure(); const keys = {}, made = [], start = spot(600, 300); let col = 0, row = 0;
      A.txn(() => {
        for (const s of shapes) {
          let x = s.x, y = s.y; if (x == null || y == null) { x = start[0] + col * 220; y = start[1] + row * 140; if (++col >= 3) { col = 0; row++; } }
          const extra = {}; for (const k of ['fill', 'stroke', 'tc', 'fs']) if (s[k] != null) extra[k] = s[k];
          const sh = Shapes.create(s.type || 'rect', x, y, s.w, s.h, s.text, extra); stamp(sh); keys[s.key || sh.id] = sh.id; made.push({ key: s.key || null, id: sh.id });
        }
        for (const c of connectors) { const cn = Shapes.connect(keys[c.from] || c.from, keys[c.to] || c.to, c.text, c.arrow === false ? { ea: 'none' } : c.dashed ? { dash: 'dash' } : null); if (cn) stamp(cn); }
      });
      const S = (A.page.shapes || []).filter(s => made.some(m => m.id === s.id)); if (S.length) show(Math.min(...S.map(s => s.x)), Math.min(...S.map(s => s.y)), Math.max(...S.map(s => s.x + s.w)), Math.max(...S.map(s => s.y + s.h)));
      A.invalidate(); return { ok: true, shapes: made, note: 'Shape types: ' + Object.keys(Shapes.NAMES).join(', ') };
    },
    async draw({ strokes = [], color, width, origin_x = 0, origin_y = 0 }) {
      busy('Claude is drawing…'); R().ensure(); const batch = 'c' + uid(), made = [];
      for (const s of strokes) {
        let pts = s.svg_path ? pathPoints(s.svg_path) : (s.points || []).map(p => Array.isArray(p) ? p : [p.x, p.y]);
        pts = pts.filter(p => isFinite(p[0]) && isFinite(p[1])).map(([x, y]) => [x + origin_x, y + origin_y]); if (!pts.length) continue;
        made.push(inkStroke(pts, s.color || color, s.width || width, batch));
      }
      if (!made.length) throw new Error('No points to draw. Give strokes as points [[x,y],...] or svg_path.');
      A.txn(() => { A.page.strokes = A.page.strokes.concat(made); });
      const bb = made.reduce((r, s) => [Math.min(r[0], s.bb[0]), Math.min(r[1], s.bb[1]), Math.max(r[2], s.bb[2]), Math.max(r[3], s.bb[3])], [1e9, 1e9, -1e9, -1e9]); show(...bb);
      for (const st of made) {   // drawn stroke by stroke, as if by pen
        const full = st.pts, n = full.length / 4, steps = Math.min(14, Math.max(3, Math.ceil(n / 12)));
        for (let k = 1; k <= steps; k++) { st.pts = full.slice(0, Math.max(4, Math.round(n * k / steps)) * 4); A.redraw(); await sleep(16); }
        st.pts = full; Brush.bounds(st);
      }
      A.redraw(); return { ok: true, strokes: made.length };
    },
    async add_comment({ text, box_id, quote, x, y, item_ids }) {
      R().ensure(); busy('Claude is commenting…'); const c = { id: 'c' + uid(), by: CL, at: Date.now(), text: String(text || ''), replies: [], done: false };
      if (box_id) {
        const o = objById(box_id), b = bodyOf(box_id); if (!o || !b) throw new Error('No text box with that id.');
        const r = quote ? R().rangeOf(b, quote, 0) : null; if (quote && !r) throw new Error('The quoted text was not found in that box.');
        if (r) { const before = b.innerHTML, w = document.createElement('span'); w.className = 'cmt'; w.dataset.c = c.id; try { r.surroundContents(w); } catch (_) { w.append(r.extractContents()); r.insertNode(w); } o.html = b.innerHTML; const after = o.html; A.pushUndo(() => { o.html = before; A.rebuildObj(o); }, () => { o.html = after; A.rebuildObj(o); }); c.quote = quote.slice(0, 140); }
        c.obj = o.id; if (!r) { const q = A.objRect(o); c.x = q[2] + 10; c.y = q[1]; c.on = [o.id]; delete c.obj; }
      } else if (item_ids && item_ids.length) { const q = A.itemsRect(item_ids); if (!q) throw new Error('None of those items are on the page.'); c.on = item_ids.slice(); c.x = q[2]; c.y = q[1]; } else { const p = x == null || y == null ? spot(10, 10) : [x, y]; c.x = p[0]; c.y = p[1]; }
      const before = A.page.comments || []; A.page.comments = before.concat(c); const after = A.page.comments; A.pushUndo(() => { A.page.comments = before; A.Review.refresh(); }, () => { A.page.comments = after; A.Review.refresh(); });
      A.dirty(); A.Review.refresh(); A.Review.pins(); return { ok: true, id: c.id };
    },
    async delete_items({ ids = [] }) {
      busy('Claude is tidying up…'); const set = new Set(ids), gone = [];
      A.txn(() => {
        for (const [k, arr] of [['objs', A.page.objs], ['shapes', A.page.shapes || []], ['strokes', A.page.strokes], ['conns', A.page.conns || []]]) for (const it of arr) if (set.has(it.id) && it.id !== 'title') {
          if (it.pend && it.by === CL) continue;   // Claude's own unaccepted work just goes (below)
          gone.push([k, JSON.parse(JSON.stringify(it))]);
        }
        const mine = it => set.has(it.id) && it.id !== 'title';
        A.page.objs = A.page.objs.filter(o => !mine(o)); A.page.shapes = (A.page.shapes || []).filter(o => !mine(o)); A.page.strokes = A.page.strokes.filter(o => !mine(o)); A.page.conns = (A.page.conns || []).filter(o => !mine(o) && !set.has(o.a.id) && !set.has(o.b.id));
        if (gone.length) { const L = { objs: 'a text box or item', shapes: 'a shape', strokes: 'ink', conns: 'a connector' }; A.page.cdel = (A.page.cdel || []).concat({ id: uid(), by: CL, at: Date.now(), items: gone, label: gone.length === 1 ? L[gone[0][0]] : gone.length + ' items' }); }
      });
      A.Review.refresh(); return { ok: true, removed: ids.length, note: 'Removals by Claude are listed in Review; the user can bring them back.' };
    },
    async move_items({ ids = [], dx = 0, dy = 0 }) {
      busy('Claude is arranging…'); const set = new Set(ids);
      A.txn(() => { for (const o of A.page.objs) if (set.has(o.id)) { o.x += dx; o.y += dy; } for (const s of A.page.shapes || []) if (set.has(s.id)) { s.x += dx; s.y += dy; } for (const st of A.page.strokes) if (set.has(st.id)) { for (let i = 0; i < st.pts.length; i += 4) { st.pts[i] += dx; st.pts[i + 1] += dy; } Brush.bounds(st); } });
      return { ok: true };
    },
    async create_page({ title, markdown, parent_id }) {
      busy('Claude is making a page…'); const parent = parent_id ? A.find(parent_id) && A.find(parent_id).node : null, n = A.addPage(parent, title || 'Untitled page');
      await A.select(n.id); await sleep(200);
      if (markdown) await T.add_text_box({ markdown, x: 60, y: 120 });
      return { ok: true, page_id: n.id };
    }
  };

  // ---------- the line to the Claude app ----------
  if (window.inkNative && inkNative.onClaudeCall) inkNative.onClaudeCall(async ({ id, tool, args }) => {
    let result;
    try { if (!A.page) throw new Error('InkNote is still starting.'); const f = T[tool]; if (!f) throw new Error('Unknown tool ' + tool); busy(); result = { result: await f(args || {}) }; }
    catch (e) { result = { error: String(e && e.message || e) }; }
    inkNative.claudeReply(id, result);
  });
  A.Claude = { tools: T, mdToHtml, toMd, busy, selection: () => selText && objById(selText.id) ? selText : null, clearSelection: () => { selText = null; } };

  // ---------- connecting the Claude app ----------
  A.connectClaude = async () => {
    if (!window.inkNative || !inkNative.claudeConnect) return A.toast('Connecting Claude works in the InkNote app.');
    const r = await inkNative.claudeConnect();
    if (!r || r.error) return A.toast('Could not set up the Claude connection: ' + (r && r.error || 'unknown problem'));
    const d = document.createElement('div'); d.className = 'dlg';
    d.innerHTML = '<div class="dcard clhelp"><h3><i class="cldot"></i> Claude is connected to InkNote</h3><p>InkNote is now listed as a connector in the Claude desktop app. <b>Quit Claude completely</b> (right-click its icon by the clock and choose Quit) and open it again; then you will see <b>inknote</b> under the connectors (the slider icon in the message box).</p>'
      + '<p>Then, in Claude, ask for things like:</p><ul><li>“In InkNote, rewrite the text I selected so it is clearer.”</li><li>“Add a table comparing the three methods on my InkNote page.”</li><li>“Draw a flowchart of this process in InkNote.”</li><li>“Read my InkNote page and add comments where the argument is weak.”</li></ul>'
      + '<p>You watch it happen. Claude’s edits show in Review in Claude’s name, so you can accept or reject each one.</p><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="tbtn pri">Done</button></div></div>';
    d.onclick = e => { if (e.target === d || e.target.classList.contains('pri')) A.gone(d, 'out-dlg', () => d.remove()); }; document.body.append(d);
  };
})();

// ---------- Ask Claude, inside InkNote: a pane where you type what you want and watch Claude do it on the page ----------
(() => {
  const A = App, $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const st = () => A.tree.settings, N = window.inkNative;
  const el = A.claudeEl = document.createElement('div'); el.id = 'clPane'; el.hidden = true;
  el.innerHTML = '<div class="clmsgs"></div><div class="clfoot"><div class="clctx" hidden></div><div class="clin"><textarea rows="1" placeholder="Ask Claude to write, edit, explain, make a table or draw…"></textarea><button class="clsend" title="Send (Enter)"><svg viewBox="0 0 20 20"><path d="M10 16V4M5 9l5-5 5 5"/></svg></button></div><div class="clbar"><button class="clpick" title="Model and effort"><span></span><svg viewBox="0 0 20 20"><path d="M6 8l4 4 4-4"/></svg></button><button class="clusage" title="Usage"><i class="clring"><b></b></i><span></span></button><span class="clhint" title="Shift+Enter for a new line · Esc stops">Enter to send</span></div></div>';
  const msgs = el.querySelector('.clmsgs'), ta = el.querySelector('textarea'), sendB = el.querySelector('.clsend'), ctxEl = el.querySelector('.clctx'), pickB = el.querySelector('.clpick'), useB = el.querySelector('.clusage');
  const SUGG = [['Improve the writing', 'Improve the writing of the selected text: clearer and more concise, same meaning.'], ['Fix spelling and grammar', 'Fix spelling and grammar in the selected text only.'], ['Summarise this page', 'Read this page and add a short summary text box at the top-right of what is in view.'], ['Make a table', 'Turn the key information on this page into a table.'], ['Draw a diagram', 'Draw a flowchart diagram of the process described on this page.'], ['Review my work', 'Read this page and add comments where something is unclear, wrong or could be better.']];
  let chat = null, busy = false, cur = null, reqId = 0;   // chat: { session, page }, cur: the reply being written

  // ---------- the conversation ----------
  const atEnd = () => msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 60, down = force => { if (force || atEnd()) msgs.scrollTop = msgs.scrollHeight; };
  function bubble(kind, html) { const d = document.createElement('div'); d.className = 'clm ' + kind; d.innerHTML = html; msgs.append(d); down(true); return d; }
  const NAMES = { get_context: 'Looking at the page', list_pages: 'Looking through your pages', open_page: 'Opening a page', read_page: 'Reading the page', read_pdf_text: 'Reading the PDF', look: 'Looking at the screen', replace_selection: 'Rewriting your selection', edit_text: 'Editing text', rewrite_text_box: 'Rewriting a text box', append_to_text_box: 'Adding to a text box', add_text_box: 'Writing a text box', add_table: 'Making a table', add_diagram: 'Drawing a diagram', draw: 'Drawing', add_comment: 'Adding a comment', move_items: 'Moving things', delete_items: 'Removing things', create_page: 'Making a page', WebSearch: 'Searching the web', WebFetch: 'Reading a web page' };
  const nice = n => NAMES[String(n).replace(/^mcp__inknote__/, '')] || String(n).replace(/^mcp__\w+__/, '').replace(/_/g, ' ');
  function md(t) {   // Claude's reply, lightly formatted
    return esc(t).replace(/```([\s\S]*?)```/g, (m, c) => '<pre>' + c.replace(/^\w*\n/, '') + '</pre>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|\n)#{1,3} (.*)/g, '$1<b>$2</b>').replace(/(^|\n)[-*] /g, '$1• ').replace(/\n/g, '<br>');
  }
  function textBlock() { if (!cur.text) { cur.text = bubble('ai', ''); cur.raw = ''; } return cur.text; }
  function addText(t) { const b = textBlock(); cur.raw += t; b.innerHTML = md(cur.raw); down(); cur.all = (cur.all || '') + t; cur.view && cur.view.text(cur.all, md); }
  function step(id, name) { if (/^ToolSearch$/.test(name)) return null; cur.text = null; if (cur.all) cur.all += '\n'; const d = bubble('step', '<i class="spin"></i><span>' + esc(nice(name)) + '…</span>'); cur.steps[id] = d; cur.view && cur.view.step(nice(name)); return d; }
  function stepDone(id, err) { const d = cur.steps[id]; if (!d) return; d.classList.add(err ? 'bad' : 'ok'); d.querySelector('i').className = err ? 'x' : 'ok'; const s = d.querySelector('span'); s.textContent = s.textContent.replace(/…$/, ''); }
  function finish(note) {
    busy = false; el.classList.remove('working'); sendB.title = 'Send (Enter)'; sendB.innerHTML = '<svg viewBox="0 0 20 20"><path d="M10 16V4M5 9l5-5 5 5"/></svg>';
    for (const id in (cur && cur.steps) || {}) if (!cur.steps[id].classList.contains('ok') && !cur.steps[id].classList.contains('bad')) stepDone(id, false);
    if (cur && cur.think) cur.think.remove(); if (note) bubble('note', note); const v = cur && cur.view; cur = null; v && v.done(note); A.Review && A.Review.refresh(); showCtx();
  }

  // ---------- what comes back from Claude Code ----------
  N && N.onClaudeEvent && N.onClaudeEvent(({ id, ev }) => {
    if (id === 'install') return installEvent(ev);
    if (!cur || id !== cur.id) return;
    if (cur.think && ev.type !== 'system') { cur.think.remove(); cur.think = null; }
    if (ev.type === 'system' && ev.subtype === 'init') {
      if (ev.session_id) { cur.chat.session = ev.session_id; cur.chat.started = true; }
      const s = (ev.mcp_servers || []).find(x => x.name === 'inknote'); if (s && s.status && s.status !== 'connected') bubble('note warn', 'InkNote’s tools did not start for Claude (' + esc(s.status) + '). Claude can answer, but not change the page.');
    } else if (ev.type === 'stream_event') {
      const e = ev.event || {};
      if (e.type === 'content_block_start' && e.content_block && e.content_block.type === 'tool_use') step(e.content_block.id, e.content_block.name);
      else if (e.type === 'content_block_delta' && e.delta && e.delta.type === 'text_delta') { cur.partial = true; addText(e.delta.text); }
      else if (e.type === 'content_block_start' && e.content_block && e.content_block.type === 'thinking') { if (!cur.think) cur.think = bubble('step thinking', '<i class="spin"></i><span>Thinking…</span>'); }
      else if (e.type === 'message_start') { cur.text = null; cur.partial = false; }
    } else if (ev.type === 'assistant' && ev.message) {
      for (const b of ev.message.content || []) { if (b.type === 'text' && !cur.partial) addText(b.text); if (b.type === 'tool_use' && !cur.steps[b.id]) step(b.id, b.name); }
    } else if (ev.type === 'user' && ev.message) {
      for (const b of ev.message.content || []) if (b.type === 'tool_result') stepDone(b.tool_use_id, b.is_error);
    } else if (ev.type === 'result') {
      cur.gotResult = true; if (ev.session_id) cur.chat.session = ev.session_id;
      count(ev);
      if (ev.is_error || (ev.subtype && ev.subtype !== 'success')) { const t = String(ev.result || ev.subtype || ''); if (/log ?in|auth|api key|credential|401|unauthor/i.test(t)) return signIn(t), finish(); finish('Claude stopped: ' + esc(t.slice(0, 300))); }
      else finish();
    } else if (ev.type === 'inknote_exit') {
      if (cur.gotResult) return; const t = String(ev.stderr || '');
      if (cur.stopped) return finish('Stopped.');
      if (/log ?in|auth|api key|credential|401|unauthor|not logged/i.test(t)) { signIn(t); return finish(); }
      if (/session.*(not found|no conversation)|No conversation found/i.test(t)) { cur.chat.session = crypto.randomUUID(); cur.chat.started = false; return finish('That conversation could not be continued; your next message starts a new one.'); }
      finish(ev.code === 0 ? '' : 'Claude stopped unexpectedly.' + (t ? '<br><small>' + esc(t.trim().split('\n').slice(-3).join(' ')).slice(0, 400) + '</small>' : ''));
    }
  });

  // ---------- first-time setup cards ----------
  function card(html, buttons) {
    const d = bubble('setup', html), row = document.createElement('div'); row.className = 'row';
    for (const [t, fn, pri] of buttons) { const b = document.createElement('button'); b.className = 'tbtn' + (pri ? ' pri' : ''); b.textContent = t; b.onclick = fn; row.append(b); } d.append(row); return d;
  }
  let inst = null;   // the install card while Claude Code is being installed
  function needInstall() {
    const c = card('<b>One-time setup</b><p>To work with Claude inside InkNote, your PC needs <b>Claude Code</b>, a free helper from Anthropic that signs in with your Claude account (no extra cost). Press Install and keep InkNote open; it takes a minute or two.</p><div class="clprog" hidden><i class="spin"></i><span>Installing…</span><small></small></div>',
      [['Install Claude Code', () => install(c), true], ['Check again', () => check()]]);
    if (A.claudeView) A.claudeView.done('Claude Code needs a one-time setup. Open the Claude pane (Ctrl+J) to install it.', true);
  }
  async function install(c) {
    const pr = c.querySelector('.clprog'), btns = c.querySelectorAll('button'); btns.forEach(b => b.disabled = true); pr.hidden = false;
    inst = { c, pr, t0: Date.now(), tick: setInterval(() => { const s = Math.round((Date.now() - inst.t0) / 1000); pr.querySelector('span').textContent = 'Downloading and installing Claude Code… ' + (s >= 60 ? Math.floor(s / 60) + ' min ' : '') + (s % 60) + ' s'; }, 1000) };
    const r = await N.claudeInstall(); if (r && r.error) { installEvent({ type: 'install_done', code: 1, found: false, error: r.error }); }
  }
  function installEvent(ev) {
    if (!inst) return;
    if (ev.type === 'install_log') { const sm = inst.pr.querySelector('small'); sm.textContent = ev.line.slice(0, 160); return; }
    if (ev.type === 'install_done') {
      clearInterval(inst.tick); const { c, pr } = inst; inst = null; c.querySelectorAll('button').forEach(b => b.disabled = false);
      if (ev.found) { pr.innerHTML = '<i class="ok"></i><span>Claude Code is installed.</span>'; c.querySelector('.row').remove(); signIn(); }
      else { pr.innerHTML = '<i class="x"></i><span>The install did not finish.</span><small></small>'; pr.querySelector('small').textContent = String(ev.error || 'Check your internet connection and try again. If it keeps failing, use Install in a window.'); const b = document.createElement('button'); b.className = 'tbtn'; b.textContent = 'Install in a window'; b.onclick = () => N.claudeSetup('install'); c.querySelector('.row').append(b); }
    }
  }
  async function check() { const s = await N.claudeStatus(); if (s.found) { bubble('note', 'Claude Code is installed (' + esc(s.version || 'ready') + '). Now sign in once.'); signIn(); } else A.toast('Not found yet.'); }
  function signIn(why) {
    const c = card('<b>Sign in to Claude (once)</b><ol><li>Press <b>Sign in</b>: a window opens.</li><li>Press Enter to pick a look, then choose <b>Claude account with subscription</b>.</li><li>Your browser opens: sign in and press <b>Authorize</b>.</li><li>When the window says the login worked, close it and press <b>Check sign-in</b> here.</li></ol>' + (why ? '<small>' + esc(String(why).slice(0, 200)) + '</small>' : '') + '<div class="clprog" hidden><i class="spin"></i><span>Checking…</span></div>',
      [['Sign in', () => N.claudeSetup('login'), true], ['Check sign-in', async () => {
        const pr = c.querySelector('.clprog'); pr.hidden = false; pr.innerHTML = '<i class="spin"></i><span>Checking with Claude…</span>'; const r = await N.claudeTest();
        if (r && r.ok) { pr.innerHTML = '<i class="ok"></i><span>Signed in. You can ask Claude now.</span>'; c.querySelector('.row').remove(); ta.focus(); }
        else { pr.innerHTML = '<i class="x"></i><span>Not signed in yet.</span><small></small>'; pr.querySelector('small').textContent = r && r.error === 'missing' ? 'Claude Code is not installed.' : String(r && r.error || ''); }
      }]]);
    if (A.claudeView) A.claudeView.done('Claude needs you to sign in once. Open the Claude pane (Ctrl+J).', true);
  }

  // ---------- asking ----------
  const pageInfo = () => { const m = A.curPageMeta(); return 'page "' + (m.title || 'Untitled page') + '"' + (A.page.doc ? ' (a ' + (A.page.doc.sheets.some(s => s.file) ? 'PDF' : 'document') + ')' : ''); };
  function selection() { const s = A.Claude.selection && A.Claude.selection(); return s && s.text && s.text.trim() ? s : null; }
  function items() {   // the things selected on the page: boxes, tables, pictures, shapes, ink
    const ids = new Set(); if (!A.page) return [];
    if (A.sel) { A.sel.objs.forEach(o => ids.add(o.id)); A.sel.shapes.forEach(x => ids.add(x)); A.sel.ids.forEach(x => ids.add(x)); }
    if (A.selObj && A.selObj.id !== 'title') ids.add(A.selObj.id);
    try { if (A.tool === 'shape' && typeof Shapes !== 'undefined') Shapes.selected().forEach(x => ids.add(x.id)); } catch (e) { }
    return [...ids].filter(id => id !== 'title' && A.page.objs.some(o => o.id === id) || (A.page.shapes || []).some(x => x.id === id) || A.page.strokes.some(x => x.id === id));
  }
  const KIND = { text: ['text box', 'text boxes'], table: ['table', 'tables'], image: ['picture', 'pictures'], img: ['picture', 'pictures'], picture: ['picture', 'pictures'], code: ['code block', 'code blocks'], math: ['equation', 'equations'], file: ['file', 'files'], link: ['link', 'links'] };
  function describe(ids) {   // "2 shapes, 1 picture"
    const n = new Map(), add = k => n.set(k, (n.get(k) || 0) + 1);
    for (const id of ids) {
      const o = A.page.objs.find(x => x.id === id);
      if (o) { add(KIND[o.type] ? o.type : '_' + o.type); continue; }
      const sh = (A.page.shapes || []).find(x => x.id === id);
      if (sh) { add('shape'); continue; }
      add('ink');
    }
    const word = (k, c) => k === 'shape' ? (c > 1 ? 'shapes' : 'shape') : k === 'ink' ? (c > 1 ? 'ink strokes' : 'ink stroke') : k[0] === '_' ? k.slice(1) + (c > 1 ? 's' : '') : KIND[k][c > 1 ? 1 : 0];
    return [...n].map(([k, c]) => c + ' ' + word(k, c)).join(', ');
  }
  let skipSig = '', lastSig = null;
  const sigOf = () => { const s = selection(), it = items(); return s ? 't:' + s.id + ':' + s.text : it.length ? 'i:' + it.join(',') : ''; };
  function context() {   // what the next message is about
    const s = selection(); if (s) return { text: s };
    const it = items(); if (it.length && sigOf() !== skipSig) return { items: it };
    return null;
  }
  function showCtx() {
    const c = context(); lastSig = sigOf(); ctxEl.hidden = !c; if (!c) return;
    ctxEl.innerHTML = '<span>Selected</span><q></q><button title="Don’t use the selection">×</button>';
    ctxEl.querySelector('q').textContent = c.text ? (c.text.text.length > 90 ? c.text.text.slice(0, 90) + '…' : c.text.text) : describe(c.items);
    ctxEl.classList.toggle('items', !c.text);
    ctxEl.querySelector('button').onclick = () => { if (c.text) A.Claude.clearSelection(); else skipSig = sigOf(); showCtx(); };
  }
  setInterval(() => { if (!el.hidden && el.isConnected && el.offsetParent !== null && sigOf() !== lastSig) showCtx(); }, 300);   // follows what you select on the page
  function itemsInfo(ids) {   // the selected things, described for Claude
    const out = [];
    for (const id of ids) {
      const o = A.page.objs.find(x => x.id === id), sh = (A.page.shapes || []).find(x => x.id === id), stc = A.page.strokes.find(x => x.id === id);
      if (o) { const b = A.objEl(o.id) && A.objEl(o.id).querySelector('.body'); out.push(o.type + ' ' + o.id + (b ? ' («' + A.Claude.toMd(b).slice(0, 300) + '»)' : '')); }
      else if (sh) out.push('shape ' + sh.id + ' (' + sh.t + ', «' + (sh.text || '') + '»)');
      else if (stc) out.push('ink stroke ' + stc.id);
    }
    const ink = out.filter(x => x.startsWith('ink')), rest = out.filter(x => !x.startsWith('ink'));
    return rest.concat(ink.length ? [ink.length + ' ink strokes (ids: ' + ink.slice(0, 40).map(x => x.slice(11)).join(', ') + (ink.length > 40 ? ', …' : '') + '; use look to see them)'] : []).join('; ');
  }
  async function ask(text, opts = {}) {
    text = String(text || '').trim(); if (!text || busy) return;
    if (!N || !N.claudeAsk) return bubble('note', 'Asking Claude works in the InkNote app.');
    empty(false);
    if (!opts.items && !opts.noSel && !opts.chat) { const c = context(); if (c && c.items) opts = Object.assign({}, opts, { items: c.items }); }
    const s = (opts.items && opts.items.length) || opts.noSel ? null : selection();
    if (!opts.chat && (!chat || chat.page !== A.page.id || !chat.started)) chat = { session: crypto.randomUUID(), page: A.page.id, started: false };
    const ch = opts.chat || chat, first = !ch.started; if (!ch.session) ch.session = crypto.randomUUID();
    if (opts.chat) bubble('note', 'From a comment thread on the page');
    bubble('me', esc(text).replace(/\n/g, '<br>') + (s ? '<div class="clq">“' + esc(s.text.length > 160 ? s.text.slice(0, 160) + '…' : s.text) + '”</div>' : ''));
    const lines = [];
    if (first) lines.push('You are Claude, working inside the user’s InkNote app (a note app with an infinite canvas: text boxes, ink, tables, diagrams, PDFs). The user is watching the page while you work. Do the work directly on the page with the inknote tools (start with get_context; look lets you see handwriting and drawings). Everything you change is shown to the user as your tracked changes, which they can accept or reject. When the user asks to change something that is already on the page (a text box, table or shape), change that same item in place: edit_text or replace_selection for a few words, rewrite_text_box for bigger rewrites (it keeps the box and changes only what differs), edit_table for tables, edit_shapes for diagram shapes. Never delete an item and add a new one to change it. Only add new items when the user asks for something new, and put them in free space. Keep your chat replies short: say what you did in a sentence or two. Answer questions in the chat when no change to the page is wanted.');
    lines.push('[InkNote: the open ' + pageInfo() + (s ? '. The user has selected this text in text box ' + s.id + ': «' + s.text + '». If the request is about “this”, it means the selection; use replace_selection to change it.' : '') + (opts.items && opts.items.length ? '. The user has selected these items and the request is about them: ' + itemsInfo(opts.items) + '. Change them in place (edit_text / rewrite_text_box for text boxes, edit_table for tables, edit_shapes for shapes, move_items to arrange) and put anything new next to them.' : '') + ']');
    if (opts.items && opts.items.length) bubble('note', 'About ' + opts.items.length + ' selected item' + (opts.items.length > 1 ? 's' : ''));
    if (opts.context) lines.push(opts.context);
    lines.push(text);
    busy = true; el.classList.add('working'); sendB.title = 'Stop'; sendB.innerHTML = '<svg viewBox="0 0 20 20"><rect x="5.5" y="5.5" width="9" height="9" rx="1.5"/></svg>';
    cur = { id: ++reqId, chat: ch, steps: {}, text: null, view: opts.view || null, think: bubble('step thinking', '<i class="spin"></i><span>Claude is starting…</span>') }; A.claudeView = opts.view || null;
    A.Claude.busy && A.Claude.busy('Claude is working…');
    cur.model = st().claudeModel || ''; cur.t0 = Date.now();
    const r = await N.claudeAsk({ id: cur.id, prompt: lines.join('\n\n'), model: st().claudeModel || '', effort: st().claudeEffort || '', session: ch.started ? null : ch.session, resume: ch.started ? ch.session : null });
    if (r && r.error === 'missing') { finish(); needInstall(); }
    else if (r && r.error) finish('Could not start Claude: ' + esc(r.error));
  }
  function stop() { if (!busy || !cur) return; cur.stopped = true; N.claudeStop(); }
  sendB.onclick = () => busy ? stop() : (ask(ta.value), ta.value = '', grow());
  const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(160, ta.scrollHeight) + 'px'; };
  ta.addEventListener('input', grow);
  ta.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendB.click(); } if (e.key === 'Escape' && busy) stop(); });
  ta.addEventListener('focus', showCtx); document.addEventListener('selectionchange', () => { if (!el.hidden) setTimeout(showCtx, 0); });
  // ---------- model and effort ----------
  const MODELS = [['', 'Default', 'Whatever Claude Code uses for your plan'], ['claude-opus-5-5', 'Opus 5.5', 'Most capable, for hard work'], ['claude-sonnet-5-5', 'Sonnet 5.5', 'Fast and smart, for most tasks'],
    ['claude-haiku-5-5', 'Haiku 5.5', 'Fastest, for quick edits'], ['claude-fable-5-2', 'Fable 5.2', 'Mythos tier, if your plan includes it']];
  const OLD = { opus: 'Opus (latest)', sonnet: 'Sonnet (latest)', haiku: 'Haiku (latest)' };
  const EFFORTS = [['', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['xhigh', 'Extra high'], ['max', 'Max']];
  const modelName = v => { const m = MODELS.find(x => x[0] === v); return m ? m[1] : OLD[v] || v; };
  function showPick() { const e = EFFORTS.find(x => x[0] === (st().claudeEffort || '')) || EFFORTS[0]; pickB.firstChild.textContent = modelName(st().claudeModel || '') + (e[0] ? ' · ' + e[1] : ''); }
  let pop = null;
  function closePop() { if (pop) { pop.remove(); pop = null; document.removeEventListener('pointerdown', popAway, true); } }
  function popAway(e) { if (pop && !pop.contains(e.target) && !e.target.closest('.clpick,.clusage')) closePop(); }
  function openPop(btn, build) {
    const was = pop && pop.dataset.for === btn.className; closePop(); if (was) return;
    pop = document.createElement('div'); pop.className = 'clpop'; pop.dataset.for = btn.className; build(pop); document.body.append(pop);
    const r = btn.getBoundingClientRect(); pop.style.left = Math.max(8, Math.min(innerWidth - pop.offsetWidth - 8, r.left)) + 'px'; pop.style.top = Math.max(8, r.top - pop.offsetHeight - 8) + 'px';
    document.addEventListener('pointerdown', popAway, true);
  }
  pickB.onclick = () => openPop(pickB, p => {
    const cm = st().claudeModel || '', ce = st().claudeEffort || '';
    p.innerHTML = '<h5>Model</h5><div class="clopts"></div><div class="clother"><input placeholder="Other model id, e.g. claude-opus-5-5" spellcheck="false"><button class="tbtn">Use</button></div><h5>Effort</h5><div class="cleff"></div><p class="clnote">Higher effort thinks longer and uses more of your plan.</p>';
    const box = p.querySelector('.clopts'), list = MODELS.slice(); if (cm && !MODELS.some(m => m[0] === cm)) list.push([cm, modelName(cm), 'Your own choice']);
    for (const [v, n, d] of list) { const b = document.createElement('button'); b.className = 'clopt' + (v === cm ? ' on' : ''); b.innerHTML = '<b></b><small></small><i></i>'; b.querySelector('b').textContent = n; b.querySelector('small').textContent = d; b.onclick = () => { st().claudeModel = v; A.dirty(); showPick(); closePop(); }; box.append(b); }
    const inp = p.querySelector('.clother input'); inp.value = cm && !MODELS.some(m => m[0] === cm) ? cm : '';
    const use = () => { const v = inp.value.trim(); if (!v) return; st().claudeModel = v; A.dirty(); showPick(); closePop(); };
    p.querySelector('.clother button').onclick = use; inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') use(); if (e.key === 'Escape') closePop(); };
    const eff = p.querySelector('.cleff');
    for (const [v, n] of EFFORTS) { const b = document.createElement('button'); b.className = v === ce ? 'on' : ''; b.textContent = n; b.onclick = () => { st().claudeEffort = v; A.dirty(); showPick(); eff.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); }; eff.append(b); }
  });

  // ---------- usage: the plan limits (as in the Claude app) and the tokens InkNote used ----------
  const day = (t = Date.now()) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const fmtN = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'k' : String(n || 0);
  function count(ev) {
    const u = ev.usage || {}, n = (u.input_tokens || 0) + (u.output_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
    if (!n) return;
    const s = st(); s.claudeTok = s.claudeTok || {}; const k = day(); s.claudeTok[k] = (s.claudeTok[k] || 0) + n;
    for (const d of Object.keys(s.claudeTok)) if (Date.now() - new Date(d + 'T00:00').getTime() > 62 * 864e5) delete s.claudeTok[d];
    if (cur && cur.chat) cur.chat.tok = (cur.chat.tok || 0) + n; A.dirty();
    const models = Object.keys(ev.modelUsage || {}).map(m => modelName(m.replace(/\[.*\]$/, '')));
    bubble('meta', fmtN(n) + ' tokens' + (models.length ? ' · ' + esc(models.join(', ')) : cur && cur.model ? ' · ' + esc(modelName(cur.model)) : '') + (cur && cur.t0 ? ' · ' + Math.max(1, Math.round((Date.now() - cur.t0) / 1000)) + ' s' : ''));
    setTimeout(loadUsage, 1500);
  }
  const sumDays = n => { const t = st().claudeTok || {}; let s = 0; for (let i = 0; i < n; i++) s += t[day(Date.now() - i * 864e5)] || 0; return s; };
  let usage = null, usageAt = 0, usageErr = null;
  async function loadUsage() {
    if (!N || !N.claudeUsage) return;
    const r = await N.claudeUsage(); if (r && r.ok) { usage = r.data; usageAt = r.at; usageErr = null; } else usageErr = r && r.error || 'unknown';
    showUsage(); if (pop && pop.dataset.for === useB.className) { closePop(); useB.click(); }
  }
  const pct = w => w && typeof w.utilization === 'number' ? Math.max(0, Math.min(100, w.utilization)) : null;
  function showUsage() {
    const p = usage ? pct(usage.five_hour) : null, ring = useB.querySelector('.clring');
    useB.querySelector('span').textContent = p == null ? fmtN(sumDays(1)) : Math.round(p) + '%';
    ring.style.setProperty('--u', (p == null ? 0 : p) + '%'); ring.classList.toggle('hot', p != null && p >= 80);
    useB.title = p == null ? 'Tokens InkNote used today. Click for more.' : 'Current session: ' + Math.round(p) + '% used. Click for more.';
  }
  function resetIn(iso) {
    if (!iso) return ''; const t = new Date(iso).getTime(), ms = t - Date.now(); if (!(ms > 0)) return 'Resets soon';
    if (ms < 864e5) { const h = Math.floor(ms / 36e5), m = Math.round((ms % 36e5) / 6e4); return 'Resets in ' + (h ? h + ' h ' : '') + m + ' min'; }
    return 'Resets ' + new Date(t).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  }
  useB.onclick = () => openPop(useB, p => {
    let h = '<h5>Plan usage limits</h5>';
    const row = (name, w) => { const v = pct(w); if (v == null) return ''; return '<div class="clurow"><div class="clulab"><span>' + name + '</span><b>' + Math.round(v) + '% used</b></div><div class="clubar' + (v >= 80 ? ' hot' : '') + '"><i style="width:' + v + '%"></i></div><small>' + resetIn(w.resets_at) + '</small></div>'; };
    if (usage) {
      h += row('Current session', usage.five_hour) + row('Weekly · all models', usage.seven_day) + row('Weekly · Opus', usage.seven_day_opus) + row('Weekly · Sonnet', usage.seven_day_sonnet);
      h += '<p class="clnote">Updated ' + (Date.now() - usageAt < 60e3 ? 'just now' : new Date(usageAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })) + ' · <a href="#" class="clref">Refresh</a></p>';
    } else h += '<p class="clnote">' + (usageErr === 'nologin' ? 'Sign in to Claude in this pane first.' : usageErr === 'expired' ? 'Ask Claude something once (that renews the sign-in), then refresh.' : usageErr ? 'Not available right now. ' : 'Loading… ') + ' <a href="#" class="clref">Refresh</a></p>';
    const conv = chat && chat.tok || 0;
    h += '<h5>Used in InkNote</h5><div class="cltok"><span>This conversation</span><b>' + fmtN(conv) + '</b><span>Today</span><b>' + fmtN(sumDays(1)) + '</b><span>Last 7 days</span><b>' + fmtN(sumDays(7)) + '</b><span>Last 30 days</span><b>' + fmtN(sumDays(30)) + '</b></div><p class="clnote">Tokens, counting everything Claude read and wrote, including cached text.</p>';
    p.innerHTML = h; p.querySelectorAll('.clref').forEach(a => a.onclick = e => { e.preventDefault(); a.textContent = 'Refreshing…'; loadUsage(); });
  });
  function empty(on) {
    const e = msgs.querySelector('.clempty'); if (!on) { e && e.remove(); return; }
    if (e || msgs.children.length) return;
    const d = document.createElement('div'); d.className = 'clempty'; d.innerHTML = '<div class="cllogo"><i class="cldot"></i></div><b>Ask Claude</b><p>Select some text or just describe what you want. Claude works right on the page while you watch, and everything it changes shows in Review as Claude’s changes.</p><div class="clsug"></div>';
    for (const [t, p] of SUGG) { const b = document.createElement('button'); b.textContent = t; b.onclick = () => ask(p); d.querySelector('.clsug').append(b); }
    msgs.append(d);
  }
  function newChat() { if (busy) stop(); chat = null; msgs.innerHTML = ''; empty(true); ta.focus(); }
  A.Claude.ask = ask; A.Claude.stop = stop; A.Claude.isBusy = () => busy; A.Claude.md = md;
  A.askClaude = (prompt) => {
    if (A.Panes && !A.Panes.visible('claude')) A.Panes.toggle('claude', true);
    showPick(); empty(true); showCtx(); setTimeout(() => { ta.focus(); grow(); }, 80); if (Date.now() - usageAt > 60e3) loadUsage();
    if (prompt) ask(prompt);
  };
  (A.paneHooks = A.paneHooks || []).push(() => { if (A.Panes && A.Panes.visible('claude')) { empty(true); showCtx(); } });
  const ready = A.onReady; A.onReady = () => {
    ready && ready();
    if (A.Panes && A.Panes.extra) { const b = document.createElement('button'); b.className = 'pbtn'; b.textContent = '+'; b.title = 'New conversation'; b.onclick = newChat; A.Panes.extra('claude', b); }
    showPick(); showUsage(); setTimeout(loadUsage, 4000); setInterval(() => { if (!el.hidden && el.offsetParent !== null) loadUsage(); }, 5 * 60e3);
  };
})();

