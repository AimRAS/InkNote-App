// Toolbar, page tree, menus, pen gallery, brush settings, diagram and table controls.
(() => {
  const A = App, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const ICONS = {
    undo: 'M7 5L3 9l4 4M3 9h8a5 5 0 010 10H8', redo: 'M13 5l4 4-4 4M17 9H9a5 5 0 000 10h3', type: 'M4 5h12M10 5v11M7 16h6',
    lasso: 'M10 3c4.4 0 8 2.2 8 5s-3.6 5-8 5-8-2.2-8-5 3.6-5 8-5zM6 12.5c-1.5 1-1.5 3 .5 3s2 2-1 3',
    ruler: 'M2.5 7.5h15v5h-15zM5.5 7.5v2.2M8.5 7.5v1.4M11.5 7.5v2.2M14.5 7.5v1.4',
    gap: 'M3 9h14M3 11h14M10 7V2M10 2L8 4M10 2l2 2M10 13v5M10 18l-2-2M10 18l2-2',
    pan: 'M10 2v16M2 10h16M10 2L7.5 4.5M10 2l2.5 2.5M10 18l-2.5-2.5M10 18l2.5-2.5M2 10l2.5-2.5M2 10l2.5 2.5M18 10l-2.5-2.5M18 10l-2.5 2.5',
    sync: 'M16 7.5A6.5 6.5 0 004.6 5.6L3 7.2M3 3.5v3.7h3.7M4 12.5a6.5 6.5 0 0011.4 1.9L17 12.8M17 16.5v-3.7h-3.7',
    camera: 'M3 6.5h3.2L7.8 4.5h4.4l1.6 2H17V16H3zM10 8.6a2.9 2.9 0 110 5.8 2.9 2.9 0 010-5.8z',
    eraser: 'M8 16l-5-5 8-8 6 6-7 7H8zM6 8l6 6M8 16h9', laser: 'M3 17l8.5-8.5M14 2v3.5M18 6h-3.5M17.2 2.8l-2.4 2.4M10 7l3 3', fill: 'M9 3l7 7-6 6a2 2 0 01-2.8 0L3 11.8a2 2 0 010-2.8L9 3zM3.5 11h12M17 13.5c.9 1.3 1.3 2.1 1.3 2.8a1.3 1.3 0 01-2.6 0c0-.7.4-1.5 1.3-2.8M7 1.5l3 3', image: 'M3 4h14v12H3zM3 13l4-4 4 4 2-2 4 4M13 7.5v.01',
    plus: 'M10 4v12M4 10h12', minus: 'M4 10h12', fit: 'M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4',
    export: 'M10 3v10M6 7l4-4 4 4M4 13v4h12v-4', import: 'M10 13V3M6 9l4 4 4-4M4 13v4h12v-4',
    sliders: 'M4 6h12M4 10h12M4 14h12M8 4v4M13 8v4M6 12v4', bullets: 'M7 5h10M7 10h10M7 15h10M3.5 5h.01M3.5 10h.01M3.5 15h.01',
    numbers: 'M8 5h9M8 10h9M8 15h9M3 4l1-1v4M3 13h2l-2 3h2', date: 'M4 5h12v12H4zM4 8h12M7 3v3M13 3v3',
    check: 'M4 4h12v12H4zM7 10l2.2 2.2L13.5 8', clear: 'M5 4h10M10 4v7M4 16l5-5M9 16l-5-5M13 16h4',
    table: 'M3 4h14v12H3zM3 8h14M3 12h14M8 4v12M13 4v12', code: 'M7 6l-4 4 4 4M13 6l4 4-4 4M11 4l-2 12',
    fx: 'M4 16c2 0 2.5-1 3-4l1-5c.5-3 1.5-4 3.5-4M5.5 8.5h5M12 11l5 5.5M17 11l-5 5.5', textsel: 'M7 3.5h6M7 16.5h6M10 3.5v13M3 7.5v5M17 7.5v5', pagesp: 'M3 4h14M6 8h11M6 12h11M9 16h8M3 8v8', link: 'M8.5 11.5a3.2 3.2 0 004.5 0l3-3a3.2 3.2 0 00-4.5-4.5l-1 1M11.5 8.5a3.2 3.2 0 00-4.5 0l-3 3a3.2 3.2 0 004.5 4.5l1-1', xref: 'M3 5h9M3 9h6M3 13h4M12 12.5a2.4 2.4 0 003.4 0l1.6-1.6a2.4 2.4 0 00-3.4-3.4M13.500 10.500a2.400 2.400 0 00-3.400 0l-1.600 1.600a2.400 2.400 0 003.400 3.400', openwith: 'M5 2h7l4 4v12H5zM12 2v4h4M8 13l2 2 3.5-4', layout: 'M3 3h14v14H3zM3 7h14M8 7v10', thumbs: 'M3 3h6v7H3zM11 3h6v7h-6zM3 12h6v5H3zM11 12h6v5h-6z', bmark: 'M5.5 2.5h9v15L10 13.5l-4.5 4z', layers: 'M10 2.5l7.5 3.8L10 10 2.5 6.3 10 2.5zM2.5 10L10 13.8 17.5 10M2.5 13.7L10 17.5l7.5-3.8',
    select: 'M5 3l10 7-4.5 1 2.5 5-2 1-2.5-5L5 15z', trash: 'M4 6h12M8 6V4h4v2M6 6l1 11h6l1-11M9 9v5M11 9v5',
    rvLink: 'M8.5 11.5l3-3M7 9.5l-1.5 1.5a2.5 2.5 0 003.5 3.5L10.5 13M13 10.5l1.5-1.5A2.5 2.5 0 0011 5.5L9.5 7',
    claude: 'M10 2.5v15M2.5 10h15M4.7 4.7l10.6 10.6M15.3 4.7L4.7 15.3',
    save: 'M4 3h9.5L16 5.5V17H4zM7 3v4h6V3M7 17v-5h6v5',
    palette: 'M10 3a7 7 0 100 14c1 0 1.5-.6 1.5-1.4 0-1.2-1-1.3-1-2.3 0-.8.6-1.3 1.5-1.3H14a3 3 0 003-3C17 5.6 13.9 3 10 3zM6.5 10h.01M8 6.8h.01M12 6.8h.01',
    book: 'M3 4.5c2.5-1 5-1 7 .8 2-1.8 4.5-1.8 7-.8v11c-2.5-1-5-1-7 .8-2-1.8-4.5-1.8-7-.8zM10 5.3v11',
    rvTrack: 'M4 15.5l1-3.5 8-8 2.5 2.5-8 8zM12 5l2.5 2.5M3 18h14',
    rvUp: 'M5 12l5-5 5 5', rvDown: 'M5 8l5 5 5-5', rvCheck: 'M4 10.5l4 4 8-9', rvX: 'M5 5l10 10M15 5L5 15',
    rvComment: 'M3.5 4.5h13v9h-7l-4 3v-3h-2zM10 7v4M8 9h4', rvComments: 'M3 4h11v8H8l-3 2.5V12H3zM14 7h3v8h-1.5v2L13 15H8',
    rvHistory: 'M3.5 10a6.5 6.5 0 102-4.7M3 3v3.5h3.5M10 6.5V10l2.5 2', rvSave: 'M5 3h8l3 3v11H4V3zM7 3v4h6M7 17v-5h6v5', rvPerson: 'M10 10a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4zM3.5 17.5c.8-3.3 3.4-5 6.5-5s5.7 1.7 6.5 5', rvPane: 'M3 4h14v12H3zM12 4v12M13.8 7h1.5M13.8 9.5h1.5',
    moon: 'M16 11.5A6.5 6.5 0 018.5 4a6.5 6.5 0 107.5 7.5z', flow: 'M6 3h8v4H6zM10 7v2M10 9l4 3-4 3-4-3zM10 15v2',
    seq: 'M3 3h5v3H3zM12 3h5v3h-5zM5.5 6v11M14.5 6v11M5.5 9h8M12 7.5L14 9l-2 1.5M14.5 14h-8M8 12.5L6 14l2 1.5', swim: 'M3 4h14v12H3zM3 7h14M6 7v9M6 11.5h11',
    keys: 'M2 5h16v10H2zM5 8h.01M8 8h.01M11 8h.01M14 8h.01M6 12h8',
    menu: 'M3 5h14M3 10h14M3 15h14', chev: 'M5 12l5-5 5 5', doc: 'M5 2h7l4 4v12H5zM12 2v4h4M8 10h5M8 13h5',
    pdf: 'M5 2h7l4 4v12H5zM12 2v4h4M7.5 15v-4h1.2a1.2 1.2 0 010 2.4H7.5M12 11v4M12 11h1.6M12 13h1.2', puzzle: 'M4 6h3.5a1.8 1.8 0 113 0H14v3.5a1.8 1.8 0 110 3V16H4z'
  };
  $$('[data-ic]').forEach(i => { i.outerHTML = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="' + ICONS[i.dataset.ic] + '"/></svg>'; });

  let toastT = 0;
  // things leave with a short animation instead of vanishing (A.leave in panes.js; it does nothing extra when motion is reduced)
  const gone = (el, cls, done) => A.leave ? A.leave(el, cls, done) : done();
  A.gone = gone;
  const toast = A.toast = m => { const t = $('#toast'); t.hidden = true; t.classList.remove('out-toast'); void t.offsetWidth; t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => gone(t, 'out-toast', () => t.hidden = true), 3400); };
  const editing = () => { const a = document.activeElement; return !!a && (a.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)); };
  const st = () => A.tree.settings;
  const curTab = () => ($('#tabs button.on') || {}).dataset.tab;

  // ---------- toolbar: tabs, and hiding it to give the page more room ----------
  function showTab(name) {
    if (document.body.classList.contains('rbpanes')) return;   // the toolbar is in panes: nothing switches by itself
    $$('#tabs button[data-tab]').forEach(x => x.classList.toggle('on', x.dataset.tab === name)); $$('.rp').forEach(p => p.hidden = p.dataset.panel !== name); const rb = $('#ribbon'); if (rb) rb.scrollLeft = 0; A.ribbonScrollUpd && setTimeout(A.ribbonScrollUpd, 0); }
  function setRibbon(min) { st().ribbonMin = min; document.body.classList.toggle('rmin', min); document.body.classList.remove('peek'); A.dirty(); }
  $$('#tabs button[data-tab]').forEach(b => {
    // With the toolbar tucked away: hovering a tab slides it out and moving away tucks it again; a click keeps it out until
    // the same tab is clicked again (or you click elsewhere); a double-click pins it open, and a double-click on a pinned
    // toolbar tucks it away.
    b.onclick = e => {
      if (e.detail > 1) return;   // the second click of a double-click: the double-click handles it
      clearTimeout(rbT); const peek = document.body.classList.contains('peek'), same = curTab() === b.dataset.tab;
      if (st().ribbonMin && peek && same && rbBy === 'click') return gone($('#ribbon'), 'out-top', () => document.body.classList.remove('peek'));
      showTab(b.dataset.tab); if (st().ribbonMin) { document.body.classList.add('peek'); rbBy = 'click'; }
    };
    b.onpointerenter = () => {
      if (!st().ribbonMin) return; clearTimeout(rbT);
      if (document.body.classList.contains('peek')) { if (curTab() !== b.dataset.tab) showTab(b.dataset.tab); return; }
      rbT = setTimeout(() => { showTab(b.dataset.tab); document.body.classList.add('peek'); rbBy = 'hover'; }, 220);
    };
    b.onpointerleave = () => { if (!document.body.classList.contains('peek')) clearTimeout(rbT); };
    b.ondblclick = () => setRibbon(!st().ribbonMin);
  });
  let rbT = 0, rbBy = 'click', rbOff = 0;
  // the toolbar slides out exactly under the tabs; when the window is too narrow for a tab, arrows scroll it (so nothing is cut off)
  const tabsB = () => document.documentElement.style.setProperty('--tabsB', Math.round($('#tabs').getBoundingClientRect().bottom) + 'px');
  addEventListener('resize', tabsB); setTimeout(tabsB, 0); new MutationObserver(tabsB).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  {
    const rb = $('#ribbon'), mk = (cls, d, dir) => { const b = document.createElement('button'); b.className = 'rbscroll ' + cls; b.innerHTML = '<svg viewBox="0 0 20 20"><path d="' + d + '"/></svg>'; b.title = 'More tools'; b.onmousedown = e => e.preventDefault(); b.onclick = () => rb.scrollBy({ left: dir * Math.max(200, rb.clientWidth * .6), behavior: 'smooth' }); rb.append(b); return b; };
    const L = mk('l', 'M12 5l-5 5 5 5', -1), Rt = mk('r', 'M8 5l5 5-5 5', 1);
    const upd = () => { const max = rb.scrollWidth - rb.clientWidth; L.classList.toggle('on', rb.scrollLeft > 4); Rt.classList.toggle('on', rb.scrollLeft < max - 4); L.style.left = rb.scrollLeft + 'px'; Rt.style.right = -rb.scrollLeft + 'px'; };
    rb.addEventListener('scroll', upd, { passive: true }); addEventListener('resize', upd); new ResizeObserver(upd).observe(rb); setTimeout(upd, 50);
    rb.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && rb.scrollWidth > rb.clientWidth + 4) { e.preventDefault(); rb.scrollBy({ left: e.deltaY }); } }, { passive: false });
    A.ribbonScrollUpd = upd;
  }
  addEventListener('pointermove', e => {   // a toolbar that slid out on hover tucks itself away once the pointer leaves it
    if (!document.body.classList.contains('peek') || rbBy !== 'hover') return;
    const inside = e.target.closest && e.target.closest('#ribbon,#tabs,.menu,.dpop,#brushPanel,.selpop');
    if (inside) { clearTimeout(rbOff); rbOff = 0; return; }
    if (!rbOff) rbOff = setTimeout(() => { rbOff = 0; if (rbBy === 'hover' && document.body.classList.contains('peek')) gone($('#ribbon'), 'out-top', () => document.body.classList.remove('peek')); }, 450);
  }, true);
  addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('#ribbon')) rbBy = 'click'; }, true);   // working in it keeps it out
  addEventListener('pointerdown', e => { if (document.body.classList.contains('peek') && !e.target.closest('#ribbon,#tabs,.menu,#brushPanel,.selpop')) document.body.classList.remove('peek'); }, true);

  // ---------- side panel: resize and hide ----------
  const nav = $('#nav');
  function applyNav() { A.Panes && A.Panes.layout(); }   // the pages panel is one of the movable panes (panes.js)

  // ---------- menus ----------
  // Items: ['Label', fn, dotColor?] | null (divider) | {head:'Title'} | {sw:[colors], fn, show?} | {row:[['Label', fn], ...]}
  function menu(x, y, items) {
    $$('.menu:not(#slash)').forEach(m => gone(m, 'out-pop', () => m.remove()));
    const m = document.createElement('div'); m.className = 'menu'; m.addEventListener('mousedown', e => e.preventDefault()); m.addEventListener('contextmenu', e => e.preventDefault());
    const btn = (label, fn, cls) => { const b = document.createElement('button'); if (cls) b.className = cls; b.append(label); b.onclick = () => { gone(m, 'out-pop', () => m.remove()); fn(); }; return b; };
    for (const it of items) {
      if (!it) m.append(document.createElement('hr'));
      else if (it.head) { const h = document.createElement('div'); h.className = 'mhead'; h.textContent = it.head; m.append(h); }
      else if (it.sw) { const r = document.createElement('div'); r.className = 'msw'; for (const c of it.sw) { const b = btn('', () => it.fn(c)); b.style.background = c ? (it.show ? it.show(c) : c) : ''; if (!c) { b.className = 'none'; b.title = 'None'; } r.append(b); } m.append(r); }
      else if (it.row) { const r = document.createElement('div'); r.className = 'mrow'; for (const x of it.row) r.append(btn(x[0], x[1])); m.append(r); }
      else { const b = btn(it[0], it[1]); if (it[2]) { const d = document.createElement('span'); d.className = 'dot'; d.style.background = it[2]; b.prepend(d); } m.append(b); }
    }
    document.body.append(m);
    m.style.left = Math.max(4, Math.min(x, innerWidth - m.offsetWidth - 8)) + 'px'; m.style.top = Math.max(4, Math.min(y, innerHeight - m.offsetHeight - 8)) + 'px';
    setTimeout(() => addEventListener('pointerdown', function h(e) { if (!m.contains(e.target)) { gone(m, 'out-pop', () => m.remove()); removeEventListener('pointerdown', h, true); } }, true));
  }
  A.menu = menu;

  // ---------- page tree ----------
  function rename(lb, obj, key, after) {
    const inp = document.createElement('input'); inp.className = 'ren'; inp.value = obj[key] || '';
    lb.textContent = ''; lb.append(inp); inp.focus(); inp.select(); let fin = false;
    const done = ok => { if (fin) return; fin = true; const v = inp.value.trim(); if (ok && v) obj[key] = v; A.saveTree(); renderNav(); after && after(); };
    inp.onblur = () => done(true); inp.onclick = e => e.stopPropagation(); inp.ondblclick = e => e.stopPropagation(); inp.onpointerdown = e => e.stopPropagation();
    inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); };
    inp.onkeyup = e => { e.stopPropagation(); e.preventDefault(); };
  }
  const syncTitle = n => { if (n.id === A.tree.cur) { const t = $('.obj.title .t'); if (t) t.textContent = n.title; } };
  const renameNode = n => { const lb = treeEl.querySelector('.it[data-id="' + n.id + '"] .lb'); lb && rename(lb, n, 'title', () => syncTitle(n)); };
  async function addPage(parent, after) { const n = A.addPage(parent, '', null, after); await A.select(n.id); A.setTool('type'); setTimeout(() => { const t = $('.obj.title .t'); t && t.focus(); }, 40); }
  A.addSubpage = () => addPage(A.curPageMeta());
  function nodeMenu(n, x, y) {
    const f = A.find(n.id), i = f.list.indexOf(n), mv = (t, mode) => () => A.movePage(n.id, t.id, mode);
    if (multi.size > 1 && multi.has(n.id)) return multiMenu(x, y);
    const items = [['Rename', () => renameNode(n)], ['Add a page inside', () => addPage(n)], ['Duplicate', () => A.dupPage(n)], ['Select (to pick several pages)', () => { multi.add(n.id); anchor = n.id; renderNav(); }], null];
    if (i > 0) items.push(['Move up', mv(f.list[i - 1], 'before')], ['Move inside the page above', mv(f.list[i - 1], 'inside')]);
    if (i < f.list.length - 1) items.push(['Move down', mv(f.list[i + 1], 'after')]);
    if (f.parent) items.push(['Move out one level', mv(f.parent, 'after')]);
    items.push(null, ...(A.navMenuExtra ? A.navMenuExtra(n) : []), ['Export', () => A.exportPages([n], n.title || 'Page')], ['Delete', () => { const k = n.children.length; if (confirm('Delete "' + (n.title || 'Untitled page') + '"' + (k ? ' and the pages inside it' : '') + '?')) A.delPage(n); }]);
    menu(x, y, items);
  }
  // Several pages can be selected at once (Ctrl+click, Shift+click, or "Select" in a page's menu) to delete or export them together.
  const multi = new Set(); let anchor = null;
  const multiNodes = () => { const out = []; const rec = (list, inSel) => { for (const n of list) { const on = multi.has(n.id); if (on && !inSel) out.push(n); rec(n.children, inSel || on); } }; rec(A.tree.pages, false); return out; };
  const clearMulti = () => { multi.clear(); anchor = null; renderNav(); };
  async function delMulti() {
    const nodes = multiNodes(); if (!nodes.length) return; const inner = nodes.some(n => n.children.length);
    if (!confirm('Delete ' + (nodes.length === 1 ? 'this page' : 'these ' + nodes.length + ' pages') + (inner ? ' and the pages inside' : '') + '?')) return;
    multi.clear(); for (const n of nodes) await A.delPage(n); renderNav();
  }
  function multiMenu(x, y) { menu(x, y, [{ head: multi.size + ' pages selected' }, ['Delete', delMulti], ['Export', () => A.exportPages(multiNodes(), 'InkNote pages')], null, ['Cancel selection', clearMulti]]); }
  function pickMulti(n, e) {
    if (e.shiftKey && anchor) { const flat = []; A.walk(x => flat.push(x.id)); let a = flat.indexOf(anchor), b = flat.indexOf(n.id); if (a > b) [a, b] = [b, a]; for (let i = a; i <= b; i++) multi.add(flat[i]); }
    else { if (multi.has(n.id)) multi.delete(n.id); else multi.add(n.id); anchor = n.id; }
    renderNav();
  }
  addEventListener('keydown', e => { if (e.key === 'Escape' && multi.size && !editing()) clearMulti(); });
  let dragId = null;
  const clearDz = () => treeEl.querySelectorAll('.dz-before,.dz-after,.dz-in').forEach(e => e.classList.remove('dz-before', 'dz-after', 'dz-in'));
  const treeEl = $('#tree');   // kept, because the Navigator is taken out of the page while it is tucked away
  const findEl = $('#navFind'), findX = $('#navFindX');
  findEl.oninput = () => { findX.hidden = !findEl.value; renderNav(); };
  findEl.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') { findEl.value = ''; findEl.oninput(); findEl.blur(); } if (e.key === 'Enter') { const f = treeEl.querySelector('.it'); if (f) f.click(); } };
  findX.onclick = () => { findEl.value = ''; findEl.oninput(); findEl.focus(); };
  let navSeen = null;   // rows that appear (a page was added or a branch opened) slide in; the rest stay still
  function renderNav() {
    const box = treeEl, cur = A.tree.cur, top = box.scrollTop, seen = new Set(); box.innerHTML = '';
    const q = findEl.value.trim().toLowerCase(), name = n => n.title || 'Untitled page', hit = n => name(n).toLowerCase().includes(q);
    const keepM = new Map(), keep = n => { if (!q) return true; if (!keepM.has(n.id)) keepM.set(n.id, hit(n) || n.children.some(keep)); return keepM.get(n.id); };
    let shownN = 0;
    const rec = (list, depth, anc = []) => {
      const vis = list.filter(keep);
      vis.forEach((n, i) => {
        shownN++; const last = i === vis.length - 1;
        const open = q ? n.children.some(keep) : n.open;
        const d = document.createElement('div'); d.className = 'it' + (n.id === cur ? ' on' : '') + (multi.has(n.id) ? ' ms' : '') + (navSeen && !navSeen.has(n.id) ? ' fresh' : ''); seen.add(n.id); d.dataset.id = n.id; d.style.paddingLeft = 4 + depth * 16 + 'px'; d.draggable = !q;
        A.thread(d, anc, depth, last, open && n.children.some(keep) ? n.id : null, id => { const f = A.find(id); if (f && !q) { const row = box.querySelector('.it[data-id="' + id + '"]'); foldAnim(row, f.node, () => { f.node.open = !f.node.open; A.saveTree(); renderNav(); }); } });   // lines showing what each page sits inside
        d.dataset.depth = depth;
        const car = document.createElement('button'); car.className = 'tw' + (n.children.length ? (open ? ' open' : '') : ' none'); car.innerHTML = '<svg viewBox="0 0 20 20"><path d="M8 5.5l4.5 4.5L8 14.5"/></svg>'; car.title = open ? 'Collapse' : 'Expand';
        car.onclick = e => { e.stopPropagation(); if (q) return; foldAnim(d, n, () => { n.open = !n.open; A.saveTree(); renderNav(); }); };
        const lb = document.createElement('span'); lb.className = 'lb';
        if (q && hit(n)) { const t = name(n), i = t.toLowerCase().indexOf(q), m = document.createElement('mark'); m.textContent = t.slice(i, i + q.length); lb.append(t.slice(0, i), m, t.slice(i + q.length)); } else lb.textContent = name(n);
        lb.title = name(n);
        const more = document.createElement('button'); more.className = 'nb'; more.innerHTML = '<svg viewBox="0 0 20 20"><path d="M5 10h.01M10 10h.01M15 10h.01"/></svg>'; more.title = 'More';
        more.onclick = e => { e.stopPropagation(); const r = more.getBoundingClientRect(); nodeMenu(n, r.left, r.bottom + 2); };
        const add = document.createElement('button'); add.className = 'nb'; add.innerHTML = '<svg viewBox="0 0 20 20"><path d="M10 5v10M5 10h10"/></svg>'; add.title = 'Add a page inside';
        add.onclick = e => { e.stopPropagation(); addPage(n); };
        d.append(car, lb, more, add);
        d.onclick = e => { if (e.ctrlKey || e.metaKey || e.shiftKey || multi.size) { if (e.shiftKey && !anchor) anchor = cur; return pickMulti(n, e); } n.id !== A.tree.cur && A.select(n.id); };
        d.ondblclick = () => renameNode(n);
        d.oncontextmenu = e => { e.preventDefault(); nodeMenu(n, e.clientX, e.clientY); };
        d.ondragstart = e => { dragId = n.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', n.id); };
        d.ondragover = e => { if (!dragId || dragId === n.id) return; e.preventDefault(); e.stopPropagation(); const r = d.getBoundingClientRect(), t = (e.clientY - r.top) / r.height; clearDz(); d.classList.add(t < .28 ? 'dz-before' : t > .72 ? 'dz-after' : 'dz-in'); };
        d.ondrop = e => { e.preventDefault(); e.stopPropagation(); const mode = d.classList.contains('dz-before') ? 'before' : d.classList.contains('dz-after') ? 'after' : 'inside'; clearDz(); if (dragId) A.movePage(dragId, n.id, mode); dragId = null; };
        d.ondragend = () => { dragId = null; clearDz(); };
        box.append(d); if (open) rec(n.children, depth + 1, A.threadNext(anc, depth, last, n.id));
      });
    };
    rec(A.tree.pages, 0); box.scrollTop = top; navSeen = seen;
    if (!shownN) { const e = document.createElement('div'); e.className = 'navempty'; e.textContent = q ? 'No pages match' : 'No pages yet'; box.append(e); }
    let bar = $('#msbar'); if (!multi.size) { bar && bar.remove(); } else {
      if (!bar) { bar = document.createElement('div'); bar.id = 'msbar'; box.before(bar); }
      bar.innerHTML = '<span></span><button class="tbtn" data-k="del">Delete</button><button class="tbtn" data-k="exp">Export</button><button class="tbtn" data-k="x">Cancel</button>'; bar.firstChild.textContent = multi.size + ' selected';
      bar.onclick = e => { const k = e.target.dataset.k; if (k === 'del') delMulti(); else if (k === 'exp') A.exportPages(multiNodes(), 'InkNote pages'); else if (k === 'x') clearMulti(); };
    }
    $('#crumb').textContent = A.pathTo(cur).map(n => n.title || 'Untitled page').join('  ›  ');
  }
  A.renderNav = renderNav;
  treeEl.ondragover = e => { if (dragId) e.preventDefault(); };
  treeEl.ondrop = e => { e.preventDefault(); const last = A.tree.pages[A.tree.pages.length - 1]; if (dragId && last && last.id !== dragId) A.movePage(dragId, last.id, 'after'); dragId = null; };
  $('#addRoot').onclick = () => addPage(null);

  // ---------- text formatting ----------
  let saved = null;
  const hostOf = n => { const el = n && (n.nodeType === 1 ? n : n.parentElement); return el && el.closest ? el.closest('.body,.cell') : null; };
  document.addEventListener('selectionchange', () => { const s = getSelection(); if (s.rangeCount && hostOf(s.anchorNode)) saved = s.getRangeAt(0).cloneRange(); });
  function fmt(cmd, val) {
    let host = hostOf(document.activeElement);
    if (!host && saved && document.contains(saved.startContainer)) { host = hostOf(saved.startContainer); if (host) { host.focus(); const s = getSelection(); s.removeAllRanges(); s.addRange(saved); } }
    if (!host) { toast('Click into some text first'); return null; }
    document.execCommand('styleWithCSS', false, true);
    if (typeof cmd === 'function') cmd(); else if (/List$/.test(cmd)) A.listCmd(cmd); else document.execCommand(cmd, false, val);
    host.dispatchEvent(new Event('input', { bubbles: true }));
    return host;
  }
  function setSize(css) {
    const host = fmt('fontSize', 7); if (!host) return;
    host.querySelectorAll('font[size="7"],span').forEach(n => {
      if (n.tagName === 'FONT') { const s = document.createElement('span'); s.innerHTML = n.innerHTML; s.style.fontSize = css; n.replaceWith(s); }
      else if (/xxx-large/.test(n.style.fontSize)) n.style.fontSize = css;
    });
    host.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function stepSize(d) {
    const s = getSelection(), n = s.rangeCount ? s.getRangeAt(0).startContainer : null, el = n && (n.nodeType === 1 ? n : n.parentElement); if (!el) return;
    const px = parseFloat(getComputedStyle(el).fontSize) || 14.67; setSize(Math.max(6, Math.min(300, Math.round(px * (d > 0 ? 1.15 : 1 / 1.15) * 10) / 10)) + 'px');
  }
  $$('[data-fmt]').forEach(b => { b.onmousedown = e => e.preventDefault(); b.onclick = () => fmt(b.dataset.fmt); });
  const fonts = ['Calibri', 'Segoe UI', 'Arial', 'Times New Roman', 'Georgia', 'Cambria', 'Consolas', 'Ink Free', 'Comic Sans MS', 'Verdana'];
  $('#fFont').innerHTML = fonts.map(f => '<option style="font-family:\'' + f + '\'">' + f + '</option>').join('');
  $('#fSize').innerHTML = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72].map(s => '<option' + (s === 11 ? ' selected' : '') + '>' + s + '</option>').join('');
  $('#fFont').onchange = e => fmt('fontName', e.target.value);
  $('#fSize').onchange = e => setSize(e.target.value + 'pt');
  $('#fBlock').onchange = e => { fmt('formatBlock', e.target.value); e.target.value = 'p'; };
  $('#fColor').oninput = e => fmt('foreColor', e.target.value);
  $('#fHi').oninput = e => fmt('hiliteColor', e.target.value);

  // Right-click on text, and the small bar that appears when text is selected.
  const TC = ['', '#e04848', '#e8912d', '#d4b106', '#3aa655', '#2f8fe0', '#a66be0', '#8a8886'], HC = ['', '#ffe100', '#9be89b', '#8fd3ff', '#ffb3d1', '#ffc48a'];
  const color = c => c ? fmt('foreColor', c) : fmt(() => { document.execCommand('foreColor', false, getComputedStyle($('#viewport')).color); });
  const hilite = c => fmt('hiliteColor', c || 'transparent');
  A.textMenu = (x, y, el) => {
    const isTitle = el.classList.contains('t'), clip = c => () => { el.focus(); document.execCommand(c); };
    const paste = () => navigator.clipboard.readText().then(t => { if (/^\u29c9 InkNote items$/.test(t)) return toast('That copy is of items on the page: paste it on the page, not in text.'); el.focus(); if (saved && !isTitle) { const s = getSelection(); s.removeAllRanges(); s.addRange(saved); } document.execCommand('insertText', false, t); }).catch(() => toast('Press Ctrl+V to paste'));
    const items = [{ row: [['Cut', clip('cut')], ['Copy', clip('copy')], ['Paste', paste]] }];
    if (!isTitle && A.Claude) items.push({ row: [['Ask Claude…', () => { el.focus(); if (saved) { const g = getSelection(); g.removeAllRanges(); g.addRange(saved); } setTimeout(() => A.Claude.inline(), 20); }], ['Comment', () => { el.focus(); if (saved) { const g = getSelection(); g.removeAllRanges(); g.addRange(saved); } setTimeout(() => A.commentHere(), 20); }]] });
    if (!isTitle) items.push(null, { row: [['Bold', () => fmt('bold')], ['Italic', () => fmt('italic')], ['Underline', () => fmt('underline')], ['Strike', () => fmt('strikeThrough')]] },
      { row: [['Smaller', () => stepSize(-1)], ['Larger', () => stepSize(1)]] }, { head: 'Text color' }, { sw: TC, fn: color }, { head: 'Highlight' }, { sw: HC, fn: hilite },
      { head: 'Turn into' }, { row: [['Text', () => fmt('formatBlock', 'p')], ['Heading 1', () => fmt('formatBlock', 'h1')], ['Heading 2', () => fmt('formatBlock', 'h2')]] },
      { row: [['Bullets', () => fmt('insertUnorderedList')], ['Numbers', () => fmt('insertOrderedList')], ['To-do', () => fmt(() => A.makeTodo())]] },
      null, ['Insert equation', () => { fmt(() => { }); A.openEquation(); }], ['Clear formatting', () => fmt('removeFormat')]);
    if (A.textMenuExtra) items.push(...A.textMenuExtra(el));
    menu(x, y, items);
  };
  const mini = document.createElement('div'); mini.id = 'mini'; mini.hidden = true; document.body.append(mini);
  mini.addEventListener('mousedown', e => e.preventDefault());
  const mb = (html, title, fn) => { const b = document.createElement('button'); b.innerHTML = html; b.title = title; b.onclick = fn; mini.append(b); return b; };
  mb('<b>B</b>', 'Bold', () => fmt('bold')); mb('<em>I</em>', 'Italic', () => fmt('italic')); mb('<u>U</u>', 'Underline', () => fmt('underline')); mb('<s>S</s>', 'Strikethrough', () => fmt('strikeThrough'));
  mini.append(document.createElement('i'));
  mb('A<small>−</small>', 'Smaller text', () => stepSize(-1)); mb('A<small>+</small>', 'Larger text', () => stepSize(1));
  mini.append(document.createElement('i'));
  for (const c of TC.slice(1, 7)) { const b = mb('', 'Text color', () => color(c)); b.className = 'dot'; b.style.background = c; }
  mini.append(document.createElement('i'));
  mb('<mark>H</mark>', 'Highlight', () => hilite('#ffe100')); mb('⌫', 'Clear formatting and color', () => { fmt('removeFormat'); hilite(''); });
  mini.append(document.createElement('i'));
  function miniUpdate() {
    const s = getSelection();
    if (A.tool !== 'type' || !s.rangeCount || s.isCollapsed || !hostOf(s.anchorNode) || document.querySelector('.menu:not(#slash)') || !$('#fxEd').hidden) { mini.hidden = true; return; }
    const r = s.getRangeAt(0).getBoundingClientRect(); if (!r.width && !r.height) { mini.hidden = true; return; }
    mini.hidden = false;
    mini.style.left = Math.max(6, Math.min(innerWidth - mini.offsetWidth - 6, r.left + r.width / 2 - mini.offsetWidth / 2)) + 'px';
    mini.style.top = (r.top - mini.offsetHeight - 10 < 80 ? r.bottom + 10 : r.top - mini.offsetHeight - 10) + 'px';
  }
  document.addEventListener('pointerup', () => setTimeout(miniUpdate, 10));
  document.addEventListener('keyup', e => { if (e.shiftKey || e.key === 'Shift' || (e.ctrlKey && e.key.toLowerCase() === 'a')) miniUpdate(); });
  document.addEventListener('selectionchange', () => { if (!mini.hidden && getSelection().isCollapsed) mini.hidden = true; });
  A.onCam = () => { mini.hidden = true; };

  // ---------- thread lines for trees (pages, bookmarks): one line per level, a curved branch into each item; hover a line
  // to light up everything under that parent, click it to fold the parent away (like comment threads on Reddit) ----------
  // pages fold away and unfold with a short slide; the rows below glide to their new place
  function foldAnim(row, n, flip) {
    const box = $('#tree'), off = document.body.classList.contains('motion-off'); if (!row || off || !row.animate) return flip();
    const depthOf = r => +r.dataset.depth || 0, d0 = depthOf(row), kidsOf = r => { const out = []; let x = r.nextElementSibling; while (x && x.classList.contains('it') && depthOf(x) > d0) { out.push(x); x = x.nextElementSibling; } return out; };
    const after = () => { const r = box.querySelector('.it[data-id="' + n.id + '"]'); return r ? kidsOf(r) : []; };
    if (n.open) {   // closing: the rows fade up, then the list closes
      const ks = kidsOf(row); if (!ks.length) return flip(); let left = ks.length;
      ks.forEach((k, i) => { k.style.overflow = 'hidden'; k.animate([{ height: k.offsetHeight + 'px', opacity: 1 }, { height: '0px', opacity: 0, paddingTop: 0, paddingBottom: 0, minHeight: 0 }], { duration: 160, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }).onfinish = () => { if (!--left) flip(); }; });
    } else { flip(); after().forEach((k, i) => { const h = k.offsetHeight; k.style.overflow = 'hidden'; k.animate([{ height: '0px', opacity: 0, minHeight: 0, paddingTop: 0, paddingBottom: 0, transform: 'translateX(-6px)' }, { height: h + 'px', opacity: 1, transform: 'none' }], { duration: 200, delay: Math.min(i, 8) * 18, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }).onfinish = () => { k.style.overflow = ''; }; }); }
  }
  A.threadNext = (anc, depth, last, id) => { const a = anc.map(x => Object.assign({}, x)); if (depth) a[depth - 1].more = !last; a.push({ id, more: false }); return a; };
  A.thread = (row, anc, depth, last, stubId, toggle) => {
    const box = document.createElement('i'); box.className = 'thr';
    const seg = (cls, k, id) => { const e = document.createElement('b'); e.className = 'tl ' + cls; e.style.setProperty('--x', 15 + k * 16 + 'px'); e.dataset.anc = id; box.append(e); return e; };
    for (let k = 0; k < depth - 1; k++) if (anc[k] && anc[k].more) seg('v', k, anc[k].id);
    if (depth) { seg('e', depth - 1, anc[depth - 1].id); if (!last) seg('v', depth - 1, anc[depth - 1].id); }
    if (stubId) seg('s', depth, stubId);
    box.onpointerover = e => { const t = e.target.closest('.tl'); if (!t) return; const tree = row.parentElement; tree.querySelectorAll('.tl.hot').forEach(x => x.classList.remove('hot')); tree.querySelectorAll('.tl[data-anc="' + t.dataset.anc + '"]').forEach(x => x.classList.add('hot')); };
    box.onpointerout = e => { if (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest('.tl')) row.parentElement && row.parentElement.querySelectorAll('.tl.hot').forEach(x => x.classList.remove('hot')); };
    box.onclick = e => { const t = e.target.closest('.tl'); if (!t) return; e.stopPropagation(); toggle(t.dataset.anc); };
    box.title = 'Click a line to fold that branch';
    row.prepend(box);
  };
  // a question with two answers, as a dialog (resolves true for the first answer)
  A.choose = (title, text, yes, no) => new Promise(res => {
    const d = document.createElement('div'); d.className = 'dlg'; d.innerHTML = '<div class="dcard"><h3></h3><p></p><div class="row" style="justify-content:flex-end;gap:8px;margin-top:14px"><button class="tbtn" data-v="0"></button><button class="tbtn pri" data-v="1"></button></div></div>';
    d.querySelector('h3').textContent = title; d.querySelector('p').textContent = text; d.querySelector('[data-v="1"]').textContent = yes; d.querySelector('[data-v="0"]').textContent = no;
    const end = v => gone(d, 'out-dlg', () => { d.remove(); res(v); });
    d.onclick = e => { const b = e.target.closest('[data-v]'); if (b) end(b.dataset.v === '1'); };
    document.body.append(d); d.querySelector('.pri').focus();
  });
  // ---------- add-ons ----------
  function addonsDialog() {
    const d = document.createElement('div'); d.className = 'dlg';
    d.innerHTML = '<div class="dcard"><h3>Add-ons</h3><p>The heavier parts of InkNote are separate add-ons. Each one is loaded only when you first use it, so the app starts light. Switch off the ones you never use.</p><div class="alist"></div><div class="fxrow"><span class="grow"></span><button class="btn pri">Done</button></div></div>';
    for (const id in A.ADDONS) {
      const a = A.ADDONS[id], l = document.createElement('label'), c = document.createElement('input'); c.type = 'checkbox'; c.checked = st().addons[id] !== false;
      c.onchange = () => { st().addons[id] = c.checked; A.dirty(); };
      const t = document.createElement('span'); t.innerHTML = '<b></b><small></small>'; t.firstChild.textContent = a.name; t.lastChild.textContent = a.desc + ' · ' + a.size + (a.loaded ? ' · in use now' : ' · not loaded yet');
      l.append(c, t); d.querySelector('.alist').append(l);
    }
    d.onclick = e => { if (e.target === d || e.target.classList.contains('pri')) gone(d, 'out-dlg', () => d.remove()); };
    document.body.append(d);
  }

  // ---------- toolbar actions ----------
  const acts = {
    undo: () => { const a = document.activeElement, b = a && a.closest && a.closest('.obj.text > .body'); if (b && A.textUndo) return A.textUndo(b, true); return editing() && a.isContentEditable ? document.execCommand('undo') : A.undo(); },
    redo: () => { const a = document.activeElement, b = a && a.closest && a.closest('.obj.text > .body'); if (b && A.textUndo) return A.textUndo(b, false); return editing() && a.isContentEditable ? document.execCommand('redo') : A.redo(); },
    tool: b => { if (A.tool === b.dataset.tool && A.toolMenu && A.toolMenu(b.dataset.tool, b)) return; A.setTool(b.dataset.tool); },
    todo: () => fmt(() => A.makeTodo()),
    picture: () => $('#imgFile').click(),
    camera: () => A.openCamera && A.openCamera(),
    sync: () => A.openSync ? A.openSync() : toast('Sync works in the InkNote app'),
    table: () => { A.insertTable(); showTab('table'); },
    code: () => A.insertCode(),
    equation: () => { A.setTool('type'); A.openEquation(); },
    tpl: b => { Shapes.template(b.dataset.tpl); showTab('diagram'); },
    date: () => {
      const d = new Date().toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
      if (hostOf(document.activeElement)) document.execCommand('insertText', false, d);
      else { A.setTool('type'); A.createText(A.vw() / 2 - 60, A.vh() / 2, d); A.dirty(); }
    },
    addPen: () => { A.tree.pens.push(A.newPen(A.pen())); A.tree.penIdx = A.tree.pens.length - 1; A.setTool('pen'); refreshPens(); openPanel(true); A.dirty(); },
    brushPanel: () => openPanel($('#brushPanel').hidden),
    layers: () => A.toggleLayers(),
    docPane: () => A.docPanel(),
    paneNav: () => A.Panes.toggle('nav'), layoutEd: () => A.layoutEditor(), paneThumbs: () => A.Panes.toggle('thumbs'), paneMarks: () => A.Panes.toggle('marks'), paneRefs: () => A.Panes.toggle('refs'), paneOutline: () => A.Panes.toggle('outline'), copyLink: () => A.Links.copySel(), insertLink: () => A.Links.insert(), defaultApp: () => A.defaultApp && A.defaultApp(),
    solve: () => A.solveSel(),
    shText: b => Shapes.setStyle('fsd', +b.dataset.d), shFront: () => Shapes.order(true), shBack: () => Shapes.order(false), shDup: () => Shapes.duplicate(),
    shDel: () => Shapes.del() || toast('Select a shape or a line first'),
    shReset: () => Shapes.setStyle('reset'),
    zoomIn: () => A.zoomBy(1.4), zoomOut: () => A.zoomBy(1 / 1.4), zoom100: () => A.zoomTo(1), fit: () => A.fit(),
    theme: () => setTheme(!A.themeDark),
    accent: () => accentPop($('[data-act=accent]')),
    pdfLook: () => A.lookCard && A.lookCard($('[data-act=pdfLook]')),
    full: () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(),
    newPage: () => addPage(null), newDoc: () => A.newDocPage(), openPdf: () => $('#pdfFile').click(), exportPdf: () => A.exportPdf(), addSheet: () => A.addSheet(), addons: addonsDialog,
    savePdf: () => A.savePdfFile(),
    claude: () => A.connectClaude(),
    askClaude: () => A.askClaude(),
    exportPg: () => { const n = A.curPageMeta(); A.exportPages([n], n.title || 'Page'); },
    exportAll: () => A.exportPages(A.tree.pages, 'InkNote backup ' + new Date().toISOString().slice(0, 10)),
    import: () => $('#importFile').click()
  };
  $$('[data-act]').forEach(b => { b.addEventListener('mousedown', e => e.preventDefault()); b.addEventListener('click', () => acts[b.dataset.act](b)); });
  $('#imgFile').onchange = e => { const at = A.nextImg; A.nextImg = null;[...e.target.files].forEach((f, i) => A.insertImage(f, (at ? at.x : 120) + i * 30, (at ? at.y : 120) + i * 30)); e.target.value = ''; };
  $('#pdfFile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) (/\.docx?$/i.test(f.name) ? A.importDocx(f) : A.importPdf(f)); };
  $('#importFile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const n = await A.importFile(f); toast('Imported ' + n + ' page' + (n === 1 ? '' : 's')); } catch (err) { toast('Import failed: ' + err.message); }
  };
  $('#bgType').onchange = e => { A.page.bg = e.target.value; A.redraw(); A.dirty(); };
  // Canvas layout settings: type, primary spacing, secondary lines, zoom behaviour, detail, strengths, thickness, colour.
  $('#btnGrid').onclick = e => {
    $$('.gridcard').forEach(x => x.remove()); if (!A.page.bg || A.page.bg === 'none') { A.page.bg = 'grid'; $('#bgType').value = 'grid'; }
    const g = A.page.grid = Object.assign({}, A.gridOf()); delete g.major; const c = document.createElement('div'); c.className = 'dpop gridcard';
    const ch = () => { A.redraw(); A.dirty(); upd(); };
    c.innerHTML = '<h4>Canvas layout</h4>';
    const row = (label, el, out) => { const l = document.createElement('label'); l.append(label); const w = document.createElement('span'); w.className = 'rng'; w.append(el); if (out) w.append(out); l.append(w); c.append(l); return l; };
    const range = (label, key, min, max, step, fmt) => { const r = document.createElement('input'), o = document.createElement('output'); r.type = 'range'; r.min = min; r.max = max; r.step = step; r.value = g[key]; const sh = () => o.textContent = fmt(+r.value); sh(); r.oninput = () => { g[key] = +r.value; sh(); ch(); }; return row(label, r, o); };
    const sel = (label, opts, val, fn) => { const s = document.createElement('select'); for (const [v, t] of opts) { const o = document.createElement('option'); o.value = v; o.textContent = t; s.append(o); } s.value = String(val); s.onchange = () => fn(s.value); return row(label, s); };
    const types = [...$('#bgType').options].filter(o => o.value !== 'none').map(o => [o.value, o.textContent]);
    sel('Type', types, A.page.bg, v => { A.page.bg = v; $('#bgType').value = v; ch(); });
    range('Primary lines every', 'size', 8, 400, 1, v => v + ' px');
    sel('Secondary lines', [[1, 'None (primary only)'], [2, '1 between'], [3, '2 between'], [4, '3 between'], [5, '4 between'], [8, '7 between'], [10, '9 between']], g.sub, v => { g.sub = +v; ch(); });
    sel('When zooming', [['adapt', 'Adapt'], ['fixed', 'Fixed']], g.mode, v => { g.mode = v; ch(); }).title = 'Adapt: lines are added or dropped so the grid stays readable at any zoom. Fixed: the lines stay glued to the page.';
    const det = sel('Detail', [[30, 'Low'], [16, 'Medium'], [8, 'High']], g.detail < 11 ? 8 : g.detail < 22 ? 16 : 30, v => { g.detail = +v; ch(); });
    range('Primary strength', 'opP', 10, 200, 5, v => v + '%'); const s2 = range('Secondary strength', 'opS', 10, 200, 5, v => v + '%');
    range('Thickness', 'w', .5, 3, .25, v => v + ' px');
    if (A.page.doc) sel('On PDF pages', [['page', 'Each page'], ['canvas', 'Whole canvas']], A.page.pdfGrid || 'page', v => { A.page.pdfGrid = v; ch(); });
    const col = document.createElement('input'); col.type = 'color'; col.value = g.color || '#8a8784'; col.oninput = () => { g.color = col.value; ch(); }; const auto = document.createElement('button'); auto.className = 'tbtn'; auto.textContent = 'Auto'; auto.title = 'The standard colour for the theme'; auto.onclick = () => { g.color = ''; ch(); };
    const cr = document.createElement('label'); cr.append('Colour'); const cw = document.createElement('span'); cw.className = 'rng'; cw.append(col, auto); cr.append(cw); c.append(cr);
    const foot = document.createElement('div'); foot.className = 'row'; const def = document.createElement('button'); def.className = 'tbtn'; def.textContent = 'Use for new pages'; def.onclick = () => { st().gridDef = { ...g }; st().bgDef = A.page.bg; A.dirty(); toast('New pages will use this canvas layout'); };
    const rs = document.createElement('button'); rs.className = 'tbtn'; rs.textContent = 'Reset'; rs.onclick = () => { delete A.page.grid; c.remove(); A.redraw(); A.dirty(); $('#btnGrid').click(); }; foot.append(def, rs); c.append(foot);
    function upd() { det.style.opacity = g.mode === 'adapt' ? '' : '.45'; s2.style.opacity = g.sub > 1 ? '' : '.45'; }
    const anchor = e.currentTarget; A.canvasPresetRow && A.canvasPresetRow(c, () => { c.remove(); anchor.click(); });
    upd(); document.body.append(c); const r = anchor.getBoundingClientRect(); c.style.left = Math.min(innerWidth - c.offsetWidth - 8, r.left) + 'px'; c.style.top = Math.min(r.bottom + 8, innerHeight - c.offsetHeight - 8) + 'px';
    setTimeout(() => addEventListener('pointerdown', function h(ev) { if (!c.contains(ev.target) && ev.target.id !== 'btnGrid') { gone(c, 'out-pop', () => c.remove()); removeEventListener('pointerdown', h, true); } }, true));
  };
  $('#bgColor').oninput = e => { A.page.color = e.target.value; A.redraw(); A.dirty(); };
  $('#pgLight').onchange = e => { A.page.light = e.target.checked; A.applyPaper(); A.redraw(); refreshPens(); A.dirty(); };
  $('#erMode').onchange = e => { st().eraserMode = e.target.value; A.setTool('eraser'); A.dirty(); };
  $('#erSize').oninput = e => { st().eraserSize = +e.target.value; A.dirty(); };
  $('#setTouch').onchange = e => { st().touchDraw = e.target.checked; A.dirty(); };
  $('#setAuto').onchange = e => { st().autoInk = e.target.checked; A.dirty(); };
  $('#setMath').onchange = e => { st().inkMath = e.target.checked; A.mathReset(); A.dirty(); if (e.target.checked) toast('Write a sum ending in = (for example 12 + 7 =) and pause for a second'); };
  // ---------- accent colour: one colour sets every highlight in the app; neutral grey unless you pick one ----------
  const ACCENTS = [['', 'Neutral'], ['#0f6cbd', 'Blue'], ['#0b7a75', 'Teal'], ['#107c41', 'Green'], ['#c25e00', 'Orange'], ['#c4314b', 'Red'], ['#bf3989', 'Pink'], ['#7719aa', 'Purple']];
  let accSet = null;
  function accentSet(c) {
    const hx = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), mix = (a, b, t) => '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('');
    if (!/^#[0-9a-f]{6}$/i.test(c || '')) return { L: { p: '#3b3a39', pd: '#201f1e', pl: '#e9e7e5', plb: '#c8c6c4', title: '#3b3a39', sub: '#f5f4f3' }, D: { p: '#d6d4d2', pd: '#f3f2f1', pl: '#3d3c3b', plb: '#5f5d5b', title: '#2b2a29', sub: '#302f2e' } };
    const a = hx(c), W = [255, 255, 255], K = [28, 27, 26];
    return { L: { p: c, pd: mix(a, [0, 0, 0], .25), pl: mix(a, W, .88), plb: mix(a, W, .6), title: c, sub: mix(a, W, .95) }, D: { p: mix(a, W, .4), pd: mix(a, W, .25), pl: mix(a, K, .7), plb: mix(a, K, .45), title: mix(a, K, .6), sub: mix(a, K, .86) } };
  }
  function applyAccent() {
    accSet = accentSet(st().accent); const v = o => Object.entries(o).map(([k, x]) => '--' + k + ':' + x).join(';');
    let el = $('#accentCss'); if (!el) { el = document.createElement('style'); el.id = 'accentCss'; document.head.append(el); }
    el.textContent = ':root{' + v(accSet.L) + '}html[data-theme=dark]{' + v(accSet.D) + '}.paper{' + v(accSet.L) + '}';
  }
  A.accentFor = dark => (accSet || accentSet(st().accent))[dark ? 'D' : 'L'];
  A.setAccent = c => { st().accent = c || ''; applyAccent(); A.redraw && A.redraw(); A.dirty(); };
  function accentPop(btn) {
    $$('.accpop').forEach(x => x.remove()); const c = document.createElement('div'); c.className = 'dpop accpop'; c.innerHTML = '<h4>Accent colour</h4><div class="accs"></div><label class="acccus">Your own <input type="color"></label>';
    const box = c.querySelector('.accs'), cur = st().accent || '';
    for (const [v, n] of ACCENTS) { const b = document.createElement('button'); b.className = 'acc' + (v === cur ? ' on' : ''); b.title = n; b.style.setProperty('--c', v || (A.themeDark ? '#d6d4d2' : '#3b3a39')); b.innerHTML = '<i></i><span></span>'; b.lastChild.textContent = n; b.onclick = () => { A.setAccent(v); box.querySelectorAll('.acc').forEach(x => x.classList.toggle('on', x === b)); }; box.append(b); }
    const col = c.querySelector('input'); col.value = cur || '#0f6cbd'; col.oninput = () => { A.setAccent(col.value); box.querySelectorAll('.acc').forEach(x => x.classList.remove('on')); };
    document.body.append(c); const r = btn.getBoundingClientRect(); c.style.left = Math.max(8, Math.min(innerWidth - c.offsetWidth - 8, r.left)) + 'px'; c.style.top = Math.min(r.bottom + 8, innerHeight - c.offsetHeight - 8) + 'px';
    setTimeout(() => addEventListener('pointerdown', function h(ev) { if (!c.contains(ev.target) && !btn.contains(ev.target)) { gone(c, 'out-pop', () => c.remove()); removeEventListener('pointerdown', h, true); } }, true));
  }
  function setTheme(dark) {
    A.themeDark = dark; st().theme = dark ? 'dark' : 'light'; document.documentElement.dataset.theme = st().theme;
    $('#themeLbl').textContent = dark ? 'Light mode' : 'Dark mode'; A.syncLook ? A.syncLook() : (A.applyPaper(), A.redraw()); refreshPens(); A.dirty();
  }
  A.onTool = () => {
    $$('[data-act=tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === A.tool));
    $$('.pen').forEach((b, i) => b.classList.toggle('on', A.tool === 'pen' && i === A.tree.penIdx));
    if (A.tool === 'shape' && curTab() !== 'diagram') showTab('diagram');
    if (A.tool !== 'type') mini.hidden = true;
  };
  const onOpen = A.onOpen;
  A.onOpen = () => {
    onOpen(); const p = A.page;
    $('#bgType').value = p.bg || 'none'; $('#bgColor').value = p.color || '#ffffff'; $('#pgLight').checked = !!p.light; $('#pgLight').disabled = !!p.doc; $('#btnSheet').hidden = !p.doc;
    A.onTableSel(); if ($('#pens').children.length) refreshPens();
  };

  // ---------- diagram ----------
  const SHP = {
    rect: '<rect x="3" y="4" width="20" height="12"/>', round: '<rect x="3" y="4" width="20" height="12" rx="4"/>', pill: '<rect x="3" y="5" width="20" height="10" rx="5"/>',
    ellipse: '<ellipse cx="13" cy="10" rx="10" ry="6.5"/>', diamond: '<path d="M13 3l10 7-10 7-10-7z"/>', para: '<path d="M7 4h16l-4 12H3z"/>', hex: '<path d="M7 4h12l4 6-4 6H7l-4-6z"/>',
    cyl: '<path d="M6 5.5v9c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-9"/><ellipse cx="13" cy="5.5" rx="7" ry="2.5"/>', note: '<path d="M4 3h14l4 4v10H4zM18 3v4h4"/>',
    actor: '<circle cx="13" cy="4.5" r="2.5"/><path d="M13 7v6M8 9.5h10M13 13l-4 5M13 13l4 5"/>', entity: '<rect x="4" y="3" width="18" height="14" rx="2"/><path d="M4 7.5h18M7 11h9M7 14h7"/>',
    lifeline: '<rect x="6" y="2" width="14" height="6" rx="2"/><path d="M13 8v10" stroke-dasharray="2 2"/>', poolh: '<rect x="3" y="3" width="20" height="14" rx="2"/><path d="M3 7h20M7 7v10M7 12h16"/>',
    poolv: '<rect x="3" y="3" width="20" height="14" rx="2"/><path d="M3 7h20M3 10h20M10 7v10M16.5 7v10"/>', text: '<path d="M7 5h12M13 5v11M10.5 16h5"/>'
  };
  for (const t in SHP) { const b = document.createElement('button'); b.className = 'shp'; b.title = 'Add: ' + Shapes.NAMES[t]; b.innerHTML = '<svg viewBox="0 0 26 20" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round">' + SHP[t] + '</svg>'; b.title = Shapes.NAMES[t] + ': drag it onto the page, or click and then drag on the page to draw it at the size you want. Double-click to drop one in the middle.'; b.dataset.shape = t; b.onclick = e => { if (e.detail > 1) return; A.armShape && A.armShape(t, b); }; b.ondblclick = () => { A.armShape && A.armShape(null); Shapes.add(t); }; $('#shapePal').append(b); }
  for (const id of ['cStart', 'cEnd']) $('#' + id).innerHTML = Object.entries(Shapes.ENDS).map(e => '<option value="' + e[0] + '">' + e[1] + '</option>').join('');
  $('#cRoute').onchange = e => Shapes.setStyle('route', e.target.value);
  $('#cDash').onchange = e => Shapes.setStyle('dash', e.target.value);
  $('#cStart').onchange = e => Shapes.setStyle('sa', e.target.value);
  $('#cEnd').onchange = e => Shapes.setStyle('ea', e.target.value);
  $('#sFill').onchange = e => Shapes.setStyle('fill', e.target.value);
  $('#sStroke').onchange = e => Shapes.setStyle('stroke', e.target.value);
  $('#sText').onchange = e => Shapes.setStyle('tc', e.target.value);
  $('#sWidth').onchange = e => Shapes.setStyle('sw', +e.target.value);
  A.onShapeSel = () => {
    const c = Shapes.current(), v = c.conn || c.def;
    $('#cRoute').value = v.route; $('#cDash').value = v.dash || 'solid'; $('#cStart').value = v.sa; $('#cEnd').value = v.ea;
  };

  // ---------- table ----------
  $$('[data-tb]').forEach(b => { b.addEventListener('mousedown', e => e.preventDefault()); b.addEventListener('click', () => A.tableOp(b.dataset.tb, b.dataset.v)); });
  $('#tFill').onchange = e => A.tableOp('fill', e.target.value);
  $('#tInk').onchange = e => A.tableOp('ink', e.target.value);
  $('#tAccent').onchange = e => A.tableOp('accent', e.target.value);
  $('#tStyle').onchange = e => A.tableOp('style', e.target.value);
  $('#tSize').onchange = e => A.tableOp('fs', +e.target.value);
  $('#tPad').onchange = e => A.tableOp('pad', e.target.value);
  $('#tHeader').onchange = () => A.tableOp('header');
  $('#tFcol').onchange = () => A.tableOp('fcol');
  $('#tTotal').onchange = () => A.tableOp('total');
  $('#tRound').onchange = () => A.tableOp('round');
  A.onTableSel = () => {
    const s = A.tsel, on = !!(s && A.page && A.page.objs.includes(s.o)); $('#tabTable').hidden = !on;
    if (on) { const o = s.o; $('#tStyle').value = o.style; $('#tHeader').checked = !!o.header; $('#tFcol').checked = !!o.fcol; $('#tTotal').checked = !!o.total; $('#tRound').checked = o.round !== false; $('#tSize').value = String(o.fs || 14); $('#tPad').value = o.pad || ''; if (o.ac) $('#tAccent').value = o.ac; }
    else if (curTab() === 'table') showTab('home');
  };

  // ---------- pens ----------
  const SW = ['#1f1f1f', '#7f7f7f', '#ffffff', '#c00000', '#d83b01', '#ffb900', '#ffe100', '#107c10', '#00b7c3', '#0078d4', '#17375e', '#7719aa', '#e3008c'];
  // One family of pen pictures: the same barrel, outline and colour band, with a tip that shows what each pen is.
  function penKind(p) {
    const n = (p.name || '').toLowerCase();
    for (const k of ['fountain', 'pencil', 'highlight', 'marker', 'calligraph', 'airbrush', 'brush', 'laser', 'charcoal']) if (n.includes(k)) return k;
    if (p.fade) return 'laser'; if (p.hard === 0 || p.flow <= 15) return 'airbrush';
    if (p.tip === 'pencil') return p.sc > 0 || p.size >= 14 ? 'charcoal' : 'pencil';
    if (p.tip === 'chisel') return p.blend === 'multiply' || p.op < 80 ? 'highlight' : 'calligraph';
    if (p.pS >= 90 && p.tOut >= 30) return 'brush'; if (p.pS >= 85) return 'fountain'; if (p.size >= 8 && p.pS < 20) return 'marker';
    return 'pen';
  }
  A.penIcon = p => {
    const C = A.vc(p.color), B = A.themeDark ? '#55524f' : '#e9e7e5', S = A.themeDark ? '#a19f9d' : '#7a7876', k = penKind(p);
    const body = (x, w) => '<rect x="' + x + '" y="2" width="' + w + '" height="20" rx="2.5" fill="' + B + '"/><rect x="' + x + '" y="14" width="' + w + '" height="4" fill="' + C + '"/><rect x="' + x + '" y="2" width="' + w + '" height="20" rx="2.5" fill="none"/>';
    const T = {
      pen: body(9, 10) + '<path d="M10 22h8l-2.6 9h-2.8z" fill="' + B + '"/><path d="M12.6 31h2.8L14 37z" fill="' + C + '"/>',
      fountain: body(9, 10) + '<path d="M10 22h8c0 6-2 11-4 15-2-4-4-9-4-15z" fill="' + C + '"/><path d="M14 28v8"/><circle cx="14" cy="27.5" r=".9" fill="' + S + '"/>',
      pencil: body(9, 10) + '<path d="M12.3 3v11M15.7 3v11" opacity=".5"/><path d="M9 22h10l-5 15z" fill="#e3c392"/><path d="M12.3 32h3.4L14 37z" fill="' + C + '" stroke="none"/>',
      marker: body(7, 14) + '<path d="M10 22h8v4h-8z" fill="' + B + '"/><path d="M11 26h6v6a3 3 0 01-6 0z" fill="' + C + '"/>',
      highlight: body(7, 14) + '<path d="M9.5 22h9v4h-9z" fill="' + B + '"/><path d="M10.5 26h7v5l-7 5z" fill="' + C + '"/>',
      calligraph: body(10, 8) + '<path d="M11 22h6l3.5 8-6.5 7-6.5-7z" fill="' + C + '"/><path d="M14 29v8"/>',
      brush: body(10.5, 7) + '<path d="M9.5 22h9v4h-9z" fill="#b9b6b3"/><path d="M10 26h8c1 5-2 8-4 11.5-2-3.5-5-6.5-4-11.5z" fill="' + C + '"/>',
      airbrush: body(8, 12) + '<path d="M11 22h6l-1 4h-4z" fill="' + B + '"/><g fill="' + C + '" stroke="none"><circle cx="14" cy="29.5" r="1.3"/><circle cx="11" cy="33" r="1.2" opacity=".8"/><circle cx="17" cy="33" r="1.2" opacity=".8"/><circle cx="14" cy="34" r="1.1" opacity=".8"/><circle cx="8.5" cy="37" r="1" opacity=".55"/><circle cx="12.3" cy="37.5" r="1" opacity=".55"/><circle cx="15.7" cy="37.5" r="1" opacity=".55"/><circle cx="19.5" cy="37" r="1" opacity=".55"/></g>',
      laser: body(9.5, 9) + '<path d="M11.5 22h5v3h-5z" fill="' + B + '"/><circle cx="14" cy="35" r="4" fill="' + C + '" opacity=".3" stroke="none"/><path d="M14 26.5v8.5" stroke="' + C + '" stroke-width="2"/><circle cx="14" cy="35" r="1.6" fill="' + C + '" stroke="none"/>',
      charcoal: '<g transform="rotate(14 14 20)"><rect x="9" y="3" width="10" height="33" rx="2" fill="' + C + '"/><path d="M12 8v6M16 16v7M12.5 24v6" opacity=".45"/></g>'
    };
    return '<svg viewBox="0 0 28 40" fill="none" stroke="' + S + '" stroke-width="1.1" stroke-linejoin="round" stroke-linecap="round">' + T[k] + '</svg>';
  };
  function refreshPens() {
    const g = $('#pens'); g.innerHTML = '';
    A.tree.pens.forEach((p, i) => {
      const b = document.createElement('button'); b.className = 'pen'; b.dataset.i = i; b.title = p.name + ' — click again for colour, size and more. Drag to reorder.';
      b.innerHTML = A.penIcon(p) + '<span></span>';
      b.lastChild.textContent = p.name;
      b.onclick = () => pickPen(i);
      b.oncontextmenu = e => {
        e.preventDefault(); A.tree.penIdx = i; A.setTool('pen'); refreshPens();
        menu(e.clientX, e.clientY, [{ head: p.name }, ['Colour, size and more…', () => A.penMenu(i)], ['Brush settings', () => openPanel(true)], A.keyItem ? A.keyItem('pen' + (i + 1), e.clientX, e.clientY) : null, null, ['Duplicate', acts.addPen], ['Delete pen', () => { if (A.tree.pens.length < 2) return toast('Keep at least one pen'); A.tree.pens.splice(i, 1); A.tree.penIdx = Math.max(0, i - 1); refreshPens(); A.dirty(); }]]);
      };
      g.append(b);
    });
    const pen = A.pen(), sw = $('#swatches'); sw.innerHTML = '';
    for (const c of SW) { const b = document.createElement('button'); b.className = 'sw' + (c === pen.color.toLowerCase() ? ' on' : ''); b.style.background = A.vc(c); b.title = 'Ink color'; b.onclick = () => setColor(c); sw.append(b); }
    const ci = document.createElement('input'); ci.type = 'color'; ci.value = pen.color; ci.title = 'Custom color'; ci.oninput = () => setColor(ci.value, true); sw.append(ci);
    $('#penSize').value = pen.size; $('#penSizeV').textContent = pen.size + ' px';
    A.onTool(); if (!$('#brushPanel').hidden) buildPanel();
  }
  function setColor(c, live) {
    A.pen().color = c; A.recolorSel(c); if (A.tool !== 'lasso') A.setTool('pen'); A.dirty();
    if (live) { $$('.pen')[A.tree.penIdx].querySelectorAll('path').forEach((p, i) => i && p.setAttribute('fill', A.vc(c))); drawPreview(); } else refreshPens();
  }
  $('#penSize').oninput = e => { A.pen().size = +e.target.value; $('#penSizeV').textContent = e.target.value + ' px'; if (!$('#brushPanel').hidden) buildPanel(); A.dirty(); };

  // ---------- brush settings panel ----------
  const SPEC = [
    'Tip', ['size', 'Size', .5, 300, .5], ['op', 'Opacity', 1, 100, 1], ['flow', 'Flow', 1, 100, 1, 'stamp'], ['hard', 'Hardness', 0, 100, 1, 'round'],
    ['sp', 'Spacing', 2, 200, 1, 'stamp'], ['ang', 'Tip angle', 0, 180, 1, 'chisel'], ['rnd', 'Tip thickness', 2, 100, 1, 'chisel'],
    'Pen dynamics', ['pS', 'Pressure → size', 0, 100, 1], ['pO', 'Pressure → opacity', 0, 100, 1, 'notchisel'], ['gamma', 'Pressure curve', 30, 300, 5],
    ['min', 'Minimum size', 1, 100, 1], ['tilt', 'Tilt → size', 0, 100, 1], ['vel', 'Speed → thinner', 0, 100, 1],
    'Stroke shape', ['smooth', 'Stabilizer', 0, 100, 1], ['tIn', 'Taper start', 0, 200, 1], ['tOut', 'Taper end', 0, 200, 1],
    'Texture', ['sc', 'Scatter', 0, 200, 1, 'notchisel'], ['sj', 'Size jitter', 0, 100, 1, 'notchisel']
  ];
  function openPanel(show) { const p = $('#brushPanel'); if (show) { p.hidden = false; buildPanel(); } else if (!p.hidden) gone(p, 'out-right', () => p.hidden = true); }
  function drawPreview() {
    const c = $('#brushPanel canvas'); if (!c) return;
    const d = devicePixelRatio || 1, w = c.clientWidth || 266, h = 84; c.width = w * d; c.height = h * d;
    const x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0);
    Brush.draw(x, Brush.sample(A.pen(), w, h), 1, 0, 0, w, h, A.themeDark ? A.vc(A.pen().color) : A.pen().color);
  }
  function buildPanel() {
    const el = $('#brushPanel'), pen = A.pen(), stamp = Brush.snap(pen).stamp, top = el.scrollTop; el.innerHTML = '';
    const h = document.createElement('h3'); h.textContent = 'Brush settings'; const x = document.createElement('button'); x.className = 'x'; x.textContent = '×'; x.onclick = () => openPanel(false); h.append(x);
    el.append(h, document.createElement('canvas'));
    const row = (label, ctrl) => { const r = document.createElement('div'); r.className = 'bp'; const l = document.createElement('span'); l.textContent = label; r.append(l, ctrl); el.append(r); return r; };
    const name = document.createElement('input'); name.type = 'text'; name.value = pen.name; name.oninput = () => { pen.name = name.value; $$('.pen span')[A.tree.penIdx].textContent = pen.name; A.dirty(); }; row('Name', name);
    const sel = (key, opts) => { const s = document.createElement('select'); s.innerHTML = opts.map(o => '<option value="' + o[0] + '">' + o[1] + '</option>').join(''); s.value = pen[key]; s.onchange = () => { pen[key] = s.value; A.dirty(); refreshPens(); }; return s; };
    row('Tip shape', sel('tip', [['round', 'Round'], ['chisel', 'Chisel (flat)'], ['pencil', 'Pencil grain']]));
    row('Blend', sel('blend', [['normal', 'Normal'], ['multiply', 'Highlighter (see-through)']]));
    for (const s of SPEC) {
      if (typeof s === 'string') { const t = document.createElement('h4'); t.textContent = s; el.append(t); continue; }
      const [key, label, min, max, step, only] = s;
      const rg = document.createElement('input'); rg.type = 'range'; rg.min = min; rg.max = max; rg.step = step; rg.value = pen[key];
      const nm = document.createElement('input'); nm.type = 'number'; nm.min = min; nm.max = max; nm.step = step; nm.value = pen[key];
      const r = row(label, rg); r.append(nm);
      if ((only === 'stamp' && !stamp) || (only === 'round' && pen.tip !== 'round') || (only === 'chisel' && pen.tip !== 'chisel') || (only === 'notchisel' && pen.tip === 'chisel')) r.classList.add('dim');
      const set = v => {
        v = Math.min(max, Math.max(min, +v || min)); pen[key] = v; rg.value = nm.value = v; drawPreview(); A.dirty();
        if (key === 'size') { $('#penSize').value = v; $('#penSizeV').textContent = v + ' px'; }
      };
      rg.oninput = () => set(rg.value); nm.onchange = () => set(nm.value);
      rg.onchange = () => { if (Brush.snap(pen).stamp !== stamp) buildPanel(); };
    }
    const bt = document.createElement('div'); bt.className = 'pbtns';
    const mk = (t, fn) => { const b = document.createElement('button'); b.className = 'btn'; b.textContent = t; b.onclick = fn; bt.append(b); };
    mk('Save as new pen', acts.addPen);
    mk('Restore default pens', () => { if (confirm('Replace all pens with the default set?')) { A.tree.pens = A.defaultPens(); A.tree.penIdx = 0; refreshPens(); A.dirty(); } });
    el.append(bt); el.scrollTop = top; drawPreview();
  }

  // ---------- keyboard ----------
  // Space, Delete and Escape are fixed; every other shortcut is defined (and can be changed) in keys.js.
  document.addEventListener('keydown', e => {
    const ed = editing();
    if (e.key === ' ' && !ed) { A.space = true; e.preventDefault(); }
    else if (e.key === 'Delete' && ed && A.selObj && A.objEl(A.selObj.id) && getSelection().isCollapsed && document.activeElement.closest('.obj') && !document.activeElement.closest('.cell,textarea,input')) { e.preventDefault(); document.activeElement.blur(); A.deleteSel(); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && !ed) { if (A.deleteSel()) e.preventDefault(); }
    else if (e.key === 'Escape') { if (ed) document.activeElement.blur(); $$('.menu:not(#slash),.dlg').forEach(m => gone(m, m.classList.contains('dlg') ? 'out-dlg' : 'out-pop', () => m.remove())); document.body.classList.remove('peek'); A.setTool(A.tool === 'lasso' ? 'type' : A.tool); }
  });
  const pickPen = i => { if (A.tool === 'pen' && A.tree.penIdx === i) return A.penMenu ? A.penMenu(i) : openPanel($('#brushPanel').hidden); A.tree.penIdx = i; A.setTool('pen'); refreshPens(); A.dirty(); };
  // ---------- drag to reorder (toolbar buttons, pens, tool panel, PDF pages) ----------
  // Press on an item and move it along the row (or around the grid); a marker shows where it will land. A plain click
  // still works as a click.
  A.reorder = (box, sel, axis, done, ok) => {
    box.addEventListener('pointerdown', e => {
      const it = e.target.closest(sel); if (!it || !box.contains(it) || (e.pointerType === 'mouse' && e.button !== 0) || (ok && !ok(it))) return;
      const ax = typeof axis === 'function' ? axis() : axis, sx = e.clientX, sy = e.clientY; let on = false, ghost = null, mk = null, target = null, after = false;
      const items = () => [...box.querySelectorAll(sel)].filter(x => x !== it && x.parentNode === it.parentNode && x.offsetParent);
      const mv = ev => {
        const dx = ev.clientX - sx, dy = ev.clientY - sy;
        if (document.body.classList.contains('idrag')) return;
        if (!on) { if (Math.hypot(dx, dy) < 9 || (ax === 'x' && Math.abs(dy) > Math.abs(dx)) || (ax === 'y' && Math.abs(dx) > Math.abs(dy) * 1.5 && Math.abs(dx) > 30)) return; on = true;
          const r = it.getBoundingClientRect(); ghost = it.cloneNode(true); ghost.className += ' reo-ghost'; ghost.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
          document.body.append(ghost); it.classList.add('reo-src'); mk = document.createElement('div'); mk.className = 'reo-mark ' + (ax === 'y' ? 'h' : 'v'); document.body.append(mk); }
        ghost.style.transform = 'translate(' + dx + 'px,' + dy + 'px) rotate(' + (ax === 'y' ? 0 : 2) + 'deg)';
        let best = null, bd = 1e9; for (const x of items()) { const q = x.getBoundingClientRect(), d = Math.hypot(ev.clientX - (q.left + q.width / 2), ev.clientY - (q.top + q.height / 2)); if (d < bd) { bd = d; best = x; } }
        target = best; if (!best) return; const q = best.getBoundingClientRect(); after = ax === 'y' ? ev.clientY > q.top + q.height / 2 : ev.clientX > q.left + q.width / 2;
        if (ax === 'y') Object.assign(mk.style, { left: q.left + 'px', width: q.width + 'px', top: (after ? q.bottom : q.top) - 1.5 + 'px', height: '3px' });
        else Object.assign(mk.style, { top: q.top + 'px', height: q.height + 'px', left: (after ? q.right : q.left) - 1.5 + 'px', width: '3px' });
      };
      const up = () => {
        removeEventListener('pointermove', mv, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); if (!on) return;
        ghost.remove(); mk.remove(); it.classList.remove('reo-src');
        const eat = ev => { ev.stopPropagation(); ev.preventDefault(); }; addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => removeEventListener('click', eat, true), 200);   // the release is not a click
        if (target) { if (after) target.after(it); else target.before(it); it.classList.add('reo-drop'); setTimeout(() => it.classList.remove('reo-drop'), 300); done(it, [...it.parentNode.children].filter(x => x.matches(sel))); }
      };
      addEventListener('pointermove', mv, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
    }, true);
  };
  // toolbar buttons keep the order you give them, per group
  const rkey = b => b.dataset.act ? b.dataset.act + ':' + (b.dataset.tool || '') : b.id;
  const rgroups = () => $$('#ribbon .rp').flatMap(p => [...p.querySelectorAll(':scope > .rg')].map((g, i) => ({ g, k: p.dataset.panel + ':' + i })));
  function applyRibbonOrder() { const o = st().ribbonOrder || {}; for (const { g, k } of rgroups()) if (o[k]) for (const key of o[k]) { const b = [...g.children].find(x => x.classList.contains('rb') && rkey(x) === key); b && g.append(b); } }
  for (const { g, k } of rgroups()) A.reorder(g, '.rb', 'x', (it, list) => { (st().ribbonOrder = st().ribbonOrder || {})[k] = list.map(rkey); A.dirty(); }, it => it.parentNode === g);
  A.reorder($('#pens'), '.pen', 'x', (it, list) => {
    const pens = A.tree.pens, cur = A.pen(); A.tree.pens = list.map(b => pens[+b.dataset.i]); A.tree.penIdx = Math.max(0, A.tree.pens.indexOf(cur)); refreshPens(); A.dirty(); A.rebuildDock && A.rebuildDock();
  });
  A.applyRibbonOrder = applyRibbonOrder;
  A.fmt = fmt; A.setSize = setSize;
  A.ui = { showTab, editing, pickPen, refreshPens, openPanel, addPage, applyNav, toggleRibbon: () => setRibbon(!st().ribbonMin), toggleNav: () => A.Panes && A.Panes.toggle('nav'), toggleTheme: () => setTheme(!A.themeDark), act: k => acts[k]() };
  document.addEventListener('keyup', e => { if (e.key === ' ') A.space = false; });
  addEventListener('blur', () => { A.space = false; });
  addEventListener('beforeunload', () => { A.flush(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) A.flush(); });
  document.addEventListener('contextmenu', e => { if (!e.target.closest('input,textarea,[contenteditable=true]')) e.preventDefault(); });

  // ---------- start ----------
  try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch (e) { }
  A.load().then(() => {
    const s = st();
    $('#erMode').value = s.eraserMode; $('#erSize').value = s.eraserSize; $('#setTouch').checked = s.touchDraw; $('#setAuto').checked = s.autoInk; $('#setNatInk').parentNode.hidden = !(window.inkNative && inkNative.wetSend) || !!window.INK_SIDE; $('#setNatInk').checked = !!s.nativeInk; $('#setNatInk').onchange = e => { s.nativeInk = e.target.checked; A.dirty(); A.natInkSet && A.natInkSet(e.target.checked); }; if (s.nativeInk && A.natInkSet && !(A.natInk && A.natInk.ready)) A.natInkSet(true); $('#setPenStats').checked = !!s.penStats; $('#setPenStats').onchange = e => { s.penStats = e.target.checked; A.dirty(); }; $('#setMath').checked = !!s.inkMath; $('#setShape').checked = s.inkShape !== false; $('#setShape').onchange = e => { s.inkShape = e.target.checked; A.dirty(); };
    $('#themeLbl').textContent = A.themeDark ? 'Light mode' : 'Dark mode';
    applyAccent();
    applyNav(); applyRibbonOrder(); document.body.classList.toggle('rmin', !!s.ribbonMin);
    refreshPens(); A.setTool('type'); A.onShapeSel();
    // every part of the app hooks into onReady as its script loads: wait until all scripts have run, or the notes can finish loading first and later parts (Properties, rulers) never start
    const go = () => A.onReady && A.onReady(); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go, { once: true }); else go();
    if (A.noStore) toast('This browser blocked storage; notes will not be saved. Use the InkNote desktop app.');
  });
})();
