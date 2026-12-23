'use strict';
/* Jouer un morceau. La bibliothèque, puis un morceau : l'écouter, l'apprendre note par note, le jouer en entier.
   Le résultat montre la mélodie elle-même : les notes jouées sont pleines, les notes manquées sont vides. */
(function (DS) {
  const {h, call, icon} = DS, {nameOf, dye, cls, piano, melody, keys, ear, party, stepOf} = DS.notes, R = DS.recorder;
  const n = (v, one, many) => `${v} ${v > 1 ? many : one}`;
  let clean = [], me = null, base = '', shelf = null;
  const tidy = () => { clean.forEach(f => { try { f(); } catch (e) { /* déjà fermé */ } }); clean = []; piano.stop(); };
  DS.boot({page: 'play', title: 'Jouer un morceau', needsProfile: true, load});
  addEventListener('pagehide', tidy);
  addEventListener('hashchange', () => DS.reload());

  async function load(ctx) {
    tidy(); me = ctx; base = `/api/morceaux/${encodeURIComponent(ctx.id)}`;
    shelf = await call(base); if (ctx.stale()) return null;
    const id = decodeURIComponent(location.hash.slice(1)), song = shelf.songs.find(s => s.id === id);
    if (id && !song) history.replaceState(null, '', location.pathname);
    window.scrollTo(0, 0);
    return song ? player(song) : library();
  }

  // ------------------------------------------------------------ bibliothèque
  function library() {
    const mine = shelf.songs.filter(s => s.mine), known = shelf.songs.filter(s => !s.mine);
    const tool = (ic, title, text, href) => h('a', {href}, h('span', {class: 'tool-ic'}, icon(ic)), h('span', {}, h('strong', {text: title}), h('small', {text})));
    const pick = h('input', {type: 'file', accept: '.mid,.midi,.musicxml,.xml,.mxl', class: 'sr-only', id: 'score-file', onchange: async e => {
      const f = e.target.files[0]; if (!f) return;
      try { const s = await DS.addSong(me.id, f, f.name.replace(/\.[^.]+$/, '')); location.hash = s.id; } catch (x) { DS.toast(x.message); }
    }});
    return h('div', {class: 'page', style: '--tone:var(--n-sol)'}, h('header', {class: 'page-head'}, h('h1', {text: 'Jouer un morceau'}), h('p', {text: 'À l’écran ou sur ton instrument. DÉCLIC écoute et allume chaque note que tu joues.'})),
      h('section', {class: 'panel scan-hero', 'aria-labelledby': 'scan'}, h('div', {}, h('h2', {id: 'scan', text: 'Une partition papier ? Prends-la en photo.'}), h('p', {class: 'muted', text: 'DÉCLIC la lit, te la fait écouter, puis tu l’apprends note par note.'}),
        h('div', {class: 'cluster'}, h('a', {class: 'btn btn-primary btn-big', href: '/web/atelier.html?mode=scan', text: 'Scanner une partition'}), h('label', {class: 'btn', for: 'score-file', tabindex: '0', onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick.click(); } }, text: 'J’ai un fichier'}), pick)),
        h('img', {src: '/web/assets/omr/exemple.jpg', alt: 'Une partition photographiée', width: 1794, height: 1065, loading: 'lazy'})),
      mine.length ? h('section', {class: 'block', 'aria-labelledby': 'mine'}, h('h2', {id: 'mine', text: 'Mes morceaux'}), h('div', {class: 'songs'}, mine.map(DS.songCard))) : null,
      h('section', {class: 'block', 'aria-labelledby': 'known'}, h('h2', {id: 'known', text: 'Des airs que tu connais déjà'}), h('div', {class: 'songs'}, known.map(DS.songCard))),
      h('section', {class: 'block', 'aria-labelledby': 'more'}, h('h2', {id: 'more', text: 'Avec ton instrument'}), h('div', {class: 'tools'},
        tool('staff', 'Écrire ce que je joue', 'Enregistre-toi : DÉCLIC écrit les notes.', '/web/atelier.html?mode=audio'), tool('keys', 'Mes mains au piano', 'Filme tes mains : quel doigt joue quelle note ?', '/web/atelier.html?mode=piano'),
        tool('guitar', 'Mon accord de guitare', 'Filme ta main : tes doigts sont-ils au bon endroit ?', '/web/atelier.html?mode=guitar'), tool('user', 'Ma posture', 'La caméra t’aide à te tenir bien.', '/web/atelier.html?mode=posture'),
        tool('rhythm', 'Suis-je dans le rythme ?', 'Trop tôt, trop tard ou juste, note par note.', '/web/coordination.html'), tool('group', 'Jouer à plusieurs', 'Êtes-vous bien ensemble ?', '/web/ensemble.html'))));
  }

  // ------------------------------------------------------------ un morceau
  function player(song) {
    const root = h('div', {class: 'page', style: '--tone:var(--n-sol)'}), best = DS.songBest(song);
    let slow = false;
    const bpm = () => song.bpm * (slow ? .6 : 1);
    const back = h('a', {href: '/web/jouer.html', onclick: e => { e.preventDefault(); location.hash = ''; }, class: 'fine', text: 'Tous les morceaux'});
    const speed = h('div', {class: 'switch', role: 'group', 'aria-label': 'Vitesse'}, [['Normal', false], ['Lent', true]].map(([t, v]) => h('button', {type: 'button', 'aria-pressed': String(slow === v), text: t, onclick: e => { slow = v; [...speed.children].forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); }})));

    function home() {
      tidy();
      const view = melody(song, {onPick: i => piano.note(song.notes[i][2], .8)});
      let on = false;
      const listen = h('button', {type: 'button', class: 'btn btn-big', onclick: () => {
        if (on) { piano.stop(); view.now(-1); set(false); return; }
        set(true); piano.play(song.notes, bpm(), {onNote: i => view.now(i), onEnd: () => { view.now(-1); set(false); }});
      }});
      const set = v => { on = v; listen.replaceChildren(icon(v ? 'close' : 'play'), v ? 'Arrêter' : 'Écouter'); }; set(false);
      root.replaceChildren(h('div', {class: 'song-stage'}, back, h('div', {class: 'song-head'}, h('div', {}, h('h1', {text: song.title}), h('p', {class: 'muted', text: song.mine ? 'Ajouté par toi' : song.source})), speed),
        h('div', {class: 'cluster'}, listen, h('button', {type: 'button', class: 'btn btn-primary btn-big', onclick: () => learn()}, 'Apprendre note par note'), h('button', {type: 'button', class: 'btn btn-big', onclick: record}, 'Jouer en entier')),
        best ? h('p', {class: 'fine', text: best.heard === best.total ? 'Déjà joué sans faute. Bravo !' : `Ton meilleur essai : ${best.heard} notes sur ${best.total}.`}) : null,
        h('div', {class: 'stagebox on-stage'}, view.node), h('p', {class: 'fine', text: 'Chaque brique est une note : plus elle est haute, plus le son est aigu ; plus elle est longue, plus tu la tiens. Touche une brique pour l’entendre.'}),
        song.mine ? h('p', {}, h('button', {type: 'button', class: 'link-button', text: 'Supprimer ce morceau', onclick: async () => {
          if (!await DS.confirmDialog({title: `Supprimer « ${song.title} » ?`, body: 'Tes résultats sur ce morceau restent dans tes progrès.', confirm: 'Supprimer', danger: true})) return;
          await fetch(`${base}/${song.id}`, {method: 'DELETE'}); location.hash = '';
        }})) : null));
    }

    // ---- note par note
    function learn(from = 0, to = song.notes.length) {
      tidy();
      const part = song.notes.slice(from, to), view = melody({...song, notes: part.map(x => [x[0] - Math.floor(part[0][0] / song.meter) * song.meter, x[1], x[2]])}, {quiet: true});
      const pitches = part.map(x => x[2]), board = keys(Math.min(...pitches), Math.max(...pitches), m => hear(m, true));
      const firstTry = []; let at = 0, missed = false, mic = null, used = 'clavier';
      const ask = h('div', {class: 'ask', 'aria-live': 'polite'}), level = R.meter(), listenRow = h('div', {class: 'cluster', hidden: true}, level.node, h('p', {text: 'Joue la note demandée sur ton instrument. L’octave n’a pas d’importance.'}));
      const mode = h('div', {class: 'switch', role: 'group', 'aria-label': 'Tu joues'}, [['Sur l’écran', false], ['Sur mon instrument', true]].map(([t, v]) => h('button', {type: 'button', 'aria-pressed': String(!v), text: t, onclick: () => useMic(v)})));
      async function useMic(on) {
        if (on === !!mic) return;
        if (!on) { mic.close(); mic = null; } else {
          try { mic = await ear({onNote: c => hear(c, false), onLevel: v => level.set(v)}); used = 'micro'; clean.push(() => mic?.close()); }
          catch (e) { DS.toast('Le micro est bloqué. Autorise-le dans la barre d’adresse du navigateur.'); return; }
        }
        [...mode.children].forEach((b, i) => b.setAttribute('aria-pressed', String(!!i === on))); listenRow.hidden = !on;
      }
      function step(note) {
        const m = part[at][2];
        view.now(at); board.next(m);
        ask.replaceChildren(h('strong', {}, 'Joue ', h('span', {class: 'note-chip', style: dye(m), text: nameOf(m)})), h('p', {text: note || `Note ${at + 1} sur ${part.length}`}));
      }
      function hear(m, screen) {
        if (at >= part.length) return;
        const want = part[at][2], ok = screen ? m === want : cls(m) === cls(want);
        if (screen) { piano.note(m, .7); board.flash(m, !ok); }
        if (ok) {
          firstTry[at] = !missed; missed = false; view.state(at, 'played'); view.pop(at); at++;
          if (at === part.length) return finish(); step();
        } else { missed = true; const up = screen ? want > m : null; step(`Tu as joué ${nameOf(m)}. ${up == null ? 'Essaie encore.' : `Le ${nameOf(want)} est ${up ? 'plus à droite' : 'plus à gauche'}.`}`); }
      }
      async function finish() {
        mic?.close(); mic = null; board.next(-1); view.now(-1); const good = firstTry.filter(Boolean).length;
        if (part.length === song.notes.length) { try { await call(`${base}/${song.id}/apprentissage`, {method: 'POST', body: {first_try: firstTry, with: used}}); } catch (e) { DS.toast('Ce résultat n’a pas pu être enregistré.'); } }
        tidy(); const final = melody({...song, notes: part}, {states: firstTry.map(x => x ? 'played' : 'unheard')});
        root.replaceChildren(h('div', {class: 'song-stage'}, back, h('section', {class: 'stagebox on-stage stack', style: 'gap:28px'}, h('div', {class: 'verdict-big'}, h('h1', {text: good === part.length ? 'Sans faute !' : 'Tu l’as joué en entier !'}),
          h('p', {text: good === part.length ? `Les ${part.length} notes du premier coup.` : `${n(good, 'note trouvée', 'notes trouvées')} du premier coup sur ${part.length}.`})), final.node, good < part.length ? h('div', {class: 'legend'}, key('played', 'du premier coup'), key('unheard', 'après un autre essai')) : null,
          h('div', {class: 'cluster'}, h('button', {type: 'button', class: 'btn btn-primary btn-big', onclick: record, text: 'Le jouer en entier'}), h('button', {type: 'button', class: 'btn btn-big', onclick: () => learn(from, to), text: 'Recommencer'}), h('button', {type: 'button', class: 'btn btn-quiet', onclick: home, text: 'Retour au morceau'})))));
        window.scrollTo(0, 0); party(final.node);
      }
      root.replaceChildren(h('div', {class: 'song-stage'}, h('button', {type: 'button', class: 'link-button fine', style: 'justify-self:start', onclick: home, text: 'Quitter'}), h('div', {class: 'song-head'}, h('h1', {text: song.title}), mode),
        h('section', {class: 'stagebox on-stage stack', style: 'gap:22px'}, h('div', {class: 'song-head'}, ask, h('button', {type: 'button', class: 'btn', onclick: () => piano.note(part[at][2], .9)}, icon('ear'), 'Entendre la note')), listenRow, board.node, h('div', {class: 'melody-scroll', tabindex: '0', role: 'group', 'aria-label': 'Le morceau'}, view.node))));
      window.scrollTo(0, 0); piano.prepare(pitches); step(part.length < song.notes.length ? `On retravaille ce passage : ${part.length} notes.` : 'Touche la note allumée sur le clavier.');
    }
    const key = (state, text) => h('span', {}, h('i', {class: `brick is-${state}`, style: dye(67), 'aria-hidden': 'true'}), text);

    // ---- en entier
    function record() {
      tidy(); let take = null, alive = true; clean.push(() => { alive = false; take?.cancel(); });
      const stage = h('section', {class: 'stagebox on-stage', 'aria-live': 'polite'}), file = h('input', {type: 'file', accept: 'audio/*,video/*', class: 'sr-only', id: 'take-file', onchange: e => { const f = e.target.files[0]; if (f) hand(() => R.fromFile(f)); }});
      function ready(message) {
        stage.replaceChildren(h('div', {class: 'listening'}, message ? h('strong', {text: message}) : h('strong', {text: 'À toi de jouer'}), h('p', {class: 'lead', text: 'Joue le morceau en entier, à ta vitesse. Une pause ou une fausse note, ce n’est pas grave.'}),
          h('div', {class: 'cluster', style: 'justify-content:center'}, h('button', {type: 'button', class: 'btn btn-primary btn-big', onclick: begin}, 'Je suis prêt, écoute-moi'), h('label', {class: 'btn btn-big', for: 'take-file', tabindex: '0', onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } }, text: 'J’ai un enregistrement'}), file),
          h('p', {class: 'fine', text: 'Avec un autre appareil, approche-le du micro. Le son est écouté puis effacé.'})));
      }
      async function begin() {
        const level = R.meter(), clock = h('p', {class: 'lead', text: '0 s'}), word = h('p', {text: 'Je t’écoute.'}); let heardAt = 0;
        try { take = await R.record({onLevel: (v, t) => { level.set(v); clock.textContent = `${Math.floor(t)} s`; if (v > .3) heardAt = t; word.textContent = t < 3 ? 'Je t’écoute.' : t - heardAt > 4 ? 'Je n’entends presque rien. Rapproche-toi du micro.' : 'Je t’entends bien.'; }, onFull: end}); }
        catch (e) { return ready(e.message); }
        if (!alive) return take.cancel();
        stage.replaceChildren(h('div', {class: 'listening'}, h('strong', {text: 'Joue maintenant'}), level.node, word, clock, h('button', {type: 'button', class: 'btn btn-primary btn-big', onclick: end, text: 'J’ai fini'})));
        guide.now(-1);
      }
      const end = () => { const t = take; take = null; if (t) hand(() => t.stop()); };
      async function hand(make) {
        const word = h('p', {class: 'lead', text: 'Je cherche ta mélodie dans l’enregistrement.'});
        stage.replaceChildren(h('div', {class: 'listening'}, h('strong', {text: 'J’écoute ta prise…'}), h('progress', {'aria-label': 'Écoute en cours'}), word));
        try {
          const made = await make(); if (!alive) return; if (made.seconds < 2) throw Error('C’est trop court. Joue au moins quelques secondes.');
          const r = await fetch(`${base}/${song.id}/ecoute`, {method: 'POST', headers: {'content-type': 'audio/wav'}, body: made.file}), d = await r.json().catch(() => ({}));
          if (!r.ok) throw Error(typeof d.detail === 'string' ? d.detail : r.status === 429 ? 'DÉCLIC écoute déjà quelqu’un. Réessaie dans un instant.' : 'La prise n’a pas pu être envoyée. Réessaie.');
          const report = await R.follow(`/api/atelier/${encodeURIComponent(me.id)}/jobs/${d.token}`, {alive: () => alive});
          if (report) result(report, made);
        } catch (e) { if (alive) ready(e.message); }
      }
      const guide = melody(song);
      root.replaceChildren(h('div', {class: 'song-stage'}, h('button', {type: 'button', class: 'link-button fine', style: 'justify-self:start', onclick: home, text: 'Quitter'}), h('h1', {text: song.title}), stage, h('div', {class: 'stagebox on-stage'}, guide.node)));
      window.scrollTo(0, 0); ready();
    }

    // ---- ce que DÉCLIC a entendu
    function result(r, made) {
      tidy(); const url = URL.createObjectURL(made.file), sound = h('audio', {src: url, preload: 'auto'}); clean.push(() => { sound.pause(); URL.revokeObjectURL(url); });
      if (!r.recognised) return unknown(r, made, sound);
      const states = r.notes.map(x => x.verdict), others = Object.fromEntries(r.notes.filter(x => x.other != null).map(x => [x.i, x.other]));
      const ok = r.heard, all = r.total, tried = states.filter(s => s !== 'unplayed').length, share = ok / all, stopped = tried < all && all - tried >= 3;
      const title = ok === all ? 'Sans faute !' : share >= .85 ? 'Bravo !' : stopped && ok / tried >= .85 ? 'Très bon début !' : share >= .6 ? 'C’est bien parti !' : 'Continue, ça vient !';
      const view = melody(song, {states, others, label: `${ok} notes jouées sur ${all}`, onPick: i => { const t = r.notes[i].t; if (t != null) { sound.currentTime = Math.max(0, t - .1); sound.play(); } else piano.note(song.notes[i][2]); }});
      const replay = h('button', {type: 'button', class: 'btn btn-big', onclick: () => { if (sound.paused) { if (sound.ended || sound.currentTime < r.start - .6 || sound.currentTime > r.end + 1) sound.currentTime = Math.max(0, r.start - .4); sound.play(); } else sound.pause(); }});
      const face = () => replay.replaceChildren(icon(sound.paused ? 'play' : 'close'), sound.paused ? 'Me réécouter' : 'Arrêter'); face();
      sound.onplay = () => { face(); (function tick() { if (sound.paused || !root.isConnected) return; let now = -1; for (const x of r.notes) if (x.t != null && x.t <= sound.currentTime + .05) now = x.i; view.now(now); requestAnimationFrame(tick); })(); };
      sound.onpause = () => { face(); view.now(-1); };
      const wrong = states.map((s, i) => s === 'unheard' || s === 'other' ? i : -1).filter(i => i >= 0);
      const parts = [`${ok} note${ok > 1 ? 's' : ''} juste${ok > 1 ? 's' : ''} sur ${all}.`, stopped ? `Tu t’es arrêté après la ${tried}ᵉ.` : ''];
      const spot = passage(wrong, stopped ? tried : null);
      root.replaceChildren(h('div', {class: 'song-stage'}, back, h('section', {class: 'stagebox on-stage stack', style: 'gap:28px'},
        h('div', {class: 'verdict-big', role: 'status'}, h('h1', {text: title}), h('p', {text: parts.filter(Boolean).join(' ')})), view.node,
        wrong.length || stopped ? h('div', {class: 'legend'}, key('played', 'bien jouée'), wrong.some(i => states[i] === 'unheard') ? key('unheard', 'pas entendue') : null, wrong.some(i => states[i] === 'other') ? key('other', 'une autre note à la place') : null, stopped ? key('unplayed', 'pas encore jouée') : null) : null,
        h('div', {class: 'cluster'}, replay, spot ? h('button', {type: 'button', class: 'btn btn-primary btn-big', onclick: () => learn(...spot), text: 'Retravailler ce passage'}) : null, h('button', {type: 'button', class: `btn btn-big${spot ? '' : ' btn-primary'}`, onclick: record, text: 'Rejouer'}))),
        h('ul', {class: 'advice'}, tips(r, wrong, states, stopped).map(([ic, text]) => h('li', {}, icon(ic), h('p', {text})))), sound));
      window.scrollTo(0, 0); if (share >= .85) party(view.node);
      function passage(list, stop) {
        if (stop) return [Math.max(0, stop - 2), Math.min(all, stop + 10)];
        if (!list.length) return null;
        let best = [0, -1]; for (const i of list) { const c = list.filter(k => k >= i && k < i + 8).length; if (c > best[1]) best = [i, c]; }
        const inside = list.filter(k => k >= best[0] && k < best[0] + 8); return [Math.max(0, best[0] - 2), Math.min(all, inside[inside.length - 1] + 3)];
      }
    }
    function tips(r, wrong, states, stopped) {
      const out = [], p = r.pace;
      if (wrong.length) { const names = [...new Set(wrong.map(i => nameOf(song.notes[i][2])))]; out.push(['ear', wrong.length === 1 ? `Une seule note à revoir : le ${names[0]}.` : `${wrong.length} notes à revoir, surtout ${names.slice(0, 3).map(x => `le ${x}`).join(', ')}.`]); }
      if (p) out.push(['rhythm', p.pauses >= 2 ? `Tu as fait ${p.pauses} pauses. C’est normal quand on apprend : elles vont disparaître.` : p.drift > 1.14 ? 'Tu accélères vers la fin. Essaie de garder la vitesse du début.' : p.drift < .87 ? 'Tu ralentis vers la fin. Garde la vitesse du début.'
        : p.uneven > .2 ? 'Ta vitesse change souvent. Compte à voix haute : un, deux, trois, quatre.' : 'Ton rythme est bien régulier.']);
      if (r.shift) out.push(['keys', `Tu as joué le morceau un peu plus ${r.shift > 0 ? 'haut' : 'bas'} que d’habitude. Ce n’est pas une erreur : toutes tes notes comptent.`]);
      if (!wrong.length && !stopped) out.push(['check', 'Ce morceau est à toi. Essaies-en un autre !']);
      return out;
    }
    function unknown(r, made, sound) {
      const quiet = r.reason !== 'unknown' || made.peak < .02;
      root.replaceChildren(h('div', {class: 'song-stage'}, back, h('section', {class: 'stagebox on-stage stack', style: 'gap:24px'}, h('div', {class: 'verdict-big', role: 'status'}, h('h2', {text: quiet ? 'Je n’entends presque rien' : 'Je n’ai pas reconnu ce morceau'}),
        h('p', {text: quiet ? 'Le son est trop faible pour l’analyser. Rien n’est compté.' : `Je cherchais « ${song.title} ». Rien n’est compté comme une erreur.`})),
        h('ul', {class: 'advice'}, (quiet ? ['Rapproche l’instrument ou le haut-parleur du micro.', 'Monte le volume et vérifie que le bon micro est choisi.'] : ['Vérifie que tu joues bien ce morceau, du début.', 'Éloigne les autres bruits et évite de parler pendant la prise.', 'Réécoute ta prise : si toi tu reconnais mal l’air, moi aussi.']).map(t => h('li', {}, icon('check'), h('p', {text: t})))),
        h('div', {class: 'cluster'}, h('button', {type: 'button', class: 'btn btn-primary btn-big', onclick: record, text: 'Réessayer'}), h('button', {type: 'button', class: 'btn btn-big', onclick: () => { sound.currentTime = 0; sound.play(); }}, icon('play'), 'Écouter ma prise'), h('button', {type: 'button', class: 'btn btn-big', onclick: () => learn(), text: 'Apprendre note par note'})), sound)));
      window.scrollTo(0, 0);
    }
    home(); if (new URLSearchParams(location.search).get('jouer') === '1') { history.replaceState(null, '', location.pathname + location.hash); record(); }
    return root;
  }
})(window.DS);
