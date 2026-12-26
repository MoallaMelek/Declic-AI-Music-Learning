'use strict';
/* Les images de la progression. Règle : une image dit une chose, avec des mots simples à côté, et chaque valeur vient des
   réponses enregistrées. Rien n'est lissé ni inventé ; un jour sans pratique n'apparaît pas. */
(function (DS) {
  const {h, fmt, icon, titleOf} = DS;
  const pad = n => String(n).padStart(2, '0');
  const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const dayKey = iso => keyOf(new Date(iso));
  const dayDate = key => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const dayLabel = (key, long) => dayDate(key).toLocaleDateString('fr-FR', long ? {weekday: 'long', day: 'numeric', month: 'long'} : {day: 'numeric', month: 'short'});

  /* Le test de l'oreille fine cherche exprès la limite : ses réponses comptent comme pratique, jamais comme bonnes ou mauvaises réponses. */
  const TEST = 'hauteur-seuil';
  function practiceDays(attempts) {
    const days = new Map();
    for (const a of attempts) { const k = dayKey(a.at); if (!days.has(k)) days.set(k, {key: k, answers: 0, correct: 0, tests: 0}); const d = days.get(k); if (a.exercise === TEST) { d.tests++; continue; } d.answers++; d.correct += a.correct ? 1 : 0; }
    return [...days.values()].sort((a, b) => a.key < b.key ? -1 : 1);
  }
  // Une étape est datée du jour où elle a été réussie pour la première fois (règle du serveur).
  const milestones = mastery => mastery.filter(m => m.mastered_at).sort((a, b) => a.mastered_at < b.mastered_at ? -1 : 1);
  const levelState = (m, f) => m.status === 'maitrise' || m.covered_by ? 'done' : f && f.level === m.level && f.available ? 'now' : m.status === 'en_cours' || m.status === 'a_consolider' ? 'part' : 'todo';

  // Une tête de note par réponse : pleine = juste, vide = à reprendre.
  function answerDots(results, {planned = results.length, label} = {}) {
    const right = results.filter(Boolean).length, missing = Math.max(0, planned - results.length);
    return h('span', {class: 'dots', role: 'img', 'aria-label': label || `${right} bonne${right > 1 ? 's' : ''} réponse${right > 1 ? 's' : ''} sur ${results.length}${missing ? `, ${missing} sans réponse` : ''}`},
      results.map(ok => h('i', {class: ok ? 'ok' : 'ko'})), Array.from({length: missing}, () => h('i', {class: 'none'})));
  }
  const dotsKey = none => h('p', {class: 'dots-key fine'}, [['ok', 'bonne réponse'], ['ko', 'à reprendre'], none ? ['none', 'pas répondu'] : null].filter(Boolean).map(([c, t]) => h('span', {}, h('span', {class: 'dots', 'aria-hidden': 'true'}, h('i', {class: c})), t)));

  /* La montée : une note par jour de pratique, d'autant plus haute que tu as franchi d'étapes. En laiton, les jours où tu en as
     franchi une nouvelle. Le trait tient jusqu'au jour suivant. On peut l'écouter. */
  function climb(attempts, mastery, {last = 14} = {}) {
    const days = practiceDays(attempts), done = milestones(mastery);
    if (!days.length) return h('div', {class: 'empty'}, h('p', {text: 'Ta ligne commence avec ta première leçon.'}));
    const shown = days.slice(-last), total = Math.max(4, done.length), read = h('p', {class: 'climb-read', 'aria-live': 'polite'});
    const got = key => done.filter(m => dayKey(m.mastered_at) === key), until = key => done.filter(m => dayKey(m.mastered_at) <= key).length;
    let cols = [];
    const show = i => {
      const d = shown[i], list = got(d.key); cols.forEach((c, k) => c.setAttribute('aria-pressed', String(k === i)));
      read.replaceChildren(h('strong', {text: dayLabel(d.key, true)}), d.answers ? ` : ${d.correct} bonne${d.correct > 1 ? 's' : ''} réponse${d.correct > 1 ? 's' : ''} sur ${d.answers}. ` : ' : test de finesse d’oreille. ', list.length ? `Tu as franchi ${list.length > 1 ? `${list.length} étapes` : 'une étape'} : ${list.slice(0, 3).map(m => `« ${titleOf(m.exercise)} »`).join(', ')}${list.length > 3 ? ` et ${list.length - 3} autre${list.length > 4 ? 's' : ''}` : ''}.` : 'Pas de nouvelle étape : ce jour-là, tu as consolidé.');
    };
    cols = shown.map((d, i) => { const n = until(d.key), plus = got(d.key).length;
      return h('button', {type: 'button', class: `climb-day${plus ? ' has-new' : ''}`, style: `--y:${52 + n / total * 182}px`, 'aria-pressed': 'false', onclick: () => show(i)}, h('span', {class: 'sr-only', text: `${dayLabel(d.key, true)} : ${n} étape${n > 1 ? 's' : ''} franchie${n > 1 ? 's' : ''} en tout${plus ? `, dont ${plus} ce jour-là` : ''}`}),
        h('i', {class: 'bar'}), plus ? h('span', {class: 'plus', text: `+${plus}`}) : null, h('i', {class: 'head'}), h('small', {text: dayLabel(d.key)})); });
    let timers = [];
    const listen = h('button', {type: 'button', class: 'btn', onclick: () => {
      timers.forEach(clearTimeout); timers = []; const P = [60, 62, 64, 67, 69];
      shown.forEach((d, i) => { const n = until(d.key); timers.push(setTimeout(() => { show(i); DS.notes.piano.note(P[n % 5] + 12 * Math.min(2, Math.floor(n / 5)), .8); }, 60 + i * 330)); });
    }}, icon('play'), 'Écouter ma progression');
    const box = h('div', {class: 'climb-scroll', tabindex: '0', role: 'group', 'aria-label': 'Une note par jour de pratique'}, h('div', {class: 'climb-in'}, cols));
    show(shown.length - 1); setTimeout(() => { box.scrollLeft = box.scrollWidth; }, 60);
    return h('div', {class: 'climb'}, box, read, h('div', {}, listen));
  }

  // Les étapes d'un exercice : laiton = franchie, cerclée = celle du moment, vide = à venir.
  function stairs(levels, frontier, href = null) {
    const states = levels.map(m => levelState(m, frontier)), done = states.filter(s => s === 'done').length, now = states.indexOf('now');
    const text = done === levels.length ? 'Toutes franchies' : now >= 0 ? `Étape ${now + 1} sur ${levels.length}` : done ? `${done} sur ${levels.length}` : `${levels.length} étapes`;
    return {done, text, node: h('div', {class: 'steps-row'}, h('span', {class: 'steps', role: href ? 'group' : 'img', 'aria-label': `${done} étape${done > 1 ? 's' : ''} franchie${done > 1 ? 's' : ''} sur ${levels.length}`}, states.map((s, i) => href ? h('a', {href: href(levels[i].level), 'aria-label': `Étape ${i + 1}, ${({done: 'franchie', now: 'en cours', part: 'commencée', todo: 'à venir'})[s]}`, title: `Étape ${i + 1}`}, h('i', {class: s})) : h('i', {class: s}))), h('span', {text}))};
  }

  // Un mot pour une compétence, d'après les réponses montrées juste à côté : au moins 8 sur 10, au moins 5, moins de 5.
  const WORD = {solide: 'Solide', milieu: 'Ça vient', renforcer: 'À travailler', inconnu: 'À découvrir'};
  function skillWord(last) {
    if (last.length < 5) return 'inconnu';
    const part = last.filter(Boolean).length / last.length;
    return part >= .8 ? 'solide' : part >= .5 ? 'milieu' : 'renforcer';
  }

  /* Avant et maintenant, au même exercice et à la même étape : les premières réponses contre les dernières, à nombre égal. */
  const COMPARE_MIN = 8, MAX = 12, CLEAR = .3;
  function sameLevel(attempts) {
    const groups = new Map();
    for (const a of attempts) { if (a.exercise === 'hauteur-seuil') continue; const k = `${a.exercise}|${a.level}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(a); }
    const compared = [], short = [];
    for (const list of groups.values()) {
      const {exercise, level} = list[0], n = Math.min(MAX, Math.floor(list.length / 2));
      if (n < COMPARE_MIN) { short.push({exercise, level, count: list.length}); continue; }
      const pack = part => ({r: part.filter(a => a.correct).length, n, list: part.map(a => a.correct)});
      const first = pack(list.slice(0, n)), last = pack(list.slice(-n)), gap = (last.r - first.r) / n;
      compared.push({exercise, level, first, last, last_at: list[list.length - 1].at, trend: gap >= CLEAR ? 'up' : gap <= -CLEAR ? 'down' : 'flat'});
    }
    return {compared: compared.sort((a, b) => a.last_at < b.last_at ? 1 : -1), short};
  }

  // ---------------------------------------------------------------- la semaine et le récital : deux objectifs, comptés sur les faits
  const AIM = 3, monday = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x; };
  function week(attempts, plays) {
    const days = new Set([...attempts.map(a => dayKey(a.at)), ...plays.map(p => dayKey(p.created_at))]), start = monday(new Date()), today = keyOf(new Date());
    const list = 'LMMJVSD'.split('').map((letter, i) => { const d = new Date(start); d.setDate(d.getDate() + i); const key = keyOf(d); return {letter, key, on: days.has(key), today: key === today}; });
    const count = list.filter(x => x.on).length;
    let run = count >= AIM ? 1 : 0;
    for (let k = 1; ; k++) { let n = 0; for (let i = 0; i < 7; i++) { const d = new Date(start); d.setDate(d.getDate() - 7 * k + i); n += days.has(keyOf(d)); } if (n < AIM) break; run++; }
    const say = count >= AIM ? run > 1 ? `Objectif tenu, ${run} semaines de suite.` : 'Objectif de la semaine tenu.' : `Encore ${AIM - count} jour${AIM - count > 1 ? 's' : ''} pour tenir ton objectif.`;
    return {count, run, say, node: h('div', {class: 'week', role: 'img', 'aria-label': `${count} jour${count > 1 ? 's' : ''} de pratique cette semaine`}, list.map(x => h('span', {class: x.today ? 'today' : null}, h('i', {class: x.on ? 'on' : null}), x.letter)))};
  }

  /* Les étapes clés : chaque compte (réponses justes, étapes, jours, morceaux) a ses paliers, datés du jour où ils ont été atteints. */
  const cap = {right: [10, 50, 100, 250, 500, 1000, 2000], steps: [1, 5, 10, 20, 30, 40, 50], days: [1, 5, 10, 25, 50, 100, 200], songs: [1, 3, 6, 9]};
  const said = {right: v => `${v} bonnes réponses`, steps: v => v === 1 ? 'Première étape franchie' : `${v} étapes franchies`, days: v => v === 1 ? 'Premier jour de musique' : `${v} jours de pratique`, songs: v => v === 1 ? 'Premier morceau su' : v === 3 ? 'Programme de récital complet' : `${v} morceaux sus`};
  function landmarks(attempts, mastery, plays) {
    const songs = new Map(); for (const p of [...plays].sort((a, b) => a.created_at < b.created_at ? -1 : 1)) if (p.mode === 'joue' && p.song !== 'gamme' && p.heard / p.total >= .9 && !songs.has(p.song)) songs.set(p.song, p.created_at);
    const played = new Map(); for (const at of [...attempts.map(a => a.at), ...plays.map(p => p.created_at)].sort()) if (!played.has(dayKey(at))) played.set(dayKey(at), at);
    const dates = {right: attempts.filter(a => a.correct && a.exercise !== TEST).map(a => a.at).sort(), steps: milestones(mastery).map(m => m.mastered_at), days: [...played.values()], songs: [...songs.values()]};
    const got = [], next = [];
    for (const [k, list] of Object.entries(dates)) { for (const v of cap[k]) { if (list.length >= v) got.push({at: list[v - 1], text: said[k](v), kind: k}); else { next.push({text: said[k](v), have: list.length, want: v, kind: k}); break; } } }
    return {got: got.sort((a, b) => a.at < b.at ? -1 : 1), next: next.sort((a, b) => b.have / b.want - a.have / a.want), dates};
  }

  /* La justesse, jour après jour : part de bonnes réponses de chaque journée. Un point n'apparaît qu'à partir de trois réponses. */
  const FAMILY = [['', 'Tout'], ['ecoute', 'Oreille'], ['rythme', 'Rythme'], ['jeu', 'Lecture et clavier'], ['harmonie', 'Harmonie']];
  function accuracy(attempts, mastery) {
    const steps = new Set(milestones(mastery).map(m => dayKey(m.mastered_at))), slot = h('div', {class: 'acc-plot'}), read = h('p', {class: 'climb-read', 'aria-live': 'polite'}), ns = 'http://www.w3.org/2000/svg';
    const el = (t, a, s) => { const e = document.createElementNS(ns, t); for (const k in a) e.setAttribute(k, a[k]); if (s != null) e.textContent = s; return e; };
    let days = [], fam = '';
    const pick = i => { const d = days[i]; if (!d) return; slot.querySelectorAll('.acc-pt').forEach((c, k) => c.setAttribute('aria-pressed', String(k === i))); read.replaceChildren(h('strong', {text: dayLabel(d.key, true)}), ` : ${d.correct} bonne${d.correct > 1 ? 's' : ''} réponse${d.correct > 1 ? 's' : ''} sur ${d.answers}, soit ${fmt.pct(d.correct / d.answers)}.${steps.has(d.key) && !fam ? ' Ce jour-là, tu as aussi franchi une étape.' : ''}`); };
    function draw() {
      const width = slot.clientWidth; if (!width) return;
      const H = 290, L = 118, R = 26, T = 22, B = 40, y = v => T + (1 - v) * (H - T - B), x = i => days.length < 2 ? (L + width - R) / 2 : L + 14 + i * (width - R - L - 28) / (days.length - 1);
      const s = el('svg', {width, height: H, viewBox: `0 0 ${width} ${H}`, role: 'group', 'aria-label': 'Part de bonnes réponses par jour de pratique'});
      for (const [v, t] of [[1, 'toutes justes'], [.5, 'la moitié'], [0, 'aucune']]) s.append(el('path', {d: `M${L} ${y(v)}H${width - R}`, class: 'acc-grid'}), el('text', {x: L - 14, y: y(v) + 5, 'text-anchor': 'end', class: 'acc-lab'}, t));
      const pts = days.map((d, i) => [x(i), y(d.correct / d.answers)]);
      if (pts.length > 1) s.append(el('path', {class: 'acc-area', d: `M${pts[0][0]} ${y(0)}L${pts.map(p => p.join(' ')).join('L')}L${pts[pts.length - 1][0]} ${y(0)}Z`}), el('path', {class: 'acc-line', d: `M${pts.map(p => p.join(' ')).join('L')}`}));
      const every = Math.ceil(days.length / Math.max(2, (width - L) / 78));
      days.forEach((d, i) => {
        if ((days.length - 1 - i) % every === 0) s.append(el('text', {x: x(i), y: H - 12, 'text-anchor': 'middle', class: 'acc-lab'}, dayLabel(d.key)));
        const g = el('g', {class: `acc-pt${steps.has(d.key) && !fam ? ' has-new' : ''}`, role: 'button', tabindex: '0', 'aria-pressed': 'false', 'aria-label': `${dayLabel(d.key, true)} : ${d.correct} bonnes réponses sur ${d.answers}`}), [px, py] = pts[i];
        g.append(el('rect', {x: px - 20, y: T - 10, width: 40, height: H - T - B + 20, fill: 'transparent'}), el('ellipse', {cx: px, cy: py, rx: 10, ry: 7, transform: `rotate(-20 ${px} ${py})`}));
        g.addEventListener('click', () => pick(i)); g.addEventListener('pointerenter', () => pick(i)); g.addEventListener('focus', () => pick(i)); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(i); } }); s.append(g);
      });
      slot.replaceChildren(s); pick(days.length - 1);
    }
    const chips = h('div', {class: 'chips', role: 'group', 'aria-label': 'Choisir un domaine'});
    function choose(f) {
      fam = f; [...chips.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === f))); days = practiceDays(attempts.filter(a => a.exercise !== 'hauteur-seuil' && (!f || DS.family(DS.SKILL_OF[a.exercise]) === f))).filter(d => d.answers >= 3); draw();
    }
    for (const [f, t] of FAMILY) if (practiceDays(attempts.filter(a => a.exercise !== 'hauteur-seuil' && (!f || DS.family(DS.SKILL_OF[a.exercise]) === f))).some(d => d.answers >= 3)) chips.append(h('button', {type: 'button', class: 'chip', 'data-f': f, 'aria-pressed': 'false', text: t, onclick: () => choose(f)}));
    if (!chips.children.length) return null;
    choose(''); new ResizeObserver(draw).observe(slot);
    return h('div', {class: 'climb'}, chips, slot, read);
  }

  /* Le clavier des savoir-faire : une touche par compétence ; plus elle est remplie, plus tes dix dernières réponses sont justes. */
  const SHORT = {hauteur: 'Aigu et grave', intervalles: 'Écarts', accords: 'Accords', memoire: 'Mélodies', reproduction: 'Rejouer', pulsation: 'Tempo', rythme: 'Rythmes', lecture: 'Lecture', tonalite: 'Fin de phrase'}, PITCH = [60, 62, 64, 65, 67, 69, 71, 72, 74];
  function skillKeys(rows, href) {
    const name = h('strong', {class: 'big-fact'}), say = h('p', {class: 'lead'}), marks = h('span'), go = h('a', {class: 'btn btn-primary btn-big', text: 'S’entraîner'});
    const keys = rows.map(({s, last, g}, i) => { const ok = last.filter(Boolean).length; return h('button', {type: 'button', class: `sk is-${g}`, style: `--v:${last.length ? ok / last.length : 0}`, 'aria-pressed': 'false', onclick: () => { DS.notes.piano.note(PITCH[i % 9], .9); show(i); }}, h('span', {class: 'sr-only', text: `${DS.SKILL[s.id]} : ${last.length ? `${ok} bonne${ok > 1 ? 's' : ''} réponse${ok > 1 ? 's' : ''} sur ${last.length}` : 'pas encore essayé'}`}),
      h('i', {'aria-hidden': 'true'}), h('b', {text: last.length ? `${ok}/${last.length}` : '–'}), h('span', {text: SHORT[s.id] || s.label})); });
    function show(i) { const {s, last, g} = rows[i], ok = last.filter(Boolean).length; keys.forEach((k, j) => k.setAttribute('aria-pressed', String(i === j))); name.textContent = DS.SKILL[s.id] || s.label;
      say.textContent = last.length ? `${WORD[g]}. ${ok} bonne${ok > 1 ? 's' : ''} réponse${ok > 1 ? 's' : ''} sur tes ${last.length} dernières.` : 'Pas encore essayé.'; marks.replaceChildren(last.length ? answerDots(last) : ''); go.href = href(rows[i]); go.setAttribute('aria-label', `S’entraîner : ${DS.SKILL[s.id]}`); }
    show(0);
    return h('div', {class: 'skill-piano'}, h('div', {class: 'desk on-stage'}, h('div', {class: 'sk-read', 'aria-live': 'polite'}, h('div', {class: 'stack', style: 'gap:10px'}, name, say, marks), go)), h('div', {class: 'felt', 'aria-hidden': 'true'}), h('div', {class: 'sk-scroll'}, h('div', {class: 'sk-keys'}, keys, [0, 1, 3, 4, 5, 7].filter(k => k < rows.length - 1).map(k => h('s', {'aria-hidden': 'true', style: `left:${(k + 1) / rows.length * 100}%`})))));
  }

  // Douze semaines de pratique, un point par jour.
  function calendar(attempts, plays, weeks = 12) {
    const count = new Map(); for (const k of [...attempts.map(a => dayKey(a.at)), ...plays.map(p => dayKey(p.created_at))]) count.set(k, (count.get(k) || 0) + 1);
    const start = monday(new Date()), today = keyOf(new Date()), cols = []; let on = 0;
    for (let w = weeks - 1; w >= 0; w--) { const first = new Date(start); first.setDate(first.getDate() - 7 * w);
      cols.push(h('div', {}, Array.from({length: 7}, (_, d) => { const x = new Date(first); x.setDate(x.getDate() + d); const k = keyOf(x), c = count.get(k) || 0; on += c > 0; return h('i', {class: k > today ? 'off' : c >= 30 ? 'lots' : c ? 'some' : null, title: k > today ? null : `${dayLabel(k, true)} : ${c ? `${c} réponse${c > 1 ? 's' : ''} ou prise${c > 1 ? 's' : ''}` : 'pas de pratique'}`}); }), h('small', {text: first.getDate() <= 7 ? first.toLocaleDateString('fr-FR', {month: 'short'}) : ''}))); }
    cols.unshift(h('div', {class: 'cal-days', 'aria-hidden': 'true'}, 'LMMJVSD'.split('').map(x => h('small', {text: x})), h('small')));
    return h('div', {class: 'cal', role: 'img', 'aria-label': `${on} jours de pratique sur les ${weeks} dernières semaines`}, cols);
  }

  DS.viz = {landmarks, accuracy, skillKeys, calendar, week, dayKey, dayDate, dayLabel, practiceDays, milestones, levelState, answerDots, dotsKey, climb, stairs, WORD, skillWord, sameLevel};
})(window.DS);
