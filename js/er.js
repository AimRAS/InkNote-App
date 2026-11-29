// ER diagrams written as code, drawn as ordinary shapes. Each table is a normal "ER table" shape and each link a normal
// connector tied to the exact field rows, so everything can be moved, restyled, bent and edited like any other shape.
// The code and the shapes are two views of the same thing: change the code and the shapes follow; change the shapes
// (double-click a table, drag a connector) and the code follows.
//
//   Table sys_user {
//     sys_id GUID [pk]
//     user_name String
//     department Reference [ref: > cmn_department.sys_id]
//   }
//   Ref: sys_user_grmember.user > sys_user.sys_id : User is a group member
//
// Links:  >  many to one    <  one to many    -  one to one    <>  many to many.   SQL "CREATE TABLE" is understood too.
(() => {
  const A = App, $ = s => document.querySelector(s), uid = () => Math.random().toString(36).slice(2, 10);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const SAMPLE = `Table sys_user {
  sys_id GUID [pk]
  user_name String
  email Email
  department Reference
}

Table sys_user_grmember {
  sys_id GUID [pk]
  user Reference [ref: > sys_user.sys_id]
  group Reference [ref: > sys_user_group.sys_id]
}

Table sys_user_group {
  sys_id GUID [pk]
  name String
}

Ref: sys_user_grmember.user > sys_user.sys_id : User is a group member
Ref: sys_user_grmember.group > sys_user_group.sys_id : Group has members`;

  const MANYS = ['many', 'onemany', 'zeromany'], CROW = ['one', 'many', 'onemany', 'zeromany', 'zeroone'], norm = e => CROW.includes(e) ? e : 'one';
  // ---------- reading the code ----------
  function parse(code) {
    const tables = [], refs = [], errs = []; let cur = null, sql = false;
    const T = n => tables.find(t => t.name.toLowerCase() === n.toLowerCase());
    const clean = s => s.replace(/^["'`\[]|["'`\]]$/g, '');
    // the two ends of a link. Short: >  <  -  <>.   Full crow's foot: ||--o{   }o--||   }|..|{   |o--o|   (.. draws a dashed line)
    const LE = { '||': 'one', '|': 'one', '|o': 'zeroone', '}o': 'zeromany', '}|': 'onemany', '}': 'many' }, RE = { '||': 'one', '|': 'one', 'o|': 'zeroone', 'o{': 'zeromany', '|{': 'onemany', '{': 'many' };
    const endsOf = rel => { const m = /^(\|\||\|o|\}o|\}\||\}|\|)(--|\.\.)(\|\||o\||o\{|\|\{|\{|\|)$/.exec(rel || ''); if (m) return { sa: LE[m[1]], ea: RE[m[3]], dashed: m[2] === '..' }; return { sa: rel === '>' || rel === '<>' ? 'many' : 'one', ea: rel === '<' || rel === '<>' ? 'many' : 'one', dashed: false }; };
    const addRef = (at, ac, rel, bt, bc, label) => { const k = [at, ac, bt, bc].join('.').toLowerCase(), old = refs.find(r => r.k === k), e = endsOf(rel || '>'); if (old) { if (label) old.label = label; if (rel) Object.assign(old, e); } else refs.push(Object.assign({ k, a: { t: at, c: ac }, b: { t: bt, c: bc }, label: label || '' }, e)); };
    code.split('\n').forEach((raw, ln) => {
      let line = raw.replace(/\/\/.*$|(^|\s)--.*$/, '').trim(); if (!line) return;
      let m;
      if ((m = line.match(/^ref\s*:?\s*([\w$]+)\.([\w$]+)\s*([|}][|o]?(?:--|\.\.)[|o]?[|{]|<>|>|<|-)\s*([\w$]+)\.([\w$]+)\s*(?::\s*(.+))?$/i))) return addRef(m[1], m[2], m[3], m[4], m[5], m[6] ? clean(m[6].trim()) : '');
      if ((m = line.match(/^create\s+table\s+(?:if\s+not\s+exists\s+)?["'`\[]?([\w$.]+)["'`\]]?\s*\(?/i))) { cur = { name: m[1].split('.').pop(), cols: [] }; tables.push(cur); sql = true; return; }
      if ((m = line.match(/^table\s+["'`]?([\w$.]+)["'`]?\s*(?:as\s+\w+\s*)?\{?\s*$/i))) { cur = { name: m[1], cols: [] }; tables.push(cur); sql = false; return; }
      if (/^[})];?\s*;?$/.test(line)) { cur = null; return; }
      if (!cur) { errs.push('Line ' + (ln + 1) + ': not inside a table'); return; }
      line = line.replace(/,\s*$/, '');
      if ((m = line.match(/^primary\s+key\s*\(([^)]+)\)/i))) { m[1].split(',').forEach(c => { const col = cur.cols.find(x => x.name.toLowerCase() === clean(c.trim()).toLowerCase()); if (col) col.pk = true; }); return; }
      if ((m = line.match(/^(?:constraint\s+\w+\s+)?foreign\s+key\s*\(([^)]+)\)\s*references\s+["'`\[]?([\w$.]+)["'`\]]?\s*\(([^)]+)\)/i))) { const c = clean(m[1].trim()), col = cur.cols.find(x => x.name.toLowerCase() === c.toLowerCase()); if (col) col.fk = true; addRef(cur.name, c, '>', m[2].split('.').pop(), clean(m[3].trim())); return; }
      if (/^(constraint|unique|index|key|check)\b/i.test(line)) return;
      // a field:  name type [pk, ref: > table.field, note]
      let attrs = ''; const br = line.match(/\[([^\]]*)\]\s*$/); if (br) { attrs = br[1]; line = line.slice(0, br.index).trim(); }
      const parts = line.split(/\s+/), name = clean(parts.shift() || ''); if (!name) return; let rest = parts.join(' ');
      const col = { name, type: '', pk: false, fk: false, note: '' };
      if (/\bprimary\s+key\b/i.test(rest) || /\bpk\b/i.test(attrs) || /\bprimary\s+key\b/i.test(attrs) || /\s+pk$/i.test(' ' + rest)) col.pk = true;
      if ((m = rest.match(/\breferences\s+["'`\[]?([\w$.]+)["'`\]]?\s*\(([^)]+)\)/i))) { col.fk = true; addRef(cur.name, name, '>', m[1].split('.').pop(), clean(m[2].trim())); }
      if ((m = rest.match(/(<>|->|>|<|-)\s*([\w$]+)\.([\w$]+)\s*$/))) { col.fk = true; addRef(cur.name, name, m[1] === '->' ? '>' : m[1], m[2], m[3]); rest = rest.slice(0, m.index).trim(); }
      if ((m = attrs.match(/ref\s*:\s*(<>|>|<|-)\s*([\w$]+)\.([\w$]+)/i))) { col.fk = true; addRef(cur.name, name, m[1], m[2], m[3]); }
      if (/\bfk\b/i.test(attrs) || /\s+fk$/i.test(' ' + rest)) col.fk = true;
      if ((m = attrs.match(/note\s*:\s*["']?([^"',]+)/i))) col.note = m[1].trim();
      col.type = rest.replace(/\breferences\s+.*$/i, '').replace(/\b(primary\s+key|not\s+null|null|unique|auto_?increment|default\s+\S+|pk|fk)\b/ig, '').replace(/\s+/g, ' ').trim();
      cur.cols.push(col);
    });
    for (const r of refs) { const a = T(r.a.t), b = T(r.b.t); if (!a || !b) { errs.push('Link ' + r.a.t + '.' + r.a.c + ' → ' + r.b.t + '.' + r.b.c + ': table not found'); r.bad = true; continue; } const ac = a.cols.find(c => c.name.toLowerCase() === r.a.c.toLowerCase()), bc = b.cols.find(c => c.name.toLowerCase() === r.b.c.toLowerCase()); if (!ac || !bc) { errs.push('Link ' + r.a.t + '.' + r.a.c + ' → ' + r.b.t + '.' + r.b.c + ': field not found'); r.bad = true; continue; } const ma = MANYS.includes(r.sa), mb = MANYS.includes(r.ea); if (ma && !mb) ac.fk = true; else if (mb && !ma) bc.fk = true; else if (!ma) ac.fk = ac.fk || !ac.pk; }
    return { tables, refs: refs.filter(r => !r.bad), errs };
  }

  // ---------- shapes <-> code ----------
  const S = Shapes, P = () => A.page, ents = () => (P().shapes || []).filter(s => s.t === 'entity'), low = s => String(s).toLowerCase();
  const tname = sh => String(sh.text || '').split('\n')[0].trim().replace(/\s+/g, '_') || 'table';
  const LS = { one: '||', zeroone: '|o', zeromany: '}o', onemany: '}|', many: '}' }, RS = { one: '||', zeroone: 'o|', zeromany: 'o{', onemany: '|{', many: '{' };
  const relOf = c => { const a = norm(c.sa), b = norm(c.ea), simple = x => x === 'one' || x === 'many'; if (simple(a) && simple(b) && c.dash !== 'dashed') return a === 'many' && b === 'many' ? '<>' : a === 'many' ? '>' : b === 'many' ? '<' : '-'; return LS[a] + (c.dash === 'dashed' ? '..' : '--') + RS[b]; };
  const links = () => { const E = new Map(ents().map(s => [s.id, s])); return (P().conns || []).filter(c => E.has(c.a.id) && E.has(c.b.id) && c.a.col && c.b.col).map(c => ({ c, a: E.get(c.a.id), b: E.get(c.b.id) })); };
  function gen() {   // the code for the tables on this page
    const out = [];
    for (const sh of ents()) { const rows = S.erRows(sh).filter(r => r.name), w = Math.max(0, ...rows.map(r => r.name.replace(/\s+/g, '_').length)); out.push('Table ' + tname(sh) + ' {\n' + rows.map(r => '  ' + r.name.replace(/\s+/g, '_').padEnd(w) + (r.type ? ' ' + r.type : '') + (r.key === 'PK' ? ' [pk]' : r.key === 'FK' ? ' [fk]' : '')).join('\n') + '\n}'); }
    const L = links().map(l => 'Ref: ' + tname(l.a) + '.' + l.c.a.col + ' ' + relOf(l.c) + ' ' + tname(l.b) + '.' + l.c.b.col + (l.c.text ? ' : ' + l.c.text : ''));
    return out.join('\n\n') + (L.length ? '\n\n' + L.join('\n') : '');
  }
  function sync(code) {   // make the shapes match the code; what already exists keeps its place and look
    const m = parse(code), E = ents(), k = E[0] ? E[0].k : 1 / A.cam.s, used = new Set(), map = {};
    const free = () => E.filter(s => !used.has(s.id)), fresh = [];
    for (const t of m.tables) { const sh = free().find(s => low(tname(s)) === low(t.name)); if (sh) { used.add(sh.id); map[low(t.name)] = sh; } }
    const lost = m.tables.filter(t => !map[low(t.name)]);
    if (lost.length === 1 && free().length === 1) { const sh = free()[0]; used.add(sh.id); map[low(lost[0].name)] = sh; }   // one table renamed
    for (const t of m.tables) {
      let sh = map[low(t.name)]; const text = t.name + '\n' + t.cols.map(c => (c.pk ? 'PK ' : c.fk ? 'FK ' : '') + c.name + (c.type ? ' : ' + c.type : '')).join('\n');
      if (!sh) { sh = S.make('entity', 0, 0, k, { text }); S.fitEntity(sh, false); P().shapes.push(sh); map[low(t.name)] = sh; fresh.push(sh); }
      else if (sh.text !== text) { sh.text = text; S.fitEntity(sh); }
    }
    const gone = new Set(free().map(s => s.id)); P().shapes = P().shapes.filter(s => !gone.has(s.id)); P().conns = P().conns.filter(c => !gone.has(c.a.id) && !gone.has(c.b.id));
    if (fresh.length) {   // new tables go on a tidy grid beside what is there (or in the middle of the view)
      const old = P().shapes.filter(s => s.t === 'entity' && !fresh.includes(s)), cols = Math.max(1, Math.ceil(Math.sqrt(fresh.length))), cw = Math.max(...fresh.map(s => s.w)) + 150 * k, yAt = new Array(cols).fill(0);
      let ox, oy; if (old.length) { ox = Math.max(...old.map(s => s.x + s.w)) + 150 * k; oy = Math.min(...old.map(s => s.y)); } else { const tw = cols * cw - 150 * k; [ox, oy] = A.toW(A.vw() / 2, A.vh() / 2); ox -= tw / 2; oy -= 170 * k; }
      for (const sh of fresh) { let c = 0; for (let i = 1; i < cols; i++) if (yAt[i] < yAt[c]) c = i; sh.x = ox + c * cw; sh.y = oy + yAt[c]; yAt[c] += sh.h + 70 * k; }
    }
    // links: keep the connector that is already there (with its bends, colour and line type), add new ones, drop removed ones
    const cur = links(), keep = new Set(), key = (a, ac, b, bc) => [a.id, low(ac), b.id, low(bc)].join('|');
    const put = (c, r, flip) => { const sa = flip ? r.ea : r.sa, ea = flip ? r.sa : r.ea; if (norm(c.sa) !== sa) c.sa = sa; if (norm(c.ea) !== ea) c.ea = ea; if ((c.dash === 'dashed') !== r.dashed) c.dash = r.dashed ? 'dashed' : 'solid'; c.text = r.label || ''; };
    const todo = [];
    for (const r of m.refs) {
      const a = map[low(r.a.t)], b = map[low(r.b.t)]; if (!a || !b) continue;
      let l = cur.find(l => !keep.has(l.c.id) && key(l.a, l.c.a.col, l.b, l.c.b.col) === key(a, r.a.c, b, r.b.c)), flip = false;
      if (!l) { l = cur.find(l => !keep.has(l.c.id) && key(l.a, l.c.a.col, l.b, l.c.b.col) === key(b, r.b.c, a, r.a.c)); flip = !!l; }
      if (l) { keep.add(l.c.id); put(l.c, r, flip); } else todo.push(r);
    }
    for (const r of todo) {
      const a = map[low(r.a.t)], b = map[low(r.b.t)], l = cur.find(l => !keep.has(l.c.id) && ((l.a === a && l.b === b) || (l.a === b && l.b === a)));   // a field was renamed: the same connector follows
      if (l) { keep.add(l.c.id); const fl = l.a !== a; (fl ? l.c.b : l.c.a).col = r.a.c; (fl ? l.c.a : l.c.b).col = r.b.c; put(l.c, r, fl); continue; }
      P().conns.push({ id: S.uid(), a: { id: a.id, fx: 1, fy: .5, col: r.a.c }, b: { id: b.id, fx: 0, fy: .5, col: r.b.c }, route: 'elbow', dash: r.dashed ? 'dashed' : 'solid', k, text: r.label || '', sa: r.sa, ea: r.ea });
    }
    const drop = new Set(cur.filter(l => !keep.has(l.c.id)).map(l => l.c.id)); if (drop.size) P().conns = P().conns.filter(c => !drop.has(c.id));
    return m;
  }

  // ---------- the code editor: a small card beside the page; the shapes follow as you type, and it follows the shapes ----------
  let panel = null, refresh = null;
  A.editER = () => {
    if (panel) { panel.querySelector('textarea').focus(); return; }
    const p = panel = document.createElement('div'); p.className = 'dpop erpanel';
    p.innerHTML = '<div class="erph"><b>ER diagram code</b><span class="grow"></span><button class="tbtn" data-k="tidy" title="Put the tables back on a tidy grid">Tidy</button><button class="tbtn" data-k="sample" title="Add an example">Example</button><button class="tbtn pri" data-k="done">Done</button></div><textarea spellcheck="false" autocapitalize="off" placeholder="Table customer {\n  id int [pk]\n  name varchar\n}"></textarea><div class="ererr"></div>'
      + '<details class="erhelp"><summary>How it works</summary><pre>Table customer {\n  id int [pk]\n  name varchar\n}\nTable order {\n  id int [pk]\n  customer_id int [ref: > customer.id]\n}\nRef: order.customer_id > customer.id : places\n\n>  many to one     <  one to many\n-  one to one      <> many to many\n\nAll crow\'s foot ends, written left--right:\n||  exactly one        |o  o|  zero or one\n}o  o{  zero or many  }|  |{  one or many\nRef: order.customer_id }o--|| customer.id\nRef: user.id ||--o| profile.user_id\nUse .. instead of -- for a dashed line.\n\nSQL CREATE TABLE also works.\n\nThe tables are ordinary shapes: move, resize, recolour and\nconnect them on the page. Double-click a table to edit its\nfields there; this code follows.</pre></details>';
    document.body.append(p); const ta = p.querySelector('textarea'), err = p.querySelector('.ererr');
    const v = $('#viewport').getBoundingClientRect(); p.style.left = Math.max(8, v.right - p.offsetWidth - 14) + 'px'; p.style.top = v.top + 14 + 'px';
    let t = 0, base = null, pg = P();
    const apply = () => { if (base == null || P() !== pg) return; S.restore(base); const m = sync(ta.value); err.textContent = m.errs.slice(0, 3).join(' · '); A.invalidate(); A.dirty(); };
    const settle = () => { clearTimeout(t); if (base != null && P() === pg) { apply(); S.commitFrom(base); } base = null; };
    refresh = () => { if (P() !== pg) { pg = P(); base = null; } if (base == null) ta.value = gen(); };   // the shapes changed on the page
    ta.oninput = () => { if (base == null) base = S.snap(); clearTimeout(t); t = setTimeout(apply, 200); };
    ta.onblur = settle;
    ta.onkeydown = e => { e.stopPropagation(); if (e.key === 'Tab') { e.preventDefault(); ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); } if (e.key === 'Escape') close(); };
    const close = () => { settle(); p.remove(); panel = null; refresh = null; };
    p.onclick = e => {
      const k = e.target.dataset && e.target.dataset.k; if (k === 'done') close();
      if (k === 'sample') { settle(); ta.value = (ta.value.trim() ? ta.value.trim() + '\n\n' : '') + SAMPLE; base = S.snap(); settle(); ta.value = gen(); }
      if (k === 'tidy') { settle(); const b = S.snap(), E = ents(); if (!E.length) return; const x0 = Math.min(...E.map(s => s.x)), y0 = Math.min(...E.map(s => s.y)), kk = E[0].k, cols = Math.max(1, Math.ceil(Math.sqrt(E.length))), cw = Math.max(...E.map(s => s.w)) + 150 * kk, yAt = new Array(cols).fill(0); for (const sh of E) { let c = 0; for (let i = 1; i < cols; i++) if (yAt[i] < yAt[c]) c = i; sh.x = x0 + c * cw; sh.y = y0 + yAt[c]; yAt[c] += sh.h + 70 * kk; } for (const l of links()) { delete l.c.pts; delete l.c.a.pin; delete l.c.b.pin; } S.commitFrom(b); }
    };
    p.onpointerdown = e => e.stopPropagation(); ta.value = gen();
    setTimeout(() => { ta.focus(); ta.setSelectionRange(0, 0); ta.scrollTop = 0; ta.scrollLeft = 0; }, 30);
  };
  A.onErEdit = () => refresh && refresh();
  const prev = A.onShapeSel; A.onShapeSel = () => { prev && prev(); refresh && refresh(); };
  A.insertER = () => {
    A.setTool('shape');
    if (!ents().length) { const b = S.snap(); sync(SAMPLE); S.commitFrom(b); S.select(ents().map(s => s.id)); }
    A.editER();
  };
  // ER diagrams made before 3.8 were one boxed object: they become ordinary shapes the first time the page is shown
  A.objTypes.er = { make(o, el) { el.style.display = 'none'; setTimeout(() => {
    if (!A.page || !(A.page.objs || []).includes(o)) return; const m = parse(o.code || ''), k = o.k || 1, map = {};
    for (const t of m.tables) { const p = (o.pos || {})[t.name] || { x: 0, y: 0 }, sh = S.make('entity', o.x + p.x * k, o.y + p.y * k, k, { text: t.name + '\n' + t.cols.map(c => (c.pk ? 'PK ' : c.fk ? 'FK ' : '') + c.name + (c.type ? ' : ' + c.type : '')).join('\n') }); S.fitEntity(sh, false); P().shapes.push(sh); map[low(t.name)] = sh; }
    for (const r of m.refs) { const a = map[low(r.a.t)], b = map[low(r.b.t)]; if (a && b) P().conns.push({ id: S.uid(), a: { id: a.id, fx: 1, fy: .5, col: r.a.c }, b: { id: b.id, fx: 0, fy: .5, col: r.b.c }, route: 'elbow', dash: 'solid', k, text: r.label || '', sa: r.sa, ea: r.ea }); }
    A.removeObj(o, false); A.invalidate(); A.dirty();
  }, 0); } };
  A.erParse = parse; A.erCode = gen; A.erSync = sync;
  const b = $('#btnEr'); if (b) b.onclick = () => A.insertER();
})();
