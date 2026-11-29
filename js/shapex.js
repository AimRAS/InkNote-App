// More for shapes: border and corner details, your own default look, your own ready-made shapes, and saved canvas layouts.
(() => {
  const A = App, $ = s => document.querySelector(s), st = () => A.tree.settings, S = Shapes;
  // a small box that asks for a name
  A.askName = (title, def, cb) => {
    document.querySelectorAll('.askname').forEach(x => x.remove());
    const d = document.createElement('div'); d.className = 'dpop askname'; d.innerHTML = '<b></b><input type="text" maxlength="40"><div class="row"><button class="tbtn" data-k="no">Cancel</button><button class="tbtn pri" data-k="ok">Save</button></div>';
    d.firstChild.textContent = title; document.body.append(d); const i = d.querySelector('input'); i.value = def || ''; setTimeout(() => { i.focus(); i.select(); }, 20);
    const done = ok => { const v = i.value.trim(); d.remove(); if (ok && v) cb(v); };
    i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); };
    d.onclick = e => { const k = e.target.dataset.k; if (k) done(k === 'ok'); }; d.onpointerdown = e => e.stopPropagation();
  };

  // ---------- the look of the selected shapes ----------
  const rng = (id, key, fmt, conv) => { const r = $('#' + id), o = r.nextElementSibling; r.oninput = () => { o.textContent = fmt(+r.value); }; r.onchange = () => S.setStyle(key, conv ? conv(+r.value) : +r.value); return v => { r.value = v; o.textContent = fmt(+r.value); }; };
  const setBw = rng('sBw', 'sw', v => v + ' px'), setRad = rng('sRad', 'rad', v => v + ' px'), setOp = rng('sOp', 'op', v => v + '%', v => v / 100);
  $('#sDash').onchange = e => S.setStyle('sdash', e.target.value);
  $('#sNoFill').onclick = () => S.setStyle('fill', 'transparent');
  A.shapeDefault = () => { const o = S.styleOf(); if (!o) return A.toast('Select a shape first'); st().shapeDef = o; A.dirty(); A.toast('New shapes will start with this look'); };
  $('#sSetDef').onclick = A.shapeDefault;
  const hex = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c : null;
  const prev = A.onShapeSel; A.onShapeSel = () => {
    prev && prev(); const o = S.styleOf(); if (!o) return;
    setBw(o.sw || 1.5); setRad(o.rad != null ? o.rad : 10); setOp(Math.round((o.op != null ? o.op : 1) * 100)); $('#sDash').value = o.dash || 'solid';
    if (hex(o.fill)) $('#sFill').value = o.fill; if (hex(o.stroke)) $('#sStroke').value = o.stroke; if (hex(o.tc)) $('#sText').value = o.tc;
  };

  // ---------- my shapes ----------
  const mine = () => st().shapePresets || (st().shapePresets = []);
  function drawMine() {
    const box = $('#myShapes'); box.innerHTML = ''; box.hidden = !mine().length;
    mine().forEach((p, i) => {
      const b = document.createElement('button'); b.className = 'myshp'; b.title = p.name + ': drag it onto the page, or click to add it in the middle. Right-click to rename or remove.';
      const cv = document.createElement('canvas'); cv.width = 88; cv.height = 60; b.append(cv); const n = document.createElement('span'); n.textContent = p.name; b.append(n);
      try { S.drawPreset(cv, p); } catch (e) { }
      b._preset = p; b.onclick = () => S.addPreset(p);
      b.oncontextmenu = e => { e.preventDefault(); A.menu(e.clientX, e.clientY, [['Rename…', () => A.askName('Rename shape', p.name, v => { p.name = v; A.dirty(); drawMine(); })], ['Remove', () => { mine().splice(i, 1); A.dirty(); drawMine(); }]]); };
      box.append(b);
    });
  }
  A.saveMyShape = () => { const p = S.presetOf(); if (!p) return A.toast('Select the shapes to save first'); A.askName('Name this shape', 'My shape ' + (mine().length + 1), v => { p.name = v; mine().push(p); A.dirty(); drawMine(); A.toast('Saved. It is under Shapes in the Diagram pane.'); }); };
  $('#sSaveMine').onclick = A.saveMyShape;

  // ---------- drag a shape out of the pane ----------
  // Press a shape (or one of your own) and drag: the real shape, at the size it will have, follows the pointer and lands
  // exactly where you let go. A plain click still arms "draw it by dragging on the page"; a double-click drops one in the middle.
  function dragOut(e) {
    const b = e.target.closest('.shp[data-shape], .myshp'); if (!b || e.button) return;
    const x0 = e.clientX, y0 = e.clientY, vp = $('#viewport'); let g = null, p = null, over = false;
    const inVp = ev => { const r = vp.getBoundingClientRect(), el = document.elementFromPoint(ev.clientX, ev.clientY); return ev.clientX > r.left && ev.clientX < r.right && ev.clientY > r.top && ev.clientY < r.bottom && !!el && vp.contains(el); };
    const place = ev => { g.cv.style.left = ev.clientX - g.w / 2 - g.pad + 'px'; g.cv.style.top = ev.clientY - g.h / 2 - g.pad + 'px'; const o = inVp(ev); if (o !== over) { over = o; g.cv.classList.toggle('over', o); } };
    const mv = ev => {
      if (!g) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
        A.armShape && A.armShape(null); p = b._preset || S.oneOf(b.dataset.shape); g = S.ghost(p); g.cv.className = 'shghost'; document.body.append(g.cv); document.body.classList.add('shdrag'); b.classList.add('lift');
        const r = b.getBoundingClientRect(); g.cv.style.transformOrigin = '50% 50%'; place(ev); g.cv.animate([{ transform: 'translate(' + (r.left + r.width / 2 - ev.clientX) + 'px,' + (r.top + r.height / 2 - ev.clientY) + 'px) scale(.2)', opacity: .3 }, {}], { duration: st().motion === 'off' ? 0 : 200, easing: 'cubic-bezier(.2,.9,.3,1.2)' });
      }
      ev.preventDefault(); place(ev);
    };
    const up = ev => {
      removeEventListener('pointermove', mv, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); if (!g) return;
      document.body.classList.remove('shdrag'); b.classList.remove('lift'); const cv = g.cv, fast = st().motion === 'off';
      const h = c => { c.stopPropagation(); c.preventDefault(); }; addEventListener('click', h, true); setTimeout(() => removeEventListener('click', h, true), 60);   // letting go is not a click on the button
      if (ev.type === 'pointerup' && inVp(ev)) {
        const r = vp.getBoundingClientRect(); S.addPreset(p, ev.clientX - g.w / 2 - r.left, ev.clientY - g.h / 2 - r.top);
        cv.animate([{ transform: 'scale(1.06)', opacity: 1 }, { transform: 'scale(1)', opacity: 0 }], { duration: fast ? 0 : 220, easing: 'ease-out' }).onfinish = () => cv.remove();
      } else { const r = b.getBoundingClientRect(), c = cv.getBoundingClientRect(); cv.animate([{}, { transform: 'translate(' + (r.left + r.width / 2 - c.left - c.width / 2) + 'px,' + (r.top + r.height / 2 - c.top - c.height / 2) + 'px) scale(.15)', opacity: 0 }], { duration: fast ? 0 : 220, easing: 'ease-in' }).onfinish = () => cv.remove(); }
    };
    addEventListener('pointermove', mv, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
  }
  $('#shapePal').addEventListener('pointerdown', dragOut); $('#myShapes').addEventListener('pointerdown', dragOut);

  // ---------- pen speed check: what this PC is doing for the pen ----------
  $('#penCheck').onclick = () => {
    document.querySelectorAll('.pencheck').forEach(x => x.remove()); const d = document.createElement('div'); d.className = 'dpop pencheck'; d.innerHTML = '<b>Pen speed check</b><div class="body">Measuring the screen…</div><button class="tbtn pri">Close</button>'; document.body.append(d); d.lastChild.onclick = () => d.remove();
    let n = 0, t0 = 0; const f = t => { if (!t0) t0 = t; if (++n < 45) return requestAnimationFrame(f);
      const hz = Math.round((n - 1) * 1000 / (t - t0)), P = A.penStat, rate = P.ms > 0 ? Math.round(P.n * 1000 / P.ms) : 0, cost = P.k ? (P.d / P.k).toFixed(2) : null;
      const row = (k, v, ok) => '<div class="r"><span>' + k + '</span><b class="' + (ok == null ? '' : ok ? 'ok' : 'bad') + '">' + v + '</b></div>', tips = [];
      if (hz < 100) tips.push('The screen is running at about ' + hz + ' Hz. If your Surface supports 120 Hz, turn it on in Windows Settings › System › Display › Advanced display: it roughly halves the delay.');
      if (!P.ink()) tips.push('Windows is not drawing the ink tip for InkNote on this PC (it needs Windows 11 and an up-to-date graphics driver).');
      if (!st().penStats) tips.push('Pen measuring is off. Tick Measure pen (next to this button), write a few lines, then open this again to see the pen numbers.'); else if (!P.n) tips.push('Write a few lines with the pen, then open this again to see the pen numbers.');
      d.querySelector('.body').innerHTML = row('Screen refresh', hz + ' Hz', hz >= 100) + row('Ink tip drawn by Windows', P.ink() ? 'On' : 'Off', P.ink()) + row('Pen points taken between frames', P.raw ? 'Yes' : P.n ? 'No' : 'Not measured yet', P.n ? P.raw : null) + row('Pen reports per second', rate ? String(rate) : 'Not measured yet', rate ? rate >= 100 : null) + row('Time to draw each update', cost ? cost + ' ms' : 'Not measured yet', cost ? cost < 2 : null) + row('Ink tip updates sent to Windows', P.ok || P.fail ? P.ok + ' ok, ' + P.fail + ' failed' : 'None', P.ok || P.fail ? P.ok > 0 && !P.fail : null) + (P.err ? '<p>Windows said: ' + P.err.replace(/</g, '&lt;') + '</p>' : '') + tips.map(x => '<p>' + x + '</p>').join('');
      P.n = P.ms = P.d = P.k = P.ok = P.fail = 0; P.err = ''; };
    requestAnimationFrame(f);
  };

  // ---------- canvas presets: saved canvas layouts (type, spacing, lines, colour, paper) ----------
  const pres = () => st().gridPresets || (st().gridPresets = []);
  A.canvasPresetRow = (card, reopen) => {
    const l = document.createElement('label'); l.className = 'cpre'; l.append('Preset'); const w = document.createElement('span'); w.className = 'rng';
    const s = document.createElement('select'); s.dataset.list = 1; s.innerHTML = '<option value="">' + (pres().length ? 'Choose…' : 'None saved yet') + '</option>' + pres().map((p, i) => '<option value="' + i + '"></option>').join(''); pres().forEach((p, i) => s.options[i + 1].textContent = p.name);
    s.onchange = () => { const p = pres()[+s.value]; if (!p || s.value === '') return; A.page.bg = p.bg; A.page.grid = JSON.parse(JSON.stringify(p.grid)); if (p.color !== undefined) A.page.color = p.color; if (p.light !== undefined) A.page.light = p.light; $('#bgType').value = p.bg; A.applyPaper && A.applyPaper(); A.redraw(); A.dirty(); A.toast('Canvas: ' + p.name); reopen(); };
    const save = document.createElement('button'); save.className = 'tbtn'; save.textContent = 'Save'; save.title = 'Save the current canvas layout as a preset';
    save.onclick = () => A.askName('Name this canvas layout', 'Canvas ' + (pres().length + 1), v => { const p = { name: v, bg: A.page.bg, grid: JSON.parse(JSON.stringify(A.gridOf())), color: A.page.color, light: A.page.light }, i = pres().findIndex(x => x.name.toLowerCase() === v.toLowerCase()); if (i >= 0) pres()[i] = p; else pres().push(p); A.dirty(); A.toast('Canvas preset saved'); reopen(); });
    const del = document.createElement('button'); del.className = 'tbtn'; del.textContent = 'Manage'; del.title = 'Rename or remove presets'; del.hidden = !pres().length;
    del.onclick = e => A.menu(e.clientX, e.clientY, pres().flatMap((p, i) => [{ head: p.name }, { row: [['Rename', () => A.askName('Rename preset', p.name, v => { p.name = v; A.dirty(); reopen(); })], ['Remove', () => { pres().splice(i, 1); A.dirty(); reopen(); }]] }]));
    w.append(s, save, del); l.append(w); card.querySelector('h4').after(l);
  };
  const ready = A.onReady; A.onReady = () => { ready && ready(); drawMine(); };
})();
