'use strict';
/* Les personnes : ouvrir son profil avec son code, dire oui ou non à l'usage de son parcours, lire son conseil, et vérifier que
   ce conseil change vraiment avec le parcours et avec le retard. Le serveur vérifie tout (axis7/identity.py, axis7/advice.py). */
(function (DS) {
  const {h, icon, call, fmt, titleOf} = DS, enc = encodeURIComponent, pc = p => `${Math.round(p * 100)}%`, sec = ms => `${fmt.num(Math.abs(ms) / 1000, 2)} seconds`;
  const face = l => h('span', {class: 'avatar', 'aria-hidden': 'true', text: l.name.trim().charAt(0).toUpperCase()});
  const badge = l => l.simulated ? h('span', {class: 'tag', text: 'Profile'}) : null;

  function sheet(build) {
    return new Promise(resolve => {
      const dlg = h('dialog', {class: 'dlg', 'aria-labelledby': 'p-title'}), close = v => { dlg.close(); dlg.remove(); resolve(v); };
      dlg.append(build(close)); dlg.addEventListener('cancel', e => { e.preventDefault(); close(null); }); document.body.append(dlg); dlg.showModal(); (dlg.querySelector('input') || dlg.querySelector('button')).focus();
    });
  }
  function codeField(l) {
    const input = h('input', {class: 'input code-input', id: 'p-code', type: 'password', inputmode: 'numeric', maxlength: '12', autocomplete: 'off', required: true});
    const demo = l.simulated && l.demo_code ? h('div', {class: 'notice demo-code'}, h('p', {}, `${l.name}’s code is `, h('strong', {text: l.demo_code}), '.'), h('button', {type: 'button', class: 'btn', text: 'Fill in the code', onclick: () => { input.value = l.demo_code; input.focus(); }})) : null;
    return {input, node: h('div', {class: 'stack', style: 'margin-top:18px'}, h('div', {class: 'field'}, h('label', {for: 'p-code', text: 'Your personal code'}), input), demo)};
  }

  /* C'est bien toi ? Rend vrai une fois le profil ouvert. */
  const unlock = l => sheet(close => {
    const code = codeField(l), error = h('p', {class: 'form-error', role: 'alert'}), ok = h('button', {type: 'submit', class: 'btn btn-primary', text: 'Open my profile'});
    return h('form', {method: 'dialog', novalidate: true, onsubmit: async e => { e.preventDefault(); if (!code.input.value) { error.textContent = 'Enter your code.'; return; } ok.disabled = true;
      try { await call(`/api/identite/${enc(l.id)}/ouvrir`, {method: 'POST', body: {code: code.input.value}}); close(true); } catch (x) { error.textContent = x.message; code.input.value = ''; code.input.focus(); ok.disabled = false; } }},
      h('div', {class: 'who'}, face(l), h('h2', {id: 'p-title', text: `Is that really you, ${l.name}?`})), h('p', {text: 'This profile is protected. Your code stops anyone else from playing or looking at your progress in your place.'}), code.node, error,
      h('div', {class: 'actions'}, h('button', {type: 'button', class: 'btn btn-quiet', text: 'Cancel', onclick: () => close(null)}), ok));
  });

  /* Prêter son parcours à un groupe : identité, puis conditions, puis accord. Rend le numéro de l'accord, ou null. */
  async function agree(l, host) {
    if (!l.protected) { await DS.confirmDialog({title: `${l.name} doesn’t have a code yet`, body: ['Without a code, I can’t check that it’s really the right person. So their history stays closed.', `To use it here, open ${l.name}’s profile, then create a code in “My profile”.`], confirm: 'OK', cancel: 'Close'}); return null; }
    const t = await call('/api/identite/termes?usage=ensemble');
    return sheet(close => {
      const code = codeField(l), error = h('p', {class: 'form-error', role: 'alert'}), yes = h('input', {type: 'checkbox', id: 'p-yes'}), ok = h('button', {type: 'submit', class: 'btn btn-primary', text: 'I confirm'});
      return h('form', {method: 'dialog', novalidate: true, onsubmit: async e => { e.preventDefault(); const lack = !code.input.value ? 'Enter your code to confirm it’s really you.' : !yes.checked ? 'Tick the box if you agree. Otherwise, choose “Play without my profile”.' : null; if (lack) { error.textContent = lack; return; } ok.disabled = true;
        try { const r = await call(`/api/identite/${enc(l.id)}/accord`, {method: 'POST', body: {code: code.input.value, accept: true, usage: 'together', host}}); close(r.accord); } catch (x) { error.textContent = x.message; ok.disabled = false; } }},
        h('div', {class: 'who'}, face(l), h('h2', {id: 'p-title', text: `${l.name}, is that really you?`})), h('p', {text: t.purpose}), code.node,
        h('div', {class: 'terms'}, h('div', {}, h('h3', {text: 'The group will see'}), h('ul', {}, t.seen.map(x => h('li', {}, icon('check'), x)))), h('div', {}, h('h3', {text: 'The group will not see'}), h('ul', {}, t.hidden.map(x => h('li', {}, icon('close'), x))))),
        h('p', {class: 'fine', text: t.withdraw}), h('label', {class: 'agree'}, yes, h('span', {text: 'I’ve read this, and I agree that my history is used for this group.'})), error,
        h('div', {class: 'actions'}, h('button', {type: 'button', class: 'btn btn-quiet', text: 'Play without my profile', onclick: () => close(null)}), ok));
    });
  }

  // ---------------------------------------------------------------- le conseil personnel
  const MARKS = [['playing', 'Your playing', 'what this take shows'], ['parcours', 'Your history', 'what still resists you'], ['portee', 'Within reach', 'neither a given, nor too hard']];
  const bars = c => h('ul', {class: 'marks3'}, MARKS.map(([k, name, what]) => h('li', {}, h('span', {}, h('strong', {text: name}), h('small', {text: what})), h('span', {class: 'mark-bar', role: 'img', 'aria-label': `${name}: ${Math.round(c.marks[k] * 10)} out of 10`}, Array.from({length: 10}, (_, i) => h('i', {class: i < Math.round(c.marks[k] * 10) ? 'on' : null}))))));
  /* L'exercice conseillé à quelqu'un d'autre compte dans SON parcours : on demande qui va le faire avant d'y aller. */
  const of = name => /^[aeiouàâéèêëîïôûœ]/i.test(name) ? `${name}’s` : `${name}’s`;
  async function handOver(e, member, href) {
    const me = DS.state.list.find(l => l.id === DS.state.id), l = member.learner && DS.state.list.find(x => x.id === member.learner);
    if (!me || member.learner === me.id) return; e.preventDefault();
    const pick = await sheet(close => h('div', {}, h('div', {class: 'who'}, face(member), h('h2', {id: 'p-title', text: `This exercise is for ${member.name}`})),
      h('p', {text: l ? `You’re playing with ${of(me.name)} profile. For the answers to count in the right history, open ${of(l.name)} profile first.` : `${member.name} has no profile here. If you go on, the answers will count in your own history, ${me.name}.`}),
      h('div', {class: 'actions hand-over'}, h('button', {type: 'button', class: 'btn btn-quiet', text: 'Cancel', onclick: () => close(null)}), h('button', {type: 'button', class: `btn${l ? '' : ' btn-primary'}`, text: `Do it as ${me.name}`, onclick: () => close('me')}), l ? h('button', {type: 'button', class: 'btn btn-primary', text: `Open ${of(l.name)} profile`, onclick: () => close('them')}) : null)));
    if (pick === 'me') location.assign(href); else if (pick === 'them') { if (l.protected && !l.opened) { if (!await unlock(l)) return; l.opened = true; } DS.store.set(l.id); location.assign(href); }
  }
  function letter(c, {actions = true, member = null} = {}) {
    if (!c) return null; if (c.status !== 'ok') return h('div', {class: 'letter'}, h('p', {text: c.why || 'No advice for this take.'}));
    const w = c.words;
    return h('div', {class: 'letter'}, h('p', {class: 'letter-fact', text: w.fact}), h('p', {text: w.link}), w.more.map(x => h('p', {text: x})), h('p', {class: 'letter-next', text: [w.why, w.next].filter(Boolean).join(' ')}), actions ? h('div', {}, h('a', {class: 'btn btn-primary', href: c.choice.href, onclick: member ? e => handOver(e, member, c.choice.href) : null, 'aria-label': `Work on this: ${titleOf(c.choice.exercise)}`, text: 'Work on this'})) : null);
  }

  /* La preuve : la même prise, avec un autre retard ou le parcours de quelqu'un d'autre. Chaque réponse vient du vrai calcul. */
  function proof({analysis, members}) {
    const people = DS.state.list.filter(l => l.simulated), out = h('div', {class: 'proof-out', 'aria-live': 'polite'}), table = h('div', {class: 'at-scroll', tabindex: '0', role: 'group', 'aria-label': 'Every history, every delay'}), s = {m: members[0], who: null, shift: 0}; let turn = 0, base = null, timer = 0;
    const ask = (who, shift) => call('/api/conseil/essai', {method: 'POST', timeout: 60000, body: {analysis, member: s.m.key || null, history: who, shift_ms: shift}});
    const own = () => s.m.learner || null, options = () => [...(own() ? [[own(), s.m.name]] : []), ...people.filter(p => p.id !== own()).map(p => [p.id, p.name]), [null, 'Nobody']];
    const range = h('input', {type: 'range', id: 'pr-shift', min: -250, max: 250, step: 25, value: 0, oninput: () => { say(); clearTimeout(timer); timer = setTimeout(() => { s.shift = Number(range.value); show(); }, 120); }}), read = h('output', {for: 'pr-shift'}), chips = h('div', {class: 'chips', role: 'group', 'aria-label': 'With the history of'});
    const say = () => { const v = Number(range.value); read.textContent = v ? `${sec(v)} ${v > 0 ? 'later' : 'earlier'}` : 'as in the take'; };
    async function show() {
      const mine = ++turn; [...chips.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.who === String(s.who))));
      try {
        const [first, c] = await Promise.all([base || ask(own(), 0), ask(s.who, s.shift)]); if (mine !== turn) return; base = first;
        if (c.status !== 'ok') { out.replaceChildren(h('p', {class: 'proof-say', text: 'At this point, I no longer recognize the score.'}), h('p', {text: 'The shift is too large to compare note by note. Bring the slider closer to the middle.'})); return; }
        const a = first.status === 'ok' ? first.choice : null, b = c.choice, same = a && a.exercise === b.exercise && a.level === b.level, start = s.who === own() && !s.shift;
        const told = start ? `Here’s the real advice for this take. Change the history or the timing: it’s worked out again.` : same ? Math.abs(a.p - b.p) >= .01 ? `Same exercise, but the chance of success goes from ${pc(a.p)} to ${pc(b.p)}.` : 'Same exercise, same chance: this change doesn’t weigh enough.' : a ? `The advice changes: “${titleOf(a.exercise)}” level ${a.level} becomes “${titleOf(b.exercise)}” level ${b.level}.` : '';
        out.replaceChildren(h('p', {class: 'proof-say', text: told}), h('div', {class: 'proof-pair'}, h('div', {class: 'stack'}, h('h3', {text: `“${titleOf(b.exercise)}”, level ${b.level}`}), h('p', {}, h('b', {class: 'bilan-p', text: pc(b.p)}), ' chance of success'), bars(b), c.others.length ? h('p', {class: 'fine', text: `Close behind: ${c.others.slice(0, 2).map(o => `“${titleOf(o.exercise)}”`).join(', ')}.`}) : null), letter(c, {actions: false})));
      } catch (e) { if (mine === turn) out.replaceChildren(h('p', {class: 'form-error', text: DS.plain(e.message)})); }
    }
    async function grid() {
      const shifts = [-200, 0, 200]; table.replaceChildren(h('p', {class: 'muted', text: 'I’m working it out for everyone…'}));
      try { const rows = []; for (const [id, name] of options()) rows.push([id, name, await Promise.all(shifts.map(v => ask(id, v)))]);
        table.replaceChildren(h('table', {class: 'proof-grid'}, h('thead', {}, h('tr', {}, ['History', '0.2 seconds earlier', 'As in the take', '0.2 seconds later'].map(x => h('th', {scope: 'col', text: x})))), h('tbody', {}, rows.map(([id, name, cells]) => h('tr', {}, h('th', {scope: 'row', text: name}), cells.map((c, i) => h('td', {}, c.status !== 'ok' ? 'Too far' : h('button', {type: 'button', class: 'link-button', onclick: () => { s.who = id; s.shift = shifts[i]; range.value = shifts[i]; say(); show(); out.scrollIntoView({block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}); }}, `${titleOf(c.choice.exercise)} `, h('b', {text: pc(c.choice.p)}))))))))); } catch (e) { table.replaceChildren(h('p', {class: 'form-error', text: DS.plain(e.message)})); }
    }
    const picks = members.length > 1 ? h('div', {class: 'chips', role: 'group', 'aria-label': 'The take by'}, members.map(m => h('button', {type: 'button', class: 'chip', text: m.name, onclick: () => start(m)}))) : null;
    const all = h('details', {ontoggle: () => { if (all.open && !table.children.length) grid(); }}, h('summary', {text: 'Compare everyone at once'}), table);
    function start(m) { s.m = m; s.who = own(); s.shift = 0; range.value = 0; base = null; say(); chips.replaceChildren(...options().map(([id, name]) => h('button', {type: 'button', class: 'chip', 'data-who': String(id), text: id && id === own() ? `${name}, the real one` : name, onclick: () => { s.who = id; show(); }}))); if (picks) [...picks.children].forEach((b, i) => b.setAttribute('aria-pressed', String(members[i] === m))); table.replaceChildren(); all.open = false; show(); }
    const inside = h('div', {class: 'stack'}, h('p', {text: 'This advice depends on your history and on when you play. Change either one, and watch what happens.'}),
      h('div', {class: 'proof-in'}, picks ? h('div', {class: 'stack'}, h('h3', {text: 'The take by'}), picks) : null, h('div', {class: 'stack'}, h('h3', {text: 'With the history of'}), chips), h('div', {class: 'stack'}, h('label', {for: 'pr-shift', class: 'proof-label', text: 'Playing'}), h('div', {class: 'if-days'}, h('span', {class: 'fine', text: 'earlier'}), range, h('span', {class: 'fine', text: 'later'}), read))), out, all,
      h('p', {class: 'fine', text: 'Nothing is saved here.'}));
    const box = h('details', {class: 'proof', ontoggle: () => { if (box.open && !box.dataset.ready) { box.dataset.ready = '1'; start(members.find(m => m.learner) || members[0]); } }}, h('summary', {text: 'Why this advice, and not another?'}), inside); return box;
  }

  // ---------------------------------------------------------------- les exemples prêts à essayer
  async function examples(kind, use) {
    let list = []; try { list = (await call('/api/exemples')).filter(e => e.kind === kind); } catch (e) { return null; }
    if (!list.length) return null;
    const status = h('p', {class: 'muted', role: 'status'}), box = h('section', {class: 'stack', 'aria-label': 'Examples'});
    const row = (title, items) => items.length ? h('div', {class: 'stack', style: 'gap:10px'}, h('h3', {text: title}), h('ul', {class: 'examples'}, items.map(e => h('li', {}, h('button', {type: 'button', class: 'example', 'aria-pressed': 'false', onclick: async ev => {
      const b = ev.currentTarget, all = [...box.querySelectorAll('.example')]; all.forEach(x => { x.disabled = true; x.setAttribute('aria-pressed', String(x === b)); }); status.textContent = 'Loading the example…';
      try { const d = await call(`/api/exemples/${enc(e.id)}`, {timeout: 60000}); await use(d); status.textContent = `“${e.title}” is ready. Press the button at the bottom to start listening.`; } catch (x) { status.textContent = DS.plain(x.message); } finally { all.forEach(x => { x.disabled = false; }); } }},
      h('strong', {text: e.title}), h('span', {text: e.about})))))) : null;
    box.append(...[row('Real takes', list.filter(e => !e.changed)), row('Takes shifted on purpose, to see how DÉCLIC responds', list.filter(e => e.changed)), status].filter(Boolean));
    return box;
  }
  DS.people = {unlock, agree, letter, handOver, proof, bars, badge, face, examples};
})(window.DS);
