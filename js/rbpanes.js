// The toolbar as panes, and the window's own buttons.
// Side panes (the default): each toolbar tab (Home, Insert, Draw, Diagram, Review, View, File, and Table while a table is
// selected) is a pane like the Navigator. They start tucked away as tabs on the left and right edges: hover or click one
// to slide it out, double-click to pin it open, drag its title to dock it anywhere or float it. The middle stays for the
// page. Ribbon: the classic row of tabs at the top (View > Toolbar).
// Window buttons: round ones at the top left (close, minimize, maximize) or Windows-style ones at the top right.
(() => {
  const A = App, $ = s => document.querySelector(s), st = () => A.tree.settings, NAT = window.inkNative;
  const TABS = ['file', 'home', 'insert', 'draw', 'diagram', 'table', 'review', 'view'];
  const SIDE = { home: 'left', insert: 'left', draw: 'left', diagram: 'left', file: 'right', table: 'right', review: 'right', view: 'right' };
  const W = { home: 320, insert: 320, draw: 330, diagram: 340, file: 320, table: 330, review: 330, view: 330 };
  const wraps = {}, panes = () => st().toolbar !== 'ribbon';

  function setup() {
    for (const t of TABS) {
      const b = $('#tabs button[data-tab="' + t + '"]'), w = document.createElement('div'); w.className = 'rbwrap'; w.dataset.tab = t; wraps[t] = w;
      A.Panes.add('tb-' + t, { title: t === 'review' ? 'Review tools' : t === 'home' ? 'Text' : b ? b.textContent.trim() : t, short: t === 'review' ? 'Markup' : null, mode: SIDE[t], w: W[t], h: 260, shown: true, pin: false }, w);
    }
    { const s = st(); if (!s.diagBack1) { const c = A.Panes.cfg('tb-diagram'); if (c.shown === false || c.pin) { c.shown = true; c.pin = false; } s.diagBack1 = true; A.dirty(); } }   // the Diagram pane had been hidden: back as a tucked tab like the others
    // a small heading over each group of tools
    for (const t in TITLES) { const gs = document.querySelectorAll('.rp[data-panel="' + t + '"] > .rg'); TITLES[t].forEach((n, i) => { if (gs[i] && n) gs[i].dataset.t = n; }); }
    for (const k of ['view:0', 'home:0']) { const [t, i] = k.split(':'), g = document.querySelectorAll('.rp[data-panel="' + t + '"] > .rg')[+i]; if (g) g.classList.add('tight'); }
    apply();
  }
  const TITLES = { file: ['New', 'PDF', 'Share and back up', 'Add-ons'], home: ['History', 'Font', 'Style and format', 'Paragraph', 'Math', 'Add', '', 'Claude'], insert: ['Add to the page', 'Ready-made diagrams'], draw: ['Tools', 'Pens', 'Ink'],
    diagram: ['Tool', 'Shapes', 'Lines', 'Colours and text', 'Arrange'], table: ['Rows and columns', 'Cells', 'Look', 'Default', 'Table'], review: ['Tracking', 'Show', 'Changes', 'Comments', 'Versions', 'Review', 'Claude'],
    view: ['Zoom', 'Canvas', '', 'Feel', 'Window', 'Panes', 'App', 'Updates'] };
  function apply() {
    const on = panes(); document.body.classList.toggle('rbpanes', on); remember();
    for (const t of TABS) {
      const rp = $('.rp[data-panel="' + t + '"]'); if (!rp) continue;
      if (on) { if (rp.parentNode !== wraps[t]) wraps[t].append(rp); rp.hidden = false; }
      else if (rp.parentNode !== $('#ribbon')) $('#ribbon').append(rp);
    }
    for (const t of TABS) A.Panes.avail('tb-' + t, on && (t !== 'table' || !$('#tabTable').hidden));
    if (!on) A.ui.showTab('home');
    const s = $('#setToolbar'); if (s) s.value = on ? 'panes' : 'ribbon';
    A.Panes.layout(); A.ribbonScrollUpd && A.ribbonScrollUpd();
  }
  // the Table pane is there only while a table is selected
  new MutationObserver(() => { if (A.tree) A.Panes.avail('tb-table', panes() && !$('#tabTable').hidden); }).observe($('#tabTable'), { attributes: true, attributeFilter: ['hidden'] });
  $('#setToolbar').onchange = e => { st().toolbar = e.target.value; A.dirty(); apply(); A.toast(e.target.value === 'ribbon' ? 'Toolbar: ribbon at the top' : 'Toolbar: side panes. Hover a tab on the left or right edge to open it.'); };
  A.toolbarMode = m => { st().toolbar = m; A.dirty(); apply(); };

  // the look is remembered outside the notebook too, so the window opens straight into it
  const remember = () => { try { localStorage.setItem('ink.ui', JSON.stringify({ toolbar: st().toolbar || 'panes', tiles: st().tiles || 'compact', win: st().winBtns || 'right', motion: st().motion || 'lively', pa: st().paneAnim || 'slide', sliders: st().sliders || 'ruler' })); } catch (e) { } };
  const paneAnim = () => { const m = st().paneAnim || 'slide'; for (const k of ['fade', 'zoom', 'drop']) document.body.classList.toggle('pa-' + k, m === k); $('#setPaneAnim').value = m; };
  $('#setPaneAnim').onchange = e => { st().paneAnim = e.target.value; A.dirty(); paneAnim(); remember(); };
  $('#setPeekDelay').onchange = e => { st().peekDelay = +e.target.value; A.dirty(); };
  // how the buttons in the panes look
  const tiles = () => { const m = st().tiles || 'compact'; document.body.classList.toggle('tiles-large', m === 'large'); document.body.classList.toggle('tiles-icons', m === 'icons'); $('#setTiles').value = m; };
  $('#setTiles').onchange = e => { st().tiles = e.target.value; A.dirty(); tiles(); remember(); };

  // ---------- window buttons ----------
  const L = $('#wbtns'), R = $('#wbtnsR');
  for (const b of document.querySelectorAll('#wbtns button, #wbtnsR button')) { b.onclick = () => NAT && NAT.win && NAT.win(b.dataset.w); b.onmousedown = e => e.preventDefault(); }
  function winBtns() { const left = st().winBtns === 'left', nat = !!(NAT && NAT.win); L.hidden = !nat || !left; R.hidden = !nat || left; document.body.classList.toggle('wbleft', nat && left); document.body.classList.toggle('wbright', nat && !left); const s = $('#setWinBtns'); if (s) s.value = left ? 'left' : 'right'; }
  $('#setWinBtns').onchange = e => { st().winBtns = e.target.value; A.dirty(); winBtns(); remember(); };
  NAT && NAT.onWinState && NAT.onWinState(m => {
    document.body.classList.toggle('winmax', !!m.max); document.body.classList.toggle('winblur', m.focus === false);
    const mx = R.querySelector('[data-w=max]'); mx.title = m.max ? 'Restore' : 'Maximize';
    mx.innerHTML = m.max ? '<svg viewBox="0 0 12 12"><rect x="1.5" y="3.5" width="7" height="7" rx="1"/><path d="M3.5 3.5v-2h7v7h-2"/></svg>' : '<svg viewBox="0 0 12 12"><rect x="1.5" y="1.5" width="9" height="9" rx="1"/></svg>';
  });

  // the page's rounded corners are painted over it rather than clipped (clipping can turn the canvas black on some PCs)
  for (const k of ['tl', 'tr', 'bl', 'br']) { const c = document.createElement('i'); c.className = 'vcorner ' + k; $('#vcol').append(c); }
  const ready = A.onReady; A.onReady = () => { ready && ready(); setup(); winBtns(); tiles(); $('#setPeekDelay').value = String(st().peekDelay != null ? st().peekDelay : 350); paneAnim(); remember(); document.body.classList.remove('booting'); };
})();
