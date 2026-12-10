// Keyboard shortcuts (all changeable), the quick wheel, and the tool panel that can sit left, right or float.
(() => {
  const A = App, $ = s => document.querySelector(s), st = () => A.tree.settings;
  const pen = i => () => { if (A.tree.pens[i]) A.ui.pickPen(i); };
  const cyc = d => () => { const n = A.tree.pens.length; A.tree.penIdx = (A.tree.penIdx + d + n) % n; A.setTool('pen'); A.ui.refreshPens(); A.dirty(); };
  const size = f => () => { const p = A.pen(); p.size = Math.max(.5, Math.min(300, Math.round(p.size * f * 2) / 2)); A.ui.refreshPens(); A.dirty(); A.toast(p.name + ': ' + p.size + ' px'); };
  const go = d => () => { const l = []; A.walk(n => l.push(n)); const t = l[l.findIndex(n => n.id === A.tree.cur) + d]; t && A.select(t.id); };
  const tool = t => () => A.setTool(t);
  let mx = innerWidth / 2, my = innerHeight / 2; addEventListener('pointermove', e => { mx = e.clientX; my = e.clientY; }, true);

  const NAT = window.inkNative;   // set in the desktop app, where no key belongs to a browser
  // [id, name, group, default key, action, works while typing]
  const LIST = [
    ['type', 'Type', 'Tools', 'T', tool('type')], ['select', 'Select (lasso)', 'Tools', 'S', tool('lasso')], ['eraser', 'Eraser', 'Tools', 'E', tool('eraser')],
    ['pan', 'Pan', 'Tools', 'H', tool('pan')], ['fill', 'Fill (bucket)', 'Tools', 'F', tool('fill')], ['textsel', 'Select PDF text', 'Tools', 'X', tool('text')], ['find', 'Find on the page', 'Edit', 'Ctrl+F', () => A.openFind(), 1], ['thumbs', 'Pages (PDF)', 'View', 'Ctrl+G', () => A.Panes.toggle('thumbs'), 1], ['marks', 'Bookmarks', 'View', 'Ctrl+Shift+K', () => A.Panes.toggle('marks'), 1], ['nextSheet', 'Next PDF page', 'Pages', 'PageDown', () => A.stepSheet(1)], ['prevSheet', 'Previous PDF page', 'Pages', 'PageUp', () => A.stepSheet(-1)], ['bookmark', 'Bookmark this PDF page', 'Pages', 'Ctrl+Shift+B', () => A.toggleMark()], ['laser', 'Laser pointer pen', 'Tools', 'L', () => { let i = A.tree.pens.findIndex(p => p.glow); if (i < 0) i = A.tree.pens.push(A.laserPen()) - 1; A.tree.penIdx = i; A.setTool('pen'); A.ui.refreshPens(); A.dirty(); }], ['shapes', 'Shapes', 'Tools', 'D', tool('shape')], ['gap', 'Insert space', 'Tools', 'G', tool('gap')], ['pen', 'Current pen', 'Tools', 'P', () => A.setTool('pen')],
    ...Array.from({ length: 24 }, (_, i) => ['pen' + (i + 1), 'Pen ' + (i + 1), 'Pens', i < 9 ? String(i + 1) : '', pen(i)]),
    ['penNext', 'Next pen', 'Pens', ']', cyc(1)], ['penPrev', 'Previous pen', 'Pens', '[', cyc(-1)], ['bigger', 'Thicker pen', 'Pens', '.', size(1.25)], ['smaller', 'Thinner pen', 'Pens', ',', size(.8)],
    ['layers', 'Layers panel', 'Tools', 'Ctrl+L', () => A.toggleLayers(), 1], ['newLayer', 'New layer', 'Tools', '', () => A.Ly.add()],
    ['brush', 'Brush settings', 'Pens', 'B', () => A.ui.openPanel($('#brushPanel').hidden)], ['wheel', 'Quick wheel', 'Pens', 'Q', () => wheel(mx, my)],
    ['undo', 'Undo', 'Edit', 'Ctrl+Z', () => A.undo()], ['redo', 'Redo', 'Edit', 'Ctrl+Y', () => A.redo()], ['all', 'Select everything', 'Edit', 'Ctrl+A', () => A.selectAll()],
    ['dup', 'Duplicate selection', 'Edit', 'Ctrl+D', () => A.tool === 'shape' && Shapes.selected().length ? Shapes.duplicate() : A.dupSel(), 1], ['solve', 'Solve selected ink', 'Edit', 'Ctrl+M', () => A.solveSel()],
    ['newPage', 'New page', 'Pages', NAT ? 'Ctrl+N' : 'Alt+N', () => A.ui.addPage(null), 1], ['subPage', 'New page inside this one', 'Pages', NAT ? 'Ctrl+Shift+N' : 'Alt+Shift+N', () => A.addSubpage(), 1],
    ['prevPage', 'Previous page', 'Pages', 'Alt+ArrowUp', go(-1), 1], ['nextPage', 'Next page', 'Pages', 'Alt+ArrowDown', go(1), 1],
    ['openPdf', 'Open a PDF or Word document', 'Pages', 'Ctrl+O', () => $('#pdfFile').click(), 1], ['pdf', 'Export as PDF', 'Pages', 'Ctrl+P', () => A.exportPdf(), 1], ['save', 'Save (into the PDF or Word file)', 'Pages', 'Ctrl+S', () => A.savePdfFile(), 1], ['saveAs', 'Save a copy of the PDF or Word file as…', 'Pages', 'Ctrl+Shift+S', () => A.savePdfFile(true), 1],
    ['zoomIn', 'Zoom in', 'View', 'Ctrl+=', () => A.zoomBy(1.4), 1], ['zoomOut', 'Zoom out', 'View', 'Ctrl+-', () => A.zoomBy(1 / 1.4), 1], ['zoom1', 'Zoom to 100%', 'View', 'Ctrl+0', () => A.zoomTo(1), 1], ['fit', 'Fit everything', 'View', 'Ctrl+9', () => A.fit(), 1],
    ['ribbon', 'Show or hide the toolbar', 'View', 'Ctrl+F1', () => A.ui.toggleRibbon(), 1], ['nav', 'Navigator', 'View', 'Ctrl+\\', () => A.ui.toggleNav(), 1],
    ['focus', 'Hide toolbar and pages panel', 'View', 'Ctrl+Shift+F', () => focus(), 1],
    ['ruler', 'Rulers on or off', 'View', 'Shift+R', () => A.Ruler && A.Ruler.toggle()], ['rulerOpts', 'Ruler settings', 'View', '', () => A.Ruler && A.Ruler.options()], ['clearGuides', 'Delete all guides on this page', 'View', '', () => A.Ruler && A.Ruler.clearGuides()], ['snap', 'Snapping on or off', 'View', 'Ctrl+Shift+;', () => A.Snap && A.Snap.toggle()], ['track', 'Track changes on or off', 'Review', 'Ctrl+Shift+E', () => A.Review.setTrack(), 1], ['comment', 'New comment', 'Review', 'Ctrl+Alt+M', () => A.Review.newComment(), 1],
    ['askClaudeHere', 'Ask Claude about the selection', 'Review', 'Ctrl+Shift+J', () => A.Claude.inline(), 1], ['commentHere', 'Comment on the selection', 'Review', 'Ctrl+Shift+M', () => A.commentHere ? A.commentHere() : A.Review.newComment(), 1], ['askClaude', 'Ask Claude', 'Review', 'Ctrl+J', () => A.Panes.visible('claude') ? A.Panes.toggle('claude', false) : A.askClaude(), 1], ['review', 'Review pane', 'Review', 'Ctrl+Alt+R', () => A.Panes.toggle('review'), 1], ['history', 'Version history', 'Review', 'Ctrl+Alt+H', () => A.Review.openPane('history'), 1],
    ['copyLink', 'Copy a link to the selection (or to this page)', 'Edit', 'Ctrl+Alt+C', () => A.Links.copySel(), 1], ['insertLink', 'Insert a reference in text', 'Edit', 'Ctrl+Alt+K', () => A.Links.insert(), 1], ['splitFocus', 'Side by side: work on the other side', 'Pages', 'F6', () => A.Split.focus(), 1], ['splitSwap', 'Side by side: swap the two sides', 'Pages', '', () => A.Split.swap(), 1], ['splitClose', 'Side by side: close the other side', 'Pages', '', () => A.Split.close('other'), 1], ['goBack', 'Back (after following a link)', 'Pages', 'Alt+ArrowLeft', () => A.Links.back(), 1], ['goForward', 'Forward', 'Pages', 'Alt+ArrowRight', () => A.Links.forward(), 1], ['props', 'Properties pane', 'View', 'Ctrl+Alt+P', () => A.Panes.toggle('ctx', true), 1], ['refs', 'References pane (what links here)', 'View', 'Ctrl+Alt+B', () => A.Panes.toggle('refs'), 1], ['outline', 'Headings pane (Word documents)', 'View', 'Ctrl+Alt+O', () => A.Panes.toggle('outline'), 1],
    ['nextChange', 'Next change', 'Review', '', () => A.Review.next(), 1], ['prevChange', 'Previous change', 'Review', '', () => A.Review.prev(), 1],
    ['accept', 'Accept change', 'Review', '', () => A.Review.accept(), 1], ['reject', 'Reject change', 'Review', '', () => A.Review.reject(), 1],
    ['penCheck', 'Pen speed check', 'Draw', '', () => $('#penCheck').click(), 1],
    ['dock', 'Show or hide the tool panel', 'View', 'Ctrl+.', () => setDock(st().dock.mode === 'hide' ? (st().dock.last || 'right') : 'hide'), 1],
    ['search', 'Search everything (tools, pages, items)', 'View', 'Ctrl+K', () => A.palette && A.palette(), 1], ['theme', 'Light or dark theme', 'View', 'Ctrl+Shift+L', () => A.ui.toggleTheme(), 1], ['motion', 'Switch the animation style', 'View', '', () => A.cycleMotion && A.cycleMotion(), 1], ['resetBars', 'Put the small bars back as they were', 'View', '', () => A.resetBars && A.resetBars(), 1], ['keys', 'Shortcut sheet', 'View', 'F1', () => sheet(), 1], ['layout', 'Layout editor', 'View', '', () => A.layoutEditor(), 1], ['camera', 'Take a photo with the camera', 'Edit', '', () => A.openCamera && A.openCamera(), 0], ['checkUpdates', 'Check for updates', 'View', '', () => A.checkUpdates ? A.checkUpdates(true) : A.toast('Updates work in the installed app'), 1]
  ];
  if (NAT) LIST.push(['full', 'Full screen', 'View', 'F11', () => NAT.fullscreen(), 1]);
  const C = {}; for (const c of LIST) C[c[0]] = { id: c[0], name: c[1], group: c[2], def: c[3], fn: c[4], always: !!c[5] };
  A.cmds = C;
  const DEFW = ['pen1', 'pen5', 'eraser', 'select', 'type', 'undo', 'redo', 'shapes'];
  const keyOf = id => { const k = st().keys[id]; return k === undefined ? C[id].def : k; };
  let map = {}; const remap = () => { map = {}; for (const id in C) { const k = keyOf(id); if (k) map[k] = C[id]; } };
  const norm = e => { let k = e.key; if (['Control', 'Shift', 'Alt', 'Meta', 'Dead', 'Unidentified'].includes(k)) return ''; if (k === ' ') k = 'Space'; if (k.length === 1) k = k.toUpperCase(); return (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey && (k.length > 1 || /[A-Z0-9]/.test(k)) ? 'Shift+' : '') + k; };
  const show = k => k ? k.replace('Arrow', '').replace(/\+(?=.)/g, ' + ') : '—';
  let grab = null;   // set while the sheet is waiting for a new key
  document.addEventListener('keydown', e => {
    const k = norm(e);
    if (grab) { e.preventDefault(); e.stopPropagation(); if (!k) return; const g = grab; grab = null; if (k === 'Escape') return g(null); return g(k === 'Backspace' || k === 'Delete' ? '' : k); }
    const c = k && map[k]; if (!c || document.querySelector('.dlg') || (A.ui.editing() && !c.always)) return;
    e.preventDefault(); e.stopPropagation(); closeWheel(); c.fn();
  }, true);

  // ---------- shortcut sheet ----------
  function sheet() {
    document.querySelectorAll('.dlg').forEach(d => d.remove());
    const d = document.createElement('div'); d.className = 'dlg';
    d.innerHTML = '<div class="dcard keys"><h3>Shortcuts</h3><p>Click a key to change it, then press the new keys (Backspace clears it, Esc cancels). Tick <b>wheel</b> to put an action on the quick wheel (up to 10; press <b>Q</b>, or hold the pen\'s side button and tap the page twice). Tick <b>panel</b> to show it as a button on the tool panel.</p><div class="klist"></div><div class="fxrow"><button class="btn" data-k="reset">Restore defaults</button><span class="grow"></span><button class="btn pri" data-k="done">Done</button></div></div>';
    const list = d.querySelector('.klist'), w = () => st().wheel;
    const fill = () => {
      list.innerHTML = ''; let g = '';
      for (const id in C) {
        const c = C[id]; if (/^pen\d+$/.test(id) && !A.tree.pens[+id.slice(3) - 1]) continue;
        if (c.group !== g) { g = c.group; const h = document.createElement('h4'); h.textContent = g; list.append(h); }
        const r = document.createElement('div'), n = document.createElement('span'), b = document.createElement('button'), wl = document.createElement('label'), ck = document.createElement('input');
        r.className = 'krow'; n.textContent = id.startsWith('pen') && A.tree.pens[+id.slice(3) - 1] ? c.name + ' · ' + A.tree.pens[+id.slice(3) - 1].name : c.name; b.className = 'kbtn'; b.textContent = show(keyOf(id));
        b.onclick = () => { b.textContent = 'Press keys…'; b.classList.add('on'); grab = k => { if (k !== null) { for (const o in C) if (o !== id && k && keyOf(o) === k) { st().keys[o] = ''; A.toast('"' + C[o].name + '" no longer uses ' + show(k)); } st().keys[id] = k; remap(); A.dirty(); } fill(); }; };
        ck.type = 'checkbox'; ck.checked = w().includes(id); ck.title = 'Show on the quick wheel';
        ck.onchange = () => { if (ck.checked) { if (w().length >= 10) { ck.checked = false; return A.toast('The wheel holds up to 10 actions'); } w().push(id); } else st().wheel = w().filter(x => x !== id); A.dirty(); };
        wl.append(ck, 'wheel'); const pl = document.createElement('label'), pk = document.createElement('input'); pk.type = 'checkbox'; pk.checked = items().includes(id); pk.title = 'Show on the tool panel'; pk.onchange = () => toggleItem(id); pl.append(pk, 'panel'); r.append(n, b, wl, pl); list.append(r);
      }
    };
    fill();
    d.onclick = e => { const k = e.target.dataset && e.target.dataset.k; if (k === 'reset') { st().keys = {}; st().wheel = DEFW.slice(); st().dockItems = DEFD.slice(); buildDock(); remap(); A.dirty(); fill(); } else if (k === 'done' || e.target === d) { grab = null; A.gone(d, 'out-dlg', () => d.remove()); } };
    document.body.append(d);
  }

  // ---------- right-click "Set shortcut" on any tool, pen or button ----------
  const nameOf = id => { const p = penOf(id); return p ? p.name : C[id].name; };
  function quickKey(id, x, y) {
    if (!C[id]) return; document.querySelectorAll('.qk').forEach(q => q.remove());
    const q = document.createElement('div'); q.className = 'qk'; q.innerHTML = '<h4></h4><div class="qkey"></div><p>Press the keys you want to use.</p><div class="row"><button class="tbtn" data-k="clear">No shortcut</button><button class="tbtn" data-k="x">Cancel</button></div>';
    q.querySelector('h4').textContent = 'Shortcut for ' + nameOf(id); const kd = q.querySelector('.qkey'), msg = q.querySelector('p'); kd.textContent = show(keyOf(id));
    const close = () => { grab = null; q.remove(); removeEventListener('pointerdown', out, true); };
    const out = e => { if (!q.contains(e.target)) close(); };
    const set = k => {
      for (const o in C) if (o !== id && k && keyOf(o) === k) { st().keys[o] = ''; A.toast('"' + nameOf(o) + '" no longer uses ' + show(k)); }
      st().keys[id] = k; remap(); buildDock(); A.dirty(); close(); if (k) A.toast(nameOf(id) + ': ' + show(k));
    };
    const wait = () => { grab = k => { if (k === null) return close(); if (k === '') return set(''); const o = Object.keys(C).find(o => o !== id && keyOf(o) === k);
      if (o && q.dataset.pending !== k) { q.dataset.pending = k; kd.textContent = show(k); msg.textContent = show(k) + ' is used by "' + nameOf(o) + '". Press it again to move it here, or press other keys.'; return wait(); }
      set(k); }; };
    q.onclick = e => { const k = e.target.dataset.k; if (k === 'clear') set(''); if (k === 'x') close(); };
    document.body.append(q); q.style.left = Math.max(8, Math.min(innerWidth - q.offsetWidth - 8, x)) + 'px'; q.style.top = Math.max(8, Math.min(innerHeight - q.offsetHeight - 8, y)) + 'px';
    setTimeout(() => addEventListener('pointerdown', out, true)); wait();
  }
  A.commands = () => Object.values(C).filter(c => !/^pen\d+$/.test(c.id)).map(c => ({ id: c.id, name: c.name, group: c.group, key: keyOf(c.id) ? show(keyOf(c.id)) : '', run: c.fn, icon: IC2[c.id] || null }));
  A.cmdIcon = id => icon(id);
  A.quickKey = (id, x, y) => quickKey(id, x == null ? mx : x, y == null ? my : y);
  const keyItem = (id, x, y) => ['Shortcut: ' + show(keyOf(id)) + '  — change…', () => quickKey(id, x, y)];
  A.keyItem = keyItem;
  // Toolbar buttons that match an action get the same right-click menu.
  const CTXSEL = { layout: '[data-act=layoutEd]', nav: '[data-act=paneNav]', thumbs: '[data-act=paneThumbs]', marks: '[data-act=paneMarks]', textsel: '[data-tool=text]', type: '[data-tool=type]', select: '[data-tool=lasso]', eraser: '[data-tool=eraser]', fill: '[data-tool=fill]', gap: '[data-tool=gap]', pan: '[data-tool=pan]', shapes: '[data-tool=shape]', undo: '[data-act=undo]', redo: '[data-act=redo]', brush: '[data-act=brushPanel]', solve: '[data-act=solve]', pdf: '[data-act=exportPdf]', keys: '#btnKeys', theme: '[data-act=theme]', zoomIn: '[data-act=zoomIn]', zoomOut: '[data-act=zoomOut]', fit: '[data-act=fit]', layers: '[data-act=layers]' };
  for (const id in CTXSEL) document.querySelectorAll(CTXSEL[id]).forEach(b => b.id !== 'viewport' && b.addEventListener('contextmenu', e => {
    if (!C[id]) return; e.preventDefault(); e.stopPropagation();
    A.menu(e.clientX, e.clientY, [{ head: nameOf(id) }, keyItem(id, e.clientX, e.clientY), [items().includes(id) ? 'Remove from the tool panel' : 'Add to the tool panel', () => toggleItem(id)], [st().wheel.includes(id) ? 'Remove from the quick wheel' : 'Add to the quick wheel', () => { const w = st().wheel; if (w.includes(id)) st().wheel = w.filter(x => x !== id); else if (w.length >= 10) return A.toast('The wheel holds up to 10 actions'); else w.push(id); A.dirty(); }]]);
  }));

  // ---------- quick wheel ----------
  let wh = null;
  const closeWheel = () => { if (wh) { const w = wh; wh = null; A.gone(w, 'out-wheel', () => w.remove()); } };
  const penOf = id => /^pen\d+$/.test(id) ? A.tree.pens[+id.slice(3) - 1] : null;
  function wheel(x, y) {
    closeWheel(); const ids = st().wheel.filter(id => C[id] && (!/^pen\d+$/.test(id) || penOf(id))), R = 96; if (!ids.length) return sheet();
    wh = document.createElement('div'); wh.id = 'wheel'; wh.style.left = Math.max(150, Math.min(innerWidth - 150, x)) + 'px'; wh.style.top = Math.max(150, Math.min(innerHeight - 150, y)) + 'px';
    ids.forEach((id, i) => {
      const a = i / ids.length * Math.PI * 2 - Math.PI / 2, b = document.createElement('button'), p = penOf(id);
      b.style.left = Math.cos(a) * R + 'px'; b.style.top = Math.sin(a) * R + 'px'; b.style.animationDelay = i * 14 + 'ms';
      if (p) { const dot = document.createElement('i'); dot.style.background = A.vc(p.color); b.append(dot); }
      b.append(p ? p.name : C[id].name.split(' (')[0]); b.onclick = () => { closeWheel(); C[id].fn(); }; wh.append(b);
    });
    const c = document.createElement('button'); c.className = 'mid'; c.textContent = '✕'; c.title = 'Close'; c.onclick = closeWheel; wh.append(c);
    wh.addEventListener('contextmenu', e => e.preventDefault()); document.body.append(wh);
  }
  addEventListener('pointerdown', e => { if (wh && !wh.contains(e.target)) closeWheel(); }, true);
  // Pen side button held + two quick taps on the page opens the wheel.
  let dn = null, lastTap = null; const vp = $('#viewport');
  vp.addEventListener('pointerdown', e => { dn = e.pointerType === 'pen' && (e.button === 2 || (e.buttons & 2)) ? { t: e.timeStamp, x: e.clientX, y: e.clientY } : null; }, true);
  vp.addEventListener('pointerup', e => {
    if (!dn || e.pointerType !== 'pen') return; const tap = e.timeStamp - dn.t < 320 && Math.hypot(e.clientX - dn.x, e.clientY - dn.y) < 12; dn = null; if (!tap) { lastTap = null; return; }
    if (lastTap && e.timeStamp - lastTap.t < 650 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 60) { lastTap = null; wheel(e.clientX, e.clientY); } else lastTap = { t: e.timeStamp, x: e.clientX, y: e.clientY };
  }, true);

  // ---------- corner arrow: tuck away the toolbar and the pages panel in one go ----------
  const fb = document.createElement('button'); fb.id = 'focusBtn'; fb.innerHTML = '<svg viewBox="0 0 20 20"><path d="M6 14V6h8"/></svg>';   // no longer shown: the Focus shortcut does the same
  const navOn = () => A.Panes ? A.Panes.shown('nav') : !st().navHide;
  const focused = () => !!st().ribbonMin && !navOn();
  const focusLook = () => { fb.classList.toggle('on', focused()); fb.title = (focused() ? 'Show' : 'Hide') + ' the toolbar and pages panel' + (keyOf('focus') ? '  (' + show(keyOf('focus')) + ')' : ''); };
  function focus() { const hide = !focused(); if (!!st().ribbonMin !== hide) A.ui.toggleRibbon(); if (navOn() === hide) A.ui.toggleNav(); focusLook(); }
  fb.onclick = focus; fb.addEventListener('pointerdown', e => e.stopPropagation());

  $('#ribbon').addEventListener('wheel', e => { if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY; }, { passive: true });   // on a narrow window the toolbar scrolls sideways

  // ---------- tool panel ----------

  // It can stick to any side (left, right, top, bottom), float beside any side, or float freely.
  const vcol = document.createElement('div'); vcol.id = 'vcol'; vp.before(vcol); vcol.append(vp);
  const dock = document.createElement('div'); dock.id = 'dock'; vcol.after(dock);
  // ---------- small bars (zoom, PDF page bar): drag them to any corner or edge, onto each other to merge them, or into the tool panel ----------
  const BARS = { zoom: $('.zoombar'), pages: $('#sheetNav') }, AT = ['tl', 'tc', 'tr', 'bl', 'bc', 'br'], boxes = {};
  const barAt = id => (st().bars || {})[id] || (id === 'zoom' ? 'br' : id === 'pages' ? 'bc' : 'tr');
  function gripFor(b, id) { if (b.querySelector(':scope > .bgrip')) return; b.classList.add('bar'); b.dataset.bar = id; const g = document.createElement('span'); g.className = 'bgrip'; g.title = 'Drag to move this bar. Drop on another bar to join them, or on the tool panel to put it there. Right-click for more.'; g.addEventListener('pointerdown', e => dragBar(e, id)); g.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); barMenu(e, id); }); b.prepend(g); b.addEventListener('pointerdown', e => e.stopPropagation()); }
  for (const id in BARS) if (BARS[id]) gripFor(BARS[id], id);
  function boxOf(at) { if (!boxes[at]) { const d = document.createElement('div'); d.className = 'barbox'; d.dataset.at = at; boxes[at] = d; } return boxes[at]; }
  function placeBars() {
    if (!A.tree) return; const vcR = vcol.getBoundingClientRect(), vR = vp.getBoundingClientRect();
    for (const id in BARS) { const b = BARS[id]; if (!b) continue; const at = barAt(id); b.classList.toggle('indock', at === 'dock'); if (at === 'dock') { const opt = dock.lastElementChild; if (b.parentNode !== dock) dock.insertBefore(b, opt); } else { const bx = boxOf(at); if (b.parentNode !== bx) bx.append(b); } }
    const fl = dock.parentNode === vcol && !dock.hidden && st().dock.mode === 'float' ? dock.getBoundingClientRect() : null;
    for (const at of AT) {
      const bx = boxes[at]; if (!bx) continue; if (bx.parentNode !== vcol) vcol.append(bx);
      const top = vR.top - vcR.top + 10, bottom = vcR.bottom - vR.bottom + 10, left = vR.left - vcR.left + 10, right = vcR.right - vR.right + 10;
      bx.style.top = at[0] === 't' ? top + 'px' : ''; bx.style.bottom = at[0] === 'b' ? bottom + 'px' : '';
      bx.style.left = at[1] === 'l' ? left + 'px' : at[1] === 'c' ? '50%' : ''; bx.style.right = at[1] === 'r' ? right + 'px' : '';
      if (fl && bx.offsetWidth) {   // step aside from a floating tool panel instead of sitting under it
        const r = bx.getBoundingClientRect();
        if (r.left < fl.right && r.right > fl.left && r.top < fl.bottom && r.bottom > fl.top) {
          if (at[1] === 'r') bx.style.right = right + (r.right - fl.left) + 8 + 'px'; else if (at[1] === 'l') bx.style.left = left + (fl.right - r.left) + 8 + 'px';
          else if (at[0] === 'b') bx.style.bottom = bottom + (r.bottom - fl.top) + 8 + 'px'; else bx.style.top = top + (fl.bottom - r.top) + 8 + 'px';
        }
      }
    }
  }
  A.placeBars = placeBars;
  function dragBar(e, id) {
    e.preventDefault(); e.stopPropagation(); const b = BARS[id], sx = e.clientX, sy = e.clientY, r0 = b.getBoundingClientRect(); let on = false, hit = null, zones = [];
    const mv = ev => {
      if (!on) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return; on = true; b.classList.add('dragging'); document.body.append(b);
        const vR = vp.getBoundingClientRect();
        for (const at of AT) { const z = document.createElement('div'), w = at[1] === 'c' ? 260 : 170, x = at[1] === 'l' ? vR.left + 8 : at[1] === 'r' ? vR.right - w - 8 : vR.left + vR.width / 2 - w / 2, y = at[0] === 't' ? vR.top + 8 : vR.bottom - 56; z.className = 'bzone'; z.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + w + 'px'; z.dataset.at = at; document.body.append(z); zones.push(z); }
        if (!dock.hidden && dock.offsetWidth) { const d = dock.getBoundingClientRect(), z = document.createElement('div'); z.className = 'bzone dockz'; z.style.cssText = 'left:' + (d.left - 4) + 'px;top:' + (d.top - 4) + 'px;width:' + (d.width + 8) + 'px;height:' + (d.height + 8) + 'px'; z.dataset.at = 'dock'; document.body.append(z); zones.push(z); }
      }
      b.style.left = ev.clientX - (sx - r0.left) + 'px'; b.style.top = ev.clientY - (sy - r0.top) + 'px';
      hit = zones.find(z => { const q = z.getBoundingClientRect(); return ev.clientX >= q.left - 20 && ev.clientX <= q.right + 20 && ev.clientY >= q.top - 20 && ev.clientY <= q.bottom + 20; }) || null;
      zones.forEach(z => z.classList.toggle('hot', z === hit));
    };
    const up = () => {
      removeEventListener('pointermove', mv, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); if (!on) return;
      zones.forEach(z => z.remove()); b.classList.remove('dragging'); b.style.left = b.style.top = '';
      if (hit) { st().bars = Object.assign({}, st().bars, { [id]: hit.dataset.at }); A.dirty(); }
      placeBars();
    };
    addEventListener('pointermove', mv, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);   // on the window: the bar moves in the page while it is dragged
  }

  const DEFD = ['type', 'select', 'eraser', 'fill', 'pan', 'shapes', 'pens', 'undo', 'redo', 'wheel', 'nav', 'thumbs', 'marks', 'layers'];
  const PANE = { nav: 'nav', thumbs: 'thumbs', marks: 'marks', layers: 'layers', review: 'review', askClaude: 'claude', refs: 'refs', outline: 'outline', props: 'ctx' };   // buttons that show or hide a pane
  const TOOL = { type: 'type', select: 'lasso', eraser: 'eraser', pan: 'pan', shapes: 'shape', fill: 'fill', textsel: 'text', gap: 'gap' };
  const ICON = { outline: '[data-act=paneOutline]', refs: '[data-act=paneRefs]', copyLink: '[data-act=copyLink]', askClaude: '[data-act=askClaude]', review: '#rbPane', track: '#rbTrack', comment: '#rbComment', history: '#rbHistory', layout: '[data-act=layoutEd]', nav: '[data-act=paneNav]', thumbs: '[data-act=paneThumbs]', marks: '[data-act=paneMarks]', textsel: '[data-tool=text]', type: '[data-panel=draw] [data-tool=type]', select: '[data-tool=lasso]', eraser: '[data-tool=eraser]', fill: '[data-tool=fill]', gap: '[data-tool=gap]', pan: '[data-tool=pan]', shapes: '[data-tool=shape]', layers: '[data-act=layers]', undo: '[data-act=undo]', redo: '[data-act=redo]', newPage: '[data-act=newPage]', pdf: '[data-act=exportPdf]', keys: '#btnKeys', theme: '[data-act=theme]', zoomIn: '[data-act=zoomIn]', zoomOut: '[data-act=zoomOut]', fit: '[data-act=fit]' };
  const icon = id => { if (IC2[id]) return svgI(IC2[id]); const s = ICON[id] && $(ICON[id] + ' svg'); return s ? s.outerHTML : id === 'wheel' ? '◎' : '<b class="ab">' + C[id].name.split(/[\s(]+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') + '</b>'; };
  const items = () => st().dockItems || (st().dockItems = DEFD.slice()), hasSet = id => id === 'select' || id === 'eraser' || id === 'fill' || id === 'gap';
  const toggleItem = id => { const l = items(), k = l.indexOf(id); if (k >= 0) l.splice(k, 1); else if (id === 'pens') l.splice(Math.min(l.length, 6), 0, id); else l.push(id); buildDock(); A.dirty(); };
  const horiz = () => { const d = st().dock; return d.mode === 'top' || d.mode === 'bottom' || (d.mode === 'float' && (d.anchor === 't' || d.anchor === 'b')); };


  // ---------- tools that can live anywhere: on the tool panel or on small bars ----------
  // Every tool (and the zoom level and the magnet) is an item. Drag an item along its bar to reorder it, onto another bar or
  // the tool panel to move it there, or onto an empty spot of the page to start a new small bar. Pull a toolbar (ribbon)
  // button down onto the page to put a copy of it on a bar.
  const IC2 = { snap: 'M5 3v7a5 5 0 0010 0V3h-3.4v7a1.6 1.6 0 01-3.2 0V3zM5 6.4h3.4M11.6 6.4H15', track: 'M4 15.5l1-3.5 8-8 2.5 2.5-8 8zM12 5l2.5 2.5M3 18h14', comment: 'M3.5 4.5h13v9h-7l-4 3v-3h-2zM10 7v4M8 9h4', review: 'M3 4h14v12H3zM12 4v12M13.8 7h1.5M13.8 9.5h1.5', history: 'M3.5 10a6.5 6.5 0 102-4.7M3 3v3.5h3.5M10 6.5V10l2.5 2', accept: 'M4 10.5l4 4 8-9', reject: 'M5 5l10 10M15 5L5 15', nextChange: 'M5 8l5 5 5-5', prevChange: 'M5 12l5-5 5 5', subPage: 'M5 2h7l4 4v12H5zM10 9v6M7 12h6', nextPage: 'M5 8l5 5 5-5', prevPage: 'M5 12l5-5 5 5', nextSheet: 'M5 8l5 5 5-5', prevSheet: 'M5 12l5-5 5 5', bookmark: 'M6 3h8v14l-4-3-4 3z', newLayer: 'M10 3l7 4-7 4-7-4zM3 11l7 4 7-4M15 14v4M13 16h4', ribbon: 'M3 4h14v5H3zM6 6.5h2M10 6.5h4', dock: 'M3 3h14v14H3zM13 3v14', resetBars: 'M3.5 10a6.5 6.5 0 102-4.7M3 3v3.5h3.5', penNext: 'M8 5l5 5-5 5', penPrev: 'M12 5l-5 5 5 5', bigger: 'M10 4v12M4 10h12', smaller: 'M4 10h12', pen: 'M4 16l1-4 8-8 3 3-8 8zM12 5l3 3', solve: 'M4 16c2 0 2.5-1 3-4l1-5c.5-3 1.5-4 3.5-4M5.5 8.5h5M12 11l5 5.5M17 11l-5 5.5', zoomIn: 'M4.5 10h11M10 4.5v11', zoomOut: 'M4.5 10h11', zoom1: 'M5 6.5L7 5v10M13 6.5l2-1.5v10M10 8.5h.01M10 12h.01', fit: 'M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4', search: 'M8.5 3.5a5 5 0 110 10 5 5 0 010-10zM12.5 12.5l4 4', wheel: 'M10 3a7 7 0 110 14 7 7 0 010-14zM10 7.5a2.5 2.5 0 110 5 2.5 2.5 0 010-5zM10 3v4.5M10 12.5V17M3 10h4.5M12.5 10H17', snapItem: '', theme: 'M16 11.5A6.5 6.5 0 018.5 4a6.5 6.5 0 107.5 7.5z', commentHere: 'M3.5 4.5h13v9h-7l-4 3v-3h-2z', askClaudeHere: 'M10 2.5v15M2.5 10h15M4.7 4.7l10.6 10.6M15.3 4.7L4.7 15.3', motion: 'M3 13c2-6 4-6 6 0s4 6 8-3', focus: 'M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4M7 10h6', full: 'M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4', save: 'M4 3h9.5L16 5.5V17H4zM7 3v4h6V3M7 17v-5h6v5', openPdf: 'M5 2h7l4 4v12H5zM12 2v4h4', find: 'M8.5 3.5a5 5 0 110 10 5 5 0 010-10zM12.5 12.5l4 4', keys: 'M2 5h16v10H2zM5 8h.01M8 8h.01M11 8h.01M14 8h.01M6 12h8', dup: 'M7 7h9v9H7zM4 13V4h9', all: 'M3 3h14v14H3zM6.5 6.5h7v7h-7z', laser: 'M3 17l8.5-8.5M14 2v3.5M18 6h-3.5M17.2 2.8l-2.4 2.4M10 7l3 3', brush: 'M4 16c2.5 0 3.5-1.5 3.5-3a2 2 0 014 0c0 2-2 4-7.5 3zM9.5 11l7-7.5' };
  const svgI = d => '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
  const ZL = $('#zoomLbl');   // kept by reference: it is moved around and may be out of the page for a moment
  const SPECIAL = { zoomPct: { name: 'Zoom level (click for 100%)', el: () => ZL }, snap: { name: 'Snapping magnet and its options', el: () => A.snapItem && A.snapItem() } };
  const stash = document.createElement('div'); stash.id = 'itemStash'; stash.hidden = true; document.body.append(stash);   // items that are not shown anywhere wait here
  const isItem = id => !!(SPECIAL[id] || C[id]);
  const itemName = id => SPECIAL[id] ? SPECIAL[id].name : C[id] ? nameOf(id) : id;
  const tipOf = id => SPECIAL[id] ? SPECIAL[id].name : C[id].name + (keyOf(id) ? '  (' + show(keyOf(id)) + ')' : '') + (hasSet(id) ? ' — click again for its settings' : '');
  const DEFB = () => ({ zoom: ['snap', 'zoomOut', 'zoomPct', 'zoomIn'] });
  const MB = () => { const s = st(); if (!s.mbars) s.mbars = DEFB(); return s.mbars; };
  function runItem(id, b, e) {
    const t = TOOL[id], on = t && A.tool === t;
    if (id === 'wheel') { const r = b.getBoundingClientRect(); return wheel(Math.max(150, Math.min(innerWidth - 150, r.left < innerWidth / 2 ? r.right + 130 : r.left - 130)), Math.max(150, Math.min(innerHeight - 150, r.top))); }
    if (on && hasSet(id)) return toolPop(id, b);
    closePop(); C[id].fn();
  }
  function itemMenu(e, id, where) {
    e.preventDefault(); e.stopPropagation(); const x = e.clientX, y = e.clientY;
    const list = [{ head: itemName(id) }]; if (C[id]) list.push(keyItem(id, x - 260, y));
    if (hasSet(id)) list.push(['Settings…', () => { C[id].fn(); setTimeout(() => { const b = document.querySelector('[data-item="' + id + '"]'); b && toolPop(id, b); }, 30); }]);
    list.push(null);
    if (where !== 'dock') list.push(['Move to the tool panel', () => moveItem(id, 'dock')]);
    list.push(['Put it on a bar of its own', () => moveItem(id, 'new')]);
    list.push([where === 'dock' ? 'Remove from the tool panel' : 'Remove from this bar', () => moveItem(id, null)]);
    list.push(null, ['Add a tool here…', () => addHere(where)], ['Put the bars back as they were', resetBars]);
    A.menu(x - (where === 'dock' && !horiz() ? 190 : 0), y, list);
  }
  function barMenu(e, id) {
    const x = e.clientX, y = e.clientY, list = [{ head: id === 'zoom' ? 'Zoom bar' : id === 'pages' ? 'PDF page bar' : 'Small bar' }];
    if (id !== 'pages') list.push(['Add a tool to this bar…', () => addHere(id)]);
    list.push({ row: AT.map(at => [{ tl: '↖', tc: '↑', tr: '↗', bl: '↙', bc: '↓', br: '↘' }[at], () => A.setBar(id, at)]) });
    if (id !== 'pages') list.push(['Remove this bar', () => { const m = MB(); for (const it of m[id] || []) if (SPECIAL[it]) stash.append(SPECIAL[it].el()); if (id === 'zoom') m.zoom = []; else { delete m[id]; delBar(id); } A.dirty(); buildDock(); }]);
    list.push(null, ['Put the bars back as they were', resetBars]);
    A.menu(x, y, list);
  }
  // pick a tool from the search box and add it to a bar (or the tool panel)
  function addHere(where) { A.palette && A.palette({ pick: id => { moveItem(id, where === 'dock' ? 'dock' : where); }, title: 'Add a tool', only: 'tools' }); }
  A.addToBar = addHere;
  function delBar(id) { if (id === 'zoom' || id === 'pages') return; const b = BARS[id]; if (b) b.remove(); delete BARS[id]; if (st().bars) delete st().bars[id]; }
  function drop(id) {   // take an item off wherever it is (in the settings)
    const s = st(); s.dockItems = items().filter(x => x !== id); const m = MB();
    for (const k in m) { m[k] = m[k].filter(x => x !== id); if (!m[k].length && k !== 'zoom') { delete m[k]; delBar(k); } }
  }
  function moveItem(id, where, at) {
    if (!isItem(id)) return; drop(id);
    if (where === 'dock') { const l = items(); l.splice(at == null ? l.length : at, 0, id); }
    else if (where === 'new') { const nid = 'b' + Date.now().toString(36); MB()[nid] = [id]; st().bars = Object.assign({}, st().bars, { [nid]: typeof at === 'string' ? at : freeCorner() }); }
    else if (where) { const l = MB()[where] = MB()[where] || []; l.splice(at == null ? l.length : at, 0, id); }
    else if (SPECIAL[id]) stash.append(SPECIAL[id].el());
    A.dirty(); buildDock(); land(id);
    if (!where) A.toast(itemName(id).split(' (')[0] + ' removed. Bring it back with Search (' + show(keyOf('search')) + ') or right-click a bar.');
  }
  A.moveItem = moveItem;
  const freeCorner = () => { const used = new Set(Object.keys(BARS).map(barAt)); return ['tr', 'tl', 'bl', 'br', 'tc', 'bc'].find(a => !used.has(a)) || 'tr'; };
  function land(id) { requestAnimationFrame(() => { const b = document.querySelector('[data-item="' + id + '"]'); if (b && b.animate && !document.body.classList.contains('motion-off')) b.animate([{ transform: 'scale(.6)', opacity: .3 }, { transform: 'scale(1.12)', opacity: 1, offset: .65 }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' }); }); }
  function resetBars() { const m = MB(); for (const k in m) for (const it of m[k]) if (SPECIAL[it]) stash.append(SPECIAL[it].el()); for (const k of Object.keys(BARS)) delBar(k); st().mbars = DEFB(); const b = st().bars || {}; st().bars = { zoom: b.zoom || 'br', pages: b.pages || 'bc' }; st().dockItems = items().filter(x => !SPECIAL[x]); A.dirty(); buildDock(); A.toast('The small bars are back as they were'); }
  A.resetBars = resetBars;
  function mkItem(id) {
    if (SPECIAL[id]) { const e = SPECIAL[id].el(); if (!e) return null; e.dataset.item = id; return e; }
    if (!C[id]) return null;
    const b = document.createElement('button'), t = TOOL[id]; b.className = 'bi'; b.dataset.item = id; b.innerHTML = icon(id); b.title = tipOf(id);
    if ((t && A.tool === t) || (PANE[id] && A.Panes && A.Panes.shown(PANE[id]))) b.classList.add('on');
    b.onclick = e => runItem(id, b, e); b.addEventListener('contextmenu', e => itemMenu(e, id, b.parentNode === dock ? 'dock' : (b.parentNode && b.parentNode.dataset.bar) || ''));
    return b;
  }
  function syncBars() {   // fill every small bar with its items
    const m = MB();
    for (const id in m) {
      let b = BARS[id];
      if (!b) { b = BARS[id] = document.createElement('div'); b.className = 'mbar'; gripFor(b, id); }
      b.classList.add('mbar');
      for (const ch of [...b.children]) if (!ch.classList.contains('bgrip')) { if (ch.dataset.item && SPECIAL[ch.dataset.item]) stash.append(ch); else ch.remove(); }
      for (const it of m[id]) { const e = mkItem(it); if (e) b.append(e); }
      b.hidden = !m[id].length;
    }
    for (const id of Object.keys(BARS)) if (id !== 'pages' && !m[id]) { if (id === 'zoom') BARS.zoom.hidden = true; else delBar(id); }
  }
  // one drag for every item, wherever it is
  document.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const t = e.target.closest && e.target.closest('[data-item], .rp .rb[data-cmd], .rp .sbtn[data-cmd]'); if (!t) return;
    if (t.dataset.item) { const p = t.parentNode; if (!(p === dock || (p && p.classList.contains('mbar')))) return; itemDrag(e, t, t.dataset.item, false); }
    else if (isItem(t.dataset.cmd)) itemDrag(e, t, t.dataset.cmd, true);
  }, true);
  function itemDrag(e, it, id, copy) {
    const sx = e.clientX, sy = e.clientY; let on = false, ghost = null, slot = null, box = null, zone = null, zones = [], tip = null;
    const home = { p: it.parentNode, n: it.nextSibling }, r0 = it.getBoundingClientRect();
    const axisOf = c => c === dock ? (horiz() ? 'x' : 'y') : c.classList.contains('indock') && !horiz() ? 'y' : 'x';
    const kids = c => [...c.children].filter(x => x.dataset.item && x !== slot && x !== it);
    function flip(cs, fn) {
      const els = cs.filter(Boolean).flatMap(c => [...c.children]).concat([...vcol.querySelectorAll('.barbox')]), r = new Map(els.map(x => [x, x.getBoundingClientRect()])); fn();
      if (document.body.classList.contains('motion-off')) return;
      for (const x of els) { if (!x.isConnected || x === slot) continue; const a = r.get(x), b = x.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top; if ((dx || dy) && x.animate && Math.abs(dx) + Math.abs(dy) < 400) x.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: 170, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
    }
    const start = () => {
      on = true; closePop(); document.body.classList.add('idrag');
      ghost = (copy ? mkItem(id) || it : it).cloneNode(true); ghost.removeAttribute('id'); ghost.querySelectorAll('[id]').forEach(x => x.removeAttribute('id')); ghost.className += ' ighost';
      const gw = copy ? 34 : r0.width, gh = copy ? 32 : r0.height; ghost.style.cssText = 'width:' + gw + 'px;height:' + gh + 'px;left:' + (sx - gw / 2) + 'px;top:' + (sy - gh / 2) + 'px'; document.body.append(ghost);
      slot = document.createElement('i'); slot.className = 'islot'; slot.style.setProperty('--w', gw + 'px'); slot.style.setProperty('--h', gh + 'px');
      if (!copy) flip([home.p], () => { it.replaceWith(slot); stash.append(it); }); else slot.remove();
      if (!copy) box = home.p;
      const v = vp.getBoundingClientRect();
      for (const at of AT) { const z = document.createElement('div'), w = 150, x = at[1] === 'l' ? v.left + 10 : at[1] === 'r' ? v.right - w - 10 : v.left + v.width / 2 - w / 2, y = at[0] === 't' ? v.top + 10 : v.bottom - 50; z.className = 'bzone izone'; z.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + w + 'px'; z.dataset.at = at; z.textContent = 'New bar'; document.body.append(z); zones.push(z); }
      tip = document.createElement('div'); tip.className = 'itip'; document.body.append(tip);
    };
    const mv = ev => {
      if (!on) { const dx = ev.clientX - sx, dy = ev.clientY - sy; if (copy ? !(dy > 22 && Math.abs(dy) > Math.abs(dx) * 1.2) : Math.hypot(dx, dy) < 7) return; start(); }
      ghost.style.transform = 'translate(' + (ev.clientX - sx) + 'px,' + (ev.clientY - sy) + 'px) scale(1.08) rotate(' + Math.max(-6, Math.min(6, (ev.movementX || 0) * .6)) + 'deg)';
      // which bar (or the tool panel) is under the pointer?
      const cs = [...(dock.hidden || !dock.offsetWidth ? [] : [dock]), ...Object.keys(BARS).filter(k => k !== 'pages' && BARS[k] && BARS[k].isConnected && (BARS[k].offsetWidth || BARS[k].contains(slot))).map(k => BARS[k])];
      let hit = null; for (const c of cs.slice().reverse()) { const q = c.getBoundingClientRect(), pad = 16; if (ev.clientX >= q.left - pad && ev.clientX <= q.right + pad && ev.clientY >= q.top - pad && ev.clientY <= q.bottom + pad) { hit = c; break; } }
      if (hit) {
        const ax = axisOf(hit), ks = kids(hit); let ref = null;
        for (const k of ks) { const q = k.getBoundingClientRect(); if (ax === 'x' ? ev.clientX < q.left + q.width / 2 : ev.clientY < q.top + q.height / 2) { ref = k; break; } }
        const want = ref || (ks.length ? ks[ks.length - 1].nextSibling : hit === dock ? dock.querySelector(':scope > hr, :scope > .dmore') : null);
        if (slot.parentNode !== hit || slot.nextSibling !== want) flip([box, hit], () => { if (want) hit.insertBefore(slot, want); else hit.append(slot); });
        box = hit; zone = null;
      } else {
        if (slot.isConnected) flip([box], () => slot.remove()); box = null;
        const v = vp.getBoundingClientRect(), inV = ev.clientX > v.left && ev.clientX < v.right && ev.clientY > v.top && ev.clientY < v.bottom;
        zone = inV ? zones.slice().sort((a, b) => { const qa = a.getBoundingClientRect(), qb = b.getBoundingClientRect(); return Math.hypot(ev.clientX - qa.left - qa.width / 2, ev.clientY - qa.top - qa.height / 2) - Math.hypot(ev.clientX - qb.left - qb.width / 2, ev.clientY - qb.top - qb.height / 2); })[0] : null;
      }
      zones.forEach(z => z.classList.toggle('hot', z === zone));
      tip.textContent = box ? (box === dock ? 'Tool panel' : 'Onto this bar') : zone ? 'New bar here' : copy ? 'Drop on the page to add it' : 'Back where it was';
      tip.style.left = ev.clientX + 16 + 'px'; tip.style.top = ev.clientY + 18 + 'px';
    };
    const up = ev => {
      removeEventListener('pointermove', mv, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); removeEventListener('keydown', esc, true);
      if (!on) return; document.body.classList.remove('idrag'); zones.forEach(z => z.remove()); tip.remove();
      const eat = x => { x.stopPropagation(); x.preventDefault(); }; addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => removeEventListener('click', eat, true), 200);
      const cancel = ev && ev.type !== 'pointerup';
      // the ghost glides to where the item lands
      const fin = () => {
        if (!cancel && box && slot.isConnected) {
          const where = box === dock ? 'dock' : box.dataset.bar, at = [...box.children].filter(x => x === slot || (x.dataset.item && x !== it)).indexOf(slot);
          let idx = at; if (box === dock) { const before = [...box.children].slice(0, [...box.children].indexOf(slot)); const seen = []; for (const ch of before) { const k = ch.dataset.item || (ch.classList.contains('dp') ? 'pens' : null); if (k && k !== id && !seen.includes(k)) seen.push(k); } idx = seen.length; }
          slot.remove(); moveItem(id, where, idx);
        } else if (!cancel && zone) { slot.remove(); moveItem(id, 'new', zone.dataset.at); }
        else { slot.remove(); if (!copy) { if (home.n && home.n.parentNode === home.p) home.p.insertBefore(it, home.n); else home.p.append(it); } buildDock(); }
      };
      const tg = slot.isConnected ? slot.getBoundingClientRect() : null;
      if (tg && ghost.animate && !document.body.classList.contains('motion-off')) { const g = ghost.getBoundingClientRect(); ghost.animate([{ transform: ghost.style.transform }, { transform: 'translate(' + (tg.left - g.left + (ev.clientX - sx) + (g.width - tg.width) / 2 * 0) + 'px,' + (tg.top - g.top + (ev.clientY - sy)) + 'px) scale(1)' }], { duration: 140, easing: 'ease-out', fill: 'forwards' }).onfinish = () => { ghost.remove(); fin(); }; }
      else { ghost.remove(); fin(); }
    };
    const esc = ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); up({ type: 'cancel' }); } };
    addEventListener('pointermove', mv, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true); addEventListener('keydown', esc, true);
  }
  // toolbar buttons that match an action can be pulled onto the page
  function tagRibbon() { for (const id in ICON) { if (!C[id]) continue; document.querySelectorAll('.rp ' + ICON[id].replace(/,/g, ', .rp ')).forEach(b => { if (!b.dataset.cmd) b.dataset.cmd = id; }); } for (const id in CTXSEL) document.querySelectorAll('.rp ' + CTXSEL[id]).forEach(b => { if (!b.dataset.cmd && C[id]) b.dataset.cmd = id; }); }

  // Small settings card that opens beside the button that was clicked.
  let popEl = null;
  const closePop = () => { if (popEl) { const p = popEl; popEl = null; A.gone(p, 'out-pop', () => p.remove()); } };
  addEventListener('pointerdown', e => { if (popEl && !popEl.contains(e.target) && !e.target.closest('#dock button,.pen,[data-act=tool]')) closePop(); }, true);
  function pop(btn, title, build) {
    closePop(); const p = popEl = document.createElement('div'); p.className = 'dpop'; p.innerHTML = '<h4></h4>'; p.firstChild.textContent = title;
    const row = (label, el) => { const l = document.createElement('label'); l.append(label, el); p.append(l); return el; };
    const u = {
      el: p,
      range: (label, min, max, step, val, fn, unit) => { const w = document.createElement('span'), r = document.createElement('input'), o = document.createElement('output'); r.type = 'range'; r.min = min; r.max = max; r.step = step; r.value = val; o.textContent = val + (unit || ''); r.oninput = () => { o.textContent = r.value + (unit || ''); fn(+r.value); }; w.className = 'rng'; w.append(r, o); return row(label, w); },
      colors: (list, cur, fn, custom) => {
        const w = document.createElement('div'); w.className = 'msw', mark = b => { w.querySelectorAll('.cur').forEach(x => x.classList.remove('cur')); b && b.classList.add('cur'); };
        for (const c of list) { const b = document.createElement('button'); b.style.background = A.vc(c); if (c.toLowerCase() === String(cur).toLowerCase()) b.className = 'cur'; b.onclick = () => { fn(c); mark(b); }; w.append(b); }
        if (custom) { const ci = document.createElement('input'); ci.type = 'color'; ci.value = /^#[0-9a-f]{6}$/i.test(cur) ? cur : '#000000'; ci.title = 'More colours'; ci.oninput = () => { fn(ci.value); mark(null); }; w.append(ci); }
        p.append(w);
      },
      choice: (label, opts, cur, fn) => { const s = document.createElement('select'); for (const [v, t] of opts) { const o = document.createElement('option'); o.value = v; o.textContent = t; s.append(o); } s.value = cur; s.onchange = () => fn(s.value); return row(label, s); },
      link: (label, fn) => { const b = document.createElement('button'); b.className = 'tbtn'; b.textContent = label; b.onclick = () => { closePop(); fn(); }; p.append(b); }
    };
    build(u); document.body.append(p);
    const r = btn.getBoundingClientRect(), side = dock.contains(btn) && !horiz(); let x, y;
    if (side) { x = r.left > innerWidth / 2 ? r.left - p.offsetWidth - 10 : r.right + 10; y = r.top - 10; } else { x = r.left; y = r.top > innerHeight / 2 ? r.top - p.offsetHeight - 8 : r.bottom + 8; }
    p.style.left = Math.max(8, Math.min(innerWidth - p.offsetWidth - 8, x)) + 'px'; p.style.top = Math.max(8, Math.min(innerHeight - p.offsetHeight - 8, y)) + 'px';
  }
  const PAL = ['#1f1f1f', '#7f7f7f', '#c8c8c8', '#ffffff', '#c00000', '#ff2d2d', '#d83b01', '#ffb900', '#ffe100', '#107c10', '#34c759', '#00b7c3', '#0078d4', '#17375e', '#7719aa', '#b889e8', '#e3008c', '#ff7eb6', '#8b572a', '#b7791f'];
  // The pen's own menu: preview, thickness, colour, disappearing ink, and the way to everything else.
  function penPop(i, btn) {
    const p = A.tree.pens[i]; if (!p) return;
    pop(btn, p.name, u => {
      const cv = document.createElement('canvas'), dpr = devicePixelRatio || 1; cv.className = 'pprev'; cv.style.background = A.dark ? '#1c1b1a' : '#fff'; cv.width = 216 * dpr; cv.height = 46 * dpr; u.el.append(cv);
      const prev = () => { const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, 216, 46); Brush.draw(g, Brush.sample(p, 216, 46), 1, 0, 0, 216, 46, A.vc(p.color)); };
      const ch = () => { prev(); A.ui.refreshPens(); A.dirty(); }; prev();
      u.range('Thickness', .5, 100, .5, p.size, v => { p.size = v; ch(); }, ' px');
      u.colors(PAL, p.color, c => { p.color = c; ch(); }, true);
      u.range('Opacity', 5, 100, 5, p.op, v => { p.op = v; ch(); }, '%');
      u.choice('Ink disappears', [['0', 'Never (normal ink)'], ['1', 'After 1 second'], ['1.5', 'After 1.5 seconds'], ['3', 'After 3 seconds'], ['6', 'After 6 seconds']], String(p.fade || 0), v => { p.fade = +v; ch(); });
      u.link('All brush settings…', () => A.ui.openPanel(true));
      u.link('Delete this pen', () => { if (A.tree.pens.length < 2) return A.toast('Keep at least one pen'); A.tree.pens.splice(i, 1); A.tree.penIdx = Math.max(0, i - 1); A.ui.refreshPens(); A.dirty(); });
    });
  }
  A.penMenu = i => { const rb = document.querySelectorAll('#pens .pen')[i], db = dock.querySelectorAll('.dp')[i]; penPop(i, rb && rb.offsetParent ? rb : db && db.offsetParent ? db : vp); };
  function toolPop(id, btn) {
    const s = st(), ch = () => { A.dirty(); A.invalidateLive(); };
    if (id === 'select') pop(btn, 'Select', u => u.choice('Mouse drag selects with', [['rect', 'A box'], ['lasso', 'A freehand loop']], s.mouseSel || 'rect', v => { s.mouseSel = v; ch(); }));
    if (id === 'gap') pop(btn, 'Insert space', u => u.choice('Direction', [['auto', 'Follow the drag'], ['v', 'Up and down'], ['h', 'Left and right']], s.gapDir || 'auto', v => { s.gapDir = v; ch(); }));
    if (id === 'eraser') pop(btn, 'Eraser', u => { u.choice('Erases', [['stroke', 'Whole strokes'], ['partial', 'Only what it touches']], s.eraserMode, v => { s.eraserMode = v; $('#erMode').value = v; ch(); }); u.range('Size', 4, 120, 1, s.eraserSize, v => { s.eraserSize = v; $('#erSize').value = v; ch(); }, ' px'); });
    if (id === 'fill') { const f = s.fill = s.fill || { c: '#ffb900', op: 100 }; pop(btn, 'Fill colour', u => { u.colors(PAL, f.c, c => { f.c = c; ch(); }, true); u.range('Opacity', 10, 100, 5, f.op, v => { f.op = v; ch(); }, '%'); }); }
  }
  A.toolMenu = (tool, btn) => { const id = Object.keys(TOOL).find(k => TOOL[k] === tool); if (!id || !hasSet(id)) return false; toolPop(id, btn); return true; };

  function buildDock() {
    if (!A.tree || !st().dock) return; dock.innerHTML = '';
    const add = (html, title, fn, on) => { const b = document.createElement('button'); b.innerHTML = html; b.title = title; b.onclick = fn; if (on) b.className = 'on'; dock.append(b); return b; };
    const hr = () => { if (dock.lastChild && dock.lastChild.tagName !== 'HR' && !dock.lastChild.classList.contains('dh')) dock.append(document.createElement('hr')); };
    const tip = id => C[id].name + (keyOf(id) ? '  (' + show(keyOf(id)) + ')' : '');
    const ctx = (b, list) => b.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); A.menu(e.clientX - 190, e.clientY, list.concat([null, ['Add or remove tools…', sheet]])); });
    const h = document.createElement('div'); h.className = 'dh'; h.title = 'Drag to move. Drop on a highlighted area to stick the panel there or float it beside that edge.'; h.textContent = '⋮⋮'; h.addEventListener('pointerdown', drag); dock.append(h);
    for (const id of items()) {
      if (id === 'pens') {
        hr();
        A.tree.pens.forEach((p, i) => {
          const on = A.tool === 'pen' && i === A.tree.penIdx;
          const b = add('<i></i><small></small>', p.name + (i < 9 && keyOf('pen' + (i + 1)) ? '  (' + show(keyOf('pen' + (i + 1))) + ')' : '') + ' — click again for colour, size and more', () => on ? penPop(i, b) : (closePop(), A.ui.pickPen(i)), on);
          b.classList.add('dp'); b.dataset.i = i; b.firstChild.style.background = A.vc(p.color); if (p.tip === 'chisel') b.firstChild.style.borderRadius = '3px'; if (p.glow) b.firstChild.style.boxShadow = '0 0 7px 1px ' + A.vc(p.color); b.lastChild.textContent = p.size;
          b.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); A.menu(e.clientX - 190, e.clientY, [{ head: p.name }, ['Settings…', () => { if (!on) A.ui.pickPen(i); penPop(i, dock.querySelectorAll('.dp')[i]); }], keyItem('pen' + (i + 1), e.clientX - 260, e.clientY), ['Hide the pens', () => toggleItem('pens')], null, ['Add or remove tools…', sheet]]); });
        });
        hr(); continue;
      }
      if (SPECIAL[id]) { const e = mkItem(id); if (e) { e.classList.add('dspecial'); dock.append(e); } continue; }
      if (!C[id]) continue;
      const t = TOOL[id], on = (t && A.tool === t) || (PANE[id] && A.Panes && A.Panes.shown(PANE[id]));
      const b = add(icon(id), tipOf(id), e => runItem(id, b, e), on);
      b.dataset.id = id; b.dataset.item = id;
      b.addEventListener('contextmenu', e => itemMenu(e, id, 'dock'));
    }
    hr();
    add('⋯', 'Panel options', e => A.menu(e.clientX - 190, e.clientY, [{ head: 'Tool panel' }, ['Add a tool…', () => addHere('dock')], ['Add or remove tools…', sheet], ['Put the small bars back as they were', resetBars], [items().includes('pens') ? 'Hide the pens' : 'Show the pens', () => toggleItem('pens')], ['Customize the layout…', () => A.layoutEditor()], null, ['Stick to the right', () => setDock('right')], ['Stick to the left', () => setDock('left')], ['Stick to the top', () => setDock('top')], ['Stick to the bottom', () => setDock('bottom')], ['Float', () => setDock('float')], ['Hide', () => setDock('hide')], null,
      { head: 'Panes' }, ...Object.keys(PANE).map(k => [(A.Panes && A.Panes.shown(k) ? '✓ ' : '') + C[k].name, () => A.Panes.toggle(k)])]));
    dock.lastElementChild.classList.add('dmore');
    syncBars(); placeDock(); placeBars();
    $('#dockMode').value = st().dock.mode; $('#navSide').value = (st().panes && st().panes.nav && st().panes.nav.mode) || 'left';
  }
  function placeDock() {
    const d = st().dock, m = d.mode;
    if (m === 'left') vcol.before(dock); else if (m === 'right') vcol.after(dock); else if (dock.parentNode !== vcol) vcol.append(dock);
    const an = m === 'float' && d.anchor ? d.anchor : '';
    dock.className = m + (an ? ' a' + an : '') + (horiz() ? ' hz' : ''); dock.hidden = m === 'hide';
    if (m === 'float' && !an && vcol.clientWidth > 100) { d.x = Math.max(0, Math.min(vcol.clientWidth - 50, d.x || 0)); d.y = Math.max(0, Math.min(vcol.clientHeight - 60, d.y || 0)); }   // never let it sit off-screen
    dock.style.left = m === 'float' && !an ? d.x + 'px' : ''; dock.style.top = m === 'float' && !an ? d.y + 'px' : '';
    if (m === 'float' && !an && dock.offsetHeight && d.y + dock.offsetHeight > vcol.clientHeight - 8) { d.y = Math.max(0, vcol.clientHeight - dock.offsetHeight - 8); dock.style.top = d.y + 'px'; }   // keep all of it on screen
  }
  addEventListener('resize', () => { if (A.tree && st().dock && st().dock.mode === 'float') placeDock(); });
  new ResizeObserver(() => { if (A.tree && st().dock && st().dock.mode === 'float') placeDock(); placeBars(); }).observe(vp);   // e.g. when a side pane opens
  function setDock(m) { closePop(); const d = st().dock; if (m !== 'hide') d.last = m; if (m === 'float') { d.anchor = ''; d.x = Math.max(0, vcol.clientWidth - 120); d.y = 50; } d.mode = m; buildDock(); A.dirty(); if (m === 'hide') A.toast('Tool panel hidden. Bring it back from the View tab or with ' + show(keyOf('dock'))); }
  function setNav(s) { A.Panes.place('nav', s); buildDock(); }
  A.rebuildDock = () => buildDock();
  A.setDock = m => setDock(m); A.setBar = (id, at) => { st().bars = Object.assign({}, st().bars, { [id]: at }); A.dirty(); placeBars(); };
  // drag tools along the tool panel to reorder them; drag a pen among the pens to reorder the pens
  const dAxis = () => horiz() ? 'x' : 'y';
  A.reorder(dock, '.dp', dAxis, (it, list) => { const pens = A.tree.pens, cur = A.pen(); A.tree.pens = list.map(b => pens[+b.dataset.i]); A.tree.penIdx = Math.max(0, A.tree.pens.indexOf(cur)); A.ui.refreshPens(); A.dirty(); buildDock(); });
  (A.paneHooks = A.paneHooks || []).push(() => { if (A.tree && st().dock) { buildDock(); dock.querySelectorAll('button.on').forEach(b => b.style.animation = 'none'); } });   // a pane opening or closing should not make the current tool pop again
  // Drag the grip: the panel follows the pointer. The outer areas stick it to that edge, the inner ones float it beside that edge.
  function drag(e) {
    e.preventDefault(); closePop(); const h = e.currentTarget, d = st().dock, r0 = dock.getBoundingClientRect(), ox = Math.min(e.clientX - r0.left, 30), oy = Math.min(e.clientY - r0.top, 16), sx = e.clientX, sy = e.clientY;
    let on = false, hit = '', zones = {}; try { h.setPointerCapture(e.pointerId); } catch (_) { }
    const mv = ev => {
      if (!on) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return; on = true;
        for (const k of ['left', 'right', 'top', 'bottom', 'al', 'ar', 'at', 'ab']) { const z = document.createElement('div'); z.className = 'dzone z' + k; vcol.append(z); zones[k] = z; }
        if (dock.parentNode !== vcol) vcol.append(dock); dock.className = 'float drag';
      }
      const R = vcol.getBoundingClientRect(), px = ev.clientX - R.left, py = ev.clientY - R.top;
      d.x = Math.max(0, Math.min(R.width - dock.offsetWidth, px - ox)); d.y = Math.max(0, Math.min(R.height - 60, py - oy)); dock.style.left = d.x + 'px'; dock.style.top = d.y + 'px';
      const ds = [['left', px], ['right', R.width - px], ['top', py], ['bottom', R.height - py]].sort((a, b) => a[1] - b[1])[0];
      hit = ds[1] < 52 ? ds[0] : ds[1] < 124 ? 'a' + ds[0][0] : '';
      for (const k in zones) zones[k].classList.toggle('hot', k === hit);
    };
    const up = () => {
      h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); if (!on) return;
      for (const k in zones) zones[k].remove();
      if (hit && hit[0] === 'a' && hit.length === 2) { d.mode = 'float'; d.anchor = hit[1]; } else if (hit) { d.mode = hit; d.anchor = ''; } else { d.mode = 'float'; d.anchor = ''; }
      d.last = d.mode; buildDock(); A.dirty();
    };
    h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
  }
  $('#dockMode').onchange = e => setDock(e.target.value); $('#navSide').onchange = e => setNav(e.target.value); $('#btnKeys').onclick = sheet;
  const onTool = A.onTool; A.onTool = () => { onTool(); buildDock(); };
  A.onReady = () => { const s = st(); s.keys = s.keys || {}; s.wheel = s.wheel || DEFW.slice(); s.dock = s.dock || { mode: 'right' }; s.dockItems = s.dockItems || DEFD.slice();
    if (!s.v7) {   // one-time changes for people coming from an earlier version: the laser became a pen, and the bucket arrived
      s.v7 = 1; s.dockItems = s.dockItems.filter(x => x !== 'laser'); if (!s.dockItems.includes('fill')) s.dockItems.splice(Math.max(0, s.dockItems.indexOf('eraser') + 1), 0, 'fill');
      if (!A.tree.pens.some(p => p.glow)) A.tree.pens.push(A.laserPen()); if (s.dock.mode === 'float' && s.dock.anchor == null) s.dock.anchor = '';
      A.ui.refreshPens();
    }
    if (!s.v9) { s.v9 = 1; for (const k of ['nav', 'thumbs', 'marks']) if (!s.dockItems.includes(k)) s.dockItems.push(k); if (s.dockItems.includes('layers')) { s.dockItems = s.dockItems.filter(x => x !== 'layers'); s.dockItems.push('layers'); } }
    if (!s.v8) { s.v8 = 1; if (!s.dockItems.includes('layers')) s.dockItems.splice(Math.max(0, s.dockItems.indexOf('shapes') + 1), 0, 'layers'); }
    const sm2 = $('#setSmooth'); sm2.checked = s.smoothScroll !== false; sm2.onchange = () => { s.smoothScroll = sm2.checked; A.dirty(); };
    for (const id of Object.keys(MB())) MB()[id] = MB()[id].filter(x => isItem(x) && !items().includes(x));   // one place for each item
    remap(); buildDock(); tagRibbon(); A.layersReady && A.layersReady();
    const it = $('#inkTip'), pn = $('#predMs'); it.value = s.inkTip || 'windows'; it.onchange = () => { s.inkTip = it.value; A.dirty(); }; pn.value = String(s.predMs != null ? s.predMs : 3); pn.nextElementSibling.textContent = pn.value + ' ms'; pn.oninput = () => { s.predMs = +pn.value; pn.nextElementSibling.textContent = pn.value + ' ms'; A.dirty(); };
    const pf = $('#penFast'); pf.value = s.penFast === false ? '0' : '1'; pf.onchange = () => { s.penFast = pf.value === '1'; A.dirty(); };
    const smv = $('#selMove'); smv.value = s.selMove || 'touch'; smv.onchange = () => { s.selMove = smv.value; A.dirty(); };
    const sm = $('#smoothInk'); sm.value = s.smoothInk == null ? 1 : s.smoothInk; sm.onchange = () => { s.smoothInk = +sm.value; A.dirty(); };
    if (NAT) { document.documentElement.classList.add('native'); const tell = () => NAT.theme(document.documentElement.dataset.theme !== 'light'); tell(); new MutationObserver(tell).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); }
  };
})();
