"use strict";
/* Scrapbook: turns one trip into pages (A4 shape) that can be shared as a PDF or as pictures. Everything is drawn on this device. */
window.Scrapbook = (() => {
  const W = 1240, H = 1754, INK = "#3a2f25", SOFT = "#8a765f", TAPE = ["#d98a6a", "#e3b768", "#86bdb2", "#b39ab5"], HAND = "Caveat, cursive", SERIF = "Fraunces, Georgia, serif";
  const MAX = 48;
  let job = 0;

  // ---------- drawing ----------
  function page(seed) {
    const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d"), r = rng(seed);
    x.fillStyle = "#f4ebda"; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 900; i++) { x.fillStyle = r() > .5 ? "rgba(120,95,60,.07)" : "rgba(255,255,255,.35)"; x.fillRect(r() * W, r() * H, 1 + r() * 3, 1 + r() * 3); }
    x.strokeStyle = "rgba(138,118,95,.35)"; x.lineWidth = 3; x.setLineDash([14, 12]); x.strokeRect(38, 38, W - 76, H - 76); x.setLineDash([]);
    return { c, x, r };
  }
  function tape(x, cx, cy, w, rot, col) { x.save(); x.translate(cx, cy); x.rotate(rot); x.globalAlpha = .72; x.fillStyle = col; x.fillRect(-w / 2, -21, w, 42); x.globalAlpha = .25; x.fillStyle = "#fff"; for (let i = -w / 2 + 8; i < w / 2 - 6; i += 22) x.fillRect(i, -21, 9, 42); x.restore(); }
  // A print with a white border that fits inside mw x mh. Returns its height.
  function print(x, im, cx, cy, mw, mh, rot, cap, col) {
    const pad = 22, foot = cap ? 74 : pad, a = Math.max(.68, Math.min(1.6, im.width / im.height)); let w = mw - pad * 2, h = w / a; if (h > mh - pad - foot) { h = mh - pad - foot; w = h * a; }
    const cw = w + pad * 2, ch = h + pad + foot; x.save(); x.translate(cx, cy); x.rotate(rot);
    x.shadowColor = "rgba(60,40,20,.32)"; x.shadowBlur = 26; x.shadowOffsetY = 9; x.fillStyle = "#fffdf8"; x.fillRect(-cw / 2, -ch / 2, cw, ch); x.shadowColor = "transparent"; x.shadowBlur = 0; x.shadowOffsetY = 0;
    const s = Math.max(w / im.width, h / im.height), sw = w / s, sh = h / s; x.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, -w / 2, -ch / 2 + pad, w, h);
    if (cap) { x.fillStyle = INK; x.font = `500 44px ${HAND}`; x.textAlign = "center"; x.fillText(cap, 0, ch / 2 - 24, w); }
    tape(x, 0, -ch / 2, Math.min(190, cw * .4), -.05, col); x.restore(); return ch;
  }
  function lines(x, text, maxW) {
    const out = []; for (const para of String(text || "").split("\n")) {
      let l = ""; for (let w of para.split(/[ \t]+/)) {
        while (x.measureText(w).width > maxW && w.length > 1) { let n = w.length - 1; while (n > 1 && x.measureText(w.slice(0, n)).width > maxW) n--; if (l) { out.push(l); l = ""; } out.push(w.slice(0, n)); w = w.slice(n); }
        const t = l ? l + " " + w : w; if (l && x.measureText(t).width > maxW) { out.push(l); l = w; } else l = t;
      } out.push(l);
    } while (out.length && !out[out.length - 1]) out.pop(); return out;
  }
  function fitFont(x, text, maxW, size, face) { do x.font = `700 ${size}px ${face}`; while (x.measureText(text).width > maxW && (size -= 4) > 44); return size; }
  function heart(x, cx, cy, s, col) { x.save(); x.translate(cx, cy); x.scale(s, s); x.fillStyle = col; x.beginPath(); x.moveTo(0, 9); x.bezierCurveTo(-16, -3, -9, -16, 0, -7); x.bezierCurveTo(9, -16, 16, -3, 0, 9); x.fill(); x.restore(); }
  function trail(x, pts) { x.save(); x.strokeStyle = "rgba(217,138,106,.6)"; x.lineWidth = 6; x.lineCap = "round"; x.setLineDash([2, 20]); x.beginPath(); x.moveTo(...pts[0]); for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [c, d] = pts[i]; x.bezierCurveTo(a + (c - a) * .1 + 130, b + (d - b) * .4, c - (c - a) * .1 - 130, d - (d - b) * .4, c, d); } x.stroke(); x.restore(); }
  function stampMap(x, v, cx, cy, s) { // a small map of the country with the place marked
    const f = countries.find(d => d.properties.name === v.country); if (!f) return; const p = d3.geoMercator().fitExtent([[-s / 2 + 24, -s / 2 + 24], [s / 2 - 24, s / 2 - 24]], f), g = d3.geoPath(p, x), at = p([v.lon, v.lat]);
    x.save(); x.translate(cx, cy); x.rotate(.06); x.shadowColor = "rgba(60,40,20,.28)"; x.shadowBlur = 18; x.shadowOffsetY = 6; x.fillStyle = "#fffdf8"; x.fillRect(-s / 2, -s / 2, s, s); x.shadowColor = "transparent"; x.shadowBlur = 0; x.shadowOffsetY = 0;
    x.fillStyle = "#cfe0da"; x.fillRect(-s / 2 + 13, -s / 2 + 13, s - 26, s - 26); x.beginPath(); x.rect(-s / 2 + 13, -s / 2 + 13, s - 26, s - 26); x.clip(); x.beginPath(); g(f); x.fillStyle = "#e9d9b8"; x.fill(); x.strokeStyle = "#a8906c"; x.lineWidth = 2; x.stroke();
    if (at) { x.fillStyle = "#c9573a"; x.beginPath(); x.arc(at[0], at[1], 11, 0, 7); x.fill(); x.fillStyle = "#fff"; x.beginPath(); x.arc(at[0], at[1], 4, 0, 7); x.fill(); } x.restore();
  }

  // ---------- photos ----------
  const toCanvas = (im, max) => { const w = im.naturalWidth, h = im.naturalHeight, s = Math.min(1, max / Math.max(w, h)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s)); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); return c; };
  async function photo(m, max) { // the original when it opens without asking, else the preview
    if (m.kind !== "video") { try { const b = await originalOf(m); if (b) { const u = URL.createObjectURL(b), im = await loadImg(u); const c = im && toCanvas(im, max); URL.revokeObjectURL(u); if (c) return c; } } catch (e) { } }
    const im = await loadImg(await mediaURL(m.id, true)); return im && im.naturalWidth ? toCanvas(im, max) : null;
  }
  const taken = (v, m) => { const d = (m.taken || "").slice(0, 10); return d && d >= v.start && d <= v.end ? d : null; };

  // ---------- pages ----------
  const SLOTS = { 1: [[620, 860, 980, 1150]], 2: [[560, 530, 880, 700], [690, 1260, 860, 680]], 3: [[420, 370, 660, 500], [820, 875, 660, 500], [420, 1380, 660, 500]], 4: [[342, 480, 505, 690], [898, 550, 505, 690], [342, 1220, 505, 690], [898, 1290, 505, 690]] };
  function groups(n) { const g = []; while (n > 0) { const k = n === 5 ? 3 : n <= 4 ? n : g.length % 2 ? 4 : 3; g.push(k); n -= k; } return g; }
  async function build(v, o, say, alive) {
    try { await Promise.all([`500 46px ${HAND}`, `700 46px ${HAND}`, `700 90px ${SERIF}`].map(f => document.fonts.load(f))); } catch (e) { }
    const out = []; let missed = 0; const keep = async c => { const b = await new Promise(r => c.toBlob(r, "image/jpeg", .88)); c.width = c.height = 0; if (!b) throw new Error("page"); out.push(b); };
    const all = v.media.filter(m => o.pick.has(m.id)), mems = o.memories ? v.memories : [], used = new Set(mems.map(m => m.photo).filter(Boolean)), cov = all.find(m => m.id === v.cover) || all[0];
    { // cover
      say("Making the cover"); const { x, c } = page(v.id + "c"); let im = cov ? await photo(cov, 1500) : null; if (!im) { const s = await loadImg(sceneURI(v.place + "hero")); im = document.createElement("canvas"); im.width = 1200; im.height = 900; im.getContext("2d").drawImage(s, 0, 0, 1200, 900); }
      trail(x, [[70, 90], [1160, 180], [1120, 1040], [1010, 1330]]); print(x, im, 620, 630, 1000, 980, -.025, "", TAPE[0]);
      x.fillStyle = INK; x.textAlign = "left"; const sz = fitFont(x, o.title, 1060, 128, SERIF); x.fillText(o.title, 96, 1290, 1060);
      x.font = `500 60px ${HAND}`; x.fillStyle = "#7a4a36"; let y = 1290 + 84; for (const l of lines(x, o.line, 700).slice(0, 2)) { x.fillText(l, 98, y); y += 62; }
      if (o.names) { const n = v.people.filter(i => i !== "me").map(i => person(i).name).join(", "); if (n) { x.fillStyle = SOFT; for (const l of lines(x, "with " + n, 700).slice(0, 2)) { x.fillText(l, 98, y); y += 62; } } }
      heart(x, 118, y + 6, 2.2, TAPE[0]); stampMap(x, v, 1000, 1500, 310); x.font = "600 24px Inter, sans-serif"; x.fillStyle = "#a8977d"; x.fillText("Made with Footnotes", 98, H - 82); await keep(c);
    }
    // memories, flowing down the page
    let pg = null, y = 0, n = 0; const TOP = 130, END = H - 110, LH = 58, fresh = () => { pg = page(v.id + "m" + n++); y = TOP; }, flush = async () => { if (pg) { await keep(pg.c); pg = null; } };
    const write = async (title, date, text, im, k) => {
      if (!pg) fresh(); let x = pg.x; const side = k % 2, pw = im ? 470 : 0, tw = im ? 560 : 1040; x.font = `700 54px ${SERIF}`; const T = lines(x, title, tw).slice(0, 3); x.font = `500 50px ${HAND}`; let B = lines(x, text, tw); const headH = T.length * 62 + (date ? 56 : 0) + 20;
      const ph = im ? 520 : 0, whole = Math.max(ph, headH + B.length * LH); if (y > TOP && y + Math.min(whole, 760) > END) { await flush(); fresh(); x = pg.x; }
      const tx = im && !side ? 96 + pw + 50 : 100; if (im) print(x, im, side ? W - 96 - pw / 2 : 96 + pw / 2, y + 250, pw, 520, side ? .035 : -.035, "", TAPE[k % 4]);
      let ty = y + 50; x.textAlign = "left"; x.fillStyle = INK; x.font = `700 54px ${SERIF}`; for (const l of T) { x.fillText(l, tx, ty); ty += 62; } if (date) { x.font = `500 44px ${HAND}`; x.fillStyle = "#b0603f"; x.fillText(date, tx, ty); ty += 56; } ty += 12;
      let left = tx, width = tw, bottom = y + ph; for (let i = 0; i < B.length; i++) {
        if (im && width === tw && ty > bottom + 40) { x.font = `500 50px ${HAND}`; B = B.slice(0, i).concat(lines(x, B.slice(i).join(" "), 1040)); left = 100; width = 1040; }
        if (ty > END) { await flush(); fresh(); x = pg.x; ty = TOP + 40; left = 100; if (width !== 1040) { x.font = `500 50px ${HAND}`; B = B.slice(0, i).concat(lines(x, B.slice(i).join(" "), 1040)); width = 1040; } bottom = 0; }
        if (i >= B.length) break; x.font = `500 50px ${HAND}`; x.fillStyle = INK; x.fillText(B[i], left, ty); x.strokeStyle = "rgba(138,118,95,.28)"; x.lineWidth = 2; x.beginPath(); x.moveTo(left, ty + 14); x.lineTo(left + width, ty + 14); x.stroke(); ty += LH;
      } y = Math.max(ty, bottom) + 70;
    };
    for (let k = 0; k < mems.length; k++) { if (!alive()) return null; say(`Writing memory ${k + 1} of ${mems.length}`); const m = mems[k], md = m.photo && o.pick.has(m.photo) && v.media.find(q => q.id === m.photo); const im = md ? await photo(md, 900) : null; await write(m.title, m.date ? fmt(m.date) : "", m.text, im, k); }
    const rest = all.filter(m => !used.has(m.id) && !(m === cov && all.length > 1)), ims = []; let i = 0, gi = 0;
    if (pg && END - y > 480 && rest.length) { // fill the space under the last memory
      const two = rest.length > 1, hh = Math.min(700, END - y); for (const [j, m] of rest.splice(0, two ? 2 : 1).entries()) { const im = await photo(m, 1100), d = taken(v, m); if (im) print(pg.x, im, two ? (j ? 898 : 342) : 620, y + hh / 2, two ? 505 : 760, hh, (j ? 1 : -1) * .025, d ? fmtShort(d) : "", TAPE[(mems.length + j) % 4]); else missed++; }
    } await flush();
    for (const m of rest) { if (!alive()) return null; say(`Placing photo ${++i} of ${rest.length}`); const im = await photo(m, 1300); if (im) ims.push([m, im]); else missed++; if (ims.length >= 8 && rest.length - i > 5) await sheet(ims.splice(0, gi % 2 ? 4 : 3)); }
    for (const k of groups(ims.length)) await sheet(ims.splice(0, k));
    async function sheet(set) {
      const { x, c, r } = page(v.id + "p" + gi), s = SLOTS[set.length]; if (s.length > 1) trail(x, [[70, 300], ...s.map(q => [q[0], q[1]]), [W - 80, H - 200]]);
      set.forEach(([m, im], j) => { const d = taken(v, m); print(x, im, s[j][0], s[j][1], s[j][2], s[j][3], (j % 2 ? 1 : -1) * (.015 + r() * .035), d ? fmtShort(d) : "", TAPE[(gi + j) % 4]); im.width = im.height = 0; });
      heart(x, gi % 2 ? 110 : W - 110, H - 105, 2.4, TAPE[gi % 4]); gi++; await keep(c);
    }
    if (o.notes && v.notes.length) { for (let k = 0; k < v.notes.length; k++) await write(k ? "" : "Notes", fmt(v.notes[k].date), v.notes[k].text, null, k); await flush(); }
    return { pages: out, missed };
  }

  // ---------- PDF: one JPEG per A4 page ----------
  async function pdf(pages, title, o = {}) { // o.zip: file kept inside the PDF, o.link: address the page opens
    const enc = new TextEncoder(), parts = [], at = []; let pos = 0; const add = b => { const u = typeof b === "string" ? enc.encode(b) : b; parts.push(u); pos += u.length; }, obj = (n, s) => { at[n] = pos; add(`${n} 0 obj\n${s}\nendobj\n`); };
    const N = pages.length, hex = "FEFF" + [...Array(title.length)].map((_, i) => title.charCodeAt(i).toString(16).padStart(4, "0")).join(""); add("%PDF-1.4\n"); add(new Uint8Array([37, 226, 227, 207, 211, 10])); const mark = parts.length; if (o.zip) add("%FNZIP 000000000000 000000000000\n");
    const Z = 4 + N * 3; obj(1, `<</Type/Catalog/Pages 2 0 R${o.zip ? `/Names<</EmbeddedFiles<</Names[(trips.zip) ${Z} 0 R]>>>>` : ""}>>`); obj(2, `<</Type/Pages/Count ${N}/Kids[${pages.map((_, i) => `${4 + i * 3} 0 R`).join(" ")}]>>`); obj(3, `<</Title<${hex}>/Creator(Footnotes)>>`);
    for (let i = 0; i < N; i++) {
      const a = 4 + i * 3, d = new Uint8Array(await pages[i].arrayBuffer()), s = `q 595 0 0 842 0 0 cm /I Do Q`;
      obj(a, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</I ${a + 2} 0 R>>>>/Contents ${a + 1} 0 R${o.link && !i ? `/Annots[<</Type/Annot/Subtype/Link/Rect[40 60 555 420]/Border[0 0 0]/A<</S/URI/URI(${o.link})>>>>]` : ""}>>`); obj(a + 1, `<</Length ${s.length}>>\nstream\n${s}\nendstream`);
      at[a + 2] = pos; add(`${a + 2} 0 obj\n<</Type/XObject/Subtype/Image/Width ${W}/Height ${H}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${d.length}>>\nstream\n`); add(d); add("\nendstream\nendobj\n");
    }
    if (o.zip) { obj(Z, `<</Type/Filespec/F(trips.zip)/EF<</F ${Z + 1} 0 R>>>>`); at[Z + 1] = pos; add(`${Z + 1} 0 obj\n<</Type/EmbeddedFile/Length ${o.zip.size}>>\nstream\n`); const f = n => String(n).padStart(12, "0"); parts[mark] = enc.encode(`%FNZIP ${f(pos)} ${f(o.zip.size)}\n`); parts.push(o.zip); pos += o.zip.size; add("\nendstream\nendobj\n"); }
    const x = pos, T = Z + (o.zip ? 2 : 0); add(`xref\n0 ${T}\n0000000000 65535 f \n` + [...Array(T - 1)].map((_, i) => String(at[i + 1]).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<</Size ${T}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${x}\n%%EOF`); return new Blob(parts, { type: "application/pdf" });
  }
  async function sharePictures(pages, base, title) {
    const fs = pages.map((b, i) => new File([b], `${base}_${String(i + 1).padStart(2, "0")}.jpg`, { type: "image/jpeg" }));
    if (fs.length <= 10 && navigator.canShare && navigator.canShare({ files: fs })) { try { await navigator.share({ files: fs, title }); return; } catch (e) { if (e.name === "AbortError") return; } }
    if (fs.length === 1) return shareBlob(pages[0], fs[0].name, title); const z = new JSZip(); fs.forEach(f => z.file(f.name, f)); shareBlob(await z.generateAsync({ type: "blob", compression: "STORE" }), `${base}_pictures.zip`, title);
  }

  // ---------- dialogs ----------
  function open(v, prev) {
    const ph = v.media.filter(m => m.kind !== "video" || m.hasThumb); if (!ph.length && !v.memories.length) return toast("Add a photo or a memory first");
    const o = prev || { title: v.place, line: v.home ? homeYears(v) : v.start === v.end ? fmt(v.start) : `${fmtShort(v.start)} – ${fmt(v.end)}`, memories: v.memories.length > 0, names: false, notes: false, pick: new Set(ph.length <= MAX ? ph.map(m => m.id) : [...Array(MAX)].map((_, i) => ph[Math.floor(i * ph.length / MAX)].id)) };
    const others = v.people.some(i => i !== "me"), box = (id, on, t, s) => `<label class="tlr"><input type="checkbox" id="${id}" ${on ? "checked" : ""}><span><b>${t}</b>${s ? `<small>${s}</small>` : ""}</span></label>`;
    modal(`<h3>📖 Scrapbook</h3><label>Title</label><input class="field" id="sbT" maxlength="60" value="${esc(o.title)}"><label>Line under it</label><input class="field" id="sbL" maxlength="90" value="${esc(o.line)}">
      ${v.memories.length ? box("sbM", o.memories, `Memories (${v.memories.length})`) : ""}${others ? box("sbN", o.names, "Who I went with", "Prints their names on the cover.") : ""}${v.notes.length ? box("sbO", o.notes, `Notes (${v.notes.length})`, "Off by default, as notes can be private.") : ""}
      ${ph.length ? `<label>Photos · <span id="sbC"></span></label><p class="tlp">Tap a photo to leave it out.</p><div class="swatches sbs">${ph.map(m => `<button class="sw ${o.pick.has(m.id) ? "on" : ""}" data-sb="${m.id}" ${bg(m)}></button>`).join("")}</div>` : ""}
      <div class="actions"><button class="btn ghost" id="cx">Cancel</button><button class="btn" id="ok">Make scrapbook</button></div>`, r => {
      const q = s => r.querySelector(s), cnt = () => { if (q("#sbC")) q("#sbC").textContent = `${o.pick.size} of ${ph.length}`; }; cnt(); q("#cx").onclick = closeModal;
      r.querySelectorAll("[data-sb]").forEach(b => b.onclick = () => { const id = b.dataset.sb; if (o.pick.has(id)) o.pick.delete(id); else if (o.pick.size >= MAX) return toast(`Up to ${MAX} photos`); else o.pick.add(id); b.classList.toggle("on", o.pick.has(id)); cnt(); });
      q("#ok").onclick = () => { o.title = q("#sbT").value.trim() || v.place; o.line = q("#sbL").value.trim(); for (const [k, s] of [["memories", "#sbM"], ["names", "#sbN"], ["notes", "#sbO"]]) if (q(s)) o[k] = q(s).checked; if (!o.pick.size && !(o.memories && v.memories.length)) return toast("Pick at least one photo or memory"); make(v, o); };
    });
  }
  async function make(v, o) {
    stopSpin(); const me = ++job, id = v.id, alive = () => me === job && $("#modal").classList.contains("show") && !!$("#sbS");
    if (FS.h && !FS.ok && v.media.some(m => m.path && o.pick.has(m.id))) { await fsReconnect(); v = S.visits.find(x => x.id === id) || v; }
    modal(`<h3>📖 Making your scrapbook</h3><p class="tlp" id="sbS" aria-live="polite">Starting…</p><div class="actions"><button class="btn ghost" id="cx">Cancel</button></div>`, r => r.querySelector("#cx").onclick = () => { job++; closeModal(); });
    let res, doc; try { res = await build(v, o, t => { const s = $("#sbS"); if (s && me === job) s.textContent = t + "…"; }, alive); if (!res || !alive()) return; doc = await pdf(res.pages, o.title); } catch (e) { if (me === job) { closeModal(); toast("Couldn't make the scrapbook. Try fewer photos."); } return; }
    if (!alive()) return; const us = res.pages.map(b => URL.createObjectURL(b)), n = us.length, base = `${o.title.normalize("NFC").replace(/[^\p{L}\p{M}\p{N}\- ]+/gu, "").trim().replace(/\s+/g, "_") || "Trip"}_scrapbook`, free = () => us.forEach(u => URL.revokeObjectURL(u));
    modal(`<h3>📖 ${esc(o.title)}</h3><p class="tlp">${n} page${n > 1 ? "s" : ""}. Swipe to look through.${res.missed ? ` ${res.missed} photo${res.missed > 1 ? "s" : ""} couldn't be opened and ${res.missed > 1 ? "are" : "is"} left out.` : ""}</p><div class="sbp">${us.map((u, i) => `<img src="${u}" alt="Page ${i + 1}">`).join("")}</div>
      <div class="row" style="margin:6px 0 0"><button class="btn" id="sbP">↗ Share or save PDF</button><button class="btn ghost" id="sbI">As pictures</button></div><div class="actions"><button class="btn ghost" id="bk" style="margin-right:auto">Change</button><button class="btn ghost" id="cx">Close</button></div>`, r => {
      r.querySelector("#cx").onclick = () => { free(); closeModal(); }; r.querySelector("#bk").onclick = () => { free(); open(v, o); }; r.querySelector("#sbP").onclick = () => shareBlob(doc, base + ".pdf", o.title); r.querySelector("#sbI").onclick = () => sharePictures(res.pages, base, o.title);
    });
  }
  return { open, _build: build, _pdf: pdf };
})();
