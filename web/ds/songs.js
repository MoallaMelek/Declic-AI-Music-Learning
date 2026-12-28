'use strict';
/* Un morceau dans une liste, comme au programme d'un concert : titre, auteur, début de la mélodie, où tu en es. */
(function (DS) {
  const {h} = DS;
  const LEVEL = {1: 'pour débuter', 2: 'un peu plus long', 3: 'pour aller plus loin'}, KNOWN = .9;
  // Su : joué en entier avec au moins neuf notes justes sur dix. En travail : déjà essayé.
  const stateOf = s => { const j = s.best?.joue, a = s.best?.apprend, best = [j, a].filter(Boolean).sort((x, y) => y.heard / y.total - x.heard / x.total)[0] || null;
    return {best, full: j || null, state: j && j.heard / j.total >= KNOWN ? 'su' : best ? 'travail' : 'nouveau'}; };
  const WORD = {su: 'Tu le sais', travail: 'En travail', nouveau: 'À découvrir'};
  DS.songState = s => ({...stateOf(s), word: WORD[stateOf(s).state]});
  DS.songRow = s => {
    const {best, state} = stateOf(s), part = best ? best.heard / best.total : 0;
    return h('li', {}, h('a', {href: `/web/jouer.html#${s.id}`}, h('span', {}, h('strong', {text: s.title}), h('small', {text: s.mine ? 'Ajouté par toi' : `${s.source}, ${LEVEL[s.level]}`})), DS.notes.incipit(s),
      h('span', {class: 'mastery'}, h('b', {class: `is-${state}`, text: WORD[state]}), best ? [h('span', {class: 'gauge', 'aria-hidden': 'true'}, h('i', {class: `is-${state}`, style: `width:${part * 100}%`})), h('small', {text: `${best.heard} notes justes sur ${best.total}`})] : null)));
  };
  DS.songList = list => h('ul', {class: 'rep'}, list.map(DS.songRow));
  // Le récital : trois morceaux sus. Un vrai but, compté sur de vraies prises.
  DS.recital = songs => {
    const rank = {su: 0, travail: 1, nouveau: 2}, own = songs.filter(s => s.id !== 'gamme').map(s => ({s, ...stateOf(s)})).sort((a, b) => rank[a.state] - rank[b.state] || (b.best ? b.best.heard / b.best.total : 0) - (a.best ? a.best.heard / a.best.total : 0) || a.s.level - b.s.level);
    const ready = own.filter(x => x.state === 'su').length, target = Math.max(3, Math.ceil(ready / 3) * 3), three = own.slice(Math.max(0, target - 3), target);
    return {ready, target, node: h('div', {class: 'recital'}, h('div', {class: 'stack'}, h('h2', {text: ready >= target ? 'Ton programme de récital est prêt' : target > 3 ? 'Ton prochain récital' : 'Ton premier récital'}),
      h('p', {class: 'muted', text: ready >= target ? 'Trois morceaux que tu sais jouer en entier. Il ne manque plus que le public.' : `Trois morceaux joués en entier avec presque toutes les notes, et tu as un vrai programme. ${ready % 3 === 0 ? 'Voici par lesquels commencer.' : `Plus que ${target - ready}.`}`})),
      h('ol', {}, three.map(x => h('li', {class: `is-${x.state}`}, h('a', {href: `/web/jouer.html#${x.s.id}`, text: x.s.title}), h('em', {text: x.full ? `${x.full.heard} sur ${x.full.total}` : WORD[x.state]})))))};
  };
  // Les outils de l'atelier, avec les mêmes mots partout.
  DS.TOOLS = [['camera', 'Scanner une partition', 'Une photo, et la page devient un morceau à apprendre.', '/web/atelier.html?mode=scan'], ['pen', 'Transcrire ce que tu joues', 'Enregistre-toi : DÉCLIC écrit les notes.', '/web/atelier.html?mode=audio'],
    ['user', 'Vérifier ta posture', 'Devant la caméra, des conseils pour jouer sans tension.', '/web/atelier.html?mode=posture'], ['hand', 'Regarder tes mains au piano', 'Quel doigt a joué quelle note, vu par la caméra.', '/web/atelier.html?mode=piano'],
    ['guitar', 'Vérifier un accord de guitare', 'Tes doigts sont-ils sur les bonnes cordes ?', '/web/atelier.html?mode=guitar'], ['rhythm', 'Jouer dans le temps', 'Trop tôt, trop tard ou juste, note par note.', '/web/coordination.html'], ['group', 'Jouer à plusieurs', 'Du duo au quatuor : êtes-vous vraiment ensemble ?', '/web/ensemble.html']];
  DS.toolList = (n = 9, from = 0) => h('div', {class: 'tools'}, DS.TOOLS.slice(from, n).map(([ic, t, d, href]) => h('a', {href}, DS.plates.tool(ic), h('span', {}, h('strong', {text: t}), h('small', {text: d})))));
  // Une partition relue, un MusicXML ou un MIDI devient un morceau du profil.
  DS.addSong = async (learner, file, title, bpm) => {
    const r = await fetch(`/api/morceaux/${encodeURIComponent(learner)}?titre=${encodeURIComponent((title || 'Mon morceau').slice(0, 80))}${bpm ? `&tempo=${bpm}` : ''}`, {method: 'POST', body: file}), d = await r.json().catch(() => ({}));
    if (!r.ok) throw Error(typeof d.detail === 'string' ? d.detail : 'Ce fichier n’a pas pu être ajouté.');
    if (d.notes?.length === 300) DS.toast('Ce morceau est très long : j’ai gardé ses 300 premières notes.');
    return d;
  };
})(window.DS);
