'use strict';
/* Prédiction : ce que le réseau MultimodalGRU attend de toi, exercice par exercice. On peut lui cacher quelque chose, imaginer
   ses prochaines réponses, vérifier s'il devine juste, puis lire le bilan croisé. Tout est recalculé par le vrai réseau. */
(function (DS) {
  const {h, svg, svgText, icon, call, fmt, titleOf} = DS, {fan, cross, word} = DS.foresee, piano = DS.notes.piano;
  const pc = p => `${Math.round(p * 100)} %`, count = (v, one, many) => `${v} ${v > 1 ? many : one}`, GAP = .25, DEEP = .66;

  DS.boot({page: 'prediction', title: 'Prédiction', needsProfile: true, load});

  async function load(ctx) {
    const base = `/api/learn/learners/${encodeURIComponent(ctx.id)}`;
    const [d, takes, team] = await Promise.all([call(`${base}/prevision`, {timeout: 60000}), call(`${base}/bilans`).catch(() => []), call('/api/learn/equipe').catch(() => [])]);
    if (ctx.stale()) return null;
    // Le bon défi : parmi ce qui est à ta portée aujourd'hui, ce qui n'est ni gagné d'avance ni hors d'atteinte.
    const open = d.grid.filter(g => g.now && g.p != null), start = [...open].sort((a, b) => Math.abs(a.p - .65) - Math.abs(b.p - .65))[0] || d.grid[0];
    const want = new URLSearchParams(location.search), asked = d.grid.find(g => g.exercise === want.get('exercise') && g.level === Number(want.get('level')));
    const state = {answers: d.heard.answers, pick: asked || start, open, listeners: []}, choose = state.choose = (g, scroll) => { state.pick = g; state.listeners.forEach(f => f(g)); if (scroll) document.getElementById('scene').scrollIntoView({block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}); };
    const page = h('div', {class: 'page'}, h('header', {class: 'page-head'}, h('h1', {text: 'Et si on savait déjà ?'}), h('p', {text: 'Avant chaque question, un réseau de neurones expérimental estime ta chance de réussir. Regarde ce qu’il prévoit, essaie de le faire changer d’avis, et vois s’il a raison.'})),
      scene(d, state, base, !asked), whatIf(state, base), map(d, state, choose), judge(d), bilans(takes, state), orchestra(team));
    choose(state.pick); return page;
  }

  // ---------------------------------------------------------------- la scène : une question, une chance, ce qu'il sait
  function scene(d, state, base, suggested) {
    const arc = fan(), title = h('h2'), tag = h('p', {class: 'muted'}), says = h('p', {class: 'scene-word'}), other = h('p', {class: 'fine'}), go = h('a', {class: 'btn btn-primary btn-big', text: 'Vérifier maintenant'}), note = h('p', {class: 'sense-say', role: 'status'});
    const heard = d.heard, days = heard.last_answer ? Math.floor((Date.now() - new Date(heard.last_answer)) / 864e5) : null, coord = heard.coordination || {}, off = {history: false, coordination: false};
    const threads = svg('svg', {viewBox: '0 0 160 320', class: 'threads', 'aria-hidden': 'true', preserveAspectRatio: 'none'}, ...[40, 120, 200, 280].map((y, i) => svg('path', {d: `M0 ${y}C90 ${y} 70 160 160 160`, class: `thread t${i}`})));
    const first = suggested ? state.pick : null, best = h('p', {class: 'scene-tag', text: 'Un bon défi pour toi aujourd’hui'});
    let seen = null, turn = 0;
    const sense = (i, key, ic, name, line, on) => {
      const flip = key && on ? h('button', {type: 'button', role: 'switch', class: 'flip', 'aria-checked': 'true', 'aria-label': `${name} : pris en compte`, onclick: () => { off[key] = !off[key]; flip.setAttribute('aria-checked', String(!off[key])); li.classList.toggle('is-off', off[key]); threads.children[i].classList.toggle('is-off', off[key]); show(); }}, h('i', {'aria-hidden': 'true'})) : null;
      const li = h('li', {class: on ? null : 'is-off'}, icon(ic), h('div', {}, h('h3', {text: name}), h('p', {text: line})), flip); if (!on) threads.children[i].classList.add('is-off'); return li;
    };
    const list = h('ul', {class: 'senses'},
      sense(0, 'history', 'progress', 'Ton parcours', heard.answers ? `${count(heard.answers, 'réponse', 'réponses')} à tes exercices.` : 'Il ne te connaît pas encore.', heard.answers > 0),
      sense(1, null, 'history', 'Le temps', days == null ? 'Il compte les jours entre tes réponses.' : days < 1 ? 'Tu as joué aujourd’hui.' : `${count(days, 'jour', 'jours')} depuis ta dernière réponse.`, days != null),
      sense(2, 'coordination', 'rhythm', 'Ton jeu enregistré', coord.available ? `Ta prise ${fmt.ago(heard.recording)}.` : heard.recording ? `Ta prise du ${fmt.dateShort(heard.recording)} est trop ancienne ou trop loin de ce qu’il sait lire.` : 'Enregistre-toi avec une partition : il en tiendra compte.', Boolean(coord.available)),
      sense(3, null, 'ear', 'La question', 'Il l’écoute au moment où elle est tirée, juste avant toi.', false));
    function show() {
      const g = state.pick; let p = g.p, text = '';
      if (seen && seen.key === `${g.exercise}@${g.level}`) { if (off.history && seen.without.history != null) { p = seen.without.history; text = `S’il ne te connaissait pas, il dirait ${pc(p)} au lieu de ${pc(g.p)}.`; } else if (off.coordination && seen.without.coordination != null) { p = seen.without.coordination; text = Math.abs(p - g.p) < .005 ? 'Sans ta prise, il dirait la même chose.' : `Sans ta prise, il dirait ${pc(p)} au lieu de ${pc(g.p)}.`; } }
      else if (off.history || off.coordination) text = 'Il recalcule…';
      arc.set(p); says.textContent = p == null ? 'Il ne connaît pas cette question.' : `de chances de réussir. ${word(p)}.`; note.textContent = text;
    }
    state.listeners.push(async g => {
      best.hidden = g !== first; title.textContent = titleOf(g.exercise); tag.textContent = `Niveau ${g.level}`; threads.classList.remove('is-live'); void threads.getBoundingClientRect(); threads.classList.add('is-live'); go.href = `/web/seance.html?exercise=${encodeURIComponent(g.exercise)}&level=${g.level}`;
      other.textContent = g.formula == null ? 'Tu as trop peu répondu ici pour un second avis : seul le réseau ose une réponse.' : Math.abs(g.formula - g.p) >= GAP ? `La formule de référence n’est pas d’accord : elle dit ${pc(g.formula)}. À toi de les départager.` : `La formule de référence dit ${pc(g.formula)} : ils sont à peu près d’accord.`;
      show(); const mine = ++turn; try { const r = await call(`${base}/prevision/regards?exercise=${encodeURIComponent(g.exercise)}&level=${g.level}`, {timeout: 60000}); if (mine !== turn) return; seen = {...r, key: `${g.exercise}@${g.level}`}; show(); } catch (e) { /* la chance reste affichée */ }
    });
    return h('section', {class: 'on-stage stagebox scene', id: 'scene', 'aria-label': 'Ta chance de réussir'},
      h('div', {class: 'scene-in'}, h('h2', {class: 'scene-sub', text: 'Ce qu’il prend en compte'}), h('p', {class: 'muted', text: 'Cache-lui quelque chose : il refait son calcul.'}), list, note), threads,
      h('div', {class: 'scene-out'}, best, title, tag, arc.node, says, other, go));
  }

  // ---------------------------------------------------------------- et si : de vraies réponses du réseau à des réponses imaginées
  function whatIf(state, base) {
    let run = '', turn = 0; const LIMIT = 12, chart = h('div', {class: 'if-chart'}), say = h('p', {class: 'if-say', role: 'status'}), nudge = h('p'), name = h('span'), days = h('input', {type: 'range', min: 0, max: 60, step: 5, value: 0, id: 'if-days', oninput: () => { read.textContent = Number(days.value) ? `dans ${days.value} jours` : 'aujourd’hui'; }, onchange: () => ask()}), read = h('output', {for: 'if-days', text: 'aujourd’hui'});
    const add = c => { if (run.length < LIMIT) { run += c; piano.note(c === '1' ? 60 + [0, 2, 4, 5, 7, 9, 11, 12][run.length % 8] : 49, .35); ask(); } };
    const yes = h('button', {type: 'button', class: 'if-key is-yes', onclick: () => add('1')}, icon('check'), 'Je réussis'), no = h('button', {type: 'button', class: 'if-key is-no', onclick: () => add('0')}, icon('close'), 'Je me trompe'), clear = h('button', {type: 'button', class: 'btn', text: 'Tout effacer', onclick: () => { run = ''; days.value = 0; read.textContent = 'aujourd’hui'; ask(); }});
    async function ask() {
      const g = state.pick, mine = ++turn; yes.disabled = no.disabled = run.length >= LIMIT; clear.disabled = !run && !Number(days.value);
      try {
        const r = await call(`${base}/prevision/et-si?exercise=${encodeURIComponent(g.exercise)}&level=${g.level}&suite=${run}&jours=${Number(days.value)}`, {timeout: 60000}); if (mine !== turn) return;
        draw(r); const a = r.network[0], z = r.network[r.network.length - 1], move = Math.round((z - a) * 100), good = [...run].filter(c => c === '1').length, bad = run.length - good, told = [good ? count(good, 'réussite', 'réussites') : '', bad ? count(bad, 'erreur', 'erreurs') : ''].filter(Boolean).join(' et ');
        hint(run.length >= 2 && Math.abs(move) < 3, good >= bad);
                say.textContent = !run ? `Il part de ${pc(a)}. Ajoute une réponse pour voir.` : Math.abs(move) < 1 ? `Après ${told}, il reste à ${pc(z)}. ${state.answers > 100 ? `Il a déjà vu ${state.answers} de tes réponses : quelques-unes de plus ne suffisent pas.` : ''}` : `Après ${told}, il passe de ${pc(a)} à ${pc(z)}.`;
      } catch (e) { if (mine === turn) say.textContent = DS.plain(e.message); }
    }
    function draw({network, formula}) {
      const W = 720, H = 270, L = 54, R = 118, T = 18, B = 34, n = Math.max(6, network.length - 1), x = i => L + i * (W - L - R) / n, y = p => T + (1 - p) * (H - T - B), last = network.length - 1, f = formula[formula.length - 1];
      const path = v => v.map((p, i) => p == null ? null : `${x(i).toFixed(1)} ${y(p).toFixed(1)}`).filter(Boolean).join('L'), yn = y(network[last]), yf = f == null ? null : y(f), apart = yf != null && Math.abs(yn - yf) < 22 ? (yn <= yf ? [-11, 11] : [11, -11]) : [0, 0];
      chart.replaceChildren(svg('svg', {viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Réseau : ${network.map(pc).join(', ')}. ${f == null ? '' : `Formule : ${formula.map(p => p == null ? '?' : pc(p)).join(', ')}.`}`},
        ...[0, .5, 1].flatMap(p => [svg('path', {d: `M${L} ${y(p)}H${W - R}`, class: 'if-grid'}), svgText(L - 10, y(p) + 5, `${p * 100} %`, {'text-anchor': 'end', class: 'if-label'})]),
        formula.some(p => p != null) ? svg('path', {d: `M${path(formula)}`, class: 'if-line is-formula'}) : null, svg('path', {d: `M${path(network)}`, class: 'if-line'}),
        ...network.map((p, i) => i ? svg('g', {class: run[i - 1] === '1' ? 'if-dot' : 'if-dot is-miss'}, svg('ellipse', {cx: x(i), cy: y(p), rx: 9, ry: 6.5, transform: `rotate(-20 ${x(i)} ${y(p)})`})) : svg('circle', {cx: x(0), cy: y(p), r: 4.5, class: 'if-start'})),
        svgText(x(last) + 16, yn + 6 + apart[0], `réseau ${pc(network[last])}`, {class: 'if-end'}), f == null ? null : svgText(x(last) + 16, yf + 6 + apart[1], `formule ${pc(f)}`, {class: 'if-end is-formula'}),
        svgText(x(0), H - 8, 'maintenant', {class: 'if-label'})));
    }
    // Là où il connaît bien l'élève, il bouge peu : on propose la question qu'il connaît le moins.
    const fresh = state.open.filter(g => g.tried <= 5).sort((a, b) => a.p - b.p);
    const hint = (flat, up) => { const g = state.pick, least = up ? fresh[0] : fresh[fresh.length - 1]; nudge.replaceChildren(...(flat && least && least !== g ? ['Il est plus facile à convaincre là où il te connaît moins : ', h('button', {type: 'button', class: 'link-button', text: `essaie « ${titleOf(least.exercise)} »`, onclick: () => { const kept = run; state.choose(least); run = kept; ask(); }}), '.'] : [])); };
    state.listeners.push(g => { run = ''; name.textContent = `« ${titleOf(g.exercise)} » niveau ${g.level}`; ask(); });
    return h('section', {class: 'block', 'aria-labelledby': 'si'}, h('h2', {id: 'si', text: 'Essaie de le faire changer d’avis'}), h('p', {}, 'Imagine tes prochaines réponses à ', name, '. Le réseau refait son vrai calcul. Rien n’est enregistré.'),
      h('div', {class: 'if'}, h('div', {class: 'if-keys'}, yes, no), chart, h('div', {class: 'stack'}, say, nudge, h('div', {class: 'if-days'}, h('label', {for: 'if-days', text: 'Et si je reviens'}), days, read, clear)),
        h('p', {class: 'fine', text: 'Note pleine : une réussite. Note vide : une erreur. En pointillé, la formule de référence, qui suit surtout tes dernières réponses.'})));
  }

  // ---------------------------------------------------------------- toutes les chances d'un coup d'œil
  function map(d, state, choose) {
    const by = new Map(); for (const g of d.grid) { if (!by.has(g.exercise)) by.set(g.exercise, []); by.get(g.exercise).push(g); }
    const keys = new Map(), rows = [...by.values()].map(list => h('li', {}, h('div', {class: 'odds-name'}, h('h3', {text: titleOf(list[0].exercise)}), h('p', {class: 'fine', text: DS.SKILL[list[0].skill] || list[0].skill_label})),
      h('div', {class: 'odds-row'}, list.map(g => { const split = g.formula != null && Math.abs(g.formula - g.p) >= GAP, b = h('button', {type: 'button', class: `odd${g.p >= DEEP ? ' is-deep' : ''}${g.now ? ' is-now' : ''}`, style: `--m:${g.p == null ? 0 : Math.round(g.p < DEEP ? g.p * 84 : 80 + (g.p - DEEP) * 62)}%`, onclick: () => choose(g, true)}, h('span', {class: 'sr-only', text: `${titleOf(g.exercise)} : `}), h('b', {text: g.p == null ? '?' : pc(g.p)}), h('small', {text: `niv. ${g.level}`}), h('span', {class: 'sr-only', text: `${g.mastered ? ', déjà réussi' : ''}${g.now ? ', c’est là que tu en es' : ''}${split ? ', les deux avis diffèrent' : ''}`}), g.mastered ? icon('check') : split ? h('em', {'aria-hidden': 'true', text: '≠'}) : null); keys.set(g, b); return b; }))));
    state.listeners.push(g => { for (const [k, b] of keys) b.setAttribute('aria-pressed', String(k === g)); });
    return h('section', {class: 'block', 'aria-labelledby': 'carte'}, h('h2', {id: 'carte', text: 'Toutes tes chances d’un coup d’œil'}), h('p', {text: `${d.grid.length} questions, y compris celles que tu n’as jamais essayées. Plus la touche est colorée, plus tu as de chances. Touche-en une pour la mettre en scène.`}), h('ul', {class: 'odds-map'}, rows),
      h('div', {class: 'legend odds-key'}, h('span', {}, h('i', {class: 'k-now'}), 'là où tu en es'), h('span', {}, icon('check'), 'déjà réussi'), h('span', {}, h('em', {text: '≠'}), 'le réseau et la formule ne sont pas d’accord')));
  }

  // ---------------------------------------------------------------- devine-t-il juste ?
  function judge(d) {
    const r = d.replay, st = d.study;
    if (!r || !r.bands.length) return h('section', {class: 'block', 'aria-labelledby': 'juste'}, h('h2', {id: 'juste', text: 'Devine-t-il juste ?'}), h('div', {class: 'empty'}, h('p', {text: 'Réponds à une vingtaine de questions : tu verras ici si ses prédictions tombent juste.'}), h('a', {class: 'btn btn-primary', href: '/web/seance.html?go=1', text: 'Commencer une leçon'})));
    const near = r.bands.filter(b => Math.abs(b.real - b.announced) <= .08).sort((a, b) => b.n - a.n), best = [...r.bands].sort((a, b) => (b.real - b.announced) - (a.real - a.announced))[0], worst = [...r.bands].sort((a, b) => (a.real - a.announced) - (b.real - b.announced))[0], said = [];
    if (near.length) said.push(`Quand il annonce ${pc(near[0].announced)}, il vise juste : tu réussis ${pc(near[0].real)} du temps.`);
    if (best.real - best.announced > .08) said.push(`Quand il annonce ${pc(best.announced)}, tu fais mieux que prévu : ${pc(best.real)}.`);
    if (worst.announced - worst.real > .08) said.push(`Quand il est trop sûr de toi (${pc(worst.announced)}), la réalité est plus basse : ${pc(worst.real)}.`);
    const line = (label, v, c) => h('div', {class: `band-line ${c}`}, h('span', {text: label}), h('span', {class: 'band-bar'}, h('i', {style: `width:${v * 100}%`})), h('b', {text: pc(v)}));
    const bands = h('ul', {class: 'bands'}, [...r.bands].reverse().map(b => h('li', {}, h('p', {class: 'fine', text: count(b.n, 'question', 'questions')}), line('Il annonçait', b.announced, 'is-said'), line('Tu as réussi', b.real, 'is-real'))));
    const c = r.compared, who = !c ? null : c.closer === 'formula' ? h('div', {class: 'duel'}, h('h3', {text: 'Sur toi, la formule de référence est encore plus juste'}), h('p', {text: `Ils ont tous les deux répondu à ${c.n} de tes questions, et c’est elle qui se trompe le moins. C’est donc elle qui choisit tes exercices. Le réseau, lui, sait répondre même là où elle se tait.`}))
      : h('div', {class: 'duel'}, h('h3', {text: 'Sur toi, le réseau est plus juste que la formule'}), h('p', {text: `Ils ont tous les deux répondu à ${c.n} de tes questions, et c’est lui qui se trompe le moins.`}));
    const lab = st ? h('div', {class: 'duel'}, h('h3', {text: `Sur des élèves simulés, le réseau gagne : ${Math.round(st.share * 100)} % d’erreur en moins`}), h('p', {text: `Testé sur ${fmt.num(st.answers, 0)} réponses de ${st.learners} élèves simulés qu’il n’avait jamais vus. Il a appris sur des élèves simulés, pas encore sur de vraies personnes : c’est la prochaine étape.`})) : null;
    return h('section', {class: 'block', 'aria-labelledby': 'juste'}, h('h2', {id: 'juste', text: 'Devine-t-il juste ?'}), h('p', {text: `On lui a remontré tes ${r.n} réponses une par une, en lui cachant toujours la suite. Voici ce qu’il annonçait, et ce qui s’est passé.`}),
      h('div', {class: 'judge'}, bands, h('div', {class: 'stack'}, said.map(s => h('p', {class: 'judge-say', text: s})))), film(r.last), h('div', {class: 'duels'}, who, lab),
      h('details', {}, h('summary', {text: 'Détails pour les curieux'}), h('div', {class: 'stack'}, h('table', {}, h('tbody', {}, [['Modèle', 'MultimodalGRU, moyenne de deux réseaux'], ['Réglages appris', `${fmt.num(d.network.parameters, 0)} par réseau`], ['Ce qu’il lit', 'historique, temps, son de la question, dernière prise mesurée par GraphNet'], c ? ['Perte logarithmique sur toi', `réseau ${fmt.num(c.network, 3)}, formule ${fmt.num(c.formula, 3)} (plus petit : plus juste)`] : null, st ? ['Perte logarithmique, élèves simulés', `réseau ${fmt.num(st.loss.MultimodalGRU, 3)}, formule ${fmt.num(st.loss.Elo, 3)}`] : null, st ? ['Avantage, intervalle à 95 %', `${fmt.num(st.gain_low, 3)} à ${fmt.num(st.gain_high, 3)}`] : null].filter(Boolean).map(([k, v]) => h('tr', {}, h('th', {scope: 'row', text: k}), h('td', {text: v}))))),
        h('p', {class: 'fine', text: 'Un seul élève ne suffit pas à valider un modèle. Ces chiffres décrivent ton parcours, rien de plus.'}))));
  }
  function film(list) {
    if (list.length < 12) return null; const W = 1000, H = 190, x = i => 24 + i * (W - 48) / (list.length - 1), y = p => 16 + (1 - p) * (H - 36);
    return h('figure', {class: 'film'}, h('figcaption', {text: `Tes ${list.length} dernières réponses : plus la note est haute, plus il y croyait. Pleine, tu as réussi. Vide, tu t’es trompé.`}), h('div', {class: 'film-scroll', tabindex: 0, role: 'group', 'aria-label': 'Tes dernières réponses et ce qu’il annonçait'}, svg('svg', {viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${list.filter(d => d.ok).length} réussites sur ${list.length}`},
      ...[0, .25, .5, .75, 1].map(p => svg('path', {d: `M0 ${y(p)}H${W}`, class: 'if-grid'})), ...list.map((d, i) => { const g = svg('g', {class: d.ok ? 'if-dot' : 'if-dot is-miss'}, svg('ellipse', {cx: x(i), cy: y(d.p), rx: 7, ry: 5, transform: `rotate(-20 ${x(i)} ${y(d.p)})`})), t = svg('title'); t.textContent = `${titleOf(d.exercise)} : il annonçait ${pc(d.p)}, ${d.ok ? 'réussi' : 'raté'}`; g.append(t); return g; }))));
  }

  // ---------------------------------------------------------------- bilan croisé
  function bilans(takes, state) {
    const head = [h('h2', {id: 'bilan', text: 'Le bilan croisé'}), h('p', {text: 'Joue avec une partition : DÉCLIC croise ce qui était écrit, ce que tu as joué et ton parcours, puis te donne une seule chose à travailler.'})];
    const links = h('div', {class: 'cluster'}, h('a', {class: 'btn', href: '/web/coordination.html', text: takes.length ? 'Nouvelle prise' : 'Jouer avec une partition'}), h('a', {class: 'btn', href: '/web/ensemble.html', text: 'Jouer à plusieurs'}));
    if (!takes.length) return h('section', {class: 'block', 'aria-labelledby': 'bilan'}, ...head, h('div', {class: 'empty'}, h('p', {text: 'Tu n’as pas encore de prise. Un exemple avec un vrai violoniste t’attend sur la page.'}), links));
    const slot = h('div'), bar = h('div', {class: 'chips', role: 'group', 'aria-label': 'Choisir une prise'}, takes.map((t, i) => h('button', {type: 'button', class: 'chip', text: `${t.piece.replace(/_/g, ' ')}, ${fmt.dateShort(t.at)}`, onclick: () => show(i)})));
    function show(i) {
      const t = takes[i]; [...bar.children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
      if (t.kind === 'seul') return slot.replaceChildren(cross(t.report, {summary: t.summary, title: `Ton bilan : ${t.piece.replace(/_/g, ' ')}`}));
      const good = (t.conclusion || {}).code === 'synchronise';
      slot.replaceChildren(h('section', {class: 'on-stage stagebox stack bilan'}, h('div', {class: 'bilan-head'}, h('h2', {text: good ? 'Vous jouez vraiment ensemble' : 'Un bilan pour chacun'}), h('p', {class: 'muted', text: 'Chaque musicien reçoit un seul conseil, tiré de sa propre piste.'})), h('ul', {class: 'mates'}, t.members.map(m => { const f = m.report && m.report.focus, [a, b] = DS.foresee.FOCUS[f && f.code] || ['Pas de conseil', '']; const rec = m.report && m.report.recommendation;
        return h('li', {}, h('h3', {text: m.name}), h('p', {}, h('strong', {text: a}), `. ${b}`), rec ? h('a', {class: 'btn', href: rec.href, 'aria-label': `Travailler ce point : ${m.name}`, text: 'Travailler ce point'}) : null); }))));
    }
    show(0); return h('section', {class: 'block', 'aria-labelledby': 'bilan'}, ...head, takes.length > 1 ? bar : null, slot, links);
  }

  // ---------------------------------------------------------------- l'orchestre des modèles
  function orchestra(team) {
    if (!team.length) return null; const IC = {prediction: 'progress', ombre: 'progress', coordination: 'rhythm', ecoute: 'ear', violon: 'ear', mains: 'hand', guitare: 'guitar', posture: 'user', partition: 'camera', ecriture: 'pen'}, ready = team.filter(t => t.ready).length;
    return h('section', {class: 'block', 'aria-labelledby': 'orch'}, h('h2', {id: 'orch', text: 'L’orchestre derrière DÉCLIC'}), h('p', {text: `${count(ready, 'partie joue', 'parties jouent')} ensemble sur cet ordinateur. Chacune a un métier. Le travail de toute l’équipe est réuni ici.`}),
      h('ul', {class: 'orchestra'}, team.map(t => h('li', {class: t.id === 'prediction' ? 'is-first' : null}, icon(IC[t.id] || 'staff'), h('div', {}, h('h3', {text: t.does}), h('p', {class: 'fine', text: `${t.name}. ${t.kind}.`})), t.ready ? t.href ? h('a', {class: 'btn', href: t.href, 'aria-label': `Essayer : ${t.does}`, text: 'Essayer'}) : h('span', {class: 'is-here', text: t.id === 'prediction' ? 'Tu es ici' : 'En coulisse'}) : h('span', {class: 'fine', text: 'Absent de cet ordinateur'})))));
  }
})(window.DS);
