'use strict';
/* Les personnes : ouvrir son profil avec son code, dire oui ou non à l'usage de son parcours, lire son conseil, et vérifier que
   ce conseil change vraiment avec le parcours et avec le retard. Le serveur vérifie tout (axis7/identity.py, axis7/advice.py). */
(function (DS) {
  const {h, icon, call, fmt, titleOf} = DS, enc = encodeURIComponent, pc = p => `${Math.round(p * 100)} %`, sec = ms => `${fmt.num(Math.abs(ms) / 1000, 2)} seconde`;
  const face = l => h('span', {class: 'avatar', 'aria-hidden': 'true', text: l.name.trim().charAt(0).toUpperCase()});
  const badge = l => l.simulated ? h('span', {class: 'tag', text: 'Profil'}) : null;

  function sheet(build) {
    return new Promise(resolve => {
      const dlg = h('dialog', {class: 'dlg', 'aria-labelledby': 'p-title'}), close = v => { dlg.close(); dlg.remove(); resolve(v); };
      dlg.append(build(close)); dlg.addEventListener('cancel', e => { e.preventDefault(); close(null); }); document.body.append(dlg); dlg.showModal(); (dlg.querySelector('input') || dlg.querySelector('button')).focus();
    });
  }
  function codeField(l) {
    const input = h('input', {class: 'input code-input', id: 'p-code', type: 'password', inputmode: 'numeric', maxlength: '12', autocomplete: 'off', required: true});
    const demo = l.simulated && l.demo_code ? h('div', {class: 'notice demo-code'}, h('p', {}, `Le code de ${l.name} est `, h('strong', {text: l.demo_code}), '.'), h('button', {type: 'button', class: 'btn', text: 'Remplir le code', onclick: () => { input.value = l.demo_code; input.focus(); }})) : null;
    return {input, node: h('div', {class: 'stack', style: 'margin-top:18px'}, h('div', {class: 'field'}, h('label', {for: 'p-code', text: 'Ton code personnel'}), input), demo)};
  }

  /* C'est bien toi ? Rend vrai une fois le profil ouvert. */
  const unlock = l => sheet(close => {
    const code = codeField(l), error = h('p', {class: 'form-error', role: 'alert'}), ok = h('button', {type: 'submit', class: 'btn btn-primary', text: 'Ouvrir mon profil'});
    return h('form', {method: 'dialog', novalidate: true, onsubmit: async e => { e.preventDefault(); if (!code.input.value) { error.textContent = 'Entre ton code.'; return; } ok.disabled = true;
      try { await call(`/api/identite/${enc(l.id)}/ouvrir`, {method: 'POST', body: {code: code.input.value}}); close(true); } catch (x) { error.textContent = x.message; code.input.value = ''; code.input.focus(); ok.disabled = false; } }},
      h('div', {class: 'who'}, face(l), h('h2', {id: 'p-title', text: `C’est bien toi, ${l.name} ?`})), h('p', {text: 'Ce profil est protégé. Ton code évite que quelqu’un d’autre joue ou regarde tes progrès à ta place.'}), code.node, error,
      h('div', {class: 'actions'}, h('button', {type: 'button', class: 'btn btn-quiet', text: 'Annuler', onclick: () => close(null)}), ok));
  });

  /* Prêter son parcours à un groupe : identité, puis conditions, puis accord. Rend le numéro de l'accord, ou null. */
  async function agree(l, host) {
    if (!l.protected) { await DS.confirmDialog({title: `${l.name} n’a pas encore de code`, body: ['Sans code, je ne peux pas vérifier que c’est bien la bonne personne. Son parcours reste donc fermé.', `Pour l’utiliser ici, ouvre le profil de ${l.name}, puis crée un code dans « Mon profil ».`], confirm: 'D’accord', cancel: 'Fermer'}); return null; }
    const t = await call('/api/identite/termes?usage=ensemble');
    return sheet(close => {
      const code = codeField(l), error = h('p', {class: 'form-error', role: 'alert'}), yes = h('input', {type: 'checkbox', id: 'p-yes'}), ok = h('button', {type: 'submit', class: 'btn btn-primary', text: 'Je confirme'});
      return h('form', {method: 'dialog', novalidate: true, onsubmit: async e => { e.preventDefault(); const lack = !code.input.value ? 'Entre ton code pour confirmer que c’est bien toi.' : !yes.checked ? 'Coche la case si tu es d’accord. Sinon, choisis « Jouer sans mon profil ».' : null; if (lack) { error.textContent = lack; return; } ok.disabled = true;
        try { const r = await call(`/api/identite/${enc(l.id)}/accord`, {method: 'POST', body: {code: code.input.value, accept: true, usage: 'ensemble', host}}); close(r.accord); } catch (x) { error.textContent = x.message; ok.disabled = false; } }},
        h('div', {class: 'who'}, face(l), h('h2', {id: 'p-title', text: `${l.name}, c’est bien toi ?`})), h('p', {text: t.purpose}), code.node,
        h('div', {class: 'terms'}, h('div', {}, h('h3', {text: 'Le groupe verra'}), h('ul', {}, t.seen.map(x => h('li', {}, icon('check'), x)))), h('div', {}, h('h3', {text: 'Le groupe ne verra pas'}), h('ul', {}, t.hidden.map(x => h('li', {}, icon('close'), x))))),
        h('p', {class: 'fine', text: t.withdraw}), h('label', {class: 'agree'}, yes, h('span', {text: 'J’ai lu, et j’accepte que mon parcours serve pour ce groupe.'})), error,
        h('div', {class: 'actions'}, h('button', {type: 'button', class: 'btn btn-quiet', text: 'Jouer sans mon profil', onclick: () => close(null)}), ok));
    });
  }

  // ---------------------------------------------------------------- le conseil personnel
  const MARKS = [['jeu', 'Ton jeu', 'ce que cette prise montre'], ['parcours', 'Ton parcours', 'ce qui te résiste encore'], ['portee', 'À ta portée', 'ni gagné d’avance, ni trop dur']];
  const bars = c => h('ul', {class: 'marks3'}, MARKS.map(([k, name, what]) => h('li', {}, h('span', {}, h('strong', {text: name}), h('small', {text: what})), h('span', {class: 'mark-bar', role: 'img', 'aria-label': `${name} : ${Math.round(c.marks[k] * 10)} sur 10`}, Array.from({length: 10}, (_, i) => h('i', {class: i < Math.round(c.marks[k] * 10) ? 'on' : null}))))));
  /* L'exercice conseillé à quelqu'un d'autre compte dans SON parcours : on demande qui va le faire avant d'y aller. */
  const of = name => /^[aeiouàâéèêëîïôûœ]/i.test(name) ? `d’${name}` : `de ${name}`;
  async function handOver(e, member, href) {
    const me = DS.state.list.find(l => l.id === DS.state.id), l = member.learner && DS.state.list.find(x => x.id === member.learner);
    if (!me || member.learner === me.id) return; e.preventDefault();
    const pick = await sheet(close => h('div', {}, h('div', {class: 'who'}, face(member), h('h2', {id: 'p-title', text: `Cet exercice est pour ${member.name}`})),
      h('p', {text: l ? `Tu joues avec le profil ${of(me.name)}. Pour que les réponses comptent dans le bon parcours, ouvre d’abord le profil ${of(l.name)}.` : `${member.name} n’a pas de profil ici. Si tu continues, les réponses compteront dans ton parcours, ${me.name}.`}),
      h('div', {class: 'actions hand-over'}, h('button', {type: 'button', class: 'btn btn-quiet', text: 'Annuler', onclick: () => close(null)}), h('button', {type: 'button', class: `btn${l ? '' : ' btn-primary'}`, text: `Le faire en tant que ${me.name}`, onclick: () => close('me')}), l ? h('button', {type: 'button', class: 'btn btn-primary', text: `Ouvrir le profil ${of(l.name)}`, onclick: () => close('them')}) : null)));
    if (pick === 'me') location.assign(href); else if (pick === 'them') { if (l.protected && !l.opened) { if (!await unlock(l)) return; l.opened = true; } DS.store.set(l.id); location.assign(href); }
  }
  function letter(c, {actions = true, member = null} = {}) {
    if (!c) return null; if (c.status !== 'ok') return h('div', {class: 'letter'}, h('p', {text: c.why || 'Pas de conseil pour cette prise.'}));
    const w = c.words;
    return h('div', {class: 'letter'}, h('p', {class: 'letter-fact', text: w.fact}), h('p', {text: w.link}), w.more.map(x => h('p', {text: x})), h('p', {class: 'letter-next', text: [w.why, w.next].filter(Boolean).join(' ')}), actions ? h('div', {}, h('a', {class: 'btn btn-primary', href: c.choice.href, onclick: member ? e => handOver(e, member, c.choice.href) : null, 'aria-label': `Travailler ce point : ${titleOf(c.choice.exercise)}`, text: 'Travailler ce point'})) : null);
  }

  /* La preuve : la même prise, avec un autre retard ou le parcours de quelqu'un d'autre. Chaque réponse vient du vrai calcul. */
  function proof({analysis, members}) {
    const people = DS.state.list.filter(l => l.simulated), out = h('div', {class: 'proof-out', 'aria-live': 'polite'}), table = h('div', {class: 'at-scroll', tabindex: '0', role: 'group', 'aria-label': 'Tous les parcours, tous les retards'}), s = {m: members[0], who: null, shift: 0}; let turn = 0, base = null, timer = 0;
    const ask = (who, shift) => call('/api/conseil/essai', {method: 'POST', timeout: 60000, body: {analysis, member: s.m.key || null, history: who, shift_ms: shift}});
    const own = () => s.m.learner || null, options = () => [...(own() ? [[own(), s.m.name]] : []), ...people.filter(p => p.id !== own()).map(p => [p.id, p.name]), [null, 'Personne']];
    const range = h('input', {type: 'range', id: 'pr-shift', min: -250, max: 250, step: 25, value: 0, oninput: () => { say(); clearTimeout(timer); timer = setTimeout(() => { s.shift = Number(range.value); show(); }, 120); }}), read = h('output', {for: 'pr-shift'}), chips = h('div', {class: 'chips', role: 'group', 'aria-label': 'Avec le parcours de'});
    const say = () => { const v = Number(range.value); read.textContent = v ? `${sec(v)} ${v > 0 ? 'plus tard' : 'plus tôt'}` : 'comme sur la prise'; };
    async function show() {
      const mine = ++turn; [...chips.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.who === String(s.who))));
      try {
        const [first, c] = await Promise.all([base || ask(own(), 0), ask(s.who, s.shift)]); if (mine !== turn) return; base = first;
        if (c.status !== 'ok') { out.replaceChildren(h('p', {class: 'proof-say', text: 'À ce point, je ne reconnais plus la partition.'}), h('p', {text: 'Le décalage est trop grand pour comparer note à note. Rapproche le curseur du milieu.'})); return; }
        const a = first.status === 'ok' ? first.choice : null, b = c.choice, same = a && a.exercise === b.exercise && a.level === b.level, start = s.who === own() && !s.shift;
        const told = start ? `Voici le vrai conseil de cette prise. Change le parcours ou le moment : il se recalcule.` : same ? Math.abs(a.p - b.p) >= .01 ? `Même exercice, mais la chance de réussir passe de ${pc(a.p)} à ${pc(b.p)}.` : 'Même exercice, même chance : ce changement ne pèse pas assez.' : a ? `Le conseil change : « ${titleOf(a.exercise)} » niveau ${a.level} devient « ${titleOf(b.exercise)} » niveau ${b.level}.` : '';
        out.replaceChildren(h('p', {class: 'proof-say', text: told}), h('div', {class: 'proof-pair'}, h('div', {class: 'stack'}, h('h3', {text: `« ${titleOf(b.exercise)} », niveau ${b.level}`}), h('p', {}, h('b', {class: 'bilan-p', text: pc(b.p)}), ' de chances de réussir'), bars(b), c.others.length ? h('p', {class: 'fine', text: `Juste derrière : ${c.others.slice(0, 2).map(o => `« ${titleOf(o.exercise)} »`).join(', ')}.`}) : null), letter(c, {actions: false})));
      } catch (e) { if (mine === turn) out.replaceChildren(h('p', {class: 'form-error', text: DS.plain(e.message)})); }
    }
    async function grid() {
      const shifts = [-200, 0, 200]; table.replaceChildren(h('p', {class: 'muted', text: 'Je recalcule pour tout le monde…'}));
      try { const rows = []; for (const [id, name] of options()) rows.push([id, name, await Promise.all(shifts.map(v => ask(id, v)))]);
        table.replaceChildren(h('table', {class: 'proof-grid'}, h('thead', {}, h('tr', {}, ['Parcours', '0,2 seconde plus tôt', 'Comme sur la prise', '0,2 seconde plus tard'].map(x => h('th', {scope: 'col', text: x})))), h('tbody', {}, rows.map(([id, name, cells]) => h('tr', {}, h('th', {scope: 'row', text: name}), cells.map((c, i) => h('td', {}, c.status !== 'ok' ? 'Trop loin' : h('button', {type: 'button', class: 'link-button', onclick: () => { s.who = id; s.shift = shifts[i]; range.value = shifts[i]; say(); show(); out.scrollIntoView({block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}); }}, `${titleOf(c.choice.exercise)} `, h('b', {text: pc(c.choice.p)}))))))))); } catch (e) { table.replaceChildren(h('p', {class: 'form-error', text: DS.plain(e.message)})); }
    }
    const picks = members.length > 1 ? h('div', {class: 'chips', role: 'group', 'aria-label': 'La prise de'}, members.map(m => h('button', {type: 'button', class: 'chip', text: m.name, onclick: () => start(m)}))) : null;
    const all = h('details', {ontoggle: () => { if (all.open && !table.children.length) grid(); }}, h('summary', {text: 'Comparer tout le monde d’un coup'}), table);
    function start(m) { s.m = m; s.who = own(); s.shift = 0; range.value = 0; base = null; say(); chips.replaceChildren(...options().map(([id, name]) => h('button', {type: 'button', class: 'chip', 'data-who': String(id), text: id && id === own() ? `${name}, le vrai` : name, onclick: () => { s.who = id; show(); }}))); if (picks) [...picks.children].forEach((b, i) => b.setAttribute('aria-pressed', String(members[i] === m))); table.replaceChildren(); all.open = false; show(); }
    const inside = h('div', {class: 'stack'}, h('p', {text: 'Ce conseil dépend de ton parcours et du moment où tu joues. Change l’un ou l’autre, et regarde ce qui se passe.'}),
      h('div', {class: 'proof-in'}, picks ? h('div', {class: 'stack'}, h('h3', {text: 'La prise de'}), picks) : null, h('div', {class: 'stack'}, h('h3', {text: 'Avec le parcours de'}), chips), h('div', {class: 'stack'}, h('label', {for: 'pr-shift', class: 'proof-label', text: 'En jouant'}), h('div', {class: 'if-days'}, h('span', {class: 'fine', text: 'plus tôt'}), range, h('span', {class: 'fine', text: 'plus tard'}), read))), out, all,
      h('p', {class: 'fine', text: 'Rien n’est enregistré ici.'}));
    const box = h('details', {class: 'proof', ontoggle: () => { if (box.open && !box.dataset.ready) { box.dataset.ready = '1'; start(members.find(m => m.learner) || members[0]); } }}, h('summary', {text: 'Pourquoi ce conseil, et pas un autre ?'}), inside); return box;
  }

  // ---------------------------------------------------------------- les exemples prêts à essayer
  async function examples(kind, use) {
    let list = []; try { list = (await call('/api/exemples')).filter(e => e.kind === kind); } catch (e) { return null; }
    if (!list.length) return null;
    const status = h('p', {class: 'muted', role: 'status'}), box = h('section', {class: 'stack', 'aria-label': 'Exemples'});
    const row = (title, items) => items.length ? h('div', {class: 'stack', style: 'gap:10px'}, h('h3', {text: title}), h('ul', {class: 'examples'}, items.map(e => h('li', {}, h('button', {type: 'button', class: 'example', 'aria-pressed': 'false', onclick: async ev => {
      const b = ev.currentTarget, all = [...box.querySelectorAll('.example')]; all.forEach(x => { x.disabled = true; x.setAttribute('aria-pressed', String(x === b)); }); status.textContent = 'Je charge l’exemple…';
      try { const d = await call(`/api/exemples/${enc(e.id)}`, {timeout: 60000}); await use(d); status.textContent = `« ${e.title} » est prêt. Appuie sur le bouton en bas pour lancer l’écoute.`; } catch (x) { status.textContent = DS.plain(x.message); } finally { all.forEach(x => { x.disabled = false; }); } }},
      h('strong', {text: e.title}), h('span', {text: e.about})))))) : null;
    box.append(...[row('De vraies prises', list.filter(e => !e.changed)), row('Des prises décalées exprès, pour voir ce que DÉCLIC répond', list.filter(e => e.changed)), status].filter(Boolean));
    return box;
  }
  DS.people = {unlock, agree, letter, handOver, proof, bars, badge, face, examples};
})(window.DS);
