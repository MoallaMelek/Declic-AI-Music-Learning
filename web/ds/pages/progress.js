'use strict';
/* Mes progrès, en quatre vues : le chemin parcouru et ses étapes clés, ce que je sais faire, mes morceaux, l'historique. */
(function (DS) {
  const {h, api, call, fmt, titleOf} = DS, {viz} = DS;
  const SESSION = '/web/seance.html';
  const n = (v, one, many) => `${v} ${v > 1 ? many : one}`;

  DS.boot({page: 'progress', title: 'Progrès', needsProfile: true, load});

  async function load(ctx) {
    const base = encodeURIComponent(ctx.id);
    const [cat, p, t, shelf, takes, solo, group] = await Promise.all([api.catalog(), api.progress(ctx.id), api.timeline(ctx.id), call(`/api/morceaux/${base}`).catch(() => ({songs: [], recent: []})),
      call(`/api/atelier/${base}/history`).catch(() => []), api.takes(ctx.id).then(r => r.analyses, () => []), call(`/api/ensemble/learners/${base}/analyses`).then(r => r.analyses, () => [])]);
    if (ctx.stale()) return null;
    const head = h('header', {class: 'page-head'}, h('h1', {text: 'Tes progrès'}), h('p', {text: 'Ce que tu sais faire aujourd’hui et que tu ne savais pas faire hier.'}));
    if (!t.attempts.length && !shelf.recent.length) return h('div', {class: 'page'}, head, h('div', {class: 'empty'}, h('h2', {text: 'Tout commence ici'}), h('p', {text: 'Joue un morceau ou fais une première séance : tes progrès apparaîtront sur cette page.'}),
      h('a', {class: 'btn btn-primary', href: '/web/aujourdhui.html', text: 'Commencer'})), recordings(takes, solo, group));
    const base2 = viz.landmarks(t.attempts, p.mastery, shelf.recent), week = viz.week(t.attempts, shelf.recent), {dates} = base2;
    const tabs = [['chemin', 'Vue d’ensemble', () => [
      h('div', {class: 'facts'}, h('div', {}, h('b', {text: n(week.count, 'jour', 'jours')}), h('span', {text: `cette semaine. ${week.say}`}), week.node), gain(n(dates.steps.length, 'étape', 'étapes'), 'franchies aux exercices'), gain(n(dates.days.length, 'jour', 'jours'), 'de pratique en tout'), gain(fmt.num(dates.right.length, 0), 'bonnes réponses')),
      t.attempts.length ? h('section', {class: 'on-stage stagebox', 'aria-labelledby': 'climb'}, h('h2', {id: 'climb', text: 'Le chemin parcouru'}), h('p', {class: 'muted', text: 'Une note par jour de pratique. Plus elle est haute, plus tu as franchi d’étapes. En doré, les jours où tu en as franchi une. Touche-les, ou écoute le tout.'}), viz.climb(t.attempts, p.mastery, {last: 30})) : null,
      marks(base2), h('section', {class: 'block two', 'aria-labelledby': 'cal'}, h('div', {class: 'stack'}, h('h2', {id: 'cal', text: 'Douze semaines de musique'}), h('p', {class: 'muted', text: 'Chaque note est un jour. Pleine : tu as joué. Dorée : une grosse journée, trente réponses ou plus.'}), h('p', {text: `Ton objectif : trois jours par semaine. ${week.say}`})), viz.calendar(t.attempts, shelf.recent))]],
      ['savoir', 'Ce que tu sais faire', () => t.attempts.length ? [skills(cat, p, t), reach(p), curve(t, p), compare(t), mistakes(p)] : [h('div', {class: 'empty'}, h('p', {text: 'Fais une première leçon : tes points forts apparaîtront ici.'}), h('a', {class: 'btn btn-primary', href: '/web/pratiquer.html', text: 'Voir les exercices'}))]],
      ['morceaux', 'Tes morceaux', () => [songs(shelf)]], ['seances', 'Historique', () => [sessions(p, t), recordings(takes, solo, group) || (p.sessions.length ? null : h('p', {class: 'muted', text: 'Rien à relire pour l’instant.'}))]]];
    return h('div', {class: 'page'}, head, tabbed(tabs));
  }
  // Une vue à la fois ; l'adresse garde celle qui est ouverte (les anciens liens #comparer, #savoir… continuent de marcher).
  function tabbed(tabs) {
    const ALIAS = {comparer: 'savoir', 'rec': 'seances'}, bar = h('div', {class: 'tabs', role: 'tablist', 'aria-label': 'Mes progrès'}), panels = tabs.map(([id, , build]) => h('div', {role: 'tabpanel', id: `vue-${id}`, 'aria-labelledby': `onglet-${id}`, hidden: true}, h('div', {'data-build': id})));
    const built = new Set();
    function open(id, focus) {
      const k = Math.max(0, tabs.findIndex(t => t[0] === id)); if (!built.has(k)) { built.add(k); panels[k].replaceChildren(...tabs[k][2]().filter(Boolean)); }
      panels.forEach((q, i) => { q.hidden = i !== k; }); [...bar.children].forEach((b, i) => { b.setAttribute('aria-selected', String(i === k)); b.tabIndex = i === k ? 0 : -1; }); if (focus) bar.children[k].focus();
    }
    tabs.forEach(([id, label], i) => bar.append(h('button', {type: 'button', role: 'tab', id: `onglet-${id}`, 'aria-controls': `vue-${id}`, text: label, onclick: () => { open(id); history.replaceState(null, '', `#${id}`); }, onkeydown: e => { const d = {ArrowRight: 1, ArrowLeft: -1}[e.key]; if (d) { e.preventDefault(); const to = tabs[(i + d + tabs.length) % tabs.length][0]; open(to, true); history.replaceState(null, '', `#${to}`); } }})));
    const follow = () => { const want = location.hash.slice(1), id = want.startsWith('s-') ? 'savoir' : ALIAS[want] || want; open(id); if (want && want !== id) setTimeout(() => document.getElementById(want)?.scrollIntoView(), 0); };
    addEventListener('hashchange', follow); follow();
    return h('div', {}, bar, panels);
  }
  function marks({got, next}) {
    if (!got.length) return null;
    const last = got.slice(-6);
    return h('section', {class: 'block', 'aria-labelledby': 'marks'}, h('h2', {id: 'marks', text: 'Tes étapes clés'}),
      h('ol', {class: 'marks'}, last.map(m => h('li', {}, h('i', {'aria-hidden': 'true'}), h('strong', {text: m.text}), h('small', {text: fmt.dateShort(m.at)})))),
      next.length ? h('div', {class: 'nexts'}, next.slice(0, 3).map(m => h('div', {}, h('strong', {text: m.text}), h('span', {class: 'gauge', 'aria-hidden': 'true'}, h('i', {class: 'is-su', style: `width:${m.have / m.want * 100}%`})), h('small', {text: `${m.have} sur ${m.want} pour l’instant`})))) : null,
      got.length > 6 ? h('details', {}, h('summary', {text: `Voir les ${got.length - 6} premières`}), h('ul', {class: 'log'}, got.slice(0, -6).reverse().map(m => h('li', {}, h('div', {}, h('h3', {text: m.text}), h('span', {class: 'fine', text: fmt.dateShort(m.at)})))))) : null);
  }
  function curve(t, p) {
    const node = viz.accuracy(t.attempts, p.mastery); if (!node) return null;
    return h('section', {class: 'block', 'aria-labelledby': 'acc'}, h('h2', {id: 'acc', text: 'Ta justesse, jour après jour'}), h('p', {text: 'Quand tu passes à une étape plus difficile, la courbe peut redescendre : c’est normal.'}), node);
  }
  const gain = (v, text) => h('div', {}, h('b', {text: v}), h('span', {text}));

  function skills(cat, p, t) {
    const order = {solide: 0, milieu: 1, renforcer: 2, inconnu: 3};
    const rows = p.skills.map(s => { const last = t.attempts.filter(a => DS.SKILL_OF[a.exercise] === s.id && a.exercise !== 'hauteur-seuil').slice(-10).map(a => a.correct); return {s, last, g: viz.skillWord(last)}; }).sort((a, b) => order[a.g] - order[b.g]);
    const good = rows.filter(r => r.g === 'solide').length;
    const intro = `${good ? `Déjà ${n(good, 'point solide', 'points solides')}. ` : ''}D’après tes dix dernières réponses : « Solide » à partir de huit bonnes sur dix.`;
    const target = r => { const exs = cat.exercises.filter(e => e.skill === r.s.id && e.mastery_window != null), x = exs.map(e => [e.id, p.frontier[e.id]]).find(q => q[1] && q[1].level != null) || [exs[0].id, {level: 1}]; return `${SESSION}?exercise=${encodeURIComponent(x[0])}&level=${x[1].level}`; };
    return h('section', {'aria-labelledby': 'sk'}, h('h2', {id: 'sk', text: 'Ton clavier'}), h('p', {class: 'muted sect-say', text: `Une touche par savoir-faire. ${intro} Touche-les pour voir le détail.`}), viz.skillKeys(rows, target),
      h('details', {}, h('summary', {text: 'Voir la liste'}), h('ul', {class: 'skills'}, rows.map(r => { const ok = r.last.filter(Boolean).length;
        return h('li', {class: 'skill', id: `s-${r.s.id}`}, h('div', {}, h('h3', {text: DS.SKILL[r.s.id] || r.s.label}), h('p', {text: r.last.length ? `${ok} bonne${ok > 1 ? 's' : ''} réponse${ok > 1 ? 's' : ''} sur ${r.last.length}` : 'Pas encore essayé'})),
          r.last.length ? viz.answerDots(r.last) : h('span'), h('span', {class: `level-word is-${r.g}`, text: viz.WORD[r.g]}), h('a', {class: 'btn', href: target(r), 'aria-label': `S’entraîner : ${DS.SKILL[r.s.id]}`, text: 'S’entraîner'})); }))));
  }

  /* Ce que DÉCLIC prévoit pour la prochaine question de chaque exercice (estimations du serveur, faites avant chaque réponse).
     En mots pour tout le monde ; les chiffres sont là pour qui les veut. */
  function reach(p) {
    const list = ((p.o08 && p.o08.upcoming) || []).filter(u => u.available && u.status === 'ok' && u.p != null).sort((a, b) => b.p - a.p);
    if (list.length < 2) return null;
    const word = v => v >= .7 ? 'Tu devrais y arriver' : v >= .45 ? 'Un bon défi' : 'Encore ambitieux';
    return h('section', {class: 'block', 'aria-labelledby': 'reach'}, h('h2', {id: 'reach', text: 'À ta portée maintenant'}), h('p', {text: 'D’après tout ce que tu as déjà répondu, voici ce que DÉCLIC attend de ta prochaine tentative.'}),
      h('ul', {class: 'log'}, list.slice(0, 5).map(u => h('li', {}, h('div', {}, h('div', {}, h('h3', {text: titleOf(u.exercise)}), h('p', {class: 'muted', text: word(u.p)})), h('a', {class: 'btn', href: `${SESSION}?exercise=${encodeURIComponent(u.exercise)}&level=${u.level}`, 'aria-label': `Essayer : ${titleOf(u.exercise)}`, text: 'Essayer'}))))),
      h('details', {}, h('summary', {text: 'Voir les chiffres'}), h('p', {class: 'fine', text: `Chances de bonne réponse estimées : ${list.slice(0, 5).map(u => `${titleOf(u.exercise)} ${fmt.pct(u.p)}`).join(' ; ')}. C’est l’estimation du modèle de référence, une formule et pas un réseau de neurones. Ce n’est pas une note, et elle ne change pas tes leçons.`})), h('p', {style: 'margin-top:18px'}, h('a', {href: '/web/prediction.html', text: 'Voir toutes tes chances, et ce qu’en dit le réseau'})));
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
    const list = h('ul', {class: 'log'}), more = h('div', {style: 'margin-top:16px'}), kinds = [['', 'Tout'], ['seance', 'Leçons du jour'], ['ciblee', 'Exercices choisis'], ['evaluation', 'Bilans']].filter(([k]) => !k || all.some(s => s.kind === k));
    const chips = h('div', {class: 'chips', role: 'group', 'aria-label': 'Trier les leçons', style: 'margin-bottom:16px'}, kinds.map(([k, t]) => h('button', {type: 'button', class: 'chip', 'data-k': k, text: t, onclick: () => show(k)})));
    function show(k) {
      [...chips.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === k))); const some = all.filter(s => !k || s.kind === k); list.replaceChildren(...some.slice(0, 5).map(row));
      more.replaceChildren(some.length > 5 ? h('button', {type: 'button', class: 'btn', text: some.length === 6 ? 'Voir la dernière' : `Voir les ${some.length - 5} autres`, onclick: () => { list.append(...some.slice(5).map(row)); more.replaceChildren(); }}) : '');
    }
    show('');
    return h('section', {class: 'block', id: 'seances', 'aria-labelledby': 'se'}, h('h2', {id: 'se', text: 'Tes dernières leçons'}), kinds.length > 2 ? chips : null, list, more);
  }

  const WHAT = {audio: 'Notes écrites depuis un enregistrement', piano: 'Tes mains au piano', guitar: 'Ton accord de guitare', posture: 'Ta posture'};
  function recordings(takes, solo, group) {
    const rows = [...takes.map(a => ({at: a.created_at, title: a.title, sub: WHAT[a.mode] || '', href: `/web/atelier.html?prise=${a.id}`})), ...solo.map(a => ({at: a.created_at, title: a.piece, sub: 'En rythme avec la partition', href: `/web/coordination.html?analyse=${encodeURIComponent(a.id)}`})),
      ...group.map(a => ({at: a.created_at, title: a.piece, sub: 'Jouer à plusieurs', href: `/web/ensemble.html?analyse=${encodeURIComponent(a.id)}`}))].sort((a, b) => a.at < b.at ? 1 : -1);
    if (!rows.length) return null;
    return h('section', {class: 'block', 'aria-labelledby': 'rec'}, h('h2', {id: 'rec', text: 'Tes enregistrements gardés'}), h('ul', {class: 'log'}, rows.slice(0, 12).map(r => h('li', {}, h('a', {href: r.href}, h('div', {}, h('h3', {text: r.title}), h('p', {class: 'muted', text: r.sub})), h('span', {class: 'fine', text: fmt.dateShort(r.at)}))))));
  }
})(window.DS);
