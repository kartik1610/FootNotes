"use strict";
/* Share trips with a friend as one file, and add trips a friend sent.
   The file is a PDF: opened anywhere it explains itself, opened in Footnotes it adds the trips kept inside it. Nothing goes through a server. */
window.TripShare = (() => {
  const SIZE = 1600; let job = 0;
  const input = document.createElement("input"); input.type = "file"; input.accept = ".pdf,.zip,application/pdf,application/zip"; input.id = "shFile"; input.hidden = true; document.body.append(input);
  input.onchange = () => { const f = input.files[0]; input.value = ""; if (f) read(f); };
  const pick = () => { closeModal(); input.click(); };
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`, mySid = () => { if (!S.sid) { S.sid = uid() + uid(); save(); } return S.sid; };
  const myNotes = v => v.notes.filter(n => !n.by); // a friend's notes are theirs to pass on, not ours

  // ---------- sending ----------
  function open(p, list) {
    const L = [...list].sort((a, b) => b.start.localeCompare(a.start)), one = L.length === 1, nN = L.reduce((s, v) => s + myNotes(v).length, 0);
    modal(`<h3>Share ${one ? esc(L[0].place) : "trips"}${p ? " with " + esc(p.name) : ""}</h3><p class="tlp">Makes one file to send on WhatsApp or anywhere. ${p ? esc(p.name) + " opens" : "Your friend opens"} it in Footnotes and the ${one ? "trip appears" : "trips appear"} there. Sending again later updates ${one ? "it" : "them"}, with no duplicates.</p>
      ${one ? `<p class="tlp"><b>${tripDates(L[0])}</b></p>` : `<div class="tpick">${L.map(v => `<label class="tlr"><input type="checkbox" data-sv="${v.id}" checked><span><b>${esc(v.place)}</b><small>${tripDates(v)}</small></span></label>`).join("")}</div>`}
      <label>Include</label><div class="seg" id="shN"><button data-n="0" class="on">Without notes</button><button data-n="1">With notes</button></div>
      <p class="tlp" id="shI"></p>
      <div class="actions"><button class="btn ghost" id="cx">Cancel</button><button class="btn" id="ok">Make file</button></div>`, r => {
      let notes = false; const info = () => { r.querySelector("#shI").textContent = notes ? (nN ? `Memories, photos and your ${plural(nN, "note")} go along. Notes can hold phone numbers or bookings, so check them first.` : "Memories and photos go along. These trips have no notes yet.") : "Memories and photos go along. Your notes stay with you."; }; info();
      r.querySelectorAll("[data-n]").forEach(b => b.onclick = () => { notes = b.dataset.n === "1"; r.querySelectorAll("[data-n]").forEach(x => x.classList.toggle("on", x === b)); info(); });
      r.querySelector("#cx").onclick = closeModal; r.querySelector("#ok").onclick = () => { const on = one ? L : [...r.querySelectorAll("[data-sv]")].filter(b => b.checked).map(b => L.find(v => v.id === b.dataset.sv)); if (!on.length) return toast("Pick at least one trip"); make(p, on.map(v => v.id), notes); };
    });
  }
  async function small(b, max) { const u = URL.createObjectURL(b); try { return await resizeTo(u, max); } finally { URL.revokeObjectURL(u); } } // redrawing also drops the camera's hidden location data
  async function make(p, ids, notes) {
    stopSpin(); const me = ++job, alive = () => me === job && !!$("#shS"); if (FS.h && !FS.ok && ids.some(i => S.visits.find(v => v.id === i).media.some(m => m.path))) await fsReconnect();
    const L = ids.map(i => S.visits.find(v => v.id === i)).filter(Boolean), sid = mySid(); modal(`<h3>Getting it ready</h3><p class="tlp" id="shS" aria-live="polite">Starting…</p><div class="actions"><button class="btn ghost" id="cx">Cancel</button></div>`, r => r.querySelector("#cx").onclick = () => { job++; closeModal(); });
    try {
      const z = new JSZip(), people = {}, out = [], total = L.reduce((s, v) => s + v.media.filter(m => m.kind === "photo").length, 0); let n = 0, miss = 0, vids = 0, cnt = 0;
      for (const v of L) {
        v.people.forEach(i => people[i] = person(i).name); const media = [];
        for (const m of v.media) {
          if (m.kind === "video") { vids++; continue; } if (m.kind !== "photo") continue; if (!alive()) return; $("#shS").textContent = `Adding photo ${++n} of ${total}…`;
          let b = null; try { const o = await originalOf(m); b = o && await small(o, SIZE); } catch (e) { } if (!b) { const t = await store.get("media", m.id + ":t"); b = t && await small(t, SIZE); } if (!b) { miss++; continue; }
          z.file(`photos/${m.id}.jpg`, b); cnt++; media.push({ id: m.id, taken: m.taken || null, by: m.by || sid });
        }
        const has = new Set(media.map(m => m.id)), keep = i => has.has(i) ? i : null;
        out.push({ refs: [{ f: sid, id: v.id }, ...(v.sh || [])], place: v.place, country: v.country, lat: +v.lat.toFixed(3), lon: +v.lon.toFixed(3), start: v.start, end: v.end, people: v.people, cover: keep(v.cover), media,
          memories: v.memories.map(m => ({ id: m.id, title: m.title, text: m.text, date: m.date, photo: keep(m.photo), to: m.to, by: m.by || sid })), notes: notes ? myNotes(v).map(x => ({ id: x.id, date: x.date, text: x.text, by: sid })) : [] });
      }
      const from = S.people[0].name || "A friend"; z.file("trips.json", JSON.stringify({ fn: "trips", v: 1, from: { id: sid, name: from }, to: p ? p.id : null, people, visits: out }));
      const zip = await z.generateAsync({ type: "blob", compression: "STORE" }), doc = await Scrapbook._pdf([await page(from, p, L)], "Footnotes trips", { zip, link: APP_URL }); if (!alive()) return;
      const name = `Footnotes_${L.length === 1 ? folderName(L[0].place) : "trips"}${p ? "_for_" + folderName(p.name) : ""}.pdf`, mb = doc.size / 1048576;
      modal(`<h3>Ready to send</h3><p class="tlp">${plural(L.length, "trip")}, ${plural(cnt, "photo")}, ${notes ? "with notes" : "without notes"} · ${mb < 1 ? "under 1" : mb.toFixed(0)} MB.${vids ? ` ${plural(vids, "video")} left out, as videos are too big.` : ""}${miss ? ` ${plural(miss, "photo")} couldn't be opened.` : ""}</p><p class="tlp">In Footnotes, ${p ? esc(p.name) : "your friend"} taps <b>Open shared trips</b> in the Journal and picks this file.</p>
        <div class="actions"><button class="btn ghost" id="cx">Close</button><button class="btn" id="sh">↗ Send</button></div>`, r => { r.querySelector("#cx").onclick = closeModal; r.querySelector("#sh").onclick = () => shareBlob(doc, name, "Footnotes trips"); });
    } catch (e) { if (me === job) { closeModal(); toast("Couldn't make the file. Try fewer trips."); } }
  }
  async function page(from, p, L) { // what someone sees when they open the file outside Footnotes
    const W = 1240, H = 1754, c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d"); try { await document.fonts.load("700 90px Fraunces"); await document.fonts.load("500 40px Inter"); } catch (e) { }
    x.fillStyle = "#141d3a"; x.fillRect(0, 0, W, H); const im = await loadImg("footnotes-192.png"); if (im) x.drawImage(im, 100, 130, 190, 190);
    x.fillStyle = "#f6ecdb"; x.font = "700 84px Fraunces, Georgia, serif"; wrapText(x, `${plural(L.length, "trip")} from ${from}${p ? " for " + p.name : ""}`, 100, 450, 1040, 98, 2);
    x.font = "500 42px Inter, sans-serif"; x.fillStyle = "#e3b768"; L.slice(0, 5).forEach((v, i) => x.fillText(`${v.place} · ${tripDates(v)}`, 100, 690 + i * 66, 1040)); if (L.length > 5) x.fillText(`and ${L.length - 5} more`, 100, 690 + 330);
    x.fillStyle = "#f6ecdb"; x.fillRect(80, 1110, 1080, 500); x.fillStyle = "#141d3a"; x.font = "600 44px Inter, sans-serif"; x.fillText("To see the photos and memories", 130, 1200); x.font = "500 38px Inter, sans-serif";
    ["1. Save this file on your phone.", "2. Open Footnotes: " + APP_URL.replace(/^https:\/\//, ""), "3. In the Journal, tap Open shared trips.", "4. Pick this file."].forEach((t, i) => x.fillText(t, 130, 1290 + i * 72, 980));
    return new Promise(r => c.toBlob(r, "image/jpeg", .88));
  }

  // ---------- receiving. The file comes from someone else, so every value is checked before use ----------
  async function inner(file) { const m = /%FNZIP (\d{12}) (\d{12})/.exec(await file.slice(0, 80).text()); return m ? file.slice(+m[1], +m[1] + +m[2]) : null; }
  async function is(file) { try { if (await inner(file)) return true; const z = await JSZip.loadAsync(file); return !!z.file("trips.json"); } catch (e) { return false; } }
  const ID = /^[\w-]{1,60}$/, DAY = /^\d{4}-\d\d-\d\d$/, str = (s, n) => typeof s === "string" ? s.slice(0, n) : "", okId = s => typeof s === "string" && ID.test(s), arr = a => Array.isArray(a) ? a : [], day = (d, e) => DAY.test(d) ? d : e;
  function clean(j) {
    if (!j || j.fn !== "trips" || !j.from || !okId(j.from.id)) return null; const people = {}; for (const [k, n] of Object.entries(j.people || {})) if (okId(k) && str(n, 60)) people["_" + k] = str(n, 60);
    const visits = arr(j.visits).map(v => {
      if (!v || !str(v.place, 80) || !DAY.test(v.start) || !DAY.test(v.end) || !Number.isFinite(v.lat) || !Number.isFinite(v.lon) || Math.abs(v.lat) > 90 || Math.abs(v.lon) > 180) return null; const by = m => okId(m.by) ? m.by : j.from.id;
      const media = arr(v.media).filter(m => m && okId(m.id)).map(m => ({ id: m.id, taken: /^\d{4}-\d\d-\d\d/.test(m.taken) ? str(m.taken, 16) : null, by: by(m) }));
      return { refs: arr(v.refs).filter(r => r && okId(r.f) && okId(r.id)).slice(0, 20).map(r => ({ f: r.f, id: r.id })), place: str(v.place, 80), country: str(v.country, 80), lat: v.lat, lon: v.lon, start: v.start, end: v.end < v.start ? v.start : v.end, people: arr(v.people).map(i => "_" + i).filter(i => people[i]), cover: okId(v.cover) ? v.cover : null, media,
        memories: arr(v.memories).filter(m => m && okId(m.id)).map(m => ({ id: m.id, title: str(m.title, 200) || "Memory", text: str(m.text, 20000), date: day(m.date, v.start), photo: okId(m.photo) ? m.photo : null, ...(typeof m.to === "string" ? { to: str(m.to, 200) } : {}), by: by(m) })), notes: arr(v.notes).filter(n => n && okId(n.id)).map(n => ({ id: n.id, date: day(n.date, v.start), text: str(n.text, 20000), by: by(n) })) };
    }).filter(Boolean);
    return visits.length ? { from: { id: j.from.id, name: str(j.from.name, 60) || "A friend" }, to: okId(j.to) ? "_" + j.to : null, people, visits } : null;
  }
  // the trip here that a shared one belongs to: sent before, my own coming back, or the same place on the same dates
  const match = v => trips().find(t => v.refs.some(r => (r.f === S.sid && r.id === t.id) || (t.sh || []).some(q => q.f === r.f && q.id === r.id))) || trips().find(t => t.place.toLowerCase() === v.place.toLowerCase() && distKm(t, v) < 60 && t.start <= v.end && v.start <= t.end);
  async function read(file) {
    toast("Opening…"); let z, d; try { z = await JSZip.loadAsync(await inner(file) || file); const f = z.file("trips.json"); if (!f) return toast("That file has no Footnotes trips in it"); d = clean(JSON.parse(await f.async("string"))); } catch (e) { return toast("That file has no Footnotes trips in it"); }
    if (!d) return toast("That file has no Footnotes trips in it"); if (d.from.id === S.sid) return toast("These are your own trips. Send this file to your friend.");
    $("#toast").classList.remove("show"); const who = Object.entries(d.people).filter(([k]) => k !== "_me"), low = s => s.trim().toLowerCase(), guess = d.to || (who.find(([, n]) => low(n) === low(S.people[0].name)) || [""])[0], nN = d.visits.reduce((s, v) => s + v.notes.length, 0), nP = d.visits.reduce((s, v) => s + v.media.length, 0);
    modal(`<h3>${esc(d.from.name)} shared ${plural(d.visits.length, "trip")}</h3><p class="tlp">${plural(nP, "photo")}, ${plural(d.visits.reduce((s, v) => s + v.memories.length, 0), "memory").replace("memorys", "memories")}${nN ? `, ${plural(nN, "note")}` : ""}. They are added to your journal, and nothing of yours is replaced.</p>
      <div class="tpick">${d.visits.map(v => `<div class="tlr"><span><b>${esc(v.place)}</b><small>${tripDates(v)} · ${match(v) ? "adds to your trip" : "new"}</small></span></div>`).join("")}</div>
      ${who.length ? `<label>Which one is you?</label><select class="field" id="shW">${who.map(([k, n]) => `<option value="${k}" ${k === guess ? "selected" : ""}>${esc(n)}</option>`).join("")}<option value="" ${guess ? "" : "selected"}>I wasn't on these trips</option></select>` : ""}
      <div class="actions"><button class="btn ghost" id="cx">Cancel</button><button class="btn" id="ok">Add to my journal</button></div>`, r => { r.querySelector("#cx").onclick = closeModal; r.querySelector("#ok").onclick = () => { const w = r.querySelector("#shW"); add(z, d, w ? w.value : ""); }; });
  }
  async function add(z, d, mine) {
    stopSpin(); // the turning globe would slow this down
    modal(`<h3>Adding trips</h3><p class="tlp" id="shS" aria-live="polite">Starting…</p>`, () => { }); const sid = mySid(), map = {}, low = s => s.trim().toLowerCase();
    const idFor = k => { if (k === mine && mine) return "me"; if (map[k]) return map[k]; const n = k === "_me" ? d.from.name : d.people[k]; let p = S.people.find(q => q.id !== "me" && low(q.name) === low(n)); if (!p) { p = { id: uid(), name: n, color: PCOLORS[S.people.length % PCOLORS.length] }; S.people.push(p); } return map[k] = p.id; };
    let fresh = 0, upd = 0, ph = 0, i = 0; const total = d.visits.reduce((s, v) => s + v.media.length, 0);
    try {
      for (const v of d.visits) {
        let t = match(v); const isNew = !t; if (isNew) t = { id: uid(), place: v.place, country: v.country, lat: v.lat, lon: v.lon, start: v.start, end: v.end, people: [], memories: [], notes: [], media: [], color: null, cover: null };
        const seen = new Set(t.shSeen || []), take = (list, have) => list.filter(m => m.by !== sid && !have.some(q => q.id === m.id) && !seen.has(m.id)); // skips what I wrote myself and what I deleted after an earlier import
        for (const m of take(v.media, S.visits.flatMap(q => q.media))) {
          $("#shS") && ($("#shS").textContent = `Adding photo ${++i} of ${total}…`); const f = z.file(`photos/${m.id}.jpg`); if (!f) continue; const b = new Blob([await f.async("blob")], { type: "image/jpeg" }), th = await small(b, 600); if (!th) continue;
          await store.put("media", m.id, b); await store.put("media", m.id + ":t", th); t.media.push({ id: m.id, kind: "photo", type: "image/jpeg", ext: "jpg", added: today(), hasThumb: true, taken: m.taken, tsrc: m.taken ? "shared" : null, lat: null, lon: null, by: m.by }); seen.add(m.id); ph++;
        }
        for (const [key, src] of [["memories", v.memories], ["notes", v.notes]]) {
          for (const m of src) { const old = t[key].find(q => q.id === m.id), sig = JSON.stringify([m.title, m.text, m.date]); if (old && old.by && old.sig === JSON.stringify([old.title, old.text, old.date])) Object.assign(old, { title: m.title, text: m.text, date: m.date, sig }); } // their edits come through unless I changed it too
          for (const m of take(src, t[key])) { t[key].push({ ...m, ...(m.photo !== undefined ? { photo: t.media.some(q => q.id === m.photo) ? m.photo : null } : {}), sig: JSON.stringify([m.title, m.text, m.date]) }); seen.add(m.id); }
          t[key].sort((a, b) => a.date.localeCompare(b.date));
        }
        for (const k of v.people.length ? v.people : ["_me"]) { const q = idFor(k); if (!t.people.includes(q)) t.people.push(q); } if (isNew && !t.people.length) t.people.push("me");
        const refs = (t.sh || []).slice(); for (const r of v.refs) if (r.f !== sid && !refs.some(q => q.f === r.f && q.id === r.id)) refs.push(r); t.sh = refs; t.shSeen = [...seen]; sortMedia(t); if (!t.cover) t.cover = t.media.some(m => m.id === v.cover) ? v.cover : (t.media.find(m => m.kind === "photo") || {}).id || null;
        if (isNew) { S.visits.push(t); fresh++; } else upd++; locate(t);
      }
      await saveNow(); sel.clear(); refresh(); showWarnings(); closeModal(); toast(`${fresh ? plural(fresh, "trip") + " added" : ""}${fresh && upd ? ", " : ""}${upd ? plural(upd, "trip") + " updated" : ""}${ph ? ` · ${plural(ph, "new photo")}` : ""}`);
    } catch (e) { await saveNow(); refresh(); closeModal(); toast("Couldn't add everything. Free some space and open the file again."); }
  }
  return { open, pick, read, is };
})();
