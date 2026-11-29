// Properties pane, laid out like Figma's right-hand panel: Position, Layout, Appearance, Typography, Fill, Stroke, Effects.
// It appears while a text box, picture, code box, table, shape, line or a mixed selection is chosen. Every number is a field
// you can type into (sums like 120+40 work) or change by dragging its icon or letter left and right; the page follows live,
// and each change is one step for Undo. Shift while dragging or pressing the arrow keys moves in steps of 10, Alt in 0.1.
(() => {
  const A = App, $ = s => document.querySelector(s);
  const el = A.ctxEl = document.createElement('div'); el.id = 'ctxPane'; el.className = 'fg';
  let key = '', made = false, binds = [];

  // ---------- icons (20 × 20, Figma's standard symbols) ----------
  const r = (x, y, w, hh) => `<rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="1" class="f"/>`;
  const IC = {
    alL: '<path d="M3.5 3v14"/>' + r(6, 5.5, 10, 3) + r(6, 11.5, 6, 3),
    alC: '<path d="M10 3v14"/>' + r(4.5, 5.5, 11, 3) + r(6.5, 11.5, 7, 3),
    alR: '<path d="M16.5 3v14"/>' + r(4, 5.5, 10, 3) + r(8, 11.5, 6, 3),
    alT: '<path d="M3 3.5h14"/>' + r(5.5, 6, 3, 10) + r(11.5, 6, 3, 6),
    alM: '<path d="M3 10h14"/>' + r(5.5, 4.5, 3, 11) + r(11.5, 6.5, 3, 7),
    alB: '<path d="M3 16.5h14"/>' + r(5.5, 4, 3, 10) + r(11.5, 8, 3, 6),
    diH: '<path d="M3.5 3v14M16.5 3v14"/>' + r(8.5, 6, 3, 8),
    diV: '<path d="M3 3.5h14M3 16.5h14"/>' + r(6, 8.5, 8, 3),
    rot: '<path d="M5 4v11.5h11.5"/><path d="M5 9.5a6 6 0 0 1 6 6"/>',
    r90: '<path d="M10 3.5l4 4-4 4-4-4z"/><path d="M4.5 12.5a6 6 0 0 0 9 3.5M14.5 14v2.5H12"/>',
    flH: '<path d="M10 2.5v15" stroke-dasharray="1.6 1.8"/><path d="M7.5 5.5L3 14.5h4.5zM12.5 5.5l4.5 9h-4.5z"/>',
    flV: '<path d="M2.5 10h15" stroke-dasharray="1.6 1.8"/><path d="M5.5 7.5L14.5 3v4.5zM5.5 12.5l9 4.5v-4.5z"/>',
    aw: '<path d="M3.5 5v10M7 10h9.5M13.5 7l3 3-3 3"/>',
    ah: '<path d="M3.5 4v12M16.5 4v12M7 7h6M7 10h6M7 13h3.5"/>',
    fix: '<rect x="4" y="3.5" width="12" height="13" rx="2.5"/><path d="M7 7.5h6M7 10h6M7 12.5h3.5"/>',
    ratio: '<rect x="3.5" y="3.5" width="13" height="13" rx="2.5"/><path d="M8 12.5V8h4.5"/>',
    ratioOn: '<rect x="3.5" y="3.5" width="13" height="13" rx="2.5"/><path d="M7.5 12.5l5-5M9 7.5h3.5V11"/>',
    op: '<rect x="3.5" y="3.5" width="13" height="13" rx="2.5"/><path class="f" d="M7 7h2v2H7zM11 7h2v2h-2zM9 9h2v2H9zM7 11h2v2H7zM11 11h2v2h-2z" stroke="none"/>',
    rad: '<path d="M4 8V6.5A2.5 2.5 0 0 1 6.5 4H8M12 4h1.5A2.5 2.5 0 0 1 16 6.5V8M16 12v1.5a2.5 2.5 0 0 1-2.5 2.5H12M8 16H6.5A2.5 2.5 0 0 1 4 13.5V12" stroke-dasharray="2 0"/>',
    radI: '<path d="M3.5 7.5v-2a2 2 0 0 1 2-2h2M12.5 3.5h2a2 2 0 0 1 2 2v2M16.5 12.5v2a2 2 0 0 1-2 2h-2M7.5 16.5h-2a2 2 0 0 1-2-2v-2"/>',
    cTL: '<path d="M5 16V9a4 4 0 0 1 4-4h7"/>', cTR: '<path d="M4 5h7a4 4 0 0 1 4 4v7"/>', cBR: '<path d="M15 4v7a4 4 0 0 1-4 4H4"/>', cBL: '<path d="M16 15H9a4 4 0 0 1-4-4V4"/>',
    eye: '<path d="M2.5 10s2.8-5 7.5-5 7.5 5 7.5 5-2.8 5-7.5 5-7.5-5-7.5-5z"/><circle cx="10" cy="10" r="2.2"/>',
    eyeOff: '<path d="M2.5 10s2.8-5 7.5-5 7.5 5 7.5 5-2.8 5-7.5 5-7.5-5-7.5-5z"/><circle cx="10" cy="10" r="2.2"/><path d="M4 16L16 4"/>',
    drop: '<path d="M10 3.5s5 5.2 5 8.6a5 5 0 0 1-10 0c0-3.4 5-8.6 5-8.6z"/>',
    plus: '<path d="M10 4.5v11M4.5 10h11"/>', minus: '<path d="M4.5 10h11"/>',
    more: '<circle cx="4.5" cy="10" r="1.3" class="f"/><circle cx="10" cy="10" r="1.3" class="f"/><circle cx="15.5" cy="10" r="1.3" class="f"/>',
    link: '<path d="M8.5 11.5l3-3M7.2 9.3l-1.8 1.8a2.8 2.8 0 0 0 4 4l1.8-1.8M12.8 10.7l1.8-1.8a2.8 2.8 0 0 0-4-4L8.8 6.7"/>',
    lh: '<path d="M5 16.5h10"/><path d="M6.5 13.5l3.5-9 3.5 9M7.8 10.5h4.4"/>',
    ls: '<path d="M3.5 4v12M16.5 4v12M7 14l3-8 3 8M8.1 11.2h3.8"/>',
    ps: '<path d="M4 3.5h12M4 16.5h12M10 7v6M8 8.8l2-2 2 2M8 11.2l2 2 2-2"/>',
    pi: '<path d="M4 4.5h12M8 8.5h8M8 12.5h8M4 16.5h12M4 8.5l2 2-2 2"/>',
    pil: '<path d="M10.5 4v12M14 4v12M15.5 4H8.5a3 3 0 0 0 0 6h2"/>',
    tune: '<path d="M6 3v14M14 3v14"/><circle cx="6" cy="8" r="2" class="bg"/><circle cx="14" cy="12.5" r="2" class="bg"/>',
    taL: '<path d="M3.5 5h13M3.5 8.5h8M3.5 12h13M3.5 15.5h8"/>', taC: '<path d="M3.5 5h13M6 8.5h8M3.5 12h13M6 15.5h8"/>',
    taR: '<path d="M3.5 5h13M8.5 8.5h8M3.5 12h13M8.5 15.5h8"/>', taJ: '<path d="M3.5 5h13M3.5 8.5h13M3.5 12h13M3.5 15.5h8"/>',
    vaT: '<path d="M4 3.5h12M10 16.5V7M6.8 10.2L10 7l3.2 3.2"/>', vaM: '<path d="M4 10h12M10 3v4M8 5.2l2 2 2-2M10 17v-4M8 14.8l2-2 2 2"/>', vaB: '<path d="M4 16.5h12M10 3.5V13M6.8 9.8L10 13l3.2-3.2"/>',
    sw: '<path d="M4 5h12" stroke-width="1"/><path d="M4 9.5h12" stroke-width="2"/><path d="M4 14.5h12" stroke-width="3"/>',
    solid: '<path d="M3 10h14"/>', dash: '<path d="M3 10h14" stroke-dasharray="4 2.5"/>', dot: '<path d="M3 10h14" stroke-dasharray="0.1 3" stroke-linecap="round" stroke-width="2"/>',
    elbow: '<path d="M4 15.5h6v-11h6"/>', straight: '<path d="M4 16L16 4"/>', curve: '<path d="M4 16C4 8 16 12 16 4"/>',
    ex: '<circle cx="10" cy="10" r="3.2"/><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4"/>',
    co: '<circle cx="10" cy="10" r="6.5"/><path class="f" d="M10 3.5a6.5 6.5 0 0 1 0 13z"/>',
    sa: '<path d="M10 3.5s5 5.2 5 8.6a5 5 0 0 1-10 0c0-3.4 5-8.6 5-8.6z"/><path class="f" d="M5.2 13a5 5 0 0 0 9.6 0z" stroke="none"/>',
    te: '<path d="M8.5 4.5a1.5 1.5 0 0 1 3 0v6.6a3.2 3.2 0 1 1-3 0z"/><path d="M10 9v4.5"/>',
    ti: '<circle cx="7.5" cy="10" r="4.5"/><circle cx="12.5" cy="10" r="4.5"/>',
    crop: '<path d="M6 2.5V14h11.5M2.5 6H14v11.5"/>', reset: '<path d="M4.5 9.5a5.5 5.5 0 1 1 1.6 4.4M4.5 14V9.5H9"/>',
    edit: '<path d="M4 16h3l8.5-8.5-3-3L4 13z"/>', chev: '<path d="M6.5 8.5L10 12l3.5-3.5"/>', check: '<path d="M4.5 10.5l3.5 3.5 7.5-8"/>',
    shadow: '<rect x="3.5" y="3.5" width="10" height="10" rx="2"/><path d="M16.5 7.5v7a2 2 0 0 1-2 2h-7" />',
    inner: '<rect x="3.5" y="3.5" width="13" height="13" rx="2.5"/><path d="M6.5 13.5v-7h7"/>',
    blur: '<circle cx="10" cy="10" r="6.5" stroke-dasharray="2 2"/><circle cx="10" cy="10" r="3"/>',
    bgblur: '<rect x="3.5" y="3.5" width="13" height="13" rx="2.5" stroke-dasharray="2 2"/><circle cx="10" cy="10" r="3"/>',
    front: '<rect x="7" y="7" width="9.5" height="9.5" rx="2" class="f"/><path d="M3.5 12.5v-7a2 2 0 0 1 2-2h7"/>',
    back: '<rect x="7" y="7" width="9.5" height="9.5" rx="2"/><path class="f" d="M5.5 3.5h7a2 2 0 0 1 2 2V7H9a2 2 0 0 0-2 2v5.5H5.5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z"/>',
    dup: '<rect x="6.5" y="6.5" width="10" height="10" rx="2"/><path d="M3.5 12.5v-7a2 2 0 0 1 2-2h7"/>',
    del: '<path d="M4 6h12M8 6V4h4v2M5.5 6l1 10.5h7l1-10.5"/>',
    under: '<path d="M6 3.5V9a4 4 0 0 0 8 0V3.5M5 16.5h10"/>', strike: '<path d="M4 10h12M13.5 5.5C13 4.3 11.7 3.5 10 3.5c-2 0-3.5 1.1-3.5 2.7 0 3.5 7.5 2.2 7.5 6 0 1.7-1.6 2.8-3.8 2.8-1.9 0-3.3-.8-3.8-2.2"/>',
    none: '<path d="M4.5 15.5l11-11"/><circle cx="10" cy="10" r="6.5"/>',
  };
  const svg = n => '<svg viewBox="0 0 20 20" class="fgsvg">' + (IC[n] || '') + '</svg>';

  // ---------- small helpers ----------
  const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const fmt = (v, d = 2) => String(+(+v).toFixed(d));
  const same = (list, f) => { const a = list.map(f); return a.every(x => x === a[0] || (typeof x === 'number' && typeof a[0] === 'number' && Math.abs(x - a[0]) < 1e-6)) ? a[0] : null; };   // null shows "Mixed"
  const calc = t => { t = String(t).replace(/,/g, '.').replace(/[%°a-z\s]/gi, ''); if (!t || !/^[\d+\-*/().]+$/.test(t)) return null; try { const v = Function('return (' + t + ')')(); return isFinite(v) ? v : null; } catch (e) { return null; } };
  const hex6 = c => { if (!c) return null; c = String(c).trim(); if (/^#?[0-9a-f]{3}$/i.test(c)) c = c.replace('#', '').replace(/./g, x => x + x); else if (/^#?[0-9a-f]{6}$/i.test(c)) c = c.replace('#', ''); else { const t = document.createElement('i'); t.style.color = c; if (!t.style.color) return null; document.body.append(t); const m = getComputedStyle(t).color.match(/\d+/g); t.remove(); if (!m) return null; return '#' + m.slice(0, 3).map(x => (+x).toString(16).padStart(2, '0')).join(''); } return '#' + c.toLowerCase(); };
  const rgba = (c, a) => { const x = hex6(c) || '#000000'; if (a == null || a >= 1) return x; return 'rgba(' + parseInt(x.slice(1, 3), 16) + ',' + parseInt(x.slice(3, 5), 16) + ',' + parseInt(x.slice(5, 7), 16) + ',' + (+a).toFixed(3) + ')'; };
  const cssHex = s => { const m = String(s).match(/[\d.]+/g); if (!m) return { c: '#000000', a: 1 }; return { c: '#' + m.slice(0, 3).map(x => Math.round(+x).toString(16).padStart(2, '0')).join(''), a: m[3] != null ? +m[3] : 1 }; };
  // one change = one Undo step: live() while a value moves, done() when it is let go
  const mkTx = (begin, end, after) => { let on = false; return { live(fn) { if (!on) { begin(); on = true; } fn(); after(); A.dirty(); }, done() { if (on) { on = false; end(); } }, set(fn) { this.live(fn); this.done(); } }; };
  el.addEventListener('mousedown', e => { if (!e.target.closest('input')) e.preventDefault(); });   // buttons keep the text you are editing selected
  el.addEventListener('keydown', e => e.stopPropagation());

  // ---------- controls ----------
  // A number field: type a value or a sum; drag the icon or letter left/right to scrub with live preview.
  function nf(o) {
    const f = h('div', 'fgf' + (o.cls ? ' ' + o.cls : '')); if (o.title) f.title = o.title;
    const ic = h('span', 'fgi' + (o.icon || o.label ? '' : ' none'), o.icon ? svg(o.icon) : o.label ? '<b>' + o.label + '</b>' : '');
    const inp = h('input'); inp.type = 'text'; inp.spellcheck = false; f.append(ic, inp);
    if (o.suffix) f.append(h('span', 'fgu', o.suffix));
    const dec = o.dec != null ? o.dec : 2, step = o.step || 1; let shown = '';
    const txt = v => v == null ? (o.empty || 'Mixed') : o.show ? o.show(v) : fmt(v, dec);
    const show = () => { if (document.activeElement === inp) return; const v = o.get(); shown = inp.value = txt(v); f.classList.toggle('mixed', v == null); };
    const clamp = v => Math.min(o.max != null ? o.max : Infinity, Math.max(o.min != null ? o.min : -Infinity, v));
    const put = (v, live) => { v = clamp(v); o.set(v, live); if (live) inp.value = txt(v); else { const g = o.get(); shown = inp.value = txt(g); f.classList.toggle('mixed', g == null); } };
    if (o.disabled) { f.classList.add('off'); inp.disabled = true; binds.push(show); show(); return f; }
    ic.addEventListener('pointerdown', e => {
      if (e.button || (!o.icon && !o.label)) return; e.preventDefault(); e.stopPropagation();
      let v0 = o.get(); if (typeof v0 !== 'number') v0 = typeof o.base === 'function' ? o.base() : o.base != null ? o.base : 0; let acc = 0, lx = e.clientX, moved = false, last = v0;
      try { if (e.pointerType === 'mouse' && ic.requestPointerLock) ic.requestPointerLock(); } catch (x) { }
      try { ic.setPointerCapture(e.pointerId); } catch (x) { } document.body.classList.add('fgscrub'); f.classList.add('scrub');
      const mv = ev => {
        const dx = document.pointerLockElement === ic ? ev.movementX : ev.clientX - lx; lx = ev.clientX; if (!dx) return; moved = true;
        const q = step * (ev.shiftKey ? 10 : ev.altKey ? .1 : 1); acc += dx * q * (o.speed || 1); last = clamp(Math.round((v0 + acc) / q) * q); put(+last.toFixed(6), true);
      };
      const up = () => { ic.removeEventListener('pointermove', mv); ic.removeEventListener('pointerup', up); ic.removeEventListener('pointercancel', up); if (document.pointerLockElement) document.exitPointerLock(); document.body.classList.remove('fgscrub'); f.classList.remove('scrub'); if (moved) put(last, false); };
      ic.addEventListener('pointermove', mv); ic.addEventListener('pointerup', up); ic.addEventListener('pointercancel', up);
    });
    const commit = () => { const t = inp.value.trim(); if (t === shown) return show(); if (o.parse) { const r2 = o.parse(t); if (r2 !== undefined) o.set(r2, false); return show(); } const v = calc(t); if (v == null) return show(); put(v, false); };
    inp.onfocus = () => setTimeout(() => inp.select(), 0);
    inp.onkeydown = e => {
      e.stopPropagation();
      if (e.key === 'Enter') { commit(); inp.blur(); }
      else if (e.key === 'Escape') { inp.value = shown; inp.blur(); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); let v = o.get(); if (typeof v !== 'number') v = typeof o.base === 'function' ? o.base() : o.base || 0; put(+(v + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : e.altKey ? .1 : 1)).toFixed(6), false); inp.select(); shown = inp.value; }
    };
    inp.onblur = commit;
    binds.push(show); show(); return f;
  }
  // a row of icon buttons that share one rounded box
  function ig(items) {
    const g = h('div', 'fgg');
    for (const it of items) { const b = h('button', '', svg(it.ic)); b.title = it.title; b.onclick = () => { it.fn(); upd(); }; if (it.off) b.disabled = true; g.append(b); it.b = b; }
    const upd = () => items.forEach(it => it.b.classList.toggle('on', !!(it.on && it.on())));
    binds.push(upd); upd(); return g;
  }
  const ib = (ic, title, fn, on) => { const b = h('button', 'fgib', svg(typeof ic === 'function' ? ic() : ic)); b.title = title; b.onclick = e => { fn(e, b); upd(); }; const upd = () => { if (typeof ic === 'function') b.innerHTML = svg(ic()); if (on) b.classList.toggle('on', !!on()); }; binds.push(upd); upd(); return b; };
  // menus (a list under a button)
  const keepFocus = m => { m.addEventListener('mousedown', e => { if (!e.target.closest('input')) e.preventDefault(); }); m.addEventListener('keydown', e => e.stopPropagation()); };
  let menu = null;
  const closeMenu = () => { if (menu) { menu.close && menu.close(); menu.el.remove(); menu = null; } };
  addEventListener('pointerdown', e => { if (menu && !menu.el.contains(e.target) && !(menu.anchor && menu.anchor.contains(e.target))) closeMenu(); }, true);
  addEventListener('keydown', e => { if (menu && e.key === 'Escape') { e.stopPropagation(); closeMenu(); } }, true);
  function openMenu(anchor, items, opt = {}) {   // items: [{t, v, on, ic, fn, hover, sep, font}]
    closeMenu(); const m = h('div', 'selpop fgmenu'); keepFocus(m); if (opt.cls) m.classList.add(opt.cls);
    if (opt.search) { const s = h('input', 'fgms'); s.placeholder = opt.search; s.oninput = () => { const q = s.value.toLowerCase(); m.querySelectorAll('.selopt').forEach(b => b.hidden = !b.dataset.t.includes(q)); }; s.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { const b = [...m.querySelectorAll('.selopt')].find(x => !x.hidden); b && b.click(); } }; m.append(s); setTimeout(() => s.focus(), 0); }
    for (const it of items) {
      if (it.sep) { m.append(h('div', 'fgmsep', it.t ? '<span>' + it.t + '</span>' : '')); continue; }
      const b = h('button', 'selopt' + (it.on ? ' on' : ''), (it.ic ? svg(it.ic) : '<i class="fgck">' + (it.on ? svg('check') : '') + '</i>') + '<span></span>'); b.lastChild.textContent = it.t; b.dataset.t = String(it.t).toLowerCase();
      if (it.font) b.lastChild.style.fontFamily = "'" + it.font + "'";
      b.onclick = () => { if (menu) menu.picked = true; closeMenu(); it.fn && it.fn(); };
      if (it.hover) b.onpointerenter = () => it.hover();
      m.append(b);
    }
    document.body.append(m); const rr = anchor.getBoundingClientRect(); m.style.minWidth = Math.max(rr.width, 150) + 'px';
    const left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, rr.left)), below = innerHeight - rr.bottom - 12;
    m.style.left = left + 'px'; if (below < 200 && rr.top > below) { m.style.maxHeight = Math.min(420, rr.top - 16) + 'px'; m.style.top = Math.max(8, rr.top - 4 - Math.min(m.offsetHeight, rr.top - 16)) + 'px'; } else { m.style.maxHeight = Math.min(420, below) + 'px'; m.style.top = rr.bottom + 4 + 'px'; }
    menu = { el: m, anchor, close: opt.onClose ? () => { if (!menu.picked) opt.onClose(); } : null };
    const on = m.querySelector('.selopt.on'); if (on) on.scrollIntoView({ block: 'center' });
    return m;
  }
  // a drop-down field
  function dd(opts, get, set, o = {}) {
    const b = h('button', 'fgdd' + (o.cls ? ' ' + o.cls : ''), '<span></span>' + svg('chev')); if (o.title) b.title = o.title;
    const label = v => { if (v == null) return 'Mixed'; const x = (typeof opts === 'function' ? opts() : opts).find(q => String(q[0]) === String(v)); return x ? x[1] : String(v); };
    const upd = () => { const v = get(); b.firstChild.textContent = label(v); if (o.font) b.firstChild.style.fontFamily = v ? "'" + v + "'" : ''; };
    b.onclick = () => {
      if (menu && menu.anchor === b) return closeMenu();
      const cur = get(), list = typeof opts === 'function' ? opts() : opts;
      openMenu(b, list.map(([v, t]) => v === '-' ? { sep: true, t } : { t, on: String(v) === String(cur), font: o.font ? v : null, fn: () => { set(v, false); upd(); }, hover: o.preview ? () => set(v, true) : null }), { search: o.search, cls: o.menuCls, onClose: o.preview ? () => { set(cur, false); upd(); } : null });
    };
    binds.push(upd); upd(); return b;
  }

  // ---------- colour picker (square, hue, opacity, hex, recent colours) ----------
  const hsv2rgb = (hh, s, v) => { const f = n => { const k = (n + hh / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1)].map(x => Math.round(x * 255)); };
  const rgb2hsv = (R, G, B) => { R /= 255; G /= 255; B /= 255; const mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn; let hh = 0; if (d) hh = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4; return [(hh * 60 + 360) % 360, mx ? d / mx : 0, mx]; };
  const toHex = a => '#' + a.map(x => x.toString(16).padStart(2, '0')).join('');
  const PAL = ['#000000', '#3b3b3b', '#757575', '#b3b3b3', '#ffffff', '#e04848', '#e8912d', '#d4b106', '#3aa655', '#20a39e', '#2f8fe0', '#5b5fd9', '#a66be0', '#d6519d', '#8b5a2b'];
  function picker(anchor, c0, a0, cb) {
    closeMenu(); const m = h('div', 'selpop fgpick'); keepFocus(m);
    m.innerHTML = '<div class="fgsv"><i></i></div><div class="fgbar fghue"><i></i></div><div class="fgbar fgal"><b></b><i></i></div><div class="fgpr"><span class="fgsw2"></span><input class="fghx" spellcheck="false"><input class="fgpa" spellcheck="false"><span>%</span></div><div class="fgpl"></div><div class="fgpl2"></div>';
    let [hh, s, v] = rgb2hsv(...(hex6(c0) || '#000000').slice(1).match(/../g).map(x => parseInt(x, 16))), a = a0 == null ? 1 : a0;
    const sv = m.querySelector('.fgsv'), hue = m.querySelector('.fghue'), al = m.querySelector('.fgal'), hx = m.querySelector('.fghx'), pa = m.querySelector('.fgpa'), sw2 = m.querySelector('.fgsw2');
    const cur = () => toHex(hsv2rgb(hh, s, v));
    const paint = () => { sv.style.background = 'linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,hsl(' + hh + ',100%,50%))'; sv.firstChild.style.left = s * 100 + '%'; sv.firstChild.style.top = (1 - v) * 100 + '%'; hue.firstChild.style.left = hh / 360 * 100 + '%'; al.querySelector('b').style.background = 'linear-gradient(to right,transparent,' + cur() + ')'; al.lastChild.style.left = a * 100 + '%'; if (document.activeElement !== hx) hx.value = cur().slice(1).toUpperCase(); if (document.activeElement !== pa) pa.value = Math.round(a * 100); sw2.style.background = rgba(cur(), a); };
    const send = live => { paint(); cb(cur(), a, live); if (!live) remember(cur()); };
    const drag = (box, fn) => box.addEventListener('pointerdown', e => { e.preventDefault(); box.setPointerCapture(e.pointerId); const go = ev => { const rr = box.getBoundingClientRect(); fn(Math.max(0, Math.min(1, (ev.clientX - rr.left) / rr.width)), Math.max(0, Math.min(1, (ev.clientY - rr.top) / rr.height))); send(true); }; go(e); box.onpointermove = go; box.onpointerup = box.onpointercancel = () => { box.onpointermove = box.onpointerup = null; send(false); }; });
    drag(sv, (x, y) => { s = x; v = 1 - y; }); drag(hue, x => { hh = Math.min(359.9, x * 360); }); drag(al, x => { a = Math.round(x * 100) / 100; });
    hx.onkeydown = pa.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); };
    hx.onchange = () => { const c = hex6(hx.value); if (c) { [hh, s, v] = rgb2hsv(...c.slice(1).match(/../g).map(x => parseInt(x, 16))); send(false); } else paint(); };
    pa.onchange = () => { const n = calc(pa.value); if (n != null) { a = Math.max(0, Math.min(100, n)) / 100; send(false); } else paint(); };
    const chips = (box, list) => { for (const c of list) { const b = h('button'); b.style.background = c; b.title = c; b.onclick = () => { [hh, s, v] = rgb2hsv(...hex6(c).slice(1).match(/../g).map(x => parseInt(x, 16))); send(false); }; box.append(b); } };
    chips(m.querySelector('.fgpl'), PAL); const rec = (A.tree.settings.recentColors || []).slice(0, 15); if (rec.length) { m.querySelector('.fgpl2').before(h('div', 'fgl', 'Recent')); chips(m.querySelector('.fgpl2'), rec); }
    document.body.append(m); paint();
    const rr = anchor.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, rr.left - m.offsetWidth - 10 > 8 ? rr.left - m.offsetWidth - 10 : rr.left)) + 'px'; m.style.top = Math.max(8, Math.min(innerHeight - m.offsetHeight - 8, rr.top - 40)) + 'px';
    menu = { el: m, anchor };
  }
  const remember = c => { const st = A.tree.settings, l = (st.recentColors || []).filter(x => x !== c); l.unshift(c); st.recentColors = l.slice(0, 15); };
  // A colour row: swatch | hex | opacity %, then eye and minus (like a Figma fill or stroke).
  function cr(o) {   // o: get() → {c, a} | null, set(c, a, live), eye: {get, set}, remove
    const row = h('div', 'fgcr'), box = h('div', 'fgcc'), sw = h('button', 'fgsw'), hx = h('input', 'fghex'), pa = h('input', 'fgpct');
    hx.spellcheck = pa.spellcheck = false; box.append(sw, hx, h('i', 'fgsep'), pa, h('span', 'fgu', '%')); row.append(box);
    const upd = () => { const v = o.get(); sw.style.setProperty('--c', v ? rgba(v.c, v.a) : 'transparent'); sw.classList.toggle('mixed', !v); if (document.activeElement !== hx) hx.value = v ? (v.label || v.c.replace('#', '').toUpperCase()) : 'Mixed'; if (document.activeElement !== pa) pa.value = v ? Math.round((v.a == null ? 1 : v.a) * 100) : ''; row.classList.toggle('hid', !!(o.eye && !o.eye.get())); };
    sw.onclick = () => { const v = o.get() || { c: '#000000', a: 1 }; if (menu && menu.anchor === sw) return closeMenu(); picker(sw, v.c, v.a, (c, a, live) => { o.set(c, a, live); upd(); }); };
    hx.onkeydown = pa.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') { upd(); e.target.blur(); } };
    hx.onfocus = pa.onfocus = e => setTimeout(() => e.target.select(), 0);
    hx.onchange = () => { const c = hex6(hx.value), v = o.get(); if (c) { o.set(c, v ? v.a : 1, false); remember(c); } upd(); };
    pa.onchange = () => { const n = calc(pa.value), v = o.get(); if (n != null && v) o.set(v.c, Math.max(0, Math.min(100, n)) / 100, false); upd(); };
    if (o.eye) row.append(ib(() => o.eye.get() ? 'eye' : 'eyeOff', 'Show or hide', () => { o.eye.set(!o.eye.get()); upd(); }));
    if (o.remove) row.append(ib('minus', 'Remove', () => o.remove()));
    binds.push(upd); upd(); return row;
  }

  // ---------- layout of the pane ----------
  let host = el;
  function sec(title, right) { const s = h('div', 'fgs'), hd = h('div', 'fgh'); hd.append(h('span', 'fght', title)); const rr = h('div', 'fghr'); for (const b of right || []) if (b) rr.append(b); hd.append(rr); s.append(hd); el.append(s); host = s; return s; }
  const lab = t => host.append(h('div', 'fgl', t));
  const grid = (...cells) => { const g = h('div', 'fgrow'); for (const c of cells) g.append(c || h('span')); host.append(g); return g; };
  const full = (...cells) => { const g = h('div', 'fgfull'); g.append(...cells); host.append(g); return g; };
  function top(title, right) { const t = h('div', 'fgtop'); t.append(h('span', 'fgtt', title)); const rr = h('div', 'fghr'); for (const b of right) if (b) rr.append(b); t.append(rr); el.append(t); }

  // ---------- what a selection can be: boxes on the page (objects) and shapes ----------
  const vpEl = () => $('#viewport');
  const view = () => { const v = vpEl(); const [x0, y0] = A.toW(0, 0), [x1, y1] = A.toW(v.clientWidth, v.clientHeight); return [x0, y0, x1, y1]; };
  const objPad = (o, axis) => { const e = A.objEl(o.id); if (!e) return 0; const cs = getComputedStyle(e); if (cs.boxSizing === 'border-box') return 0; return axis === 'x' ? parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth) : parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth); };
  // a common shape for both kinds: bounds, move, size, turn
  function itemsOf(T) {
    if (T.kind === 'shape') return T.list.map(s => ({ b: () => [s.x, s.y, s.x + s.w, s.y + s.h], mv: (dx, dy) => { s.x += dx; s.y += dy; } }));
    return T.list.map(o => ({ b: () => A.objRect(o), mv: (dx, dy) => { o.x += dx; o.y += dy; } }));
  }
  function alignRows(T, its, toView) {   // the six alignment buttons, and distribute when 3 or more are chosen
    const bnd = () => { if (toView()) return view(); let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const i of its) { const q = i.b(); a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[2]); d = Math.max(d, q[3]); } return [a, b, c, d]; };
    const al = k => T.tx.set(() => { const B = bnd(); for (const i of its) { const q = i.b(); i.mv(k === 'l' ? B[0] - q[0] : k === 'c' ? (B[0] + B[2]) / 2 - (q[0] + q[2]) / 2 : k === 'r' ? B[2] - q[2] : 0, k === 't' ? B[1] - q[1] : k === 'm' ? (B[1] + B[3]) / 2 - (q[1] + q[3]) / 2 : k === 'b' ? B[3] - q[3] : 0); } });
    const dist = ax => T.tx.set(() => { const L = its.map(i => ({ i, q: i.b() })).sort((p, q) => ax ? p.q[1] - q.q[1] : p.q[0] - q.q[0]), a = ax ? 1 : 0, c = ax ? 3 : 2; if (L.length < 3) return; const span = L[L.length - 1].q[c] - L[0].q[a], tot = L.reduce((t, x) => t + x.q[c] - x.q[a], 0), gap = (span - tot) / (L.length - 1); let at = L[0].q[c] + gap; for (let k = 1; k < L.length - 1; k++) { const d = at - L[k].q[a]; L[k].i.mv(ax ? 0 : d, ax ? d : 0); at += L[k].q[c] - L[k].q[a] + gap; } });
    lab('Alignment');
    const hint = toView() ? ' (to the visible page)' : '';
    grid(ig([{ ic: 'alL', title: 'Align left' + hint, fn: () => al('l') }, { ic: 'alC', title: 'Align horizontal centres' + hint, fn: () => al('c') }, { ic: 'alR', title: 'Align right' + hint, fn: () => al('r') }]),
      ig([{ ic: 'alT', title: 'Align top' + hint, fn: () => al('t') }, { ic: 'alM', title: 'Align vertical centres' + hint, fn: () => al('m') }, { ic: 'alB', title: 'Align bottom' + hint, fn: () => al('b') }]),
      its.length > 2 ? ib('tune', 'Distribute', (e, b) => openMenu(b, [{ t: 'Distribute horizontal spacing', ic: 'diH', fn: () => dist(0) }, { t: 'Distribute vertical spacing', ic: 'diV', fn: () => dist(1) }])) : null);
  }
  // Position section: alignment, X/Y, rotation with turn and flips
  function position(T, o = {}) {
    sec('Position');
    const its = itemsOf(T); alignRows(T, its, () => its.length < 2);
    lab('Position');
    const bx = k => same(its, i => +i.b()[k].toFixed(2));
    grid(nf({ label: 'X', get: () => bx(0), set: (v, live) => T.tx[live ? 'live' : 'set'](() => its.forEach(i => i.mv(v - i.b()[0], 0))) }),
      nf({ label: 'Y', get: () => bx(1), set: (v, live) => T.tx[live ? 'live' : 'set'](() => its.forEach(i => i.mv(0, v - i.b()[1]))) }));
    if (o.noRot) return;
    const RK = T.kind === 'shape' ? ['rot', 'flh', 'flv'] : ['rot', 'fh', 'fv'], norm = v => { v = ((v % 360) + 540) % 360 - 180; return Math.abs(v) < 1e-9 ? 0 : v; };
    lab('Rotation');
    grid(nf({ icon: 'rot', suffix: '°', title: 'Rotation: type degrees or drag the icon', get: () => same(T.list, x => x[RK[0]] || 0), set: (v, live) => T.tx[live ? 'live' : 'set'](() => T.list.forEach(x => { const n = norm(v); if (n) x[RK[0]] = n; else delete x[RK[0]]; })) }),
      ig([{ ic: 'r90', title: 'Rotate 90° right', fn: () => T.tx.set(() => T.list.forEach(x => { const n = norm((x[RK[0]] || 0) + 90); if (n) x[RK[0]] = n; else delete x[RK[0]]; })) },
        { ic: 'flH', title: 'Flip horizontal (Shift+H)', fn: () => T.tx.set(() => T.list.forEach(x => { if (x[RK[1]]) delete x[RK[1]]; else x[RK[1]] = true; })), on: () => T.list.every(x => x[RK[1]]) },
        { ic: 'flV', title: 'Flip vertical (Shift+V)', fn: () => T.tx.set(() => T.list.forEach(x => { if (x[RK[2]]) delete x[RK[2]]; else x[RK[2]] = true; })), on: () => T.list.every(x => x[RK[2]]) }]));
  }
  // Layout: resizing (text) and W / H with the keep-proportions lock
  function layout(T, o = {}) {
    sec('Layout');
    const isS = T.kind === 'shape', list = T.list;
    if (o.resizing) {
      const mode = x => x.w && x.h ? 'fix' : x.w ? 'ah' : 'aw';
      lab('Resizing');
      grid(ig([{ ic: 'aw', title: 'Auto width: the box grows with the text, no wrapping', on: () => list.every(x => mode(x) === 'aw'), fn: () => T.tx.set(() => list.forEach(x => { delete x.w; delete x.h; x.aw = true; })) },
        { ic: 'ah', title: 'Auto height: fixed width, the text wraps and the box grows down', on: () => list.every(x => mode(x) === 'ah'), fn: () => T.tx.set(() => list.forEach(x => { const r0 = A.objRect(x); x.w = Math.max(20, (r0[2] - r0[0]) / x.k - objPad(x, 'x')); delete x.h; delete x.aw; })) },
        { ic: 'fix', title: 'Fixed size: the box keeps its width and height', on: () => list.every(x => mode(x) === 'fix'), fn: () => T.tx.set(() => list.forEach(x => { const r0 = A.objRect(x); x.w = Math.max(20, (r0[2] - r0[0]) / x.k - objPad(x, 'x')); x.h = Math.max(10, (r0[3] - r0[1]) / x.k - objPad(x, 'y')); delete x.aw; })) }]), h('span'));
    }
    const W = x => isS ? x.w : (A.objRect(x)[2] - A.objRect(x)[0]), H = x => isS ? x.h : (A.objRect(x)[3] - A.objRect(x)[1]);
    const lockOf = x => x.lockR != null ? x.lockR : !isS && x.type === 'image';
    const setW = (x, v) => {
      const r0 = W(x) ? H(x) / W(x) : 1;
      if (isS) { x.w = Math.max(1, v); if (lockOf(x)) x.h = x.w * r0; return; }
      if (x.type === 'image') { const rr = x.h / x.w; x.w = Math.max(8, v / x.k); if (lockOf(x)) x.h = x.w * rr; }
      else if (x.type === 'text') { x.w = Math.max(20, v / x.k - objPad(x, 'x')); delete x.aw; if (lockOf(x) && x.h) x.h = Math.max(10, x.w * r0); }
      else x.w = Math.max(40, v / x.k);
    };
    const setH = (x, v) => {
      const r0 = H(x) ? W(x) / H(x) : 1;
      if (isS) { x.h = Math.max(1, v); if (lockOf(x)) x.w = x.h * r0; return; }
      if (x.type === 'image') { const rr = x.w / x.h; x.h = Math.max(8, v / x.k); if (lockOf(x)) x.w = x.h * rr; }
      else if (x.type === 'text') { if (!x.w) { const q = A.objRect(x); x.w = Math.max(20, (q[2] - q[0]) / x.k - objPad(x, 'x')); } x.h = Math.max(10, v / x.k - objPad(x, 'y')); delete x.aw; }
    };
    const canH = x => isS || x.type === 'image' || x.type === 'text', canW = x => isS || ['image', 'text', 'code'].includes(x.type);
    lab('Dimensions');
    grid(nf({ label: 'W', min: 1, disabled: !list.every(canW), get: () => same(list, x => +W(x).toFixed(2)), set: (v, live) => T.tx[live ? 'live' : 'set'](() => list.forEach(x => setW(x, v))) }),
      nf({ label: 'H', min: 1, disabled: !list.every(canH), get: () => same(list, x => +H(x).toFixed(2)), set: (v, live) => T.tx[live ? 'live' : 'set'](() => list.forEach(x => setH(x, v))) }),
      ib(() => list.every(lockOf) ? 'ratioOn' : 'ratio', 'Constrain proportions', () => { const on = !list.every(lockOf); T.tx.set(() => list.forEach(x => x.lockR = on)); }, () => list.every(lockOf)));
  }
  // Appearance: opacity, corner radius (one value or each corner), blend mode
  const BLEND = [['', 'Pass through'], ['-', ''], ['darken', 'Darken'], ['multiply', 'Multiply'], ['color-burn', 'Color burn'], ['-', ''], ['lighten', 'Lighten'], ['screen', 'Screen'], ['color-dodge', 'Color dodge'], ['-', ''], ['overlay', 'Overlay'], ['soft-light', 'Soft light'], ['hard-light', 'Hard light'], ['-', ''], ['difference', 'Difference'], ['exclusion', 'Exclusion'], ['-', ''], ['hue', 'Hue'], ['saturation', 'Saturation'], ['color', 'Color'], ['luminosity', 'Luminosity']];
  function appearance(T, o = {}) {
    const list = T.list;
    const blendBtn = ib('drop', 'Blend mode', (e, b) => { const cur = same(list, x => x.blend || ''); openMenu(b, BLEND.map(([v, t]) => v === '-' ? { sep: true } : { t, on: cur === v, fn: () => T.tx.set(() => list.forEach(x => { if (v) x.blend = v; else delete x.blend; })), hover: () => T.tx.live(() => list.forEach(x => { if (v) x.blend = v; else delete x.blend; })) }), { onClose: () => T.tx.set(() => list.forEach(x => { if (cur) x.blend = cur; else delete x.blend; })) }); }, () => list.some(x => x.blend));
    sec('Appearance', [blendBtn]);
    grid(h('div', 'fgl', 'Opacity'), h('div', 'fgl', 'Corner radius'));
    const radOk = o.radius !== false, corners = !!o.corners;
    const radGet = x => x.radi ? null : x.rad != null ? x.rad : (o.radDef ? o.radDef(x) : 0);
    const g = grid(nf({ icon: 'op', suffix: '%', min: 0, max: 100, dec: 0, title: 'Opacity', get: () => same(list, x => Math.round((x.op != null ? x.op : 1) * 100)), set: (v, live) => T.tx[live ? 'live' : 'set'](() => list.forEach(x => { if (v >= 100) delete x.op; else x.op = v / 100; })) }),
      nf({ icon: 'rad', min: 0, disabled: !radOk, title: 'Corner radius', empty: radOk ? 'Mixed' : '0', get: () => radOk ? same(list, radGet) : 0, set: (v, live) => T.tx[live ? 'live' : 'set'](() => list.forEach(x => { x.rad = v; delete x.radi; })) }),
      corners && radOk ? ib('radI', 'Independent corners', () => { const show = !cg.hidden; cg.hidden = show; }) : null);
    let cg = { hidden: true };
    if (corners && radOk) {
      const cget = i => same(list, x => x.radi ? x.radi[i] : radGet(x) || 0), cset = i => (v, live) => T.tx[live ? 'live' : 'set'](() => list.forEach(x => { const a = x.radi ? x.radi.slice() : [0, 1, 2, 3].map(() => radGet(x) || 0); a[i] = Math.max(0, v); x.radi = a; delete x.rad; }));
      cg = h('div', 'fgcorners'); cg.hidden = !list.some(x => x.radi);
      const r1 = h('div', 'fgrow'), r2 = h('div', 'fgrow');
      r1.append(nf({ icon: 'cTL', min: 0, title: 'Top left', get: () => cget(0), set: cset(0) }), nf({ icon: 'cTR', min: 0, title: 'Top right', get: () => cget(1), set: cset(1) }), h('span'));
      r2.append(nf({ icon: 'cBL', min: 0, title: 'Bottom left', get: () => cget(3), set: cset(3) }), nf({ icon: 'cBR', min: 0, title: 'Bottom right', get: () => cget(2), set: cset(2) }), h('span'));
      cg.append(r1, r2); host.append(cg); void g;
    }
  }
  // Effects: drop shadow, inner shadow, layer blur, background blur — each can be hidden, opened for its settings or removed
  const EFX = { drop: ['Drop shadow', 'shadow'], inner: ['Inner shadow', 'inner'], blur: ['Layer blur', 'blur'], bgblur: ['Background blur', 'bgblur'] };
  const efxNew = t => t === 'drop' ? { t, x: 0, y: 4, b: 4, s: 0, c: '#000000', a: .25 } : t === 'inner' ? { t, x: 0, y: 4, b: 4, s: 0, c: '#000000', a: .25 } : { t, r: 4 };
  function effects(T, kinds, getL, setL) {   // getL(x) → list, setL(x, list)
    const one = T.list[0], list = () => getL(one) || [];
    const write = fn => T.tx.set(() => T.list.forEach(x => { const l = JSON.parse(JSON.stringify(getL(x) || [])); fn(l); setL(x, l.length ? l : null); }));
    const s = sec('Effects', [ib('plus', 'Add effect', () => { write(l => l.push(efxNew(kinds[0]))); rebuild(); })]);
    const box = h('div', 'fgefx'); s.append(box); const open = new Set();
    function rebuild() {
      box.innerHTML = ''; const saved = binds; binds = []; const L = list();
      L.forEach((f, i) => {
        const row = h('div', 'fgcr fgerow'), bt = h('button', 'fgdd fgeb', svg(EFX[f.t][1]) + '<span></span>' + svg('chev')); bt.querySelector('span').textContent = EFX[f.t][0];
        bt.onclick = () => openMenu(bt, kinds.map(k => ({ t: EFX[k][0], ic: EFX[k][1], on: k === f.t, fn: () => { write(l => { l[i] = Object.assign(efxNew(k), k === 'drop' || k === 'inner' ? { c: l[i].c || '#000000', a: l[i].a != null ? l[i].a : .25 } : {}); }); rebuild(); } })));
        const tg = ib('tune', 'Effect settings', () => { if (open.has(i)) open.delete(i); else open.add(i); rebuild(); }, () => open.has(i));
        row.append(bt, tg, ib(() => f.on === false ? 'eyeOff' : 'eye', 'Show or hide', () => { write(l => { l[i].on = l[i].on === false ? true : false; }); rebuild(); }), ib('minus', 'Remove', () => { write(l => l.splice(i, 1)); open.delete(i); rebuild(); }));
        row.classList.toggle('hid', f.on === false); box.append(row);
        if (open.has(i)) {
          const d = h('div', 'fgedet'), live = k => (v, lv) => T.tx[lv ? 'live' : 'set'](() => T.list.forEach(x => { const l = getL(x); if (l && l[i]) l[i][k] = v; }));
          const g2 = (a, b) => { const q = h('div', 'fgrow'); q.append(a, b || h('span'), h('span')); d.append(q); };
          const fv = k => () => { const l = list(); return l[i] ? l[i][k] : 0; };
          if (f.t === 'drop' || f.t === 'inner') {
            g2(nf({ label: 'X', get: fv('x'), set: live('x') }), nf({ label: 'Y', get: fv('y'), set: live('y') }));
            g2(nf({ icon: 'blur', min: 0, title: 'Blur', get: fv('b'), set: live('b') }), nf({ icon: 'ps', title: 'Spread', disabled: f.t === 'drop' && !kinds.includes('inner'), get: fv('s'), set: live('s') }));
            d.append(cr({ get: () => { const l = list(); return l[i] ? { c: l[i].c || '#000000', a: l[i].a != null ? l[i].a : .25 } : null; }, set: (c, a, lv) => T.tx[lv ? 'live' : 'set'](() => T.list.forEach(x => { const l = getL(x); if (l && l[i]) { l[i].c = c; l[i].a = a; } })) }));
          } else g2(nf({ icon: 'blur', min: 0, title: 'Blur', get: fv('r'), set: live('r') }));
          box.append(d);
        }
      });
      binds.forEach(f => f()); binds = saved.concat(binds);
    }
    rebuild();
  }
  // Fill and Stroke for shapes (and pictures' border)
  function fillSec(T, o) {   // o: get(x) → {c,a}, set(x,c,a), has(x), add(x), remove(x), eye
    const list = T.list, has = () => list.every(o.has);
    sec(o.title || 'Fill', [has() ? null : ib('plus', 'Add ' + (o.title || 'fill').toLowerCase(), () => { T.tx.set(() => list.forEach(o.add)); render(true); })]);
    if (!has()) return false;
    host.append(cr({ get: () => { const a = list.map(o.get); return a.every(x => x.c === a[0].c && x.a === a[0].a) ? a[0] : null; }, set: (c, a, live) => T.tx[live ? 'live' : 'set'](() => list.forEach(x => o.set(x, c, a))),
      eye: o.eye ? { get: () => list.every(o.eye.get), set: v => T.tx.set(() => list.forEach(x => o.eye.set(x, v))) } : null,
      remove: o.remove ? () => { T.tx.set(() => list.forEach(o.remove)); render(true); } : null }));
    return true;
  }
  function strokeExtra(T, o) {   // position, weight and the line style
    const list = T.list;
    grid(h('div', 'fgl', 'Position'), h('div', 'fgl', 'Weight'));
    const det = h('div', 'fgsdet'); det.hidden = true;
    grid(o.pos ? dd([['inside', 'Inside'], ['center', 'Center'], ['outside', 'Outside']], () => same(list, x => o.pos.get(x)), (v, live) => T.tx[live ? 'live' : 'set'](() => list.forEach(x => o.pos.set(x, v)))) : dd([['center', 'Center']], () => 'center', () => { }, { cls: 'off' }),
      nf({ icon: 'sw', min: 0, step: o.wStep || 1, title: 'Stroke weight', get: () => same(list, o.w.get), set: (v, live) => T.tx[live ? 'live' : 'set'](() => list.forEach(x => o.w.set(x, v))) }),
      o.dash ? ib('tune', 'Stroke style: dashes, caps and joins', () => { det.hidden = !det.hidden; }) : null);
    if (o.dash) {
      host.append(det); const keep = host; host = det;
      grid(ig([['solid', 'Solid'], ['dash', 'Dashed'], ['dot', 'Dotted']].map(([k, t]) => ({ ic: k, title: t, on: () => list.every(x => (o.dash.get(x) || 'solid') === ({ solid: 'solid', dash: 'dashed', dot: 'dotted' })[k]), fn: () => T.tx.set(() => list.forEach(x => o.dash.set(x, ({ solid: null, dash: 'dashed', dot: 'dotted' })[k]))) }))), h('span'));
      if (o.cap) { grid(h('div', 'fgl', 'Cap'), h('div', 'fgl', 'Join')); grid(dd([['butt', 'None'], ['round', 'Round'], ['square', 'Square']], () => same(list, x => x.cap || 'butt'), v => T.tx.set(() => list.forEach(x => { if (v === 'butt') delete x.cap; else x.cap = v; }))), dd([['miter', 'Miter'], ['round', 'Round'], ['bevel', 'Bevel']], () => same(list, x => x.join || 'round'), v => T.tx.set(() => list.forEach(x => { if (v === 'round') delete x.join; else x.join = v; })))); }
      host = keep;
    }
  }

  // ---------- typography (text boxes, shape text, line labels) ----------
  const BASE = ['Aptos', 'Calibri', 'Segoe UI', 'Segoe UI Variable', 'Arial', 'Inter', 'Times New Roman', 'Georgia', 'Cambria', 'Consolas', 'Cascadia Code', 'Ink Free', 'Comic Sans MS', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Courier New', 'Garamond', 'Candara', 'Corbel', 'Constantia', 'Segoe Print', 'Segoe Script', 'Impact'];
  let fonts = BASE.slice(), fontsAsked = false;
  async function loadFonts() { if (fontsAsked) return; fontsAsked = true; try { if (window.queryLocalFonts) { const l = await window.queryLocalFonts(), s = new Set(); for (const f of l) s.add(f.family); if (s.size) fonts = [...s].sort((a, b) => a.localeCompare(b)); } } catch (e) { fontsAsked = false; } }
  const WEIGHTS = [[100, 'Thin'], [200, 'Extra Light'], [300, 'Light'], [400, 'Regular'], [500, 'Medium'], [600, 'Semi Bold'], [700, 'Bold'], [800, 'Extra Bold'], [900, 'Black']];
  const WOPTS = WEIGHTS.map(([v, t]) => [String(v), t]).concat([['-', '']], WEIGHTS.map(([v, t]) => [v + 'i', (v === 400 ? '' : t + ' ') + 'Italic']));
  const SIZES = [8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72, 96, 128];
  // Typography section. P: get(k) / set(k, v, live) for ff, fw, fi, fs, lh, ls, ps, pi, ta, va, td, tt
  function typography(P, o = {}) {
    loadFonts();
    const more = h('div', 'fgsdet'); more.hidden = true;
    sec('Typography', [ib('pil', 'Type details: decoration, case, paragraph spacing and indent', () => { more.hidden = !more.hidden; }, () => !more.hidden)]);
    if (o.note) host.append(h('div', 'fgnote', o.note));
    full(dd(() => { const f = P.get('ff'); const l = fonts.slice(); if (f && !l.includes(f)) l.unshift(f); return [['', 'Default font']].concat(l.map(x => [x, x])); }, () => P.get('ff') === null ? null : (P.get('ff') || ''), (v, live) => P.set('ff', v || null, live), { font: true, search: 'Search fonts', preview: true, menuCls: 'fgfonts' }));
    const wv = () => { const w = P.get('fw'), i = P.get('fi'); return w == null || i == null ? null : String(w || 400) + (i ? 'i' : ''); };
    const sz = nf({ cls: 'fgsize', min: 1, max: 2000, title: 'Font size', get: () => P.get('fs'), set: (v, live) => P.set('fs', v, live) });
    const szb = h('button', 'fgszb', svg('chev')); szb.onclick = () => openMenu(sz, SIZES.map(n => ({ t: String(n), on: P.get('fs') === n, fn: () => { P.set('fs', n, false); binds.forEach(f => f()); } })));
    const szw = h('div', 'fgszw'); szw.append(sz, szb);
    grid(dd(WOPTS, wv, (v, live) => { const i = /i$/.test(v), w = parseInt(v); P.set2 ? P.set2({ fw: w === 400 ? null : w, fi: i || null }, live) : (P.set('fw', w === 400 ? null : w, true), P.set('fi', i || null, live)); }, { preview: true }), szw);
    grid(h('div', 'fgl', 'Line height'), h('div', 'fgl', 'Letter spacing'));
    grid(nf({ icon: 'lh', min: 0, base: () => Math.round((P.get('fs') || 16) * 1.25), title: 'Line height (type "auto" for automatic)', empty: 'Mixed', get: () => { const v = P.get('lh'); return v === undefined ? null : v; }, show: v => v === 'auto' || v === 0 ? 'Auto' : fmt(v), parse: t => /^a/i.test(t) || t === '' ? null : (calc(t) != null ? Math.max(0, calc(t)) : undefined), set: (v, live) => P.set('lh', v === 'auto' ? null : v, live) }),
      nf({ icon: 'ls', suffix: '%', step: .5, title: 'Letter spacing', get: () => P.get('ls'), set: (v, live) => P.set('ls', v || null, live) }));
    lab('Alignment');
    const tav = k => ({ ic: { left: 'taL', center: 'taC', right: 'taR', justify: 'taJ' }[k], title: { left: 'Align left', center: 'Align centre', right: 'Align right', justify: 'Justify' }[k], on: () => (P.get('ta') || o.taDef || 'left') === k, fn: () => P.set('ta', k === (o.taDef || 'left') ? null : k, false) });
    const vav = k => ({ ic: { top: 'vaT', middle: 'vaM', bottom: 'vaB' }[k], title: { top: 'Align top', middle: 'Align middle', bottom: 'Align bottom' }[k] + (o.vaNote || ''), on: () => (P.get('va') || o.vaDef || 'top') === k, fn: () => P.set('va', k === (o.vaDef || 'top') ? null : k, false) });
    grid(ig((o.justify === false ? ['left', 'center', 'right'] : ['left', 'center', 'right', 'justify']).map(tav)), ig(['top', 'middle', 'bottom'].map(vav)), ib('tune', 'Type details', () => { more.hidden = !more.hidden; }, () => !more.hidden));
    host.append(more); const keep = host; host = more;
    lab('Decoration');
    grid(ig([['none', 'None'], ['under', 'Underline'], ['strike', 'Strikethrough']].map(([k, t]) => ({ ic: k, title: t, on: () => (P.get('td') || 'none') === ({ none: 'none', under: 'underline', strike: 'strike' })[k], fn: () => P.set('td', ({ none: null, under: 'underline', strike: 'strike' })[k], false) }))), h('span'));
    lab('Case');
    grid(dd([['', 'As typed'], ['upper', 'UPPER CASE'], ['lower', 'lower case'], ['title', 'Title Case']], () => P.get('tt') === null ? null : (P.get('tt') || ''), (v, live) => P.set('tt', v || null, live), { preview: true }), h('span'));
    if (o.para !== false) { grid(h('div', 'fgl', 'Paragraph spacing'), h('div', 'fgl', 'Paragraph indent')); grid(nf({ icon: 'ps', min: 0, title: 'Space after each paragraph', get: () => P.get('ps') || 0, set: (v, live) => P.set('ps', v || null, live) }), nf({ icon: 'pi', title: 'First line indent', get: () => P.get('pi') || 0, set: (v, live) => P.set('pi', v || null, live) })); }
    host = keep;
  }

  // ---------- text boxes: whole box, or only the selected words while you edit ----------
  let saved = null;   // the last text selection inside a text box
  const bodyOf = n => { const e = n && (n.nodeType === 1 ? n : n.parentElement); return e && e.closest ? e.closest('.obj.text > .body') : null; };
  document.addEventListener('selectionchange', () => { const s = getSelection(); if (!s.rangeCount) return; const rg = s.getRangeAt(0), b = bodyOf(rg.startContainer); if (b && b.contains(rg.endContainer)) saved = { body: b, range: rg.cloneRange() }; else if (document.activeElement && document.activeElement.closest && !el.contains(document.activeElement) && !(menu && menu.el.contains(document.activeElement))) saved = null; });
  const rangeOn = b => saved && saved.body === b && b.isConnected && !saved.range.collapsed && saved.range.toString().length > 0;
  function wrapRange() {   // the selected words in their own spans, so a style can be set on just them
    const rg = saved.range, root = rg.commonAncestorContainer.nodeType === 1 ? rg.commonAncestorContainer : rg.commonAncestorContainer.parentNode, tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
    let n; while ((n = tw.nextNode())) if (rg.intersectsNode(n) && n.nodeValue.length) nodes.push(n);
    const spans = [];
    for (let t of nodes) {
      let s = 0, e = t.nodeValue.length; if (t === rg.startContainer) s = rg.startOffset; if (t === rg.endContainer) e = rg.endOffset; if (s >= e) continue;
      if (e < t.nodeValue.length) t.splitText(e); if (s > 0) t = t.splitText(s);
      const p = t.parentNode; if (p.nodeName === 'SPAN' && p.hasAttribute('data-fg') && p.childNodes.length === 1) { spans.push(p); continue; }
      const sp = document.createElement('span'); sp.setAttribute('data-fg', ''); p.insertBefore(sp, t); sp.append(t); spans.push(sp);
    }
    if (spans.length) { const nr = document.createRange(); nr.setStartBefore(spans[0]); nr.setEndAfter(spans[spans.length - 1]); saved.range = nr; if (document.activeElement === saved.body) { const s = getSelection(); s.removeAllRanges(); s.addRange(nr); } }
    return spans;
  }
  const SPANCSS = { ff: v => ['fontFamily', v ? '"' + v + '"' : ''], fw: v => ['fontWeight', v ? String(v) : '400'], fi: v => ['fontStyle', v ? 'italic' : 'normal'], fs: v => ['fontSize', v + 'px'], ls: v => ['letterSpacing', v ? v / 100 + 'em' : '0'], td: v => ['textDecoration', v === 'underline' ? 'underline' : v === 'strike' ? 'line-through' : 'none'], tt: v => ['textTransform', ({ upper: 'uppercase', lower: 'lowercase', title: 'capitalize' })[v] || 'none'] };
  function textT(o) {
    const elOf = () => A.objEl(o.id), bodyEl = () => { const e = elOf(); return e && e.querySelector(':scope > .body'); };
    let before = null, spans = null;
    const tx = mkTx(() => { before = JSON.stringify(o); spans = null; }, () => { const b = bodyEl(); if (b) o.html = b.innerHTML; A.undoable(o, before); }, () => { A.positionObjs(); const e = elOf(); e && deco(o, e); });
    const T = { kind: 'obj', list: [o], tx };
    const ts = () => o.ts || (o.ts = {});
    const tidy = () => { if (o.ts && !Object.keys(o.ts).length) delete o.ts; };
    // what the text looks like now: the selected words while editing, otherwise the whole box
    const probe = () => { const b = bodyEl(); if (!b) return null; if (rangeOn(b)) { let n = saved.range.startContainer; if (n.nodeType === 3) n = n.parentElement; if (n.nodeType === 1 && saved.range.startContainer.nodeType === 1) n = n.childNodes[saved.range.startOffset] || n; if (n && n.nodeType === 3) n = n.parentElement; return n && b.contains(n) ? n : b; } return b; };
    const px = v => parseFloat(v);
    T.typo = {
      get(k) {
        const t = o.ts || {}, n = probe(); const ranged = n && n !== bodyEl();
        if (!ranged && t[k] !== undefined && k !== 'lh') return t[k];
        if (!n) return t[k] != null ? t[k] : null; const cs = getComputedStyle(n);
        switch (k) {
          case 'ff': return ranged || t.ff ? cs.fontFamily.split(',')[0].replace(/["']/g, '').trim() : '';
          case 'fw': return +cs.fontWeight === 400 ? 400 : +cs.fontWeight; case 'fi': return cs.fontStyle === 'italic';
          case 'fs': return +px(cs.fontSize).toFixed(2); case 'lh': return t.lh ? t.lh : 'auto';
          case 'ls': return cs.letterSpacing === 'normal' ? 0 : +(px(cs.letterSpacing) / px(cs.fontSize) * 100).toFixed(1);
          case 'ta': return t.ta || null; case 'va': return t.va || null;
          case 'td': return /line-through/.test(cs.textDecorationLine) ? 'strike' : /underline/.test(cs.textDecorationLine) ? 'underline' : '';
          case 'tt': return ({ uppercase: 'upper', lowercase: 'lower', capitalize: 'title' })[cs.textTransform] || '';
          default: return t[k] != null ? t[k] : null;
        }
      },
      set(k, v, live) { this.set2({ [k]: v }, live); },
      set2(kv, live) {
        tx.live(() => {
          const b = bodyEl();
          for (const [k, v] of Object.entries(kv)) {
            if (b && SPANCSS[k] && rangeOn(b)) { if (!spans) spans = wrapRange(); const [p, val] = SPANCSS[k](v); spans.forEach(s => { s.style[p] = val; s.querySelectorAll('[style]').forEach(c => c.style[p] = ''); }); continue; }
            if (v == null || v === '') delete ts()[k]; else ts()[k] = v;
            if (b && SPANCSS[k]) b.querySelectorAll('[style]').forEach(c => { c.style[SPANCSS[k](v)[0]] = ''; });   // the whole box: words styled on their own follow too
          }
          tidy(); if (b) o.html = b.innerHTML;
        });
        if (!live) tx.done();
      }
    };
    // the text colour (Fill) and outline (Stroke), for the selected words or the whole box
    T.color = (k, ka) => ({
      get: () => { const b = bodyEl(), n = probe(); if (!b) return null; if (n && n !== b) { const v = cssHex(getComputedStyle(n)[k === 'c' ? 'color' : 'webkitTextStrokeColor']); return v; } const t = o.ts || {}; if (t[k]) return { c: t[k], a: t[ka] != null ? t[ka] : 1 }; return Object.assign(cssHex(getComputedStyle(b)[k === 'c' ? 'color' : 'webkitTextStrokeColor']), { label: k === 'c' ? 'Default' : undefined }); },
      set: (c, a, live) => { tx.live(() => { const b = bodyEl(); if (b && rangeOn(b)) { if (!spans) spans = wrapRange(); spans.forEach(s => { if (k === 'c') s.style.color = rgba(c, a); else { s.style.webkitTextStrokeColor = rgba(c, a); if (!o.ts || !o.ts.sw) s.style.webkitTextStrokeWidth = s.style.webkitTextStrokeWidth || '1px'; s.style.paintOrder = 'stroke fill'; } }); o.html = b.innerHTML; return; } ts()[k] = c; if (a < 1) ts()[ka] = a; else delete ts()[ka]; if (b) b.querySelectorAll('[style]').forEach(n => { if (k === 'c') n.style.color = ''; }); if (b) o.html = b.innerHTML; }); if (!live) tx.done(); }
    });
    return T;
  }
  // how a box looks (called whenever it is built and after each change here)
  const adjF = a => { if (!a) return ''; let f = ''; if (a.ex) f += ' brightness(' + (1 + a.ex / 100) + ')'; if (a.co) f += ' contrast(' + (1 + a.co / 100) + ')'; if (a.sa) f += ' saturate(' + (1 + a.sa / 100) + ')'; if (a.te > 0) f += ' sepia(' + a.te / 250 + ') saturate(' + (1 + a.te / 300) + ')'; if (a.te < 0) f += ' hue-rotate(' + a.te / 5 + 'deg) saturate(' + (1 - a.te / 400) + ')'; if (a.ti) f += ' hue-rotate(' + a.ti * .6 + 'deg)'; if (a.gr) f += ' grayscale(1)'; if (a.inv) f += ' invert(1)'; return f.trim(); };
  const picF0 = A.picFx; A.picFx = (e, o) => { const im = e.querySelector('img'); if (!im) return; const f = ((o.fx && !o.efx && A.picFilter ? A.picFilter(o.fx) : '') + ' ' + adjF(o.adj)).trim(); if (im.style.filter !== f) im.style.filter = f; if (!f && picF0 && o.fx && !o.efx) picF0(e, o); };
  function deco(o, e) {
    if (!e) return;
    e.style.opacity = o.op != null && o.op < 1 ? o.op : ''; e.style.mixBlendMode = o.blend || '';
    const drops = [], inn = []; let blur = 0, bb = 0;
    for (const f of o.efx || []) { if (f.on === false) continue; if (f.t === 'drop') drops.push('drop-shadow(' + (f.x || 0) + 'px ' + (f.y || 0) + 'px ' + (f.b || 0) + 'px ' + rgba(f.c, f.a) + ')'); else if (f.t === 'inner') inn.push('inset ' + (f.x || 0) + 'px ' + (f.y || 0) + 'px ' + (f.b || 0) + 'px ' + (f.s || 0) + 'px ' + rgba(f.c, f.a)); else if (f.t === 'blur') blur = f.r; else if (f.t === 'bgblur') bb = f.r; }
    e.style.filter = (drops.join(' ') + (blur ? ' blur(' + blur + 'px)' : '')).trim(); e.style.boxShadow = inn.join(','); e.style.backdropFilter = bb ? 'blur(' + bb + 'px)' : '';
    const rad = o.radi ? o.radi.map(v => v + 'px').join(' ') : o.rad != null ? o.rad + 'px' : '';
    if (o.type !== 'text') e.style.borderRadius = rad;
    if (o.type === 'image') {
      const im = e.querySelector('img'); if (im) { im.style.borderRadius = rad; const d = o.bd; if (d && d.on !== false && d.w) { im.style.outline = d.w + 'px ' + (d.dash === 'dashed' ? 'dashed' : d.dash === 'dotted' ? 'dotted' : 'solid') + ' ' + rgba(d.c || '#000000', d.a); im.style.outlineOffset = (d.pos === 'outside' ? 0 : d.pos === 'center' ? -d.w / 2 : -d.w) + 'px'; } else { im.style.outline = ''; im.style.outlineOffset = ''; } }
      A.picFx(e, o);
    }
    if (o.type === 'text') {
      const b = e.querySelector(':scope > .body'); if (!b) return; const t = o.ts || {};
      b.style.fontFamily = t.ff ? '"' + t.ff + '"' : ''; b.style.fontWeight = t.fw || ''; b.style.fontStyle = t.fi ? 'italic' : '';
      b.style.fontSize = t.fs ? t.fs + 'px' : ''; b.style.lineHeight = t.lh ? t.lh + 'px' : ''; b.style.letterSpacing = t.ls ? t.ls / 100 + 'em' : '';
      b.style.textAlign = t.ta || ''; b.style.textDecoration = t.td === 'underline' ? 'underline' : t.td === 'strike' ? 'line-through' : '';
      b.style.textTransform = ({ upper: 'uppercase', lower: 'lowercase', title: 'capitalize' })[t.tt] || '';
      b.style.color = t.c ? rgba(A.vc(t.c), t.ca) : '';
      b.style.webkitTextStroke = t.sw ? t.sw + 'px ' + rgba(A.vc(t.sc || '#000000'), t.sa) : ''; b.style.paintOrder = t.sw && t.sp !== 'center' ? 'stroke fill' : '';
      b.style.setProperty('--ps', t.ps ? t.ps + 'px' : ''); b.classList.toggle('fgps', !!t.ps); b.style.textIndent = t.pi ? t.pi + 'px' : '';
      b.style.whiteSpace = o.aw ? 'pre' : '';
      const fx = o.h && o.w; b.style.height = fx ? '100%' : ''; b.style.overflow = fx ? 'hidden' : ''; b.style.display = fx ? 'flex' : ''; b.style.flexDirection = fx ? 'column' : ''; b.style.justifyContent = fx ? (({ middle: 'center', bottom: 'flex-end' })[t.va] || '') : '';
      e.style.boxSizing = fx ? 'content-box' : '';
    }
  }
  A.objDeco = deco;
  A.ctxDecoAll = () => { if (A.page) for (const o of A.page.objs) { const e = A.objEl(o.id); e && deco(o, e); } };

  // ---------- targets ----------
  function objT(list) {
    let bf = null;
    const tx = mkTx(() => { bf = list.map(o => JSON.stringify(o)); }, () => list.forEach((o, i) => A.undoable(o, bf[i])), () => { A.positionObjs(); list.forEach(o => { const e = A.objEl(o.id); e && deco(o, e); }); });
    return { kind: 'obj', list, tx };
  }
  function shT(list) { let b0 = null; const tx = mkTx(() => { b0 = Shapes.snap(); }, () => Shapes.commitFrom(b0), () => A.invalidate()); return { kind: 'shape', list, tx }; }
  const headActs = acts => [ib('link', 'Copy a link to this (paste it into any text)', () => A.Links && A.Links.copySel()), ib('more', 'More', (e, b) => openMenu(b, acts))];
  const objActs = o => [
    { t: 'Bring to front', ic: 'front', fn: () => A.txn(() => { A.page.objs = A.page.objs.filter(x => x !== o).concat(o); }) },
    { t: 'Send to back', ic: 'back', fn: () => A.txn(() => { A.page.objs = [o].concat(A.page.objs.filter(x => x !== o)); }) },
    { t: 'Duplicate', ic: 'dup', fn: () => { A.selObj = o; A.dupSel && A.dupSel(); } },
    { t: 'Reset look', ic: 'reset', fn: () => { const b = JSON.stringify(o); for (const k of ['ts', 'op', 'blend', 'efx', 'rad', 'radi', 'rot', 'fh', 'fv', 'adj', 'bd', 'aw']) delete o[k]; if (o.type === 'text') delete o.h; A.undoable(o, b); A.rebuildObj(o); A.selectObj(o); render(true); } },
    { sep: true }, { t: 'Delete', ic: 'del', fn: () => { A.selectObj(o); A.deleteSel(); } }];
  const efxGet = x => x.efx || (x.fx && x.type === 'image' ? (x.fx.t === 'glow' ? [{ t: 'drop', x: 0, y: 0, b: 14 * (x.fx.s || 1), s: 0, c: x.fx.c || '#ffd866', a: .9 }] : x.fx.t === 'shadow' ? [{ t: 'drop', x: 0, y: 4 * (x.fx.s || 1), b: 12 * (x.fx.s || 1), s: 0, c: '#000000', a: .35 }] : null) : null);
  const efxSet = (x, l) => { delete x.fx; if (l) x.efx = l; else delete x.efx; };

  // ---------- panes for each kind ----------
  function textPane(o) {
    const T = textT(o);
    top('Text', headActs(objActs(o)));
    position(T); layout(T, { resizing: true }); appearance(T, { radius: false });
    typography(T.typo, { vaNote: ' (with Fixed size)', note: null });
    sec('Fill'); host.append(cr(T.color('c', 'ca')));
    const t = () => o.ts || {};
    const hasS = () => !!t().sw;
    sec('Stroke', [hasS() ? null : ib('plus', 'Add an outline to the letters', () => { T.typo.set2({ sw: 1, sc: t().sc || '#000000' }, false); render(true); })]);
    if (hasS()) {
      host.append(cr(Object.assign(T.color('sc', 'sa'), { remove: () => { T.typo.set2({ sw: null, sc: null, sa: null, sp: null }, false); render(true); } })));
      grid(h('div', 'fgl', 'Position'), h('div', 'fgl', 'Weight'));
      grid(dd([['outside', 'Outside'], ['center', 'Center']], () => t().sp === 'center' ? 'center' : 'outside', v => T.typo.set('sp', v === 'center' ? 'center' : null, false)), nf({ icon: 'sw', min: 0, step: .5, get: () => t().sw || 0, set: (v, live) => T.typo.set('sw', v || null, live) }));
    }
    effects(T, ['drop', 'blur', 'bgblur'], x => x.efx, (x, l) => { if (l) x.efx = l; else delete x.efx; });
  }
  function picPane(o) {
    const T = objT([o]);
    top('Picture', headActs(objActs(o)));
    position(T); layout(T); appearance(T, { corners: true });
    sec('Image', [ib('crop', 'Crop: drag the edges of the picture', () => A.editPicture && A.editPicture(o)), ib('reset', 'Back to the picture as it was added', () => { const b = JSON.stringify(o); if (o.orig) { o.src = o.orig; delete o.orig; } delete o.edit; delete o.fx; delete o.adj; const im = new Image(); im.onload = () => { o.h = o.w * im.naturalHeight / im.naturalWidth; A.undoable(o, b); A.rebuildObj(o); A.selectObj(o); render(true); }; im.src = o.src; })]);
    const adj = (k, ic, t) => nf({ icon: ic, min: -100, max: 100, dec: 0, title: t + ' (−100 to 100)', get: () => (o.adj && o.adj[k]) || 0, set: (v, live) => T.tx[live ? 'live' : 'set'](() => { const a = o.adj || (o.adj = {}); if (v) a[k] = v; else delete a[k]; if (!Object.keys(a).length) delete o.adj; }) });
    grid(h('div', 'fgl', 'Exposure'), h('div', 'fgl', 'Contrast')); grid(adj('ex', 'ex', 'Exposure'), adj('co', 'co', 'Contrast'));
    grid(h('div', 'fgl', 'Saturation'), h('div', 'fgl', 'Temperature')); grid(adj('sa', 'sa', 'Saturation'), adj('te', 'te', 'Temperature'));
    grid(h('div', 'fgl', 'Tint'), h('span')); grid(adj('ti', 'ti', 'Tint'), ig([{ ic: 'co', title: 'Black and white', on: () => o.adj && o.adj.gr, fn: () => T.tx.set(() => { const a = o.adj || (o.adj = {}); if (a.gr) delete a.gr; else a.gr = true; if (!Object.keys(a).length) delete o.adj; }) }, { ic: 'ex', title: 'Invert colours', on: () => o.adj && o.adj.inv, fn: () => T.tx.set(() => { const a = o.adj || (o.adj = {}); if (a.inv) delete a.inv; else a.inv = true; if (!Object.keys(a).length) delete o.adj; }) }]));
    if (fillSec(T, { title: 'Stroke', has: x => !!x.bd, add: x => { x.bd = { c: '#000000', a: 1, w: 2, pos: 'inside' }; }, remove: x => { delete x.bd; }, get: x => ({ c: x.bd.c || '#000000', a: x.bd.a != null ? x.bd.a : 1 }), set: (x, c, a) => { x.bd.c = c; x.bd.a = a; }, eye: { get: x => x.bd.on !== false, set: (x, v) => { if (v) delete x.bd.on; else x.bd.on = false; } } }))
      strokeExtra(T, { pos: { get: x => x.bd.pos || 'inside', set: (x, v) => { x.bd.pos = v; } }, w: { get: x => x.bd.w || 0, set: (x, v) => { x.bd.w = v; } }, dash: { get: x => x.bd.dash, set: (x, v) => { if (v) x.bd.dash = v; else delete x.bd.dash; } } });
    effects(T, ['drop', 'blur'], efxGet, efxSet);
  }
  function boxPane(o) {   // code boxes, tables and other blocks
    const T = objT([o]), name = { code: 'Code box', table: 'Table' }[o.type] || 'Block';
    top(name, headActs(objActs(o)));
    position(T); layout(T); appearance(T, { radDef: () => 8 }); effects(T, ['drop', 'inner', 'blur', 'bgblur'], x => x.efx, (x, l) => { if (l) x.efx = l; else delete x.efx; });
  }
  function shapePane(list) {
    const T = shT(list), s0 = list[0], P = Shapes.pal();
    top(list.length > 1 ? list.length + ' shapes' : (Shapes.NAMES[s0.t] || 'Shape'), [ib('edit', s0.t === 'entity' ? 'Edit fields' : 'Edit text', () => Shapes.startEdit(s0.id)), ib('more', 'More', (e, b) => openMenu(b, [{ t: 'Bring to front', ic: 'front', fn: () => Shapes.order(true) }, { t: 'Send to back', ic: 'back', fn: () => Shapes.order(false) }, { t: 'Duplicate', ic: 'dup', fn: () => Shapes.duplicate() }].concat(s0.t === 'entity' && A.editER ? [{ t: 'Edit as code…', ic: 'edit', fn: () => A.editER() }] : [], [{ t: 'Reset look', ic: 'reset', fn: () => { Shapes.setStyle('reset'); T.tx.set(() => list.forEach(x => { for (const k of ['rot', 'flh', 'flv', 'blend', 'efx', 'radi', 'ts', 'fo', 'so', 'sp', 'cap', 'join', 'noFill', 'noStroke', 'fillOff', 'strokeOff']) delete x[k]; })); render(true); } }, { sep: true }, { t: 'Delete', ic: 'del', fn: () => { Shapes.del(); } }])))]);
    position(T); layout(T);
    const rounded = list.every(x => ['rect', 'round'].includes(x.t)), radOk = list.every(x => ['rect', 'round', 'note', 'entity', 'text', 'lifeline', 'poolh', 'poolv'].includes(x.t));
    appearance(T, { radius: radOk, corners: rounded, radDef: x => x.t === 'round' ? 14 : x.t === 'rect' ? 0 : 10 });
    if (fillSec(T, { has: x => !x.noFill, add: x => { delete x.noFill; }, remove: x => { x.noFill = true; }, get: x => ({ c: x.fill || P.fill, a: x.fo != null ? x.fo : 1, label: x.fill ? undefined : 'Theme' }), set: (x, c, a) => { x.fill = c; if (a < 1) x.fo = a; else delete x.fo; }, eye: { get: x => !x.fillOff, set: (x, v) => { if (v) delete x.fillOff; else x.fillOff = true; } } })) { /* one fill */ }
    if (fillSec(T, { title: 'Stroke', has: x => !x.noStroke && x.sw !== 0, add: x => { delete x.noStroke; if (x.sw === 0) x.sw = 1; }, remove: x => { x.noStroke = true; }, get: x => ({ c: x.stroke || P.stroke, a: x.so != null ? x.so : 1, label: x.stroke ? undefined : 'Theme' }), set: (x, c, a) => { x.stroke = c; if (a < 1) x.so = a; else delete x.so; }, eye: { get: x => !x.strokeOff, set: (x, v) => { if (v) delete x.strokeOff; else x.strokeOff = true; } } }))
      strokeExtra(T, { pos: { get: x => x.sp || 'center', set: (x, v) => { if (v === 'center') delete x.sp; else x.sp = v; } }, w: { get: x => x.sw != null ? x.sw : 1.5, set: (x, v) => { x.sw = v; } }, wStep: .5, dash: { get: x => x.dash, set: (x, v) => { if (v) x.dash = v; else delete x.dash; } }, cap: true });
    effects(T, ['drop', 'blur'], x => x.efx, (x, l) => { if (l) x.efx = l; else delete x.efx; });
    // the shape's text
    const P2 = { get: k => same(list, x => k === 'fs' ? (x.fs || 13) : k === 'fw' ? +((x.ts && x.ts.fw) || 400) : k === 'fi' ? !!(x.ts && x.ts.fi) : k === 'lh' ? ((x.ts && x.ts.lh) || 'auto') : (x.ts && x.ts[k] != null ? x.ts[k] : (k === 'ff' ? '' : k === 'ls' ? 0 : undefined))),
      set(k, v, live) { this.set2({ [k]: v }, live); },
      set2: (kv, live) => T.tx[live ? 'live' : 'set'](() => list.forEach(x => { for (const [k, v] of Object.entries(kv)) { if (k === 'fs') { x.fs = v; if (x.t === 'entity' && Shapes.fitEntity) Shapes.fitEntity(x); continue; } const t = x.ts || (x.ts = {}); if (v == null || v === '') delete t[k]; else t[k] = v; if (!Object.keys(t).length) delete x.ts; } })) };
    typography(P2, { taDef: 'center', vaDef: 'middle', justify: false, para: false });
    grid(h('div', 'fgl', 'Text colour'), h('span'));
    host.append(cr({ get: () => { const a = list.map(x => ({ c: x.tc || P.text, a: 1, label: x.tc ? undefined : 'Theme' })); return a.every(q => q.c === a[0].c) ? a[0] : null; }, set: (c, a, live) => T.tx[live ? 'live' : 'set'](() => list.forEach(x => { x.tc = c; })) }));
  }
  function linePane(c) {
    const T = shT([c]), P = Shapes.pal();
    top('Line', [ib('more', 'More', (e, b) => openMenu(b, [c.pts && c.pts.length ? { t: 'Remove the bends', ic: 'straight', fn: () => { T.tx.set(() => { delete c.pts; }); render(true); } } : null, (c.lt != null || c.lo) ? { t: 'Label back to the middle', ic: 'reset', fn: () => T.tx.set(() => { delete c.lt; delete c.lo; }) } : null, { t: 'Delete', ic: 'del', fn: () => Shapes.del() }].filter(Boolean)))]);
    sec('Path');
    grid(ig([['elbow', 'Elbow'], ['straight', 'Straight'], ['curve', 'Curved']].map(([k, t]) => ({ ic: k, title: t, on: () => (c.route || 'elbow') === k, fn: () => T.tx.set(() => { if (k === 'elbow') delete c.route; else c.route = k; }) }))), h('span'));
    sec('Stroke');
    host.append(cr({ get: () => ({ c: c.stroke || P.stroke, a: c.so != null ? c.so : 1, label: c.stroke ? undefined : 'Theme' }), set: (col, a, live) => T.tx[live ? 'live' : 'set'](() => { c.stroke = col; if (a < 1) c.so = a; else delete c.so; }) }));
    grid(h('div', 'fgl', 'Weight'), h('div', 'fgl', 'Style'));
    grid(nf({ icon: 'sw', min: .5, step: .5, get: () => c.sw || 1.5, set: (v, live) => T.tx[live ? 'live' : 'set'](() => { c.sw = v; }) }), ig([['solid', 'Solid'], ['dash', 'Dashed'], ['dot', 'Dotted']].map(([k, t]) => ({ ic: k, title: t, on: () => (c.dash || 'solid') === ({ solid: 'solid', dash: 'dashed', dot: 'dotted' })[k], fn: () => T.tx.set(() => { const v = ({ solid: null, dash: 'dashed', dot: 'dotted' })[k]; if (v) c.dash = v; else delete c.dash; }) }))));
    const ends = Object.entries(Shapes.ENDS);
    grid(h('div', 'fgl', 'Start'), h('div', 'fgl', 'End'));
    grid(dd(ends, () => c.sa || 'none', v => T.tx.set(() => { if (v === 'none') delete c.sa; else c.sa = v; })), dd(ends, () => c.ea || 'none', v => T.tx.set(() => { if (v === 'none') delete c.ea; else c.ea = v; })));
    sec('Label');
    const t = h('input', 'fgtext'); t.value = c.text || ''; t.placeholder = 'Text on the line'; t.spellcheck = false;
    t.oninput = () => T.tx.live(() => { if (t.value) c.text = t.value; else delete c.text; }); t.onchange = t.onblur = () => T.tx.done(); t.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') t.blur(); };
    full(t);
    grid(dd([['400', 'Regular'], ['600', 'Bold'], ['400i', 'Italic'], ['600i', 'Bold Italic']], () => (c.lb ? '600' : '400') + (c.li ? 'i' : ''), v => T.tx.set(() => { if (/^6/.test(v)) c.lb = true; else delete c.lb; if (/i$/.test(v)) c.li = true; else delete c.li; })), nf({ cls: 'fgsize', min: 4, get: () => c.lfs || 12, set: (v, live) => T.tx[live ? 'live' : 'set'](() => { c.lfs = v; }) }));
    host.append(cr({ get: () => ({ c: c.lc || P.text, a: 1, label: c.lc ? undefined : 'Theme' }), set: (col, a, live) => T.tx[live ? 'live' : 'set'](() => { c.lc = col; }) }));
    grid(ig([{ ic: 'fix', title: 'Box behind the label', on: () => c.lbg !== false, fn: () => T.tx.set(() => { if (c.lbg === false) delete c.lbg; else c.lbg = false; }) }]), h('span'));
  }
  // a mixed selection (ink, boxes and shapes chosen with Select)
  function groupPane() {
    const S0 = A.sel; if (!S0) return;
    const strokes = () => A.page.strokes.filter(s => A.sel && A.sel.ids.has(s.id)), objs = () => A.sel ? [...A.sel.objs] : [], shs = () => A.page.shapes.filter(s => A.sel && A.sel.shapes.has(s.id));
    let before = null;
    const snapO = () => objs().map(o => ({ o, v: JSON.stringify({ x: o.x, y: o.y, k: o.k, op: o.op }) }));
    const tx = mkTx(() => { before = { st: A.page.strokes, ob: snapO(), sh: Shapes.snap() }; const ids = A.sel.ids; A.page.strokes = A.page.strokes.map(s => ids.has(s.id) ? Object.assign({}, s, { pts: s.pts.slice(), bb: s.bb.slice() }) : s); },
      () => { const after = { st: A.page.strokes, ob: snapO(), sh: Shapes.snap() }; const put = q => () => { A.page.strokes = q.st; q.ob.forEach(r2 => { const v = JSON.parse(r2.v); for (const k of ['x', 'y', 'k', 'op']) { if (v[k] == null) delete r2.o[k]; else r2.o[k] = v[k]; } }); Shapes.put(q.sh); }; A.pushUndo(put(before), put(after)); A.dirty(); },
      () => { A.positionObjs(); objs().forEach(o => { const e = A.objEl(o.id); e && deco(o, e); }); A.invalidate(); });
    const bnd = () => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; const g = q => { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[2]); d = Math.max(d, q[3]); }; for (const s of strokes()) { const m = s.mw / 2; g([s.bb[0] - m, s.bb[1] - m, s.bb[2] + m, s.bb[3] + m]); } objs().forEach(o => g(A.objRect(o))); shs().forEach(s => g([s.x, s.y, s.x + s.w, s.y + s.h])); return [a, b, c, d]; };
    const mvS = (s, dx, dy) => { for (let i = 0; i < s.pts.length; i += 4) { s.pts[i] += dx; s.pts[i + 1] += dy; } Brush.bounds(s); };
    const its = [].concat(strokes().map(s => ({ b: () => { const t = A.page.strokes.find(x => x.id === s.id); const m = t.mw / 2; return [t.bb[0] - m, t.bb[1] - m, t.bb[2] + m, t.bb[3] + m]; }, mv: (dx, dy) => mvS(A.page.strokes.find(x => x.id === s.id), dx, dy) })), objs().map(o => ({ b: () => A.objRect(o), mv: (dx, dy) => { o.x += dx; o.y += dy; } })), shs().map(s => ({ b: () => { const t = A.page.shapes.find(x => x.id === s.id); return [t.x, t.y, t.x + t.w, t.y + t.h]; }, mv: (dx, dy) => { const t = A.page.shapes.find(x => x.id === s.id); t.x += dx; t.y += dy; } })));
    const T = { kind: 'group', list: [], tx };
    const n = its.length, onlyInk = !objs().length && !shs().length;
    top(onlyInk ? (n === 1 ? 'Ink stroke' : n + ' ink strokes') : n + ' items', [ib('link', 'Copy a link to the selection', () => A.Links && A.Links.copySel()), ib('more', 'More', (e, b) => openMenu(b, [{ t: 'Duplicate', ic: 'dup', fn: () => A.dupSel() }, { t: 'Delete', ic: 'del', fn: () => A.deleteSel() }]))]);
    sec('Position'); alignRows(T, its, () => n < 2);
    lab('Position');
    let o0 = null;   // scaling starts from the shapes as they were when the field was taken
    const scale = (fx, fy) => { const B = bnd(), ax = B[0], ay = B[1]; if (!o0) o0 = { st: new Map(strokes().map(s => [s.id, s.pts.slice()])), ob: new Map(objs().map(o => [o.id, { x: o.x, y: o.y, k: o.k }])), sh: new Map(shs().map(s => [s.id, { x: s.x, y: s.y, w: s.w, h: s.h, k: s.k }])), B }; const B0 = o0.B, f = Math.sqrt(Math.abs(fx * fy)); for (const s of strokes()) { const p0 = o0.st.get(s.id); if (!p0) continue; for (let i = 0; i < s.pts.length; i += 4) { s.pts[i] = B0[0] + (p0[i] - B0[0]) * fx; s.pts[i + 1] = B0[1] + (p0[i + 1] - B0[1]) * fy; s.pts[i + 2] = p0[i + 2] * f; } Brush.bounds(s); } for (const o of objs()) { const q = o0.ob.get(o.id); if (!q) continue; o.x = B0[0] + (q.x - B0[0]) * fx; o.y = B0[1] + (q.y - B0[1]) * fy; o.k = q.k * f; } for (const s of shs()) { const q = o0.sh.get(s.id); if (!q) continue; s.x = B0[0] + (q.x - B0[0]) * fx; s.y = B0[1] + (q.y - B0[1]) * fy; s.w = q.w * fx; s.h = q.h * fy; s.k = q.k * f; } void ax; void ay; };
    const gl = { on: true };
    grid(nf({ label: 'X', get: () => +bnd()[0].toFixed(2), set: (v, live) => tx[live ? 'live' : 'set'](() => { const d = v - bnd()[0]; its.forEach(i => i.mv(d, 0)); }) }), nf({ label: 'Y', get: () => +bnd()[1].toFixed(2), set: (v, live) => tx[live ? 'live' : 'set'](() => { const d = v - bnd()[1]; its.forEach(i => i.mv(0, d)); }) }));
    sec('Layout'); lab('Dimensions');
    const W0 = () => { const B = o0 ? o0.B : bnd(); return [B[2] - B[0], B[3] - B[1]]; };
    grid(nf({ label: 'W', min: 1, get: () => +(bnd()[2] - bnd()[0]).toFixed(2), set: (v, live) => { tx.live(() => { const [w, hh] = W0(), fx = v / w; scale(fx, gl.on ? fx : 1); void hh; }); if (!live) { tx.done(); o0 = null; } } }),
      nf({ label: 'H', min: 1, get: () => +(bnd()[3] - bnd()[1]).toFixed(2), set: (v, live) => { tx.live(() => { const [w, hh] = W0(), fy = v / hh; scale(gl.on ? fy : 1, fy); void w; }); if (!live) { tx.done(); o0 = null; } } }),
      ib(() => gl.on ? 'ratioOn' : 'ratio', 'Constrain proportions', () => { gl.on = !gl.on; }, () => gl.on));
    if (strokes().length) {
      sec('Ink');
      host.append(cr({ get: () => { const a = strokes().map(s => s.c); return a.every(c => c === a[0]) ? { c: hex6(a[0]) || '#000000', a: 1 } : null; }, set: (c, a, live) => tx[live ? 'live' : 'set'](() => strokes().forEach(s => { s.c = c; })) }));
      let w0 = null; grid(h('div', 'fgl', 'Weight'), h('span'));
      grid(nf({ icon: 'sw', suffix: '%', min: 5, max: 2000, dec: 0, title: 'Stroke thickness compared with now', base: 100, get: () => 100, set: (v, live) => { tx.live(() => { if (!w0) w0 = new Map(strokes().map(s => [s.id, s.pts.filter((_, i) => i % 4 === 2)])); for (const s of strokes()) { const ws = w0.get(s.id); if (!ws) continue; for (let i = 2, j = 0; i < s.pts.length; i += 4, j++) s.pts[i] = ws[j] * v / 100; Brush.bounds(s); } }); if (!live) { tx.done(); w0 = null; } } }), h('span'));
    }
    if (objs().length) {
      sec('Appearance'); grid(h('div', 'fgl', 'Opacity of boxes'), h('span'));
      grid(nf({ icon: 'op', suffix: '%', min: 0, max: 100, dec: 0, get: () => same(objs(), o => Math.round((o.op != null ? o.op : 1) * 100)), set: (v, live) => tx[live ? 'live' : 'set'](() => objs().forEach(o => { if (v >= 100) delete o.op; else o.op = v / 100; })) }), h('span'));
    }
  }

  // ---------- which pane to show ----------
  const editing = () => { const a = document.activeElement, b = a && a.closest && a.closest('.obj.text > .body'); if (b) return b; if (saved && saved.body.isConnected && (el.contains(document.activeElement) || (menu && menu.el.contains(document.activeElement)))) return saved.body; return null; };
  function what() {
    if (!A.page || !A.tree) return null; const mode = A.tree.settings.ctxPane || 'auto'; if (mode === 'off') return null;
    if (A.sel && A.tool === 'lasso') { const s = A.sel, n = s.ids.size + s.objs.size + s.shapes.size; if (n === 1 && s.objs.size === 1) { const o = [...s.objs][0]; return byObj(o, 'g'); } if (n) return { k: 'grp:' + [...s.ids, ...[...s.objs].map(o => o.id), ...s.shapes].join(','), draw: groupPane }; }
    if (A.selObj) return byObj(A.selObj, '');
    const b = editing(); if (b) { const oe = b.closest('.obj[data-id]'), o = oe && A.page.objs.find(x => x.id === oe.dataset.id); if (o) return byObj(o, 'e'); }
    if (A.tool === 'shape') { const cur = Shapes.current(); if (cur.conn) return { k: 'line:' + cur.conn.id, draw: () => linePane(cur.conn) }; const list = Shapes.selected(); if (list.length) return { k: 'shape:' + list.map(s => s.id).join(','), draw: () => shapePane(list) }; }
    return null;
  }
  const byObj = (o, p) => ({ k: 'obj:' + p + o.id, draw: () => o.type === 'text' ? textPane(o) : o.type === 'image' ? picPane(o) : boxPane(o) });
  let tmr = 0;
  function render(force) {
    if (!made || (A.Split && A.Split.activeOther && A.Split.activeOther())) return;
    if (!force && el.offsetParent && ((el.contains(document.activeElement) && document.activeElement !== el) || (menu && menu.el.contains(document.activeElement)) || document.body.classList.contains('fgscrub'))) return sync();   // keep the pane while you type in it
    let w = null; try { w = what(); } catch (e) { console.error('Properties:', e); }
    const k = w ? w.k : ''; if (k === key && !force) return sync(); key = k;
    A.Panes.avail('ctx', !!w); if (!w) return;   // its tab is there only while something it can edit is selected; it opens only when you click the tab
    const sc = el.scrollTop; closeMenu(); el.innerHTML = ''; binds = []; host = el;
    const pt = el.closest('.pane'), tt = pt && pt.querySelector('.ptitle'); if (tt) tt.textContent = 'Properties';
    try { w.draw(); } catch (e) { console.error(e); el.append(h('div', 'fgnote', 'These properties could not be shown.')); }
    el.scrollTop = sc;
  }
  function sync() { for (const f of binds) try { f(); } catch (e) { } }
  const later = () => { clearTimeout(tmr); tmr = setTimeout(() => render(), 60); };
  A.onObjSel = later;
  const oss = A.onShapeSel; A.onShapeSel = () => { oss && oss(); later(); };
  const stl = A.setTool; A.setTool = x => { const rr = stl(x); later(); return rr; };
  const opened = A.onOpen; A.onOpen = () => { opened && opened(); key = '?'; later(); setTimeout(A.ctxDecoAll, 0); };
  addEventListener('pointerup', () => { if (!document.pointerLockElement) document.body.classList.remove('fgscrub'); later(); }, true);
  document.addEventListener('focusin', e => { if (e.target.closest && e.target.closest('.obj.text > .body')) later(); });
  document.addEventListener('selectionchange', () => { if (key.startsWith('obj:')) { clearTimeout(tmr); tmr = setTimeout(() => render(), 120); } });
  addEventListener('keyup', e => { if (e.key === 'Escape' || e.key === 'Delete' || e.key === 'Backspace' || (e.ctrlKey && /^[zy]$/i.test(e.key))) { key = '?'; later(); } else if (/^Arrow/.test(e.key)) later(); }, true);
  // Shift+H / Shift+V flip the selected box or shapes, like Figma
  addEventListener('keydown', e => {
    if (!e.shiftKey || e.ctrlKey || e.altKey || !/^[hv]$/i.test(e.key)) return; const a = document.activeElement; if (a && (a.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(a.tagName))) return;
    const v = /v/i.test(e.key);
    if (A.selObj) { const o = A.selObj, T = objT([o]), k = v ? 'fv' : 'fh'; T.tx.set(() => { if (o[k]) delete o[k]; else o[k] = true; }); e.preventDefault(); sync(); }
    else if (A.tool === 'shape' && Shapes.selected().length) { const L = Shapes.selected(), T = shT(L), k = v ? 'flv' : 'flh'; T.tx.set(() => L.forEach(x => { if (x[k]) delete x[k]; else x[k] = true; })); e.preventDefault(); sync(); }
  }, true);
  const ready = A.onReady; A.onReady = () => {
    try { ready && ready(); } catch (e) { console.error(e); }
    if (made) return;
    A.Panes.add('ctx', { title: 'Properties', short: 'Props', temp: true, mode: 'right', w: 288, h: 520, shown: true, pin: false }, el); A.Panes.avail('ctx', false); made = true;
    if (!A.tree.settings.ctxTucked) { A.tree.settings.ctxTucked = 1; A.Panes.set('ctx', { shown: true, pin: false }); }   // once: start tucked away as a tab (earlier versions pinned it open)
    const s = $('#setCtx'); if (s) { s.value = A.tree.settings.ctxPane || 'auto'; s.onchange = () => { A.tree.settings.ctxPane = s.value; A.dirty(); key = '?'; render(); }; }
    setTimeout(A.ctxDecoAll, 0); later();
  };
  A.ctxPane = { refresh: () => { key = '?'; render(); }, sync };
})();
