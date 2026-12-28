'use strict';
/* Le micro et l'import : tout devient un petit WAV mono, fabriqué dans la page (n'importe quel fichier audio ou vidéo que le
   navigateur sait lire). Rien ne part avant que la prise soit finie. */
(function (DS) {
  const RATE = 22050, LONGEST = 178;
  function wav(samples, rate) {
    const bytes = new ArrayBuffer(44 + samples.length * 2), v = new DataView(bytes), tag = (i, s) => [...s].forEach((c, j) => v.setUint8(i + j, c.charCodeAt(0)));
    tag(0, 'RIFF'); v.setUint32(4, bytes.byteLength - 8, true); tag(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); tag(36, 'data'); v.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i++) v.setInt16(44 + 2 * i, Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), true);
    return new File([bytes], 'prise.wav', {type: 'audio/wav'});
  }
  async function shrink(buffer, longest = LONGEST) {
    const seconds = Math.min(longest, buffer.duration), off = new OfflineAudioContext(1, Math.max(1, Math.floor(seconds * RATE)), RATE), src = off.createBufferSource();
    src.buffer = buffer; src.connect(off.destination); src.start();
    const data = (await off.startRendering()).getChannelData(0);
    let peak = 0; for (const x of data) peak = Math.max(peak, Math.abs(x));
    if (peak > .002 && peak < .5) for (let i = 0; i < data.length; i++) data[i] *= .7 / peak;     // une prise faible reste lisible
    return {file: wav(data, RATE), peak, seconds, cut: buffer.duration > longest + .5};
  }
  // Le navigateur ouvre lui-même la plupart des fichiers. Les autres (AMR, WMA, AIFF, MKV…) et les très gros passent par DÉCLIC, qui en rend le début.
  async function fromFile(file, longest = LONGEST, hooks = {}) {
    const ctx = new AudioContext(), open = async f => shrink(await ctx.decodeAudioData(await f.arrayBuffer()), longest);
    try {
      if (file.size < 120e6) try { return await open(file); } catch (e) { if (!DS.learnerId) throw Error('Ce fichier ne contient pas de son lisible.'); }
      const got = await convert(DS.learnerId, file, 'son', longest, hooks); return got && {...await open(got.file), cut: got.whole > longest + .5};
    } finally { ctx.close().catch(() => {}); }
  }
  /* onLevel(0..1, secondes) pendant la prise. stop() rend la prise, cancel() l'oublie. */
  async function record({onLevel = () => {}, longest = LONGEST, onFull = () => {}} = {}) {
    if (!navigator.mediaDevices?.getUserMedia) throw Error('Ce navigateur ne donne pas accès au micro. Importe plutôt un enregistrement.');
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({audio: {channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false}}); }
    catch (e) { throw Error('Le micro est bloqué. Autorise-le dans la barre d’adresse, ou importe un enregistrement.'); }
    const ctx = new AudioContext(); await ctx.resume();
    const input = ctx.createMediaStreamSource(stream), node = ctx.createScriptProcessor(4096, 1, 1), blocks = []; let size = 0, open = true;
    node.onaudioprocess = e => {
      if (!open) return;
      const block = e.inputBuffer.getChannelData(0).slice(); blocks.push(block); size += block.length;
      let s = 0; for (const x of block) s += x * x;
      onLevel(Math.min(1, Math.max(0, (20 * Math.log10(Math.sqrt(s / block.length) + 1e-6) + 62) / 45)), size / ctx.sampleRate);
      if (size / ctx.sampleRate >= longest) { open = false; onFull(); }
    };
    input.connect(node); node.connect(ctx.destination);
    const release = () => { open = false; node.onaudioprocess = null; node.disconnect(); input.disconnect(); stream.getTracks().forEach(t => t.stop()); };
    return {
      async stop() {
        release();
        const buffer = ctx.createBuffer(1, Math.max(1, size), ctx.sampleRate), data = buffer.getChannelData(0); let at = 0;
        for (const b of blocks) { data.set(b, at); at += b.length; }
        ctx.close().catch(() => {}); return shrink(buffer, longest);
      },
      cancel() { release(); ctx.close().catch(() => {}); },
    };
  }
  /* Envoie une prise et insiste : si DÉCLIC est occupé avec quelqu'un d'autre ou si la connexion saute, on attend et on recommence.
     La prise reste dans la page pendant ce temps ; elle n'est jamais perdue. */
  const LATER = new Set([429, 502, 503, 504, 520, 521, 522, 523, 524, 530]);
  // Seul XMLHttpRequest dit combien d'octets sont déjà partis.
  const post = (path, options, onUpload) => new Promise((ok, no) => {
    const x = new XMLHttpRequest(); x.open(options.method || 'POST', path); for (const [k, v] of Object.entries(options.headers || {})) x.setRequestHeader(k, v);
    x.upload.onprogress = e => { if (e.lengthComputable) onUpload(100 * e.loaded / e.total); }; x.onerror = x.onabort = () => no(Error('réseau'));
    x.onload = () => ok(new Response([204, 205, 304].includes(x.status) ? null : x.responseText, {status: x.status, headers: {'content-type': x.getResponseHeader('content-type') || 'application/json'}})); x.send(options.body);
  });
  async function send(path, options, {alive = () => true, onWait = () => {}, onUpload = null, patience = 75000} = {}) {
    const until = performance.now() + patience;
    for (let pause = 1200; ; pause = Math.min(5000, pause * 1.5)) {
      let r = null, note = null;
      try { r = await (onUpload ? post(path, options, onUpload) : fetch(path, options)); } catch (e) { /* connexion coupée : on réessaie */ }
      if (r && !LATER.has(r.status)) return r;
      if (r && r.status === 503) { note = await r.clone().json().catch(() => null); if (note) return r; }    // une ressource absente ne reviendra pas
      if (!alive()) return null;
      if (performance.now() + pause > until) throw Error(r && r.status === 429 ? 'Beaucoup de monde joue en ce moment. Ta prise est gardée ici : renvoie-la dans un instant.' : 'La connexion est coupée. Ta prise est gardée ici : renvoie-la quand elle revient.');
      onWait(r && r.status === 429 ? 'busy' : 'offline'); await new Promise(ok => setTimeout(ok, pause)); if (!alive()) return null;
    }
  }
  /* Un gros fichier part par morceaux : aucune limite de quinze secondes ni de quelques Mo, et une coupure ne fait renvoyer qu'un morceau. */
  const PIECE = /^(localhost|127\.|\[::1\])/.test(location.hostname) ? 16e6 : 6e6, room = id => `/api/atelier/${encodeURIComponent(id)}`;
  async function parcel(id, file, {alive = () => true, onWait, onUpload = () => {}} = {}) {
    if (file.size < 12) throw Error('Ce fichier est vide.'); if (file.size > 4e9) throw Error('Ce fichier dépasse 4 Go. Coupe-le, puis réessaie.');
    const uid = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
    for (let at = 0; at < file.size; at += PIECE) {
      const piece = file.slice(at, at + PIECE), r = await send(`${room(id)}/envoi/${uid}?debut=${at}`, {method: 'PUT', body: piece}, {alive, onWait, onUpload: p => onUpload(100 * (at + piece.size * p / 100) / file.size)});
      if (!r) return null; if (!r.ok) throw Error((await r.json().catch(() => ({}))).detail || 'Le fichier n’a pas pu être envoyé.');
    }
    return uid;
  }
  // want : « son » (un WAV) ou « video » (un MP4 que tout navigateur montre). Seul le début revient, la suite est laissée de côté.
  async function convert(id, file, want, longest, {alive = () => true, onWait, onUpload, onStage} = {}) {
    const sent = await parcel(id, file, {alive, onWait, onUpload}); if (!sent) return null;
    const r = await send(`${room(id)}/convertir`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({sent, want, longest: Math.min(180, longest)})}, {alive, onWait}); if (!r) return null;
    const d = await r.json().catch(() => ({})); if (!r.ok) throw Error(typeof d.detail === 'string' ? d.detail : 'Ce fichier ne convient pas.');
    const path = `${room(id)}/jobs/${d.token}`, made = await follow(path, {alive, onStage}); if (!made) return null;
    const got = await fetch(path + '/fichier', {cache: 'no-store'}); if (!got.ok) throw Error('Le fichier converti n’est pas revenu. Réessaie.');
    const file2 = new File([await got.blob()], want === 'son' ? 'prise.wav' : 'prise.mp4', {type: want === 'son' ? 'audio/wav' : 'video/mp4'}); fetch(path, {method: 'DELETE'}).catch(() => {});
    return {file: file2, sent, seconds: made.seconds, whole: made.whole};
  }
  const LISTS = {sound: 'audio/*,video/*,.wav,.flac,.mp3,.m4a,.aac,.ogg,.opus,.amr,.aif,.aiff,.caf,.wma,.mkv,.avi,.mov,.wmv,.3gp', video: 'video/*,.mp4,.m4v,.mov,.mkv,.webm,.avi,.wmv,.flv,.3gp,.mpg,.mpeg,.ts,.mts,.m2ts', page: 'image/*,application/pdf,.pdf,.heic,.heif,.avif,.tif,.tiff,.bmp,.webp'};
  /* Attend un travail du serveur, en montrant les étapes. */
  async function follow(path, {alive = () => true, onStage = () => {}} = {}) {
    for (let wait = 300, lost = 0; ; wait = Math.min(900, wait + 60)) {
      let r, s;
      try { r = await fetch(path, {cache: 'no-store'}); s = await r.json(); lost = 0; }
      catch (e) { if (++lost > 8) throw Error('La connexion est coupée. Ta prise est gardée ici : renvoie-la quand elle revient.'); await new Promise(ok => setTimeout(ok, 1500)); if (!alive()) return null; continue; }
      if (!alive()) return null;
      if (!r.ok) throw Error(typeof s.detail === 'string' ? s.detail : 'Analyse interrompue.');
      if (s.state === 'failed') throw Error(s.message); if (s.state === 'ready') return s.result;
      onStage(s.progress); await new Promise(ok => setTimeout(ok, wait)); if (!alive()) return null;
    }
  }
  // Le niveau du micro, en sept lames : on voit tout de suite s'il entend quelque chose.
  function meter() {
    const {h} = DS, bars = [60, 62, 64, 65, 67, 69, 71].map(m => h('i', {style: DS.notes.dye(m)})), node = h('div', {class: 'vu', 'aria-hidden': 'true'}, bars);
    return {node, set(v) { bars.forEach((b, i) => { const on = v * 7 > i + .3; b.classList.toggle('on', on); b.style.height = on ? `${18 + i * 6}px` : '14px'; }); }};
  }
  DS.recorder = {fromFile, parcel, convert, LISTS, record, send, follow, meter, wav, LONGEST};
})(window.DS);
