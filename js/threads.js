// Comments and Ask Claude right where you work. Select text, a text box, shapes or ink: a small button appears beside the
// selection with "Ask Claude" and "Comment". Either opens a card in that same spot. What you write there becomes a comment
// thread on the selection (like comments in a shared document), and when you ask Claude, its reply is posted in the same
// thread while it works on the page. The thread stays on the page as a pin beside the things it is about; click the pin to
// read it again, reply, ask Claude a follow-up, resolve or delete it.
(() => {
  const A = App, $ = s => document.querySelector(s), vp = $('#viewport'), R = () => A.Review, CL = 'claude';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 10), NAT = window.inkNative;
  const SVG = d => '<svg viewBox="0 0 20 20"><path d="' + d + '"/></svg>';
  const IC = { cmt: 'M3.5 4.5h13v9h-7l-4 3v-3h-2z', send: 'M10 16V4M5 9l5-5 5 5', stop: '', check: 'M4 10.5l4 4 8-9', more: 'M5 10h.01M10 10h.01M15 10h.01', x: 'M5.5 5.5l9 9M14.5 5.5l-9 9' };

  // ---------- where things are ----------
  A.itemsRect = ids => {
    if (!A.page || !ids) return null; let r = null;
    for (const id of ids) {
      const o = A.page.objs.find(x => x.id === id), sh = (A.page.shapes || []).find(x => x.id === id), s = !o && !sh && A.page.strokes.find(x => x.id === id);
      const q = o ? A.objRect(o) : sh ? [sh.x, sh.y, sh.x + sh.w, sh.y + sh.h] : s ? s.bb : null;
      if (q) r = r ? [Math.min(r[0], q[0]), Math.min(r[1], q[1]), Math.max(r[2], q[2]), Math.max(r[3], q[3])] : q.slice();
    }
    return r;
  };
  const toScreen = r => { const v = vp.getBoundingClientRect(), k = A.cam.s; return [v.left + r[0] * k + A.cam.x, v.top + r[1] * k + A.cam.y, v.left + r[2] * k + A.cam.x, v.top + r[3] * k + A.cam.y]; };
  function current() {   // the selected things
    const ids = [];
    if (A.sel) { for (const o of A.sel.objs) ids.push(o.id); for (const s of A.page.shapes || []) if (A.sel.shapes.has(s.id)) ids.push(s.id); for (const s of A.page.strokes) if (A.sel.ids.has(s.id)) ids.push(s.id); }
    else if (A.selObj && A.selObj.id !== 'title') ids.push(A.selObj.id);
    else if (Shapes.selected && Shapes.selected().length) for (const s of Shapes.selected()) ids.push(s.id);
    else { const a = document.activeElement, o = a && a.closest && a.closest('.obj[data-id]'); if (o && o.dataset.id !== 'title' && A.page.objs.some(x => x.id === o.dataset.id)) ids.push(o.dataset.id); }
    if (!ids.length) return null; const w = A.itemsRect(ids); return w ? { ids, rect: toScreen(w) } : null;
  }
  function textSel() {   // selected words inside a text box
    const g = getSelection(); if (!g.rangeCount || g.isCollapsed) return null;
    const n = g.anchorNode, host = n && (n.nodeType === 3 ? n.parentElement : n), b = host && host.closest && host.closest('.obj.text > .body'); if (!b) return null;
    const rg = g.getRangeAt(0), r = rg.getBoundingClientRect(); if (!r.width && !r.height) return null;
    return { text: g.toString(), box: b.closest('.obj').dataset.id, range: rg.cloneRange(), rect: [r.left, r.top, r.right, r.bottom] };
  }

  // ---------- the little button beside the selection ----------
  const chip = document.createElement('div'); chip.id = 'clchip'; chip.hidden = true;
  chip.innerHTML = '<button class="chA" title="Ask Claude about the selection (Ctrl+Shift+J)"><i class="cldot"></i><span>Ask Claude</span></button><i class="chSep"></i><button class="chC" title="Comment on the selection (Ctrl+Shift+M)">' + SVG(IC.cmt) + '</button>';
  document.body.append(chip);
  chip.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); };
  chip.querySelector('.chA').onclick = () => open('claude');
  chip.querySelector('.chC').onclick = () => open('comment');
  const spotFor = (rect, w, h) => { const v = vp.getBoundingClientRect(); return [Math.min(v.right - w - 8, Math.max(v.left + 8, rect[2] + 10)), Math.min(v.bottom - h - 8, Math.max(v.top + 8, rect[1] - 2))]; };
  function placeChip() {
    if (!card.hidden || A.tool === 'pen' || document.body.classList.contains('pdrag') || document.body.classList.contains('idrag') || !A.page || st().askChip !== true) { chip.hidden = true; return; }
    if (typing) { chip.hidden = true; return; }
    const ts = textSel(), a = document.activeElement; if (ts) { chip.hidden = true; return; }   // selected words: the formatting bar already offers Ask Claude and Comment
    const c = ts || current(); if (!c) { chip.hidden = true; return; }
    const eb = !ts && a && a.isContentEditable && a.closest('.obj[data-id]'); if (eb && c.ids.length === 1 && c.ids[0] === eb.dataset.id) { chip.hidden = true; return; }   // typing in a box: no button over your words
    const th = threadFor(ts ? [ts.box] : c.ids);
    let [x, y] = spotFor(c.rect, chip.hidden ? 150 : chip.offsetWidth, 30); if (th) x = Math.min(vp.getBoundingClientRect().right - (chip.offsetWidth || 150) - 8, x + 34);   // beside the comment pin, not on it
    if (chip.hidden) { chip.hidden = false; chip.classList.remove('in'); void chip.offsetWidth; chip.classList.add('in'); }
    chip.style.left = x + 'px'; chip.style.top = y + 'px';
  }
  const st = () => A.tree.settings;
  let t = 0; const later = () => { clearTimeout(t); t = setTimeout(placeChip, 60); };
  addEventListener('pointerup', later, true); addEventListener('keyup', later, true); addEventListener('wheel', later, { passive: true }); addEventListener('resize', later);
  document.addEventListener('selectionchange', later);
  let typing = false, dragging = false;
  addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || /^(Shift|Control|Alt|Meta|Escape)$/.test(e.key)) return; if (!typing) { typing = true; chip.hidden = true; } }, true);
  addEventListener('pointerdown', e => { typing = false; if (e.target.closest && e.target.closest('#viewport')) { dragging = true; requestAnimationFrame(follow); } }, true);
  addEventListener('pointerup', () => { dragging = false; }, true);
  function follow() { if (A.page) R().placePins(); outline(); if (dragging) requestAnimationFrame(follow); }   // pins and outlines follow things while they are dragged
  const threadFor = ids => { if (!A.page || !ids) return null; const k = ids.slice().sort().join(); return (A.page.comments || []).find(c => !c.done && c.on && c.on.slice().sort().join() === k) || null; };

  // ---------- the card: write a comment or ask Claude, then the thread ----------
  const card = document.createElement('div'); card.id = 'cthread'; card.hidden = true; document.body.append(card);
  const hl = document.createElement('div'); hl.id = 'cthl'; hl.hidden = true; document.body.append(hl);   // outline round what a thread is about
  let T = null;   // { kind, c, target, at: [x, y] }
  const live = {};   // comment id -> { steps: [], text: '' } while Claude works on it
  const QUICK = {
    text: [['Improve', 'Improve the writing: clearer and more concise, same meaning.'], ['Shorten', 'Make it shorter, keeping the key points.'], ['Fix grammar', 'Fix spelling and grammar only.'], ['Bullet points', 'Turn it into a short bulleted list.'], ['Explain', 'Explain this simply. Do not change the page.']],
    items: [['Tidy up', 'Align and space these neatly.'], ['Summarise', 'Add a short summary of these next to them.'], ['Make a table', 'Turn the information in these into a table next to them.'], ['Diagram', 'Draw a diagram of what these describe, next to them.'], ['Read my writing', 'Look at the handwriting in the selection and type it out in a text box next to it.']]
  };
  const who = id => R().who(id), col = id => R().colorOf(id);
  const whatOf = tg => tg.text ? '“' + (tg.text.length > 60 ? tg.text.slice(0, 60) + '…' : tg.text) + '”' : tg.ids.length === 1 ? 'the selected item' : tg.ids.length + ' selected items';
  const whatOfC = c => c.quote ? '“' + (c.quote.length > 60 ? c.quote.slice(0, 60) + '…' : c.quote) + '”' : c.on ? (c.on.length === 1 ? 'an item' : c.on.length + ' items') : 'this spot';

  // open the card in the selection's spot: kind is 'claude' or 'comment'
  function open(kind, prefill) {
    const ts = textSel(), c = ts ? null : current();
    if (!ts && !c) { if (kind === 'claude') return A.askClaude(); return R().newComment(null); }
    const target = ts ? { text: ts.text, box: ts.box, range: ts.range, rect: ts.rect, ids: [ts.box] } : { ids: c.ids, rect: c.rect }; target.w = A.itemsRect(target.ids);
    const old = threadFor(target.ids); if (old) return openThread(old, kind, target, prefill);   // one thread per thing: carry on in it
    T = { kind, c: null, target }; chip.hidden = true;
    show(spotFor(target.rect, 340, 120)); render(); setTimeout(() => { const ta = card.querySelector('textarea'); if (ta) { ta.focus(); if (prefill) { ta.value = prefill; grow(ta); } } }, 30);
  }
  // open a thread that already exists, beside its pin
  function openThread(c, kind, target, prefill) {
    hov.hidden = true; const p = R().pinAt(c), v = vp.getBoundingClientRect();
    const at = p ? [v.left + p[0] + 36, v.top + p[1]] : (() => { const r = c.on && A.itemsRect(c.on); return r ? spotFor(toScreen(r), 340, 160) : [v.left + v.width / 2 - 170, v.top + 80]; })();
    T = { kind: kind || (c.ai ? 'claude' : 'comment'), c, target: target || null }; chip.hidden = true; show(at); render();
    setTimeout(() => { const ta = card.querySelector('textarea'); if (ta) { ta.focus(); if (prefill) { ta.value = prefill; grow(ta); } } }, 30);
  }
  function show(at) {
    const was = !card.hidden; card.hidden = false; T.at = at; card.style.left = at[0] + 'px'; card.style.top = at[1] + 'px';
    if (!was) { card.classList.remove('in'); void card.offsetWidth; card.classList.add('in'); const tick = () => { if (card.hidden) return; outline(); requestAnimationFrame(tick); }; requestAnimationFrame(tick); }
  }
  function fit() {   // keep the whole card inside the page area
    if (card.hidden || !T) return; const v = vp.getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight;
    let [x, y] = T.at; x = Math.max(v.left + 8, Math.min(v.right - w - 8, x)); y = Math.max(v.top + 8, Math.min(v.bottom - h - 8, y));
    card.style.left = x + 'px'; card.style.top = y + 'px'; outline();
  }
  function outline() {
    const ids = T && (T.c ? T.c.on : T.target && !T.target.text ? T.target.ids : null), r = !card.hidden && ids && A.itemsRect(ids);
    if (!r) { hl.hidden = true; return; } const q = toScreen(r); hl.hidden = false;
    Object.assign(hl.style, { left: q[0] - 5 + 'px', top: q[1] - 5 + 'px', width: q[2] - q[0] + 10 + 'px', height: q[3] - q[1] + 10 + 'px' });
  }
  A.threadHover = (c, on) => { if (!card.hidden) return; if (!on) { hl.hidden = true; return; } const r = c.on && A.itemsRect(c.on); if (!r) return; const q = toScreen(r); hl.hidden = false; Object.assign(hl.style, { left: q[0] - 5 + 'px', top: q[1] - 5 + 'px', width: q[2] - q[0] + 10 + 'px', height: q[3] - q[1] + 10 + 'px' }); };
  (A.placeHooks = A.placeHooks || []).push(() => { if (card.hidden || !T) return; if (T.c) { const p = R().pinAt(T.c), v = vp.getBoundingClientRect(); if (p && T.c.on) T.at = [v.left + p[0] + 36, v.top + p[1]]; } else if (T.target && !T.target.text) { const r = A.itemsRect(T.target.ids); if (r) T.at = spotFor(toScreen(r), card.offsetWidth, 120); } fit(); });
  const grow = ta => { ta.style.height = 'auto'; ta.style.height = Math.min(140, ta.scrollHeight) + 'px'; };
  function close() { if (card.hidden) return; hl.hidden = true; A.gone(card, 'out-pop', () => { card.hidden = true; card.innerHTML = ''; T = null; later(); }); }
  addEventListener('keydown', e => { if (e.key === 'Escape' && !card.hidden && !document.querySelector('.menu,.qs')) { e.preventDefault(); close(); } });
  addEventListener('pointerdown', e => { if (!card.hidden && !card.contains(e.target) && !e.target.closest('.menu,#clPane,.dlg,.cpin,#clchip')) close(); }, true);

  const msgHtml = (by, at, text, extra, quote) => '<div class="ct-msg' + (by === CL ? ' ai' : '') + '"><div class="ct-who"><i style="background:' + col(by) + '"></i><b>' + esc(who(by)) + '</b><span title="' + esc(R().full(at)) + '">' + esc(R().when(at)) + '</span></div>' + (quote ? '<div class="ct-quote">' + esc(quote) + '</div>' : '') + '<div class="ct-tx">' + (by === CL ? A.Claude.md(text) : esc(text).replace(/\n/g, '<br>')) + '</div>' + (extra || '') + '</div>';
  function render() {
    if (!T || card.hidden) return; const c = T.c, ai = T.kind === 'claude', run = c && live[c.id];
    const ta0 = card.querySelector('.ct-in textarea'), keep = ta0 ? ta0.value : '', hadFocus = !!ta0 && document.activeElement === ta0;
    card.className = (ai ? 'ai' : '') + (run ? ' working' : '') + (card.classList.contains('in') ? ' in' : '');
    let h = '<div class="ct-head">';
    if (!c) h += '<div class="ct-seg"><button data-k="claude" class="' + (ai ? 'on' : '') + '"><i class="cldot"></i>Ask Claude</button><button data-k="comment" class="' + (ai ? '' : 'on') + '">' + SVG(IC.cmt) + 'Comment</button></div><span class="ct-what">about ' + esc(whatOf(T.target)) + '</span>';
    else h += '<div class="ct-seg sm"><button data-k="claude" class="' + (ai ? 'on' : '') + '" title="Your message goes to Claude"><i class="cldot"></i>Claude</button><button data-k="comment" class="' + (ai ? '' : 'on') + '" title="A plain reply">' + SVG(IC.cmt) + '</button></div><span class="ct-what">' + esc(T.target && T.target.text ? whatOf(T.target) : whatOfC(c)) + '</span><button class="ct-b" data-k="resolve" title="' + (c.done ? 'Reopen' : 'Resolve (hide the pin)') + '">' + SVG(IC.check) + '</button><button class="ct-b" data-k="more" title="More">' + SVG(IC.more) + '</button>';
    h += '<button class="ct-b" data-k="close" title="Close (Esc)">' + SVG(IC.x) + '</button></div>';
    if (c) {
      h += '<div class="ct-list">' + msgHtml(c.by, c.at, c.text);
      for (const r of c.replies || []) h += msgHtml(r.by, r.at, r.text, r.steps && r.steps.length ? '<details class="ct-steps"><summary>' + r.steps.length + ' step' + (r.steps.length > 1 ? 's' : '') + ' on the page</summary>' + r.steps.map(s => '<div>✓ ' + esc(s) + '</div>').join('') + '</details>' : '', r.quote);
      if (run) h += '<div class="ct-msg ai live"><div class="ct-who"><i style="background:' + col(CL) + '"></i><b>Claude</b><span>working…</span></div>' + (run.text ? '<div class="ct-tx">' + A.Claude.md(run.text) + '</div>' : '') + '<div class="ct-step"><i class="spin"></i><span>' + esc(run.steps.length ? run.steps[run.steps.length - 1] + '…' : 'Starting…') + '</span></div></div>';
      h += '</div>';
    }
    if (ai && !run && (!c || T.target)) h += '<div class="ct-q">' + QUICK[T.target && T.target.text ? 'text' : 'items'].map(([n, p], i) => '<button data-q="' + i + '">' + esc(n) + '</button>').join('') + '</div>';
    const ph = !c ? (ai ? 'What should Claude do?' : 'Write a comment') : ai ? 'Ask Claude…' : 'Reply…';
    h += '<div class="ct-in"><textarea rows="1" placeholder="' + ph + '"></textarea><button class="clsend' + (ai || !c ? '' : ' plain') + '" title="' + (run ? 'Stop' : 'Send (Enter)') + '">' + (run ? '<svg viewBox="0 0 20 20"><rect x="5.5" y="5.5" width="9" height="9" rx="1.5"/></svg>' : SVG(IC.send)) + '</button></div>';
    if (c && c.ai) h += '<div class="ct-foot"><button data-k="review">Review Claude’s changes</button><button data-k="pane">Open in Claude pane</button></div>';
    card.innerHTML = h;
    const ta = card.querySelector('textarea'); ta.value = keep; grow(ta); if (hadFocus) ta.focus();
    ta.oninput = () => grow(ta); ta.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } if (e.key === 'Escape') { e.preventDefault(); close(); } };
    card.querySelector('.clsend').onclick = () => run ? A.Claude.stop() : send();
    card.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { ta.value = QUICK[T.target && T.target.text ? 'text' : 'items'][+b.dataset.q][1]; send(); });
    card.querySelectorAll('[data-k]').forEach(b => b.onclick = e => act(b.dataset.k, e));
    const l = card.querySelector('.ct-list'); if (l) l.scrollTop = l.scrollHeight;
    fit();
  }
  function act(k, e) {
    const c = T && T.c;
    if (k === 'claude' || k === 'comment') { T.kind = k; render(); card.querySelector('textarea').focus(); }
    if (k === 'close') close();
    if (k === 'resolve' && c) { R().markDone(c, !c.done); if (c.done) close(); else render(); }
    if (k === 'more' && c) A.menu(e.clientX - 150, e.clientY + 8, [{ head: 'Thread' }, ['Show in the Review pane', () => { R().openPane('comments'); }], ['Copy the thread', () => { navigator.clipboard && navigator.clipboard.writeText([c, ...(c.replies || [])].map(m => who(m.by) + ': ' + m.text).join('\n\n')); A.toast('Copied'); }], null, ['Delete the thread', () => { R().delComment(c); close(); }]]);
    if (k === 'review') R().openPane('changes');
    if (k === 'pane') { close(); A.askClaude(); }
  }
  function send() {
    const ta = card.querySelector('textarea'), text = ta.value.trim(); if (!text || !T) return;
    const me = R().me().id, ai = T.kind === 'claude';
    if (ai && (!NAT || !NAT.claudeAsk)) return A.toast('Asking Claude works in the InkNote app.');
    if (ai && A.Claude.isBusy()) return A.toast('Claude is still working on something. Wait a moment or stop it.');
    ta.value = '';
    if (!T.c) {   // the first message makes the thread
      const tg = T.target; let c;
      if (tg.text && !ai) {   // a comment on words: the words are marked in the text, as before
        const g = getSelection(); try { g.removeAllRanges(); g.addRange(tg.range); } catch (_) { }
        c = R().newComment(null, { text });
      }
      if (!c) {
        const r = A.itemsRect(tg.ids) || tg.w || [0, 0, 0, 0];
        c = { id: 'c' + uid(), by: me, at: Date.now(), text, replies: [], done: false, on: tg.ids.slice(), x: r[2], y: r[1] };
        if (tg.text) { c.quote = tg.text.slice(0, 140); c.sel = true; }
        if (ai) c.ai = true; R().addComment(c);
      }
      T.c = c; render();
      if (ai) ask(c, text, true, !!tg.text);
      if (T) { T.target = null; render(); }
      return;
    }
    const c = T.c, tq = T.target && T.target.text; (c.replies = c.replies || []).push(Object.assign({ by: me, at: Date.now(), text }, tq ? { quote: tq.slice(0, 140) } : {})); A.dirty(); R().refresh(); R().pins();
    const wantAI = ai || /^\s*@claude\b/i.test(text);
    if (wantAI) { if (!NAT || !NAT.claudeAsk) { render(); return A.toast('Asking Claude works in the InkNote app.'); } if (A.Claude.isBusy()) { render(); return A.toast('Claude is still working on something.'); } c.ai = true; T.kind = 'claude'; ask(c, text.replace(/^\s*@claude\b[,:]?\s*/i, ''), false, !!tq); if (T) { T.target = null; render(); } }
    else if (T) { T.target = null; render(); return; }
    else render();
  }
  // Claude works on the page; its words become its reply in the thread
  function ask(c, text, first, selNow) {
    R().claude.ensure(); c.chat = c.chat || { session: null, started: false };
    const hist = [c, ...(c.replies || [])].slice(0, -1).map(m => who(m.by) + ': ' + m.text).join(' / ');
    const ctx = 'This request comes from a comment thread on the page' + (c.on ? ' about ' + (selNow ? 'the selected text in text box ' + c.on[0] : 'these items: ' + c.on.join(', ')) : '') + '.' + (!c.chat.started && hist && !first ? ' The thread so far: ' + hist.slice(0, 1500) : '') + ' When you are done, end with a short reply (one to three sentences) that says what you did or answers the question; it is posted as your reply in the thread.';
    const L = live[c.id] = { steps: [], text: '' }; render();
    A.Claude.ask(text, {
      items: selNow ? null : c.on, noSel: !selNow, chat: c.chat, context: ctx,
      view: {
        step: n => { L.steps.push(n); L.base = (L.all || '').length; L.text = ''; if (T && T.c === c) render(); },
        text: all => { L.all = all; L.text = all.slice(L.base || 0).trim(); if (T && T.c === c) { const x = card.querySelector('.ct-msg.live .ct-tx'); if (x) { x.innerHTML = A.Claude.md(L.text); const l = card.querySelector('.ct-list'); l.scrollTop = l.scrollHeight; } else render(); } },
        done: (note, setup) => {
          delete live[c.id]; const said = String(L.text || '').trim() || String(L.all || '').trim(), plain = note ? String(note).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : '';
          (c.replies = c.replies || []).push({ by: CL, at: Date.now(), text: said || plain || 'Done.', steps: L.steps.slice(-12) });
          A.dirty(); R().refresh(); R().pins(); if (T && T.c === c) render(); if (setup) A.askClaude();
        }
      }
    });
  }

  // ---------- hover over something with comments: read them right there ----------
  const hov = document.createElement('div'); hov.id = 'cthov'; hov.hidden = true; document.body.append(hov);
  let hovC = null, hovF = 0, lastE = null;
  function hoverAt(e) {
    hovF = 0; if (!A.page || !card.hidden || e.buttons || st().cmtHover === false || st().showCmt === false || document.body.classList.contains('idrag')) return hideHov();
    const pin = e.target.closest && e.target.closest('.cpin'); let c = pin ? (A.page.comments || []).find(x => x.id === pin.dataset.c) : null;
    if (!c) { const v = vp.getBoundingClientRect(), wx = (e.clientX - v.left - A.cam.x) / A.cam.s, wy = (e.clientY - v.top - A.cam.y) / A.cam.s, pad = 6 / A.cam.s;
      c = (A.page.comments || []).find(x => { if (x.done || !x.on) return false; const r = A.itemsRect(x.on); return r && wx >= r[0] - pad && wx <= r[2] + pad && wy >= r[1] - pad && wy <= r[3] + pad; }); }
    if (!c) return hideHov(); if (c === hovC && !hov.hidden) return;
    hovC = c; const all = [c, ...(c.replies || [])], show = all.slice(-3), more = all.length - show.length;
    hov.innerHTML = (more > 0 ? '<div class="hv-more">' + more + ' earlier message' + (more > 1 ? 's' : '') + '</div>' : '') + show.map(m => { const t = m.text.replace(/[*`#>]+/g, '').replace(/\s+/g, ' ').trim(); return '<div class="hv-m"><i style="background:' + col(m.by) + '"></i><b>' + esc(who(m.by)) + '</b> ' + esc(t.length > 140 ? t.slice(0, 140) + '…' : t) + '</div>'; }).join('') + '<div class="hv-foot">Click the pin to open</div>';
    const p = R().pinAt(c), v = vp.getBoundingClientRect(); if (!p) return hideHov();
    hov.hidden = false; hov.classList.remove('in'); void hov.offsetWidth; hov.classList.add('in');
    let x = v.left + p[0] + 34, y = v.top + p[1]; if (x + hov.offsetWidth > v.right - 8) x = v.left + p[0] - hov.offsetWidth - 8;
    hov.style.left = Math.max(v.left + 8, x) + 'px'; hov.style.top = Math.max(v.top + 8, Math.min(v.bottom - hov.offsetHeight - 8, y)) + 'px';
  }
  function hideHov() { hovC = null; hov.hidden = true; }
  vp.addEventListener('pointermove', e => { lastE = e; if (!hovF) hovF = requestAnimationFrame(() => hoverAt(lastE)); }, { passive: true });
  vp.addEventListener('pointerleave', hideHov);


  // ---------- ways in ----------
  A.openThread = openThread;
  A.Claude.inline = prefill => open('claude', prefill);
  A.commentHere = () => open('comment');
  A.commentItems = () => { if (textSel() || !current()) return false; open('comment'); return true; };
  A.selExtra = () => [null, { row: [['Cut', () => A.cutSel()], ['Copy', () => A.copySel()], ['Duplicate', () => A.tool === 'shape' ? Shapes.duplicate() : A.dupSel()]] }, ['Comment', () => setTimeout(() => open('comment'), 20)], ['Ask Claude…', () => setTimeout(() => open('claude'), 20)], null];
  const opened = A.onOpen; A.onOpen = () => { opened && opened(); if (!card.hidden) { hl.hidden = true; card.hidden = true; card.innerHTML = ''; T = null; } };
})();
