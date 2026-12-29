'use strict';
/* Accueil : le piano est ouvert. À gauche, où l'on en est ; au milieu, trois notes à jouer tout de suite ; dessous, la leçon,
   l'atelier, le répertoire et la progression. Chaque nombre vient du profil ; sans donnée, on ne montre rien. */
(function (DS) {
  const {h, api, call, fmt, icon, reasonFr, titleOf} = DS, {piano, melody, keys, nameOf} = DS.notes;
  const SESSION = '/web/seance.html', narrow = () => matchMedia('(max-width:820px)').matches;
  // Débuts d'airs connus, pour quelqu'un qui n'a encore rien choisi.
  const FIRST = [{id: 'clair-de-lune', title: 'Au clair de la lune', meter: 4, notes: [[0, 1, 60], [1, 1, 60], [2, 1, 60], [3, 1, 62], [4, 2, 64], [6, 2, 62], [8, 1, 60], [9, 1, 64], [10, 1, 62], [11, 1, 62], [12, 4, 60]]}];

  DS.boot({page: 'home', title: 'Home', needsProfile: false, load});

  async function load(ctx) {
    if (!ctx.id) return [welcome(ctx), fallboard(FIRST), h('div', {class: 'page'}, how())];
    const [p, l, t, shelf] = await Promise.all([api.progress(ctx.id), api.learner(ctx.id), api.timeline(ctx.id), call(`/api/morceaux/${encodeURIComponent(ctx.id)}`).catch(() => ({songs: [], recent: []}))]);
    if (ctx.stale()) return null;
    const known = shelf.songs.filter(s => s.id !== 'gamme'), played = [...new Set(shelf.recent.map(r => r.song))].map(id => known.find(s => s.id === id)).filter(Boolean);
    const working = [...played.filter(s => DS.songState(s).state !== 'su'), ...known.filter(s => s.mine && !played.includes(s)), ...known.filter(s => !s.mine && !played.includes(s))];
    return [opening(p, l, t, working[0], played.length), fallboard(working.length ? working.slice(0, 5) : FIRST),
      h('div', {class: 'page'}, facts(p, t, shelf), t.attempts.length ? remarks(ctx) : null, lesson(p, l), t.attempts.length ? foretold(ctx) : null, h('section', {class: 'block', 'aria-labelledby': 'tools'}, h('h2', {id: 'tools', text: 'With your instrument'}), DS.toolList(6)),
        h('section', {class: 'block', 'aria-labelledby': 'rep'}, h('h2', {id: 'rep', text: played.length ? 'Your current pieces' : 'A first piece'}), DS.songList(working.slice(0, 3)), h('p', {style: 'margin-top:18px'}, h('a', {href: '/web/jouer.html', text: 'The whole repertoire'}))),
        t.attempts.length ? h('section', {class: 'block', 'aria-labelledby': 'grow'}, h('h2', {id: 'grow', text: 'How far you’ve come'}), h('p', {text: 'Each note is a day of practice. The higher it sits, the more steps you’ve cleared.'}), DS.viz.climb(t.attempts, p.mastery), h('p', {style: 'margin-top:18px'}, h('a', {href: '/web/progression.html', text: 'All my progress'}))) : null)];
  }

  function opening(p, l, t, song, playedBefore) {
    // Une leçon laissée ouverte depuis plus d'une semaine n'est plus la bonne : on en propose une neuve, l'ancienne reste possible.
    const active = p.active_session, fresh = !l.initial_assessment_done, last = active && Math.max(new Date(active.created_at), new Date(l.last_activity || 0)), stale = Boolean(active && !fresh && Date.now() - last > 6048e5), plan = p.next_plan || [], hello = `${new Date().getHours() < 18 ? 'Hello' : 'Good evening'} ${p.learner.name}`;
    const title = fresh && !active ? `${hello}, nice to meet you.` : stale ? `${hello}, good to see you again.` : active ? `${hello}, let’s pick up where you left off.` : `${hello}, shall we play for ten minutes?`;
    const lead = fresh && !active ? 'Ten minutes of little questions to find out where to begin. There’s nothing to pass, and nothing to know beforehand.'
      : stale ? `Your last lesson was on ${new Date(active.created_at).toLocaleDateString('en-US', {day: 'numeric', month: 'long'})}. It’s best to start a fresh one, made for today.` : active ? `Your lesson is open: ${active.answered} question${active.answered === 1 ? '' : 's'} out of ${active.total}. Your answers are saved.` : plan.length ? `Coming up: ${plan.slice(0, 2).map(b => `“${titleOf(b.exercise)}”`).join(' then ')}.` : 'Choose an exercise or a piece.';
    return h('section', {class: 'opening', 'aria-labelledby': 'hello'}, h('h1', {id: 'hello', text: title}), h('div', {class: 'opening-side'}, h('p', {class: 'lead', text: lead}),
      h('div', {class: 'cluster'}, stale ? h('a', {class: 'btn btn-primary btn-big', href: `${SESSION}?go=1&new=1`, text: 'Start a new lesson'}) : null, h('a', {class: `btn btn-big${stale ? '' : ' btn-primary'}`, href: active ? `${SESSION}?resume=1` : fresh ? SESSION : `${SESSION}?go=1`, text: stale ? `Resume the old one (${active.answered} of ${active.total})` : active ? 'Resume the lesson' : fresh ? 'Start' : 'Start the lesson'}),
        stale ? null : h('a', {class: 'btn btn-big', href: '/web/jouer.html', text: 'Choose a piece'}))));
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
      if (m !== want) { say.replaceChildren(`You played ${nameOf(m)}. `, h('b', {text: nameOf(want)}), ` is further ${want > m ? 'to the right' : 'to the left'}.`); return; }
      view.state(at, 'played'); at++; at < part.length ? ask() : finish();
    });
    function ask() { view.now(at); board.next(part[at][2]); say.replaceChildren(at ? '' : 'Try it right now: ', at ? 'Then ' : 'play ', h('b', {text: nameOf(part[at][2])}), at ? '.' : ', the marked key.'); }
    function finish() {
      const s = songs[n]; view.now(-1); board.next(-1); say.replaceChildren(`You just played the beginning of “${s.title}”.`);
      more.replaceChildren(...[h('a', {class: 'btn btn-primary', href: `/web/jouer.html#${s.id}`, text: 'Learn the rest'}), songs.length > 1 ? h('button', {type: 'button', class: 'btn', text: 'Another tune', onclick: () => { n = (n + 1) % songs.length; start(); }}) : null].filter(Boolean));
    }
    function start() { at = 0; part = cut(songs[n]); more.replaceChildren(h('span', {class: 'fine', text: songs[n].title})); view = melody({title: songs[n].title, meter: songs[n].meter, notes: part}, {quiet: true}); view.now = i => view.marks.forEach((b, k) => b.classList.toggle('is-now', k === i)); slot.replaceChildren(view.node); ask(); }
    start();
    return h('section', {class: 'on-stage', 'aria-label': 'Play a phrase on the piano'}, h('div', {class: 'fallboard'}, h('div', {class: 'fall-say'}, say, more), slot), h('span', {class: 'brass', 'aria-hidden': 'true', translate: 'no', text: 'DÉCLIC'}), h('div', {class: 'felt', 'aria-hidden': 'true'}), board.node);
  }

  // Des mots précis, tirés des vraies réponses : une date, un score, une confusion, jamais une formule passe-partout.
  function remarks(ctx) {
    const slot = h('section', {class: 'block remarks', hidden: true, 'aria-labelledby': 'mots'});
    call(`/api/learn/learners/${encodeURIComponent(ctx.id)}/mots`).then(list => { if (!list.length || ctx.stale()) return; slot.hidden = false;
      slot.replaceChildren(h('h2', {id: 'mots', text: 'What I’ve noticed'}), h('ul', {class: 'notes-to-you'}, list.map(m => h('li', {}, h('p', {text: m.text}), m.exercise ? h('a', {href: `${SESSION}?exercise=${encodeURIComponent(m.exercise)}${m.level ? `&level=${m.level}` : ''}`, 'aria-label': `Get back to it: ${titleOf(m.exercise)}`, text: 'Get back to it'}) : null)))); }).catch(() => {}); return slot;
  }

  // Un avant-goût de la page Prédiction, chargé après le reste : l'accueil ne l'attend pas.
  function foretold(ctx) {
    const slot = h('section', {class: 'on-stage stagebox foretold', hidden: true, 'aria-labelledby': 'odds'});
    call(`/api/learn/learners/${encodeURIComponent(ctx.id)}/prevision`, {timeout: 60000}).then(d => {
      const open = d.grid.filter(g => g.now && g.p != null), g = open.sort((a, b) => Math.abs(a.p - .65) - Math.abs(b.p - .65))[0]; if (!g || ctx.stale()) return;
      const arc = DS.foresee.fan({size: 'small'}); slot.hidden = false;
      slot.replaceChildren(arc.node, h('div', {class: 'stack'}, h('h2', {id: 'odds', text: 'What if we already knew?'}), h('p', {}, 'Next challenge: ', h('strong', {text: `“${titleOf(g.exercise)}”, level ${g.level}`}), `. You have ${DS.foresee.outOf(g.p)} of getting it right.`),
        h('div', {class: 'cluster'}, h('a', {class: 'btn btn-primary', href: `${SESSION}?exercise=${encodeURIComponent(g.exercise)}&level=${g.level}`, text: 'Try it now'}), h('a', {class: 'btn', href: '/web/prediction.html', text: 'See all my chances'})))); arc.set(g.p);
    }).catch(() => {}); return slot;
  }

  function facts(p, t, shelf) {
    const steps = DS.viz.milestones(p.mastery).length, week = DS.viz.week(t.attempts, shelf.recent), su = shelf.songs.filter(s => DS.songState(s).state === 'su').length, best = shelf.recent.filter(r => r.mode === 'joue').sort((a, b) => b.heard / b.total - a.heard / a.total)[0];
    if (!t.attempts.length && !shelf.recent.length) return null;
    return h('section', {class: 'facts', 'aria-label': 'Where you stand'}, h('div', {}, h('b', {text: `${week.count} day${week.count === 1 ? '' : 's'}`}), h('span', {text: 'this week'}), week.node), h('div', {}, h('b', {text: `${steps} step${steps === 1 ? '' : 's'}`}), h('span', {text: `cleared in the exercises`})),
      best ? h('div', {}, h('b', {text: `${best.heard} of ${best.total}`}), h('span', {text: `notes right, “${best.title}”`})) : null, h('div', {}, h('b', {text: `${su} of 3`}), h('span', {text: `piece${su === 1 ? '' : 's'} ready for your first recital`})));
  }

  function lesson(p, l) {
    const plan = p.next_plan || []; if (!plan.length || !l.initial_assessment_done) return null;
    return h('section', {class: 'block', 'aria-labelledby': 'todo'}, h('h2', {id: 'todo', text: 'Your lesson for today'}), h('p', {text: `About ${DS.minutes(plan)} minutes, chosen from your latest answers.`}),
      h('ol', {class: 'lesson'}, plan.slice(0, 4).map(b => h('li', {}, h('div', {}, h('h3', {text: titleOf(b.exercise)}), h('p', {text: reasonFr(b)})), h('a', {class: 'btn', href: `${SESSION}?exercise=${encodeURIComponent(b.exercise)}&level=${b.level}`, 'aria-label': `Do this one: ${titleOf(b.exercise)}`, text: 'Do this one'})))));
  }

  function welcome(ctx) {
    const list = ctx.list.filter(x => !DS.isTest(x) && !x.simulated);
    return h('section', {class: 'opening', 'aria-labelledby': 'hello'}, h('h1', {id: 'hello', text: 'Learn music, even without an instrument.'}), h('div', {class: 'opening-side'},
      h('p', {class: 'lead', text: 'Never touched a piano? This is made for you. Play the marked key, just below.'}), h('div', {class: 'cluster'}, h('button', {type: 'button', class: 'btn btn-primary btn-big', onclick: DS.newProfileDialog, text: 'Create my profile'}), list.slice(0, 3).map(x => h('button', {type: 'button', class: 'btn btn-big', text: `I’m ${x.name}`, onclick: () => DS.openProfile(x.id)})), h('button', {type: 'button', class: 'btn btn-quiet', onclick: DS.guest, text: 'Just try it'}))));
  }
  const how = () => h('section', {'aria-labelledby': 'how'}, h('h2', {id: 'how', text: 'How it works', style: 'margin-bottom:22px'}), h('ol', {class: 'lesson'}, [['A first check-up', 'Ten minutes to find out where to begin. There’s nothing to pass.'], ['One short lesson a day', 'Listen, tap a rhythm, read a note. DÉCLIC picks what helps you most.'], ['Real pieces', 'On screen or on your own instrument. DÉCLIC listens and tells you which note to work on.']].map(([a, b]) => h('li', {}, h('div', {}, h('h3', {text: a}), h('p', {text: b}))))));
})(window.DS);
