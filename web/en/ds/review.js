'use strict';
/* La correction en image, APRÈS la réponse et seulement à l'entraînement. Tout vient du son servi, de la réponse envoyée et du
   détail du serveur. Quand un calcul est refait ici, il est comparé à celui du serveur ; s'ils diffèrent, rien n'est dessiné. */
(function (DS) {
  const {h} = DS, N = () => DS.notes;
  const near = (a, b, tol) => Math.abs(a - b) <= tol;
  const say = text => h('p', {class: 'feedback-text', text});
  /* Le mot de tout le monde d'abord, le mot savant ensuite. Les réponses envoyées au serveur ne changent pas. */
  const WORDS = {degres: {1: ['Place 1', 'the resting point, the tonic'], 2: ['Place 2', 'just above the resting point'], 3: ['Place 3', 'bright and stable, the mediant'], 4: ['Place 4', 'it wants to come back down'], 5: ['Place 5', 'solid, full of drive, the dominant'], 6: ['Place 6', 'soft, a little sad'], 7: ['Place 7', 'it wants to rise to the resting point, the leading note']},
    cadences: {parfaite: ['It’s really finished', 'perfect cadence'], plagale: ['It ends, gently', 'plagal cadence'], demi: ['It’s left hanging', 'half cadence'], rompue: ['With a surprise', 'deceptive cadence']},
    intervalles: {2: ['Very close', 'major second'], 4: ['A little further', 'major third'], 7: ['Far', 'perfect fifth'], 12: ['Very far', 'octave']}};
  DS.choiceWord = (item, value, label) => { const w = item.exercise === 'intervalles' && item.level !== 1 ? null : WORDS[item.exercise]?.[value]; return w ? {big: w[0], small: w[1]} : {big: DS.tu(String(label)), small: null}; };
  const answers = (item, res) => {
    const d = res.details, given = d.given_label ?? d.given, expected = d.expected_label ?? d.expected;
    if (expected == null || Array.isArray(given) || Array.isArray(expected) || res.correct || given == null && !d.skipped) return null;
    const box = (label, value, c, w = {big: DS.tu(String(value))}) => h('div', {class: c}, h('small', {text: label}), h('strong', {text: w.big}), w.small ? h('small', {text: w.small}) : null);
    const word = (v, l) => d.expected_label == null ? undefined : DS.choiceWord(item, v, l);
    return h('div', {class: 'answers'}, d.skipped ? null : box('Your answer', given, 'is-ko', word(d.given, given)), box('Right answer', expected, 'is-ok', word(d.expected, expected)));
  };
  /* Le nom juste des notes : une tierce s'écrit sur trois noms de notes, une quinte sur cinq. On choisit l'écriture avec le moins de dièses et de bémols. */
  const LETTER = ['C', 'D', 'E', 'F', 'G', 'A', 'B'], WHITE = [0, 2, 4, 5, 7, 9, 11], SIGN = {'-2': '♭♭', '-1': '♭', 0: '', 1: '♯', 2: '♯♯'};
  function spell(root, parts) {
    let best = null;
    for (let l = 0; l < 7; l++) {
      const names = []; let cost = 0;
      for (const [semi, steps] of [[0, 0], ...parts]) {
        const k = (l + steps) % 7; let alt = (((root + semi) % 12 - WHITE[k]) % 12 + 12) % 12; if (alt > 6) alt -= 12;
        if (Math.abs(alt) > 2) { cost = 1e9; break; }
        cost += Math.abs(alt) === 2 ? 3 : Math.abs(alt); names.push(LETTER[k] + SIGN[alt]);
      }
      if (cost < 1e9 && (!best || cost < best.cost)) best = {cost, names};
    }
    return best.names;
  }
  DS.spell = spell;
  const row = (label, notes, ref, names) => h('div', {}, h('strong', {text: label}), h('ol', {}, notes.map((m, i) => { const diff = ref && ref[i] !== m;
    return h('li', {class: diff ? 'is-diff' : null}, names ? names[i] : N().nameOf(m), diff ? h('span', {class: 'sr-only', text: ' (different)'}) : null); })));
  // Des sons posés sur une ligne de temps.
  function beads(rows, end, label) {
    return h('div', {class: 'beads', role: 'img', 'aria-label': label}, rows.map(r => h('div', {}, h('span', {text: r.title}), h('div', {class: 'beads-track'},
      (r.zones || []).map(([a, w]) => h('s', {style: `left:${a / end * 100}%;width:${w / end * 100}%`})), r.times.map((t, i) => h('i', {class: r.off && r.off.has(i) ? 'is-off' : null, style: `left:calc(18px + (100% - 36px)*${Math.min(1, t / end)})`}))))));
  }

  function pitch(item, res) {
    const up = res.details.expected === 'higher';
    return say(up ? 'The second sound was higher: the music was going up.' : 'The second sound was lower: the music was going down.');
  }
  function interval(item, res) {
    const [a, b] = item.served.audio, expected = Number(res.details.expected);
    if (!a || !b || a.midi == null || b.midi == null || Math.abs(b.midi - a.midi) !== expected) return null;
    const steps = {1: 1, 2: 1, 3: 2, 4: 2, 5: 3, 6: 3, 7: 4, 8: 5, 9: 5, 10: 6, 11: 6, 12: 7}[expected], [low, high] = spell(Math.min(a.midi, b.midi), [[expected, steps]]), down = b.midi < a.midi, one = a.t === b.t, names = down ? [high, low] : [low, high];
    return [h('div', {class: 'compare'}, row('What you heard', [a.midi, b.midi], null, names)), say(`${one ? `${low} and ${high} sound together` : down ? `From ${high} down to ${low}` : `From ${low} up to ${high}`}: ${expected} key${expected === 1 ? '' : 's'} apart on the piano, counting the black ones.`)];
  }
  // Les écarts de chaque accord depuis sa note de base, avec le nombre de noms de notes qu'ils couvrent.
  const CHORD = {maj: [[4, 2], [7, 4]], min: [[3, 2], [7, 4]], dim: [[3, 2], [6, 4]], aug: [[4, 2], [8, 4]], maj7: [[4, 2], [7, 4], [11, 6]], dom7: [[4, 2], [7, 4], [10, 6]], min7: [[3, 2], [7, 4], [10, 6]], hdim7: [[3, 2], [6, 4], [10, 6]], dim7: [[3, 2], [6, 4], [9, 6]]};
  function chordNames(notes, d) {
    const shape = CHORD[d.expected]; if (!shape || notes.length !== shape.length + 1) return null;
    const base = notes[(notes.length - (d.inversion || 0)) % notes.length], names = spell(base, shape), at = new Map([[0, 0], ...shape].map(([s], i) => [s % 12, names[i]]));
    const out = notes.map(m => at.get(((m - base) % 12 + 12) % 12)); return out.every(Boolean) ? out : null;
  }
  function chord(item, res) {
    const notes = [...new Set(item.served.audio.map(e => e.midi).filter(m => m != null))].sort((x, y) => x - y);
    const feel = {maj: 'happy and stable', min: 'rather sad', dim: 'uneasy', aug: 'strange, suspended', maj7: 'soft and dreamy', dom7: 'eager to move on', min7: 'soft and wistful', hdim7: 'dark', dim7: 'very tense'};
    const names = chordNames(notes, res.details); return notes.length ? [h('div', {class: 'compare'}, row('The notes of this chord', notes, null, names)), feel[res.details.expected] && !res.correct ? say(`This one sounds ${feel[res.details.expected]}${feel[res.details.given] ? `. You chose a chord that would sound ${feel[res.details.given]}` : ''}.`) : null] : null;
  }
  function melodies(item, res) {
    const notes = item.served.audio.map(e => e.midi);
    if (notes.length % 2 || notes.some(m => m == null)) return null;
    const first = notes.slice(0, notes.length / 2), shift = res.details.shift || 0, second = notes.slice(notes.length / 2).map(m => m - shift);
    const same = first.every((m, i) => m === second[i]);
    if ((res.details.expected === 'same') !== same) return null;
    return [h('div', {class: 'compare'}, row('First melody', first), row(shift ? 'Second one, brought to the same height' : 'Second melody', second, first)), say(same ? 'Exactly the same notes.' : 'The circled note had changed.')];
  }
  function rhythms(item, res) {
    const t = item.served.audio.map(e => e.t);
    if (t.length < 4) return null;
    let cut = 1; for (let i = 2; i < t.length; i++) if (t[i] - t[i - 1] > t[cut] - t[cut - 1]) cut = i;
    const a = t.slice(0, cut).map(x => x - t[0]), b = t.slice(cut).map(x => x - t[cut]), same = a.length === b.length && a.every((x, i) => near(x, b[i], .02));
    if ((res.details.expected === 'same') !== same) return null;
    const end = Math.max(a[a.length - 1], b[b.length - 1]) || 1, off = new Set(b.map((x, i) => near(x, a[i] ?? -9, .02) ? -1 : i));
    return [beads([{title: 'First', times: a}, {title: 'Second', times: b, off}], end, same ? 'Both rhythms are placed the same way.' : 'The two rhythms are placed differently.'), say(same ? 'The sounds land at exactly the same moment.' : 'In red: the sounds that moved.')];
  }
  function degree(item, res) {
    const expected = Number(res.details.expected), given = Number(res.details.given); if (!(expected >= 1 && expected <= 7)) return null;
    const scale = [60, 62, 64, 65, 67, 69, 71];
    return [h('ol', {class: 'scale', 'aria-label': `It was place ${expected}.`}, scale.map((m, i) => h('li', {class: i + 1 === expected ? 'is-ok' : i + 1 === given ? 'is-ko' : null, style: `--s:${i}`}, String(i + 1)))),
      say(`It was place ${expected} in the scale${res.correct || !given ? '.' : `, you answered place ${given}.`}`)];
  }
  const END = {parfaite: 'The music comes home: the phrase is finished.', plagale: 'A very gentle ending, like the “Amen” in church songs.', demi: 'The phrase is left hanging, like a question.', rompue: 'You expect the ending, and a surprise comes instead.'};
  const cadence = (item, res) => END[res.details.expected] ? say(END[res.details.expected]) : null;

  function pulse(item, res, taps) {
    const d = res.details, tap = item.served.tap; if (!taps || d.mean_iti_ms == null) return null;
    const sorted = [...taps].sort((x, y) => x - y), edge = (tap.sync - 1) * tap.ioi + tap.ioi / 2, seq = sorted.filter(t => t <= edge).slice(-1).concat(sorted.filter(t => t > edge));
    const gaps = seq.slice(1).map((t, i) => t - seq[i]), kept = gaps.filter(g => g >= .4 * tap.ioi && g <= 1.8 * tap.ioi);
    if (!kept.length || !near(kept.reduce((s, g) => s + g, 0) / kept.length * 1000, d.mean_iti_ms, 1)) return null;
    const mine = seq.map(t => t - seq[0]), wanted = mine.map((_, i) => i * tap.ioi), end = Math.max(mine[mine.length - 1], wanted[wanted.length - 1]);
    return beads([{title: 'The tempo', times: wanted}, {title: 'You', times: mine}], end, 'Your taps under the requested tempo.');
  }
  function rhythmEcho(item, res, taps) {
    const d = res.details, on = item.served.audio.slice(4).map(e => e.t); if (!taps || taps.length < 2 || on.length !== d.expected) return null;
    const expected = on.map(o => o - on[0]), sorted = [...taps].sort((x, y) => x - y), length = expected[expected.length - 1], span = sorted[sorted.length - 1] - sorted[0];
    if (sorted.length !== expected.length || d.within == null) return beads([{title: 'The rhythm', times: expected}, {title: 'You', times: sorted.map(t => t - sorted[0])}], Math.max(length, span), `${expected.length} sounds asked for, ${sorted.length} taps.`);
    if (!(span > 0)) return null;
    const mine = sorted.map(t => (t - sorted[0]) / span * length), pad = d.tolerance_beats * BEAT, off = new Set(mine.map((t, i) => Math.abs(t - expected[i]) > pad + 1e-3 ? i : -1).filter(i => i >= 0));
    if (mine.length - off.size !== d.within) return null;
    return beads([{title: 'The rhythm', times: expected}, {title: 'You', times: mine, off}], length, `${d.within} of ${d.expected} taps well placed.`);
  }

  // Une phrase simple à partir du résultat, jamais un pourcentage ni une milliseconde.
  DS.tell = function tell(item, res) {
    const d = res.details, ok = res.correct, ex = item.exercise, s = v => v === 1 ? '' : 's';
    if (ex === 'pulsation') return ok ? 'Your tempo stayed nice and steady.' : d.reason === 'You stop before the end' ? 'You stopped too early. Carry on until the final sound.' : d.reason ? 'Some taps are missing or doubled. One tap per click, take it easy.'
      : d.tendency === 'presse' ? 'You went too fast once the clicks stopped.' : d.tendency === 'ralentit' ? 'You slowed down once the clicks stopped.' : 'The speed is good, but your taps aren’t steady yet.';
    if (ex === 'rythme-echo') return ok ? 'The rhythm is exactly right.' : d.taps !== d.expected ? `There were ${d.expected} sounds, you tapped ${d.taps}.` : `${d.within} tap${s(d.within)} well placed out of ${d.expected}. In red, the ones that are off.`;
    if (d.skipped) return item.response_type === 'staff' ? place(item.served.staff, d.expected) : item.response_type === 'keyboard' ? 'Listen to the right melody as many times as you like.' : `It was: ${DS.choiceWord(item, d.expected, d.expected_label).big.toLowerCase()}.`;
    if (item.response_type === 'keyboard') return ok ? 'All the notes, in the right order.' : d.given.length !== d.expected.length ? `You played ${d.given.length} note${s(d.given.length)}, ${d.expected.length} were needed.` : `${d.right} of ${d.expected.length} notes right. ${firstWrong(d)}`;
    if (item.response_type === 'staff') return ok ? `Yes, it’s ${d.expected}.` : place(item.served.staff, d.expected);
    if (!ok || !d.expected_label) return null;
    const w = DS.choiceWord(item, d.expected, d.expected_label), t = w.big; return w.small && item.exercise === 'cadences' ? `That’s it: a ${w.small}.` : `${t[0].toUpperCase()}${t.slice(1)}, that’s it.`;
  };
  const NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
  function firstWrong(d) { const i = d.given.findIndex((m, k) => m !== d.expected[k]); return i < 0 ? '' : `The ${NTH[i] || `${i + 1}ᵉ`} note was ${N().nameOf(d.expected[i])}, you played ${N().nameOf(d.given[i])}${N().cls(d.given[i]) === N().cls(d.expected[i]) ? ', but in the wrong octave' : ''}.`; }
  // Où la note est posée : c'est tout ce qu'il faut pour la reconnaître la prochaine fois.
  function place(spec, name) {
    if (!spec) return null;
    const step = spec.octave * 7 + spec.letter - (spec.clef === 'treble' ? 30 : 18), line = Math.floor(step / 2);
    const where = step < -1 ? 'below the five lines, on a little line of its own' : step === -1 ? 'just below the first line' : step === 9 ? 'just above the fifth line' : step > 9 ? 'above the five lines, on a little line of its own' : step % 2 === 0 ? `on the ${NTH[line]} line from the bottom` : `between the ${NTH[line]} and ${NTH[line + 1]} lines from the bottom`;
    return `It sits ${where}: it’s ${name}.`;
  }
  const BEAT = 60 / 90;   // tempo fixe de cet exercice : le serveur exprime sa tolérance en battements
  const BY = {'hauteur-comparaison': pitch, intervalles: interval, accords: chord, melodies, rythmes: rhythms, degres: degree, cadences: cadence};
  DS.review = function review(item, res, response) {
    try {
      const parts = [item.response_type === 'choice' || item.response_type === 'staff' ? answers(item, res) : null];
      if (BY[item.exercise]) parts.push(BY[item.exercise](item, res));
      else if (item.response_type === 'keyboard') parts.push(h('div', {class: 'compare'}, row('The melody', res.details.expected), res.correct || res.details.skipped ? null : row('You', res.details.given, res.details.expected)));
      else if (item.exercise === 'pulsation') parts.push(pulse(item, res, response?.taps));
      else if (item.exercise === 'rythme-echo') parts.push(rhythmEcho(item, res, response?.taps));
      const shown = parts.flat().filter(Boolean);
      return shown.length ? h('div', {class: 'review stack'}, shown) : null;
    } catch (e) { return null; }   // l'image est un plus : la phrase suffit sans elle
  };
})(window.DS);
