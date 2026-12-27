'use strict';
/* Mon profil : apparence, autres profils, mes données. */
(function (DS) {
  const {h, api, fmt, icon} = DS;
  DS.boot({page: 'profile', title: 'Mon profil', needsProfile: true, load});
  // Un code personnel : ouvrir le profil, et prouver que c'est bien toi quand un groupe veut utiliser ton parcours.
  function door(l, me) {
    const input = h('input', {class: 'input', type: 'password', id: 'my-code', inputmode: 'numeric', maxlength: '12', autocomplete: 'new-password'}), error = h('p', {class: 'form-error', role: 'alert'}), base = `/api/identite/${encodeURIComponent(l.id)}`;
    const save = async e => { e.preventDefault(); if (!/^[0-9A-Za-z]{4,12}$/.test(input.value)) { error.textContent = 'Le code compte 4 à 12 chiffres ou lettres.'; return; } try { await DS.call(`${base}/code`, {method: 'POST', body: {code: input.value}}); DS.toast('Ton profil est protégé.'); await DS.reload(); } catch (x) { error.textContent = x.message; } };
    return h('section', {class: 'section'}, h('h2', {text: 'Ton code personnel'}), h('p', {text: me.protected ? 'Ton profil est protégé : il faut ton code pour l’ouvrir ou pour utiliser ton parcours dans un groupe.' : 'Sans code, toute personne devant cet écran peut ouvrir ton profil. Avec un code, DÉCLIC vérifie que c’est bien toi.'}),
      h('form', {class: 'cluster code-form', novalidate: true, onsubmit: save}, h('div', {class: 'field'}, h('label', {for: 'my-code', text: me.protected ? 'Nouveau code' : 'Choisis un code'}), input), h('button', {type: 'submit', class: 'btn btn-primary', text: me.protected ? 'Changer mon code' : 'Protéger mon profil'}),
        me.protected ? h('button', {type: 'button', class: 'btn', text: 'Fermer mon profil ici', onclick: async () => { await DS.call(`${base}/fermer`, {method: 'POST'}); await DS.reload(); }}) : null,
        me.protected ? h('button', {type: 'button', class: 'btn btn-quiet', text: 'Enlever le code', onclick: async () => { try { await DS.call(`${base}/code`, {method: 'DELETE'}); DS.toast('Code enlevé.'); await DS.reload(); } catch (x) { error.textContent = x.message; } }}) : null), error,
      h('p', {class: 'fine', text: 'Le code protège ton profil dans l’application. Il ne chiffre pas les fichiers de l’ordinateur.'}));
  }
  async function load(ctx) {
    const [p, list, {attempts}, shelf, deals] = await Promise.all([api.progress(ctx.id), api.learners(), api.timeline(ctx.id), DS.call(`/api/morceaux/${encodeURIComponent(ctx.id)}`).catch(() => ({recent: []})), DS.call(`/api/identite/${encodeURIComponent(ctx.id)}/accords`).catch(() => [])]);
    if (ctx.stale()) return null;
    const l = p.learner, me = list.learners.find(x => x.id === l.id) || {}, others = list.learners.filter(x => x.id !== l.id && !DS.isTest(x));
    const remove = async () => {
      const ok = await DS.confirmDialog({title: `Supprimer le profil « ${l.name} » ?`, danger: true, typed: l.name, confirm: 'Supprimer pour toujours', body: ['Toutes tes réponses, tes leçons et tes morceaux seront effacés.', 'Si tu veux garder une trace, télécharge tes données avant.']});
      if (!ok) return;
      try { await api.deleteLearner(l.id); DS.store.clear(); DS.toast('Profil supprimé.'); await DS.reload(); } catch (e) { DS.toast(`Suppression impossible : ${DS.tu(e.message)}`); }
    };
    return h('div', {class: 'page-narrow'}, h('header', {class: 'page-head'}, h('h1', {text: l.name}), h('p', {text: `Avec DÉCLIC depuis le ${fmt.date(l.created_at)}.`})),
      h('ul', {class: 'facts'}, [[p.totals.answers, 'réponses'], [p.totals.sessions_finished, 'leçons terminées'], [DS.viz.landmarks(attempts, p.mastery, shelf.recent).dates.days.length, 'jours de pratique']].map(([v, s]) => h('li', {}, h('strong', {text: fmt.num(v, 0)}), h('span', {text: s})))),
      h('section', {class: 'section', 'aria-labelledby': 'look'}, h('h2', {id: 'look', text: 'Affichage'}), h('div', {class: 'stack'}, h('div', {style: 'max-width:440px'}, DS.themeChoice()), h('div', {}, DS.notes.colors.control(), h('p', {class: 'fine', style: 'margin-top:10px', text: 'Une couleur par note, partout où il y a une mélodie ou un clavier. Pratique pour se repérer au début.'})))),
      h('section', {class: 'section'}, h('h2', {text: 'Quelqu’un d’autre joue ici ?'}), h('p', {text: 'Chaque personne a son profil, pour ne pas mélanger les progrès. Ce n’est pas un compte : il n’y a pas de mot de passe.'}),
        others.length ? h('ul', {class: 'log', style: 'margin-bottom:18px'}, others.map(o => h('li', {}, h('div', {}, h('div', {}, h('h3', {text: o.name}), h('p', {class: 'muted', text: o.simulated ? `Profil simulé. ${o.about}` : o.protected && !o.opened ? 'Protégé par un code' : o.last_activity ? `Dernière fois ${fmt.ago(o.last_activity)}` : 'Pas encore commencé'})), h('button', {type: 'button', class: 'btn', text: 'Ouvrir', 'aria-label': `Ouvrir le profil ${o.name}`, onclick: () => DS.openProfile(o.id)}))))) : null,
        h('button', {type: 'button', class: 'btn', onclick: () => DS.newProfileDialog()}, icon('plus'), 'Ajouter un profil'), ' ', h('button', {type: 'button', class: 'btn', onclick: () => DS.guest()}, icon('group'), 'Faire essayer à quelqu’un')),
      me.simulated ? h('section', {class: 'section'}, h('h2', {text: 'Profil simulé'}), h('p', {text: `${l.name} n’existe pas. Ses réponses ont été produites par un élève simulé, passé par les vrais exercices de DÉCLIC. ${me.about}`})) : door(l, me),
      h('section', {class: 'section'}, h('h2', {text: 'À qui tu as dit oui'}), deals.length ? h('ul', {class: 'log'}, deals.map(d => h('li', {}, h('div', {}, h('div', {}, h('h3', {text: d.usage === 'profil' ? 'Garder mes progrès' : `Jouer à plusieurs${d.host ? `, avec ${d.host}` : ''}`}), h('p', {class: 'muted', text: `${fmt.dateShort(d.given_at)}. ${d.words}${d.withdrawn_at ? ` Accord retiré le ${fmt.dateShort(d.withdrawn_at)}.` : ''}`})), d.withdrawn_at || d.usage === 'profil' ? null : h('button', {type: 'button', class: 'btn', text: 'Retirer mon accord', onclick: async () => {
        if (!await DS.confirmDialog({title: 'Retirer ton accord ?', body: 'Ce qui vient de ton parcours sera effacé du bilan de ce groupe.', confirm: 'Retirer'})) return;
        try { await DS.call(`/api/identite/${encodeURIComponent(l.id)}/accords/${encodeURIComponent(d.id)}/retirer`, {method: 'POST'}); DS.toast('Accord retiré, bilan nettoyé.'); await DS.reload(); } catch (e) { DS.toast(e.message); } }}))))) : h('p', {text: 'Personne n’utilise ton parcours. Quand tu joues à plusieurs, DÉCLIC te demande ton code et ton accord.'})),
      h('section', {class: 'section'}, h('h2', {text: 'Tes données t’appartiennent'}), h('p', {text: 'Tes progrès sont gardés sur l’ordinateur qui fait tourner DÉCLIC. Tu peux les télécharger ou les effacer.'}),
        h('div', {class: 'cluster'}, h('a', {class: 'btn', href: api.exportUrl(l.id), download: `declic-${l.name.replace(/[^\w-]+/g, '_')}.json`}, icon('download'), 'Télécharger mes données'), h('button', {type: 'button', class: 'btn btn-danger', onclick: remove, text: 'Supprimer ce profil…'}))));
  }
})(window.DS);
