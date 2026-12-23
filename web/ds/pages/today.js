'use strict';
/* Accueil : on joue tout de suite. Puis une seule chose à faire aujourd'hui, un morceau à continuer, et l'escalier des progrès. */
(function (DS) {
  const {h, api, call, fmt, icon, reasonFr, titleOf} = DS, {piano, xylophone, ribbon, party} = DS.notes;
  const SESSION = '/web/seance.html';
  const AIRS = [['Au clair de la lune', 'clair-de-lune', [60, 60, 60, 62, 64, 62, 60, 64, 62, 62, 60]], ['Ah ! vous dirai-je, maman', 'twinkle', [60, 60, 67, 67, 69, 69, 67, 65, 65, 64, 64, 62, 62, 60]],
    ['Ode à la joie', 'ode-joie', [64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 64, 62, 62]], ['Frère Jacques', 'frere-jacques', [60, 62, 64, 60, 60, 62, 64, 60, 64, 65, 67, 64, 65, 67]]];

  DS.boot({page: 'home', title: 'Accueil', needsProfile: false, load});

  async function load(ctx) {
    if (!ctx.id) return [hero(null, [h('button', {type: 'button', class: 'btn btn-primary btn-big', onclick: DS.newProfileDialog}, 'Créer mon profil')]), welcome(ctx)];
    const [p, l, t, shelf] = await Promise.all([api.progress(ctx.id), api.learner(ctx.id), api.timeline(ctx.id), call(`/api/morceaux/${encodeURIComponent(ctx.id)}`).catch(() => ({songs: [], recent: []}))]);
    if (ctx.stale()) return null;
    const active = p.active_session, fresh = !l.initial_assessment_done;
    const main = active ? [`${SESSION}?resume=1`, 'Reprendre ma séance'] : fresh ? [SESSION, 'Faire mon premier bilan'] : [`${SESSION}?go=1`, 'Commencer ma séance'];
    return [hero(p.learner.name, [h('a', {class: 'btn btn-primary btn-big', href: main[0]}, icon('play'), main[1]), h('a', {class: 'btn btn-big', href: '/web/jouer.html', text: 'Jouer un morceau'})]),
      h('div', {class: 'page'}, todo(p, active, fresh), pieces(shelf), t.attempts.length ? growth(p, t) : null)];
  }

  function hero(name, actions) {
    let n = 0;
    const text = h('p', {'aria-live': 'polite'}), more = h('span', {class: 'cluster'});
    const xy = xylophone({onStep: (i, all) => { text.textContent = i ? `${AIRS[n][0]} : ${i} note${i > 1 ? 's' : ''} sur ${all}` : 'Suis la lumière : touche la barre qui s’allume.'; }, onDone: () => {
      const done = AIRS[n]; party(xy.node); text.textContent = `Bravo, tu viens de jouer « ${done[0]} » !`;
      more.replaceChildren(h('button', {type: 'button', class: 'btn', text: 'Un autre air', onclick: () => { n = (n + 1) % AIRS.length; more.replaceChildren(); xy.start(AIRS[n][2]); }}), h('a', {class: 'btn', href: `/web/jouer.html#${done[1]}`, text: 'Le jouer en entier'}));
    }});
    xy.start(AIRS[0][2]);
    return h('section', {class: 'hero on-stage', 'aria-labelledby': 'hello'}, h('div', {class: 'hero-in'},
      h('h1', {id: 'hello', text: name ? `${new Date().getHours() < 18 ? 'Bonjour' : 'Bonsoir'} ${name}, on joue ?` : 'Joue ta première mélodie maintenant'}),
      h('div', {class: 'hero-row'}, h('div', {class: 'hero-actions'}, actions), h('div', {class: 'hero-tune'}, text, more))), xy.node);
  }

  function todo(p, active, fresh) {
    if (fresh && !active) return h('section', {class: 'block', style: 'margin-top:0'}, h('h2', {text: 'Pour commencer : ton premier bilan'}),
      h('p', {text: 'Dix minutes de petites questions pour trouver par où commencer. Il n’y a rien à réussir.'}), h('a', {class: 'btn btn-primary', href: SESSION, text: 'C’est parti'}));
    const plan = p.next_plan || [];
    const title = active ? `Ta séance t’attend : ${active.answered} questions faites sur ${active.total}` : 'Ta séance du jour';
    return h('section', {class: 'block', style: 'margin-top:0', 'aria-labelledby': 'todo'}, h('h2', {id: 'todo', text: title}),
      h('p', {text: plan.length ? `Environ ${DS.minutes(plan)} minutes, choisies pour toi d’après tes dernières réponses.` : 'Tu peux commencer quand tu veux.'}),
      h('ol', {class: 'plan'}, plan.slice(0, 4).map(b => h('li', {}, h('div', {}, h('h3', {text: titleOf(b.exercise)}), h('p', {text: reasonFr(b)})),
        h('a', {class: 'btn', href: `${SESSION}?exercise=${encodeURIComponent(b.exercise)}&level=${b.level}`, 'aria-label': `Faire seulement : ${titleOf(b.exercise)}`, text: 'Juste celui-ci'})))));
  }

  function pieces(shelf) {
    if (!shelf.songs.length) return null;
    const played = [...new Set(shelf.recent.map(r => r.song))].map(id => shelf.songs.find(s => s.id === id)).filter(Boolean);
    const list = [...new Set([...played, ...shelf.songs.filter(s => s.mine), ...shelf.songs.filter(s => s.id !== 'gamme')])].slice(0, 3);
    return h('section', {class: 'block', 'aria-labelledby': 'pieces'}, h('h2', {id: 'pieces', text: played.length ? 'Reprends un morceau' : 'Joue un vrai morceau'}),
      h('p', {text: 'Sur ton instrument ou directement à l’écran. DÉCLIC t’écoute et te montre chaque note.'}), h('div', {class: 'songs'}, list.map(DS.songCard)), h('p', {style: 'margin-top:20px'}, h('a', {href: '/web/jouer.html', text: 'Voir tous les morceaux'})));
  }

  function growth(p, t) {
    const steps = DS.viz.milestones(p.mastery).length, days = DS.viz.practiceDays(t.attempts).length;
    return h('section', {class: 'block', 'aria-labelledby': 'grow'}, h('h2', {id: 'grow', text: `${steps} étape${steps > 1 ? 's' : ''} réussie${steps > 1 ? 's' : ''} en ${days} jour${days > 1 ? 's' : ''} de pratique`}),
      h('p', {text: 'Une colonne par jour. Les blocs de couleur sont les étapes que tu as réussies ce jour-là.'}), DS.viz.climb(t.attempts, p.mastery), h('p', {style: 'margin-top:20px'}, h('a', {href: '/web/progression.html', text: 'Voir tous mes progrès'})));
  }

  function welcome(ctx) {
    const list = ctx.list.filter(x => !DS.isTest(x));
    return h('div', {class: 'page'}, list.length ? h('section', {class: 'block', style: 'margin-top:0'}, h('h2', {text: 'Tu as déjà un profil ?'}), h('ul', {class: 'log'}, list.map(x => h('li', {}, h('div', {}, h('div', {}, h('h3', {text: x.name}), h('p', {class: 'fine', text: x.last_activity ? `Dernière fois ${fmt.ago(x.last_activity)}` : 'Pas encore commencé'})),
      h('button', {type: 'button', class: 'btn btn-primary', text: 'C’est moi', onclick: () => DS.activate(x.id, false)})))))) : null,
      h('section', {class: 'block'}, h('h2', {text: 'Comment ça marche'}), h('ol', {class: 'plan'}, [['Tu fais un petit bilan', 'Dix minutes pour savoir par où commencer. Rien à réussir.'], ['Tu t’entraînes un peu chaque jour', 'Écouter, taper un rythme, lire une note : DÉCLIC choisit ce qui t’aide le plus.'], ['Tu joues de vrais morceaux', 'À l’écran ou sur ton instrument. Chaque note jouée s’allume.']].map(([a, b]) => h('li', {}, h('div', {}, h('h3', {text: a}), h('p', {text: b})))))));
  }
})(window.DS);
