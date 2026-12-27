'use strict';
/* Jouer à plusieurs. Les pistes d'une même prise et la partition commune, sur une seule horloge : pour chaque note écrite
   au même instant, on regarde si les musiciens tombent vraiment ensemble (axis7/ensemble_service.py). */
(function (DS) {
  const {h, api, call, fmt, icon} = DS, NAMES = DS.INSTRUMENTS, field = DS.field, enc = encodeURIComponent, TOGETHER = 80;
  DS.boot({page: 'workshop', title: 'Jouer à plusieurs', needsProfile: true, load});

  async function load(ctx) {
    let useExample = null; const base = `/api/ensemble/learners/${enc(ctx.id)}/analyses`, [st, past, ready] = await Promise.all([call('/api/ensemble/status'), call(base), DS.people.examples('groupe', d => useExample(d))]);
    if (ctx.stale()) return null;
    let items = past.analyses;
    const result = h('section', {class: 'stack', 'aria-live': 'polite', tabindex: '-1', style: 'outline:0'}), list = h('section', {class: 'block'});
    const open = async id => { try { show(await call(`${base}/${enc(id)}`)); } catch (e) { DS.problem(result, e, () => open(id)); } };
    function history() {
      list.hidden = !items.length;
      list.replaceChildren(h('h2', {text: 'Vos essais'}), h('ul', {class: 'log'}, items.map(a => h('li', {}, h('a', {href: `?analyse=${enc(a.id)}`, onclick: e => { e.preventDefault(); open(a.id); }}, h('div', {}, h('h3', {text: `${a.piece}, essai ${a.attempt}`}), h('p', {class: 'muted', text: a.members.map(m => m.name).join(', ')})), h('span', {class: 'fine', text: fmt.dateShort(a.created_at)}))))));
    }
    function show(a) {
      result.replaceChildren(...report(a).filter(Boolean), h('div', {}, h('button', {type: 'button', class: 'link-button', text: 'Supprimer cet essai', onclick: async () => {
        if (!await DS.confirmDialog({title: 'Supprimer cet essai ?', body: 'Tes autres progrès ne changent pas.', confirm: 'Supprimer', danger: true})) return;
        try { await call(`${base}/${enc(a.id)}`, {method: 'DELETE'}); items = items.filter(x => x.id !== a.id); result.replaceChildren(); history(); } catch (e) { DS.toast(e.message); }
      }})));
      result.focus({preventScroll: true}); result.scrollIntoView({block: 'start', behavior: DS.notes.calm() ? 'auto' : 'smooth'});
    }
    history();
    const wanted = new URLSearchParams(location.search).get('analyse'); if (wanted && items.some(a => a.id === wanted)) setTimeout(() => open(wanted), 0);
    return h('div', {class: 'page'}, h('a', {class: 'back', href: '/web/atelier.html'}, icon('back'), 'L’atelier'),
      h('header', {class: 'page-head tool-head'}, h('div', {class: 'stack'}, h('h1', {text: 'Jouer à plusieurs'}), h('p', {text: 'Deux à quatre musiciens, un enregistrement chacun : tombez-vous bien ensemble ?'})), DS.plates.tool('group')),
      st.coordination?.available && ready ? h('section', {class: 'block', style: 'margin-top:0;margin-bottom:44px'}, h('h2', {text: 'Essayer sans instrument'}), ready) : null,
      st.coordination?.available ? form(ctx, st, a => { items = [a, ...items]; history(); show(a); }, f => { useExample = f; }) : h('div', {class: 'empty'}, h('h2', {text: 'Pas disponible sur cet ordinateur'}), h('p', {text: 'Il manque une ressource. Les autres activités fonctionnent normalement.'})), result, list);
  }

  const SEEN = {ok: 'Identité vérifiée, accord donné.', me: 'C’est ton profil : tu joues déjà avec.', none: 'Sans parcours, le conseil reste général.'};
  function form(ctx, st, done, offer) {
    const s = {score: null, parts: [], members: []}, error = h('p', {class: 'form-error', role: 'alert'}), status = h('p', {class: 'muted', role: 'status'});
    const piece = h('input', {class: 'input', id: 'e-piece', maxlength: '80', autocomplete: 'off'}), tempo = h('input', {class: 'input', id: 'e-tempo', type: 'number', min: '21', max: '300', step: '0.1'}), start = h('input', {class: 'input', id: 'e-start', type: 'number', min: '0', max: '60', step: '0.01', value: '0'});
    const size = h('div', {class: 'chips', role: 'group', 'aria-label': 'Combien êtes-vous ?'}, [2, 3, 4].map(n => h('button', {type: 'button', class: 'chip', 'data-n': n, text: `${n} musiciens`, onclick: () => resize(n)}))), cards = h('div', {class: 'at-fields'});
    const confirm = h('input', {type: 'checkbox', id: 'e-confirm'}), submit = h('button', {type: 'submit', class: 'btn btn-primary btn-big', text: 'Voir si on est ensemble'});
    const scorePick = DS.filePick({id: 'e-score', accept: '.musicxml,.xml,.mxl,.mid,.midi', onchange: async e => { const f = e.target.files[0]; if (f) readScore(f.name, await DS.base64(f)); }});
    async function readScore(name, b64) { status.textContent = 'Je lis la partition…'; error.textContent = '';
      try { const r = await api.readScore({reference_name: name, reference_b64: b64}); s.score = {name, b64}; s.parts = r.parts; status.textContent = 'Partition lue.'; } catch (e) { s.score = null; s.parts = []; status.textContent = ''; error.textContent = DS.plain(e.message); } draw(); }
    function resize(n) { while (s.members.length < n) s.members.push({name: '', instrument: '', part: '', audio: null, learner: null, accord: null}); s.members.length = n; [...size.children].forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.n) === n))); draw(); }
    function draw() {
      cards.replaceChildren(...s.members.map((m, i) => { const id = k => `e-${i}-${k}`, pick = (k, first, list) => h('select', {id: id(k), onchange: e => { m[k] = e.target.value; }}, h('option', {value: '', text: first}), list.map(([v, t]) => h('option', {value: v, text: t, selected: v === m[k]})));
        const name = h('input', {class: 'input', id: id('name'), maxlength: '40', value: m.name, oninput: e => { m.name = e.target.value; }}), told = h('p', {class: m.learner ? 'agreed' : 'hint', role: 'status'}, m.learner ? icon('check') : null, m.learner ? m.learner === ctx.id ? SEEN.me : SEEN.ok : SEEN.none);
        const people = ctx.list.filter(l => !DS.isTest(l) && (l.id === m.learner || !s.members.some(x => x.learner === l.id))).sort((a, b) => (b.id === ctx.id) - (a.id === ctx.id) || a.simulated - b.simulated);
        const who = h('select', {id: id('who'), onchange: async e => { const l = ctx.list.find(x => x.id === e.target.value); let ok = null;
          if (l && l.id !== ctx.id) { try { ok = await DS.people.agree(l, ctx.id); } catch (x) { error.textContent = DS.plain(x.message); } }
          const mine = l && l.id === ctx.id; m.learner = mine || ok ? l.id : null; m.accord = ok; if (m.learner) m.name = l.name; draw(); document.getElementById(id('who')).focus(); }},
          h('option', {value: '', text: 'Sans profil'}), people.map(l => h('option', {value: l.id, selected: l.id === m.learner, text: `${l.name}${l.id === ctx.id ? ', toi' : l.simulated ? ', profil' : ''}`})));
        return h('fieldset', {class: 'panel stack'}, h('legend', {class: 'sr-only', text: `Musicien ${i + 1}`}), h('h3', {text: `Musicien ${i + 1}`}), h('div', {class: 'stack', style: 'gap:8px'}, field(id('who'), 'Avec le parcours de', who), told), field(id('name'), 'Prénom', name), field(id('instrument'), 'Instrument', pick('instrument', 'Choisis', st.instruments.map(v => [v, NAMES[v] || v]))),
          field(id('part'), 'Sa partie', pick('part', s.parts.length ? 'Choisis' : 'Ajoute d’abord la partition', s.parts.map((p, i) => [p.id, DS.partName(p, i)]))),
          field(id('audio'), 'Son enregistrement', DS.filePick({id: id('audio'), accept: 'audio/*,video/*,.wav,.flac', empty: m.audio ? m.audio.name : undefined, onchange: async e => { const f = e.target.files[0]; error.textContent = ''; m.audio = null; if (f) try { m.audio = {name: f.name, b64: await DS.base64(await DS.sound(f))}; } catch (x) { error.textContent = x.message; } }}))); }));
    }
    // Un exemple remplit les enregistrements ; les personnes déjà choisies restent à leur place, la première est celle qui joue ici.
    async function example(d) {
      error.textContent = ''; const kept = s.members.map(m => m.learner ? {learner: m.learner, accord: m.accord, name: m.name} : null); piece.value = d.title; tempo.value = d.tempo_bpm; start.value = d.start_s; resize(d.members.length);
      if (!kept.some(Boolean)) kept[0] = {learner: ctx.id, accord: null, name: ctx.learner.name};
      s.members = d.members.map((m, i) => ({name: kept[i]?.name || m.name, learner: kept[i]?.learner || null, accord: kept[i]?.accord || null, instrument: m.instrument, part: m.part, audio: {name: m.name, b64: m.audio_b64}}));
      await readScore(d.reference_name, d.reference_b64); scorePick.ready(d.piece); confirm.checked = true; status.textContent = 'Exemple prêt. Choisis qui joue chaque partie, puis appuie sur « Voir si on est ensemble ».'; cards.scrollIntoView({block: 'start', behavior: DS.notes.calm() ? 'auto' : 'smooth'});
    }
    offer(example);
    async function send(e) {
      e.preventDefault(); error.textContent = '';
      const lack = !piece.value.trim() ? 'Donne un nom au morceau.' : !s.score ? 'Ajoute la partition.' : s.members.map((m, i) => !m.name.trim() || !m.instrument || !m.part || !m.audio ? `Il manque quelque chose pour le musicien ${i + 1}.` : null).find(Boolean) || (!confirm.checked ? 'Coche la case : c’est bien la même prise.' : null);
      if (lack) { error.textContent = lack; return; }
      submit.disabled = true; const wait = DS.waiting({word: 'J’écoute chaque musicien…'}); status.replaceChildren(wait.node); wait.node.scrollIntoView({block: 'center'});
      try { const a = await DS.watched(wait, token => call(`/api/ensemble/analyses?suivi=${token}`, {method: 'POST', timeout: 600000, body: {owner: ctx.id, piece: piece.value.trim(), reference_name: s.score.name, reference_b64: s.score.b64, tempo_bpm: tempo.value ? Number(tempo.value) : null, start_s: Number(start.value || 0), confirmed: true,
        members: s.members.map(m => ({name: m.name.trim(), instrument: m.instrument, part: m.part, audio_b64: m.audio.b64, learner: m.learner, accord: m.accord}))}})); await wait.done(); status.textContent = ''; done(a); } catch (x) { wait.stop(); status.textContent = ''; error.textContent = DS.plain(x.message); } finally { submit.disabled = false; }
    }
    resize(2);
    return h('form', {class: 'panel stack', novalidate: true, onsubmit: send}, h('h2', {text: 'Votre prise'}),
      h('div', {class: 'at-fields'}, field('e-piece', 'Nom du morceau', piece), field('e-score', 'La partition commune', scorePick, 'Fichier MusicXML ou MIDI, une partie par musicien.')),
      size, cards, h('details', {}, h('summary', {text: 'Vitesse et départ'}), h('div', {class: 'at-fields'}, field('e-tempo', 'Vitesse du métronome', tempo, 'Vide : celle de la partition.'), field('e-start', 'La première note arrive à (secondes)', start))),
      h('label', {}, confirm, ' Tous les enregistrements viennent de la même prise, avec cette partition.'), error, h('div', {class: 'cluster'}, submit), status);
  }

  function report(a) {
    const m = a.metrics, name = k => a.members.find(x => x.key === k)?.name || k, refused = a.report.refused || [];
    const head = (title, text) => h('section', {class: 'stagebox on-stage'}, h('div', {class: 'verdict-big'}, h('h2', {text: title}), h('p', {text: `${a.piece} : ${text[0].toLowerCase()}${text.slice(1)}`})));
    const out = refused.length ? h('p', {class: 'notice', text: `Pas analysé : ${refused.map(r => `${r.name} (${DS.plain(r.detail)})`).join(' ; ')}`}) : null;
    if (m.abstention) return [head('Je ne peux pas conclure', 'Pas assez de notes communes bien entendues sur cette prise.'), out];
    const ev = a.events, ok = ev.filter(e => e.spread_ms <= TOGETHER).length, share = ok / ev.length;
    const title = share >= .85 ? 'Vous jouez vraiment ensemble.' : share >= .6 ? 'Presque ensemble.' : 'Pas encore ensemble.';
    const read = h('p', {class: 'climb-read', 'aria-live': 'polite'});
    const squares = ev.map((e, i) => h('button', {type: 'button', class: `beat-sq${e.spread_ms <= TOGETHER ? '' : ' is-off'}`, 'aria-label': `Note commune ${i + 1}, mesure ${e.measure} : ${e.spread_ms <= TOGETHER ? 'ensemble' : 'décalée'}`, onclick: () => pick(i)}, icon(e.spread_ms <= TOGETHER ? 'check' : 'close')));
    function pick(i) { const e = ev[i], who = Object.entries(e.offsets).sort((x, y) => x[1] - y[1]); squares.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
      read.replaceChildren(h('strong', {text: `Mesure ${e.measure} : `}), e.spread_ms <= TOGETHER ? 'tout le monde arrive en même temps.' : `${name(who[0][0])} arrive en premier, ${name(who[who.length - 1][0])} en dernier.`); }
    pick(Math.max(0, ev.findIndex(e => e.spread_ms > TOGETHER)));
    const plan = a.report.members || {}, letters = a.members.some(x => plan[x.key]?.conseil);
    return [head(title, `${ok} notes jouées ensemble sur ${ev.length}.`), out,
      h('section', {class: 'stagebox on-stage stack'}, h('h3', {text: 'Chaque note à jouer ensemble'}), h('div', {class: 'beat-row'}, squares), read, h('div', {class: 'legend'}, h('span', {}, h('i', {'aria-hidden': 'true'}), 'ensemble'), h('span', {}, h('i', {class: 'is-off', 'aria-hidden': 'true'}), 'décalés'))),
      letters ? h('section', {class: 'block'}, h('h2', {text: 'Un mot pour chacun'}), h('p', {text: 'Chaque conseil croise la prise et le parcours de la personne.'}), h('ul', {class: 'letters'}, a.members.map(x => { const r = x.relative || {}, c = plan[x.key]?.conseil;
        return h('li', {}, h('div', {class: 'letter-head'}, h('h3', {text: x.name}), h('p', {class: 'muted', text: `${NAMES[x.instrument] || x.instrument}. ${r.significant ? r.median_ms > 0 ? 'Arrive souvent après les autres.' : 'Part souvent avant les autres.' : 'Bien calé avec les autres.'}`})), c ? DS.people.letter(c, {member: x}) : h('p', {text: 'Le parcours de cette personne n’est plus utilisé ici.'})); })))
        : h('section', {class: 'block'}, h('h2', {text: 'Chacun de vous'}), h('ul', {class: 'skills'}, a.members.map(x => { const r = x.relative || {}, rec = plan[x.key]?.recommendation, n = x.summary.notes;
        return h('li', {class: 'skill'}, h('div', {}, h('h3', {text: x.name}), h('p', {text: `${NAMES[x.instrument] || x.instrument}, ${n} notes écoutées`})), h('p', {style: 'color:var(--ink)', text: r.significant ? r.median_ms > 0 ? 'Arrive souvent après les autres.' : 'Part souvent avant les autres.' : 'Bien calé avec les autres.'}), rec ? h('div', {class: 'stack', style: 'gap:8px;justify-items:start'}, h('p', {style: 'color:var(--ink)', text: (DS.foresee.FOCUS[(plan[x.key].focus || {}).code] || [''])[0]}), h('a', {class: 'btn', href: rec.href, onclick: e => DS.people.handOver(e, x, rec.href), 'aria-label': `S’entraîner : ${x.name}`, text: 'S’entraîner'})) : h('span')); }))),
      DS.people.proof({analysis: a.id, members: a.members.map(x => ({key: x.key, name: x.name, learner: x.learner}))}),
      h('details', {}, h('summary', {text: 'Détails pour musiciens'}), h('div', {class: 'stack'}, h('table', {}, h('tbody', {}, [['Notes communes analysées', `${m.common_attacks}${m.common_attacks_expected ? ` sur ${m.common_attacks_expected}` : ''}`], ['Écart typique entre musiciens', `${fmt.num(m.spread_median_ms, 0)} ms`], ['Décalage commun sur la partition', `${fmt.num(m.group_offset_ms, 0)} ms`]].map(([k, v]) => h('tr', {}, h('th', {scope: 'row', text: k}), h('td', {text: v}))))),
        h('div', {class: 'at-scroll'}, h('table', {}, h('thead', {}, h('tr', {}, ['Musicien', 'À moins de 80 ms du métronome', 'Écart médian', 'Dispersion', 'Par rapport aux autres'].map(x => h('th', {scope: 'col', text: x})))), h('tbody', {}, a.members.map(x => h('tr', {}, h('th', {scope: 'row', text: x.name}), h('td', {text: fmt.pct(x.summary.within_tolerance)}), h('td', {text: `${fmt.num(x.summary.median_offset_ms, 0)} ms`}), h('td', {text: `${fmt.num(x.summary.dispersion_ms, 0)} ms`}), h('td', {text: x.relative?.median_ms == null ? '' : `${fmt.num(x.relative.median_ms, 0)} ms`})))))), h('p', {class: 'fine', text: DS.plain(a.conclusion.text)}))),
      h('p', {class: 'fine', text: 'C’est une estimation : elle peut se tromper sur une note isolée.'})];
  }
})(window.DS);
