'use strict';
/* Un morceau dans une liste, comme au programme d'un concert : titre, auteur, début de la mélodie, où tu en es. */
(function (DS) {
  const {h} = DS;
  const LEVEL = {1: 'for beginners', 2: 'a little longer', 3: 'to go further'}, KNOWN = .9;
  // Su : joué en entier avec au moins neuf notes justes sur dix. En travail : déjà essayé.
  const stateOf = s => { const j = s.best?.joue, a = s.best?.apprend, best = [j, a].filter(Boolean).sort((x, y) => y.heard / y.total - x.heard / x.total)[0] || null;
    return {best, full: j || null, state: j && j.heard / j.total >= KNOWN ? 'su' : best ? 'travail' : 'nouveau'}; };
  const WORD = {su: 'You know it', travail: 'Learning', nouveau: 'To discover'};
  DS.songState = s => ({...stateOf(s), word: WORD[stateOf(s).state]});
  DS.songRow = s => {
    const {best, state} = stateOf(s), part = best ? best.heard / best.total : 0;
    return h('li', {}, h('a', {href: `/web/jouer.html#${s.id}`}, h('span', {}, h('strong', {text: s.title}), h('small', {text: s.mine ? 'Added by you' : `${s.source}, ${LEVEL[s.level]}`})), DS.notes.incipit(s),
      h('span', {class: 'mastery'}, h('b', {class: `is-${state}`, text: WORD[state]}), best ? [h('span', {class: 'gauge', 'aria-hidden': 'true'}, h('i', {class: `is-${state}`, style: `width:${part * 100}%`})), h('small', {text: `${best.heard} of ${best.total} notes right`})] : null)));
  };
  DS.songList = list => h('ul', {class: 'rep'}, list.map(DS.songRow));
  // Le récital : trois morceaux sus. Un vrai but, compté sur de vraies prises.
  DS.recital = songs => {
    const rank = {su: 0, travail: 1, nouveau: 2}, own = songs.filter(s => s.id !== 'gamme').map(s => ({s, ...stateOf(s)})).sort((a, b) => rank[a.state] - rank[b.state] || (b.best ? b.best.heard / b.best.total : 0) - (a.best ? a.best.heard / a.best.total : 0) || a.s.level - b.s.level);
    const ready = own.filter(x => x.state === 'su').length, target = Math.max(3, Math.ceil(ready / 3) * 3), three = own.slice(Math.max(0, target - 3), target);
    return {ready, target, node: h('div', {class: 'recital'}, h('div', {class: 'stack'}, h('h2', {text: ready >= target ? 'Your recital program is ready' : target > 3 ? 'Your next recital' : 'Your first recital'}),
      h('p', {class: 'muted', text: ready >= target ? 'Three pieces you can play from start to finish. All that’s missing is an audience.' : `Three pieces played all the way through with almost every note, and you have a real program. ${ready % 3 === 0 ? 'Here’s where to start.' : `Only ${target - ready} to go.`}`})),
      h('ol', {}, three.map(x => h('li', {class: `is-${x.state}`}, h('a', {href: `/web/jouer.html#${x.s.id}`, text: x.s.title}), h('em', {text: x.full ? `${x.full.heard} of ${x.full.total}` : WORD[x.state]})))))};
  };
  // Les outils de l'atelier, avec les mêmes mots partout.
  DS.TOOLS = [['camera', 'Scan a score', 'One photo, and the page becomes a piece to learn.', '/web/atelier.html?mode=scan'], ['pen', 'Transcribe what you play', 'Record yourself: DÉCLIC writes the notes.', '/web/atelier.html?mode=audio'],
    ['user', 'Check your posture', 'In front of the camera, tips to play without tension.', '/web/atelier.html?mode=posture'], ['hand', 'Watch your hands at the piano', 'Which finger played which note, seen by the camera.', '/web/atelier.html?mode=piano'],
    ['guitar', 'Check a guitar chord', 'Are your fingers on the right strings?', '/web/atelier.html?mode=guitar'], ['rhythm', 'Play in time', 'Too early, too late or spot on, note by note.', '/web/coordination.html'], ['group', 'Play together', 'From duo to quartet: are you really together?', '/web/ensemble.html']];
  DS.toolList = (n = 9, from = 0) => h('div', {class: 'tools'}, DS.TOOLS.slice(from, n).map(([ic, t, d, href]) => h('a', {href}, DS.plates.tool(ic), h('span', {}, h('strong', {text: t}), h('small', {text: d})))));
  // Une partition relue, un MusicXML ou un MIDI devient un morceau du profil.
  DS.addSong = async (learner, file, title, bpm) => {
    const r = await fetch(`/api/morceaux/${encodeURIComponent(learner)}?titre=${encodeURIComponent((title || 'My piece').slice(0, 80))}${bpm ? `&tempo=${bpm}` : ''}`, {method: 'POST', body: file}), d = await r.json().catch(() => ({}));
    if (!r.ok) throw Error(typeof d.detail === 'string' ? d.detail : 'This file couldn’t be added.');
    if (d.notes?.length === 300) DS.toast('This piece is very long: I kept its first 300 notes.');
    return d;
  };
})(window.DS);
