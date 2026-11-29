// Files and links that Windows hands to InkNote ("Open with", a double-click on a PDF or .inknote file, an inknote://
// link clicked in another app), and the Default app dialog where you choose which of these InkNote offers itself for.
(() => {
  const A = App, N = window.inkNative, $ = s => document.querySelector(s);
  const same = (a, b) => String(a || '').replace(/\//g, '\\').toLowerCase() === String(b || '').replace(/\//g, '\\').toLowerCase();
  async function pageOfFile(file) {   // the page that already holds this PDF, if you opened it before
    const ids = []; A.walk(n => ids.push(n.id));
    for (const id of ids) { const pg = id === (A.page && A.page.id) ? A.page : await Store.get('pages', id); if (pg && pg.doc && pg.doc.path && same(pg.doc.path, file)) return id; }
    return null;
  }
  let chain = Promise.resolve();
  async function openOne(it) {
    try {
      if (it.link) { if (A.Links) await A.Links.go(it.link); return; }
      const ext = (/\.[^.\\/]+$/.exec(it.file) || [''])[0].toLowerCase(), name = it.name || it.file.split(/[\\/]/).pop();
      if (ext === '.doc') return A.importDocx({ name });
      if (ext === '.pdf' || ext === '.docx') {
        const had = await pageOfFile(it.file);
        if (had && await A.choose('You already have this file', '“' + name + '” is already in your notebook, with anything you wrote or drew on it. Open that page, or bring the file in again as a new, clean page?', 'Open my page', 'Bring in again')) { await A.select(had); return; }
      }
      const bytes = await N.readFile(it.file); if (!bytes) return A.toast('“' + name + '” could not be read.');
      const f = new File([bytes], name, { type: ext === '.pdf' ? 'application/pdf' : 'application/json' });
      if (ext === '.docx') { f.inkPath = it.file; await A.importDocx(f); }
      else if (ext === '.pdf') { f.inkPath = it.file; await A.importPdf(f); }
      else { const n = await A.importFile(f); A.toast('Opened ' + n + ' page' + (n === 1 ? '' : 's') + ' from ' + name); }
    } catch (e) { console.error(e); A.toast('That file could not be opened: ' + (e && e.message || e)); }
  }
  const openItems = list => { for (const it of list || []) chain = chain.then(() => openOne(it)); };

  // ---------- Default app dialog ----------
  const row = (key, title, sub, on) => '<label><input type="checkbox" data-k="' + key + '"' + (on ? ' checked' : '') + '><span><b>' + title + '</b><small>' + sub + '</small></span></label>';
  A.defaultApp = async () => {
    if (!N || !N.assocStatus) return A.toast('This is part of the installed InkNote app. Run “Install InkNote” first.');
    let s = await N.assocStatus(); if (!s.win) return A.toast('Default apps are set in your system settings.');
    const d = document.createElement('div'); d.className = 'dlg';
    const paint = () => {
      const done = s.pdfDefault && s.docxDefault;
      d.innerHTML = '<div class="dcard owd"><h3>Open files with InkNote</h3><p>Choose what Windows may open with InkNote. Switched on, InkNote appears when you right-click a file and choose <b>Open with</b>. Nothing changes for your other apps.</p><div class="alist">'
        + row('pdf', 'PDF files', 'Read and annotate them; Ctrl+S saves your notes into the PDF', s.pdf)
        + row('docx', 'Word documents (.docx)', 'Edit the text, write and highlight on it; Ctrl+S saves the Word file', s.docx)
        + row('inknote', 'InkNote files (.inknote)', 'Pages someone exported and sent to you, and your own backups', s.inknote)
        + row('links', 'InkNote links in other apps', 'A link you copied here and pasted into Word, OneNote or an e-mail opens the right place', s.links)
        + '</div><div class="owdef"><div><b>' + (done ? 'InkNote is your default app for PDF and Word files.' : s.pdfDefault ? 'InkNote is your default for PDF files' : s.docxDefault ? 'InkNote is your default for Word files' : 'Make InkNote the default app') + '</b><small>'
        + (done ? 'Double-clicking one of these files opens it here.' : 'Windows only lets you make this choice yourself. Press the button, then in the window that opens click <b>.pdf</b> or <b>.docx</b> and pick <b>InkNote</b>. Or right-click a file, choose Open with &gt; Choose another app &gt; InkNote &gt; Always.') + '</small></div>'
        + (done ? '' : '<button class="btn" data-k="settings">Open Windows settings</button>') + '</div><div class="fxrow"><span class="grow"></span><button class="btn pri" data-k="done">Done</button></div></div>';
    };
    paint();
    d.addEventListener('change', async e => { const k = e.target.dataset && e.target.dataset.k; if (!k) return; const r = await N.assocSet({ [k]: e.target.checked }); if (r && r.error) return A.toast(r.error); s = r; paint(); });
    d.addEventListener('click', async e => {
      const k = e.target.closest('[data-k]'); if (e.target === d || (k && k.dataset.k === 'done')) return A.gone ? A.gone(d, 'out-dlg', () => d.remove()) : d.remove();
      if (k && k.dataset.k === 'settings') { const r = await N.assocSettings(); if (r && r.error) A.toast('Open Settings > Apps > Default apps and search for InkNote.'); }
    });
    addEventListener('focus', async function back() { if (!d.isConnected) return removeEventListener('focus', back); s = await N.assocStatus(); paint(); });   // coming back from Windows settings shows the new state
    document.body.append(d);
  };
  const ready = A.onReady; A.onReady = () => {
    ready && ready();
    const b = $('[data-act=defaultApp]'); if (b && !(N && N.assocStatus)) b.hidden = true;   // only in the installed desktop app
    if (N && N.onOpenItems) N.onOpenItems(openItems);
  };
  A.openItems = openItems;
})();
