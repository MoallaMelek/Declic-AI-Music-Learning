'use strict';
/* Partition : point d'entrée des deux analyses fondées sur le réseau de coordination de la collègue.
   Jouer seul = analyse individuelle existante (coordination.html) ; Jouer ensemble = analyse collective (ensemble.html). */
(function (DS) {
  const {h, icon} = DS;
  DS.boot({page: 'score', title: 'Partition', needsProfile: true, load});
  function load() {
    const card = (ic, title, text, href, label, fam) => h('article', {class: 'panel mode-card', 'data-family': fam},
      h('div', {class: 'mode-icon', 'aria-hidden': 'true'}, icon(ic)), h('h2', {text: title}), h('p', {text}),
      h('a', {class: 'btn btn-primary', href, text: label}));
    return h('div', {class: 'page'},
      h('header', {class: 'page-head'}, h('h1', {text: 'Partition'}),
        h('p', {text: 'Pars de ton enregistrement ou compare ton jeu à une partition, seul ou en groupe.'})),
      h('section', {class: 'panel scan-hero'},
        h('div', {}, h('h2', {text: 'Une partition papier ? Prends-la en photo.'}),
          h('p', {text: 'DÉCLIC lit les notes et le rythme, te montre les mesures à vérifier, puis la joue. Tu peux ensuite t’entraîner dessus.'}),
          h('div', {class: 'cluster'}, h('a', {class: 'btn btn-primary', href: '/web/atelier.html?mode=scan', text: 'Lire une partition'}),
            h('a', {class: 'btn', href: '/web/atelier.html?instrument=violon', text: 'Écouter l’exemple au violon'}))),
        h('img', {src: '/web/assets/omr/exemple.jpg', alt: 'Photo d’une page de musique, exemple fourni', width: 1794, height: 1065, loading: 'lazy'})),
      h('div', {class: 'mode-cards'},
        card('keys', 'Atelier instrumental', 'Transcris le piano ou le violon, vérifie tes doigtés et ta posture, ou rejoue un passage. Retrouve chaque prise dans ta progression.',
          '/web/atelier.html', 'Ouvrir l’atelier', 'ecoute'),
        card('solo', 'Jouer seul', 'Analyse ton interprétation, découvre tes avances et tes retards, et identifie les difficultés à travailler.',
          '/web/coordination.html', 'Analyse individuelle', 'jeu'),
        card('group', 'Jouer ensemble', 'Analyse la synchronisation entre les musiciens d’un même ensemble et découvre les passages à retravailler collectivement.',
          '/web/ensemble.html', 'Analyse collective', 'harmonie')));
    // Les contraintes d'entrée (instruments, formats, une note à la fois) sont rappelées sur chacune des deux pages d'analyse.
  }
})(window.DS);
