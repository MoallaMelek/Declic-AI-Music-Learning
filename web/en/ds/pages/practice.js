'use strict';
/* S'entraîner : douze petits jeux, chacun posé comme une question simple, avec ses marches. */
(function (DS) {
  const {h, api, titleOf, reasonFr} = DS;
  const SESSION = '/web/seance.html';
  const WHAT = {'hauteur-comparaison': 'You hear two sounds. Does the second go up or down?', 'hauteur-seuil': 'The two sounds get closer and closer. How far can you still hear the difference?', intervalles: 'Two notes in a row. Are they close or far apart?',
    accords: 'Several notes together: does it sound happy, sad or tense?', melodies: 'Two little melodies. Are they exactly the same?', echo: 'Listen to a melody, then play it back on the on-screen keyboard.', pulsation: 'Tap along with the clicks, then carry on alone without speeding up.',
    rythmes: 'Two rhythms. Are they exactly the same?', 'rythme-echo': 'Listen to a rhythm, then tap it.', lecture: 'A note is written on the lines. What is it called?', degres: 'Where does this note sit in the scale?', cadences: 'The music stops: is it really the end?'};
  const GROUPS = [['listen', 'Your ear', 'Hear what you couldn’t hear before.'], ['rhythm', 'Rhythm', 'Feel the pulse and hold it.'], ['playing', 'Read and play', 'Put a name and a key on every note.'], ['harmony', 'Harmony', 'Understand why a phrase sounds finished, or not.']];

  DS.boot({page: 'practice', title: 'Practice', needsProfile: true, load});

  async function load(ctx) {
    const [cat, p, l] = await Promise.all([api.catalog(), api.progress(ctx.id), api.learner(ctx.id)]);
    if (ctx.stale()) return null;
    const wanted = new URLSearchParams(location.search).get('famille'), plan = p.next_plan || [];
    const first = l.initial_assessment_done && plan[0];
    const page = h('div', {class: 'page'}, h('header', {class: 'page-head'}, h('h1', {text: 'Practice'}), h('p', {text: 'Two- or three-minute exercises, no instrument needed. Your ear, your rhythm and your reading get better every time.'})),
      first ? h('section', {class: 'on-stage stagebox first-up', 'aria-labelledby': 'now'}, h('div', {class: 'stack'}, h('h2', {id: 'now', text: titleOf(first.exercise)}), h('p', {class: 'lead', text: `${WHAT[first.exercise]} ${reasonFr(first)}`}),
        h('div', {class: 'cluster'}, h('a', {class: 'btn btn-primary btn-big', href: `${SESSION}?exercise=${encodeURIComponent(first.exercise)}&level=${first.level}`, text: 'Start with this one'}), h('a', {class: 'btn btn-big', href: `${SESSION}?go=1`, text: 'Do the whole lesson'}))), DS.plates.example(first.exercise)) : null,
      GROUPS.map(([fam, name, why]) => h('section', {class: 'block', id: fam, 'aria-labelledby': `g-${fam}`}, h('h2', {id: `g-${fam}`, text: name}), h('p', {text: why}),
        h('div', {class: 'exos'}, cat.exercises.filter(e => DS.family(e.skill) === fam).map(e => card(e, p))))));
    if (wanted) setTimeout(() => document.getElementById(wanted)?.scrollIntoView(), 0);
    return page;
  }
  function card(e, p) {
    const levels = p.mastery.filter(m => m.exercise === e.id && m.status !== 'mesure'), f = p.frontier[e.id], go = l => `${SESSION}?exercise=${encodeURIComponent(e.id)}&level=${l}`, s = levels.length ? DS.viz.stairs(levels, f, go) : null;
    const level = f && f.level != null ? f.level : 1, tried = levels.some(m => m.attempts), doing = !s ? 'Take the test' : s.done === levels.length ? 'Review' : tried ? 'Continue' : 'Discover';
    return h('article', {class: 'exo'}, DS.plates.example(e.id), h('div', {class: 'exo-say'}, h('h3', {text: titleOf(e.id)}), h('p', {text: WHAT[e.id] || ''}), s ? s.node : h('p', {class: 'fine', text: 'A test to retake from time to time.'}),
      h('a', {class: 'btn', href: go(level), 'aria-label': `${doing}: ${titleOf(e.id)}`, text: doing})));
  }
})(window.DS);
