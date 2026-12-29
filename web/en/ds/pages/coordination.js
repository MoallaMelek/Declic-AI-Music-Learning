'use strict';
/* Suis-je dans le rythme ? Un enregistrement et sa partition : le réseau de coordination de l'équipe (GraphNet, poids vérifiés)
   place chaque note, trop tôt, au bon moment ou trop tard. L'enregistrement n'est pas conservé et les niveaux ne changent pas. */
(function (DS) {
  const {h, api, call, fmt, icon} = DS, NAMES = DS.INSTRUMENTS, field = DS.field;
  DS.boot({page: 'workshop', title: 'Play in time', needsProfile: true, load});

  async function load(ctx) {
    let useExample = null;
    const [st, past, shelf, ready] = await Promise.all([api.coordinationStatus(), api.takes(ctx.id), call(`/api/morceaux/${encodeURIComponent(ctx.id)}`).catch(() => ({songs: []})), DS.people.examples('solo', d => useExample(d))]);
    if (ctx.stale()) return null;
    let takes = past.analyses;
    const result = h('section', {class: 'stack', 'aria-live': 'polite', tabindex: '-1', style: 'outline:0'}), list = h('section', {class: 'block'});
    const open = async id => { try { show(await api.take(ctx.id, id)); } catch (e) { DS.problem(result, e, () => open(id)); } };
    function history() {
      list.hidden = !takes.length;
      list.replaceChildren(h('h2', {text: 'Your tries'}), h('ul', {class: 'log'}, takes.map(t => h('li', {}, h('a', {href: `?analyse=${encodeURIComponent(t.id)}`, onclick: e => { e.preventDefault(); open(t.id); }}, h('div', {}, h('h3', {text: `${t.piece}, try ${t.attempt}`}),
        h('p', {class: 'muted', text: `${NAMES[t.instrument] || t.instrument}, ${t.summary.notes} notes heard`})), h('span', {class: 'fine', text: fmt.dateShort(t.created_at)}))))));
    }
    function show(a) {
      result.replaceChildren(...report(a, ctx), h('div', {}, h('button', {type: 'button', class: 'link-button', text: 'Delete this try', onclick: async () => {
        if (!await DS.confirmDialog({title: 'Delete this try?', body: 'The rest of your progress doesn’t change.', confirm: 'Delete', danger: true})) return;
        try { await api.deleteTake(ctx.id, a.id); takes = takes.filter(x => x.id !== a.id); result.replaceChildren(); history(); } catch (e) { DS.toast(e.message); }
      }})));
      result.focus({preventScroll: true}); result.scrollIntoView({block: 'start', behavior: DS.notes.calm() ? 'auto' : 'smooth'});
    }
    history();
    const wanted = new URLSearchParams(location.search).get('analyse'); if (wanted && takes.some(t => t.id === wanted)) setTimeout(() => open(wanted), 0);
    return h('div', {class: 'page'}, h('a', {class: 'back', href: '/web/atelier.html'}, icon('back'), 'The studio'),
      h('header', {class: 'page-head tool-head'}, h('div', {class: 'stack'}, h('h1', {text: 'Play in time'}), h('p', {text: 'For bowed strings and wind instruments. DÉCLIC tells you which notes come too early or too late.'})), DS.plates.tool('rhythm')),
      st.available && ready ? h('section', {class: 'block', style: 'margin-top:0;margin-bottom:44px'}, h('h2', {text: 'Try without an instrument'}), ready) : null,
      st.available ? form(ctx, st, shelf.songs, a => { takes = [a, ...takes]; history(); show(a); }, f => { useExample = f; }) : h('div', {class: 'empty'}, h('h2', {text: 'Not available on this computer'}), h('p', {text: 'Something is missing. The other activities work normally.'})), result, list);
  }

  // Hauteur réelle des instruments graves : le même air sonne une ou deux octaves plus bas.
  const OCTAVE = {violoncelle: -12, basson: -12, trombone: -12, contrebasse: -24, tuba: -24};
  function form(ctx, st, songs, done, offer) {
    let audio = null, score = null, parts = [], touched = false, song = null;
    const error = h('p', {class: 'form-error', role: 'alert'}), status = h('p', {class: 'muted', role: 'status'});
    const audioPick = DS.filePick({id: 'c-audio', accept: DS.recorder.LISTS.sound, onchange: e => setAudio(e.target.files[0] || null)}), mic = DS.micButton(f => { audioPick.ready('Your microphone take'); setAudio(f, true); }, t => { error.textContent = t; }), scorePick = DS.filePick({id: 'c-score', accept: '.musicxml,.xml,.mxl,.mid,.midi', onchange: e => setScore(e.target.files[0] || null)});
    const instrument = h('select', {id: 'c-instrument'}, h('option', {value: '', text: 'Choose'}), st.instruments.map(i => h('option', {value: i, text: NAMES[i] || i})));
    const piece = h('input', {class: 'input', id: 'c-piece', maxlength: '80', autocomplete: 'off'}), part = h('select', {id: 'c-part'}), partBox = field('c-part', 'Which part do you play?', part); partBox.hidden = true;
    const tempo = h('input', {class: 'input', id: 'c-tempo', type: 'number', min: '21', max: '300', step: '0.1'}), start = h('input', {class: 'input', id: 'c-start', type: 'number', min: '0', max: '180', step: '0.01', value: '0', oninput: () => { touched = true; }});
    const confirm = h('input', {type: 'checkbox', id: 'c-confirm'}), confirmBox = h('label', {}, confirm, ' Yes, this is the score for this recording.'), scoreBox = field('c-score', 'The score', scorePick, 'MusicXML or MIDI file.'), submit = h('button', {type: 'submit', class: 'btn btn-primary btn-big', text: 'Check my rhythm'});
    const tune = h('select', {id: 'c-song', onchange: () => { song = songs.find(s => s.id === tune.value) || null; scoreBox.hidden = !!song; partBox.hidden = !!song || parts.length < 2; confirmBox.hidden = !!song; if (song) piece.value = song.title; error.textContent = ''; }}, h('option', {value: '', text: 'No, I have my own score'}), songs.map(s => h('option', {value: s.id, text: s.title})));
    async function setAudio(f, recorded) { audio = null; error.textContent = ''; if (!f) return; const name = f.name;
      try { f = await DS.sound(f); } catch (e) { error.textContent = e.message; return; } audio = f; if (!piece.value && !recorded) piece.value = name.replace(/\.[^.]+$/, '').slice(0, 80);
      try { const s = await DS.firstSound(f); if (!touched) start.value = String(s.start); } catch (e) { /* le serveur dira si le fichier est illisible */ } }
    async function setScore(f) {
      score = f; partBox.hidden = true; if (!f) return; status.textContent = 'I’m reading the score…';
      try { const r = await api.readScore({reference_name: f.name, reference_b64: await DS.base64(f)}); parts = r.parts; part.replaceChildren(...parts.map((p, i) => h('option', {value: p.id, text: DS.partName(p, i)}))); partBox.hidden = parts.length < 2; status.textContent = 'Score read.'; }
      catch (e) { score = null; status.textContent = ''; error.textContent = DS.plain(e.message); }
    }
    async function example(d) {
      song = null; tune.value = ''; scoreBox.hidden = confirmBox.hidden = false; error.textContent = ''; const m = d.members[0], bytes = x => Uint8Array.from(atob(x), c => c.charCodeAt(0));
      audio = new File([bytes(m.audio_b64)], m.audio_name, {type: 'audio/wav'}); await setScore(new File([bytes(d.reference_b64)], d.reference_name)); audioPick.ready(d.title); scorePick.ready(d.piece); part.value = m.part; instrument.value = m.instrument; piece.value = d.title; tempo.value = d.tempo_bpm; start.value = d.start_s; touched = true; confirm.checked = true;
      if (heard.src) URL.revokeObjectURL(heard.src); heard.src = URL.createObjectURL(audio); heard.hidden = false; status.textContent = 'Listen to the take if you like, then press “Check my rhythm”.'; submit.scrollIntoView({block: 'center', behavior: DS.notes.calm() ? 'auto' : 'smooth'});
    }
    // Avec un morceau de DÉCLIC, ta vitesse et ton départ se trouvent tout seuls : on suit d'abord la mélodie.
    async function follow(onStage) {
      const at = [tempo.value ? Number(tempo.value) : null, touched && Number(start.value) ? Number(start.value) : null], tried = OCTAVE[instrument.value] || 0;
      if (at[0] == null || at[1] == null) {
        const r = await DS.recorder.send(`/api/morceaux/${encodeURIComponent(ctx.id)}/${song.id}/ecoute`, {method: 'POST', headers: {'content-type': 'audio/wav'}, body: await wave(audio)}), d = await r.json().catch(() => ({})); if (!r.ok) throw Error(typeof d.detail === 'string' ? d.detail : 'The take couldn’t be sent.');
        const got = await DS.recorder.follow(`/api/atelier/${encodeURIComponent(ctx.id)}/jobs/${d.token}`, {onStage}), pace = got.recognised ? DS.paceOf(song, got.notes) : null;
        if (!pace) throw Error(`I didn’t recognize “${song.title}” in this take. Nothing is counted.`);
        sent = {tempo: at[0] ?? pace.bpm, start: at[1] ?? pace.start}; score = DS.songMidi(song, sent.tempo, tried + (got.shift || 0)); return;
      }
      score = DS.songMidi(song, at[0], tried); sent = {tempo: at[0], start: at[1]};
    }
    const wave = async f => /\.flac$/i.test(f.name) ? (await DS.recorder.fromFile(f)).file : f;
    let sent = null; const heard = h('audio', {controls: true, hidden: true, 'aria-label': 'The example take'}); offer(example);
    async function send(e) {
      e.preventDefault(); error.textContent = '';
      const lack = !audio ? 'Choose your recording.' : !song && !score ? 'Choose the score, or a DÉCLIC piece.' : !instrument.value ? 'Choose your instrument.' : !piece.value.trim() ? 'Give the piece a name.' : !song && !confirm.checked ? 'Tick the box: it really is the right score.' : null;
      if (lack) { error.textContent = lack; return; }
      submit.disabled = true; const wait = DS.waiting({word: 'I’m listening to every note…'}); status.replaceChildren(wait.node); wait.node.scrollIntoView({block: 'center'});
      try {
        if (song) { wait.part(0, 35); await follow(p => wait.set(p?.percent)); } wait.part(song ? 35 : 0, 100);
        const body = {learner: ctx.id, instrument: instrument.value, piece: piece.value.trim(), confirmed: true, reference_name: score.name, reference_b64: await DS.base64(score), part: !song && parts.length > 1 ? part.value : null, tempo_bpm: song ? sent.tempo : tempo.value ? Number(tempo.value) : null, start_s: song ? sent.start : Number(start.value || 0), audio_b64: await DS.base64(audio)}, a = await DS.watched(wait, token => api.analyseTake(body, token));
        await wait.done(); status.textContent = ''; done(a);
      } catch (x) { wait.stop(); status.textContent = ''; error.textContent = DS.plain(x.message); } finally { submit.disabled = false; }
    }
    return h('form', {class: 'panel stack', novalidate: true, onsubmit: send}, h('h2', {text: 'Your take'}),
      h('div', {class: 'at-fields'}, h('div', {class: 'stack', style: 'gap:10px'}, field('c-audio', 'Your recording', audioPick, 'A sound or a video, in any format. I listen to the first three minutes.'), h('div', {}, mic)), h('div', {class: 'stack', style: 'gap:18px'}, field('c-song', 'Is it a DÉCLIC piece?', tune, 'If so, I find your speed on my own.'), scoreBox)),
      h('div', {class: 'at-fields'}, field('c-instrument', 'Your instrument', instrument), field('c-piece', 'Name of the piece', piece), partBox),
      h('details', {}, h('summary', {text: 'Speed and start'}), h('div', {class: 'at-fields'}, field('c-tempo', 'Metronome speed', tempo, 'Empty: the one in the score.'), field('c-start', 'The first note comes at (seconds)', start, 'DÉCLIC finds it on its own.'))),
      confirmBox, heard, error, h('div', {class: 'cluster'}, submit), status);
  }

  function report(a, ctx) {
    const s = a.summary, st = DS.steady(a.notes, s.tolerance_ms), ok = st.ok, early = st.list.filter(n => n.offset_ms < -s.tolerance_ms).length, late = s.notes - ok - early;
    const head = (title, text) => h('section', {class: 'stagebox on-stage'}, h('div', {class: 'verdict-big'}, h('h2', {text: title}), h('p', {text: `${a.piece}: ${text[0].toLowerCase()}${text.slice(1)}`})));
    if (s.alignment_suspect) return [head('I can’t follow', 'The speed, the start or the chosen part probably doesn’t match this recording.'), h('p', {text: 'Check “Speed and start”, then try again. Nothing is counted as a mistake.'})];
    const share = ok / s.notes, lag = s.median_offset_ms, shifted = share >= .7 && Math.abs(lag) >= s.tolerance_ms, title = shifted ? `Steady, but ${lag > 0 ? 'late' : 'early'}.` : share >= .9 ? 'You’re in time.' : share >= .7 ? 'Almost in time.' : 'The tempo still slips away from you.';
    const lean = shifted ? lag > 0 ? 'Your notes flow well, but everything comes after the beat. Prepare the first note a little earlier.' : 'Your notes flow well, but everything comes before the beat. Listen to the pulse before you start.' : ok === s.notes ? null : early > 2 * late && early > 2 ? 'When you’re off, it’s because you play too early. Breathe and wait for the beat.' : late > 2 * early && late > 2 ? 'When you’re off, it’s because you play too late. Prepare the next note a little earlier.' : 'You drift both ways: listen closely to the pulse.';
    const c = a.fusion && a.fusion.conseil, me = {key: null, name: ctx.learner.name, learner: ctx.id};
    return [head(title, shifted ? `${ok} of ${s.notes} notes evenly spaced, but the whole thing comes ${fmt.num(Math.abs(lag) / 1000, 2)} seconds too ${lag > 0 ? 'late' : 'early'}.` : `${ok} of ${s.notes} notes on time.`), c && c.status === 'ok' ? h('section', {class: 'block', 'aria-labelledby': 'toi'}, h('h2', {id: 'toi', text: 'Just for you'}), DS.people.letter(c)) : null, view(a, st, shifted),
      h('ul', {class: 'advice'}, lean ? h('li', {}, icon('rhythm'), h('p', {text: lean})) : h('li', {class: 'is-good'}, icon('check'), h('p', {text: 'No misplaced note in this passage.'})), h('li', {class: st.range <= 120 ? 'is-good' : null}, icon(st.range <= 120 ? 'check' : 'tap'), h('p', {text: speed(st)})), null),
      shifted ? null : fixes(a, st), DS.foresee.cross(a.fusion, {summary: a.summary}), DS.people.proof({analysis: a.id, members: [me]}), h('p', {}, h('a', {href: '/web/prediction.html#bilan', text: 'All your recordings'})), numbers(a), h('p', {class: 'fine', text: 'This is an estimate: it can be wrong about a single note.'})].filter(Boolean);
  }
  // La vitesse d'ensemble : ce que fait la dérive lente entre le début, le milieu et la fin.
  function speed(st) {
    if (st.range <= 120) return 'Your speed stayed steady.';
    const a = st.middle - st.start, b = st.end - st.middle, move = v => v > 60 ? 'you slow down' : v < -60 ? 'you speed up' : 'you hold the speed';
    return a > 60 && b > 60 ? 'Your speed drops little by little.' : a < -60 && b < -60 ? 'Your speed rises little by little.' : Math.abs(a) <= 60 && Math.abs(b) <= 60 ? 'Your speed moves a little along the way. That’s lively, but keep an ear on the pulse.' : `At first ${move(a)}, then ${move(b)}. That’s common in a musical phrase: it’s up to you whether you meant it.`;
  }
  function view(a, st, shifted) {
    const slot = h('div'), say = h('p', {class: 'fine'}), sets = [['Note by note', st.list, 'Each note compared with the ones around it.'], ['With a metronome', a.notes, 'The same take against a metronome that never moves: a speed that breathes looks off.']];
    const bar = h('div', {class: 'chips', role: 'group', 'aria-label': 'Compare'}, sets.map(([t], i) => h('button', {type: 'button', class: 'chip', text: t, onclick: () => show(i)})));
    function show(i) { [...bar.children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))); say.textContent = sets[i][2]; slot.replaceChildren(DS.timing(sets[i][1], a.summary.tolerance_ms)); }
    show(shifted ? 1 : 0); return h('div', {class: 'stack'}, h('div', {class: 'cluster'}, bar, say), slot);
  }
  const bar = m => m ? `Bar ${m}` : 'Note';
  function fixes(a, st) {
    const off = st.list.map((n, i) => ({...n, i})).filter(n => Math.abs(n.offset_ms) > a.summary.tolerance_ms).sort((x, y) => Math.abs(y.offset_ms) - Math.abs(x.offset_ms)).slice(0, 5).sort((x, y) => x.i - y.i);
    return off.length ? h('section', {}, h('h2', {style: 'margin:26px 0 18px', text: 'The most off-beat'}), h('ul', {class: 'fixes'}, off.map(n => h('li', {}, h('span', {text: n.measure ? bar(n.measure) : `at ${fmt.num(n.expected_s, 1)} s`}), h('p', {}, 'The ', h('b', {text: DS.notes.nameOf(n.midi)}), n.offset_ms < 0 ? ' comes too early. Let the note before it last.' : ' comes too late. Prepare your movement a little earlier.'))))) : null;
  }
  // Pour qui veut les chiffres : les mêmes mesures qu'avant, au complet.
  function numbers(a) {
    const s = a.summary, ms = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt.num(Math.abs(v), 0)} ms`, row = (k, v) => h('tr', {}, h('th', {scope: 'row', text: k}), h('td', {text: String(v)}));
    return h('details', {}, h('summary', {text: 'Details for musicians'}), h('div', {class: 'stack'}, h('table', {}, h('tbody', {}, row(`Notes within ${s.tolerance_ms} ms of the metronome`, fmt.pct(s.within_tolerance)), row('Median offset (negative: early)', ms(s.median_offset_ms)), row('Average offset, ignoring sign', `${fmt.num(s.mean_absolute_offset_ms, 0)} ms`), row('Spread', `${fmt.num(s.dispersion_ms, 0)} ms`), row('Early, late', `${s.early}, ${s.late}`), a.fusion?.trend ? row(`Since try ${a.fusion.trend.previous_attempt}`, DS.plain(a.fusion.trend.verdict)) : null)),
      h('div', {class: 'at-scroll', tabindex: '0', role: 'group', 'aria-label': 'Note by note', style: 'max-height:320px;overflow:auto'}, h('table', {}, h('thead', {}, h('tr', {}, ['Note', 'Expected time', 'Offset'].map(x => h('th', {scope: 'col', text: x})))), h('tbody', {}, a.notes.map(n => h('tr', {}, h('td', {text: DS.notes.nameOf(n.midi)}), h('td', {text: `${fmt.num(n.expected_s, 2)} s`}), h('td', {text: ms(n.offset_ms)}))))))));
  }
})(window.DS);
