'use strict';
/* Suis-je dans le rythme ? Un enregistrement et sa partition : le réseau de coordination de l'équipe (GraphNet, poids vérifiés)
   place chaque note, trop tôt, au bon moment ou trop tard. L'enregistrement n'est pas conservé et les niveaux ne changent pas. */
(function (DS) {
  const {h, api, call, fmt, icon} = DS, NAMES = DS.INSTRUMENTS, field = DS.field;
  DS.boot({page: 'workshop', title: 'Jouer dans le temps', needsProfile: true, load});

  async function load(ctx) {
    let useExample = null;
    const [st, past, shelf, ready] = await Promise.all([api.coordinationStatus(), api.takes(ctx.id), call(`/api/morceaux/${encodeURIComponent(ctx.id)}`).catch(() => ({songs: []})), DS.people.examples('solo', d => useExample(d))]);
    if (ctx.stale()) return null;
    let takes = past.analyses;
    const result = h('section', {class: 'stack', 'aria-live': 'polite', tabindex: '-1', style: 'outline:0'}), list = h('section', {class: 'block'});
    const open = async id => { try { show(await api.take(ctx.id, id)); } catch (e) { DS.problem(result, e, () => open(id)); } };
    function history() {
      list.hidden = !takes.length;
      list.replaceChildren(h('h2', {text: 'Tes essais'}), h('ul', {class: 'log'}, takes.map(t => h('li', {}, h('a', {href: `?analyse=${encodeURIComponent(t.id)}`, onclick: e => { e.preventDefault(); open(t.id); }}, h('div', {}, h('h3', {text: `${t.piece}, essai ${t.attempt}`}),
        h('p', {class: 'muted', text: `${NAMES[t.instrument] || t.instrument}, ${t.summary.notes} notes écoutées`})), h('span', {class: 'fine', text: fmt.dateShort(t.created_at)}))))));
    }
    function show(a) {
      result.replaceChildren(...report(a, ctx), h('div', {}, h('button', {type: 'button', class: 'link-button', text: 'Supprimer cet essai', onclick: async () => {
        if (!await DS.confirmDialog({title: 'Supprimer cet essai ?', body: 'Tes autres progrès ne changent pas.', confirm: 'Supprimer', danger: true})) return;
        try { await api.deleteTake(ctx.id, a.id); takes = takes.filter(x => x.id !== a.id); result.replaceChildren(); history(); } catch (e) { DS.toast(e.message); }
      }})));
      result.focus({preventScroll: true}); result.scrollIntoView({block: 'start', behavior: DS.notes.calm() ? 'auto' : 'smooth'});
    }
    history();
    const wanted = new URLSearchParams(location.search).get('analyse'); if (wanted && takes.some(t => t.id === wanted)) setTimeout(() => open(wanted), 0);
    return h('div', {class: 'page'}, h('a', {class: 'back', href: '/web/atelier.html'}, icon('back'), 'L’atelier'),
      h('header', {class: 'page-head tool-head'}, h('div', {class: 'stack'}, h('h1', {text: 'Jouer dans le temps'}), h('p', {text: 'Pour les instruments à cordes frottées et à vent. DÉCLIC te dit quelles notes arrivent trop tôt ou trop tard.'})), DS.plates.tool('rhythm')),
      st.available && ready ? h('section', {class: 'block', style: 'margin-top:0;margin-bottom:44px'}, h('h2', {text: 'Essayer sans instrument'}), ready) : null,
      st.available ? form(ctx, st, shelf.songs, a => { takes = [a, ...takes]; history(); show(a); }, f => { useExample = f; }) : h('div', {class: 'empty'}, h('h2', {text: 'Pas disponible sur cet ordinateur'}), h('p', {text: 'Il manque une ressource. Les autres activités fonctionnent normalement.'})), result, list);
  }

  // Hauteur réelle des instruments graves : le même air sonne une ou deux octaves plus bas.
  const OCTAVE = {violoncelle: -12, basson: -12, trombone: -12, contrebasse: -24, tuba: -24};
  function form(ctx, st, songs, done, offer) {
    let audio = null, score = null, parts = [], touched = false, song = null;
    const error = h('p', {class: 'form-error', role: 'alert'}), status = h('p', {class: 'muted', role: 'status'});
    const audioPick = DS.filePick({id: 'c-audio', accept: DS.recorder.LISTS.sound, onchange: e => setAudio(e.target.files[0] || null)}), mic = DS.micButton(f => { audioPick.ready('Ta prise au micro'); setAudio(f, true); }, t => { error.textContent = t; }), scorePick = DS.filePick({id: 'c-score', accept: '.musicxml,.xml,.mxl,.mid,.midi', onchange: e => setScore(e.target.files[0] || null)});
    const instrument = h('select', {id: 'c-instrument'}, h('option', {value: '', text: 'Choisis'}), st.instruments.map(i => h('option', {value: i, text: NAMES[i] || i})));
    const piece = h('input', {class: 'input', id: 'c-piece', maxlength: '80', autocomplete: 'off'}), part = h('select', {id: 'c-part'}), partBox = field('c-part', 'Quelle partie joues-tu ?', part); partBox.hidden = true;
    const tempo = h('input', {class: 'input', id: 'c-tempo', type: 'number', min: '21', max: '300', step: '0.1'}), start = h('input', {class: 'input', id: 'c-start', type: 'number', min: '0', max: '180', step: '0.01', value: '0', oninput: () => { touched = true; }});
    const confirm = h('input', {type: 'checkbox', id: 'c-confirm'}), confirmBox = h('label', {}, confirm, ' C’est bien la partition de cet enregistrement.'), scoreBox = field('c-score', 'La partition', scorePick, 'Fichier MusicXML ou MIDI.'), submit = h('button', {type: 'submit', class: 'btn btn-primary btn-big', text: 'Vérifier mon rythme'});
    const tune = h('select', {id: 'c-song', onchange: () => { song = songs.find(s => s.id === tune.value) || null; scoreBox.hidden = !!song; partBox.hidden = !!song || parts.length < 2; confirmBox.hidden = !!song; if (song) piece.value = song.title; error.textContent = ''; }}, h('option', {value: '', text: 'Non, j’ai ma partition'}), songs.map(s => h('option', {value: s.id, text: s.title})));
    async function setAudio(f, recorded) { audio = null; error.textContent = ''; if (!f) return; const name = f.name;
      try { f = await DS.sound(f); } catch (e) { error.textContent = e.message; return; } audio = f; if (!piece.value && !recorded) piece.value = name.replace(/\.[^.]+$/, '').slice(0, 80);
      try { const s = await DS.firstSound(f); if (!touched) start.value = String(s.start); } catch (e) { /* le serveur dira si le fichier est illisible */ } }
    async function setScore(f) {
      score = f; partBox.hidden = true; if (!f) return; status.textContent = 'Je lis la partition…';
      try { const r = await api.readScore({reference_name: f.name, reference_b64: await DS.base64(f)}); parts = r.parts; part.replaceChildren(...parts.map((p, i) => h('option', {value: p.id, text: DS.partName(p, i)}))); partBox.hidden = parts.length < 2; status.textContent = 'Partition lue.'; }
      catch (e) { score = null; status.textContent = ''; error.textContent = DS.plain(e.message); }
    }
    async function example(d) {
      song = null; tune.value = ''; scoreBox.hidden = confirmBox.hidden = false; error.textContent = ''; const m = d.members[0], bytes = x => Uint8Array.from(atob(x), c => c.charCodeAt(0));
      audio = new File([bytes(m.audio_b64)], m.audio_name, {type: 'audio/wav'}); await setScore(new File([bytes(d.reference_b64)], d.reference_name)); audioPick.ready(d.title); scorePick.ready(d.piece); part.value = m.part; instrument.value = m.instrument; piece.value = d.title; tempo.value = d.tempo_bpm; start.value = d.start_s; touched = true; confirm.checked = true;
      if (heard.src) URL.revokeObjectURL(heard.src); heard.src = URL.createObjectURL(audio); heard.hidden = false; status.textContent = 'Écoute la prise si tu veux, puis appuie sur « Vérifier mon rythme ».'; submit.scrollIntoView({block: 'center', behavior: DS.notes.calm() ? 'auto' : 'smooth'});
    }
    // Avec un morceau de DÉCLIC, ta vitesse et ton départ se trouvent tout seuls : on suit d'abord la mélodie.
    async function follow(onStage) {
      const at = [tempo.value ? Number(tempo.value) : null, touched && Number(start.value) ? Number(start.value) : null], tried = OCTAVE[instrument.value] || 0;
      if (at[0] == null || at[1] == null) {
        const r = await DS.recorder.send(`/api/morceaux/${encodeURIComponent(ctx.id)}/${song.id}/ecoute`, {method: 'POST', headers: {'content-type': 'audio/wav'}, body: await wave(audio)}), d = await r.json().catch(() => ({})); if (!r.ok) throw Error(typeof d.detail === 'string' ? d.detail : 'La prise n’a pas pu être envoyée.');
        const got = await DS.recorder.follow(`/api/atelier/${encodeURIComponent(ctx.id)}/jobs/${d.token}`, {onStage}), pace = got.recognised ? DS.paceOf(song, got.notes) : null;
        if (!pace) throw Error(`Je n’ai pas reconnu « ${song.title} » dans cette prise. Rien n’est compté.`);
        sent = {tempo: at[0] ?? pace.bpm, start: at[1] ?? pace.start}; score = DS.songMidi(song, sent.tempo, tried + (got.shift || 0)); return;
      }
      score = DS.songMidi(song, at[0], tried); sent = {tempo: at[0], start: at[1]};
    }
    const wave = async f => /\.flac$/i.test(f.name) ? (await DS.recorder.fromFile(f)).file : f;
    let sent = null; const heard = h('audio', {controls: true, hidden: true, 'aria-label': 'La prise de l’exemple'}); offer(example);
    async function send(e) {
      e.preventDefault(); error.textContent = '';
      const lack = !audio ? 'Choisis ton enregistrement.' : !song && !score ? 'Choisis la partition, ou un morceau de DÉCLIC.' : !instrument.value ? 'Choisis ton instrument.' : !piece.value.trim() ? 'Donne un nom au morceau.' : !song && !confirm.checked ? 'Coche la case : c’est bien la bonne partition.' : null;
      if (lack) { error.textContent = lack; return; }
      submit.disabled = true; const wait = DS.waiting({word: 'J’écoute chaque note…'}); status.replaceChildren(wait.node); wait.node.scrollIntoView({block: 'center'});
      try {
        if (song) { wait.part(0, 35); await follow(p => wait.set(p?.percent)); } wait.part(song ? 35 : 0, 100);
        const body = {learner: ctx.id, instrument: instrument.value, piece: piece.value.trim(), confirmed: true, reference_name: score.name, reference_b64: await DS.base64(score), part: !song && parts.length > 1 ? part.value : null, tempo_bpm: song ? sent.tempo : tempo.value ? Number(tempo.value) : null, start_s: song ? sent.start : Number(start.value || 0), audio_b64: await DS.base64(audio)}, a = await DS.watched(wait, token => api.analyseTake(body, token));
        await wait.done(); status.textContent = ''; done(a);
      } catch (x) { wait.stop(); status.textContent = ''; error.textContent = DS.plain(x.message); } finally { submit.disabled = false; }
    }
    return h('form', {class: 'panel stack', novalidate: true, onsubmit: send}, h('h2', {text: 'Ta prise'}),
      h('div', {class: 'at-fields'}, h('div', {class: 'stack', style: 'gap:10px'}, field('c-audio', 'Ton enregistrement', audioPick, 'Un son ou une vidéo, dans n’importe quel format. J’écoute les trois premières minutes.'), h('div', {}, mic)), h('div', {class: 'stack', style: 'gap:18px'}, field('c-song', 'C’est un morceau de DÉCLIC ?', tune, 'Dans ce cas, je trouve ta vitesse tout seul.'), scoreBox)),
      h('div', {class: 'at-fields'}, field('c-instrument', 'Ton instrument', instrument), field('c-piece', 'Nom du morceau', piece), partBox),
      h('details', {}, h('summary', {text: 'Vitesse et départ'}), h('div', {class: 'at-fields'}, field('c-tempo', 'Vitesse du métronome', tempo, 'Vide : celle de la partition.'), field('c-start', 'La première note arrive à (secondes)', start, 'DÉCLIC la cherche tout seul.'))),
      confirmBox, heard, error, h('div', {class: 'cluster'}, submit), status);
  }

  function report(a, ctx) {
    const s = a.summary, st = DS.steady(a.notes, s.tolerance_ms), ok = st.ok, early = st.list.filter(n => n.offset_ms < -s.tolerance_ms).length, late = s.notes - ok - early;
    const head = (title, text) => h('section', {class: 'stagebox on-stage'}, h('div', {class: 'verdict-big'}, h('h2', {text: title}), h('p', {text: `${a.piece} : ${text[0].toLowerCase()}${text.slice(1)}`})));
    if (s.alignment_suspect) return [head('Je n’arrive pas à suivre', 'La vitesse, le départ ou la partie choisie ne correspond sans doute pas à cet enregistrement.'), h('p', {text: 'Vérifie « Vitesse et départ », puis réessaie. Rien n’est compté comme une erreur.'})];
    const share = ok / s.notes, lag = s.median_offset_ms, shifted = share >= .7 && Math.abs(lag) >= s.tolerance_ms, title = shifted ? `Régulier, mais en ${lag > 0 ? 'retard' : 'avance'}.` : share >= .9 ? 'Tu es dans le temps.' : share >= .7 ? 'Presque dans le temps.' : 'Le tempo t’échappe encore.';
    const lean = shifted ? lag > 0 ? 'Tes notes s’enchaînent bien, mais tout arrive après le temps. Prépare la première note un peu avant.' : 'Tes notes s’enchaînent bien, mais tout arrive avant le temps. Écoute la pulsation avant de partir.' : ok === s.notes ? null : early > 2 * late && early > 2 ? 'Quand tu te trompes, c’est en jouant trop tôt. Respire et attends le temps.' : late > 2 * early && late > 2 ? 'Quand tu te trompes, c’est en jouant trop tard. Prépare la note suivante un peu avant.' : 'Tes écarts vont dans les deux sens : écoute bien la pulsation.';
    const c = a.fusion && a.fusion.conseil, me = {key: null, name: ctx.learner.name, learner: ctx.id};
    return [head(title, shifted ? `${ok} notes bien espacées sur ${s.notes}, mais l’ensemble arrive ${fmt.num(Math.abs(lag) / 1000, 2)} seconde trop ${lag > 0 ? 'tard' : 'tôt'}.` : `${ok} notes au bon moment sur ${s.notes}.`), c && c.status === 'ok' ? h('section', {class: 'block', 'aria-labelledby': 'toi'}, h('h2', {id: 'toi', text: 'Rien que pour toi'}), DS.people.letter(c)) : null, view(a, st, shifted),
      h('ul', {class: 'advice'}, lean ? h('li', {}, icon('rhythm'), h('p', {text: lean})) : h('li', {class: 'is-good'}, icon('check'), h('p', {text: 'Aucune note mal placée sur ce passage.'})), h('li', {class: st.range <= 120 ? 'is-good' : null}, icon(st.range <= 120 ? 'check' : 'tap'), h('p', {text: speed(st)})), null),
      shifted ? null : fixes(a, st), DS.foresee.cross(a.fusion, {summary: a.summary}), DS.people.proof({analysis: a.id, members: [me]}), h('p', {}, h('a', {href: '/web/prediction.html#bilan', text: 'Tous tes enregistrements'})), numbers(a), h('p', {class: 'fine', text: 'C’est une estimation : elle peut se tromper sur une note isolée.'})].filter(Boolean);
  }
  // La vitesse d'ensemble : ce que fait la dérive lente entre le début, le milieu et la fin.
  function speed(st) {
    if (st.range <= 120) return 'Ta vitesse est restée stable.';
    const a = st.middle - st.start, b = st.end - st.middle, move = v => v > 60 ? 'tu ralentis' : v < -60 ? 'tu accélères' : 'tu tiens la vitesse';
    return a > 60 && b > 60 ? 'Ta vitesse baisse petit à petit.' : a < -60 && b < -60 ? 'Ta vitesse monte petit à petit.' : Math.abs(a) <= 60 && Math.abs(b) <= 60 ? 'Ta vitesse bouge un peu en cours de route. C’est vivant, mais garde l’oreille sur la pulsation.' : `Au début ${move(a)}, puis ${move(b)}. C’est courant dans une phrase musicale : à toi de voir si tu le voulais.`;
  }
  function view(a, st, shifted) {
    const slot = h('div'), say = h('p', {class: 'fine'}), sets = [['Note par note', st.list, 'Chaque note comparée à celles qui l’entourent.'], ['Avec un métronome', a.notes, 'La même prise face à un métronome qui ne bouge jamais : une vitesse qui respire paraît décalée.']];
    const bar = h('div', {class: 'chips', role: 'group', 'aria-label': 'Comparer'}, sets.map(([t], i) => h('button', {type: 'button', class: 'chip', text: t, onclick: () => show(i)})));
    function show(i) { [...bar.children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))); say.textContent = sets[i][2]; slot.replaceChildren(DS.timing(sets[i][1], a.summary.tolerance_ms)); }
    show(shifted ? 1 : 0); return h('div', {class: 'stack'}, h('div', {class: 'cluster'}, bar, say), slot);
  }
  const bar = m => m ? `Mesure ${m}` : 'Note';
  function fixes(a, st) {
    const off = st.list.map((n, i) => ({...n, i})).filter(n => Math.abs(n.offset_ms) > a.summary.tolerance_ms).sort((x, y) => Math.abs(y.offset_ms) - Math.abs(x.offset_ms)).slice(0, 5).sort((x, y) => x.i - y.i);
    return off.length ? h('section', {}, h('h2', {style: 'margin:26px 0 18px', text: 'Les plus décalées'}), h('ul', {class: 'fixes'}, off.map(n => h('li', {}, h('span', {text: n.measure ? bar(n.measure) : `à ${fmt.num(n.expected_s, 1)} s`}), h('p', {}, 'Le ', h('b', {text: DS.notes.nameOf(n.midi)}), n.offset_ms < 0 ? ' arrive trop tôt. Laisse durer la note d’avant.' : ' arrive trop tard. Prépare ton geste un peu avant.'))))) : null;
  }
  // Pour qui veut les chiffres : les mêmes mesures qu'avant, au complet.
  function numbers(a) {
    const s = a.summary, ms = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt.num(Math.abs(v), 0)} ms`, row = (k, v) => h('tr', {}, h('th', {scope: 'row', text: k}), h('td', {text: String(v)}));
    return h('details', {}, h('summary', {text: 'Détails pour musiciens'}), h('div', {class: 'stack'}, h('table', {}, h('tbody', {}, row(`Notes à moins de ${s.tolerance_ms} ms du métronome`, fmt.pct(s.within_tolerance)), row('Écart médian (négatif : en avance)', ms(s.median_offset_ms)), row('Écart moyen sans signe', `${fmt.num(s.mean_absolute_offset_ms, 0)} ms`), row('Dispersion', `${fmt.num(s.dispersion_ms, 0)} ms`), row('En avance, en retard', `${s.early}, ${s.late}`), a.fusion?.trend ? row(`Depuis l’essai ${a.fusion.trend.previous_attempt}`, DS.plain(a.fusion.trend.verdict)) : null)),
      h('div', {class: 'at-scroll', tabindex: '0', role: 'group', 'aria-label': 'Note par note', style: 'max-height:320px;overflow:auto'}, h('table', {}, h('thead', {}, h('tr', {}, ['Note', 'Instant attendu', 'Écart'].map(x => h('th', {scope: 'col', text: x})))), h('tbody', {}, a.notes.map(n => h('tr', {}, h('td', {text: DS.notes.nameOf(n.midi)}), h('td', {text: `${fmt.num(n.expected_s, 2)} s`}), h('td', {text: ms(n.offset_ms)}))))))));
  }
})(window.DS);
