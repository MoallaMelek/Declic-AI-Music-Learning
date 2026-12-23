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
      read.replaceChildren(h('strong', {text: dayLabel(d.key, true)}), ` : ${d.correct} bonnes réponses sur ${d.answers}. `, list.length ? `Tu as franchi ${list.length > 1 ? `${list.length} étapes` : 'une étape'} : ${list.slice(0, 3).map(m => `« ${titleOf(m.exercise)} »`).join(', ')}${list.length > 3 ? ` et ${list.length - 3} autre${list.length > 4 ? 's' : ''}` : ''}.` : 'Pas de nouvelle étape : ce jour-là, tu as consolidé.');
    };
    cols = shown.map((d, i) => { const n = until(d.key), plus = got(d.key).length;
      return h('button', {type: 'button', class: `climb-day${plus ? ' has-new' : ''}`, style: `--y:${52 + n / total * 182}px`, 'aria-pressed': 'false', 'aria-label': `${dayLabel(d.key, true)} : ${n} étapes franchies en tout${plus ? `, dont ${plus} ce jour-là` : ''}`, onclick: () => show(i)},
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
    const text = done === levels.length ? 'Toutes franchies' : now >= 0 ? `Étape ${now + 1} sur ${levels.length}` : `${done} sur ${levels.length}`;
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

  DS.viz = {week, dayKey, dayDate, dayLabel, practiceDays, milestones, levelState, answerDots, dotsKey, climb, stairs, WORD, skillWord, sameLevel};
})(window.DS);
