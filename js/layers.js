// The Layers panel: add, delete, rename, reorder, hide, lock and fade the layers of the current page.
(() => {
  const A = App, st = () => A.tree.settings;
  const SVG = {
    eye: '<svg viewBox="0 0 20 20"><path d="M1.5 10S4.5 4 10 4s8.5 6 8.5 6-3 6-8.5 6-8.5-6-8.5-6z"/><circle cx="10" cy="10" r="2.6"/></svg>',
    eyeOff: '<svg viewBox="0 0 20 20"><path d="M3 3l14 14M8.3 4.3A8 8 0 0110 4c5.5 0 8.5 6 8.5 6a14 14 0 01-2.4 3.1M5.2 5.9A14 14 0 001.5 10s3 6 8.5 6a8 8 0 003.7-.9"/></svg>',
    lock: '<svg viewBox="0 0 20 20"><rect x="4.5" y="9" width="11" height="8" rx="1.5"/><path d="M7 9V6.5a3 3 0 016 0V9"/></svg>',
    unlock: '<svg viewBox="0 0 20 20"><rect x="4.5" y="9" width="11" height="8" rx="1.5"/><path d="M7 9V6.5a3 3 0 015.8-1"/></svg>',
    add: '<svg viewBox="0 0 20 20"><path d="M10 4v12M4 10h12"/></svg>',
    dup: '<svg viewBox="0 0 20 20"><rect x="6.5" y="6.5" width="10" height="10" rx="1.5"/><path d="M13.5 4.5v-1h-10v10h1"/></svg>',
    merge: '<svg viewBox="0 0 20 20"><path d="M10 3v10M6 9l4 4 4-4M4 17h12"/></svg>',
    del: '<svg viewBox="0 0 20 20"><path d="M4 6h12M8 6V4h4v2M6 6l1 11h6l1-11"/></svg>'
  };
  const el = A.layersEl = document.createElement('div'); el.id = 'lyPanel'; el.hidden = true;   // shown inside its pane (panes.js)
  const vis = () => A.Panes && A.Panes.visible('layers');
  let dragId = null;

  function render() {
    if (!vis() || !A.page) return;
    const real = el, el2 = document.createElement('div');   // built aside, then only the differences are applied (no flicker)
    const L = A.Ly.list(), cur = A.Ly.cur();
    el2.innerHTML = '<div class="lylist"></div><div class="lyop"><span>Opacity</span><input type="range" min="5" max="100" step="5"><output></output></div><div class="lyfoot"></div>';
    const list = el2.querySelector('.lylist');
    for (const l of L.slice().reverse()) {   // the top layer is listed first, as in drawing apps
      const r = document.createElement('div'); r.className = 'lyrow' + (l.id === cur.id ? ' on' : '') + (l.hidden ? ' off' : ''); r.draggable = true; r.dataset.id = l.id;
      const eye = document.createElement('button'), lock = document.createElement('button'), nm = document.createElement('span'), n = document.createElement('small');
      eye.innerHTML = l.hidden ? SVG.eyeOff : SVG.eye; eye.title = l.hidden ? 'Show this layer' : 'Hide this layer'; eye.onclick = e => { e.stopPropagation(); A.Ly.set(l.id, { hidden: !l.hidden }); };
      lock.innerHTML = l.locked ? SVG.lock : SVG.unlock; lock.title = l.locked ? 'Unlock this layer' : 'Lock this layer so nothing on it can be changed'; if (l.locked) lock.className = 'on';
      lock.onclick = e => { e.stopPropagation(); A.Ly.set(l.id, { locked: !l.locked }); };
      nm.className = 'nm'; nm.textContent = l.name; n.textContent = A.Ly.count(l.id) || '';
      r.append(eye, lock, nm, n);
      r.onclick = () => A.Ly.use(l.id);
      r.ondblclick = e => rename(l, e.currentTarget.querySelector('.nm'));
      r.oncontextmenu = e => { e.preventDefault(); A.Ly.use(l.id); A.menu(e.clientX, e.clientY, [{ head: l.name }, ['Rename', () => rename(l, el2.querySelector('.lyrow.on .nm'))], ['Duplicate', () => A.Ly.dup(l.id)], ['Merge down', () => A.Ly.mergeDown(l.id)], [l.hidden ? 'Show' : 'Hide', () => A.Ly.set(l.id, { hidden: !l.hidden })], [l.locked ? 'Unlock' : 'Lock', () => A.Ly.set(l.id, { locked: !l.locked })], null, ['Delete', () => A.Ly.del(l.id)]]); };
      r.ondragstart = e => { dragId = l.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', l.id); };
      r.ondragover = e => { if (!dragId || dragId === l.id) return; e.preventDefault(); const r = e.currentTarget, b = r.getBoundingClientRect(); real.querySelectorAll('.dzt,.dzb').forEach(x => x.classList.remove('dzt', 'dzb')); r.classList.add(e.clientY < b.top + b.height / 2 ? 'dzt' : 'dzb'); };
      r.ondrop = e => {
        e.preventDefault(); if (!dragId) return; const above = e.currentTarget.classList.contains('dzt'), Ls = A.Ly.list(), from = Ls.findIndex(x => x.id === dragId);
        let to = Ls.findIndex(x => x.id === l.id) + (above ? 1 : 0); if (from < to) to--;   // the list is shown top-first, the data is bottom-first
        dragId = null; A.Ly.move(Ls[from].id, to);
      };
      r.ondragend = () => { dragId = null; real.querySelectorAll('.dzt,.dzb').forEach(x => x.classList.remove('dzt', 'dzb')); };
      list.append(r);
    }
    const op = el2.querySelector('.lyop input'), out = el2.querySelector('.lyop output'), v = Math.round((cur.op == null ? 1 : cur.op) * 100);
    op.value = v; out.textContent = v + '%';
    op.oninput = e => { const op = e.target, out = real.querySelector('.lyop output'); out.textContent = op.value + '%'; const d = document.querySelector('.lyr[data-ly="' + cur.id + '"]'); if (d) d.style.opacity = op.value >= 100 ? '' : op.value / 100; };
    op.onchange = e => A.Ly.set(cur.id, { op: +e.target.value / 100 });
    const foot = el2.querySelector('.lyfoot'), btn = (ic, t, fn) => { const b = document.createElement('button'); b.innerHTML = SVG[ic]; b.title = t; b.onclick = fn; foot.append(b); };
    btn('add', 'New layer', () => A.Ly.add()); btn('dup', 'Duplicate this layer', () => A.Ly.dup(cur.id)); btn('merge', 'Merge into the layer below', () => A.Ly.mergeDown(cur.id)); btn('del', 'Delete this layer', () => A.Ly.del(cur.id));
    if (real.querySelector('.ren')) return;   // a name is being typed
    window.inkMorph(real, el2);
  }
  function rename(l, nm) {
    if (!nm) return; const inp = document.createElement('input'); inp.className = 'ren'; inp.value = l.name; nm.replaceWith(inp); inp.focus(); inp.select(); let fin = false;
    const done = ok => { if (fin) return; fin = true; const v = inp.value.trim(); if (ok && v) A.Ly.rename(l.id, v); render(); };
    inp.onblur = () => done(true); inp.onclick = e => e.stopPropagation(); inp.ondblclick = e => e.stopPropagation();
    inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); };
  }
  function toggle(on) { A.Panes.toggle('layers', on); }
  A.toggleLayers = toggle;
  A.onLayers = () => render();
  let tick = 0; const dirty = A.dirty; A.dirty = () => { dirty(); if (vis()) { clearTimeout(tick); tick = setTimeout(() => { if (!el.querySelector('.ren') && !el.matches(':active')) render(); }, 250); } };   // keep the item counts current
  (A.paneHooks = A.paneHooks || []).push(() => { if (vis()) render(); });
  A.layersReady = () => { };
})();
