'use strict';
/* La correction en image, APRÈS la réponse et seulement à l'entraînement. Tout vient du son servi, de la réponse envoyée et du
   détail du serveur. Quand un calcul est refait ici, il est comparé à celui du serveur ; s'ils diffèrent, rien n'est dessiné. */
(function (DS) {
  const {h} = DS, N = () => DS.notes;
  const near = (a, b, tol) => Math.abs(a - b) <= tol;
  const say = text => h('p', {class: 'feedback-text', text});
  /* Le mot de tout le monde d'abord, le mot savant ensuite. Les réponses envoyées au serveur ne changent pas. */
  const WORDS = {degres: {1: ['Place 1', 'le point de repos, la tonique'], 2: ['Place 2', 'juste au-dessus du repos'], 3: ['Place 3', 'claire et stable, la médiante'], 4: ['Place 4', 'elle veut redescendre'], 5: ['Place 5', 'solide, pleine d’élan, la dominante'], 6: ['Place 6', 'douce, un peu triste'], 7: ['Place 7', 'elle veut monter au repos, la sensible']},
    cadences: {parfaite: ['Oui, c’est fini', 'cadence parfaite'], plagale: ['Fini, tout en douceur', 'cadence plagale'], demi: ['Non, ça reste en l’air', 'demi-cadence'], rompue: ['Une surprise à la place', 'cadence rompue']},
    intervalles: {2: ['Tout près', 'seconde majeure'], 4: ['Un peu plus loin', 'tierce majeure'], 7: ['Loin', 'quinte juste'], 12: ['Très loin', 'octave']}};
  DS.choiceWord = (item, value, label) => { const w = item.exercise === 'intervalles' && item.level !== 1 ? null : WORDS[item.exercise]?.[value]; return w ? {big: w[0], small: w[1]} : {big: DS.tu(String(label)), small: null}; };
  const answers = (item, res) => {
    const d = res.details, given = d.given_label ?? d.given, expected = d.expected_label ?? d.expected;
    if (expected == null || Array.isArray(given) || Array.isArray(expected) || res.correct || given == null && !d.skipped) return null;
    const box = (label, value, c, w = {big: DS.tu(String(value))}) => h('div', {class: c}, h('small', {text: label}), h('strong', {text: w.big}), w.small ? h('small', {text: w.small}) : null);
    const word = (v, l) => d.expected_label == null ? undefined : DS.choiceWord(item, v, l);
    return h('div', {class: 'answers'}, d.skipped ? null : box('Ta réponse', given, 'is-ko', word(d.given, given)), box('Bonne réponse', expected, 'is-ok', word(d.expected, expected)));
  };
  /* Le nom juste des notes : une tierce s'écrit sur trois noms de notes, une quinte sur cinq. On choisit l'écriture avec le moins de dièses et de bémols. */
  const LETTER = ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si'], WHITE = [0, 2, 4, 5, 7, 9, 11], SIGN = {'-2': '♭♭', '-1': '♭', 0: '', 1: '♯', 2: '♯♯'};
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
    return h('li', {class: diff ? 'is-diff' : null}, names ? names[i] : N().nameOf(m), diff ? h('span', {class: 'sr-only', text: ' (différente)'}) : null); })));
  // Des sons posés sur une ligne de temps.
  function beads(rows, end, label) {
    return h('div', {class: 'beads', role: 'img', 'aria-label': label}, rows.map(r => h('div', {}, h('span', {text: r.title}), h('div', {class: 'beads-track'},
      (r.zones || []).map(([a, w]) => h('s', {style: `left:${a / end * 100}%;width:${w / end * 100}%`})), r.times.map((t, i) => h('i', {class: r.off && r.off.has(i) ? 'is-off' : null, style: `left:calc(18px + (100% - 36px)*${Math.min(1, t / end)})`}))))));
  }

  function pitch(item, res) {
    const up = res.details.expected === 'higher';
    return say(up ? 'Le second son était plus haut : la musique montait.' : 'Le second son était plus bas : la musique descendait.');
  }
  function interval(item, res) {
    const [a, b] = item.served.audio, expected = Number(res.details.expected);
    if (!a || !b || a.midi == null || b.midi == null || Math.abs(b.midi - a.midi) !== expected) return null;
    const steps = {1: 1, 2: 1, 3: 2, 4: 2, 5: 3, 6: 3, 7: 4, 8: 5, 9: 5, 10: 6, 11: 6, 12: 7}[expected], [low, high] = spell(Math.min(a.midi, b.midi), [[expected, steps]]), down = b.midi < a.midi, one = a.t === b.t, names = down ? [high, low] : [low, high];
    return [h('div', {class: 'compare'}, row('Tu as entendu', [a.midi, b.midi], null, names)), say(`${one ? `${low} et ${high} sonnent ensemble` : down ? `De ${high}, on descend jusqu’à ${low}` : `De ${low}, on monte jusqu’à ${high}`} : ${expected} touche${expected > 1 ? 's' : ''} d’écart au piano, en comptant les noires.`)];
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
    const feel = {maj: 'joyeux et stable', min: 'plutôt triste', dim: 'inquiet', aug: 'étrange, en suspens', maj7: 'doux et rêveur', dom7: 'pressé d’avancer', min7: 'doux et mélancolique', hdim7: 'sombre', dim7: 'très tendu'};
    const names = chordNames(notes, res.details); return notes.length ? [h('div', {class: 'compare'}, row('Les notes de cet accord', notes, null, names)), feel[res.details.expected] && !res.correct ? say(`Celui-ci sonne ${feel[res.details.expected]}${feel[res.details.given] ? `. Tu as choisi un accord qui sonnerait ${feel[res.details.given]}` : ''}.`) : null] : null;
  }
  function melodies(item, res) {
    const notes = item.served.audio.map(e => e.midi);
    if (notes.length % 2 || notes.some(m => m == null)) return null;
    const first = notes.slice(0, notes.length / 2), shift = res.details.shift || 0, second = notes.slice(notes.length / 2).map(m => m - shift);
    const same = first.every((m, i) => m === second[i]);
    if ((res.details.expected === 'same') !== same) return null;
    return [h('div', {class: 'compare'}, row('Première mélodie', first), row(shift ? 'Deuxième, ramenée à la même hauteur' : 'Deuxième mélodie', second, first)), say(same ? 'Exactement les mêmes notes.' : 'La note entourée avait changé.')];
  }
  function rhythms(item, res) {
    const t = item.served.audio.map(e => e.t);
    if (t.length < 4) return null;
    let cut = 1; for (let i = 2; i < t.length; i++) if (t[i] - t[i - 1] > t[cut] - t[cut - 1]) cut = i;
    const a = t.slice(0, cut).map(x => x - t[0]), b = t.slice(cut).map(x => x - t[cut]), same = a.length === b.length && a.every((x, i) => near(x, b[i], .02));
    if ((res.details.expected === 'same') !== same) return null;
    const end = Math.max(a[a.length - 1], b[b.length - 1]) || 1, off = new Set(b.map((x, i) => near(x, a[i] ?? -9, .02) ? -1 : i));
    return [beads([{title: 'Premier', times: a}, {title: 'Deuxième', times: b, off}], end, same ? 'Les deux rythmes sont placés pareil.' : 'Les deux rythmes sont placés différemment.'), say(same ? 'Les sons tombent exactement au même moment.' : 'En rouge : les sons qui ont bougé.')];
  }
  function degree(item, res) {
    const expected = Number(res.details.expected), given = Number(res.details.given); if (!(expected >= 1 && expected <= 7)) return null;
    const scale = [60, 62, 64, 65, 67, 69, 71];
    return [h('ol', {class: 'scale', 'aria-label': `C’était la place ${expected}.`}, scale.map((m, i) => h('li', {class: i + 1 === expected ? 'is-ok' : i + 1 === given ? 'is-ko' : null, style: `--s:${i}`}, String(i + 1)))),
      say(`C’était la place ${expected} de la gamme${res.correct || !given ? '.' : `, tu as répondu la place ${given}.`}`)];
  }
  const END = {parfaite: 'La musique revient à la maison : la phrase est finie.', plagale: 'Une fin toute douce, comme le « Amen » des chants d’église.', demi: 'La phrase reste en l’air, comme une question.', rompue: 'On attend la fin, et une surprise arrive à la place.'};
  const cadence = (item, res) => END[res.details.expected] ? say(END[res.details.expected]) : null;

  function pulse(item, res, taps) {
    const d = res.details, tap = item.served.tap; if (!taps || d.mean_iti_ms == null) return null;
    const sorted = [...taps].sort((x, y) => x - y), edge = (tap.sync - 1) * tap.ioi + tap.ioi / 2, seq = sorted.filter(t => t <= edge).slice(-1).concat(sorted.filter(t => t > edge));
    const gaps = seq.slice(1).map((t, i) => t - seq[i]), kept = gaps.filter(g => g >= .4 * tap.ioi && g <= 1.8 * tap.ioi);
    if (!kept.length || !near(kept.reduce((s, g) => s + g, 0) / kept.length * 1000, d.mean_iti_ms, 1)) return null;
    const mine = seq.map(t => t - seq[0]), wanted = mine.map((_, i) => i * tap.ioi), end = Math.max(mine[mine.length - 1], wanted[wanted.length - 1]);
    return beads([{title: 'Le tempo', times: wanted}, {title: 'Toi', times: mine}], end, 'Tes frappes sous le tempo demandé.');
  }
  function rhythmEcho(item, res, taps) {
    const d = res.details, on = item.served.audio.slice(4).map(e => e.t); if (!taps || taps.length < 2 || on.length !== d.expected) return null;
    const expected = on.map(o => o - on[0]), sorted = [...taps].sort((x, y) => x - y), length = expected[expected.length - 1], span = sorted[sorted.length - 1] - sorted[0];
    if (sorted.length !== expected.length || d.within == null) return beads([{title: 'Le rythme', times: expected}, {title: 'Toi', times: sorted.map(t => t - sorted[0])}], Math.max(length, span), `${expected.length} sons demandés, ${sorted.length} frappes.`);
    if (!(span > 0)) return null;
    const mine = sorted.map(t => (t - sorted[0]) / span * length), pad = d.tolerance_beats * BEAT, off = new Set(mine.map((t, i) => Math.abs(t - expected[i]) > pad + 1e-3 ? i : -1).filter(i => i >= 0));
    if (mine.length - off.size !== d.within) return null;
    return beads([{title: 'Le rythme', times: expected}, {title: 'Toi', times: mine, off}], length, `${d.within} frappes bien placées sur ${d.expected}.`);
  }

  // Une phrase simple à partir du résultat, jamais un pourcentage ni une milliseconde.
  DS.tell = function tell(item, res) {
    const d = res.details, ok = res.correct, ex = item.exercise, s = v => v > 1 ? 's' : '';
    if (ex === 'pulsation') return ok ? 'Ton tempo est resté bien régulier.' : d.reason === 'arrêt prématuré' ? 'Tu t’es arrêté trop tôt. Continue jusqu’au son de fin.' : d.reason ? 'Certaines frappes manquent ou sont doublées. Une frappe par clic, tranquillement.'
      : d.tendency === 'presse' ? 'Tu es allé trop vite une fois les clics arrêtés.' : d.tendency === 'ralentit' ? 'Tu as ralenti une fois les clics arrêtés.' : 'La vitesse est bonne, mais tes frappes ne sont pas encore régulières.';
    if (ex === 'rythme-echo') return ok ? 'Le rythme est exactement le bon.' : d.taps !== d.expected ? `Il y avait ${d.expected} sons, tu en as tapé ${d.taps}.` : `${d.within} frappe${s(d.within)} bien placée${s(d.within)} sur ${d.expected}. En rouge, celles qui sont décalées.`;
    if (d.skipped) return item.response_type === 'staff' ? place(item.served.staff, d.expected) : item.response_type === 'keyboard' ? 'Écoute la bonne mélodie autant de fois que tu veux.' : `C’était : ${DS.choiceWord(item, d.expected, d.expected_label).big.toLowerCase()}.`;
    if (item.response_type === 'keyboard') return ok ? 'Toutes les notes, dans le bon ordre.' : d.given.length !== d.expected.length ? `Tu as joué ${d.given.length} note${s(d.given.length)}, il en fallait ${d.expected.length}.` : `${d.right} note${s(d.right)} juste${s(d.right)} sur ${d.expected.length}. ${firstWrong(d)}`;
    if (item.response_type === 'staff') return ok ? `C’est bien ${d.expected}.` : place(item.served.staff, d.expected);
    if (!ok || !d.expected_label) return null;
    const w = DS.choiceWord(item, d.expected, d.expected_label), t = w.big; return w.small && item.exercise === 'cadences' ? `C’est ça : une ${w.small}.` : `${t[0].toUpperCase()}${t.slice(1)}, c’est ça.`;
  };
  const NTH = ['première', 'deuxième', 'troisième', 'quatrième', 'cinquième', 'sixième', 'septième', 'huitième'];
  function firstWrong(d) { const i = d.given.findIndex((m, k) => m !== d.expected[k]); return i < 0 ? '' : `La ${NTH[i] || `${i + 1}ᵉ`} note était ${N().nameOf(d.expected[i])}, tu as joué ${N().nameOf(d.given[i])}${N().cls(d.given[i]) === N().cls(d.expected[i]) ? ', mais pas à la bonne hauteur' : ''}.`; }
  // Où la note est posée : c'est tout ce qu'il faut pour la reconnaître la prochaine fois.
  function place(spec, name) {
    if (!spec) return null;
    const step = spec.octave * 7 + spec.letter - (spec.clef === 'treble' ? 30 : 18), line = Math.floor(step / 2);
    const where = step < -1 ? 'sous les cinq lignes, sur un petit trait' : step === -1 ? 'juste sous la première ligne' : step === 9 ? 'juste au-dessus de la cinquième ligne' : step > 9 ? 'au-dessus des cinq lignes, sur un petit trait' : step % 2 === 0 ? `posée sur la ${NTH[line]} ligne en partant du bas` : `entre la ${NTH[line]} et la ${NTH[line + 1]} ligne en partant du bas`;
    return `Elle est ${where} : c’est ${name}.`;
  }
  const BEAT = 60 / 90;   // tempo fixe de cet exercice : le serveur exprime sa tolérance en battements
  const BY = {'hauteur-comparaison': pitch, intervalles: interval, accords: chord, melodies, rythmes: rhythms, degres: degree, cadences: cadence};
  DS.review = function review(item, res, response) {
    try {
      const parts = [item.response_type === 'choice' || item.response_type === 'staff' ? answers(item, res) : null];
      if (BY[item.exercise]) parts.push(BY[item.exercise](item, res));
      else if (item.response_type === 'keyboard') parts.push(h('div', {class: 'compare'}, row('La mélodie', res.details.expected), res.correct || res.details.skipped ? null : row('Toi', res.details.given, res.details.expected)));
      else if (item.exercise === 'pulsation') parts.push(pulse(item, res, response?.taps));
      else if (item.exercise === 'rythme-echo') parts.push(rhythmEcho(item, res, response?.taps));
      const shown = parts.flat().filter(Boolean);
      return shown.length ? h('div', {class: 'review stack'}, shown) : null;
    } catch (e) { return null; }   // l'image est un plus : la phrase suffit sans elle
  };
})(window.DS);
