'use strict';
/* Accueil : le piano est ouvert. À gauche, où l'on en est ; au milieu, trois notes à jouer tout de suite ; dessous, la leçon,
   l'atelier, le répertoire et la progression. Chaque nombre vient du profil ; sans donnée, on ne montre rien. */
(function (DS) {
  const {h, api, call, fmt, icon, reasonFr, titleOf} = DS, {piano, melody, keys, nameOf} = DS.notes;
  const SESSION = '/web/seance.html', narrow = () => matchMedia('(max-width:820px)').matches;
  // Débuts d'airs connus, pour quelqu'un qui n'a encore rien choisi.
  const FIRST = [{id: 'clair-de-lune', title: 'Au clair de la lune', meter: 4, notes: [[0, 1, 60], [1, 1, 60], [2, 1, 60], [3, 1, 62], [4, 2, 64], [6, 2, 62], [8, 1, 60], [9, 1, 64], [10, 1, 62], [11, 1, 62], [12, 4, 60]]}];

  DS.boot({page: 'home', title: 'Accueil', needsProfile: false, load});

  async function load(ctx) {
    if (!ctx.id) return [welcome(ctx), fallboard(FIRST), h('div', {class: 'page'}, how())];
    const [p, l, t, shelf] = await Promise.all([api.progress(ctx.id), api.learner(ctx.id), api.timeline(ctx.id), call(`/api/morceaux/${encodeURIComponent(ctx.id)}`).catch(() => ({songs: [], recent: []}))]);
    if (ctx.stale()) return null;
    const known = shelf.songs.filter(s => s.id !== 'gamme'), played = [...new Set(shelf.recent.map(r => r.song))].map(id => known.find(s => s.id === id)).filter(Boolean);
    const working = [...played.filter(s => DS.songState(s).state !== 'su'), ...known.filter(s => s.mine && !played.includes(s)), ...known.filter(s => !s.mine && !played.includes(s))];
    return [opening(p, l, t, working[0], played.length), fallboard(working.length ? working.slice(0, 5) : FIRST),
      h('div', {class: 'page'}, facts(p, t, shelf), t.attempts.length ? remarks(ctx) : null, lesson(p, l), t.attempts.length ? foretold(ctx) : null, h('section', {class: 'block', 'aria-labelledby': 'tools'}, h('h2', {id: 'tools', text: 'Avec ton instrument'}), DS.toolList(6)),
        h('section', {class: 'block', 'aria-labelledby': 'rep'}, h('h2', {id: 'rep', text: played.length ? 'Tes morceaux du moment' : 'Un premier morceau'}), DS.songList(working.slice(0, 3)), h('p', {style: 'margin-top:18px'}, h('a', {href: '/web/jouer.html', text: 'Tout le répertoire'}))),
        t.attempts.length ? h('section', {class: 'block', 'aria-labelledby': 'grow'}, h('h2', {id: 'grow', text: 'Le chemin parcouru'}), h('p', {text: 'Chaque note est un jour de pratique. Plus elle est haute, plus tu as franchi d’étapes.'}), DS.viz.climb(t.attempts, p.mastery), h('p', {style: 'margin-top:18px'}, h('a', {href: '/web/progression.html', text: 'Tous mes progrès'}))) : null)];
  }

  function opening(p, l, t, song, playedBefore) {
    // Une leçon laissée ouverte depuis plus d'une semaine n'est plus la bonne : on en propose une neuve, l'ancienne reste possible.
    const active = p.active_session, fresh = !l.initial_assessment_done, last = active && Math.max(new Date(active.created_at), new Date(l.last_activity || 0)), stale = Boolean(active && !fresh && Date.now() - last > 6048e5), plan = p.next_plan || [], hello = `${new Date().getHours() < 18 ? 'Bonjour' : 'Bonsoir'} ${p.learner.name}`;
    const title = fresh && !active ? `${hello}, faisons connaissance.` : stale ? `${hello}, content de te revoir.` : active ? `${hello}, reprenons où tu t’étais arrêté.` : `${hello}, on joue dix minutes ?`;
    const lead = fresh && !active ? 'Dix minutes de petites questions pour savoir par où commencer. Il n’y a rien à réussir, et aucune connaissance à avoir.'
      : stale ? `Ta dernière leçon date du ${new Date(active.created_at).toLocaleDateString('fr-FR', {day: 'numeric', month: 'long'})}. Le mieux est d’en commencer une neuve, adaptée à aujourd’hui.` : active ? `Ta leçon est ouverte : ${active.answered} question${active.answered > 1 ? 's' : ''} sur ${active.total}. Tes réponses sont gardées.` : plan.length ? `Au programme : ${plan.slice(0, 2).map(b => `« ${titleOf(b.exercise)} »`).join(' puis ')}.` : 'Choisis un exercice ou un morceau.';
    return h('section', {class: 'opening', 'aria-labelledby': 'hello'}, h('h1', {id: 'hello', text: title}), h('div', {class: 'opening-side'}, h('p', {class: 'lead', text: lead}),
      h('div', {class: 'cluster'}, stale ? h('a', {class: 'btn btn-primary btn-big', href: `${SESSION}?go=1&new=1`, text: 'Commencer une nouvelle leçon'}) : null, h('a', {class: `btn btn-big${stale ? '' : ' btn-primary'}`, href: active ? `${SESSION}?resume=1` : fresh ? SESSION : `${SESSION}?go=1`, text: stale ? `Reprendre l’ancienne (${active.answered} sur ${active.total})` : active ? 'Reprendre la leçon' : fresh ? 'Commencer' : 'Commencer la leçon'}),
        stale ? null : h('a', {class: 'btn btn-big', href: '/web/jouer.html', text: 'Choisir un morceau'}))));
  }

  // Le couvercle ouvert : une phrase d'un vrai morceau, à jouer sur les touches.
  function fallboard(songs) {
    let n = 0, at = 0, view = null, part = [];
    const say = h('p', {'aria-live': 'polite'}), more = h('span', {class: 'cluster'}), slot = h('div'), cut = s => { const list = s.notes.filter(x => x[0] < 2 * (s.meter || 4)); return list.length >= 5 ? list : s.notes.slice(0, 8); };
    const all = songs.flatMap(s => cut(s).map(x => x[2])), low = Math.min(60, ...all.filter(m => m >= 48)), high = Math.max(narrow() ? 72 : 83, ...all.filter(m => m <= 88));
    const board = keys(low, high, m => {
      piano.note(m, .9); const want = part[at]?.[2];
      if (want == null) return board.flash(m);
      board.flash(m, m !== want);
      if (m !== want) { say.replaceChildren(`Tu as joué ${nameOf(m)}. `, h('b', {text: nameOf(want)}), ` est plus ${want > m ? 'à droite' : 'à gauche'}.`); return; }
      view.state(at, 'played'); at++; at < part.length ? ask() : finish();
    });
    function ask() { view.now(at); board.next(part[at][2]); say.replaceChildren(at ? '' : 'Essaie tout de suite : ', at ? 'Puis ' : 'touche ', h('b', {text: nameOf(part[at][2])}), at ? '.' : ', la touche marquée.'); }
    function finish() {
      const s = songs[n]; view.now(-1); board.next(-1); say.replaceChildren(`Tu viens de jouer le début de « ${s.title} ».`);
      more.replaceChildren(h('a', {class: 'btn btn-primary', href: `/web/jouer.html#${s.id}`, text: 'Apprendre la suite'}), songs.length > 1 ? h('button', {type: 'button', class: 'btn', text: 'Un autre air', onclick: () => { n = (n + 1) % songs.length; start(); }}) : null);
    }
    function start() { at = 0; part = cut(songs[n]); more.replaceChildren(h('span', {class: 'fine', text: songs[n].title})); view = melody({title: songs[n].title, meter: songs[n].meter, notes: part}, {quiet: true}); view.now = i => view.marks.forEach((b, k) => b.classList.toggle('is-now', k === i)); slot.replaceChildren(view.node); ask(); }
    start();
    return h('section', {class: 'on-stage', 'aria-label': 'Joue une phrase au piano'}, h('div', {class: 'fallboard'}, h('div', {class: 'fall-say'}, say, more), slot), h('span', {class: 'brass', 'aria-hidden': 'true', translate: 'no', text: 'DÉCLIC'}), h('div', {class: 'felt', 'aria-hidden': 'true'}), board.node);
  }

  // Des mots précis, tirés des vraies réponses : une date, un score, une confusion, jamais une formule passe-partout.
  function remarks(ctx) {
    const slot = h('section', {class: 'block remarks', hidden: true, 'aria-labelledby': 'mots'});
    call(`/api/learn/learners/${encodeURIComponent(ctx.id)}/mots`).then(list => { if (!list.length || ctx.stale()) return; slot.hidden = false;
      slot.replaceChildren(h('h2', {id: 'mots', text: 'Ce que j’ai remarqué'}), h('ul', {class: 'notes-to-you'}, list.map(m => h('li', {}, h('p', {text: m.text}), m.exercise ? h('a', {href: `${SESSION}?exercise=${encodeURIComponent(m.exercise)}${m.level ? `&level=${m.level}` : ''}`, 'aria-label': `S’y remettre : ${titleOf(m.exercise)}`, text: 'S’y remettre'}) : null)))); }).catch(() => {}); return slot;
  }

  // Un avant-goût de la page Prédiction, chargé après le reste : l'accueil ne l'attend pas.
  function foretold(ctx) {
    const slot = h('section', {class: 'on-stage stagebox foretold', hidden: true, 'aria-labelledby': 'odds'});
    call(`/api/learn/learners/${encodeURIComponent(ctx.id)}/prevision`, {timeout: 60000}).then(d => {
      const open = d.grid.filter(g => g.now && g.p != null), g = open.sort((a, b) => Math.abs(a.p - .65) - Math.abs(b.p - .65))[0]; if (!g || ctx.stale()) return;
      const arc = DS.foresee.fan({size: 'small'}); slot.hidden = false;
      slot.replaceChildren(arc.node, h('div', {class: 'stack'}, h('h2', {id: 'odds', text: 'Et si on savait déjà ?'}), h('p', {}, 'Prochain défi : ', h('strong', {text: `« ${titleOf(g.exercise)} », niveau ${g.level}`}), `. Le conseil des modèles te donne ${DS.foresee.outOf(g.p)}.`),
        h('div', {class: 'cluster'}, h('a', {class: 'btn btn-primary', href: `${SESSION}?exercise=${encodeURIComponent(g.exercise)}&level=${g.level}`, text: 'Lui donner tort ou raison'}), h('a', {class: 'btn', href: '/web/prediction.html', text: 'Voir toutes mes chances'})))); arc.set(g.p);
    }).catch(() => {}); return slot;
  }

  function facts(p, t, shelf) {
    const steps = DS.viz.milestones(p.mastery).length, week = DS.viz.week(t.attempts, shelf.recent), su = shelf.songs.filter(s => DS.songState(s).state === 'su').length, best = shelf.recent.filter(r => r.mode === 'joue').sort((a, b) => b.heard / b.total - a.heard / a.total)[0];
    if (!t.attempts.length && !shelf.recent.length) return null;
    return h('section', {class: 'facts', 'aria-label': 'Où tu en es'}, h('div', {}, h('b', {text: `${week.count} jour${week.count > 1 ? 's' : ''}`}), h('span', {text: 'cette semaine'}), week.node), h('div', {}, h('b', {text: `${steps} étape${steps > 1 ? 's' : ''}`}), h('span', {text: `franchie${steps > 1 ? 's' : ''} aux exercices`})),
      best ? h('div', {}, h('b', {text: `${best.heard} sur ${best.total}`}), h('span', {text: `notes justes, « ${best.title} »`})) : null, h('div', {}, h('b', {text: `${su} sur 3`}), h('span', {text: `morceau${su > 1 ? 'x' : ''} su${su > 1 ? 's' : ''} pour ton premier récital`})));
  }

  function lesson(p, l) {
    const plan = p.next_plan || []; if (!plan.length || !l.initial_assessment_done) return null;
    return h('section', {class: 'block', 'aria-labelledby': 'todo'}, h('h2', {id: 'todo', text: 'Ta leçon du jour'}), h('p', {text: `Environ ${DS.minutes(plan)} minutes, choisies d’après tes dernières réponses.`}),
      h('ol', {class: 'lesson'}, plan.slice(0, 4).map(b => h('li', {}, h('div', {}, h('h3', {text: titleOf(b.exercise)}), h('p', {text: reasonFr(b)})), h('a', {class: 'btn', href: `${SESSION}?exercise=${encodeURIComponent(b.exercise)}&level=${b.level}`, 'aria-label': `Faire celui-ci : ${titleOf(b.exercise)}`, text: 'Faire celui-ci'})))));
  }

  function welcome(ctx) {
    const list = ctx.list.filter(x => !DS.isTest(x) && !x.simulated);
    return h('section', {class: 'opening', 'aria-labelledby': 'hello'}, h('h1', {id: 'hello', text: 'Apprends la musique, même sans instrument.'}), h('div', {class: 'opening-side'},
      h('p', {class: 'lead', text: 'Jamais touché un piano ? C’est fait pour toi. Joue la touche marquée, juste en dessous.'}), h('div', {class: 'cluster'}, h('button', {type: 'button', class: 'btn btn-primary btn-big', onclick: DS.newProfileDialog, text: 'Créer mon profil'}), list.slice(0, 3).map(x => h('button', {type: 'button', class: 'btn btn-big', text: `Je suis ${x.name}`, onclick: () => DS.openProfile(x.id)})), h('button', {type: 'button', class: 'btn btn-quiet', onclick: DS.guest, text: 'Juste essayer'}))));
  }
  const how = () => h('section', {'aria-labelledby': 'how'}, h('h2', {id: 'how', text: 'Comment ça se passe', style: 'margin-bottom:22px'}), h('ol', {class: 'lesson'}, [['Un premier bilan', 'Dix minutes pour savoir par où commencer. Il n’y a rien à réussir.'], ['Une petite leçon par jour', 'Écouter, taper un rythme, lire une note. DÉCLIC choisit ce qui t’aide le plus.'], ['De vrais morceaux', 'À l’écran ou sur ton instrument. DÉCLIC t’écoute et te dit quelle note reprendre.']].map(([a, b]) => h('li', {}, h('div', {}, h('h3', {text: a}), h('p', {text: b}))))));
})(window.DS);
