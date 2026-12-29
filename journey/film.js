"use strict"; // keeps every name in this file out of the rest of Footnotes
// Draws the journey film. makeFilm() works out the whole timeline once, then
// film.draw(ctx, frame, scale) paints any single frame on a 1080 x 1920 stage.
{
  const W = 1080, H = 1920, CY = 1010, FPS = 30, TAU = Math.PI * 2;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const merc = (lat, lon) => { const r = clamp(lat, -84, 84) * Math.PI / 180; return [(lon + 180) / 360, .5 - Math.log(Math.tan(Math.PI / 4 + r / 2)) / TAU]; };
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
  const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  const THEMES = {
    neon: {
      name: 'Neon night', sea: [7, 9, 22], land: [22, 29, 56], line: [66, 88, 150], state: [52, 64, 112], road: [44, 57, 102],
      ink: [255, 255, 255], soft: [190, 205, 240], town: [120, 140, 185], halo: [4, 6, 16], shade: [0, 0, 4], shadeA: .82, dotCore: [255, 255, 255], badge: [12, 16, 34], glow: 1, past: .62,
      font: 'Inter', big: 'Anton',
      col: [[255, 92, 92], [255, 150, 60], [255, 205, 60], [190, 240, 70], [70, 235, 130], [40, 225, 200], [60, 205, 255], [90, 150, 255], [255, 70, 170], [170, 255, 120], [160, 130, 255], [255, 125, 205], [255, 180, 110], [0, 240, 170], [120, 220, 255], [255, 235, 110], [210, 110, 255], [255, 110, 80], [110, 255, 230]],
    },
    classic: {
      name: 'Classic map', sea: [160, 208, 238], land: [246, 243, 234], line: [168, 164, 150], state: [212, 207, 192], road: [226, 206, 150],
      ink: [24, 28, 38], soft: [70, 80, 98], town: [120, 122, 128], halo: [255, 255, 255], shade: [255, 255, 255], shadeA: .93, dotCore: [255, 255, 255], badge: [255, 255, 255], glow: 0, past: .8,
      font: 'Inter', big: 'Anton',
      col: [[222, 48, 48], [225, 110, 10], [185, 130, 0], [92, 140, 10], [10, 140, 70], [0, 140, 130], [0, 120, 190], [40, 85, 215], [214, 20, 120], [70, 150, 40], [105, 70, 215], [190, 50, 150], [175, 90, 30], [0, 130, 100], [20, 110, 160], [160, 120, 0], [145, 40, 200], [205, 65, 35], [0, 125, 125]],
    },
    journal: {
      name: 'Travel journal', sea: [214, 200, 168], land: [246, 236, 212], line: [140, 112, 78], state: [214, 196, 160], road: [226, 208, 172],
      ink: [58, 38, 22], soft: [110, 82, 54], town: [150, 124, 92], halo: [246, 236, 212], shade: [240, 228, 200], shadeA: .94, dotCore: [255, 250, 238], badge: [252, 245, 228], glow: 0, past: .85, dash: 1,
      font: 'Kalam', big: 'Anton',
      col: [[178, 42, 36], [28, 74, 128], [34, 104, 66], [176, 92, 20], [104, 46, 112], [150, 28, 78], [20, 104, 112], [120, 84, 20], [60, 60, 140], [140, 56, 30]],
    },
  };

  // ---------- map ----------
  function loadMap(rows) {
    const L = { c: [[], []], l: [[], []], s: [[]], r: [[]] }, towns = [], Q = 1 << 17;
    for (const r of rows) {
      if (r[0] === 'p') { towns.push({ n: r[1], p: merc(r[2], r[3]) }); continue; }
      const path = new Path2D(); let x = 0, y = 0, a = 1e9, b = 1e9, c = -1e9, d = -1e9;
      for (let i = 2; i < r.length; i += 2) {
        x += r[i]; y += r[i + 1]; const X = x / Q, Y = y / Q;
        i === 2 ? path.moveTo(X, Y) : path.lineTo(X, Y);
        if (X < a) a = X; if (X > c) c = X; if (Y < b) b = Y; if (Y > d) d = Y;
      }
      if (r[0] === 'c' || r[0] === 'l') path.closePath();
      L[r[0]][r[1]].push({ path, a, b, c, d });
    }
    return { L, towns };
  }

  // ---------- geometry ----------
  const RAD = Math.PI / 180;
  const km = (a, b) => { const p = a[0] * RAD, q = b[0] * RAD, h = Math.sin((q - p) / 2) ** 2 + Math.cos(p) * Math.cos(q) * Math.sin((b[1] - a[1]) * RAD / 2) ** 2; return 12742 * Math.asin(Math.sqrt(Math.min(1, h))); };
  function arc(A, B, bow) {
    const v = p => [Math.cos(p[0] * RAD) * Math.cos(p[1] * RAD), Math.cos(p[0] * RAD) * Math.sin(p[1] * RAD), Math.sin(p[0] * RAD)];
    const x = v(A), y = v(B), w = Math.acos(clamp(x[0] * y[0] + x[1] * y[1] + x[2] * y[2], -1, 1)) || 1e-6, dl = B[0] - A[0], dn = B[1] - A[1], o = [];
    for (let i = 0; i <= 80; i++) {
      const u = i / 80, s = Math.sin((1 - u) * w) / Math.sin(w), t = Math.sin(u * w) / Math.sin(w), z = [0, 1, 2].map(j => s * x[j] + t * y[j]), k = bow * 4 * u * (1 - u);
      o.push(merc(Math.asin(clamp(z[2], -1, 1)) / RAD + k * dn * .9, Math.atan2(z[1], z[0]) / RAD - k * dl));
    }
    return o;
  }
  function soften(p) { for (let n = 0; n < 2; n++) { const q = [p[0]]; for (let i = 0; i < p.length - 1; i++) { const a = p[i], b = p[i + 1]; q.push([.75 * a[0] + .25 * b[0], .75 * a[1] + .25 * b[1]], [.25 * a[0] + .75 * b[0], .25 * a[1] + .75 * b[1]]); } q.push(p[p.length - 1]); p = q; } return p; }
  function blur(a, s) {
    const r = Math.ceil(s * 3.5), k = [], n = a.length, o = new Float64Array(n); let t = 0;
    for (let i = -r; i <= r; i++) { const v = Math.exp(-i * i / (2 * s * s)); k.push(v); t += v; }
    for (let i = 0; i < n; i++) { let v = 0; for (let j = -r; j <= r; j++) v += k[j + r] * a[clamp(i + j, 0, n - 1)]; o[i] = v / t; }
    return o;
  }

  const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = m => { const d = new Date(m * 60000); return `${d.getUTCDate()} ${MONTH[d.getUTCMonth()].toUpperCase()} ${d.getUTCFullYear()}`; };

  function makeFilm({ trips, places, label, map, opts }) {
    const T = THEMES[opts.theme] || THEMES.neon, N = Math.round(opts.len * FPS), tail = Math.min(4.3, opts.len * .22), JEND = opts.len - tail, k = tail / 4.3;
    // ----- legs, with a quiet link wherever one trip ends in a different town from where the next begins
    const legs = [], seen = {}, groups = {};
    trips.forEach((t, ti) => {
      const first = t.legs[0], prev = legs[legs.length - 1];
      if (prev && prev.b !== first.a) legs.push({ a: prev.b, b: first.a, m: 'link', trip: ti, km: 0, t0: prev.t1, t1: first.t0, g: [] });
      t.legs.forEach(l => legs.push({ ...l, trip: ti }));
      const key = [...new Set(t.legs.flatMap(l => [l.a, l.b]))].sort().join('|'); (groups[key] = groups[key] || []).push(ti);
    });
    const offset = trips.map(() => 0);
    Object.values(groups).forEach(g => g.forEach((ti, i) => offset[ti] = clamp((i - (g.length - 1) / 2) * 4, -9, 9)));
    legs.forEach(l => {
      const A = places[l.a], B = places[l.b], pair = [l.a, l.b].sort().join('|'), n = seen[pair] = (seen[pair] || 0) + 1, D = km(A, B);
      let p;
      if (l.m === 'plane' || (l.m === 'link' && D > 300)) p = arc(A, B, D > 3000 ? 0 : .05 + .03 * (((n - 1) >> 1) % 3));
      else { const g = [A]; for (let i = 0; i < l.g.length; i += 2) g.push([l.g[i] / 1000, l.g[i + 1] / 1000]); g.push(B); p = soften(g.map(q => merc(q[0], q[1]))); }
      const c = [0]; for (let i = 1; i < p.length; i++) c.push(c[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) + 1e-12);
      const L = c[c.length - 1]; l.p = p; l.c = c.map(v => v / L);
      l.w = l.m === 'link' ? .9 : Math.max(l.km, 25) ** .22 * (n > 4 ? .65 : n > 2 ? .8 : 1);
    });
    const sum = legs.reduce((s, l) => s + l.w, 0); let t = 0, total = 0;
    legs.forEach(l => { l.s = t; t += l.w / sum * JEND; l.e = t; l.k0 = total; total += l.km; });
    legs[legs.length - 1].e = JEND;
    const air = legs.reduce((s, l) => s + (l.m === 'plane' ? l.km : 0), 0), tripEnd = trips.map((_, i) => Math.max(...legs.filter(l => l.trip === i).map(l => l.e))), tripStart = trips.map((_, i) => Math.min(...legs.filter(l => l.trip === i && l.m !== 'link').map(l => l.s)));
    const at = time => { let i = 0, hi = legs.length - 1; while (i < hi) { const m = (i + hi) >> 1; time >= legs[m].e ? i = m + 1 : hi = m; } const l = legs[i]; let u = clamp((time - l.s) / (l.e - l.s), 0, 1); return [i, .6 * u + .4 * u * u * (3 - 2 * u)]; };
    const seg = (l, u) => { let a = 0, b = l.c.length - 1; while (b - a > 1) { const m = (a + b) >> 1; l.c[m] <= u ? a = m : b = m; } return [a, (u - l.c[a]) / (l.c[b] - l.c[a] || 1)]; };
    const pos = ([i, u]) => { const l = legs[i], [a, r] = seg(l, u), P = l.p[a], Q = l.p[a + 1]; return [P[0] + (Q[0] - P[0]) * r, P[1] + (Q[1] - P[1]) * r]; };
    const ST = [], DOT = []; for (let f = 0; f < N; f++) { ST.push(at(f / FPS)); DOT.push(pos(ST[f])); }

    // ----- one continuous camera move
    const fit = pts => { let a = 9, b = 9, c = -9, d = -9; pts.forEach(p => { a = Math.min(a, p[0]); c = Math.max(c, p[0]); b = Math.min(b, p[1]); d = Math.max(d, p[1]); }); const z = Math.min(860 / Math.max(c - a, 1e-6), 760 / Math.max(d - b, 1e-6), 60000); return { x: (a + c) / 2, y: (b + d) / 2 + 10 / z, z: Math.log(z) }; };
    let lz = []; for (let f = 0; f < N; f++) {
      let a = 9, b = 9, c = -9, d = -9; for (let i = 0; i < 28; i++) { const p = pos(at(Math.max(0, (f - 13 + i * 26 / 27) / FPS))); a = Math.min(a, p[0]); c = Math.max(c, p[0]); b = Math.min(b, p[1]); d = Math.max(d, p[1]); }
      lz.push(Math.log(Math.min(W * .62 / Math.max(c - a, 1e-9), H * .36 / Math.max(d - b, 1e-9), 75000)));
    }
    lz = blur(lz, 11); const cx = blur(DOT.map(p => p[0]), 8), cy = blur(DOT.map(p => p[1]), 8);
    for (let n = 0; n < 12; n++) {
      let worst = 0; const fix = new Float64Array(N);
      for (let f = 0; f < N; f++) { const z = Math.exp(lz[f]), o = Math.max(Math.abs(DOT[f][0] - cx[f]) * z / 330, Math.abs(DOT[f][1] - cy[f]) * z / 400); worst = Math.max(worst, o); fix[f] = lz[f] - Math.log(Math.max(o, 1)) * 1.3; }
      if (worst <= 1) break; lz = blur(fix, 4);
    }
    const everything = legs.flatMap(l => l.p.filter((_, i) => i % 3 === 0 || i === l.p.length - 1)), home = legs[legs.length - 1].b;
    const G = fit(everything), nearSet = everything.filter(p => Math.hypot(p[0] - DOT[N - 1][0], p[1] - DOT[N - 1][1]) < .062), I = fit(nearSet.length > 3 ? nearSet : everything), two = I.z - G.z > 1.0;
    const CAM = []; const zi = Math.exp(I.z), zg = Math.exp(G.z);
    for (let f = 0; f < N; f++) {
      const tt = f / FPS - JEND, A = two ? I : G, k1 = ease((tt + .6 * k) / (two ? 1.7 * k : 2.4 * k)), k2 = two ? ease((tt - 1.5 * k) / (1.7 * k)) : 0;
      let z = lz[f] * (1 - k1) + A.z * k1, x = cx[f] * (1 - k1) + A.x * k1, y = cy[f] * (1 - k1) + A.y * k1;
      if (k2 > 0) { const z2 = z * (1 - k2) + G.z * k2, m = clamp((1 / Math.exp(z2) - 1 / zi) / (1 / zg - 1 / zi), 0, 1); x += (G.x - x) * m; y += (G.y - y) * m; z = z2; }
      CAM.push([x, y, Math.exp(z)]);
    }

    // ----- labels: placed for every frame, then faded so nothing pops
    const names = [...new Set(legs.flatMap(l => [l.a, l.b]))], P = names.map(n => merc(...places[n])), reach = {};
    legs.forEach((l, i) => { if (!(l.a in reach)) reach[l.a] = i ? l.s : 0; if (!(l.b in reach)) reach[l.b] = l.e - .22; });
    const meas = document.createElement('canvas').getContext('2d'); meas.font = `700 40px ${T.font}, sans-serif`; const wide = names.map(n => meas.measureText(label(n)).width);
    meas.font = `500 24px ${T.font}, sans-serif`; const near = map.towns.filter(c => P.every(p => Math.hypot(p[0] - c.p[0], p[1] - c.p[1]) > .0022)), wideC = near.map(c => meas.measureText(c.n).width);
    const hp = places[home], order = names.slice().sort((a, b) => (b === home) - (a === home) || km(places[b], hp) - km(places[a], hp));
    const now = trips.map((_, i) => new Set(legs.filter(l => l.trip === i).flatMap(l => [l.a, l.b])));
    const LA = names.map(() => new Float64Array(N)), LS = names.map(() => new Float64Array(N)), LB = new Map();
    for (let f = 0; f < N; f++) {
      const [x, y, z] = CAM[f], sx = p => (p[0] - x) * z + W / 2, sy = p => (p[1] - y) * z + CY, l = legs[ST[f][0]], end = f / FPS > JEND, d = [sx(DOT[f]), sy(DOT[f])];
      const box = end ? [] : [[d[0] - 20, d[1] - 20, d[0] + 20, d[1] + 20], [d[0] - 36, d[1] - 108, d[0] + 36, d[1] - 36]], ok = b => box.every(c => b[2] < c[0] || b[0] > c[2] || b[3] < c[1] || b[1] > c[3]);
      const rank = n => n === l.b ? 0 : n === l.a ? 1 : now[l.trip].has(n) ? 2 : 3, list = end ? order : order.slice().sort((a, b) => rank(a) - rank(b));
      for (const n of list) {
        const i = names.indexOf(n), X = sx(P[i]), Y = sy(P[i]), r = rank(n); if (f / FPS < reach[n] || X < 20 || X > W - 20 || Y < 600 || Y > 1370 || (!end && r === 3 && z < 9000)) continue;
        const x0 = X + 16 + wide[i] < W - 24 ? X + 16 : X - 16 - wide[i], b = [x0 - 6, Y - 27, x0 + wide[i] + 6, Y + 27];
        if (ok(b) || (r === 0 && !end)) { LA[i][f] = r < 3 || end ? 1 : .55; LS[i][f] = x0 - X; box.push(b); }
      }
      if (z > 9000 && !end) near.forEach((c, i) => {
        const X = sx(c.p), Y = sy(c.p); if (X < 30 || X > W - wideC[i] - 20 || Y < 620 || Y > 1370) return;
        const b = [X + 4, Y - 18, X + 12 + wideC[i], Y + 18]; if (ok(b)) { if (!LB.has(i)) LB.set(i, new Float64Array(N)); LB.get(i)[f] = .8; box.push(b); }
      });
    }
    LS.forEach((a, i) => { let s = 0; for (let f = 0; f < N; f++) { if (a[f]) s = a[f]; a[f] = s || 16; } LS[i] = blur(a, 2); LA[i] = blur(LA[i], 2.2); });
    LB.forEach((v, i) => LB.set(i, blur(v, 3)));

    // ----- painting
    let ctx, S;
    const path = q => { ctx.beginPath(); q.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); };
    const stroke = (w, c) => { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); };
    const spaced = (s, x, y, gap) => { const w = [...s].map(c => ctx.measureText(c).width + gap), all = w.reduce((a, b) => a + b, 0) - gap; ctx.textAlign = 'left'; x -= all / 2; [...s].forEach((c, i) => { ctx.fillText(c, x, y); x += w[i]; }); };
    const haloText = (s, x, y, w) => { ctx.lineJoin = 'round'; ctx.strokeStyle = css(T.halo, .75); ctx.lineWidth = w; ctx.strokeText(s, x, y); ctx.fillText(s, x, y); };
    function layer(name, lod, view, z, fill, line, lw) {
      const [x, y] = view, a = x - W / 2 / z, c = x + W / 2 / z, b = y - CY / z, d = y + (H - CY) / z;
      ctx.save(); ctx.translate(W / 2 - x * z, CY - y * z); ctx.scale(z, z); if (fill) ctx.fillStyle = fill; if (line) { ctx.strokeStyle = line; ctx.lineWidth = lw / z; }
      for (const r of map.L[name][Math.min(lod, map.L[name].length - 1)]) if (r.a < c && r.c > a && r.b < d && r.d > b) { if (fill) ctx.fill(r.path); if (line) ctx.stroke(r.path); }
      ctx.restore();
    }
    function icon(kind, ang, col, x, y) {
      ctx.save(); ctx.translate(x, y); ctx.beginPath(); ctx.arc(0, 0, 34, 0, TAU); ctx.fillStyle = css(T.badge, .96); ctx.fill(); stroke(4, css(col)); const w = css(T.ink), k = css(T.badge); ctx.fillStyle = w;
      const rr = (a, b, c, d, r) => { ctx.beginPath(); ctx.moveTo(a + r, b); ctx.arcTo(a + c, b, a + c, b + d, r); ctx.arcTo(a + c, b + d, a, b + d, r); ctx.arcTo(a, b + d, a, b, r); ctx.arcTo(a, b, a + c, b, r); ctx.closePath(); ctx.fill(); };
      const ring = (a, b, r) => { ctx.beginPath(); ctx.arc(a, b, r, 0, TAU); ctx.fill(); };
      if (kind === 'plane') { ctx.rotate(ang); const p = [[21, 0], [17, 3], [6, 3.6], [-5, 18], [-9, 18], [-4, 3.6], [-12, 3], [-16, 8], [-19, 8], [-17, 0]]; path(p.concat(p.map(q => [q[0], -q[1]]).reverse())); ctx.fill(); }
      else if (kind === 'train') { rr(-12, -17, 24, 28, 6); ctx.fillStyle = k; rr(-8, -12, 16, 10, 2); ring(-6, 5, 2.6); ring(6, 5, 2.6); path([[-8, 12], [-13, 19]]); stroke(3, w); path([[8, 12], [13, 19]]); stroke(3, w); }
      else if (kind === 'bus') { rr(-19, -13, 38, 23, 5); ctx.fillStyle = k; for (const a of [-15, -5, 5]) rr(a, -9, 8, 8, 1.5); ctx.fillStyle = w; for (const a of [-10, 10]) { ctx.fillStyle = k; ring(a, 10, 6); ctx.fillStyle = w; ring(a, 10, 4); } }
      else if (kind === 'bike') { for (const a of [-12, 12]) { ctx.beginPath(); ctx.arc(a, 6, 7, 0, TAU); stroke(3.4, w); } path([[-12, 6], [-3, -5], [7, -5], [12, 6]]); stroke(4, w); path([[-3, -5], [1, 6], [7, -5], [4, -13], [10, -14]]); stroke(3.4, w); path([[-10, -7], [-2, -7]]); stroke(4.5, w); }
      else if (kind === 'boat') { path([[-18, 4], [18, 4], [12, 13], [-12, 13]]); ctx.fill(); path([[-1, 1], [-1, -17], [13, 1]]); ctx.fill(); path([[-4, 1], [-4, -11], [-13, 1]]); ctx.fill(); }
      else { path([[-13, -2], [-8, -12], [8, -12], [13, -2]]); ctx.fill(); rr(-19, -3, 38, 11, 4); ctx.fillStyle = k; path([[-9, -3], [-6, -9], [6, -9], [9, -3]]); ctx.fill(); for (const a of [-10, 10]) { ctx.fillStyle = k; ring(a, 9, 6.4); ctx.fillStyle = w; ring(a, 9, 4.2); } }
      ctx.restore();
    }
    const colour = i => T.col[i % T.col.length];
    const stats = [[String(trips.length), trips.length === 1 ? 'TRIP' : 'TRIPS'], [String(names.length), 'PLACES'], air > 0 ? [Math.round(air).toLocaleString('en-IN'), 'KM BY AIR'] : [Math.max(...trips.map(t => t.legs.reduce((s, l) => s + l.km, 0))).toLocaleString('en-IN'), 'KM LONGEST TRIP']];
    const pillText = trips.map(t => { const n = [t.legs[0].a, ...t.legs.map(l => l.b)], u = n.filter((x, i) => n.indexOf(x) === i).map(x => label(x).toUpperCase()); return u.length > 3 ? `${u[0]} → ${farName(t).toUpperCase()}` : u.join(' → '); });
    function farName(t) { const a = places[t.legs[0].a]; return label(t.legs.map(l => l.b).sort((x, y) => km(places[y], a) - km(places[x], a))[0]); }

    function draw(c2, f, scale) {
      ctx = c2; S = scale; f = clamp(f, 0, N - 1); const time = f / FPS, [x, y, z] = CAM[f], [i, u] = ST[f], l = legs[i], ti = l.trip, end = time >= JEND, col = colour(ti), sc = p => [(p[0] - x) * z + W / 2, (p[1] - y) * z + CY];
      ctx.setTransform(S, 0, 0, S, 0, 0); ctx.globalAlpha = 1; ctx.lineCap = ctx.lineJoin = 'round'; ctx.textBaseline = 'middle';
      ctx.fillStyle = css(T.sea); ctx.fillRect(0, 0, W, H);
      const lod = z < 7000 ? 0 : 1, k = clamp((Math.log(z) - Math.log(6000)) / 1.2, 0, 1);
      layer('c', lod, CAM[f], z, css(T.land)); layer('l', lod, CAM[f], z, css(T.sea));
      if (k > 0) { layer('r', 0, CAM[f], z, null, css(mix(T.land, T.road, k)), 1.4); layer('s', 0, CAM[f], z, null, css(mix(T.land, T.state, k)), 1.4); }
      layer('c', lod, CAM[f], z, null, css(T.line), z < 9000 ? 1.2 : 2);
      // routes so far
      for (let n = 0; n <= i; n++) {
        const g = legs[n], cur = g.trip === ti && !end, o = offset[g.trip] * ease((time - tripEnd[g.trip]) / .8);
        let p = g.p; if (n === i && u < 1) p = p.slice(0, seg(g, u)[0] + 1).concat([DOT[f]]);
        const q = p.map(v => { const s = sc(v); return [s[0] + o, s[1] + o]; }); let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const v of q) { a = Math.min(a, v[0]); c = Math.max(c, v[0]); b = Math.min(b, v[1]); d = Math.max(d, v[1]); }
        if (c < -50 || a > W + 50 || d < -50 || b > H + 50) continue;
        path(q);
        if (g.m === 'link') { ctx.setLineDash([2, 12]); stroke(4, css(T.soft, cur ? .8 : .3)); ctx.setLineDash([]); continue; }
        const lit = cur ? 1 : end ? .92 : T.past, gc = colour(g.trip), width = cur ? 7 : z < 4500 ? 3.4 : 4.4;
        if (T.glow) { ctx.globalCompositeOperation = 'lighter'; if (cur) { stroke(46, css(gc, .06)); stroke(30, css(gc, .09)); } stroke(width + 12, css(gc, cur ? .2 : .1)); ctx.globalCompositeOperation = 'source-over'; stroke(width, css(mix(T.land, gc, lit))); }
        else { stroke(width + (cur ? 6 : 3), css(T.halo, cur ? .9 : .6)); if (T.dash) ctx.setLineDash([width * 2.6, width * 2]); stroke(width, css(mix(T.land, gc, lit))); ctx.setLineDash([]); }
      }
      const d = sc(DOT[f]), beat = .5 + .5 * Math.sin(time * TAU * 1.5);
      for (let n = 6; n > 0; n--) if (f - n >= 0) { path([sc(DOT[f - n]), sc(DOT[f - n + 1])]); stroke(7, css(mix(col, T.dotCore, 1 - n / 7), T.glow ? 1 : .8)); }
      // places
      LB.forEach((v, n) => { if (v[f] < .02) return; const p = sc(near[n].p); ctx.globalAlpha = v[f]; ctx.fillStyle = css(T.town); ctx.beginPath(); ctx.arc(p[0], p[1], 3, 0, TAU); ctx.fill(); ctx.font = `500 24px ${T.font}, sans-serif`; ctx.textAlign = 'left'; haloText(near[n].n, p[0] + 9, p[1] + 1, 5); ctx.globalAlpha = 1; });
      names.forEach((n, j) => { if (time < reach[n]) return; const p = sc(P[j]); if (p[0] < -20 || p[0] > W + 20) return; const r = z < 4500 ? 4 : 7.5; ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, TAU); ctx.fillStyle = css(T.glow ? T.land : T.halo); ctx.fill(); stroke(z < 4500 ? 2 : 3, css(T.ink)); });
      // the dot
      const R = T.glow ? 92 + 10 * beat : 44 + 6 * beat, gr = ctx.createRadialGradient(d[0], d[1], 4, d[0], d[1], R); gr.addColorStop(0, css(mix(col, T.dotCore, T.glow ? .55 : 0), T.glow ? .95 : .55)); gr.addColorStop(.28, css(col, T.glow ? .55 : .32)); gr.addColorStop(1, css(col, 0));
      ctx.globalCompositeOperation = T.glow ? 'lighter' : 'source-over'; ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(d[0], d[1], R, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
      ctx.beginPath(); ctx.arc(d[0], d[1], 13 + 1.5 * beat, 0, TAU); ctx.fillStyle = css(T.dotCore); ctx.fill(); if (!T.glow) stroke(5, css(col));
      // readable ground behind the figures
      let g = ctx.createLinearGradient(0, 420, 0, 720); g.addColorStop(0, css(T.shade, T.shadeA)); g.addColorStop(1, css(T.shade, 0)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, 720);
      g = ctx.createLinearGradient(0, 1480, 0, 1810); g.addColorStop(0, css(T.shade, 0)); g.addColorStop(1, css(T.shade, .55)); ctx.fillStyle = g; ctx.fillRect(0, 1480, W, 440);
      ctx.font = `700 40px ${T.font}, sans-serif`; ctx.textAlign = 'left';
      names.forEach((n, j) => { const a = LA[j][f]; if (a < .02) return; const p = sc(P[j]); ctx.globalAlpha = a; ctx.fillStyle = css(T.ink); haloText(label(n), p[0] + LS[j][f], p[1] + 2, 9); }); ctx.globalAlpha = 1;
      const ia = 1 - ease((time - JEND) / .5);
      if (opts.icons && ia > 0 && l.m !== 'link') { const h = DOT[Math.min(N - 1, f + 2)], b = DOT[Math.max(0, f - 2)]; ctx.globalAlpha = ia; icon(l.m, Math.atan2(h[1] - b[1], h[0] - b[0]), col, d[0], d[1] - 72); ctx.globalAlpha = 1; }
      // headline figures
      ctx.fillStyle = css(T.soft); ctx.font = `700 34px ${T.font}, sans-serif`; let size = 34; const ttl = (opts.title || '').toUpperCase(); while (size > 20 && ctx.measureText(ttl).width + ttl.length * 7 > 960) { size -= 2; ctx.font = `700 ${size}px ${T.font}, sans-serif`; } spaced(ttl, W / 2, 250, 7);
      let dy = 340;
      if (opts.km) {
        const s = Math.round(end ? total : l.k0 + l.km * u).toLocaleString('en-IN'); ctx.font = `400 62px ${T.big}, Impact, sans-serif`; const kw = ctx.measureText('KM').width; ctx.font = `400 150px ${T.big}, Impact, sans-serif`;
        const dw = Math.max(...[...'0123456789'].map(c => ctx.measureText(c).width)), cw = ctx.measureText(',').width, all = [...s].reduce((a, c) => a + (c === ',' ? cw : dw), 0) + 14 + kw; let X = (W - all) / 2; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center'; ctx.fillStyle = css(T.ink);
        for (const c of s) { const w = c === ',' ? cw : dw; ctx.fillText(c, X + w / 2, 442); X += w; }
        ctx.textAlign = 'left'; ctx.font = `400 62px ${T.big}, Impact, sans-serif`; ctx.fillStyle = css(end ? T.ink : col); ctx.fillText('KM', X + 14, 442); ctx.textBaseline = 'middle'; dy = 515;
      }
      if (opts.dates) { ctx.fillStyle = css(T.ink); ctx.font = `600 42px ${T.font}, sans-serif`; spaced(time > JEND + 1.5 * k ? opts.range.toUpperCase() : day(l.t0 + (l.t1 - l.t0) * u), W / 2, dy, 3); }
      const pa = ease((time - tripStart[ti]) / .18 + (ti === 0 ? 1 : 0)) * (1 - ease((time - JEND - .2) / .5));
      if (pa > 0) { ctx.globalAlpha = pa; ctx.font = `800 33px ${T.font}, sans-serif`; const w = Math.min(900, ctx.measureText(pillText[ti]).width + 60), X = (W - w) / 2, Y = 1432; ctx.fillStyle = css(col); ctx.beginPath(); ctx.arc(X + 34, Y + 34, 34, Math.PI / 2, Math.PI * 1.5); ctx.arc(X + w - 34, Y + 34, 34, -Math.PI / 2, Math.PI / 2); ctx.fill(); ctx.fillStyle = T.glow ? '#0a0c1a' : '#fff'; ctx.textAlign = 'center'; ctx.fillText(pillText[ti], W / 2, Y + 36, 840); ctx.globalAlpha = 1; }
      const ea = opts.end ? ease((time - JEND - 2.2 * k) / (.7 * k)) : 0;
      if (ea > 0) { ctx.globalAlpha = ea; ctx.textAlign = 'center';
        if (!T.glow) { g = ctx.createLinearGradient(0, 1270, 0, 1370); g.addColorStop(0, css(T.shade, 0)); g.addColorStop(1, css(T.shade, .85)); ctx.fillStyle = g; ctx.fillRect(0, 1270, W, 650); }
        stats.forEach(([v, t2], n) => { const X = [200, 470, 800][n], Y = 24 * (1 - ea); ctx.fillStyle = css(T.ink); ctx.font = `400 104px ${T.big}, Impact, sans-serif`; haloText(v, X, 1425 + Y, 12); ctx.fillStyle = css(T.soft); ctx.font = `700 28px ${T.font}, sans-serif`; spaced(t2, X, 1505 + Y, 3); ctx.textAlign = 'center'; }); ctx.globalAlpha = 1; }
    }
    return { N, FPS, len: opts.len, draw, total, air, places: names.length, trips: trips.length, legs, jend: JEND, k, perTrip: JEND / trips.length, events: legs.map(l => ({ m: l.m, s: l.s, e: l.e })) };
  }
  // A still map of every route, for the top of the page. box is where the routes should sit.
  function poster(ctx, w, h, film, map, box, tag) {
    const T = THEMES.neon, pts = film.legs.flatMap(l => l.p); let a = 9, b = 9, c = -9, d = -9; for (const p of pts) { a = Math.min(a, p[0]); c = Math.max(c, p[0]); b = Math.min(b, p[1]); d = Math.max(d, p[1]); }
    const z = Math.min(box.w / Math.max(c - a, 1e-6), box.h / Math.max(d - b, 1e-6), 45000), ox = box.x + box.w / 2 - (a + c) / 2 * z, oy = box.y + box.h / 2 - (b + d) / 2 * z, u = ctx.getTransform().a, lod = z < 7000 ? 0 : 1;
    ctx.fillStyle = css(T.sea); ctx.fillRect(0, 0, w, h); ctx.lineJoin = ctx.lineCap = 'round';
    const see = r => r.a * z + ox < w && r.c * z + ox > 0 && r.b * z + oy < h && r.d * z + oy > 0;
    ctx.save(); ctx.translate(ox, oy); ctx.scale(z, z);
    for (const [n, fill] of [['c', T.land], ['l', T.sea]]) { ctx.fillStyle = css(fill); for (const r of map.L[n][lod]) if (see(r)) ctx.fill(r.path); }
    if (z > 7000) { ctx.strokeStyle = css(T.state, .8); ctx.lineWidth = .8 / z; for (const r of map.L.s[0]) if (see(r)) ctx.stroke(r.path); }
    ctx.strokeStyle = css(T.line, .8); ctx.lineWidth = 1 / z; for (const r of map.L.c[lod]) if (see(r)) ctx.stroke(r.path); ctx.restore();
    const at = p => [p[0] * z + ox, p[1] * z + oy];
    for (const l of film.legs) { if (l.m === 'link') continue; ctx.beginPath(); l.p.forEach((p, i) => { const q = at(p); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); const col = mix(T.col[l.trip % T.col.length], [150, 152, 176], .5); ctx.globalCompositeOperation = 'lighter'; /* softer than the video, to match Footnotes */ for (const [lw, al] of z < 2500 && l.km < 2500 ? [[4, .1]] : [[14, .07], [7, .16]]) { ctx.lineWidth = lw; ctx.strokeStyle = css(col, al); ctx.stroke(); } ctx.globalCompositeOperation = 'source-over'; ctx.lineWidth = z < 2500 && l.km < 2500 ? 1.3 : 2; ctx.strokeStyle = css(col); ctx.stroke(); }
    const boxes = [], list = tag(); ctx.font = '600 14px Inter, sans-serif'; ctx.textBaseline = 'middle'; ctx.lineWidth = 4; ctx.strokeStyle = css(T.halo, .8); ctx.fillStyle = '#fff';
    for (const t of list) { const q = at(merc(t.p[0], t.p[1])); ctx.beginPath(); ctx.arc(q[0], q[1], z < 2500 ? 1.7 : 3, 0, TAU); ctx.fill(); const tw = ctx.measureText(t.n).width, x = q[0] + 8 + tw < w - 8 ? q[0] + 8 : q[0] - 8 - tw, k = [x - 4, q[1] - 11, x + tw + 4, q[1] + 11]; if (k[0] < 4 || k[1] < box.y - 20 || boxes.some(e => k[2] > e[0] && k[0] < e[2] && k[3] > e[1] && k[1] < e[3])) continue; boxes.push(k); ctx.strokeText(t.n, x, q[1] + 1); ctx.fillText(t.n, x, q[1] + 1); }
  }
  window.Film = { poster, makeFilm, loadMap, THEMES, km, MONTH, W, H, FPS };
}
