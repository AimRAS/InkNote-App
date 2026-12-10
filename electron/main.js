// InkNote desktop app: its own window and process, no browser around it.
const { app, BrowserWindow, Menu, shell, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

const local = process.env.LOCALAPPDATA || app.getPath('appData');
const dataDir = process.env.INKNOTE_DATA || path.join(local, 'InkNote', 'Data');
const oldDb = process.env.INKNOTE_OLD || path.join(local, 'InkNote', 'Profile', 'Default', 'IndexedDB');
const stateFile = path.join(dataDir, 'window.json');
const moveFile = path.join(dataDir, 'moved.txt');
const root = path.join(__dirname, '..');
app.setName('InkNote');
app.setPath('userData', dataDir);
if (process.platform === 'win32') app.setAppUserModelId('InkNote');

const read = f => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return ''; } };

// Pages made with the earlier Edge-based version are brought over once. If this app cannot read
// them, the copy is thrown away on the next start and the originals stay where they were.
function bringOldPages() {
  const mine = path.join(dataDir, 'IndexedDB'), mark = read(moveFile);
  fs.mkdirSync(dataDir, { recursive: true });
  if (mark === 'undo') { fs.rmSync(mine, { recursive: true, force: true }); fs.writeFileSync(moveFile, 'failed'); return; }
  if (mark || fs.existsSync(mine) || !fs.existsSync(oldDb)) return;
  try {
    for (const n of fs.readdirSync(oldDb)) {
      if (n.startsWith('file__0.indexeddb')) fs.cpSync(path.join(oldDb, n), path.join(mine, n), { recursive: true, filter: s => path.basename(s) !== 'LOCK' });
    }
    fs.writeFileSync(moveFile, 'tried');
  } catch (e) { fs.rmSync(mine, { recursive: true, force: true }); fs.writeFileSync(moveFile, 'failed'); }
}

let win = null;
function createWindow() {
  let st = {}; try { st = JSON.parse(read(stateFile)) || {}; } catch (e) { }
  win = new BrowserWindow({
    width: st.w || 1440, height: st.h || 920, x: st.x, y: st.y, minWidth: 720, minHeight: 480,
    title: 'InkNote', backgroundColor: '#1c1b1a', show: false,
    titleBarStyle: 'hidden',   // no system title bar: the app draws its own window buttons (round ones at the top left, or Windows-style at the right)
    icon: path.join(root, 'setup', process.platform === 'win32' ? 'inknote.ico' : 'icon.png'),
    webPreferences: { contextIsolation: true, sandbox: true, preload: path.join(__dirname, 'preload.js'), spellcheck: false }
  });
  if (st.max !== false) win.maximize();
  const tell = () => { try { win.webContents.send('win-state', { max: win.isMaximized(), full: win.isFullScreen(), focus: win.isFocused() }); } catch (e) { } };
  for (const ev of ['maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen', 'focus', 'blur', 'restore']) win.on(ev, tell);
  win.webContents.on('did-finish-load', tell);
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(root, 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  win.on('close', () => {
    try { const b = win.getNormalBounds(); fs.writeFileSync(stateFile, JSON.stringify({ w: b.width, h: b.height, x: b.x, y: b.y, max: win.isMaximized() })); } catch (e) { }
  });
}

ipcMain.handle('save-pdf', async (e, title) => {
  const name = String(title || 'InkNote page').replace(/[\\/:*?"<>|]/g, ' ').trim() || 'InkNote page';
  const r = await dialog.showSaveDialog(win, { title: 'Save as PDF', defaultPath: path.join(app.getPath('documents'), name + '.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled || !r.filePath) return null;
  const data = await win.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true });
  await fs.promises.writeFile(r.filePath, data);
  return r.filePath;
});
ipcMain.handle('print-bytes', async () => {   // printed with a see-through window background, so only InkNote's additions are on the pages
  win.setBackgroundColor('#00000000');
  try { return await win.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true }); } finally { win.setBackgroundColor('#1c1b1a'); }
});
ipcMain.handle('save-bytes', async (e, title, bytes) => {
  const name = String(title || 'InkNote page').replace(/[\\/:*?"<>|]/g, ' ').trim() || 'InkNote page';
  const r = await dialog.showSaveDialog(win, { title: 'Save as PDF', defaultPath: path.join(app.getPath('documents'), name + '.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled || !r.filePath) return null;
  await fs.promises.writeFile(r.filePath, Buffer.from(bytes)); return r.filePath;
});
ipcMain.handle('pick-save', async (e, title, current, kind) => {
  if (kind === 'docx') { const nm = String(title || 'Document').replace(/[\\/:*?"<>|]/g, ' ').trim() || 'Document'; const rr = await dialog.showSaveDialog(win, { title: 'Save Word document', defaultPath: current || path.join(app.getPath('documents'), nm + '.docx'), filters: [{ name: 'Word document', extensions: ['docx'] }] }); return rr.canceled || !rr.filePath ? null : rr.filePath; }
  const name = String(title || 'InkNote page').replace(/[\\/:*?"<>|]/g, ' ').trim() || 'InkNote page';
  const r = await dialog.showSaveDialog(win, { title: 'Save PDF', defaultPath: current || path.join(app.getPath('documents'), name + '.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  return r.canceled || !r.filePath ? null : r.filePath;
});
ipcMain.handle('write-file', async (e, file, bytes) => {   // written next to the file first, then swapped in, so a failed save never leaves half a PDF
  const tmp = file + '.inknote-saving';
  try { await fs.promises.writeFile(tmp, Buffer.from(bytes)); await fs.promises.rename(tmp, file); return { ok: true }; }
  catch (err) { try { await fs.promises.unlink(tmp); } catch (_) { } return { error: err.code || String(err.message || err) }; }
});
ipcMain.on('store-failed', () => { if (read(moveFile) === 'tried') { fs.writeFileSync(moveFile, 'undo'); app.relaunch(); app.exit(0); } });
ipcMain.on('theme', (e, dark) => { try { win.setTitleBarOverlay({ color: dark ? '#1c1b1a' : '#ffffff', symbolColor: dark ? '#f3f2f1' : '#201f1e', height: 38 }); } catch (err) { } });
ipcMain.handle('user-name', () => { try { return require('os').userInfo().username || ''; } catch (e) { return ''; } });
ipcMain.on('win', (e, c) => { if (!win) return; if (c === 'min') win.minimize(); else if (c === 'max') { if (win.isFullScreen()) win.setFullScreen(false); else if (win.isMaximized()) win.unmaximize(); else win.maximize(); } else if (c === 'close') win.close(); });
ipcMain.on('fullscreen', () => win && win.setFullScreen(!win.isFullScreen()));

// ---------- Claude connector: a local line the InkNote connector (mcp/server.js, run by the Claude desktop app) talks to.
// It listens only on this computer, with a secret that changes every start, written where only this user can read it.
const bridgeFile = path.join(dataDir, 'claude-bridge.json');
const pendingCalls = new Map(); let callSeq = 0, bridgeSrv = null;
function callRenderer(tool, args) {
  return new Promise(res => {
    if (!win || win.isDestroyed()) return res({ error: 'InkNote has no window open.' });
    const id = ++callSeq; pendingCalls.set(id, res); win.webContents.send('claude-call', { id, tool, args });
    setTimeout(() => { if (pendingCalls.has(id)) { pendingCalls.delete(id); res({ error: 'InkNote did not answer in time.' }); } }, 120000);
  });
}
ipcMain.on('claude-reply', (e, m) => { const r = pendingCalls.get(m.id); if (r) { pendingCalls.delete(m.id); r(m.result); } });
async function bridgeCall(tool, args) {
  if (tool === 'look') {   // a picture of what is on screen, so Claude can see handwriting and drawings
    const r = await callRenderer('view_rect', {}); if (r.error) return r; const rect = r.result;
    if (win.isMinimized()) win.restore();
    let img = await win.webContents.capturePage({ x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) });
    const s = img.getSize(); if (s.width > 1400) img = img.resize({ width: 1400 });
    return { result: 'The visible part of the page.', image: img.toPNG().toString('base64') };
  }
  return callRenderer(tool, args);
}
function startBridge() {
  const http = require('http'), crypto = require('crypto'), token = crypto.randomBytes(24).toString('hex');
  bridgeSrv = http.createServer((req, res) => {
    if (req.method !== 'POST' || req.url !== '/call' || req.headers['x-inknote-token'] !== token) { res.writeHead(403); return res.end(); }
    let body = ''; req.on('data', d => { body += d; if (body.length > 25e6) req.destroy(); });
    req.on('end', async () => {
      let out; try { const m = JSON.parse(body); if (win && !win.isDestroyed() && m.tool !== 'look') { if (win.isMinimized()) win.restore(); win.showInactive && !win.isVisible() && win.showInactive(); } out = await bridgeCall(m.tool, m.args || {}); } catch (e) { out = { error: String(e && e.message || e) }; }
      res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(out));
    });
  });
  bridgeSrv.listen(0, '127.0.0.1', () => { try { fs.writeFileSync(bridgeFile, JSON.stringify({ port: bridgeSrv.address().port, token, pid: process.pid }), { mode: 0o600 }); } catch (e) { } });
}
app.on('will-quit', () => { try { const b = JSON.parse(read(bridgeFile) || '{}'); if (b.pid === process.pid) fs.unlinkSync(bridgeFile); } catch (e) { } });
// Adds InkNote to the Claude desktop app's list of connectors (its own settings file; a backup of the old one is kept)
ipcMain.handle('claude-connect', async () => {
  try {
    const server = path.join(root, 'mcp', 'server.js'), entry = { command: process.execPath, args: [server], env: { ELECTRON_RUN_AS_NODE: '1', INKNOTE_DATA: dataDir } };
    const dirs = [path.join(app.getPath('appData'), 'Claude')];
    try { const pk = path.join(local, 'Packages'); for (const n of fs.readdirSync(pk)) if (/^(AnthropicPBC\.)?Claude/i.test(n)) dirs.push(path.join(pk, n, 'LocalCache', 'Roaming', 'Claude')); } catch (e) { }
    const done = [];
    for (const dir of dirs) {
      if (dir !== dirs[0] && !fs.existsSync(dir)) continue;
      const file = path.join(dir, 'claude_desktop_config.json'); let cfg = {};
      if (fs.existsSync(file)) { const txt = read(file); try { cfg = JSON.parse(txt || '{}'); } catch (e) { return { error: 'The Claude settings file could not be read: ' + file }; } fs.writeFileSync(file + '.before-inknote', txt); }
      cfg.mcpServers = cfg.mcpServers || {}; cfg.mcpServers.inknote = entry;
      fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, JSON.stringify(cfg, null, 2)); done.push(file);
    }
    return { ok: true, files: done };
  } catch (e) { return { error: String(e.message || e) }; }
});

// ---------- Ask Claude from inside InkNote: runs Claude Code (signed in with the user's Claude account) in the
// background with only InkNote's tools (plus web search), and streams what it does back to the Claude pane.
const { spawn, execFile } = require('child_process');
const isWin = process.platform === 'win32';
function findClaude() {
  const home = require('os').homedir(), cands = [process.env.CLAUDE_CODE_PATH, path.join(home, '.local', 'bin', isWin ? 'claude.exe' : 'claude'), isWin && path.join(process.env.APPDATA || '', 'npm', 'claude.cmd'), path.join(local, 'Programs', 'claude', 'claude.exe'), path.join(home, '.claude', 'local', isWin ? 'claude.exe' : 'claude'), !isWin && '/usr/local/bin/claude', !isWin && '/opt/homebrew/bin/claude'].filter(Boolean);
  for (const f of cands) try { if (fs.statSync(f).isFile()) return f; } catch (e) { }
  for (const d of (process.env.PATH || '').split(path.delimiter)) for (const n of isWin ? ['claude.exe', 'claude.cmd'] : ['claude']) { const f = path.join(d, n); try { if (fs.statSync(f).isFile()) return f; } catch (e) { } }
  return null;
}
let runner = null;
const killTree = p => { try { if (isWin) spawn('taskkill', ['/pid', String(p.pid), '/T', '/F'], { windowsHide: true }); else p.kill('SIGTERM'); } catch (e) { } };
const sendEv = ev => { if (win && !win.isDestroyed()) win.webContents.send('claude-event', ev); };
ipcMain.handle('claude-status', async () => {
  const exe = findClaude(); if (!exe) return { found: false };
  return await new Promise(res => execFile(exe, ['--version'], { windowsHide: true, timeout: 15000, shell: /\.cmd$/i.test(exe) }, (err, out) => res({ found: true, path: exe, version: String(out || '').trim(), error: err ? String(err.message || err) : null })));
});
ipcMain.handle('claude-ask', async (e, o) => {
  const exe = findClaude(); if (!exe) return { error: 'missing' };
  if (runner) { killTree(runner); runner = null; }
  const work = path.join(dataDir, 'claude-work'); fs.mkdirSync(work, { recursive: true });
  const mcp = path.join(work, 'inknote-mcp.json');
  fs.writeFileSync(mcp, JSON.stringify({ mcpServers: { inknote: { command: process.execPath, args: [path.join(root, 'mcp', 'server.js')], env: { ELECTRON_RUN_AS_NODE: '1', INKNOTE_DATA: dataDir } } } }));
  const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--mcp-config', mcp, '--strict-mcp-config',
    '--allowedTools', 'mcp__inknote', 'WebSearch', 'WebFetch', '--disallowedTools', 'Bash', 'Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'Read', 'Glob', 'Grep', 'Task', 'TodoWrite'];
  if (o.model) args.push('--model', String(o.model));
  const effort = /^(low|medium|high|xhigh|max)$/.test(o.effort || '') ? o.effort : '';
  if (effort && await effortFlag(exe)) args.push('--effort', effort);
  if (o.resume) args.push('--resume', String(o.resume)); else if (o.session) args.push('--session-id', String(o.session));
  const cmd = /\.cmd$/i.test(exe), q = a => /[\s"&|<>^]/.test(a) ? '"' + a.replace(/"/g, '""') + '"' : a;
  let p; try { p = spawn(cmd ? q(exe) : exe, cmd ? args.map(q) : args, { cwd: work, shell: cmd, windowsHide: true, env: Object.assign({}, process.env, { CLAUDE_CODE_ENTRYPOINT: 'sdk-ts' }, effort ? { CLAUDE_CODE_EFFORT_LEVEL: effort } : {}) }); }
  catch (err) { return { error: String(err.message || err) }; }
  runner = p; const id = o.id; let buf = '', errTxt = '';
  p.stdout.setEncoding('utf8'); p.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue; try { sendEv({ id, ev: JSON.parse(line) }); } catch (err) { } } });
  p.stderr.setEncoding('utf8'); p.stderr.on('data', d => { errTxt = (errTxt + d).slice(-4000); });
  p.on('error', err => sendEv({ id, ev: { type: 'inknote_exit', code: -1, stderr: String(err.message || err) } }));
  p.on('close', code => { if (runner === p) runner = null; sendEv({ id, ev: { type: 'inknote_exit', code, stderr: errTxt } }); });
  p.stdin.on('error', () => { });
  p.stdin.end(JSON.stringify({ type: 'user', message: { role: 'user', content: String(o.prompt || '') } }) + '\n');
  return { ok: true, path: exe };
});
// newer Claude Code takes --effort; older ones only read CLAUDE_CODE_EFFORT_LEVEL (set as well), so ask once which it is
let effortSeen = null;
function effortFlag(exe) {
  if (effortSeen) return effortSeen;
  return effortSeen = new Promise(res => execFile(exe, ['--help'], { windowsHide: true, timeout: 15000, shell: /\.cmd$/i.test(exe) }, (err, out) => res(/--effort\b/.test(String(out || '')))));
}
// how much of the Claude plan is used (the 5-hour session and the week), as the Claude app shows it. Claude Code keeps
// the sign-in in ~/.claude/.credentials.json; this is the same, unofficial address Claude Code itself asks.
ipcMain.handle('claude-usage', async () => {
  const dir = process.env.CLAUDE_CONFIG_DIR || path.join(require('os').homedir(), '.claude');
  let tok = null; try { const c = JSON.parse(fs.readFileSync(path.join(dir, '.credentials.json'), 'utf8')).claudeAiOauth; tok = c && c.accessToken; } catch (e) { }
  if (!tok) return { error: 'nologin' };
  try {
    const { net } = require('electron');
    const r = await net.fetch('https://api.anthropic.com/api/oauth/usage', { headers: { Authorization: 'Bearer ' + tok, 'anthropic-beta': 'oauth-2025-04-20', 'User-Agent': 'InkNote' } });
    if (r.status === 401 || r.status === 403) return { error: 'expired' };
    if (!r.ok) return { error: 'HTTP ' + r.status };
    return { ok: true, data: await r.json(), at: Date.now() };
  } catch (e) { return { error: String(e.message || e) }; }
});
ipcMain.handle('claude-stop', () => { if (runner) { killTree(runner); runner = null; } return true; });
// one-time setup: install Claude Code, or sign in, in a terminal window the user can follow
ipcMain.handle('claude-setup', (e, kind) => {
  try {
    if (kind === 'install') {
      if (isWin) spawn('cmd.exe', ['/c start "Install Claude Code" powershell -NoExit -ExecutionPolicy Bypass -Command "irm https://claude.ai/install.ps1 | iex; Write-Host; Write-Host \'Finished. Go back to InkNote and press Check again.\'"'], { detached: true, windowsHide: false, windowsVerbatimArguments: true }).unref();
      else spawn('sh', ['-c', 'x-terminal-emulator -e "sh -c \\"curl -fsSL https://claude.ai/install.sh | bash; read x\\"" || open -a Terminal'], { detached: true }).unref();
    } else if (kind === 'login') {
      const exe = findClaude(); if (!exe) return { error: 'missing' };
      if (isWin) spawn('cmd.exe', ['/c start "Sign in to Claude" cmd /k ""' + exe + '""'], { detached: true, windowsHide: false, windowsVerbatimArguments: true }).unref();
      else spawn('sh', ['-c', 'x-terminal-emulator -e "' + exe + '"'], { detached: true }).unref();
    }
    return { ok: true };
  } catch (err) { return { error: String(err.message || err) }; }
});
// installing Claude Code inside InkNote (no terminal window): the official installer, with its output shown in the Claude pane
let installer = null;
ipcMain.handle('claude-install', () => {
  if (installer) return { ok: true, running: true };
  if (!isWin) return { error: 'Installing from InkNote works on Windows; on this system run: curl -fsSL https://claude.ai/install.sh | bash' };
  const script = "$ProgressPreference='SilentlyContinue'; $ErrorActionPreference='Stop'; try { irm https://claude.ai/install.ps1 | iex } catch { Write-Error $_; exit 1 }";
  let p; try { p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { windowsHide: true }); } catch (err) { return { error: String(err.message || err) }; }
  installer = p; const t0 = Date.now(), log = l => sendEv({ id: 'install', ev: { type: 'install_log', line: l } });
  const lines = s => String(s).replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').split(/\r?\n/).map(x => x.trim()).filter(Boolean).forEach(log);
  p.stdout.on('data', lines); p.stderr.on('data', lines); p.on('error', err => log(String(err.message || err)));
  p.on('close', code => { installer = null; const exe = findClaude(); sendEv({ id: 'install', ev: { type: 'install_done', code, found: !!exe, path: exe, secs: Math.round((Date.now() - t0) / 1000) } }); });
  return { ok: true };
});
// a tiny request to check that Claude Code is signed in
ipcMain.handle('claude-test', async () => {
  const exe = findClaude(); if (!exe) return { error: 'missing' };
  const work = path.join(dataDir, 'claude-work'); fs.mkdirSync(work, { recursive: true });
  return await new Promise(res => execFile(exe, ['-p', 'Reply with just: OK', '--output-format', 'json', '--max-turns', '1'], { cwd: work, windowsHide: true, timeout: 120000, shell: /\.cmd$/i.test(exe), maxBuffer: 4e6 }, (err, out, errOut) => {
    let j = null; try { j = JSON.parse(String(out || '').trim().split('\n').pop()); } catch (e) { }
    if (j && !j.is_error) return res({ ok: true });
    res({ error: String((j && j.result) || errOut || (err && err.message) || 'No answer').slice(0, 400) });
  }));
});
app.on('will-quit', () => { if (runner) killTree(runner); if (installer) killTree(installer); });

// ---------- files and links handed over by Windows: "Open with", a double-click on a PDF or .inknote file, or an
// inknote:// link clicked in another app. The page asks for the bytes of exactly the files Windows named.
const OPEN_EXT = ['.pdf', '.inknote', '.docx', '.doc'];
const allowedFiles = new Set(); let pendingOpen = [], pageReady = false;
function fromArgs(argv) {
  const out = [];
  for (const a of (argv || []).slice(1)) {
    if (!a || a.startsWith('--')) continue;
    if (/^inknote:\/\//i.test(a)) { out.push({ link: a }); continue; }
    if (!OPEN_EXT.includes(path.extname(a).toLowerCase())) continue;
    try { const f = path.resolve(a); if (fs.statSync(f).isFile()) { allowedFiles.add(f); out.push({ file: f, name: path.basename(f) }); } } catch (e) { }
  }
  return out;
}
function sendOpen(list) {
  if (!list.length) return;
  if (pageReady && win && !win.isDestroyed()) win.webContents.send('open-items', list); else pendingOpen.push(...list);
}
// Office keeps its newer fonts (Aptos...) in its own folder instead of installing them for every app
const cloudDirs = () => [path.join(local, 'Microsoft', 'FontCache', '4', 'CloudFonts'), path.join(local, 'Microsoft', 'FontCache', '4', 'PreviewFont')].filter(d => { try { return fs.statSync(d).isDirectory(); } catch (e) { return false; } });
ipcMain.handle('cloud-fonts', () => { const out = new Set(); for (const d of cloudDirs()) try { for (const n of fs.readdirSync(d)) { try { if (fs.statSync(path.join(d, n)).isDirectory()) out.add(n); } catch (e) { } } } catch (e) { } return [...out]; });
ipcMain.handle('cloud-font', async (e, fam) => {
  const out = []; let total = 0; if (typeof fam !== 'string' || /[\\/:]|\.\./.test(fam)) return out;
  for (const d of cloudDirs()) { let dir = null; try { dir = fs.readdirSync(d).find(n => n.toLowerCase() === fam.toLowerCase()); } catch (err) { } if (!dir) continue;
    for (const f of fs.readdirSync(path.join(d, dir))) { if (!/\.(ttf|otf)$/i.test(f) || out.length >= 16) continue; try { const b = await fs.promises.readFile(path.join(d, dir, f)); total += b.length; if (total > 60e6) return out; out.push(b); } catch (err) { } }
    if (out.length) break; }
  return out;
});
ipcMain.handle('capture-rect', async (e, r) => { try { if (!win || win.isDestroyed() || !r || !(r.width > 0) || !(r.height > 0)) return null; const img = await win.webContents.capturePage({ x: Math.max(0, Math.round(r.x)), y: Math.max(0, Math.round(r.y)), width: Math.round(r.width), height: Math.round(r.height) }); return img.toPNG(); } catch (err) { return null; } });
ipcMain.on('open-ready', () => { pageReady = true; const l = pendingOpen; pendingOpen = []; sendOpen(l); });
ipcMain.handle('read-file', async (e, f) => { if (!allowedFiles.has(f)) return null; try { return await fs.promises.readFile(f); } catch (err) { return null; } });

// ---------- "Open with InkNote" and default app. Everything is written under this Windows account only (no admin
// rights). Windows itself decides the default app: InkNote can offer itself and open the right Settings page.
const ASSOC = { pdf: { ext: '.pdf', id: 'InkNote.pdf', name: 'PDF document' }, docx: { ext: '.docx', id: 'InkNote.docx', name: 'Word document' }, inknote: { ext: '.inknote', id: 'InkNote.notebook', name: 'InkNote pages' } };
const assocFile = path.join(dataDir, 'openwith.json');
const assocWant = () => { let w = {}; try { w = JSON.parse(read(assocFile) || '{}'); } catch (e) { } return { pdf: w.pdf !== false, docx: w.docx !== false, inknote: w.inknote !== false, links: w.links !== false, exe: w.exe || '', v: w.v || 1 }; };
const reg = args => new Promise(res => execFile('reg.exe', args, { windowsHide: true }, (err, out) => res({ ok: !err, out: String(out || '') })));
const openCmd = () => '"' + process.execPath + '"' + (app.isPackaged ? '' : ' "' + app.getAppPath() + '"') + ' "%1"';
async function applyAssoc(want) {
  if (!isWin) return { error: 'This is set up by Windows only.' };
  const C = 'HKCU\\Software\\Classes\\', ico = path.join(root, 'setup', 'inknote.ico'), cmd = openCmd(), caps = 'HKCU\\Software\\InkNote\\Capabilities';
  const set = (k, n, v) => reg(['add', k, ...(n === null ? ['/ve'] : ['/v', n]), '/t', 'REG_SZ', '/d', v, '/f']), del = (k, n) => reg(n === undefined ? ['delete', k, '/f'] : ['delete', k, '/v', n, '/f']);
  for (const k in ASSOC) {
    const a = ASSOC[k];
    if (want[k]) {
      await set(C + a.id, null, a.name); await set(C + a.id + '\\DefaultIcon', null, '"' + ico + '"'); await set(C + a.id + '\\shell\\open\\command', null, cmd);
      await set(C + a.ext + '\\OpenWithProgids', a.id, ''); await set(caps + '\\FileAssociations', a.ext, a.id); await set(C + 'Applications\\InkNote.exe\\SupportedTypes', a.ext, '');
    } else { await del(C + a.ext + '\\OpenWithProgids', a.id); await del(C + a.id); await del(caps + '\\FileAssociations', a.ext); await del(C + 'Applications\\InkNote.exe\\SupportedTypes', a.ext); }
  }
  if (want.inknote) { const cur = await reg(['query', C + '.inknote', '/ve']); if (!/REG_SZ\s+\S/.test(cur.out)) await set(C + '.inknote', null, ASSOC.inknote.id); }   // nothing else opens .inknote files, so InkNote takes them
  if (want.pdf || want.inknote || want.docx) {
    await set(C + 'Applications\\InkNote.exe', 'FriendlyAppName', 'InkNote'); await set(C + 'Applications\\InkNote.exe\\shell\\open\\command', null, cmd);
    await set(caps, 'ApplicationName', 'InkNote'); await set(caps, 'ApplicationDescription', 'Notebook with an infinite ink canvas. Reads and annotates PDF files.');
    await set('HKCU\\Software\\RegisteredApplications', 'InkNote', 'Software\\InkNote\\Capabilities');
  } else { await del(C + 'Applications\\InkNote.exe'); await del('HKCU\\Software\\RegisteredApplications', 'InkNote'); await del('HKCU\\Software\\InkNote'); }
  if (want.links) { await set(C + 'inknote', null, 'URL:InkNote link'); await set(C + 'inknote', 'URL Protocol', ''); await set(C + 'inknote\\DefaultIcon', null, '"' + ico + '"'); await set(C + 'inknote\\shell\\open\\command', null, cmd); }
  else await del(C + 'inknote');
  try { fs.writeFileSync(assocFile, JSON.stringify({ pdf: !!want.pdf, docx: !!want.docx, inknote: !!want.inknote, links: !!want.links, exe: cmd, v: 2 })); } catch (e) { }
  // tell Explorer that the list of apps for these files changed
  try { spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "Add-Type -Namespace W -Name S -MemberDefinition '[DllImport(\"shell32.dll\")] public static extern void SHChangeNotify(int e, int f, IntPtr a, IntPtr b);'; [W.S]::SHChangeNotify(0x08000000, 0, [IntPtr]::Zero, [IntPtr]::Zero)"], { windowsHide: true, detached: true, stdio: 'ignore' }).unref(); } catch (e) { }
  return { ok: true };
}
async function assocStatus() {
  const want = assocWant(), out = { win: isWin, pdf: want.pdf, docx: want.docx, inknote: want.inknote, links: want.links, pdfDefault: false, pdfNow: '', docxDefault: false };
  if (!isWin) return out;
  const r = await reg(['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\FileExts\\.pdf\\UserChoice', '/v', 'ProgId']), m = /ProgId\s+REG_SZ\s+(\S+)/i.exec(r.out);
  out.pdfNow = m ? m[1] : ''; out.pdfDefault = /^InkNote\.pdf$/i.test(out.pdfNow);
  const r2 = await reg(['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\FileExts\\.docx\\UserChoice', '/v', 'ProgId']); out.docxDefault = /ProgId\s+REG_SZ\s+InkNote\.docx/i.test(r2.out); return out;
}
ipcMain.handle('assoc-status', () => assocStatus());
ipcMain.handle('assoc-set', async (e, want) => { const w = Object.assign(assocWant(), want || {}); const r = await applyAssoc(w); return r.error ? r : assocStatus(); });
ipcMain.handle('assoc-settings', async () => { try { await shell.openExternal('ms-settings:defaultapps?registeredAppUser=InkNote'); return { ok: true }; } catch (e) { try { await shell.openExternal('ms-settings:defaultapps'); return { ok: true }; } catch (err) { return { error: String(err.message || err) }; } } });
// the first start after installing (or after the app moved) offers InkNote under "Open with"; nothing becomes the default by itself
// ---------- native ink (test): a small Windows helper that draws the stroke under the pen straight to the screen ----------
// Its source (inkoverlay.cs) is built once with the compiler that is part of Windows, so nothing is downloaded.
let inkProc = null, inkReady = false;
const inkTell = m => { try { if (win && !win.isDestroyed()) win.webContents.send('ink-state', m); } catch (e) { } };
function inkBuild() { return helperBuild('inkoverlay.cs', 'InkOverlay'); }
function helperBuild(srcName, name) {
  // the release build ships the helper ready-made next to this file; then nothing is built on this PC
  const shipped = path.join(__dirname, name + '.exe');
  if (fs.existsSync(shipped)) {
    for (const f of [name + '.exe', name + '.stamp', name + '.log']) { try { fs.unlinkSync(path.join(dataDir, f)); } catch (e) { } }   // a copy built here by an earlier version
    return shipped;
  }
  // running from the source folder: build it once with the compiler that is part of Windows
  const src = path.join(__dirname, srcName), exe = path.join(dataDir, name + '.exe'), stamp = path.join(dataDir, name + '.stamp');
  const st = fs.statSync(src), key = st.size + ':' + Math.round(st.mtimeMs);
  if (fs.existsSync(exe) && read(stamp) === key) return exe;
  const wd = process.env.WINDIR || 'C:\\Windows'; let csc = null;
  for (const d of ['FrameworkArm64', 'Framework64', 'Framework']) { const c = path.join(wd, 'Microsoft.NET', d, 'v4.0.30319', 'csc.exe'); if (fs.existsSync(c)) { csc = c; break; } }
  if (!csc) throw new Error('the .NET Framework that comes with Windows was not found');
  try { require('child_process').execFileSync(csc, ['/nologo', '/target:winexe', '/optimize+', '/platform:anycpu', '/out:' + exe, '/r:System.dll', '/r:System.Core.dll', '/r:System.Drawing.dll', '/r:System.Windows.Forms.dll', src], { windowsHide: true, timeout: 60000 }); }
  catch (err) { const out = String((err.stdout || '') + (err.stderr || '')).trim(); try { fs.writeFileSync(path.join(dataDir, name + '.log'), out || String(err)); } catch (e) { } throw new Error('the helper could not be built' + (out ? ': ' + out.split(/\r?\n/)[0] : '')); }
  fs.writeFileSync(stamp, key); return exe;
}
// ---------- keyboard language: new text boxes start right to left while the keyboard is set to Arabic ----------
let kbProc = null, kbLang = 0;
function kbStart() {
  if (!isWin || kbProc || !win || win.isDestroyed()) return;
  let exe; try { exe = helperBuild('kblang.cs', 'KbLang'); } catch (e) { return; }
  const h = win.getNativeWindowHandle(), id = h.length >= 8 ? h.readBigUInt64LE(0).toString() : String(h.readUInt32LE(0));
  let p; try { p = kbProc = spawn(exe, [id], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true }); } catch (e) { kbProc = null; return; }
  let buf = '';
  p.stdout.on('data', d => {
    buf += d; let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const m = /^LANG ([0-9a-f]+)/i.exec(buf.slice(0, i).trim()); buf = buf.slice(i + 1);
      if (m) { kbLang = parseInt(m[1], 16); try { if (win && !win.isDestroyed()) win.webContents.send('kb-lang', kbLang); } catch (e) { } }
    }
  });
  const gone = () => { if (kbProc === p) kbProc = null; };
  p.on('exit', gone); p.on('error', gone); p.stdin.on('error', () => { });
}
ipcMain.handle('kb-lang', () => kbLang);
app.on('will-quit', () => { if (kbProc) { try { kbProc.kill(); } catch (e) { } } });

ipcMain.handle('ink-start', async () => {
  try {
    if (!isWin) return { error: 'this works on Windows only' };
    if (inkProc) return { ready: inkReady };
    if (!win || win.isDestroyed()) return { error: 'no window' };
    const exe = inkBuild(), h = win.getNativeWindowHandle(), id = h.length >= 8 ? h.readBigUInt64LE(0).toString() : String(h.readUInt32LE(0));
    const p = inkProc = spawn(exe, [id], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
    p.stdout.on('data', d => { if (inkProc === p && String(d).includes('READY')) { inkReady = true; inkTell({ ready: true }); } });
    const gone = () => { if (inkProc === p) { inkProc = null; inkReady = false; inkTell({ ready: false }); } };
    p.on('exit', gone); p.on('error', gone); p.stdin.on('error', () => { });
    return { starting: true };
  } catch (err) { return { error: String(err && err.message || err).slice(0, 300) }; }
});
ipcMain.on('ink', (e, s) => { if (inkProc && inkReady && typeof s === 'string' && s.length < 4000) { try { inkProc.stdin.write(s + '\n'); } catch (err) { } } });
ipcMain.on('ink-stop', () => { const p = inkProc; if (p) { try { p.stdin.end(); } catch (e) { } } });
app.on('will-quit', () => { if (inkProc) { try { inkProc.kill(); } catch (e) { } } });

function firstAssoc() { if (!isWin) return; const w = assocWant(); if (w.exe !== openCmd() || w.v < 2) applyAssoc(w).catch(() => { }); }   // v2 added Word documents

// ---------- updates: new versions are published as "InkNote Setup.exe" on GitHub Releases ("updateRepo" in package.json) ----------
const pkgInfo = (() => { try { return JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')); } catch (e) { return {}; } })();
const verNum = v => String(v || '').replace(/^v/i, '').split(/[.+-]/).slice(0, 3).map(n => parseInt(n, 10) || 0);
const isNewer = (a, b) => { const x = verNum(a), y = verNum(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
let updFound = null;
ipcMain.handle('app-version', () => pkgInfo.version || app.getVersion());
ipcMain.handle('update-check', async () => {
  const current = pkgInfo.version || app.getVersion(), repo = String(pkgInfo.updateRepo || '');
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || /^OWNER\//i.test(repo)) return { error: 'noRepo', current };
  try {
    const { net } = require('electron');
    const r = await net.fetch('https://api.github.com/repos/' + repo + '/releases/latest', { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'InkNote/' + current } });
    if (r.status === 404) return { current, available: false };
    if (!r.ok) return { error: 'HTTP ' + r.status, current };
    const j = await r.json(), asset = (j.assets || []).find(a => /setup.*\.exe$/i.test(a.name || ''));
    const version = String(j.tag_name || j.name || '').replace(/^v/i, '').trim();
    updFound = asset ? { version, url: asset.browser_download_url, size: asset.size } : null;
    return { current, version, available: !!asset && isNewer(version, current), notes: String(j.body || '').slice(0, 4000), page: j.html_url, size: asset ? asset.size : 0 };
  } catch (e) { return { error: String(e.message || e), current }; }
});
ipcMain.handle('update-install', async e => {
  if (!updFound) return { error: 'Check for updates first' };
  const file = path.join(require('os').tmpdir(), 'InkNote Setup ' + updFound.version.replace(/[^\w.-]/g, '') + '.exe');
  try {
    const { net } = require('electron');
    const r = await net.fetch(updFound.url, { headers: { 'User-Agent': 'InkNote' } });   // GitHub sends it on to the file itself
    if (!r.ok || !r.body) throw new Error('HTTP ' + r.status);
    const total = +r.headers.get('content-length') || updFound.size || 0, out = fs.createWriteStream(file), reader = r.body.getReader();
    let got = 0, last = 0;
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      got += value.length; if (!out.write(Buffer.from(value))) await new Promise(res => out.once('drain', res));
      if (Date.now() - last > 120) { last = Date.now(); try { e.sender.send('update-progress', { got, total }); } catch (_) { } }
    }
    await new Promise((res, rej) => out.end(err => err ? rej(err) : res()));
    try { e.sender.send('update-progress', { got, total: total || got }); } catch (_) { }
    const fd = fs.openSync(file, 'r'), size = fs.fstatSync(fd).size, tag = Buffer.alloc(8); fs.readSync(fd, tag, 0, 8, size - 48); fs.closeSync(fd);
    if ((total && got !== total) || tag.toString('ascii') !== 'INKSETUP') throw new Error('the download was incomplete');
    spawn(file, ['/update'], { detached: true, stdio: 'ignore' }).unref();   // setup closes InkNote, installs, and opens it again
    setTimeout(() => app.quit(), 600);
    return { ok: true };
  } catch (err) { try { fs.unlinkSync(file); } catch (_) { } return { error: String(err.message || err) }; }
});

// ---------- sync: pages go to a folder that OneDrive or Google Drive keeps in step between PCs ----------
// The page reads and writes only inside "<chosen folder>\InkNote Sync"; the cloud app does the uploading.
let syncRoot = null;
const inSync = rel => {
  if (!syncRoot) throw new Error('Sync is not set up');
  const f = path.resolve(syncRoot, String(rel || '')); if (f !== syncRoot && !f.startsWith(syncRoot + path.sep)) throw new Error('Outside the sync folder');
  return f;
};
ipcMain.handle('sync-places', () => {
  const out = [], seen = new Set(), add = (name, p) => { try { if (p && !seen.has(p.toLowerCase()) && fs.statSync(p).isDirectory()) { seen.add(p.toLowerCase()); out.push({ name, path: p }); } } catch (e) { } };
  add('OneDrive', process.env.OneDrive); add('OneDrive', process.env.OneDriveConsumer); add('OneDrive (work or school)', process.env.OneDriveCommercial);
  if (isWin) for (const L of 'DEFGHIJKLMNOPQRSTUVWXYZ') { add('Google Drive', L + ':\\My Drive'); add('Google Drive', L + ':\\Meine Ablage'); }
  add('Google Drive', path.join(require('os').homedir(), 'Google Drive')); add('Google Drive', path.join(require('os').homedir(), 'My Drive'));
  add('Dropbox', path.join(require('os').homedir(), 'Dropbox'));
  return { places: out, host: require('os').hostname(), local: path.join(dataDir, 'Sync') };
});
ipcMain.handle('sync-pick', async () => { const r = await dialog.showOpenDialog(win, { title: 'Choose the folder to sync with', properties: ['openDirectory', 'createDirectory'] }); return r.canceled || !r.filePaths[0] ? null : r.filePaths[0]; });
ipcMain.handle('sync-root', (e, p) => {
  if (!p) { syncRoot = null; p2p && p2p.rootChanged(); return { ok: true }; }
  try {
    const dir = path.resolve(/[\\/]InkNote Sync[\\/]?$/i.test(p) ? p : path.join(p, 'InkNote Sync'));
    for (const d of ['', 'pages', 'files']) fs.mkdirSync(path.join(dir, d), { recursive: true });
    syncRoot = dir; p2p && p2p.rootChanged(); return { ok: true, dir };
  } catch (err) { return { error: String(err.message || err) }; }
});
ipcMain.handle('sync-list', async (e, sub) => {
  try { const d = inSync(sub), out = []; for (const n of await fs.promises.readdir(d)) { if (/\.tmp$/i.test(n)) continue; try { const st = await fs.promises.stat(path.join(d, n)); if (st.isFile()) out.push({ n, t: Math.round(st.mtimeMs), s: st.size }); } catch (err) { } } return out; }
  catch (err) { return { error: String(err.message || err) }; }
});
ipcMain.handle('sync-read', async (e, rel, text) => { try { const b = await fs.promises.readFile(inSync(rel)); return text ? b.toString('utf8') : b; } catch (err) { return null; } });
ipcMain.handle('sync-has', async (e, rel) => { try { await fs.promises.access(inSync(rel)); return true; } catch (err) { return false; } });
ipcMain.handle('sync-write', async (e, rel, data) => {   // written next to the file first and then swapped in, so the cloud app never uploads half a file
  try { const f = inSync(rel), tmp = f + '.' + process.pid + '.tmp'; await fs.promises.mkdir(path.dirname(f), { recursive: true }); await fs.promises.writeFile(tmp, typeof data === 'string' ? data : Buffer.from(data)); await fs.promises.rename(tmp, f); p2p && p2p.noteOwn(String(rel)); return { ok: true }; }
  catch (err) { return { error: String(err.message || err) }; }
});
ipcMain.handle('sync-del', async (e, rel) => { try { await fs.promises.unlink(inSync(rel)); } catch (err) { } return true; });
ipcMain.handle('sync-open', () => { if (syncRoot) shell.openPath(syncRoot); return !!syncRoot; });
// ---------- PC-to-PC: off until turned on in File > Sync (see p2p.js) ----------
let p2p = null;
const p2pSend = m => { try { if (win && !win.isDestroyed()) win.webContents.send(m.type === 'changed' ? 'sync-changed' : 'p2p-event', m); } catch (e) { } };
function p2pGet() { if (!p2p) { try { p2p = require('./p2p.js')({ dataDir, getRoot: () => syncRoot, emit: p2pSend }); } catch (e) { p2p = null; } } return p2p; }
ipcMain.handle('p2p-state', () => { const p = p2pGet(); return p ? p.state() : { error: 'not available' }; });
ipcMain.handle('p2p-set', (e, on) => { const p = p2pGet(); return p ? p.setOn(!!on) : { error: 'not available' }; });
ipcMain.handle('p2p-pair', (e, id) => { const p = p2pGet(); return p ? p.pairWith(String(id)) : { error: 'not available' }; });
ipcMain.handle('p2p-confirm', (e, pid, yes) => { const p = p2pGet(); return p ? p.decide(String(pid), !!yes) : false; });
ipcMain.handle('p2p-forget', (e, id) => { const p = p2pGet(); return p ? p.forget(String(id)) : { error: 'not available' }; });
app.on('before-quit', () => { try { p2p && p2p.stop(); } catch (e) { } });

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (e, argv) => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } sendOpen(fromArgs(argv)); });
  Menu.setApplicationMenu(null);   // no browser menu, so every key combination reaches InkNote's own shortcuts
  app.whenReady().then(() => { try { const ses = require('electron').session.defaultSession; ses.setPermissionRequestHandler((wc, perm, cb) => cb(true)); ses.setPermissionCheckHandler(() => true); } catch (e) { }   // the app's own page may list installed fonts
    bringOldPages(); createWindow(); startBridge(); sendOpen(fromArgs(process.argv)); firstAssoc(); setTimeout(kbStart, 1500); p2pGet(); });
  app.on('window-all-closed', () => app.quit());
}
