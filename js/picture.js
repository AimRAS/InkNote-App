// Edit a picture: crop it (free or to a fixed shape), give it rounded corners or make it a circle, flip or turn it.
// The original is kept, so the picture can be edited again or put back at any time.
(() => {
  const A = App;
  A.editPicture = o => {
    const ed = Object.assign({ l: 0, t: 0, r: 0, b: 0, shape: 'rect', fh: false, fv: false, rot: 0 }, o.edit || {}), fx = Object.assign({ t: 'none', s: 1, c: '#ffd866' }, o.fx || {}), src0 = o.orig || o.src, img = new Image();
    const d = document.createElement('div'); d.className = 'dlg picdlg';
    d.innerHTML = '<div class="dcard"><h3>Edit picture</h3><div class="picstage"><div class="picwrap"><canvas></canvas><div class="crop"><i data-h="nw"></i><i data-h="n"></i><i data-h="ne"></i><i data-h="e"></i><i data-h="se"></i><i data-h="s"></i><i data-h="sw"></i><i data-h="w"></i></div></div></div>'
      + '<div class="picrow"><label>Crop to <select data-k="ratio"><option value="">Free</option><option value="1">Square</option><option value="1.3333">4 : 3</option><option value="1.7778">16 : 9</option><option value="0.75">3 : 4</option></select></label>'
      + '<label>Shape <select data-k="shape"><option value="rect">Sharp</option><option value="round">Rounded</option><option value="circle">Circle</option></select></label></div>'
      + '<div class="picrow"><label>Effect <select data-k="fx"><option value="none">None</option><option value="shadow">Shadow</option><option value="glow">Glow</option></select></label><label class="fxo">Strength <select data-k="fxs"><option value="0.6">Soft</option><option value="1">Medium</option><option value="1.8">Strong</option></select></label><label class="fxo fxg">Glow colour <input type="color" data-k="fxc"></label></div>'
      + '<div class="picrow"><label title="Pictures you add to the page from now on start with a soft shadow"><input type="checkbox" data-k="defsh"> Soft shadow on new pictures</label></div>'
      + '<div class="picrow"><button class="tbtn" data-k="fh">Flip ↔</button><button class="tbtn" data-k="fv">Flip ↕</button><button class="tbtn" data-k="rot">Turn ⟳</button><span class="grow"></span><button class="tbtn" data-k="reset">Original</button><button class="tbtn" data-k="cancel">Cancel</button><button class="tbtn pri" data-k="ok">Apply</button></div></div>';
    document.body.append(d);
    const cv = d.querySelector('canvas'), crop = d.querySelector('.crop'), wrap = d.querySelector('.picwrap'), rs = d.querySelector('[data-k=ratio]'), ss = d.querySelector('[data-k=shape]'); ss.value = ed.shape;
    const fxS = d.querySelector('[data-k=fx]'), fxP = d.querySelector('[data-k=fxs]'), fxC = d.querySelector('[data-k=fxc]'), defS = d.querySelector('[data-k=defsh]'); fxS.value = fx.t; fxP.value = String([.6, 1, 1.8].reduce((a, b) => Math.abs(b - fx.s) < Math.abs(a - fx.s) ? b : a)); fxC.value = fx.c; defS.checked = !!A.tree.settings.imgShadow;
    const fxShow = () => { for (const l of d.querySelectorAll('.fxo')) l.hidden = fx.t === 'none' || (l.classList.contains('fxg') && fx.t !== 'glow'); cv.style.filter = A.picFilter(fx.t === 'none' ? null : fx, .6); };
    fxS.onchange = () => { fx.t = fxS.value; fxShow(); }; fxP.onchange = () => { fx.s = +fxP.value; fxShow(); }; fxC.oninput = () => { fx.c = fxC.value; fxShow(); }; defS.onchange = () => { A.tree.settings.imgShadow = defS.checked; A.dirty(); };
    let W = 0, H = 0;   // the turned picture's size
    const turned = () => { const q = ed.rot % 180 !== 0, w = q ? img.naturalHeight : img.naturalWidth, h = q ? img.naturalWidth : img.naturalHeight, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.translate(w / 2, h / 2); g.rotate(ed.rot * Math.PI / 180); g.scale(ed.fh ? -1 : 1, ed.fv ? -1 : 1); g.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2); return c; };
    setTimeout(fxShow, 0);
    function show() { const t = turned(); W = t.width; H = t.height; const f = Math.min(1, 560 / W, 380 / H); cv.width = Math.round(W * f); cv.height = Math.round(H * f); cv.getContext('2d').drawImage(t, 0, 0, cv.width, cv.height); wrap.style.width = cv.width + 'px'; wrap.style.height = cv.height + 'px'; place(); }
    function place() { crop.style.left = ed.l * 100 + '%'; crop.style.top = ed.t * 100 + '%'; crop.style.right = ed.r * 100 + '%'; crop.style.bottom = ed.b * 100 + '%'; crop.dataset.shape = ed.shape; }
    function fitRatio() { const r = +rs.value; if (!r) return; let w = (1 - ed.l - ed.r) * W, h = (1 - ed.t - ed.b) * H; const cx = (ed.l + (1 - ed.r)) / 2, cy = (ed.t + (1 - ed.b)) / 2; if (w / h > r) w = h * r; else h = w / r; const fw = w / W / 2, fh = h / H / 2; ed.l = Math.max(0, cx - fw); ed.r = Math.max(0, 1 - cx - fw); ed.t = Math.max(0, cy - fh); ed.b = Math.max(0, 1 - cy - fh); place(); }
    crop.onpointerdown = e => {
      e.preventDefault(); const h = e.target.dataset.h || 'move', R = wrap.getBoundingClientRect(), s = { ...ed }, x0 = e.clientX, y0 = e.clientY, r = +rs.value; crop.setPointerCapture(e.pointerId);
      crop.onpointermove = ev => {
        const dx = (ev.clientX - x0) / R.width, dy = (ev.clientY - y0) / R.height, mn = .04;
        if (h === 'move') { const mx = Math.max(-s.l, Math.min(s.r, dx)), my = Math.max(-s.t, Math.min(s.b, dy)); ed.l = s.l + mx; ed.r = s.r - mx; ed.t = s.t + my; ed.b = s.b - my; }
        else {
          if (h.includes('w')) ed.l = Math.max(0, Math.min(1 - s.r - mn, s.l + dx)); if (h.includes('e')) ed.r = Math.max(0, Math.min(1 - s.l - mn, s.r - dx));
          if (h.includes('n')) ed.t = Math.max(0, Math.min(1 - s.b - mn, s.t + dy)); if (h.includes('s')) ed.b = Math.max(0, Math.min(1 - s.t - mn, s.b - dy));
          if (r) { const w = (1 - ed.l - ed.r) * W; let hh = w / r / H; if (hh > 1 - (h.includes('n') ? ed.b : ed.t)) hh = 1 - (h.includes('n') ? ed.b : ed.t); if (h.includes('n')) ed.t = 1 - ed.b - hh; else ed.b = 1 - ed.t - hh; const w2 = hh * H * r / W; if (h.includes('w')) ed.l = 1 - ed.r - w2; else ed.r = 1 - ed.l - w2; }
        }
        place();
      };
      crop.onpointerup = () => { crop.onpointermove = crop.onpointerup = null; };
    };
    rs.onchange = fitRatio; ss.onchange = () => { ed.shape = ss.value; if (ed.shape === 'circle' && !rs.value) { rs.value = '1'; fitRatio(); } place(); };
    const close = () => d.remove();
    d.onclick = e => {
      const k = e.target.dataset && e.target.dataset.k; if (e.target === d || k === 'cancel') return close();
      if (k === 'fh') { ed.fh = !ed.fh; const t = ed.l; ed.l = ed.r; ed.r = t; show(); } else if (k === 'fv') { ed.fv = !ed.fv; const t = ed.t; ed.t = ed.b; ed.b = t; show(); }
      else if (k === 'rot') { ed.rot = (ed.rot + 90) % 360; const { l, t, r, b } = ed; ed.l = b; ed.t = l; ed.r = t; ed.b = r; show(); }
      else if (k === 'reset') { const before = JSON.stringify(o); if (o.orig) { o.src = o.orig; delete o.orig; } delete o.edit; delete o.fx; o.h = o.w * img.naturalHeight / img.naturalWidth; A.undoable(o, before); A.rebuildObj(o); close(); }
      else if (k === 'ok') {
        const t = turned(), sx = Math.round(ed.l * W), sy = Math.round(ed.t * H), sw = Math.max(1, Math.round((1 - ed.l - ed.r) * W)), sh = Math.max(1, Math.round((1 - ed.t - ed.b) * H)), c = document.createElement('canvas'); c.width = sw; c.height = sh; const g = c.getContext('2d');
        if (ed.shape !== 'rect') { g.beginPath(); if (ed.shape === 'circle') g.ellipse(sw / 2, sh / 2, sw / 2, sh / 2, 0, 0, Math.PI * 2); else g.roundRect(0, 0, sw, sh, Math.min(sw, sh) * .12); g.clip(); }
        g.drawImage(t, sx, sy, sw, sh, 0, 0, sw, sh);
        const before = JSON.stringify(o), plain = ed.shape === 'rect' && /^data:image\/jpe?g/.test(src0);
        if (fx.t === 'none') delete o.fx; else o.fx = { t: fx.t, s: fx.s, c: fx.c }; o.orig = src0; o.edit = ed; o.src = c.toDataURL(plain ? 'image/jpeg' : 'image/png', .92); o.h = o.w * sh / sw; A.undoable(o, before); A.rebuildObj(o); close();
      }
    };
    d.addEventListener('keydown', e => e.stopPropagation());
    img.onload = show; img.src = src0;
  };
  // shadow and glow follow the picture's own outline (a circle gets a round shadow)
  A.picFilter = (fx, k) => { if (!fx) return ''; const s = (fx.s || 1) * (k || 1); return fx.t === 'glow' ? 'drop-shadow(0 0 ' + 4 * s + 'px ' + (fx.c || '#ffd866') + ') drop-shadow(0 0 ' + 12 * s + 'px ' + (fx.c || '#ffd866') + ')' : 'drop-shadow(0 ' + 5 * s + 'px ' + 12 * s + 'px rgba(0,0,0,.38)) drop-shadow(0 1px ' + 2 * s + 'px rgba(0,0,0,.22))'; };
  A.picFx = (el, o) => { const im = el.querySelector('img'), f = A.picFilter(o.fx); if (im && im.style.filter !== f) im.style.filter = f; };
  // double-click a picture to edit it
  document.addEventListener('dblclick', e => { const el = e.target.closest && e.target.closest('.obj.image'); if (!el || !A.page) return; const o = A.page.objs.find(x => x.id === el.dataset.id); if (o) A.editPicture(o); });
})();
