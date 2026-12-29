'use strict';
/* La prédiction et le bilan croisé, partagés par toutes les pages : l'éventail de touches, les mots pour une chance, et le
   bilan qui réunit la partition, le jeu et le parcours. Chaque nombre vient du serveur ; ici on ne calcule que le dessin. */
(function (DS) {
  const {h, svg, svgText, icon, fmt, titleOf} = DS, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const word = p => p >= .85 ? 'Almost in the bag' : p >= .65 ? 'Off to a good start' : p >= .45 ? 'It could go either way' : p >= .25 ? 'A real challenge' : 'Still ambitious';
  const outOf = p => `a ${Math.round(p * 10)} in 10 chance`;

  /* Un clavier ouvert en éventail : les touches dorées montent jusqu'à la chance de réussir. */
  function fan({size = 'big'} = {}) {
    const KEYS = 29, cx = 220, cy = 214, at = (r, a) => [cx + r * Math.cos(a), cy - r * Math.sin(a)], gap = .008, step = Math.PI / KEYS, keys = [];
    const wedge = (r1, r2, a, b) => { const p = [at(r1, a), at(r2, a), at(r2, b), at(r1, b)].map(q => q.map(v => v.toFixed(1)).join(' ')); return `M${p[0]}L${p[1]}A${r2} ${r2} 0 0 1 ${p[2]}L${p[3]}A${r1} ${r1} 0 0 0 ${p[0]}Z`; };
    for (let i = 0; i < KEYS; i++) { const a = Math.PI - i * step - gap, b = Math.PI - (i + 1) * step + gap; keys.push(svg('path', {d: wedge(118, 206, a, b), class: 'fan-key'})); }
    const blacks = Array.from({length: KEYS - 1}, (_, i) => [2, 6].includes(i % 7) ? null : svg('path', {d: wedge(156, 206, Math.PI - (i + .68) * step, Math.PI - (i + 1.32) * step), class: 'fan-black'})).filter(Boolean);
    const number = svgText(cx, 186, '', {'text-anchor': 'middle', class: 'fan-number'}), art = svg('svg', {viewBox: '0 0 440 224', class: `fan is-${size}`, role: 'img', 'aria-label': ''}, ...keys, ...blacks, number);
    let shown = 0, frame = 0;
    const paint = p => { const lit = p * KEYS; keys.forEach((k, i) => { const on = Math.max(0, Math.min(1, lit - i)); k.style.setProperty('--on', on.toFixed(2)); }); number.textContent = `${Math.round(p * 100)}%`; };
    return {node: art, set(p) {
      cancelAnimationFrame(frame); if (p == null) { paint(0); number.textContent = '?'; art.setAttribute('aria-label', 'No estimate yet'); return; }
      art.setAttribute('aria-label', `${Math.round(p * 100)}% chance of success`); const from = shown, t0 = performance.now(); shown = p; if (calm() || document.hidden) return paint(p);
      (function go(now) { const u = Math.min(1, Math.max(0, (now - t0) / 850)), e = 1 - (1 - u) ** 3; paint(from + (p - from) * e); if (u < 1) frame = requestAnimationFrame(go); })(t0);
    }};
  }

  /* Avant une question : la chance estimée, en une ligne. On peut la cacher, et ce choix est gardé. */
  const HIDE = 'declic-cache-chance', hidden = () => { try { return localStorage.getItem(HIDE) === '1'; } catch (e) { return false; } };
  function before(primary) {
    if (!primary || primary.status !== 'ok' || primary.p == null) return {node: null, shown: () => false};
    const box = h('div', {class: 'odds'});
    function draw() {
      const off = hidden(), p = primary.p, flip = h('button', {type: 'button', class: 'link-button', text: off ? 'See my chance of success' : 'Hide', onclick: () => { try { off ? localStorage.removeItem(HIDE) : localStorage.setItem(HIDE, '1'); } catch (e) { /* mode privé */ } draw(); box.querySelector('button').focus(); }});
      box.classList.toggle('is-off', off); box.replaceChildren(...(off ? [flip] : [h('span', {class: 'odds-keys', 'aria-hidden': 'true'}, Array.from({length: 10}, (_, i) => h('i', {class: i < Math.round(p * 10) ? 'on' : null}))),
        h('p', {}, h('strong', {text: `${Math.round(p * 100)}%`}), ` chance of success. ${word(p)}.`), flip]));
    }
    draw(); return {node: box, shown: () => !hidden()};
  }

  /* Après une leçon : ce que le réseau attendait, et ce qui s'est passé. */
  function bet(b) {
    if (!b || b.expected == null) return [];
    const want = Math.round(b.expected), gap = b.got - want, row = (label, n, c) => h('div', {class: `bet-row ${c}`}, h('span', {text: label}), h('span', {class: 'bet-keys', 'aria-hidden': 'true'}, Array.from({length: b.n}, (_, i) => h('i', {class: i < n ? 'on' : null}))), h('b', {text: `${n} of ${b.n}`}));
    return [h('h2', {id: 'b-bet', text: gap >= 2 ? 'You proved the prediction wrong' : gap <= -2 ? 'The prediction expected more' : 'The prediction was spot on'}),
      row('Expected', want, 'is-said'), row('You got', b.got, 'is-real'),
      h('p', {class: 'muted', text: gap >= 2 ? 'You did better than expected. What comes next will take it into account.' : gap <= -2 ? 'The prediction was too optimistic this time. It isn’t a grade: the prediction is what got it wrong.' : 'The predictions, made before each answer, match what you played.'}), h('p', {}, h('a', {href: '/web/prediction.html', text: 'See what’s predicted now'}))];
  }

  // ---------------------------------------------------------------- le bilan croisé
  const FOCUS = {
    sauts: ['Leaps slow you down', 'When the melody leaps to a note further away, you land less precisely on time.', 'Learning to hear the gaps helps you prepare for them.'],
    rapides: ['Fast passages rush you', 'When the notes get close together, you hold the beat less well.', 'Tapping short rhythms, without an instrument, helps the movement settle in.'],
    reprises: ['Your re-entries land off the beat', 'After a silence or a long note, you come back in less precisely.', 'Keep the pulse in your head during the silences: you’ll know when to come back.'],
    retard: ['You play a little late', 'Most of your notes come after the beat.', 'Working with a steady pulse puts you back in place.'],
    avance: ['You play a little early', 'Most of your notes come before the beat.', 'Working with a steady pulse teaches you to wait.'],
    regularite: ['Your speed isn’t steady yet', 'Against a strict metronome, your notes land sometimes before, sometimes after.', 'Keeping a steady pulse is the best place to start.'],
    solide: ['Nothing to correct in this take', 'Your offsets are too small to call a flaw.', 'Move on to a harder passage.'],
    abstention: ['No report for this take', 'The score and the recording don’t follow each other well enough, or there are too few notes.', 'Check the speed and the start, then try again.']};
  const CAT = {rapides: ['Fast notes', 'fast note', 'fast notes'], sauts: ['Leaps', 'leap', 'leaps'], reprises: ['Re-entries', 're-entry', 're-entries']}, ms = v => `${Math.round(Math.abs(v))} thousandths`;
  const count = (v, one, many) => `${v} ${v === 1 ? one : many}`;
  function strands(rows) {
    const Y = [26, 80, 134], art = svg('svg', {viewBox: '0 0 190 160', class: 'braid', 'aria-hidden': 'true', preserveAspectRatio: 'none'}, ...Y.map((y, i) => svg('path', {d: `M0 ${y}C70 ${y} 70 ${Y[(i + 1) % 3]} 110 ${Y[(i + 1) % 3]}S150 80 190 80`, class: `strand s${i}`})));
    return h('div', {class: 'cross'}, h('ul', {class: 'cross-in'}, rows.map(([ic, name, line], i) => h('li', {class: `s${i}`}, icon(ic), h('div', {}, h('h3', {text: name}), h('p', {text: line}))))), art);
  }
  /* summary : la mesure de la prise ; mates : vrai pour un musicien d'un groupe. */
  function cross(report, {summary = null, title = null} = {}) {
    const f = report && report.focus; if (!f) return null;
    const [head, what, how] = FOCUS[f.code] || [f.label, f.explanation || '', ''], mine = report.conseil && report.conseil.status === 'ok' ? report.conseil.choice : null, rec = mine || report.recommendation, mm = mine ? {status: mine.p == null ? 'vide' : 'ok', p: mine.p} : rec && rec.multimodal, s = report.score, m = report.modalities || {}, answers = (m.historique_pupitre || {}).answers, tries = (m.essais_precedents || {}).count, t = report.trend;
    const seen = summary || {}, rows = [
      ['staff', 'The score', s ? `${s.notes} notes, including ${count(s.demanding.rapides, ...CAT.rapides.slice(1))}, ${count(s.demanding.sauts, ...CAT.sauts.slice(1))} and ${count(s.demanding.reprises, ...CAT.reprises.slice(1))}.` : 'It shows where the difficult passages are.'],
      ['rhythm', 'Your playing', seen.notes ? `Against a strict metronome: ${Math.round(seen.within_tolerance * 100)}% of notes on time, ${seen.early} too early, ${seen.late} too late.` : 'It shows where the beat slips away.'],
      ['progress', 'Your history', answers != null ? `${count(answers, 'answer', 'answers')} in the exercises. ${tries ? `${count(tries, 'try', 'tries')} before this one.` : 'First try on this piece.'}` : 'It shows where you’re starting from.']];
    const cats = (report.cross || []).filter(c => c.mean_abs_ms != null), top = Math.max(1, ...cats.flatMap(c => [c.mean_abs_ms, c.others_mean_abs_ms]));
    const effect = '';
    return h('section', {class: 'on-stage stagebox stack bilan', 'aria-label': 'Full picture'}, h('div', {class: 'bilan-head'}, h('h2', {text: title || 'Your full picture'}), h('p', {class: 'muted', text: 'Three views of the same take, brought together into one piece of advice.'})),
      h('div', {class: 'bilan-body'}, strands(rows), h('div', {class: 'bilan-out'}, h('h3', {text: head}), h('p', {text: what}), how ? h('p', {text: how}) : null,
        rec ? h('div', {class: 'bilan-do'}, h('p', {}, 'To work on: ', h('strong', {text: `“${titleOf(rec.exercise)}”, level ${rec.level}.`})), mm && mm.status === 'ok' ? h('p', {}, h('b', {class: 'bilan-p', text: fmt.pct(mm.p)}), ` chance of passing this exercise. ${effect}`) : null, h('a', {class: 'btn btn-primary', href: rec.href, text: 'Work on this'})) : null)),
      t ? h('p', {text: t.verdict === 'progrès' ? `You’re improving: ${ms(t.delta_mean_abs_ms)} of a second better than on try ${t.previous_attempt}.` : t.verdict === 'recul' ? `Harder than try ${t.previous_attempt}: ${ms(t.delta_mean_abs_ms)} of a second more off.` : `About the same as try ${t.previous_attempt}.`}) : null,
      cats.length ? h('details', {}, h('summary', {text: 'See where it happens'}), h('div', {class: 'stack'}, h('p', {text: 'The average distance from the right moment, in thousandths of a second. The shorter the bar, the better.'}), h('div', {class: 'where'}, cats.map(c => h('div', {class: c.flag ? 'is-flag' : null}, h('strong', {text: CAT[c.category][0]}), h('span', {class: 'where-bar'}, h('i', {style: `width:${c.mean_abs_ms / top * 100}%`}), h('em', {text: `${Math.round(c.mean_abs_ms)}`})), h('span', {class: 'where-bar is-rest'}, h('i', {style: `width:${c.others_mean_abs_ms / top * 100}%`}), h('em', {text: `${Math.round(c.others_mean_abs_ms)} elsewhere`})), h('small', {text: c.flag ? 'Clear difference' : 'No clear difference'})))),
        h('p', {class: 'fine', text: 'This exercise is a suggestion. You can choose another one whenever you like.'}))) : null);
  }
  DS.foresee = {fan, before, bet, cross, word, outOf, FOCUS};
})(window.DS);
