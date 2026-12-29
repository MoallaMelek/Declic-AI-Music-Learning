'use strict';
/* Prédiction : ta chance de réussir, dite simplement. Un exercice en grand et pourquoi ce chiffre, toutes les chances d'un coup
   d'œil, puis tes enregistrements. Le calcul et ses preuves sont au laboratoire (conseil.html), pas ici. */
(function (DS) {
  const {h, svg, icon, call, fmt, titleOf} = DS, {fan, word} = DS.foresee;
  const pc = p => `${Math.round(p * 100)} %`, count = (v, one, many) => `${v} ${v > 1 ? many : one}`, DEEP = .66;

  DS.boot({page: 'prediction', title: 'Prédiction', needsProfile: true, load});

  async function load(ctx) {
    const base = `/api/learn/learners/${encodeURIComponent(ctx.id)}`;
    const [d, takes] = await Promise.all([call(`${base}/prevision`, {timeout: 60000}), call(`${base}/bilans`).catch(() => [])]);
    if (ctx.stale()) return null;
    // Le bon défi : parmi ce qui est à ta portée aujourd'hui, ce qui n'est ni gagné d'avance ni hors d'atteinte.
    const open = d.grid.filter(g => g.now && g.p != null), start = [...open].sort((a, b) => Math.abs(a.p - .65) - Math.abs(b.p - .65))[0] || d.grid[0];
    const want = new URLSearchParams(location.search), asked = d.grid.find(g => g.exercise === want.get('exercise') && g.level === Number(want.get('level')));
    const listeners = [], choose = (g, scroll) => { listeners.forEach(f => f(g)); if (scroll) document.getElementById('scene').scrollIntoView({block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}); };
    const page = h('div', {class: 'page'}, h('header', {class: 'page-head'}, h('h1', {text: 'Et si on savait déjà ?'}), h('p', {text: 'DÉCLIC estime ta chance de réussir chaque exercice, d’après tes réponses. À toi de lui donner raison, ou tort.'})),
      scene(d, base, listeners, asked ? null : start), map(d, listeners, choose), takes.length ? recordings(takes) : null);
    choose(asked || start); return page;
  }

  // ---------------------------------------------------------------- un exercice, une chance, et pourquoi
  function scene(d, base, listeners, best) {
    const arc = fan(), title = h('h2'), level = h('p', {class: 'muted'}), says = h('p', {class: 'scene-word'}), go = h('a', {class: 'btn btn-primary btn-big', text: 'Essayer maintenant'}), tag = h('p', {class: 'scene-tag', text: 'Un bon défi pour toi aujourd’hui'}), list = h('ul', {class: 'senses reasons', 'aria-live': 'polite'});
    const threads = svg('svg', {viewBox: '0 0 160 320', class: 'threads', 'aria-hidden': 'true', preserveAspectRatio: 'none'}, ...[40, 120, 200, 280].map((y, i) => svg('path', {d: `M0 ${y}C90 ${y} 70 160 160 160`, class: `thread t${i}`})));
    const reason = (ic, name, line) => h('li', {}, icon(ic), h('div', {}, h('h3', {text: name}), h('p', {text: line}))); let turn = 0;
    listeners.push(async g => {
      const mine = ++turn, where = g.mastered ? 'Tu as déjà réussi cette étape.' : g.now ? 'C’est ton étape du moment.' : g.tried ? 'Tu y as déjà goûté, sans l’avoir encore réussie.' : 'Plus loin que ton étape du moment. Rien ne t’empêche d’essayer.';
      tag.hidden = g !== best; title.textContent = titleOf(g.exercise); level.textContent = `Niveau ${g.level}`; arc.set(g.p); says.textContent = g.p == null ? 'Je ne sais pas encore.' : `de chances de réussir. ${word(g.p)}.`; go.href = `/web/seance.html?exercise=${encodeURIComponent(g.exercise)}&level=${g.level}`;
      const rows = [g.recent ? reason('progress', 'Tes derniers essais', `${count(g.right, 'bonne réponse', 'bonnes réponses')} sur ${g.recent} à ce niveau.`) : reason('progress', 'Tes derniers essais', 'Aucun à ce niveau. L’estimation vient de tes autres exercices.'),
        reason('flag', 'Où tu en es', where), g.last_at ? reason('history', 'La dernière fois', `Tu y as joué ${fmt.ago(g.last_at)}.`) : null], more = h('li', {hidden: true});
      list.replaceChildren(...rows.filter(Boolean), more); threads.classList.remove('is-live'); void threads.getBoundingClientRect(); threads.classList.add('is-live');
      // Ce qui se passerait après cinq bonnes réponses : le vrai calcul, sur des réponses imaginées. Rien n'est enregistré.
      try { const r = await call(`${base}/prevision/et-si?exercise=${encodeURIComponent(g.exercise)}&level=${g.level}&suite=11111`, {timeout: 60000}), a = r.conseil[0], z = r.conseil[r.conseil.length - 1];
        if (mine === turn && z - a >= .02) { more.hidden = false; more.replaceChildren(...reason('foresee', 'Si tu t’entraînes', `Encore cinq bonnes réponses, et tu passes à ${pc(z)}.`).childNodes); } } catch (e) { /* la chance suffit */ }
    });
    return h('section', {class: 'on-stage stagebox scene', id: 'scene', 'aria-label': 'Ta chance de réussir'}, h('div', {class: 'scene-in'}, h('h2', {class: 'scene-sub', text: 'Pourquoi ce chiffre ?'}), list), threads, h('div', {class: 'scene-out'}, tag, title, level, arc.node, says, go));
  }

  // ---------------------------------------------------------------- toutes les chances d'un coup d'œil
  function map(d, listeners, choose) {
    const by = new Map(); for (const g of d.grid) { if (!by.has(g.exercise)) by.set(g.exercise, []); by.get(g.exercise).push(g); }
    const keys = new Map(), rows = [...by.values()].map(list => h('li', {}, h('div', {class: 'odds-name'}, h('h3', {text: titleOf(list[0].exercise)}), h('p', {class: 'fine', text: DS.SKILL[list[0].skill] || list[0].skill_label})),
      h('div', {class: 'odds-row'}, list.map(g => { const b = h('button', {type: 'button', class: `odd${g.p >= DEEP ? ' is-deep' : ''}${g.now ? ' is-now' : ''}`, style: `--m:${g.p == null ? 0 : Math.round(g.p < DEEP ? g.p * 84 : Math.min(100, 80 + (g.p - DEEP) * 62))}%`, onclick: () => choose(g, true)}, h('span', {class: 'sr-only', text: `${titleOf(g.exercise)} : `}), h('b', {text: g.p == null ? '?' : pc(g.p)}), h('small', {text: `niv. ${g.level}`}), h('span', {class: 'sr-only', text: `${g.mastered ? ', déjà réussi' : ''}${g.now ? ', c’est là que tu en es' : ''}`}), g.mastered ? icon('check') : null); keys.set(g, b); return b; }))));
    listeners.push(g => { for (const [k, b] of keys) b.setAttribute('aria-pressed', String(k === g)); });
    return h('section', {class: 'block', 'aria-labelledby': 'carte'}, h('h2', {id: 'carte', text: 'Toutes tes chances d’un coup d’œil'}), h('p', {text: 'Plus la touche est colorée, plus tu as de chances. Touche-en une pour la voir en grand.'}), h('ul', {class: 'odds-map'}, rows),
      h('div', {class: 'legend odds-key'}, h('span', {}, h('i', {class: 'k-now'}), 'là où tu en es'), h('span', {}, icon('check'), 'déjà réussi')), trust(d.replay));
  }
  // Une seule phrase pour savoir si l'on peut s'y fier : la tranche où l'élève a le plus répondu.
  function trust(r) {
    const b = r && r.n >= 50 && [...r.bands].sort((a, c) => c.n - a.n)[0]; if (!b) return null; const near = Math.abs(b.real - b.announced) <= .08;
    return h('p', {class: 'judge-say trust', text: near ? `Est-ce que ça tombe juste ? Quand DÉCLIC annonce ${pc(b.announced)}, tu réussis ${pc(b.real)} du temps.` : `Ça ne tombe pas toujours juste : quand DÉCLIC annonce ${pc(b.announced)}, tu réussis ${pc(b.real)} du temps.`});
  }

  // ---------------------------------------------------------------- tes enregistrements : une phrase et un lien
  function recordings(takes) {
    const say = r => { const c = r && r.conseil; return c && c.status === 'ok' ? c.words.fact : ((DS.foresee.FOCUS[((r || {}).focus || {}).code] || [''])[0]); };
    return h('section', {class: 'block', 'aria-labelledby': 'bilan'}, h('h2', {id: 'bilan', text: 'Tes enregistrements'}), h('ul', {class: 'log'}, takes.slice(0, 6).map(t => { const solo = t.kind === 'seul', name = t.piece.replace(/_/g, ' ');
      return h('li', {}, h('a', {href: solo ? `/web/coordination.html?analyse=${encodeURIComponent(t.id)}` : `/web/ensemble.html?analyse=${encodeURIComponent(t.id)}`}, h('div', {}, h('h3', {text: name}), h('p', {class: 'muted', text: solo ? say(t.report) : `Avec ${t.members.map(m => m.name).join(', ')}`})), h('span', {class: 'fine', text: fmt.dateShort(t.at)}))); })),
      h('div', {class: 'cluster', style: 'margin-top:22px'}, h('a', {class: 'btn', href: '/web/coordination.html', text: 'Jouer seul'}), h('a', {class: 'btn', href: '/web/ensemble.html', text: 'Jouer à plusieurs'})));
  }
})(window.DS);
