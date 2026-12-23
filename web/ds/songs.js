'use strict';
/* La carte d'un morceau, la même à l'accueil, dans la bibliothèque et dans les progrès. */
(function (DS) {
  const {h} = DS;
  const LEVEL = {0: 'Ajouté par toi', 1: 'Facile', 2: 'Un peu plus long', 3: 'Pour aller plus loin'};
  const bestOf = s => { const b = s.best || {}; return [b.joue, b.apprend].filter(Boolean).sort((x, y) => y.heard / y.total - x.heard / x.total)[0] || null; };
  DS.songBest = bestOf;
  DS.songCard = s => {
    const best = bestOf(s), part = best ? best.heard / best.total : 0;
    return h('a', {class: 'song', href: `/web/jouer.html#${s.id}`}, h('span', {class: 'song-top'}, DS.notes.ribbon(s)), h('span', {class: 'song-body'}, h('strong', {text: s.title}), h('small', {text: s.mine ? LEVEL[0] : LEVEL[s.level]}),
      best ? h('span', {class: 'song-best'}, h('span', {class: 'meter5', 'aria-hidden': 'true'}, [0, 1, 2, 3, 4].map(i => h('i', {class: part >= (i + 1) / 5 - 1e-6 ? 'on' : null}))), best.heard === best.total ? 'Sans faute' : `${best.heard} notes sur ${best.total}`) : null));
  };
})(window.DS);
(function (DS) {
  // Une partition relue, un MusicXML ou un MIDI devient un morceau du profil.
  DS.addSong = async (learner, file, title, bpm) => {
    const r = await fetch(`/api/morceaux/${encodeURIComponent(learner)}?titre=${encodeURIComponent((title || 'Mon morceau').slice(0, 80))}${bpm ? `&tempo=${bpm}` : ''}`, {method: 'POST', body: file}), d = await r.json().catch(() => ({}));
    if (!r.ok) throw Error(typeof d.detail === 'string' ? d.detail : 'Ce fichier n’a pas pu être ajouté.');
    return d;
  };
})(window.DS);
