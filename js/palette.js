// Search everything (Ctrl+K): every tool and command with its shortcut, toolbar buttons, settings, pens, pages, and what is
// on the open page (text, tables, shapes, comments, PDF pages and bookmarks). Type a few letters; the best matches come
// first. Enter runs or opens the result. Start with > for tools only, # for pages, @ for things on this page.
// Also: animations (lively, calm, off) for the whole app.
(() => {
  const A = App, $ = s => document.querySelector(s), st = () => A.tree.settings;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const KIND = { tool: 'Tools and commands', setting: 'Settings', ribbon: 'Toolbar', pen: 'Pens', page: 'Pages', item: 'On this page' };
  const GLYPH = { page: 'M5 2h7l4 4v12H5zM12 2v4h4', item: 'M3 4h14v12H3zM6 8h8M6 11h6', setting: 'M10 7a3 3 0 110 6 3 3 0 010-6zM10 2v2.5M10 15.5V18M2 10h2.5M15.5 10H18M4.3 4.3l1.8 1.8M13.9 13.9l1.8 1.8M4.3 15.7l1.8-1.8M13.9 6.1l1.8-1.8', ribbon: 'M3 4h14v5H3zM6 6.5h2M10 6.5h4', cmt: 'M3.5 4.5h13v9h-7l-4 3v-3h-2z', shape: 'M4 5h7v6H4zM12 11l4 4M14 6a2 2 0 110 4 2 2 0 010-4z', table: 'M3 4h14v12H3zM3 8h14M3 12h14M8 4v12M13 4v12', pdf: 'M5 2h7l4 4v12H5zM12 2v4h4M8 11h5M8 14h5', bmark: 'M6 3h8v14l-4-3-4 3z', tool: 'M4 16l9-9M12 4l4 4-2 2-4-4z' };
  const svg = d => '<svg viewBox="0 0 20 20"><path d="' + d + '"/></svg>';

  // ---------- what can be found ----------
  function sources(only) {
    const out = [], seen = new Set();
    for (const c of A.commands()) { out.push({ kind: 'tool', id: c.id, name: c.name, sub: c.group, key: c.key, run: c.run, icon: A.cmdIcon(c.id) }); seen.add(c.name.toLowerCase()); }
    if (only === 'tools') return out;
    // toolbar buttons that are not a command already
    const tabs = {}; document.querySelectorAll('#tabs button[data-tab]').forEach(b => tabs[b.dataset.tab] = b.textContent.trim());
    document.querySelectorAll('.rp').forEach(p => p.querySelectorAll('button.rb, button.sbtn, button.tbtn, button.sb').forEach(b => {
      if (b.dataset.cmd || b.closest('[hidden]:not(.rp)')) return; const n = ((b.querySelector('span') || {}).textContent || b.title || b.textContent || '').trim().replace(/\s+/g, ' ');
      if (!n || n.length > 40 || seen.has(n.toLowerCase())) return; seen.add(n.toLowerCase());
      const ic = b.querySelector('svg'); out.push({ kind: 'ribbon', name: n, sub: (tabs[p.dataset.panel] || p.dataset.panel) + ' tab', hint: b.title, run: () => b.click(), icon: ic ? ic.outerHTML : svg(GLYPH.ribbon) });
    }));
    // settings
    const sel = (id, label) => { const s = $('#' + id); if (!s) return; for (const o of s.options) out.push({ kind: 'setting', name: label + ': ' + o.textContent, sub: 'Setting', on: s.value === o.value, run: () => { s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); } }); };
    const chk = (id, label) => { const c = $('#' + id); if (c) out.push({ kind: 'setting', name: label, sub: c.checked ? 'On — choose to turn it off' : 'Off — choose to turn it on', on: c.checked, run: () => { c.checked = !c.checked; c.dispatchEvent(new Event('change', { bubbles: true })); A.toast(label + (c.checked ? ' on' : ' off')); } }); };
    sel('setMotion', 'Animations'); sel('setToolbar', 'Toolbar'); sel('setTiles', 'Pane buttons'); sel('setPaneAnim', 'Panes open with'); sel('setWinBtns', 'Window buttons'); sel('bgType', 'Canvas layout'); sel('smoothInk', 'Ink smoothing'); sel('selMove', 'Move boxes'); sel('textDir', 'New text direction'); sel('penFast', 'Pen response');
    chk('setSmooth', 'Smooth scrolling'); chk('setMath', 'Auto-solve handwritten math'); chk('setAuto', 'Smart pen'); chk('setTouch', 'Touch draws'); chk('setShape', 'Hold to straighten'); chk('pgLight', 'White paper'); chk('rbShowCmt', 'Show comments'); chk('rbAuthTip', 'Show who wrote text when hovering'); chk('rbHoverCmt', 'Show comments when hovering');
    out.push({ kind: 'setting', name: 'Show the button beside a selection (Ask Claude, Comment)', sub: st().askChip === true ? 'On' : 'Off', run: () => { st().askChip = st().askChip !== true; A.dirty(); A.toast('Button beside a selection ' + (st().askChip ? 'on' : 'off')); } });
    // pens
    A.tree.pens.forEach((p, i) => out.push({ kind: 'pen', name: p.name, sub: 'Pen · ' + p.size + ' px', dot: A.vc(p.color), run: () => A.ui.pickPen(i) }));
    // pages
    A.walk((n, par, d) => out.push({ kind: 'page', name: n.title || 'Untitled page', sub: par ? 'inside ' + (par.title || 'Untitled page') : 'Page', on: n.id === A.tree.cur, run: () => A.select(n.id), icon: svg(GLYPH.page) }));
    // what is on this page
    if (A.page) {
      const go = (r, sel) => () => { A.centerOn((r[0] + r[2]) / 2, (r[1] + r[3]) / 2, Math.max(r[2] - r[0], r[3] - r[1]) / 8); sel && sel(); flash(r); };
      for (const o of A.page.objs) {
        const el = A.objEl(o.id), body = el && el.querySelector('.body'), txt = o.type === 'code' ? (o.text || '') : el ? el.innerText : '';
        const t = String(txt || '').replace(/\s+/g, ' ').trim(); if (!t && o.type !== 'image') continue;
        out.push({ kind: 'item', name: o.type === 'image' ? 'Picture' : t.slice(0, 90), full: t.slice(0, 600), sub: { text: 'Text box', table: 'Table', code: 'Code box', image: 'Picture', er: 'ER diagram', eq: 'Equation' }[o.type] || o.type, icon: svg(o.type === 'table' ? GLYPH.table : GLYPH.item), run: go(A.objRect(o), () => { A.setTool('type'); A.selectObj(o); }) });
        if (body) void 0;
      }
      for (const sh of A.page.shapes || []) if (sh.text) out.push({ kind: 'item', name: sh.text.replace(/\s+/g, ' ').slice(0, 90), sub: 'Shape', icon: svg(GLYPH.shape), run: go([sh.x, sh.y, sh.x + sh.w, sh.y + sh.h]) });
      for (const c of A.page.comments || []) out.push({ kind: 'item', name: c.text.slice(0, 90) || 'Comment', full: [c.text, ...(c.replies || []).map(r => r.text)].join(' '), sub: 'Comment by ' + A.Review.who(c.by) + (c.done ? ' · resolved' : ''), icon: svg(GLYPH.cmt), run: () => { A.Review.openPane('comments'); const r = c.on && A.itemsRect(c.on); if (r) { A.centerOn((r[0] + r[2]) / 2, (r[1] + r[3]) / 2); setTimeout(() => A.openThread(c), 80); } else if (c.x != null) A.centerOn(c.x, c.y); } });
      const d = A.page.doc;
      if (d) {
        A.sheets().forEach((s, i) => out.push({ kind: 'item', name: 'Page ' + (i + 1), sub: 'PDF page', icon: svg(GLYPH.pdf), run: () => A.goSheet(i) }));
        const walk = (l, depth) => { for (const b of l || []) { out.push({ kind: 'item', name: b.t, sub: 'Bookmark · page ' + (b.i + 1), icon: svg(GLYPH.bmark), run: () => A.goSheet(b.i, b.y) }); walk(b.kids, depth + 1); } };
        walk(d.bm || (d.marks || []).map(m => ({ t: m.name, i: m.i })), 0);
      }
    }
    return out;
  }
  function flash(r) {
    setTimeout(() => {
      const v = $('#viewport').getBoundingClientRect(), k = A.cam.s, f = document.createElement('div'); f.className = 'qsflash';
      Object.assign(f.style, { left: v.left + r[0] * k + A.cam.x - 6 + 'px', top: v.top + r[1] * k + A.cam.y - 6 + 'px', width: (r[2] - r[0]) * k + 12 + 'px', height: (r[3] - r[1]) * k + 12 + 'px' });
      document.body.append(f); setTimeout(() => f.remove(), 1400);
    }, 260);
  }

  // ---------- matching: whole words first, then starts of words, then letters in order ----------
  function score(q, t) {
    t = t.toLowerCase(); if (!q) return { s: 1, m: [] };
    const i = t.indexOf(q);
    if (i >= 0) { const ws = i === 0 || /[\s:·(\-/]/.test(t[i - 1]); return { s: 1000 - i * 2 + (ws ? 300 : 0) + (t.length === q.length ? 500 : 0) - t.length * .5, m: [[i, i + q.length]] }; }
    const words = q.split(/\s+/).filter(Boolean);
    if (words.length > 1 && words.every(w => t.includes(w))) return { s: 600 - t.length * .5, m: words.map(w => { const j = t.indexOf(w); return [j, j + w.length]; }) };
    let j = 0, s = 0, last = -2; const m = [];
    for (const ch of q) { if (ch === ' ') continue; const k = t.indexOf(ch, j); if (k < 0) return null; const ws = k === 0 || /[\s:·(\-/]/.test(t[k - 1]); s += k === last + 1 ? 12 : ws ? 9 : 1; s -= Math.min(6, k - j) * .4; m.push([k, k + 1]); last = k; j = k + 1; }
    return s > q.replace(/ /g, '').length * 3 ? { s: s + 100 - t.length * .3, m } : null;
  }
  const mark = (t, m) => { if (!m || !m.length) return esc(t); let o = '', p = 0; for (const [a, b] of m.slice().sort((x, y) => x[0] - y[0])) { if (a < p) continue; o += esc(t.slice(p, a)) + '<mark>' + esc(t.slice(a, b)) + '</mark>'; p = b; } return o + esc(t.slice(p)); };

  // ---------- the search box ----------
  let box = null;
  function palette(opts = {}) {
    if (box) { close(); if (!opts.pick) return; }
    const d = document.createElement('div'); d.className = 'qs'; box = d;
    d.innerHTML = '<div class="qscard"><div class="qsin">' + svg('M8.5 3.5a5 5 0 110 10 5 5 0 010-10zM12.5 12.5l4 4') + '<input spellcheck="false" placeholder="' + (opts.pick ? 'Find a tool to add' : 'Search tools, settings, pages and what is on this page') + '"><kbd>Esc</kbd></div><div class="qslist"></div><div class="qsfoot">'
      + (opts.pick ? '<span><kbd>Enter</kbd> add</span>' : '<span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>&gt;</kbd> tools</span><span><kbd>#</kbd> pages</span><span><kbd>@</kbd> on this page</span><span class="grow"></span><span>Right-click a tool to change its shortcut or put it on a bar</span>') + '</div></div>';
    const inp = d.querySelector('input'), list = d.querySelector('.qslist');
    let all = sources(opts.only); let rows = [], cur = 0;
    const recent = () => (st().recentQs || []);
    function fill() {
      let q = inp.value.trim().toLowerCase(), want = null;
      if (q[0] === '>') { want = ['tool', 'ribbon']; q = q.slice(1).trim(); } else if (q[0] === '#') { want = ['page']; q = q.slice(1).trim(); } else if (q[0] === '@') { want = ['item']; q = q.slice(1).trim(); }
      let res = [];
      for (const it of all) {
        if (want && !want.includes(it.kind)) continue;
        const a = score(q, it.name), b = !a && q.length > 2 ? score(q, (it.sub || '') + ' ' + (it.full || '') + ' ' + (it.hint || '')) : null; if (!a && !b) continue;
        res.push({ it, s: a ? a.s + (it.kind === 'tool' ? 40 : it.kind === 'item' ? -20 : 0) : b.s * .4, m: a ? a.m : [] });
      }
      if (!q) { const rc = recent(); res = res.filter(r => r.it.kind !== 'item' || want).map(r => { const k = rc.indexOf(r.it.kind + ':' + r.it.name); return Object.assign(r, { s: k >= 0 ? 5000 - k : r.it.kind === 'tool' ? 100 : r.it.kind === 'page' ? 50 : 10 }); }); }
      res.sort((a, b) => b.s - a.s); res = res.slice(0, q ? 60 : 40);
      // group: recent (no query), then by kind in order of the best match of each kind
      list.innerHTML = ''; rows = [];
      const groups = []; const rc = !q ? recent() : [];
      for (const r of res) { const g = !q && rc.includes(r.it.kind + ':' + r.it.name) ? 'Recent' : KIND[r.it.kind]; let G = groups.find(x => x.g === g); if (!G) groups.push(G = { g, l: [] }); G.l.push(r); }
      if (!q) groups.sort((a, b) => (b.g === 'Recent') - (a.g === 'Recent'));
      for (const G of groups) {
        const h = document.createElement('div'); h.className = 'qsh'; h.textContent = G.g; list.append(h);
        for (const r of G.l) {
          const it = r.it, e = document.createElement('div'); e.className = 'qsrow' + (it.on ? ' cur' : ''); e.style.animationDelay = Math.min(rows.length, 14) * 12 + 'ms';
          e.innerHTML = '<span class="qsic">' + (it.dot ? '<i style="background:' + it.dot + '"></i>' : it.icon || svg(GLYPH[it.kind] || GLYPH.tool)) + '</span><span class="qsn"><b>' + mark(it.name, r.m) + '</b><small>' + esc(it.sub || '') + '</small></span>' + (it.on ? '<span class="qson">✓</span>' : '') + (it.kind === 'tool' ? '<kbd class="qsk" title="Click to change the shortcut">' + esc(it.key || 'Set key') + '</kbd>' : '');
          e.onpointermove = () => sel(rows.indexOf(e)); e.onclick = ev => { if (ev.target.closest('.qsk')) return; go(it); };
          const k = e.querySelector('.qsk'); if (k) k.onclick = ev => { ev.stopPropagation(); const q2 = k.getBoundingClientRect(); k.textContent = 'Press keys…'; k.classList.add('wait'); A.quickKey(it.id, q2.right - 250, q2.bottom + 6); const back = setInterval(() => { if (document.querySelector('.qk')) return; clearInterval(back); if (box === d) { const v = inp.value; all = sources(opts.only); fill(); inp.value = v; inp.focus(); } }, 120); };
          if (it.kind === 'tool') e.oncontextmenu = ev => { ev.preventDefault(); A.menu(ev.clientX, ev.clientY, [{ head: it.name }, ['Change its shortcut…', () => A.quickKey(it.id, ev.clientX, ev.clientY)], ['Put it on the tool panel', () => { A.moveItem(it.id, 'dock'); close(); }], ['Put it on a bar of its own', () => { A.moveItem(it.id, 'new'); close(); }]]); };
          list.append(e); rows.push(e); e._it = it;
        }
      }
      if (!rows.length) list.innerHTML = '<div class="qsnone">Nothing matches “' + esc(inp.value) + '”</div>';
      cur = 0; sel(0);
    }
    function sel(i) { if (i < 0 || !rows.length) return; cur = Math.max(0, Math.min(rows.length - 1, i)); rows.forEach((r, k) => r.classList.toggle('on', k === cur)); }
    function go(it) {
      close(); if (opts.pick) return opts.pick(it.id);
      const k = it.kind + ':' + it.name; st().recentQs = [k, ...recent().filter(x => x !== k)].slice(0, 6); A.dirty();
      setTimeout(() => it.run(), 30);
    }
    inp.oninput = fill;
    inp.onkeydown = e => {
      e.stopPropagation();
      if (e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey)) { e.preventDefault(); sel(cur + 1); rows[cur] && rows[cur].scrollIntoView({ block: 'nearest' }); }
      else if (e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey)) { e.preventDefault(); sel(cur - 1); rows[cur] && rows[cur].scrollIntoView({ block: 'nearest' }); }
      else if (e.key === 'Enter') { e.preventDefault(); rows[cur] && go(rows[cur]._it); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); close(); }
    };
    d.onpointerdown = e => { if (e.target === d) close(); };
    document.body.append(d); fill(); inp.focus();
    if (opts.title) inp.placeholder = opts.title + ': type its name';
  }
  function close() { if (!box) return; const b = box; box = null; A.gone(b, 'out-dlg', () => b.remove()); }
  A.palette = palette;
  $('#qsBtn').onclick = () => palette(); $('#qsBtn').onmousedown = e => e.preventDefault();

  // ---------- animations: lively, calm or off ----------
  const motion = () => (A.tree && st().motion) || 'lively';
  function applyMotion() { const m = motion(), B = document.body.classList; B.toggle('motion-lively', m === 'lively'); B.toggle('motion-off', m === 'off'); const s = $('#setMotion'); if (s) s.value = m; }
  $('#setMotion').onchange = e => { st().motion = e.target.value; A.dirty(); applyMotion(); A.toast('Animations: ' + e.target.selectedOptions[0].textContent); };
  A.cycleMotion = () => { const l = ['lively', 'calm', 'off'], m = l[(l.indexOf(motion()) + 1) % 3]; $('#setMotion').value = m; $('#setMotion').onchange({ target: $('#setMotion') }); };
  const ready = A.onReady; A.onReady = () => { ready && ready(); applyMotion(); };
  // a gentle cross-fade when you switch pages (lively only)
  const opened = A.onOpen; A.onOpen = () => { opened && opened(); if (!document.body.classList.contains('motion-lively')) return; const v = $('#viewport'); v.classList.remove('pgin'); void v.offsetWidth; v.classList.add('pgin'); };
})();
