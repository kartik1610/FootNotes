"use strict"; // keeps every name in this file out of the rest of Footnotes
// Turns a film into a video file on the viewer's own device.
{
  const lib = src => new Promise((ok, no) => { if (window.Mp4Muxer) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
  const pause = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });

  async function pickVideo() {
    if (!window.VideoEncoder) return null;
    for (const [w, h, codecs] of [[1080, 1920, ['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'avc1.64002a']], [720, 1280, ['avc1.64001f', 'avc1.42e01f']]])
      for (const codec of codecs) {
        const c = { codec, width: w, height: h, bitrate: w === 1080 ? 10e6 : 6e6, framerate: 30, avc: { format: 'avc' } };
        try { if ((await VideoEncoder.isConfigSupported(c)).supported) return c; } catch (e) { /* try the next */ }
      }
    return null;
  }
  async function pickAudio(sr) {
    if (!window.AudioEncoder) return null;
    for (const [codec, box] of [['mp4a.40.2', 'aac'], ['opus', 'opus']]) {
      const c = { codec, sampleRate: sr, numberOfChannels: 2, bitrate: 192000 };
      try { if ((await AudioEncoder.isConfigSupported(c)).supported) return { c, box }; } catch (e) { /* try the next */ }
    }
    return null;
  }

  async function encode(film, sound, { progress, cancelled }) {
    const v = await pickVideo(); if (!v) return record(film, sound, { progress, cancelled });
    await lib('journey/mp4-muxer.js');
    const a = sound && await pickAudio(sound.sampleRate), M = window.Mp4Muxer, target = new M.ArrayBufferTarget();
    const mux = new M.Muxer({ target, fastStart: 'in-memory', video: { codec: 'avc', width: v.width, height: v.height, frameRate: 30 }, ...(a ? { audio: { codec: a.box, sampleRate: sound.sampleRate, numberOfChannels: 2 } } : {}) });
    let fail = null; const stage = document.createElement('canvas'); stage.width = v.width; stage.height = v.height; const ctx = stage.getContext('2d', { alpha: false });
    const enc = new VideoEncoder({ output: (c, m) => mux.addVideoChunk(c, m), error: e => fail = e }); enc.configure(v);
    if (a) {
      const ae = new AudioEncoder({ output: (c, m) => mux.addAudioChunk(c, m), error: e => fail = e }); ae.configure(a.c);
      const L = sound.getChannelData(0), R = sound.getChannelData(1), step = 4800;
      for (let i = 0; i < L.length; i += step) { const n = Math.min(step, L.length - i), d = new Float32Array(n * 2); d.set(L.subarray(i, i + n)); d.set(R.subarray(i, i + n), n); const ad = new AudioData({ format: 'f32-planar', sampleRate: sound.sampleRate, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i / sound.sampleRate * 1e6), data: d }); ae.encode(ad); ad.close(); }
      await ae.flush(); ae.close();
    }
    for (let f = 0; f < film.N; f++) {
      if (fail) throw fail; if (cancelled()) { enc.close(); return null; }
      film.draw(ctx, f, v.width / 1080);
      const vf = new VideoFrame(stage, { timestamp: Math.round(f * 1e6 / 30), duration: 33333 }); enc.encode(vf, { keyFrame: f % 60 === 0 }); vf.close();
      progress((f + 1) / film.N);
      while (enc.encodeQueueSize > 6) await new Promise(r => setTimeout(r, 4));
      if (f % 2) await pause();
    }
    await enc.flush(); enc.close(); if (fail) throw fail; mux.finalize();
    return { blob: new Blob([target.buffer], { type: 'video/mp4' }), ext: 'mp4', width: v.width, sound: a ? a.box : null };
  }

  // Older browsers: film the canvas as it plays, in real time.
  async function record(film, sound, { progress, cancelled }) {
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) throw new Error('unsupported');
    const type = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)); if (!type) throw new Error('unsupported');
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const ctx = c.getContext('2d', { alpha: false }); film.draw(ctx, 0, 1);
    const st = c.captureStream(30), ac = new AudioContext(); if (sound) { const s = ac.createBufferSource(), d = ac.createMediaStreamDestination(); s.buffer = sound; s.connect(d); d.stream.getAudioTracks().forEach(t => st.addTrack(t)); s.start(); }
    const rec = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: 10e6 }), parts = []; rec.ondataavailable = e => e.data.size && parts.push(e.data); rec.start(1000); const t0 = performance.now();
    await new Promise(r => { const go = () => { const f = Math.floor((performance.now() - t0) / 1000 * 30); if (f >= film.N || cancelled()) return r(); film.draw(ctx, f, 1); progress(f / film.N); requestAnimationFrame(go); }; go(); });
    await new Promise(r => { rec.onstop = r; rec.stop(); }); ac.close(); if (cancelled()) return null;
    return { blob: new Blob(parts, { type: type.split(';')[0] }), ext: type.includes('mp4') ? 'mp4' : 'webm', width: 1080, sound: sound ? 'yes' : null };
  }
  window.encodeFilm = encode;
}
