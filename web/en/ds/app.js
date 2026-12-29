'use strict';
/* DÉCLIC · noyau de l'espace apprenant : DOM sûr, API, profil actif, coque de navigation, libellés.
   Une seule source pour toutes les pages apprenant. Aucune donnée n'est jamais injectée en HTML brut. */
(function (root) {
  const DS = root.DS = root.DS || {};

  // ---------------------------------------------------------------- DOM
  // Typographie française : pas de « ? » ou de « : » seul au début d’une ligne.
  const fr = s => String(s).replace(/ ([?!;:»%])/g, '\u00a0$1').replace(/« /g, '“');
  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'text') el.textContent = fr(v);
      else if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of children.flat(Infinity)) {
      if (c == null || c === false) continue;
      el.append(c instanceof Node ? c : document.createTextNode(fr(c)));
    }
    return el;
  }
  const NS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, ...kids) {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v != null && v !== false) n.setAttribute(k, v);
    n.append(...kids.flat().filter(Boolean));
    return n;
  }
  const svgText = (x, y, t, attrs = {}) => { const n = svg('text', {x, y, ...attrs}); n.textContent = t; return n; };

  // Icônes dessinées (trait 1,75, bouts ronds) : pas d'emoji ni de glyphe Unicode en guise d'icône.
  const ICONS = {
    guitar: ['M12 9l7-7 3 3-7 7c1 3-1 4-3 4-1 0-1 2-2 3-5 6-12-2-6-7 1-1 3-1 3-2 0-2 2-3 5-1Z','circle:9,14,1.7','M17 4l3 3'],
    foresee: ['M3 18a9 9 0 0 1 18 0', 'M12 18l4.500-6', 'M3 18h18'],
    today: ['M4 11l8-7 8 7', 'M6 9.5V20h12V9.5'],
    back: ['M19 12H5M11 6l-6 6 6 6'],
    camera: ['rect:3,7,18,13', 'M8.500 7l1.500-3h4l1.500 3', 'circle:12,13.5,3.6'],
    hand: ['M7 12V6.500a1.500 1.500 0 0 1 3 0V11M10 10.500V4.500a1.500 1.500 0 0 1 3 0v6M13 10.500V5.500a1.500 1.500 0 0 1 3 0V12M16 11V8.500a1.500 1.500 0 0 1 3 0V14c0 4-2.500 6.500-6 6.500-3 0-4.500-1.500-6-4l-2.300-3.700a1.500 1.500 0 0 1 2.500-1.600L8.500 13'],
    pen: ['M4 20l1-4L16.500 4.500l3 3L8 19z', 'M14 7l3 3'],
    practice: ['circle:12,12,9', 'M10 8.4v7.2l6-3.6z'],
    skills: ['M6 4v16M12 4v16M18 4v16', 'pad:3.5,13,5,3.5', 'pad:9.5,7,5,3.5', 'pad:15.5,10,5,3.5'],
    progress: ['M3 20h18', 'ellipse:6,15.500,2.400,1.700', 'ellipse:12,11,2.400,1.700', 'ellipse:18,6.500,2.400,1.700'],
    history: ['circle:12,12,9', 'M12 7v5.2l3.4 2'],
    user: ['circle:12,8,4', 'M4 21c0-4.2 3.6-6.5 8-6.5s8 2.3 8 6.5'],
    lab: ['M9 3h6M10 3v6.2L4.8 18a2 2 0 0 0 1.7 3h11a2 2 0 0 0 1.7-3L14 9.200V3'],
    play: ['M7 4.5l12 7.500-12 7.500z'],
    replay: ['M3.5 12a8.500 8.500 0 1 0 2.800-6.300', 'M3.500 4v5h5'],
    check: ['M5 12.500l4.500 4.500L19 7.500'],
    close: ['M6 6l12 12M18 6L6 18'],
    down: ['M6 9l6 6 6-6'],
    next: ['M5 12h14M13 6l6 6-6 6'],
    search: ['circle:11,11,6.500', 'M20 20l-4.200-4.200'],
    plus: ['M12 5v14M5 12h14'],
    download: ['M12 4v11M7 11l5 5 5-5M5 20h14'],
    ear: ['M7 9.500a5 5 0 0 1 10 0c0 3.200-3 3.600-3 6.800a2.600 2.600 0 0 1-5.200 0', 'M10 9.500a2 2 0 0 1 4 0'],
    keys: ['rect:3,5,18,14', 'M9 13v6M15 13v6', 'pad:7.700,5,2.600,8', 'pad:13.700,5,2.600,8'],
    staff: ['M3 6h18M3 10h18M3 14h18M3 18h18', 'ellipse:13,12,2.900,2.100'],
    tap: ['circle:12,12,2.500', 'M7 12a5 5 0 0 1 10 0M4 12a8 8 0 0 1 16 0'],
    rhythm: ['M4 14v4M8 9v9M12 12v6M16 5v13M20 10v8'],
    flag: ['M6 21V4M6 5h11l-2 4 2 4H6'],
    sun: ['circle:12,12,4', 'M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7'],
    moon: ['M20 14.4A8.4 8.4 0 0 1 9.6 4a8.4 8.4 0 1 0 10.4 10.4z'],
    auto: ['circle:12,12,8.5', 'solid:M12 3.5a8.5 8.5 0 0 1 0 17z'],
    solo: ['circle:12,7.5,3.5', 'M5.5 21c0-3.9 2.9-6.5 6.5-6.5s6.5 2.6 6.5 6.5'],
    group: ['circle:8,8,3', 'circle:16.5,9,2.5', 'M2.5 20c0-3.3 2.4-5.6 5.5-5.6s5.5 2.3 5.5 5.6', 'M14 14.6c.8-.4 1.6-.6 2.5-.6 2.8 0 5 2 5 5'],
  };
  function icon(name, label) {
    const s = svg('svg', {viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.75', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
      class: 'ico', 'aria-hidden': label ? null : 'true', role: label ? 'img' : null, 'aria-label': label || null});
    for (const part of ICONS[name] || []) {
      if (part.startsWith('circle:')) { const [cx, cy, r] = part.slice(7).split(','); s.append(svg('circle', {cx, cy, r})); }
      else if (part.startsWith('rect:')) { const [x, y, w, hh] = part.slice(5).split(','); s.append(svg('rect', {x, y, width: w, height: hh, rx: '1.500'})); }
      else if (part.startsWith('ellipse:')) { const [cx, cy, rx, ry] = part.slice(8).split(','); s.append(svg('ellipse', {cx, cy, rx, ry, fill: 'currentColor'})); }
      else if (part.startsWith('pad:')) { const [x, y, w, hh] = part.slice(4).split(','); s.append(svg('rect', {x, y, width: w, height: hh, rx: '1.2', fill: 'currentColor'})); }
      else if (part.startsWith('solid:')) s.append(svg('path', {d: part.slice(6), fill: 'currentColor'}));
      else s.append(svg('path', {d: part}));
    }
    return s;
  }

  // ---------------------------------------------------------------- API
  class ApiError extends Error { constructor(message, status, kind) { super(message); this.status = status; this.kind = kind; } }
  const inflight = new Set();
  // Sur ton ordinateur ou par internet, le remède n'est pas le même.
  const HERE = /^(localhost|127\.|\[::1\])/.test(location.hostname);
  const SILENT = HERE ? 'DÉCLIC isn’t responding. Restart DÉCLIC on the computer, then try again: the results already saved are safe.'
    : 'The connection to DÉCLIC is down. Check your internet, then try again. If it keeps happening, the computer running DÉCLIC is probably off: let the person who gave you the address know. The results already saved are safe.';
  async function call(path, {method = 'GET', body, timeout = 15000} = {}) {
    const guard = new AbortController(), timer = setTimeout(() => guard.abort('timeout'), timeout);
    const readOnly = method === 'GET';
    if (readOnly) inflight.add(guard);
    let response;
    try {
      response = await fetch(path, {method, signal: guard.signal, cache: 'no-store',
        headers: body ? {'content-type': 'application/json'} : undefined, body: body ? JSON.stringify(body) : undefined});
    } catch (e) {
      if (guard.signal.reason === 'stale') { const s = new ApiError('stale', 0, 'stale'); throw s; }
      throw new ApiError(guard.signal.aborted
        ? `DÉCLIC is taking too long to answer. ${HERE ? 'Check that it’s still open' : 'Check your connection'}, then try again.`
        : SILENT, 0, 'network');
    } finally { clearTimeout(timer); inflight.delete(guard); }
    const data = await response.json().catch(() => null);
    if (!HERE && !data && (response.status === 502 || response.status === 504 || response.status >= 520)) throw new ApiError(SILENT, response.status, 'network');   // le tunnel répond, pas DÉCLIC
    if (!response.ok) {
      let detail = data && data.detail, code = null;
      if (Array.isArray(detail)) detail = 'Request refused: ' + detail.map(d => d.msg).join('; ');
      else if (detail && typeof detail === 'object') { code = detail.code || null; detail = detail.detail || 'Request refused.'; }
      const error = new ApiError(detail || `DÉCLIC ran into a problem (error ${response.status}). Try again in a moment.`, response.status, response.status >= 500 ? 'server' : 'request');
      error.code = code;
      throw error;
    }
    return data;
  }
  const enc = encodeURIComponent;
  const api = {
    catalog: () => call('/api/learn/catalog'),
    learners: () => call('/api/learn/learners'),
    learner: id => call(`/api/learn/learners/${enc(id)}`),
    createLearner: name => call('/api/learn/learners', {method: 'POST', body: {name, instrument: 'aucun'}}),
    deleteLearner: id => call(`/api/learn/learners/${enc(id)}`, {method: 'DELETE'}),
    startSession: (id, body) => call(`/api/learn/learners/${enc(id)}/sessions`, {method: 'POST', body}),
    session: sid => call(`/api/learn/sessions/${enc(sid)}`),
    next: sid => call(`/api/learn/sessions/${enc(sid)}/next`, {method: 'POST'}),
    answer: (iid, body) => call(`/api/learn/items/${enc(iid)}/answer`, {method: 'POST', body}),
    finish: sid => call(`/api/learn/sessions/${enc(sid)}/finish`, {method: 'POST'}),
    summary: sid => call(`/api/learn/sessions/${enc(sid)}/summary`),
    progress: id => call(`/api/learn/learners/${enc(id)}/progress`),
    timeline: id => call(`/api/learn/learners/${enc(id)}/timeline`),
    neural: id => call(`/api/learn/learners/${enc(id)}/neural`),
    exportUrl: id => `/api/learn/learners/${enc(id)}/export`,
    coordinationStatus: () => call('/api/coordination/status'),
    takes: id => call(`/api/coordination/learners/${enc(id)}/analyses`),
    take: (id, aid) => call(`/api/coordination/learners/${enc(id)}/analyses/${enc(aid)}`),
    readScore: body => call('/api/coordination/reference', {method: 'POST', body, timeout: 30000}),
    analyseTake: (body, token) => call('/api/coordination/analyses' + (token ? `?suivi=${token}` : ''), {method: 'POST', body, timeout: 180000}),
    deleteTake: (id, aid) => call(`/api/coordination/learners/${enc(id)}/analyses/${enc(aid)}`, {method: 'DELETE'}),
  };

  // ---------------------------------------------------------------- Formats (tutoiement partout)
  const num = (v, d = 1) => v == null ? '—' : Number(v).toLocaleString('en-US', {maximumFractionDigits: d});
  const pct = v => v == null ? '—' : `${Math.round(v * 100)}%`;
  function ago(iso) {
    if (!iso) return 'never';
    const then = new Date(iso), now = new Date(), hours = (now - then) / 3600000;
    // Jours comptés au calendrier local, comme partout dans l’interface : « hier » désigne la veille.
    const noon = d => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
    const days = Math.round((noon(now) - noon(then)) / 86400000);
    if (hours < 1) return 'a few minutes ago';
    if (days < 1) return `${Math.max(1, Math.round(hours))} h ago`;
    if (days === 1) return 'yesterday';
    if (days < 60) return `${days} days ago`;
    return `${Math.round(days / 30)} months ago`;
  }
  const date = iso => iso ? new Date(iso).toLocaleDateString('en-US', {day: 'numeric', month: 'long', year: 'numeric'}) : '—';
  const dateShort = iso => iso ? new Date(iso).toLocaleDateString('en-US', {day: 'numeric', month: 'short'}) : '—';
  const dateTime = iso => iso ? new Date(iso).toLocaleString('en-US', {weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}) : '—';
  const KIND = {evaluation: 'First check-up', seance: 'Today’s lesson', ciblee: 'Chosen exercise'};
  const STATUS = {active: 'in progress', terminee: 'finished', interrompue: 'stopped'};
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const SKILL = {hauteur: 'Hear high and low', intervalles: 'Measure the gap between two notes', accords: 'Recognize a chord', memoire: 'Remember a melody', reproduction: 'Play back what you hear',
    pulsation: 'Keep the tempo', rythme: 'Recognize a rhythm', lecture: 'Read notes', tonalite: 'Feel the end of a phrase'};
  // Pictogramme par type d'interaction réelle de l'exercice.
  const GLYPH = {'hauteur-comparaison': 'ear', 'hauteur-seuil': 'ear', intervalles: 'ear', accords: 'ear', melodies: 'ear', echo: 'keys', pulsation: 'tap',
    rythmes: 'rhythm', 'rythme-echo': 'tap', lecture: 'staff', degres: 'ear', cadences: 'ear'};
  // Phrases d'accroche pour la bibliothèque (le catalogue serveur donne l'objectif détaillé).
  const TITLES = {'hauteur-comparaison': 'Higher or lower?', 'hauteur-seuil': 'Sharp ear', intervalles: 'How far apart are these two notes?', accords: 'What color is this chord?',
    melodies: 'Same melody, or not?', echo: 'Play back what you hear', pulsation: 'Keep the tempo', rythmes: 'Same rhythm, or not?',
    'rythme-echo': 'Tap the rhythm', lecture: 'What note is this?', degres: 'Where does it sit in the scale?', cadences: 'Is the phrase finished?'};
  const titleOf = id => TITLES[id] || id;
  const MASTERY_LABEL = {maitrise: 'passed', a_consolider: 'to review', en_cours: 'in progress', non_commence: 'coming up', mesure: 'test'};

  // Pourquoi cet exercice maintenant : la règle du serveur, dite en une phrase simple.
  function reasonFr(block) {
    const r = block.reason || '';
    let m;
    if ((m = r.match(/^Level \d+ in progress: (\d+)\/(\d+) passed recently/))) return +m[1] === 0 ? 'Not found yet: let’s try again, no rush.' : +m[1] === +m[2] ? 'You’re almost there: everything was right last time.' : `Keep going: ${m[1]} right answer${+m[1] === 1 ? '' : 's'} out of ${m[2]} so far.`;
    if (/^Next step on your path/.test(r)) return /New exercise/.test(r) ? 'New for you.' : 'You cleared the last step, here’s the next one.';
    if (/^Consolidation/.test(r)) return 'Let’s go back a little to start again on firmer ground.';
    if ((m = r.match(/not reviewed for (\d+) day/))) return `A quick review: you haven’t played it for ${m[1]} day${+m[1] === 1 ? '' : 's'}.`;
    if (/^Chosen/.test(r)) return 'You chose it yourself.';
    return 'To find out where you’re starting from.';
  }
  // Tutoiement des rares textes produits par le serveur (consignes, retours, erreurs). L'affichage seul change : les clés
  // stockées (par ex. « tempo trop rapide (vous pressez) ») ne sont jamais modifiées.
  const TU = [[/ · /g, ', ']];
  const tu = str => TU.reduce((a, [re, to]) => a.replace(re, to), str == null ? '' : String(str));
  // Les erreurs notées par le serveur, dites simplement.
  const ERRORS = {};
  function simple(key) {
    let m;
    if (ERRORS[key]) return ERRORS[key];
    if ((m = String(key).match(/^(.+) taken for (.+)$/))) return `You answer “${m[2].toLowerCase()}” when it was “${m[1].toLowerCase()}”`;
    if ((m = String(key).match(/^(.+) read as (.+)$/))) return `You read “${m[2]}” when it’s “${m[1]}”`;
    if ((m = String(key).match(/^mistake on note (\d+)$/))) return `Note ${m[1]} slips away from you`;
    return tu(key);
  }
  // Explications produites par le serveur pour les analyses de coordination, reformulées pour l'apprenant
  // (affichage seul : le serveur, ses rapports stockés et le Laboratoire gardent leurs termes techniques).
  const PLAIN = [];
  const plain = str => PLAIN.reduce((a, [re, to]) => a.replace(re, to), tu(str));
  const minutes = plan => Math.max(3, Math.round(plan.reduce((a, b) => a + (b.count || 0), 0) * 0.7 / 5) * 5 || 5);

  // ---------------------------------------------------------------- Profil actif
  const KEY = 'declic-learner';
  const state = {id: null, list: [], gen: 0, learner: null};
  const store = {
    get() { try { return localStorage.getItem(KEY); } catch (e) { return null; } },
    set(id) { try { localStorage.setItem(KEY, id); } catch (e) { /* mode privé : la liste du serveur reste utilisable */ } },
    clear() { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } },
  };
  // Profils de test/démonstration reconnus à leur nom (heuristique affichée comme telle) : séparés, jamais supprimés.
  const activity = l => l.simulated ? 'Profile' : l.protected && !l.opened ? 'Protected by a code' : l.last_activity ? `${plural(l.answers, 'answer', 'answers')} · last active ${ago(l.last_activity)}` : 'No activity yet';
  const isTest = l => /(^|[\s_\-\[(])(test|tests|e2e|simul\w*|tmp|jetable)([\s_\-\])\d]|$)/i.test(l.name || '');
  async function resolveProfile() {
    const list = (await api.learners()).learners;
    const real = list.filter(l => !isTest(l) && !l.simulated);      // un profil simulé ne s'ouvre jamais tout seul
    const remembered = store.get();
    if (remembered && list.some(l => l.id === remembered)) return {id: remembered, list};
    if (remembered) store.clear();
    if (real.length === 1) { store.set(real[0].id); return {id: real[0].id, list}; }
    return {id: null, list};
  }

  // ---------------------------------------------------------------- Dialogues, toasts, problèmes
  function toast(message) {
    document.querySelectorAll('.toast').forEach(t => t.remove());
    const t = h('div', {class: 'toast', role: 'status', text: message}); document.body.append(t);
    setTimeout(() => t.remove(), 4200);
  }
  function confirmDialog({title, body, confirm = 'Confirm', cancel = 'Cancel', danger = false, typed = null}) {
    return new Promise(resolve => {
      const input = typed ? h('input', {class: 'input', type: 'text', id: 'typed', autocomplete: 'off', 'aria-describedby': 'typed-help'}) : null;
      const ok = h('button', {type: 'button', class: `btn ${danger ? 'btn-danger' : 'btn-primary'}`, text: confirm, disabled: typed ? true : null});
      const dlg = h('dialog', {class: 'dlg', 'aria-labelledby': 'dlg-title'},
        h('h2', {id: 'dlg-title', text: title}), ...[].concat(body).map(b => typeof b === 'string' ? h('p', {text: b}) : b),
        typed ? h('div', {class: 'field', style: 'margin-top:16px'}, h('label', {for: 'typed', text: `To confirm, type “${typed}”`}), input, h('p', {class: 'hint', id: 'typed-help', text: 'This can’t be undone.'})) : null,
        h('div', {class: 'actions'}, h('button', {type: 'button', class: 'btn btn-quiet', text: cancel, onclick: () => close(false)}), ok));
      function close(v) { dlg.close(); dlg.remove(); resolve(v); }
      ok.addEventListener('click', () => close(true));
      if (input) input.addEventListener('input', () => { ok.disabled = input.value.trim() !== typed; });
      dlg.addEventListener('cancel', e => { e.preventDefault(); close(false); });
      document.body.append(dlg); dlg.showModal();
      (input || dlg.querySelector('.btn-quiet')).focus();
    });
  }
  function problem(container, error, retry) {
    container.replaceChildren(h('div', {class: 'problem', role: 'alert'},
      h('h2', {text: error.kind === 'network' ? 'DÉCLIC isn’t responding' : 'Something went wrong'}),
      h('p', {text: error.message}),
      retry ? h('button', {type: 'button', class: 'btn btn-primary', onclick: retry, text: 'Try again'}) : null));
  }
  const skeleton = () => h('div', {class: 'skeleton', role: 'status', 'aria-label': 'Loading'}, h('i'), h('i'), h('i'));

  // ---------------------------------------------------------------- Thème (posé par theme.js avant le premier rendu)
  const THEMES = [['system', 'System', 'auto'], ['light', 'Light', 'sun'], ['dark', 'Dark', 'moon']];
  function themeChoice() {
    const T = root.DSTheme;
    if (!T) return null;
    return h('div', {class: 'theme-choice', role: 'group', 'aria-label': 'Appearance'},
      THEMES.map(([value, label, ic]) => h('button', {type: 'button', 'data-theme-value': value, 'aria-pressed': String(T.pref() === value), onclick: () => T.set(value)}, icon(ic), label)));
  }
  function syncThemeControls() {
    const T = root.DSTheme;
    for (const b of document.querySelectorAll('[data-theme-value]')) b.setAttribute('aria-pressed', String(b.getAttribute('data-theme-value') === T.pref()));
    const quick = document.getElementById('theme-btn');
    if (!quick) return;
    const dark = T.current() === 'dark', label = dark ? 'Switch to light theme' : 'Switch to dark theme';
    quick.replaceChildren(icon(dark ? 'sun' : 'moon'));
    quick.setAttribute('aria-label', label);
    quick.setAttribute('title', label);
  }
  if (root.DSTheme) root.DSTheme.subscribe(syncThemeControls);

  // ---------------------------------------------------------------- Coque : barre, navigation, profil
  const NAV = [['home', 'Home', '/web/aujourdhui.html', 'today'], ['practice', 'Practice', '/web/pratiquer.html', 'ear'], ['play', 'Pieces', '/web/jouer.html', 'keys'],
    ['workshop', 'Studio', '/web/atelier.html', 'staff'], ['prediction', 'Prediction', '/web/prediction.html', 'foresee'], ['progress', 'Progress', '/web/progression.html', 'progress']];
  // La page des modèles appartient au laboratoire : elle garde sa navigation, pas celle de l'élève.
  const LAB = [['l1', 'Overview', '/web/labo.html', 'today'], ['labo', 'Models', '/web/modeles.html', 'progress'], ['l6', 'Prediction', '/web/conseil.html', 'foresee'], ['l2', 'O08 replay', '/web/living.html', 'rhythm'], ['l3', 'Multimodal', '/web/multimodal.html', 'staff'], ['l4', 'Simulation', '/web/simulation.html', 'group'], ['l5', 'Over time', '/web/temporal.html', 'rhythm']];
  const link = page => ([key, label, href, ic]) => h('a', {href, class: 'nav-top', 'aria-current': key === page ? 'page' : null}, icon(ic), h('span', {text: label}));
  let main = null, cfg = null, menuOpen = null;

  /* Une langue à la fois : l'autre version de la page est servie en entier (axis7/langue.py), le choix est gardé un an. */
  const LANGUE = document.documentElement.lang === 'en' ? 'en' : 'fr';
  function setLanguage(to) {
    document.cookie = `declic_langue=${to};path=/;max-age=31536000;samesite=strict${location.protocol === 'https:' ? ';secure' : ''}`;
    location.reload();
  }
  function languageChoice(where) {
    return h('div', {class: `lang-choice${where ? ` ${where}` : ''}`, role: 'group', 'aria-label': 'Language', translate: 'no'},
      [['fr', 'FR', 'Français'], ['en', 'EN', 'English']].map(([code, short, name]) => h('button', {type: 'button', lang: code, 'aria-pressed': String(LANGUE === code), 'aria-label': name, title: name, onclick: () => LANGUE !== code && setLanguage(code)}, short)));
  }
  function buildBar(page, immersive) {
    const lab = LAB.some(x => x[0] === page);
    const nav = h('nav', {class: 'main-nav', 'aria-label': 'Main navigation'},
      (lab ? LAB : NAV).map(link(page)));
    const profileBtn = h('button', {type: 'button', class: 'profile-btn', id: 'profile-btn', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', onclick: toggleMenu},
      h('span', {class: 'avatar', id: 'avatar', 'aria-hidden': 'true', text: '?'}), h('span', {class: 'pname', id: 'pname', text: 'Profile'}), h('span', {class: 'sr-only', text: ', profile and settings'}), icon('down'));
    const bar = h('header', {class: 'app-bar'}, h('div', {class: 'app-bar-in'},
      h('a', {class: 'wordmark', href: lab ? '/web/labo.html' : '/web/aujourdhui.html', 'aria-label': lab ? 'DÉCLIC, laboratory' : 'DÉCLIC, home', translate: 'no'}, 'DÉCLIC'),
      immersive ? null : nav,
      h('div', {class: 'bar-end'}, languageChoice(),
        root.DSTheme ? h('button', {type: 'button', class: 'icon-btn', id: 'theme-btn', onclick: () => root.DSTheme.set(root.DSTheme.current() === 'dark' ? 'light' : 'dark')}) : null, profileBtn)));
    const bottom = h('nav', {class: 'bottom-nav', 'aria-label': 'Main navigation (mobile)'},
      (lab ? LAB.slice(0, 5) : NAV).map(link(page)));
    return {bar, bottom};
  }
  function updateProfileButton() {
    const cur = state.list.find(l => l.id === state.id);
    const name = cur ? cur.name : null;
    const av = document.getElementById('avatar'), pn = document.getElementById('pname');
    if (av) av.textContent = name ? name.trim().charAt(0).toUpperCase() : '?';
    if (pn) pn.textContent = name || 'Choose a profile';
  }
  function closeMenu(returnFocus = true) {
    if (!menuOpen) return;
    menuOpen.pop.remove(); menuOpen.back.remove(); document.removeEventListener('keydown', menuOpen.onKey);
    const btn = document.getElementById('profile-btn'); btn.setAttribute('aria-expanded', 'false'); if (returnFocus) btn.focus();
    menuOpen = null;
  }
  function toggleMenu() { if (menuOpen) return closeMenu(); openMenu(); }
  function openMenu() {
    const btn = document.getElementById('profile-btn'); btn.setAttribute('aria-expanded', 'true');
    const cur = state.list.find(l => l.id === state.id);
    const real = state.list.filter(l => !isTest(l) && !l.simulated), sims = state.list.filter(l => l.simulated && l.id !== state.id), tests = state.list.filter(isTest);
    const item = l => h('button', {type: 'button', class: 'menu-item', 'aria-current': String(l.id === state.id), onclick: () => { closeMenu(false); switchProfile(l.id); }},
      h('span', {class: 'avatar', text: l.name.trim().charAt(0).toUpperCase()}), h('span', {}, l.name, h('small', {text: activity(l)})));
    const pop = h('div', {class: 'popover', role: 'dialog', 'aria-label': 'Profile and settings'},
      cur ? h('div', {}, h('h3', {text: 'Active profile'}), item(cur)) : h('p', {class: 'hint', style: 'padding:12px'}, 'No active profile yet.'),
      real.filter(l => l.id !== state.id).length ? h('div', {}, h('h3', {text: 'Switch profile'}), real.filter(l => l.id !== state.id).map(item)) : null,
      sims.length ? h('div', {}, h('h3', {text: 'Try as someone else'}), sims.map(item)) : null,
      tests.length ? h('details', {class: 'more', style: 'padding:0 12px'}, h('summary', {text: `Test profiles (${tests.length})`}),
        h('div', {class: 'more-body'}, h('p', {class: 'hint', text: 'Listed here because of their names. They have not been deleted.'}), tests.map(item))) : null,
      h('div', {class: 'menu-sep'}),
      h('button', {type: 'button', class: 'menu-item', onclick: () => { closeMenu(false); newProfileDialog(); }}, icon('plus'), 'Create a profile'),
      h('button', {type: 'button', class: 'menu-item', onclick: () => { closeMenu(false); guest(); }}, icon('group'), h('span', {}, 'Let someone try it', h('small', {text: 'Opens a guest profile, separate from yours'}))),
      h('a', {class: 'menu-item', href: '/web/profil.html'}, icon('user'), h('span', {}, 'Settings and data', h('small', {text: 'Export or delete this profile'}))),
      root.DSTheme ? h('div', {}, h('h3', {text: 'Appearance'}), themeChoice()) : null,
      h('div', {class: 'lang-row'}, h('h3', {text: 'Language'}), languageChoice()));
    const back = h('div', {class: 'backdrop', onclick: () => closeMenu()});
    const onKey = e => {
      if (e.key === 'Escape') { e.preventDefault(); closeMenu(); }
      else if (e.key === 'Tab') { // piège de focus simple
        const f = [...pop.querySelectorAll('button, a[href], summary')].filter(x => !x.closest('details:not([open])') || x.tagName === 'SUMMARY');
        if (!f.length) return; const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.append(back); btn.parentElement.append(pop);
    menuOpen = {pop, back, onKey};
    (pop.querySelector('.menu-item') || pop).focus();
  }

  function newProfileDialog() {
    const input = h('input', {class: 'input', type: 'text', id: 'np-name', maxlength: '40', autocomplete: 'nickname', required: true});
    const error = h('p', {class: 'form-error', role: 'alert'}), code = h('input', {class: 'input', type: 'password', id: 'np-code', inputmode: 'numeric', maxlength: '12', autocomplete: 'new-password'}), yes = h('input', {type: 'checkbox', id: 'np-yes'});
    const dlg = h('dialog', {class: 'dlg', 'aria-labelledby': 'np-title'},
      h('form', {method: 'dialog', onsubmit: async e => {
        e.preventDefault();
        const name = input.value.trim();
        if (!name) { error.textContent = 'Enter a first name or a nickname.'; input.focus(); return; }
        if (code.value && !/^[0-9A-Za-z]{4,12}$/.test(code.value)) { error.textContent = 'The code is 4 to 12 digits or letters.'; code.focus(); return; }
        if (!yes.checked) { error.textContent = 'Tick the box if you agree. Otherwise DÉCLIC can’t keep your progress.'; yes.focus(); return; }
        try { const created = await api.createLearner(name); await call(`/api/identite/${enc(created.id)}/accord`, {method: 'POST', body: {accept: true, usage: 'profil'}}); if (code.value) await call(`/api/identite/${enc(created.id)}/code`, {method: 'POST', body: {code: code.value}});
          dlg.close(); dlg.remove(); await activate(created.id, true); toast(`Profile “${name}” created.`); }
        catch (err) { error.textContent = err.message; }
      }},
        h('h2', {id: 'np-title', text: 'Create a profile'}),
        h('div', {class: 'field'}, h('label', {for: 'np-name', text: 'Your first name or a nickname'}), input,
          h('p', {class: 'hint', text: 'A first name is enough. It’s not an account: there’s no password.'})),
        h('div', {class: 'field', style: 'margin-top:16px'}, h('label', {for: 'np-code', text: 'A personal code, if you like'}), code, h('p', {class: 'hint', text: 'It stops anyone else from opening your profile. It also confirms it’s you when you play with others.'})),
        h('label', {class: 'agree', style: 'margin-top:18px'}, yes, h('span', {text: 'I agree that DÉCLIC keeps my answers and measurements on the computer that runs it, to adapt my exercises and predict my success. I can download or erase everything.'})),
        error,
        h('div', {class: 'actions'}, h('button', {type: 'button', class: 'btn btn-quiet', text: 'Cancel', onclick: () => { dlg.close(); dlg.remove(); }}), h('button', {type: 'submit', class: 'btn btn-primary', text: 'Create and start'}))));
    document.body.append(dlg); dlg.showModal(); input.focus();
  }

  // Faire essayer à quelqu'un : un profil neuf en un geste, sans toucher aux progrès de personne.
  async function guest() {
    const used = new Set(state.list.map(l => l.name)); let k = 1; while (used.has(k > 1 ? `Guest ${k}` : 'Guest')) k++;
    const name = k > 1 ? `Guest ${k}` : 'Guest';
    if (!await confirmDialog({title: 'Open a guest profile?', body: ['Your answers stay on the computer running DÉCLIC. They’re used to adapt the exercises.', 'You can delete this profile whenever you like in “My profile”.'], confirm: 'I agree, let’s try it'})) return;
    try { const made = await api.createLearner(name); await call(`/api/identite/${enc(made.id)}/accord`, {method: 'POST', body: {accept: true, usage: 'profil'}}); toast(`Profile “${name}” opened. Your own progress stays untouched.`); await activate(made.id, true); } catch (e) { toast(e.message); }
  }
  // Un profil protégé s'ouvre avec son code ; les autres s'ouvrent comme avant. people.js est chargé au besoin.
  function people() {
    return DS.people ? Promise.resolve(DS.people) : new Promise((ok, no) => { const s = h('script', {src: '/web/en/ds/people.js'}); s.onload = () => ok(DS.people); s.onerror = () => no(Error('The page couldn’t load the rest. Please reload it.')); document.head.append(s); });
  }
  async function entry(l) { if (!l || !l.protected || l.opened) return true; const done = await (await people()).unlock(l); if (done) l.opened = true; return Boolean(done); }
  const openProfile = async id => { if (await entry(state.list.find(l => l.id === id))) await activate(id, false); };
  // Changement de profil : l'écran est vidé AVANT toute requête, les requêtes en lecture en cours sont annulées,
  // et chaque réponse tardive est ignorée (compteur de génération).
  async function activate(id, isNew) {
    store.set(id);
    for (const c of inflight) c.abort('stale');
    state.gen++;
    if (isNew && cfg && cfg.page !== 'today') { location.assign('/web/aujourdhui.html'); return; }
    await run();
  }
  async function switchProfile(id) {
    if (id === state.id) return;
    const cur = state.list.find(l => l.id === id);
    if (!await entry(cur)) return;
    await activate(id, false);
    toast(`Active profile: ${cur ? cur.name : '…'}`);
  }

  function noProfileView(list) {
    const real = list.filter(l => !isTest(l) && !l.simulated), sims = list.filter(l => l.simulated), tests = list.filter(isTest);
    return h('div', {class: 'page page-narrow'}, h('section', {class: 'stack'},
      h('h1', {text: list.length ? 'Choose your profile' : 'Create your profile'}),
      h('p', {text: 'Your profile keeps your progress from one day to the next.'}),
      real.length ? h('div', {class: 'panel divide'}, real.map(l => h('div', {class: 'row'}, h('div', {class: 'row-main'}, h('h3', {text: l.name}), h('p', {text: activity(l)})),
        h('button', {type: 'button', class: 'btn btn-primary', text: 'Open', onclick: () => openProfile(l.id)})))) : null,
      h('div', {}, h('button', {type: 'button', class: 'btn btn-secondary', onclick: newProfileDialog}, icon('plus'), 'Create a profile')),
      sims.length ? h('div', {class: 'stack'}, h('h2', {text: 'Try as someone else'}), h('p', {text: 'Three profiles, each with a long history.'}), h('div', {class: 'cluster'}, sims.map(l => h('button', {type: 'button', class: 'btn', text: l.name, onclick: () => openProfile(l.id)})))) : null,
      tests.length ? h('details', {class: 'more'}, h('summary', {text: `Test profiles (${tests.length})`}), h('div', {class: 'more-body'}, tests.map(l => h('button', {type: 'button', class: 'btn btn-quiet', text: l.name, onclick: () => activate(l.id, false)})))) : null));
  }

  // Un profil protégé reste fermé tant que le bon code n'est pas entré : rien de lui n'est demandé au serveur avant.
  function lockedView(l) {
    const others = state.list.filter(x => x.id !== l.id && !isTest(x) && !x.simulated);
    return h('div', {class: 'page page-narrow'}, h('section', {class: 'stack'}, h('h1', {text: `Is that really you, ${l.name}?`}), h('p', {text: 'This profile is protected by a code. Enter it to get back to your progress.'}),
      h('div', {class: 'cluster'}, h('button', {type: 'button', class: 'btn btn-primary btn-big', text: 'Enter my code', onclick: () => openProfile(l.id)}), others.slice(0, 3).map(x => h('button', {type: 'button', class: 'btn btn-big', text: `I’m ${x.name}`, onclick: () => openProfile(x.id)})))));
  }

  // ---------------------------------------------------------------- Cycle de page
  async function run() {
    const gen = ++state.gen;
    closeMenu(false);
    main.replaceChildren(skeleton());               // jamais d'anciennes données sous un nouveau contexte
    try {
      const {id, list} = await resolveProfile();
      if (gen !== state.gen) return;
      state.id = id; state.list = list; updateProfileButton();
      DS.learnerId = id;
      const ctx = {id, list, gen, stale: () => gen !== state.gen, learner: id ? list.find(l => l.id === id) : null};
      if (!id && cfg.needsProfile) { main.replaceChildren(noProfileView(list)); return; }
      if (ctx.learner && ctx.learner.protected && !ctx.learner.opened) { main.replaceChildren(lockedView(ctx.learner)); return; }
      const out = await cfg.load(ctx);
      if (ctx.stale()) return;
      main.replaceChildren(...[].concat(out).filter(Boolean));
      document.title = `${cfg.title} · DÉCLIC`;
      if (cfg.afterRender) cfg.afterRender(ctx);
    } catch (e) {
      if (e.kind === 'stale' || gen !== state.gen) return;
      problem(main, e, run);
    }
    DS.booted = true;
  }

  function boot(config) {
    cfg = config;
    document.body.dataset.page = cfg.page;
    if (cfg.immersive) document.body.classList.add('is-session');
    const {bar, bottom} = buildBar(cfg.page, cfg.immersive);
    main = h('main', {id: 'main', tabindex: '-1', class: cfg.wide ? '' : ''});
    document.body.prepend(h('a', {class: 'skip', href: '#main', text: 'Skip to content'}), bar);
    document.body.append(main);
    if (cfg.footer !== false) document.body.append(h('footer', {class: 'foot'}, h('div', {class: 'foot-in'},
      h('p', {text: 'DÉCLIC, learn music with or without an instrument.'}),
      h('nav', {class: 'cluster', 'aria-label': 'Useful links'}, h('a', {href: '/web/guide.html', text: 'How it works'}), h('a', {href: '/web/profil.html', text: 'My profile'})))));
    document.body.append(bottom);
    if (root.DSTheme) syncThemeControls();
    // Autre onglet : le profil actif a changé → on recharge sous la bonne identité (jamais de mélange).
    window.addEventListener('storage', e => {
      if (e.key !== KEY) return;
      if (cfg.immersive) { if (cfg.onForeignProfile) cfg.onForeignProfile(); return; }
      for (const c of inflight) c.abort('stale');
      run();
    });
    run();
  }

  Object.assign(DS, {plain, h, svg, svgText, icon, api, call, ApiError, fmt: {num, pct, ago, date, dateShort, dateTime, KIND, STATUS, plural}, SKILL, GLYPH, TITLES, titleOf, MASTERY_LABEL,
    reasonFr, tu, simple, minutes, store, isTest, boot, reload: () => run(), activate, toast, confirmDialog, problem, skeleton, newProfileDialog, guest,
    state, openProfile, noProfileView, resolveProfile, updateProfileButton, themeChoice});
})(window);
