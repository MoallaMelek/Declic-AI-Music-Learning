'use strict';
/* Chaque note a sa couleur, partout dans DÉCLIC : Do rouge, Ré orange, Mi jaune, Fa vert, Sol turquoise, La bleu, Si rose.
   Ce fichier donne la couleur, le nom, le son (piano échantillonné), le xylophone, la mélodie en briques, le clavier et
   l'oreille du mode « note par note ». Aucune mesure d'exercice ne passe ici : les séances gardent leurs propres sons. */
(function (DS) {
  const {h} = DS;
  const NAMES = ['Do', 'Do♯', 'Ré', 'Mi♭', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'Si♭', 'Si'];
  const TOKEN = {0: 'do', 2: 're', 4: 'mi', 5: 'fa', 7: 'sol', 9: 'la', 11: 'si'};
  const STEP = [0, 0, 1, 2, 2, 3, 3, 4, 4, 5, 6, 6];       // degré écrit : la hauteur à l'écran suit le nom de la note
  const cls = m => ((m % 12) + 12) % 12;
  const nameOf = m => NAMES[cls(m)];
  const stepOf = m => STEP[cls(m)] + 7 * Math.floor(m / 12);
  const paint = m => { const c = cls(m); return TOKEN[c] ? {bg: `var(--n-${TOKEN[c]})`, ink: `var(--t-${TOKEN[c]})`}
    : {bg: `linear-gradient(115deg,var(--n-${TOKEN[c - 1]}) 50%,var(--n-${TOKEN[c + 1]}) 50%)`, ink: 'var(--t-si)'}; };
  const dye = m => { const p = paint(m); return `--note:${p.bg};--note-ink:${p.ink}`; };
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

  // ---------------------------------------------------------------- xylophone jouable
  /* `lead` : une petite mélodie à suivre. La barre à toucher s'allume ; quand l'air est fini, onDone. */
  function xylophone({notes = [60, 62, 64, 65, 67, 69, 71, 72], label = 'Xylophone : touche une barre pour l’entendre', lead = null, onHit = () => {}, onStep = () => {}, onDone = () => {}} = {}) {
    let at = -1;
    const bars = notes.map((m, i) => h('button', {type: 'button', class: 'xy-bar', style: `${dye(m)};--i:${i};--h:${100 - i * 5.4}%`, 'data-midi': m, 'aria-label': nameOf(m),
      onpointerdown: e => { if (e.button) return; e.preventDefault(); hit(m); }, onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) hit(m); } }},
      h('span', {class: 'xy-name', text: nameOf(m)}), h('i', {'aria-hidden': 'true'})));
    const box = h('div', {class: 'xy', role: 'group', 'aria-label': label}, bars);
    const barOf = m => bars[notes.indexOf(m)];
    function ring(m) { const b = barOf(m); if (!b) return; b.classList.remove('is-hit'); void b.offsetWidth; b.classList.add('is-hit'); }
    function mark() { bars.forEach(b => b.classList.toggle('is-next', at >= 0 && at < lead.length && Number(b.dataset.midi) === lead[at])); }
    function hit(m) {
      piano.note(m, .9); ring(m); onHit(m);
      if (at < 0) return;
      if (m === lead[at]) { at++; onStep(at, lead.length); mark(); if (at === lead.length) { at = -1; mark(); onDone(); } }
    }
    bars.forEach(b => b.addEventListener('animationend', () => b.classList.remove('is-hit')));
    return {node: box, ring, hit, start(melody) { lead = melody; at = 0; mark(); onStep(0, lead.length); }, quit() { at = -1; mark(); }};
  }

  // ---------------------------------------------------------------- mélodie en briques
  /* Une brique par note : la couleur et le nom disent laquelle, la hauteur dit aigu ou grave, la largeur dit combien de temps.
     states[i] : '', 'played', 'unheard', 'other', 'unplayed'. */
  function melody(song, {states = null, others = {}, label = null, onPick = null, quiet = false} = {}) {
    const notes = song.notes, meter = song.meter || 4;
    const steps = notes.map(n => stepOf(n[2])), low = Math.min(...steps), high = Math.max(...steps);
    const shortest = Math.min(...notes.map(n => n[1])), end = Math.max(...notes.map(n => n[0] + n[1]));
    const bricks = notes.map((n, i) => h(onPick ? 'button' : 'span', {class: 'brick', type: onPick ? 'button' : null, style: dye(n[2]), 'data-i': i, onclick: onPick ? () => onPick(i) : null,
      'aria-label': onPick ? `${nameOf(n[2])}, note ${i + 1}` : null}, h('b', {text: nameOf(n[2])})));
    const box = h('div', {class: `melody${quiet ? ' is-quiet' : ''}`, role: onPick ? 'group' : 'img', 'aria-label': label || `${song.title || 'Mélodie'} : ${notes.slice(0, 60).map(n => nameOf(n[2])).join(', ')}${notes.length > 60 ? '…' : ''}`});
    let drawn = 0;
    function draw() {
      const width = box.clientWidth; if (!width || width === drawn) return; drawn = width;
      const small = width < 560, unit = shortest >= 1 ? (small ? 40 : 58) : shortest >= .5 ? (small ? 50 : 66) : (small ? 54 : 74);
      const beats = Math.max(1, Math.floor(width / (unit * meter))) * meter, rows = Math.ceil((end - 1e-6) / beats);
      const gap = high - low > 9 ? 9 : 12, tall = small ? 30 : 34;
      box.style.setProperty('--tall', `${tall}px`);
      box.replaceChildren(...Array.from({length: rows}, (_, r) => {
        const line = h('div', {class: 'melody-line', style: `height:${(high - low) * gap + tall + 6}px;--bars:${beats / meter}`});
        notes.forEach((n, i) => {
          if (n[0] < r * beats - 1e-6 || n[0] >= (r + 1) * beats - 1e-6) return;
          const b = bricks[i], x = (n[0] - r * beats) / beats * 100, w = Math.min(n[1], (r + 1) * beats - n[0]) / beats * 100;
          b.style.left = `${x}%`; b.style.width = `calc(${w}% - 4px)`; b.style.bottom = `${(steps[i] - low) * gap}px`;
          b.classList.toggle('is-narrow', w / 100 * width < 27);
          line.append(b);
        });
        return line;
      }));
    }
    function state(i, name, other) {
      const b = bricks[i]; if (!b) return;
      b.classList.remove('is-played', 'is-unheard', 'is-other', 'is-unplayed'); b.querySelector('em')?.remove();
      if (name) b.classList.add(`is-${name}`);
      if (name === 'other' && other != null) b.append(h('em', {text: NAMES[other]}));
    }
    if (states) states.forEach((s, i) => state(i, s, others[i]));
    new ResizeObserver(draw).observe(box);
    return {node: box, state, now(i) { bricks.forEach((b, k) => b.classList.toggle('is-now', k === i)); const b = bricks[i], inside = box.closest('.melody-scroll'); if (b && inside) { inside.scrollTo({top: b.offsetTop + b.parentElement.offsetTop - inside.clientHeight / 2, behavior: calm() ? 'auto' : 'smooth'}); } else if (b && b.isConnected) { const r = b.getBoundingClientRect(); if (r.top < 90 || r.bottom > innerHeight - 30) b.scrollIntoView({block: 'center', behavior: calm() ? 'auto' : 'smooth'}); } },
      pop(i) { const b = bricks[i]; if (!b) return; b.classList.remove('is-pop'); void b.offsetWidth; b.classList.add('is-pop'); }, bricks};
  }
  // Aperçu d'un air, sans texte : on reconnaît sa forme et ses couleurs.
  function ribbon(song, beats = 32) {
    const notes = song.notes.filter(n => n[0] < beats), end = Math.min(beats, Math.max(...notes.map(n => n[0] + n[1])));
    const steps = notes.map(n => stepOf(n[2])), low = Math.min(...steps), span = Math.max(1, Math.max(...steps) - low);
    return h('span', {class: 'ribbon', 'aria-hidden': 'true'}, notes.map((n, i) => h('i', {style: `${dye(n[2])};left:${n[0] / end * 100}%;width:calc(${Math.min(n[1], end - n[0]) / end * 100}% - 2px);bottom:${(steps[i] - low) / span * 74}%`})));
  }

  // ---------------------------------------------------------------- clavier de piano en couleurs
  const WHITE = new Set([0, 2, 4, 5, 7, 9, 11]);
  function keys(low, high, onPress) {
    while (![0, 5].includes(cls(low))) low--;
    while (![4, 11].includes(cls(high))) high++;
    const byMidi = {}; let whites = 0; const w = [], b = [];
    for (let m = low; m <= high; m++) {
      const white = WHITE.has(cls(m));
      const k = byMidi[m] = h('button', {type: 'button', class: `pk ${white ? 'is-white' : 'is-black'}`, style: `${dye(m)};--k:${whites}`, 'aria-label': nameOf(m), 'data-midi': m,
        onpointerdown: e => { if (e.button) return; e.preventDefault(); onPress(m); }, onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) onPress(m); } }}, white ? h('span', {text: nameOf(m)}) : null);
      if (white) { whites++; w.push(k); } else b.push(k);
    }
    const box = h('div', {class: 'piano', style: `--whites:${whites}`, role: 'group', 'aria-label': 'Clavier : touche les notes'}, h('div', {class: 'piano-in'}, w, b));
    return {node: box, next(m) { for (const k of Object.values(byMidi)) k.classList.toggle('is-next', Number(k.dataset.midi) === m); const k = byMidi[m]; if (k && box.scrollWidth > box.clientWidth + 4) box.scrollTo({left: k.offsetLeft - box.clientWidth / 2, behavior: calm() ? 'auto' : 'smooth'}); },
      flash(m, bad) { const k = byMidi[m]; if (!k) return; k.classList.remove('is-hit', 'is-bad'); void k.offsetWidth; k.classList.add(bad ? 'is-bad' : 'is-hit'); }, has: m => !!byMidi[m]};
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

  // ---------------------------------------------------------------- fête
  function party(from) {
    if (calm()) return;
    const c = h('canvas', {class: 'party', 'aria-hidden': 'true', width: innerWidth, height: innerHeight}), p = c.getContext('2d');
    const style = getComputedStyle(document.documentElement), colors = Object.values(TOKEN).map(k => style.getPropertyValue(`--n-${k}`).trim());
    const r = from ? from.getBoundingClientRect() : {left: 0, width: innerWidth, top: innerHeight * .3};
    const bits = Array.from({length: 110}, (_, i) => ({x: r.left + r.width * Math.random(), y: Math.min(innerHeight * .7, r.top + 20), vx: (Math.random() - .5) * 9, vy: -7 - Math.random() * 9, w: 8 + Math.random() * 22, a: Math.random() * 6, s: (Math.random() - .5) * .3, c: colors[i % 7]}));
    document.body.append(c); let n = 0;
    (function frame() {
      p.clearRect(0, 0, c.width, c.height);
      for (const b of bits) { b.vy += .34; b.x += b.vx; b.y += b.vy; b.a += b.s; p.save(); p.translate(b.x, b.y); p.rotate(b.a); p.fillStyle = b.c; p.fillRect(-b.w / 2, -5, b.w, 10); p.restore(); }
      if (++n < 130) requestAnimationFrame(frame); else c.remove();
    })();
  }

  DS.notes = {NAMES, nameOf, stepOf, cls, dye, piano, xylophone, melody, ribbon, keys, ear, classes, party, calm};
})(window.DS);
