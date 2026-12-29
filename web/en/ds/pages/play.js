'use strict';
/* Jouer un morceau. La bibliothèque, puis un morceau : l'écouter, l'apprendre note par note, le jouer en entier.
   Le résultat montre la mélodie elle-même, puis dit en toutes lettres quelle note reprendre et comment. */
(function (DS) {
  const {h, call, icon} = DS, {nameOf, cls, piano, melody, keys, ear, stepOf, colors} = DS.notes, R = DS.recorder;
  const n = (v, one, many) => `${v} ${v === 1 ? one : many}`;
  let clean = [], me = null, base = '', shelf = null;
  const tidy = () => { clean.forEach(f => { try { f(); } catch (e) { /* déjà fermé */ } }); clean = []; piano.stop(); };
  DS.boot({page: 'play', title: 'Pieces', needsProfile: true, load});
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
    return h('div', {class: 'page'}, h('header', {class: 'page-head'}, h('h1', {text: 'Pieces'}), h('p', {text: 'Listen, learn note by note, then play it all the way through. On the on-screen keyboard or your own instrument: DÉCLIC listens to you.'})),
      DS.recital(shelf.songs).node,
      mine.length ? h('section', {class: 'block', 'aria-labelledby': 'mine'}, h('h2', {id: 'mine', text: 'Your scores'}), DS.songList(mine)) : null,
      h('section', {class: 'block', 'aria-labelledby': 'known'}, h('h2', {id: 'known', text: 'The repertoire'}), h('p', {text: 'Tunes you already know, from the simplest to the longest.'}), DS.songList(known)),
      h('section', {class: 'block panel scan-hero', 'aria-labelledby': 'scan'}, h('div', {}, h('h2', {id: 'scan', text: 'Got a score?'}), h('p', {class: 'muted', text: 'Take a photo of it. DÉCLIC reads it, plays it to you, then you learn it like any other.'}),
        h('div', {class: 'cluster'}, h('a', {class: 'btn btn-primary', href: '/web/atelier.html?mode=scan', text: 'Scan a score'}), h('label', {class: 'btn', for: 'score-file', tabindex: '0', onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick.click(); } }, text: 'Open a file'}), pick)),
        h('img', {src: '/web/assets/omr/exemple.jpg', alt: 'A photographed score', width: 1794, height: 1065, loading: 'lazy'})));
  }

  // ------------------------------------------------------------ un morceau
  function player(song) {
    DS.notes.spelling(song.notes);
    const root = h('div', {class: 'page'}), {best} = DS.songState(song);
    let slow = false;
    const bpm = () => song.bpm * (slow ? .6 : 1);
    const back = h('a', {href: '/web/jouer.html', onclick: e => { e.preventDefault(); location.hash = ''; }, class: 'back'}, icon('back'), 'All pieces');
    const speed = h('div', {class: 'switch', role: 'group', 'aria-label': 'Speed'}, [['Normal speed', false], ['Slowly', true]].map(([t, v]) => h('button', {type: 'button', 'aria-pressed': String(slow === v), text: t, onclick: e => { slow = v; [...speed.children].forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); }})));

    function home() {
      tidy();
      const view = melody(song, {onPick: i => piano.note(song.notes[i][2], .8)});
      let on = false;
      const listen = h('button', {type: 'button', class: 'btn btn-big', onclick: () => {
        if (on) { piano.stop(); view.now(-1); set(false); return; }
        set(true); piano.play(song.notes, bpm(), {onNote: i => view.now(i), onEnd: () => { view.now(-1); set(false); }});
      }});
      const set = v => { on = v; listen.replaceChildren(icon(v ? 'close' : 'play'), v ? 'Stop' : 'Listen'); }; set(false);
      root.replaceChildren(h('div', {class: 'song-stage'}, h('div', {}, back, h('h1', {text: song.title}), h('p', {class: 'lead', style: 'margin-top:10px', text: song.mine ? 'Added by you' : song.source})),
        h('div', {class: 'cluster'}, h('button', {type: 'button', class: 'btn btn-primary btn-big', onclick: () => learn(0, song.notes.length, place.get())}, place.get() ? `Resume at note ${place.get().at + 1}` : 'Learn note by note'), listen, h('button', {type: 'button', class: 'btn btn-big', onclick: record}, 'Play it all')),
        place.get() ? h('p', {}, h('button', {type: 'button', class: 'link-button', text: 'Start over from the beginning', onclick: () => { place.clear(); learn(); }})) : null,
        best ? h('p', {class: 'muted', text: best.heard === best.total ? 'You’ve already played it without a mistake.' : `Your best try: ${best.heard} of ${best.total} notes right.`}) : null,
        h('div', {class: 'song-head', style: 'border-top:1px solid var(--ink);padding-top:14px'}, speed, colors.control()), view.node,
        h('details', {}, h('summary', {text: 'I can’t read this'}), h('p', {class: 'muted', text: 'No worries, you don’t need to. Each oval is a note, with its name written below. The higher it sits, the higher it sounds. The line after it shows how long to hold it. Touch a note to hear it.'})),
        song.mine ? h('p', {}, h('button', {type: 'button', class: 'link-button', text: 'Delete this piece', onclick: async () => {
          if (!await DS.confirmDialog({title: `Delete “${song.title}”?`, body: 'Your results on this piece stay in your progress.', confirm: 'Delete', danger: true})) return;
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
      const ask = h('div', {class: 'ask', 'aria-live': 'polite'}), level = R.meter(), listenRow = h('div', {class: 'cluster', hidden: true}, level.node, h('p', {text: 'I’m listening. Play the note shown, in any octave you like.'}));
      const mode = h('div', {class: 'switch', role: 'group', 'aria-label': 'You’re playing'}, [['On the on-screen keyboard', false], ['On my instrument', true]].map(([t, v]) => h('button', {type: 'button', 'aria-pressed': String(!v), text: t, onclick: () => useMic(v)})));
      async function useMic(on) {
        if (on === !!mic) return;
        if (!on) { mic.close(); mic = null; } else {
          try { mic = await ear({onNote: c => hear(c, false), onLevel: v => level.set(v)}); used = 'micro'; clean.push(() => mic?.close()); }
          catch (e) { DS.toast('The microphone is blocked. Allow it in the browser’s address bar.'); return; }
        }
        [...mode.children].forEach((b, i) => b.setAttribute('aria-pressed', String(!!i === on))); listenRow.hidden = !on;
      }
      function step(note) {
        const m = part[at][2];
        view.now(at); board.next(m);
        ask.replaceChildren(h('strong', {}, 'Play ', h('b', {text: nameOf(m)})), h('p', {text: note || `Note ${at + 1} of ${part.length}`}));
      }
      function hear(m, screen) {
        if (at >= part.length) return;
        const want = part[at][2], ok = screen ? m === want : cls(m) === cls(want);
        if (screen) { piano.note(m, .7); board.flash(m, !ok); }
        if (ok) {
          firstTry[at] = !missed; missed = false; view.state(at, 'played'); at++; if (full) place.set(at, firstTry);
          if (at === part.length) return finish(); step();
        } else { missed = true; step(`You played ${nameOf(m)}. ${where(m, want, screen)}`); }
      }
      async function finish() {
        mic?.close(); mic = null; board.next(-1); view.now(-1); const good = firstTry.filter(Boolean).length;
        if (full) { place.clear(); try { await call(`${base}/${song.id}/apprentissage`, {method: 'POST', body: {first_try: firstTry, with: used}}); } catch (e) { DS.toast('This result couldn’t be saved.'); } }
        tidy(); const final = melody({...song, notes: part}, {states: firstTry.map(x => x ? 'played' : 'unheard')});
        root.replaceChildren(h('div', {class: 'song-stage'}, h('div', {}, back), h('section', {class: 'stagebox on-stage stack', style: 'gap:26px'}, h('div', {class: 'verdict-big'}, h('h1', {text: good === part.length ? 'Without a single hesitation.' : part.length < song.notes.length ? 'Passage practiced.' : 'You played it all the way.'}),
          h('p', {text: good === part.length ? `All ${part.length} notes on the first try.` : `${n(good, 'note found', 'notes found')} on the first try out of ${part.length}.`})), final.node, good < part.length ? h('div', {class: 'legend'}, key('', 'on the first try'), key('is-off', 'after another try')) : null),
          h('div', {class: 'cluster'}, h('button', {type: 'button', class: 'btn btn-primary btn-big', onclick: record, text: 'Play it all the way'}), h('button', {type: 'button', class: 'btn btn-big', onclick: () => learn(from, to), text: 'Start again'}), h('button', {type: 'button', class: 'btn btn-quiet', onclick: home, text: 'Back to the piece'}))));
        window.scrollTo(0, 0);
      }
      root.replaceChildren(h('div', {class: 'song-stage', style: 'gap:20px'}, h('div', {class: 'song-head'}, h('div', {}, h('button', {type: 'button', class: 'back link-button', style: 'margin-bottom:0', onclick: home}, icon('back'), 'Quit'), h('h1', {style: 'font-size:clamp(27px,3.200vw,38px)', text: song.title})), h('div', {class: 'cluster'}, mode, colors.control())),
        h('section', {}, h('div', {class: 'desk on-stage'}, h('div', {class: 'song-head'}, ask, h('button', {type: 'button', class: 'btn', onclick: () => piano.note(part[at][2], .9)}, icon('ear'), 'Hear the note')), listenRow, h('div', {class: 'line-scroll', tabindex: '0', role: 'group', 'aria-label': 'The piece'}, view.node)), h('div', {class: 'felt', 'aria-hidden': 'true'}), h('div', {class: 'keybed'}, board.node))));
      window.scrollTo(0, 0); piano.prepare(pitches); firstTry.forEach((_, i) => view.state(i, 'played')); step(from0 ? `Picking up at note ${at + 1} of ${part.length}.` : part.length < song.notes.length ? `Let’s work on this passage again: ${part.length} notes.` : 'It’s the marked key, just below.');
    }
    const key = (c, text) => h('span', {}, h('i', {class: c, 'aria-hidden': 'true'}), text);
    // Où est la bonne note par rapport à celle qui a été jouée, en touches blanches.
    function where(played, want, exact) {
      let d = want - played; if (!exact) d = ((d % 12) + 18) % 12 - 6;
      const white = stepOf(played + d) - stepOf(played), side = d > 0 ? 'to the right' : 'to the left';
      if (!d) return ''; if (!white) return `It’s the ${nameOf(want).length > 2 && /[♯♭]/.test(nameOf(want)) ? 'black' : 'white'} key just ${side}.`;
      const k = Math.abs(white); return `${nameOf(want)} is ${k === 1 ? `just ${side}` : `${k} keys further ${side}`}.`;
    }

    // ---- en entier
    function record() {
      tidy(); let take = null, alive = true; clean.push(() => { alive = false; take?.cancel(); });
      const stage = h('section', {class: 'stagebox on-stage', 'aria-live': 'polite'}), file = h('input', {type: 'file', accept: R.LISTS.sound, class: 'sr-only', id: 'take-file', onchange: e => { const f = e.target.files[0]; if (f) hand(() => R.fromFile(f)); }});
      function ready(message) {
        stage.replaceChildren(h('div', {class: 'listening'}, message ? h('strong', {text: message}) : h('strong', {text: 'Whenever you’re ready'}), h('p', {class: 'lead', text: 'Play the whole piece, at your own speed. A pause or a wrong note is no big deal.'}),
          h('div', {class: 'cluster', style: 'justify-content:center'}, h('button', {type: 'button', class: 'btn btn-primary btn-big', onclick: begin}, 'Listen to me'), h('label', {class: 'btn btn-big', for: 'take-file', tabindex: '0', onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } }, text: 'I have a recording'}), file),
          h('p', {class: 'fine', text: 'Playing from another device? Hold it near the microphone. The sound is listened to, then erased.'})));
      }
      async function begin() {
        const level = R.meter(), clock = h('p', {class: 'lead', text: '0 s'}), word = h('p', {text: 'I’m listening.'}); let heardAt = 0;
        try { take = await R.record({onLevel: (v, t) => { level.set(v); clock.textContent = `${Math.floor(t)} s`; if (v > .3) heardAt = t; word.textContent = t < 3 ? 'I’m listening.' : t - heardAt > 4 ? 'I can barely hear anything. Move closer to the microphone.' : 'I can hear you well.'; }, onFull: end}); }
        catch (e) { return ready(e.message); }
        if (!alive) return take.cancel();
        stage.replaceChildren(h('div', {class: 'listening'}, h('strong', {text: 'Play now'}), level.node, word, clock, h('button', {type: 'button', class: 'btn btn-primary btn-big', onclick: end, text: 'I’m done'})));
        guide.now(-1);
      }
      const end = () => { const t = take; take = null; if (t) hand(() => t.stop()); };
      async function hand(make) {
        const word = h('p', {class: 'lead', 'aria-live': 'polite', text: 'I’m looking for your melody in the recording.'}), wait = DS.waiting({word: 'I’m listening to your take…', games: false}); let made = null;
        stage.replaceChildren(h('div', {class: 'listening'}, wait.node, word));
        try {
          made = await make(); if (!alive) return; if (made.seconds < 2) throw Error('That’s too short. Play for at least a few seconds.');
          const r = await R.send(`${base}/${song.id}/ecoute`, {method: 'POST', headers: {'content-type': 'audio/wav'}, body: made.file}, {alive: () => alive,
            onWait: why => { word.textContent = why === 'busy' ? 'DÉCLIC is listening to someone else. Your take is kept, it’s next in line.' : 'The connection dropped. Your take is kept, I’m trying again.'; }});
          if (!r) return; const d = await r.json().catch(() => ({})); word.textContent = 'I’m looking for your melody in the recording.';
          if (!r.ok) throw Error(typeof d.detail === 'string' ? d.detail : 'The take couldn’t be sent.');
          const report = await R.follow(`/api/atelier/${encodeURIComponent(me.id)}/jobs/${d.token}`, {alive: () => alive, onStage: p => wait.set(p?.percent)});
          if (report) { await wait.done(); if (alive) result(report, made); }
        } catch (e) { wait.stop(); if (alive) made && made.seconds >= 2 ? kept(made, e.message) : ready(e.message); }
      }
      // L'envoi a échoué : la prise est toujours là, on peut la renvoyer ou la réécouter sans rejouer.
      function kept(made, why) {
        const url = URL.createObjectURL(made.file), sound = h('audio', {src: url, controls: true, 'aria-label': 'Your take'}); clean.push(() => { sound.pause(); URL.revokeObjectURL(url); });
        stage.replaceChildren(h('div', {class: 'listening'}, h('strong', {text: 'Your take is safe'}), h('p', {class: 'lead', text: why.replace('Your take is kept here: send', 'Send')}), sound,
          h('div', {class: 'cluster', style: 'justify-content:center'}, h('button', {type: 'button', class: 'btn btn-primary btn-big', onclick: () => { sound.pause(); hand(async () => made); }, text: 'Send my take again'}), h('button', {type: 'button', class: 'btn btn-big', onclick: () => { sound.pause(); ready(); }, text: 'Play again'}))));
      }
      const guide = melody(song);
      root.replaceChildren(h('div', {class: 'song-stage'}, h('div', {}, h('button', {type: 'button', class: 'back link-button', onclick: home}, icon('back'), 'Quit'), h('h1', {text: song.title})), stage, guide.node));
      window.scrollTo(0, 0); ready();
    }

    // ---- ce que DÉCLIC a entendu
    function result(r, made) {
      tidy(); const url = URL.createObjectURL(made.file), sound = h('audio', {src: url, preload: 'auto'}); clean.push(() => { sound.pause(); URL.revokeObjectURL(url); });
      if (!r.recognised) return unknown(r, made, sound);
      const states = r.notes.map(x => x.verdict), others = Object.fromEntries(r.notes.filter(x => x.other != null).map(x => [x.i, x.other]));
      const ok = r.heard, all = r.total, tried = states.filter(s => s !== 'unplayed').length, share = ok / all, stopped = tried < all && all - tried >= 3;
      const title = ok === all ? 'Not a single wrong note.' : share >= .9 ? 'Beautiful work.' : stopped && ok / tried >= .85 ? 'A very good start.' : share >= .6 ? 'You’re well on your way.' : 'The melody is taking shape.';
      const view = melody(song, {states, others, label: `${ok} of ${all} notes played`, onPick: i => { const t = r.notes[i].t; if (t != null) { sound.currentTime = Math.max(0, t - .1); sound.play(); } else piano.note(song.notes[i][2]); }});
      const replay = h('button', {type: 'button', class: 'btn btn-big', onclick: () => { if (sound.paused) { if (sound.ended || sound.currentTime < r.start - .6 || sound.currentTime > r.end + 1) sound.currentTime = Math.max(0, r.start - .4); sound.play(); } else sound.pause(); }});
      const face = () => replay.replaceChildren(icon(sound.paused ? 'play' : 'close'), sound.paused ? 'Hear myself again' : 'Stop'); face();
      sound.onplay = () => { face(); (function tick() { if (sound.paused || !root.isConnected) return; let now = -1; for (const x of r.notes) if (x.t != null && x.t <= sound.currentTime + .05) now = x.i; view.now(now); requestAnimationFrame(tick); })(); };
      sound.onpause = () => { face(); view.now(-1); };
      const wrong = states.map((s, i) => s === 'unheard' || s === 'other' ? i : -1).filter(i => i >= 0);
      const parts = [`${ok} of ${all} notes right.`, stopped ? `You stopped after note ${tried}.` : ''];
      const spot = passage(wrong, stopped ? tried : null);
      const before = shelf.recent.find(x => x.song === song.id && x.mode === 'joue'), gain = before ? ok - before.heard : 0;
      if (before && gain) parts.push(gain > 0 ? `${n(gain, 'more', 'more')} than last time.` : `Last time you had ${before.heard}.`);
      shelf.recent.unshift({song: song.id, title: song.title, mode: 'joue', heard: ok, total: all, created_at: new Date().toISOString()});
      root.replaceChildren(h('div', {class: 'song-stage'}, h('div', {}, back), h('section', {class: 'stagebox on-stage stack', style: 'gap:26px'},
        h('div', {class: 'verdict-big', role: 'status'}, h('h1', {text: title}), h('p', {text: parts.filter(Boolean).join(' ')})), view.node,
        wrong.length || stopped ? h('div', {class: 'legend'}, key('', 'right'), wrong.length ? key('is-off', 'to work on') : null, stopped ? key('is-pale', 'not played yet') : null) : null,
        h('div', {class: 'cluster'}, replay)),
        h('div', {class: 'cluster'}, spot ? h('button', {type: 'button', class: 'btn btn-primary btn-big', onclick: () => learn(...spot), text: stopped ? 'Learn the rest' : 'Work on this passage'}) : null, h('button', {type: 'button', class: `btn btn-big${spot ? '' : ' btn-primary'}`, onclick: record, text: 'Play it all again'})),
        wrong.length ? h('section', {'aria-labelledby': 'fix'}, h('h2', {id: 'fix', style: 'margin:26px 0 18px', text: wrong.length > 1 ? `${wrong.length} notes to work on` : 'One note to work on'}), fixes(r, wrong)) : null,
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
        const text = x.verdict === 'other' ? h('p', {}, 'You played ', h('b', {text: DS.notes.NAMES[x.other]}), ' instead of ', name, `. ${where(x.other, cls(want), false)}`)
          : h('p', {}, 'I didn’t hear the ', name, '. You may have skipped it, or played it too softly.');
        return h('li', {}, h('span', {text: `Bar ${bar}`}), text, h('button', {type: 'button', class: 'btn', 'aria-label': `Go back over the ${nameOf(want)} in bar ${bar}`, onclick: () => learn(Math.max(0, i - 2), Math.min(song.notes.length, i + 3)), text: 'Go back over it'}));
      };
      const list = h('ul', {class: 'fixes'}, wrong.slice(0, 6).map(line)), rest = wrong.slice(6), more = rest.length ? h('button', {type: 'button', class: 'btn', style: 'margin-top:16px', text: `See the ${rest.length} others`, onclick: () => { list.append(...rest.map(line)); more.remove(); }}) : null;
      return h('div', {}, list, more);
    }
    function tips(r, wrong, states, stopped) {
      const out = [], p = r.pace;
      if (p) out.push(['rhythm', p.pauses >= 2 ? `You paused ${p.pauses} times. That’s normal while learning: the pauses will fade away.` : p.drift > 1.14 ? 'You speed up towards the end. Try to keep the speed you started with.' : p.drift < .87 ? 'You slow down towards the end. Keep the speed you started with.'
        : p.uneven > .2 ? 'Your speed changes often. Count out loud: one, two, three, four.' : 'Your speed stayed steady from start to finish.', !(p.pauses >= 2 || p.drift > 1.14 || p.drift < .87 || p.uneven > .2)]);
      if (r.shift) out.push(['keys', `You played the piece a little ${r.shift > 0 ? 'higher' : 'lower'} than the score. That’s not a mistake: the melody is the same.`, true]);
      if (!wrong.length && !stopped) out.push(['check', 'This piece is yours. It joins your recital program.', true]);
      return out;
    }
    function unknown(r, made, sound) {
      const quiet = r.reason !== 'unknown' || made.peak < .02;
      root.replaceChildren(h('div', {class: 'song-stage'}, h('div', {}, back), h('section', {class: 'stagebox on-stage stack', style: 'gap:26px'}, h('div', {class: 'verdict-big', role: 'status'}, h('h2', {text: quiet ? 'I can barely hear anything' : 'I didn’t recognize this piece'}),
        h('p', {text: quiet ? 'The sound is too faint to analyze. Nothing is counted.' : `I was looking for “${song.title}”. Nothing is counted as a mistake.`})),
        h('ul', {class: 'advice'}, (quiet ? ['Bring the instrument or the speaker closer to the microphone.', 'Turn up the volume and check that the right microphone is selected.'] : ['Check that you’re playing this piece, from the beginning.', 'Keep other noises away and avoid talking during the take.', 'Listen to your take again: if you can hardly recognize the tune, neither can I.']).map(t => h('li', {}, icon('check'), h('p', {text: t})))),
        h('div', {class: 'cluster'}, h('button', {type: 'button', class: 'btn btn-primary btn-big', onclick: record, text: 'Try again'}), h('button', {type: 'button', class: 'btn btn-big', onclick: () => { sound.currentTime = 0; sound.play(); }}, icon('play'), 'Listen to my take'), h('button', {type: 'button', class: 'btn btn-big', onclick: () => learn(), text: 'Learn note by note'})), sound)));
      window.scrollTo(0, 0);
    }
    home(); if (new URLSearchParams(location.search).get('jouer') === '1') { history.replaceState(null, '', location.pathname + location.hash); record(); }
    return root;
  }
})(window.DS);
