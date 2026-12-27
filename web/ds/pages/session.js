'use strict';
/* Séance : espace immersif et concentré. Écran de départ → questions (interaction adaptée à chaque exercice)
   → correction pédagogique → bilan. Les mécanismes de timing, de correction et de mesure sont ceux de
   learn/audio.js, learn/widgets.js (seules ses formulations tutoient désormais) et du serveur : rien n'est modifié
   ici, seulement la présentation. Validité des mesures : aucun visuel ne dépend du stimulus d'une question, rien ne
   s'anime pendant l'audio, et la barre d'avancement ne dit jamais si une réponse précédente était juste.
   Les prévisions du serveur restent enregistrées avant chaque réponse ; elles ne sont jamais montrées ici. */
(function (DS) {
  const {h, api, fmt, icon, titleOf, reasonFr} = DS;
  const L = window.Learn;                       // learn/audio.js + learn/widgets.js
  const params = new URLSearchParams(location.search);
  const HOME = '/web/aujourdhui.html';
  let learner = null, session = null, cleanup = [], mainEl = null, itemShown = false;

  DS.boot({page: 'session', title: 'Séance', needsProfile: true, footer: false, load, onForeignProfile: () => {
    cleanupAll();
    show(h('div', {class: 'stage'}, h('div', {class: 'problem', role: 'alert'}, h('h2', {text: 'Quelqu’un d’autre joue maintenant'}),
      h('p', {text: 'Le profil a changé dans un autre onglet. Cette séance est gardée : tu la reprendras depuis l’accueil.'}),
      h('a', {class: 'btn btn-primary', href: HOME, text: 'Retour à l’accueil'}))), false);
  }});

  // ------------------------------------------------------------------ utilitaires d'écran
  function cleanupAll() { cleanup.forEach(f => { try { f(); } catch (e) { /* ignore */ } }); cleanup = []; try { L.audio.stop(); } catch (e) { /* ignore */ } }
  function show(node, immersive) {
    cleanupAll();
    document.body.classList.toggle('is-session', !!immersive);
    itemShown = !!immersive;
    mainEl = document.getElementById('main');
    mainEl.replaceChildren(...[].concat(node).filter(Boolean));
    window.scrollTo({top: 0});
    const focus = mainEl.querySelector('[data-autofocus]') || mainEl.querySelector('h1');
    if (focus) { if (!/^(BUTTON|INPUT|A)$/.test(focus.tagName)) focus.setAttribute('tabindex', '-1'); focus.focus({preventScroll: true}); }
  }
  const fail = (e, retry) => { document.body.classList.remove('is-session'); DS.problem(document.getElementById('main'), e, retry); };

  // ------------------------------------------------------------------ chargement
  async function load(ctx) {
    document.body.classList.remove('is-session');
    learner = await api.learner(ctx.id);
    if (ctx.stale()) return null;
    if (params.get('bilan')) { summaryScreen(params.get('bilan'), ctx); return placeholder(); }
    // « Reprendre » et « Commencer ma séance » du tableau de bord démarrent directement : un seul clic.
    if (params.get('go') === '1' && params.get('new') === '1' && learner.initial_assessment_done) { begin({kind: 'seance'}); return placeholder(); }
    if ((params.get('resume') === '1' && learner.active_session) || (params.get('go') === '1' && !learner.active_session && learner.initial_assessment_done)) {
      begin({kind: 'auto'}); return placeholder();
    }
    return startScreen();
  }
  const placeholder = () => h('div', {class: 'page-narrow'}, DS.skeleton());

  // ------------------------------------------------------------------ départ (compact)
  function startScreen() {
    const exercise = params.get('exercise'), level = Number(params.get('level'));
    const active = learner.active_session;
    const first = !learner.initial_assessment_done;
    const forceNew = params.get('new') === '1';
    let title, lead, label, body;
    // Un lien abîmé ou ancien ne doit pas proposer « Commencer » puis échouer : on le dit tout de suite.
    if ((exercise && !Object.prototype.hasOwnProperty.call(DS.TITLES, exercise)) || (params.has('level') && !(Number.isInteger(level) && level >= 1))) {
      return h('div', {class: 'page-narrow'}, h('div', {class: 'empty'}, h('h1', {text: 'Exercice introuvable'}),
        h('p', {text: 'Ce lien ne correspond à aucun exercice ou niveau de DÉCLIC. Tes résultats ne sont pas touchés.'}),
        h('a', {class: 'btn btn-primary', href: '/web/pratiquer.html', text: 'Voir tous les exercices'})));
    }
    if (exercise && level) {
      title = titleOf(exercise); lead = 'Dix petites questions, deux ou trois minutes.'; label = 'Jouer'; body = {kind: 'ciblee', exercise, level};
    } else if (active && !forceNew) {
      title = 'On reprend où tu en étais'; lead = `${active.progress.answered} question${active.progress.answered > 1 ? 's' : ''} sur ${active.progress.total}, tes réponses sont gardées.`; label = 'Reprendre'; body = {kind: 'auto'};
    } else if (first) {
      title = 'Ton premier bilan'; lead = 'Trente petites questions, environ dix minutes, pour trouver par où commencer. Il n’y a rien à réussir.'; label = 'Commencer'; body = {kind: forceNew && active ? 'evaluation' : 'auto'};
    } else {
      title = 'Prêt pour ta leçon ?'; lead = 'Environ dix minutes, choisies pour toi.'; label = 'Commencer'; body = {kind: forceNew ? 'seance' : 'auto'};
    }
    const interrupts = active && body.kind !== 'auto';
    const go = async () => {
      if (interrupts) {
        const ok = await DS.confirmDialog({title: 'Arrêter ta leçon en cours ?',
          body: ['Tes réponses déjà données sont gardées. Les questions pas encore faites ne comptent pas.'],
          confirm: 'Commencer l’autre', cancel: 'Garder ma leçon'});
        if (!ok) return;
      }
      begin(body);
    };
    return h('div', {class: 'page-narrow'}, h('div', {class: 'start on-stage stagebox'}, h('h1', {text: title}), h('p', {class: 'lead', text: lead}),
        h('div', {class: 'cluster'}, h('button', {type: 'button', class: 'btn btn-primary btn-big', 'data-autofocus': true, onclick: go}, icon('play'), label), h('a', {class: 'btn btn-quiet', href: HOME, text: 'Plus tard'}))),
      h('ul', {class: 'start-list section'}, [['ear', 'Mets un casque ou monte un peu le son.'], ['keys', 'Tu réponds en touchant l’écran, sans instrument.'], ['check', 'Tu peux quitter quand tu veux : tout est gardé.']].map(([ic, t]) => h('li', {}, icon(ic), h('span', {text: t})))),
      L.audio.available() ? null : h('div', {class: 'problem'}, h('h2', {text: 'Pas de son ici'}), h('p', {text: 'Ce navigateur ne peut pas jouer de son. Ouvre DÉCLIC avec Edge, Chrome ou Firefox.'})));
  }

  async function begin(body) {
    try { L.audio.context(); } catch (e) { /* l'écran de question l'expliquera */ }
    try {
      const r = await api.startSession(learner.id, body);
      session = r.session;
      history.replaceState(null, '', location.pathname);
      nextItem();
    } catch (e) { fail(e, () => begin(body)); }
  }

  async function nextItem() {
    try {
      const r = await api.next(session.id);
      if (r.status === 'complete') return summaryScreen(session.id);
      itemScreen(r.item, r.progress);
    } catch (e) { fail(e, nextItem); }
  }

  // ------------------------------------------------------------------ barre de séance
  // Un temps par question (groupés par quatre) : fait / en cours / à venir, sans jamais dire juste ou faux.
  function bar(progress, corrected, item) {
    const answered = progress.answered;
    const states = Array.from({length: progress.total}, (_, i) => i < answered ? 'done' : (!corrected && i === answered) ? 'now' : '');
    return h('div', {class: 'session-bar', 'data-family': item ? DS.family(item.exercise) : null}, h('div', {class: 'session-bar-in'},
      h('button', {type: 'button', class: 'btn btn-quiet', onclick: leave, 'aria-label': 'Quitter : la séance est mise en pause'}, icon('close'), h('span', {text: 'Quitter'})),
      h('div', {class: 'session-progress'},
        DS.beats(states, {label: 'Avancement de la séance', attrs: {role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': progress.total, 'aria-valuenow': answered}}),
        item ? h('p', {class: 'session-meta', text: `${titleOf(item.exercise).replace(/ \?$/, '')}${session && session.kind === 'evaluation' ? '' : `, étape ${item.level}`}`}) : null),
      h('span', {class: 'session-count', text: `${Math.min(corrected ? answered : answered + 1, progress.total)} / ${progress.total}`})));
  }
  function leave() { location.assign(HOME); }
  async function finishNow() {
    const ok = await DS.confirmDialog({title: 'Terminer la leçon maintenant ?', body: ['Les questions pas encore faites ne comptent pas comme des erreurs.'], confirm: 'Terminer et voir le bilan', cancel: 'Continuer'});
    if (!ok) return;
    try { await api.finish(session.id); summaryScreen(session.id); } catch (e) { fail(e, finishNow); }
  }
  const helpBlock = (item, s) => h('details', {class: 'more stage-help'}, h('summary', {text: 'Pourquoi cet exercice ?'}), h('div', {class: 'more-body'},
    h('p', {text: reasonFr({exercise: item.exercise, level: item.level, reason: s.block_reason || ''})}), h('div', {class: 'cluster'}, h('button', {type: 'button', class: 'btn', onclick: finishNow, text: 'Terminer la leçon maintenant'}))));
  // Un mot simple sous chaque nom savant : le même à chaque question, il ne donne donc jamais la réponse.
  const DOWN = {1: 'tout petit pas vers le bas', 2: 'de Ré à Do', 3: 'de Mi♭ à Do', 4: 'de Mi à Do', 5: 'de Fa à Do', 6: 'de Fa♯ à Do', 7: 'de Sol à Do', 8: 'de La♭ à Do', 9: 'de La à Do', 10: 'de Si♭ à Do', 11: 'de Si à Do', 12: 'd’un Do au Do d’en dessous'};
  const HINT = {intervalles: {1: 'tout petit pas', 2: 'de Do à Ré', 3: 'de Do à Mi♭', 4: 'de Do à Mi', 5: 'de Do à Fa', 6: 'de Do à Fa♯', 7: 'de Do à Sol', 8: 'de Do à La♭', 9: 'de Do à La', 10: 'de Do à Si♭', 11: 'de Do à Si', 12: 'de Do au Do suivant'},
    accords: {maj: 'joyeux', min: 'plutôt triste', dim: 'inquiet', aug: 'étrange, en suspens', maj7: 'doux, rêveur', dom7: 'il veut avancer', min7: 'doux et mélancolique', hdim7: 'sombre', dim7: 'très tendu'}};

  // ------------------------------------------------------------------ une question
  /* Le déroulé de chaque tâche d'écoute : ce que l'on va entendre, dans l'ordre. Il est fixe pour un exercice donné
     (identique d'une question à l'autre), ne bouge pas pendant l'audio et ne montre ni nombre de notes ni contenu. */
  const FRAME = {'hauteur-comparaison': ['1er son', '2e son'], 'hauteur-seuil': ['1er son', '2e son'], intervalles: ['Une note', 'Une autre'], accords: ['Un accord'],
    melodies: ['Mélodie A', 'Mélodie B'], rythmes: ['Rythme A', 'Rythme B'], degres: ['La tonalité', 'La dernière note'], cadences: ['Une suite d’accords']};
  const frame = ex => FRAME[ex] ? h('ol', {class: 'frame', 'aria-label': 'Ce que tu vas entendre'}, FRAME[ex].map(label => h('li', {text: label}))) : null;
  function itemScreen(item, progress) {
    const s = item.served, ex = item.exercise, down = ex === 'intervalles' && item.level === 4;
    if (ex === 'intervalles') FRAME.intervalles = item.level === 5 ? ['Deux notes ensemble'] : down ? ['Une note', 'Une autre, plus bas'] : ['Une note', 'Une autre'];
    const started = performance.now();
    let stimulusEnd = null, replays = 0, busy = false, onInvalid = null;
    const message = h('p', {class: 'form-error', role: 'alert'});
    const body = h('div', {class: 'stage-body'});
    const prompt = h('h1', {class: 'prompt', id: 'q', text: DS.tu(s.prompt)});
    // Évaluation initiale et mesure de seuil : aucun ajout pédagogique (ni schéma de la tâche, ni zone de frappe agrandie).
    const assessment = ex === 'hauteur-seuil' || Boolean(session && session.kind === 'evaluation');
    // La chance estimée avant la réponse. Jamais pendant une évaluation : elle pourrait changer ce que l'on mesure.
    const chance = assessment ? {node: null, shown: () => false} : DS.foresee.before(item.primary);
    const stage = h('article', {class: `stage${item.response_type === 'keyboard' ? ' is-wide' : ''}`, 'aria-labelledby': 'q', 'data-family': DS.family(ex), 'data-type': item.response_type},
      prompt, body, message, chance.node, helpBlock(item, s));
    if (assessment) stage.setAttribute('data-assessment', '');
    show([bar(progress, false, item), stage], true);

    let heard = false;
    async function listen(auto) {
      if (!s.audio.length) return;
      // Sans geste préalable sur cette page, le navigateur refuse de jouer le son tout seul : on laisse alors le bouton « Écouter ».
      if (auto) { try { if (L.audio.context().state !== 'running') return; } catch (e) { return; } }
      if (!auto && heard) { if (replays >= s.replays) return; replays++; }
      heard = true;
      const btn = body.querySelector('.player');
      // État de lecture franc et immobile (pas d'animation pendant l'audio).
      if (btn) { btn.disabled = true; btn.classList.add('is-playing'); face(btn, 'playing', 'ear', 'Lecture…'); }
      try { const p = L.audio.play(s.audio); await p.done; } catch (e) { message.textContent = e.message; }
      stimulusEnd = performance.now();
      if (btn) { btn.classList.remove('is-playing'); setPlayer(btn); }
    }
    const left = () => s.replays - replays;
    function face(btn, state, ic, text) {
      btn.dataset.state = state;
      btn.querySelector('.pb').replaceChildren(icon(ic));
      btn.querySelector('.pl').textContent = text;
    }
    function setPlayer(btn) {
      const none = s.replays != null && heard && left() <= 0;
      btn.disabled = none;
      face(btn, none ? 'none' : heard ? 'heard' : 'idle', heard && !none ? 'replay' : 'play', none ? 'Plus de réécoute' : heard ? `Réécouter${s.replays ? ` (${left()})` : ''}` : 'Écouter');
    }
    function player(compact) {
      return h('button', {type: 'button', class: `player${compact ? ' is-compact' : ''}`, 'data-state': 'idle', onclick: () => listen(false)}, h('span', {class: 'pb'}, icon('play')),
        h('span', {class: 'pl', text: 'Écouter'}));
    }
    // Les deux temps d'un exercice de frappe : le repère change avec les mêmes événements que la consigne écrite.
    function phases(...labels) {
      const list = h('ol', {class: 'phases', 'aria-hidden': 'true'}, labels.map(l => h('li', {text: l})));
      return {list, at: i => [...list.children].forEach((li, n) => li.classList.toggle('is-on', n === i))};
    }
    async function submit(response) {
      if (busy) return; busy = true; message.textContent = '';
      const response_ms = Math.round(performance.now() - (stimulusEnd || started));
      try {
        const r = await api.answer(item.id, {response, response_ms, replays, estimate_shown: Boolean(chance.shown())});
        feedbackScreen(item, r, response);
      } catch (e) {
        busy = false;
        if (e.status === 422) { message.textContent = DS.tu(e.message); if (onInvalid) onInvalid(); }
        else if (e.status === 409) fail(e, () => location.reload());
        else fail(e, () => submit(response));
      }
    }
    const bindKeys = (fn) => { document.addEventListener('keydown', fn); cleanup.push(() => document.removeEventListener('keydown', fn)); };

    const word = o => DS.choiceWord(item, o.value, o.label);
    if (item.response_type === 'choice') {
      // Scène d'écoute : le déroulé de la tâche et le bouton d'écoute, identiques d'un essai à l'autre (aucun indice).
      body.append(...(s.audio.length ? [h('div', {class: 'scene'}, assessment ? null : frame(ex), player())] : []), h('div', {class: `options${s.options.length > 4 ? ' is-many' : ''}`, role: 'group', 'aria-label': 'Réponses possibles'},
        s.options.map((o, i) => h('button', {type: 'button', class: 'opt', 'data-value': o.value, onclick: ev => { ev.currentTarget.classList.add('is-picked'); submit({choice: o.value}); }},
          i < 9 ? h('kbd', {text: String(i + 1)}) : null, h('span', {text: word(o).big}), word(o).small ? h('small', {text: word(o).small}) : null, !assessment && HINT[ex]?.[o.value] ? h('small', {text: (down ? DOWN : HINT[ex])[o.value]}) : null))));
      bindKeys(e => { const n = Number(e.key); if (n >= 1 && n <= Math.min(9, s.options.length) && !e.repeat) submit({choice: s.options[n - 1].value}); });
      listen(true);
    } else if (item.response_type === 'staff') {
      const box = h('div', {class: 'staff'}); L.widgets.staff(box, s.staff);
      let accidental = 'natural';
      const accs = s.accidentals ? h('div', {class: 'acc-row', role: 'group', 'aria-label': 'Altération, à choisir avant le nom de la note'},
        [['flat', 'bémol'], ['natural', 'sans altération'], ['sharp', 'dièse']].map(([v, label]) => h('button', {type: 'button', class: 'chip', 'aria-pressed': String(v === 'natural'), 'data-acc': v, text: label,
          onclick: () => { accidental = v; accs.querySelectorAll('.chip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.acc === v))); }}))) : null;
      body.append(...[box, accs, h('div', {class: 'options opts-notes', role: 'group', 'aria-label': 'Nom de la note'},
        s.options.map((o, i) => h('button', {type: 'button', class: 'opt', onclick: () => submit({choice: o.value, accidental})}, h('kbd', {text: String(i + 1)}), h('span', {text: o.label}))))].filter(Boolean));
      bindKeys(e => { const n = Number(e.key); if (n >= 1 && n <= s.options.length && !e.repeat) submit({choice: s.options[n - 1].value, accidental}); });
    } else if (item.response_type === 'keyboard') {
      const box = h('div', {class: 'kb-box'});
      const validate = h('button', {type: 'button', class: 'btn btn-primary btn-big', text: 'Valider ma réponse', disabled: true});
      const kb = L.widgets.keyboard(box, {low: s.keyboard.low, high: s.keyboard.high, start: s.keyboard.start, max: 16, onChange: notes => { validate.disabled = !notes.length; }});
      cleanup.push(kb.destroy);
      validate.addEventListener('click', () => submit({notes: kb.notes()}));
      body.append(h('div', {class: 'listen-row'}, player(true), h('p', {class: 'fine', text: `${s.keyboard.length} notes. La première est marquée sur le clavier.`})), box, h('div', {}, validate));
      requestAnimationFrame(() => { const st = box.querySelector('.is-start'); if (st) st.scrollIntoView({inline: 'center', block: 'nearest'}); });
      listen(true);
    } else if (item.response_type === 'tap' && ex === 'pulsation') {
      const pad = h('div', {class: 'tap-box'});
      const tp = L.widgets.tapper(pad, {label: 'Touche ici, ou barre d’espace'}); cleanup.push(tp.destroy);
      const go = h('button', {type: 'button', class: 'btn btn-primary btn-big', text: 'Démarrer', 'data-autofocus': true});
      const state = h('p', {class: 'tap-state', 'aria-live': 'polite', text: `Tape avec les ${s.tap.sync} clics. Quand ils s’arrêtent, continue tout seul jusqu’au son de fin.`});
      const phase = phases('Avec les clics', 'Seul');
      async function run() {
        go.disabled = true; message.textContent = '';
        const played = L.audio.play(s.audio, {extra: [{t: s.tap.end_signal, d: 0.35, midi: 88, v: 0.6}]});
        tp.start(played.startPerf);
        state.textContent = 'Tape avec les clics…'; phase.at(0);
        setTimeout(() => { state.textContent = 'Continue seul, au même tempo…'; phase.at(1); }, s.tap.sync * s.tap.ioi * 1000 + 150);
        await played.done;
        tp.stop(); stimulusEnd = performance.now();
        state.textContent = 'Fin. Correction…'; phase.at(-1);
        submit({taps: tp.taps()});
      }
      onInvalid = () => { go.disabled = false; go.textContent = 'Recommencer'; state.textContent = 'Recommence quand tu es prêt.'; phase.at(-1); };
      go.addEventListener('click', run);
      body.append(phase.list, state, pad, h('div', {}, go));
    } else if (item.response_type === 'tap') {
      const pad = h('div', {class: 'tap-box'});
      const tp = L.widgets.tapper(pad, {label: 'Touche ici, ou barre d’espace'}); cleanup.push(tp.destroy);
      const mine = h('button', {type: 'button', class: 'btn btn-primary', text: 'À moi de taper', disabled: true});
      const validate = h('button', {type: 'button', class: 'btn btn-primary btn-big', text: 'Valider mon rythme', disabled: true});
      const state = h('p', {class: 'tap-state', 'aria-live': 'polite', text: 'Quatre clics, puis le rythme. Écoute bien.'});
      const phase = phases('Écoute', 'À toi'); phase.at(0);
      mine.addEventListener('click', () => { tp.start(performance.now()); mine.disabled = true; validate.disabled = false; state.textContent = 'Tape le rythme, puis valide.'; phase.at(1); });
      validate.addEventListener('click', () => { tp.stop(); submit({taps: tp.taps()}); });
      bindKeys(e => { if (e.key === 'Enter' && !validate.disabled) { e.preventDefault(); validate.click(); } });
      onInvalid = () => { tp.stop(); mine.disabled = false; validate.disabled = true; state.textContent = 'Réécoute si besoin, puis recommence.'; phase.at(0); };
      listen(true).then(() => { mine.disabled = false; });
      body.append(phase.list, state, h('div', {class: 'listen-row'}, player(true), mine), pad, h('div', {}, validate));
    }
    // Pendant le bilan, deviner fausserait le point de départ : on peut dire qu'on ne sait pas.
    if (session && session.kind === 'evaluation' && item.response_type !== 'tap') body.append(h('div', {}, h('button', {type: 'button', class: 'btn btn-quiet', text: 'Je ne sais pas', onclick: () => submit({skip: true})})));
  }

  // ------------------------------------------------------------------ correction
  // Le bouton suivant reçoit le focus : une frappe clavier lancée pendant l'exercice (espace de la pulsation, Entrée)
  // ne doit pas l'activer et sauter la correction. Les clics souris restent immédiats.
  function guarded(go) {
    const shown = performance.now();
    return e => { if (e && e.detail === 0 && performance.now() - shown < 900) return; go(); };
  }
  function feedbackScreen(item, r, response) {
    const res = r.result, ok = res.correct;
    if (item.exercise === 'hauteur-seuil') return measureScreen(item, r);
    const extra = [];
    const hear = (label, events) => h('button', {type: 'button', class: 'btn btn-secondary', onclick: () => L.audio.play(events)}, icon('replay'), label);
    if (item.response_type === 'keyboard') {
      extra.push(hear('La bonne mélodie', res.details.expected.map((m, i) => ({t: i * 0.55, d: 0.5, midi: m}))), ...(res.details.given.length ? [hear('Ma réponse', res.details.given.map((m, i) => ({t: i * 0.55, d: 0.5, midi: m})))] : []));
    } else if (item.response_type === 'staff') {
      L.audio.note(res.details.reveal_midi, 0.7);
      extra.push(h('button', {type: 'button', class: 'btn btn-secondary', onclick: () => L.audio.note(res.details.reveal_midi, 0.7)}, icon('replay'), 'Réentendre la note'));
    } else if (item.served.audio.length) extra.push(hear('Réécouter', item.served.audio));
    const done = r.progress.answered >= r.progress.total;
    const next = h('button', {type: 'button', class: 'btn btn-primary btn-big', 'data-autofocus': true, onclick: guarded(() => done ? summaryScreen(session.id) : nextItem())},
      done ? 'Voir le bilan' : 'Question suivante', icon('next'));
    const illustrated = session && session.kind !== 'evaluation' && DS.review ? DS.review(item, res, response) : null;
    let staff = null;
    if (item.response_type === 'staff' && item.served.staff) { staff = h('div', {class: 'staff'}); L.widgets.staff(staff, item.served.staff); }
    const told = DS.tell(item, res), again = [res.coach && res.coach.estimate_used ? res.coach.text : null, res.coach && res.coach.context].filter(Boolean).join(' ');
    show([bar(r.progress, true, item), h('article', {class: `stage feedback enter ${ok ? 'is-ok' : 'is-ko'}${item.response_type === 'keyboard' ? ' is-wide' : ''}`, 'data-family': DS.family(item.exercise)},
      h('div', {class: 'verdict'}, h('span', {class: 'verdict-mark'}, icon(ok ? 'check' : 'close')), h('h1', {role: 'status', text: ok ? 'Juste.' : res.details.skipped ? 'Pas de souci.' : 'Pas tout à fait.'})),
      told ? h('p', {class: 'feedback-text', text: told}) : illustrated ? null : h('p', {class: 'feedback-text', text: DS.tu(res.feedback)}), staff, illustrated,
      res.mot ? h('p', {class: 'to-you', text: res.mot.text}) : null, again ? h('p', {class: 'muted', text: again}) : null, extra.length ? h('div', {class: 'listen-row'}, extra) : null, h('div', {class: 'next'}, next))], true);
    const onKey = e => { if (e.key === 'Enter' && !e.repeat && document.activeElement?.tagName !== 'BUTTON' && document.activeElement?.tagName !== 'SUMMARY') next.click(); };
    document.addEventListener('keydown', onKey); cleanup.push(() => document.removeEventListener('keydown', onKey));
  }

  // Une mesure ne donne aucune correction pendant son déroulement (le résultat est dans le bilan).
  function measureScreen(item, r) {
    const done = r.progress.answered >= r.progress.total;
    const next = h('button', {type: 'button', class: 'btn btn-primary btn-big', 'data-autofocus': true, onclick: guarded(() => done ? summaryScreen(session.id) : nextItem())}, done ? 'Voir le bilan' : 'Question suivante', icon('next'));
    show([bar(r.progress, true, item), h('article', {class: 'stage enter', 'data-family': DS.family(item.exercise)},
      h('span', {class: 'measure-mark', 'aria-hidden': 'true'}, icon('check')), h('h1', {role: 'status', class: 'prompt', text: 'C’est noté'}),
      h('p', {class: 'feedback-text', style: 'margin-top:16px', text: 'Ce test ne montre pas les réponses pendant qu’il se déroule. Le résultat arrive à la fin.'}), h('div', {class: 'next'}, next))], true);
  }

  // ------------------------------------------------------------------ bilan : bravo, ce qui avance, ce qui vient
  async function summaryScreen(sid, ctx) {
    let s;
    try { s = await api.summary(sid); } catch (e) { return fail(e, () => summaryScreen(sid, ctx)); }
    if (ctx && ctx.stale()) return;
    learner = await api.learner(learner.id).catch(() => learner);
    const history = await api.timeline(learner.id).then(t => t.attempts).catch(() => []);
    if (ctx && ctx.stale()) return;
    const mine = history.filter(a => a.session === s.session.id), scored = mine.filter(a => a.exercise !== 'hauteur-seuil'), right = scored.filter(a => a.correct).length, share = scored.length ? right / scored.length : 0;
    const start = s.session.kind === 'evaluation';
    const title = !s.answered ? 'Pas de réponse cette fois' : start ? 'Voilà ton point de départ.' : !scored.length ? 'Test terminé' : share === 1 ? 'Sans une erreur.' : share >= .8 ? 'Très belle leçon.' : share >= .5 ? 'Une bonne leçon.' : 'Une leçon exigeante.';
    const lead = !scored.length ? 'Rien à corriger ici.' : `${right} bonne${right > 1 ? 's' : ''} réponse${right > 1 ? 's' : ''} sur ${scored.length}.${start ? ' Ce n’est pas une note : cela sert à choisir tes premières leçons.' : ''}`;
    const gained = s.newly_mastered, blocks = s.blocks.filter((b, i, all) => b.answered && all.findIndex(x => x.exercise === b.exercise && x.level === b.level && x.answered) === i), t = s.pitch_threshold, plan = s.next_plan || [];
    const ear = t && t.threshold_cents ? t.threshold_cents <= 12 ? 'Ton oreille entend des différences minuscules. Impressionnant !' : t.threshold_cents <= 35 ? 'Ton oreille est déjà fine : tu entends de toutes petites différences.' : 'Tu entends les écarts bien marqués ; les plus petits t’échappent encore, et c’est normal. Refais ce test dans quelques semaines pour comparer.' : t ? 'Il faudra refaire le test de l’oreille fine : cette fois, il ne permet pas de conclure.' : null;
    const big = h('section', {class: 'stagebox on-stage stack', style: 'gap:24px'}, h('div', {class: 'verdict-big'}, h('p', {text: `${fmt.KIND[s.session.kind]}, ${fmt.dateShort(s.session.created_at)}`}), h('h1', {text: title}), h('p', {text: lead})),
      scored.length ? h('div', {class: 'bigdots', role: 'img', 'aria-label': lead}, scored.map(a => h('i', {class: a.correct ? 'ok' : 'ko'}, icon(a.correct ? 'check' : 'close')))) : null,
      gained.length ? h('ul', {class: 'advice'}, gained.map(m => h('li', {}, icon('flag'), h('p', {}, h('strong', {text: 'Nouvelle étape réussie : '}), titleOf(m.exercise))))) : null,
      h('div', {class: 'cluster'}, h('button', {type: 'button', class: 'btn btn-primary btn-big', 'data-autofocus': true, onclick: () => { params.delete('bilan'); begin({kind: 'seance'}); }}, start ? 'Faire ma première leçon' : 'Encore une leçon'), h('a', {class: 'btn btn-big', href: HOME, text: 'Accueil'}), h('a', {class: 'btn btn-quiet', href: '/web/progression.html', text: 'Mes progrès'})));
    // Le pari du réseau : ce qu'il attendait de la leçon entière, d'après ce qu'il avait enregistré avant chaque réponse.
    const bet = h('section', {class: 'section bet', hidden: true, 'aria-labelledby': 'b-bet'});
    if (!start && scored.length >= 4) DS.call(`/api/learn/sessions/${encodeURIComponent(sid)}/pari`).then(b => { const node = DS.foresee.bet(b); if (node.length) { bet.replaceChildren(...node); bet.hidden = false; } }).catch(() => {});
    show([h('div', {class: 'page-narrow summary'}, big, bet,
      blocks.length > 1 || ear ? h('section', {class: 'section', 'aria-labelledby': 'b-work'}, h('h2', {id: 'b-work', text: 'Exercice par exercice'}), h('ul', {class: 'log'}, blocks.map(b => {
        const list = mine.filter(a => a.exercise === b.exercise && a.level === b.level).map(a => a.correct), test = b.exercise === 'hauteur-seuil';
        return h('li', {}, h('div', {}, h('div', {}, h('h3', {text: titleOf(b.exercise)}), h('p', {class: 'muted', text: test ? ear || 'Test fait.' : `${list.filter(Boolean).length} sur ${list.length}`})), test ? null : DS.viz.answerDots(list)));
      }))) : null,
      s.errors.length && !start ? h('section', {class: 'section', 'aria-labelledby': 'b-err'}, h('h2', {id: 'b-err', text: 'À surveiller'}), h('ul', {class: 'advice'}, s.errors.slice(0, 3).map(e => h('li', {}, icon('ear'), h('p', {}, h('strong', {text: titleOf(e.exercise)}), ` ${DS.simple(e.error)}.`))))) : null,
      plan.length ? h('section', {class: 'section', 'aria-labelledby': 'b-next'}, h('h2', {id: 'b-next', text: 'Pour la prochaine fois'}), h('ol', {class: 'lesson'}, plan.slice(0, 3).map(b => h('li', {}, h('div', {}, h('h3', {text: titleOf(b.exercise)}), h('p', {text: reasonFr(b)})), h('a', {class: 'btn', href: `/web/seance.html?exercise=${encodeURIComponent(b.exercise)}&level=${b.level}`, text: 'Jouer'}))))) : null)], false);
  }
})(window.DS);
