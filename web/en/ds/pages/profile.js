'use strict';
/* Mon profil : apparence, autres profils, mes données. */
(function (DS) {
  const {h, api, fmt, icon} = DS;
  DS.boot({page: 'profile', title: 'My profile', needsProfile: true, load});
  // Un code personnel : ouvrir le profil, et prouver que c'est bien toi quand un groupe veut utiliser ton parcours.
  function door(l, me) {
    const input = h('input', {class: 'input', type: 'password', id: 'my-code', inputmode: 'numeric', maxlength: '12', autocomplete: 'new-password'}), error = h('p', {class: 'form-error', role: 'alert'}), base = `/api/identite/${encodeURIComponent(l.id)}`;
    const save = async e => { e.preventDefault(); if (!/^[0-9A-Za-z]{4,12}$/.test(input.value)) { error.textContent = 'The code is 4 to 12 digits or letters.'; return; } try { await DS.call(`${base}/code`, {method: 'POST', body: {code: input.value}}); DS.toast('Your profile is protected.'); await DS.reload(); } catch (x) { error.textContent = x.message; } };
    return h('section', {class: 'section'}, h('h2', {text: 'Your personal code'}), h('p', {text: me.protected ? 'Your profile is protected: your code is needed to open it or to use your history in a group.' : 'Without a code, anyone in front of this screen can open your profile. With a code, DÉCLIC checks that it’s really you.'}),
      h('form', {class: 'cluster code-form', novalidate: true, onsubmit: save}, h('div', {class: 'field'}, h('label', {for: 'my-code', text: me.protected ? 'New code' : 'Choose a code'}), input), h('button', {type: 'submit', class: 'btn btn-primary', text: me.protected ? 'Change my code' : 'Protect my profile'}),
        me.protected ? h('button', {type: 'button', class: 'btn', text: 'Close my profile here', onclick: async () => { await DS.call(`${base}/fermer`, {method: 'POST'}); await DS.reload(); }}) : null,
        me.protected ? h('button', {type: 'button', class: 'btn btn-quiet', text: 'Remove the code', onclick: async () => { try { await DS.call(`${base}/code`, {method: 'DELETE'}); DS.toast('Code removed.'); await DS.reload(); } catch (x) { error.textContent = x.message; } }}) : null), error,
      h('p', {class: 'fine', text: 'The code protects your profile in the app. It doesn’t encrypt the files on the computer.'}));
  }
  async function load(ctx) {
    const [p, list, {attempts}, shelf, deals] = await Promise.all([api.progress(ctx.id), api.learners(), api.timeline(ctx.id), DS.call(`/api/morceaux/${encodeURIComponent(ctx.id)}`).catch(() => ({recent: []})), DS.call(`/api/identite/${encodeURIComponent(ctx.id)}/accords`).catch(() => [])]);
    if (ctx.stale()) return null;
    const l = p.learner, me = list.learners.find(x => x.id === l.id) || {}, others = list.learners.filter(x => x.id !== l.id && !DS.isTest(x));
    const remove = async () => {
      const ok = await DS.confirmDialog({title: `Delete the profile “${l.name}”?`, danger: true, typed: l.name, confirm: 'Delete forever', body: ['All your answers, lessons and pieces will be erased.', 'If you want to keep a record, download your data first.']});
      if (!ok) return;
      try { await api.deleteLearner(l.id); DS.store.clear(); DS.toast('Profile deleted.'); await DS.reload(); } catch (e) { DS.toast(`Couldn’t delete: ${DS.tu(e.message)}`); }
    };
    return h('div', {class: 'page-narrow'}, h('header', {class: 'page-head'}, h('h1', {text: l.name}), h('p', {text: `With DÉCLIC since ${fmt.date(l.created_at)}.`})),
      h('ul', {class: 'facts'}, [[p.totals.answers, 'answers'], [p.totals.sessions_finished, 'lessons finished'], [DS.viz.landmarks(attempts, p.mastery, shelf.recent).dates.days.length, 'days of practice']].map(([v, s]) => h('li', {}, h('strong', {text: fmt.num(v, 0)}), h('span', {text: s})))),
      h('section', {class: 'section', 'aria-labelledby': 'look'}, h('h2', {id: 'look', text: 'Display'}), h('div', {class: 'stack'}, h('div', {style: 'max-width:440px'}, DS.themeChoice()), h('div', {}, DS.notes.colors.control(), h('p', {class: 'fine', style: 'margin-top:10px', text: 'One color per note, wherever there’s a melody or a keyboard. Handy for finding your way at the start.'})))),
      h('section', {class: 'section'}, h('h2', {text: 'Does someone else play here?'}), h('p', {text: 'Each person has their own profile, so progress never gets mixed up. It’s not an account: there’s no password.'}),
        others.length ? h('ul', {class: 'log', style: 'margin-bottom:18px'}, others.map(o => h('li', {}, h('div', {}, h('div', {}, h('h3', {text: o.name}), h('p', {class: 'muted', text: o.simulated ? o.about : o.protected && !o.opened ? 'Protected by a code' : o.last_activity ? `Last seen ${fmt.ago(o.last_activity)}` : 'Not started yet'})), h('button', {type: 'button', class: 'btn', text: 'Open', 'aria-label': `Open the profile ${o.name}`, onclick: () => DS.openProfile(o.id)}))))) : null,
        h('button', {type: 'button', class: 'btn', onclick: () => DS.newProfileDialog()}, icon('plus'), 'Add a profile'), ' ', h('button', {type: 'button', class: 'btn', onclick: () => DS.guest()}, icon('group'), 'Let someone try it')),
      me.simulated ? h('section', {class: 'section'}, h('h2', {text: 'This profile'}), h('p', {text: `${me.about} Its answers were produced automatically, by going through DÉCLIC’s real exercises.`})) : door(l, me),
      h('section', {class: 'section'}, h('h2', {text: 'Who you’ve said yes to'}), deals.length ? h('ul', {class: 'log'}, deals.map(d => h('li', {}, h('div', {}, h('div', {}, h('h3', {text: d.usage === 'profil' ? 'Keep my progress' : `Play together${d.host ? `, with ${d.host}` : ''}`}), h('p', {class: 'muted', text: `${fmt.dateShort(d.given_at)}. ${d.words}${d.withdrawn_at ? ` Agreement withdrawn on ${fmt.dateShort(d.withdrawn_at)}.` : ''}`})), d.withdrawn_at || d.usage === 'profil' ? null : h('button', {type: 'button', class: 'btn', text: 'Withdraw my agreement', onclick: async () => {
        if (!await DS.confirmDialog({title: 'Withdraw your agreement?', body: 'Anything drawn from your history will be erased from this group’s report.', confirm: 'Withdraw'})) return;
        try { await DS.call(`/api/identite/${encodeURIComponent(l.id)}/accords/${encodeURIComponent(d.id)}/retirer`, {method: 'POST'}); DS.toast('Agreement withdrawn, report cleaned.'); await DS.reload(); } catch (e) { DS.toast(e.message); } }}))))) : h('p', {text: 'No one is using your history. When you play with others, DÉCLIC asks for your code and your agreement.'})),
      h('section', {class: 'section'}, h('h2', {text: 'Your data belongs to you'}), h('p', {text: 'Your progress is kept on the computer running DÉCLIC. You can download it or erase it.'}),
        h('div', {class: 'cluster'}, h('a', {class: 'btn', href: api.exportUrl(l.id), download: `declic-${l.name.replace(/[^\w-]+/g, '_')}.json`}, icon('download'), 'Download my data'), h('button', {type: 'button', class: 'btn btn-danger', onclick: remove, text: 'Delete this profile…'}))));
  }
})(window.DS);
