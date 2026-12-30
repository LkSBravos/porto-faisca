// Porto Faísca — gerador do mapa. Unidades em metros, x = leste, y = sul.
// O mesmo arquivo serve ao mapa 2D e, depois, à cidade 3D.
(function (root) {
  const W = 8950, H = 5400;
  let seed = 20261227;
  const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const len = p => { let s = 0; for (let i = 1; i < p.length; i++) s += dist(p[i - 1], p[i]); return s; };

  // ---------- curvas ----------
  function cr(p0, p1, p2, p3, t) {
    const f = k => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t);
    return [f(0), f(1)];
  }
  function spline(pts, closed, step = 14) {
    const n = pts.length, out = [], g = i => closed ? pts[(i + n) % n] : (i < 0 ? [2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1]] : i >= n ? [2 * pts[n - 1][0] - pts[n - 2][0], 2 * pts[n - 1][1] - pts[n - 2][1]] : pts[i]);
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const k = Math.max(4, Math.ceil(dist(g(i), g(i + 1)) / step));
      for (let j = 0; j < k; j++) out.push(cr(g(i - 1), g(i), g(i + 1), g(i + 2), j / k));
    }
    out.push(closed ? out[0].slice() : pts[n - 1].slice());
    return out;
  }
  function segX(a, b, c, d) {
    const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], q = r[0] * s[1] - r[1] * s[0];
    if (Math.abs(q) < 1e-9) return null;
    const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / q, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / q;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { t, u, p: [a[0] + r[0] * t, a[1] + r[1] * t] } : null;
  }
  function bbox(p) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const q of p) { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); } return [a, b, c, d]; }
  function crossings(p, q) {
    const A = bbox(p), B = bbox(q), out = [];
    if (A[0] > B[2] || B[0] > A[2] || A[1] > B[3] || B[1] > A[3]) return out;
    for (let i = 1; i < p.length; i++) for (let j = 1; j < q.length; j++) { const x = segX(p[i - 1], p[i], q[j - 1], q[j]); if (x) out.push({ p: x.p, i: i - 1 + x.t, j: j - 1 + x.u }); }
    return out;
  }
  function dPoly(pt, poly) {
    const x = pt[0], y = pt[1]; let m = Infinity, a = poly[0];
    for (let i = 1; i < poly.length; i++) {
      const b = poly[i], dx = b[0] - a[0], dy = b[1] - a[1]; let t = ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1); t = t < 0 ? 0 : t > 1 ? 1 : t;
      const u = a[0] + dx * t - x, v = a[1] + dy * t - y, d = u * u + v * v; if (d < m) m = d; a = b;
    }
    return m === Infinity ? 1e9 : Math.sqrt(m);
  }
  const inPoly = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if (a[1] > p[1] !== b[1] > p[1] && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

  // ---------- esqueleto das avenidas ----------
  const N = [
    [[520, 1500], [1230, 1330], [2000, 1250], [2760, 1360], [3130, 1400], [3900, 1240], [4700, 1180], [5520, 1300], [6350, 1560]],
    [[430, 2120], [1180, 2040], [1980, 1960], [2800, 2010], [3160, 2030], [3960, 1930], [4790, 1900], [5620, 2010], [6520, 2200]],
    [[480, 2800], [1200, 2740], [1960, 2690], [2720, 2700], [3090, 2690], [3920, 2640], [4800, 2640], [5680, 2740], [6600, 2860]],
    [[640, 3480], [1300, 3440], [2010, 3420], [2700, 3390], [3060, 3380], [3880, 3350], [4760, 3370], [5640, 3480], [6560, 3560]],
    [[900, 4080], [1480, 4110], [2120, 4130], [2740, 4060], [3100, 4040], [3860, 4060], [4700, 4130], [5560, 4200], [6440, 4230]],
  ];
  const R = 5, C = 9;
  const rowName = ['Av. do Sopé', 'Av. das Oficinas', 'Av. Central', 'Av. dos Trilhos', 'Av. Beira-Mar'];
  const colName = ['Av. Poente', 'Av. do Mirante', 'Av. Universitária', 'Marginal Oeste', 'Marginal Leste', 'Av. das Torres', 'Av. do Comércio', 'Av. da Fundição', 'Av. Nascente'];
  const ext = (a, b) => [2 * a[0] - b[0], 2 * a[1] - b[1]];
  const hP = (r, c, t) => cr(c > 0 ? N[r][c - 1] : ext(N[r][0], N[r][1]), N[r][c], N[r][c + 1], c < C - 2 ? N[r][c + 2] : ext(N[r][C - 1], N[r][C - 2]), t);
  const vP = (r, c, t) => cr(r > 0 ? N[r - 1][c] : ext(N[0][c], N[1][c]), N[r][c], N[r + 1][c], r < R - 2 ? N[r + 2][c] : ext(N[R - 1][c], N[R - 2][c]), t);
  function patch(r, c, u, v) {
    const q = base(r, c, u, v), w = layout[r][c] && D[layout[r][c]].warp; if (!w) return q;
    const e = Math.sin(Math.PI * u) * Math.sin(Math.PI * v), z = c * 1.7 + r * 2.3; // some na borda: as avenidas não mudam
    return [q[0] + w * e * Math.sin(v * 5.2 + z), q[1] + w * .8 * e * Math.sin(u * 5.6 + z * 1.3)];
  }
  function base(r, c, u, v) {
    const T = hP(r, c, u), B = hP(r + 1, c, u), L = vP(r, c, v), Q = vP(r, c + 1, v), a = N[r][c], b = N[r][c + 1], d = N[r + 1][c], e = N[r + 1][c + 1];
    return [0, 1].map(k => (1 - v) * T[k] + v * B[k] + (1 - u) * L[k] + u * Q[k] - ((1 - u) * (1 - v) * a[k] + u * (1 - v) * b[k] + (1 - u) * v * d[k] + u * v * e[k]));
  }

  // ---------- bairros ----------
  // nu/nv = quantas quadras por setor; drop = chance de juntar quadras; h = altura dos prédios
  const D = {
    mirante: { name: 'Alto do Mirante', warp: 100, nu: 4, nv: 3, drop: .42, h: [6, 12], lots: [3, 3], fill: .5, txt: 'Mansões na encosta, ruas largas e a subida da serra na porta de casa.' },
    vila: { name: 'Vila Tijolo', warp: 60, nu: 8, nv: 3, drop: .16, h: [6, 13], lots: [2, 8], fill: .95, txt: 'Casas coladas e ruas curtas. Bom para despistar quem vem atrás.' },
    campus: { name: 'Campus', warp: 95, nu: 4, nv: 3, drop: .3, h: [12, 32], lots: [3, 3], fill: .7, txt: 'Prédios baixos, estacionamentos grandes e muito verde.' },
    kaminari: { name: 'Kaminari', nu: 8, nv: 6, drop: .1, h: [26, 120], lots: [2, 2], fill: 1, txt: 'O pedaço de Tóquio da cidade: prédios colados, letreiros acesos até o topo e a rodovia passando no meio de tudo.' },
    artes: { name: 'Vila das Artes', warp: 95, nu: 4, nv: 3, drop: .25, h: [9, 28], lots: [3, 3], fill: .85, txt: 'Ateliês, muros pintados e esculturas gigantes numa colina. A avenida passa por dentro de uma obra de arte.' },
    orla: { name: 'Orla do Sol', warp: 80, nu: 4, nv: 3, drop: .15, h: [18, 70], lots: [3, 3], fill: .85, txt: 'Hotéis de frente para o mar e a Av. Beira-Mar, uma reta longa de praia.' },
    norte: { name: 'Parque Norte', warp: 95, nu: 4, nv: 3, drop: .22, h: [10, 40], lots: [3, 3], fill: .8, txt: 'O estádio, o parque e prédios residenciais.' },
    centro: { name: 'Centro', nu: 4, nv: 6, drop: .08, h: [45, 210], lots: [3, 2], fill: 1, txt: 'Arranha-céus e avenidas largas com o viaduto da expressa por perto.' },
    cais: { name: 'Cais Velho', warp: 45, nu: 4, nv: 3, drop: .3, h: [10, 24], lots: [2, 2], fill: .95, txt: 'Galpões, contêineres e píeres. Asfalto largo, ótimo para drift.' },
    ferraria: { name: 'Ferraria', warp: 70, nu: 2, nv: 3, drop: .15, h: [10, 28], lots: [3, 2], fill: .95, txt: 'Fábricas, chaminés e quadras enormes. Pouca curva, muita velocidade.' },
    aero: { name: 'Aeródromo', nu: 0, nv: 0, drop: 0, h: [8, 16], lots: [0, 0], fill: 0, txt: 'Aeroporto desativado. A pista virou a reta de arrancada da cidade.' },
  };
  const layout = [
    ['mirante', 'mirante', 'campus', null, 'norte', 'norte', 'ferraria', 'ferraria'],
    ['vila', 'vila', 'artes', null, 'centro', 'centro', 'ferraria', 'ferraria'],
    ['vila', 'vila', 'kaminari', null, 'centro', 'centro', 'ferraria', 'ferraria'],
    ['orla', 'orla', 'orla', null, 'cais', 'cais', 'aero', 'aero'],
  ];
  // setores com quadras especiais: [linha, coluna, u0, v0, u1, v1]
  const specials = [
    { r: 0, c: 0, u: [3, 4], v: [1, 2], kind: 'parque', id: 'observatorio' },
    { r: 0, c: 4, u: [1, 3], v: [0, 1], kind: 'patio2', id: 'shopping' },
    { r: 0, c: 5, u: [1, 4], v: [0, 2], kind: 'parque', id: 'parque' },
    { r: 1, c: 2, u: [1, 3], v: [1, 3], kind: 'parque', id: 'esculturas' },
    { r: 1, c: 4, u: [0, 2], v: [0, 2], kind: 'patio2', id: 'estadio' },
    { r: 1, c: 5, u: [1, 2], v: [1, 3], kind: 'obra', id: 'obra' },
    { r: 2, c: 5, u: [1, 2], v: [3, 5], kind: 'parque', id: 'matriz' },
    { r: 2, c: 7, u: [1, 2], v: [1, 3], kind: 'patio2', id: 'usina' },
    { r: 3, c: 1, u: [2, 4], v: [0, 1], kind: 'patio', id: 'patio' },
  ];

  // ---------- terreno (altura do chão em metros; o mar fica em 0) ----------
  const g = (x, y, a, b, sx, sy) => Math.exp(-((x - a) ** 2) / (2 * sx * sx) - ((y - b) ** 2) / (2 * sy * sy));
  const ss = t => (t = Math.max(0, Math.min(1, t)), t * t * (3 - 2 * t));
  const riverC = spline([[2960, 760], [2900, 960], [2900, 1160], [2945, 1380], [2980, 2020], [2905, 2695], [2880, 3385], [2920, 4050], [2920, 4320]], false, 25);
  const lake = spline([[2700, 640], [2860, 560], [3080, 580], [3200, 690], [3090, 810], [2880, 830], [2720, 760]], true, 20);
  const LAKE = 46, riverX = y => { let i = 1; while (i < riverC.length - 1 && riverC[i][1] < y) i++; const a = riverC[i - 1], b = riverC[i]; return lerp(a[0], b[0], Math.max(0, Math.min(1, (y - a[1]) / (b[1] - a[1] || 1)))); };
  const HILL = [1150, 1650, 40, 265]; // morro que o Anel atravessa por túnel
  const MORROS = [[7760, 2700, 120, 95, 13], [8060, 2990, 105, 120, 17], [8240, 2600, 100, 90, 11], [7480, 3120, 130, 120, 12], [7560, 2470, 90, 80, 8], [7930, 3230, 90, 80, 9], [8420, 2880, 90, 110, 9]];
  function plain(x, y) { // cidade sem o morro do túnel
    let h = 13 - 10 * ss((y - 3950) / 420);
    h += 28 * g(x, y, 2230, 2330, 290, 260) + 34 * g(x, y, 4380, 2230, 430, 380) + 20 * g(x, y, 5950, 2450, 480, 520) + 16 * g(x, y, 900, 3150, 330, 300) + 18 * g(x, y, 4200, 1330, 420, 260) + 16 * g(x, y, 2780, 4920, 200, 80);
    if (x > 6900) h += ss((x - 6900) / 250) * MORROS.reduce((s, m) => s + m[4] * g(x, y, m[0], m[1], m[2], m[3]), 0); // morrinhos da estrada de terra
    if (y > 850) h -= 9 * Math.exp(-((x - riverX(y)) ** 2) / (2 * 125 * 125));
    return h;
  }
  function ground(x, y) {
    const m = ss((1330 - y) / 1000), ridge = .74 + .12 * Math.sin(x / 390 + 1.6 * Math.sin(y / 420)) + .08 * Math.sin(x / 170 - y / 260 + Math.sin(x / 300)) + .06 * Math.sin(y / 140 + 1.3 * Math.sin(x / 210));
    let h = plain(x, y) + HILL[2] * g(x, y, HILL[0], HILL[1], HILL[3], HILL[3]);
    h += m * 205 * ridge + ss((250 - y) / 1400) * 330 * ridge;
    const k = g(x, y, 2950, 690, 330, 170); return lerp(h, LAKE + 4, Math.min(1, k * 1.15));
  }
  const G = p => ground(p[0], p[1]);

  // ---------- grafo ----------
  const nodes = [], edges = [], key = new Map();
  function node(p) {
    const gx = Math.round(p[0]), gy = Math.round(p[1]);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = key.get((gx + a) + ',' + (gy + b)); if (k !== undefined) return k; }
    nodes.push({ p, e: new Set() }); key.set(gx + ',' + gy, nodes.length - 1); return nodes.length - 1;
  }
  function edge(pts, cls, o = {}) {
    const a = node(pts[0]), b = node(pts[pts.length - 1]); if (a === b) return null;
    const e = Object.assign({ id: edges.length, a, b, pts, cls, len: len(pts), on: true }, o);
    edges.push(e); nodes[a].e.add(e.id); nodes[b].e.add(e.id); return e;
  }
  function kill(e) { if (!e || !e.on) return; e.on = false; nodes[e.a].e.delete(e.id); nodes[e.b].e.delete(e.id); }
  function split(e, idx) { // divide a aresta num índice fracionário e devolve o nó
    const i = Math.floor(idx), f = idx - i, p = [lerp(e.pts[i][0], e.pts[i + 1][0], f), lerp(e.pts[i][1], e.pts[i + 1][1], f)];
    const { cls, name, bridge, d } = e; kill(e);
    edge([...e.pts.slice(0, i + 1), p], cls, { name, bridge, d }); edge([p, ...e.pts.slice(i + 1)], cls, { name, bridge, d });
    return node(p);
  }
  const sample = (f, a, b, n) => Array.from({ length: n + 1 }, (_, i) => f(lerp(a, b, i / n)));

  const cuts = n => Array.from({ length: n + 1 }, (_, i) => +(i / n).toFixed(5));
  const dOf = (r, c) => r < 0 || c < 0 || r >= R - 1 || c >= C - 1 || !layout[r][c] ? null : D[layout[r][c]];
  const merge = (...l) => [...new Set(l.flat())].sort((a, b) => a - b);
  // avenidas (já cortadas em todo ponto onde chega uma rua)
  for (let r = 0; r < R; r++) for (let c = 0; c < C - 1; c++) {
    const ts = merge([0, 1], ...[dOf(r - 1, c), dOf(r, c)].filter(d => d && d.nu).map(d => cuts(d.nu)));
    for (let i = 1; i < ts.length; i++) edge(sample(t => hP(r, c, t), ts[i - 1], ts[i], 8), 'avenida', { name: rowName[r], bridge: c === 3 });
  }
  for (let c = 0; c < C; c++) for (let r = 0; r < R - 1; r++) {
    if (r === 3 && c === 7) continue; // aeródromo ocupa os dois setores
    const ts = merge([0, 1], ...[dOf(r, c - 1), dOf(r, c)].filter(d => d && d.nv).map(d => cuts(d.nv)));
    if (r === 3 && (c === 6 || c === 8)) ts.push(.5), ts.sort((a, b) => a - b);
    for (let i = 1; i < ts.length; i++) edge(sample(t => vP(r, c, t), ts[i - 1], ts[i], 8), 'avenida', { name: colName[c] });
  }
  // ruas dos bairros
  const cells = [], segs = new Map(); // segs: chave do trecho -> aresta
  const spOf = (r, c, i, j) => specials.find(s => s.r === r && s.c === c && i >= s.u[0] && i < s.u[1] && j >= s.v[0] && j < s.v[1]);
  for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) {
    const id = layout[r][c], d = id && D[id]; if (!d || !d.nu) continue;
    for (let i = 1; i < d.nu; i++) for (let j = 0; j < d.nv; j++) {
      const s = spOf(r, c, i, j); if (s && s === spOf(r, c, i - 1, j)) continue;
      segs.set(`v${r},${c},${i},${j}`, edge(sample(t => patch(r, c, i / d.nu, t), j / d.nv, (j + 1) / d.nv, 6), 'rua', { d: id }));
    }
    for (let j = 1; j < d.nv; j++) for (let i = 0; i < d.nu; i++) {
      const s = spOf(r, c, i, j); if (s && s === spOf(r, c, i, j - 1)) continue;
      segs.set(`h${r},${c},${i},${j}`, edge(sample(t => patch(r, c, t, j / d.nv), i / d.nu, (i + 1) / d.nu, 6), 'rua', { d: id }));
    }
    for (let i = 0; i < d.nu; i++) for (let j = 0; j < d.nv; j++) cells.push({ r, c, i, j, d: id, sp: spOf(r, c, i, j) });
  }

  // serra, ponte do farol e pista
  const serraW = spline([N[0][1], [1190, 1130], [1430, 1010], [1170, 890], [1450, 760], [1200, 620], [1480, 470], [1900, 400], [2300, 520], [2700, 380], [3150, 300], [3560, 420]], false);
  const serraE = spline([[3560, 420], [3960, 560], [4270, 520], [4200, 340], [4520, 240], [4860, 400], [4730, 610], [5050, 720], [5360, 560], [5590, 760], [5340, 930], [5640, 1070], N[0][7]], false);
  const serraM = spline([[3560, 420], [3480, 600], [3740, 720], [3500, 860], [3860, 960], [3720, 1100], N[0][5]], false);
  // rampa máxima da serra: suaviza a altura do chão e limita a inclinação
  function profile(p, z0, z1, max) {
    let z = p.map(G); const n = p.length, d = p.map((q, i) => i ? dist(p[i - 1], q) : 0); z[0] = z0; z[n - 1] = z1;
    for (let k = 0; k < 60; k++) z = z.map((v, i) => i && i < n - 1 ? (z[i - 1] + v + z[i + 1]) / 3 : v);
    for (let k = 0; k < 40; k++) { for (let i = 1; i < n - 1; i++) z[i] = Math.max(z[i - 1] - max * d[i], Math.min(z[i - 1] + max * d[i], z[i])); for (let i = n - 2; i > 0; i--) z[i] = Math.max(z[i + 1] - max * d[i + 1], Math.min(z[i + 1] + max * d[i + 1], z[i])); }
    return p.map((q, i) => [q[0], q[1], z[i]]);
  }
  const TOP = 138, sW = profile(serraW, G(serraW[0]), TOP, .1), sE = profile(serraE, TOP, G(N[0][7]), .1), sM = profile(serraM, TOP, G(N[0][5]), .115);
  edge(sW, 'serra', { name: 'Estrada do Corvo' }); edge(sE, 'serra', { name: 'Estrada do Corvo' }); edge(sM, 'serra', { name: 'Descida do Gavião' });
  const farol = spline([N[4][2], [2090, 4400], [2230, 4700], [2700, 4890], [3260, 4870], [3700, 4650], [3890, 4370], N[4][5]], false);
  { const L = len(farol), a = G(farol[0]), b = G(farol[farol.length - 1]); let q = 0; farol.forEach((p, i) => { if (i) q += dist(farol[i - 1], p); const t = q / L; p[2] = Math.max(lerp(a, b, t) + 19 * Math.sin(2 * Math.PI * t) ** 2, t > .3 && t < .7 ? G(p) : -9); }); for (let k = 0; k < 12; k++) for (let i = 1; i < farol.length - 1; i++) farol[i][2] = (farol[i - 1][2] + farol[i][2] + farol[i + 1][2]) / 3; }
  edge(farol, 'avenida', { name: 'Ponte do Farol', bridge: true });
  const pista = [vP(3, 6, .5), vP(3, 8, .5)];
  const pAt = (t, o) => { const l = dist(...pista), a = pista[0], b = pista[1]; return [lerp(a[0], b[0], t) - (b[1] - a[1]) / l * o, lerp(a[1], b[1], t) + (b[0] - a[0]) / l * o]; };
  for (const [a, b] of [[0, .16], [.16, .5], [.5, .84], [.84, 1]]) edge(sample(t => pAt(t, 0), a, b, 10), 'pista', { name: 'Pista de arrancada' });
  const T1 = spline([pAt(.16, 0), pAt(.19, 90), pAt(.26, 130), pAt(.5, 130)]), T2 = spline([pAt(.5, 130), pAt(.74, 130), pAt(.81, 90), pAt(.84, 0)]);
  edge(T1, 'taxi', { name: 'Taxiway' }); edge(T2, 'taxi', { name: 'Taxiway' }); edge([pAt(.5, 0), pAt(.5, 65), pAt(.5, 130)], 'taxi', { name: 'Taxiway' });

  // ---------- rodovias ----------
  function way(pts, closed, target) {
    const cum = [0], n = pts.length; for (let i = 1; i < n; i++) cum.push(cum[i - 1] + dist(pts[i - 1], pts[i]));
    let z = pts.map(target); const at_ = i => closed ? (i + n - 1) % (n - 1) : Math.max(0, Math.min(n - 1, i));
    for (let k = 0; k < 260; k++) z = z.map((v, i) => (z[at_(i - 1)] + 2 * v + z[at_(i + 1)]) / 4);
    if (closed) z[n - 1] = z[0];
    const L = cum[n - 1];
    const at = s => { s = closed ? (s % L + L) % L : Math.max(0, Math.min(L, s)); let i = 1; while (i < n - 1 && cum[i] < s) i++; const f = (s - cum[i - 1]) / (cum[i] - cum[i - 1]), a = pts[i - 1], b = pts[i], l = dist(a, b); return { p: [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(z[i - 1], z[i], f)], n: [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], t: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }; };
    return { pts: pts.map((p, i) => [p[0], p[1], z[i]]), cum, L, at, closed, marks: [] };
  }
  const X = spline([[860, 2450], [880, 1900], [1500, 1650], [2380, 1640], [3300, 1700], [4300, 1580], [5200, 1600], [5960, 1840], [6100, 2450], [5980, 3000], [5250, 3160], [4720, 3620], [4000, 3720], [3000, 3730], [1900, 3790], [1180, 3660], [900, 3100]], true, 12);
  const Y = spline([[1470, 3330], [1900, 3130], [2600, 3060], [3400, 2990], [3900, 2850], [4350, 2540], [4900, 2300], [5400, 2210], [5780, 2215]], false, 12);
  const anel = way(X, true, p => Math.max(plain(p[0], p[1]) + 11, Math.min(G(p) + 11, plain(p[0], p[1]) + 20)) + (p[1] > 1500 && Math.abs(p[0] - 2950) < 260 ? 5 : 0));
  const diag = way(Y, false, p => plain(p[0], p[1]) + 16 + 2.5 * Math.sin(p[0] / 260));
  const cross = H => { // onde a rodovia passa por cima (ou por baixo) de uma avenida
    const out = [];
    for (const e of edges) if (e.on && e.cls === 'avenida' && !e.bridge) for (const k of crossings(H.pts, e.pts)) { const i = Math.floor(k.i), s = H.cum[i] + (k.i - i) * dist(H.pts[i], H.pts[i + 1]); out.push({ s, p: k.p, e }); }
    return out.sort((a, b) => a.s - b.s).filter(k => { const q = k.e.pts, d = [q[q.length - 1][0] - q[0][0], q[q.length - 1][1] - q[0][1]], x = H.at(k.s); return Math.abs(d[0] * x.n[0] + d[1] * x.n[1]) / Math.hypot(...d) > .78 && x.p[2] > G(k.p); });
  };
  const ramps = [], junctions = [], spirals = [];
  function terminal(H, k, side) { // ponto da avenida onde a alça chega; aproveita cruzamento que já existe
    const x = H.at(k.s), name = k.e.name; let best = -1, bd = 1e9;
    nodes.forEach((n, i) => { const dx = n.p[0] - k.p[0], dy = n.p[1] - k.p[1], o = (dx * x.n[0] + dy * x.n[1]) * side, al = Math.abs(dx * x.t[0] + dy * x.t[1]); if (o > 38 && o < 150 && al < 60 && o < bd && [...n.e].some(e => edges[e].name === name)) { best = i; bd = o; } });
    if (best >= 0) return best;
    let hit = null;
    for (const e of edges) if (e.on && e.name === name && e.cls === 'avenida') for (let i = 0; i < e.pts.length - 1; i++) for (let f = 0; f < 1; f += .1) {
      const p = [lerp(e.pts[i][0], e.pts[i + 1][0], f), lerp(e.pts[i][1], e.pts[i + 1][1], f)], o = ((p[0] - k.p[0]) * x.n[0] + (p[1] - k.p[1]) * x.n[1]) * side;
      if (dist(p, k.p) < 120 && Math.abs(o - 62) < 8 && (!hit || Math.abs(o - 62) < hit.q)) hit = { e, i: i + f, q: Math.abs(o - 62) };
    }
    return hit ? split(hit.e, hit.i) : -1;
  }
  const withZ = (pts, zf) => { const L = len(pts); let q = 0; return pts.map((p, i) => { if (i) q += dist(pts[i - 1], p); return [p[0], p[1], zf(q / L, q)]; }); };
  function slip(H, k, side, dir, T, spiral) {
    const drop = H.at(k.s + dir * 330).p[2] - G(T); if (drop < 9) spiral = false;
    const RL = spiral ? 330 : Math.max(250, drop * 19), s0 = k.s + dir * RL, w = (a, off) => { const q = H.at(k.s + dir * a); return [q.p[0] + q.n[0] * off * side, q.p[1] + q.n[1] * off * side]; };
    const z0 = H.at(s0).p[2], zT = G(T), end = [T[0], T[1]];
    if (!spiral) { const p = spline([w(RL, 0), w(RL * .82, 15), w(RL * .6, 30), w(RL * .32, 40), end], false, 10); p[0] = w(RL, 0); return { pts: withZ(p, t => lerp(z0, zT, ss(t))), s0, cls: 'rampa' }; }
    // espiral: sai da rodovia, dá uma volta e pouco descendo e escapa pela tangente até a avenida
    const R = 43, ac = 135, q = H.at(k.s + dir * ac), u = [-q.t[0] * dir, -q.t[1] * dir], o = [q.n[0] * side, q.n[1] * side], c = [q.p[0] + o[0] * (26 + R), q.p[1] + o[1] * (26 + R)];
    const on = f => [c[0] - o[0] * R * Math.cos(f) + u[0] * R * Math.sin(f), c[1] - o[1] * R * Math.cos(f) + u[1] * R * Math.sin(f)], d = f => [o[0] * Math.sin(f) + u[0] * Math.cos(f), o[1] * Math.sin(f) + u[1] * Math.cos(f)];
    let fe = 0, bq = 1e9; for (let f = Math.PI * 1.6; f < Math.PI * 3.6; f += .02) { const p = on(f), v = [T[0] - p[0], T[1] - p[1]], l = Math.hypot(...v), e = d(f), a = 1 - (v[0] * e[0] + v[1] * e[1]) / l; if (a < bq - 1e-4) { bq = a; fe = f; } }
    const lead = spline([w(RL, 0), w(RL * .85, 9), w(RL * .65, 22), on(0)], false, 10), arc = sample(on, 0, fe, Math.ceil(fe * R / 8)), pe = on(fe), tail = sample(t => [lerp(pe[0], end[0], t), lerp(pe[1], end[1], t)], 0, 1, 5);
    lead[0] = w(RL, 0); const p = [...lead, ...arc.slice(1), ...tail.slice(1)], L = len(p), a = len(lead) * .75 / L;
    return { pts: withZ(p, t => lerp(z0, zT, t < a ? 0 : (t - a) / (1 - a))), s0, cls: 'espiral', c };
  }
  function access(H, k, spin) { // spin: quais das 4 alças são espirais
    const term = { 1: terminal(H, k, 1), '-1': terminal(H, k, -1) }; if (term[1] < 0 || term[-1] < 0) return;
    junctions.push({ p: k.p, name: k.e.name });
    for (const side of [1, -1]) for (const dir of [1, -1]) {
      const r = slip(H, k, side, dir, nodes[term[side]].p, spin.includes(side + ',' + dir)); r.name = 'Acesso ' + k.e.name; ramps.push(r); H.marks.push(r.s0);
      if (r.c) spirals.push({ p: r.c, name: k.e.name });
    }
  }
  let last = -1e9, first = null, turn = 0;
  for (const k of cross(anel)) { if (k.s - last < 1050 || (first !== null && anel.L - k.s + first < 1050) || dist(k.p, [1260, 3600]) < 420 || dist(k.p, [6090, 2250]) < 640) continue; first ??= k.s; last = k.s; access(anel, k, turn++ % 2 ? ['1,1'] : []); }
  for (const k of cross(diag)) if (['Av. Universitária', 'Av. das Torres', 'Av. do Comércio'].includes(k.e.name)) access(diag, k, k.e.name === 'Av. das Torres' ? ['-1,-1', '1,1'] : ['1,1']);
  // pontas da Diagonal: duas pistas em curva entram no Anel, uma para cada lado
  const herm = (a, ta, b, tb) => sample(t => { const h = [2 * t ** 3 - 3 * t * t + 1, t ** 3 - 2 * t * t + t, 3 * t * t - 2 * t ** 3, t ** 3 - t * t]; return [0, 1].map(i => a[i] * h[0] + ta[i] * h[1] + b[i] * h[2] + tb[i] * h[3]); }, 0, 1, 40);
  for (const end of [0, 1]) {
    const q = diag.at(end ? diag.L : 0), o = end ? 1 : -1; let sn = 0, m = 1e9; for (let s = 0; s < anel.L; s += 10) { const v = anel.at(s).p, w = [v[0] - q.p[0], v[1] - q.p[1]], along = (w[0] * q.t[0] + w[1] * q.t[1]) * o, off = Math.abs(w[0] * q.t[1] - w[1] * q.t[0]); if (along > 0 && off < m && along < 900) { m = off; sn = s; } }
    for (const dir of [1, -1]) { const j = anel.at(sn + dir * 330), D1 = dist(j.p, q.p) * 1.25, pts = herm(q.p, [q.t[0] * o * D1, q.t[1] * o * D1], j.p, [j.t[0] * dir * D1, j.t[1] * dir * D1]); ramps.push({ pts: withZ(pts, t => lerp(q.p[2], j.p[2], ss(t))), cls: 'rampa', name: 'Trevo da Diagonal', big: true }); anel.marks.push(sn + dir * 330); }
  }
  for (const [H, name] of [[anel, 'Anel Expresso'], [diag, 'Via Diagonal']]) {
    const ms = [...new Set(H.marks.map(s => +(H.closed ? (s % H.L + H.L) % H.L : s).toFixed(3)))].sort((a, b) => a - b); if (!H.closed) { ms.unshift(0); ms.push(H.L); }
    for (let i = 0; i < ms.length - (H.closed ? 0 : 1); i++) { const a = ms[i], b = i + 1 < ms.length ? ms[i + 1] : ms[0] + H.L, n = Math.ceil((b - a) / 12); edge(sample(s => H.at(s).p, a, b, n), 'expressa', { name }); }
  }
  for (const r of ramps) edge(r.pts, r.cls, { name: r.name, big: r.big });
  // altura de tudo que ainda não tem: ruas seguem o chão, pontes fazem um arco leve
  const lift = e => { const n = e.pts.length - 1; if (e.pts[0].length > 2 && e.pts[n].length > 2) return; const a = G(e.pts[0]), b = G(e.pts[n]); e.pts = e.pts.map((p, i) => [p[0], p[1], e.bridge ? lerp(a, b, i / n) + 3 * Math.sin(Math.PI * i / n) : G(p)]); };
  edges.forEach(e => e.on && lift(e));
  const zAt = (p, f) => { const i = Math.min(p.length - 2, Math.floor(f)); return lerp(p[i][2], p[i + 1][2], f - i); };
  const gap = (a, b) => { let m = 1e9; for (const k of crossings(a.pts, b.pts)) { if ([a.a, a.b].some(n => (n === b.a || n === b.b) && dist(nodes[n].p, k.p) < 5)) continue; m = Math.min(m, Math.abs(zAt(a.pts, k.i) - zAt(b.pts, k.j))); } return m; };
  // rua que bateria numa alça ou numa rodovia baixa demais sai do mapa
  const high = edges.filter(e => e.on && ['expressa', 'rampa', 'espiral'].includes(e.cls));
  // sobre o Anel enterrado só passa rua que fique bem acima do teto do túnel
  const overMouth = (e, h) => h.cls === 'expressa' && crossings(e.pts, h.pts).some(k => { const d = zAt(e.pts, k.i) - zAt(h.pts, k.j); return d > 0 && d < 21; });
  for (const e of edges) if (e.on && e.cls === 'rua' && (high.some(h => gap(e, h) < 5.6 || overMouth(e, h)) || e.pts.every(p => dPoly(p, X) < 30 || dPoly(p, Y) < 30) || spirals.some(c => e.pts.some(p => dist(p, c.p) < 60)))) kill(e);

  // ---------- junta quadras e limpa pontas soltas ----------
  const deg = i => nodes[i].e.size;
  for (const e of edges) if (e.cls === 'rua' && rnd() < D[e.d].drop && e.on) {
    const ok = i => deg(i) >= 4 || (deg(i) === 3 && [...nodes[i].e].filter(k => edges[k].cls === 'avenida').length === 2);
    if (ok(e.a) && ok(e.b)) kill(e);
  }
  // esquina fechada demais: tira a rua que chega quase paralela
  nodes.forEach((n, i) => {
    const l = [...n.e].map(k => edges[k]).filter(e => e.cls === 'rua' || e.cls === 'avenida').map(e => { const p = e.a === i ? e.pts : e.pts.slice().reverse(); let k = 1; while (k < p.length - 1 && dist(p[0], p[k]) < 30) k++; return { e, a: Math.atan2(p[k][1] - n.p[1], p[k][0] - n.p[0]) }; });
    for (const x of l) for (const y of l) if (x !== y && x.e.on && y.e.on && x.e.cls === 'rua') { const d = Math.abs(Math.atan2(Math.sin(x.a - y.a), Math.cos(x.a - y.a))); if (d < .62) kill(x.e); }
  });
  for (let again = true; again;) { again = false; for (const e of edges) if (e.on && (deg(e.a) < 2 || deg(e.b) < 2)) { kill(e); again = true; } }

  // ---------- interior: estrada do campo, autódromo e estradas de terra ----------
  const campo = {};
  { const alisa = (p, v) => { let z = p.map(G); for (let k = 0; k < v; k++) z = z.map((q, i) => i && i < p.length - 1 ? (z[i - 1] + 2 * q + z[i + 1]) / 4 : q); return p.map((q, i) => [q[0], q[1], z[i]]); };
    // traça uma linha só e corta nos pontos pedidos, para a curva passar lisa pelas entradas
    const corta = (pts, cls, name, marcas, laco, v = 3) => { const p = spline(pts, laco, 10), I = marcas.map(m => { let b = 0, d = 1e9; p.forEach((q, i) => { const e = dist(q, m); if (e < d) { d = e; b = i; } }); return b; }), z = alisa(p, v), o = I.map(i => p[i]); if (laco) { I.sort((a, b) => a - b); const n = p.length - 1; I.forEach((a, k) => { const b = I[k + 1]; edge(b === undefined ? [...z.slice(a, n), ...z.slice(0, I[0] + 1)] : z.slice(a, b + 1), cls, { name }); }); } else { const J = [0, ...I, p.length - 1]; for (let k = 1; k < J.length; k++) edge(z.slice(J[k - 1], J[k] + 1), cls, { name }); } return o; };
    const [E1, E5, E2, E3, E4] = corta([N[1][8], [6790, 2238], [7080, 2205], [7420, 2215], [7850, 2235], [8250, 2262], [8540, 2420], [8640, 2750], [8520, 3080], [8200, 3330], [7800, 3470], [7350, 3555], [6950, 3590], N[3][8]], 'serra', 'Estrada do Campo', [[7420, 2215], [7850, 2235], [8250, 2262], [8520, 3080], [7800, 3470]]);
    const volta = [[7750, 2000], [8150, 2000], [8330, 1970], [8420, 1860], [8370, 1740], [8230, 1700], [8140, 1620], [8170, 1500], [8090, 1412], [7950, 1435], [7895, 1560], [7810, 1680], [7680, 1700], [7600, 1600], [7540, 1465], [7405, 1430], [7290, 1520], [7300, 1660], [7405, 1760], [7385, 1862], [7265, 1880], [7235, 1958], [7330, 2000], [7450, 2000]];
    const Q = corta(volta, 'circuito', 'Autódromo Campo Largo', [[7750, 2000], [8150, 2000], [8170, 1500], [7600, 1600], [7235, 1958]], true, 30);
    edge(alisa(spline([[7080, 2205], [7105, 2100], [7165, 1990], Q[4]], false, 8), 3).map((q, i, l) => q), 'serra', { name: 'Acesso do Autódromo' });
    const J1 = [7820, 2850], terraE = (p, name) => edge(alisa(spline(p, false, 8), 2), 'terra', { name });
    terraE([E1, [7395, 2390], [7540, 2540], [7470, 2740], [7640, 2900], J1], 'Picada do Brejo'); terraE([E2, [8190, 2420], [8030, 2490], [8110, 2650], [7960, 2730], J1], 'Trilha da Porteira'); terraE([J1, [7900, 3030], [8080, 3085], [8250, 2980], [8390, 3045], E3], 'Morro da Antena'); terraE([J1, [7710, 3030], [7765, 3190], [7610, 3300], [7700, 3420], E4], 'Baixada do Milho');
    Object.assign(campo, { volta: spline(volta, true, 6), E: [E1, E5, E2, E3, E4], J1,
      lavoura: [[[7010, 2300], [7330, 2310], [7330, 2690], [7010, 2690], '#8f9a3e'], [[7040, 2760], [7390, 2790], [7360, 3080], [7040, 3080], '#c2a24a'], [[7010, 3160], [7420, 3230], [7400, 3480], [7010, 3510], '#6f8a3a'], [[7640, 2330], [7960, 2330], [7960, 2430], [7640, 2500], '#b99a48'], [[8180, 2720], [8330, 2700], [8330, 2840], [8190, 2860], '#7d8f3c'], [[8020, 3170], [8240, 3110], [8200, 3270], [8000, 3330], '#c7ab55'], [[7440, 3340], [7560, 3370], [7560, 3460], [7430, 3480], '#8c7a3c']] }); }
  // o acesso começa no meio da estrada: vira esquina de verdade
  { const i = nodes.findIndex(n => dist(n.p, [7080, 2205]) < 3), e = edges.find(q => q.on && q.name === 'Estrada do Campo' && q.pts.slice(1, -1).some(p => dist(p, [7080, 2205]) < 12)); if (e && i >= 0) { let k = 0, d = 1e9; e.pts.forEach((p, j) => { const q = dist(p, nodes[i].p); if (q < d) { d = q; k = j; } }); const n = e.pts[k], A = e.pts.slice(0, k + 1), B = e.pts.slice(k), { name } = e; kill(e); A[A.length - 1] = [...nodes[i].p.slice(0, 2), n[2]]; B[0] = A[A.length - 1]; edge(A, 'serra', { name }); edge(B, 'serra', { name }); } }

  // ---------- costa ----------
  const coast = spline([[250, 1250], [150, 2000], [190, 2900], [360, 3650], [640, 4260], [1100, 4390], [1700, 4420], [2300, 4390], [2780, 4270], [3050, 4260], [3500, 4300], [4100, 4290], [4700, 4350], [5500, 4430], [6300, 4470], [6760, 4280], [7020, 3950], [7500, 3820], [8100, 3700], [8580, 3420], [8830, 2900], [8820, 2200], [8660, 1500], [8640, 1000]], false, 30);
  const land = [...coast, [8760, 500], [8900, -400], [8900, -6000], [0, -6000], [0, -400], [170, 600]];
  const island = spline([[2330, 4900], [2480, 4760], [2760, 4740], [3080, 4760], [3300, 4860], [3240, 5000], [2950, 5080], [2600, 5060]], true, 25);
  const piers = [[3300, 4270, 90, 330], [3560, 4270, 90, 260], [4120, 4270, 110, 420], [4400, 4300, 110, 420]].map(([x, y, w, h]) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);

  // ---------- quadras e prédios ----------
  const alive = k => { const e = segs.get(k); return e && e.on; };
  const near = [X, Y, ...ramps.map(r => r.pts)];
  const nearB = near.map(bbox);
  const clear = (p, d) => near.every((q, i) => { const b = nearB[i]; return p[0] < b[0] - d || p[0] > b[2] + d || p[1] < b[1] - d || p[1] > b[3] + d || dPoly(p, q) > d; });
  const buildings = [], blocks = [];
  for (const q of cells) {
    const d = D[q.d], { r, c, i, j } = q, w = dist(patch(r, c, i / d.nu, .5), patch(r, c, (i + 1) / d.nu, .5)), h = dist(patch(r, c, .5, j / d.nv), patch(r, c, .5, (j + 1) / d.nv));
    const road = (k, edgeSide) => edgeSide ? 15 : alive(k) ? 10 : 0;
    const l = road(`v${r},${c},${i},${j}`, i === 0) / w, R2 = road(`v${r},${c},${i + 1},${j}`, i === d.nu - 1) / w, t = road(`h${r},${c},${i},${j}`, j === 0) / h, b = road(`h${r},${c},${i},${j + 1}`, j === d.nv - 1) / h;
    const at = (u, v) => patch(r, c, (i + lerp(l, 1 - R2, u)) / d.nu, (j + lerp(t, 1 - b, v)) / d.nv);
    blocks.push({ poly: [...sample(u => at(u, 0), 0, 1, 4), ...sample(v => at(1, v), 0, 1, 4), ...sample(u => at(1 - u, 1), 0, 1, 4), ...sample(v => at(0, 1 - v), 0, 1, 4)], kind: q.sp ? q.sp.kind : 'quadra', d: q.d });
    if (q.sp) continue;
    const [lu, lv] = d.lots, gu = 5 / w, gv = 5 / h;
    for (let a = 0; a < lu; a++) for (let e = 0; e < lv; e++) {
      const p = rnd(), hh = rnd(), sx = rnd() * .08, sy = rnd() * .08; if (p > d.fill) continue;
      const u0 = a / lu + gu + sx / lu, u1 = (a + 1) / lu - gu - sy / lu, v0 = e / lv + gv + sy / lv, v1 = (e + 1) / lv - gv - sx / lv;
      const poly = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)], m = [(poly[0][0] + poly[2][0]) / 2, (poly[0][1] + poly[2][1]) / 2];
      // testa o contorno inteiro, não só os cantos: galpão comprido não pode atravessar a rodovia
      const rim = poly.flatMap((a, i) => { const b = poly[(i + 1) % 4], n = Math.max(1, Math.ceil(dist(a, b) / 14)); return Array.from({ length: n }, (_, k) => [lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]); });
      if (![...rim, m].every(p => clear(p, 24))) continue;
      const core = q.d === 'centro' ? .35 + .9 * g(m[0], m[1], 4150, 2400, 480, 420) : 1;
      if (spirals.some(c => dist(c.p, m) < 88)) continue;
      buildings.push({ poly, d: q.d, z: Math.min(...poly.map(G)), top: Math.max(...poly.map(G)), h: Math.max(6, Math.round(lerp(d.h[0], d.h[1], hh * hh) * core)) });
    }
  }
  for (let i = 0; i < 9; i++) { const t = .3 + i * .05; if (i === 4) continue; buildings.push({ poly: [pAt(t - .019, 165), pAt(t + .019, 165), pAt(t + .019, 235), pAt(t - .019, 235)], d: 'aero', z: 12, top: 13, h: 14 }); }
  // estádio e praça
  const oval = (p, a, b) => sample(t => [p[0] + a * Math.cos(t), p[1] + b * Math.sin(t)], 0, Math.PI * 2, 40);
  // árvores: parques e terreno livre, longe do asfalto
  const trees = [], eb = edges.filter(e => e.on).map(e => ({ e, b: bbox(e.pts) }));
  const offRoad = p => eb.every(({ e, b }) => p[0] < b[0] - 24 || p[0] > b[2] + 24 || p[1] < b[1] - 24 || p[1] > b[3] + 24 || dPoly(p, e.pts) > 24);
  const zone = [...sample(t => N[0][Math.round(t)], 0, 8, 8), ...[1, 2, 3, 4].map(r => N[r][8]), ...N[4].slice().reverse(), N[3][0], N[2][0], N[1][0]];
  for (const b of blocks) if (b.kind === 'parque') { const q = bbox(b.poly); for (let k = 0; k < 26; k++) { const p = [lerp(q[0], q[2], rnd()), lerp(q[1], q[3], rnd())]; if (inPoly(p, b.poly) && offRoad(p)) trees.push(p); } }
  for (let k = 0; k < 2600; k++) { const p = [150 + rnd() * 6750, 30 + rnd() * 4300]; if (inPoly(p, land) && !inPoly(p, zone) && !inPoly(p, lake) && dPoly(p, coast) > 70 && dist(p, [1500, 4265]) > 130 && dist(p, [4390, 830]) > 170 && dPoly(p, riverC) > 90 && offRoad(p)) trees.push(p); }
  { let q = 77; const r = () => { q = (q * 1103515245 + 12345) & 0x7fffffff; return q / 0x7fffffff; }, lav = campo.lavoura.map(l => l.slice(0, 4)); for (let k = 0; k < 1500; k++) { const p = [6900 + r() * 1900, 60 + r() * 3700]; if (inPoly(p, land) && dPoly(p, coast) > 60 && !lav.some(l => inPoly(p, l)) && dPoly(p, campo.volta) > 34 && !(p[0] > 7260 && p[0] < 8480 && p[1] > 1930 && p[1] < 2190) && !inPoly(p, campo.volta) && offRoad(p)) trees.push(p); } }
  const sp = id => { const s = specials.find(q => q.id === id), d = D[layout[s.r][s.c]]; return patch(s.r, s.c, (s.u[0] + s.u[1]) / 2 / d.nu, (s.v[0] + s.v[1]) / 2 / d.nv); };
  const ang = (f, t) => { const a = f(t - .02), b = f(t + .02); return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  const tunnel = anel.pts.filter(p => G(p) - p[2] > 8);
  const mainSpiral = spirals.filter(s => s.name === 'Av. Universitária').pop();
  const places = [
    ['roda', 'Roda-Gigante da Orla', [1500, 4265], 'Parque de diversões na areia. Acende inteira à noite e dá para ver de quase toda a cidade.', 260],
    ['obra', 'Torre Inacabada', sp('obra'), 'Arranha-céu parado no esqueleto, com dois guindastes em cima e terra solta em volta.', 330],
    ['cruzamento', 'Cruzamento Kaminari', patch(2, 2, 3 / 8, 2 / 6), 'Faixas em todas as direções e telões por todos os lados. O coração do bairro japonês.', 260],
    ['torii', 'Portal Vermelho', patch(2, 2, 3 / 8, .08), 'Portão japonês gigante sobre a rua: por ele se entra em Kaminari.', 170, ang(t => patch(2, 2, 3 / 8, t), .08)],
    ['esculturas', 'Parque das Esculturas', sp('esculturas'), 'Colina com monumentos enormes: a mão, o nó infinito, as esferas e a chama.', 330],
    ['arco', 'Arco das Cores', vP(1, 2, .5), 'Escultura de fitas coloridas. A Av. Universitária passa por dentro dela.', 230, ang(t => vP(1, 2, t), .5)],
    ['espiral', 'Espiral da Diagonal', mainSpiral.p, 'Alça em caracol: sobe girando da rua até a rodovia, 15 metros acima.', 300],
    ['tunel', 'Túnel do Mirante', tunnel[tunnel.length >> 1], 'O Anel Expresso atravessa o morro por dentro enquanto a avenida passa por cima.', 520],
    ['autodromo', 'Autódromo Campo Largo', [7750, 2045], 'Pista fechada de 3,7 quilômetros, com boxes, arquibancada e curva para todo gosto.', 420],
    ['fazenda', 'Fazenda Velha', [7540, 2650], 'Celeiro, silo e as estradas de terra que cortam os morros.', 260],
    ['observatorio', 'Observatório', sp('observatorio'), 'Cúpula no alto do Mirante, em cima do túnel, com vista da cidade toda.', 260],
    ['letreiro', 'Letreiro da Serra', [4390, 830], 'O nome da cidade em letras gigantes na encosta.', 420],
    ['represa', 'Represa', [2925, 850], 'Barragem no pé da serra segurando o lago.', 480],
    ['shopping', 'Shopping Espiral', sp('shopping'), 'Prédio-garagem redondo com rampa em caracol até a cobertura.', 260],
    ['parque', 'Parque Norte', sp('parque'), 'Área verde grande, com lago, cortada pela rodovia.', 420],
    ['estadio', 'Estádio', sp('estadio'), 'Arena iluminada na beira do rio, com estacionamento aberto em volta.', 330],
    ['matriz', 'Catedral', sp('matriz'), 'Igreja antiga cercada de arranha-céus.', 240],
    ['ponte', 'Ponte Estaiada', [2905, 2700], 'Torre única e cabos em leque, ligando Kaminari ao Centro.', 380],
    ['usina', 'Usina', sp('usina'), 'Torres de resfriamento e chaminés no fundo da Ferraria.', 420],
    ['porto', 'Guindastes do Cais', [4300, 4420], 'Pórticos de contêiner e um navio atracado.', 460],
    ['avioes', 'Cemitério de Aviões', pAt(.45, -190), 'Jatos aposentados ao lado da torre de controle e da pista de arrancada.', 420],
    ['patio', 'Pátio de Drift', sp('patio'), 'Asfalto livre cercado de pneus, só para andar de lado.', 280],
    ['farol', 'Farol', [2780, 4985], 'Na ilha, no meio da Ponte do Farol.', 300],
  ].map(([id, name, p, txt, view, a]) => ({ id, name, p: [p[0], p[1]], z: G(p), txt, view, a: a || 0 }));
  const districts = Object.entries(D).map(([id, d]) => {
    let x = 0, y = 0, n = 0; const zones = [];
    layout.forEach((row, r) => row.forEach((v, c) => { if (v !== id) return; const p = patch(r, c, .5, .5); x += p[0]; y += p[1]; n++; zones.push([...sample(u => patch(r, c, u, 0), 0, 1, 10), ...sample(v => patch(r, c, 1, v), 0, 1, 10), ...sample(u => patch(r, c, 1 - u, 1), 0, 1, 10), ...sample(v => patch(r, c, 0, 1 - v), 0, 1, 10)]); }));
    return { id, name: d.name, txt: d.txt, p: [x / n, y / n], zones };
  });
  districts.push({ id: 'serra', name: 'Serra do Corvo', p: [2250, 760], zones: [[[300, 60], [6800, 60], [6800, 1150], [300, 1150]]], txt: 'Estrada estreita de montanha, com grampos em sequência e a cidade inteira lá embaixo.' });


  districts.push({ id: 'interior', name: 'Campo Largo', p: [7820, 2620], zones: [[[6780, 1380], [8900, 1380], [8900, 3900], [6780, 3900]]], txt: 'Fora da cidade: autódromo, fazendas e estrada de terra cheia de lombada.' });

  // ---------- acerto fino das vias ----------
  // largura de cada pista e o teste "esse ponto cai em cima de outra pista na mesma altura?"
  const LARG = { avenida: 9.25, rua: 4.6, rampa: 5.5, espiral: 5.5, serra: 5.5, taxi: 8, pista: 23, expressa: 14, circuito: 7, terra: 4.5 }, ALTO = { circuito: .54, terra: .44, avenida: .55, rua: .5, serra: .5, pista: .3, taxi: .28, expressa: .25, rampa: .2, espiral: .2 }, meia = e => e.big ? 7 : LARG[e.cls];
  const reparte = (pts, m) => { const L = len(pts), n = Math.max(1, Math.round(L / m)), o = [pts[0]]; let i = 1, s = 0; for (let k = 1; k < n; k++) { const q = L * k / n; while (i < pts.length - 1 && s + dist(pts[i - 1], pts[i]) < q) { s += dist(pts[i - 1], pts[i]); i++; } const f = (q - s) / (dist(pts[i - 1], pts[i]) || 1); o.push([0, 1, 2].map(j => lerp(pts[i - 1][j], pts[i][j], f))); } o.push(pts[pts.length - 1]); return o; };
  const amacia = (pts, v) => { for (let k = 0; k < v; k++) { const o = [pts[0]]; for (let i = 0; i < pts.length - 1; i++) for (const f of [.25, .75]) o.push([0, 1, 2].map(j => lerp(pts[i][j], pts[i + 1][j], f))); o.push(pts[pts.length - 1]); pts = o; } return pts; };
  const passo = pts => { const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + dist(pts[i - 1], pts[i])); return s; };
  const junto = (p, l) => { let m = 1e9, z = 0; for (const e of l) for (let i = 1; i < e.pts.length; i++) { const a = e.pts[i - 1], b = e.pts[i], dx = b[0] - a[0], dy = b[1] - a[1], t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1); if (t < -.35 || t > 1.35) continue; const k = Math.max(0, Math.min(1, t)), d = Math.hypot(p[0] - a[0] - dx * k, p[1] - a[1] - dy * k); if (d < m) { m = d; z = lerp(a[2], b[2], k); } } return [m, z]; };
  for (const e of edges) if (e.on && e.cls === 'serra') { // curva redonda e chegada na avenida no mesmo nível
    e.pts = reparte(amacia(e.pts, 3), 6); const s = passo(e.pts), L = s[s.length - 1];
    for (const [n, f] of [[e.a, i => s[i]], [e.b, i => L - s[i]]]) if ([...nodes[n].e].some(k => edges[k].cls !== 'serra')) e.pts.forEach((p, i) => { p[2] = lerp(G(p), p[2], ss((f(i) - 42) / 90)); });
    e.len = len(e.pts);
  }
  // entroncamento da serra: a pista que chega acompanha a altura da principal até sair de cima dela
  { const S = edges.filter(e => e.on && e.cls === 'serra'), pr = S.filter(e => e.name === 'Estrada do Corvo'); for (const e of S) if (!pr.includes(e)) { const s = passo(e.pts), z0 = e.pts.map(p => p[2]); let d = 0, k = 0; for (; k < s.length; k++) { const q = junto(e.pts[k], pr); if (q[0] > 14 || s[k] > 90) break; d = q[1] - z0[k]; e.pts[k][2] = q[1]; } const s1 = s[k]; for (; k < s.length; k++) e.pts[k][2] = z0[k] + d * (1 - ss((s[k] - s1) / 70)); } }
  for (const e of edges) if (e.on && e.bridge) e.pts = reparte(e.pts, 8);
  // cabeceira da ponte: nos primeiros metros a pista casa com o chão da avenida e depois assume o arco
  const ponteY = (e, x, y, z) => { if (!e.bridge) return z; const n = e.pts.length - 1, d = Math.min(dist(e.pts[0], [x, y]), dist(e.pts[n], [x, y])); return d > 44 ? z : lerp(ground(x, y), z, ss((d - 14) / 30)); };
  { const vias = edges.filter(e => e.on && e.cls === 'expressa');
    for (const e of edges) if (e.on && (e.cls === 'rampa' || e.cls === 'espiral')) {
      // nas pontas da Diagonal as duas alças dividem a largura da pista em vez de nascerem uma em cima da outra
      if (e.big) { const q = e.pts, a = q[0], b = q[1], l = dist(a, b), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], f = q[q.length >> 1], sd = Math.sign(-t[1] * (f[0] - a[0]) + t[0] * (f[1] - a[1])) || 1, sp = passo(q); e.pts = q.map((p, i) => { const g = q[Math.max(0, i - 1)], h = q[Math.min(q.length - 1, i + 1)], m = dist(g, h), k = 7 * sd * (1 - ss(sp[i] / 170)); return [p[0] - (h[1] - g[1]) / m * k, p[1] + (h[0] - g[0]) / m * k, p[2]]; }); }
      e.pts = reparte(e.pts, 6); const s = passo(e.pts), L = s[s.length - 1], n = e.pts.length, z0 = e.pts.map(p => p[2]), dz = new Float64Array(n);
      for (const fim of [0, 1]) { const I = k => fim ? n - 1 - k : k, S = k => fim ? L - s[n - 1 - k] : s[k], c = e.pts[I(0)], alto = junto(c, vias), via = alto[0] < 16 && Math.abs(alto[1] - c[2]) < 3;
        let k = 0, d = 0; for (; k < n - 2; k++) { const p = e.pts[I(k)]; let z; if (via) { const q = junto(p, vias); if (q[0] > 14 + meia(e) + 1.5 || Math.abs(q[1] - p[2]) > 7) break; z = q[1]; } else { if (S(k) > 44) break; z = G(p) + .33; } d = dz[I(k)] = z - z0[I(k)]; }
        const s1 = S(k), F = via ? 120 : 100; for (; k < n; k++) dz[I(k)] += d * (1 - ss((S(k) - s1) / F)) * (S(k) - s1 < F ? 1 : 0); e['fixo' + fim] = s1; }
      e.pts.forEach((p, i) => { p[2] = z0[i] + dz[i]; });
      // tira os cotovelos que sobraram na emenda
      for (let v = 0; v < 24; v++) { const z = e.pts.map(p => p[2]); for (let i = 1; i < n - 1; i++) if (s[i] > e.fixo0 && L - s[i] > e.fixo1) e.pts[i][2] = (z[i - 1] + 2 * z[i] + z[i + 1]) / 4; }
      e.len = L;
    } }
  // rua engolida por uma alça que corre por cima dela sai do mapa
  { const al = edges.filter(e => e.on && (e.cls === 'rampa' || e.cls === 'espiral')), fora = []; for (const e of edges) if (e.on && e.cls === 'rua') { let n = 0; for (const p of e.pts) { const [d, z] = junto(p, al); if (d < 9.5 && Math.abs(z - p[2]) < 4) n++; } if (n / e.pts.length > .4) fora.push(e); } for (const e of fora) kill(e); }
  const celV = new Map(), vivas = edges.filter(e => e.on); { for (const e of vivas) for (let i = 1; i < e.pts.length; i++) { const a = e.pts[i - 1], b = e.pts[i], r = meia(e) + 2; for (let x = Math.floor((Math.min(a[0], b[0]) - r) / 40); x <= (Math.max(a[0], b[0]) + r) / 40; x++) for (let y = Math.floor((Math.min(a[1], b[1]) - r) / 40); y <= (Math.max(a[1], b[1]) + r) / 40; y++) { const k = x * 1000 + y; let l = celV.get(k); if (!l) celV.set(k, l = []); l.push([a, b, e, i === 1, i === e.pts.length - 1]); } } }
  // devolve a pista que cobre o ponto; "dz" diz a diferença de altura aceita
  const emPista = (x, y, z, eu, folga = 0, dzMin = -2, dzMax = 2, filtro = null) => { for (const [a, b, e, pri, ult] of celV.get(Math.floor(x / 40) * 1000 + Math.floor(y / 40)) || []) { if (e === eu || (filtro && !filtro(e))) continue; const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, t = ((x - a[0]) * dx + (y - a[1]) * dy) / l2, k = Math.max(0, Math.min(1, t)); if ((pri && t * Math.sqrt(l2) < -.5) || (ult && (t - 1) * Math.sqrt(l2) > .5)) continue; const q = lerp(a[2], b[2], k) - z; if (q < dzMin || q > dzMax) continue; if (Math.hypot(x - a[0] - dx * k, y - a[1] - dy * k) < meia(e) + folga) return e; } return null; };
  // mureta da rodovia: existe na beirada que não encosta em outra pista nem está no chão
  const ALTA = { expressa: 1, rampa: 1, espiral: 1 };
  const temMureta = (e, p, nx, ny, sd) => { const h = meia(e), x = p[0] + nx * sd * h, y = p[1] + ny * sd * h; if (emPista(x, y, p[2], e, .25)) return false; return e.cls === 'expressa' || !!e.bridge || p[2] - ground(x, y) > 1 || ground(x, y) - p[2] > 1; };

  // ---------- rotas ----------
  const near1 = (p, cls) => { let b = -1, m = 1e9; nodes.forEach((n, i) => { if (!n.e.size || (cls && ![...n.e].some(e => cls.includes(edges[e].cls)))) return; const d = dist(n.p, p); if (d < m) { m = d; b = i; } }); return b; };
  function path(a, b, w) {
    const D2 = new Map([[a, 0]]), from = new Map(), q = new Set([a]);
    while (q.size) { let u = -1, m = 1e18; for (const k of q) if (D2.get(k) < m) { m = D2.get(k); u = k; } q.delete(u); if (u === b) break;
      for (const i of nodes[u].e) { const e = edges[i], v = e.a === u ? e.b : e.a, c = m + e.len * (w[e.cls] ?? 1); if (c < (D2.get(v) ?? 1e18)) { D2.set(v, c); from.set(v, i); q.add(v); } } }
    const out = []; let u = b; while (u !== a) { const i = from.get(u); if (i === undefined) return []; const e = edges[i], f = e.b === u; out.unshift(f ? e.pts : e.pts.slice().reverse()); u = f ? e.a : e.b; }
    return out.flat();
  }
  const route = (pts, w = {}, cls) => { const n = pts.map(p => near1(p, cls)), out = []; for (let i = 1; i < n.length; i++) out.push(...path(n[i - 1], n[i], w)); return out; };
  const noX = { expressa: 50, rampa: 50, espiral: 50 }, onlyX = { avenida: 40, rua: 40, rampa: 40 };
  const races = [
    { name: 'Volta de Kaminari', kind: 'Circuito', v: 130, pts: route([[2010, 3420], [1960, 2690], [2330, 2690], [2335, 3050], [2705, 3045], [2720, 2700], [3920, 2640], [3880, 3350], [2700, 3390], [2010, 3420]], { ...noX, serra: 50 }) },
    { name: 'Anel Expresso', kind: 'Velocidade', v: 270, pts: anel.pts },
    { name: 'Espiral e Diagonal', kind: 'Rodovia', v: 210, pts: route([[2010, 3420], [5520, 1300]], { avenida: 4, rua: 6, expressa: .5, rampa: .7, espiral: .02 }) },
    { name: 'Descida do Corvo', kind: 'Drift na serra', v: 105, pts: route([[5520, 1300], [3560, 420], [1230, 1330]], { avenida: 50, rua: 50 }) },
    { name: 'Ponte do Farol', kind: 'Sprint', v: 220, pts: route([[900, 4080], [2120, 4130], [2120, 4130]], noX).concat(farol, route([[3860, 4060], [4700, 4130], [4760, 3370], [4800, 2640]], noX)) },
    { name: 'Pista do Aeródromo', kind: 'Arrancada', v: 230, pts: pista.map(p => [...p, G(p)]) },
  ].map(r => ({ ...r, len: len(r.pts) }));

  // onde uma alça entra na rodovia a mureta central abre, para dar para trocar de sentido
  const bocas = []; for (const e of edges) if (e.on && (e.cls === 'rampa' || e.cls === 'espiral')) for (const p of [e.pts[0], e.pts[e.pts.length - 1]]) if (Math.abs(p[2] - G(p) - .33) > .2) bocas.push(p);
  const medOpen = p => bocas.some(b => dist(b, p) < 135 && Math.abs(b[2] - p[2]) < 6);
  root.CITY = { campo, SOLO: ['serra', 'taxi', 'pista', 'circuito', 'terra'], FORA: ['serra', 'interior'], ponteY, emPista, temMureta, meia, ALTO, medOpen, W, H, nodes, edges: edges.filter(e => e.on), districts, places, junctions, spirals, ways: { anel, diag }, tunnel, ground, G, plain, LAKE, HILL, dPoly, zAt, gap, blocks, buildings, trees, land, island, riverC, lake, piers, races, crossings, dist, len, inPoly, route };
})(typeof window !== 'undefined' ? window : globalThis);
