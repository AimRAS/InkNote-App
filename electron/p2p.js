// Direct PC-to-PC sync on the same network, and watching the sync folder.
//
// Off unless turned on in File > Sync. While off, no network port is opened.
// While on:
//  - Every few seconds this PC says on the local network "InkNote is here" (name, port, key fingerprint) and listens
//    for others doing the same.
//  - Two PCs pair once: each makes a throwaway key, both screens show the same 6-digit code worked out from the two
//    keys, and the person confirms on both that the codes match. Someone in between cannot make the codes match.
//    After that each PC remembers the other's long-term public key; unknown PCs can never connect for syncing.
//  - Every connection mixes fresh throwaway keys with the two long-term keys (X25519), so only a paired PC can read
//    or write, and every message is sealed with AES-256-GCM (a counter per direction stops replays).
//  - What travels is simply the files of the "InkNote Sync" folder (tree.json, pages/*.json, files/*). The page-side
//    sync engine (js/sync.js) does the merging, exactly as with OneDrive; this only carries files faster.
const dgram = require('dgram'), net = require('net'), crypto = require('crypto'), fs = require('fs'), path = require('path'), os = require('os');

module.exports = function createP2P({ dataDir, getRoot, emit, udpPort = 47321, bindHost = '0.0.0.0', broadcastAddr = '255.255.255.255', name }) {
  const MAGIC = 'inknote-p2p-1', MAX = 300 * 1024 * 1024;
  const cfgFile = path.join(dataDir, 'p2p.json');
  const RELOK = /^(tree\.json|pages\/[\w-]{1,64}\.json|files\/[\w-]{1,64})$/;

  // ---------- this PC's identity (kept in the app's own data folder, never in the synced folder) ----------
  let cfg = {}; try { cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8')); } catch (e) { }
  const saveCfg = () => { try { fs.mkdirSync(dataDir, { recursive: true }); fs.writeFileSync(cfgFile + '.tmp', JSON.stringify(cfg)); fs.renameSync(cfgFile + '.tmp', cfgFile); } catch (e) { } };
  if (!cfg.id || !cfg.priv) {
    const kp = crypto.generateKeyPairSync('x25519');
    cfg = { id: crypto.randomBytes(8).toString('hex'), priv: kp.privateKey.export({ type: 'pkcs8', format: 'pem' }), pub: kp.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'), peers: {}, on: false };
    saveCfg();
  }
  cfg.peers = cfg.peers || {};
  const myName = name || os.hostname();
  const staticPriv = crypto.createPrivateKey(cfg.priv), staticPubDer = Buffer.from(cfg.pub, 'base64');
  const pubKey = der => crypto.createPublicKey({ key: Buffer.from(der, 'base64'), format: 'der', type: 'spki' });
  const fp = der => crypto.createHash('sha256').update(Buffer.from(der, 'base64')).digest('hex').slice(0, 16);
  const dh = (priv, pubDer) => crypto.diffieHellman({ privateKey: priv, publicKey: pubKey(pubDer) });
  const hkdf = (ikm, salt, info, n) => Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from(info), n));

  let udp = null, server = null, port = 0, announceT = 0, watcher = null, watchRoot = null;
  const nearby = new Map();   // id -> { name, addr, port, fp, seen }
  const conns = new Map();    // id -> secure connection to a paired PC
  const pairing = new Map();  // pid -> { code, name, incoming, decide(yes) }
  let pairFails = 0, pairBlockUntil = 0;

  // ---------- framing: 4-byte length + body ----------
  function framer(sock, onFrame) {
    let buf = Buffer.alloc(0);
    sock.on('data', d => {
      buf = Buffer.concat([buf, d]);
      while (buf.length >= 4) {
        const n = buf.readUInt32BE(0); if (n > MAX) { sock.destroy(); return; }
        if (buf.length < 4 + n) break;
        const body = buf.subarray(4, 4 + n); buf = buf.subarray(4 + n);
        try { onFrame(body); } catch (e) { sock.destroy(); return; }
      }
    });
  }
  const frame = body => { const h = Buffer.alloc(4); h.writeUInt32BE(body.length); return Buffer.concat([h, body]); };

  // ---------- a sealed channel over one connection ----------
  function seal(sock, kOut, kIn) {
    let nOut = 0n, nIn = -1n;
    const nonce = c => { const b = Buffer.alloc(12); b.writeBigUInt64BE(c, 4); return b; };
    return {
      send(obj) {
        if (sock.destroyed) return; nOut++;
        const iv = nonce(nOut), c = crypto.createCipheriv('aes-256-gcm', kOut, iv), pt = Buffer.from(JSON.stringify(obj));
        const ct = Buffer.concat([c.update(pt), c.final(), c.getAuthTag()]);
        sock.write(frame(Buffer.concat([iv.subarray(4), ct])));
      },
      open(body) {
        const ctr = body.readBigUInt64BE(0); if (ctr <= nIn) throw new Error('replay');
        const iv = nonce(ctr), d = crypto.createDecipheriv('aes-256-gcm', kIn, iv), ct = body.subarray(8, body.length - 16);
        d.setAuthTag(body.subarray(body.length - 16));
        const pt = Buffer.concat([d.update(ct), d.final()]); nIn = ctr; return JSON.parse(pt.toString('utf8'));
      }
    };
  }

  // ---------- the handshake (both modes start alike) ----------
  // mode 'sync': keys from fresh keys AND long-term keys -> only paired PCs succeed
  // mode 'pair': keys from fresh keys only; both people compare a 6-digit code before anything is remembered
  function handshake(sock, initiator, mode, onReady) {
    const eph = crypto.generateKeyPairSync('x25519'), ephPub = eph.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
    const mine = { m: MAGIC, mode, id: cfg.id, name: myName, spub: cfg.pub, epub: ephPub, n: crypto.randomBytes(16).toString('hex') };
    let done = false, chan = null;
    const t = setTimeout(() => { if (!done) sock.destroy(); }, 15000);
    sock.write(frame(Buffer.from(JSON.stringify(mine))));
    framer(sock, body => {
      if (!done) {
        const h = JSON.parse(body.toString('utf8'));
        if (h.m !== MAGIC || h.mode !== mode || typeof h.id !== 'string' || h.id === cfg.id || typeof h.epub !== 'string' || typeof h.spub !== 'string') throw new Error('bad hello');
        const a = initiator ? mine : h, b = initiator ? h : mine;
        const transcript = crypto.createHash('sha256').update(JSON.stringify([a, b])).digest();
        const ee = dh(eph.privateKey, h.epub);
        let ikm = ee;
        if (mode === 'sync') {
          const known = cfg.peers[h.id]; if (!known || known.pub !== h.spub) throw new Error('not paired');
          ikm = Buffer.concat([ee, dh(staticPriv, h.spub)]);
        }
        const keys = hkdf(ikm, transcript, 'inknote p2p ' + mode, 64), kA = keys.subarray(0, 32), kB = keys.subarray(32);
        chan = seal(sock, initiator ? kA : kB, initiator ? kB : kA);
        done = true; clearTimeout(t);
        const code = String(parseInt(crypto.createHash('sha256').update(Buffer.concat([transcript, ee])).digest().subarray(0, 4).toString('hex'), 16) % 1000000).padStart(6, '0');
        onReady(chan, h, code);
        return;
      }
      chan.onMessage && chan.onMessage(chan.open(body));
    });
    sock.on('error', () => { }); sock.on('close', () => clearTimeout(t));
  }

  // ---------- the server: other PCs connect here ----------
  function startServer() {
    server = net.createServer(sock => {
      sock.setNoDelay(true);
      sock.once('data', first => {   // peek at the mode, then hand the bytes back to the handshake
        let mode = 'sync'; try { const n = first.readUInt32BE(0); mode = JSON.parse(first.subarray(4, 4 + n).toString('utf8')).mode; } catch (e) { }
        sock.pause(); sock.unshift(first);
        if (mode === 'pair') incomingPair(sock); else handshake(sock, false, 'sync', (chan, h) => attach(chan, sock, h));
        sock.resume();
      });
      sock.on('error', () => { });
    });
    server.on('error', () => { });
    server.listen(0, bindHost, () => { port = server.address().port; announce(); });
  }

  // ---------- discovery ----------
  function startUdp() {
    udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    udp.on('message', (msg, rinfo) => {
      let a; try { a = JSON.parse(msg.toString('utf8')); } catch (e) { return; }
      if (!a || a.m !== MAGIC || a.id === cfg.id || typeof a.port !== 'number') return;
      const was = nearby.get(a.id);
      nearby.set(a.id, { name: String(a.name || 'PC').slice(0, 60), addr: rinfo.address, port: a.port, fp: a.fp, seen: Date.now() });
      if (!was) emit({ type: 'state' });
      maybeConnect(a.id);
    });
    udp.on('error', () => { });
    udp.bind(udpPort, () => { try { udp.setBroadcast(true); } catch (e) { } });
    announceT = setInterval(() => { announce(); for (const [id, n] of nearby) if (Date.now() - n.seen > 20000) { nearby.delete(id); emit({ type: 'state' }); } }, 4000);
  }
  function announce() {
    if (!udp || !port) return;
    const m = Buffer.from(JSON.stringify({ m: MAGIC, id: cfg.id, name: myName, port, fp: fp(cfg.pub) }));
    try { udp.send(m, udpPort, broadcastAddr); } catch (e) { }
  }

  // ---------- connecting to a paired PC (the one with the smaller id dials, so there is one connection) ----------
  function maybeConnect(id) {
    const n = nearby.get(id), p = cfg.peers[id];
    if (!cfg.on || !n || !p || conns.has(id) || cfg.id > id || n.dialing) return;
    if (n.fp && n.fp !== fp(p.pub)) return;   // someone else using that PC's name: ignore
    n.dialing = true;
    const sock = net.connect(n.port, n.addr); sock.setNoDelay(true);
    sock.on('error', () => { n.dialing = false; }); sock.on('close', () => { n.dialing = false; });
    sock.on('connect', () => handshake(sock, true, 'sync', (chan, h) => attach(chan, sock, h)));
  }

  // ---------- pairing ----------
  function pairWith(id) {
    const n = nearby.get(id); if (!n) return { error: 'That PC is not on this network right now.' };
    if (Date.now() < pairBlockUntil) return { error: 'Too many tries. Wait a few minutes.' };
    const sock = net.connect(n.port, n.addr); sock.setNoDelay(true); sock.on('error', () => emit({ type: 'pair-done', ok: false, msg: 'Could not reach ' + n.name + '.' }));
    sock.on('connect', () => handshake(sock, true, 'pair', (chan, h, code) => runPair(chan, sock, h, code, false)));
    return { ok: true };
  }
  function incomingPair(sock) {
    if (Date.now() < pairBlockUntil || pairing.size) { sock.destroy(); return; }
    handshake(sock, false, 'pair', (chan, h, code) => runPair(chan, sock, h, code, true));
  }
  function runPair(chan, sock, h, code, incoming) {
    const pid = crypto.randomBytes(6).toString('hex');
    let mine = null, theirs = null, over = false;
    const finish = (ok, msg) => {
      if (over) return; over = true; pairing.delete(pid); clearTimeout(t);
      if (ok) { cfg.peers[h.id] = { name: String(h.name || 'PC').slice(0, 60), pub: h.spub, at: Date.now() }; saveCfg(); pairFails = 0; }
      else if (mine !== false) { pairFails++; if (pairFails >= 3) { pairBlockUntil = Date.now() + 5 * 60e3; pairFails = 0; } }
      emit({ type: 'pair-done', pid, ok, msg: msg || (ok ? 'Paired with ' + h.name + '.' : 'Not paired.') }); emit({ type: 'state' });
      setTimeout(() => sock.destroy(), 300);
      if (ok) setTimeout(() => maybeConnect(h.id), 500);
    };
    const t = setTimeout(() => finish(false, 'Pairing timed out.'), 90000);
    const check = () => { if (mine === true && theirs === true) finish(true); else if (mine === false || theirs === false) finish(false, mine === false ? 'Pairing cancelled.' : h.name + ' did not confirm.'); };
    chan.onMessage = m => { if (m && m.t === 'confirm') { theirs = !!m.yes; check(); } };
    sock.on('close', () => { if (!over) finish(false, 'The connection was closed.'); });
    pairing.set(pid, { code, name: h.name, incoming, decide: yes => { if (over) return; mine = !!yes; chan.send({ t: 'confirm', yes: mine }); check(); } });
    emit({ type: 'pair', pid, name: h.name, code, incoming });
  }

  // ---------- file replication over a paired connection ----------
  const hashes = new Map();   // rel -> { mt, s, h }
  const recent = new Map();   // rel -> h just received (not sent back)
  const relOf = f => { const r = getRoot(); if (!r) return null; const rel = path.relative(r, f).split(path.sep).join('/'); return RELOK.test(rel) ? rel : null; };
  const full = rel => path.join(getRoot(), ...rel.split('/'));
  function info(rel) {
    try {
      const st = fs.statSync(full(rel)); if (!st.isFile()) return null;
      const c = hashes.get(rel); if (c && c.mt === st.mtimeMs && c.s === st.size) return c;
      const data = fs.readFileSync(full(rel)), h = crypto.createHash('sha256').update(data).digest('hex').slice(0, 32);
      let at = st.mtimeMs; if (rel.endsWith('.json')) { try { const j = JSON.parse(data.toString('utf8')); at = j._at || j.at || at; } catch (e) { } }
      const v = { mt: st.mtimeMs, s: st.size, h, at }; hashes.set(rel, v); return v;
    } catch (e) { return null; }
  }
  function listAll() {
    const r = getRoot(), out = {}; if (!r) return out;
    const add = rel => { const v = info(rel); if (v) out[rel] = { h: v.h, at: v.at }; };
    add('tree.json');
    for (const d of ['pages', 'files']) { try { for (const n of fs.readdirSync(path.join(r, d))) if (!/\.tmp$/.test(n)) { const rel = d + '/' + n; if (RELOK.test(rel)) add(rel); } } catch (e) { } }
    return out;
  }
  function goneIds() { try { return JSON.parse(fs.readFileSync(full('tree.json'), 'utf8')).gone || {}; } catch (e) { return {}; } }
  function attach(chan, sock, h) {
    const old = conns.get(h.id); if (old) old.sock.destroy();
    const c = { chan, sock, id: h.id, name: h.name, since: Date.now() };
    conns.set(h.id, c); cfg.peers[h.id].name = String(h.name || cfg.peers[h.id].name).slice(0, 60); cfg.peers[h.id].last = Date.now(); saveCfg();
    emit({ type: 'state' });
    sock.on('close', () => { if (conns.get(h.id) === c) { conns.delete(h.id); emit({ type: 'state' }); } });
    chan.onMessage = m => onMsg(c, m);
    if (getRoot()) chan.send({ t: 'index', files: listAll() });
  }
  function onMsg(c, m) {
    if (!m || typeof m.t !== 'string' || !getRoot()) return;
    if (m.t === 'index' && m.files && typeof m.files === 'object') {
      const want = [], gone = goneIds();
      for (const rel of Object.keys(m.files)) {
        if (!RELOK.test(rel)) continue;
        const theirs = m.files[rel], mine = info(rel);
        const pm = /^pages\/(.+)\.json$/.exec(rel); if (pm && gone[pm[1]]) continue;
        if (!mine) want.push(rel);
        else if (mine.h !== theirs.h && !rel.startsWith('files/') && (theirs.at || 0) > (mine.at || 0)) want.push(rel);
      }
      if (want.length) c.chan.send({ t: 'want', rels: want.slice(0, 5000) });
      c.cid = (c.cid || 0) + 1; c.indexed = true;
    } else if (m.t === 'want' && Array.isArray(m.rels)) {
      for (const rel of m.rels) sendFile(c, rel);
    } else if (m.t === 'file' && typeof m.rel === 'string' && RELOK.test(m.rel) && typeof m.data === 'string') {
      const data = Buffer.from(m.data, 'base64'), mine = info(m.rel);
      const h = crypto.createHash('sha256').update(data).digest('hex').slice(0, 32);
      if (mine && (mine.h === h || (!m.rel.startsWith('files/') && (mine.at || 0) > (m.at || 0)))) return;   // ours is the same or newer
      try {
        const f = full(m.rel), tmp = f + '.p2p.tmp'; fs.mkdirSync(path.dirname(f), { recursive: true });
        fs.writeFileSync(tmp, data); fs.renameSync(tmp, f); recent.set(m.rel, h); hashes.delete(m.rel);
        changed();
      } catch (e) { }
    }
  }
  function sendFile(c, rel) {
    if (!RELOK.test(rel)) return; const v = info(rel); if (!v) return;
    try { const data = fs.readFileSync(full(rel)); if (data.length > MAX * 0.7) return; c.chan.send({ t: 'file', rel, at: v.at, data: data.toString('base64') }); } catch (e) { }
  }

  // ---------- watching the folder (also used without PC-to-PC: OneDrive drops a file, InkNote reacts at once) ----------
  let changedT = 0; const changed = () => { clearTimeout(changedT); changedT = setTimeout(() => emit({ type: 'changed' }), 250); };
  const pendingRel = new Map(), own = new Map();
  const noteOwn = rel => { rel = String(rel).split(path.sep).join('/'); if (RELOK.test(rel)) own.set(rel, Date.now()); };
  function watch() {
    const r = getRoot(); if (watchRoot === r) return; if (watcher) { try { watcher.close(); } catch (e) { } watcher = null; } watchRoot = r; hashes.clear();
    if (!r) return;
    try {
      watcher = fs.watch(r, { recursive: true }, (ev, file) => {
        if (!file || /\.tmp$/.test(file)) return;
        const rel = String(file).split(path.sep).join('/'); if (!RELOK.test(rel)) return;
        clearTimeout(pendingRel.get(rel)); pendingRel.set(rel, setTimeout(() => {
          pendingRel.delete(rel); hashes.delete(rel); const v = info(rel); if (!v) return;
          if (recent.get(rel) === v.h) { recent.delete(rel); return; }   // just came from another PC: do not send it back
          const ow = own.get(rel); if (ow && Date.now() - ow < 3000) own.delete(rel); else changed();   // InkNote's own writes need no re-check
          for (const c of conns.values()) sendFile(c, rel);
        }, 300));
      });
      watcher.on('error', () => { });
    } catch (e) { watcher = null; }
    for (const c of conns.values()) c.chan.send({ t: 'index', files: listAll() });
  }

  // ---------- on and off ----------
  function start() { if (server) return; startServer(); startUdp(); }
  function stop() {
    clearInterval(announceT); announceT = 0;
    for (const c of conns.values()) c.sock.destroy(); conns.clear(); nearby.clear();
    for (const p of pairing.values()) p.decide(false); pairing.clear();
    if (udp) { try { udp.close(); } catch (e) { } udp = null; }
    if (server) { try { server.close(); } catch (e) { } server = null; } port = 0;
  }
  function setOn(on) { cfg.on = !!on; saveCfg(); if (cfg.on) start(); else stop(); emit({ type: 'state' }); return state(); }
  function state() {
    const peers = Object.entries(cfg.peers).map(([id, p]) => ({ id, name: p.name, connected: conns.has(id), here: nearby.has(id), last: p.last || p.at }));
    const near = [...nearby.entries()].filter(([id]) => !cfg.peers[id]).map(([id, n]) => ({ id, name: n.name }));
    return { on: !!cfg.on, name: myName, fp: fp(cfg.pub), peers, nearby: near, port, root: !!getRoot() };
  }
  function forget(id) { delete cfg.peers[id]; saveCfg(); const c = conns.get(id); if (c) c.sock.destroy(); emit({ type: 'state' }); return state(); }
  function decide(pid, yes) { const p = pairing.get(pid); if (p) p.decide(yes); return true; }
  function rootChanged() { watch(); }

  if (cfg.on) start();
  watch();
  return { setOn, state, pairWith, decide, forget, rootChanged, noteOwn, stop, _cfg: () => cfg };
};
