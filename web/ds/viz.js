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

  function practiceDays(attempts) {
    const days = new Map();
    for (const a of attempts) { const k = dayKey(a.at); if (!days.has(k)) days.set(k, {key: k, answers: 0, correct: 0}); const d = days.get(k); d.answers++; d.correct += a.correct ? 1 : 0; }
    return [...days.values()].sort((a, b) => a.key < b.key ? -1 : 1);
  }
  // Une étape est datée du jour où elle a été réussie pour la première fois (règle du serveur).
  const milestones = mastery => mastery.filter(m => m.mastered_at).sort((a, b) => a.mastered_at < b.mastered_at ? -1 : 1);
  const levelState = (m, f) => m.status === 'maitrise' || m.covered_by ? 'done' : f && f.level === m.level && f.available ? 'now' : m.status === 'en_cours' || m.status === 'a_consolider' ? 'part' : 'todo';

  // Un carré par réponse : plein = juste, vide = raté, clair = pas répondu.
  function answerDots(results, {planned = results.length, label} = {}) {
    const right = results.filter(Boolean).length, missing = Math.max(0, planned - results.length);
    return h('span', {class: 'dots', role: 'img', 'aria-label': label || `${right} bonne${right > 1 ? 's' : ''} réponse${right > 1 ? 's' : ''} sur ${results.length}${missing ? `, ${missing} sans réponse` : ''}`},
      results.map(ok => h('i', {class: ok ? 'ok' : 'ko'})), Array.from({length: missing}, () => h('i', {class: 'none'})));
  }
  const dotsKey = none => h('p', {class: 'dots-key fine'}, [['ok', 'bonne réponse'], ['ko', 'raté'], none ? ['none', 'pas répondu'] : null].filter(Boolean).map(([c, t]) => h('span', {}, h('span', {class: 'dots', 'aria-hidden': 'true'}, h('i', {class: c})), t)));

  /* L'escalier : une colonne par jour de pratique, un bloc par étape réussie. Les blocs du jour prennent la couleur de la
     note suivante de la gamme ; ceux d'avant restent bleus. On peut l'écouter : la gamme monte avec toi. */
  const SCALE = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79];
  function climb(attempts, mastery, {last = 14} = {}) {
    const days = practiceDays(attempts), done = milestones(mastery);
    if (!days.length) return h('div', {class: 'empty'}, h('p', {text: 'Ton escalier commence avec ta première séance.'}));
    const shown = days.slice(-last), total = Math.max(1, done.length), u = Math.max(7, Math.min(26, Math.floor(270 / total) - 3));
    const read = h('p', {class: 'climb-read', 'aria-live': 'polite'});
    let cols = [];
    const got = key => done.filter(m => dayKey(m.mastered_at) === key);
    const show = i => {
      const d = shown[i], list = got(d.key);
      cols.forEach((c, k) => c.setAttribute('aria-pressed', String(k === i)));
      read.replaceChildren(h('strong', {text: dayLabel(d.key, true)}), ` : ${d.correct} bonnes réponses sur ${d.answers}. `, list.length ? `Étape${list.length > 1 ? 's' : ''} réussie${list.length > 1 ? 's' : ''} : ${list.slice(0, 4).map(m => titleOf(m.exercise).replace(/ \?$/, '')).join(', ')}${list.length > 4 ? ` et ${list.length - 4} autres` : ''}.` : 'Pas de nouvelle étape, et c’est normal : on s’entraîne.');
    };
    cols = shown.map((d, i) => {
      const before = done.filter(m => dayKey(m.mastered_at) < d.key).length, plus = got(d.key).length;
      return h('button', {type: 'button', class: 'climb-day', 'aria-pressed': 'false', 'aria-label': `${dayLabel(d.key, true)} : ${before + plus} étapes réussies en tout${plus ? `, dont ${plus} ce jour-là` : ''}`, onclick: () => show(i)},
        h('span', {class: 'col', style: `--u:${u}px`}, plus ? h('span', {class: 'plus', text: `+${plus}`}) : null,
          Array.from({length: before + plus}, (_, k) => h('i', {class: k >= before ? 'new' : null, style: k >= before ? DS.notes.dye(SCALE[k % 7]) : null}))), h('small', {text: dayLabel(d.key)}));
    });
    let timers = [];
    const listen = h('button', {type: 'button', class: 'btn', onclick: () => {
      timers.forEach(clearTimeout); timers = []; let at = 0, from = 0;
      shown.forEach((d, i) => {
        const n = done.filter(m => dayKey(m.mastered_at) <= d.key).length;
        timers.push(setTimeout(() => show(i), at));
        const start = Math.max(from, n - 5); for (let k = start; k < Math.max(n, start + 1); k++) { timers.push(setTimeout(() => DS.notes.piano.note(60 + 12 * (Math.floor(k / 7) % 2) + [0, 2, 4, 5, 7, 9, 11][k % 7], .5), at)); at += 130; }
        from = n; at += 240;
      });
    }}, icon('play'), 'Écouter mon escalier');
    const box = h('div', {class: 'climb-scroll', tabindex: '0', role: 'group', 'aria-label': 'Une colonne par jour de pratique'}, h('div', {class: 'climb-in'}, cols));
    const node = h('div', {class: 'climb on-stage'}, box, read, listen);
    show(shown.length - 1);
    requestAnimationFrame(() => { box.scrollLeft = box.scrollWidth; });
    return node;
  }

  // Marches d'un exercice : pleine = réussie, encadrée = celle du moment, claire = à venir.
  function stairs(levels, frontier) {
    const states = levels.map(m => levelState(m, frontier)), done = states.filter(s => s === 'done').length, now = states.indexOf('now');
    const text = done === levels.length ? 'Tout réussi !' : now >= 0 ? `Étape ${now + 1} sur ${levels.length}` : `${done} étape${done > 1 ? 's' : ''} sur ${levels.length}`;
    return {done, text, node: h('div', {class: 'stairs-row'}, h('div', {class: 'stairs', role: 'img', 'aria-label': `${done} étape${done > 1 ? 's' : ''} réussie${done > 1 ? 's' : ''} sur ${levels.length}`}, states.map((s, i) => h('i', {class: s, style: `--s:${i}`}))), h('span', {text}))};
  }

  // Un mot pour une compétence, d'après les réponses montrées juste à côté : au moins 8 sur 10, au moins 5, moins de 5.
  const WORD = {solide: 'Solide', milieu: 'Ça vient', renforcer: 'À travailler', inconnu: 'À découvrir'};
  function skillWord(last) {
    if (last.length < 5) return 'inconnu';
    const part = last.filter(Boolean).length / last.length;
    return part >= .8 ? 'solide' : part >= .5 ? 'milieu' : 'renforcer';
  }

  /* Avant et maintenant, au même exercice et à la même étape : les premières réponses contre les dernières, à nombre égal. */
  const MIN = 8, MAX = 12, CLEAR = .3;
  function sameLevel(attempts) {
    const groups = new Map();
    for (const a of attempts) { if (a.exercise === 'hauteur-seuil') continue; const k = `${a.exercise}|${a.level}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(a); }
    const compared = [], short = [];
    for (const list of groups.values()) {
      const {exercise, level} = list[0], n = Math.min(MAX, Math.floor(list.length / 2));
      if (n < MIN) { short.push({exercise, level, count: list.length}); continue; }
      const pack = part => ({r: part.filter(a => a.correct).length, n, list: part.map(a => a.correct)});
      const first = pack(list.slice(0, n)), last = pack(list.slice(-n)), gap = (last.r - first.r) / n;
      compared.push({exercise, level, first, last, last_at: list[list.length - 1].at, trend: gap >= CLEAR ? 'up' : gap <= -CLEAR ? 'down' : 'flat'});
    }
    return {compared: compared.sort((a, b) => a.last_at < b.last_at ? 1 : -1), short};
  }

  DS.viz = {dayKey, dayDate, dayLabel, practiceDays, milestones, levelState, answerDots, dotsKey, climb, stairs, WORD, skillWord, sameLevel};
})(window.DS);
