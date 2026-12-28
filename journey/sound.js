"use strict"; // keeps every name in this file out of the rest of Atlas
// Composes the soundtrack for a film: a steady synth bed, a whoosh for every
// flight, a soft bell on each arrival and a swell as the map opens out.
{
  const hz = m => 440 * 2 ** ((m - 69) / 12);
  async function makeSound(film) {
    const sr = 48000, len = film.len, ac = new OfflineAudioContext(2, sr * len, sr), t0 = film.jend, k = film.k;
    const out = ac.createGain(), bed = ac.createGain(), fx = ac.createGain(), wet = ac.createConvolver(), wetG = ac.createGain();
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
    const noise = ac.createBuffer(1, sr * 2, sr); { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rnd(); }
    const ir = ac.createBuffer(2, sr * 1.5, sr); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = rnd() * Math.exp(-i / sr * 4.2); }
    wet.buffer = ir; wetG.gain.value = .13; bed.connect(out); fx.connect(out); fx.connect(wet); wet.connect(wetG); wetG.connect(out); out.connect(ac.destination);
    const node = (type, f, q) => { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = f; if (q) n.Q.value = q; return n; };
    const env = (t, a, peak, d) => { const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); return g; };
    const tone = (type, f, t, a, peak, d, dest, pan) => { if (t >= len) return; const o = ac.createOscillator(), g = env(t, a, peak, d); o.type = type; o.frequency.value = f; o.connect(g); let e = g; if (pan) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p); e = p; } e.connect(dest); o.start(t); o.stop(Math.min(len, t + a + d + .02)); return o; };
    const hiss = (t, d, peak, filt) => { if (t >= len) return; const s = ac.createBufferSource(), g = env(t, .001, peak, d); s.buffer = noise; s.connect(filt).connect(g); g.connect(bed); s.start(t, (t * 7) % 1.5, d + .03); };
    const CH = [[57, 60, 64, 69], [53, 57, 60, 65], [48, 55, 60, 64], [55, 59, 62, 67]];
    const lpBass = node('lowpass', 520), lpPad = node('lowpass', 1300); lpBass.connect(bed); lpPad.connect(bed);
    const stop = t0 + .1;
    for (let b = 0; b * 2 < len; b++) {
      const t = b * 2, c = t < stop ? CH[b % 4] : CH[0];
      c.forEach((m, i) => [-6, 6].forEach(dt => { const o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = dt; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.032, t + .35); g.gain.setValueAtTime(.032, t + 1.8); g.gain.linearRampToValueAtTime(0, t + 2.35); p.pan.value = (i - 1.5) / 2.2 * Math.sign(dt); o.connect(g).connect(p).connect(lpPad); o.start(t); o.stop(Math.min(len, t + 2.4)); }));
      for (let s = 0; s < 16; s++) {
        const q = t + s * .125; if (q >= stop) break; const m = c[[0, 1, 2, 3, 2, 1, 3, 2][s % 8]] + 12 + (s > 11 ? 12 : 0), pan = .5 * Math.sin(s * 1.7);
        tone('triangle', hz(m), q, .003, .085, .28, bed, pan || .01); tone('triangle', hz(m), q + .375, .003, .026, .28, bed, -pan || .01);
        if (s % 2 === 0) tone('sawtooth', hz(c[0] - (c[0] > 54 ? 24 : 12) + (s % 8 === 6 ? 12 : 0)), q, .004, b ? .24 : .12, .2, lpBass);
        if (b && s % 4 === 0) { const o = tone('sine', 120, q, .002, .55, .26, bed); if (o) { o.frequency.setValueAtTime(130, q); o.frequency.exponentialRampToValueAtTime(45, q + .09); } hiss(q + .25, .05, .07, node('highpass', 7500)); if (s % 8 === 4) hiss(q, .16, .16, node('bandpass', 2400, .6)); }
      }
    }
    const whoosh = (t, d, peak, a, z) => { t = Math.max(0, t); if (t >= len) return; const s = ac.createBufferSource(), f = node('bandpass', 300, .8), g = ac.createGain(), p = ac.createStereoPanner(); s.buffer = noise; s.loop = true; f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(2600, t + d * .55); f.frequency.exponentialRampToValueAtTime(420, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + d * .55); g.gain.linearRampToValueAtTime(0, t + d); p.pan.setValueAtTime(a, t); p.pan.linearRampToValueAtTime(z, t + d); s.connect(f).connect(g).connect(p).connect(fx); s.start(t); s.stop(Math.min(len, t + d)); };
    const PEN = [81, 84, 86, 88, 91, 93];
    film.events.forEach((e, j) => { if (e.m === 'link') return; if (e.m === 'plane') whoosh(e.s - .05, Math.min(2.4, Math.max(.55, e.e - e.s + .1)), .42, j % 2 ? -.6 : .6, j % 2 ? .6 : -.6); const f = hz(PEN[j % 6]); tone('sine', f, e.e, .002, .075, .5, fx, .3 * (-1) ** j); tone('sine', f * 2.76, e.e, .002, .02, .15, fx, .01); });
    whoosh(t0 - .6 * k, 1.7 * k, .5, -.4, .4); whoosh(t0 + 1.4 * k, 1.8 * k, .6, .4, -.4); tone('sine', 41, t0 + .3 * k, .01, .55, 1.6, fx, .01);
    [69, 76, 81, 88].forEach((m, i) => tone('sine', hz(m), t0 + 2.9 * k + i * .06, .005, .09, 1.6, fx, (i - 1.5) / 2));
    const buf = await ac.startRendering();
    // level it like other Reels: even loudness, no clipping, soft fade at the end
    let e = 0; const chans = [0, 1].map(c => buf.getChannelData(c)), n = chans[0].length; chans.forEach(d => { for (let i = 0; i < n; i += 5) e += d[i] * d[i]; }); const g = .19 / Math.sqrt(e / (n / 5 * 2)), fade = sr * .9;
    chans.forEach(d => { for (let i = 0; i < n; i++) { const r = n - i, v = Math.tanh(d[i] * g * 1.05) * .86; d[i] = r < fade ? v * (r / fade) ** 1.5 : v; } });
    return buf;
  }
  window.makeSound = makeSound;
}
