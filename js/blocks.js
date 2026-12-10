// Code boxes, slash commands, to-do lists, the equation editor and the handwriting math helper.
(() => {
  const A = App, $ = s => document.querySelector(s);
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const bodyOf = n => { const el = n && (n.nodeType === 1 ? n : n.parentElement); return el && el.closest ? el.closest('.body') : null; };

  // Where to put a new object: just under the text box being typed in, otherwise mid-screen.
  A.spotBelow = () => {
    if (A.nextSpot) { const p = A.nextSpot; A.nextSpot = null; return p; }
    const el = document.activeElement && document.activeElement.closest && document.activeElement.closest('.obj:not(.title)');
    const o = el && A.page.objs.find(o => o.id === el.dataset.id);
    if (o) return { x: o.x, y: o.y + (el.offsetHeight + 10) * o.k, k: o.k };
    const [x, y] = A.toW(A.vw() / 2 - 220, A.vh() / 2 - 100); return { x, y, k: 1 / A.cam.s };
  };

  // ---------- code box ----------
  const LANGS = [['auto', 'Auto detect'], ['plaintext', 'Plain text'], ['javascript', 'JavaScript'], ['typescript', 'TypeScript'], ['python', 'Python'], ['java', 'Java'], ['c', 'C'], ['cpp', 'C++'], ['csharp', 'C#'], ['sql', 'SQL'], ['json', 'JSON'], ['xml', 'HTML / XML'], ['css', 'CSS'], ['bash', 'Bash'], ['go', 'Go'], ['rust', 'Rust'], ['php', 'PHP'], ['ruby', 'Ruby'], ['kotlin', 'Kotlin'], ['swift', 'Swift'], ['yaml', 'YAML'], ['markdown', 'Markdown']];
  A.objTypes.code = {
    make(o, el) {
      el.innerHTML = '<div class="grip"></div><div class="chead"><select></select><span class="grow"></span><button class="ccopy">Copy</button></div><div class="cwrap"><pre><code></code></pre><textarea spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="Type or paste code…"></textarea></div><div class="rz"></div>';
      const sel = el.querySelector('select'), code = el.querySelector('code'), ta = el.querySelector('textarea');
      sel.innerHTML = LANGS.map(l => '<option value="' + l[0] + '">' + l[1] + '</option>').join(''); sel.value = o.lang || 'auto';
      const paint = () => {
        let h = esc(o.text || '');
        try { if (window.hljs && o.lang !== 'plaintext' && o.text) h = (o.lang && o.lang !== 'auto' && hljs.getLanguage(o.lang) ? hljs.highlight(o.text, { language: o.lang }) : hljs.highlightAuto(o.text)).value; } catch (e) { }
        code.innerHTML = h + '\n';
      };
      ta.value = o.text || ''; paint(); if (!window.hljs) A.need('code', true).then(paint).catch(() => { });
      ta.addEventListener('input', () => { o.text = ta.value; paint(); A.dirty(); });
      ta.addEventListener('keydown', e => { if (e.key === 'Tab') { e.preventDefault(); ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); } });
      sel.addEventListener('change', () => { o.lang = sel.value; paint(); A.dirty(); });
      el.querySelector('.ccopy').addEventListener('click', e => { navigator.clipboard && navigator.clipboard.writeText(o.text || ''); e.target.textContent = 'Copied'; setTimeout(() => e.target.textContent = 'Copy', 1200); });
      el.firstChild.addEventListener('pointerdown', e => A.dragObj(e, o, el, 'move'));
      el.lastChild.addEventListener('pointerdown', e => A.dragObj(e, o, el, 'w'));
    }
  };
  A.insertCode = () => {
    const p = A.spotBelow(), o = { id: uid(), type: 'code', x: p.x, y: p.y, k: p.k, w: 460, lang: 'auto', text: '' };
    A.setTool('type'); A.addObj(o); setTimeout(() => A.objEl(o.id).querySelector('textarea').focus(), 30);
  };

  // ---------- to-do lists ----------
  document.addEventListener('click', e => {
    const li = e.target.closest && e.target.closest('ul.todo > li'); if (!li || e.target !== li) return;
    if (e.clientX > li.getBoundingClientRect().left) return;   // only the checkbox, which sits left of the text
    if (li.dataset.done) delete li.dataset.done; else li.dataset.done = '1';
    const b = li.closest('.body'); b && b.dispatchEvent(new Event('input'));
  });
  // Turn the current paragraph into a list. Chrome nests the list in the <p> and drops the caret at the start, so tidy both.
  A.listCmd = (cmd, todo) => {
    document.execCommand(cmd);
    const s = getSelection(), a = s.anchorNode, n = a && (a.nodeType === 1 ? a : a.parentElement), l = n && n.closest('ul,ol'); if (!l) return;
    if (todo) l.classList.add('todo');
    const p = l.parentElement; if (p && p.tagName === 'P') p.replaceWith(l);
    const li = n.closest('li') || l.lastElementChild; if (li) { s.selectAllChildren(li); s.collapseToEnd(); }
    const b = l.closest('.body,.cell'); b && b.dispatchEvent(new Event('input', { bubbles: true }));
  };
  A.makeTodo = () => A.listCmd('insertUnorderedList', true);

  // ---------- slash commands ----------
  const fmtBlock = t => () => document.execCommand('formatBlock', false, t);
  const CMDS = [
    ['Text', 'Plain paragraph', 'T', 'paragraph normal', fmtBlock('p')],
    ['Heading 1', 'Large section title', 'H1', 'title h1', fmtBlock('h1')],
    ['Heading 2', 'Medium title', 'H2', 'h2', fmtBlock('h2')],
    ['Heading 3', 'Small title', 'H3', 'h3', fmtBlock('h3')],
    ['Bulleted list', 'Simple bullet points', '•', 'ul bullets', () => A.listCmd('insertUnorderedList')],
    ['Numbered list', 'List with numbers', '1.', 'ol', () => A.listCmd('insertOrderedList')],
    ['To-do list', 'Checkboxes you can tick', '☑', 'todo task checkbox', () => A.makeTodo()],
    ['Quote', 'Indented quotation', '❝', 'blockquote', fmtBlock('blockquote')],
    ['Callout', 'Highlighted note box (Enter adds a line, Enter on an empty line leaves it)', '💡', 'note info tip', () => { document.execCommand('insertHTML', false, '<div class="callout">Note</div><p><br></p>'); const g = getSelection(), n = g.anchorNode, e = n && (n.nodeType === 1 ? n : n.parentElement), body = e && e.closest('.body'), all = body ? [...body.querySelectorAll('.callout')] : [], co = all.filter(c => c.textContent === 'Note').pop(); if (co) { const r = document.createRange(); r.selectNodeContents(co); g.removeAllRanges(); g.addRange(r); } }],
    ['Fraction', 'A stacked fraction in the text', '½', 'math divide numerator', () => document.execCommand('insertHTML', false, '<span class="frac" contenteditable="false" data-src="a/b" title="Double-click to edit"><span class="fn">a</span><span class="fd">b</span></span>&nbsp;')],
    ['Divider', 'Horizontal line', '—', 'hr line separator', () => document.execCommand('insertHorizontalRule')],
    ['Table', 'Grid you can resize and merge', '▦', 'grid sheet', () => A.insertTable()],
    ['Code', 'Code box with highlighting', '</>', 'snippet program', () => A.insertCode()],
    ['Equation', 'Math formula', '∑', 'math formula latex', () => A.openEquation()],
    ['Picture', 'Insert an image', '🖼', 'image photo', () => $('#imgFile').click()],
    ['Camera', 'Take a photo and put it here', '📷', 'photo webcam snap capture take picture', () => A.openCamera && A.openCamera()],
    ['Time', 'The time now', '🕒', 'clock now hour', () => document.execCommand('insertText', false, new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false }))],
    ['Date and time', 'Today\'s date and the time now', '🗓', 'now timestamp datetime', () => document.execCommand('insertText', false, new Date().toLocaleDateString(undefined, { dateStyle: 'long' }) + ', ' + new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false }))],
    ['Date', 'Today\'s date', '📅', 'today', () => document.execCommand('insertText', false, new Date().toLocaleDateString(undefined, { dateStyle: 'long' }))],
    ['Reference', 'Link to a page, an item or a PDF page (same as typing [[ )', '🔗', 'link xref cross reference page mention', () => A.Links && A.Links.insert()],
    ['Page inside this one', 'A new page nested under this page', '▸', 'subpage child nested', () => A.addSubpage()],
    ['Flowchart', 'Starter flowchart diagram', '◇', 'diagram flow', () => Shapes.template('flow')],
    ['ER diagram', 'Tables, keys and links, written as code', '▤', 'diagram database entity table sql schema', () => A.insertER()],
    ['Sequence diagram', 'Starter sequence diagram', '⇄', 'diagram sequence', () => Shapes.template('seq')],
    ['Swimlanes', 'Starter swimlane diagram', '☰', 'diagram lanes pool', () => Shapes.template('swim')]
  ];
  const sm = document.createElement('div'); sm.id = 'slash'; sm.className = 'menu'; sm.hidden = true; document.body.append(sm);
  let sl = null; // { node, start, items, idx }
  function slashCtx() {
    const s = getSelection(); if (!s.rangeCount || !s.isCollapsed) return null;
    const n = s.anchorNode; if (!n || n.nodeType !== 3 || !bodyOf(n)) return null;
    const m = /(?:^|[\s​])[\/\\]([a-z0-9 ]{0,16})$/i.exec(n.textContent.slice(0, s.anchorOffset)); if (!m) return null;
    return { node: n, start: s.anchorOffset - m[1].length - 1, end: s.anchorOffset, q: m[1].toLowerCase().trim() };
  }
  function slashUpdate() {
    const c = slashCtx(); if (!c) return slashClose();
    const items = CMDS.filter(x => (x[0] + ' ' + x[3]).toLowerCase().includes(c.q)); if (!items.length) return slashClose();
    sl = { ...c, items, idx: sl && sl.q === c.q ? Math.min(sl.idx, items.length - 1) : 0 };
    sm.innerHTML = ''; items.forEach((it, i) => {
      const b = document.createElement('button'); b.className = i === sl.idx ? 'on' : '';
      b.innerHTML = '<span class="sic"></span><span><b></b><small></small></span>'; b.querySelector('.sic').textContent = it[2]; b.querySelector('b').textContent = it[0]; b.querySelector('small').textContent = it[1];
      b.addEventListener('mousedown', e => { e.preventDefault(); slashRun(i); }); sm.append(b);
    });
    const r = document.createRange(); r.setStart(c.node, c.start); r.setEnd(c.node, c.end); const bx = r.getBoundingClientRect();
    sm.hidden = false; const h = sm.offsetHeight;
    sm.style.left = Math.max(8, Math.min(bx.left, innerWidth - sm.offsetWidth - 8)) + 'px';
    sm.style.top = (bx.bottom + 6 + h > innerHeight ? Math.max(8, bx.top - h - 6) : bx.bottom + 6) + 'px';
    const on = sm.querySelector('.on'); on && on.scrollIntoView({ block: 'nearest' });
  }
  function slashClose() { sl = null; sm.hidden = true; }
  function slashRun(i) {
    const it = sl.items[i], body = bodyOf(sl.node), r = document.createRange(); r.setStart(sl.node, sl.start); r.setEnd(sl.node, Math.min(sl.end, sl.node.length));
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand('delete');
    slashClose(); it[4](); body && body.dispatchEvent(new Event('input'));
  }
  document.addEventListener('input', e => { if (e.target.classList && e.target.classList.contains('body')) slashUpdate(); });
  document.addEventListener('selectionchange', () => { if (sl && !slashCtx()) slashClose(); });
  document.addEventListener('keydown', e => {
    if (!sl) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); sl.idx = (sl.idx + (e.key === 'ArrowDown' ? 1 : sl.items.length - 1)) % sl.items.length; [...sm.children].forEach((b, i) => b.classList.toggle('on', i === sl.idx)); sm.children[sl.idx].scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); slashRun(sl.idx); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); slashClose(); }
  }, true);

  // ---------- equation editor ----------
  const PAL = [['a⁄b', '()/()', 4], ['x²', '^2'], ['xⁿ', '^()', 1], ['x₁', '_()', 1], ['√', 'sqrt()', 1], ['∛', 'cbrt()', 1], ['|x|', 'abs()', 1], ['∑', 'sum_(i=1)^n '], ['∏', 'prod_(i=1)^n '], ['∫', 'int_a^b '], ['lim', 'lim_(x->0) '], ['∂', 'partial '], ['∞', 'inf'], ['π', 'pi'], ['≤', '<='], ['≥', '>='], ['≠', '!='], ['≈', '~='], ['±', '+-'], ['×', ' times '], ['÷', ' div '], ['·', '*'], ['→', '->'], ['⇒', '=>'], ['∈', ' in '], ['α', 'alpha'], ['β', 'beta'], ['γ', 'gamma'], ['δ', 'delta'], ['θ', 'theta'], ['λ', 'lambda'], ['μ', 'mu'], ['σ', 'sigma'], ['φ', 'phi'], ['ω', 'omega'], ['Δ', 'Delta'], ['Σ', 'Sigma'], ['Ω', 'Omega'], ['[ ]', '[a,b;c,d]'], ['v⃗', 'vec()', 1], ['"ab"', '""', 1]];
  const fx = document.createElement('div'); fx.id = 'fxEd'; fx.hidden = true;
  fx.innerHTML = '<div class="fxprev"></div><textarea rows="2" spellcheck="false" placeholder="Type math the way you would say it:  x^2 + sqrt(y)/2    (a+b)/c    sum_(i=1)^n i    alpha >= 2"></textarea><div class="fxpal"></div><div class="fxrow"><span class="fxres"></span><span class="grow"></span><button class="btn" data-k="calc">Calculate</button><button class="btn" data-k="cancel">Cancel</button><button class="btn pri" data-k="ok">Insert</button></div>';
  document.body.append(fx);
  const fta = fx.querySelector('textarea'), fprev = fx.querySelector('.fxprev'), fres = fx.querySelector('.fxres');
  let fxState = null; // { span | null, range | null }
  const tex = src => { try { return window.katex ? katex.renderToString(Mth.toTex(src), { throwOnError: false, output: 'html' }) : esc(src); } catch (e) { return esc(src); } };
  const fprevUp = () => { fprev.innerHTML = fta.value.trim() ? tex(fta.value) : '<span class="hint">Preview</span>'; fres.textContent = ''; };
  PAL.forEach(p => { const b = document.createElement('button'); b.textContent = p[0]; b.title = p[1].trim(); b.addEventListener('mousedown', e => { e.preventDefault(); fta.setRangeText(p[1], fta.selectionStart, fta.selectionEnd, 'end'); if (p[2]) fta.selectionStart = fta.selectionEnd = fta.selectionEnd - p[2]; fprevUp(); }); fx.querySelector('.fxpal').append(b); });
  fta.addEventListener('input', fprevUp);
  fta.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); fxDone(true); } else if (e.key === 'Escape') fxDone(false); });
  fx.addEventListener('click', e => {
    const k = e.target.dataset && e.target.dataset.k; if (!k) return;
    if (k === 'ok') fxDone(true); else if (k === 'cancel') fxDone(false);
    else { const r = Mth.solve(fta.value); fres.textContent = r ? (r.type === 'value' ? '= ' : '') + r.text : 'Nothing to calculate here'; }
  });
  A.openEquation = span => { A.need('math').then(() => openEq(span)).catch(() => { }); };
  function openEq(span) {
    let range = null; const s = getSelection();
    if (!span) {
      if (s.rangeCount && bodyOf(s.anchorNode)) range = s.getRangeAt(0).cloneRange();
      else { const o = A.createText(A.vw() / 2 - 80, A.vh() / 2 - 30, '', 0, true); const b = A.objEl(o.id).querySelector('.body'); b.innerHTML = '<p><br></p>'; range = document.createRange(); range.selectNodeContents(b.firstChild); range.collapse(true); }
    }
    fxState = { span: span || null, range }; fta.value = span ? span.dataset.src || '' : ''; fx.hidden = false; fprevUp();
    const at = span ? span.getBoundingClientRect() : range.getBoundingClientRect().height ? range.getBoundingClientRect() : (bodyOf(range.startContainer) || document.body).getBoundingClientRect();
    fx.style.left = Math.max(8, Math.min(at.left, innerWidth - fx.offsetWidth - 8)) + 'px';
    fx.style.top = (at.bottom + 10 + fx.offsetHeight > innerHeight ? Math.max(8, at.top - fx.offsetHeight - 10) : at.bottom + 10) + 'px';
    fx.querySelector('[data-k=ok]').textContent = span ? 'Update' : 'Insert'; setTimeout(() => fta.focus(), 0);
  }
  function fxDone(ok) {
    const st = fxState; fxState = null; fx.hidden = true; if (!st) return;
    const src = fta.value.trim(); let body;
    if (st.span) {
      body = st.span.closest('.body');
      if (ok) { if (src) { st.span.dataset.src = src; st.span.innerHTML = tex(src); } else st.span.remove(); }
    } else {
      body = bodyOf(st.range.startContainer); if (!body || !body.isConnected) return;
      body.focus(); const s = getSelection(); s.removeAllRanges(); s.addRange(st.range);
      if (ok && src) {
        const sp = document.createElement('span'), sp2 = document.createTextNode('\u00a0'), r = s.getRangeAt(0);
        sp.className = 'fx'; sp.contentEditable = 'false'; sp.dataset.src = src; sp.innerHTML = tex(src);
        r.deleteContents(); r.insertNode(sp2); r.insertNode(sp); s.collapse(sp2, 1);
      }
    }
    body && body.dispatchEvent(new Event('input'));
  }
  document.addEventListener('click', e => { const f = e.target.closest && e.target.closest('.body .fx'); if (f && A.tool === 'type') A.openEquation(f); });
  document.addEventListener('pointerdown', e => { if (fxState && !fx.contains(e.target) && !(e.target.closest && e.target.closest('.fx'))) fxDone(true); }, true);
  document.addEventListener('keydown', e => { if (e.altKey && e.key === '=') { e.preventDefault(); A.openEquation(); } });

  // ---------- handwriting math ----------
  const chip = document.createElement('div'); chip.className = 'mchip'; chip.hidden = true;
  chip.innerHTML = '<b></b><small></small><span class="mbtns"><button data-k="ok" title="Put the answer on the page">Insert</button><button data-k="fix" title="Correct what was read">Fix reading</button><button data-k="x" title="Dismiss">✕</button></span>';
  $('#viewport').append(chip);
  let recent = [], timer = 0, cur = null; // cur: { strokes, bb, res, sol, k }
  const ptsOf = st => { const p = []; for (let i = 0; i < st.pts.length; i += 4) p.push([st.pts[i], st.pts[i + 1]]); return p; };
  const pretty = t => t.replace(/\*/g, '×').replace(/\^\(([^()]*)\)/g, '^$1');
  function analyse(strokes, explicit) {
    if (!strokes.length) return;
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const s of strokes) { a = Math.min(a, s.bb[0]); b = Math.min(b, s.bb[1]); c = Math.max(c, s.bb[2]); d = Math.max(d, s.bb[3]); }
    const res = Mth.read(strokes.map(ptsOf), A.tree.mathSamples || []), sol = res.text ? Mth.solve(res.text) : null;
    if (!explicit && (!sol || (sol.type === 'value' && !/=$/.test(res.text)))) return hideChip();
    cur = { strokes, bb: [a, b, c, d], res, sol, color: strokes[strokes.length - 1].c };
    chip.querySelector('b').textContent = sol ? (sol.type === 'value' ? '= ' : '') + sol.text : 'Could not work this out';
    chip.querySelector('small').textContent = res.text ? 'Read as  ' + pretty(res.text) : 'Nothing readable';
    chip.querySelector('[data-k=ok]').hidden = !sol; chip.hidden = false; chip.classList.remove('pop'); void chip.offsetWidth; chip.classList.add('pop'); placeChip();
  }
  function hideChip() { cur = null; chip.hidden = true; }
  function placeChip() {
    if (!cur) return; const s = A.cam.s;
    chip.style.left = Math.max(6, Math.min(A.vw() - chip.offsetWidth - 6, cur.bb[2] * s + A.cam.x + 14)) + 'px';
    chip.style.top = Math.max(6, Math.min(A.vh() - chip.offsetHeight - 6, (cur.bb[1] + cur.bb[3]) / 2 * s + A.cam.y - chip.offsetHeight / 2)) + 'px';
  }
  A.placeHooks.push(placeChip);
  function auto() {
    const map = new Map(A.page.strokes.map(s => [s.id, s])), rs = recent.map(id => map.get(id)).filter(Boolean); if (!rs.length) return;
    const g = [rs[rs.length - 1]]; let bb = g[0].bb.slice();
    for (let grew = true; grew;) {
      grew = false; const h = Math.max(bb[3] - bb[1], (bb[2] - bb[0]) * .25, 14 / A.cam.s);
      for (const s of rs) if (!g.includes(s) && s.bb[0] < bb[2] + h * 1.6 && s.bb[2] > bb[0] - h * 1.6 && s.bb[1] < bb[3] + h * .6 && s.bb[3] > bb[1] - h * .6) { g.push(s); bb = [Math.min(bb[0], s.bb[0]), Math.min(bb[1], s.bb[1]), Math.max(bb[2], s.bb[2]), Math.max(bb[3], s.bb[3])]; grew = true; }
    }
    if (g.length <= 60) analyse(g, false);
  }
  A.onInk = st => {
    if (!A.tree.settings.inkMath || st.b.blend === 'multiply') return;
    recent.push(st.id); if (recent.length > 120) recent.shift(); clearTimeout(timer); timer = setTimeout(auto, 1100);
  };
  A.solveSel = () => {
    if (!A.sel || !A.sel.ids.size) return A.toast('Lasso the handwriting you want solved first');
    analyse(A.page.strokes.filter(s => A.sel.ids.has(s.id)), true);
  };
  A.mathReset = () => { recent = []; clearTimeout(timer); hideChip(); };
  chip.addEventListener('pointerdown', e => e.stopPropagation());
  chip.addEventListener('click', e => {
    const k = e.target.dataset.k; if (!k || !cur) return;
    if (k === 'x') return hideChip();
    if (k === 'fix') return openFix();
    const h = Math.max(cur.bb[3] - cur.bb[1], 14 / A.cam.s), kk = h / 24, txt = cur.sol.type === 'value' ? cur.sol.text.split(' ≈ ')[0] : cur.sol.text;
    const o = { id: uid(), type: 'text', x: cur.bb[2] + h * .3 - 7 * kk, y: (cur.bb[1] + cur.bb[3]) / 2 - 27 * kk, k: kk, html: '<span class="inkans">' + esc(txt) + '</span>' };
    A.addObj(o); recent = []; hideChip();
  });

  // "Fix reading": the user corrects any symbol and the reader remembers that handwriting.
  const dlg = document.createElement('div'); dlg.id = 'fixDlg'; dlg.hidden = true;
  dlg.innerHTML = '<div class="dcard"><h3>Fix reading</h3><p>Type the right character under any symbol that was read wrongly. InkNote remembers your handwriting, so it gets better each time.</p><div class="fsyms"></div><div class="fxrow"><span class="grow"></span><button class="btn" data-k="cancel">Cancel</button><button class="btn pri" data-k="save">Save and solve again</button></div></div>';
  document.body.append(dlg);
  function openFix() {
    const box = dlg.querySelector('.fsyms'); box.innerHTML = '';
    for (const g of cur.res.syms) {
      const w = document.createElement('label'), cv = document.createElement('canvas'), inp = document.createElement('input'); cv.width = cv.height = 64; inp.maxLength = 1;
      inp.value = { '*': '×', '/': '÷' }[g.text] || g.text; inp.dataset.orig = inp.value;
      const x = cv.getContext('2d'), sc = 48 / Math.max(g.w, g.h, 1e-9); x.strokeStyle = A.dark ? '#f3f2f1' : '#201f1e'; x.lineWidth = 2.2; x.lineCap = x.lineJoin = 'round';
      for (const s of g.strokes) { x.beginPath(); s.p.forEach((q, i) => { const px = 32 + (q[0] - g.cx) * sc, py = 32 + (q[1] - g.cy) * sc; i ? x.lineTo(px, py) : x.moveTo(px, py); }); if (s.p.length === 1) x.lineTo(32.1, 32.1); x.stroke(); }
      w.append(cv, inp); w._g = g; box.append(w);
    }
    dlg.hidden = false;
  }
  dlg.addEventListener('click', e => {
    const k = e.target.dataset && e.target.dataset.k; if (e.target === dlg || k === 'cancel') return dlg.hidden = true; if (k !== 'save') return;
    const list = A.tree.mathSamples = A.tree.mathSamples || [];
    for (const w of dlg.querySelectorAll('label')) {
      const v = w.lastChild.value.trim(); if (!v || v === w.lastChild.dataset.orig) continue;
      list.push({ ch: { '×': '*', '÷': '/', '−': '-' }[v] || v, pts: Mth.cloud(w._g.strokes.map(s => s.p)) });
    }
    while (list.length > 400) list.shift();
    dlg.hidden = true; A.dirty(); const s = cur.strokes; analyse(s, true);
  });
  dlg.addEventListener('keydown', e => e.stopPropagation());
})();
