'use strict';
/* S'entraîner : douze petits jeux, chacun posé comme une question simple, avec ses marches. */
(function (DS) {
  const {h, api, icon, titleOf, reasonFr} = DS;
  const SESSION = '/web/seance.html';
  const WHAT = {'hauteur-comparaison': 'Tu entends deux sons. Le second monte ou descend ?', 'hauteur-seuil': 'Les deux sons se rapprochent de plus en plus. Jusqu’où entends-tu la différence ?', intervalles: 'Deux notes se suivent. Sont-elles proches ou éloignées ?',
    accords: 'Plusieurs notes ensemble : ça sonne joyeux, triste ou tendu ?', melodies: 'Deux petites mélodies. Est-ce exactement la même ?', echo: 'Écoute une mélodie, puis rejoue-la sur le clavier à l’écran.', pulsation: 'Tape avec les clics, puis continue tout seul sans accélérer.',
    rythmes: 'Deux rythmes. Est-ce exactement le même ?', 'rythme-echo': 'Écoute un rythme, puis tape-le.', lecture: 'Une note est écrite sur les lignes. Comment s’appelle-t-elle ?', degres: 'Où se trouve cette note dans la gamme ?', cadences: 'La musique s’arrête : est-ce vraiment la fin ?'};
  const GROUPS = [['ecoute', 'Écouter'], ['rythme', 'Garder le rythme'], ['jeu', 'Lire et jouer'], ['harmonie', 'Aller plus loin']];

  DS.boot({page: 'practice', title: 'S’entraîner', needsProfile: true, load});

  async function load(ctx) {
    const [cat, p, l] = await Promise.all([api.catalog(), api.progress(ctx.id), api.learner(ctx.id)]);
    if (ctx.stale()) return null;
    const wanted = new URLSearchParams(location.search).get('famille'), plan = p.next_plan || [];
    const first = l.initial_assessment_done && plan[0];
    const page = h('div', {class: 'page', style: '--tone:var(--n-mi)'}, h('header', {class: 'page-head'}, h('h1', {text: 'S’entraîner'}), h('p', {text: 'Des petits jeux de deux ou trois minutes. Pas besoin d’instrument.'})),
      first ? h('section', {class: 'on-stage stagebox stack', 'aria-labelledby': 'now'}, h('h2', {id: 'now', text: `Conseillé maintenant : ${titleOf(first.exercise)}`}), h('p', {class: 'lead', text: reasonFr(first)}),
        h('div', {class: 'cluster'}, h('a', {class: 'btn btn-primary btn-big', href: `${SESSION}?exercise=${encodeURIComponent(first.exercise)}&level=${first.level}`}, icon('play'), 'Jouer'), h('a', {class: 'btn btn-big', href: `${SESSION}?go=1`, text: 'Faire toute la séance'}))) : null,
      GROUPS.map(([fam, name]) => h('section', {class: 'block', id: fam, 'aria-labelledby': `g-${fam}`}, h('h2', {id: `g-${fam}`, text: name}),
        h('div', {class: 'ex-grid'}, cat.exercises.filter(e => DS.family(e.skill) === fam).map(e => card(e, p))))),
      h('section', {class: 'block panel row'}, h('div', {class: 'row-main'}, h('h2', {text: 'Tu as un instrument ?'}), h('p', {class: 'muted', text: 'Joue un vrai morceau : DÉCLIC écoute et te montre chaque note.'})), h('a', {class: 'btn btn-primary', href: '/web/jouer.html', text: 'Jouer un morceau'})));
    if (wanted) setTimeout(() => document.getElementById(wanted)?.scrollIntoView(), 0);
    return page;
  }
  function card(e, p) {
    const levels = p.mastery.filter(m => m.exercise === e.id && m.status !== 'mesure'), f = p.frontier[e.id], s = levels.length ? DS.viz.stairs(levels, f) : null;
    const level = f && f.level != null ? f.level : 1, tried = levels.some(m => m.attempts);
    const go = l => `${SESSION}?exercise=${encodeURIComponent(e.id)}&level=${l}`;
    const others = levels.length > 1 ? h('details', {}, h('summary', {text: 'Choisir une étape'}), h('div', {class: 'chips'}, levels.map(m => h('a', {class: 'chip', href: go(m.level), style: 'text-decoration:none', text: String(m.level), 'aria-label': `Étape ${m.level}`})))) : null;
    return h('article', {class: 'exo'}, h('div', {class: 'stack', style: 'gap:8px'}, h('h3', {text: titleOf(e.id)}), h('p', {text: WHAT[e.id] || ''})), s ? s.node : h('p', {class: 'fine', text: 'Un test à refaire de temps en temps.'}),
      h('div', {}, h('a', {class: 'btn btn-primary', href: go(level), 'aria-label': `Jouer : ${titleOf(e.id)}`}, icon('play'), !s ? 'Faire le test' : s.done === levels.length ? 'Rejouer' : tried ? 'Continuer' : 'Essayer'), others));
  }
})(window.DS);
