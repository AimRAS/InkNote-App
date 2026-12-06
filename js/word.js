// Word documents (.docx). The file is drawn as real, editable text on sheets of paper (one per page of the document),
// under the ink, so you can type in it and also write, highlight and place things on it like on a PDF.
// Every paragraph of the file gets an invisible mark when it is drawn; when you change something, only the paragraphs,
// tables, pictures, headers or footers you touched are rewritten inside the file, so everything else in the document
// stays exactly as Word made it. Ctrl+S writes the file back; your ink and notes travel inside it for InkNote.
(() => {
  const A = App, $ = s => document.querySelector(s), vp = $('#viewport');
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main', W15 = 'http://schemas.microsoft.com/office/word/2012/wordml';
  const WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing', DML = 'http://schemas.openxmlformats.org/drawingml/2006/main';
  const MARK = 'inkp', PMARK = 'inkq';   // marks in the document itself, and in its headers and footers (inkq<part>_<n>)
  const layer = document.createElement('div'); layer.id = 'wordLayer'; vp.insertBefore(layer, $('#pdfText'));
  const styles = document.createElement('div'); styles.id = 'wordStyles'; document.body.append(styles);
  A.ADDONS.word = { name: 'Word documents', desc: 'Open, edit and save .docx files', size: '0.2 MB', js: ['addons/word/jszip.min.js', 'addons/word/docx-preview.min.js'] };

  let cur = null;   // the document on screen: { id, file, wraps: [{ el, sec, art }], snap, parts, psnap, lvl, fold, tsig, locked, dirty }
  const isWord = pg => !!(pg && pg.doc && pg.doc.word);
  const kids = (x, name) => [...x.childNodes].filter(n => n.nodeType === 1 && n.localName === name);
  const kid = (x, name) => kids(x, name)[0] || null;
  const mk = (xd, name, attrs) => { const e = xd.createElementNS(W, 'w:' + name); for (const k in attrs || {}) e.setAttributeNS(W, 'w:' + k, attrs[k]); return e; };
  const parse = xml => new DOMParser().parseFromString(xml, 'application/xml');
  const ser = xd => new XMLSerializer().serializeToString(xd);
  const xparas = xd => [...xd.getElementsByTagNameNS(W, 'p')];
  const up = (x, name) => { for (let p = x && x.parentNode; p; p = p.parentNode) if (p.localName === name && p.namespaceURI === W) return p; return null; };
  const hex = c => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(c || ''); if (!m || (m[4] !== undefined && +m[4] === 0)) return null; return [m[1], m[2], m[3]].map(v => (+v).toString(16).padStart(2, '0')).join('').toUpperCase(); };
  // Word wants the settings inside a paragraph, run or cell in a fixed order
  const ORDER = {
    pPr: 'pStyle keepNext keepLines pageBreakBefore framePr widowControl numPr suppressLineNumbers pBdr shd tabs suppressAutoHyphens kinsoku wordWrap overflowPunct topLinePunct autoSpaceDE autoSpaceDN bidi adjustRightInd snapToGrid spacing ind contextualSpacing mirrorIndents suppressOverlap jc textDirection textAlignment textboxTightWrap outlineLvl divId cnfStyle collapsed rPr sectPr pPrChange'.split(' '),
    tcPr: 'cnfStyle tcW gridSpan hMerge vMerge tcBorders shd noWrap tcMar textDirection tcFitText vAlign hideMark'.split(' '),
    tblPr: 'tblStyle tblpPr tblOverlap bidiVisual tblStyleRowBandSize tblStyleColBandSize tblW jc tblCellSpacing tblInd tblBorders shd tblLayout tblCellMar tblLook'.split(' ')
  };
  function put(pr, el) { const ord = ORDER[pr.localName] || [], at = ord.indexOf(el.localName); const old = kid(pr, el.localName); if (old) { old.replaceWith(el); return el; } const before = [...pr.childNodes].find(n => n.nodeType === 1 && ord.indexOf(n.localName) > at && at >= 0); pr.insertBefore(el, before || null); return el; }
  const prOf = (xd, x, name) => { let pr = kid(x, name); if (!pr) { pr = mk(xd, name); x.insertBefore(pr, x.firstChild); } return pr; };

  // ---------- reading the file ----------
  function marked(xml, prefix, base) {   // the same part with a numbered, invisible bookmark at the start of every paragraph
    const xd = parse(xml);
    xparas(xd).forEach((x, i) => { const s = mk(xd, 'bookmarkStart', { id: base + i, name: prefix + i }), e = mk(xd, 'bookmarkEnd', { id: base + i }), pr = kid(x, 'pPr'); x.insertBefore(e, pr ? pr.nextSibling : x.firstChild); x.insertBefore(s, e); });
    return ser(xd);
  }
  const SIMPLE = new Set(['pPr', 'r', 'rPr', 't', 'tab', 'br', 'proofErr', 'bookmarkStart', 'bookmarkEnd', 'lastRenderedPageBreak']);
  // a paragraph of plain formatted text can be rewritten from what is on screen; one that holds pictures, fields, links or
  // notes is only changed where its words changed, and only when its words on screen match the file letter for letter
  function simple(xp) { for (const n of xp.getElementsByTagName('*')) { if (n.namespaceURI !== W) return false; let p = n, inPr = false; while (p && p !== xp) { if (p.localName === 'pPr' || p.localName === 'rPr') inPr = true; p = p.parentNode; } if (!inPr && !SIMPLE.has(n.localName)) return false; if (n.localName === 'br' && n.getAttributeNS(W, 'type')) return false; } return true; }
  const xtext = xp => [...xp.getElementsByTagNameNS(W, 't')].map(t => t.textContent).join('');
  const dtext = el => { const c = el.cloneNode(true); c.querySelectorAll('.docx-tab-stop').forEach(x => x.remove()); return c.textContent.replace(/\u200b/g, ''); };
  const markOf = (p, prefix) => { const m = p.querySelector('span[id^="' + prefix + '"]'), v = m && m.id.slice(prefix.length); return m && /^\d+$/.test(v) ? +v : -1; };
  const BLK = 'p,h1,h2,h3,h4,h5,h6,li,blockquote';
  const blocks = root => [...root.querySelectorAll(BLK)].filter(b => !b.querySelector(BLK));
  const drawingsOf = xp => [...xp.getElementsByTagNameNS(W, 'drawing')].filter(d => up(d, 'p') === xp);
  async function bytesOf(pg) { const d = await Store.get('kv', 'file:' + pg.doc.word.file); if (!d) throw new Error('The Word file is missing'); return new Uint8Array(d); }
  const partNames = zip => Object.keys(zip.files).filter(n => /^word\/(header|footer)\d*\.xml$/.test(n)).sort();
  function levels(stylesXml, xps) {   // which paragraphs are headings (level 1-9), from their style or their own outline level
    const byStyle = {}; for (const m of (stylesXml || '').matchAll(/<w:style\b[^>]*w:styleId="([^"]+)"[^>]*>([\s\S]*?)<\/w:style>/g)) { const nm = /<w:name w:val="heading (\d)"/i.exec(m[2]), ol = /<w:outlineLvl w:val="(\d)"/.exec(m[2]); if (nm) byStyle[m[1]] = +nm[1]; else if (ol && +ol[1] < 9) byStyle[m[1]] = +ol[1] + 1; }
    const out = new Map(); xps.forEach((x, i) => { const pr = kid(x, 'pPr'); if (!pr) return; const ps = kid(pr, 'pStyle'), ol = kid(pr, 'outlineLvl'), v = ol ? +ol.getAttributeNS(W, 'val') : -1; const l = v >= 0 && v < 9 ? v + 1 : ps ? byStyle[ps.getAttributeNS(W, 'val')] : 0; if (l) out.set(i, l); });
    return out;
  }
  const isFolded = xp => { const pr = kid(xp, 'pPr'); return !!(pr && [...pr.childNodes].some(n => n.localName === 'collapsed')); };

  // ---------- fonts ----------
  // Office's newer fonts (Aptos and friends) are not installed for other apps: InkNote loads them from Office's own
  // folder on this computer, so the document looks as it does in Word. Nothing about fonts is ever changed in the file.
  const fontsDone = new Set(); let cloud = null;
  async function fonts() {
    const css = styles.textContent || '', want = new Set(); for (const m of css.matchAll(/(?:font-family|-font)\s*:\s*([^;}]+)/g)) for (const f of m[1].split(',')) { const n = f.replace(/["']/g, '').trim(); if (n && !/^(var\(|serif|sans-serif|monospace|inherit|initial)/.test(n)) want.add(n); }
    const N = window.inkNative;
    if (N && N.cloudFonts) {
      if (!cloud) try { cloud = await N.cloudFonts() || []; } catch (e) { cloud = []; }
      for (const fam of want) {
        if (fontsDone.has(fam) || !cloud.some(c => c.toLowerCase() === fam.toLowerCase())) continue; fontsDone.add(fam);
        try { for (const buf of await N.cloudFont(fam) || []) { const u = new Uint8Array(buf), info = faceInfo(u); if (!info) continue; const ff = new FontFace(fam, u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength), info); await ff.load(); document.fonts.add(ff); } } catch (e) { console.warn('font', fam, e); }
      }
    }
    // a look-alike for the Office fonts that could not be found, instead of the browser's serif default
    let alias = ''; for (const fam of want) if (/^Aptos/i.test(fam) && !fontsDone.has(fam)) for (const [w, s, l] of [[400, 'normal', 'Segoe UI'], [700, 'normal', 'Segoe UI Bold'], [400, 'italic', 'Segoe UI Italic'], [700, 'italic', 'Segoe UI Bold Italic']]) alias += '@font-face{font-family:"' + fam + '";font-weight:' + w + ';font-style:' + s + ';src:local("' + fam + '"),local("' + l + '"),local("Calibri"),local("Carlito"),local("Arial")}';
    let el = $('#wordFontAlias'); if (!el) { el = document.createElement('style'); el.id = 'wordFontAlias'; document.head.append(el); } if (el.textContent !== alias) el.textContent = alias;
    if (document.fonts.ready) await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]);
  }
  function faceInfo(u) {   // weight and slant of a font file, from its OS/2 table
    try { const d = new DataView(u.buffer, u.byteOffset, u.byteLength); if (d.getUint32(0) === 0x74746366) return null; const n = d.getUint16(4);
      for (let i = 0; i < n; i++) { const o = 12 + i * 16; if (d.getUint32(o) === 0x4f532f32) { const off = d.getUint32(o + 8), wt = d.getUint16(off + 4), sel = d.getUint16(off + 62); return { weight: String(Math.max(100, Math.min(900, wt))), style: sel & 1 ? 'italic' : 'normal' }; } }
      return { weight: '400', style: 'normal' };
    } catch (e) { return null; }
  }

  // ---------- drawing the document ----------
  async function draw(pg) {
    const mine = cur = { id: pg.id, file: pg.doc.word.file, wraps: [], snap: new Map(), parts: [], psnap: new Map(), lvl: new Map(), fold: new Set(), tsig: new Map(), locked: 0, dirty: false };
    layer.innerHTML = ''; layer.hidden = false;
    try {
      await A.need('word'); const zip = await JSZip.loadAsync(await bytesOf(pg)), xml = await zip.file('word/document.xml').async('string');
      const xps = xparas(parse(xml)), pxps = []; zip.file('word/document.xml', marked(xml, MARK, 900000));
      let sx = ''; try { sx = await zip.file('word/styles.xml').async('string'); } catch (e) { }
      mine.lvl = levels(sx, xps); xps.forEach((x, i) => { if (isFolded(x)) mine.fold.add(i); });
      mine.parts = partNames(zip);
      for (let k = 0; k < mine.parts.length; k++) { const px = await zip.file(mine.parts[k]).async('string'); pxps[k] = xparas(parse(px)); zip.file(mine.parts[k], marked(px, PMARK + k + '_', 700000 + k * 2000)); }
      const stage = document.createElement('div'); stage.className = 'wstage obj word'; layer.append(stage);
      await docx.renderAsync(await zip.generateAsync({ type: 'blob' }), stage, styles, { className: 'docx', inWrapper: false, breakPages: true, ignoreLastRenderedPageBreak: false, useBase64URL: true, renderHeaders: true, renderFooters: true, renderFootnotes: true });
      if (cur !== mine || A.page !== pg) { stage.remove(); return; }
      await fonts(); if (cur !== mine || A.page !== pg) { stage.remove(); return; }
      [...stage.querySelectorAll(':scope > section')].forEach(sec => addWrap(mine, sec));
      stage.remove();
      const lockIf = (p, xp) => { if (!simple(xp) && xtext(xp) !== dtext(p)) { p.contentEditable = 'false'; p.classList.add('wlock'); p.title = 'This paragraph holds special content (a field, note or object). It can be read and annotated here; change its words in Word.'; mine.locked++; } };
      for (const w of mine.wraps) {
        for (const p of blocks(w.art)) {
          const n = markOf(p, MARK); if (n < 0 || !xps[n]) continue;
          const imgs = [...p.querySelectorAll('img')], drs = drawingsOf(xps[n]); if (imgs.length && imgs.length === drs.length) { imgs.forEach((im, i) => { im.dataset.di = i; im.dataset.dw = Math.round(im.offsetWidth); }); p.dataset.imgs = imgs.length; }
          if (mine.lvl.has(n)) { p.dataset.h = mine.lvl.get(n); if (mine.fold.has(n)) p.classList.add('wcol'); }
          mine.snap.set(n, p.innerHTML); lockIf(p, xps[n]);
        }
        for (const hf of w.sec.querySelectorAll(':scope > header, :scope > footer')) for (const p of blocks(hf)) {
          const m = p.querySelector('span[id^="' + PMARK + '"]'), r = m && /^inkq(\d+)_(\d+)$/.exec(m.id); if (!r) continue; const k = +r[1], n = +r[2];
          hf.dataset.part = k; if (!mine.psnap.has(k)) mine.psnap.set(k, new Map()); if (!mine.psnap.get(k).has(n)) mine.psnap.get(k).set(n, p.innerHTML);
          if (pxps[k] && pxps[k][n]) lockIf(p, pxps[k][n]);
        }
      }
      for (const t of tables()) { const k = tkey(t); if (k >= 0) mine.tsig.set(k, tsig(t)); }
      fold(); reflow(); measure(true); watch();
      A.positionObjs(); A.redraw(); outline();
    } catch (e) { if (e.message !== 'off') { console.error(e); A.toast('This Word document could not be shown: ' + (e.message || e)); } }
  }
  function addWrap(c, sec, after) {
    const el = document.createElement('div'); el.className = 'obj word'; el.append(sec);
    const art = sec.querySelector(':scope > article') || sec; art.classList.add('body', 'wbody'); art.contentEditable = 'true'; art.spellcheck = false;
    for (const hf of sec.querySelectorAll(':scope > header, :scope > footer')) { hf.classList.add('body', 'wbody', 'whf'); hf.contentEditable = 'true'; hf.spellcheck = false; }
    const w = { el, sec, art };
    if (after) { after.el.after(el); c.wraps.splice(c.wraps.indexOf(after) + 1, 0, w); } else { layer.append(el); c.wraps.push(w); }
    return w;
  }

  // ---------- pages ----------
  // Text that does not fit on its page moves to the next one, between paragraphs and between the rows of a table,
  // the way Word lays it out; when room appears again it moves back.
  const pageH = sec => parseFloat(getComputedStyle(sec).minHeight) || 0;
  function limitOf(w) { const sec = w.sec, foot = sec.querySelector(':scope > footer'); return sec.getBoundingClientRect().top + (pageH(sec) - (parseFloat(getComputedStyle(sec).paddingBottom) || 0) - (foot ? foot.offsetHeight : 0)) * scaleOf(sec); }
  const scaleOf = el => { const r = el.getBoundingClientRect(); return el.offsetWidth ? r.width / el.offsetWidth : 1; };
  const shown = c => !c.classList.contains('whid');
  function splitTable(t, limit) {   // the rows that do not fit go into a continuation of the same table
    const rows = [...t.rows], r = rows.findIndex(x => x.getBoundingClientRect().bottom > limit + 1); if (r <= 0) return null;
    const c = t.cloneNode(false), cg = t.querySelector(':scope > colgroup'); if (cg) c.append(cg.cloneNode(true)); c.dataset.cont = 1;
    const par = rows[r].parentNode, body = par === t ? c : par.cloneNode(false); body.append(...rows.slice(r)); if (body !== c) c.append(body); t.after(c); return c;
  }
  function joinTables(art) { for (const t of [...art.querySelectorAll(':scope > table[data-cont]')]) { const pv = t.previousElementSibling; if (pv && pv.tagName === 'TABLE') { const body = pv.tBodies[pv.tBodies.length - 1] || pv; body.append(...t.rows); t.remove(); } } }
  function reflow() {
    const c = cur; if (!c || !c.wraps.length) return false; let moved = false, guard = 0; const sel = saveCaret();
    for (let i = 0; i < c.wraps.length && guard < 4000; i++) {
      const w = c.wraps[i], ph = pageH(w.sec); if (ph < 200) continue; let next = c.wraps[i + 1];
      // pull back from a continuation page while there is room
      const bottom = () => { const ch = [...w.art.children].filter(shown), l = ch[ch.length - 1]; return l ? l.getBoundingClientRect().bottom : w.art.getBoundingClientRect().top; };
      while (next && next.sec.dataset.cont && w.sec.offsetHeight <= ph + 4 && guard++ < 4000) {
        const first = next.art.firstElementChild; if (!first) { next.el.remove(); c.wraps.splice(i + 1, 1); next = c.wraps[i + 1]; moved = true; continue; }
        if (shown(first) && bottom() + first.getBoundingClientRect().height * scaleOf(w.sec) / scaleOf(next.sec) > limitOf(w) - 8 * scaleOf(w.sec)) break;
        w.art.append(first); joinTables(w.art); moved = true;
      }
      while (w.sec.offsetHeight > ph + 4 && guard++ < 4000) {
        const limit = limitOf(w), ch = [...w.art.children].filter(shown); let k = ch.findIndex(x => x.getBoundingClientRect().bottom > limit + 1); if (k < 0) break;
        if (ch[k].tagName === 'TABLE') { const rest = splitTable(ch[k], limit); if (rest) { ch.splice(k + 1, 0, rest); k++; } }
        if (k === 0) k = 1; if (k >= ch.length) break;
        const from = ch[k], out = []; for (let n = from; n; n = n.nextElementSibling) out.push(n);
        if (!(next && next.sec.dataset.cont)) {   // a new page for the overflow, with the same header and footer
          const sec = w.sec.cloneNode(false), art = w.art.cloneNode(false); art.classList.remove('body', 'wbody'); sec.dataset.cont = 1;
          for (const x of w.sec.children) sec.append(x === w.art ? art : x.cloneNode(true));
          next = addWrap(c, sec, w); ro.observe(next.sec);
        }
        next.art.prepend(...out); joinTables(next.art); moved = true;
      }
    }
    if (moved) restoreCaret(sel); return moved;
  }
  // sheets follow the real size of each page
  function measure(first) {
    if (!cur || !A.page || A.page.id !== cur.id || !cur.wraps.length) return;
    const list = cur.wraps.map(w => { const empty = w.art.children.length && ![...w.art.children].some(shown); w.el.classList.toggle('wgone', !!empty); return { w: w.sec.offsetWidth, h: empty ? 2 : w.sec.offsetHeight, wd: 1 }; }), old = A.page.doc.sheets;
    if (!list[0].w) return;
    if (!(old.length === list.length && old.every((s, i) => Math.abs(s.w - list[i].w) < 1 && Math.abs(s.h - list[i].h) < 1))) { if (A.docResize) A.docResize(list); else { A.page.doc.sheets = list; A.redraw(); } }
    if (first && A.page.doc.fresh) { delete A.page.doc.fresh; const sh = A.sheets()[0], vw = A.vw(), s = Math.max(.2, Math.min(1.3, (vw - 90) / sh.w)); A.setCam((vw - sh.w * s) / 2, 100 * s + 14, s); }
  }
  let roT = 0; const ro = new ResizeObserver(() => { clearTimeout(roT); roT = setTimeout(() => { reflow(); measure(); A.positionObjs(); }, 140); });
  const watch = () => { ro.disconnect(); if (cur) for (const w of cur.wraps) ro.observe(w.sec); };
  A.placeHooks.push(() => {
    if (!cur || !cur.wraps.length || !A.page || A.page.id !== cur.id) return; const c = A.cam, sh = A.sheets(), VW = A.vw(), VH = A.vh();
    cur.wraps.forEach((w, i) => {
      const s = sh[i]; if (!s) { w.el.style.visibility = 'hidden'; return; }
      w.el.classList.toggle('wnoimg', !w.sec.querySelector('img'));
      const x = s.x * c.s + c.x, y = s.y * c.s + c.y, foc = w.el.contains(document.activeElement), off = !foc && (x > VW || y > VH || x + s.w * c.s < 0 || y + s.h * c.s < 0 || s.w * c.s < 24);
      w.el.style.visibility = off ? 'hidden' : ''; if (!off) w.el.style.transform = 'translate(' + x.toFixed(3) + 'px,' + y.toFixed(3) + 'px) scale(' + c.s + ')';
    });
    placeImgSel();
  });

  // ---------- headings: fold them like in Word, and list them in the Headings pane ----------
  const tops = () => cur ? cur.wraps.flatMap(w => [...w.art.children]) : [];
  function fold() {
    let hide = Infinity;
    for (const b of tops()) { const l = +b.dataset.h || 0; if (l && l <= hide) hide = Infinity; const h = hide !== Infinity; b.classList.toggle('whid', h); if (!h && l && b.classList.contains('wcol')) hide = l; }
  }
  function toggleFold(p, on) { p.classList.toggle('wcol', on); fold(); reflow(); measure(); A.positionObjs(); A.redraw(); outline(); if (cur) { cur.dirty = true; A.dirty(); clearTimeout(keepT); keepT = setTimeout(keep, 1500); } }
  layer.addEventListener('pointerdown', e => {   // the small triangle left of a heading
    const p = e.target.closest && e.target.closest('[data-h]'); if (!p || e.target !== p || e.button !== 0) return; const r = p.getBoundingClientRect(), pl = parseFloat(getComputedStyle(p).paddingLeft) * scaleOf(p);
    if (e.clientX < r.left + pl) { e.preventDefault(); e.stopPropagation(); toggleFold(p); }
  }, true);
  const pane = A.outlineEl = document.createElement('div'); pane.id = 'wOutline'; pane.hidden = true;
  function outline() {
    if (!A.Panes || !A.Panes.visible('outline')) return; pane.innerHTML = '';
    const hs = tops().filter(b => b.dataset.h);
    if (!cur || !isWord(A.page)) { pane.innerHTML = '<p class="xnote">Open a Word document to see its headings here, jump between them and fold them.</p>'; return; }
    if (!hs.length) { pane.innerHTML = '<p class="xnote">This document has no headings. Select a line and choose Heading 1 or Heading 2 (Home tab or right-click > Turn into) to build an outline.</p>'; return; }
    hs.forEach((h, i) => {
      const l = +h.dataset.h, nx = hs[i + 1], has = nx && +nx.dataset.h > l, r = document.createElement('div'); r.className = 'wor' + (h.classList.contains('whid') ? ' hid' : ''); r.style.paddingLeft = 6 + (l - 1) * 14 + 'px';
      r.innerHTML = '<button class="tw' + (has ? (h.classList.contains('wcol') ? '' : ' open') : ' none') + '"><svg viewBox="0 0 20 20"><path d="M8 5.5l4.500 4.500L8 14.500"/></svg></button><span></span>'; r.querySelector('span').textContent = dtext(h).trim() || '(empty heading)'; r.title = dtext(h).trim();
      r.querySelector('button').onclick = e => { e.stopPropagation(); toggleFold(h); };
      r.onclick = () => goTo(h); pane.append(r);
    });
  }
  function goTo(h) {
    if (h.classList.contains('whid')) { let l = +h.dataset.h; const all = tops(); for (let i = all.indexOf(h) - 1; i >= 0; i--) { const pl = +all[i].dataset.h || 0; if (pl && pl < l) { all[i].classList.remove('wcol'); l = pl; } } fold(); reflow(); measure(); A.positionObjs(); outline(); }
    requestAnimationFrame(() => { const w = cur.wraps.find(w => w.art.contains(h)), i = cur.wraps.indexOf(w), sh = A.sheets()[i]; if (!sh) return; const y = (h.getBoundingClientRect().top - w.sec.getBoundingClientRect().top) / scaleOf(w.sec); A.stopGlide && A.stopGlide(); A.centerOn(sh.x + sh.w / 2, sh.y + y + (A.vh() * .4 - 90) / A.cam.s); });
  }
  A.paneHooks && A.paneHooks.push(() => outline());

  // ---------- tables ----------
  const tables = () => cur ? cur.wraps.flatMap(w => [...w.art.querySelectorAll('table')]).filter(t => !t.dataset.cont && tkey(t) >= 0) : [];
  const parts = t => { const out = [t]; for (let n = nextTable(t); n && n.dataset.cont; n = nextTable(n)) out.push(n); return out; };   // a table and its continuations on later pages
  function nextTable(t) { if (t.nextElementSibling) return t.nextElementSibling.tagName === 'TABLE' ? t.nextElementSibling : null; const i = cur.wraps.findIndex(w => w.art === t.parentNode), nx = i >= 0 && cur.wraps[i + 1]; const f = nx && nx.art.firstElementChild; return f && f.tagName === 'TABLE' && f.dataset.cont ? f : null; }
  const rowsOf = t => parts(t).flatMap(x => [...x.rows]);
  const headOf = t => { let h = t; while (h.dataset.cont) { let pv = h.previousElementSibling; if (!pv) { const i = cur.wraps.findIndex(w => w.art === h.parentNode), pw = cur.wraps[i - 1]; pv = pw && pw.art.lastElementChild; } if (!pv || pv.tagName !== 'TABLE') break; h = pv; } return h; };
  const tkey = t => { for (const p of blocks(t)) { const n = markOf(p, MARK); if (n >= 0) return n; } return -1; };
  const colsOf = t => [...t.querySelectorAll(':scope > colgroup > col')];
  const toPx = (v, total) => { const n = parseFloat(v); if (!isFinite(n)) return 0; return /pt$/.test(v) ? n * 96 / 72 : /in$/.test(v) ? n * 96 : /cm$/.test(v) ? n * 37.8 : /mm$/.test(v) ? n * 3.78 : /%$/.test(v) ? n / 100 * total : n; };
  function colWidths(t) { const cols = colsOf(t), tw = t.offsetWidth; if (cols.length) { const w = cols.map(c => toPx(c.style.width, tw)), sum = w.reduce((a, b) => a + b, 0); if (sum > 0) return w.map(x => x * (Math.abs(sum - tw) > 2 ? tw / sum : 1)); } const r = t.rows[0]; return r ? [...r.cells].map(c => c.offsetWidth) : []; }
  const tsig = t => JSON.stringify([colsOf(t).map(c => c.style.width), t.style.width, rowsOf(t).map(r => [...r.cells].map(c => (c.dataset.ws ? c.style.backgroundColor : '') + '|' + c.colSpan))]);
  const changed = () => { if (!cur) return; cur.dirty = true; A.dirty(); clearTimeout(keepT); keepT = setTimeout(keep, 1200); };
  const blank = td => { const p = td.querySelector('p'), n = document.createElement('p'); if (p) n.className = p.className; n.innerHTML = '<span><br></span>'; td.innerHTML = ''; td.append(n); delete td.dataset.ws; };
  const T = {
    row(td, below) { const tr = td.parentElement, n = tr.cloneNode(true); [...n.cells].forEach(c => { blank(c); c.rowSpan = 1; }); below ? tr.after(n) : tr.before(n); changed(); },
    delRow(td) { const t = headOf(td.closest('table')); if (rowsOf(t).length < 2) return A.toast('A table keeps at least one row. Delete the whole table instead.'); const own = td.closest('table'); td.parentElement.remove(); if (!own.rows.length && own.dataset.cont) own.remove(); changed(); },
    col(td, right) { const t = headOf(td.closest('table')), i = td.cellIndex; for (const x of parts(t)) { for (const r of x.rows) { const c = r.cells[Math.min(i, r.cells.length - 1)], n = c.cloneNode(false); n.colSpan = 1; blank(n); right ? c.after(n) : c.before(n); } const cols = colsOf(x), w = colWidths(x); if (cols[i]) { const nw = Math.max(30, w[i] / 2); cols[i].style.width = nw + 'px'; const nc = cols[i].cloneNode(true); right ? cols[i].after(nc) : cols[i].before(nc); cols.forEach((c, k) => { if (k !== i) c.style.width = w[k] + 'px'; }); } } changed(); },
    delCol(td) { const t = headOf(td.closest('table')), i = td.cellIndex; if (td.parentElement.cells.length < 2) return A.toast('A table keeps at least one column.'); for (const x of parts(t)) { for (const r of x.rows) if (r.cells[i]) r.cells[i].remove(); const cols = colsOf(x); if (cols[i]) cols[i].remove(); } changed(); },
    shade(cells, color) { for (const c of cells) { c.style.backgroundColor = color || 'transparent'; c.dataset.ws = 1; } changed(); },
    del(td) { for (const x of parts(headOf(td.closest('table')))) x.remove(); changed(); },
    even(td) { const t = headOf(td.closest('table')); for (const x of parts(t)) { const cols = colsOf(x), tw = x.offsetWidth; cols.forEach(c => c.style.width = tw / cols.length + 'px'); } changed(); }
  };
  // drag the line between two columns
  let colDrag = null;
  const edgeAt = e => { if (A.tool !== 'type' || !cur) return null; const td = e.target.closest && e.target.closest('#wordLayer td, #wordLayer th'); if (!td) return null; const r = td.getBoundingClientRect(); if (r.right - e.clientX <= 5) return { td, i: td.cellIndex + td.colSpan - 1 }; if (e.clientX - r.left <= 4 && td.cellIndex > 0) return { td: td.previousElementSibling, i: td.cellIndex - 1 }; return null; };
  layer.addEventListener('pointermove', e => { if (colDrag) return; layer.classList.toggle('wcolrz', !!edgeAt(e)); });
  layer.addEventListener('pointerdown', e => {
    const hit = e.button === 0 && edgeAt(e); if (!hit) return; e.preventDefault(); e.stopPropagation();
    const t = headOf(hit.td.closest('table')), all = parts(t);
    for (const x of all) { let cols = colsOf(x); if (!cols.length) { const cg = document.createElement('colgroup'); for (const c of x.rows[0].cells) for (let k = 0; k < c.colSpan; k++) { const col = document.createElement('col'); col.style.width = c.offsetWidth / c.colSpan + 'px'; cg.append(col); } x.prepend(cg); } const w = colWidths(x); colsOf(x).forEach((c, k) => c.style.width = w[k] + 'px'); x.style.width = w.reduce((a, b) => a + b, 0) + 'px'; x.style.tableLayout = 'fixed'; }
    colDrag = { all, i: hit.i, x: e.clientX, w: colWidths(t), s: scaleOf(t) }; layer.setPointerCapture(e.pointerId);
  }, true);
  layer.addEventListener('pointermove', e => {
    if (!colDrag) return; const d = colDrag, dx = (e.clientX - d.x) / d.s, last = d.i >= d.w.length - 1; let a = Math.max(18, d.w[d.i] + dx), b = last ? 0 : d.w[d.i + 1] - (a - d.w[d.i]); if (!last && b < 18) { b = 18; a = d.w[d.i] + d.w[d.i + 1] - 18; }
    for (const x of d.all) { const cols = colsOf(x); if (!cols[d.i]) continue; cols[d.i].style.width = a + 'px'; if (!last && cols[d.i + 1]) cols[d.i + 1].style.width = b + 'px'; x.style.width = d.w.reduce((s, v, k) => s + (k === d.i ? a : k === d.i + 1 && !last ? b : v), 0) + 'px'; }
  });
  const endDrag = e => { if (!colDrag) return; colDrag = null; try { layer.releasePointerCapture(e.pointerId); } catch (_) { } layer.classList.remove('wcolrz'); changed(); };
  layer.addEventListener('pointerup', endDrag); layer.addEventListener('pointercancel', endDrag);

  // ---------- pictures ----------
  let imgSel = null; const grip = document.createElement('div'); grip.className = 'wimgrz'; grip.hidden = true; vp.append(grip);
  const boxOf = im => { const d = im.parentElement; return d && d.tagName === 'DIV' && d.style.display === 'inline-block' && d.children.length === 1 ? d : null; };
  function selectImg(im) { if (imgSel) imgSel.classList.remove('wimgsel'); imgSel = im || null; if (im) im.classList.add('wimgsel'); placeImgSel(); }
  function placeImgSel() { if (!imgSel || !imgSel.isConnected) { grip.hidden = true; imgSel = null; return; } const r = imgSel.getBoundingClientRect(), v = vp.getBoundingClientRect(); grip.hidden = false; grip.style.transform = 'translate(' + (r.right - v.left - 7) + 'px,' + (r.bottom - v.top - 7) + 'px)'; }
  function sizeImg(im, w) { const ratio = im.offsetHeight / (im.offsetWidth || 1), max = (im.closest('td,th,article') || im).clientWidth || 2000; w = Math.max(16, Math.min(w, max)); const b = boxOf(im); for (const el of b ? [b, im] : [im]) { el.style.width = w + 'px'; el.style.height = w * ratio + 'px'; } }
  layer.addEventListener('click', e => { const im = e.target.closest && e.target.closest('.wbody img'); if (im && A.tool === 'type') selectImg(im); else if (imgSel) selectImg(null); });
  grip.addEventListener('pointerdown', e => {
    if (!imgSel) return; e.preventDefault(); e.stopPropagation(); const im = imgSel, x0 = e.clientX, w0 = im.offsetWidth, s = scaleOf(im); grip.setPointerCapture(e.pointerId);
    const mv = ev => { sizeImg(im, w0 + (ev.clientX - x0) / s); placeImgSel(); }, upF = ev => { grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', upF); try { grip.releasePointerCapture(ev.pointerId); } catch (_) { } changed(); };
    grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', upF);
  });
  document.addEventListener('keydown', e => { if (imgSel && (e.key === 'Delete' || e.key === 'Backspace') && !e.ctrlKey) { e.preventDefault(); e.stopPropagation(); const b = boxOf(imgSel); (b || imgSel).remove(); selectImg(null); changed(); } else if (imgSel && e.key === 'Escape') selectImg(null); }, true);

  // ---------- right-click in the document ----------
  let menuAt = null; addEventListener('contextmenu', e => { menuAt = e.target; }, true);
  const SHADES = ['', '#D9E2F3', '#DEEAF6', '#E2EFD9', '#FFF2CC', '#FBE4D5', '#EDEDED', '#BFBFBF', '#1F3864'];
  const tmx = A.textMenuExtra;
  A.textMenuExtra = el => {
    const out = tmx ? tmx(el) : []; if (!el.closest('#wordLayer')) return out;
    const im = menuAt && menuAt.closest && menuAt.closest('.wbody img'), td = menuAt && menuAt.closest && menuAt.closest('#wordLayer td, #wordLayer th');
    if (im) out.push(null, { head: 'Picture' }, { row: [['Smaller', () => { sizeImg(im, im.offsetWidth * .85); changed(); }], ['Larger', () => { sizeImg(im, im.offsetWidth * 1.15); changed(); }], ['Fit width', () => { sizeImg(im, 5000); changed(); }]] }, ['Original size', () => { if (im.naturalWidth) { sizeImg(im, im.naturalWidth); changed(); } }], ['Delete picture', () => { (boxOf(im) || im).remove(); selectImg(null); changed(); }]);
    if (td) {
      const row = [...td.parentElement.cells], t = headOf(td.closest('table')), first = [...rowsOf(t)[0].cells];
      out.push(null, { head: 'Table' }, { row: [['Row above', () => T.row(td, false)], ['Row below', () => T.row(td, true)]] }, { row: [['Column left', () => T.col(td, false)], ['Column right', () => T.col(td, true)]] },
        { row: [['Delete row', () => T.delRow(td)], ['Delete column', () => T.delCol(td)]] }, { row: [['Even columns', () => T.even(td)], ['Delete table', () => T.del(td)]] },
        { head: 'Cell colour' }, { sw: SHADES, fn: c => T.shade([td], c) }, { head: 'Row colour' }, { sw: SHADES, fn: c => T.shade(row, c) }, { head: 'Header row colour' }, { sw: SHADES, fn: c => T.shade(first, c) });
    }
    const h = menuAt && menuAt.closest && menuAt.closest('[data-h]');
    if (h) out.push(null, [h.classList.contains('wcol') ? 'Unfold this heading' : 'Fold this heading', () => toggleFold(h)], ['Headings pane', () => A.Panes.toggle('outline', true)]);
    out.push(null, ['Page look (dark, sepia…)', () => A.lookCard && A.lookCard($('[data-act=pdfLook]'))]);
    return out;
  };

  // ---------- writing changes back into the file ----------
  // one run of text as Word stores it, with only the formatting that differs from the paragraph's own style
  function runsFrom(xd, dp) {
    const probe = document.createElement('span'); dp.append(probe); const bs = getComputedStyle(probe), base = { fontFamily: bs.fontFamily, fontWeight: bs.fontWeight, fontStyle: bs.fontStyle, color: bs.color, fontSize: bs.fontSize }; probe.remove();   // what plain text in this paragraph looks like
    const out = [], px = v => parseFloat(v) || 0;
    const upTo = (n, test) => { for (let e = n; e && e !== dp.parentNode; e = e.parentElement) { const v = test(e); if (v) return v; } return null; };
    const walk = node => {
      for (const n of node.childNodes) {
        if (n.nodeType === 1) {
          if (n.id && (n.id.startsWith(MARK) || n.id.startsWith(PMARK))) continue;
          if (n.classList.contains('docx-tab-stop')) { const r = mk(xd, 'r'); r.append(mk(xd, 'tab')); out.push(r); continue; }
          if (n.tagName === 'BR') { if (n.nextSibling || n.previousSibling) { const r = mk(xd, 'r'); r.append(mk(xd, 'br')); out.push(r); } continue; }
          walk(n); continue;
        }
        if (n.nodeType !== 3) continue; const text = n.textContent.replace(/\u200b/g, ''); if (!text) continue;
        const e = n.parentElement, cs = getComputedStyle(e), r = mk(xd, 'r'), pr = mk(xd, 'rPr');
        const fam = f => (f || '').split(',')[0].replace(/["']/g, '').trim();
        if (fam(cs.fontFamily) !== fam(base.fontFamily) && fam(cs.fontFamily)) pr.append(mk(xd, 'rFonts', { ascii: fam(cs.fontFamily), hAnsi: fam(cs.fontFamily), cs: fam(cs.fontFamily) }));
        const b = +cs.fontWeight >= 600, bb = +base.fontWeight >= 600; if (b !== bb) pr.append(mk(xd, 'b', b ? {} : { val: '0' }));
        const i = cs.fontStyle === 'italic', ib = base.fontStyle === 'italic'; if (i !== ib) pr.append(mk(xd, 'i', i ? {} : { val: '0' }));
        if (upTo(e, x => x !== dp && /line-through/.test(getComputedStyle(x).textDecorationLine))) pr.append(mk(xd, 'strike'));
        if (cs.color !== base.color && hex(cs.color)) pr.append(mk(xd, 'color', { val: hex(cs.color) }));
        if (Math.abs(px(cs.fontSize) - px(base.fontSize)) > .3) { const hp = Math.round(px(cs.fontSize) * 1.5); pr.append(mk(xd, 'sz', { val: hp }), mk(xd, 'szCs', { val: hp })); }
        if (upTo(e, x => x !== dp && /underline/.test(getComputedStyle(x).textDecorationLine))) pr.append(mk(xd, 'u', { val: 'single' }));
        const bg = upTo(e, x => x !== dp && hex(getComputedStyle(x).backgroundColor)); if (bg) pr.append(mk(xd, 'shd', { val: 'clear', color: 'auto', fill: bg }));
        const va = upTo(e, x => x.tagName === 'SUP' ? 'superscript' : x.tagName === 'SUB' ? 'subscript' : null); if (va) pr.append(mk(xd, 'vertAlign', { val: va }));
        if (pr.childNodes.length) r.append(pr);
        const t = mk(xd, 't'); t.setAttribute('xml:space', 'preserve'); t.textContent = text; r.append(t); out.push(r);
      }
    };
    walk(dp); return out;
  }
  function paraProps(xd, xp, dp, st) {   // alignment and "Turn into heading" go into the paragraph, using the document's own heading styles
    const rtl = getComputedStyle(dp).direction === 'rtl', v = dp.style.textAlign;
    if (rtl) put(prOf(xd, xp, 'pPr'), mk(xd, 'bidi', {})); else { const pr = kid(xp, 'pPr'), bd = pr && kid(pr, 'bidi'); if (bd) bd.remove(); }   // right-to-left paragraphs (Arabic) open the same way in Word
    // in a right-to-left paragraph Word reads left/right as start/end
    let jc = v && { left: 'left', start: 'left', center: 'center', right: 'right', end: 'right', justify: 'both' }[v]; if (rtl && (jc === 'left' || jc === 'right') && v !== 'start' && v !== 'end') jc = jc === 'left' ? 'right' : 'left';
    if (jc) put(prOf(xd, xp, 'pPr'), mk(xd, 'jc', { val: jc }));
    const m = /^H([1-6])$/.exec(dp.tagName); if (m && st.has('Heading' + m[1])) put(prOf(xd, xp, 'pPr'), mk(xd, 'pStyle', { val: 'Heading' + m[1] }));
  }
  function rewrite(xd, xp, dp, st) { for (const n of [...xp.childNodes]) if (!(n.nodeType === 1 && n.localName === 'pPr')) n.remove(); xp.append(...runsFrom(xd, dp)); paraProps(xd, xp, dp, st); }
  function patchText(xd, xp, now) {   // the changed stretch of words goes into the run where the change starts
    const ts = [...xp.getElementsByTagNameNS(W, 't')], old = ts.map(t => t.textContent).join(''); if (old === now) return;
    let a = 0; while (a < old.length && a < now.length && old[a] === now[a]) a++;
    let b = 0; while (b < old.length - a && b < now.length - a && old[old.length - 1 - b] === now[now.length - 1 - b]) b++;
    const ins = now.slice(a, now.length - b), delTo = old.length - b; let pos = 0, done = false;
    for (const t of ts) {
      const s = t.textContent, lo = pos, hi = lo + s.length; pos = hi;
      const cutA = Math.min(Math.max(a - lo, 0), s.length), cutB = Math.max(cutA, Math.min(Math.max(delTo - lo, 0), s.length)), here = !done && a >= lo && a <= hi;
      if (!here && cutA === cutB) continue; if (here) done = true;
      t.textContent = s.slice(0, cutA) + (here ? ins : '') + s.slice(cutB); t.setAttribute('xml:space', 'preserve');
    }
    if (!done && ins) { const r = mk(xd, 'r'), t = mk(xd, 't'); t.setAttribute('xml:space', 'preserve'); t.textContent = ins; r.append(t); xp.append(r); }
  }
  function pictures(xp, dp) {   // pictures you resized or removed
    const drs = drawingsOf(xp), had = new Set();
    for (const im of dp.querySelectorAll('img[data-di]')) {
      const d = drs[+im.dataset.di]; if (!d) continue; had.add(d); const w = im.offsetWidth, h = im.offsetHeight; if (!w || Math.abs(w - +im.dataset.dw) < 1.5) continue;
      const cx = Math.round(w * 9525), cy = Math.round(h * 9525); for (const e of [...d.getElementsByTagNameNS(WP, 'extent'), ...[...d.getElementsByTagNameNS(DML, 'xfrm')].flatMap(x => [...x.getElementsByTagNameNS(DML, 'ext')])]) { e.setAttribute('cx', cx); e.setAttribute('cy', cy); }
      im.dataset.dw = Math.round(w);
    }
    if (dp.dataset.imgs && +dp.dataset.imgs === drs.length && had.size < drs.length) {
      for (const d of drs) if (!had.has(d)) { const r = up(d, 'r'); if (r && [...r.childNodes].filter(n => n.nodeType === 1 && n.localName !== 'rPr').length <= 1) r.remove(); else d.remove(); }
      [...dp.querySelectorAll('img[data-di]')].forEach((im, i) => { im.dataset.di = i; }); dp.dataset.imgs = had.size;
    }
  }
  function newPara(xd, like, dp, st) {
    const xp = mk(xd, 'p'), pr = like && kid(like, 'pPr');
    if (pr) { const c = pr.cloneNode(true); for (const n of [...kids(c, 'sectPr'), ...kids(c, 'pPrChange'), ...[...c.childNodes].filter(n => n.localName === 'collapsed')]) n.remove(); if (c.childNodes.length) xp.append(c); }
    rewrite(xd, xp, dp, st); return xp;
  }
  function emptied(xd, x) {   // a copy of a row or cell with its words taken out
    const c = x.cloneNode(true);
    for (const tc of c.localName === 'tc' ? [c] : kids(c, 'tc')) {
      const ps = kids(tc, 'p'); for (const n of [...tc.childNodes]) if (n.nodeType === 1 && n.localName !== 'tcPr' && n !== ps[0]) n.remove();
      if (ps[0]) { for (const n of [...ps[0].childNodes]) if (n.localName !== 'pPr') n.remove(); } else tc.append(mk(xd, 'p'));
      const pr = kid(tc, 'tcPr'), vm = pr && kid(pr, 'vMerge'); if (vm) vm.remove();
    }
    return c;
  }
  // rows, columns, widths and colours of one table
  function tableSync(xd, t, link, fresh) {
    const lp = blocks(t).find(p => link.has(p) && p.closest('table') === t) || rowsOf(t).flatMap(r => blocks(r)).find(p => link.has(p)); if (!lp) return;
    const xt = up(link.get(lp), 'tbl'); if (!xt) return; const drs = rowsOf(t), rowOf = new Map();
    const cellP = c => blocks(c).find(p => p.closest('td,th') === c);
    for (const dr of drs) { const p = [...dr.cells].map(cellP).find(p => p && link.has(p)); if (p) rowOf.set(dr, up(link.get(p), 'tr')); }
    const alive = new Set(rowOf.values()); for (const xr of kids(xt, 'tr')) if (!alive.has(xr) && kids(xt, 'tr').length > 1) xr.remove();   // rows you deleted
    drs.forEach((dr, i) => {   // rows you added: a copy of the row next to them, emptied
      if (rowOf.has(dr)) return; let pv = null, nx = null; for (let k = i - 1; k >= 0 && !pv; k--) pv = rowOf.get(drs[k]) || null; for (let k = i + 1; k < drs.length && !pv && !nx; k++) nx = rowOf.get(drs[k]) || null;
      const src = pv || nx; if (!src) return; const xr = emptied(xd, src); for (const tp of kids(xr, 'trPr')) for (const n of [...tp.childNodes]) if (n.localName === 'tblHeader' || n.localName === 'cnfStyle') n.remove();
      src.parentNode.insertBefore(xr, pv ? pv.nextSibling : nx); rowOf.set(dr, xr);
      const xcs = kids(xr, 'tc'); [...dr.cells].forEach((c, k) => { const p = cellP(c), xp = xcs[k] && kid(xcs[k], 'p'); if (p && xp) { link.set(p, xp); fresh.add(p); } });
    });
    for (const dr of drs) {   // cells (columns) added or removed in each row
      const xr = rowOf.get(dr); if (!xr) continue; const cellOf = new Map();
      for (const c of dr.cells) { const p = cellP(c); if (p && link.has(p) && up(link.get(p), 'tr') === xr) cellOf.set(c, up(link.get(p), 'tc')); }
      const used = new Set(cellOf.values()); for (const xc of kids(xr, 'tc')) if (!used.has(xc) && kids(xr, 'tc').length > 1) xc.remove();
      [...dr.cells].forEach((c, i) => { if (cellOf.has(c)) return; let pv = null, nx = null; for (let k = i - 1; k >= 0 && !pv; k--) pv = cellOf.get(dr.cells[k]) || null; for (let k = i + 1; k < dr.cells.length && !pv && !nx; k++) nx = cellOf.get(dr.cells[k]) || null; const src = pv || nx; if (!src) return; const xc = emptied(xd, src); xr.insertBefore(xc, pv ? pv.nextSibling : nx); cellOf.set(c, xc); const p = cellP(c), xp = kid(xc, 'p'); if (p && xp) { link.set(p, xp); fresh.add(p); } });
      for (const [c, xc] of cellOf) if (c.dataset.ws) { const f = hex(c.style.backgroundColor); const pr = prOf(xd, xc, 'tcPr'); if (f) put(pr, mk(xd, 'shd', { val: 'clear', color: 'auto', fill: f })); else { const o = kid(pr, 'shd'); if (o) o.remove(); } }
    }
    const w = colWidths(t).map(x => Math.max(1, Math.round(x * 15))); if (!w.length) return;   // widths, in twentieths of a point
    let grid = kid(xt, 'tblGrid'); if (!grid) { grid = mk(xd, 'tblGrid'); const pr = kid(xt, 'tblPr'); xt.insertBefore(grid, pr ? pr.nextSibling : xt.firstChild); }
    for (const g of kids(grid, 'gridCol')) g.remove(); for (const x of w) grid.append(mk(xd, 'gridCol', { w: x }));
    const tpr = prOf(xd, xt, 'tblPr'); put(tpr, mk(xd, 'tblW', { w: w.reduce((a, b) => a + b, 0), type: 'dxa' })); put(tpr, mk(xd, 'tblLayout', { type: 'fixed' }));
    for (const xr of kids(xt, 'tr')) { let k = 0; for (const xc of kids(xr, 'tc')) { const pr = prOf(xd, xc, 'tcPr'), gs = kid(pr, 'gridSpan'), span = gs ? +gs.getAttributeNS(W, 'val') || 1 : 1; let sum = 0; for (let j = 0; j < span; j++) sum += w[k + j] || 0; k += span; if (sum) put(pr, mk(xd, 'tcW', { w: sum, type: 'dxa' })); } }
  }
  // Brings one part of the file (the document, or one header or footer) in line with its text on screen.
  function sync(xd, dps, snap, prefix, st, tabs) {
    const xps = xparas(xd), first = new Map(), link = new Map(), fresh = new Set();
    for (const p of dps) { const n = markOf(p, prefix); if (n >= 0 && snap.has(n) && !first.has(n) && xps[n]) { first.set(n, p); link.set(p, xps[n]); } }
    for (const t of tabs || []) tableSync(xd, t, link, fresh);
    for (const [n, p] of first) { const xp = xps[n]; if (!xp.parentNode) continue; if (p.innerHTML !== snap.get(n)) { if (simple(xp)) rewrite(xd, xp, p, st); else { if (!p.classList.contains('wlock')) patchText(xd, xp, dtext(p)); pictures(xp, p); } } }
    for (const p of fresh) rewrite(xd, link.get(p), p, st);
    const home = p => p.closest('td,th,article,header,footer');
    for (const p of dps) {   // paragraphs you added: after the one before them, in the same cell or the same stretch of text
      if (link.has(p)) continue; const i = dps.indexOf(p); let prev = null, next = null;
      for (let k = i - 1; k >= 0 && !prev; k--) if (link.has(dps[k]) && (home(dps[k]) === home(p) || (!p.closest('td,th') && !dps[k].closest('td,th')))) prev = link.get(dps[k]);
      for (let k = i + 1; k < dps.length && !prev && !next; k++) if (link.has(dps[k]) && (home(dps[k]) === home(p) || (!p.closest('td,th') && !dps[k].closest('td,th')))) next = link.get(dps[k]);
      const like = prev || next; if (!like || !like.parentNode) continue;
      const xp = newPara(xd, like, p, st); if (prev) prev.parentNode.insertBefore(xp, prev.nextSibling); else next.parentNode.insertBefore(xp, next); link.set(p, xp);
    }
    for (const n of snap.keys()) {   // paragraphs you removed
      if (first.has(n) || !xps[n] || !xps[n].parentNode || !xd.documentElement.contains(xps[n])) continue; const xp = xps[n], pr = kid(xp, 'pPr'), cell = xp.parentNode;
      const last = (cell.localName === 'tc' || cell.localName === 'hdr' || cell.localName === 'ftr') && kids(cell, 'p').length < 2;
      if ((pr && kid(pr, 'sectPr')) || last) { for (const k of [...xp.childNodes]) if (k !== pr) k.remove(); } else xp.remove();
    }
    return link;
  }
  function remark(xd, dps, link, prefix) {   // the marks on screen follow the new order of paragraphs in the file
    const order = new Map(xparas(xd).map((x, i) => [x, i])), snap = new Map();
    for (const p of dps) { const xp = link.get(p); p.querySelectorAll('span[id^="' + MARK + '"],span[id^="' + PMARK + '"]').forEach(m => m.remove()); if (!xp || !order.has(xp)) continue; const m = document.createElement('span'); m.id = prefix + order.get(xp); p.insertBefore(m, p.firstChild); snap.set(order.get(xp), p.innerHTML); }
    return snap;
  }
  // Builds the file as it should be now. Returns its bytes, or null when nothing changed.
  async function build() {
    const c = cur, pg = A.page; if (!c || !isWord(pg) || pg.id !== c.id || !c.wraps.length) return null;
    const dps = c.wraps.flatMap(w => blocks(w.art)), tabs = tables();
    const folded = new Set(dps.filter(p => p.dataset.h && p.classList.contains('wcol')).map(p => markOf(p, MARK)));
    const same = dps.length === c.snap.size && dps.every(p => { const n = markOf(p, MARK); return n >= 0 && c.snap.get(n) === p.innerHTML; });
    const tabSame = tabs.length === c.tsig.size && tabs.every(t => c.tsig.get(tkey(t)) === tsig(t));
    const foldSame = folded.size === c.fold.size && [...folded].every(n => c.fold.has(n));
    // headers and footers: the copy you typed in becomes the one in the file, and every page then shows it
    const hfs = [...layer.querySelectorAll('header[data-part], footer[data-part]')], edits = [];
    for (const [k, snap] of c.psnap) { const src = hfs.find(h => +h.dataset.part === k && (() => { const b = blocks(h); return b.length !== snap.size || b.some(p => { const n = markOf(p, PMARK + k + '_'); return n < 0 || snap.get(n) !== p.innerHTML; }); })()); if (src) edits.push([k, src]); }
    if (same && tabSame && foldSame && !edits.length) return null;
    const zip = await JSZip.loadAsync(await bytesOf(pg)), st = new Set(); try { const sx = await zip.file('word/styles.xml').async('string'); for (const m of sx.matchAll(/w:styleId="([^"]+)"/g)) st.add(m[1]); } catch (e) { }
    if (!same || !tabSame || !foldSame) {
      const xd = parse(await zip.file('word/document.xml').async('string'));
      const link = sync(xd, dps, c.snap, MARK, st, tabSame ? [] : tabs.filter(t => c.tsig.get(tkey(t)) !== tsig(t)));
      const can15 = /xmlns:w15=/.test(ser(xd.documentElement.cloneNode(false)));   // folded headings are remembered the way Word does it
      if (can15) for (const p of dps) { if (!p.dataset.h) continue; const xp = link.get(p); if (!xp) continue; const pr = kid(xp, 'pPr'), old = pr && [...pr.childNodes].find(n => n.localName === 'collapsed'), want = p.classList.contains('wcol'); if (want && !old) put(prOf(xd, xp, 'pPr'), xd.createElementNS(W15, 'w15:collapsed')); else if (!want && old) old.remove(); }
      zip.file('word/document.xml', ser(xd)); c.snap = remark(xd, dps, link, MARK);
      c.tsig = new Map(); for (const t of tables()) { const k = tkey(t); if (k >= 0) c.tsig.set(k, tsig(t)); } c.fold = new Set(dps.filter(p => p.dataset.h && p.classList.contains('wcol')).map(p => markOf(p, MARK)));
    }
    for (const [k, src] of edits) {
      const name = c.parts[k]; if (!zip.file(name)) continue; const xd = parse(await zip.file(name).async('string')), b = blocks(src), prefix = PMARK + k + '_';
      const link = sync(xd, b, c.psnap.get(k), prefix, st); zip.file(name, ser(xd)); c.psnap.set(k, remark(xd, b, link, prefix));
      for (const h of hfs) if (h !== src && +h.dataset.part === k) h.innerHTML = src.innerHTML;
    }
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }
  let keepT = 0, keeping = null;
  // changes are kept in the notebook's own copy of the file as you work (the file on disk changes on Ctrl+S)
  function keep() {
    if (keeping) return keeping;
    return keeping = (async () => {
      try {
        const c = cur; if (!c || !c.dirty) return; c.dirty = false; const sel = saveCaret();
        const bytes = await build(); if (bytes && cur === c) { await Store.put('kv', 'file:' + c.file, bytes); A.page.doc.word.edited = Date.now(); A.dirty(); }
        restoreCaret(sel); outline();
      } catch (e) { console.error(e); A.toast('The change to the Word document could not be kept: ' + (e.message || e)); }
      finally { keeping = null; }
    })();
  }
  // putting marks back moves nothing you see, but the cursor has to be put where it was
  function saveCaret() { const s = getSelection(); if (!s.rangeCount || !layer.contains(s.anchorNode)) return null; const r = s.getRangeAt(0); return { sc: r.startContainer, so: r.startOffset, ec: r.endContainer, eo: r.endOffset }; }
  function restoreCaret(c) { if (!c || !c.sc.isConnected || !c.ec.isConnected) return; try { const r = document.createRange(); r.setStart(c.sc, Math.min(c.so, c.sc.nodeType === 3 ? c.sc.length : c.sc.childNodes.length)); r.setEnd(c.ec, Math.min(c.eo, c.ec.nodeType === 3 ? c.ec.length : c.ec.childNodes.length)); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } catch (e) { } }
  layer.addEventListener('input', () => { if (!cur) return; cur.dirty = true; A.dirty(); clearTimeout(keepT); keepT = setTimeout(keep, 1500); });
  // a page, a header and a footer each keep at least one paragraph to type in
  layer.addEventListener('keydown', e => { if ((e.key === 'Backspace' || e.key === 'Delete') && cur) { const art = e.target.closest && e.target.closest('.wbody'); if (art && blocks(art).length <= 1 && !art.textContent.replace(/\u200b/g, '')) e.preventDefault(); } });
  const flush = A.flush; A.flush = async () => { if (cur && cur.dirty) { clearTimeout(keepT); await keep(); } return flush(); };

  // ---------- your ink and notes travel inside the file (Word keeps this part and ignores it) ----------
  const NOTE = 'customXml/inknote.xml', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXml';
  const b64 = s => { const u = new TextEncoder().encode(s); let o = ''; for (let i = 0; i < u.length; i += 0x8000) o += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(o); };
  const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s), c => c.charCodeAt(0)));
  async function withNotes(bytes, pg) {
    const zip = await JSZip.loadAsync(bytes), has = pg.strokes.length || pg.objs.length || pg.shapes.length;
    if (!has && !zip.file(NOTE)) return bytes;
    const data = { v: 1, title: A.curPageMeta().title, sheets: pg.doc.sheets.map(s => [s.w, s.h]), view: pg.doc.view || '', page: { strokes: pg.strokes, objs: pg.objs, shapes: pg.shapes, conns: pg.conns, layers: pg.layers, bm: pg.doc.bm } };
    zip.file(NOTE, '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<inknote xmlns="urn:inknote:page">' + b64(JSON.stringify(data)) + '</inknote>');
    const rp = 'word/_rels/document.xml.rels'; let rels = zip.file(rp) ? await zip.file(rp).async('string') : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
    if (rels.indexOf('customXml/inknote.xml') < 0) { rels = rels.replace('</Relationships>', '<Relationship Id="rIdInkNote1" Type="' + REL + '" Target="../customXml/inknote.xml"/></Relationships>'); zip.file(rp, rels); }
    const ct = await zip.file('[Content_Types].xml').async('string'); if (!/Extension="xml"/i.test(ct)) zip.file('[Content_Types].xml', ct.replace('</Types>', '<Default Extension="xml" ContentType="application/xml"/></Types>'));
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }
  async function notesIn(zip) { try { const f = zip.file(NOTE); if (!f) return null; const m = /<inknote[^>]*>([^<]+)<\/inknote>/.exec(await f.async('string')); return m ? JSON.parse(unb64(m[1])) : null; } catch (e) { return null; } }

  // ---------- opening and saving ----------
  A.importDocx = async (file, path) => {
    try {
      if (/\.doc$/i.test(file.name)) return A.toast('Old .doc files cannot be opened yet. In Word choose File > Save As > Word Document (.docx), then open that file.');
      await A.need('word'); A.toast('Opening ' + file.name + '…');
      const bytes = new Uint8Array(await file.arrayBuffer()); let zip; try { zip = await JSZip.loadAsync(bytes); } catch (e) { zip = null; }
      if (!zip || !zip.file('word/document.xml')) return A.toast('That file is not a Word document InkNote can read.');
      const id = uid(), back = await notesIn(zip); await Store.put('kv', 'file:' + id, bytes);
      path = path || file.inkPath || (window.inkNative && inkNative.pathOf ? inkNative.pathOf(file) : '');
      const sheets = back && back.sheets && back.sheets.length ? back.sheets.map(s => ({ w: s[0], h: s[1], wd: 1 })) : [{ w: 794, h: 1123, wd: 1 }];
      const data = Object.assign({ light: true, doc: { sheets, path, word: { file: id }, fresh: 1 }, cam: { x: 48, y: 36, s: 1 } }, back ? { strokes: back.page.strokes || [], objs: back.page.objs || [], shapes: back.page.shapes || [], conns: back.page.conns || [] } : {});
      if (back && back.page.layers) data.layers = back.page.layers; if (back && back.page.bm) data.doc.bm = back.page.bm; if (back && back.view) data.doc.view = back.view;
      const c = A.find(A.tree.cur), n = A.addPage(c ? c.parent : null, (back && back.title) || file.name.replace(/\.docx$/i, ''), data, c && c.node); await A.select(n.id);
      A.toast(back ? 'Opened with your InkNote ink and notes. Click in the text to edit it; Ctrl+S saves the Word file.' : 'Ready. Click in the text to edit it, write or highlight anywhere on it. Ctrl+S saves the Word file.');
    } catch (e) { if (e.message !== 'off') { console.error(e); A.toast('That Word document could not be opened.'); } }
  };
  async function save(asCopy) {
    const pg = A.page; if (!isWord(pg)) return;
    try {
      if (cur) cur.dirty = true; await A.flush();
      const d = pg.doc, bytes = await withNotes(await bytesOf(pg), pg), name = (A.curPageMeta().title || 'Document').replace(/[\\/:*?"<>|]/g, ' ').trim() || 'Document';
      if (!window.inkNative || !inkNative.writeFile) {   // in a browser window the file is downloaded
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })); a.download = name + '.docx'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return A.toast('Saved as a download: ' + name + '.docx');
      }
      let path = !asCopy && d.path; if (!path) { path = await inkNative.pickSave(name, d.path || '', 'docx'); if (!path) return A.toast('Not saved.'); }
      if (!/\.docx$/i.test(path)) path += '.docx';
      const r = await inkNative.writeFile(path, bytes);
      if (r && r.error) return A.toast(r.error === 'EBUSY' || r.error === 'EPERM' ? 'The file is open in Word or read-only. Close it there, or use Save a copy (Ctrl+Shift+S).' : 'Could not save: ' + r.error);
      if (!asCopy || !d.path) { d.path = path; A.dirty(); }
      A.toast('Saved ' + path.split(/[\\/]/).pop() + (cur && cur.locked ? '. ' + cur.locked + ' special paragraph' + (cur.locked > 1 ? 's were' : ' was') + ' left as Word made ' + (cur.locked > 1 ? 'them' : 'it') + '.' : ''));
    } catch (e) { console.error(e); A.toast('Could not save the Word file: ' + (e.message || e)); }
  }
  function printEl(i, f) {
    const w = cur && A.page && cur.id === A.page.id && cur.wraps[i]; if (!w) return null;
    const box = document.createElement('div'); box.className = 'wprint'; box.style.cssText = 'position:absolute;left:0;top:0;transform-origin:0 0;transform:scale(' + f + ');color:#000';
    const c = w.sec.cloneNode(true); c.querySelectorAll('[contenteditable]').forEach(e => e.removeAttribute('contenteditable')); c.querySelectorAll('.wimgsel').forEach(e => e.classList.remove('wimgsel')); box.append(c); return box;
  }
  const opened = A.onOpen; A.onOpen = () => {
    opened && opened(); ro.disconnect(); clearTimeout(keepT); selectImg(null);
    if (isWord(A.page)) draw(A.page); else { cur = null; layer.innerHTML = ''; layer.hidden = true; styles.innerHTML = ''; outline(); }
    vp.classList.toggle('worddoc', isWord(A.page));
  };
  A.Word = { is: isWord, save, keep, printEl, outline, table: T, redraw: () => isWord(A.page) && draw(A.page), state: () => cur, text: () => cur ? cur.wraps.map(w => w.art.innerText) : [] };
})();
