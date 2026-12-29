"use strict"; // keeps every name in this file out of the rest of Footnotes
// The screen: choosing dates, trips and options, previewing, saving.
{
  const $ = id => document.getElementById('j-' + id), el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const KEY = 'travel-videos-1', M = Film.MONTH, DAY = 1440;
  const VEH = { car: 'Car', bike: 'Motorbike', bus: 'Bus', train: 'Train', plane: 'Plane', boat: 'Boat' };
  const J = { from: '2026-01-01', to: '2026-12-31', len: 28, theme: 'neon', min: 50, km: true, dates: true, icons: true, music: true, end: true, title: null, pick: {}, edits: {}, names: {}, extra: {} };
  const FIXED = { len: 28, theme: 'neon', min: 50, km: true, dates: true, icons: true, music: true, end: true, title: null }; // the video always looks the same
  const keep = () => { if (!S.journey) return; const { from, to, pick, edits, names, extra, where } = J; S.journey.prefs = { from, to, pick, edits, names, extra, where }; save(); };

  let DATA = null, MAP = null, TOWNS = null, film = null, sound = null, soundFor = null, frame = 0, playing = false, live = null, result = null, busy = false, stopNow = false, saver = null;
  const mins = s => Date.parse(s + 'T00:00:00Z') / 60000, iso = m => new Date(m * 60000).toISOString().slice(0, 10), D = m => new Date(m * 60000);
  const name = n => J.names[n] || n, place = n => J.extra[n] || DATA.places[n], key = t => 't' + t.legs[0].t0, legsOf = t => J.edits[key(t)] || t.legs;
  const far = t => { const L = legsOf(t), a = place(L[0].a); return Math.max(...L.map(l => Film.km(a, place(l.b)))); };
  const total = t => legsOf(t).reduce((s, l) => s + l.km, 0), start = t => t.legs[0].t0, stop = t => t.legs[t.legs.length - 1].t1;
  const within = () => { const a = mins(J.from), b = mins(J.to) + DAY; return DATA.trips.filter(t => start(t) < b && stop(t) >= a); };
  const chosen = t => key(t) in J.pick ? J.pick[key(t)] : !t.odd && far(t) >= J.min;
  const nf = n => Math.round(n).toLocaleString('en-IN');

  // ---------- words for the period ----------
  function range() {
    const [y1, m1, d1] = J.from.split('-').map(Number), [y2, m2, d2] = J.to.split('-').map(Number), last = new Date(Date.UTC(y2, m2, 0)).getUTCDate(), full = d1 === 1 && d2 === last;
    if (full && m1 === 1 && m2 === 12) return y1 === y2 ? { t: 'Jan – Dec ' + y1, n: String(y1) } : { t: y1 + ' – ' + y2, n: y1 + '–' + y2 };
    const A = M[m1 - 1], B = M[m2 - 1];
    if (full) { const s = y1 !== y2 ? `${A} ${y1} – ${B} ${y2}` : m1 === m2 ? `${A} ${y1}` : `${A} – ${B} ${y1}`; return { t: s, n: s }; }
    const s = y1 !== y2 ? `${d1} ${A} ${y1} – ${d2} ${B} ${y2}` : m1 !== m2 ? `${d1} ${A} – ${d2} ${B} ${y1}` : d1 !== d2 ? `${d1} – ${d2} ${A} ${y1}` : `${d1} ${A} ${y1}`; return { t: s, n: s };
  }
  const autoTitle = () => 'My ' + range().n + ' journey';
  const fileName = () => 'My_Journey_' + range().n.replace(/ – /g, '-').replace(/–/g, '-').replace(/ /g, '_');

  // ---------- period pickers ----------
  function setRange(a, b) { J.from = a; J.to = b; changed(); }
  const monthEnd = (y, m) => `${y}-${String(m).padStart(2, '0')}-${new Date(Date.UTC(y, m, 0)).getUTCDate()}`, monthStart = (y, m) => `${y}-${String(m).padStart(2, '0')}-01`;
  let anchor = null;
  function periods() {
    const byY = {}, y = +J.from.slice(0, 4), byM = Array(12).fill(0), one = J.from.slice(0, 4) === J.to.slice(0, 4);
    DATA.trips.forEach(t => { if (t.odd) return; legsOf(t).forEach(l => { const d = D(l.t0); byY[d.getUTCFullYear()] = (byY[d.getUTCFullYear()] || 0) + l.km; if (d.getUTCFullYear() === y) byM[d.getUTCMonth()] += l.km; }); });
    const ys = Object.keys(byY).map(Number), top = Math.max(...Object.values(byY)), all = []; for (let i = Math.min(...ys); i <= Math.max(...ys); i++) all.push(i);
    $('years').replaceChildren(...all.map(v => { const on = v >= y && v <= +J.to.slice(0, 4), b = el('button', { title: `${nf(byY[v] || 0)} km`, onclick: () => { anchor = null; setRange(v + '-01-01', v + '-12-31'); } }, el('i'), String(v)); b.firstChild.style.height = Math.sqrt((byY[v] || 0) / top) * 38 + 'px'; b.setAttribute('aria-pressed', on); b.disabled = !byY[v]; return b; }));
    const now = $('years').querySelector('[aria-pressed=true]'); if (now) $('years').scrollLeft = now.offsetLeft - $('years').clientWidth / 2;
    const tm = Math.max(...byM, 1);
    $('months').replaceChildren(...M.map((n, i) => { const m = i + 1, s = monthStart(y, m), e = monthEnd(y, m), b = el('button', { title: `${n} ${y}: ${nf(byM[i])} km`, onclick: () => { if (anchor && anchor.y === y && anchor.m !== m) { const a = Math.min(anchor.m, m), z = Math.max(anchor.m, m); anchor = null; setRange(monthStart(y, a), monthEnd(y, z)); } else if (anchor && anchor.m === m) { anchor = null; setRange(y + '-01-01', y + '-12-31'); } else { anchor = { y, m }; setRange(s, e); } } }, el('i'), n); b.firstChild.style.height = Math.sqrt(byM[i] / tm) * 24 + 'px'; b.setAttribute('aria-pressed', one ? s <= J.to && e >= J.from : e >= J.from); return b; }));
    $('from').value = J.from; $('to').value = J.to;
  }
  $('whole').onclick = () => { anchor = null; const y = J.from.slice(0, 4); setRange(y + '-01-01', y + '-12-31'); };
  for (const id of ['from', 'to']) $(id).onchange = () => { const a = $('from').value, b = $('to').value; if (!a || !b) return; anchor = null; a <= b ? setRange(a, b) : setRange(id === 'from' ? a : b, id === 'from' ? a : b); };

  // ---------- trips ----------
  const route = t => { const L = legsOf(t), n = [L[0].a, ...L.map(l => l.b)]; return n.map(name).join(' → '); };
  const span = t => { const a = D(start(t)), b = D(stop(t)), f = (d, y) => `${d.getUTCDate()} ${M[d.getUTCMonth()]}${y ? ' ' + d.getUTCFullYear() : ''}`; return iso(start(t)) === iso(stop(t)) ? f(a, 1) : `${f(a, a.getUTCFullYear() !== b.getUTCFullYear())} to ${f(b, 1)}`; };
  const opened = new Set(); let fixing = null;
  const stopName = l => { const v = TL.find(l.b, iso(l.t1)), text = `${name(l.a)} to ${name(l.b)}`; return v ? el('button', { className: 'lk', textContent: text, title: 'Open on the map', onclick: () => TL.goTo(v) }) : el('span', { textContent: text }); };
  function tripRow(t) {
    const k = key(t), on = chosen(t), why = t.odd ? ' · looks like a GPS error' : t.legs.some(l => l.gap) ? ' · dates are approximate' : '';
    const body = el('div', { className: 'in2' }), row = el('details', { className: 'trip' + (on ? '' : ' off'), open: opened.has(k) }, el('summary', {}, el('span', {}, el('span', { className: 't', textContent: route(t) }), el('span', { className: 's', textContent: span(t) + (on ? '' : ' · not counted') + why })), el('b', { textContent: nf(total(t)) + ' km' }), el('span', { className: 'arrow' })), body);
    const fill = () => body.replaceChildren(fixing === k ? editor(t) : el('ul', { className: 'steps' }, ...legsOf(t).map(l => el('li', {}, el('span', { textContent: VEH[l.m] }), stopName(l), el('span', { textContent: nf(l.km) + ' km' })))), el('div', { className: 'acts' }, el('button', { textContent: fixing === k ? 'Done' : 'Correct this trip', onclick: () => { fixing = fixing === k ? null : k; fill(); } }), el('button', { textContent: on ? 'Leave it out' : 'Count this trip', onclick: () => { J.pick[k] = !on; changed(); } })));
    if (row.open) fill(); row.ontoggle = () => { if (row.open) { opened.add(k); if (!body.firstChild) fill(); } else opened.delete(k); }; return row;
  }
  function tripList() {
    const L = within(), on = L.filter(chosen), off = L.filter(t => !chosen(t)); $('tripHead').textContent = `${on.length} ${on.length === 1 ? 'trip' : 'trips'}`; $('tripSub').textContent = 'Tap to see each one, with dates and stops' + (off.length ? `. ${off.length} more not counted` : '');
    $('trips').replaceChildren(...on.concat(off).map(tripRow)); $('tripBox').hidden = !L.length;
  }

  function editor(t) {
    const k = key(t), box = el('div', { className: 'edit' }), L = () => legsOf(t), put = legs => { J.edits[k] = legs; changed(); };
    const stopRow = (n, i) => { const inp = el('input', { type: 'text', value: name(n), maxLength: 30, onchange: e => { const v = e.target.value.trim(); if (v && v !== n) J.names[n] = v; else delete J.names[n]; changed(); } }); inp.setAttribute('aria-label', 'Place name'); const r = el('div', { className: 'stop' }, inp); if (i > 0 && i < L().length) r.append(el('button', { textContent: 'Remove', onclick: () => { const q = L().slice(), a = q[i - 1], b = q[i]; if (a.a === b.b) q.splice(i - 1, 2); else { const g = a.m === 'plane' && b.m === 'plane' ? [] : a.g.concat(b.g), one = { ...a, b: b.b, t1: b.t1, g }; one.km = Math.round(measure(one)); q.splice(i - 1, 2, one); } if (q.length) put(q); } })); return r; };
    box.append(stopRow(L()[0].a, 0));
    L().forEach((l, i) => {
      const sel = el('select', { onchange: e => { const q = L().slice(), c = { ...l, m: e.target.value }; if (c.m === 'plane') c.g = []; else if (!c.g.length) c.g = (t.legs.find(x => x.a === c.a && x.b === c.b) || c).g; c.km = Math.round(measure(c)); q[i] = c; put(q); } }, ...Object.keys(VEH).map(v => el('option', { value: v, textContent: VEH[v], selected: v === l.m }))); sel.setAttribute('aria-label', `Vehicle from ${name(l.a)} to ${name(l.b)}`);
      const spot = el('div', { className: 'find', hidden: true });
      box.append(el('div', { className: 'leg' }, sel, el('button', { textContent: 'Add a stop', onclick: () => { spot.hidden = !spot.hidden; if (!spot.hidden) finder(spot, p => split(t, i, p, put)); } })), spot, stopRow(l.b, i + 1));
    });
    if (J.edits[k]) box.append(el('button', { textContent: 'Undo changes to this trip', style: 'justify-self:start', onclick: () => { delete J.edits[k]; changed(); } }));
    return box;
  }
  function measure(l) { const p = [place(l.a)]; for (let i = 0; i < l.g.length; i += 2) p.push([l.g[i] / 1000, l.g[i + 1] / 1000]); p.push(place(l.b)); let s = 0; for (let i = 1; i < p.length; i++) s += Film.km(p[i - 1], p[i]); return s; }
  async function finder(box, done) {
    const list = el('ul', { hidden: true }), inp = el('input', { type: 'text', placeholder: 'Type a town' }); inp.setAttribute('aria-label', 'Town to add'); box.replaceChildren(inp, list); inp.focus();
    inp.oninput = () => { if (!TOWNS) return; const q = inp.value.trim().toLowerCase(); const hit = q.length < 2 ? [] : TOWNS.filter(t => t[0].toLowerCase().startsWith(q)).sort((a, b) => (b[3] < 0) - (a[3] < 0) || b[3] - a[3]).slice(0, 6), dup = n => hit.filter(h => h[0] === n).length > 1; list.hidden = !hit.length; list.replaceChildren(...hit.map(h => el('li', {}, el('button', { textContent: h[0] + (dup(h[0]) ? ` (${h[1].toFixed(1)}, ${h[2].toFixed(1)})` : ''), onclick: () => done(h) })))); };
    await towns(); inp.oninput();
  }
  function split(t, i, town, put) {
    let n = town[0]; const p = [town[1], town[2]]; if (place(n) && Film.km(place(n), p) > 40) n += ' (2)'; if (!place(n)) J.extra[n] = p; if (town[4]) (J.where = J.where || {})[n] = town[4];
    const q = legsOf(t).slice(), l = q[i]; if (n === l.a || n === l.b) return; const pts = []; for (let j = 0; j < l.g.length; j += 2) pts.push([l.g[j] / 1000, l.g[j + 1] / 1000]);
    let near = 1e9, at = -1; pts.forEach((v, j) => { const d = Film.km(v, p); if (d < near) { near = d; at = j; } }); const cut = near < 40, a = { ...l, b: n, g: cut ? l.g.slice(0, at * 2) : [] }, b = { ...l, a: n, g: cut ? l.g.slice(at * 2 + 2) : [] };
    a.km = Math.round(measure(a)); b.km = Math.round(measure(b)); a.t1 = b.t0 = Math.round(l.t0 + (l.t1 - l.t0) * a.km / Math.max(1, a.km + b.km)); if (l.m === 'plane' && a.km < 220) a.m = 'car'; if (l.m === 'plane' && b.km < 220) b.m = 'car'; q.splice(i, 1, a, b); put(q);
  }
  async function towns() { if (!TOWNS) TOWNS = await (await fetch('journey/towns.json')).json(); return TOWNS; }

  // ---------- summary ----------
  const HOW = { plane: ['By air', '#d98a6a'], car: ['By car', '#d8b679'], train: ['By train', '#86aecb'], bus: ['By bus', '#a895c4'], bike: ['By bike', '#9cb48a'], boat: ['By boat', '#d9dcea'] };
  function summary(T) {
    const r = range(), legs = T.flatMap(legsOf), km = legs.reduce((s, l) => s + l.km, 0), by = {}, days = new Set(), spots = new Set(), months = {}, seen = {}, lands = new Set(), states = new Set(), where = DATA.where || {};
    legs.forEach(l => { by[l.m] = (by[l.m] || 0) + l.km; spots.add(l.a).add(l.b); const d = D(l.t0), k = d.getUTCFullYear() * 12 + d.getUTCMonth(); months[k] = (months[k] || 0) + l.km; for (let t = Math.floor(l.t0 / DAY), e = l.t1 - l.t0 > 3 * DAY ? t : Math.floor(l.t1 / DAY); t <= e; t++) days.add(t); });
    spots.forEach(n => { const c = where[n] || J.where && J.where[n]; if (!c) return; lands.add(c.slice(0, 2)); if (c.length > 2) states.add(c); });
    $('sumTitle').textContent = r.t; $('sumKm').replaceChildren(nf(km), el('span', { textContent: 'KM' })); $('how').hidden = $('hi').hidden = $('tiles').hidden = !T.length;
    if (!T.length) { $('sumLine').textContent = 'No trips recorded in this period. Try a month with a taller bar.'; return; }
    const laps = km / 40075; { const big = T.reduce((a, b) => total(b) > total(a) ? b : a), L = legsOf(big), o = place(L[0].a), n = L.map(l => l.b).reduce((a, b) => Film.km(place(b), o) > Film.km(place(a), o) ? b : a); $('sumLine').textContent = (laps >= 1 ? `That is ${laps.toFixed(1)} times around the Earth. ` : laps >= .1 ? `That is ${Math.round(laps * 100)}% of the way around the Earth. ` : '') + `Your longest trip went to ${name(n)} and covered ${nf(total(big))} km.`; }
    const air = legs.filter(l => l.m === 'plane'), first = mins(J.from), before = new Set(DATA.trips.filter(t => start(t) < first && chosen(t)).flatMap(t => legsOf(t).flatMap(l => [l.a, l.b]))), fresh = before.size ? [...spots].filter(n => !before.has(n)) : [];
    const tiles = [[T.length, T.length === 1 ? 'trip' : 'trips'], [spots.size, spots.size === 1 ? 'place' : 'places']]; if (states.size) tiles.push([states.size, states.size === 1 ? 'Indian state or UT' : 'Indian states and UTs']); if (lands.size) tiles.push([lands.size, lands.size === 1 ? 'country' : 'countries']);
    tiles.push([days.size, days.size === 1 ? 'day on the move' : 'days on the move'], [air.length, air.length === 1 ? 'flight' : 'flights'], [km / T.length, 'km per trip on average'], [fresh.length, fresh.length === 1 ? 'new place' : 'new places']);
    $('tiles').replaceChildren(...tiles.map(([v, t]) => el('div', {}, el('b', { className: 'big', textContent: nf(v) }), el('span', { textContent: t }))));
    const M2 = Object.keys(by).sort((a, b) => by[b] - by[a]);
    $('stack').replaceChildren(...M2.map(m => { const i = el('i'); i.style.cssText = `flex:${by[m]} 1 0;background:${HOW[m][1]}`; return i; }));
    $('key').replaceChildren(...M2.map(m => { const i = el('i'), p = by[m] / km * 100; i.style.background = HOW[m][1]; return el('div', {}, i, el('b', { textContent: HOW[m][0] }), el('span', { textContent: `${nf(by[m])} km, ${p < 1 ? 'under 1' : Math.round(p)}%` })); }));
    const long = T.reduce((a, b) => total(b) > total(a) ? b : a); let away = { d: 0 };
    T.forEach(t => { const L = legsOf(t), from = L[0].a; new Set(L.map(l => l.b)).forEach(n => { const d = Film.km(place(from), place(n)); if (d > away.d) away = { d, n, from }; if (n !== from) seen[n] = (seen[n] || 0) + 1; }); });
    const bases = new Set(T.map(t => legsOf(t)[0].a)), often = Object.keys(seen).filter(n => !bases.has(n)).sort((a, b) => seen[b] - seen[a]), best = often.length ? seen[often[0]] : 0, tops = often.filter(n => seen[n] === best).slice(0, 3);
    const mk = Object.keys(months).sort((a, b) => months[b] - months[a]), road = legs.filter(l => l.m !== 'plane').reduce((a, b) => !a || b.km > a.km ? b : a, null), fly = air.reduce((a, b) => !a || b.km > a.km ? b : a, null), leg = l => `${name(l.a)} to ${name(l.b)}`;
    const rows = [['Longest trip', route(long), `${span(long)}, ${nf(total(long))} km`, 1], ['Farthest place', name(away.n), `${nf(away.d)} km from ${name(away.from)} in a straight line`]];
    if (mk.length > 1) rows.push(['Busiest month', `${M[mk[0] % 12]} ${Math.floor(mk[0] / 12)}`, nf(months[mk[0]]) + ' km']);
    if (best > 1) rows.push(['Visited most', tops.map(name).join(', '), `on ${best} trips${tops.length > 1 ? ' each' : ''}`]);
    if (fly) rows.push(['Longest flight', leg(fly), nf(fly.km) + ' km']); if (road) rows.push(['Longest ride on the ground', leg(road), `${nf(road.km)} km ${HOW[road.m][0].toLowerCase()}`]);
    const full = J.from.slice(5) === '01-01' && J.to.slice(5) === '12-31' && J.from.slice(0, 4) === J.to.slice(0, 4), y = +J.from.slice(0, 4), past = full ? DATA.trips.filter(t => chosen(t) && D(start(t)).getUTCFullYear() === y - 1) : [], pk = past.reduce((s, t) => s + total(t), 0);
    if (past.length > 5) rows.push([`Compared with ${y - 1}`, km >= pk * 2 ? `${(km / pk).toFixed(1)} times as far` : `${Math.round(Math.abs(km / pk - 1) * 100)}% ${km >= pk ? 'more' : 'less'}`, `${nf(pk)} km in ${y - 1}`]);
    if (fresh.length) rows.push(['New places, first time in your data', fresh.slice(0, 14).map(name).join(', ') + (fresh.length > 14 ? ` and ${fresh.length - 14} more` : ''), '', 1]);
    if (rows.filter(x => !x[3]).length % 2) rows.filter(x => !x[3]).pop()[3] = 1;
    $('facts').replaceChildren(...rows.map(([a, b, c, w]) => el('div', { className: w ? 'wide' : '' }, el('dt', { textContent: a }), el('dd', {}, b, c ? el('small', { textContent: c }) : ''))));
  }
  function hero() {
    const c = $('map'), w = c.clientWidth, h = c.clientHeight, u = Math.min(2, devicePixelRatio || 1), x = c.getContext('2d'); if (!w) return; c.width = w * u; c.height = h * u; x.setTransform(u, 0, 0, u, 0, 0); if (!film) { x.fillStyle = '#07091a'; x.fillRect(0, 0, w, h); return; }
    const wide = w > 820, top = wide ? 30 : $('sumLine').offsetTop + $('sumLine').offsetHeight + 22, box = wide ? { x: w * .5, y: 34, w: w * .42, h: h - 68 } : { x: 28, y: top, w: w - 76, h: h - top - 26 }, L = film.legs, last = L[L.length - 1].b, P = n => place(n);
    Film.poster(x, w, h, film, MAP, box, () => [...new Set(L.flatMap(l => [l.a, l.b]))].sort((a, b) => (b === last) - (a === last) || Film.km(P(b), P(last)) - Film.km(P(a), P(last))).map(n => ({ n: name(n), p: P(n) })));
    const g = wide ? x.createLinearGradient(0, 0, w * .62, 0) : x.createLinearGradient(0, 0, 0, top + 30); g.addColorStop(0, '#07091af2'); g.addColorStop(wide ? .55 : .72, '#07091acc'); g.addColorStop(1, '#07091a00'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  }

  // ---------- film ----------
  let timer = 0;
  function changed() { keep(); periods(); tripList(); summary(within().filter(chosen)); halt(); result = null; $('save').hidden = true; if (!busy) $('make').hidden = false; $('note').textContent = ''; clearTimeout(timer); timer = setTimeout(build, 30); }
  function build() {
    const T = within().filter(chosen); sound = null; $('play').disabled = $('make').disabled = !T.length || busy;
    J.len = T.length > 45 ? 60 : T.length > 24 ? 45 : T.flatMap(legsOf).length <= 2 ? 15 : 28; // more trips, longer video
    if (!T.length) { film = null; $('overText').textContent = 'No trips to show. Pick another period.'; $('over').hidden = false; hero(); return; }
    const trips = T.map(t => ({ legs: legsOf(t) })), places = { ...DATA.places, ...J.extra };
    film = Film.makeFilm({ trips, places, label: name, map: MAP, opts: { len: J.len, theme: J.theme, km: J.km, dates: J.dates, icons: J.icons, end: J.end, title: J.title === null ? autoTitle() : J.title, range: range().t } });
    $('over').hidden = true; $('scrub').max = film.N - 1; frame = Math.min(frame, film.N - 1); if (frame === 0) frame = Math.round(film.N * .3); paint(); hero();
  }
  const view = $('view'), ctx = view.getContext('2d', { alpha: false });
  function size() { const w = Math.min(720, Math.max(270, Math.round(view.clientWidth * Math.min(2, devicePixelRatio || 1)))); if (view.width !== w) { view.width = w; view.height = Math.round(w * 16 / 9); } }
  function paint() { if (!film) return; size(); film.draw(ctx, frame, view.width / 1080); $('scrub').value = frame; }
  addEventListener('resize', () => { paint(); hero(); });
  async function getSound() { if (!J.music) return null; if (!sound || soundFor !== film) { const f = film, s = await makeSound(f); sound = s; soundFor = f; } return sound; }
  function halt() { playing = false; $('play').textContent = 'Play'; if (live) { try { live.src.stop(); } catch (e) { /* already over */ } live.ac.close(); live = null; } }
  $('play').onclick = async () => {
    if (playing) return halt(); if (!film) return; if (frame >= film.N - 2) frame = 0; if ($('scrub').dataset.touched !== '1') frame = 0; playing = true; paint(); $('play').textContent = J.music && soundFor !== film ? 'Loading' : 'Pause'; const f = film; let ac = null;
    if (J.music) try { ac = new (window.AudioContext || window.webkitAudioContext)(); const b = await getSound(); if (!playing || f !== film) { ac.close(); return; } await ac.resume(); const src = ac.createBufferSource(); src.buffer = b; src.connect(ac.destination); src.start(0, frame / 30); live = { ac, src }; } catch (e) { ac = null; }
    if (!playing || f !== film) return; $('play').textContent = 'Pause'; const t0 = live ? live.ac.currentTime : performance.now() / 1000, f0 = frame, clock = () => live ? live.ac.currentTime : performance.now() / 1000;
    const go = () => { if (!playing || film !== f) return; frame = f0 + Math.floor((clock() - t0) * 30); if (frame >= f.N - 1) { frame = f.N - 1; paint(); $('scrub').dataset.touched = ''; return halt(); } paint(); requestAnimationFrame(go); }; go();
  };
  $('scrub').oninput = e => { halt(); frame = +e.target.value; e.target.dataset.touched = '1'; paint(); };

  // ---------- saving ----------
  $('make').onclick = async () => {
    if (!film || busy) return; halt(); busy = true; stopNow = false; const f = film, file = fileName(); $('make').hidden = true; $('work').hidden = false; $('note').textContent = 'Keep this page open while it works.'; $('prog').value = 0; $('workText').textContent = 'Getting ready'; let lock = null; try { lock = await navigator.wakeLock.request('screen'); } catch (e) { /* optional */ }
    try {
      const snd = await getSound(), t0 = performance.now(), out = await encodeFilm(f, snd, { cancelled: () => stopNow, progress: p => { $('prog').value = p; const left = (performance.now() - t0) / 1000 / p * (1 - p); $('workText').textContent = p < .04 ? 'Drawing frames' : `${Math.round(p * 100)}%, about ${left < 60 ? Math.ceil(left) + ' seconds' : Math.ceil(left / 60) + ' minutes'} left`; } });
      if (!out) { $('note').textContent = 'Cancelled.'; $('make').hidden = false; }
      else if (f !== film) { $('note').textContent = 'You changed the video while it was being made, so that copy was dropped. Tap Download video again.'; $('make').hidden = false; }
      else { result = { blob: out.blob, file: file + '.' + out.ext }; const mb = (out.blob.size / 1048576).toFixed(1); $('save').hidden = false; $('save').textContent = `Save video (${mb} MB)`; $('note').textContent = `Ready: ${result.file}` + (out.width < 1080 ? '. This device could only make it at 720 x 1280.' : '') + (J.music && !out.sound ? ' This browser could not add the music.' : '') + (out.sound === 'opus' ? ' Its sound is in Opus format, which a few apps cannot play.' : ''); busy = false; save(); }
    } catch (e) { console.error(e); $('make').hidden = false; $('note').textContent = e.message === 'unsupported' ? 'This browser cannot make videos. Open the page in Chrome on your phone or computer.' : 'The video could not be finished on this device. Try a shorter period, or open the page in Chrome on a computer.'; }
    busy = false; $('work').hidden = true; if (lock) lock.release().catch(() => {}); $('make').disabled = !film;
  };
  $('cancel').onclick = () => stopNow = true;
  async function save() {
    if (!result) return; const r = result;
    if (saver) try { await saver.save({ filename: r.file, data: r.blob }); $('note').textContent = `Saved as ${r.file}.`; } catch (e) { $('note').textContent = e.code === 'declined' ? 'Not saved yet. Tap Save video when you want it.' : e.code === 'host_unavailable' || e.code === 'unavailable' ? 'The Claude app cannot save files here. Open this page in Chrome to save the video.' : e.code === 'too_large' ? 'That file is too large to save here. Choose a shorter period.' : 'Saving did not work. Tap Save video to try again.'; }
    else if (!window.claude) { const a = el('a', { href: URL.createObjectURL(r.blob), download: r.file }); a.click(); $('note').textContent = `Saved as ${r.file}.`; }
    else $('note').textContent = 'Saving is not available in this view. Open this page in Chrome to save the video.';
  }
  $('save').onclick = save;
  if (window.claude && claude.use) claude.use('downloads').then(d => saver = d).catch(() => {});

  // ---------- working inside Footnotes ----------
  let shown = null, ready = null;
  const visible = () => document.body.classList.contains('jt');
  function assets() { return ready = ready || (async () => { const [m] = await Promise.all([fetch('journey/map.json').then(r => r.json()), Promise.race([Promise.all(['400 60px Anton', '500 24px Inter', '600 24px Inter', '700 40px Inter', '800 33px Inter'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 4000))]).catch(() => {})]); MAP = Film.loadMap(m); })(); }
  async function openTab(a, b) {
    const j = TL.J(); $('empty').hidden = !!j; $('full').hidden = !j; if (!j) { shown = null; film = null; return; }
    try { await assets(); } catch (e) { ready = null; $('overText').textContent = 'The map did not load. Connect to the internet once and open this tab again.'; return; }
    if (shown !== j) { shown = j; DATA = j.data; const y = D(stop(DATA.trips[DATA.trips.length - 1])).getUTCFullYear(); Object.assign(J, { from: y + '-01-01', to: y + '-12-31', pick: {}, edits: {}, names: {}, extra: {}, where: {} }, j.prefs || {}); anchor = null; frame = 0; opened.clear(); $('source').textContent = `Your Timeline covers ${D(start(DATA.trips[0])).getUTCFullYear()} to ${y}.`; }
    if (a) { J.from = a; J.to = b; anchor = null; frame = 0; keep(); $('scrub').dataset.touched = ''; document.getElementById('journey').scrollTop = 0; }
    periods(); tripList(); summary(within().filter(chosen)); build();
  }
  $('load').onclick = $('first').onclick = () => TL.pick();
  // sync: Footnotes swapped its journal (restore, newer file) while this tab exists
  window.Journey = { open: () => openTab(), show: (a, b) => openTab(a, b), pause: halt, sync: () => { if (visible() && TL.J() !== shown) openTab(); }, film: () => film };
}
