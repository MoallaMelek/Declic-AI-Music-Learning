'use strict';
/* La prédiction et le bilan croisé, partagés par toutes les pages : l'éventail de touches, les mots pour une chance, et le
   bilan qui réunit la partition, le jeu et le parcours. Chaque nombre vient du serveur ; ici on ne calcule que le dessin. */
(function (DS) {
  const {h, svg, svgText, icon, fmt, titleOf} = DS, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const word = p => p >= .85 ? 'Presque dans la poche' : p >= .65 ? 'Bien parti' : p >= .45 ? 'Ça peut basculer' : p >= .25 ? 'Un vrai défi' : 'Encore ambitieux';
  const outOf = p => `${Math.round(p * 10)} chance${Math.round(p * 10) > 1 ? 's' : ''} sur 10`;

  /* Un clavier ouvert en éventail : les touches dorées montent jusqu'à la chance de réussir. */
  function fan({size = 'big'} = {}) {
    const KEYS = 29, cx = 220, cy = 214, at = (r, a) => [cx + r * Math.cos(a), cy - r * Math.sin(a)], gap = .008, step = Math.PI / KEYS, keys = [];
    const wedge = (r1, r2, a, b) => { const p = [at(r1, a), at(r2, a), at(r2, b), at(r1, b)].map(q => q.map(v => v.toFixed(1)).join(' ')); return `M${p[0]}L${p[1]}A${r2} ${r2} 0 0 1 ${p[2]}L${p[3]}A${r1} ${r1} 0 0 0 ${p[0]}Z`; };
    for (let i = 0; i < KEYS; i++) { const a = Math.PI - i * step - gap, b = Math.PI - (i + 1) * step + gap; keys.push(svg('path', {d: wedge(118, 206, a, b), class: 'fan-key'})); }
    const blacks = Array.from({length: KEYS - 1}, (_, i) => [2, 6].includes(i % 7) ? null : svg('path', {d: wedge(156, 206, Math.PI - (i + .68) * step, Math.PI - (i + 1.32) * step), class: 'fan-black'})).filter(Boolean);
    const number = svgText(cx, 186, '', {'text-anchor': 'middle', class: 'fan-number'}), art = svg('svg', {viewBox: '0 0 440 224', class: `fan is-${size}`, role: 'img', 'aria-label': ''}, ...keys, ...blacks, number);
    let shown = 0, frame = 0;
    const paint = p => { const lit = p * KEYS; keys.forEach((k, i) => { const on = Math.max(0, Math.min(1, lit - i)); k.style.setProperty('--on', on.toFixed(2)); }); number.textContent = `${Math.round(p * 100)} %`; };
    return {node: art, set(p) {
      cancelAnimationFrame(frame); if (p == null) { paint(0); number.textContent = '?'; art.setAttribute('aria-label', 'Pas encore d’estimation'); return; }
      art.setAttribute('aria-label', `${Math.round(p * 100)} % de chances de réussir`); const from = shown, t0 = performance.now(); shown = p; if (calm() || document.hidden) return paint(p);
      (function go(now) { const u = Math.min(1, Math.max(0, (now - t0) / 850)), e = 1 - (1 - u) ** 3; paint(from + (p - from) * e); if (u < 1) frame = requestAnimationFrame(go); })(t0);
    }};
  }

  /* Avant une question : la chance estimée, en une ligne. On peut la cacher, et ce choix est gardé. */
  const HIDE = 'declic-cache-chance', hidden = () => { try { return localStorage.getItem(HIDE) === '1'; } catch (e) { return false; } };
  function before(primary) {
    if (!primary || primary.status !== 'ok' || primary.p == null) return {node: null, shown: () => false};
    const box = h('div', {class: 'odds'});
    function draw() {
      const off = hidden(), p = primary.p, flip = h('button', {type: 'button', class: 'link-button', text: off ? 'Voir ma chance de réussir' : 'Cacher', onclick: () => { try { off ? localStorage.removeItem(HIDE) : localStorage.setItem(HIDE, '1'); } catch (e) { /* mode privé */ } draw(); box.querySelector('button').focus(); }});
      box.classList.toggle('is-off', off); box.replaceChildren(...(off ? [flip] : [h('span', {class: 'odds-keys', 'aria-hidden': 'true'}, Array.from({length: 10}, (_, i) => h('i', {class: i < Math.round(p * 10) ? 'on' : null}))),
        h('p', {}, h('strong', {text: `${Math.round(p * 100)} %`}), ` de chances de réussir. ${word(p)}.`), flip]));
    }
    draw(); return {node: box, shown: () => !hidden()};
  }

  /* Après une leçon : ce que le réseau attendait, et ce qui s'est passé. */
  function bet(b) {
    if (!b || b.expected == null) return [];
    const want = Math.round(b.expected), gap = b.got - want, row = (label, n, c) => h('div', {class: `bet-row ${c}`}, h('span', {text: label}), h('span', {class: 'bet-keys', 'aria-hidden': 'true'}, Array.from({length: b.n}, (_, i) => h('i', {class: i < n ? 'on' : null}))), h('b', {text: `${n} sur ${b.n}`}));
    return [h('h2', {id: 'b-bet', text: gap >= 2 ? 'Tu as fait mentir la prédiction' : gap <= -2 ? 'La prédiction te voyait plus haut' : 'La prédiction avait vu juste'}),
      row('Attendu', want, 'is-said'), row('Tu as réussi', b.got, 'is-real'),
      h('p', {class: 'muted', text: gap >= 2 ? 'Tu as fait mieux que prévu. La suite en tiendra compte.' : gap <= -2 ? 'La prédiction était trop optimiste cette fois. Ce n’est pas une note : c’est elle qui s’est trompée.' : 'Les prédictions, faites avant chaque réponse, collent à ce que tu as joué.'}), h('p', {}, h('a', {href: '/web/prediction.html', text: 'Voir ce qui est prévu maintenant'}))];
  }

  // ---------------------------------------------------------------- le bilan croisé
  const FOCUS = {
    sauts: ['Les sauts te freinent', 'Quand la mélodie saute d’une note à une autre plus loin, tu arrives moins juste dans le temps.', 'Apprendre à entendre les écarts t’aide à les préparer.'],
    rapides: ['Les passages rapides te bousculent', 'Quand les notes se serrent, tu tiens moins bien le temps.', 'Taper des rythmes courts, sans instrument, aide à installer le geste.'],
    reprises: ['Les reprises arrivent à côté', 'Après un silence ou une note longue, ton retour tombe moins juste.', 'Garde la pulsation dans ta tête pendant les silences : tu sauras quand revenir.'],
    retard: ['Tu joues un peu en retard', 'La plupart de tes notes arrivent après le temps.', 'Travailler avec une pulsation stable te recale.'],
    avance: ['Tu joues un peu en avance', 'La plupart de tes notes arrivent avant le temps.', 'Travailler avec une pulsation stable t’apprend à attendre.'],
    regularite: ['Ta vitesse n’est pas encore régulière', 'Face à un métronome strict, tes notes tombent parfois avant, parfois après.', 'Garder une pulsation régulière est le meilleur point de départ.'],
    solide: ['Rien à corriger sur cette prise', 'Tes écarts sont trop petits pour en tirer un défaut.', 'Passe à un passage plus difficile.'],
    abstention: ['Pas de bilan pour cette prise', 'La partition et l’enregistrement ne se suivent pas assez bien, ou il y a trop peu de notes.', 'Vérifie la vitesse et le départ, puis recommence.']};
  const CAT = {rapides: ['Notes rapides', 'note rapide', 'notes rapides'], sauts: ['Sauts', 'saut', 'sauts'], reprises: ['Reprises', 'reprise', 'reprises']}, ms = v => `${Math.round(Math.abs(v))} millièmes`;
  const count = (v, one, many) => `${v} ${v > 1 ? many : one}`;
  function strands(rows) {
    const Y = [26, 80, 134], art = svg('svg', {viewBox: '0 0 190 160', class: 'braid', 'aria-hidden': 'true', preserveAspectRatio: 'none'}, ...Y.map((y, i) => svg('path', {d: `M0 ${y}C70 ${y} 70 ${Y[(i + 1) % 3]} 110 ${Y[(i + 1) % 3]}S150 80 190 80`, class: `strand s${i}`})));
    return h('div', {class: 'cross'}, h('ul', {class: 'cross-in'}, rows.map(([ic, name, line], i) => h('li', {class: `s${i}`}, icon(ic), h('div', {}, h('h3', {text: name}), h('p', {text: line}))))), art);
  }
  /* summary : la mesure de la prise ; mates : vrai pour un musicien d'un groupe. */
  function cross(report, {summary = null, title = null} = {}) {
    const f = report && report.focus; if (!f) return null;
    const [head, what, how] = FOCUS[f.code] || [f.label, f.explanation || '', ''], mine = report.conseil && report.conseil.status === 'ok' ? report.conseil.choice : null, rec = mine || report.recommendation, mm = mine ? {status: mine.p == null ? 'vide' : 'ok', p: mine.p} : rec && rec.multimodal, s = report.score, m = report.modalities || {}, answers = (m.historique_pupitre || {}).answers, tries = (m.essais_precedents || {}).count, t = report.trend;
    const seen = summary || {}, rows = [
      ['staff', 'La partition', s ? `${s.notes} notes, dont ${count(s.demanding.rapides, ...CAT.rapides.slice(1))}, ${count(s.demanding.sauts, ...CAT.sauts.slice(1))} et ${count(s.demanding.reprises, ...CAT.reprises.slice(1))}.` : 'Elle dit où sont les passages difficiles.'],
      ['rhythm', 'Ton jeu', seen.notes ? `Face à un métronome strict : ${Math.round(seen.within_tolerance * 100)} % des notes au bon moment, ${seen.early} trop tôt, ${seen.late} trop tard.` : 'Il dit où le temps t’échappe.'],
      ['progress', 'Ton parcours', answers != null ? `${count(answers, 'réponse', 'réponses')} aux exercices. ${tries ? `${count(tries, 'essai', 'essais')} avant celui-ci.` : 'Premier essai sur ce morceau.'}` : 'Il dit d’où tu pars.']];
    const cats = (report.cross || []).filter(c => c.mean_abs_ms != null), top = Math.max(1, ...cats.flatMap(c => [c.mean_abs_ms, c.others_mean_abs_ms]));
    const effect = mine ? 'Le conseil des modèles en tient compte.' : mm && mm.status === 'ok' ? mm.without_this_analysis != null && Math.abs(mm.p - mm.without_this_analysis) >= .005 ? `Sans cette prise, le réseau aurait dit ${fmt.pct(mm.without_this_analysis)}.` : ((mm.modalities || {}).coordination || {}).available ? 'Cette prise ne change presque pas son estimation.' : 'Cette prise ne change pas son estimation : elle sort de ce que le réseau sait lire.' : null;
    return h('section', {class: 'on-stage stagebox stack bilan', 'aria-label': 'Bilan croisé'}, h('div', {class: 'bilan-head'}, h('h2', {text: title || 'Ton bilan croisé'}), h('p', {class: 'muted', text: 'Trois regards sur la même prise, réunis en un seul conseil.'})),
      h('div', {class: 'bilan-body'}, strands(rows), h('div', {class: 'bilan-out'}, h('h3', {text: head}), h('p', {text: what}), how ? h('p', {text: how}) : null,
        rec ? h('div', {class: 'bilan-do'}, h('p', {}, 'À travailler : ', h('strong', {text: `« ${titleOf(rec.exercise)} », niveau ${rec.level}.`})), mm && mm.status === 'ok' ? h('p', {}, h('b', {class: 'bilan-p', text: fmt.pct(mm.p)}), ` de chances de réussir cet exercice. ${effect}`) : null, h('a', {class: 'btn btn-primary', href: rec.href, text: 'Travailler ce point'})) : null)),
      t ? h('p', {text: t.verdict === 'progrès' ? `Tu progresses : ${ms(t.delta_mean_abs_ms)} de seconde de mieux qu’à l’essai ${t.previous_attempt}.` : t.verdict === 'recul' ? `Plus difficile que l’essai ${t.previous_attempt} : ${ms(t.delta_mean_abs_ms)} de seconde d’écart en plus.` : `Pareil qu’à l’essai ${t.previous_attempt}, à peu de chose près.`}) : null,
      cats.length ? h('details', {}, h('summary', {text: 'Voir où ça se joue'}), h('div', {class: 'stack'}, h('p', {text: 'L’écart moyen avec le bon moment, en millièmes de seconde. Plus la barre est courte, mieux c’est.'}), h('div', {class: 'where'}, cats.map(c => h('div', {class: c.flag ? 'is-flag' : null}, h('strong', {text: CAT[c.category][0]}), h('span', {class: 'where-bar'}, h('i', {style: `width:${c.mean_abs_ms / top * 100}%`}), h('em', {text: `${Math.round(c.mean_abs_ms)}`})), h('span', {class: 'where-bar is-rest'}, h('i', {style: `width:${c.others_mean_abs_ms / top * 100}%`}), h('em', {text: `${Math.round(c.others_mean_abs_ms)} ailleurs`})), h('small', {text: c.flag ? 'Écart net' : 'Pas de différence nette'})))),
        h('p', {class: 'fine', text: 'Le conseil vient de règles écrites, pas d’un réseau entraîné : personne n’a encore réuni assez de prises, de partitions et de parcours pour en entraîner un. Le choix de l’exercice est une proposition, pas une preuve.'}))) : null);
  }
  DS.foresee = {fan, before, bet, cross, word, outOf, FOCUS};
})(window.DS);
