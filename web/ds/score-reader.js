'use strict';
/* Lecture d’une page : image annotée, mesures gravées et modifiables, écoute, export.
   Tout ce qui est affiché vient du même texte de mesure que celui exporté par le serveur. */
window.ScoreReader = (function () {
  const {h, svg} = window.DS;
  const LETTERS = 'CDEFGAB', SEMI = {C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11}, FR = {C: 'do', D: 'ré', E: 'mi', F: 'fa', G: 'sol', A: 'la', B: 'si'};
  const ALTER = {'##': 2, '#': 1, '': 0, b: -1, bb: -2}, ACC = {2: 'acc_dsharp', 1: 'acc_sharp', 0: 'acc_natural', '-1': 'acc_flat', '-2': 'acc_dflat'};
  const STATUS = {complete: ['Mesure juste', 'La durée des notes lues remplit exactement la mesure.'],
    deduced: ['Rythme déduit', 'Une durée incertaine a été choisie pour que la mesure tombe juste. Vérifie-la.'],
    partial: ['Mesure courte', 'Normal pour une levée, une reprise ou une fin.'],
    to_review: ['À vérifier', 'Le total ne tombe pas juste : une note ou une durée manque.'],
    edited: ['Corrigée', 'Modifiée à la main.']};
  const word = /^(R|(?:[A-G](?:##|#|bb|b)?[0-8])(?:\+[A-G](?:##|#|bb|b)?[0-8]){0,7})\/(1|2|4|8|16|32)(\.?)$/;

  /* Deux voix sur une même portée sont séparées par « // », la plus haute d’abord. */
  function parse(text) {
    const out = [], lines = text.split('//'), totals = [];
    if (lines.length > 2) return {error: 'Deux voix au maximum', events: out};
    for (const [lane, line] of lines.entries()) {
      let t = 0;
      for (const token of line.trim().split(/\s+/).filter(Boolean)) {
        const m = word.exec(token);
        if (!m) return {error: '« ' + token + ' » n’est pas compris', events: out};
        const dur = 4 / Number(m[2]) * (m[3] ? 1.5 : 1);
        out.push({den: Number(m[2]), dot: m[3] === '.', dur, start: t, voice: lane + 1,
          notes: m[1] === 'R' ? [] : m[1].split('+').map(n => { const q = /^([A-G])(##|#|bb|b)?(\d)$/.exec(n); return {step: q[1], alter: ALTER[q[2] || ''], octave: Number(q[3])}; })});
        t += dur;
      }
      totals.push(t);
    }
    const uneven = totals.length > 1 && Math.abs(totals[0] - totals[1]) > 1e-6;
    return {events: out, total: Math.max(...totals), voices: totals.length, uneven, totals};
  }
  const write = events => [1, 2].map(v => events.filter(e => (e.voice || 1) === v).map(e => (e.notes.map(n => n.step + (Object.keys(ALTER).find(k => ALTER[k] === n.alter) || '') + n.octave).join('+') || 'R') + '/' + e.den + (e.dot ? '.' : '')).join(' ')).filter(Boolean).join(' // ');
  const midi = n => 12 * (n.octave + 1) + SEMI[n.step] + n.alter;
  const spoken = e => e.notes.length ? e.notes.map(n => FR[n.step] + (n.alter ? {1: ' dièse', '-1': ' bémol', 2: ' double dièse', '-2': ' double bémol'}[n.alter] : '')).join(' et ') : 'silence';
  const VALUE = {1: 'ronde', 2: 'blanche', 4: 'noire', 8: 'croche', 16: 'double croche', 32: 'triple croche'};

  // Pas diatonique de la première ligne pour chaque clé, comme dans le lecteur.
  const bottom = clef => ({G: 4 * 7 + 4 - 2, F: 3 * 7 + 3 - 6, C: 4 * 7 - clef[1]}[clef[0]]) + 7 * clef[2];
  function signature(fifths) {
    const names = fifths > 0 ? 'FCGDAEB'.slice(0, fifths) : 'BEADGCF'.slice(0, -fifths), out = {};
    for (const c of names) out[c] = Math.sign(fifths);
    return out;
  }

  /* Un vrai signe de gravure, identique sur ordinateur et sur téléphone. */
  function glyph(name, x, y, space, attrs = {}) {
    const k = space / 250;
    return svg('path', {d: window.MusicGlyphs[name], transform: `translate(${x} ${y}) scale(${k} ${-k})`, class: 'sr-fill', ...attrs});
  }
  function valueIcon(name, size = 22, space = 6.2, x = 6, y = 18) {
    const s = svg('svg', {viewBox: '0 0 20 26', width: size, height: size * 1.3, 'aria-hidden': 'true', class: 'sr-icon'});
    s.append(glyph(name, x, y, space));
    return s;
  }

  /* Gravure d’une mesure. Les ligatures suivent les temps ; rien n’est inventé au-delà du texte. */
  function engrave(events, {clef, fifths, meter, first, pick, chosen}) {
    const G = 9, top = 46, head = first ? 38 + Math.abs(fifths) * 9 + 24 : 12;
    // Une colonne par instant : deux notes jouées ensemble sont toujours l’une sous l’autre.
    const times = [...new Set(events.map(e => Math.round(e.start * 1e4) / 1e4))].sort((a, b) => a - b), two = events.some(e => e.voice === 2), ends = Math.max(0, ...events.map(e => e.start + e.dur));
    const room = times.map((t, i) => 20 + 26 * Math.sqrt(Math.max(.05, (times[i + 1] ?? ends) - t)) + (events.some(e => e.dot && Math.abs(e.start - t) < 1e-3) ? 5 : 0) + (two ? 5 : 0));
    const width = Math.max(110, head + room.reduce((a, b) => a + b, 0) + 10), base = bottom(clef);
    const column = e => times.findIndex(t => Math.abs(t - e.start) < 1e-3), left = i => head + 10 + room.slice(0, i).reduce((a, b) => a + b, 0);
    // Lire dans l’ordre du temps, sinon une altération de la seconde voix serait dessinée au mauvais endroit.
    const order = events.map((e, i) => i).sort((a, b) => events[a].start - events[b].start || (events[a].voice || 1) - (events[b].voice || 1));
    const root = svg('svg', {viewBox: `0 0 ${width.toFixed(0)} 130`, class: 'sr-bar', role: 'img', 'aria-label': events.length ? events.map(e => spoken(e) + ' ' + VALUE[e.den] + (e.dot ? ' pointée' : '')).join(', ') : 'Mesure vide'});
    root.style.setProperty('--w', width);
    const add = (tag, attrs, to = root) => { const e = svg(tag, attrs); to.append(e); return e; };
    const say = (x, y, s, size, to = root) => { add('text', {x, y, 'font-size': size, class: 'sr-ink', 'font-family': 'Georgia, "Segoe UI Symbol", "Noto Music", serif'}, to).textContent = s; };
    const y = step => top + 4 * G - step * G / 2;
    for (let i = 0; i < 5; i++) add('path', {d: `M2 ${top + i * G}H${width - 2}`, class: 'sr-line'});
    add('path', {d: `M${width - 2} ${top}v${4 * G}`, class: 'sr-barline'});
    if (first) {
      add('path', {d: `M2 ${top}v${4 * G}`, class: 'sr-barline'});
      root.append(glyph('clef_' + clef[0], 7, y(clef[1]), G));
      if (clef[2]) say(14, clef[2] < 0 ? y(-5) : y(12), '8', 10);
      const treble = fifths > 0 ? [8, 5, 9, 6, 3, 7, 4] : [4, 7, 3, 6, 2, 5, 1], shift = clef[0] === 'F' ? -2 : clef[0] === 'C' ? -1 : 0;
      for (let i = 0; i < Math.abs(fifths); i++) root.append(glyph(fifths > 0 ? 'acc_sharp' : 'acc_flat', 34 + i * 9, y(treble[i] + shift), G));
      const x = 38 + Math.abs(fifths) * 9;
      meter.forEach((value, row) => [...String(value)].forEach((d, i, all) => root.append(glyph('digit_' + d, x + i * 14 + (all.length > 1 ? -4 : 0), y(row ? 2 : 6), G))));
    }
    const seen = {}, sig = signature(fifths), placed = [];
    order.forEach(i => {
      const e = events[i], col = column(e), t = e.start, sides = two ? (e.voice === 2 ? -1 : 1) : 0;
      let x = left(col);
      if (sides < 0 && e.notes.length) {
        // Une seconde entre les deux voix : la note du bas s’écarte, comme sur une partition gravée.
        const low = LETTERS.indexOf(e.notes.at(-1).step) + 7 * e.notes.at(-1).octave, other = events.find(o => o.voice === 1 && Math.abs(o.start - e.start) < 1e-3 && o.notes.length);
        if (other && Math.abs(Math.min(...other.notes.map(n => LETTERS.indexOf(n.step) + 7 * n.octave)) - low) === 1) x += 11;
      }
      const g = add('g', {class: 'sr-note' + (i === chosen ? ' is-chosen' : ''), 'data-i': i});
      if (pick) g.addEventListener('click', ev => { ev.stopPropagation(); pick(i); });
      add('rect', {x: x - 11, y: sides < 0 ? 66 : 8, width: room[col] - 2, height: sides ? 56 : 114, class: 'sr-hit', rx: 6}, g);
      const steps = e.notes.map(n => LETTERS.indexOf(n.step) + 7 * n.octave - base).sort((a, b) => a - b);
      if (!steps.length) {
        const name = {1: 'rest_whole', 2: 'rest_half', 4: 'rest_quarter', 8: 'rest_8', 16: 'rest_16', 32: 'rest_32'}[e.den];
        g.append(glyph(name, x - 5, y((e.den === 1 ? 6 : 4) + 4 * sides), G));
      } else {
        const up = sides ? sides > 0 : (steps[0] + steps[steps.length - 1]) / 2 < 4;
        e.notes.forEach(n => {
          const s = LETTERS.indexOf(n.step) + 7 * n.octave - base, key = n.step + n.octave, now = key in seen ? seen[key] : sig[n.step] || 0;
          for (let l = -2; l >= s; l -= 2) add('path', {d: `M${x - 9} ${y(l)}h18`, class: 'sr-line'}, g);
          for (let l = 10; l <= s; l += 2) add('path', {d: `M${x - 9} ${y(l)}h18`, class: 'sr-line'}, g);
          if (n.alter !== now) g.append(glyph(ACC[n.alter], x - (Math.abs(n.alter) === 2 ? 20 : 16), y(s), G));
          seen[key] = n.alter;
          g.append(glyph(e.den === 1 ? 'head_whole' : e.den === 2 ? 'head_half' : 'head_black', x - (e.den === 1 ? 7.6 : 5.3), y(s), G));
          if (e.dot) add('circle', {cx: x + 10, cy: y(s % 2 ? s : s + 1), r: 1.7, class: 'sr-fill'}, g);
        });
        if (e.den > 1) placed.push({g, x: up ? x + 5.2 : x - 5.2, from: up ? y(steps[0]) : y(steps[steps.length - 1]), edge: up ? y(steps[steps.length - 1]) : y(steps[0]), up, flags: Math.max(0, Math.log2(e.den / 4)), beat: Math.floor(t / (meter[1] === 8 ? 1.5 : 1) + 1e-6), i, voice: e.voice || 1});
      }
      if (e.dot && !steps.length) add('circle', {cx: x + 10, cy: y(5 + 4 * sides), r: 1.7, class: 'sr-fill'}, g);
    });
    const groups = [];
    placed.sort((a, b) => a.voice - b.voice || a.i - b.i);
    for (const n of placed) {
      const last = groups[groups.length - 1], prev = last && last[last.length - 1];
      if (prev && n.voice === prev.voice && n.flags && prev.flags && n.beat === prev.beat && n.i === prev.i + 1) last.push(n); else groups.push([n]);
    }
    for (const g of groups) {
      const up = g.filter(n => n.up).length * 2 >= g.length;
      const joined = g.length > 1, tip = joined ? (up ? Math.min(...g.map(n => n.edge)) - 26 : Math.max(...g.map(n => n.edge)) + 26) : null;
      for (const n of g) {
        const nx = joined && up !== n.up ? n.x + (up ? 10.4 : -10.4) : n.x, end = joined ? tip : n.edge + (n.up ? -28 : 28);
        add('path', {d: `M${nx} ${joined && up !== n.up ? n.edge : n.from}V${end}`, class: 'sr-stroke', 'stroke-width': 1.4}, n.g);
        n.bx = nx;
        if (!joined && n.flags) n.g.append(glyph(`flag_${n.up ? 'up' : 'down'}_${n.flags}`, nx - .6, end, G));
      }
      if (joined) for (let level = 1; level <= 3; level++) {
        const off = (up ? 1 : -1) * (level - 1) * 6;
        for (let k = 0; k < g.length; k++) {
          if (g[k].flags < level) continue;
          const next = g[k + 1]?.flags >= level, before = g[k - 1]?.flags >= level;
          if (next) add('path', {d: `M${g[k].bx} ${tip + off}H${g[k + 1].bx}`, class: 'sr-beam'});
          else if (!before) add('path', {d: `M${g[k].bx} ${tip + off}h${k ? -7 : 7}`, class: 'sr-beam'});
        }
      }
    }
    return root;
  }

  /* Écoute : synthèse locale, sans fichier ni réseau. */
  function player() {
    let audio = null, stopAt = null, timers = [];
    function stop() { timers.forEach(clearTimeout); timers = []; stopAt?.gain.cancelScheduledValues(0); if (stopAt) stopAt.gain.value = 0; stopAt = null; }
    async function play(tracks, bpm, onBar, onEnd) {
      stop();
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      await audio.resume();
      const out = audio.createGain(); out.gain.value = .22; out.connect(audio.destination); stopAt = out;
      const beat = 60 / bpm, zero = audio.currentTime + .08;
      let end = 0;
      for (const bars of tracks) {
        let t = 0;
        bars.forEach(({events, length, index}) => {
          if (bars === tracks[0]) timers.push(setTimeout(() => onBar(index), 1000 * (t * beat + .08)));
          for (const e of events) {
            const u = t + e.start;
            for (const n of e.notes) {
              const at = zero + u * beat, hold = Math.max(.08, e.dur * beat * .94), gain = audio.createGain();
              gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(.8, at + .012); gain.gain.exponentialRampToValueAtTime(.28, at + Math.min(.35, hold * .6)); gain.gain.linearRampToValueAtTime(0.0001, at + hold);
              gain.connect(out);
              for (const [k, a] of [[1, 1], [2, .35], [3, .12]]) { const o = audio.createOscillator(), v = audio.createGain(); o.frequency.value = k * 440 * 2 ** ((midi(n) - 69) / 12); v.gain.value = a; o.connect(v).connect(gain); o.start(at); o.stop(at + hold + .03); }
            }
          }
          t += length;
        });
        end = Math.max(end, t);
      }
      timers.push(setTimeout(onEnd, 1000 * (end * beat + .15)));
    }
    return {play, stop, close() { stop(); audio?.close(); audio = null; }};
  }

  /* reading : résultat du serveur ; send(body) renvoie {xml, midi…} ; usePractice(file) ouvre la pratique. */
  function open(reading, {send, usePractice, again, detail}) {
    const meter = [...reading.meter], parts = reading.parts.map(p => ({clef: p.clef, fifths: p.fifths, bars: p.measures.map(m => ({text: m.text, was: m.text, status: m.status, voices: m.voices, corners: m.corners}))}));
    const count = Math.max(...parts.map(p => p.bars.length));
    for (const p of parts) while (p.bars.length < count) p.bars.push({text: '', was: '', status: 'to_review', corners: null});
    let at = Math.max(0, first(b => b.status === 'to_review')), part = 0, note = 0, tempo = 90;
    const sound = player();
    function first(test) { for (let i = 0; i < count; i++) if (parts.some(p => test(p.bars[i]))) return i; return -1; }
    const full = () => 4 * meter[0] / meter[1];
    function judge(bar) {
      const r = parse(bar.text);
      if (r.error) return {state: 'to_review', message: r.error + '.', ...r};
      if (r.total > full() + 1e-6) return {state: 'to_review', message: `${num(r.total)} temps écrits pour ${num(full())}.`, ...r};
      const edited = bar.text.trim() !== bar.was;
      if (r.uneven) return {state: 'to_review', message: `Voix du haut : ${num(r.totals[0])} temps, voix du bas : ${num(r.totals[1])}.`, ...r};
      if (r.total < full() - 1e-6) return {state: edited || bar.status === 'partial' ? 'partial' : 'to_review', message: r.total ? `${num(r.total)} temps sur ${num(full())}.` : 'Mesure vide.', ...r};
      return {state: edited ? 'edited' : bar.status === 'partial' || bar.status === 'to_review' && !bar.voices ? 'complete' : bar.status, message: '', ...r};
    }
    const num = x => x.toLocaleString('fr-FR', {maximumFractionDigits: 3});

    const image = h('div', {class: 'sr-page'}, h('img', {src: 'data:image/jpeg;base64,' + reading.preview, alt: 'Ta page, avec chaque mesure repérée', width: reading.width, height: reading.height}));
    const layer = svg('svg', {viewBox: `0 0 ${reading.width} ${reading.height}`, class: 'sr-layer', 'aria-hidden': 'true'});
    image.append(layer);
    const strip = h('div', {class: 'sr-strip', role: 'listbox', 'aria-label': 'Mesures de la partition'});
    const editor = h('div', {class: 'sr-editor'}), summary = h('p', {class: 'sr-summary', role: 'status'}), feedback = h('p', {class: 'at-caption', role: 'status'});
    const playAll = h('button', {type: 'button', class: 'btn btn-primary', text: 'Écouter la partition'});
    const speed = h('input', {type: 'number', min: 30, max: 240, step: 1, value: tempo, 'aria-label': 'Tempo en noires par minute'});
    const confirm = h('input', {type: 'checkbox'}), name = h('input', {type: 'text', maxlength: 80, value: 'Ma partition'});
    const beats = h('input', {type: 'number', min: 1, max: 16, value: meter[0], 'aria-label': 'Temps par mesure'}), unit = h('select', {'aria-label': 'Unité de mesure'}, [2, 4, 8, 16].map(v => h('option', {value: v, text: String(v), selected: v === meter[1] || null})));

    function marks() {
      layer.replaceChildren(...parts.flatMap((p, k) => p.bars.map((b, i) => {
        if (!b.corners) return null;
        const shape = svg('polygon', {points: b.corners.map(c => c.join(',')).join(' '), class: 'sr-mark is-' + judge(b).state + (i === at ? ' is-here' : '')});
        shape.addEventListener('click', () => go(i, k));
        return shape;
      })).filter(Boolean));
    }
    function cards() {
      strip.replaceChildren(...Array.from({length: count}, (_, i) => {
        const states = parts.map(p => judge(p.bars[i]).state), worst = ['to_review', 'deduced', 'partial', 'edited', 'complete'].find(s => states.includes(s));
        const card = h('button', {type: 'button', role: 'option', class: 'sr-card is-' + worst, 'aria-selected': String(i === at), onclick: () => go(i)},
          h('span', {class: 'sr-card-head'}, h('strong', {text: 'Mesure ' + (i + 1)}), h('small', {text: STATUS[worst][0]})),
          ...parts.map(p => engrave(parse(p.bars[i].text).events, {clef: p.clef, fifths: p.fifths, meter, first: i === 0})));
        return card;
      }));
    }
    function totals() {
      const states = Array.from({length: count}, (_, i) => parts.map(p => judge(p.bars[i]).state));
      const left = states.filter(s => s.includes('to_review')).length, guess = states.filter(s => s.includes('deduced')).length;
      summary.textContent = count + ' mesures lues. ' + (left ? left + ' à vérifier en priorité' + (guess ? ', ' + guess + ' au rythme déduit.' : '.') : guess ? guess + ' au rythme déduit, à relire.' : 'Toutes tombent juste. Compare quand même les hauteurs avec la page.');
    }
    function go(i, k = part) { at = i; part = k; note = 0; draw(); strip.children[i]?.scrollIntoView({block: 'nearest', inline: 'center'}); }
    function changed() { confirm.checked = false; feedback.textContent = ''; draw(); }

    function draw() {
      marks(); cards(); totals();
      editor.replaceChildren(...parts.map((p, k) => {
        const bar = p.bars[at], seen = judge(bar), events = seen.events;
        const view = h('div', {class: 'sr-big'}, engrave(events, {clef: p.clef, fifths: p.fifths, meter, first: true, chosen: k === part ? note : -1, pick: i => { part = k; note = i; draw(); }}));
        const input = h('input', {type: 'text', class: 'input sr-text', spellcheck: false, maxlength: 1200, value: bar.text, 'aria-label': 'Texte de la mesure ' + (at + 1) + (parts.length > 1 ? ', portée ' + (k + 1) : ''),
          onchange: e => { bar.text = e.target.value.trim(); part = k; note = 0; changed(); }});
        const act = (face, title, fn, off, keep) => h('button', {type: 'button', class: 'btn sr-key', title, 'aria-label': title, disabled: off || null, onclick: () => { part = k; fn(); if (keep) return draw(); bar.text = write(events); changed(); }}, typeof face === 'string' ? face : face);
        const arrow = d => svg('svg', {viewBox: '0 0 20 20', width: 18, height: 18, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true'}, svg('path', {d}));
        const now = k === part ? events[note] : null, move = d => () => now.notes.forEach(n => { const s = LETTERS.indexOf(n.step) + 7 * n.octave + d, key = signature(p.fifths); n.step = LETTERS[(s + 70) % 7]; n.octave = Math.floor(s / 7); n.alter = key[n.step] || 0; });
        const tools = h('div', {class: 'sr-tools', role: 'group', 'aria-label': 'Corriger la note choisie'},
          act(arrow('M12.5 4 6.500 10l6 6'), 'Note précédente', () => { note = Math.max(0, note - 1); }, !now || note === 0, true), act(arrow('M7.500 4l6 6-6 6'), 'Note suivante', () => { note = Math.min(events.length - 1, note + 1); }, !now || note >= events.length - 1, true),
          act(arrow('M10 16V4M4.500 9.500 10 4l5.500 5.500'), 'Monter d’un degré', move(1), !now?.notes.length), act(arrow('M10 4v12M4.500 10.500 10 16l5.500-5.500'), 'Descendre d’un degré', move(-1), !now?.notes.length),
          act(valueIcon('acc_flat', 18, 7, 6, 17), 'Bémol', () => now.notes.forEach(n => { n.alter = n.alter === -1 ? 0 : -1; }), !now?.notes.length), act(valueIcon('acc_natural', 18, 7, 7, 13), 'Bécarre', () => now.notes.forEach(n => { n.alter = 0; }), !now?.notes.length), act(valueIcon('acc_sharp', 18, 7, 6, 13), 'Dièse', () => now.notes.forEach(n => { n.alter = n.alter === 1 ? 0 : 1; }), !now?.notes.length),
          ...[1, 2, 4, 8, 16].map(d => { const b = act(valueIcon('note_' + d, 20, 5.6, d === 1 ? 5 : 6, d === 1 ? 15 : 22), VALUE[d][0].toUpperCase() + VALUE[d].slice(1), () => { now.den = d; }, !now); b.setAttribute('aria-pressed', String(now?.den === d)); return b; }),
          act(svg('svg', {viewBox: '0 0 20 26', width: 18, height: 23, 'aria-hidden': 'true'}, svg('circle', {cx: 10, cy: 13, r: 3, fill: 'currentColor'})), 'Pointer ou retirer le point', () => { now.dot = !now.dot; }, !now), act(valueIcon('rest_quarter', 18, 7, 7, 13), 'Changer en silence', () => { now.notes = []; }, !now?.notes.length),
          act(arrow('M10 4v12M4 10h12'), 'Ajouter une note après', () => { events.splice(note + 1, 0, {den: 4, dot: false, dur: 1, voice: now?.voice || 1, notes: now?.notes.length ? now.notes.map(n => ({...n})) : [{step: 'CDEFGAB'[(bottom(p.clef) + 4) % 7], octave: Math.floor((bottom(p.clef) + 4) / 7), alter: 0}]}); note = Math.min(note + 1, events.length - 1); }), act(arrow('M5 5l10 10M15 5 5 15'), 'Supprimer', () => { events.splice(note, 1); note = Math.max(0, note - 1); }, !now));
        const [label, help] = STATUS[seen.state];
        return h('section', {class: 'sr-staff is-' + seen.state}, h('p', {class: 'sr-state'}, h('strong', {text: (parts.length > 1 ? 'Portée ' + (k + 1) + ' · ' : '') + label}), ' ' + (seen.message || help) + (seen.voices > 1 ? ' Deux voix : hampes en haut, hampes en bas.' : '')), view, tools,
          h('details', {}, h('summary', {text: 'Écrire la mesure au clavier'}), input, h('p', {class: 'at-caption', text: 'C4 est le do central. C4/4 noire, F#4/8 croche, Bb4/2 blanche, R/4 soupir, C4+E4/2. accord pointé. Deux voix : G4/2 // E4/4 D4/4.'})),
          bar.text !== bar.was ? h('button', {type: 'button', class: 'link-button', text: 'Revenir à la lecture automatique', onclick: () => { bar.text = bar.was; changed(); }}) : null);
      }));
      editor.prepend(h('div', {class: 'sr-nav'}, h('button', {type: 'button', class: 'btn', text: 'Précédente', disabled: at === 0 || null, onclick: () => go(at - 1)}), h('h3', {text: 'Mesure ' + (at + 1) + ' sur ' + count}),
        h('button', {type: 'button', class: 'btn', text: 'Suivante', disabled: at === count - 1 || null, onclick: () => go(at + 1)}),
        h('button', {type: 'button', class: 'btn', text: 'Écouter la mesure', onclick: () => listen(at, at + 1)}),
        first(b => judge(b).state === 'to_review') >= 0 ? h('button', {type: 'button', class: 'btn', text: 'Prochaine à vérifier', onclick: () => { for (let d = 1; d <= count; d++) { const i = (at + d) % count; if (parts.some(p => judge(p.bars[i]).state === 'to_review')) return go(i); } }}) : null));
    }
    function listen(from, to) {
      if (playAll.dataset.on) { sound.stop(); done(); if (to - from > 1) return; }
      const lengths = Array.from({length: count}, (_, i) => Math.max(...parts.map(p => parse(p.bars[i].text).total || 0), 0) || full());
      playAll.dataset.on = '1'; playAll.textContent = 'Arrêter';
      sound.play(parts.map(p => p.bars.slice(from, to).map((b, i) => ({events: parse(b.text).events, length: lengths[from + i], index: from + i}))), Math.min(240, Math.max(30, Number(speed.value) || 90)), i => { [...strip.children].forEach((c, j) => c.classList.toggle('is-playing', i === j)); strip.children[i]?.scrollIntoView({block: 'nearest', inline: 'center'}); }, done).catch(() => { done(); feedback.textContent = 'Le son n’est pas disponible dans ce navigateur.'; });
    }
    function done() { delete playAll.dataset.on; playAll.textContent = 'Écouter la partition'; [...strip.children].forEach(c => c.classList.remove('is-playing')); }
    playAll.onclick = () => playAll.dataset.on ? (sound.stop(), done()) : listen(0, count);
    beats.onchange = unit.onchange = () => { meter[0] = Math.min(16, Math.max(1, Math.round(Number(beats.value) || 4))); meter[1] = Number(unit.value); beats.value = meter[0]; changed(); };

    async function make() {
      if (!confirm.checked) { feedback.textContent = 'Compare la lecture avec ta page, puis coche la case de relecture.'; confirm.focus(); return null; }
      const wrong = first(b => { const r = parse(b.text); return r.error || r.uneven || r.total > full() + 1e-6; });
      if (wrong >= 0) { go(wrong); feedback.textContent = 'La mesure ' + (wrong + 1) + ' doit être corrigée avant l’export.'; return null; }
      feedback.textContent = 'Préparation…';
      try {
        const made = await send({title: name.value.trim() || 'Ma partition', beats: meter[0], unit: meter[1], bpm: Math.min(320, Math.max(20, Number(speed.value) || 90)), confirmed: true, parts: parts.map(p => ({clef: p.clef, fifths: p.fifths, measures: p.bars.map(b => b.text)}))});
        feedback.textContent = made.notes + ' notes, ' + made.bars + ' mesures. Fichier contrôlé par une relecture complète.';
        return made;
      } catch (e) { feedback.textContent = e.message; return null; }
    }
    const file = () => (name.value.trim() || 'partition').normalize('NFD').replace(/[^\w .-]/g, '').trim() || 'partition';
    function save(blob, ext) { const url = URL.createObjectURL(blob); h('a', {href: url, download: file() + ext}).click(); setTimeout(() => URL.revokeObjectURL(url), 4000); }
    const out = (label, fn, cls = 'btn') => h('button', {type: 'button', class: cls, text: label, onclick: async e => { const b = e.currentTarget; b.disabled = true; const made = await make(); b.disabled = false; if (made) fn(made); }});
    const missing = !reading.meter_read, view = h('div', {class: 'stack sr'},
      h('header', {class: 'sr-top'}, h('h2', {text: 'Ta partition'}), summary),
      reading.small ? h('p', {class: 'at-message', role: 'alert', text: 'L’image est petite : ' + reading.spacing + ' pixels entre deux lignes, il en faut au moins 8. Reprends la photo de plus près pour une lecture fiable.'}) : null,
      image,
      h('div', {class: 'sr-play'}, playAll, h('label', {class: 'at-field'}, 'Tempo', speed), h('label', {class: 'at-field'}, missing ? 'Mesure à préciser' : 'Mesure', h('span', {class: 'sr-meter'}, beats, '/', unit))),
      strip, editor,
      h('section', {class: 'sr-export stack'}, h('h3', {text: 'Garder et jouer'}), h('label', {class: 'at-field'}, 'Titre', name),
        h('label', {class: 'sr-check'}, confirm, ' J’ai comparé les notes et le rythme avec ma page.'),
        h('div', {class: 'cluster'}, out('M’entraîner sur cette partition', m => { sound.stop(); usePractice(new File([m.xml], file() + '.musicxml', {type: 'application/xml'}), Number(speed.value) || 90); }, 'btn btn-primary'),
          out('MusicXML', m => save(new Blob([m.xml], {type: 'application/xml'}), '.musicxml')), out('MIDI', m => save(new Blob([Uint8Array.from(atob(m.midi), c => c.charCodeAt(0))], {type: 'audio/midi'}), '.mid'))), feedback),
      h('details', {}, h('summary', {text: 'Comment cette page a été lue'}), h('p', {class: 'at-caption', text: 'Chaque portée est redressée, puis les symboles sont comparés à des formes de gravure connues. « Mesure juste » veut dire que les durées remplissent exactement la mesure, pas que chaque hauteur est certaine. Deux voix sur une portée sont séparées par le sens des hampes. Les triolets, les notes d’ornement et les liaisons ne sont pas encore lus. Aucune image n’est conservée et rien ne modifie ta progression. Formes de gravure : Leipzig, Bravura, Gootville et Leland, licence libre OFL.'}),
        h('div', {class: 'cluster'}, h('button', {type: 'button', class: 'btn', text: 'Voir l’analyse du réseau U-Net', onclick: detail}), h('button', {type: 'button', class: 'btn', text: 'Lire une autre page', onclick: again}))));
    draw();
    return {view, dispose: () => sound.close()};
  }
  return {open, parse, write, engrave};
})();
