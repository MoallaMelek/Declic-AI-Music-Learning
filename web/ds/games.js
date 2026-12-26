'use strict';
/* Les petits jeux de l'attente : on joue pendant que DÉCLIC travaille. Tirés au hasard, jamais deux fois le même de suite.
   Rien n'est compté dans les progrès. Chaque jeu se joue au doigt, à la souris ou au clavier ; il démarre quand on le touche. */
(function (DS) {
  const {h} = DS, {nameOf, piano} = DS.notes;
  const C = {ink: '#f7f1ea', dim: '#f7f1ea', garnet: '#c93a55', rose: '#ee8597', brass: '#e3b45f', green: '#52cf8d', back: '#1a1214', wood: '#291e21', grey: '#8d7d7f'};
  const TUNES = [[64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 64, 62, 62], [60, 60, 67, 67, 69, 69, 67, 65, 65, 64, 64, 62, 62, 60], [60, 62, 64, 60, 60, 62, 64, 60, 64, 65, 67, 64, 65, 67], [67, 69, 67, 65, 64, 65, 67, 62, 64, 65, 64, 65, 67]];
  const pick = a => a[Math.floor(Math.random() * a.length)], rnd = (a, b) => a + Math.random() * (b - a), shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const store = {get() { try { return JSON.parse(localStorage.getItem('declic-jeux')) || {}; } catch (e) { return {}; } }, set(v) { try { localStorage.setItem('declic-jeux', JSON.stringify(v)); } catch (e) { /* mode privé */ } }};

  // ---------------------------------------------------------------- les voix : corde pincée, archet, peaux, piano
  const voice = (function () {
    let ctx = null, out = null, noise = null, on = true, bow = null;
    function live() {
      if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); out = ctx.createGain(); out.gain.value = .55; out.connect(ctx.destination); noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      if (ctx.state === 'suspended') ctx.resume(); return ctx;
    }
    const hz = m => 440 * 2 ** ((m - 69) / 12), plucked = new Map();
    function tone(type, from, to, dur, vol) { const c = live(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur); }
    function hiss(kind, freq, dur, vol) { const c = live(), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = noise; f.type = kind; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + dur); }
    return {
      get on() { return on; }, set on(v) { on = v; if (!v) { piano.stop(); this.quiet(); } },
      key(m, d = .5) { if (on) piano.note(m, d); },
      // Une corde pincée : un grain de bruit qui tourne dans un retard de la longueur de la corde.
      pluck(m) { if (!on) return; const c = live(); if (!plucked.has(m)) { const n = Math.round(c.sampleRate / hz(m)), b = c.createBuffer(1, c.sampleRate * 1.4, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = i < n ? Math.random() * 2 - 1 : .496 * (d[i - n] + d[i - n + 1 > 0 ? i - n + 1 : 0]); plucked.set(m, b); } const s = c.createBufferSource(), g = c.createGain(); s.buffer = plucked.get(m); g.gain.value = .55; s.connect(g).connect(out); s.start(); },
      drum(k) { if (!on) return; k === 0 ? tone('sine', 150, 45, .28, 1) : k === 1 ? (hiss('highpass', 1200, .16, .6), tone('triangle', 210, 140, .1, .4)) : k === 2 ? hiss('highpass', 7000, .07, .5) : tone('sine', 230, 110, .24, .8); },
      wrong() { if (on) tone('sawtooth', 150, 85, .22, .16); },
      tick(high) { if (on) tone('square', high ? 1500 : 1050, high ? 1400 : 1000, .035, .14); },
      bow(m) { if (!on) return; const c = live(); if (!bow) { const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), v = c.createOscillator(), a = c.createGain(); o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 2200; g.gain.value = 0; v.frequency.value = 5.6; a.gain.value = 3.5; v.connect(a).connect(o.frequency); o.connect(f).connect(g).connect(out); o.start(); v.start(); bow = {o, g, v}; bow.g.gain.setTargetAtTime(.11, c.currentTime, .08); } bow.o.frequency.setTargetAtTime(hz(m), c.currentTime, .025); },
      quiet() { if (!bow) return; const b = bow, t = ctx.currentTime; bow = null; b.g.gain.setTargetAtTime(0, t, .05); b.o.stop(t + .4); b.v.stop(t + .4); },
    };
  })();

  // ---------------------------------------------------------------- les dessins communs
  function draw(p) {
    const d = {
      line(x1, y1, x2, y2, color = C.ink, w = 1.5, a = 1) { p.globalAlpha = a; p.strokeStyle = color; p.lineWidth = w; p.lineCap = 'round'; p.beginPath(); p.moveTo(x1, y1); p.lineTo(x2, y2); p.stroke(); p.globalAlpha = 1; },
      box(x, y, w, k, color, r = 5, a = 1) { p.globalAlpha = a; p.fillStyle = color; p.beginPath(); p.roundRect(x, y, w, k, r); p.fill(); p.globalAlpha = 1; },
      edge(x, y, w, k, color, t = 2, r = 5) { p.strokeStyle = color; p.lineWidth = t; p.beginPath(); p.roundRect(x, y, w, k, r); p.stroke(); },
      dot(x, y, r, color, a = 1) { p.globalAlpha = a; p.fillStyle = color; p.beginPath(); p.arc(x, y, r, 0, 7); p.fill(); p.globalAlpha = 1; },
      ring(x, y, r, color, w = 2) { p.strokeStyle = color; p.lineWidth = w; p.beginPath(); p.arc(x, y, r, 0, 7); p.stroke(); },
      word(s, x, y, size = 18, color = C.ink, weight = 600, align = 'center') { p.fillStyle = color; p.font = `${weight} ${size}px "Hanken Grotesk",system-ui,sans-serif`; p.textAlign = align; p.textBaseline = 'middle'; p.fillText(s, x, y); },
      // Une tête de note posée de biais, avec sa hampe : le signe de DÉCLIC.
      note(x, y, r, color = C.ink, stem = true) { if (stem) d.line(x + r * 1.02, y - r * .3, x + r * 1.02, y - r * 4, color, Math.max(2, r * .22)); p.fillStyle = color; p.beginPath(); p.ellipse(x, y, r * 1.18, r * .84, -.35, 0, 7); p.fill(); },
      staff(top, gap, w, a = .32) { for (let i = 0; i < 5; i++) d.line(0, top + i * gap, w, top + i * gap, C.ink, 1.2, a); },
    };
    return d;
  }

  // ---------------------------------------------------------------- les jeux
  /* make(g) rend {step(dt), draw(d, pen), press(x, y), move(x, y), release(), key(nom)}. g.W, g.H : la scène, en pixels.
     g.point(x, y) compte un point ; g.miss(x, y) retire une vie ; g.end() arrête. */
  const GAMES = [
    {id: 'saut', name: 'La note qui saute', rule: 'Touche l’écran ou la barre d’espace pour sauter. Chaque obstacle passé joue la suite d’un air.', lives: 1, make(g) {
      const tune = pick(TUNES), ground = () => g.H - 46, gap = 15; let y = 0, v = 0, speed = 250, next = 1.1, played = 0, run = 0, list = []; const X = () => Math.min(110, g.W * .18);
      const jump = () => { if (y <= 0) { v = 640; y = .1; } };
      return {press: jump, key: k => { if (k === ' ' || k === 'ArrowUp') jump(); }, step(dt) {
        run += dt * speed; speed = Math.min(520, speed + dt * 7); if (y > 0) { y += v * dt; v -= 1750 * dt; if (y <= 0) { y = 0; v = 0; } }
        next -= dt; if (next <= 0) { list.push({x: g.W + 30, k: pick(['♯', '♭', 'metro', '♯♯']), done: false}); next = rnd(.85, 1.7) * 300 / speed + .35; }
        for (const o of list) { o.x -= speed * dt; const w = o.k === '♯♯' ? 24 : 14, tall = o.k === 'metro' ? 46 : 38; if (Math.abs(o.x - X()) < w + 7 && y < tall - 6) return g.miss(X(), ground() - 20 - y); if (!o.done && o.x < X() - 22) { o.done = true; voice.key(tune[played++ % tune.length]); g.point(X(), ground() - 60 - y); } }
        list = list.filter(o => o.x > -40);
      }, draw(d) {
        const G = ground(); for (let i = 0; i < 5; i++) d.line(0, G - i * gap * 2.2, g.W, G - i * gap * 2.2, C.ink, i ? 1 : 2.5, i ? .16 : .9); for (let x = -(run % 120); x < g.W; x += 120) d.line(x, G, x, G - gap * 8.8, C.ink, 1, .16);
        for (const o of list) { if (o.k === 'metro') { d.line(o.x - 15, G, o.x - 7, G - 46, C.brass, 3); d.line(o.x + 15, G, o.x + 7, G - 46, C.brass, 3); d.line(o.x - 15, G - 2, o.x + 15, G - 2, C.brass, 4); d.line(o.x, G - 8, o.x + Math.sin(run / 40) * 9, G - 40, C.ink, 2); } else d.word(o.k === '♯♯' ? '♯♯' : o.k, o.x, G - 21, 46, C.rose, 700); }
        const x = X(), Y = G - 13 - y, step = y > 0 ? 0 : Math.sin(run / 14) * 6; d.line(x - 5, Y + 6, x - 6 + step, G - Math.max(0, y - 2), C.ink, 3); d.line(x + 5, Y + 6, x + 6 - step, G - Math.max(0, y - 2), C.ink, 3); d.note(x, Y - 4, 13); d.line(x + 13, Y - 56, x + 26, Y - 40, C.ink, 4); d.dot(x + 5, Y - 7, 2.6, C.back);
      }}; }},

    {id: 'pluie', name: 'Les touches qui tombent', rule: 'Piano : touche la colonne quand la note arrive sur la ligne. Au clavier : D, F, J, K.', lives: 3, make(g) {
      const tune = pick(TUNES); let list = [], next = .3, speed = 150, played = 0, lit = [0, 0, 0, 0], last = -1; const line = () => g.H - 58, w = () => Math.min(g.W, 460) / 4, left = () => (g.W - w() * 4) / 2;
      const hit = c => { if (c < 0 || c > 3) return; lit[c] = .16; const n = list.filter(o => o.c === c && !o.gone).sort((a, b) => b.y - a.y)[0]; if (n && Math.abs(n.y - line()) < 46) { n.gone = true; voice.key(tune[played++ % tune.length]); g.point(left() + (c + .5) * w(), line() - 30); } else if (n && Math.abs(n.y - line()) < 120) g.miss(left() + (c + .5) * w(), line() - 30); };
      return {press: x => hit(Math.floor((x - left()) / w())), key: k => { const c = ['d', 'f', 'j', 'k'].indexOf(k.toLowerCase()); if (c >= 0) hit(c); }, step(dt) {
        speed = Math.min(340, speed + dt * 4); next -= dt; if (next <= 0) { let c; do c = Math.floor(Math.random() * 4); while (c === last && Math.random() < .6); last = c; list.push({c, y: -30}); next = rnd(.75, 1.15) * 125 / speed + .08; }
        for (const o of list) { o.y += speed * dt; if (!o.gone && o.y > line() + 48) { o.gone = true; g.miss(left() + (o.c + .5) * w(), line()); } } list = list.filter(o => !o.gone && o.y < g.H + 40); lit = lit.map(v => Math.max(0, v - dt));
      }, draw(d) {
        for (let c = 0; c < 4; c++) { const x = left() + c * w(); d.box(x + 2, line() + 18, w() - 4, g.H - line() - 22, lit[c] ? C.rose : C.ink, 4); d.word('DFJK'[c], x + w() / 2, g.H - 21, 16, '#594b4e', 700); if (c) d.line(x, 0, x, line() + 14, C.ink, 1, .16); }
        d.line(left(), line(), left() + w() * 4, line(), C.brass, 3); for (const o of list) d.box(left() + o.c * w() + 8, o.y - 21, w() - 16, 42, Math.abs(o.y - line()) < 46 ? C.brass : C.garnet, 5);
      }}; }},

    {id: 'cordes', name: 'Le bon coup de médiator', rule: 'Guitare : le médiator descend les six cordes. Touche au moment où il passe sur la corde dorée.', lives: 3, make(g) {
      const M = [40, 45, 50, 55, 59, 64], NAMES = ['Mi', 'La', 'Ré', 'Sol', 'Si', 'Mi']; let t = 0, dir = 1, speed = 1.15, want = 3, shake = Array(6).fill(0), waited = 0; const Y = i => 40 + i * (g.H - 80) / 5, X = () => g.W * .6;
      const at = () => t * 7 - 1;
      function hit() { const far = Math.abs(at() - want); if (far < .42) { shake[want] = 1; voice.pluck(M[want]); g.point(X() + 40, Y(want)); const old = want; do want = Math.floor(Math.random() * 6); while (want === old); speed = Math.min(2.4, speed + .045); waited = 0; } else g.miss(X() + 40, Y(Math.max(0, Math.min(5, at())))); }
      return {press: hit, key: k => { if (k === ' ' || k === 'Enter') hit(); }, step(dt) { t += dir * dt * speed * .5; if (t > 1) { t = 1; dir = -1; waited++; } if (t < 0) { t = 0; dir = 1; waited++; } if (waited > 5) { waited = 0; g.miss(X(), g.H / 2); } shake = shake.map(s => Math.max(0, s - dt * 1.4)); }, draw(d, p) {
        d.box(g.W * .22, 14, g.W * .74, g.H - 28, C.wood, 8); d.dot(X(), g.H / 2, Math.min(74, g.H * .28), '#120b0d');
        for (let i = 0; i < 6; i++) { const me = i === want, color = me ? C.brass : C.ink; d.word(NAMES[i], g.W * .14, Y(i), 17, color, me ? 700 : 500); p.strokeStyle = color; p.globalAlpha = me ? 1 : .55; p.lineWidth = 4 - i * .45; p.beginPath(); for (let x = g.W * .22; x <= g.W * .96; x += 6) p.lineTo(x, Y(i) + Math.sin(x / 9 + shake[i] * 60) * shake[i] * 7 * Math.sin(Math.PI * (x / g.W - .22) / .74)); p.stroke(); p.globalAlpha = 1; }
        const y = 40 + at() * (g.H - 80) / 5, x = X(); p.fillStyle = C.rose; p.beginPath(); p.moveTo(x - 15, y - 26); p.quadraticCurveTo(x, y - 36, x + 15, y - 26); p.quadraticCurveTo(x + 10, y - 8, x, y); p.quadraticCurveTo(x - 10, y - 8, x - 15, y - 26); p.fill();
      }}; }},

    {id: 'archet', name: 'L’archet volant', rule: 'Violon : garde appuyé pour monter, relâche pour descendre. Attrape les notes avec l’archet.', lives: 3, make(g) {
      let y = .5, v = 0, up = false, list = [], next = .6, speed = 170, trail = [], goal = .5; const X = () => g.W * .24, Y = u => 26 + (1 - u) * (g.H - 52);
      return {press: () => { up = true; }, release: () => { up = false; }, key: k => { if (k === ' ' || k === 'ArrowUp') up = true; }, keyup: () => { up = false; }, step(dt) {
        v += (up ? 2.6 : -2.2) * dt; v = Math.max(-.85, Math.min(.85, v)); y += v * dt; if (y < 0) { y = 0; v = 0; } if (y > 1) { y = 1; v = 0; } voice.bow(55 + Math.round(y * 24)); speed = Math.min(330, speed + dt * 4); trail.unshift(y); trail.length = Math.min(trail.length, 60);
        next -= dt; if (next <= 0) { goal = Math.max(.06, Math.min(.94, goal + rnd(-.34, .34))); list.push({x: g.W + 20, u: goal}); next = rnd(.7, 1) * 190 / speed; }
        for (const o of list) { o.x -= speed * dt; if (!o.gone && Math.abs(o.x - X()) < 20 && Math.abs(Y(o.u) - Y(y)) < 27) { o.gone = true; g.point(o.x, Y(o.u)); } if (!o.gone && o.x < X() - 34) { o.gone = true; g.miss(o.x, Y(o.u)); } } list = list.filter(o => !o.gone);
      }, stop: () => voice.quiet(), draw(d, p) {
        for (let i = 0; i < 4; i++) d.line(0, g.H * (i + 1) / 5, g.W, g.H * (i + 1) / 5, C.ink, 1.2 + i * .5, .2); p.strokeStyle = C.brass; p.lineWidth = 4; p.lineCap = 'round'; p.beginPath(); trail.forEach((u, i) => p.lineTo(X() - i * 4, Y(u))); p.stroke();
        for (const o of list) d.note(o.x, Y(o.u), 11, C.ink); const a = Y(y); d.line(X() - 6, a + 34, X() + 6, a - 40, C.rose, 5); d.line(X() + 1, a + 33, X() + 12, a - 38, C.ink, 1.5); d.dot(X(), a, 7, C.brass);
      }}; }},

    {id: 'batterie', name: 'Écho de batterie', rule: 'Batterie : écoute le motif, puis refais-le en touchant les peaux. Au clavier : 1, 2, 3, 4.', lives: 1, make(g) {
      const NAMES = ['Grosse caisse', 'Caisse claire', 'Cymbale', 'Tom'], COLOR = [C.garnet, C.brass, C.ink, C.rose]; let seq = [Math.floor(Math.random() * 4)], at = 0, mode = 'show', clock = .7, lit = [0, 0, 0, 0]; const spot = i => [g.W * (g.W < 520 ? [.27, .73, .27, .73][i] : (i + .5) / 4), g.W < 520 ? g.H * [.34, .34, .76, .76][i] : g.H * .55], R = () => Math.min(g.W < 520 ? g.H * .17 : g.H * .27, g.W / 9.4 + (g.W < 520 ? 20 : 0));
      function hit(i) { if (mode !== 'play') return; lit[i] = .22; voice.drum(i); if (seq[at] !== i) return g.miss(...spot(i)); at++; if (at === seq.length) { g.point(g.W / 2, 40); seq.push(Math.floor(Math.random() * 4)); mode = 'show'; at = 0; clock = .9; } }
      return {press(x, y) { for (let i = 0; i < 4; i++) if (Math.hypot(x - spot(i)[0], y - spot(i)[1]) < R() + 10) return hit(i); }, key: k => { if ('1234'.includes(k)) hit(+k - 1); }, step(dt) { lit = lit.map(v => Math.max(0, v - dt)); if (mode !== 'show') return; clock -= dt; if (clock > 0) return; if (at === seq.length) { mode = 'play'; at = 0; return; } lit[seq[at]] = .24; voice.drum(seq[at]); at++; clock = Math.max(.26, .52 - seq.length * .02); }, draw(d) {
        d.word(mode === 'show' ? 'Écoute…' : `À toi : ${at} sur ${seq.length}`, g.W / 2, 24, 19, mode === 'show' ? C.brass : C.ink); for (let i = 0; i < 4; i++) { const [x, y] = spot(i), r = R() + (lit[i] ? 6 : 0); d.dot(x, y, r, C.wood); d.dot(x, y, r - 7, COLOR[i], lit[i] ? 1 : .34); d.ring(x, y, r, COLOR[i], 4); d.word(String(i + 1), x, y, 24, lit[i] && i !== 0 ? C.back : C.ink, 700); d.word(NAMES[i], x, y + r + 15, 15, C.ink, 500); }
      }}; }},

    {id: 'memoire', name: 'Les paires de sons', rule: 'Retourne deux cartes : si elles jouent la même note, la paire est à toi. Aide-toi de tes oreilles.', lives: 0, make(g) {
      let cards = [], open = [], wait = 0; const cols = () => g.W < 520 ? 4 : 6, rows = () => 12 / cols(), cw = () => Math.min(110, (g.W - 24) / cols()), ch = () => (g.H - 20) / rows(), at = i => [(g.W - cw() * cols()) / 2 + (i % cols()) * cw() + 5, 10 + Math.floor(i / cols()) * ch() + 5];
      const deal = () => { const set = shuffle([60, 62, 64, 65, 67, 69, 71, 72]).slice(0, 6); cards = shuffle([...set, ...set]).map(m => ({m, up: false, won: false})); open = []; }; deal(); let cur = 0;
      function flip(i) { const c = cards[i]; if (!c || c.up || c.won || wait > 0) return; c.up = true; voice.key(c.m, .8); open.push(c); if (open.length === 2) { if (open[0].m === open[1].m) { open.forEach(x => { x.won = true; }); open = []; g.point(at(i)[0] + cw() / 2, at(i)[1] + 20); if (cards.every(x => x.won)) wait = 1.1; } else wait = .95; } }
      return {press(x, y) { for (let i = 0; i < 12; i++) { const [a, b] = at(i); if (x > a && x < a + cw() - 10 && y > b && y < b + ch() - 10) { cur = i; return flip(i); } } }, key(k) { const n = cols(); if (k === 'ArrowRight') cur = (cur + 1) % 12; if (k === 'ArrowLeft') cur = (cur + 11) % 12; if (k === 'ArrowDown') cur = (cur + n) % 12; if (k === 'ArrowUp') cur = (cur + 12 - n) % 12; if (k === ' ' || k === 'Enter') flip(cur); }, step(dt) { if (wait > 0) { wait -= dt; if (wait <= 0) { if (cards.every(x => x.won)) deal(); else { open.forEach(x => { x.up = false; }); open = []; } } } }, draw(d) {
        cards.forEach((c, i) => { const [x, y] = at(i), w = cw() - 10, k = ch() - 10; if (c.won) { d.edge(x, y, w, k, C.green, 2); d.word(nameOf(c.m), x + w / 2, y + k / 2, 20, C.green); } else if (c.up) { d.box(x, y, w, k, C.ink); d.word(nameOf(c.m), x + w / 2, y + k / 2, 22, C.back, 700); } else { d.box(x, y, w, k, '#8a1c31'); d.note(x + w / 2 - 4, y + k / 2 + 10, 8, C.ink); } if (i === cur) d.edge(x - 2, y - 2, w + 4, k + 4, C.brass, 2, 6); });
      }}; }},

    {id: 'attrape', name: 'Attrape la bonne note', rule: 'Déplace le panier avec le doigt, la souris ou les flèches. Attrape seulement la note demandée.', lives: 3, make(g) {
      const N = [60, 62, 64, 65, 67, 69, 71]; let want = pick(N), x = g.W / 2, list = [], next = .4, speed = 105, held = 0, got = 0; const Y = () => g.H - 34;
      return {press: a => { x = a; }, move: a => { x = a; }, key: k => { if (k === 'ArrowLeft') held = -1; if (k === 'ArrowRight') held = 1; }, keyup: () => { held = 0; }, step(dt) {
        x = Math.max(44, Math.min(g.W - 44, x + held * 430 * dt)); speed = Math.min(260, speed + dt * 3); next -= dt; if (next <= 0) { list.push({x: rnd(30, g.W - 30), y: 44, m: Math.random() < .45 ? want : pick(N)}); next = rnd(.55, .95) * 130 / speed + .12; }
        for (const o of list) { o.y += speed * dt; if (!o.gone && Math.abs(o.y - Y()) < 14 && Math.abs(o.x - x) < 46) { o.gone = true; voice.key(o.m); if (o.m === want) { g.point(o.x, Y() - 20); if (++got % 5 === 0) { const old = want; do want = pick(N); while (want === old); } } else g.miss(o.x, Y() - 20); } } list = list.filter(o => !o.gone && o.y < g.H + 20);
      }, draw(d) { for (const o of list) { d.note(o.x, o.y, 15, C.ink, false); d.word(nameOf(o.m), o.x, o.y + .5, 13, C.back, 700); } d.box(x - 44, Y(), 88, 20, C.garnet, 4); for (let i = 1; i < 6; i++) d.line(x - 44 + i * 14.7, Y() + 2, x - 44 + i * 14.7, Y() + 18, C.back, 1.5, .7); d.box(0, 0, g.W, 36, C.wood, 0); d.word(`Attrape les ${nameOf(want)}`, g.W / 2, 19, 20, C.brass, 700); }}; }},

    {id: 'metronome', name: 'Pile au milieu', rule: 'Le balancier va et vient. Touche l’écran ou la barre d’espace quand il passe au milieu.', lives: 3, make(g) {
      let phase = -1.2, bpm = 46, side = 1, done = false, flash = 0; const near = () => Math.abs(Math.sin(phase));
      function hit() { const was = near(); if (was < .3 && !done) { done = true; flash = .2; voice.tick(true); g.point(g.W / 2, 50, was < .09 ? 'Parfait' : '+1'); bpm = Math.min(104, bpm + 2.2); } else g.miss(g.W / 2, 50); }
      return {press: hit, key: k => { if (k === ' ' || k === 'Enter') hit(); }, step(dt) { const old = Math.sin(phase); phase += dt * Math.PI * bpm / 60; const s = Math.sin(phase); if (Math.sign(s) !== Math.sign(old)) voice.tick(false); if (Math.abs(s) > .9 && Math.sign(s) !== side) { side = Math.sign(s); if (!done && g.score > 0) g.miss(g.W / 2, 50); done = false; } flash = Math.max(0, flash - dt); }, draw(d, p) {
        const X = g.W / 2, B = g.H - 22, a = Math.sin(phase) * .62, L = g.H - 74; p.fillStyle = C.wood; p.beginPath(); p.moveTo(X - 78, B); p.lineTo(X - 34, 26); p.lineTo(X + 34, 26); p.lineTo(X + 78, B); p.fill(); d.line(X, 34, X, B - 40, C.brass, flash ? 9 : 5, flash ? 1 : .55); const x = X + Math.sin(a) * L, y = B - 26 - Math.cos(a) * L; d.line(X, B - 26, x, y, C.ink, 4); d.box(X + Math.sin(a) * L * .68 - 13, B - 26 - Math.cos(a) * L * .68 - 9, 26, 18, C.rose, 3); d.dot(X, B - 26, 7, C.ink); d.word(`${Math.round(bpm)} battements par minute`, X, B + 8, 14, C.ink, 500);
      }}; }},

    {id: 'serpent', name: 'Le serpent de la gamme', rule: 'Mange les notes dans l’ordre : Do, Ré, Mi… Glisse le doigt ou utilise les flèches pour tourner.', lives: 3, make(g) {
      const S = [60, 62, 64, 65, 67, 69, 71, 72], cell = 26, cols = () => Math.floor(g.W / cell), rows = () => Math.floor((g.H - 34) / cell); let body = [[5, 4], [4, 4], [3, 4]], dir = [1, 0], turn = [], step = 0, clock = .19, food = [], start = null; const free = () => { for (let k = 0; k < 200; k++) { const c = [1 + Math.floor(Math.random() * (cols() - 2)), 1 + Math.floor(Math.random() * (rows() - 2))]; if (![...body, ...food].some(q => q[0] === c[0] && q[1] === c[1])) return c; } return [1, 1]; };
      const fill = () => { food = []; for (let i = 0; i < 3; i++) food.push([...free(), S[(step + i) % 8]]); }; fill();
      const go = (x, y) => { const last = turn.length ? turn[turn.length - 1] : dir; if (turn.length < 3 && !(x === -last[0] && y === -last[1]) && !(x === last[0] && y === last[1])) turn.push([x, y]); };
      return {press(x, y) { start = [x, y]; const [a, b] = body[0], dx = x - (a + .5) * cell, dy = y - 34 - (b + .5) * cell; dir[0] ? go(0, dy > 0 ? 1 : -1) : go(dx > 0 ? 1 : -1, 0); }, key: k => { const m = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[k]; if (m) go(...m); }, step(dt) {
        clock -= dt; if (clock > 0) return; clock = Math.max(.095, .19 - g.score * .004); if (turn.length) dir = turn.shift(); const head = [(body[0][0] + dir[0] + cols()) % cols(), (body[0][1] + dir[1] + rows()) % rows()]; if (body.some(q => q[0] === head[0] && q[1] === head[1])) { body = body.slice(0, 3); return g.miss(head[0] * cell, 34 + head[1] * cell); } body.unshift(head);
        const f = food.find(q => q[0] === head[0] && q[1] === head[1]); if (!f) return body.pop(); voice.key(f[2]); if (f[2] === S[step % 8]) { step++; g.point(head[0] * cell + 13, 34 + head[1] * cell); } else { body.pop(); g.miss(head[0] * cell + 13, 34 + head[1] * cell); } fill();
      }, draw(d) { d.box(0, 0, g.W, 34, C.wood, 0); d.word(`Prochaine note : ${nameOf(S[step % 8])}`, g.W / 2, 18, 19, C.brass, 700); body.forEach((q, i) => d.box(q[0] * cell + 1, 34 + q[1] * cell + 1, cell - 2, cell - 2, i ? (i % 7 === 2 || i % 7 === 5 ? '#3a2b2f' : C.ink) : C.rose, i ? 3 : 7)); for (const f of food) { const x = (f[0] + .5) * cell, y = 34 + (f[1] + .5) * cell; d.dot(x, y, 15, f[2] === S[step % 8] ? C.brass : C.grey); d.word(nameOf(f[2]), x, y + .5, 13, C.back, 700); } }}; }},

    {id: 'portee', name: 'Quelle est cette note ?', rule: 'Lis la note avant qu’elle ne touche le bord, puis touche son nom. Au clavier : 1, 2, 3, 4.', lives: 3, make(g) {
      const N = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77], names = ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si']; let m, x, choice, speed = 62, lit = null; const gap = 15, top = 48, Y = v => top + 4 * gap - (N.indexOf(v) - 2) * gap / 2, w = () => (g.W - 20) / 4;
      const next = () => { const old = m; do m = pick(N); while (m === old); x = g.W - 30; choice = shuffle([nameOf(m), ...shuffle(names.filter(q => q !== nameOf(m))).slice(0, 3)]); }; next();
      const say = i => { if (choice[i] == null) return; lit = [i, .25]; if (choice[i] === nameOf(m)) { voice.key(m); g.point(x, Y(m) - 30); speed = Math.min(230, speed + 5); next(); } else g.miss(10 + (i + .5) * w(), g.H - 70); };
      return {press(a, b) { if (b > g.H - 66) say(Math.floor((a - 10) / w())); }, key: k => { if ('1234'.includes(k)) say(+k - 1); }, step(dt) { x -= speed * dt; if (lit && (lit[1] -= dt) <= 0) lit = null; if (x < 74) { g.miss(x, Y(m)); if (g.alive) next(); } }, draw(d, p) {
        d.staff(top, gap, g.W, .6); d.word('Sol', 32, top + 3 * gap, 15, C.brass, 700); d.line(58, top - 4, 58, top + 4 * gap + 4, C.garnet, 4); if (m === 60) d.line(x - 21, Y(60), x + 21, Y(60), C.ink, 1.5); d.note(x, Y(m), 9.5, C.ink); choice.forEach((c, i) => { d.box(10 + i * w() + 4, g.H - 62, w() - 8, 50, lit && lit[0] === i ? C.rose : C.ink, 4); d.word(c, 10 + (i + .5) * w(), g.H - 37, 21, C.back, 700); });
      }}; }},

    {id: 'orchestre', name: 'Réveille l’orchestre', rule: 'Touche vite l’instrument qui s’allume, avant qu’il se rendorme. Au clavier : 1 à 6.', lives: 3, make(g) {
      const WHO = ['Piano', 'Guitare', 'Violon', 'Batterie', 'Flûte', 'Trompette'], tune = pick(TUNES); let on = [], next = .5, played = 0, pace = 1.7; const cols = () => g.W < 520 ? 3 : 6, rows = () => 6 / cols(), w = () => (g.W - 20) / cols(), k = () => (g.H - 20) / rows(), at = i => [10 + (i % cols()) * w(), 10 + Math.floor(i / cols()) * k()];
      function hit(i) { const o = on.find(q => q.i === i); if (!o) return g.miss(at(i)[0] + w() / 2, at(i)[1] + 30); on = on.filter(q => q !== o); const m = tune[played++ % tune.length]; [() => voice.key(m), () => voice.pluck(m - 12), () => { voice.bow(m); setTimeout(() => voice.quiet(), 260); }, () => voice.drum(played % 4), () => voice.key(m + 12), () => voice.key(m)][i](); g.point(at(i)[0] + w() / 2, at(i)[1] + 26); pace = Math.max(.72, pace - .03); }
      const icon = (d, p, i, x, y, c) => { const L = (...a) => d.line(x + a[0], y + a[1], x + a[2], y + a[3], c, a[4] || 4); if (i === 0) { d.edge(x - 24, y - 16, 48, 32, c, 3.5, 4); for (const q of [-12, 0, 12]) L(q, -14, q, 2, 5); } if (i === 1) { d.ring(x - 9, y + 9, 13, c, 4); d.dot(x - 9, y + 9, 4, c); L(1, -1, 23, -23, 5); L(18, -27, 27, -18); } if (i === 2) { p.strokeStyle = c; p.lineWidth = 4; p.beginPath(); p.ellipse(x - 6, y + 4, 9, 17, .7, 0, 7); p.stroke(); L(5, -8, 18, -22); L(-24, -10, 20, 18, 2.5); } if (i === 3) { d.edge(x - 20, y - 6, 40, 24, c, 4, 6); L(-24, -24, -4, -9); L(24, -24, 4, -9); } if (i === 4) { L(-26, 10, 26, -10, 8); for (const q of [-4, 5, 14]) d.dot(x + q, y - q * .38, 2.4, C.back); } if (i === 5) { L(-26, 0, 12, 0, 5); p.fillStyle = c; p.beginPath(); p.moveTo(x + 8, y - 3); p.lineTo(x + 26, y - 16); p.lineTo(x + 26, y + 16); p.lineTo(x + 8, y + 3); p.fill(); for (const q of [-10, -3, 4]) L(q, -10, q, 0, 3); } };
      return {press(x, y) { const c = Math.floor((x - 10) / w()), r = Math.floor((y - 10) / k()); if (c >= 0 && c < cols() && r >= 0 && r < rows()) hit(r * cols() + c); }, key: q => { if ('123456'.includes(q)) hit(+q - 1); }, step(dt) { next -= dt; for (const o of on) o.t -= dt; const lost = on.find(o => o.t <= 0); if (lost) { on = on.filter(o => o !== lost); g.miss(at(lost.i)[0] + w() / 2, at(lost.i)[1] + 30); } if (next <= 0 && on.length < 3) { const rest = [0, 1, 2, 3, 4, 5].filter(i => !on.some(o => o.i === i)); on.push({i: pick(rest), t: pace * 1.25, all: pace * 1.25}); next = pace * rnd(.45, .8); } }, draw(d, p) {
        for (let i = 0; i < 6; i++) { const [x, y] = at(i), o = on.find(q => q.i === i), W = w() - 8, K = k() - 8; d.box(x + 4, y + 4, W, K, o ? C.garnet : C.wood, 6); icon(d, p, i, x + w() / 2, y + k() / 2 - 14, o ? C.ink : C.grey); d.word(WHO[i], x + w() / 2, y + k() / 2 + 30, 16, o ? C.ink : '#b9aaa9', 600); if (o) d.box(x + 12, y + K - 8, (W - 16) * o.t / o.all, 5, C.brass, 2); }
      }}; }},
  ];

  // ---------------------------------------------------------------- la salle de jeux
  function arcade() {
    const saved = store.get(); let bag = [], def = null, game = null, state = 'ready', last = 0, seen = 0, frame = 0, pops = [], hurt = 0, touched = -1e9, placed = false;
    const canvas = h('canvas', {class: 'arcade-stage', tabindex: 0, role: 'application'}), name = h('h3'), rule = h('p', {class: 'arcade-rule'}), points = h('b', {text: '0'}), best = h('span'), lives = h('span', {class: 'arcade-lives'});
    const sound = h('button', {type: 'button', class: 'btn', text: 'Couper le son', onclick: () => { voice.on = !voice.on; sound.textContent = voice.on ? 'Couper le son' : 'Remettre le son'; }});
    const node = h('section', {class: 'arcade', 'aria-label': 'Petit jeu pendant l’attente'}, h('div', {class: 'arcade-head'}, h('div', {}, name, rule), h('div', {class: 'arcade-score'}, h('span', {}, 'Points ', points), best, lives)), canvas,
      h('div', {class: 'cluster'}, h('button', {type: 'button', class: 'btn', text: 'Autre jeu', onclick: () => { load(); canvas.focus({preventScroll: true}); }}), sound, h('p', {class: 'fine', text: 'Juste pour jouer : rien n’est compté dans tes progrès.'})));
    const g = {W: 0, H: 0, score: 0, left: 0, alive: false,
      point(x, y, word = '+1') { g.score++; points.textContent = g.score; pops.push({x, y, s: word, c: C.green, t: .8}); },
      miss(x, y) { if (!g.alive) return; voice.wrong(); hurt = .25; pops.push({x, y, s: 'Raté', c: C.rose, t: .8}); if (--g.left <= 0) g.end(); hearts(); },
      end() { g.alive = false; state = 'over'; seen = performance.now(); game.stop?.(); const top = saved.best || (saved.best = {}); if (g.score > (top[def.id] || 0)) { top[def.id] = g.score; g.record = true; store.set(saved); } showBest(); }};
    const hearts = () => { lives.textContent = def.lives > 1 && state !== 'ready' ? some(Math.max(0, g.left)) : def.lives > 1 ? some(def.lives) : ''; }, some = n => `${n} vie${n > 1 ? 's' : ''}`;
    const showBest = () => { const b = saved.best?.[def.id]; best.textContent = b ? `Record ${b}` : ''; };
    function load(id) {
      game?.stop?.(); if (!bag.length) { bag = shuffle(GAMES); if (bag[bag.length - 1].id === (def?.id || saved.last)) bag.unshift(bag.pop()); }
      def = id ? GAMES.find(x => x.id === id) : bag.pop(); saved.last = def.id; store.set(saved); state = 'ready'; g.alive = false; g.score = 0; points.textContent = '0'; name.textContent = def.name; rule.textContent = def.rule; canvas.setAttribute('aria-label', `${def.name}. ${def.rule}`); fit(); game = def.make(g); hearts(); showBest();
    }
    function begin() { g.score = 0; g.record = false; points.textContent = '0'; g.left = def.lives || 1e9; pops = []; hurt = 0; g.alive = true; state = 'play'; game = def.make(g); hearts(); }
    function fit() { const w = canvas.clientWidth || 640, k = canvas.clientHeight || 300, r = Math.min(2, devicePixelRatio || 1); if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(k * r)) { canvas.width = Math.round(w * r); canvas.height = Math.round(k * r); } g.W = w; g.H = k; return r; }
    const place = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    // Un tour qui vient de finir ne repart pas sur le dernier coup de doigt.
    const ready = () => state === 'ready' || state === 'over' && performance.now() - seen > 600;
    canvas.addEventListener('pointerdown', e => { e.preventDefault(); canvas.focus({preventScroll: true}); try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* pointeur déjà parti */ } touched = performance.now(); if (state === 'play') game.press?.(...place(e)); else if (ready()) begin(); });
    canvas.addEventListener('pointermove', e => { if (state === 'play') { game.move?.(...place(e)); if (game.move) touched = performance.now(); } });
    for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { if (state === 'play') game.release?.(); });
    const KEYS = /^( |Enter|Arrow(Up|Down|Left|Right)|[1-6]|[dfjk])$/i;
    canvas.addEventListener('keydown', e => { if (!KEYS.test(e.key) || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); touched = performance.now(); if (state === 'play') { if (!e.repeat || /^Arrow/.test(e.key)) game.key?.(e.key); } else if (!e.repeat && ready() && (e.key === ' ' || e.key === 'Enter')) begin(); });
    canvas.addEventListener('keyup', () => { if (state === 'play') game.keyup?.(); });
    canvas.addEventListener('blur', () => { game.keyup?.(); game.release?.(); });
    function loop(now) {
      if (canvas.isConnected) placed = true; else if (placed) return stop(); frame = requestAnimationFrame(loop); const dt = Math.min(.04, (now - last) / 1000 || 0); last = now;
      const r = fit(), p = canvas.getContext('2d'), d = draw(p); if (state === 'play') game.step(dt);
      p.setTransform(r, 0, 0, r, 0, 0); p.fillStyle = C.back; p.fillRect(0, 0, g.W, g.H); game.draw(d, p); hurt = Math.max(0, hurt - dt); if (hurt) { p.strokeStyle = C.rose; p.lineWidth = 8; p.globalAlpha = hurt * 4; p.strokeRect(0, 0, g.W, g.H); p.globalAlpha = 1; }
      pops = pops.filter(o => (o.t -= dt) > 0); for (const o of pops) { p.globalAlpha = Math.min(1, o.t * 2); d.word(o.s, Math.max(30, Math.min(g.W - 30, o.x)), Math.max(16, o.y - (.8 - o.t) * 34), 20, o.c, 700); p.globalAlpha = 1; }
      if (state !== 'play') { p.fillStyle = 'rgba(20,12,14,.78)'; p.fillRect(0, 0, g.W, g.H); d.word(state === 'ready' ? 'Touche ici pour jouer' : g.record ? `Nouveau record : ${g.score} point${g.score > 1 ? 's' : ''} !` : `${g.score} point${g.score > 1 ? 's' : ''}`, g.W / 2, g.H / 2 - 14, 27, C.ink, 700); d.word(state === 'ready' ? 'ou appuie sur la barre d’espace' : 'Touche pour rejouer', g.W / 2, g.H / 2 + 22, 18, C.brass, 500); }
    }
    function stop() { cancelAnimationFrame(frame); game?.stop?.(); voice.quiet(); }
    load(); last = performance.now(); frame = requestAnimationFrame(loop);
    return {node, load, stop, focus: () => canvas.focus({preventScroll: true}), playing: () => state === 'play' && performance.now() - touched < 5000};
  }

  // ---------------------------------------------------------------- l'attente
  /* La barre suit le travail réellement fait (part des images regardées, des couches calculées…), envoyée par le serveur.
     L'écran glisse d'une valeur vraie à la suivante et ne la dépasse jamais. */
  DS.waiting = function ({word = 'Un instant…', games = true, onCancel = null} = {}) {
    const say = h('p', {class: 'wait-word', role: 'status', text: word}), number = h('output', {class: 'wait-number', 'aria-hidden': 'true', text: '0 %'}), fill = h('i'), bar = h('div', {class: 'wait-bar', role: 'progressbar', 'aria-label': 'Avancement', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0}, fill);
    const room = games ? arcade() : null, foot = h('div', {class: 'cluster', hidden: !onCancel}, onCancel ? h('button', {type: 'button', class: 'btn', text: 'Annuler', onclick: onCancel}) : null);
    const node = h('section', {class: `waiting${games ? ' on-stage stagebox' : ''}`, 'aria-label': 'DÉCLIC travaille'}, h('div', {class: 'wait-top'}, say, number), h('div', {class: 'wait-line'}, bar, foot), room && room.node);
    let shown = 0, goal = 0, from = 0, to = 100, last = performance.now(), rush = false;
    // Une horloge simple plutôt que celle des images : la barre avance même quand l'ordinateur est très occupé.
    function paint() {
      const now = performance.now(), dt = Math.min(1, (now - last) / 1000); last = now; if (goal > shown) shown = Math.min(goal, shown + Math.max((goal - shown) * (1 - Math.exp(-dt / (rush ? .13 : .75))), dt * (rush ? 40 : .8)));
      const n = Math.floor(shown + 1e-6); fill.style.width = `${shown}%`; if (number.textContent !== `${n} %`) { number.textContent = `${n} %`; bar.setAttribute('aria-valuenow', n); }
    }
    const beat = setInterval(paint, 50);
    const api = {node, arcade: room,
      word(s) { if (s && say.textContent !== s) say.textContent = s; },
      // Un travail en plusieurs morceaux (l'envoi, puis l'analyse) : chacun remplit sa part de la barre.
      part(a, b) { from = a; to = b; goal = Math.max(goal, a); },
      set(percent) { if (percent != null) goal = Math.max(goal, Math.min(to, from + (to - from) * percent / 100)); },
      stop() { clearInterval(beat); room?.stop(); node.remove(); },
      // Fini : la barre va au bout. Si une partie est en cours, le résultat attend que le joueur le demande.
      async done() {
        clearInterval(beat); const run = setInterval(paint, 30); goal = to = 100; rush = true; const t = performance.now(); while (shown < 99.9 && performance.now() - t < 1500 && !document.hidden) await new Promise(ok => setTimeout(ok, 40));
        clearInterval(run); shown = 100; fill.style.width = '100%'; number.textContent = '100 %'; bar.setAttribute('aria-valuenow', 100); await new Promise(ok => setTimeout(ok, 350));
        if (room?.playing()) { api.word('C’est prêt ! Finis ta partie, ton résultat t’attend.'); node.classList.add('is-ready'); await new Promise(ok => { foot.hidden = false; foot.replaceChildren(h('button', {type: 'button', class: 'btn btn-primary btn-big', text: 'Voir mon résultat', onclick: ok})); }); }
        api.stop();
      }};
    return api;
  };
  // Une analyse qui répond en une seule fois : la page demande où elle en est pendant qu'elle attend.
  DS.watched = async function (wait, run) {
    const token = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); let on = true;
    (async () => { while (on) { await new Promise(ok => setTimeout(ok, 300)); if (!on) return; try { const r = await fetch(`/api/atelier/avancement/${token}`, {cache: 'no-store'}); if (r.ok) wait.set((await r.json()).percent); } catch (e) { /* une coupure ne change pas la barre */ } } })();
    try { return await run(token); } finally { on = false; }
  };
  DS.games = GAMES.map(x => x.id);
})(window.DS);
