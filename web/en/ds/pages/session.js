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

  DS.boot({page: 'session', title: 'Session', needsProfile: true, footer: false, load, onForeignProfile: () => {
    cleanupAll();
    show(h('div', {class: 'stage'}, h('div', {class: 'problem', role: 'alert'}, h('h2', {text: 'Someone else is playing now'}),
      h('p', {text: 'The profile changed in another tab. This session is saved: you can resume it from the home page.'}),
      h('a', {class: 'btn btn-primary', href: HOME, text: 'Back to home'}))), false);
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
      return h('div', {class: 'page-narrow'}, h('div', {class: 'empty'}, h('h1', {text: 'Exercise not found'}),
        h('p', {text: 'This link doesn’t match any DÉCLIC exercise or level. Your results are untouched.'}),
        h('a', {class: 'btn btn-primary', href: '/web/pratiquer.html', text: 'See all exercises'})));
    }
    if (exercise && level) {
      title = titleOf(exercise); lead = 'Ten little questions, two or three minutes.'; label = 'Play'; body = {kind: 'ciblee', exercise, level};
    } else if (active && !forceNew) {
      title = 'Let’s pick up where you were'; lead = `${active.progress.answered} question${active.progress.answered === 1 ? '' : 's'} out of ${active.progress.total}, your answers are saved.`; label = 'Go back over it'; body = {kind: 'auto'};
    } else if (first) {
      title = 'Your first check-up'; lead = 'Thirty little questions, about ten minutes, to find out where to begin. There’s nothing to pass.'; label = 'Start'; body = {kind: forceNew && active ? 'evaluation' : 'auto'};
    } else {
      title = 'Ready for your lesson?'; lead = 'About ten minutes, chosen for you.'; label = 'Start'; body = {kind: forceNew ? 'seance' : 'auto'};
    }
    const interrupts = active && body.kind !== 'auto';
    const go = async () => {
      if (interrupts) {
        const ok = await DS.confirmDialog({title: 'Stop your current lesson?',
          body: ['The answers you’ve given are kept. Questions you haven’t reached don’t count.'],
          confirm: 'Start the other one', cancel: 'Keep my lesson'});
        if (!ok) return;
      }
      begin(body);
    };
    return h('div', {class: 'page-narrow'}, h('div', {class: 'start on-stage stagebox'}, h('h1', {text: title}), h('p', {class: 'lead', text: lead}),
        h('div', {class: 'cluster'}, h('button', {type: 'button', class: 'btn btn-primary btn-big', 'data-autofocus': true, onclick: go}, icon('play'), label), h('a', {class: 'btn btn-quiet', href: HOME, text: 'Later'}))),
      h('ul', {class: 'start-list section'}, [['ear', 'Put on headphones or turn the sound up a little.'], ['keys', 'You answer by touching the screen, no instrument needed.'], ['check', 'You can leave whenever you like: everything is saved.']].map(([ic, t]) => h('li', {}, icon(ic), h('span', {text: t})))),
      L.audio.available() ? null : h('div', {class: 'problem'}, h('h2', {text: 'No sound here'}), h('p', {text: 'This browser can’t play sound. Open DÉCLIC with Edge, Chrome or Firefox.'})));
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
      h('button', {type: 'button', class: 'btn btn-quiet', onclick: leave, 'aria-label': 'Leave: the session is paused'}, icon('close'), h('span', {text: 'Quit'})),
      h('div', {class: 'session-progress'},
        DS.beats(states, {label: 'Session progress', attrs: {role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': progress.total, 'aria-valuenow': answered}}),
        item ? h('p', {class: 'session-meta', text: `${titleOf(item.exercise).replace(/ \?$/, '')}${session && session.kind === 'evaluation' ? '' : `, step ${item.level}`}`}) : null),
      h('span', {class: 'session-count', text: `${Math.min(corrected ? answered : answered + 1, progress.total)} / ${progress.total}`})));
  }
  function leave() { location.assign(HOME); }
  async function finishNow() {
    const ok = await DS.confirmDialog({title: 'Finish the lesson now?', body: ['Questions you haven’t reached don’t count as mistakes.'], confirm: 'Finish and see the summary', cancel: 'Continue'});
    if (!ok) return;
    try { await api.finish(session.id); summaryScreen(session.id); } catch (e) { fail(e, finishNow); }
  }
  const helpBlock = (item, s) => h('details', {class: 'more stage-help'}, h('summary', {text: 'Why this exercise?'}), h('div', {class: 'more-body'},
    h('p', {text: reasonFr({exercise: item.exercise, level: item.level, reason: s.block_reason || ''})}), h('div', {class: 'cluster'}, h('button', {type: 'button', class: 'btn', onclick: finishNow, text: 'Finish the lesson now'}))));
  // Un mot simple sous chaque nom savant : le même à chaque question, il ne donne donc jamais la réponse.
  const DOWN = {1: 'a tiny step down', 2: 'from D down to C', 3: 'from E♭ down to C', 4: 'from E down to C', 5: 'from F down to C', 6: 'from F♯ down to C', 7: 'from G down to C', 8: 'from A♭ down to C', 9: 'from A down to C', 10: 'from B♭ down to C', 11: 'from B down to C', 12: 'from one C to the C below'};
  const HINT = {intervalles: {1: 'a tiny step', 2: 'from C to D', 3: 'from C to E♭', 4: 'from C to E', 5: 'from C to F', 6: 'from C to F♯', 7: 'from C to G', 8: 'from C to A♭', 9: 'from C to A', 10: 'from C to B♭', 11: 'from C to B', 12: 'from C to the next C'},
    accords: {maj: 'happy', min: 'rather sad', dim: 'uneasy', aug: 'strange, suspended', maj7: 'soft, dreamy', dom7: 'it wants to move on', min7: 'soft and wistful', hdim7: 'dark', dim7: 'very tense'}};

  // ------------------------------------------------------------------ une question
  /* Le déroulé de chaque tâche d'écoute : ce que l'on va entendre, dans l'ordre. Il est fixe pour un exercice donné
     (identique d'une question à l'autre), ne bouge pas pendant l'audio et ne montre ni nombre de notes ni contenu. */
  const FRAME = {'hauteur-comparaison': ['1st sound', '2nd sound'], 'hauteur-seuil': ['1st sound', '2nd sound'], intervalles: ['One note', 'Another one'], accords: ['A chord'],
    melodies: ['Melody A', 'Melody B'], rythmes: ['Rhythm A', 'Rhythm B'], degres: ['The key', 'The last note'], cadences: ['A chord progression']};
  const frame = ex => FRAME[ex] ? h('ol', {class: 'frame', 'aria-label': 'What you’re about to hear'}, FRAME[ex].map(label => h('li', {text: label}))) : null;
  function itemScreen(item, progress) {
    const s = item.served, ex = item.exercise, down = ex === 'intervalles' && item.level === 4;
    if (ex === 'intervalles') FRAME.intervalles = item.level === 5 ? ['Two notes together'] : down ? ['One note', 'Another one, lower'] : ['One note', 'Another one'];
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
      if (btn) { btn.disabled = true; btn.classList.add('is-playing'); face(btn, 'playing', 'ear', 'Playing…'); }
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
      face(btn, none ? 'none' : heard ? 'heard' : 'idle', heard && !none ? 'replay' : 'play', none ? 'No more replays' : heard ? `Listen again${s.replays ? ` (${left()})` : ''}` : 'Listen');
    }
    function player(compact) {
      return h('button', {type: 'button', class: `player${compact ? ' is-compact' : ''}`, 'data-state': 'idle', onclick: () => listen(false)}, h('span', {class: 'pb'}, icon('play')),
        h('span', {class: 'pl', text: 'Listen'}));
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
      body.append(...(s.audio.length ? [h('div', {class: 'scene'}, assessment ? null : frame(ex), player())] : []), h('div', {class: `options${s.options.length > 4 ? ' is-many' : ''}`, role: 'group', 'aria-label': 'Possible answers'},
        s.options.map((o, i) => h('button', {type: 'button', class: 'opt', 'data-value': o.value, onclick: ev => { ev.currentTarget.classList.add('is-picked'); submit({choice: o.value}); }},
          i < 9 ? h('kbd', {text: String(i + 1)}) : null, h('span', {text: word(o).big}), word(o).small ? h('small', {text: word(o).small}) : null, !assessment && HINT[ex]?.[o.value] ? h('small', {text: (down ? DOWN : HINT[ex])[o.value]}) : null))));
      bindKeys(e => { const n = Number(e.key); if (n >= 1 && n <= Math.min(9, s.options.length) && !e.repeat) submit({choice: s.options[n - 1].value}); });
      listen(true);
    } else if (item.response_type === 'staff') {
      const box = h('div', {class: 'staff'}); L.widgets.staff(box, s.staff);
      let accidental = 'natural';
      const accs = s.accidentals ? h('div', {class: 'acc-row', role: 'group', 'aria-label': 'Accidental, to choose before the note name'},
        [['flat', 'flat'], ['natural', 'no accidental'], ['sharp', 'sharp']].map(([v, label]) => h('button', {type: 'button', class: 'chip', 'aria-pressed': String(v === 'natural'), 'data-acc': v, text: label,
          onclick: () => { accidental = v; accs.querySelectorAll('.chip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.acc === v))); }}))) : null;
      body.append(...[box, accs, h('div', {class: 'options opts-notes', role: 'group', 'aria-label': 'Note name'},
        s.options.map((o, i) => h('button', {type: 'button', class: 'opt', onclick: () => submit({choice: o.value, accidental})}, h('kbd', {text: String(i + 1)}), h('span', {text: o.label}))))].filter(Boolean));
      bindKeys(e => { const n = Number(e.key); if (n >= 1 && n <= s.options.length && !e.repeat) submit({choice: s.options[n - 1].value, accidental}); });
    } else if (item.response_type === 'keyboard') {
      const box = h('div', {class: 'kb-box'});
      const validate = h('button', {type: 'button', class: 'btn btn-primary btn-big', text: 'Confirm my answer', disabled: true});
      const kb = L.widgets.keyboard(box, {low: s.keyboard.low, high: s.keyboard.high, start: s.keyboard.start, max: 16, onChange: notes => { validate.disabled = !notes.length; }});
      cleanup.push(kb.destroy);
      validate.addEventListener('click', () => submit({notes: kb.notes()}));
      body.append(h('div', {class: 'listen-row'}, player(true), h('p', {class: 'fine', text: `${s.keyboard.length} notes. The first one is marked on the keyboard.`})), box, h('div', {}, validate));
      requestAnimationFrame(() => { const st = box.querySelector('.is-start'); if (st) st.scrollIntoView({inline: 'center', block: 'nearest'}); });
      listen(true);
    } else if (item.response_type === 'tap' && ex === 'pulsation') {
      const pad = h('div', {class: 'tap-box'});
      const tp = L.widgets.tapper(pad, {label: 'Tap here, or press the space bar'}); cleanup.push(tp.destroy);
      const go = h('button', {type: 'button', class: 'btn btn-primary btn-big', text: 'Start', 'data-autofocus': true});
      const state = h('p', {class: 'tap-state', 'aria-live': 'polite', text: `Tap along with the ${s.tap.sync} clicks. When they stop, carry on alone until the final sound.`});
      const phase = phases('With the clicks', 'Alone');
      async function run() {
        go.disabled = true; message.textContent = '';
        const played = L.audio.play(s.audio, {extra: [{t: s.tap.end_signal, d: 0.35, midi: 88, v: 0.6}]});
        tp.start(played.startPerf);
        state.textContent = 'Tap along with the clicks…'; phase.at(0);
        setTimeout(() => { state.textContent = 'Carry on alone, same tempo…'; phase.at(1); }, s.tap.sync * s.tap.ioi * 1000 + 150);
        await played.done;
        tp.stop(); stimulusEnd = performance.now();
        state.textContent = 'Done. Checking…'; phase.at(-1);
        submit({taps: tp.taps()});
      }
      onInvalid = () => { go.disabled = false; go.textContent = 'Start again'; state.textContent = 'Start again when you’re ready.'; phase.at(-1); };
      go.addEventListener('click', run);
      body.append(phase.list, state, pad, h('div', {}, go));
    } else if (item.response_type === 'tap') {
      const pad = h('div', {class: 'tap-box'});
      const tp = L.widgets.tapper(pad, {label: 'Tap here, or press the space bar'}); cleanup.push(tp.destroy);
      const mine = h('button', {type: 'button', class: 'btn btn-primary', text: 'My turn to tap', disabled: true});
      const validate = h('button', {type: 'button', class: 'btn btn-primary btn-big', text: 'Confirm my rhythm', disabled: true});
      const state = h('p', {class: 'tap-state', 'aria-live': 'polite', text: 'Four clicks, then the rhythm. Listen carefully.'});
      const phase = phases('Listen', 'Your turn'); phase.at(0);
      mine.addEventListener('click', () => { tp.start(performance.now()); mine.disabled = true; validate.disabled = false; state.textContent = 'Tap the rhythm, then confirm.'; phase.at(1); });
      validate.addEventListener('click', () => { tp.stop(); submit({taps: tp.taps()}); });
      bindKeys(e => { if (e.key === 'Enter' && !validate.disabled) { e.preventDefault(); validate.click(); } });
      onInvalid = () => { tp.stop(); mine.disabled = false; validate.disabled = true; state.textContent = 'Listen again if you need to, then start over.'; phase.at(0); };
      listen(true).then(() => { mine.disabled = false; });
      body.append(phase.list, state, h('div', {class: 'listen-row'}, player(true), mine), pad, h('div', {}, validate));
    }
    // Pendant le bilan, deviner fausserait le point de départ : on peut dire qu'on ne sait pas.
    if (session && session.kind === 'evaluation' && item.response_type !== 'tap') body.append(h('div', {}, h('button', {type: 'button', class: 'btn btn-quiet', text: 'I don’t know', onclick: () => submit({skip: true})})));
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
      extra.push(hear('The right melody', res.details.expected.map((m, i) => ({t: i * 0.55, d: 0.5, midi: m}))), ...(res.details.given.length ? [hear('My answer', res.details.given.map((m, i) => ({t: i * 0.55, d: 0.5, midi: m})))] : []));
    } else if (item.response_type === 'staff') {
      L.audio.note(res.details.reveal_midi, 0.7);
      extra.push(h('button', {type: 'button', class: 'btn btn-secondary', onclick: () => L.audio.note(res.details.reveal_midi, 0.7)}, icon('replay'), 'Hear the note again'));
    } else if (item.served.audio.length) extra.push(hear('Listen again', item.served.audio));
    const done = r.progress.answered >= r.progress.total;
    const next = h('button', {type: 'button', class: 'btn btn-primary btn-big', 'data-autofocus': true, onclick: guarded(() => done ? summaryScreen(session.id) : nextItem())},
      done ? 'See the summary' : 'Next question', icon('next'));
    const illustrated = session && session.kind !== 'evaluation' && DS.review ? DS.review(item, res, response) : null;
    let staff = null;
    if (item.response_type === 'staff' && item.served.staff) { staff = h('div', {class: 'staff'}); L.widgets.staff(staff, item.served.staff); }
    const told = DS.tell(item, res), again = [res.coach && res.coach.estimate_used ? res.coach.text : null, res.coach && res.coach.context].filter(Boolean).join(' ');
    show([bar(r.progress, true, item), h('article', {class: `stage feedback enter ${ok ? 'is-ok' : 'is-ko'}${item.response_type === 'keyboard' ? ' is-wide' : ''}`, 'data-family': DS.family(item.exercise)},
      h('div', {class: 'verdict'}, h('span', {class: 'verdict-mark'}, icon(ok ? 'check' : 'close')), h('h1', {role: 'status', text: ok ? 'Right.' : res.details.skipped ? 'No worries.' : 'Not quite.'})),
      told ? h('p', {class: 'feedback-text', text: told}) : illustrated ? null : h('p', {class: 'feedback-text', text: DS.tu(res.feedback)}), staff, illustrated,
      res.mot ? h('p', {class: 'to-you', text: res.mot.text}) : null, again ? h('p', {class: 'muted', text: again}) : null, extra.length ? h('div', {class: 'listen-row'}, extra) : null, h('div', {class: 'next'}, next))], true);
    const onKey = e => { if (e.key === 'Enter' && !e.repeat && document.activeElement?.tagName !== 'BUTTON' && document.activeElement?.tagName !== 'SUMMARY') next.click(); };
    document.addEventListener('keydown', onKey); cleanup.push(() => document.removeEventListener('keydown', onKey));
  }

  // Une mesure ne donne aucune correction pendant son déroulement (le résultat est dans le bilan).
  function measureScreen(item, r) {
    const done = r.progress.answered >= r.progress.total;
    const next = h('button', {type: 'button', class: 'btn btn-primary btn-big', 'data-autofocus': true, onclick: guarded(() => done ? summaryScreen(session.id) : nextItem())}, done ? 'See the summary' : 'Next question', icon('next'));
    show([bar(r.progress, true, item), h('article', {class: 'stage enter', 'data-family': DS.family(item.exercise)},
      h('span', {class: 'measure-mark', 'aria-hidden': 'true'}, icon('check')), h('h1', {role: 'status', class: 'prompt', text: 'Got it'}),
      h('p', {class: 'feedback-text', style: 'margin-top:16px', text: 'This test doesn’t show the answers along the way. The result comes at the end.'}), h('div', {class: 'next'}, next))], true);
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
    const title = !s.answered ? 'No answer this time' : start ? 'Here’s your starting point.' : !scored.length ? 'Test finished' : share === 1 ? 'Without a single mistake.' : share >= .8 ? 'A beautiful lesson.' : share >= .5 ? 'A good lesson.' : 'A demanding lesson.';
    const lead = !scored.length ? 'Nothing to correct here.' : `${right} of ${scored.length} answers right.${start ? ' This isn’t a grade: it helps choose your first lessons.' : ''}`;
    const gained = s.newly_mastered, blocks = s.blocks.filter((b, i, all) => b.answered && all.findIndex(x => x.exercise === b.exercise && x.level === b.level && x.answered) === i), t = s.pitch_threshold, plan = s.next_plan || [];
    const ear = t && t.threshold_cents ? t.threshold_cents <= 12 ? 'Your ear hears the tiniest differences. Impressive!' : t.threshold_cents <= 35 ? 'Your ear is already sharp: you hear very small differences.' : 'You hear clear gaps; the smallest ones still escape you, and that’s normal. Take this test again in a few weeks to compare.' : t ? 'The sharp-ear test will need another go: this time it isn’t conclusive.' : null;
    const big = h('section', {class: 'stagebox on-stage stack', style: 'gap:24px'}, h('div', {class: 'verdict-big'}, h('p', {text: `${fmt.KIND[s.session.kind]}, ${fmt.dateShort(s.session.created_at)}`}), h('h1', {text: title}), h('p', {text: lead})),
      scored.length ? h('div', {class: 'bigdots', role: 'img', 'aria-label': lead}, scored.map(a => h('i', {class: a.correct ? 'ok' : 'ko'}, icon(a.correct ? 'check' : 'close')))) : null,
      gained.length ? h('ul', {class: 'advice'}, gained.map(m => h('li', {}, icon('flag'), h('p', {}, h('strong', {text: 'New step cleared: '}), titleOf(m.exercise))))) : null,
      h('div', {class: 'cluster'}, h('button', {type: 'button', class: 'btn btn-primary btn-big', 'data-autofocus': true, onclick: () => { params.delete('bilan'); begin({kind: 'seance'}); }}, start ? 'Do my first lesson' : 'One more lesson'), h('a', {class: 'btn btn-big', href: HOME, text: 'Home'}), h('a', {class: 'btn btn-quiet', href: '/web/progression.html', text: 'My progress'})));
    // Le pari du réseau : ce qu'il attendait de la leçon entière, d'après ce qu'il avait enregistré avant chaque réponse.
    const bet = h('section', {class: 'section bet', hidden: true, 'aria-labelledby': 'b-bet'});
    if (!start && scored.length >= 4) DS.call(`/api/learn/sessions/${encodeURIComponent(sid)}/pari`).then(b => { const node = DS.foresee.bet(b); if (node.length) { bet.replaceChildren(...node); bet.hidden = false; } }).catch(() => {});
    show([h('div', {class: 'page-narrow summary'}, big, bet,
      blocks.length > 1 || ear ? h('section', {class: 'section', 'aria-labelledby': 'b-work'}, h('h2', {id: 'b-work', text: 'Exercise by exercise'}), h('ul', {class: 'log'}, blocks.map(b => {
        const list = mine.filter(a => a.exercise === b.exercise && a.level === b.level).map(a => a.correct), test = b.exercise === 'hauteur-seuil';
        return h('li', {}, h('div', {}, h('div', {}, h('h3', {text: titleOf(b.exercise)}), h('p', {class: 'muted', text: test ? ear || 'Test done.' : `${list.filter(Boolean).length} of ${list.length}`})), test ? null : DS.viz.answerDots(list)));
      }))) : null,
      s.errors.length && !start ? h('section', {class: 'section', 'aria-labelledby': 'b-err'}, h('h2', {id: 'b-err', text: 'Watch out for'}), h('ul', {class: 'advice'}, s.errors.slice(0, 3).map(e => h('li', {}, icon('ear'), h('p', {}, h('strong', {text: titleOf(e.exercise)}), ` ${DS.simple(e.error)}.`))))) : null,
      plan.length ? h('section', {class: 'section', 'aria-labelledby': 'b-next'}, h('h2', {id: 'b-next', text: 'For next time'}), h('ol', {class: 'lesson'}, plan.slice(0, 3).map(b => h('li', {}, h('div', {}, h('h3', {text: titleOf(b.exercise)}), h('p', {text: reasonFr(b)})), h('a', {class: 'btn', href: `/web/seance.html?exercise=${encodeURIComponent(b.exercise)}&level=${b.level}`, text: 'Play'}))))) : null)], false);
  }
})(window.DS);
