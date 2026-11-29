// Ruler sliders: a strip of marks with the value in a pill that travels along it. Drag the pill (or anywhere on the
// strip) left or right; while you drag, a small bubble above the pill shows the value larger, so the pointer never
// hides it. Hold Shift for fine steps, use the arrow keys, or click the pill to type an exact value.
// Every slider in the app is shown this way while View > Sliders is set to Ruler; the real slider stays underneath,
// so everything that listens to it keeps working.
(() => {
  const A = new Proxy({}, { get: (t, k) => window.App && App[k] }), done = new WeakSet();
  const on = () => document.body.classList.contains('sl-ruler');
  const outOf = r => { const n = r.nextElementSibling; if (n && n.tagName === 'OUTPUT') return n; const o = r.parentNode && r.parentNode.querySelectorAll('output'); return o && o.length === 1 && r.parentNode.querySelectorAll('input[type=range]').length === 1 ? o[0] : null; };
  const fmt = v => { const a = Math.abs(v); return a >= 10000 ? (v / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(+v.toFixed(3)); };
  const pop = document.createElement('div'); pop.className = 'rsl-pop'; pop.hidden = true; let popT = 0;
  function bubble(w, pill, text) { if (!pop.isConnected) document.body.append(pop); clearTimeout(popT); if (pop.textContent !== text) pop.textContent = text; const r = pill.getBoundingClientRect(); pop.hidden = false; pop.style.left = r.left + r.width / 2 + 'px'; pop.style.top = r.top + 'px'; requestAnimationFrame(() => pop.classList.add('in')); }
  function bubbleOff() { pop.classList.remove('in'); clearTimeout(popT); popT = setTimeout(() => { pop.hidden = true; }, 160); }
  function build(r) {
    done.add(r);
    const w = document.createElement('span'); w.className = 'rsl'; w.tabIndex = 0; w.innerHTML = '<i class="rsl-t"></i><b class="rsl-v"></b>'; r.after(w); r.classList.add('rsl-src');
    const pill = w.lastChild, out = outOf(r); if (out) out.classList.add('rsl-out'); let typing = false, drag = null;
    const lim = () => ({ min: r.min === '' ? 0 : +r.min, max: r.max === '' ? 100 : +r.max, step: +r.step > 0 ? +r.step : 1 });
    const text = () => out && out.textContent.trim() ? out.textContent.trim() : fmt(+r.value);
    const show = () => {
      if (typing) return; const { min, max } = lim(), f = max > min ? Math.max(0, Math.min(1, (+r.value - min) / (max - min))) : 0, t = text();
      if (pill.textContent !== t) pill.textContent = t;
      const W = w.clientWidth, pw = pill.offsetWidth, x = 3 + f * Math.max(0, W - pw - 6);
      pill.style.transform = 'translateX(' + x.toFixed(1) + 'px)'; w.style.setProperty('--x', (x + pw / 2).toFixed(1) + 'px'); w.classList.toggle('off', r.disabled);
      if (!w.title) w.title = r.title || 'Drag left or right (Shift = fine steps). Click the value to type it.';
      if (drag && drag.moved) bubble(w, pill, t);
    };
    const set = (v, fire) => { const { min, max, step } = lim(); v = Math.max(min, Math.min(max, Math.round((v - min) / step) * step + min)); v = +v.toFixed(6); if (v !== +r.value) { r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); if (fire) r.dispatchEvent(new Event('change', { bubbles: true })); } show(); };
    const span = () => Math.max(20, w.clientWidth - pill.offsetWidth - 6);
    w.addEventListener('pointerdown', e => {
      if (typing) { if (!pill.contains(e.target)) pill.blur(); else e.stopPropagation(); return; } if (r.disabled || e.button !== 0) return; e.preventDefault(); e.stopPropagation(); w.focus();
      const onPill = e.target === pill || pill.contains(e.target), { min, max } = lim();
      drag = { x: e.clientX, v: +r.value, moved: false, onPill }; w.setPointerCapture(e.pointerId); w.classList.add('grab');
      if (!onPill) { const b = w.getBoundingClientRect(), f = (e.clientX - b.left - 3 - pill.offsetWidth / 2) / span(); drag.moved = true; set(min + f * (max - min)); drag.v = +r.value; }   // a press on the strip brings the value there
    });
    w.addEventListener('pointermove', e => {
      if (!drag) return; const dx = e.clientX - drag.x; if (Math.abs(dx) > 2) drag.moved = true; if (!drag.moved) return;
      const { min, max } = lim(); set(drag.v + dx / span() * (max - min) * (e.shiftKey ? .2 : 1));
    });
    const end = e => { if (!drag) return; const d = drag; drag = null; w.classList.remove('grab'); bubbleOff(); try { w.releasePointerCapture(e.pointerId); } catch (_) { } if (d.moved) r.dispatchEvent(new Event('change', { bubbles: true })); else if (e.type === 'pointerup' && d.onPill) type(); };
    w.addEventListener('pointerup', end); w.addEventListener('pointercancel', end);
    w.addEventListener('keydown', e => { if (e.target !== w) return; const { step, max, min } = lim(), k = e.key, big = Math.max(step, (max - min) / 10); const d = k === 'ArrowRight' || k === 'ArrowUp' ? step : k === 'ArrowLeft' || k === 'ArrowDown' ? -step : k === 'PageUp' ? big : k === 'PageDown' ? -big : 0; if (d) { e.preventDefault(); e.stopPropagation(); set(+r.value + d, true); } else if (k === 'Enter' || k === 'F2') { e.preventDefault(); e.stopPropagation(); type(); } });
    w.addEventListener('wheel', e => { if (document.activeElement !== w || r.disabled) return; e.preventDefault(); e.stopPropagation(); set(+r.value + (e.deltaY < 0 || e.deltaX > 0 ? 1 : -1) * lim().step, true); }, { passive: false });
    w.addEventListener('dblclick', e => { e.preventDefault(); if (!typing) type(); });
    function type() {   // the number in the pill itself becomes typable: no box opens
      if (r.disabled || typing) return; typing = true; w.classList.add('typing');
      pill.textContent = r.value; pill.contentEditable = 'true'; pill.spellcheck = false; pill.focus();
      const rg = document.createRange(); rg.selectNodeContents(pill); const g = getSelection(); g.removeAllRanges(); g.addRange(rg);
      let fin = false;
      const close = keep => { if (fin) return; fin = true; const v = parseFloat(String(pill.textContent).replace(',', '.').replace(/[^\d.\-]/g, '')); pill.contentEditable = 'false'; pill.removeEventListener('keydown', key, true); typing = false; w.classList.remove('typing'); getSelection().removeAllRanges(); if (keep && isFinite(v)) set(v, true); show(); };
      const key = ev => { ev.stopPropagation(); if (ev.key === 'Enter') { ev.preventDefault(); close(true); w.focus(); } else if (ev.key === 'Escape') { ev.preventDefault(); close(false); w.focus(); } else if (ev.key.length === 1 && !/[\d.,\-]/.test(ev.key) && !ev.ctrlKey) ev.preventDefault(); };
      pill.addEventListener('keydown', key, true); pill.addEventListener('blur', () => close(true), { once: true });
    }
    r.addEventListener('input', show); r.addEventListener('change', show); r._rsl = { el: w, show }; show();
    if (window.ResizeObserver) new ResizeObserver(show).observe(w);
  }
  function scan() {
    if (!on()) return;
    for (const r of document.querySelectorAll('input[type=range]')) {
      if (!done.has(r)) build(r);
      else if (r._rsl && !r._rsl.el.isConnected && r.isConnected) { r.after(r._rsl.el); r._rsl.show(); }
      else if (r._rsl && r._rsl.el.offsetParent) r._rsl.show();
    }
  }
  // new sliders get their final look before they are first painted (no flash of the plain slider)
  let q = false; new MutationObserver(list => { if (q) return; if (!list.some(m => m.type === 'attributes' || [...m.addedNodes].some(n => n.nodeType === 1 && !n.classList.contains('rsl') && !n.classList.contains('rsl-pop') && !n.classList.contains('rsl-in') && (n.tagName === 'INPUT' || n.querySelector('input[type=range]'))))) return; q = true; queueMicrotask(() => { q = false; try { scan(); } catch (e) { } }); }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  setInterval(scan, 600);   // keeps the shown values in step with changes made elsewhere
  function apply(mode) { document.body.classList.toggle('sl-ruler', mode !== 'classic'); const s = document.getElementById('setSliders'); if (s) s.value = mode === 'classic' ? 'classic' : 'ruler'; try { const u = JSON.parse(localStorage.getItem('ink.ui') || '{}'); u.sliders = mode === 'classic' ? 'classic' : 'ruler'; localStorage.setItem('ink.ui', JSON.stringify(u)); } catch (e) { } scan(); }
  const hook = () => { const App = window.App; if (!App) return; const ready = App.onReady; App.onReady = () => { ready && ready(); const st = App.tree.settings; apply(st.sliders || 'ruler'); const s = document.getElementById('setSliders'); if (s) s.onchange = () => { st.sliders = s.value; App.dirty(); apply(s.value); }; }; };
  hook();
})();
