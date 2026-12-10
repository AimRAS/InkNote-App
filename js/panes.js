// Panes: the pages tree, PDF page thumbnails, bookmarks and layers. Each one can be docked to any side (several on one
// side stack up), float beside a side, or float anywhere; it can be pinned open or tucked away as a tab that slides out;
// and it can be shown or hidden from its button on the tool panel, the View tab or a shortcut.
(() => {
  const A = App, $ = s => document.querySelector(s), st = () => A.tree.settings;
  const DEF = {
    nav: { title: 'Navigator', mode: 'left', w: 260, h: 220, shown: true, pin: true },
    thumbs: { title: 'Pages', mode: 'right', w: 230, h: 220, shown: false, pin: true },
    marks: { title: 'Bookmarks', mode: 'right', w: 260, h: 220, shown: false, pin: true },
    layers: { title: 'Layers', mode: 'float', anchor: 'r', w: 250, h: 320, y: 60, shown: false, pin: true },
    review: { title: 'Review', mode: 'right', w: 300, h: 420, shown: false, pin: true },
    refs: { title: 'References', mode: 'right', w: 290, h: 380, shown: false, pin: true },
    outline: { title: 'Headings', mode: 'left', w: 260, h: 380, shown: false, pin: true },
    claude: { title: 'Claude', mode: 'right', w: 360, h: 520, shown: false, pin: true }
  };
  const TABIC = { ctx: 'M4 5h12M4 10h12M4 15h12M7 3.5v3M13 8.5v3M9 13.5v3', outline: 'M3 5h14M6 9h11M6 13h11M9 17h8', refs: 'M8.5 11.5a3.2 3.2 0 004.5 0l3-3a3.2 3.2 0 00-4.5-4.5l-1 1M11.5 8.5a3.2 3.2 0 00-4.5 0l-3 3a3.2 3.2 0 004.5 4.5l1-1', nav: 'M3 4h14M6 8h11M6 12h11M9 16h8M3 8v8', thumbs: 'M3 3h6v7H3zM11 3h6v7h-6zM3 12h6v5H3zM11 12h6v5h-6z', marks: 'M6 3h8v14l-4-3-4 3z', layers: 'M10 3l7 4-7 4-7-4zM3 11l7 4 7-4', review: 'M3 4h11v8H8l-3 2.5V12H3zM14 7h3v8h-1.5v2L13 15H8', claude: 'M10 2.5v15M2.5 10h15M4.7 4.7l10.6 10.6M15.3 4.7L4.7 15.3',
    'tb-file': 'M5 2h7l4 4v12H5zM12 2v4h4', 'tb-home': 'M4 6V4h12v2M10 4v12M7.5 16h5', 'tb-insert': 'M3 3h14v14H3zM10 6.5v7M6.5 10h7', 'tb-draw': 'M4 16l1-4 8-8 3 3-8 8zM12 5l3 3', 'tb-diagram': 'M3 3h6v4H3zM11 13h6v4h-6zM6 7v8h5', 'tb-table': 'M3 4h14v12H3zM3 8h14M3 12h14M8 4v12M13 4v12', 'tb-review': 'M4 15.5l1-3.5 8-8 2.5 2.5-8 8zM12 5l2.5 2.5M3 18h14', 'tb-view': 'M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10zM10 7.5a2.5 2.5 0 110 5 2.5 2.5 0 010-5z' };
  const ICON = {
    pin: '<svg viewBox="0 0 20 20"><path d="M12.5 2.5l5 5-3 1-3.5 3.5.5 4-1.5 1.5-3.5-3.5L3 17.5M6.5 10.5L4.5 9 6 7.5l4 .5L13.5 4.5z"/></svg>',
    more: '<svg viewBox="0 0 20 20"><circle cx="5" cy="10" r="1.3"/><circle cx="10" cy="10" r="1.3"/><circle cx="15" cy="10" r="1.3"/></svg>',
    x: '<svg viewBox="0 0 20 20"><path d="M5 5l10 10M15 5L5 15"/></svg>'
  };
  A.paneHooks = A.paneHooks || [];
  // panes that are put away wait in a hidden holder, still part of the page, so their buttons and fields can always be found
  const holder = document.createElement('div'); holder.id = 'paneHold'; holder.hidden = true; document.body.append(holder); const hold = el => { if (el.parentNode !== holder) holder.append(el); };
  const P = {}, avail = {}, availT = {}, sides = {}, main = $('#main'), vcol = $('#vcol'), vp = $('#viewport');
  const cfg = id => { const s = st(); s.panes = s.panes || {}; const c = s.panes[id] = s.panes[id] || {}; for (const k in DEF[id]) if (c[k] === undefined && k !== 'title') c[k] = DEF[id][k]; return c; };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  // animate an element out, then run done (hide or move it)
  function leave(el, cls, done) {
    if (reduce.matches || document.body.classList.contains('motion-off') || !el.isConnected || !el.offsetWidth) return done();
    el.classList.add(cls); let fin = false; const end = () => { if (fin) return; fin = true; el.classList.remove(cls); done(); };
    el.addEventListener('animationend', end, { once: true }); setTimeout(end, 260);
  }
  A.leave = leave;

  // ---------- the side areas ----------
  // Each side holds lanes: on the left and right they sit side by side (columns), on the top and bottom one above the
  // other (rows). Panes in the same lane share it: stacked one above the other on the left and right, side by side on top and bottom.
  for (const side of ['left', 'right', 'top', 'bottom']) {
    const el = document.createElement('div'); el.className = 'pside'; el.dataset.side = side;
    const stack = document.createElement('div'); stack.className = 'pstack'; const tabs = document.createElement('div'); tabs.className = 'ptabs';
    el.append(tabs, stack); sides[side] = { el, stack, tabs };
    if (side === 'left') main.prepend(el); else if (side === 'right') main.append(el); else if (side === 'top') vcol.prepend(el); else vcol.append(el);
  }
  const size = () => { const s = st(); return s.laneSize = s.laneSize || {}; };
  function laneResizer(side, lane, laneEl) {
    const rz = document.createElement('div'); rz.className = 'prz'; rz.title = 'Drag to resize'; laneEl.append(rz);
    rz.addEventListener('pointerdown', e => {
      e.preventDefault(); const horiz = side === 'left' || side === 'right', s0 = horiz ? laneEl.offsetWidth : laneEl.offsetHeight, p0 = horiz ? e.clientX : e.clientY, dir = side === 'right' || side === 'bottom' ? -1 : 1;
      try { rz.setPointerCapture(e.pointerId); } catch (_) { } rz.classList.add('on'); sides[side].el.classList.add('sizing');
      const mv = ev => { const v = Math.max(horiz ? 160 : 100, Math.min(horiz ? 620 : 520, s0 + ((horiz ? ev.clientX : ev.clientY) - p0) * dir)); size()[side + lane] = v; laneEl.style[horiz ? 'width' : 'height'] = v + 'px'; };
      const up = () => { rz.removeEventListener('pointermove', mv); rz.removeEventListener('pointerup', up); rz.classList.remove('on'); sides[side].el.classList.remove('sizing'); A.dirty(); };
      rz.addEventListener('pointermove', mv); rz.addEventListener('pointerup', up);
    });
  }

  // the line between two panes that share a lane: drag it to give one more room
  function splitter(side) {
    const z = document.createElement('div'), horiz = side === 'left' || side === 'right'; z.className = 'psz'; z.title = 'Drag to resize';
    z.addEventListener('pointerdown', e => {
      const a = z.previousElementSibling, b = z.nextElementSibling; if (!a || !b) return; e.preventDefault(); e.stopPropagation();
      const ia = a.dataset.id || a.dataset.ghost, ib = b.dataset.id || b.dataset.ghost, dim = el => horiz ? el.getBoundingClientRect().height : el.getBoundingClientRect().width;
      const sa = dim(a), sb = dim(b), fa = cfg(ia).fr || 1, fb = cfg(ib).fr || 1, p0 = horiz ? e.clientY : e.clientX, min = horiz ? 90 : 140;
      try { z.setPointerCapture(e.pointerId); } catch (_) { } z.classList.add('on'); document.body.classList.add('psizing');
      const mv = ev => { const na = Math.max(min, Math.min(sa + sb - min, sa + (horiz ? ev.clientY : ev.clientX) - p0)), t = fa + fb; cfg(ia).fr = t * na / (sa + sb); cfg(ib).fr = t - cfg(ia).fr; a.style.flex = cfg(ia).fr + ' 1 0'; b.style.flex = cfg(ib).fr + ' 1 0'; };
      const up = () => { z.removeEventListener('pointermove', mv); z.removeEventListener('pointerup', up); z.removeEventListener('pointercancel', up); z.classList.remove('on'); document.body.classList.remove('psizing'); A.dirty(); for (const f of A.paneHooks) f(); };
      z.addEventListener('pointermove', mv); z.addEventListener('pointerup', up); z.addEventListener('pointercancel', up);
    });
    z.ondblclick = () => { const a = z.previousElementSibling, b = z.nextElementSibling; [a, b].forEach(el => { const i = el.dataset.id || el.dataset.ghost; cfg(i).fr = 1; el.style.flex = '1 1 0'; }); A.dirty(); };   // even them out
    return z;
  }

  // ---------- one pane ----------
  function make(id, body) {
    const el = document.createElement('section'); el.className = 'pane'; el.dataset.id = id; el.hidden = true;
    el.innerHTML = '<header class="phead"><span class="ptitle"></span><span class="pextra"></span><button class="ppin"></button><button class="pmore" title="Where to put this pane"></button><button class="pclose" title="Hide"></button></header><div class="pbody"></div>';
    el.querySelector('.ptitle').textContent = DEF[id].title; el.querySelector('.ppin').innerHTML = ICON.pin; el.querySelector('.pmore').innerHTML = ICON.more; el.querySelector('.pclose').innerHTML = ICON.x;
    el.querySelector('.pbody').append(body); body.hidden = false;
    el.querySelector('.pclose').onclick = () => toggle(id, false);
    el.querySelector('.ppin').onclick = () => { const c = cfg(id); c.pin = !c.pin; A.dirty(); peekOff(true); layout(); };
    el.querySelector('.pmore').onclick = e => { const r = e.currentTarget.getBoundingClientRect(); A.menu(Math.min(r.left, innerWidth - 220), r.bottom + 4, placeMenu(id)); };
    el.querySelector('.phead').addEventListener('pointerdown', e => { if (!e.target.closest('button')) drag(e, id); });
    // double-click the title: a pinned pane tucks away to a tab, a slid-out one pins open, a floating one docks
    el.querySelector('.phead').addEventListener('dblclick', e => { if (e.target.closest('button')) return; const c = cfg(id); if (c.mode === 'float' && !el.classList.contains('peek')) return place(id, c.lastSide || (DEF[id].mode === 'float' ? 'right' : DEF[id].mode)); c.pin = !c.pin; A.dirty(); peekOff(true); layout(true, id); });
    new ResizeObserver(() => { const c = cfg(id); if (c.mode === 'float' && el.classList.contains('float') && !el.classList.contains('drag') && el.offsetWidth) { c.w = el.offsetWidth; c.h = el.offsetHeight; } }).observe(el);
    P[id] = { id, el, body }; hold(el);
    return el;
  }
  const placeMenu = id => { const c = cfg(id); return [{ head: DEF[id].title }, ['Dock left', () => place(id, 'left')], ['Dock right', () => place(id, 'right')], ['Dock top', () => place(id, 'top')], ['Dock bottom', () => place(id, 'bottom')], null,
    ['Float beside the left edge', () => place(id, 'float', 'l')], ['Float beside the right edge', () => place(id, 'float', 'r')], ['Float freely', () => place(id, 'float', '')], null,
    [c.pin ? 'Unpin (tuck away as a tab)' : 'Pin open', () => { c.pin = !c.pin; A.dirty(); layout(); }], ['Hide', () => toggle(id, false)]]; };
  function place(id, mode, anchor) {
    const c = cfg(id); if (mode !== 'float') { c.lastSide = mode; if (c.mode !== mode) { c.lane = 0; c.ord = 99; } } c.mode = mode; if (anchor !== undefined) c.anchor = anchor;
    if (mode === 'float' && anchor === '' && c.x == null) { const r = vp.getBoundingClientRect(); c.x = r.left + r.width / 2 - c.w / 2; c.y = r.top + 40; }
    c.shown = true; A.dirty(); peekOff(); layout(true, id);
  }
  const shown = id => !!(P[id] && cfg(id).shown && avail[id] !== false);
  function toggle(id, on) {
    if (!P[id]) return; const c = cfg(id);
    if (avail[id] === false && on !== false) return A.toast(id === 'ctx' ? 'Select a picture, shape or line first' : DEF[id].title + ' is shown on PDF and document pages');
    on = on == null ? !c.shown : !!on;
    if (!!c.shown === on) { if (on && !c.pin) peek(id); return; }
    c.shown = on; A.dirty(); peekOff();
    if (!on) { const el = P[id].el; return leave(el, 'out-' + kind(id), () => { layout(); }); }
    layout(true, id); if (!c.pin) peek(id);
  }
  const kind = id => { const c = cfg(id); return c.mode === 'float' ? 'float' : c.pin ? c.mode : 'peek'; };

  // ---------- put every pane where it belongs ----------
  function layout(animate, which) {
    if (!A.tree) return;
    const vR = vp.getBoundingClientRect(), on = id => P[id] && cfg(id).shown && avail[id] !== false;
    for (const side in sides) {
      const S = sides[side], pinned = [], tucked = [], horiz = side === 'left' || side === 'right';
      for (const id in P) { const c = cfg(id); if (on(id) && c.mode === side) (c.pin ? pinned : tucked).push(id); }
      tucked.sort((a, b) => (cfg(a).tord == null ? 99 : cfg(a).tord) - (cfg(b).tord == null ? 99 : cfg(b).tord));
      pinned.sort((a, b) => (cfg(a).lane || 0) - (cfg(b).lane || 0) || (cfg(a).ord || 0) - (cfg(b).ord || 0));
      const lanes = []; for (const id of pinned) { const l = cfg(id).lane || 0; let g = lanes.find(x => x.l === l); if (!g) lanes.push(g = { l, ids: [] }); g.ids.push(id); }
      lanes.forEach((g, i) => g.ids.forEach((id, k) => { cfg(id).lane = i; cfg(id).ord = k; }));   // keep the numbers tidy
      const keep = new Set(pinned); for (const el of [...S.stack.querySelectorAll('.pane')]) if (!keep.has(el.dataset.id)) hold(el);
      const sig = lanes.map(g => g.ids.join(',')).join('|') + (prevId ? '#' + prevId : ''), same = sig === S.sig && !S.stack.querySelector('.pghost') && [...S.stack.querySelectorAll('.pane')].length === pinned.length; S.sig = sig;
      if (!same) S.stack.innerHTML = '';
      if (!same) lanes.forEach((g, i) => {
        const L = document.createElement('div'); L.className = 'plane'; L.dataset.lane = i;
        const want = size()[side + i] || Math.max(...g.ids.map(id => horiz ? cfg(id).w : cfg(id).h), horiz ? 220 : 180); L.style[horiz ? 'width' : 'height'] = want + 'px';
        g.ids.forEach((id, k) => {
          if (k) L.append(splitter(side));
          if (id === prevId) { const gh = document.createElement('div'); gh.className = 'pghost'; gh.dataset.ghost = id; gh.innerHTML = '<span></span>'; gh.firstChild.textContent = DEF[id].title; L.append(gh); return; }   // where the pane being moved would go
          const el = P[id].el; el.className = 'pane docked'; el.hidden = false; el.style.cssText = ''; L.append(el);
        });
        S.stack.append(L); laneResizer(side, i, L);
      });
      for (const id of pinned) { const el = id === prevId ? S.stack.querySelector('.pghost') : P[id].el; if (el) el.style.flex = (cfg(id).fr || 1) + ' 1 0'; }
      S.el.classList.toggle('has', pinned.length > 0); S.el.classList.toggle('hastabs', tucked.length > 0);
      // tucked-away panes become tabs on that side
      const was = new Map([...S.tabs.children].map(t => [t.dataset.id, t.getBoundingClientRect()]));
      // keep the tabs that are already there (rebuilding them all made every tab fade in again: the rail flickered)
      for (const t of [...S.tabs.children]) if (t.dataset.gone && tucked.includes(t.dataset.id) && ![...S.tabs.children].some(u => u !== t && !u.dataset.gone && u.dataset.id === t.dataset.id)) { t.getAnimations().forEach(a => { a.onfinish = null; a.cancel(); }); delete t.dataset.gone; t.style.pointerEvents = ''; }   // wanted again while fading out: keep it
      const have = new Map([...S.tabs.children].filter(t => !t.dataset.gone).map(t => [t.dataset.id, t])), want = new Set(tucked);
      for (const [tid, t] of have) if (!want.has(tid)) { t.dataset.gone = '1'; t.style.pointerEvents = 'none'; if (t.animate && !reduce.matches) t.animate(t.classList.contains('temp') ? [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(-6px) scale(.92)' }] : [{ opacity: 1 }, { opacity: 0 }], { duration: 170, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }).onfinish = () => t.remove(); else t.remove(); }
      if (tucked.some(id => !have.has(id)) || tucked.join() !== [...have.keys()].filter(k => want.has(k)).join()) tabsAt = performance.now();
      let at = 0;
      for (const id of tucked) {
        const old = have.get(id);
        if (old) { old.classList.toggle('on', peekId === id); old.lastChild.textContent = DEF[id].short || DEF[id].title; const live = [...S.tabs.children].filter(t => !t.dataset.gone); if (live[at] !== old) S.tabs.insertBefore(old, live[at] || null); at++; continue; }
        const b = document.createElement('button'); b.className = 'ptab' + (peekId === id ? ' on' : '') + (DEF[id].temp ? ' temp' : ''); b.dataset.id = id; b.addEventListener('animationend', () => { b.style.animation = 'none'; }, { once: true }); b.innerHTML = '<svg viewBox="0 0 20 20"><path d="' + (TABIC[id] || DEF[id].ic || TABIC.nav) + '"/></svg><span></span>'; b.lastChild.textContent = DEF[id].short || DEF[id].title; b.title = DEF[id].title + ': hover or click to show, click again to hide, double-click to pin it open';
        // hover slides it out (and puts away any other one); a click keeps it out until the next click; a double-click pins it
        let wait = false; const enter = () => { wait = true; clearTimeout(peekT); if (peekId && peekId !== id) { wait = false; return peek(id, 'hover'); } peekT = setTimeout(() => { wait = false; peek(id, 'hover'); }, peekId ? 0 : 120); };   // one already out: switch at once
        b.onpointerenter = e => { if (!e.buttons && performance.now() - tabsAt > 450) enter(); };   // not when the tab just slid under a resting pointer
        b.onpointermove = e => { if (e.buttons) { wait = false; clearTimeout(peekT); return; } if (!wait && peekId !== id) enter(); };
        b.onpointerleave = () => { wait = false; if (peekId !== id) clearTimeout(peekT); };
        b.onclick = e => { clearTimeout(peekT); if (e.detail > 1) return; if (peekId === id && (peekBy === 'click' || performance.now() - peekAt > 700)) peekOff(); else if (peekId === id) peekBy = 'click'; else peek(id, 'click'); };
        b.ondblclick = () => { const c = cfg(id); c.pin = true; A.dirty(); peekOff(true); layout(true, id); };
        const live = [...S.tabs.children].filter(t => !t.dataset.gone); S.tabs.insertBefore(b, live[at] || null); at++;
      }
      // tabs glide to their new places when their order changes
      if (flipTabs && !document.body.classList.contains('motion-off')) for (const t of S.tabs.children) { const a = was.get(t.dataset.id), b = t.getBoundingClientRect(); if (a && (a.left !== b.left || a.top !== b.top) && t.animate) t.animate([{ transform: 'translate(' + (a.left - b.left) + 'px,' + (a.top - b.top) + 'px)' }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
      if (!S.reo) { S.reo = true; A.reorder(S.tabs, '.ptab', () => (side === 'left' || side === 'right' ? 'y' : 'x'), () => { [...S.tabs.querySelectorAll('.ptab')].forEach((t, i) => { cfg(t.dataset.id).tord = i; }); A.dirty(); peekOff(true); flipTabs = true; layout(); flipTabs = false; }); }
    }
    for (const id in P) {
      const c = cfg(id), el = P[id].el; if (id === prevId) continue;   // being dragged: it follows the pointer
      if (!on(id)) { if (el.parentNode !== holder || !el.hidden) { el.hidden = true; hold(el); } continue; }
      if (c.mode === 'float') {
        el.className = 'pane float' + (c.anchor ? ' a' + c.anchor : ''); if (el.parentNode !== document.body) document.body.append(el); el.hidden = false;
        const w = Math.min(c.w, innerWidth - 20), h = Math.min(c.h, vR.height - 16); let x = c.x == null ? vR.right - w - 70 : c.x, y = c.y == null ? vR.top + 40 : c.y;
        if (c.anchor === 'l') x = vR.left + 12; if (c.anchor === 'r') x = vR.right - w - 12;
        if (c.anchor === 't') y = vR.top + 12; if (c.anchor === 'b') y = vR.bottom - h - 12;
        x = Math.max(4, Math.min(innerWidth - 60, x)); y = Math.max(vR.top + 4, Math.min(innerHeight - 50, y));
        el.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + h + 'px';
      } else if (!c.pin && el.parentNode && el.parentNode.classList.contains('plane')) hold(el);
      const pin = el.querySelector('.ppin'); pin.classList.toggle('on', !!c.pin); pin.hidden = c.mode === 'float'; pin.title = c.pin ? 'Unpin: tuck it away as a tab on its side' : 'Pin it open';
      if (animate && id === which && !reduce.matches) { el.classList.remove('in-left', 'in-right', 'in-top', 'in-bottom', 'in-float'); void el.offsetWidth; el.classList.add('in-' + kind(id)); }
    }
    for (const f of A.paneHooks) f();
  }

  // ---------- tucked-away panes slide out over the page ----------
  let flipTabs = false;
  let peekId = null, peekT = 0, peekBy = 'hover', peekAt = 0, tabsAt = 0, prevId = null;
  // ---------- the card behind a slid-out pane ----------
  // A slid-out pane draws no card of its own: one shared card sits behind it. Moving from one tab to the next, that same
  // card glides and resizes to the new pane while the contents cross-fade inside it, like the Windows 11 taskbar previews.
  const shell = document.createElement('div'); shell.id = 'peekShell'; shell.hidden = true; document.body.append(shell);
  let shellRaf = 0, morphTok = 0, morphing = false;
  const DUR = 260, EASE = 'cubic-bezier(.22,1,.36,1)', RAD = 14;
  const calmNow = () => reduce.matches || document.body.classList.contains('motion-off');
  const rectOf = el => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height, right: r.right, bottom: r.bottom }; };
  const geo = r => ({ left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  const put = r => Object.assign(shell.style, geo(r));
  const clipTo = (box, r) => 'inset(' + (r.top - box.top) + 'px ' + (box.right - r.right) + 'px ' + (box.bottom - r.bottom) + 'px ' + (r.left - box.left) + 'px round ' + RAD + 'px)';
  const CLIP0 = 'inset(0px 0px 0px 0px round ' + RAD + 'px)';
  const stopAll = el => { for (const a of el.getAnimations({ subtree: true })) if (!(a instanceof CSSAnimation)) a.cancel(); };
  function follow() {   // keeps the card under the pane while it is out (window or pane resized) and puts it away when the pane goes
    if (shellRaf) return;
    const tick = () => {
      const el = peekId && P[peekId] && P[peekId].el;
      if (!el || !el.classList.contains('peek') || !el.offsetWidth) { shellRaf = 0; if (!shell.dataset.leaving) { shell.hidden = true; shell.getAnimations().forEach(a => a.cancel()); } return; }
      if (!morphing) put(rectOf(el));
      shellRaf = requestAnimationFrame(tick);
    };
    shellRaf = requestAnimationFrame(tick);
  }
  const variant = () => { const b = document.body.classList; return b.contains('pa-fade') ? 'fade' : b.contains('pa-zoom') ? 'zoom' : b.contains('pa-drop') ? 'drop' : 'slide'; };
  const moveFor = (side, d) => { const v = variant(); if (v === 'fade') return 'none'; if (v === 'zoom') return 'scale(' + (d > 20 ? .93 : .96) + ')'; if (v === 'drop') return 'translateY(' + -d + 'px)';
    return { left: 'translateX(' + -d + 'px)', right: 'translateX(' + d + 'px)', top: 'translateY(' + -d + 'px)', bottom: 'translateY(' + d + 'px)' }[side] || 'none'; };

  function peek(id, by) {
    clearTimeout(peekT); peekT = 0; const c = cfg(id), el = P[id].el, S = sides[c.mode]; if (!S || c.pin) return; if (peekId === id) { if (by === 'click') peekBy = 'click'; return; }
    const pvId = peekId, pv = pvId ? P[pvId].el : null;
    const swap = !!(pv && !calmNow() && el.animate && cfg(pvId).mode === c.mode && pv.classList.contains('peek') && pv.offsetWidth && !shell.hidden && !shell.dataset.leaving);
    // what is on screen right now (the card may be half-way through an earlier glide)
    const r0 = swap ? rectOf(shell) : null, rp = swap ? rectOf(pv) : null;
    document.querySelectorAll('.pmorph').forEach(g => g.remove());
    let ghost = null;
    if (swap) {   // a still picture of the old contents, to fade out over the new ones
      ghost = pv.cloneNode(true); ghost.removeAttribute('id');   // inner ids stay for its brief life: the styling hangs on them (the pens grid is #pens)
      ghost.classList.add('pmorph'); ghost.style.cssText = 'position:fixed;margin:0;left:' + rp.left + 'px;top:' + rp.top + 'px;width:' + rp.width + 'px;height:' + rp.height + 'px;pointer-events:none;z-index:34;clip-path:' + clipTo(rp, r0);
      document.body.append(ghost);
    }
    peekOff(true, swap); peekId = id; peekBy = by || 'click'; peekAt = performance.now();
    document.querySelectorAll('.ptab').forEach(t => t.classList.toggle('on', t.dataset.id === id));
    const r0S = S.el.getBoundingClientRect(), vR0 = vp.getBoundingClientRect(), horiz = c.mode === 'left' || c.mode === 'right', w = Math.min(c.w, 520), h = Math.min(c.h, 420);
    // with the rulers on, the card comes out beside them, not over them
    const rul = document.getElementById('rulers'), rs = rul && !rul.hidden && rul.offsetWidth ? parseFloat(getComputedStyle(rul).getPropertyValue('--rs')) || 20 : 0;
    const vR = { left: vR0.left + rs, top: vR0.top + rs, right: vR0.right, bottom: vR0.bottom, width: vR0.width - rs, height: vR0.height - rs };
    const r = { left: r0S.left, top: r0S.top, right: c.mode === 'left' ? Math.max(r0S.right, vR.left) : r0S.right, bottom: c.mode === 'top' ? Math.max(r0S.bottom, vR.top) : r0S.bottom };
    el.className = 'pane float peek p' + c.mode + (DEF[id].temp ? ' temp' : '') + (swap ? ' pswitched' : ''); document.body.append(el); el.hidden = false;
    const M = 12, G = 8;   // a gap above and below, and a little space from the tab rail: it reads as a card you can pick up
    el.style.cssText = horiz ? 'top:' + (vR.top + M) + 'px;height:' + Math.max(160, vR.height - 2 * M) + 'px;width:' + w + 'px;' + (c.mode === 'left' ? 'left:' + (r.right + G) : 'left:' + (r.left - w - G)) + 'px'
      : 'left:' + (vR.left + M) + 'px;width:' + Math.max(200, vR.width - 2 * M) + 'px;height:' + h + 'px;top:' + (c.mode === 'top' ? r.bottom + G : r.top - h - G) + 'px';
    for (const f of A.paneHooks) f();   // panes fill themselves in before anything moves
    if (horiz) {   // like a taskbar preview: as tall as what it holds, and lined up with the tab it came from
      const maxH = Math.max(160, vR.height - 2 * M); el.style.height = 'auto'; el.style.maxHeight = maxH + 'px';
      const hh = Math.min(maxH, Math.max(220, el.offsetHeight)), tb = document.querySelector('.ptab[data-id="' + id + '"]'), tr = tb && tb.getBoundingClientRect();
      const top = Math.max(vR.top + M, Math.min(vR.top + M + maxH - hh, tr ? tr.top - 28 : vR.top + M));
      el.style.maxHeight = ''; el.style.height = hh + 'px'; el.style.top = top + 'px';
    }
    const r1 = rectOf(el);
    shell.classList.toggle('temp', !!DEF[id].temp); shell.dataset.side = c.mode; delete shell.dataset.leaving; shell.hidden = false;
    shell.getAnimations().forEach(a => a.cancel());
    if (swap) {
      // 1. the card glides and resizes from where it is to the new pane
      // (each starts from where things are now, also for the very first frame, before the animation has begun to run)
      const tok = ++morphTok; morphing = true; put(r0);
      const sa = shell.animate([geo(r0), geo(r1)], { duration: DUR, easing: EASE, fill: 'forwards' });
      const done = () => { if (tok !== morphTok) return; morphing = false; put(r1); sa.cancel(); };
      sa.onfinish = done; setTimeout(done, DUR + 80);
      // 2. the new pane is shown only inside the moving card
      el.style.clipPath = clipTo(r1, r0);
      const ca = el.animate([{ clipPath: clipTo(r1, r0) }, { clipPath: CLIP0 }], { duration: DUR, easing: EASE, fill: 'forwards' });
      const unclip = () => { el.style.clipPath = ''; ca.cancel(); }; ca.onfinish = unclip; ca.oncancel = () => { el.style.clipPath = ''; };
      // 3. contents cross-fade, nudged the way the pointer went
      const ta = document.querySelector('.ptab[data-id="' + pvId + '"]'), tb = document.querySelector('.ptab[data-id="' + id + '"]');
      const dir = ta && tb ? Math.sign(horiz ? tb.getBoundingClientRect().top - ta.getBoundingClientRect().top : tb.getBoundingClientRect().left - ta.getBoundingClientRect().left) || 1 : 1;
      const ax = horiz ? 'translateY' : 'translateX', D = 14;
      // the old contents are gone almost at once and the new ones arrive just after, so the two never pile up on each other
      for (const k of el.children) k.animate([{ opacity: 0, transform: ax + '(' + dir * D + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 200, delay: 70, easing: EASE, fill: 'backwards' });
      for (const k of ghost.children) k.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: ax + '(' + -dir * D + 'px)' }], { duration: 90, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' });
      ghost.animate([{ clipPath: clipTo(rp, r0) }, { clipPath: clipTo(rp, r1) }], { duration: DUR, easing: EASE, fill: 'forwards' });
      setTimeout(() => ghost.remove(), 180);
    } else {
      // first one out: card and contents slide in together, as one piece
      morphing = false; put(r1);
      if (!calmNow() && el.animate) {
        const kf = [{ opacity: 0, transform: moveFor(c.mode, 14) }, { opacity: 1, transform: 'none' }], T = { duration: 240, easing: EASE, fill: 'backwards' };
        shell.animate(kf, T); el.animate(kf, T);
      }
    }
    follow();
  }
  function peekOff(now, keepCard) {
    if (!peekId) return; const el = P[peekId].el, id = peekId; peekId = null; document.querySelectorAll('.ptab.on').forEach(t => t.classList.remove('on'));
    if (now) { stopAll(el); el.style.clipPath = ''; el.classList.remove('pswitched'); el.hidden = true; hold(el); if (!keepCard) { shell.getAnimations().forEach(a => a.cancel()); shell.hidden = true; } return; }
    document.querySelectorAll('.pmorph').forEach(g => g.remove());
    if (!calmNow() && shell.animate && !shell.hidden) {   // the card leaves together with the pane
      morphTok++; morphing = false; shell.getAnimations().forEach(a => a.cancel()); put(rectOf(el)); shell.dataset.leaving = '1';
      shell.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: moveFor(cfg(id).mode, 30) }], { duration: 180, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }).onfinish = () => {
        if (shell.dataset.leaving) { delete shell.dataset.leaving; shell.hidden = true; } shell.getAnimations().forEach(a => a.cancel()); };
    } else shell.hidden = true;
    leave(el, 'out-peek-' + (cfg(id).mode || 'left'), () => { if (peekId !== id && el.classList.contains('peek')) { stopAll(el); el.classList.remove('pswitched'); el.hidden = true; hold(el); } });
  }
  addEventListener('pointerdown', e => { if (peekId && !P[peekId].el.contains(e.target) && !e.target.closest('.ptab,.menu,.dlg,.selpop')) peekOff(); }, true);
  document.addEventListener('pointermove', e => {   // a slid-out pane tucks itself away again when the pointer leaves it for a moment
    if (!peekId) return; const el = P[peekId].el, r = el.getBoundingClientRect(), near = e.clientX > r.left - 30 && e.clientX < r.right + 30 && e.clientY > r.top - 30 && e.clientY < r.bottom + 30;
    if (peekBy === 'click') return;   // opened with a click: it stays until clicked away
    if (near || e.target.closest('.ptab,.menu,.selpop') || document.querySelector('.selpop')) { if (!e.target.closest('.ptab')) { clearTimeout(peekT); peekT = 0; } } else if (!peekT && !el.contains(document.activeElement)) peekT = setTimeout(() => { peekT = 0; peekOff(); }, A.tree && A.tree.settings.peekDelay != null ? +A.tree.settings.peekDelay : 350);
  }, true);

  // ---------- drag a pane by its title ----------
  // Drop it on the outer edge of the window to dock it there, on another docked pane to share its place (the middle of
  // that pane: above or below it; its sides: in a new lane beside it), on the dotted areas just inside the page to float
  // beside that edge, or anywhere else to float freely.
  function drag(e, id) {
    e.preventDefault(); const el = P[id].el, c = cfg(id), r0 = el.getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
    let on = false, hit = null, zones = [], ox = 0, oy = 0, targets = [], drop = null, snap = null, planKey = null, pvT = 0, last = null;
    const clone = o => JSON.parse(JSON.stringify(o));
    const restore = () => { for (const k in snap) { const o = cfg(k); for (const f in o) delete o[f]; Object.assign(o, clone(snap[k])); } };
    const others = side => Object.keys(P).filter(o => o !== id && cfg(o).mode === side && cfg(o).pin && cfg(o).shown);
    // what dropping here means, as a change to the settings
    const plan = () => drop ? { t: 'drop', ...drop } : hit ? { t: hit.dataset.k } : { t: 'free' };
    function applyPlan(p, ev) {
      if (p.t === 'stay') return;
      if (p.t === 'drop') {
        if (p.newLane) for (const o of others(p.side)) if ((cfg(o).lane || 0) >= p.lane) cfg(o).lane = (cfg(o).lane || 0) + 1;
        Object.assign(c, { mode: p.side, lastSide: p.side, pin: true, lane: p.lane, ord: p.newLane ? 0 : p.ord });
      } else if (p.t === 'fl' || p.t === 'fr') { c.mode = 'float'; c.anchor = p.t[1]; if (ev) c.y = ev.clientY - oy; }
      else if (p.t !== 'free') { for (const o of others(p.t)) cfg(o).lane = (cfg(o).lane || 0) + 1; Object.assign(c, { mode: p.t, lastSide: p.t, pin: true, lane: 0, ord: 0 }); }   // a new lane at the window's edge
      else { c.mode = 'float'; c.anchor = ''; if (ev) { c.x = ev.clientX - ox; c.y = ev.clientY - oy; } }
      c.shown = true;
    }
    const measure = () => { targets = [...document.querySelectorAll('.pane.docked,.pghost')].filter(p => p !== el).map(p => ({ id: p.dataset.id || null, ghost: !!p.dataset.ghost, r: p.getBoundingClientRect() })); };
    // show the window as it would look: the other panes make room and a marked space shows where this one goes
    const preview = p => { restore(); applyPlan(p); layout(); measure(); };
    const mv = ev => {
      if (!on) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return; on = true; peekOff(true); snap = clone(st().panes);
        const w = Math.max(180, Math.min(r0.width, innerWidth - 40)), h = Math.max(120, Math.min(r0.height, innerHeight - 40)); ox = Math.min(sx - r0.left, w - 40); oy = sy - r0.top;   // picked up as it is: same size while it moves
        if (el.parentNode !== document.body) document.body.append(el); el.hidden = false; el.className = 'pane float drag'; el.style.cssText = 'width:' + w + 'px;height:' + h + 'px;left:' + r0.left + 'px;top:' + r0.top + 'px';   // not moved in the page when it is already floating: that would redraw it
        document.body.classList.add('pdrag'); prevId = id; layout(); measure();
        const M = main.getBoundingClientRect(), V = vp.getBoundingClientRect();
        const z = (k, x, y, w, h, label) => { const d = document.createElement('div'); d.className = 'pzone' + (k.length > 1 ? ' beside' : ''); d.dataset.k = k; d.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + h + 'px'; d.textContent = label; document.body.append(d); zones.push(d); };
        z('left', M.left + 6, M.top + 6, 36, M.height - 12, 'Dock'); z('right', M.right - 42, M.top + 6, 36, M.height - 12, 'Dock');
        z('top', V.left + 60, V.top + 6, V.width - 120, 36, 'Dock'); z('bottom', V.left + 60, V.bottom - 42, V.width - 120, 36, 'Dock');
        z('fl', V.left + 60, V.top + 60, 46, V.height - 120, 'Float'); z('fr', V.right - 106, V.top + 60, 46, V.height - 120, 'Float');
        planKey = '{"t":"stay"}';
      }
      last = ev; el.style.transform = 'translate3d(' + (ev.clientX - ox - r0.left) + 'px,' + (ev.clientY - oy - r0.top) + 'px,0)';   // moved on the graphics card: no repainting, so no flicker
      const x = ev.clientX, y = ev.clientY, inR = r => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
      hit = zones.find(z => inR(z.getBoundingClientRect())) || null;
      zones.forEach(z => z.classList.toggle('hot', z === hit));
      const t = !hit && targets.find(t => inR(t.r));
      if (t && t.ghost) return;   // over the marked space: keep that choice
      drop = null;
      if (t) {   // where on the other pane: its ends share its lane, its sides open a new lane beside it
        const tc = cfg(t.id), side = tc.mode, horiz = side === 'left' || side === 'right', r = t.r, fx = (x - r.left) / r.width, fy = (y - r.top) / r.height;
        const across = horiz ? fx : fy, along = horiz ? fy : fx, outer = side === 'left' || side === 'top' ? across < .25 : across > .75, inner = side === 'left' || side === 'top' ? across > .75 : across < .25;
        drop = outer || inner ? { side, lane: tc.lane + (inner ? 1 : 0), newLane: true } : { side, lane: tc.lane, ord: tc.ord + (along < .5 ? -.5 : .5) };
      }
      const k = JSON.stringify(plan()); if (k !== planKey) { planKey = k; clearTimeout(pvT); const p = plan(); pvT = setTimeout(() => preview(p), 110); }
    };
    const up = ev => {
      removeEventListener('pointermove', mv, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); removeEventListener('keydown', esc, true); if (!on) return;
      clearTimeout(pvT); zones.forEach(z => z.remove()); document.body.classList.remove('pdrag'); prevId = null;
      restore(); if (ev) applyPlan(JSON.parse(planKey), ev); A.dirty(); layout();   // no opening animation: it is already on screen, it just settles where it was dropped
    };
    const esc = ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); planKey = null; up(null); } };   // Esc puts it back
    addEventListener('pointermove', mv, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true); addEventListener('keydown', esc, true);
  }

  // ---------- public ----------
  A.Panes = {
    toggle, shown, layout, place, peek, cfg, DEF,
    add(id, def, body) { DEF[id] = def; if (!P[id]) make(id, body); },   // a pane made by another part of the app (the toolbar's panes)
    set(id, props) { Object.assign(cfg(id), props); A.dirty(); layout(true, id); },
    avail(id, ok) {   // going away waits a moment: a click often deselects and reselects at once, and the tab should not blink out and back
      clearTimeout(availT[id]); if (avail[id] === ok) return;
      if (ok === false && avail[id] !== undefined && P[id] && !DEF[id].noDelay) { availT[id] = setTimeout(() => { avail[id] = false; layout(); }, 220); return; }
      avail[id] = ok; layout();
    },
    body: id => P[id] && P[id].body,
    extra: (id, el) => P[id] && P[id].el.querySelector('.pextra').append(el),
    visible: id => !!(P[id] && !P[id].el.hidden && P[id].el.isConnected && P[id].el.parentNode !== holder)
  };
  addEventListener('resize', () => layout());
  function init() {
    const s = st();
    if (!s.panes) {   // bring over where things were in earlier versions
      s.panes = {};
      s.panes.nav = { shown: !s.navHide, mode: s.navSide === 'right' ? 'right' : 'left', w: s.navW || 260, pin: true };
      s.panes.thumbs = { shown: !!s.docOpen, mode: s.docSide === 'left' ? 'left' : 'right', w: s.docW || 230, pin: true };
      s.panes.marks = { shown: false, mode: s.docSide === 'left' ? 'left' : 'right', w: s.docW || 260, pin: true };
      s.panes.layers = { shown: !!s.lyOpen, mode: 'float', anchor: s.lyPos ? '' : 'r', x: s.lyPos && s.lyPos.x, y: s.lyPos ? s.lyPos.y : 60, w: 250, h: 320, pin: true };
      s.sideSize = { left: s.navW || 260 };
    }
    make('nav', $('#nav')); make('layers', A.layersEl); make('thumbs', A.thumbsEl); make('marks', A.marksEl); make('review', A.reviewEl); make('claude', A.claudeEl); if (A.refsEl) make('refs', A.refsEl); if (A.outlineEl) make('outline', A.outlineEl);
    const add = document.createElement('button'); add.className = 'pbtn'; add.textContent = '+'; add.title = 'New page'; const ar = $('#addRoot'); add.onclick = () => ar.click(); A.Panes.extra('nav', add);
    layout();
  }
  const ready = A.onReady; A.onReady = () => { ready && ready(); init(); A.rebuildDock && A.rebuildDock(); };
})();
