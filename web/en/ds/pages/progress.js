'use strict';
/* Mes progrès, en quatre vues : le chemin parcouru et ses étapes clés, ce que je sais faire, mes morceaux, l'historique. */
(function (DS) {
  const {h, api, call, fmt, titleOf} = DS, {viz} = DS;
  const SESSION = '/web/seance.html';
  const n = (v, one, many) => `${v} ${v === 1 ? one : many}`;

  DS.boot({page: 'progress', title: 'Progress', needsProfile: true, load});

  async function load(ctx) {
    const base = encodeURIComponent(ctx.id);
    const [cat, p, t, shelf, takes, solo, group] = await Promise.all([api.catalog(), api.progress(ctx.id), api.timeline(ctx.id), call(`/api/morceaux/${base}`).catch(() => ({songs: [], recent: []})),
      call(`/api/atelier/${base}/history`).catch(() => []), api.takes(ctx.id).then(r => r.analyses, () => []), call(`/api/ensemble/learners/${base}/analyses`).then(r => r.analyses, () => [])]);
    if (ctx.stale()) return null;
    const head = h('header', {class: 'page-head'}, h('h1', {text: 'Your progress'}), h('p', {text: 'What you can do today that you couldn’t do yesterday.'}));
    if (!t.attempts.length && !shelf.recent.length) return h('div', {class: 'page'}, head, h('div', {class: 'empty'}, h('h2', {text: 'It all starts here'}), h('p', {text: 'Play a piece or do a first session: your progress will appear on this page.'}),
      h('a', {class: 'btn btn-primary', href: '/web/aujourdhui.html', text: 'Start'})), recordings(takes, solo, group));
    const base2 = viz.landmarks(t.attempts, p.mastery, shelf.recent), week = viz.week(t.attempts, shelf.recent), {dates} = base2;
    const tabs = [['chemin', 'Overview', () => [
      h('div', {class: 'facts'}, h('div', {}, h('b', {text: n(week.count, 'day', 'days')}), h('span', {text: `this week. ${week.say}`}), week.node), gain(n(dates.steps.length, 'step', 'steps'), 'cleared in the exercises'), gain(n(dates.days.length, 'day', 'days'), 'of practice in all'), gain(fmt.num(dates.right.length, 0), 'right answers')),
      t.attempts.length ? h('section', {class: 'on-stage stagebox', 'aria-labelledby': 'climb'}, h('h2', {id: 'climb', text: 'How far you’ve come'}), h('p', {class: 'muted', text: 'One note per day of practice. The higher it sits, the more steps you’ve cleared. In gold, the days you cleared one. Touch them, or listen to it all.'}), viz.climb(t.attempts, p.mastery, {last: 30})) : null,
      marks(base2), h('section', {class: 'block two', 'aria-labelledby': 'cal'}, h('div', {class: 'stack'}, h('h2', {id: 'cal', text: 'Twelve weeks of music'}), h('p', {class: 'muted', text: 'Each note is a day. Filled: you played. Gold: a big day, thirty answers or more.'}), h('p', {text: `Your goal: three days a week. ${week.say}`})), viz.calendar(t.attempts, shelf.recent))]],
      ['savoir', 'What you can do', () => t.attempts.length ? [skills(cat, p, t), reach(ctx), curve(t, p), compare(t), mistakes(p)] : [h('div', {class: 'empty'}, h('p', {text: 'Do a first lesson: your strengths will appear here.'}), h('a', {class: 'btn btn-primary', href: '/web/pratiquer.html', text: 'See the exercises'}))]],
      ['morceaux', 'Your pieces', () => [songs(shelf)]], ['seances', 'History', () => [sessions(p, t), recordings(takes, solo, group) || (p.sessions.length ? null : h('p', {class: 'muted', text: 'Nothing to look back on yet.'}))]]];
    return h('div', {class: 'page'}, head, tabbed(tabs));
  }
  // Une vue à la fois ; l'adresse garde celle qui est ouverte (les anciens liens #comparer, #savoir… continuent de marcher).
  function tabbed(tabs) {
    const ALIAS = {comparer: 'savoir', 'rec': 'seances'}, bar = h('div', {class: 'tabs', role: 'tablist', 'aria-label': 'My progress'}), panels = tabs.map(([id, , build]) => h('div', {role: 'tabpanel', id: `vue-${id}`, 'aria-labelledby': `onglet-${id}`, hidden: true}, h('div', {'data-build': id})));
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
    return h('section', {class: 'block', 'aria-labelledby': 'marks'}, h('h2', {id: 'marks', text: 'Your milestones'}),
      h('ol', {class: 'marks'}, last.map(m => h('li', {}, h('i', {'aria-hidden': 'true'}), h('strong', {text: m.text}), h('small', {text: fmt.dateShort(m.at)})))),
      next.length ? h('div', {class: 'nexts'}, next.slice(0, 3).map(m => h('div', {}, h('strong', {text: m.text}), h('span', {class: 'gauge', 'aria-hidden': 'true'}, h('i', {class: 'is-su', style: `width:${m.have / m.want * 100}%`})), h('small', {text: `${m.have} of ${m.want} so far`})))) : null,
      got.length > 6 ? h('details', {}, h('summary', {text: `See the first ${got.length - 6}`}), h('ul', {class: 'log'}, got.slice(0, -6).reverse().map(m => h('li', {}, h('div', {}, h('h3', {text: m.text}), h('span', {class: 'fine', text: fmt.dateShort(m.at)})))))) : null);
  }
  function curve(t, p) {
    const node = viz.accuracy(t.attempts, p.mastery); if (!node) return null;
    return h('section', {class: 'block', 'aria-labelledby': 'acc'}, h('h2', {id: 'acc', text: 'Your accuracy, day after day'}), h('p', {text: 'When you move to a harder step, the curve can dip: that’s normal.'}), node);
  }
  const gain = (v, text) => h('div', {}, h('b', {text: v}), h('span', {text}));

  function skills(cat, p, t) {
    const order = {solide: 0, milieu: 1, renforcer: 2, inconnu: 3};
    const rows = p.skills.map(s => { const last = t.attempts.filter(a => DS.SKILL_OF[a.exercise] === s.id && a.exercise !== 'hauteur-seuil').slice(-10).map(a => a.correct); return {s, last, g: viz.skillWord(last)}; }).sort((a, b) => order[a.g] - order[b.g]);
    const good = rows.filter(r => r.g === 'solide').length;
    const intro = `${good ? `Already ${n(good, 'strength', 'strengths')}. ` : ''}From your last ten answers: “Solid” means at least eight out of ten.`;
    const target = r => { const exs = cat.exercises.filter(e => e.skill === r.s.id && e.mastery_window != null), x = exs.map(e => [e.id, p.frontier[e.id]]).find(q => q[1] && q[1].level != null) || [exs[0].id, {level: 1}]; return `${SESSION}?exercise=${encodeURIComponent(x[0])}&level=${x[1].level}`; };
    return h('section', {'aria-labelledby': 'sk'}, h('h2', {id: 'sk', text: 'Your keyboard'}), h('p', {class: 'muted sect-say', text: `One key per skill. ${intro} Touch them for details.`}), viz.skillKeys(rows, target),
      h('details', {}, h('summary', {text: 'See the list'}), h('ul', {class: 'skills'}, rows.map(r => { const ok = r.last.filter(Boolean).length;
        return h('li', {class: 'skill', id: `s-${r.s.id}`}, h('div', {}, h('h3', {text: DS.SKILL[r.s.id] || r.s.label}), h('p', {text: r.last.length ? `${ok} right answer${ok === 1 ? '' : 's'} out of ${r.last.length}` : 'Not tried yet'})),
          r.last.length ? viz.answerDots(r.last) : h('span'), h('span', {class: `level-word is-${r.g}`, text: viz.WORD[r.g]}), h('a', {class: 'btn', href: target(r), 'aria-label': `Practice: ${DS.SKILL[r.s.id]}`, text: 'Practice'})); }))));
  }

  /* Ce qui est à portée aujourd'hui, en mots : la même estimation que la page Prédiction, chargée après le reste. */
  function reach(ctx) {
    const slot = h('section', {class: 'block', hidden: true, 'aria-labelledby': 'reach'}), word = v => v >= .7 ? 'You should be able to do it' : v >= .45 ? 'A good challenge' : 'Still ambitious';
    call(`/api/learn/learners/${encodeURIComponent(ctx.id)}/prevision`, {timeout: 60000}).then(d => { const list = d.grid.filter(g => g.now && g.p != null).sort((a, b) => b.p - a.p); if (list.length < 2 || ctx.stale()) return; slot.hidden = false;
      slot.replaceChildren(h('h2', {id: 'reach', text: 'Within reach now'}), h('p', {text: 'Based on everything you’ve already answered.'}), h('ul', {class: 'log'}, list.slice(0, 5).map(g => h('li', {}, h('div', {}, h('div', {}, h('h3', {text: titleOf(g.exercise)}), h('p', {class: 'muted', text: word(g.p)})), h('a', {class: 'btn', href: `${SESSION}?exercise=${encodeURIComponent(g.exercise)}&level=${g.level}`, 'aria-label': `Try: ${titleOf(g.exercise)}`, text: 'Try'}))))),
        h('p', {style: 'margin-top:18px'}, h('a', {href: '/web/prediction.html', text: 'See all your chances'}))); }).catch(() => {}); return slot;
  }

  const TREND = {up: 'Clear progress.', flat: 'Holding steady.', down: 'Harder at the moment. A review will help.'};
  function compare(t) {
    const rows = viz.sameLevel(t.attempts).compared.sort((a, b) => (b.last.r - b.first.r) - (a.last.r - a.first.r));
    if (!rows.length) return null;
    const line = (label, x) => h('div', {class: 'tn-row'}, h('span', {text: label}), viz.answerDots(x.list), h('strong', {text: `${x.r} of ${x.n}`}));
    const item = c => h('li', {}, h('div', {}, h('h3', {text: titleOf(c.exercise)}), h('p', {class: 'muted', text: TREND[c.trend]})), h('div', {class: 'tn-rows'}, line('At first', c.first), line('Now', c.last)));
    return h('section', {class: 'block', id: 'comparer', 'aria-labelledby': 'cmp'}, h('h2', {id: 'cmp', text: 'Before and now'}), h('p', {text: 'The same exercise, at the same step: your first answers and your latest.'}),
      h('ul', {class: 'then-now'}, rows.slice(0, 3).map(item)), rows.length > 3 ? h('details', {}, h('summary', {text: `See the ${rows.length - 3} others`}), h('ul', {class: 'then-now'}, rows.slice(3).map(item))) : null, viz.dotsKey(false));
  }

  function mistakes(p) {
    const list = (p.recurring_errors || []).slice(0, 3);
    if (!list.length) return null;
    return h('section', {class: 'block', 'aria-labelledby': 'err'}, h('h2', {id: 'err', text: 'What often comes back'}), h('ul', {class: 'log'}, list.map(e => h('li', {}, h('div', {}, h('div', {}, h('h3', {text: titleOf(e.exercise)}), h('p', {class: 'muted', text: `${DS.simple(e.error)}, ${e.count} times recently`})),
      h('a', {class: 'btn', href: `${SESSION}?exercise=${encodeURIComponent(e.exercise)}&level=${(p.frontier[e.exercise] || {}).level || 1}`, 'aria-label': `Work on it again: ${titleOf(e.exercise)}`, text: 'Work on it again'}))))));
  }

  function songs(shelf) {
    const played = shelf.songs.filter(s => DS.songState(s).best);
    return h('section', {class: 'block', id: 'morceaux', 'aria-labelledby': 'mo'}, h('h2', {id: 'mo', text: 'Your pieces'}), played.length ? h('p', {text: 'Your best try for each piece.'}) : h('p', {text: 'You haven’t played a piece yet. Start with a tune you know.'}),
      played.length ? DS.songList(played) : h('a', {class: 'btn btn-primary', href: '/web/jouer.html', text: 'Choose a piece'}));
  }

  function sessions(p, t) {
    const all = p.sessions.filter(s => s.answered && s.status !== 'active').reverse(); if (!all.length) return null;
    const answers = new Map(); for (const a of t.attempts) { if (!answers.has(a.session)) answers.set(a.session, []); answers.get(a.session).push(a); }
    const row = s => { const mine = (answers.get(s.id) || []).filter(a => a.exercise !== 'hauteur-seuil'), ok = mine.filter(a => a.correct).length;
      return h('li', {}, h('a', {href: `${SESSION}?bilan=${encodeURIComponent(s.id)}`}, h('div', {}, h('h3', {text: `${fmt.KIND[s.kind]}, ${fmt.dateShort(s.created_at)}`}), h('p', {class: 'muted', text: mine.length ? `${ok} right answer${ok === 1 ? '' : 's'} out of ${mine.length}` : 'Sharp-ear test'})), mine.length ? viz.answerDots(mine.map(a => a.correct)) : null)); };
    const list = h('ul', {class: 'log'}), more = h('div', {style: 'margin-top:16px'}), kinds = [['', 'All'], ['seance', 'Daily lessons'], ['ciblee', 'Chosen exercises'], ['evaluation', 'Check-ups']].filter(([k]) => !k || all.some(s => s.kind === k));
    const chips = h('div', {class: 'chips', role: 'group', 'aria-label': 'Sort the lessons', style: 'margin-bottom:16px'}, kinds.map(([k, t]) => h('button', {type: 'button', class: 'chip', 'data-k': k, text: t, onclick: () => show(k)})));
    function show(k) {
      [...chips.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === k))); const some = all.filter(s => !k || s.kind === k); list.replaceChildren(...some.slice(0, 5).map(row));
      more.replaceChildren(some.length > 5 ? h('button', {type: 'button', class: 'btn', text: some.length === 6 ? 'See the latest one' : `See the ${some.length - 5} others`, onclick: () => { list.append(...some.slice(5).map(row)); more.replaceChildren(); }}) : '');
    }
    show('');
    return h('section', {class: 'block', id: 'seances', 'aria-labelledby': 'se'}, h('h2', {id: 'se', text: 'Your latest lessons'}), kinds.length > 2 ? chips : null, list, more);
  }

  const WHAT = {audio: 'Notes written from a recording', piano: 'Your hands at the piano', guitar: 'Your guitar chord', posture: 'Your posture'};
  function recordings(takes, solo, group) {
    const rows = [...takes.map(a => ({at: a.created_at, title: a.title, sub: WHAT[a.mode] || '', href: `/web/atelier.html?prise=${a.id}`})), ...solo.map(a => ({at: a.created_at, title: a.piece, sub: 'In time with the score', href: `/web/coordination.html?analyse=${encodeURIComponent(a.id)}`})),
      ...group.map(a => ({at: a.created_at, title: a.piece, sub: 'Play together', href: `/web/ensemble.html?analyse=${encodeURIComponent(a.id)}`}))].sort((a, b) => a.at < b.at ? 1 : -1);
    if (!rows.length) return null;
    return h('section', {class: 'block', 'aria-labelledby': 'rec'}, h('h2', {id: 'rec', text: 'Your saved recordings'}), h('ul', {class: 'log'}, rows.slice(0, 12).map(r => h('li', {}, h('a', {href: r.href}, h('div', {}, h('h3', {text: r.title}), h('p', {class: 'muted', text: r.sub})), h('span', {class: 'fine', text: fmt.dateShort(r.at)}))))));
  }
})(window.DS);
