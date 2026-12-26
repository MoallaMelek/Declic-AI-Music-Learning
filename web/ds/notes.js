'use strict';
/* La musique à l'écran : le piano et sa voix, la ligne mélodique, le clavier, l'oreille du mode « note par note ».
   Une note est une tête posée sur la portée ; le trait qui la suit dit combien de temps on la tient ; son nom est écrit dessous.
   Pleine : jouée. Vide et cerclée de grenat : à reprendre. Les couleurs de notes sont une aide facultative, éteinte au départ.
   Aucune mesure d'exercice ne passe ici : les séances gardent leurs propres sons. */
(function (DS) {
  const {h} = DS;
  const NAMES = ['Do', 'Do♯', 'Ré', 'Mi♭', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'Si♭', 'Si'];
  const TOKEN = {0: 'do', 2: 're', 4: 'mi', 5: 'fa', 7: 'sol', 9: 'la', 11: 'si'};
  const STEP = [0, 0, 1, 2, 2, 3, 3, 4, 4, 5, 6, 6];       // degré écrit : la hauteur à l'écran suit le nom de la note
  // Dans un morceau en dièses (La lettre à Élise), la même touche s'écrit Ré♯ et non Mi♭. À appeler à l'ouverture de chaque morceau.
  const spelling = notes => { const has = new Set((notes || []).map(n => n[2] % 12)), sharp = has.has(3) && has.has(4) && !has.has(10); NAMES[3] = sharp ? 'Ré♯' : 'Mi♭'; STEP[3] = sharp ? 1 : 2; };
  const cls = m => ((m % 12) + 12) % 12;
  const nameOf = m => NAMES[cls(m)];
  const stepOf = m => STEP[cls(m)] + 7 * Math.floor(m / 12);
  // Couleur d'aide d'une note (utilisée seulement si l'apprenant l'allume) ; entre deux notes, le mélange des voisines.
  const dye = m => { const c = cls(m); return `--note:${TOKEN[c] ? `var(--n-${TOKEN[c]})` : `color-mix(in srgb,var(--n-${TOKEN[c - 1]}),var(--n-${TOKEN[c + 1]}))`}`; };
  const HELP = 'declic-couleurs';
  const colors = {on: () => document.documentElement.hasAttribute('data-couleurs'), set(v) { document.documentElement.toggleAttribute('data-couleurs', v); try { v ? localStorage.setItem(HELP, '1') : localStorage.removeItem(HELP); } catch (e) { /* mode privé */ } },
    control: () => { const b = h('button', {type: 'button', class: 'chip', 'aria-pressed': String(colors.on()), text: 'Couleurs des notes', onclick: () => { colors.set(!colors.on()); b.setAttribute('aria-pressed', String(colors.on())); }}); return b; }};
  try { if (localStorage.getItem(HELP)) colors.set(true); } catch (e) { /* mode privé */ }
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------------------------------------------------------------- piano
  const FILES = {C2: 36, Fs2: 42, C3: 48, Fs3: 54, A3: 57, C4: 60, Ds4: 63, Fs4: 66, A4: 69, C5: 72, Ds5: 75, Fs5: 78, C6: 84};
  const piano = (function () {
    let ctx = null, out = null, voices = [], timers = [];
    const loaded = new Map();
    function context() {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        out = ctx.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 4;
        const g = ctx.createGain(); g.gain.value = 1.5; out.connect(g).connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }
    const nearest = m => Object.entries(FILES).reduce((a, b) => Math.abs(b[1] - m) < Math.abs(a[1] - m) ? b : a)[0];
    function fetchSample(name) {
      if (!loaded.has(name)) loaded.set(name, fetch(`/web/assets/piano/${name}.mp3`).then(r => { if (!r.ok) throw Error(); return r.arrayBuffer(); })
        .then(b => context().decodeAudioData(b)).then(b => { loaded.set(name, b); return b; }).catch(() => { loaded.delete(name); return null; }));
      return Promise.resolve(loaded.get(name));
    }
    const prepare = midis => Promise.race([Promise.all([...new Set(midis.map(nearest))].map(fetchSample)), new Promise(r => setTimeout(r, 4000))]);
    function strike(m, at, dur, vol = 1) {
      const c = context(), g = c.createGain(), buffer = loaded.get(nearest(m)), hold = Math.max(.22, dur);
      let src;
      if (buffer && buffer.duration) { src = c.createBufferSource(); src.buffer = buffer; src.playbackRate.value = 2 ** ((m - FILES[nearest(m)]) / 12); }
      else { src = c.createOscillator(); src.type = 'triangle'; src.frequency.value = 440 * 2 ** ((m - 69) / 12); vol *= .4; }
      g.gain.setValueAtTime(vol, at); g.gain.setValueAtTime(vol, at + hold); g.gain.setTargetAtTime(0.0001, at + hold, .12);
      src.connect(g).connect(out); src.start(at); src.stop(at + hold + .8);
      const v = {src, g}; voices.push(v); src.onended = () => { voices = voices.filter(x => x !== v); };
    }
    function stop() {
      timers.forEach(clearTimeout); timers = [];
      for (const v of voices) { try { v.g.gain.cancelScheduledValues(0); v.g.gain.setTargetAtTime(0.0001, ctx.currentTime, .03); v.src.stop(ctx.currentTime + .2); } catch (e) { /* déjà fini */ } }
      voices = [];
    }
    return {
      prepare, stop,
      note(m, dur = .7) { context(); fetchSample(nearest(m)); strike(m, ctx.currentTime + .005, dur); },
      /* notes : [[temps, durée, hauteur]] ; onNote(i) au moment où l'on entend la note i. */
      async play(notes, bpm, {onNote = () => {}, onEnd = () => {}} = {}) {
        stop(); context(); await prepare(notes.map(n => n[2]));
        const beat = 60 / bpm, from = notes[0][0], zero = ctx.currentTime + .1;
        notes.forEach((n, i) => { const t = (n[0] - from) * beat; strike(n[2], zero + t, n[1] * beat * .96); timers.push(setTimeout(() => onNote(i), 1000 * (t + .1))); });
        const last = notes[notes.length - 1];
        timers.push(setTimeout(onEnd, 1000 * ((last[0] + last[1] - from) * beat + .35)));
      },
    };
  })();

  // ---------------------------------------------------------------- la ligne mélodique
  const BOTTOM = stepOf(64), TOP = stepOf(77);            // première et dernière ligne de la portée en clé de sol
  /* states[i] : '', 'played', 'unheard', 'other', 'unplayed'. Une mélodie trop grave ou trop aiguë est dessinée à l'octave la plus lisible. */
  function melody(song, {states = null, others = {}, label = null, onPick = null, quiet = false, names = true, slim = false} = {}) {
    const notes = song.notes, meter = song.meter || 4, raw = notes.map(n => stepOf(n[2])), middle = [...raw].sort((a, b) => a - b)[raw.length >> 1];
    const far = stepOf(69) - middle, shift = Math.abs(far) > 8 ? 7 * Math.round(far / 7) : 0, fold = [];
    // Une note isolée très loin de la portée est ramenée à portée d'œil, avec le mot « grave » ou « aigu » à côté de son nom.
    const steps = raw.map((s, i) => { let v = s + shift; while (v < BOTTOM - 7) { v += 7; fold[i] = 'grave'; } while (v > TOP + 7) { v -= 7; fold[i] = 'aigu'; } return v; });
    const low = Math.min(BOTTOM, ...steps), high = Math.max(TOP, ...steps), G = slim ? 5 : 6.5, end = Math.max(...notes.map(n => n[0] + n[1])), shortest = Math.min(...notes.map(n => n[1]));
    const marks = notes.map((n, i) => h(onPick ? 'button' : 'span', {class: 'nt', type: onPick ? 'button' : null, style: `${dye(n[2])};--y:${(steps[i] - low) * G}px`, onclick: onPick ? () => onPick(i) : null, 'aria-label': onPick ? `${nameOf(n[2])}, note ${i + 1}` : null},
      h('i', {class: 'nt-tail', 'aria-hidden': 'true'}), h('i', {class: 'nt-head', 'aria-hidden': 'true'}), ...ledgers(steps[i]).map(s => h('i', {class: 'nt-ledger', 'aria-hidden': 'true', style: `bottom:${(s - low) * G}px`})), names ? h('b', {}, nameOf(n[2]), fold[i] ? h('small', {text: fold[i]}) : null) : null));
    function ledgers(s) { const out = []; for (let k = BOTTOM - 2; k >= s; k -= 2) out.push(k); for (let k = TOP + 2; k <= s; k += 2) out.push(k); return out; }
    const box = h('div', {class: `line${quiet ? ' is-quiet' : ''}${names ? '' : ' no-names'}${slim ? ' is-slim' : ''}`, style: `--g:${G}px`, role: onPick ? 'group' : 'img', 'aria-label': label || `${song.title || 'Mélodie'} : ${notes.slice(0, 60).map(n => nameOf(n[2])).join(', ')}${notes.length > 60 ? '…' : ''}`});
    let drawn = 0;
    function draw() {
      const width = box.clientWidth; if (!width || width === drawn) return; drawn = width;
      const small = width < 600, unit = slim ? 22 : shortest >= 1 ? (small ? 36 : 56) : small ? 48 : 70, bars = Math.max(1, Math.floor((width - 16) / (unit * meter))), beats = bars * meter, rows = Math.ceil((end - 1e-6) / beats);
      box.replaceChildren(...Array.from({length: rows}, (_, r) => {
        const span = rows === 1 ? Math.min(beats, Math.max(meter, Math.ceil(end / meter) * meter)) : beats;
        const used = Math.min(span, Math.max(meter, Math.ceil((end - r * beats - 1e-6) / meter) * meter));
        const row = h('div', {class: 'line-row', style: `--h:${(high - low) * G}px;--base:${(BOTTOM - low) * G}px`}, h('span', {class: 'line-staff', 'aria-hidden': 'true', style: `right:${(1 - used / span) * 100}%`}), Array.from({length: used / meter + 1}, (_, k) => h('span', {class: 'line-bar', 'aria-hidden': 'true', style: `left:${k * meter / span * 100}%`})));
        notes.forEach((n, i) => {
          if (n[0] < r * beats - 1e-6 || n[0] >= (r + 1) * beats - 1e-6) return;
          marks[i].style.left = `${(n[0] - r * beats) / span * 100}%`; marks[i].style.width = `${Math.min(n[1], (r + 1) * beats - n[0]) / span * 100}%`; row.append(marks[i]);
        });
        return row;
      }));
      if (names) spread();
    }
    // Deux noms ne se recouvrent jamais : quand la place manque, un nom sur deux descend d'une ligne ; s'il ne tient toujours pas, il s'efface.
    function spread() {
      marks.forEach(m => m.classList.remove('is-low', 'no-name')); box.classList.remove('has-low'); const place = [];
      for (const m of marks) { const b = m.querySelector('b'); if (b) { const r = document.createRange(), q = (r.selectNodeContents(b.firstChild), r.getBoundingClientRect()), full = (r.selectNodeContents(b), r.getBoundingClientRect()); place.push([m, q.left, q.right, m.parentElement, full.left, full.right]); } }
      if (!place.some(([, , , p, a], i) => i && place[i - 1][3] === p && a < place[i - 1][5] + 3)) return;
      box.classList.add('has-low'); let row = null, up = -1e9, low = -1e9;
      for (const [m, a, z, p] of place) {
        if (p !== row) { row = p; up = low = -1e9; }
        if (a >= up + 3) up = z; else if (a >= low + 3) { low = z; m.classList.add('is-low'); } else m.classList.add('no-name');
      }
    }
    function state(i, name, other) {
      const b = marks[i]; if (!b) return;
      b.classList.remove('is-played', 'is-unheard', 'is-other', 'is-unplayed'); b.querySelector('em')?.remove(); if (name) b.classList.add(`is-${name}`);
      if (name === 'other' && other != null) b.append(h('em', {text: NAMES[other]}));
    }
    if (states) states.forEach((s, i) => state(i, s, others[i]));
    new ResizeObserver(draw).observe(box);
    return {node: box, state, marks, now(i) {
      marks.forEach((b, k) => b.classList.toggle('is-now', k === i)); const b = marks[i]; if (!b || !b.isConnected) return;
      const inside = box.closest('.line-scroll');
      if (inside) inside.scrollTo({top: b.parentElement.offsetTop - 14, behavior: calm() ? 'auto' : 'smooth'});
      else { const r = b.parentElement.getBoundingClientRect(); if (r.top < 90 || r.bottom > innerHeight - 20) b.scrollIntoView({block: 'center', behavior: calm() ? 'auto' : 'smooth'}); }
    }};
  }
  /* Une seule note à la fois. Un piano fait sonner d'autres cordes avec celle que l'on joue : l'octave du dessus, un choc grave.
     Quand on joue une mélodie, on garde donc, à chaque attaque, la note la plus sûre. Rien n'est ajouté ; la liste complète reste disponible. */
  function single(notes) {
    const list = [...notes].sort((a, b) => a.start - b.start), pitches = list.map(n => n.pitch).sort((a, b) => a - b), mid = pitches[pitches.length >> 1], long = n => n.end - n.start, groups = [];
    for (const n of list) { const g = groups[groups.length - 1]; g && n.start - g[0].start < .08 ? g.push(n) : groups.push([n]); }
    const octave = (a, b) => [12, 19, 24].includes(a.pitch - b.pitch), out = [];
    for (const g of groups) {
      const real = g.filter(n => !(n.pitch < mid - 18 && long(n) < .12)), pool = (real.length ? real : []).filter(n => !real.some(m => octave(n, m)));
      const best = pool.sort((a, b) => (b.onset ?? 1) - (a.onset ?? 1))[0], last = out[out.length - 1];
      if (best && !(last && last.pitch === best.pitch && best.start - last.start < .16)) out.push(best);
    }
    const chords = groups.filter(g => g.some(a => g.some(b => a !== b && a.pitch !== b.pitch && !(octave(a, b) || octave(b, a)) && a.pitch >= mid - 18 && b.pitch >= mid - 18))).length, octaves = groups.filter(g => g.some(a => g.some(b => octave(a, b) && (a.onset ?? 1) > .9 && long(a) > .7 * long(b)))).length;
    return {notes: out, likely: chords <= .1 * groups.length && octaves <= .4 * groups.length};
  }
  // L'incipit : les premières mesures d'un air, comme dans un catalogue d'œuvres.
  const incipit = (song, beats = 8) => melody({title: song.title, meter: song.meter, notes: song.notes.filter(n => n[0] < beats)}, {names: false, slim: true, label: `Début de ${song.title}`}).node;

  // ---------------------------------------------------------------- le clavier
  const WHITE = new Set([0, 2, 4, 5, 7, 9, 11]);
  function keys(low, high, onPress, {names = true} = {}) {
    while (![0, 5].includes(cls(low))) low--;
    while (![4, 11].includes(cls(high))) high++;
    const byMidi = {}, w = [], b = []; let whites = 0;
    for (let m = low; m <= high; m++) {
      const white = WHITE.has(cls(m));
      const k = byMidi[m] = h('button', {type: 'button', class: `pk ${white ? 'is-white' : 'is-black'}`, style: `${dye(m)};--k:${whites}`, 'aria-label': nameOf(m), 'data-midi': m,
        onpointerdown: e => { if (e.button) return; e.preventDefault(); onPress(m); }, onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) onPress(m); } }}, h('span', {class: names ? null : 'is-mute', text: nameOf(m)}));
      if (white) { whites++; w.push(k); } else b.push(k);
    }
    const box = h('div', {class: 'piano', style: `--whites:${whites}`, role: 'group', 'aria-label': 'Clavier de piano'}, h('div', {class: 'piano-in'}, w, b));
    return {node: box, next(m) { for (const k of Object.values(byMidi)) k.classList.toggle('is-next', Number(k.dataset.midi) === m); const k = byMidi[m]; if (k && box.scrollWidth > box.clientWidth + 4) box.scrollTo({left: k.offsetLeft - box.clientWidth / 2 + k.offsetWidth / 2, behavior: calm() ? 'auto' : 'smooth'}); },
      flash(m, bad) { const k = byMidi[m]; if (!k) return; k.classList.remove('is-hit', 'is-bad'); void k.offsetWidth; const c = bad ? 'is-bad' : 'is-hit'; k.classList.add(c); setTimeout(() => k.classList.remove(c), bad ? 1100 : 260); }, has: m => !!byMidi[m]};
  }

  // ---------------------------------------------------------------- l'oreille : quelle note joue ton instrument ?
  /* Traitement fixe du signal, dans la page, sans réseau de neurones ni envoi : douze classes de notes à partir des harmoniques. */
  const HARM = [[0, 1], [12, .8], [19, .62], [24, .5], [28, .4]];
  function classes(db, rate, size) {
    const bin = rate / size, peak = new Float32Array(90), hz = m => 440 * 2 ** ((m - 69) / 12);
    const top = (a, b) => { let v = -200; for (let i = Math.max(1, Math.floor(a / bin)); i <= Math.ceil(b / bin); i++) if (db[i] > v) v = db[i]; return v; };
    const deep = (a, b) => { let v = 0; for (let i = Math.max(1, Math.floor(a / bin)); i <= Math.ceil(b / bin); i++) if (db[i] < v) v = db[i]; return v; };
    for (let m = 45; m < 135; m++) {
      const f = hz(m); if (f > rate / 2 - 400) break;
      const v = top(f * .985, f * 1.015), side = (deep(f * .95, f * .972) + deep(f * 1.028, f * 1.053)) / 2;
      peak[m - 45] = v < -88 ? 0 : Math.max(0, v - side);
    }
    const raw = new Float32Array(12); let loudest = 0;
    for (let i = 0; i < 90; i++) loudest = Math.max(loudest, peak[i]);
    for (let m = 48; m < 97; m++) {
      let s = 0; for (const [k, w] of HARM) s += w * (peak[m - 45 + k] || 0);
      if (peak[m - 45] < .25 * loudest) s *= .5;
      const c = m % 12; if (s > raw[c]) raw[c] = s;
    }
    const mid = [...raw].sort((a, b) => a - b)[6];
    const out = raw.map(v => Math.max(0, v - 1.1 * mid)), best = Math.max(...out, 1e-6);
    return {share: out.map(v => v / best), best};
  }
  /* onNote(classe) quand une nouvelle attaque est entendue, onLevel(0..1) en continu. */
  async function ear({onNote, onLevel = () => {}}) {
    const stream = await navigator.mediaDevices.getUserMedia({audio: {channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false}});
    const ctx = new AudioContext(), src = ctx.createMediaStreamSource(stream), slow = ctx.createAnalyser(), fast = ctx.createAnalyser();
    slow.fftSize = 8192; slow.smoothingTimeConstant = 0; fast.fftSize = 1024; src.connect(slow); src.connect(fast);
    const db = new Float32Array(4096), wave = new Float32Array(1024); let floor = .004, past = [], armed = 0, last = -1, held = 0, closed = false;
    const tick = setInterval(() => {
      fast.getFloatTimeDomainData(wave); let e = 0; for (const v of wave) e += v * v; e = Math.sqrt(e / wave.length);
      onLevel(Math.min(1, Math.max(0, (20 * Math.log10(e + 1e-6) + 62) / 45)));
      const before = past.length ? Math.min(...past) : 0; past.push(e); if (past.length > 4) past.shift();
      floor = Math.min(floor * 1.002 + 1e-6, Math.max(e, .0004));
      if (e > .003 && e > floor * 2.2 && e > before * 1.35 && held <= 0) { armed = 12; held = 4; }
      held--;
      if (e < .0022) { last = -1; return; }
      slow.getFloatFrequencyData(db);
      const {share, best} = classes(db, ctx.sampleRate, 8192); if (best < 14) return;
      const c = share.indexOf(Math.max(...share)), second = Math.max(...share.map((v, i) => i === c ? 0 : v));
      if (second > .82) return;
      seen = c === cand ? seen + 1 : 1; cand = c;
      if (seen >= 3 && (c !== last || armed > 0 && armed <= 8)) { last = c; armed = 0; onNote(c); }
      if (armed > 0) armed--;
    }, 30);
    let cand = -1, seen = 0;
    return {close() { if (closed) return; closed = true; clearInterval(tick); stream.getTracks().forEach(t => t.stop()); ctx.close().catch(() => {}); }};
  }

  DS.notes = {NAMES, spelling, nameOf, stepOf, cls, dye, colors, piano, melody, incipit, keys, ear, classes, calm, single};
})(window.DS);
