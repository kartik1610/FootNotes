"use strict"; // keeps every name in this file out of the rest of Footnotes
// Joins Google Timeline data to the Footnotes journal: finds trips worth pinning, matches
// them to trips already there, marks home cities and draws the travel routes.
{
  const DAY = 1440, iso = m => new Date(m * 6e4).toISOString().slice(0, 10), LIVED = "#6a9f92";
  const J = () => S && S.journey && S.journey.data ? S.journey : null;
  const country = (d, n) => { const p = d.places[n], c = (d.where || {})[n]; return (c && CC[c.slice(0, 2)]) || countryAt(p[1], p[0]) || ""; };
  const spot = (d, n) => { const p = n === "New York" ? [40.72, -73.8] : d.places[n]; return { place: n, country: country(d, n), lat: p[0], lon: p[1] }; }; // a point inside New York state on this simplified map
  const km = (a, b) => distKm({ lat: a[0], lon: a[1] }, { lat: b[0], lon: b[1] });

  // Every stop in the data, sorted into "a trip" and "just passing through".
  function stops(d) {
    const out = [];
    for (const t of d.trips) {
      if (t.odd) continue;
      const L = t.legs, home = L[0].a; if (Math.max(...L.map(l => km(d.places[home], d.places[l.b]))) < 50) continue;
      L.forEach((l, i) => {
        const n = L[i + 1]; if (!n || l.b === home) return;
        const start = iso(l.t1), end = iso(n.t0), quick = !((start !== end && n.t0 - l.t1 >= 360) || L.length === 2);
        out.push({ key: l.b + "|" + start, ...spot(d, l.b), start, end, quick });
      });
    }
    return out.filter((s, i) => out.findIndex(x => x.key === s.key) === i);
  }
  function homes(d) {
    const n = {}; for (const t of d.trips) { if (t.odd) continue; const a = t.legs[0].a, y = +iso(t.legs[0].t0).slice(0, 4); (n[a] = n[a] || { c: 0, from: y, to: y }).c++; n[a].to = y; }
    return Object.keys(n).filter(k => n[k].c >= 10).sort((a, b) => n[b].c - n[a].c).map(k => ({ ...spot(d, k), n: n[k].c, from: n[k].from, to: n[k].to }));
  }
  const matchFor = s => S.visits.find(v => v.tl === s.key) || S.visits.find(v => !v.tl && !v.home && v.country === s.country && distKm(v, s) < 60 && s.start <= addDays(v.end, 1) && s.end >= addDays(v.start, -1));

  // ---------- adding ----------
  function apply(list, lived) {
    const j = J(); let added = 0, linked = 0; j.seen = j.seen || {};
    for (const s of stops(j.data)) {
      const m = matchFor(s); j.seen[s.key] = 1;
      if (m) { if (!m.tl) { m.tl = s.key; linked++; } continue; }
      if (!list.has(s.key)) continue;
      const v = { id: uid(), place: s.place, country: s.country, lat: s.lat, lon: s.lon, start: s.start, end: s.end, people: ["me"], memories: [], notes: [], media: [], color: null, cover: null, photoPin: true, tl: s.key, tlNew: 1 };
      locate(v); S.visits.push(v); added++;
    }
    for (const h of homes(j.data)) { const v = homeCities().find(x => x.place === h.place || distKm(x, h) < 25); if (lived.has(h.place)) { if (!v) { const n = homeVisit(h); locate(n); S.visits.push(n); } } else if (v && plain(v)) S.visits = S.visits.filter(x => x !== v); }
    yearCap = null; dateF = null; save(); refresh(); return { added, linked };
  }
  const plain = v => v.tlNew && !v.media.length && !v.lost && !v.memories.length && !v.notes.length;
  function undo() { const n = trips().filter(plain).length; S.visits = S.visits.filter(v => !plain(v)); S.visits.forEach(v => { delete v.tl; delete v.tlNew; }); if (S.journey) S.journey.seen = {}; save(); refresh(); return n; }
  const defaults = () => { const seen = J().seen || {}; return new Set(stops(J().data).filter(s => !s.quick && !seen[s.key]).map(s => s.key)); };

  function review() {
    const j = J(); if (!j) return pick();
    const all = stops(j.data), seen = j.seen || {}, first = !Object.keys(seen).length, have = all.filter(matchFor), rest = all.filter(s => !matchFor(s)), fresh = rest.filter(s => !s.quick), quick = rest.filter(s => s.quick), H = homes(j.data), on = defaults(), lived = new Set(first ? H.map(h => h.place) : homeCities().map(h => h.place));
    const line = s => `<label class="tlr"><input type="checkbox" data-k="${esc(s.key)}" ${on.has(s.key) ? "checked" : ""}><span><b>${esc(s.place)}</b><small>${esc(s.country)} · ${s.start === s.end ? fmt(s.start) : fmtShort(s.start) + " – " + fmt(s.end)}</small></span></label>`;
    const years = [...new Set(fresh.map(s => s.start.slice(0, 4)))].sort().reverse();
    modal(`<h3>Trips from your Timeline</h3>
      <p class="tlp">${fresh.length ? `${fresh.length} trips can be added to your map.` : "Every trip in your Timeline is already on your map."}${have.length ? ` ${have.length} already there, left as they are.` : ""}</p>
      ${H.length ? `<h4 class="tlh">You lived here</h4><p class="tlp">Highlighted in green, without a trip for every return.</p><div class="pick">${H.map(h => `<button type="button" class="chip tlhome ${lived.has(h.place) ? "on" : ""}" data-h="${esc(h.place)}">${esc(h.place)}</button>`).join("")}</div>` : ""}
      ${years.map(y => { const g = fresh.filter(s => s.start.startsWith(y)); return `<details class="tld"><summary>${y}<small>${g.length} trip${g.length > 1 ? "s" : ""}</small></summary>${g.map(line).join("")}</details>`; }).join("")}
      ${quick.length ? `<details class="tld"><summary>Quick stops<small>${quick.length}, left out</small></summary><p class="tlp">Airports, connections and places you only passed through. Tick any you want pinned.</p>${quick.map(line).join("")}</details>` : ""}
      ${have.length ? `<details class="tld"><summary>Already on your map<small>${have.length}</small></summary>${have.map(s => `<p class="tlp" style="margin:8px 0">${esc(s.place)}, ${fmt(s.start)}</p>`).join("")}</details>` : ""}
      <div class="actions tla"><button class="btn ghost" id="cx">Not now</button><button class="btn" id="ok"></button></div>`, r => {
      const ok = r.querySelector("#ok"), count = () => { const n = r.querySelectorAll("[data-k]:checked").length; ok.textContent = n ? `Add ${n} trip${n > 1 ? "s" : ""}` : "Save"; }; count();
      r.querySelectorAll("[data-k]").forEach(c => c.onchange = count); r.querySelectorAll("[data-h]").forEach(b => b.onclick = () => { const h = b.dataset.h; lived.has(h) ? lived.delete(h) : lived.add(h); b.classList.toggle("on", lived.has(h)); });
      r.querySelector("#cx").onclick = closeModal; ok.onclick = () => { const list = new Set([...r.querySelectorAll("[data-k]:checked")].map(c => c.dataset.k)), x = apply(list, lived); closeModal(); setTab("atlas"); toastAction(x.added ? `${x.added} trips added to your map` : "Saved", "Undo", () => { undo(); toast("Timeline trips removed"); }); };
    });
  }

  // ---------- loading a file ----------
  const input = Object.assign(document.createElement("input"), { type: "file", accept: ".json,application/json", hidden: true, id: "tlFile" }); input.setAttribute("aria-label", "Timeline or trips file"); document.body.append(input);
  const pick = () => { closeModal(); input.click(); };
  input.onchange = () => { const f = input.files[0]; input.value = ""; if (f) load(f); };
  function put(d, quiet) { const old = S.journey || {}; S.journey = { data: { trips: d.trips, places: d.places, where: d.where || {} }, seen: old.seen || {}, prefs: old.prefs || null }; save(); refresh(); if (!quiet) review(); }
  async function load(f) {
    toast("Reading your Timeline…");
    try {
      if (f.size < 5e6) { const d = JSON.parse(await f.text()); if (d.kind === "atlas-trips" && d.trips && d.trips.length && d.places) return put(d); }
      const towns = await (await fetch("journey/towns.json")).json(), w = new Worker("journey/worker.js");
      w.onmessage = e => { const m = e.data; if (m.say) return toast(m.say + "…"); w.terminate(); if (m.fail || !m.done.trips.length) return toast(m.fail === "json" ? "That file is incomplete. Export it again from Google Maps." : "No Timeline trips found in that file"); put(m.done); };
      w.onerror = () => { w.terminate(); toast("Couldn't read that file on this device"); }; w.postMessage({ file: f, towns });
    } catch (e) { toast("Couldn't read that file"); }
  }

  // ---------- on the map ----------
  let keys = new Set(), lines = null, linesFor = null;
  const livedNow = () => homeCities().filter(h => (!sel.size || (mode === "any" ? [...sel].some(i => h.people.includes(i)) : [...sel].every(i => h.people.includes(i)))) && (dateF ? h.start <= dateF.to && h.end >= dateF.from : !yearCap || +h.start.slice(0, 4) <= yearCap));
  function shade(vc, sk, dk) { // home areas, unless a trip already fills them
    keys = new Set(); for (const h of livedNow()) { vc.add(h.country); const a = areaOf(h), k = a.key.slice(2); if (a.lvl === "district" && !dk.has(k)) { dk.add(k); keys.add(a.key); } else if (a.lvl === "state" && !sk.has(k)) { sk.add(k); keys.add(a.key); } else if (a.lvl === "country") filled.add(h.country); }
  }
  const fill = (key, other) => keys.has(key) ? LIVED : other;
  function routes() {
    const j = J(); if (!j || !S.map.routes || (sel.size && !sel.has("me"))) return null; const tag = j.data.trips.length + "|" + yearCap + (dateF ? dateF.from + dateF.to : ""); if (linesFor === j.data && lines && lines.tag === tag) return lines;
    const seen = new Set(), c = []; for (const t of j.data.trips) { const a = iso(t.legs[0].t0), b = iso(t.legs[t.legs.length - 1].t1); if (t.odd || (dateF ? a > dateF.to || b < dateF.from : yearCap && +a.slice(0, 4) > yearCap)) continue; for (const l of t.legs) { const k = [l.a, l.b].sort().join("|") + (l.m === "plane"); if (seen.has(k)) continue; seen.add(k); const p = [[j.data.places[l.a][1], j.data.places[l.a][0]]], step = Math.max(2, Math.ceil(l.g.length / 24) * 2); for (let i = 0; i < l.g.length; i += step) p.push([l.g[i + 1] / 1000, l.g[i] / 1000]); p.push([j.data.places[l.b][1], j.data.places[l.b][0]]); c.push(p); } }
    lines = { type: "MultiLineString", coordinates: c, tag }; linesFor = j.data; return lines;
  }
  function draw() {
    const r = routes(); gRoutes.selectAll("path").data(r ? [r] : []).join("path").attr("class", "route").attr("d", path);
    gHomes.selectAll("g.pin").data(livedNow(), d => d.id).join(e => { const g = e.append("g").attr("class", "pin home"); g.append("circle").attr("class", "hit").attr("r", 16); g.append("circle").attr("class", "hc").attr("r", 7.5); g.append("path").attr("d", "M-4 0 0-4 4 0M-2.8-.8V3.4H2.8V-.8"); g.append("text").attr("x", 11).attr("y", 4); g.on("click", (ev, d) => { ev.stopPropagation(); if (!pinMode) tapPin(ev, d); }); return g; })
      .each(function (d) { const p = proj([d.lon, d.lat]), vis = p && onFace(d.lon, d.lat); d3.select(this).style("display", vis ? null : "none").attr("transform", vis ? pinAt(p) : null).select("text").text(zoomK > 1.6 ? d.place : ""); });
  }
  // One pin and one label per place, and no label on top of another. Newest visit wins.
  function tidy(fv) {
    document.body.classList.toggle("manypins", fv.length > 40); const box = [], at = new Set(), lab = zoomK > 1.6 || fv.length < 8;
    const free = (x, y, n) => { const b = [x + 6, y - 7, x + 14 + n.length * 6.3, y + 7]; if (box.some(c => b[0] < c[2] && b[2] > c[0] && b[1] < c[3] && b[3] > c[1])) return false; box.push(b); return true; };
    const where = d => { const p = proj([d.lon, d.lat]); return p && onFace(d.lon, d.lat) ? (view === "flat" ? [p[0] * zoomK, p[1] * zoomK] : p) : null; };
    if (lab) gHomes.selectAll("g.pin").each(function (h) { const p = where(h); if (p && !free(p[0], p[1], h.place)) this.querySelector("text").textContent = ""; });
    const lived = new Set(livedNow().map(h => h.place)), node = new Map(); gPins.selectAll("g.pin").each(function (d) { node.set(d.id, this); });
    for (const v of fv.slice().sort((a, b) => b.start.localeCompare(a.start))) { const n = node.get(v.id), k = v.lat + "," + v.lon, p = where(v); if (!n || !p) continue; if (at.has(k)) { n.style.display = "none"; continue; } at.add(k); if (lab && (lived.has(v.place) || !free(p[0], p[1], v.place))) n.querySelector("text").textContent = ""; }
  }

  // ---------- links between the two tabs ----------
  const find = (n, date) => { const v = S.visits.find(x => x.tl === n + "|" + date); return v || null; };
  const goTo = v => { setTab("atlas"); tuck(); flyTo(v, () => openPlace(v)); };
  const placeLine = v => {
    if (v.home) { const n = J() ? J().data.trips.filter(t => !t.odd && t.legs[0].a === v.place).length : 0; return n ? `<p class="tlp" style="margin-bottom:12px">${n} trips in your Timeline started from here.</p>` : ""; }
    const more = S.visits.filter(x => x !== v && x.place === v.place && x.country === v.country && !x.home).sort((a, b) => b.start.localeCompare(a.start));
    return (v.tl && J() ? `<button class="chip" id="tlJump" style="padding:8px 14px;margin-bottom:10px">See this journey and its video</button>` : "") + (more.length ? `<div class="tlmore"><small>Other visits</small>${more.map(x => `<button class="chip" data-tlv="${x.id}">${fmt(x.start)}</button>`).join("")}</div>` : "");
  };
  document.addEventListener("click", e => { const b = e.target.closest("[data-tlv]"); if (b) openPlace(S.visits.find(x => x.id === b.dataset.tlv)); });
  document.addEventListener("click", e => { if (!e.target.closest("#tlJump")) return; const v = current, a = v.tl.split("|"), t = J().data.trips.find(t => t.legs.some(l => l.b === a[0] && iso(l.t1) === a[1])); $("#imm").classList.remove("open"); current = null; setTab("journey"); if (t) Journey.show(iso(t.legs[0].t0), iso(t.legs[t.legs.length - 1].t1)); });
  function setTab(t) { const j = t === "journey"; document.body.classList.toggle("jt", j); $("#tabAtlas").setAttribute("aria-selected", !j); $("#tabJourney").setAttribute("aria-selected", j); if (j) { stopSpin(); Journey.open(); } else { Journey.pause(); draw2(); startSpin(); } }
  const draw2 = () => { try { refresh(); } catch (e) { /* not ready yet */ } };
  $("#tabAtlas").onclick = () => setTab("atlas"); $("#tabJourney").onclick = () => setTab("journey");

  const settings = () => { const j = J(); return `<div class="look" style="margin-top:10px"><h6>Google Timeline</h6><p style="font-size:12px;color:var(--muted);line-height:1.5;margin-bottom:10px">${j ? `${j.data.trips.length} journeys loaded on this device.` : "Load your Timeline to pin past trips, highlight where you have been and make travel videos."} It is read here and never uploaded.</p><div class="row" style="margin-bottom:0"><button class="btn ghost" data-tl="load">${j ? "Load a newer file" : "Load a file"}</button>${j ? `<button class="btn ghost" data-tl="review">Review trips</button><button class="btn ghost" data-tl="undo">Remove Timeline trips</button>` : ""}</div></div>`; };
  $("#sheet").addEventListener("click", async e => { const b = e.target.closest("[data-tl]"); if (!b) return; const a = b.dataset.tl; if (a === "load") pick(); else if (a === "review") review(); else if (await confirmBox("Remove the trips that came from your Timeline? Trips where you added photos, memories or notes stay.", "Remove")) toast(`${undo()} trips removed`); });

  window.TL = { J, stops, homes, apply, undo, review, pick, load, put, defaults, shade, fill, draw, tidy, find, goTo, placeLine, setTab, settings };
  if (window.ATLAS_SEED) (async () => { // private preview only: open with trips already in place
    const d = await (await fetch(window.ATLAS_SEED)).json(); while (!S || !proj) await new Promise(r => setTimeout(r, 80)); if (J()) return; closeModal(); put(d, true); apply(defaults(), new Set(homes(d).map(h => h.place)));
  })();
}
