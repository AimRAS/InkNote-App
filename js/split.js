// Side by side: two pages (or files) live at the same time, with a divider between them. The second side is a second,
// fully live InkNote canvas (the same app running in a frame that shows only its page), so you can scroll, zoom,
// type, draw and select on both sides at once without anything switching or reloading.
// The tool panel, pens and settings are shared. The side you last clicked is the "working side": the toolbar's
// formatting and insert buttons, the shortcuts and the panes (Properties, Layers, Pages, Bookmarks, Headings,
// References) follow it.
(() => {
  const A = App, $ = s => document.querySelector(s);
  if (window.INK_SIDE) return sideMode();

  const vp = $('#viewport');
  const row = document.createElement('div'); row.id = 'splitRow'; vp.before(row); row.append(vp);
  const box = document.createElement('div'); box.id = 'splitFrame'; box.hidden = true;
  box.innerHTML = '<div class="sgload"><span></span></div><div class="sgchip"><span></span><button data-k="swap" title="Swap the two sides"><svg viewBox="0 0 20 20"><path d="M4 7h11l-3-3M16 13H5l3 3"/></svg></button><button data-k="close" title="Close this side"><svg viewBox="0 0 12 12"><path d="M3 3l6 6M9 3l-6 6"/></svg></button></div>';
  const chip = box.querySelector('.sgchip'), load = box.querySelector('.sgload');
  const bar = document.createElement('div'); bar.id = 'splitBar'; bar.hidden = true; bar.title = 'Drag to give one side more room. Double-click for equal halves.';
  const zone = document.createElement('div'); zone.id = 'splitZone'; zone.hidden = true;
  row.append(bar, box, zone);
  let fr = null, W = null, F = null, active = 'main', lastOther = null;   // the frame, its window, its App
  const S = () => { const s = A.tree.settings; if (!s.split) s.split = { other: null, side: 'right', ratio: .5 }; return s.split; };
  const title = id => { const f = A.find(id); return f ? (f.node.title || 'Untitled page') : ''; };
  const live = () => !!(F && W && fr && fr.isConnected);

  // ---------- the second canvas ----------
  function mount(id) {
    if (!fr) { fr = document.createElement('iframe'); fr.className = 'sgif'; fr.title = 'Second side'; box.prepend(fr); }
    W = F = null; box.classList.add('loading'); load.firstChild.textContent = 'Opening ' + title(id) + '…'; load.onclick = null;
    clearTimeout(mount.t); mount.t = setTimeout(() => {   // it never came up: say so and offer another try instead of a blank side
      if (live() || !fr) return; load.firstChild.textContent = 'This side did not open' + (mount.err ? ' (' + mount.err + ')' : '') + '. Click to try again.';
      load.onclick = () => { load.onclick = null; const o = S().other; if (o) { fr.remove(); fr = null; mount(o); } };
    }, 9000); mount.err = '';
    const u = new URL(location.href); u.search = '?side=1&page=' + encodeURIComponent(id); u.hash = ''; fr.src = u.href;
  }
  function unmount(save) {
    const f = fr, a = F; if (active === 'other') setActive('main');
    const done = () => { if (f) f.remove(); };
    fr = W = F = null; box.classList.remove('loading');
    if (save && a) { try { a.flush().then(done, done); } catch (e) { done(); } } else done();
  }
  function frameReady(w) {   // called by the frame once its page is shown
    W = w; F = w.App; box.classList.remove('loading'); clearTimeout(mount.t); load.onclick = null;
    const d = w.document;
    d.addEventListener('pointerdown', () => setActive('other'), true);
    d.addEventListener('focusin', () => setActive('other'), true);
    if (F.tool !== A.tool) F.setTool(A.tool);
    layout(); A.tabsRender && A.tabsRender();
  }
  function otherOpened(id) {   // the frame moved to another page (its own Back, a link, a shortcut)
    const s = S(); if (!id || id === s.other) return;
    if (id === A.tree.cur && lastOther && A.find(lastOther)) { s.other = id; sel0(lastOther); }   // it went to the page this side shows: they trade
    lastOther = s.other = id; layout(); A.dirty(); A.tabsRender && A.tabsRender();
  }

  // ---------- layout ----------
  function layout() {
    const s = A.tree ? S() : {}, on = !!s.other && !!A.find(s.other);
    if (s.other && !on) { s.other = null; unmount(false); }
    box.hidden = bar.hidden = !on; row.classList.toggle('on', on); document.body.classList.toggle('splitview', on);
    A.fastInk && A.fastInk(!on);
    if (!on) { vp.style.flex = ''; vp.style.order = ''; return; }
    if (s.other === A.tree.cur) {   // never the same page on both sides: this side moves to another open page, or the split closes
      const alt = (A.tree.settings.tabs && A.tree.settings.tabs.open || []).find(x => x !== s.other && A.find(x)) || (lastOther !== s.other && A.find(lastOther) ? lastOther : null);
      if (alt) setTimeout(() => sel0(alt), 0); else { s.other = null; unmount(false); return layout(); }
    }
    if (!fr) mount(s.other);
    const left = s.side === 'left', f = Math.max(.15, Math.min(.85, s.ratio || .5)), gf = left ? f : 1 - f;
    box.style.order = left ? 0 : 2; bar.style.order = 1; vp.style.order = left ? 2 : 0;
    box.style.flex = gf + ' 1 0'; vp.style.flex = (1 - gf) + ' 1 0';
    chip.firstChild.textContent = title(s.other); lastOther = s.other;
    row.classList.toggle('act-other', active === 'other');
  }
  // put page `id` on `side`; the page you are on stays on the other side
  function open(id, side) {
    if (!A.find(id)) return; const s = S(), cur = A.tree.cur;
    if (id === cur) {   // this page itself goes to that side: a neighbouring tab takes the other side
      const tabs = (s.other ? [s.other] : []).concat((A.tree.settings.tabs && A.tree.settings.tabs.open || []).filter(x => x !== cur && A.find(x)));
      if (!tabs[0]) return A.toast('Open a second page or file first, then put them side by side.');
      s.side = side === 'left' ? 'right' : 'left'; if (s.other !== tabs[0]) show(tabs[0]); layout(); A.dirty(); return;
    }
    s.side = side; if (!s.ratio) s.ratio = .5; show(id); layout(); A.dirty();
  }
  function show(id) { const s = S(); s.other = lastOther = id; if (live()) { F.select(id); chip.firstChild.textContent = title(id); } else mount(id); }
  function close(which) {   // 'other' closes the second side; 'active' closes the side you are working on
    const s = S(); if (!s.other) return; const o = s.other; s.other = null;
    if (which === 'active' && active === 'other') which = 'other';
    unmount(true); layout(); A.dirty(); A.tabsRender && A.tabsRender();
    if (which === 'active') setTimeout(() => sel0(o), 60);
  }
  const swap = () => { const s = S(); if (!s.other) return; s.side = s.side === 'left' ? 'right' : 'left'; layout(); A.dirty(); };
  function focusOther() { if (!live()) return; try { W.focus(); const t = W.document.querySelector('#viewport'); t && t.focus && t.focus(); } catch (e) { } setActive('other'); }
  function focusMain() { window.focus(); vp.focus && vp.focus(); setActive('main'); }

  // ---------- the working side ----------
  // The panes show the working side's things: the frame's own pane contents are moved into this window's panes.
  const PANES = [['layersEl', 'layers'], ['ctxEl', 'ctx'], ['refsEl', 'refs'], ['outlineEl', 'outline'], ['thumbsEl', 'thumbs'], ['marksEl', 'marks']];
  function setActive(x) {
    if (x === 'other' && !live()) x = 'main'; if (x === active) return; active = x; row.classList.toggle('act-other', x === 'other');
    for (const [k] of PANES) {
      const mine = A[k], theirs = F && F[k]; if (!mine || !theirs) continue;
      if (x === 'other' && mine.isConnected) { theirs.hidden = mine.hidden; mine.replaceWith(theirs); }
      else if (x === 'main' && theirs.isConnected) { mine.hidden = theirs.hidden; theirs.replaceWith(mine); }
    }
    const who = x === 'other' ? F : A;
    try { if (x === 'other' && F.tool !== A.tool) F.setTool(A.tool); } catch (e) { }
    try { (who.paneHooks || []).forEach(h => { try { h(); } catch (e) { } }); who.onLayers && who.onLayers(); who.ctxPane && who.ctxPane.refresh(); who.Word && who.Word.outline && who.Word.outline(); } catch (e) { }
  }
  const activeOther = () => active === 'other' && live();
  addEventListener('pointerdown', e => { if (vp.contains(e.target)) setActive('main'); }, true);
  vp.addEventListener('focusin', () => setActive('main'));
  // the tool panel and the toolbar act on the working side
  const tool0 = A.setTool; A.setTool = t => { const r = tool0(t); if (activeOther() && F.tool !== t) F.setTool(t); return r; };
  const GLOBAL_ACT = new Set(['accent', 'addPen', 'addons', 'askClaude', 'claude', 'defaultApp', 'exportAll', 'full', 'import', 'layers', 'layoutEd', 'newDoc', 'newPage', 'openPdf', 'paneMarks', 'paneNav', 'paneOutline', 'paneRefs', 'paneThumbs', 'theme', 'tool', 'pdfLook']);
  const twinOf = el => {
    if (!live()) return null; const d = W.document;
    if (el.id) return d.getElementById(el.id);
    for (const k of ['fmt', 'tx', 'act', 'sh', 'ins', 'tpl', 'v']) if (el.dataset[k] != null) { const all = d.querySelectorAll('[data-' + k + '="' + CSS.escape(el.dataset[k]) + '"]'); if (all.length === 1) return all[0]; const mineAll = [...document.querySelectorAll('[data-' + k + '="' + CSS.escape(el.dataset[k]) + '"]')]; return all[mineAll.indexOf(el)] || null; }
    return null;
  };
  const inBar = el => el.closest('#ribbon, .pane[data-id^="tb-"], .rbwrap') && !el.closest('#splitRow');
  document.addEventListener('click', e => {
    if (!activeOther()) return; const el = e.target.closest && e.target.closest('[data-fmt],[data-tx],[data-act],[data-sh],[data-ins],[data-tpl],button[id]'); if (!el || !inBar(el)) return;
    if (el.dataset.act && GLOBAL_ACT.has(el.dataset.act)) return;
    const t = twinOf(el); if (!t) return; e.preventDefault(); e.stopImmediatePropagation(); t.click();
  }, true);
  for (const type of ['change', 'input']) document.addEventListener(type, e => {
    if (!activeOther()) return; const el = e.target; if (!el.id || !/^f(Font|Size|Block|Color|Hi)/.test(el.id) || !inBar(el)) return;
    const t = twinOf(el); if (!t) return; e.stopImmediatePropagation(); t.value = el.value; t.dispatchEvent(new Event(type, { bubbles: true }));
  }, true);
  // shortcuts and commands that change a page go to the working side
  const FWD = new Set('type select eraser pan fill textsel laser shapes pen newLayer find undo redo all dup solve copyLink insertLink thumbs marks zoomIn zoomOut zoom1 fit nextSheet prevSheet bookmark pdf save saveAs prevPage nextPage goBack goForward comment commentHere nextChange prevChange accept reject'.split(' '));
  function wrapCmds() {
    const C = A.cmds; if (!C) return;
    for (const id in C) { if (!FWD.has(id) && !/^pen\d$/.test(id)) continue; const f = C[id].fn; C[id].fn = (...a) => { if (activeOther() && F.cmds && F.cmds[id]) return F.cmds[id].fn(...a); return f(...a); }; }
  }

  // ---------- this side never opens the page the other side shows ----------
  const sel0 = A.select;
  A.select = async id => { const s = A.tree && S(); if (s && s.other && id === s.other && A.page) { focusOther(); return; } return sel0(id); };   // while it is still opening, wait for it

  // ---------- name tag, divider, drag a tab to a side ----------
  chip.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; e.stopPropagation(); if (b.dataset.k === 'swap') swap(); else close('other'); });
  chip.addEventListener('contextmenu', e => { e.preventDefault(); menu(e.clientX, e.clientY); });
  chip.addEventListener('pointerdown', e => {
    if (e.target.closest('button') || e.button !== 0) return; e.preventDefault(); const x0 = e.clientX; chip.setPointerCapture(e.pointerId); let moved = false; row.classList.add('dragging');
    const mv = ev => { if (Math.abs(ev.clientX - x0) > 6) { moved = true; const r = row.getBoundingClientRect(); zone.hidden = false; zone.className = ev.clientX < r.left + r.width / 2 ? 'l' : 'r'; } };
    const up = ev => { chip.removeEventListener('pointermove', mv); chip.removeEventListener('pointerup', up); row.classList.remove('dragging'); try { chip.releasePointerCapture(ev.pointerId); } catch (_) { } zone.hidden = true; if (!moved) return focusOther(); const r = row.getBoundingClientRect(), want = ev.clientX < r.left + r.width / 2 ? 'left' : 'right'; if (want !== S().side) swap(); };
    chip.addEventListener('pointermove', mv); chip.addEventListener('pointerup', up);
  });
  function menu(x, y) { A.menu(x, y, [['Work on this side', focusOther], ['Swap the two sides', swap], null, ['Close this side', () => close('other')], ['Close the other side', () => close('active')]]); }
  let raf = 0;
  bar.addEventListener('pointerdown', e => {
    e.preventDefault(); bar.setPointerCapture(e.pointerId); bar.classList.add('drag'); row.classList.add('dragging');
    const mv = ev => { const r = row.getBoundingClientRect(); S().ratio = Math.max(.15, Math.min(.85, (ev.clientX - r.left) / r.width)); if (!raf) raf = requestAnimationFrame(() => { raf = 0; layout(); }); };
    const up = ev => { bar.removeEventListener('pointermove', mv); bar.removeEventListener('pointerup', up); bar.classList.remove('drag'); row.classList.remove('dragging'); try { bar.releasePointerCapture(ev.pointerId); } catch (_) { } A.dirty(); };
    bar.addEventListener('pointermove', mv); bar.addEventListener('pointerup', up);
  });
  bar.addEventListener('dblclick', () => { S().ratio = .5; layout(); A.dirty(); });
  let tabDrag = null;
  addEventListener('pointerdown', e => { const t = e.target.closest && e.target.closest('.gtab'); tabDrag = t && e.button === 0 && !e.target.closest('.gtx') ? { id: t.dataset.id, x: e.clientX, y: e.clientY, side: null } : null; if (tabDrag) row.classList.add('dragging'); }, true);
  addEventListener('pointermove', e => {
    if (!tabDrag) return; const r = row.getBoundingClientRect(), far = Math.hypot(e.clientX - tabDrag.x, e.clientY - tabDrag.y) > 14, inside = far && e.clientX > r.left && e.clientX < r.right && e.clientY > r.top + 6 && e.clientY < r.bottom;
    tabDrag.side = inside ? (e.clientX < r.left + r.width / 2 ? 'left' : 'right') : null; zone.hidden = !inside; if (inside) zone.className = tabDrag.side === 'left' ? 'l' : 'r';
  }, true);
  const tabEnd = () => { const d = tabDrag; tabDrag = null; zone.hidden = true; row.classList.remove('dragging'); if (d && d.side) setTimeout(() => open(d.id, d.side), 30); };
  addEventListener('pointerup', tabEnd, true); addEventListener('pointercancel', () => { tabDrag = null; zone.hidden = true; row.classList.remove('dragging'); }, true);

  // ---------- menus, pages, start ----------
  const nme = A.navMenuExtra; A.navMenuExtra = n => [...(nme ? nme(n) : []), { row: [['Open on the left', () => open(n.id, 'left')], ['Open on the right', () => open(n.id, 'right')]] }];
  A.tabMenuExtra = id => { const s = S(), out = [{ head: 'Side by side' }, { row: [['Put on the left', () => open(id, 'left')], ['Put on the right', () => open(id, 'right')]] }]; if (s.other) out.push({ row: [['Swap sides', swap], ['Close the other side', () => close('other')]] }); out.push(null); return out; };
  const del = A.delPage; A.delPage = async n => { const s = S(); let gone = false; A.walk(x => { if (x.id === s.other) gone = true; }, [n]); if (gone) { s.other = null; unmount(false); layout(); } await del(n); };
  addEventListener('message', e => { if (e.data && e.data.inkSideErr && fr && e.source === fr.contentWindow) mount.err = String(e.data.inkSideErr).slice(0, 80); });
  addEventListener('beforeunload', () => { try { F && F.flush(); } catch (e) { } });
  const ready = A.onReady; A.onReady = () => { ready && ready(); wrapCmds(); layout(); };
  A.Split = { open, close, swap, layout, frameReady, otherOpened, setActive, activeOther, focusMain, focusOther, other: () => A.tree && S().other, frame: () => F, focus: () => { if (!S().other) return A.toast('Put two pages side by side first: right-click a tab, or drag a tab onto the left or right half of the page.'); active === 'other' ? focusMain() : focusOther(); } };

  // ---------- inside the frame: just the page, joined to the main window ----------
  function sideMode() {
    const P = parent.App, PS = () => P.Split, vp = $('#viewport'); document.body.append(vp);
    const ready = A.onReady; A.onReady = () => {
      try { ready && ready(); } catch (e) { console.error(e); }
      const pv = A.Panes.visible, pa = A.Panes.avail;
      A.Panes.visible = id => P.Panes.visible(id); A.Panes.toggle = (id, on) => P.Panes.toggle(id, on); A.Panes.shown = id => P.Panes.shown(id);
      A.Panes.avail = (id, on) => { if (PS().activeOther()) P.Panes.avail(id, on); };
      const st = A.setTool; A.setTool = t => { const r = st(t); if (PS().activeOther() && P.tool !== t) P.setTool(t); return r; };
      // the main window's theme and page look
      new MutationObserver(() => { const d = parent.document.documentElement.dataset.theme; document.documentElement.dataset.theme = d; A.themeDark = d !== 'light'; A.applyPaper && A.applyPaper(); A.redraw && A.redraw(); }).observe(parent.document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      addEventListener('keydown', e => { if (e.key === 'F6' && !e.ctrlKey) { e.preventDefault(); e.stopImmediatePropagation(); PS().focusMain(); } }, true);
      PS().frameReady(window); dispatchEvent(new Event('resize'));
    };
    const opened = A.onOpen; A.onOpen = () => { opened && opened(); try { if (A.tree) PS().otherOpened(A.tree.cur); } catch (e) { } };
    // what the page list and tabs show (titles, new pages) is kept by the main window
    const flush = A.flush; A.flush = async () => { await flush(); try { P.saveTree(); P.renderNav && P.renderNav(); P.tabsRender && P.tabsRender(); } catch (e) { } };
  }
})();
