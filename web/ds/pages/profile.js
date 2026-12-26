'use strict';
/* Mon profil : apparence, autres profils, mes données. */
(function (DS) {
  const {h, api, fmt, icon} = DS;
  DS.boot({page: 'profile', title: 'Mon profil', needsProfile: true, load});
  async function load(ctx) {
    const [p, list, {attempts}, shelf] = await Promise.all([api.progress(ctx.id), api.learners(), api.timeline(ctx.id), DS.call(`/api/morceaux/${encodeURIComponent(ctx.id)}`).catch(() => ({recent: []}))]);
    if (ctx.stale()) return null;
    const l = p.learner, others = list.learners.filter(x => x.id !== l.id);
    const remove = async () => {
      const ok = await DS.confirmDialog({title: `Supprimer le profil « ${l.name} » ?`, danger: true, typed: l.name, confirm: 'Supprimer pour toujours', body: ['Toutes tes réponses, tes leçons et tes morceaux seront effacés.', 'Si tu veux garder une trace, télécharge tes données avant.']});
      if (!ok) return;
      try { await api.deleteLearner(l.id); DS.store.clear(); DS.toast('Profil supprimé.'); await DS.reload(); } catch (e) { DS.toast(`Suppression impossible : ${DS.tu(e.message)}`); }
    };
    return h('div', {class: 'page-narrow'}, h('header', {class: 'page-head'}, h('h1', {text: l.name}), h('p', {text: `Avec DÉCLIC depuis le ${fmt.date(l.created_at)}.`})),
      h('ul', {class: 'facts'}, [[p.totals.answers, 'réponses'], [p.totals.sessions_finished, 'leçons terminées'], [DS.viz.landmarks(attempts, p.mastery, shelf.recent).dates.days.length, 'jours de pratique']].map(([v, s]) => h('li', {}, h('strong', {text: fmt.num(v, 0)}), h('span', {text: s})))),
      h('section', {class: 'section', 'aria-labelledby': 'look'}, h('h2', {id: 'look', text: 'Affichage'}), h('div', {class: 'stack'}, h('div', {style: 'max-width:440px'}, DS.themeChoice()), h('div', {}, DS.notes.colors.control(), h('p', {class: 'fine', style: 'margin-top:10px', text: 'Une couleur par note, partout où il y a une mélodie ou un clavier. Pratique pour se repérer au début.'})))),
      h('section', {class: 'section'}, h('h2', {text: 'Quelqu’un d’autre joue ici ?'}), h('p', {text: 'Chaque personne a son profil, pour ne pas mélanger les progrès. Ce n’est pas un compte : il n’y a pas de mot de passe.'}),
        others.length ? h('ul', {class: 'log', style: 'margin-bottom:18px'}, others.map(o => h('li', {}, h('div', {}, h('div', {}, h('h3', {text: o.name}), h('p', {class: 'muted', text: o.last_activity ? `Dernière fois ${fmt.ago(o.last_activity)}` : 'Pas encore commencé'})), h('button', {type: 'button', class: 'btn', text: 'Ouvrir', 'aria-label': `Ouvrir le profil ${o.name}`, onclick: () => DS.activate(o.id, false)}))))) : null,
        h('button', {type: 'button', class: 'btn', onclick: () => DS.newProfileDialog()}, icon('plus'), 'Ajouter un profil'), ' ', h('button', {type: 'button', class: 'btn', onclick: () => DS.guest()}, icon('group'), 'Faire essayer à quelqu’un')),
      h('section', {class: 'section'}, h('h2', {text: 'Tes données t’appartiennent'}), h('p', {text: 'Tes progrès sont gardés sur l’ordinateur qui fait tourner DÉCLIC. Tu peux les télécharger ou les effacer.'}),
        h('div', {class: 'cluster'}, h('a', {class: 'btn', href: api.exportUrl(l.id), download: `declic-${l.name.replace(/[^\w-]+/g, '_')}.json`}, icon('download'), 'Télécharger mes données'), h('button', {type: 'button', class: 'btn btn-danger', onclick: remove, text: 'Supprimer ce profil…'}))));
  }
})(window.DS);
