// Shared controls. Every drop-down list in the app opens as InkNote's own list (rounded, animated, in the app's colours)
// instead of the system one. Mouse, pen and touch open it; so do Space, Enter and the arrow keys. Type a letter to jump.
(() => {
  const A = new Proxy({}, { get: (t, k) => window.App && App[k] }); let pop = null, sel = null, cur = -1, typed = '', typedT = 0;
  const ok = s => s && s.tagName === 'SELECT' && !s.multiple && !(s.size > 1) && !s.disabled;
  function close(focus) { if (!pop) return; const p = pop, s = sel; pop = null; sel = null; s.classList.remove('open'); removeEventListener('pointerdown', out, true); removeEventListener('wheel', wheel, true); removeEventListener('resize', closeNow); A.gone ? A.gone(p, 'out-pop', () => p.remove()) : p.remove(); if (focus) try { s.focus({ preventScroll: true }); } catch (e) { } }
  const closeNow = () => close();
  const out = e => { if (pop && !pop.contains(e.target) && e.target !== sel) close(); };
  const wheel = e => { if (pop && !pop.contains(e.target)) close(); };
  function mark(i, scroll) { const rows = [...pop.children]; cur = Math.max(0, Math.min(rows.length - 1, i)); rows.forEach((r, k) => r.classList.toggle('on', k === cur)); if (scroll && rows[cur]) rows[cur].scrollIntoView({ block: 'nearest' }); }
  function pick(i) { const s = sel, o = s.options[i]; if (!o || o.disabled) return; const ch = s.selectedIndex !== i; close(true); if (ch) { s.selectedIndex = i; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); } }
  function open(s) {
    if (pop) { const same = sel === s; close(); if (same) return; }
    sel = s; pop = document.createElement('div'); pop.className = 'selpop'; s.classList.add('open');
    [...s.options].forEach((o, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'selopt' + (i === s.selectedIndex ? ' cur' : ''); b.disabled = o.disabled; b.innerHTML = '<span></span><svg viewBox="0 0 20 20"><path d="M4.5 10.5l3.5 3.5 7.5-8"/></svg>'; b.firstChild.textContent = o.textContent; if (s.id === 'fFont') b.style.fontFamily = o.value; b.onpointermove = () => { if (cur !== i) mark(i); }; b.onclick = () => pick(i); b.onmousedown = e => e.preventDefault(); pop.append(b); });
    document.body.append(pop);
    const r = s.getBoundingClientRect(), w = Math.max(r.width, Math.min(pop.offsetWidth, 360)), h = pop.offsetHeight, below = innerHeight - r.bottom - 10, above = r.top - 10, up = h > below && above > below;
    pop.style.minWidth = w + 'px'; pop.style.maxHeight = Math.max(120, Math.min(360, up ? above : below)) + 'px';
    pop.style.left = Math.max(8, Math.min(innerWidth - pop.offsetWidth - 8, r.left)) + 'px';
    if (up) { pop.style.bottom = innerHeight - r.top + 4 + 'px'; pop.classList.add('up'); } else pop.style.top = r.bottom + 4 + 'px';
    mark(Math.max(0, s.selectedIndex), true);
    setTimeout(() => { addEventListener('pointerdown', out, true); addEventListener('wheel', wheel, true); addEventListener('resize', closeNow); });
  }
  // ---------- lists with two or three short choices show every choice at once (a segmented control) ----------
  const fits = s => { const n = s.options.length, len = [...s.options].reduce((a, o) => a + o.textContent.trim().length, 0); return n >= 2 && n <= 4 && len <= 24 && !s.dataset.list && s.closest('.rbwrap,.snappop,.dpop,.dcard,#brushPanel') && !s.closest('[hidden]') && s.parentNode.querySelectorAll('select').length === 1; };
  const sig = s => [...s.options].map(o => o.value + '=' + o.textContent).join('|');
  function build(s) {
    const g = document.createElement('div'); g.className = 'seg'; g.title = s.title || ''; g.innerHTML = '<i class="segthumb"></i>';
    [...s.options].forEach((o, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = o.textContent.trim(); b.onmousedown = e => e.preventDefault(); b.onclick = () => { if (s.selectedIndex === i) return; s.selectedIndex = i; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); sync(s); }; g.append(b); });
    s.classList.add('segd'); s._seg = g; s._sig = sig(s); s.after(g); s._at = -1; sync(s);
  }
  function sync(s) { const g = s._seg; if (!g) return; const bs = [...g.querySelectorAll('button')], b = bs[s.selectedIndex]; if (!b || !g.offsetWidth) return; const key = s.selectedIndex + ':' + b.offsetLeft + ':' + b.offsetWidth; if (s._at === key) return; const first = s._at === -1; s._at = key; bs.forEach((x, i) => x.classList.toggle('on', i === s.selectedIndex)); const t = g.firstChild; if (first) t.style.transition = 'none'; t.style.width = b.offsetWidth + 'px'; t.style.transform = 'translateX(' + b.offsetLeft + 'px)'; if (first) { void t.offsetWidth; t.style.transition = ''; } }
  function unbuild(s) { s._seg && s._seg.remove(); s._seg = null; s.classList.remove('segd'); }
  const scan = () => {
    for (const s of document.querySelectorAll('.rbwrap select, .snappop select, .dpop select, .dcard select, #brushPanel select')) {
      if (s._seg) { if (s._sig !== sig(s) || !s._seg.isConnected) { unbuild(s); if (fits(s)) build(s); } else sync(s); }
      else if (fits(s)) build(s);
    }
  };
  setInterval(scan, 500);
  // new lists are turned into their final look before they are first painted, so the plain list never flashes
  let scanQ = false; new MutationObserver(list => { if (scanQ) return; if (!list.some(m => m.type === 'attributes' || [...m.addedNodes].some(n => n.nodeType === 1 && !n.classList.contains('seg') && (n.tagName === 'SELECT' || n.querySelector('select'))))) return; scanQ = true; queueMicrotask(() => { scanQ = false; try { scan(); } catch (e) { } }); }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('change', e => { if (e.target._seg) sync(e.target); }, true);
  // ---------- sliders: click the number beside one to type the exact value ----------
  const rangeOf = o => { let r = o.previousElementSibling; if (!(r && r.type === 'range')) r = o.parentNode && o.parentNode.querySelector('input[type=range]'); return r && r.type === 'range' ? r : null; };
  document.addEventListener('click', e => {
    const o = e.target.closest && e.target.closest('output'); if (!o || o.querySelector('input')) return; const r = rangeOf(o); if (!r || r.disabled) return;
    e.preventDefault(); e.stopPropagation(); const was = o.textContent, unit = (was.match(/[^\d.\-\s][^\d]*$/) || [''])[0].trim(), i = document.createElement('input'); i.type = 'number'; i.className = 'outnum'; i.min = r.min; i.max = r.max; i.step = r.step || 1; i.value = r.value;
    o.textContent = ''; o.append(i); i.focus(); i.select(); let done = false;
    const end = keep => { if (done) return; done = true; const v = parseFloat(i.value); i.remove(); o.textContent = was; if (keep && !isNaN(v)) { r.value = Math.max(+r.min, Math.min(+r.max, v)); r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); } };
    i.onkeydown = ev => { ev.stopPropagation(); if (ev.key === 'Enter') { ev.preventDefault(); end(true); } else if (ev.key === 'Escape') { ev.preventDefault(); end(false); } }; i.onblur = () => end(true); i.onpointerdown = ev => ev.stopPropagation(); i.onclick = ev => ev.stopPropagation();
  }, true);
  setInterval(() => { for (const o of document.querySelectorAll('output:not(.typ)')) if (rangeOf(o)) { o.classList.add('typ'); if (!o.title) o.title = 'Click to type an exact value'; } }, 700);

  // loaded first, so this runs before any "clicked outside" handler: a click in the list never closes the pane or card it belongs to
  addEventListener('pointerdown', e => { if (pop && pop.contains(e.target)) e.stopImmediatePropagation(); }, true);
  document.addEventListener('mousedown', e => { const s = e.target.closest && e.target.closest('select'); if (!ok(s)) return; e.preventDefault(); try { s.focus({ preventScroll: true }); } catch (_) { } open(s); }, true);
  document.addEventListener('keydown', e => {
    if (pop) {
      const k = e.key, n = pop.children.length; e.stopPropagation();
      if (k === 'ArrowDown') { e.preventDefault(); mark(cur + 1, true); } else if (k === 'ArrowUp') { e.preventDefault(); mark(cur - 1, true); }
      else if (k === 'Home') { e.preventDefault(); mark(0, true); } else if (k === 'End') { e.preventDefault(); mark(n - 1, true); }
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); pick(cur); } else if (k === 'Escape' || k === 'Tab') { e.preventDefault(); close(true); }
      else if (k.length === 1) { typed += k.toLowerCase(); clearTimeout(typedT); typedT = setTimeout(() => typed = '', 600); const i = [...sel.options].findIndex(o => o.textContent.trim().toLowerCase().startsWith(typed)); if (i >= 0) mark(i, true); }
      return;
    }
    const s = e.target; if (!ok(s)) return;
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); open(s); }
  }, true);
})();
// Morph: brings an element in line with a freshly built copy of itself, changing only what differs, so a pane that
// redraws its list keeps its rows, scroll, focus and sliders instead of flickering. Handlers set as on… properties are
// carried over; the ruler sliders and segmented controls the app adds stay where they are.
window.inkMorph = (() => {
  const GEN = n => n.nodeType === 1 && (n.classList.contains('rsl') || n.classList.contains('seg'));
  const ON = ['onclick', 'ondblclick', 'oncontextmenu', 'onpointerdown', 'onpointerup', 'onmousedown', 'onkeydown', 'oninput', 'onchange', 'onblur', 'onfocus', 'ondragstart', 'ondragover', 'ondragleave', 'ondrop', 'ondragend', 'onwheel'];
  function patch(o, n) {
    if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName) { o.replaceWith(n); return n; }
    if (o.nodeType === 3 || o.nodeType === 8) { if (o.data !== n.data) o.data = n.data; return o; }
    for (const a of [...o.attributes]) if (!n.hasAttribute(a.name) && !(a.name === 'class' && 0)) { if (a.name === 'class' && /\b(rsl-src|segd|rsl-out|open)\b/.test(a.value)) continue; o.removeAttribute(a.name); }
    for (const a of [...n.attributes]) { let v = a.value; if (a.name === 'class') { const keep = (o.getAttribute('class') || '').split(/\s+/).filter(c => /^(rsl-src|segd|rsl-out)$/.test(c)); v = [v, ...keep].join(' ').trim(); } if (o.getAttribute(a.name) !== v) o.setAttribute(a.name, v); }
    for (const k of ON) if (o[k] !== n[k]) o[k] = n[k];
    if ((o.tagName === 'INPUT' || o.tagName === 'SELECT' || o.tagName === 'TEXTAREA') && document.activeElement !== o) { if (o.type === 'checkbox' || o.type === 'radio') o.checked = n.checked; else if (o.value !== n.value) { o.value = n.value; if (o._rsl) o._rsl.show(); } }
    if (o.tagName === 'SELECT' && o._seg && o._sync) o._sync();
    kids(o, n); return o;
  }
  function kids(o, n) {
    const oc = [...o.childNodes].filter(x => !GEN(x)), nc = [...n.childNodes];
    for (let i = 0; i < nc.length; i++) { if (i < oc.length) patch(oc[i], nc[i]); else o.append(nc[i]); }
    for (let i = nc.length; i < oc.length; i++) { const x = oc[i]; if (x.tagName === 'INPUT' && x._rsl) x._rsl.el.remove(); if (x._seg) x._seg.remove(); x.remove(); }
  }
  return (target, fresh) => kids(target, fresh);
})();
