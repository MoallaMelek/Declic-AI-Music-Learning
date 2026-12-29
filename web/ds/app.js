'use strict';
/* DÉCLIC · noyau de l'espace apprenant : DOM sûr, API, profil actif, coque de navigation, libellés.
   Une seule source pour toutes les pages apprenant. Aucune donnée n'est jamais injectée en HTML brut. */
(function (root) {
  const DS = root.DS = root.DS || {};

  // ---------------------------------------------------------------- DOM
  // Typographie française : pas de « ? » ou de « : » seul au début d’une ligne.
  const fr = s => String(s).replace(/ ([?!;:»%])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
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
  const SILENT = HERE ? 'DÉCLIC ne répond pas. Relance DÉCLIC sur l’ordinateur, puis réessaie : tes résultats déjà enregistrés sont conservés.'
    : 'La connexion avec DÉCLIC est coupée. Vérifie ton internet, puis réessaie. Si ça continue, l’ordinateur qui fait tourner DÉCLIC est sans doute éteint : préviens la personne qui t’a donné l’adresse. Tes résultats déjà enregistrés sont conservés.';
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
        ? `DÉCLIC met trop de temps à répondre. ${HERE ? 'Vérifie qu’il est toujours ouvert' : 'Vérifie ta connexion'}, puis réessaie.`
        : SILENT, 0, 'network');
    } finally { clearTimeout(timer); inflight.delete(guard); }
    const data = await response.json().catch(() => null);
    if (!HERE && !data && (response.status === 502 || response.status === 504 || response.status >= 520)) throw new ApiError(SILENT, response.status, 'network');   // le tunnel répond, pas DÉCLIC
    if (!response.ok) {
      let detail = data && data.detail, code = null;
      if (Array.isArray(detail)) detail = 'Requête refusée : ' + detail.map(d => d.msg).join(' ; ');
      else if (detail && typeof detail === 'object') { code = detail.code || null; detail = detail.detail || 'Requête refusée.'; }
      const error = new ApiError(detail || `DÉCLIC a rencontré un problème (erreur ${response.status}). Réessaie dans un instant.`, response.status, response.status >= 500 ? 'server' : 'request');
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
  const num = (v, d = 1) => v == null ? '—' : Number(v).toLocaleString('fr-FR', {maximumFractionDigits: d});
  const pct = v => v == null ? '—' : `${Math.round(v * 100)} %`;
  function ago(iso) {
    if (!iso) return 'jamais';
    const then = new Date(iso), now = new Date(), hours = (now - then) / 3600000;
    // Jours comptés au calendrier local, comme partout dans l’interface : « hier » désigne la veille.
    const noon = d => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
    const days = Math.round((noon(now) - noon(then)) / 86400000);
    if (hours < 1) return 'il y a quelques minutes';
    if (days < 1) return `il y a ${Math.max(1, Math.round(hours))} h`;
    if (days === 1) return 'hier';
    if (days < 60) return `il y a ${days} jours`;
    return `il y a ${Math.round(days / 30)} mois`;
  }
  const date = iso => iso ? new Date(iso).toLocaleDateString('fr-FR', {day: 'numeric', month: 'long', year: 'numeric'}) : '—';
  const dateShort = iso => iso ? new Date(iso).toLocaleDateString('fr-FR', {day: 'numeric', month: 'short'}) : '—';
  const dateTime = iso => iso ? new Date(iso).toLocaleString('fr-FR', {weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}) : '—';
  const KIND = {evaluation: 'Premier bilan', seance: 'Leçon du jour', ciblee: 'Exercice choisi'};
  const STATUS = {active: 'en cours', terminee: 'terminée', interrompue: 'interrompue'};
  const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
  const SKILL = {hauteur: 'Entendre l’aigu et le grave', intervalles: 'Mesurer l’écart entre deux notes', accords: 'Reconnaître un accord', memoire: 'Retenir une mélodie', reproduction: 'Rejouer ce que tu entends',
    pulsation: 'Garder le tempo', rythme: 'Reconnaître un rythme', lecture: 'Lire les notes', tonalite: 'Sentir la fin d’une phrase'};
  // Pictogramme par type d'interaction réelle de l'exercice.
  const GLYPH = {'hauteur-comparaison': 'ear', 'hauteur-seuil': 'ear', intervalles: 'ear', accords: 'ear', melodies: 'ear', echo: 'keys', pulsation: 'tap',
    rythmes: 'rhythm', 'rythme-echo': 'tap', lecture: 'staff', degres: 'ear', cadences: 'ear'};
  // Phrases d'accroche pour la bibliothèque (le catalogue serveur donne l'objectif détaillé).
  const TITLES = {'hauteur-comparaison': 'Plus aigu ou plus grave ?', 'hauteur-seuil': 'Finesse d’oreille', intervalles: 'Quelle distance entre deux notes ?', accords: 'Quelle couleur a cet accord ?',
    melodies: 'Même mélodie, ou pas ?', echo: 'Rejoue ce que tu entends', pulsation: 'Garde le tempo', rythmes: 'Même rythme, ou pas ?',
    'rythme-echo': 'Tape le rythme', lecture: 'Quelle est cette note ?', degres: 'Quelle place dans la gamme ?', cadences: 'La phrase est-elle finie ?'};
  const titleOf = id => TITLES[id] || id;
  const MASTERY_LABEL = {maitrise: 'réussie', a_consolider: 'à revoir', en_cours: 'en cours', non_commence: 'à venir', mesure: 'test'};

  // Pourquoi cet exercice maintenant : la règle du serveur, dite en une phrase simple.
  function reasonFr(block) {
    const r = block.reason || '';
    let m;
    if ((m = r.match(/^Niveau \d+ en cours : (\d+)\/(\d+) réussis récemment/))) return +m[1] === 0 ? 'Pas encore trouvé : on réessaie tranquillement.' : +m[1] === +m[2] ? 'Tu y es presque : tout était juste la dernière fois.' : `Continue : ${m[1]} bonne${+m[1] > 1 ? 's' : ''} réponse${+m[1] > 1 ? 's' : ''} sur ${m[2]} pour l’instant.`;
    if (/^Prochaine étape du parcours/.test(r)) return /Nouvel exercice/.test(r) ? 'Nouveau pour toi.' : 'Tu as réussi l’étape d’avant, voici la suivante.';
    if (/^Consolidation/.test(r)) return 'On revient un peu en arrière pour repartir plus solide.';
    if ((m = r.match(/pas retravaillé depuis (\d+) jour/))) return `Petite révision : tu ne l’as pas joué depuis ${m[1]} jour${+m[1] > 1 ? 's' : ''}.`;
    if (/^Mesure choisie|^Exercice choisi/.test(r)) return 'C’est toi qui l’as choisi.';
    return 'Pour savoir d’où tu pars.';
  }
  // Tutoiement des rares textes produits par le serveur (consignes, retours, erreurs). L'affichage seul change : les clés
  // stockées (par ex. « tempo trop rapide (vous pressez) ») ne sont jamais modifiées.
  const TU = [[/^Quel est cet intervalle \?$/,'Quelle distance entre ces deux notes ?'],[/^Quel est le degré de la dernière note \?$/,'Quelle place a la dernière note dans la gamme ?'],[/ · /g,', '],[/Écoutez/g,'Écoute'],[/écoutez/g,'écoute'],[/Tapez/g,'Tape'],[/tapez/g,'tape'],[/Rejouez-la/g,'Rejoue-la'],[/Rejouez/g,'Rejoue'],[/Jouez/g,'Joue'],[/Essayez/g,'Essaie'],[/validez/g,'valide'],[/recommencez/g,'recommence'],[/continuez/g,'continue'],[/comparez/g,'compare'],[/associez/g,'associe'],[/commencez-vous/g,'commences-tu'],[/vous pressez/g, 'tu presses'], [/vous ralentissez/g, 'tu ralentis'], [/entendez-vous/g, 'entends-tu'], [/Cliquez/g, 'Clique'], [/cliquez/g, 'clique'], [/Choisissez/g, 'Choisis'],
    [/vous percevez/g, 'tu perçois'], [/votre réponse/g, 'ta réponse'], [/Votre réponse/g, 'Ta réponse'], [/vos réponses/g, 'tes réponses'], [/vos frappes/g, 'tes frappes'], [/Vos frappes/g, 'Tes frappes'],
    [/votre seuil/g, 'ton seuil'], [/Votre seuil/g, 'Ton seuil'], [/votre niveau/g, 'ton niveau'], [/vous/g, 'tu'], [/Vous/g, 'Tu'], [/votre/g, 'ton'], [/vos/g, 'tes'], [/Votre/g, 'Ton']];
  const tu = str => TU.reduce((a, [re, to]) => a.replace(re, to), str == null ? '' : String(str));
  // Les erreurs notées par le serveur, dites simplement.
  const ERRORS = {'nombre de notes': 'Il y a trop ou pas assez de notes', 'bonne forme, mauvaise octave': 'Les bonnes notes, mais trop hautes ou trop basses', 'nombre de frappes': 'Trop ou pas assez de frappes', 'frappes mal placées': 'Des frappes un peu trop tôt ou trop tard',
    'frappes irrégulières': 'Tes frappes ne sont pas encore régulières', 'arrêt prématuré': 'Tu t’arrêtes avant la fin', 'tempo trop rapide (vous pressez)': 'Tu accélères', 'tempo trop lent (vous ralentissez)': 'Tu ralentis'};
  function simple(key) {
    let m;
    if (ERRORS[key]) return ERRORS[key];
    if ((m = String(key).match(/^(.+) pris pour (.+)$/))) return `Tu réponds « ${m[2].toLowerCase()} » alors que c’était « ${m[1].toLowerCase()} »`;
    if ((m = String(key).match(/^(.+) lu comme (.+)$/))) return `Tu lis « ${m[2]} » alors que c’est « ${m[1]} »`;
    if ((m = String(key).match(/^erreur à la note (\d+)$/))) return `La note ${m[1]} t’échappe`;
    return tu(key);
  }
  // Explications produites par le serveur pour les analyses de coordination, reformulées pour l'apprenant
  // (affichage seul : le serveur, ses rapports stockés et le Laboratoire gardent leurs termes techniques).
  const PLAIN = [[/Le réseau n’a jamais entendu cet instrument/g, 'Cet instrument n’est pas pris en charge'],
    [/l’erreur du réseau/g, 'la marge d’erreur de la mesure'], [/marge d’erreur du réseau/g, 'marge d’erreur de la mesure'],
    [/(analyses?|réseau) GraphNet( du collègue)?/g, 'analyse de coordination'], [/du réseau/g, 'de l’analyse'], [/Le réseau/g, 'L’analyse'], [/le réseau/g, 'l’analyse'],
    [/ de la contribution OMR/g, ''], [/\s*\((MusicXML\/MIDI)\)/g, '']];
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
  const activity = l => l.simulated ? 'Profil' : l.protected && !l.opened ? 'Protégé par un code' : l.last_activity ? `${plural(l.answers, 'réponse', 'réponses')} · dernière activité ${ago(l.last_activity)}` : 'Pas encore d’activité';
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
  function confirmDialog({title, body, confirm = 'Confirmer', cancel = 'Annuler', danger = false, typed = null}) {
    return new Promise(resolve => {
      const input = typed ? h('input', {class: 'input', type: 'text', id: 'typed', autocomplete: 'off', 'aria-describedby': 'typed-help'}) : null;
      const ok = h('button', {type: 'button', class: `btn ${danger ? 'btn-danger' : 'btn-primary'}`, text: confirm, disabled: typed ? true : null});
      const dlg = h('dialog', {class: 'dlg', 'aria-labelledby': 'dlg-title'},
        h('h2', {id: 'dlg-title', text: title}), ...[].concat(body).map(b => typeof b === 'string' ? h('p', {text: b}) : b),
        typed ? h('div', {class: 'field', style: 'margin-top:16px'}, h('label', {for: 'typed', text: `Pour confirmer, écris « ${typed} »`}), input, h('p', {class: 'hint', id: 'typed-help', text: 'Cette action est définitive.'})) : null,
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
      h('h2', {text: error.kind === 'network' ? 'DÉCLIC ne répond pas' : 'Action impossible'}),
      h('p', {text: error.message}),
      retry ? h('button', {type: 'button', class: 'btn btn-primary', onclick: retry, text: 'Réessayer'}) : null));
  }
  const skeleton = () => h('div', {class: 'skeleton', role: 'status', 'aria-label': 'Chargement'}, h('i'), h('i'), h('i'));

  // ---------------------------------------------------------------- Thème (posé par theme.js avant le premier rendu)
  const THEMES = [['system', 'Système', 'auto'], ['light', 'Clair', 'sun'], ['dark', 'Sombre', 'moon']];
  function themeChoice() {
    const T = root.DSTheme;
    if (!T) return null;
    return h('div', {class: 'theme-choice', role: 'group', 'aria-label': 'Apparence'},
      THEMES.map(([value, label, ic]) => h('button', {type: 'button', 'data-theme-value': value, 'aria-pressed': String(T.pref() === value), onclick: () => T.set(value)}, icon(ic), label)));
  }
  function syncThemeControls() {
    const T = root.DSTheme;
    for (const b of document.querySelectorAll('[data-theme-value]')) b.setAttribute('aria-pressed', String(b.getAttribute('data-theme-value') === T.pref()));
    const quick = document.getElementById('theme-btn');
    if (!quick) return;
    const dark = T.current() === 'dark', label = dark ? 'Passer au thème clair' : 'Passer au thème sombre';
    quick.replaceChildren(icon(dark ? 'sun' : 'moon'));
    quick.setAttribute('aria-label', label);
    quick.setAttribute('title', label);
  }
  if (root.DSTheme) root.DSTheme.subscribe(syncThemeControls);

  // ---------------------------------------------------------------- Coque : barre, navigation, profil
  const NAV = [['home', 'Accueil', '/web/aujourdhui.html', 'today'], ['practice', 'S’entraîner', '/web/pratiquer.html', 'ear'], ['play', 'Morceaux', '/web/jouer.html', 'keys'],
    ['workshop', 'Atelier', '/web/atelier.html', 'staff'], ['prediction', 'Prédiction', '/web/prediction.html', 'foresee'], ['progress', 'Progrès', '/web/progression.html', 'progress']];
  // La page des modèles appartient au laboratoire : elle garde sa navigation, pas celle de l'élève.
  const LAB = [['l1', 'Vue d’ensemble', '/web/labo.html', 'today'], ['labo', 'Modèles', '/web/modeles.html', 'progress'], ['l6', 'Prédiction', '/web/conseil.html', 'foresee'], ['l2', 'Rejeu O08', '/web/living.html', 'rhythm'], ['l3', 'Multimodal', '/web/multimodal.html', 'staff'], ['l4', 'Simulation', '/web/simulation.html', 'group'], ['l5', 'Temporel', '/web/temporal.html', 'rhythm']];
  const link = page => ([key, label, href, ic]) => h('a', {href, class: 'nav-top', 'aria-current': key === page ? 'page' : null}, icon(ic), h('span', {text: label}));
  let main = null, cfg = null, menuOpen = null;

  /* Une langue à la fois : l'autre version de la page est servie en entier (axis7/langue.py), le choix est gardé un an. */
  const LANGUE = document.documentElement.lang === 'en' ? 'en' : 'fr';
  function setLanguage(to) {
    document.cookie = `declic_langue=${to};path=/;max-age=31536000;samesite=strict${location.protocol === 'https:' ? ';secure' : ''}`;
    location.reload();
  }
  function languageChoice(where) {
    return h('div', {class: `lang-choice${where ? ` ${where}` : ''}`, role: 'group', 'aria-label': 'Langue', translate: 'no'},
      [['fr', 'FR', 'Français'], ['en', 'EN', 'English']].map(([code, short, name]) => h('button', {type: 'button', lang: code, 'aria-pressed': String(LANGUE === code), 'aria-label': name, title: name, onclick: () => LANGUE !== code && setLanguage(code)}, short)));
  }
  function buildBar(page, immersive) {
    const lab = LAB.some(x => x[0] === page);
    const nav = h('nav', {class: 'main-nav', 'aria-label': 'Navigation principale'},
      (lab ? LAB : NAV).map(link(page)));
    const profileBtn = h('button', {type: 'button', class: 'profile-btn', id: 'profile-btn', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', onclick: toggleMenu},
      h('span', {class: 'avatar', id: 'avatar', 'aria-hidden': 'true', text: '?'}), h('span', {class: 'pname', id: 'pname', text: 'Profil'}), h('span', {class: 'sr-only', text: ', profil et paramètres'}), icon('down'));
    const bar = h('header', {class: 'app-bar'}, h('div', {class: 'app-bar-in'},
      h('a', {class: 'wordmark', href: lab ? '/web/labo.html' : '/web/aujourdhui.html', 'aria-label': lab ? 'DÉCLIC, laboratoire' : 'DÉCLIC, accueil', translate: 'no'}, 'DÉCLIC'),
      immersive ? null : nav,
      h('div', {class: 'bar-end'}, languageChoice(),
        root.DSTheme ? h('button', {type: 'button', class: 'icon-btn', id: 'theme-btn', onclick: () => root.DSTheme.set(root.DSTheme.current() === 'dark' ? 'light' : 'dark')}) : null, profileBtn)));
    const bottom = h('nav', {class: 'bottom-nav', 'aria-label': 'Navigation principale (mobile)'},
      (lab ? LAB.slice(0, 5) : NAV).map(link(page)));
    return {bar, bottom};
  }
  function updateProfileButton() {
    const cur = state.list.find(l => l.id === state.id);
    const name = cur ? cur.name : null;
    const av = document.getElementById('avatar'), pn = document.getElementById('pname');
    if (av) av.textContent = name ? name.trim().charAt(0).toUpperCase() : '?';
    if (pn) pn.textContent = name || 'Choisir un profil';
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
    const pop = h('div', {class: 'popover', role: 'dialog', 'aria-label': 'Profil et paramètres'},
      cur ? h('div', {}, h('h3', {text: 'Profil actif'}), item(cur)) : h('p', {class: 'hint', style: 'padding:12px'}, 'Aucun profil actif pour l’instant.'),
      real.filter(l => l.id !== state.id).length ? h('div', {}, h('h3', {text: 'Changer de profil'}), real.filter(l => l.id !== state.id).map(item)) : null,
      sims.length ? h('div', {}, h('h3', {text: 'Essayer comme quelqu’un d’autre'}), sims.map(item)) : null,
      tests.length ? h('details', {class: 'more', style: 'padding:0 12px'}, h('summary', {text: `Profils de test (${tests.length})`}),
        h('div', {class: 'more-body'}, h('p', {class: 'hint', text: 'Classés ainsi d’après leur nom. Ils ne sont pas supprimés.'}), tests.map(item))) : null,
      h('div', {class: 'menu-sep'}),
      h('button', {type: 'button', class: 'menu-item', onclick: () => { closeMenu(false); newProfileDialog(); }}, icon('plus'), 'Créer un profil'),
      h('button', {type: 'button', class: 'menu-item', onclick: () => { closeMenu(false); guest(); }}, icon('group'), h('span', {}, 'Faire essayer à quelqu’un', h('small', {text: 'Ouvre un profil invité, séparé du tien'}))),
      h('a', {class: 'menu-item', href: '/web/profil.html'}, icon('user'), h('span', {}, 'Paramètres et données', h('small', {text: 'Exporter, supprimer ce profil'}))),
      root.DSTheme ? h('div', {}, h('h3', {text: 'Apparence'}), themeChoice()) : null,
      h('div', {class: 'lang-row'}, h('h3', {text: 'Langue'}), languageChoice()));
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
        if (!name) { error.textContent = 'Indique un prénom ou un pseudonyme.'; input.focus(); return; }
        if (code.value && !/^[0-9A-Za-z]{4,12}$/.test(code.value)) { error.textContent = 'Le code compte 4 à 12 chiffres ou lettres.'; code.focus(); return; }
        if (!yes.checked) { error.textContent = 'Coche la case si tu es d’accord. Sinon, DÉCLIC ne peut pas garder tes progrès.'; yes.focus(); return; }
        try { const created = await api.createLearner(name); await call(`/api/identite/${enc(created.id)}/accord`, {method: 'POST', body: {accept: true, usage: 'profil'}}); if (code.value) await call(`/api/identite/${enc(created.id)}/code`, {method: 'POST', body: {code: code.value}});
          dlg.close(); dlg.remove(); await activate(created.id, true); toast(`Profil « ${name} » créé.`); }
        catch (err) { error.textContent = err.message; }
      }},
        h('h2', {id: 'np-title', text: 'Créer un profil'}),
        h('div', {class: 'field'}, h('label', {for: 'np-name', text: 'Ton prénom ou un pseudonyme'}), input,
          h('p', {class: 'hint', text: 'Un prénom suffit. Ce n’est pas un compte : il n’y a pas de mot de passe.'})),
        h('div', {class: 'field', style: 'margin-top:16px'}, h('label', {for: 'np-code', text: 'Un code personnel, si tu veux'}), code, h('p', {class: 'hint', text: 'Il empêche quelqu’un d’autre d’ouvrir ton profil. Il confirme aussi que c’est toi quand tu joues à plusieurs.'})),
        h('label', {class: 'agree', style: 'margin-top:18px'}, yes, h('span', {text: 'J’accepte que DÉCLIC garde mes réponses et mes mesures sur l’ordinateur qui le fait tourner, pour adapter mes exercices et prévoir ma réussite. Je peux tout télécharger ou tout effacer.'})),
        error,
        h('div', {class: 'actions'}, h('button', {type: 'button', class: 'btn btn-quiet', text: 'Annuler', onclick: () => { dlg.close(); dlg.remove(); }}), h('button', {type: 'submit', class: 'btn btn-primary', text: 'Créer et commencer'}))));
    document.body.append(dlg); dlg.showModal(); input.focus();
  }

  // Faire essayer à quelqu'un : un profil neuf en un geste, sans toucher aux progrès de personne.
  async function guest() {
    const used = new Set(state.list.map(l => l.name)); let k = 1; while (used.has(k > 1 ? `Invité ${k}` : 'Invité')) k++;
    const name = k > 1 ? `Invité ${k}` : 'Invité';
    if (!await confirmDialog({title: 'Ouvrir un profil invité ?', body: ['Tes réponses restent sur l’ordinateur qui fait tourner DÉCLIC. Elles servent à adapter les exercices.', 'Tu peux supprimer ce profil quand tu veux dans « Mon profil ».'], confirm: 'J’accepte, on essaie'})) return;
    try { const made = await api.createLearner(name); await call(`/api/identite/${enc(made.id)}/accord`, {method: 'POST', body: {accept: true, usage: 'profil'}}); toast(`Profil « ${name} » ouvert. Tes progrès à toi ne bougent pas.`); await activate(made.id, true); } catch (e) { toast(e.message); }
  }
  // Un profil protégé s'ouvre avec son code ; les autres s'ouvrent comme avant. people.js est chargé au besoin.
  function people() {
    return DS.people ? Promise.resolve(DS.people) : new Promise((ok, no) => { const s = h('script', {src: '/web/ds/people.js'}); s.onload = () => ok(DS.people); s.onerror = () => no(Error('La page n’a pas pu charger la suite. Recharge-la.')); document.head.append(s); });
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
    toast(`Profil actif : ${cur ? cur.name : '…'}`);
  }

  function noProfileView(list) {
    const real = list.filter(l => !isTest(l) && !l.simulated), sims = list.filter(l => l.simulated), tests = list.filter(isTest);
    return h('div', {class: 'page page-narrow'}, h('section', {class: 'stack'},
      h('h1', {text: list.length ? 'Choisis ton profil' : 'Crée ton profil'}),
      h('p', {text: 'Ton profil garde tes progrès d’un jour à l’autre.'}),
      real.length ? h('div', {class: 'panel divide'}, real.map(l => h('div', {class: 'row'}, h('div', {class: 'row-main'}, h('h3', {text: l.name}), h('p', {text: activity(l)})),
        h('button', {type: 'button', class: 'btn btn-primary', text: 'Ouvrir', onclick: () => openProfile(l.id)})))) : null,
      h('div', {}, h('button', {type: 'button', class: 'btn btn-secondary', onclick: newProfileDialog}, icon('plus'), 'Créer un profil')),
      sims.length ? h('div', {class: 'stack'}, h('h2', {text: 'Essayer comme quelqu’un d’autre'}), h('p', {text: 'Trois profils, avec chacun un long parcours.'}), h('div', {class: 'cluster'}, sims.map(l => h('button', {type: 'button', class: 'btn', text: l.name, onclick: () => openProfile(l.id)})))) : null,
      tests.length ? h('details', {class: 'more'}, h('summary', {text: `Profils de test (${tests.length})`}), h('div', {class: 'more-body'}, tests.map(l => h('button', {type: 'button', class: 'btn btn-quiet', text: l.name, onclick: () => activate(l.id, false)})))) : null));
  }

  // Un profil protégé reste fermé tant que le bon code n'est pas entré : rien de lui n'est demandé au serveur avant.
  function lockedView(l) {
    const others = state.list.filter(x => x.id !== l.id && !isTest(x) && !x.simulated);
    return h('div', {class: 'page page-narrow'}, h('section', {class: 'stack'}, h('h1', {text: `C’est bien toi, ${l.name} ?`}), h('p', {text: 'Ce profil est protégé par un code. Entre-le pour retrouver tes progrès.'}),
      h('div', {class: 'cluster'}, h('button', {type: 'button', class: 'btn btn-primary btn-big', text: 'Entrer mon code', onclick: () => openProfile(l.id)}), others.slice(0, 3).map(x => h('button', {type: 'button', class: 'btn btn-big', text: `Je suis ${x.name}`, onclick: () => openProfile(x.id)})))));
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
    document.body.prepend(h('a', {class: 'skip', href: '#main', text: 'Aller au contenu'}), bar);
    document.body.append(main);
    if (cfg.footer !== false) document.body.append(h('footer', {class: 'foot'}, h('div', {class: 'foot-in'},
      h('p', {text: 'DÉCLIC, apprendre la musique avec ou sans instrument.'}),
      h('nav', {class: 'cluster', 'aria-label': 'Liens utiles'}, h('a', {href: '/web/guide.html', text: 'Comment ça marche'}), h('a', {href: '/web/profil.html', text: 'Mon profil'})))));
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
