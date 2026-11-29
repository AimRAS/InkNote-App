// Tabs for the pages and PDFs you have open, like a web browser's. Three places to keep them (View > Tabs, or right-click a tab):
//   Title bar  a row of tabs in the window's title bar
//   Bar        a strip of its own that you drag by its grip to the top, bottom, left or right edge, or leave floating
//   Pane       a "Tabs" pane like Layers or the Navigator: tuck it away, pin it, dock it or float it
// Each can show names or just icons. Click a tab to go to it, drag to reorder, middle-click or the x to close, + for a new page.
// Ctrl+Tab and Ctrl+Shift+Tab step through the tabs.
(() => {
  const A = App, $ = s => document.querySelector(s), st = () => A.tree.settings;
  const T = () => { const s = st(), t = s.tabs = s.tabs || {}; t.where = t.where || 'title'; t.show = t.show || 'names'; t.open = t.open || []; t.pdf = t.pdf || {}; t.bar = t.bar || { at: 'top' }; return t; };
  const nameOf = id => { const f = A.find(id); return f ? (f.node.title || 'Untitled page') : null; };
  const FILE = '<svg viewBox="0 0 20 20"><path d="M5.5 2.5h6l3.500 3.500v11.500h-9.500zM11.500 2.500v3.500h3.500"/></svg>'.replace(/\.500/g, '.5');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- the three places ----------
  const title = document.createElement('div'); title.id = 'gtTitle'; title.className = 'gtl'; $('#crumb').before(title);
  const bar = document.createElement('div'); bar.id = 'tabbar'; bar.hidden = true; bar.innerHTML = '<i class="gtgrip" title="Drag to move the tab bar: to an edge to dock it there, anywhere else to float it. Double-click to turn it. Right-click for options."></i><div class="gtl"></div>';
  const pane = document.createElement('div'); pane.className = 'gtpane'; pane.innerHTML = '<div class="gtl v"></div>';
  const lists = [title, bar.lastChild, pane.firstChild];
  const vert = () => { const b = T().bar; return b.at === 'left' || b.at === 'right' || (b.at === 'float' && !!b.vert); };

  let seen = new Set();
  function render() {
    if (!A.tree) return; const t = T(); t.open = t.open.filter(id => nameOf(id) != null); if (A.tree.cur && !t.open.includes(A.tree.cur)) t.open.push(A.tree.cur);
    const box = t.where === 'title' ? title : t.where === 'bar' ? bar.lastChild : t.where === 'pane' ? pane.firstChild : null;
    for (const l of lists) if (l !== box) l.innerHTML = '';
    if (!box) return; const icons = t.show === 'icons', v = box === pane.firstChild || (box === bar.lastChild && vert());
    box.className = 'gtl' + (v ? ' v' : '') + (icons ? ' icons' : ''); const keep = box.scrollLeft, keepY = box.scrollTop; box.innerHTML = '';
    for (const id of t.open) {
      const n = nameOf(id), d = document.createElement('div'); d.className = 'gtab' + (id === A.tree.cur ? ' on' : '') + (A.Split && A.Split.other() === id ? ' on2' : '') + (seen.size && !seen.has(id) ? ' new' : ''); d.dataset.id = id;
      d.title = A.pathTo(id).map(x => x.title || 'Untitled page').join('  ›  ') + (t.pdf[id] ? '  (PDF)' : '');
      d.innerHTML = '<i class="gti' + (t.pdf[id] ? ' f' : '') + '">' + (t.pdf[id] ? FILE : esc((n.trim()[0] || 'U').toUpperCase())) + '</i><span>' + esc(n) + '</span><button class="gtx" title="Close tab (middle-click)"><svg viewBox="0 0 12 12"><path d="M3 3l6 6M9 3l-6 6"/></svg></button>';
      box.append(d);
    }
    const p = document.createElement('button'); p.className = 'gtplus'; p.title = 'New page'; p.innerHTML = '<svg viewBox="0 0 12 12"><path d="M6 2v8M2 6h8"/></svg>'; box.append(p);
    seen = new Set(t.open); box.scrollLeft = keep; box.scrollTop = keepY;
    const on = box.querySelector('.gtab.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function close(ids) {
    const t = T(), cur = A.tree.cur, i = t.open.indexOf(cur); let left = t.open.filter(id => !ids.includes(id));
    if (!left.length) { A.toast('The last tab stays open'); left = [cur]; }
    const next = left.includes(cur) ? null : (t.open.slice(i).find(id => left.includes(id)) || left[left.length - 1]);
    t.open = left; A.dirty(); if (A.Split && A.Split.other() && !left.includes(A.Split.other())) A.Split.close('other'); if (next) A.select(next); else render();
  }
  const step = d => { const o = T().open, i = o.indexOf(A.tree.cur); if (o.length > 1) A.select(o[(i + d + o.length) % o.length]); };

  function menu(e, id) {
    const t = T(), o = t.open, i = o.indexOf(id), ck = (on, s) => (on ? '✓ ' : '') + s, items = [];
    if (id && A.tabMenuExtra) items.push(...A.tabMenuExtra(id));
    if (id) items.push(['Close tab', () => close([id])], ['Close the other tabs', () => close(o.filter(x => x !== id))], ...(i < o.length - 1 ? [['Close tabs after this one', () => close(o.slice(i + 1))]] : []), null);
    items.push({ head: 'Show tabs in' }, { row: [[ck(t.where === 'title', 'Title bar'), () => set('title')], [ck(t.where === 'bar', 'Bar'), () => set('bar')], [ck(t.where === 'pane', 'Pane'), () => set('pane')], ['Off', () => set('off')]] },
      { head: 'Look' }, { row: [[ck(t.show === 'names', 'Names'), () => look('names')], [ck(t.show === 'icons', 'Icons only'), () => look('icons')]] });
    if (t.where === 'bar') items.push({ head: 'Bar position' }, { row: ['top', 'bottom', 'left', 'right', 'float'].map(k => [ck(t.bar.at === k, k[0].toUpperCase() + k.slice(1)), () => { t.bar.at = k; if (k === 'float') { t.bar.x = 60; t.bar.y = 20; } A.dirty(); apply(); }]) });
    A.menu(e.clientX, e.clientY, items);
  }
  for (const l of lists) {
    l.addEventListener('click', e => { const tab = e.target.closest('.gtab'); if (e.target.closest('.gtplus')) return $('#addRoot').click(); if (!tab) return; if (e.target.closest('.gtx')) return close([tab.dataset.id]); if (tab.dataset.id !== A.tree.cur) A.select(tab.dataset.id); });
    l.addEventListener('auxclick', e => { const tab = e.target.closest('.gtab'); if (tab && e.button === 1) { e.preventDefault(); close([tab.dataset.id]); } });
    l.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); });
    l.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); const tab = e.target.closest('.gtab'); menu(e, tab && tab.dataset.id); });
    l.addEventListener('wheel', e => { if (!l.classList.contains('v') && !e.ctrlKey) { l.scrollLeft += e.deltaY || e.deltaX; e.preventDefault(); } }, { passive: false });
    A.reorder(l, '.gtab', () => (l.classList.contains('v') ? 'y' : 'x'), (it, list) => { T().open = list.map(x => x.dataset.id); A.dirty(); render(); });
  }
  addEventListener('keydown', e => { if (e.ctrlKey && e.key === 'Tab' && A.tree) { e.preventDefault(); e.stopPropagation(); step(e.shiftKey ? -1 : 1); } }, true);

  // ---------- where they are ----------
  function placeBar() {
    const t = T(), b = t.bar, vcol = $('#vcol'), main = $('#main'); bar.hidden = t.where !== 'bar'; if (bar.hidden) return;
    if (b.at === 'top') main.before(bar); else if (b.at === 'bottom') main.after(bar); else if (b.at === 'left') vcol.before(bar); else if (b.at === 'right') vcol.after(bar); else vcol.append(bar);
    bar.className = b.at + (vert() ? ' v' : ' h') + (t.show === 'icons' ? ' icons' : '');
    if (b.at === 'float') { b.x = Math.max(0, Math.min(vcol.clientWidth - 60, b.x || 0)); b.y = Math.max(0, Math.min(vcol.clientHeight - 40, b.y || 0)); bar.style.left = b.x + 'px'; bar.style.top = b.y + 'px'; } else bar.style.left = bar.style.top = '';
  }
  function apply() {
    const t = T(); for (const k of ['title', 'bar', 'pane']) document.body.classList.toggle('tabs-' + k, t.where === k);
    placeBar(); A.Panes.avail('gtabs', t.where === 'pane'); render(); A.Panes.layout();
    $('#setTabs').value = t.where; $('#setTabLook').value = t.show; A.invalidate && A.invalidate();
  }
  function set(w) {
    const t = T(); t.where = w; A.dirty(); if (w === 'pane') A.Panes.set('gtabs', { shown: true, pin: true }); apply();
    A.toast({ title: 'Tabs are in the title bar', bar: 'Tabs are in their own bar. Drag its grip to move it.', pane: 'Tabs are in the Tabs pane', off: 'Tabs are off. Turn them back on in the View pane, under Window.' }[w]);
  }
  const look = v => { T().show = v; A.dirty(); apply(); };
  $('#setTabs').onchange = e => set(e.target.value); $('#setTabLook').onchange = e => look(e.target.value);
  A.tabsRender = render; A.tabsWhere = set; A.tabsLook = look; A.closeTab = id => close([id || A.tree.cur]);

  // moving the bar: follow the pointer; near an edge it docks there
  const grip = bar.firstChild;
  grip.addEventListener('pointerdown', e => {
    if (e.button) return; e.preventDefault(); const x0 = e.clientX, y0 = e.clientY; let on = false; grip.setPointerCapture(e.pointerId);
    grip.onpointermove = ev => {
      if (!on && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return; on = true; bar.classList.add('moving');
      const b = T().bar, m = $('#main').getBoundingClientRect(), v = $('#vcol').getBoundingClientRect();
      const at = ev.clientY < m.top + 26 ? 'top' : ev.clientY > m.bottom - 26 ? 'bottom' : ev.clientX < v.left + 36 ? 'left' : ev.clientX > v.right - 36 ? 'right' : 'float';
      if (at === 'float') { b.x = ev.clientX - v.left - 12; b.y = ev.clientY - v.top - 14; }
      if (at !== b.at) { b.at = at; placeBar(); render(); A.Panes.layout(); try { grip.setPointerCapture(e.pointerId); } catch (x) { } } else if (at === 'float') placeBar();
    };
    grip.onpointerup = grip.onpointercancel = () => { grip.onpointermove = grip.onpointerup = grip.onpointercancel = null; bar.classList.remove('moving'); if (on) { A.dirty(); apply(); } };
  });
  grip.addEventListener('dblclick', () => { const b = T().bar; if (b.at !== 'float') return; b.vert = !b.vert; A.dirty(); apply(); });
  bar.addEventListener('contextmenu', e => { if (!e.target.closest('.gtab')) { e.preventDefault(); menu(e, null); } });
  addEventListener('resize', () => { if (A.tree && T().where === 'bar' && T().bar.at === 'float') placeBar(); });

  const opened = A.onOpen; A.onOpen = () => { opened && opened(); if (!A.tree || !A.page) return; const t = T(), id = A.tree.cur; if (!t.open.includes(id)) { const i = t.open.indexOf(last); t.open.splice(i < 0 ? t.open.length : i + 1, 0, id); } if (A.page.doc) t.pdf[id] = 1; else delete t.pdf[id]; last = id; render(); };
  let last = null;
  const nav = A.renderNav; A.renderNav = function () { const r = nav && nav.apply(this, arguments); render(); return r; };
  const ready = A.onReady; A.onReady = () => {
    ready && ready(); A.Panes.add('gtabs', { title: 'Tabs', mode: 'left', w: 230, h: 240, shown: true, pin: false, ic: 'M2.5 15.5v-9h5l1.500 2h8.500v7zM9 8.500l1.500-2h5v2'.replace(/\.500/g, '.5') }, pane);
    last = A.tree.cur; apply();
  };
})();
