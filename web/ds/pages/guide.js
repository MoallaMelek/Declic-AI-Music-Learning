'use strict';
/* Comment ça marche : le code des couleurs, puis les trois façons d'apprendre, puis les questions fréquentes. */
(function (DS) {
  const {h, icon} = DS, {melody} = DS.notes;
  DS.boot({page: 'guide', title: 'Comment ça marche', needsProfile: false, load});
  function load() {
    const xy = DS.notes.xylophone({}), view = melody({title: 'Exemple', meter: 4, notes: [[0, 1, 60], [1, 1, 64], [2, 2, 67], [4, 1, 69], [5, 1, 67], [6, 2, 64]]}, {states: ['played', 'played', 'played', 'other', 'played', 'unheard'], others: {3: 5}});
    const step = (t, d, href, label) => h('li', {}, h('div', {}, h('h3', {text: t}), h('p', {text: d})), h('a', {class: 'btn', href, text: label}));
    const faq = (q, a) => h('details', {}, h('summary', {text: q}), h('p', {text: a}));
    return [h('section', {class: 'hero on-stage'}, h('div', {class: 'hero-in'}, h('h1', {text: 'Chaque note a sa couleur'}), h('p', {class: 'lead', text: 'Do est toujours rouge, Mi toujours jaune, Sol toujours turquoise. Partout dans DÉCLIC. Touche les barres pour les entendre.'})), xy.node),
      h('div', {class: 'page'}, h('h2', {text: 'Trois façons d’apprendre'}), h('ol', {class: 'plan', style: 'margin-top:18px'}, step('S’entraîner', 'Des petits jeux pour l’oreille, le rythme et la lecture. DÉCLIC choisit ceux qui t’aident le plus.', '/web/pratiquer.html', 'Voir les jeux'),
        step('Jouer un morceau', 'Tu l’écoutes, tu l’apprends note par note, puis tu le joues en entier. DÉCLIC t’écoute.', '/web/jouer.html', 'Voir les morceaux'), step('Scanner une partition', 'Une photo suffit : la page devient un morceau à apprendre.', '/web/atelier.html?mode=scan', 'Scanner')),
        h('section', {class: 'block'}, h('h2', {text: 'Lire ton résultat'}), h('p', {text: 'Tu vois ta mélodie, note par note.'}), h('div', {class: 'stagebox on-stage stack'}, view.node, h('div', {class: 'legend'}, h('span', {}, h('i', {class: 'brick is-played', style: DS.notes.dye(67)}), 'pleine : bien jouée'), h('span', {}, h('i', {class: 'brick is-other', style: DS.notes.dye(67)}), 'entourée : une autre note à la place'), h('span', {}, h('i', {class: 'brick is-unheard', style: DS.notes.dye(67)}), 'en pointillé : pas entendue')))),
        h('section', {class: 'block'}, h('h2', {text: 'Bon à savoir'}), faq('Faut-il un instrument ?', 'Non. Tout se joue aussi à l’écran, au doigt ou à la souris.'), faq('DÉCLIC peut-il se tromper ?', 'Oui, comme une oreille humaine : du bruit, un micro loin ou deux instruments à la fois le gênent. S’il ne reconnaît pas ton morceau, il te le dit et ne compte aucune erreur.'),
          faq('Je n’entends rien', 'Monte le son, puis touche la page une fois : les navigateurs attendent un geste avant de jouer un son.'), faq('Le micro ne marche pas', 'Autorise-le dans la barre d’adresse du navigateur. Tu peux aussi importer un enregistrement.'), faq('Où vont mes enregistrements ?', 'Ils sont écoutés par l’ordinateur qui fait tourner DÉCLIC, puis effacés. Seuls tes résultats sont gardés dans ton profil.'),
          faq('D’où viennent les sons du piano ?', 'Du Salamander Grand Piano enregistré par Alexander Holm, sous licence Creative Commons Attribution 3.0. Les sons ont été raccourcis pour DÉCLIC.')))];
  }
})(window.DS);
