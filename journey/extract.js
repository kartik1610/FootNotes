// Turns a Google Maps Timeline export into a list of town-to-town trips.
// Runs in a Web Worker for imported files, and in Node to prepare the built-in data.
// What leaves this file: town names, town-centre coordinates, dates and thinned road shapes.
// Home, work, addresses and movement inside a town are dropped here.
(function (root) {
  const RAD = Math.PI / 180;
  const dist = (a, b) => {
    const p = a[0] * RAD, q = b[0] * RAD;
    const h = Math.sin((q - p) / 2) ** 2 + Math.cos(p) * Math.cos(q) * Math.sin((b[1] - a[1]) * RAD / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
  };
  const ll = v => {
    if (!v) return null;
    if (typeof v === 'object') v = v.latLng || v.point;
    if (typeof v !== 'string') return null;
    const m = v.replace('geo:', '').split(',').map(parseFloat);
    return m.length === 2 && isFinite(m[0]) && isFinite(m[1]) ? m : null;
  };
  // wall-clock time where the person was, kept as "minutes since 1970, local"
  const local = s => { const m = /^(\d+)-(\d+)-(\d+)T(\d+):(\d+)/.exec(s); return Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5]) / 60000; };

  function namer(towns) {
    const grid = new Map(), key = (a, b) => a * 1000 + b;
    towns.forEach(t => { const k = key(Math.floor(t[1]), Math.floor(t[2])); (grid.get(k) || grid.set(k, []).get(k)).push(t); });
    const memo = new Map();
    return p => {
      const mk = p[0].toFixed(2) + p[1].toFixed(2);
      if (memo.has(mk)) return memo.get(mk);
      if (p[0] > 14.9 && p[0] < 15.8 && p[1] > 73.65 && p[1] < 74.3) return { n: 'Goa', p: [15.491, 73.828], c: 'IN-33' };
      let big = null, near = null, nd = 1e9, spot = null, sd = 10;
      const la = Math.floor(p[0]), lo = Math.floor(p[1]);
      for (let i = la - 1; i <= la + 1; i++) for (let j = lo - 1; j <= lo + 1; j++) for (const t of grid.get(key(i, j)) || []) {
        const d = dist(p, [t[1], t[2]]);
        if (t[3] < 0) { if (d < sd) { sd = d; spot = t; } continue; }
        if (d < Math.min(34, 3 + 0.5 * Math.sqrt(t[3])) && (!big || t[3] > big[3])) big = t;
        if (d < nd) { nd = d; near = t; }
      }
      const t = spot || big || near, r = t ? { n: t[0], p: [t[1], t[2]], c: t[4] } : { n: p[0].toFixed(1) + ', ' + p[1].toFixed(1), p: [+p[0].toFixed(1), +p[1].toFixed(1)] };
      memo.set(mk, r); return r;
    };
  }

  function read(data) {
    const segs = Array.isArray(data) ? data : data && data.semanticSegments;
    if (!Array.isArray(segs) || !segs.length) throw new Error('format');
    const pts = [], acts = [], stays = [], priv = [];
    for (const s of segs) {
      if (!s.startTime) continue;
      const t0 = Date.parse(s.startTime) / 60000, t1 = Date.parse(s.endTime) / 60000, shift = local(s.startTime) - t0;
      if (s.timelinePath) for (const q of s.timelinePath) {
        const p = ll(q.point); if (!p) continue;
        const t = q.time ? Date.parse(q.time) / 60000 : t0 + (+q.durationMinutesOffsetFromStartTime || 0);
        pts.push({ t, p, z: shift, w: 0 });
      } else if (s.visit) {
        const c = s.visit.topCandidate || {}, p = ll(c.placeLocation); if (!p) continue;
        const e = Math.min(t1, t0 + 60 * 24 * 20);
        pts.push({ t: t0, p, z: shift, w: 1 }, { t: e, p, z: shift, w: 1 });
        stays.push({ t0, t1: e, p });
        if (/home|work/i.test(c.semanticType || '')) priv.push(p);
      } else if (s.activity) {
        const a = ll(s.activity.start), b = ll(s.activity.end); if (!a || !b) continue;
        const m = ((s.activity.topCandidate || {}).type || '').toUpperCase().replace(/ /g, '_');
        acts.push({ t0, t1, a, b, m, km: dist(a, b) });
        pts.push({ t: t0, p: a, z: shift, w: 0 }, { t: t1, p: b, z: shift, w: 0 });
      }
    }
    pts.sort((x, y) => x.t - y.t);
    acts.sort((x, y) => x.t0 - y.t0);
    return { pts, acts, stays, priv };
  }

  // Drop ghost locations: runs of points nobody could have reached in the time available.
  function clean(pts) {
    const bad = (a, b) => { const d = dist(a.p, b.p); return d > 40 && d / Math.max((b.t - a.t) / 60, 0.05) > 950; };
    let runs = [], cur = [];
    for (const p of pts) { if (cur.length && bad(cur[cur.length - 1], p)) { runs.push(cur); cur = []; } cur.push(p); }
    if (cur.length) runs.push(cur);
    const span = r => r[r.length - 1].t - r[0].t + r.length * 2;
    for (let guard = 0; guard < 20000 && runs.length > 1; guard++) {
      let k = -1, best = 1e18;
      for (let i = 0; i < runs.length; i++) {
        const l = i > 0 && bad(runs[i - 1][runs[i - 1].length - 1], runs[i][0]), r = i < runs.length - 1 && bad(runs[i][runs[i].length - 1], runs[i + 1][0]);
        if ((l || r) && span(runs[i]) < best) { best = span(runs[i]); k = i; }
      }
      if (k < 0) break;
      if (best > 600) { // two long, believable stretches: trim the stray points where they meet, never drop either
        const j = k > 0 && bad(runs[k - 1][runs[k - 1].length - 1], runs[k][0]) ? k : k + 1, A = runs[j - 1].slice(), B = runs[j].slice();
        let cut = 0; for (let n = 1; n < 30 && !cut; n++) for (let x = 0; x <= n; x++) if (A.length - x > 0 && B.length - (n - x) > 0 && !bad(A[A.length - 1 - x], B[n - x])) { A.length -= x; B.splice(0, n - x); cut = 1; break; }
        runs[j - 1] = A.concat(B); runs.splice(j, 1); continue;
      }
      runs.splice(k, 1);
      if (k > 0 && k < runs.length && !bad(runs[k - 1][runs[k - 1].length - 1], runs[k][0])) { runs[k - 1] = runs[k - 1].concat(runs[k]); runs.splice(k, 1); }
    }
    let out = [].concat(...runs);
    // single spikes: out and straight back
    for (let pass = 0; pass < 3; pass++) out = out.filter((q, i) => {
      if (!i || i === out.length - 1 || q.w) return true;
      const a = out[i - 1], b = out[i + 1], d = dist(a.p, q.p), e = dist(q.p, b.p);
      return !(d + e > 2.4 * dist(a.p, b.p) + 8 && (d + e) / Math.max((b.t - a.t) / 60, 0.05) > 160);
    });
    return out;
  }

  function thin(p, tol) { // Douglas-Peucker, tolerance in degrees
    if (p.length < 3) return p;
    const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const st = [[0, p.length - 1]];
    while (st.length) {
      const [a, b] = st.pop(); let m = 0, k = -1; const A = p[a], B = p[b], dx = B[1] - A[1], dy = B[0] - A[0], L = dx * dx + dy * dy;
      for (let i = a + 1; i < b; i++) {
        const u = L ? Math.max(0, Math.min(1, ((p[i][1] - A[1]) * dx + (p[i][0] - A[0]) * dy) / L)) : 0;
        const d = Math.hypot(p[i][1] - A[1] - u * dx, p[i][0] - A[0] - u * dy); if (d > m) { m = d; k = i; }
      }
      if (m > tol) { keep[k] = 1; st.push([a, k], [k, b]); }
    }
    return p.filter((_, i) => keep[i]);
  }

  function extract(data, towns, opt) {
    const MIN = (opt && opt.minKm) || 30, say = (opt && opt.progress) || (() => {});
    const { pts: rawPts, acts, stays, priv } = read(data); say('Removing GPS errors');
    const pts = clean(rawPts), name = namer(towns);
    if (pts.length < 2) throw new Error('empty');
    say('Finding your trips');
    const idx = t => { let a = 0, b = pts.length; while (a < b) { const m = (a + b) >> 1; pts[m].t < t ? a = m + 1 : b = m; } return a; };
    // flights: Google's own label when the speed agrees, or a jump too fast for the ground
    const fl = [];
    for (const a of acts) {
      const h = (a.t1 - a.t0) / 60, v = a.km / Math.max(h, .1);
      if (!(a.km > 120 && v < 1000 && ((a.m === 'FLYING' && v > 30) || v > 170))) continue;
      const i = idx(a.t0), j = Math.min(pts.length - 1, idx(a.t1));
      if (pts[i] && dist(pts[i].p, a.a) < 60 && dist(pts[j].p, a.b) < 60) fl.push({ i, j });
    }
    for (let i = 1; i < pts.length; i++) {
      const d = dist(pts[i - 1].p, pts[i].p), h = (pts[i].t - pts[i - 1].t) / 60;
      if (d > 150 && d / Math.max(h, .05) > 170 || d > 2500) if (!fl.some(f => i - 1 < f.j && i > f.i)) fl.push({ i: i - 1, j: i });
    }
    fl.sort((a, b) => a.i - b.i);
    // stops: 2.5 hours or more within one town, plus both ends of every flight
    const st = [];
    let i = 0;
    while (i < pts.length) {
      let j = i; while (j + 1 < pts.length && dist(pts[i].p, pts[j + 1].p) < 16) j++;
      if (pts[j].t - pts[i].t >= 150) { const m = pts.slice(i, j + 1), w = m.filter(q => q.w), u = (w.length ? w : m); let v = null; for (const y of stays) if (y.t0 <= pts[j].t && y.t1 >= pts[i].t && dist(y.p, pts[i].p) < 20 && (!v || y.t1 - y.t0 > v.t1 - v.t0)) v = y; st.push({ i, j, p: v ? v.p : u[u.length >> 1].p }); i = j + 1; } else i++;
    }
    for (const f of fl) { st.push({ i: f.i, j: f.i, p: pts[f.i].p, f: 1 }, { i: f.j, j: f.j, p: pts[f.j].p, f: 1 }); }
    st.sort((a, b) => a.i - b.i || a.j - b.j);
    st.forEach(s => s.o = name(s.p));
    const seq = [];
    for (const s of st) {
      const q = seq[seq.length - 1];
      if (!q) { seq.push(s); continue; }
      if (s.i < q.j) { if (s.j > q.j) q.j = s.j; if (q.o.n === s.o.n || dist(q.o.p, s.o.p) < MIN) continue; }
      let far = 0, fi = -1; for (let k = q.j; k <= s.i; k++) { const d = Math.min(dist(q.o.p, pts[k].p), dist(s.o.p, pts[k].p)); if (d > far) { far = d; fi = k; } }
      const same = q.o.n === s.o.n || dist(q.o.p, s.o.p) < MIN;
      if (same) {
        if (far >= MIN * 1.15) { const o = name(pts[fi].p); if (o.n !== q.o.n && dist(o.p, q.o.p) >= MIN * .8) { seq.push({ i: fi, j: fi, p: pts[fi].p, o }); seq.push(s); continue; } }
        q.j = Math.max(q.j, s.j); continue;
      }
      seq.push(s);
    }
    // GPS fixes taken in the air are not stops
    const flewQ = (A, B) => fl.some(f => f.i >= A.i && f.j <= B.j && dist(pts[f.i].p, A.p) < 90 && dist(pts[f.j].p, B.p) < 90);
    for (let k = 1; k < seq.length - 1; k++) if (pts[seq[k].j].t - pts[seq[k].i].t < 40 && flewQ(seq[k - 1], seq[k]) && flewQ(seq[k], seq[k + 1])) { fl.push({ i: seq[k - 1].j, j: seq[k + 1].i }); seq.splice(k, 1); k = Math.max(0, k - 2); }
    // where the person lived at the time: long total stays within about four months
    const nights = seq.map(s => (pts[s.j].t - pts[s.i].t) / 1440);
    const base = seq.map((s, k) => { let n = 0; for (let d = -1; d <= 1; d += 2) for (let m = d < 0 ? k : k + 1; m >= 0 && m < seq.length && Math.abs(pts[seq[m].i].t - pts[s.i].t) < 60 * 24 * 120; m += d) if (seq[m].o.n === s.o.n) n += nights[m]; return n >= 21; });
    const hide = priv.concat(stays.filter(s => s.t1 - s.t0 > 240).map(s => s.p));
    const hg = new Map(); hide.forEach(p => { const k = Math.round(p[0] * 50) + ',' + Math.round(p[1] * 50); hg.has(k) || hg.set(k, p); });
    const hidden = [...hg.values()];
    const trips = []; let cur = null;
    const flew = (A, B) => { const D = dist(A.o.p, B.o.p); return D > 2500 || fl.some(f => f.i >= A.i && f.j <= B.j && dist(pts[f.i].p, A.o.p) < 90 && dist(pts[f.j].p, B.o.p) < 90); };
    const NAMES = { IN_PASSENGER_VEHICLE: 'car', IN_TRAIN: 'train', IN_SUBWAY: 'train', IN_TRAM: 'train', IN_BUS: 'bus', MOTORCYCLING: 'bike', IN_FERRY: 'boat', FLYING: 'plane' };
    for (let k = 1; k < seq.length; k++) {
      const A = seq[k - 1], B = seq[k], a = pts[A.j], b = pts[B.i], D = dist(A.o.p, B.o.p);
      const plane = flew(A, B);
      const gap = (b.t - a.t) / 1440;
      let m = 'car', g = [], km = D;
      if (plane) m = 'plane';
      else {
        const tally = {}; for (const x of acts) { if (x.t0 > b.t) break; if (x.t1 >= a.t) { const o = Math.min(x.t1, b.t) - Math.max(x.t0, a.t); if (o > 0 && NAMES[x.m] && x.m !== 'FLYING') tally[NAMES[x.m]] = (tally[NAMES[x.m]] || 0) + x.km; } }
        m = Object.keys(tally).sort((x, y) => tally[y] - tally[x])[0] || 'car';
        const ra = Math.min(26, Math.max(6, D * .22)), rb = ra;
        for (let q = A.j + 1; q < B.i; q++) { const p = pts[q].p; if (dist(p, A.o.p) > ra && dist(p, B.o.p) > rb) g.push(p); }
        let L = [A.o.p, ...g, B.o.p]; km = 0; for (let q = 1; q < L.length; q++) km += dist(L[q - 1], L[q]);
        if (km > D * 3.2 + 80) { g = []; km = D; }
        if (D > 400 && g.length < 3 && m !== 'train' && (D > 600 || (b.t - a.t) / 60 < D / 55)) { m = 'plane'; g = []; km = D; }
        g = thin([A.o.p, ...g, B.o.p], .004).slice(1, -1).filter(p => !hidden.some(h => Math.abs(h[0] - p[0]) < .12 && dist(h, p) < 9.5));
      }
      const leg = { a: A.o.n, b: B.o.n, m, t0: Math.round(a.t + a.z), t1: Math.round(b.t + b.z), km: Math.round(km), g: [].concat(...g.map(p => [Math.round(p[0] * 1000), Math.round(p[1] * 1000)])) };
      if (gap > 12) leg.gap = 1;
      // // nothing recorded for many days: the date of travel is a guess
      if (!cur || base[k - 1] || leg.t0 - cur.legs[cur.legs.length - 1].t1 > 60 * 24 * 25) { cur = { legs: [] }; trips.push(cur); }
      cur.legs.push(leg);
    }
    for (const t of trips) { // a dash across the world and straight back is a wrong fix, not a trip
      const L = t.legs; for (let k = 0; k + 1 < L.length; k++) if (L[k].km > 3000 && L[k + 1].km > 3000 && L[k].a === L[k + 1].b && L[k + 1].t0 - L[k].t1 < 4320) t.odd = 1;
    }
    const places = {}, where = {}; seq.forEach(s => { places[s.o.n] = s.o.p; if (s.o.c) where[s.o.n] = s.o.c; });
    return { trips, places, where, from: Math.round(pts[0].t + pts[0].z), to: Math.round(pts[pts.length - 1].t + pts[pts.length - 1].z) };
  }
  root.TripFinder = { extract, dist, hiddenCount: d => read(d).priv.length };
})(typeof self !== 'undefined' ? self : globalThis);
if (typeof module !== 'undefined') module.exports = globalThis.TripFinder;
