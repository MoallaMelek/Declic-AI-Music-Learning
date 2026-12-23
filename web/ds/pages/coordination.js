'use strict';
/* Suis-je dans le rythme ? Un enregistrement et sa partition : le réseau de coordination de l'équipe (GraphNet, poids vérifiés)
   place chaque note, trop tôt, au bon moment ou trop tard. L'enregistrement n'est pas conservé et les niveaux ne changent pas. */
(function (DS) {
  const {h, api, call, fmt, icon} = DS, NAMES = DS.INSTRUMENTS, field = DS.field;
  DS.boot({page: 'workshop', title: 'Jouer dans le temps', needsProfile: true, load});

  async function load(ctx) {
    const [st, past] = await Promise.all([api.coordinationStatus(), api.takes(ctx.id)]);
    if (ctx.stale()) return null;
    let takes = past.analyses;
    const result = h('section', {class: 'stack', 'aria-live': 'polite', tabindex: '-1', style: 'outline:0'}), list = h('section', {class: 'block'});
    const open = async id => { try { show(await api.take(ctx.id, id)); } catch (e) { DS.problem(result, e, () => open(id)); } };
    function history() {
      list.hidden = !takes.length;
      list.replaceChildren(h('h2', {text: 'Tes essais'}), h('ul', {class: 'log'}, takes.map(t => h('li', {}, h('a', {href: `?analyse=${encodeURIComponent(t.id)}`, onclick: e => { e.preventDefault(); open(t.id); }}, h('div', {}, h('h3', {text: `${t.piece}, essai ${t.attempt}`}),
        h('p', {class: 'muted', text: `${Math.round(t.summary.within_tolerance * t.summary.notes)} notes au bon moment sur ${t.summary.notes}`})), h('span', {class: 'fine', text: fmt.dateShort(t.created_at)}))))));
    }
    function show(a) {
      result.replaceChildren(...report(a), h('div', {}, h('button', {type: 'button', class: 'link-button', text: 'Supprimer cet essai', onclick: async () => {
        if (!await DS.confirmDialog({title: 'Supprimer cet essai ?', body: 'Tes autres progrès ne changent pas.', confirm: 'Supprimer', danger: true})) return;
        try { await api.deleteTake(ctx.id, a.id); takes = takes.filter(x => x.id !== a.id); result.replaceChildren(); history(); } catch (e) { DS.toast(e.message); }
      }})));
      result.focus({preventScroll: true}); result.scrollIntoView({block: 'start', behavior: DS.notes.calm() ? 'auto' : 'smooth'});
    }
    history();
    const wanted = new URLSearchParams(location.search).get('analyse'); if (wanted && takes.some(t => t.id === wanted)) setTimeout(() => open(wanted), 0);
    return h('div', {class: 'page'}, h('a', {class: 'back', href: '/web/atelier.html'}, icon('back'), 'L’atelier'),
      h('header', {class: 'page-head tool-head'}, h('div', {class: 'stack'}, h('h1', {text: 'Jouer dans le temps'}), h('p', {text: 'Pour les instruments à cordes frottées et à vent. DÉCLIC te dit quelles notes arrivent trop tôt ou trop tard.'})), DS.plates.tool('rhythm')),
      st.available ? form(ctx, st, a => { takes = [a, ...takes]; history(); show(a); }) : h('div', {class: 'empty'}, h('h2', {text: 'Pas disponible sur cet ordinateur'}), h('p', {text: 'Il manque une ressource. Les autres activités fonctionnent normalement.'})), result, list);
  }

  function form(ctx, st, done) {
    let audio = null, score = null, parts = [], touched = false;
    const error = h('p', {class: 'form-error', role: 'alert'}), status = h('p', {class: 'muted', role: 'status'});
    const file = (id, accept, onchange) => h('input', {class: 'input', type: 'file', id, accept, onchange});
    const instrument = h('select', {id: 'c-instrument'}, h('option', {value: '', text: 'Choisis'}), st.instruments.map(i => h('option', {value: i, text: NAMES[i] || i})));
    const piece = h('input', {class: 'input', id: 'c-piece', maxlength: '80', autocomplete: 'off'}), part = h('select', {id: 'c-part'}), partBox = field('c-part', 'Quelle partie joues-tu ?', part); partBox.hidden = true;
    const tempo = h('input', {class: 'input', id: 'c-tempo', type: 'number', min: '21', max: '300', step: '0.1'}), start = h('input', {class: 'input', id: 'c-start', type: 'number', min: '0', max: '60', step: '0.01', value: '0', oninput: () => { touched = true; }});
    const confirm = h('input', {type: 'checkbox', id: 'c-confirm'}), submit = h('button', {type: 'submit', class: 'btn btn-primary btn-big', text: 'Vérifier mon rythme'});
    async function setAudio(f) { audio = f; error.textContent = ''; if (!f) return; if (!piece.value) piece.value = f.name.replace(/\.[^.]+$/, '').slice(0, 80);
      try { const s = await DS.firstSound(f); if (!touched) start.value = String(s.start); } catch (e) { /* le serveur dira si le fichier est illisible */ } }
    async function setScore(f) {
      score = f; partBox.hidden = true; if (!f) return; status.textContent = 'Je lis la partition…';
      try { const r = await api.readScore({reference_name: f.name, reference_b64: await DS.base64(f)}); parts = r.parts; part.replaceChildren(...parts.map(p => h('option', {value: p.id, text: `${p.name} (${p.notes} notes)`}))); partBox.hidden = parts.length < 2; status.textContent = 'Partition lue.'; }
      catch (e) { score = null; status.textContent = ''; error.textContent = DS.plain(e.message); }
    }
    async function example(b) {
      b.disabled = true; status.textContent = 'Je charge l’exemple…';
      try {
        const d = await call('/api/ensemble/demo', {timeout: 60000}), m = d.members[0], bytes = x => Uint8Array.from(atob(x), c => c.charCodeAt(0));
        audio = new File([bytes(m.audio_b64)], m.audio_name, {type: 'audio/wav'}); await setScore(new File([bytes(d.reference_b64)], d.reference_name)); part.value = m.part; instrument.value = m.instrument; piece.value = 'Hark the Herald, violon'; tempo.value = d.tempo_bpm; start.value = d.start_s; touched = true; confirm.checked = true;
        status.textContent = 'Exemple prêt : un vrai violoniste. Appuie sur « Vérifier mon rythme ».';
      } catch (e) { status.textContent = ''; error.textContent = 'L’exemple n’est pas installé ici.'; } finally { b.disabled = false; }
    }
    async function send(e) {
      e.preventDefault(); error.textContent = '';
      const lack = !audio ? 'Choisis ton enregistrement.' : !score ? 'Choisis la partition.' : !instrument.value ? 'Choisis ton instrument.' : !piece.value.trim() ? 'Donne un nom au morceau.' : !confirm.checked ? 'Coche la case : c’est bien la bonne partition.' : null;
      if (lack) { error.textContent = lack; return; }
      submit.disabled = true; status.replaceChildren('J’écoute chaque note…', h('progress', {'aria-label': 'Analyse en cours'}));
      try {
        const a = await api.analyseTake({learner: ctx.id, instrument: instrument.value, piece: piece.value.trim(), confirmed: true, reference_name: score.name, reference_b64: await DS.base64(score), part: parts.length > 1 ? part.value : null, tempo_bpm: tempo.value ? Number(tempo.value) : null, start_s: Number(start.value || 0), audio_b64: await DS.base64(audio)});
        status.textContent = ''; done(a);
      } catch (x) { status.textContent = ''; error.textContent = DS.plain(x.message); } finally { submit.disabled = false; }
    }
    return h('form', {class: 'panel stack', novalidate: true, onsubmit: send}, h('div', {class: 'cluster'}, h('button', {type: 'button', class: 'btn', onclick: e => example(e.currentTarget)}, icon('play'), 'Essayer avec un vrai violon')),
      h('div', {class: 'at-fields'}, field('c-audio', 'Ton enregistrement', file('c-audio', '.wav,.flac', e => setAudio(e.target.files[0] || null)), 'Fichier WAV ou FLAC, une minute au plus.'), field('c-score', 'La partition', file('c-score', '.musicxml,.xml,.mxl,.mid,.midi', e => setScore(e.target.files[0] || null)), 'Fichier MusicXML ou MIDI.')),
      h('div', {class: 'at-fields'}, field('c-instrument', 'Ton instrument', instrument), field('c-piece', 'Nom du morceau', piece), partBox),
      h('details', {}, h('summary', {text: 'Vitesse et départ'}), h('div', {class: 'at-fields'}, field('c-tempo', 'Vitesse du métronome', tempo, 'Vide : celle de la partition.'), field('c-start', 'La première note arrive à (secondes)', start, 'DÉCLIC la cherche tout seul.'))),
      h('label', {}, confirm, ' C’est bien la partition de cet enregistrement.'), error, h('div', {class: 'cluster'}, submit), status);
  }

  function report(a) {
    const s = a.summary, ok = Math.round(s.within_tolerance * s.notes), rec = a.fusion?.recommendation;
    const head = (title, text) => h('section', {class: 'stagebox on-stage'}, h('div', {class: 'verdict-big'}, h('h2', {text: title}), h('p', {text: `${a.piece} : ${text[0].toLowerCase()}${text.slice(1)}`})));
    if (s.alignment_suspect) return [head('Je n’arrive pas à suivre', 'La vitesse, le départ ou la partie choisie ne correspond sans doute pas à cet enregistrement.'), h('p', {text: 'Vérifie « Vitesse et départ », puis réessaie. Rien n’est compté comme une erreur.'})];
    const share = ok / s.notes, title = share >= .9 ? 'Tu es dans le temps.' : share >= .7 ? 'Presque dans le temps.' : 'Le tempo t’échappe encore.';
    const lean = s.early > 2 * s.late && s.early > 2 ? 'Quand tu te trompes, c’est en jouant trop tôt. Respire et attends le temps.' : s.late > 2 * s.early && s.late > 2 ? 'Quand tu te trompes, c’est en jouant trop tard. Prépare la note suivante un peu avant.' : 'Tes écarts vont dans les deux sens : écoute bien la pulsation.';
    return [head(title, `${ok} notes au bon moment sur ${s.notes}.`), DS.timing(a.notes, s.tolerance_ms),
      h('ul', {class: 'advice'}, ok < s.notes ? h('li', {}, icon('rhythm'), h('p', {text: lean})) : h('li', {}, icon('check'), h('p', {text: 'Rien à corriger sur ce passage.'})), rec ? h('li', {}, icon('practice'), h('p', {}, 'Pour t’aider : ', h('a', {href: rec.href, text: DS.titleOf(rec.exercise || '') || rec.title}), '.')) : null),
      fixes(a), numbers(a), h('p', {class: 'fine', text: 'C’est une estimation faite par un réseau de neurones : elle peut se tromper sur une note isolée.'})].filter(Boolean);
  }
  const bar = m => m ? `Mesure ${m}` : 'Note';
  function fixes(a) {
    const off = a.notes.map((n, i) => ({...n, i})).filter(n => Math.abs(n.offset_ms) > a.summary.tolerance_ms).sort((x, y) => Math.abs(y.offset_ms) - Math.abs(x.offset_ms)).slice(0, 5).sort((x, y) => x.i - y.i);
    return off.length ? h('section', {}, h('h2', {style: 'margin:26px 0 18px', text: 'Les plus décalées'}), h('ul', {class: 'fixes'}, off.map(n => h('li', {}, h('span', {text: n.measure ? bar(n.measure) : `à ${fmt.num(n.expected_s, 1)} s`}), h('p', {}, 'Le ', h('b', {text: DS.notes.nameOf(n.midi)}), n.offset_ms < 0 ? ' arrive trop tôt. Laisse durer la note d’avant.' : ' arrive trop tard. Prépare ton geste un peu avant.'))))) : null;
  }
  // Pour qui veut les chiffres : les mêmes mesures qu'avant, au complet.
  function numbers(a) {
    const s = a.summary, ms = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt.num(Math.abs(v), 0)} ms`, row = (k, v) => h('tr', {}, h('th', {scope: 'row', text: k}), h('td', {text: String(v)}));
    return h('details', {}, h('summary', {text: 'Détails pour musiciens'}), h('div', {class: 'stack'}, h('table', {}, h('tbody', {}, row(`Notes à moins de ${s.tolerance_ms} ms`, fmt.pct(s.within_tolerance)), row('Écart médian (négatif : en avance)', ms(s.median_offset_ms)), row('Écart moyen sans signe', `${fmt.num(s.mean_absolute_offset_ms, 0)} ms`), row('Dispersion', `${fmt.num(s.dispersion_ms, 0)} ms`), row('En avance, en retard', `${s.early}, ${s.late}`), a.fusion?.trend ? row(`Depuis l’essai ${a.fusion.trend.previous_attempt}`, DS.plain(a.fusion.trend.verdict)) : null)),
      h('div', {class: 'at-scroll', tabindex: '0', role: 'group', 'aria-label': 'Note par note', style: 'max-height:320px;overflow:auto'}, h('table', {}, h('thead', {}, h('tr', {}, ['Note', 'Instant attendu', 'Écart'].map(x => h('th', {scope: 'col', text: x})))), h('tbody', {}, a.notes.map(n => h('tr', {}, h('td', {text: DS.notes.nameOf(n.midi)}), h('td', {text: `${fmt.num(n.expected_s, 2)} s`}), h('td', {text: ms(n.offset_ms)}))))))));
  }
})(window.DS);
