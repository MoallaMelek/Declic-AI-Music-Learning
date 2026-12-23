'use strict';
/* Mes progrès : trois nombres, l'escalier, ce que je sais faire, avant et maintenant, mes morceaux, mes séances. */
(function (DS) {
  const {h, api, call, fmt, titleOf} = DS, {viz} = DS;
  const SESSION = '/web/seance.html';
  const n = (v, one, many) => `${v} ${v > 1 ? many : one}`;

  DS.boot({page: 'progress', title: 'Progrès', needsProfile: true, load, afterRender: () => { const el = location.hash && document.getElementById(location.hash.slice(1)); if (el) el.scrollIntoView(); }});

  async function load(ctx) {
    const base = encodeURIComponent(ctx.id);
    const [cat, p, t, shelf, takes, solo, group] = await Promise.all([api.catalog(), api.progress(ctx.id), api.timeline(ctx.id), call(`/api/morceaux/${base}`).catch(() => ({songs: [], recent: []})),
      call(`/api/atelier/${base}/history`).catch(() => []), api.takes(ctx.id).then(r => r.analyses, () => []), call(`/api/ensemble/learners/${base}/analyses`).then(r => r.analyses, () => [])]);
    if (ctx.stale()) return null;
    const head = h('header', {class: 'page-head'}, h('h1', {text: 'Tes progrès'}), h('p', {text: 'Ce que tu sais faire aujourd’hui et que tu ne savais pas faire hier.'}));
    if (!t.attempts.length && !shelf.recent.length) return h('div', {class: 'page'}, head, h('div', {class: 'empty'}, h('h2', {text: 'Tout commence ici'}), h('p', {text: 'Joue un morceau ou fais une première séance : tes progrès apparaîtront sur cette page.'}),
      h('a', {class: 'btn btn-primary', href: '/web/aujourdhui.html', text: 'Commencer'})), recordings(takes, solo, group));
    const steps = viz.milestones(p.mastery).length, days = viz.practiceDays(t.attempts).length, right = t.attempts.filter(a => a.correct).length, week = viz.week(t.attempts, shelf.recent);
    return h('div', {class: 'page'}, head,
      h('div', {class: 'facts'}, h('div', {}, h('b', {text: n(week.count, 'jour', 'jours')}), h('span', {text: `cette semaine. ${week.say}`}), week.node), gain(n(steps, 'étape', 'étapes'), 'franchies aux exercices'), gain(n(days, 'jour', 'jours'), 'de pratique en tout'), gain(fmt.num(right, 0), 'bonnes réponses')),
      t.attempts.length ? h('section', {class: 'block', 'aria-labelledby': 'climb'}, h('h2', {id: 'climb', text: 'Le chemin parcouru'}), h('p', {text: 'Chaque note est un jour de pratique. Plus elle est haute, plus tu as franchi d’étapes. Dorée : une nouvelle étape ce jour-là.'}), viz.climb(t.attempts, p.mastery, {last: 30})) : null,
      t.attempts.length ? skills(cat, p, t) : null, reach(p), compare(t), mistakes(p), songs(shelf), sessions(p, t), recordings(takes, solo, group));
  }
  const gain = (v, text) => h('div', {}, h('b', {text: v}), h('span', {text}));

  function skills(cat, p, t) {
    const order = {solide: 0, milieu: 1, renforcer: 2, inconnu: 3};
    const rows = p.skills.map(s => { const last = t.attempts.filter(a => DS.SKILL_OF[a.exercise] === s.id && a.exercise !== 'hauteur-seuil').slice(-10).map(a => a.correct); return {s, last, g: viz.skillWord(last)}; }).sort((a, b) => order[a.g] - order[b.g]);
    const good = rows.filter(r => r.g === 'solide').length;
    const intro = `${good ? `Déjà ${n(good, 'point solide', 'points solides')}. ` : ''}D’après tes dix dernières réponses : « Solide » à partir de huit bonnes sur dix.`;
    return h('section', {class: 'block', id: 'savoir', 'aria-labelledby': 'sk'}, h('h2', {id: 'sk', text: 'Ce que tu sais faire'}), h('p', {text: intro || 'Encore quelques réponses et tes points forts apparaîtront.'}),
      h('ul', {class: 'skills'}, rows.map(({s, last, g}) => {
        const ok = last.filter(Boolean).length;
        const exs = cat.exercises.filter(e => e.skill === s.id && e.mastery_window != null), target = exs.map(e => [e.id, p.frontier[e.id]]).find(x => x[1] && x[1].level != null) || [exs[0].id, {level: 1}];
        return h('li', {class: 'skill', id: `s-${s.id}`}, h('div', {}, h('h3', {text: DS.SKILL[s.id] || s.label}), h('p', {text: last.length ? `${ok} bonne${ok > 1 ? 's' : ''} réponse${ok > 1 ? 's' : ''} sur ${last.length}` : 'Pas encore essayé'})),
          last.length ? viz.answerDots(last) : h('span'), h('span', {class: `level-word is-${g}`, text: viz.WORD[g]}), h('a', {class: 'btn', href: `${SESSION}?exercise=${encodeURIComponent(target[0])}&level=${target[1].level}`, 'aria-label': `S’entraîner : ${DS.SKILL[s.id]}`, text: 'S’entraîner'}));
      })));
  }

  /* Ce que DÉCLIC prévoit pour la prochaine question de chaque exercice (estimations du serveur, faites avant chaque réponse).
     En mots pour tout le monde ; les chiffres sont là pour qui les veut. */
  function reach(p) {
    const list = ((p.o08 && p.o08.upcoming) || []).filter(u => u.available && u.status === 'ok' && u.p != null).sort((a, b) => b.p - a.p);
    if (list.length < 2) return null;
    const word = v => v >= .7 ? 'tu devrais y arriver' : v >= .45 ? 'un bon défi' : 'encore ambitieux';
    return h('section', {class: 'block', 'aria-labelledby': 'reach'}, h('h2', {id: 'reach', text: 'À ta portée maintenant'}), h('p', {text: 'D’après tout ce que tu as déjà répondu, voici ce que DÉCLIC attend de ta prochaine tentative.'}),
      h('ul', {class: 'log'}, list.slice(0, 5).map(u => h('li', {}, h('a', {href: `${SESSION}?exercise=${encodeURIComponent(u.exercise)}&level=${u.level}`}, h('h3', {text: titleOf(u.exercise)}), h('span', {class: 'muted', text: word(u.p)}))))),
      h('details', {}, h('summary', {text: 'Voir les chiffres'}), h('p', {class: 'fine', text: `Chances de bonne réponse estimées : ${list.slice(0, 5).map(u => `${titleOf(u.exercise)} ${fmt.pct(u.p)}`).join(' ; ')}. C’est une estimation, pas une note, et elle ne change pas tes leçons.`})));
  }

  const TREND = {up: 'Le progrès est net.', flat: 'Ça se maintient.', down: 'Plus difficile en ce moment. Une révision t’aidera.'};
  function compare(t) {
    const rows = viz.sameLevel(t.attempts).compared.sort((a, b) => (b.last.r - b.first.r) - (a.last.r - a.first.r));
    if (!rows.length) return null;
    const line = (label, x) => h('div', {class: 'tn-row'}, h('span', {text: label}), viz.answerDots(x.list), h('strong', {text: `${x.r} sur ${x.n}`}));
    const item = c => h('li', {}, h('div', {}, h('h3', {text: titleOf(c.exercise)}), h('p', {class: 'muted', text: TREND[c.trend]})), h('div', {class: 'tn-rows'}, line('Au début', c.first), line('Maintenant', c.last)));
    return h('section', {class: 'block', id: 'comparer', 'aria-labelledby': 'cmp'}, h('h2', {id: 'cmp', text: 'Avant et maintenant'}), h('p', {text: 'Le même exercice, à la même étape : tes premières réponses et tes dernières.'}),
      h('ul', {class: 'then-now'}, rows.slice(0, 3).map(item)), rows.length > 3 ? h('details', {}, h('summary', {text: `Voir les ${rows.length - 3} autres`}), h('ul', {class: 'then-now'}, rows.slice(3).map(item))) : null, viz.dotsKey(false));
  }

  function mistakes(p) {
    const list = (p.recurring_errors || []).slice(0, 3);
    if (!list.length) return null;
    return h('section', {class: 'block', 'aria-labelledby': 'err'}, h('h2', {id: 'err', text: 'Ce qui revient souvent'}), h('ul', {class: 'log'}, list.map(e => h('li', {}, h('div', {}, h('div', {}, h('h3', {text: titleOf(e.exercise)}), h('p', {class: 'muted', text: `${DS.simple(e.error)}, ${e.count} fois récemment`})),
      h('a', {class: 'btn', href: `${SESSION}?exercise=${encodeURIComponent(e.exercise)}&level=${(p.frontier[e.exercise] || {}).level || 1}`, 'aria-label': `Retravailler : ${titleOf(e.exercise)}`, text: 'Retravailler'}))))));
  }

  function songs(shelf) {
    const played = shelf.songs.filter(s => DS.songState(s).best);
    return h('section', {class: 'block', id: 'morceaux', 'aria-labelledby': 'mo'}, h('h2', {id: 'mo', text: 'Tes morceaux'}), played.length ? h('p', {text: 'Ton meilleur essai pour chaque morceau.'}) : h('p', {text: 'Tu n’as pas encore joué de morceau. Commence par un air que tu connais.'}),
      played.length ? DS.songList(played) : h('a', {class: 'btn btn-primary', href: '/web/jouer.html', text: 'Choisir un morceau'}));
  }

  function sessions(p, t) {
    const all = p.sessions.filter(s => s.answered && s.status !== 'active').reverse(); if (!all.length) return null;
    const answers = new Map(); for (const a of t.attempts) { if (!answers.has(a.session)) answers.set(a.session, []); answers.get(a.session).push(a); }
    const row = s => { const mine = (answers.get(s.id) || []).filter(a => a.exercise !== 'hauteur-seuil'), ok = mine.filter(a => a.correct).length;
      return h('li', {}, h('a', {href: `${SESSION}?bilan=${encodeURIComponent(s.id)}`}, h('div', {}, h('h3', {text: `${fmt.KIND[s.kind]}, ${fmt.dateShort(s.created_at)}`}), h('p', {class: 'muted', text: mine.length ? `${ok} bonne${ok > 1 ? 's' : ''} réponse${ok > 1 ? 's' : ''} sur ${mine.length}` : 'Test de finesse d’oreille'})), mine.length ? viz.answerDots(mine.map(a => a.correct)) : null)); };
    const list = h('ul', {class: 'log'}, all.slice(0, 5).map(row)), more = all.length > 5 ? h('button', {type: 'button', class: 'btn', style: 'margin-top:16px', text: `Voir les ${all.length - 5} autres leçons`, onclick: () => { list.append(...all.slice(5).map(row)); more.remove(); }}) : null;
    return h('section', {class: 'block', id: 'seances', 'aria-labelledby': 'se'}, h('h2', {id: 'se', text: 'Tes dernières leçons'}), list, more);
  }

  const WHAT = {audio: 'Notes écrites depuis un enregistrement', piano: 'Tes mains au piano', guitar: 'Ton accord de guitare', posture: 'Ta posture'};
  function recordings(takes, solo, group) {
    const rows = [...takes.map(a => ({at: a.created_at, title: a.title, sub: WHAT[a.mode] || '', href: `/web/atelier.html?prise=${a.id}`})), ...solo.map(a => ({at: a.created_at, title: a.piece, sub: 'En rythme avec la partition', href: `/web/coordination.html?analyse=${encodeURIComponent(a.id)}`})),
      ...group.map(a => ({at: a.created_at, title: a.piece, sub: 'Jouer à plusieurs', href: `/web/ensemble.html?analyse=${encodeURIComponent(a.id)}`}))].sort((a, b) => a.at < b.at ? 1 : -1);
    if (!rows.length) return null;
    return h('section', {class: 'block', 'aria-labelledby': 'rec'}, h('h2', {id: 'rec', text: 'Tes enregistrements gardés'}), h('ul', {class: 'log'}, rows.slice(0, 12).map(r => h('li', {}, h('a', {href: r.href}, h('div', {}, h('h3', {text: r.title}), h('p', {class: 'muted', text: r.sub})), h('span', {class: 'fine', text: fmt.dateShort(r.at)}))))));
  }
})(window.DS);
