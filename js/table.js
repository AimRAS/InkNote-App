// Tables: resizable columns and rows, merged cells, fills, header row and styles.
(() => {
  const A = App;
  A.tsel = null; // { o, el, r1, c1, r2, c2 }
  // the look of a table (not its content); new tables start with the saved default look
  const LOOK = ['style', 'header', 'fcol', 'total', 'ac', 'fs', 'pad', 'round'], BUILTIN = { style: 'grid', header: true };
  const savedLook = () => { try { return JSON.parse(localStorage.getItem('ink.tableLook')) || null; } catch (e) { return null; } };
  const lookOf = o => { const l = {}; for (const k of LOOK) if (o[k] != null) l[k] = o[k]; return l; };
  const setLook = (o, l) => { for (const k of LOOK) delete o[k]; Object.assign(o, BUILTIN, l); };
  A.newTable = (r = 3, c = 3) => Object.assign({ type: 'table', cols: Array(c).fill(120), rows: Array(r).fill(30), cells: Array.from({ length: r }, () => Array.from({ length: c }, () => ({ t: '' }))), merges: [] }, BUILTIN, savedLook() || {});
  const sum = a => a.reduce((x, y) => x + y, 0);
  const mergeAt = (o, r, c) => o.merges.find(m => r >= m.r && r < m.r + m.rs && c >= m.c && c < m.c + m.cs);

  function render(o, el) {
    const tb = el.querySelector('table'); tb.innerHTML = ''; tb.className = 'tb ' + o.style + (o.header ? ' hdr' : '') + (o.fcol ? ' fcol' : '') + (o.total ? ' tot' : '') + (o.pad ? ' pad-' + o.pad : ''); tb.style.width = sum(o.cols) + 'px';
    tb.style.setProperty('--tfs', (o.fs || 14) + 'px'); if (o.ac) tb.style.setProperty('--tac', o.ac); else tb.style.removeProperty('--tac');
    const wr = el.querySelector('.twrap'); if (wr) { wr.classList.toggle('sq', o.round === false); wr.classList.toggle('noframe', o.style === 'plain' || o.style === 'lines'); }
    const cg = document.createElement('colgroup'); o.cols.forEach(w => { const c = document.createElement('col'); c.style.width = w + 'px'; cg.append(c); }); tb.append(cg);
    o.cells.forEach((row, r) => {
      const tr = document.createElement('tr'); tr.style.height = o.rows[r] + 'px';
      row.forEach((cell, c) => {
        const m = mergeAt(o, r, c); if (m && (m.r !== r || m.c !== c)) return;
        const td = document.createElement('td'); td.dataset.r = r; td.dataset.c = c;
        if (m) { td.rowSpan = m.rs; td.colSpan = m.cs; }
        if (cell.bg) td.style.background = cell.bg; if (cell.al) td.style.textAlign = cell.al; if (cell.va) td.style.verticalAlign = cell.va; if (cell.fg) td.style.color = cell.fg;
        const d = document.createElement('div'); d.className = 'cell'; d.contentEditable = 'true'; d.spellcheck = false; d.innerHTML = cell.t || '';
        d.addEventListener('input', () => { cell.t = d.innerHTML; handles(o, el); A.dirty(); });
        d.addEventListener('focus', () => { if (!A.tsel || A.tsel.o !== o || !A.tsel.range) setSel(o, el, r, c, r, c); });
        td.append(d); tr.append(td);
      });
      tb.append(tr);
    });
    handles(o, el); paintSel();
  }
  function handles(o, el) {
    const box = el.querySelector('.thandles'), tb = el.querySelector('table'); box.innerHTML = '';
    let x = 0;
    o.cols.forEach((w, i) => { x += w; const h = document.createElement('div'); h.className = 'ch'; h.style.left = x - 4 + 'px'; h.addEventListener('pointerdown', e => dragLine(e, o, el, 'cols', i)); box.append(h); });
    [...tb.rows].forEach((tr, i) => { const h = document.createElement('div'); h.className = 'rh'; h.style.top = tr.offsetTop + tr.offsetHeight - 4 + 'px'; h.addEventListener('pointerdown', e => dragLine(e, o, el, 'rows', i)); box.append(h); });
  }
  function dragLine(e, o, el, key, i) {
    if (A.tool !== 'type') return; e.preventDefault(); e.stopPropagation();
    const h = e.currentTarget, before = JSON.stringify(o), v0 = o[key][i], p0 = key === 'cols' ? e.clientX : e.clientY, sc = o.k * A.cam.s, tb = el.querySelector('table');
    try { h.setPointerCapture(e.pointerId); } catch (_) { }
    h.classList.add('on');
    const mv = ev => {
      o[key][i] = Math.max(key === 'cols' ? 34 : 24, Math.round(v0 + ((key === 'cols' ? ev.clientX : ev.clientY) - p0) / sc));
      if (key === 'cols') { tb.querySelectorAll('col')[i].style.width = o.cols[i] + 'px'; tb.style.width = sum(o.cols) + 'px'; h.style.left = sum(o.cols.slice(0, i + 1)) - 4 + 'px'; }
      else { tb.rows[i].style.height = o.rows[i] + 'px'; h.style.top = tb.rows[i].offsetTop + tb.rows[i].offsetHeight - 4 + 'px'; }
    };
    const up = () => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); A.undoable(o, before); handles(o, el); };
    h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
  }

  // ---------- selection ----------
  function expand(o, s) { // grow a range so it never cuts through a merged cell
    for (let again = true; again;) { again = false; for (const m of o.merges) if (m.r <= s.r2 && m.r + m.rs - 1 >= s.r1 && m.c <= s.c2 && m.c + m.cs - 1 >= s.c1) { const a = Math.min(s.r1, m.r), b = Math.min(s.c1, m.c), c = Math.max(s.r2, m.r + m.rs - 1), d = Math.max(s.c2, m.c + m.cs - 1); if (a !== s.r1 || b !== s.c1 || c !== s.r2 || d !== s.c2) { s.r1 = a; s.c1 = b; s.r2 = c; s.c2 = d; again = true; } } }
    return s;
  }
  function setSel(o, el, r1, c1, r2, c2) {
    A.tsel = expand(o, { o, el, r1: Math.min(r1, r2), c1: Math.min(c1, c2), r2: Math.max(r1, r2), c2: Math.max(c1, c2) });
    A.tsel.range = A.tsel.r1 !== A.tsel.r2 || A.tsel.c1 !== A.tsel.c2; paintSel(); A.onTableSel && A.onTableSel();
  }
  function paintSel() {
    document.querySelectorAll('td.csel').forEach(t => t.classList.remove('csel'));
    const s = A.tsel; if (!s || !s.range || !s.el.isConnected) return;
    s.el.querySelectorAll('td').forEach(td => { const r = +td.dataset.r, c = +td.dataset.c; if (r >= s.r1 && r <= s.r2 && c >= s.c1 && c <= s.c2) td.classList.add('csel'); });
  }
  const cellOf = t => { const td = t && t.closest && t.closest('td'); return td && td.dataset.r != null ? td : null; };

  A.objTypes.table = {
    make(o, el) {
      el.innerHTML = '<div class="grip"></div><div class="twrap"><table></table><div class="thandles"></div></div>';
      el.firstChild.addEventListener('pointerdown', e => A.dragObj(e, o, el, 'move'));
      const wrap = el.children[1]; let anchor = null;
      wrap.addEventListener('pointerdown', e => { const td = cellOf(e.target); if (!td || A.tool !== 'type' || e.button > 0) return; anchor = [+td.dataset.r, +td.dataset.c]; if (A.tsel && A.tsel.range) setSel(o, el, anchor[0], anchor[1], anchor[0], anchor[1]); });
      wrap.addEventListener('pointermove', e => {
        if (!anchor || !(e.buttons & 1)) return; const td = cellOf(document.elementFromPoint(e.clientX, e.clientY)); if (!td || !wrap.contains(td)) return;
        const r = +td.dataset.r, c = +td.dataset.c;
        if (r !== anchor[0] || c !== anchor[1] || (A.tsel && A.tsel.range)) { e.preventDefault(); getSelection().removeAllRanges(); setSel(o, el, anchor[0], anchor[1], r, c); }
      });
      addEventListener('pointerup', () => { anchor = null; });
      wrap.addEventListener('keydown', e => {
        if (e.key !== 'Tab') return; const td = cellOf(e.target); if (!td) return; e.preventDefault();
        const all = [...el.querySelectorAll('.cell')]; let i = all.indexOf(td.firstChild) + (e.shiftKey ? -1 : 1);
        if (i >= all.length) { op('rowBelow', { o, el, r1: o.rows.length - 1, r2: o.rows.length - 1, c1: 0, c2: 0 }); i = el.querySelectorAll('.cell').length - o.cols.length; }
        const n = el.querySelectorAll('.cell')[Math.max(0, i)]; if (n) { n.focus(); getSelection().selectAllChildren(n); }
      });
      wrap.addEventListener('contextmenu', e => {
        const td = cellOf(e.target); if (!td) return; e.preventDefault(); e.stopPropagation();
        const r = +td.dataset.r, c = +td.dataset.c, s = A.tsel; if (!s || s.o !== o || r < s.r1 || r > s.r2 || c < s.c1 || c > s.c2) setSel(o, el, r, c, r, c);
        const it = (l, k) => [l, () => op(k)];
        A.menu(e.clientX, e.clientY, [it('Insert row above', 'rowAbove'), it('Insert row below', 'rowBelow'), it('Insert column left', 'colLeft'), it('Insert column right', 'colRight'), null, it('Merge cells', 'merge'), it('Split cell', 'split'), null, it('Delete row', 'delRow'), it('Delete column', 'delCol'), it('Delete table', 'delTable')]);
      });
      render(o, el);
    }
  };

  // ---------- commands ----------
  const blank = n => Array.from({ length: n }, () => ({ t: '' }));
  function op(kind, s, val) {
    s = s || A.tsel; if (!s || !A.page.objs.includes(s.o)) return A.toast('Click inside a table first');
    const o = s.o, before = JSON.stringify(o); let el = s.el;
    const clean = () => { o.merges = o.merges.filter(m => m.rs > 0 && m.cs > 0 && (m.rs > 1 || m.cs > 1)); };
    const each = fn => { for (let r = s.r1; r <= s.r2; r++) for (let c = s.c1; c <= s.c2; c++) fn(o.cells[r][c], r, c); };
    if (kind === 'rowAbove' || kind === 'rowBelow') {
      const at = kind === 'rowAbove' ? s.r1 : s.r2 + 1; o.rows.splice(at, 0, 30); o.cells.splice(at, 0, blank(o.cols.length));
      for (const m of o.merges) { if (m.r >= at) m.r++; else if (m.r + m.rs > at) m.rs++; }
    } else if (kind === 'colLeft' || kind === 'colRight') {
      const at = kind === 'colLeft' ? s.c1 : s.c2 + 1; o.cols.splice(at, 0, 120); o.cells.forEach(row => row.splice(at, 0, { t: '' }));
      for (const m of o.merges) { if (m.c >= at) m.c++; else if (m.c + m.cs > at) m.cs++; }
    } else if (kind === 'delRow') {
      for (let i = s.r2; i >= s.r1 && o.rows.length > 1; i--) { o.rows.splice(i, 1); o.cells.splice(i, 1); for (const m of o.merges) { if (m.r > i) m.r--; else if (i < m.r + m.rs) m.rs--; } }
      clean();
    } else if (kind === 'delCol') {
      for (let i = s.c2; i >= s.c1 && o.cols.length > 1; i--) { o.cols.splice(i, 1); o.cells.forEach(row => row.splice(i, 1)); for (const m of o.merges) { if (m.c > i) m.c--; else if (i < m.c + m.cs) m.cs--; } }
      clean();
    } else if (kind === 'merge') {
      if (!s.range) return A.toast('Drag across several cells first, then merge');
      const parts = []; each((cell, r, c) => { if (cell.t && cell.t.replace(/<br>|&nbsp;|\s/g, '')) parts.push(cell.t); if (r !== s.r1 || c !== s.c1) cell.t = ''; });
      o.cells[s.r1][s.c1].t = parts.join('<br>');
      o.merges = o.merges.filter(m => !(m.r >= s.r1 && m.r <= s.r2 && m.c >= s.c1 && m.c <= s.c2)); o.merges.push({ r: s.r1, c: s.c1, rs: s.r2 - s.r1 + 1, cs: s.c2 - s.c1 + 1 });
    } else if (kind === 'split') { const n = o.merges.length; o.merges = o.merges.filter(m => !(m.r <= s.r2 && m.r + m.rs - 1 >= s.r1 && m.c <= s.c2 && m.c + m.cs - 1 >= s.c1)); if (n === o.merges.length) return A.toast('This cell is not merged'); }
    else if (kind === 'fill') each(c => { if (val) c.bg = val; else delete c.bg; });
    else if (kind === 'align') each(c => { c.al = val; });
    else if (kind === 'valign') each(c => { c.va = val; });
    else if (kind === 'ink') each(c => { if (val) c.fg = val; else delete c.fg; });
    else if (kind === 'header' || kind === 'fcol' || kind === 'total') o[kind] = !o[kind];
    else if (kind === 'round') o.round = o.round === false ? undefined : false;
    else if (kind === 'style') o.style = val;
    else if (kind === 'accent') { if (val) o.ac = val; else delete o.ac; }
    else if (kind === 'fs') { if (val && val !== 14) o.fs = val; else delete o.fs; }
    else if (kind === 'pad') { if (val) o.pad = val; else delete o.pad; }
    else if (kind === 'saveDef') { try { localStorage.setItem('ink.tableLook', JSON.stringify(lookOf(o))); } catch (e) { } return A.toast('Saved. New tables will look like this one'); }
    else if (kind === 'useDef') setLook(o, savedLook() || {});
    else if (kind === 'resetDef') { try { localStorage.removeItem('ink.tableLook'); } catch (e) { } setLook(o, {}); A.toast('Back to the built-in look'); }
    else if (kind === 'delTable') { A.tsel = null; A.onTableSel && A.onTableSel(); return A.removeObj(o, true); }
    A.undoable(o, before); el = A.rebuildObj(o);
    const R = o.rows.length - 1, C = o.cols.length - 1;
    setSel(o, el, Math.min(s.r1, R), Math.min(s.c1, C), Math.min(s.r2, R), Math.min(s.c2, C));
  }
  A.tableOp = (kind, val) => op(kind, null, val);
  // the same changes for code (Claude): rows and columns in or out, keeping merged cells right
  A.Table = {
    insRow(o, at) { o.rows.splice(at, 0, 30); o.cells.splice(at, 0, blank(o.cols.length)); for (const m of o.merges) { if (m.r >= at) m.r++; else if (m.r + m.rs > at) m.rs++; } },
    delRow(o, i) { if (o.rows.length < 2) return; o.rows.splice(i, 1); o.cells.splice(i, 1); for (const m of o.merges) { if (m.r > i) m.r--; else if (i < m.r + m.rs) m.rs--; } o.merges = o.merges.filter(m => m.rs > 0 && m.cs > 0 && (m.rs > 1 || m.cs > 1)); },
    insCol(o, at, w) { o.cols.splice(at, 0, w || 120); o.cells.forEach(row => row.splice(at, 0, { t: '' })); for (const m of o.merges) { if (m.c >= at) m.c++; else if (m.c + m.cs > at) m.cs++; } },
    delCol(o, i) { if (o.cols.length < 2) return; o.cols.splice(i, 1); o.cells.forEach(row => row.splice(i, 1)); for (const m of o.merges) { if (m.c > i) m.c--; else if (i < m.c + m.cs) m.cs--; } o.merges = o.merges.filter(m => m.rs > 0 && m.cs > 0 && (m.rs > 1 || m.cs > 1)); }
  };
  A.insertTable = (rows = 3, cols = 3) => {
    const p = A.spotBelow(), o = Object.assign(A.newTable(rows, cols), { id: uid(), x: p.x, y: p.y, k: p.k });
    A.setTool('type'); A.addObj(o);
    const el = A.objEl(o.id); setTimeout(() => { const c = el.querySelector('.cell'); c && c.focus(); }, 30);
  };
})();
