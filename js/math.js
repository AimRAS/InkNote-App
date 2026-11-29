// Offline math: expression evaluator and equation solver, plain-text -> LaTeX, and a handwriting reader.
const Mth = (() => {
  // ---------- evaluate / solve ----------
  const FN = { sqrt: Math.sqrt, sin: Math.sin, cos: Math.cos, tan: Math.tan, ln: Math.log, log: Math.log10, abs: Math.abs, exp: Math.exp, asin: Math.asin, acos: Math.acos, atan: Math.atan };
  const CONST = { pi: Math.PI, e: Math.E };
  const NAMES = Object.keys(FN).concat('pi').sort((a, b) => b.length - a.length);

  function tokenize(s) {
    s = s.replace(/[×·∙]/g, '*').replace(/[÷:]/g, '/').replace(/[−–]/g, '-').replace(/π/g, 'pi').replace(/√/g, 'sqrt').replace(/²/g, '^2').replace(/³/g, '^3');
    const out = []; let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      let m;
      if ((m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i)))) { out.push(m[1]); i += m[1].length; }
      else if (/[a-zA-Z]/.test(c)) {
        const run = /^[a-zA-Z]+/.exec(s.slice(i))[0]; let j = 0;
        while (j < run.length) { const low = run.slice(j).toLowerCase(), n = NAMES.find(n => low.startsWith(n)); if (n) { out.push(n); j += n.length; } else { out.push(run[j]); j++; } }
        i += run.length;
      } else if ('+-*/^()='.includes(c)) { out.push(c); i++; }
      else throw new Error('Unexpected ' + c);
    }
    return out;
  }

  function compile(T) {
    let i = 0; const vars = new Set();
    const peek = () => T[i], next = () => T[i++];
    const starts = t => t !== undefined && (/^[\d.a-zA-Z]/.test(t) || t === '(');
    function expr() { let a = term(); while (peek() === '+' || peek() === '-') { const op = next(), b = term(), x = a; a = op === '+' ? e => x(e) + b(e) : e => x(e) - b(e); } return a; }
    function term() {
      let a = unary();
      for (;;) {
        const t = peek();
        if (t === '*' || t === '/') { next(); const b = unary(), x = a; a = t === '*' ? e => x(e) * b(e) : e => x(e) / b(e); }
        else if (starts(t)) { const b = power(), x = a; a = e => x(e) * b(e); }
        else break;
      }
      return a;
    }
    function unary() { if (peek() === '-') { next(); const a = unary(); return e => -a(e); } if (peek() === '+') { next(); return unary(); } return power(); }
    function power() { const a = atom(); if (peek() === '^') { next(); const b = unary(); return e => Math.pow(a(e), b(e)); } return a; }
    function atom() {
      const t = next(); if (t === undefined) throw new Error('Incomplete');
      if (/^[\d.]/.test(t)) { const v = parseFloat(t); return () => v; }
      if (t === '(') { const a = expr(); if (next() !== ')') throw new Error('Missing )'); return a; }
      if (FN[t]) { const f = FN[t]; let a; if (peek() === '(') { next(); a = expr(); if (next() !== ')') throw new Error('Missing )'); } else a = unary(); return e => f(a(e)); }
      if (t in CONST && t !== 'e') { const v = CONST[t]; return () => v; }
      if (/^[a-zA-Z]$/.test(t)) { vars.add(t); return e => e[t]; }
      throw new Error('Unexpected ' + t);
    }
    const f = expr(); if (i < T.length) throw new Error('Unexpected ' + T[i]);
    return { f, vars: [...vars] };
  }

  function fmt(v) {
    const n = +v.toPrecision(10); if (Object.is(n, -0)) return '0';
    if (Number.isInteger(n)) return String(n);
    for (let d = 2; d <= 360; d++) { const k = n * d; if (Math.abs(k - Math.round(k)) < 1e-9) return Math.round(k) + '/' + d + ' ≈ ' + (+n.toPrecision(6)); }
    return String(+n.toPrecision(8));
  }

  function findRoots(f) {
    const f0 = f(0), f1 = f(1), fm = f(-1), f2 = f(2), f3 = f(3);
    if ([f0, f1, fm, f2, f3].every(isFinite)) {
      const c = f0, a = (f1 + fm) / 2 - c, b = (f1 - fm) / 2, tol = 1e-7 * (1 + Math.abs(a) + Math.abs(b) + Math.abs(c));
      if (Math.abs(4 * a + 2 * b + c - f2) < tol && Math.abs(9 * a + 3 * b + c - f3) < tol * 3) {
        if (Math.abs(a) < 1e-12) return Math.abs(b) < 1e-12 ? [] : [-c / b];
        const D = b * b - 4 * a * c; if (D < -1e-12) return [];
        const q = Math.sqrt(Math.max(0, D)), r = [(-b - q) / (2 * a), (-b + q) / (2 * a)].sort((x, y) => x - y);
        return Math.abs(r[0] - r[1]) < 1e-10 ? [r[0]] : r;
      }
    }
    const roots = [], add = r => { if (isFinite(r) && Math.abs(f(r)) < 1e-6 && !roots.some(x => Math.abs(x - r) < 1e-6)) roots.push(+r.toPrecision(12)); };
    let px = -200, pf = f(px);
    for (let x = -200 + .05; x <= 200 && roots.length < 300; x += .05) {
      const fx = f(x);
      if (fx === 0) add(x);
      else if (isFinite(pf) && isFinite(fx) && pf * fx < 0) { let lo = px, hi = x, fl = pf; for (let k = 0; k < 70; k++) { const m = (lo + hi) / 2, v = f(m); if (fl * v <= 0) hi = m; else { lo = m; fl = v; } } add((lo + hi) / 2); }
      px = x; pf = fx;
    }
    return roots.sort((a, b) => Math.abs(a) - Math.abs(b)).slice(0, 4).sort((a, b) => a - b);
  }

  // Returns {type:'value'|'check'|'solve', text} or null when the text is not something it can work out.
  function solve(text) {
    try {
      const T = tokenize(text), eq = T.indexOf('=');
      if (!T.length) return null;
      if (eq < 0 || eq === T.length - 1) {
        const c = compile(eq < 0 ? T : T.slice(0, eq)); if (c.vars.length) return null;
        const v = c.f({}); return isFinite(v) ? { type: 'value', text: fmt(v) } : null;
      }
      if (T.indexOf('=', eq + 1) >= 0 || eq === 0) return null;
      const L = compile(T.slice(0, eq)), R = compile(T.slice(eq + 1)), vars = [...new Set(L.vars.concat(R.vars))];
      if (!vars.length) {
        const a = L.f({}), b = R.f({});
        return { type: 'check', text: Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)) ? 'True ✓' : 'False ✗  (left = ' + fmt(a) + ', right = ' + fmt(b) + ')' };
      }
      if (vars.length > 1 || T.length === 3) return null;
      const x = vars[0], roots = findRoots(v => L.f({ [x]: v }) - R.f({ [x]: v }));
      return { type: 'solve', text: roots.length ? roots.map(r => x + ' = ' + fmt(r)).join('   or   ') : 'no real solution' };
    } catch (e) { return null; }
  }

  // ---------- plain text -> LaTeX ----------
  const GREEK = 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi pi rho sigma tau phi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega'.split(' ');
  const WORD = { inf: '\\infty', infinity: '\\infty', sum: '\\sum', int: '\\int', prod: '\\prod', lim: '\\lim', sin: '\\sin', cos: '\\cos', tan: '\\tan', log: '\\log', ln: '\\ln', max: '\\max', min: '\\min', exp: '\\exp', times: '\\times', div: '\\div', partial: '\\partial', nabla: '\\nabla', forall: '\\forall', exists: '\\exists', approx: '\\approx', deg: '^{\\circ}', and: '\\land', or: '\\lor', not: '\\neg', in: '\\in', to: '\\to' };
  GREEK.forEach(g => WORD[g] = '\\' + g);
  const OPS = { '>=': '\\ge', '<=': '\\le', '!=': '\\ne', '->': '\\to', '=>': '\\Rightarrow', '<=>': '\\Leftrightarrow', '+-': '\\pm', '*': '\\cdot', '...': '\\dots', '~=': '\\approx', '%': '\\%', '#': '\\#', '&': '\\&' };

  function toTex(src) {
    if (/\\/.test(src)) return src;
    const T = [], re = /\s*(?:(\d+\.?\d*|\.\d+)|([A-Za-z]+)|"([^"]*)"|(<=>|>=|<=|!=|->|=>|\+-|\.\.\.|~=)|(\S))/y; let m, p = 0;
    while (p < src.length && (re.lastIndex = p, m = re.exec(src))) {
      p = re.lastIndex; const st = m.index + m[0].length - m[0].trimStart().length;
      if (m[1]) T.push({ k: 'n', t: m[1], i: st, e: p }); else if (m[2]) T.push({ k: 'w', t: m[2], i: st, e: p });
      else if (m[3] != null) T.push({ k: 's', t: m[3], i: st, e: p }); else T.push({ k: 'o', t: m[4] || m[5], i: st, e: p });
    }
    let i = 0;
    const closeOf = (o, c) => { let d = 0; for (let j = i; j < T.length; j++) { if (T[j].k === 'o' && T[j].t === o) d++; if (T[j].k === 'o' && T[j].t === c) { if (!d) return j; d--; } } return -1; };
    function seq(stop) {
      const items = [];
      while (i < T.length && !(stop && T[i].k === 'o' && T[i].t === stop)) {
        if (T[i].k === 'o' && T[i].t === '/' && items.length && i + 1 < T.length) { i++; const a = items.pop(), b = atom(); items.push({ tex: '\\frac{' + (a.inner != null ? a.inner : a.tex) + '}{' + (b.inner != null ? b.inner : b.tex) + '}' }); }
        else items.push(atom());
      }
      return items.map(x => x.tex).join(' ');
    }
    function group() { const inner = seq(')'); i++; return inner; }
    function atom(noSuffix) {
      const t = T[i++]; let r;
      if (t.k === 'n') r = { tex: t.t };
      else if (t.k === 's') r = { tex: '\\text{' + t.t + '}' };
      else if (t.k === 'w') {
        const open = T[i] && T[i].k === 'o' && T[i].t === '(';
        if (t.t === 'sqrt' && open) { i++; r = { tex: '\\sqrt{' + group() + '}' }; }
        else if (t.t === 'cbrt' && open) { i++; r = { tex: '\\sqrt[3]{' + group() + '}' }; }
        else if (t.t === 'abs' && open) { i++; r = { tex: '\\left|' + group() + '\\right|' }; }
        else if (t.t === 'vec' && open) { i++; r = { tex: '\\vec{' + group() + '}' }; }
        else if (t.t === 'bar' && open) { i++; r = { tex: '\\overline{' + group() + '}' }; }
        else if (open && /^(sin|cos|tan|log|ln|exp|max|min)$/.test(t.t)) { i++; r = { tex: WORD[t.t] + '\\left(' + group() + '\\right)' }; }
        else r = { tex: WORD[t.t] || t.t };
      } else if (t.t === '(') { const inner = group(); r = { tex: '\\left(' + inner + '\\right)', inner }; }
      else if (t.t === '[') {
        const j = closeOf('[', ']'), raw = j < 0 ? '' : src.slice(t.e, T[j].i);
        if (j >= 0 && /[;,]/.test(raw)) { i = j + 1; r = { tex: '\\begin{bmatrix}' + raw.split(';').map(row => row.split(',').map(toTex).join(' & ')).join(' \\\\ ') + '\\end{bmatrix}' }; }
        else { const inner = seq(']'); i++; r = { tex: '\\left[' + inner + '\\right]' }; }
      } else if (t.t === '{') r = { tex: '\\{' }; else if (t.t === '}') r = { tex: '\\}' };
      else r = { tex: OPS[t.t] || t.t };
      while (!noSuffix && T[i] && T[i].k === 'o' && (T[i].t === '^' || T[i].t === '_')) {
        const op = T[i++].t; let neg = '';
        if (T[i] && T[i].k === 'o' && (T[i].t === '-' || T[i].t === '+')) neg = T[i++].t;
        if (!T[i]) { r = { tex: r.tex + op + '{' + neg + '}' }; break; }
        const a = atom(true); r = { tex: r.tex + op + '{' + neg + (a.inner != null ? a.inner : a.tex) + '}' };
      }
      return r;
    }
    try { return seq(null); } catch (e) { return src; }
  }

  // ---------- handwriting reader ----------
  // Built-in letter shapes (10x10 box, y down). The reader also uses samples the user corrects.
  const BUILTIN = {
    '0': ['5,0 3,1.5 2,5 3,8.5 5,10 7,8.5 8,5 7,1.5 5,0'],
    '1': ['3,2.5 5.5,0 5.5,10', '5,0 5,10', '3,2.5 5.5,0 5.5,10|3,10 8,10'],
    '2': ['2,2.5 3,.8 5,0 7,.8 8,2.5 7,5 2,10 8,10'],
    '3': ['2,1.5 4,0 6.5,.3 7.5,2.5 6.5,4.5 4.5,5 6.5,5.5 8,7.5 6.5,9.7 4,10 2,8.5', '2,0 8,0 5,4 7.5,6 7.5,8.5 5,10 2,8.8'],
    '4': ['6,0 1.5,6.5 8.5,6.5|6.5,0 6.5,10', '2.5,0 2,5.5 8,5.5|7,0 7,10'],
    '5': ['7.5,0 3,0 2.5,4.5 5,3.8 7.5,5 8,7.5 6.5,9.6 4,10 2,8.8'],
    '6': ['7,.5 4.5,2 2.5,5 2,7.5 3.5,9.7 5.5,10 7.5,8.5 7.5,6.5 5.5,5.2 3.5,5.8 2.2,7'],
    '7': ['2,0 8,0 4.5,10', '2,0 8,0 4.5,10|3.5,5 7.5,5'],
    '8': ['7.5,1.8 5,0 2.8,1.5 3.2,3.5 5,5 7.2,6.8 7.5,8.5 5,10 2.5,8.5 2.8,6.8 5,5 6.8,3.5 7.5,1.8'],
    '9': ['7.5,3 6,.5 4,.2 2.5,2 3,4.2 5,5 7,4 7.5,2.5 7.5,6 6,9 3.5,10', '7.5,2 5,0 2.8,1.8 3.5,4.5 6,4.8 7.5,2 7.2,10'],
    '+': ['1,5 9,5|5,1 5,9'],
    'x': ['1.5,1.5 8.5,8.5|8.5,1.5 1.5,8.5', '2,1.5 4.5,2.5 5,5 4.5,7.5 2,8.5|8,1.5 5.5,2.5 5,5 5.5,7.5 8,8.5'],
    'y': ['2,0 5,5|8,0 5,5 3,10'],
    '(': ['6.5,0 4,2.5 3.2,5 4,7.5 6.5,10'], ')': ['3.5,0 6,2.5 6.8,5 6,7.5 3.5,10']
  };
  const N = 32, hyp = Math.hypot;
  function cloud(strokes) {
    let L = 0; for (const s of strokes) for (let i = 1; i < s.length; i++) L += hyp(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]);
    const I = L / (N - 1) || 1, out = []; let target = 0, acc = 0, last = strokes[0][0];
    for (const s of strokes) {
      if (s.length === 1 && out.length < N) out.push(s[0].slice());
      for (let i = 1; i < s.length; i++) {
        const d = hyp(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]);
        while (target <= acc + d + 1e-9 && out.length < N) { const t = d ? (target - acc) / d : 0; out.push([s[i - 1][0] + (s[i][0] - s[i - 1][0]) * t, s[i - 1][1] + (s[i][1] - s[i - 1][1]) * t]); target += I; }
        acc += d; last = s[i];
      }
    }
    while (out.length < N) out.push(last.slice());
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity, mx = 0, my = 0;
    for (const p of out) { a = Math.min(a, p[0]); c = Math.max(c, p[0]); b = Math.min(b, p[1]); d = Math.max(d, p[1]); }
    const sc = Math.max(c - a, d - b) || 1;
    for (const p of out) { p[0] = (p[0] - a) / sc; p[1] = (p[1] - b) / sc; mx += p[0]; my += p[1]; }
    for (const p of out) { p[0] = +(p[0] - mx / N).toFixed(3); p[1] = +(p[1] - my / N).toFixed(3); }
    return out;
  }
  function cdist(a, b, start) {
    const used = new Uint8Array(N); let sum = 0, i = start;
    do {
      let min = Infinity, idx = 0;
      for (let j = 0; j < N; j++) if (!used[j]) { const d = hyp(a[i][0] - b[j][0], a[i][1] - b[j][1]); if (d < min) { min = d; idx = j; } }
      used[idx] = 1; sum += (1 - ((i - start + N) % N) / N) * min; i = (i + 1) % N;
    } while (i !== start);
    return sum;
  }
  const match = (a, b) => { let m = Infinity; for (let i = 0; i < N; i += 5) m = Math.min(m, cdist(a, b, i), cdist(b, a, i)); return m; };
  const TPL = [];
  for (const ch in BUILTIN) for (const v of BUILTIN[ch]) TPL.push({ ch, pts: cloud(v.split('|').map(s => s.split(' ').map(p => p.split(',').map(Number)))) });

  function info(p) {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity, len = 0;
    p.forEach((q, i) => { a = Math.min(a, q[0]); c = Math.max(c, q[0]); b = Math.min(b, q[1]); d = Math.max(d, q[1]); if (i) len += hyp(q[0] - p[i - 1][0], q[1] - p[i - 1][1]); });
    const e = p[p.length - 1];
    return { p, x0: a, y0: b, x1: c, y1: d, w: c - a, h: d - b, cx: (a + c) / 2, cy: (b + d) / 2, len, straight: len ? hyp(e[0] - p[0][0], e[1] - p[0][1]) / len : 0, dx: e[0] - p[0][0], dy: e[1] - p[0][1] };
  }
  const box = ss => { const g = { strokes: ss, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; for (const s of ss) { g.x0 = Math.min(g.x0, s.x0); g.y0 = Math.min(g.y0, s.y0); g.x1 = Math.max(g.x1, s.x1); g.y1 = Math.max(g.y1, s.y1); } g.w = g.x1 - g.x0; g.h = g.y1 - g.y0; g.cx = (g.x0 + g.x1) / 2; g.cy = (g.y0 + g.y1) / 2; return g; };

  // strokes: array of point lists [[x,y],...]. user: saved samples [{ch, pts}]. Returns {text, syms}.
  function read(raw, user) {
    const S = raw.filter(p => p.length).map(info); if (!S.length) return { text: '', syms: [] };
    const tall = S.map(s => Math.max(s.h, s.w * .5)).sort((a, b) => a - b), H = tall[Math.floor(tall.length * .7)] || 1;
    const isDot = s => Math.max(s.w, s.h) < .22 * H;
    const isFlat = s => !isDot(s) && s.h < .33 * s.w && s.straight > .88;
    const syms = [];
    function line(ss) {
      // fractions: a long flat bar with real symbols above and below it
      const items = []; let rest = ss.slice();
      for (const F of rest.filter(isFlat).sort((a, b) => b.w - a.w)) {
        if (!rest.includes(F)) continue;
        const inX = s => s !== F && s.cx > F.x0 - .1 * H && s.cx < F.x1 + .1 * H;
        const up = rest.filter(s => inX(s) && s.y1 < F.cy + .1 * H), dn = rest.filter(s => inX(s) && s.y0 > F.cy - .1 * H);
        const real = l => l.some(s => !isFlat(s) && !isDot(s));
        if (real(up) && real(dn)) { rest = rest.filter(s => s !== F && !up.includes(s) && !dn.includes(s)); const g = box([F, ...up, ...dn]); g.text = '((' + line(up) + ')/(' + line(dn) + '))'; g.frac = true; items.push(g); }
      }
      // remaining strokes: ones that overlap sideways belong to the same symbol
      rest.sort((a, b) => a.x0 - b.x0); const groups = [];
      for (const s of rest) {
        const g = groups[groups.length - 1];
        if (g) {
          const ov = Math.min(g.x1, s.x1) - Math.max(g.x0, s.x0), mw = Math.max(Math.min(g.x1 - g.x0, s.w), .06 * H);
          const gap = Math.max(s.y0 - g.y1, g.y0 - s.y1), loose = isFlat(s) || isDot(s) || g.list.every(q => isFlat(q) || isDot(q));
          const inside = s.cx > g.x0 + .08 * (g.x1 - g.x0) && s.cx < g.x1 - .08 * (g.x1 - g.x0);
          if ((ov > .35 * mw || inside) && (gap < .35 * H || loose)) { g.list.push(s); g.x1 = Math.max(g.x1, s.x1); g.x0 = Math.min(g.x0, s.x0); g.y0 = Math.min(g.y0, s.y0); g.y1 = Math.max(g.y1, s.y1); continue; }
        }
        groups.push({ list: [s], x0: s.x0, x1: s.x1, y0: s.y0, y1: s.y1 });
      }
      for (const gr of groups) { const g = box(gr.list); g.text = classify(g); syms.push(g); items.push(g); }
      items.sort((a, b) => a.x0 - b.x0);
      const mid = (Math.min(...items.map(g => g.y0)) + Math.max(...items.map(g => g.y1))) / 2;
      let out = '', base = null, sup = false;
      items.forEach((g, n) => {
        let t = g.text;
        if (t === 'dot') t = g.text = g.cy > mid ? '.' : '*';
        if (t === 'cross') { const pv = items[n - 1], nx = items[n + 1]; t = g.text = (g.h < .62 * H && pv && nx && /[\d)]$/.test(pv.text) && /^[\d(]/.test(nx.text)) ? '*' : 'x'; }
        const op = !g.frac && '+-=*/.'.includes(t);
        const up = base && !op && g.y1 < base.y0 + base.h * .62 && g.cy < base.y0 + base.h * .28 && g.h < base.h * .9;
        if (up && !sup) { out += '^('; sup = true; } else if (!up && sup) { out += ')'; sup = false; }
        out += t; if (!up && !op) base = g;
      });
      return out + (sup ? ')' : '');
    }
    function classify(g) {
      const ss = g.strokes, n = ss.length, flats = ss.filter(isFlat).length, dots = ss.filter(isDot).length;
      if (n === 1 && dots) return 'dot';
      if (n === 2 && flats === 2) return '=';
      if (n === 3 && flats === 1 && dots === 2) return '/';
      if (n === 2 && dots === 2) return '/';
      const c = cloud(ss.map(s => s.p)); g.cloud = c;
      let ub = Infinity, uch = null;
      for (const t of user || []) { const d = match(c, t.pts); if (d < ub) { ub = d; uch = t.ch; } }
      if (uch && ub < .9) return uch;
      if (n === 1 && flats) return '-';
      if (n === 1) {
        const s = ss[0];
        if (s.straight > .95) return Math.abs(s.dx) < .38 * Math.abs(s.dy) ? '1' : '/';
        if (s.h > 2.1 * s.w && s.straight > .7) {
          const mx = s.p.reduce((a, q) => a + q[0], 0) / s.p.length, chord = (s.p[0][0] + s.p[s.p.length - 1][0]) / 2;
          if (Math.abs(mx - chord) > .07 * s.h) return mx < chord ? '(' : ')';
        }
      }
      if (n === 2 && ss.every(s => s.straight > .9)) {
        const hz = s => Math.abs(s.dy) < .5 * Math.abs(s.dx), vt = s => Math.abs(s.dx) < .5 * Math.abs(s.dy);
        if ((hz(ss[0]) && vt(ss[1])) || (vt(ss[0]) && hz(ss[1]))) return '+';
        if (!hz(ss[0]) && !vt(ss[0]) && !hz(ss[1]) && !vt(ss[1]) && ss[0].dx * ss[0].dy * ss[1].dx * ss[1].dy < 0) return 'cross';
      }
      let best = Infinity, ch = '?';
      for (const t of TPL) { const d = match(c, t.pts); if (d < best) { best = d; ch = t.ch; } }
      if (uch && ub < best) ch = uch;
      return ch === 'x' ? 'cross' : ch;
    }
    const text = line(S);
    return { text, syms: syms.sort((a, b) => a.x0 - b.x0) };
  }

  return { solve, toTex, read, cloud, fmt };
})();
