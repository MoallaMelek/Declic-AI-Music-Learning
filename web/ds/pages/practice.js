'use strict';
/* S'entraîner : douze petits jeux, chacun posé comme une question simple, avec ses marches. */
(function (DS) {
  const {h, api, titleOf, reasonFr} = DS;
  const SESSION = '/web/seance.html';
  const WHAT = {'hauteur-comparaison': 'Tu entends deux sons. Le second monte ou descend ?', 'hauteur-seuil': 'Les deux sons se rapprochent de plus en plus. Jusqu’où entends-tu la différence ?', intervalles: 'Deux notes se suivent. Sont-elles proches ou éloignées ?',
    accords: 'Plusieurs notes ensemble : ça sonne joyeux, triste ou tendu ?', melodies: 'Deux petites mélodies. Est-ce exactement la même ?', echo: 'Écoute une mélodie, puis rejoue-la sur le clavier à l’écran.', pulsation: 'Tape avec les clics, puis continue tout seul sans accélérer.',
    rythmes: 'Deux rythmes. Est-ce exactement le même ?', 'rythme-echo': 'Écoute un rythme, puis tape-le.', lecture: 'Une note est écrite sur les lignes. Comment s’appelle-t-elle ?', degres: 'Où se trouve cette note dans la gamme ?', cadences: 'La musique s’arrête : est-ce vraiment la fin ?'};
  const GROUPS = [['ecoute', 'L’oreille', 'Entendre ce que tu n’entendais pas encore.'], ['rythme', 'Le rythme', 'Sentir la pulsation et la tenir.'], ['jeu', 'Lire et jouer', 'Mettre un nom et une touche sur chaque note.'], ['harmonie', 'L’harmonie', 'Comprendre pourquoi une phrase semble finie, ou pas.']];

  DS.boot({page: 'practice', title: 'S’entraîner', needsProfile: true, load});

  async function load(ctx) {
    const [cat, p, l] = await Promise.all([api.catalog(), api.progress(ctx.id), api.learner(ctx.id)]);
    if (ctx.stale()) return null;
    const wanted = new URLSearchParams(location.search).get('famille'), plan = p.next_plan || [];
    const first = l.initial_assessment_done && plan[0];
    const page = h('div', {class: 'page'}, h('header', {class: 'page-head'}, h('h1', {text: 'S’entraîner'}), h('p', {text: 'Des exercices de deux ou trois minutes, sans instrument. Ton oreille, ton sens du rythme et ta lecture progressent à chaque fois.'})),
      first ? h('section', {class: 'on-stage stagebox first-up', 'aria-labelledby': 'now'}, h('div', {class: 'stack'}, h('h2', {id: 'now', text: titleOf(first.exercise)}), h('p', {class: 'lead', text: `${WHAT[first.exercise]} ${reasonFr(first)}`}),
        h('div', {class: 'cluster'}, h('a', {class: 'btn btn-primary btn-big', href: `${SESSION}?exercise=${encodeURIComponent(first.exercise)}&level=${first.level}`, text: 'Commencer par celui-ci'}), h('a', {class: 'btn btn-big', href: `${SESSION}?go=1`, text: 'Faire toute la leçon'}))), DS.plates.example(first.exercise)) : null,
      GROUPS.map(([fam, name, why]) => h('section', {class: 'block', id: fam, 'aria-labelledby': `g-${fam}`}, h('h2', {id: `g-${fam}`, text: name}), h('p', {text: why}),
        h('div', {class: 'exos'}, cat.exercises.filter(e => DS.family(e.skill) === fam).map(e => card(e, p))))));
    if (wanted) setTimeout(() => document.getElementById(wanted)?.scrollIntoView(), 0);
    return page;
  }
  function card(e, p) {
    const levels = p.mastery.filter(m => m.exercise === e.id && m.status !== 'mesure'), f = p.frontier[e.id], go = l => `${SESSION}?exercise=${encodeURIComponent(e.id)}&level=${l}`, s = levels.length ? DS.viz.stairs(levels, f, go) : null;
    const level = f && f.level != null ? f.level : 1, tried = levels.some(m => m.attempts), doing = !s ? 'Faire le test' : s.done === levels.length ? 'Réviser' : tried ? 'Continuer' : 'Découvrir';
    return h('article', {class: 'exo'}, DS.plates.example(e.id), h('div', {class: 'exo-say'}, h('h3', {text: titleOf(e.id)}), h('p', {text: WHAT[e.id] || ''}), s ? s.node : h('p', {class: 'fine', text: 'Un test à refaire de temps en temps.'}),
      h('a', {class: 'btn', href: go(level), 'aria-label': `${doing} : ${titleOf(e.id)}`, text: doing})));
  }
})(window.DS);
