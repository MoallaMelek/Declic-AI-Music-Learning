'use strict';
/* Jouer un morceau. La bibliothèque, puis un morceau : l'écouter, l'apprendre note par note, le jouer en entier.
   Le résultat montre la mélodie elle-même, puis dit en toutes lettres quelle note reprendre et comment. */
(function (DS) {
  const {h, call, icon} = DS, {nameOf, cls, piano, melody, keys, ear, stepOf, colors} = DS.notes, R = DS.recorder;
  const n = (v, one, many) => `${v} ${v > 1 ? many : one}`;
  let clean = [], me = null, base = '', shelf = null;
  const tidy = () => { clean.forEach(f => { try { f(); } catch (e) { /* déjà fermé */ } }); clean = []; piano.stop(); };
  DS.boot({page: 'play', title: 'Morceaux', needsProfile: true, load});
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
    DS.notes.spelling();
    const mine = shelf.songs.filter(s => s.mine), known = shelf.songs.filter(s => !s.mine);
    const pick = h('input', {type: 'file', accept: '.mid,.midi,.musicxml,.xml,.mxl', class: 'sr-only', id: 'score-file', onchange: async e => {
      const f = e.target.files[0]; if (!f) return;
      try { const s = await DS.addSong(me.id, f, f.name.replace(/\.[^.]+$/, '')); location.hash = s.id; } catch (x) { DS.toast(x.message); }
    }});
    return h('div', {class: 'page'}, h('header', {class: 'page-head'}, h('h1', {text: 'Morceaux'}), h('p', {text: 'Écoute, apprends note par note, puis joue en entier. Au clavier de l’écran ou sur ton instrument : DÉCLIC t’écoute.'})),
      DS.recital(shelf.songs).node,
      mine.length ? h('section', {class: 'block', 'aria-labelledby': 'mine'}, h('h2', {id: 'mine', text: 'Tes partitions'}), DS.songList(mine)) : null,
      h('section', {class: 'block', 'aria-labelledby': 'known'}, h('h2', {id: 'known', text: 'Le répertoire'}), h('p', {text: 'Des airs que tu connais déjà, du plus simple au plus long.'}), DS.songList(known)),
      h('section', {class: 'block panel scan-hero', 'aria-labelledby': 'scan'}, h('div', {}, h('h2', {id: 'scan', text: 'Tu as une partition ?'}), h('p', {class: 'muted', text: 'Prends-la en photo. DÉCLIC la lit, te la fait écouter, puis tu l’apprends comme les autres.'}),
        h('div', {class: 'cluster'}, h('a', {class: 'btn btn-primary', href: '/web/atelier.html?mode=scan', text: 'Scanner une partition'}), h('label', {class: 'btn', for: 'score-file', tabindex: '0', onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick.click(); } }, text: 'Ouvrir un fichier'}), pick)),
        h('img', {src: '/web/assets/omr/exemple.jpg', alt: 'Une partition photographiée', width: 1794, height: 1065, loading: 'lazy'})));
  }

  // ------------------------------------------------------------ un morceau
  function player(song) {
    DS.notes.spelling(song.notes);
    const root = h('div', {class: 'page'}), {best} = DS.songState(song);
    let slow = false;
    const bpm = () => song.bpm * (slow ? .6 : 1);
    const back = h('a', {href: '/web/jouer.html', onclick: e => { e.preventDefault(); location.hash = ''; }, class: 'back'}, icon('back'), 'Tous les morceaux');
    const speed = h('div', {class: 'switch', role: 'group', 'aria-label': 'Vitesse'}, [['À vitesse normale', false], ['Lentement', true]].map(([t, v]) => h('button', {type: 'button', 'aria-pressed': String(slow === v), text: t, onclick: e => { slow = v; [...speed.children].forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); }})));

    function home() {
      tidy();
      const view = melody(song, {onPick: i => piano.note(song.notes[i][2], .8)});
      let on = false;
      const listen = h('button', {type: 'button', class: 'btn btn-big', onclick: () => {
        if (on) { piano.stop(); view.now(-1); set(false); return; }
        set(true); piano.play(song.notes, bpm(), {onNote: i => view.now(i), onEnd: () => { view.now(-1); set(false); }});
      }});
      const set = v => { on = v; listen.replaceChildren(icon(v ? 'close' : 'play'), v ? 'Arrêter' : 'Écouter'); }; set(false);
      root.replaceChildren(h('div', {class: 'song-stage'}, h('div', {}, back, h('h1', {text: song.title}), h('p', {class: 'lead', style: 'margin-top:10px', text: song.mine ? 'Ajouté par toi' : song.source})),
        h('div', {class: 'cluster'}, h('button', {type: 'button', class: 'btn btn-primary btn-big', onclick: () => learn(0, song.notes.length, place.get())}, place.get() ? `Reprendre à la note ${place.get().at + 1}` : 'Apprendre note par note'), listen, h('button', {type: 'button', class: 'btn btn-big', onclick: record}, 'Jouer en entier')),
        place.get() ? h('p', {}, h('button', {type: 'button', class: 'link-button', text: 'Reprendre depuis le début', onclick: () => { place.clear(); learn(); }})) : null,
        best ? h('p', {class: 'muted', text: best.heard === best.total ? 'Tu l’as déjà joué sans faute.' : `Ton meilleur essai : ${best.heard} notes justes sur ${best.total}.`}) : null,
        h('div', {class: 'song-head', style: 'border-top:1px solid var(--ink);padding-top:14px'}, speed, colors.control()), view.node,
        h('details', {}, h('summary', {text: 'Je ne sais pas lire ça'}), h('p', {class: 'muted', text: 'Aucun souci, tu n’en as pas besoin. Chaque ovale est une note, son nom est écrit dessous. Plus il est haut, plus le son est aigu. Le trait qui le suit dit combien de temps tenir la note. Touche une note pour l’entendre.'})),
        song.mine ? h('p', {}, h('button', {type: 'button', class: 'link-button', text: 'Supprimer ce morceau', onclick: async () => {
          if (!await DS.confirmDialog({title: `Supprimer « ${song.title} » ?`, body: 'Tes résultats sur ce morceau restent dans tes progrès.', confirm: 'Supprimer', danger: true})) return;
          await fetch(`${base}/${song.id}`, {method: 'DELETE'}); location.hash = '';
        }})) : null));
    }

    // ---- note par note
    // Où l'on s'est arrêté dans ce morceau : gardé dans ce navigateur, une semaine au plus.
    const PLACE = `declic-place:${me.id}:${song.id}`;
    const place = {get() { try { const v = JSON.parse(localStorage.getItem(PLACE)); return v && v.at > 0 && v.at < song.notes.length && v.total === song.notes.length && Array.isArray(v.first) && Date.now() - v.on < 6048e5 ? v : null; } catch (e) { return null; } },
      set(at, first) { try { localStorage.setItem(PLACE, JSON.stringify({at, first, total: song.notes.length, on: Date.now()})); } catch (e) { /* mode privé */ } }, clear() { try { localStorage.removeItem(PLACE); } catch (e) { /* mode privé */ } }};
    function learn(from = 0, to = song.notes.length, resume = null) {
      tidy();
      const part = song.notes.slice(from, to), view = melody({...song, notes: part.map(x => [x[0] - Math.floor(part[0][0] / song.meter) * song.meter, x[1], x[2]])}, {quiet: true});
      const pitches = part.map(x => x[2]), board = keys(Math.min(...pitches), Math.max(...pitches), m => hear(m, true));
      const full = part.length === song.notes.length, from0 = full && resume && resume.at < part.length ? resume : null;
      const firstTry = from0 ? from0.first.slice(0, from0.at) : []; let at = from0 ? from0.at : 0, missed = false, mic = null, used = 'clavier';
      const ask = h('div', {class: 'ask', 'aria-live': 'polite'}), level = R.meter(), listenRow = h('div', {class: 'cluster', hidden: true}, level.node, h('p', {text: 'Je t’écoute. Joue la note demandée, à la hauteur que tu veux.'}));
      const mode = h('div', {class: 'switch', role: 'group', 'aria-label': 'Tu joues'}, [['Au clavier de l’écran', false], ['Sur mon instrument', true]].map(([t, v]) => h('button', {type: 'button', 'aria-pressed': String(!v), text: t, onclick: () => useMic(v)})));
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
        ask.replaceChildren(h('strong', {}, 'Joue ', h('b', {text: nameOf(m)})), h('p', {text: note || `Note ${at + 1} sur ${part.length}`}));
      }
      function hear(m, screen) {
        if (at >= part.length) return;
        const want = part[at][2], ok = screen ? m === want : cls(m) === cls(want);
        if (screen) { piano.note(m, .7); board.flash(m, !ok); }
        if (ok) {
          firstTry[at] = !missed; missed = false; view.state(at, 'played'); at++; if (full) place.set(at, firstTry);
          if (at === part.length) return finish(); step();
        } else { missed = true; step(`Tu as joué ${nameOf(m)}. ${where(m, want, screen)}`); }
      }
      async function finish() {
        mic?.close(); mic = null; board.next(-1); view.now(-1); const good = firstTry.filter(Boolean).length;
        if (full) { place.clear(); try { await call(`${base}/${song.id}/apprentissage`, {method: 'POST', body: {first_try: firstTry, with: used}}); } catch (e) { DS.toast('Ce résultat n’a pas pu être enregistré.'); } }
        tidy(); const final = melody({...song, notes: part}, {states: firstTry.map(x => x ? 'played' : 'unheard')});
        root.replaceChildren(h('div', {class: 'song-stage'}, h('div', {}, back), h('section', {class: 'stagebox on-stage stack', style: 'gap:26px'}, h('div', {class: 'verdict-big'}, h('h1', {text: good === part.length ? 'Sans une hésitation.' : part.length < song.notes.length ? 'Passage repris.' : 'Tu l’as joué jusqu’au bout.'}),
          h('p', {text: good === part.length ? `Les ${part.length} notes du premier coup.` : `${n(good, 'note trouvée', 'notes trouvées')} du premier coup sur ${part.length}.`})), final.node, good < part.length ? h('div', {class: 'legend'}, key('', 'du premier coup'), key('is-off', 'après un autre essai')) : null),
          h('div', {class: 'cluster'}, h('button', {type: 'button', class: 'btn btn-primary btn-big', onclick: record, text: 'Le jouer en entier'}), h('button', {type: 'button', class: 'btn btn-big', onclick: () => learn(from, to), text: 'Recommencer'}), h('button', {type: 'button', class: 'btn btn-quiet', onclick: home, text: 'Retour au morceau'}))));
        window.scrollTo(0, 0);
      }
      root.replaceChildren(h('div', {class: 'song-stage', style: 'gap:20px'}, h('div', {class: 'song-head'}, h('div', {}, h('button', {type: 'button', class: 'back link-button', style: 'margin-bottom:0', onclick: home}, icon('back'), 'Quitter'), h('h1', {style: 'font-size:clamp(27px,3.200vw,38px)', text: song.title})), h('div', {class: 'cluster'}, mode, colors.control())),
        h('section', {}, h('div', {class: 'desk on-stage'}, h('div', {class: 'song-head'}, ask, h('button', {type: 'button', class: 'btn', onclick: () => piano.note(part[at][2], .9)}, icon('ear'), 'Entendre la note')), listenRow, h('div', {class: 'line-scroll', tabindex: '0', role: 'group', 'aria-label': 'Le morceau'}, view.node)), h('div', {class: 'felt', 'aria-hidden': 'true'}), h('div', {class: 'keybed'}, board.node))));
      window.scrollTo(0, 0); piano.prepare(pitches); firstTry.forEach((_, i) => view.state(i, 'played')); step(from0 ? `On reprend à la note ${at + 1} sur ${part.length}.` : part.length < song.notes.length ? `On retravaille ce passage : ${part.length} notes.` : 'C’est la touche marquée, juste en dessous.');
    }
    const key = (c, text) => h('span', {}, h('i', {class: c, 'aria-hidden': 'true'}), text);
    // Où est la bonne note par rapport à celle qui a été jouée, en touches blanches.
    function where(played, want, exact) {
      let d = want - played; if (!exact) d = ((d % 12) + 18) % 12 - 6;
      const white = stepOf(played + d) - stepOf(played), side = d > 0 ? 'à droite' : 'à gauche';
      if (!d) return ''; if (!white) return `C’est la touche ${nameOf(want).length > 2 && /[♯♭]/.test(nameOf(want)) ? 'noire' : 'blanche'} juste ${side}.`;
      const k = Math.abs(white); return `${nameOf(want)} est ${k === 1 ? `juste ${side}` : `${k} touches plus ${side}`}.`;
    }

    // ---- en entier
    function record() {
      tidy(); let take = null, alive = true; clean.push(() => { alive = false; take?.cancel(); });
      const stage = h('section', {class: 'stagebox on-stage', 'aria-live': 'polite'}), file = h('input', {type: 'file', accept: 'audio/*,video/*', class: 'sr-only', id: 'take-file', onchange: e => { const f = e.target.files[0]; if (f) hand(() => R.fromFile(f)); }});
      function ready(message) {
        stage.replaceChildren(h('div', {class: 'listening'}, message ? h('strong', {text: message}) : h('strong', {text: 'Quand tu veux'}), h('p', {class: 'lead', text: 'Joue le morceau en entier, à ta vitesse. Une pause ou une fausse note, ce n’est pas grave.'}),
          h('div', {class: 'cluster', style: 'justify-content:center'}, h('button', {type: 'button', class: 'btn btn-primary btn-big', onclick: begin}, 'Écoute-moi'), h('label', {class: 'btn btn-big', for: 'take-file', tabindex: '0', onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } }, text: 'J’ai un enregistrement'}), file),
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
        const word = h('p', {class: 'lead', 'aria-live': 'polite', text: 'Je cherche ta mélodie dans l’enregistrement.'}), wait = DS.waiting({word: 'J’écoute ta prise…', games: false}); let made = null;
        stage.replaceChildren(h('div', {class: 'listening'}, wait.node, word));
        try {
          made = await make(); if (!alive) return; if (made.seconds < 2) throw Error('C’est trop court. Joue au moins quelques secondes.');
          const r = await R.send(`${base}/${song.id}/ecoute`, {method: 'POST', headers: {'content-type': 'audio/wav'}, body: made.file}, {alive: () => alive,
            onWait: why => { word.textContent = why === 'busy' ? 'DÉCLIC écoute quelqu’un d’autre. Ta prise est gardée, elle passe juste après.' : 'La connexion a sauté. Ta prise est gardée, je réessaie.'; }});
          if (!r) return; const d = await r.json().catch(() => ({})); word.textContent = 'Je cherche ta mélodie dans l’enregistrement.';
          if (!r.ok) throw Error(typeof d.detail === 'string' ? d.detail : 'La prise n’a pas pu être envoyée.');
          const report = await R.follow(`/api/atelier/${encodeURIComponent(me.id)}/jobs/${d.token}`, {alive: () => alive, onStage: p => wait.set(p?.percent)});
          if (report) { await wait.done(); if (alive) result(report, made); }
        } catch (e) { wait.stop(); if (alive) made && made.seconds >= 2 ? kept(made, e.message) : ready(e.message); }
      }
      // L'envoi a échoué : la prise est toujours là, on peut la renvoyer ou la réécouter sans rejouer.
      function kept(made, why) {
        const url = URL.createObjectURL(made.file), sound = h('audio', {src: url, controls: true, 'aria-label': 'Ta prise'}); clean.push(() => { sound.pause(); URL.revokeObjectURL(url); });
        stage.replaceChildren(h('div', {class: 'listening'}, h('strong', {text: 'Ta prise est gardée'}), h('p', {class: 'lead', text: why.replace('Ta prise est gardée ici : renvoie', 'Renvoie')}), sound,
          h('div', {class: 'cluster', style: 'justify-content:center'}, h('button', {type: 'button', class: 'btn btn-primary btn-big', onclick: () => { sound.pause(); hand(async () => made); }, text: 'Renvoyer ma prise'}), h('button', {type: 'button', class: 'btn btn-big', onclick: () => { sound.pause(); ready(); }, text: 'Rejouer'}))));
      }
      const guide = melody(song);
      root.replaceChildren(h('div', {class: 'song-stage'}, h('div', {}, h('button', {type: 'button', class: 'back link-button', onclick: home}, icon('back'), 'Quitter'), h('h1', {text: song.title})), stage, guide.node));
      window.scrollTo(0, 0); ready();
    }

    // ---- ce que DÉCLIC a entendu
    function result(r, made) {
      tidy(); const url = URL.createObjectURL(made.file), sound = h('audio', {src: url, preload: 'auto'}); clean.push(() => { sound.pause(); URL.revokeObjectURL(url); });
      if (!r.recognised) return unknown(r, made, sound);
      const states = r.notes.map(x => x.verdict), others = Object.fromEntries(r.notes.filter(x => x.other != null).map(x => [x.i, x.other]));
      const ok = r.heard, all = r.total, tried = states.filter(s => s !== 'unplayed').length, share = ok / all, stopped = tried < all && all - tried >= 3;
      const title = ok === all ? 'Sans une fausse note.' : share >= .9 ? 'Très beau travail.' : stopped && ok / tried >= .85 ? 'Très bon début.' : share >= .6 ? 'C’est bien engagé.' : 'La mélodie prend forme.';
      const view = melody(song, {states, others, label: `${ok} notes jouées sur ${all}`, onPick: i => { const t = r.notes[i].t; if (t != null) { sound.currentTime = Math.max(0, t - .1); sound.play(); } else piano.note(song.notes[i][2]); }});
      const replay = h('button', {type: 'button', class: 'btn btn-big', onclick: () => { if (sound.paused) { if (sound.ended || sound.currentTime < r.start - .6 || sound.currentTime > r.end + 1) sound.currentTime = Math.max(0, r.start - .4); sound.play(); } else sound.pause(); }});
      const face = () => replay.replaceChildren(icon(sound.paused ? 'play' : 'close'), sound.paused ? 'Me réécouter' : 'Arrêter'); face();
      sound.onplay = () => { face(); (function tick() { if (sound.paused || !root.isConnected) return; let now = -1; for (const x of r.notes) if (x.t != null && x.t <= sound.currentTime + .05) now = x.i; view.now(now); requestAnimationFrame(tick); })(); };
      sound.onpause = () => { face(); view.now(-1); };
      const wrong = states.map((s, i) => s === 'unheard' || s === 'other' ? i : -1).filter(i => i >= 0);
      const parts = [`${ok} note${ok > 1 ? 's' : ''} juste${ok > 1 ? 's' : ''} sur ${all}.`, stopped ? `Tu t’es arrêté après la ${tried}ᵉ.` : ''];
      const spot = passage(wrong, stopped ? tried : null);
      const before = shelf.recent.find(x => x.song === song.id && x.mode === 'joue'), gain = before ? ok - before.heard : 0;
      if (before && gain) parts.push(gain > 0 ? `${n(gain, 'de plus', 'de plus')} que la dernière fois.` : `La dernière fois, tu en avais ${before.heard}.`);
      shelf.recent.unshift({song: song.id, title: song.title, mode: 'joue', heard: ok, total: all, created_at: new Date().toISOString()});
      root.replaceChildren(h('div', {class: 'song-stage'}, h('div', {}, back), h('section', {class: 'stagebox on-stage stack', style: 'gap:26px'},
        h('div', {class: 'verdict-big', role: 'status'}, h('h1', {text: title}), h('p', {text: parts.filter(Boolean).join(' ')})), view.node,
        wrong.length || stopped ? h('div', {class: 'legend'}, key('', 'juste'), wrong.length ? key('is-off', 'à reprendre') : null, stopped ? key('is-pale', 'pas encore jouée') : null) : null,
        h('div', {class: 'cluster'}, replay)),
        h('div', {class: 'cluster'}, spot ? h('button', {type: 'button', class: 'btn btn-primary btn-big', onclick: () => learn(...spot), text: stopped ? 'Apprendre la suite' : 'Travailler ce passage'}) : null, h('button', {type: 'button', class: `btn btn-big${spot ? '' : ' btn-primary'}`, onclick: record, text: 'Rejouer en entier'})),
        wrong.length ? h('section', {'aria-labelledby': 'fix'}, h('h2', {id: 'fix', style: 'margin:26px 0 18px', text: wrong.length > 1 ? `${wrong.length} notes à reprendre` : 'Une note à reprendre'}), fixes(r, wrong)) : null,
        h('ul', {class: 'advice'}, tips(r, wrong, states, stopped).map(([ic, text, good]) => h('li', {class: good ? 'is-good' : null}, icon(ic), h('p', {text})))), sound));
      window.scrollTo(0, 0);
      function passage(list, stop) {
        if (stop) return [Math.max(0, stop - 2), Math.min(all, stop + 10)];
        if (!list.length) return null;
        let best = [0, -1]; for (const i of list) { const c = list.filter(k => k >= i && k < i + 8).length; if (c > best[1]) best = [i, c]; }
        const inside = list.filter(k => k >= best[0] && k < best[0] + 8); return [Math.max(0, best[0] - 2), Math.min(all, inside[inside.length - 1] + 3)];
      }
    }
    // Chaque erreur dite en toutes lettres : où, ce qui a été joué, ce qu'il fallait, comment y aller.
    function fixes(r, wrong) {
      const line = i => {
        const want = song.notes[i][2], x = r.notes[i], bar = Math.floor(song.notes[i][0] / song.meter) + 1, name = h('b', {text: nameOf(want)});
        const text = x.verdict === 'other' ? h('p', {}, 'Tu as joué ', h('b', {text: DS.notes.NAMES[x.other]}), ' à la place de ', name, `. ${where(x.other, cls(want), false)}`)
          : h('p', {}, 'Je n’ai pas entendu le ', name, '. Tu l’as peut-être sauté, ou joué trop doucement.');
        return h('li', {}, h('span', {text: `Mesure ${bar}`}), text, h('button', {type: 'button', class: 'btn', 'aria-label': `Reprendre le ${nameOf(want)} de la mesure ${bar}`, onclick: () => learn(Math.max(0, i - 2), Math.min(song.notes.length, i + 3)), text: 'Reprendre'}));
      };
      const list = h('ul', {class: 'fixes'}, wrong.slice(0, 6).map(line)), rest = wrong.slice(6), more = rest.length ? h('button', {type: 'button', class: 'btn', style: 'margin-top:16px', text: `Voir les ${rest.length} autres`, onclick: () => { list.append(...rest.map(line)); more.remove(); }}) : null;
      return h('div', {}, list, more);
    }
    function tips(r, wrong, states, stopped) {
      const out = [], p = r.pace;
      if (p) out.push(['rhythm', p.pauses >= 2 ? `Tu as fait ${p.pauses} pauses. C’est normal quand on apprend : elles vont disparaître.` : p.drift > 1.14 ? 'Tu accélères vers la fin. Essaie de garder la vitesse du début.' : p.drift < .87 ? 'Tu ralentis vers la fin. Garde la vitesse du début.'
        : p.uneven > .2 ? 'Ta vitesse change souvent. Compte à voix haute : un, deux, trois, quatre.' : 'Ta vitesse est restée régulière du début à la fin.', !(p.pauses >= 2 || p.drift > 1.14 || p.drift < .87 || p.uneven > .2)]);
      if (r.shift) out.push(['keys', `Tu as joué le morceau un peu plus ${r.shift > 0 ? 'haut' : 'bas'} que la partition. Ce n’est pas une erreur : la mélodie est la même.`, true]);
      if (!wrong.length && !stopped) out.push(['check', 'Ce morceau est à toi. Il entre dans ton programme de récital.', true]);
      return out;
    }
    function unknown(r, made, sound) {
      const quiet = r.reason !== 'unknown' || made.peak < .02;
      root.replaceChildren(h('div', {class: 'song-stage'}, h('div', {}, back), h('section', {class: 'stagebox on-stage stack', style: 'gap:26px'}, h('div', {class: 'verdict-big', role: 'status'}, h('h2', {text: quiet ? 'Je n’entends presque rien' : 'Je n’ai pas reconnu ce morceau'}),
        h('p', {text: quiet ? 'Le son est trop faible pour l’analyser. Rien n’est compté.' : `Je cherchais « ${song.title} ». Rien n’est compté comme une erreur.`})),
        h('ul', {class: 'advice'}, (quiet ? ['Rapproche l’instrument ou le haut-parleur du micro.', 'Monte le volume et vérifie que le bon micro est choisi.'] : ['Vérifie que tu joues bien ce morceau, du début.', 'Éloigne les autres bruits et évite de parler pendant la prise.', 'Réécoute ta prise : si toi tu reconnais mal l’air, moi aussi.']).map(t => h('li', {}, icon('check'), h('p', {text: t})))),
        h('div', {class: 'cluster'}, h('button', {type: 'button', class: 'btn btn-primary btn-big', onclick: record, text: 'Réessayer'}), h('button', {type: 'button', class: 'btn btn-big', onclick: () => { sound.currentTime = 0; sound.play(); }}, icon('play'), 'Écouter ma prise'), h('button', {type: 'button', class: 'btn btn-big', onclick: () => learn(), text: 'Apprendre note par note'})), sound)));
      window.scrollTo(0, 0);
    }
    home(); if (new URLSearchParams(location.search).get('jouer') === '1') { history.replaceState(null, '', location.pathname + location.hash); record(); }
    return root;
  }
})(window.DS);
