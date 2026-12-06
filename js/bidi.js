// Right-to-left writing (Arabic, Hebrew, Persian, Urdu…): every paragraph takes the direction of its first letter and
// lines up on that side; new text boxes start in the language of the keyboard; right-to-left boxes grow to the left.
// A paragraph's direction can also be set by hand (Text pane > Direction, or Ctrl + right Shift / Ctrl + left Shift).
(() => {
  const A = App, $ = s => document.querySelector(s);
  const LET = /\p{L}/u, RTL = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Adlam}]/u;
  const dirOf = s => { const m = LET.exec(s || ''); return m ? (RTL.test(m[0]) ? 'rtl' : 'ltr') : null; };
  const BLOCK = 'p,div,li,h1,h2,h3,h4,h5,h6,blockquote,td,th,dd,dt';
  const SKIP = '.obj.code,pre,code,.katex,.mq,[contenteditable=false],[data-nodir]';
  const st = () => (A.tree && A.tree.settings) || {};

  // the paragraph the caret is in (or the editable itself when its text is not in paragraphs)
  function blockAt(n, root) {
    let e = n && (n.nodeType === 1 ? n : n.parentElement);
    while (e && e !== root && !e.matches(BLOCK)) e = e.parentElement;
    return e && root.contains(e) ? e : root;
  }
  // a paragraph's own text, without the paragraphs inside it
  function ownText(b) {
    if (!b.querySelector(BLOCK)) return b.textContent;
    let s = ''; const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
    for (let t = w.nextNode(); t; t = w.nextNode()) { let p = t.parentElement; while (p && p !== b && !p.matches(BLOCK)) p = p.parentElement; if (p === b) s += t.data; if (s.length > 400) break; }
    return s;
  }
  function fixBlock(b) {
    if (!b || b.dataset.dl || (b.closest && b.closest(SKIP))) return;
    const d = dirOf(ownText(b)); if (d && b.getAttribute('dir') !== d) b.setAttribute('dir', d);
  }
  function fixAll(root) {
    if (!root || (root.closest && root.closest(SKIP))) return;
    const list = root.querySelectorAll(BLOCK); if (list.length > 3000) return;
    list.forEach(fixBlock); if (!list.length || ownText(root).trim()) fixBlock(root);
  }
  // the direction a text box reads in: its first paragraph that has letters
  function boxDir(body) {
    for (const b of body.querySelectorAll(BLOCK)) { if (b.closest(SKIP)) continue; const d = b.dataset.dl ? b.getAttribute('dir') : dirOf(ownText(b)); if (d) return d; }
    return dirOf(body.textContent);
  }

  // ---------- which language is being typed ----------
  // The desktop app tells us the keyboard language of the InkNote window (a tiny Windows helper watches it). Without
  // it (or before it answers), the language of the last letters typed is used.
  const RTL_LANG = new Set([0x01, 0x0d, 0x29, 0x20, 0x5a, 0x65, 0x63, 0x80, 0x59, 0x92, 0x3d, 0x8c, 0x46]);
  let kbDir = null, lastDir = null;
  const NAT = window.inkNative && inkNative.onKbLang ? inkNative : null;
  const setKb = id => { if (typeof id === 'number' && id > 0) { const was = kbDir; kbDir = RTL_LANG.has(id & 0x3ff) ? 'rtl' : 'ltr'; if (was !== kbDir && A.onTypeDir) A.onTypeDir(kbDir); } };
  if (NAT) { NAT.onKbLang(setKb); NAT.kbLang().then(setKb).catch(() => { }); }
  A.typeDir = () => { const s = st().textDir; if (s === 'ltr' || s === 'rtl') return s; return kbDir || lastDir || 'ltr'; };

  // ---------- as you type: each paragraph follows its first letter ----------
  document.addEventListener('beforeinput', e => { const d = dirOf(e.data); if (d) lastDir = d; }, true);
  document.addEventListener('input', e => {
    const r = e.target; if (!r || !r.isContentEditable || r.closest(SKIP)) return;
    const root = r.closest('[contenteditable=true]') || r;
    if (e.inputType && /Paste|Drop|Replacement|Yank|insertReplacementText/.test(e.inputType)) return fixAll(root);
    const s = getSelection(); if (!s.rangeCount) return;
    const b = blockAt(s.anchorNode, root); fixBlock(b);
    // Enter: the new paragraph is a copy of the one before; it keeps that direction until it gets letters of its own
  }, true);

  // set by hand: 'ltr', 'rtl', or 'auto' (follow the first letter again)
  function setDir(blocks, d) {
    for (const b of blocks) {
      if (d === 'auto') { delete b.dataset.dl; b.removeAttribute('dir'); fixBlock(b); }
      else { b.dataset.dl = '1'; b.setAttribute('dir', d); }
    }
  }
  const selBlocks = () => {
    if (A.blocksIn) { const l = A.blocksIn(); if (l && l.length) return l; }
    const s = getSelection(), a = document.activeElement; if (!s.rangeCount || !a || !a.isContentEditable) return [];
    return [blockAt(s.anchorNode, a)];
  };
  A.Bidi = { dirOf, fixBlock, fixAll, boxDir, setDir, blockAt };

  // Ctrl + right Shift: right to left; Ctrl + left Shift: left to right (as in Word)
  let combo = null;
  document.addEventListener('keydown', e => {
    if ((e.key === 'Shift' && e.ctrlKey) || (e.key === 'Control' && e.shiftKey)) { if (!e.altKey && !e.metaKey) combo = combo || { side: null }; if (combo && e.key === 'Shift') combo.side = e.code === 'ShiftRight' ? 'rtl' : 'ltr'; }
    else if (e.key !== 'Shift' && e.key !== 'Control') combo = null;
  }, true);
  document.addEventListener('keyup', e => {
    if (!combo || (e.key !== 'Shift' && e.key !== 'Control')) return;
    const c = combo; combo = null;
    if (st().dirKeys === false) return;
    const side = c.side; if (!side) return;
    const a = document.activeElement; if (!a || !a.isContentEditable || a.closest(SKIP)) return;
    const bl = selBlocks(); if (!bl.length) return;
    setDir(bl, side); a.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'formatSetBlockTextDirection' }));
    if (A.toast) A.toast(side === 'rtl' ? 'Right to left' : 'Left to right');
  }, true);
  addEventListener('blur', () => { combo = null; });

  // ---------- Text pane > Direction, and the setting for new text ----------
  const ready = A.onReady; A.onReady = () => {
    ready && ready();
    const pd = $('#pDir'); if (pd) pd.onchange = () => { const v = pd.value; A.fmt && A.fmt(() => setDir(selBlocks(), v)); };
    const td = $('#textDir'); if (td) { td.value = st().textDir || 'auto'; td.onchange = () => { st().textDir = td.value; A.dirty(); }; }
  };
  document.addEventListener('selectionchange', () => {
    const pd = $('#pDir'); if (!pd || pd.offsetParent === null) return;
    const s = getSelection(), a = document.activeElement; if (!s.rangeCount || !a || !a.isContentEditable) return;
    const b = blockAt(s.anchorNode, a), v = b && b.dataset.dl ? b.getAttribute('dir') || 'auto' : 'auto'; if (pd.value !== v) pd.value = v;
  });
})();
