// Layout editor: a small picture of the window. Drag the panes and the tool panel to a side, beside or above each
// other, to Floating or to Hidden; drag the line between two panes to share the room; start from a ready-made layout
// or save your own. Every change applies straight away.
(() => {
  const A = App, st = () => A.tree.settings, $$ = (r, s) => [...r.querySelectorAll(s)];
  const PANES = ['nav', 'thumbs', 'marks', 'layers', 'review', 'claude', 'refs', 'outline'], AREAS = ['left', 'right', 'top', 'bottom', 'float', 'hide'];
  const BUILTIN = {
    'Default': { panes: { nav: { shown: true, mode: 'left', pin: true, lane: 0, ord: 0 }, thumbs: { shown: true, mode: 'right', pin: true, lane: 0, ord: 0 }, marks: { shown: true, mode: 'right', pin: true, lane: 0, ord: 1 }, layers: { shown: false, mode: 'float', anchor: 'r' } }, dock: 'right', ribbon: true, bars: { zoom: 'br', pages: 'bc' } },
    'Writing': { panes: { nav: { shown: true, mode: 'left', pin: true, lane: 0, ord: 0 }, thumbs: { shown: false }, marks: { shown: false }, layers: { shown: false } }, dock: 'right', ribbon: true, bars: { zoom: 'br', pages: 'bc' } },
    'Reading PDFs': { panes: { nav: { shown: true, mode: 'left', pin: false }, thumbs: { shown: true, mode: 'left', pin: true, lane: 0, ord: 0 }, marks: { shown: true, mode: 'right', pin: true, lane: 0, ord: 0 }, layers: { shown: false } }, dock: 'right', ribbon: true, bars: { zoom: 'br', pages: 'br' } },
    'Drawing': { panes: { nav: { shown: true, mode: 'left', pin: false }, thumbs: { shown: false }, marks: { shown: false }, layers: { shown: true, mode: 'right', pin: true, lane: 0, ord: 0 } }, dock: 'left', ribbon: true, bars: { zoom: 'dock', pages: 'bc' } },
    'Focus': { panes: { nav: { shown: true, mode: 'left', pin: false }, thumbs: { shown: true, mode: 'right', pin: false }, marks: { shown: false }, layers: { shown: false } }, dock: 'float', ribbon: false, bars: { zoom: 'dock', pages: 'dock' } }
  };
  const BARPOS = [['tl', 'Top left'], ['tc', 'Top middle'], ['tr', 'Top right'], ['bl', 'Bottom left'], ['bc', 'Bottom middle'], ['br', 'Bottom right'], ['dock', 'In the tool panel']];
  const KEEP = ['shown', 'mode', 'pin', 'lane', 'ord', 'anchor', 'x', 'y', 'w', 'h', 'fr', 'lastSide'];
  const cfg = id => A.Panes.cfg(id), clone = o => JSON.parse(JSON.stringify(o));
  const areaOf = id => { if (id === 'dock') { const m = st().dock.mode; return m === 'hide' ? 'hide' : m; } const c = cfg(id); return !c.shown ? 'hide' : c.mode; };
  const nameOf = id => id === 'dock' ? 'Tool panel' : A.Panes.DEF[id].title;
  const user = () => st().layoutPresets = st().layoutPresets || [];

  // ---------- presets ----------
  function capture() {
    const panes = {}; for (const id of PANES) { const c = cfg(id), o = {}; for (const k of KEEP) if (c[k] !== undefined) o[k] = c[k]; panes[id] = o; }
    return clone({ panes, dock: st().dock.mode, ribbon: !st().ribbonMin, bars: st().bars || {}, laneSize: st().laneSize || {} });
  }
  function apply(p) {
    for (const id in p.panes) { const c = cfg(id); if (p.laneSize) for (const k of KEEP) delete c[k]; c.fr = 1; Object.assign(c, clone(p.panes[id])); }
    if (p.laneSize) st().laneSize = clone(p.laneSize);
    A.Panes.layout(true); if (st().dock.mode !== p.dock) A.setDock(p.dock);
    if (!!st().ribbonMin === p.ribbon) A.ui.toggleRibbon();
    for (const b in p.bars) A.setBar(b, p.bars[b]);
    A.dirty(); draw();
  }
  function presetRow() {
    const pre = dlg.querySelector('.lpre'); pre.innerHTML = '<span>Start from</span>';
    const btn = (name, fn, mine) => { const b = document.createElement('button'); b.className = 'tbtn' + (mine ? ' mine' : ''); b.textContent = name; b.onclick = fn; pre.append(b); return b; };
    for (const n in BUILTIN) btn(n, () => apply(BUILTIN[n]));
    user().forEach((u, i) => {
      const b = btn(u.name, () => apply(u.p), true); b.title = 'Your layout. Right-click to update, rename or delete it';
      const menu = (x, y) => A.menu(x, y, [{ head: u.name }, ['Update to the current layout', () => { u.p = capture(); A.dirty(); A.toast('“' + u.name + '” updated'); }], ['Rename', () => nameBox(u.name, v => { u.name = v; A.dirty(); presetRow(); }, b)], null, ['Delete', () => { user().splice(i, 1); A.dirty(); presetRow(); }]]);
      b.oncontextmenu = e => { e.preventDefault(); menu(e.clientX, e.clientY); };
      const m = document.createElement('i'); m.className = 'lmore'; m.title = 'More'; m.textContent = '⋯'; m.onclick = e => { e.stopPropagation(); const r = m.getBoundingClientRect(); menu(r.left, r.bottom + 4); }; b.append(m);
    });
    const add = btn('+ Save current…', () => nameBox('', v => { user().push({ name: v, p: capture() }); A.dirty(); presetRow(); A.toast('Layout saved as “' + v + '”'); }, add)); add.classList.add('ladd'); add.title = 'Save how the window is arranged now as a layout you can come back to';
  }
  function nameBox(val, done, at) {   // a small inline box to type a name
    const inp = document.createElement('input'); inp.className = 'lname'; inp.value = val; inp.placeholder = 'Name'; at.replaceWith(inp); inp.focus(); inp.select(); let fin = false;
    const end = ok => { if (fin) return; fin = true; const v = inp.value.trim(); if (ok && v) done(v); else presetRow(); };
    inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') end(true); if (e.key === 'Escape') end(false); }; inp.onblur = () => end(true);
  }

  // ---------- moving things ----------
  function move(id, t) {
    if (id === 'dock') { A.setDock(t.area === 'hide' ? 'hide' : t.area); return draw(); }
    const c = cfg(id);
    if (t.area === 'hide') c.shown = false;
    else if (t.area === 'float') { c.shown = true; c.mode = 'float'; if (c.anchor == null) c.anchor = 'r'; }
    else {
      const others = PANES.filter(o => o !== id && cfg(o).shown && cfg(o).mode === t.area && cfg(o).pin);
      c.shown = true; c.mode = t.area; c.lastSide = t.area; c.pin = true;
      if (t.newLane != null) { for (const o of others) if ((cfg(o).lane || 0) >= t.newLane) cfg(o).lane = (cfg(o).lane || 0) + 1; c.lane = t.newLane; c.ord = 0; }
      else { const row = others.filter(o => (cfg(o).lane || 0) === t.lane).sort((a, b) => (cfg(a).ord || 0) - (cfg(b).ord || 0)); row.splice(t.index, 0, id); row.forEach((o, k) => { cfg(o).ord = k; }); c.lane = t.lane; }
    }
    A.dirty(); A.Panes.layout(true, id); draw();
  }

  // ---------- the picture ----------
  let dlg = null, dragging = false;
  function chip(id) {
    const c = id === 'dock' ? null : cfg(id), el = document.createElement('div'); el.className = 'lchip' + (id === 'dock' ? ' dock' : '') + (c && !c.pin && c.shown && c.mode !== 'float' ? ' tucked' : '');
    el.dataset.id = id; const t = document.createElement('span'); t.textContent = nameOf(id); el.append(t);
    el.addEventListener('pointerdown', e => { if (!e.target.closest('button,select')) grab(e, el); });
    if (c && c.shown && c.mode !== 'float' && c.mode !== undefined && areaOf(id) !== 'hide') {
      const pin = document.createElement('button'); pin.className = 'lpin' + (c.pin ? ' on' : ''); pin.title = c.pin ? 'Pinned open. Click to tuck it away (it slides out from a tab)' : 'Tucked away. Click to pin it open';
      pin.innerHTML = '<svg viewBox="0 0 20 20"><path d="M12.5 2.5l5 5-3 1-3.5 3.5.5 4-1.5 1.5-3.5-3.5L3 17.5M6.5 10.5L4.5 9 6 7.5l4 .5L13.5 4.5z"/></svg>';
      pin.onclick = () => { c.pin = !c.pin; A.dirty(); A.Panes.layout(); draw(); }; el.append(pin);
    }
    if (c && c.shown && c.mode === 'float') {
      const s = document.createElement('select'); s.title = 'Where it floats'; [['l', 'beside left'], ['r', 'beside right'], ['', 'anywhere']].forEach(([v, n]) => { const o = document.createElement('option'); o.value = v; o.textContent = n; s.append(o); });
      s.value = c.anchor || ''; s.onchange = () => { c.anchor = s.value; A.dirty(); A.Panes.layout(true, id); }; el.append(s);
    }
    return el;
  }
  // the line between two panes in the picture: drag it to share the room, just like in the window
  function splitter(lane, vertical) {
    const z = document.createElement('div'); z.className = 'lsz'; z.title = 'Drag to make one pane bigger (double-click to even them out)';
    z.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation(); const a = z.previousElementSibling, b = z.nextElementSibling, ia = a.dataset.id, ib = b.dataset.id;
      const dim = el => vertical ? el.getBoundingClientRect().height : el.getBoundingClientRect().width, sa = dim(a), sb = dim(b), fa = cfg(ia).fr || 1, fb = cfg(ib).fr || 1, p0 = vertical ? e.clientY : e.clientX;
      const real = id => document.querySelector('.pane.docked[data-id="' + id + '"]');
      try { z.setPointerCapture(e.pointerId); } catch (_) { } z.classList.add('on'); dragging = true;
      const mv = ev => {
        const na = Math.max(26, Math.min(sa + sb - 26, sa + (vertical ? ev.clientY : ev.clientX) - p0)), tot = fa + fb; cfg(ia).fr = tot * na / (sa + sb); cfg(ib).fr = tot - cfg(ia).fr;
        for (const [el, id] of [[a, ia], [b, ib]]) { el.style.flex = cfg(id).fr + ' 1 0'; const r = real(id); if (r) r.style.flex = cfg(id).fr + ' 1 0'; }
      };
      const up = () => { z.removeEventListener('pointermove', mv); z.removeEventListener('pointerup', up); z.removeEventListener('pointercancel', up); z.classList.remove('on'); dragging = false; A.dirty(); A.Panes.layout(); };
      z.addEventListener('pointermove', mv); z.addEventListener('pointerup', up); z.addEventListener('pointercancel', up);
    });
    z.ondblclick = () => { for (const el of [z.previousElementSibling, z.nextElementSibling]) cfg(el.dataset.id).fr = 1; A.dirty(); A.Panes.layout(); draw(); };
    return z;
  }
  function draw() {
    if (!dlg || dragging) return; const card = dlg.querySelector('.dcard');
    for (const a of AREAS) {
      const box = card.querySelector('.larea[data-a="' + a + '"] .lin'); box.innerHTML = '';
      const ids = PANES.filter(id => areaOf(id) === a);
      if (a === 'float' || a === 'hide') { if (areaOf('dock') === a) box.append(chip('dock')); ids.forEach(id => box.append(chip(id))); continue; }
      const extra = document.createElement('div'); extra.className = 'lextra'; const lanesEl = document.createElement('div'); lanesEl.className = 'llanes'; box.append(extra, lanesEl);
      if (areaOf('dock') === a) extra.append(chip('dock'));
      ids.filter(id => !cfg(id).pin).forEach(id => extra.append(chip(id)));
      const lanes = []; ids.filter(id => cfg(id).pin).sort((x, y) => (cfg(x).lane || 0) - (cfg(y).lane || 0) || (cfg(x).ord || 0) - (cfg(y).ord || 0))
        .forEach(id => { const l = cfg(id).lane || 0; let g = lanes.find(x => x.l === l); if (!g) lanes.push(g = { l, ids: [] }); g.ids.push(id); });
      lanes.forEach((g, i) => {
        const L = document.createElement('div'); L.className = 'llane'; L.dataset.lane = i;
        g.ids.forEach((id, k) => { if (k) L.append(splitter(L, a === 'left' || a === 'right')); const ch = chip(id); ch.style.flex = (cfg(id).fr || 1) + ' 1 0'; L.append(ch); });
        lanesEl.append(L);
      });
    }
    card.querySelector('.lrib').checked = !st().ribbonMin;
    card.querySelectorAll('.lbarsel').forEach(s => { s.value = (st().bars || {})[s.dataset.bar] || (s.dataset.bar === 'zoom' ? 'br' : 'bc'); });
  }

  // ---------- dragging a part to a new place, with a space opening where it will land ----------
  function grab(e, el) {
    e.preventDefault(); const id = el.dataset.id, r0 = el.getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
    let on = false, ghost = null, ph = null, tgt = null;
    const card = dlg.querySelector('.dcard'), inR = (r, x, y) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    function place(x, y) {
      const area = $$(card, '.larea').find(a => inR(a.getBoundingClientRect(), x, y)); tgt = null; if (!area) return ph.remove();
      const a = area.dataset.a, lin = area.querySelector('.lin'); $$(card, '.larea,.llane').forEach(n => n.classList.remove('hot')); area.classList.add('hot');
      if (id === 'dock' || a === 'float' || a === 'hide') { tgt = { area: a }; const box = area.querySelector('.lextra') || lin; if (ph.parentNode !== box) box.append(ph); ph.className = 'lph'; return; }
      const vert = a === 'left' || a === 'right', lanesEl = area.querySelector('.llanes'), lanes = $$(lanesEl, '.llane');
      const lane = lanes.find(L => inR(L.getBoundingClientRect(), x, y));
      if (lane) {   // in a lane: between the panes already there
        lane.classList.add('hot'); const items = $$(lane, '.lchip').filter(c => c !== el); let idx = items.findIndex(c => { const q = c.getBoundingClientRect(); return vert ? y < q.top + q.height / 2 : x < q.left + q.width / 2; }); if (idx < 0) idx = items.length;
        tgt = { area: a, lane: +lane.dataset.lane, index: idx }; ph.className = 'lph in' + (vert ? ' v' : ' h');
        const ref = items[idx] || null, at = ref ? (ref.previousElementSibling && ref.previousElementSibling.classList.contains('lsz') ? ref.previousElementSibling : ref) : null;
        if (ph.parentNode !== lane || ph.nextElementSibling !== at) lane.insertBefore(ph, at);
      } else {   // beside the lanes: a new lane of its own
        const rs = lanes.map(L => L.getBoundingClientRect()), outerFirst = a === 'left' || a === 'top';
        let k = rs.filter(q => vert ? (outerFirst ? x > q.left + q.width / 2 : x < q.left + q.width / 2) : (outerFirst ? y > q.top + q.height / 2 : y < q.top + q.height / 2)).length;
        tgt = { area: a, newLane: k }; ph.className = 'lph lane' + (vert ? ' v' : ' h');
        const ref = lanes[k] || null; if (ph.parentNode !== lanesEl || ph.nextElementSibling !== ref) lanesEl.insertBefore(ph, ref);
      }
    }
    const mv = ev => {
      if (!on) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return; on = true; dragging = true;
        ghost = el.cloneNode(true); ghost.className = el.className + ' lghost'; ghost.style.width = r0.width + 'px'; document.body.append(ghost);
        ph = document.createElement('div'); ph.className = 'lph'; el.classList.add('lsrc');
        const s = el.previousElementSibling && el.previousElementSibling.classList.contains('lsz') ? el.previousElementSibling : el.nextElementSibling && el.nextElementSibling.classList.contains('lsz') ? el.nextElementSibling : null; if (s) s.classList.add('lsrc');
        el.after(ph);
      }
      ghost.style.left = ev.clientX - (sx - r0.left) + 'px'; ghost.style.top = ev.clientY - (sy - r0.top) + 'px';
      place(ev.clientX, ev.clientY);
    };
    const up = () => {
      removeEventListener('pointermove', mv, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); if (!on) return;
      dragging = false; $$(card, '.hot').forEach(n => n.classList.remove('hot'));
      const t = tgt; if (ghost) { const r = ph.isConnected ? ph.getBoundingClientRect() : r0; ghost.classList.add('land'); ghost.style.left = r.left + 'px'; ghost.style.top = r.top + 'px'; setTimeout(() => ghost.remove(), 140); }
      if (t) move(id, t); else draw();
    };
    addEventListener('pointermove', mv, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
  }

  A.layoutEditor = () => {
    document.querySelectorAll('.dlg').forEach(d => d.remove());
    dlg = document.createElement('div'); dlg.className = 'dlg';
    dlg.innerHTML = '<div class="dcard lay"><h3>Layout</h3><p>Drag the parts of the window to where you want them: into a column with other panes, beside them, to Floating or to Hidden. Drag the line between two panes to give one more room. The pin keeps a pane open; unpinned panes tuck away as tabs. Changes apply as you go.</p>'
      + '<div class="lpre"></div>'
      + '<div class="lwin"><div class="ltop">Tabs <label><input type="checkbox" class="lrib"> Toolbar</label></div><div class="lmid">'
      + '<div class="larea side" data-a="left"><b>Left</b><div class="lin"></div></div>'
      + '<div class="lcenter"><div class="larea edge" data-a="top"><b>Top</b><div class="lin"></div></div><div class="lpage">Canvas</div><div class="larea edge" data-a="bottom"><b>Bottom</b><div class="lin"></div></div></div>'
      + '<div class="larea side" data-a="right"><b>Right</b><div class="lin"></div></div></div></div>'
      + '<div class="ltrays"><div class="larea" data-a="float"><b>Floating</b><div class="lin"></div></div><div class="larea" data-a="hide"><b>Hidden</b><div class="lin"></div></div></div>'
      + '<div class="lbars"><label>Zoom bar <select class="lbarsel" data-bar="zoom"></select></label><label>Page bar (PDFs) <select class="lbarsel" data-bar="pages"></select></label></div>'
      + '<div class="row lfoot"><button class="tbtn" data-k="tuck">Tuck away all side panes</button><button class="tbtn" data-k="pin">Pin all side panes</button><span style="flex:1"></span><button class="tbtn pri" data-k="done">Done</button></div></div>';
    const card = dlg.querySelector('.dcard');
    card.querySelectorAll('.lbarsel').forEach(s => { for (const [v, t] of BARPOS) { const o = document.createElement('option'); o.value = v; o.textContent = t; s.append(o); } s.onchange = () => A.setBar(s.dataset.bar, s.value); });
    card.querySelector('.lrib').onchange = e => { if (!!st().ribbonMin === e.target.checked) A.ui.toggleRibbon(); };
    card.querySelector('.lfoot').onclick = e => {
      const k = e.target.dataset.k;
      if (k === 'tuck' || k === 'pin') { for (const id of PANES) { const c = cfg(id); if (c.mode !== 'float') c.pin = k === 'pin'; } A.dirty(); A.Panes.layout(); draw(); }
      if (k === 'done') A.gone(dlg, 'out-dlg', () => { dlg.remove(); dlg = null; });
    };
    dlg.onclick = e => { if (e.target === dlg) A.gone(dlg, 'out-dlg', () => { dlg.remove(); dlg = null; }); };
    document.body.append(dlg); presetRow(); draw();
  };
  (A.paneHooks = A.paneHooks || []).push(() => { if (dlg && dlg.isConnected) draw(); });
})();
