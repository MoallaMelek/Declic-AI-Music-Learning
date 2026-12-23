'use strict';
/* Trop tôt, au bon moment, trop tard : la même image pour jouer seul et à plusieurs. */
(function (DS) {
  const {h} = DS, {dye, nameOf} = DS.notes;
  DS.INSTRUMENTS = {violon: 'Violon', alto: 'Alto', violoncelle: 'Violoncelle', contrebasse: 'Contrebasse', flute: 'Flûte', hautbois: 'Hautbois', clarinette: 'Clarinette', basson: 'Basson', saxophone: 'Saxophone', trompette: 'Trompette', cor: 'Cor', trombone: 'Trombone', tuba: 'Tuba'};
  DS.base64 = file => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(r.error); r.readAsDataURL(file); });
  // Une colonne par note : au-dessus de la bande claire elle arrive trop tôt, en dessous trop tard.
  DS.timing = (notes, tolerance) => {
    const word = v => v < -tolerance ? 'trop tôt' : v > tolerance ? 'trop tard' : 'au bon moment';
    return h('div', {class: 'timing on-stage stagebox', role: 'img', 'aria-label': notes.map(n => `${nameOf(n.midi)} ${word(n.offset_ms)}`).join(', ')}, h('div', {class: 'timing-words', 'aria-hidden': 'true'}, h('span', {text: 'Trop tôt'}), h('span', {text: 'Au bon moment'}), h('span', {text: 'Trop tard'})),
      h('div', {class: 'timing-scroll', tabindex: '0', 'aria-hidden': 'true'}, h('div', {class: 'timing-in'}, notes.map(n => { const v = Math.max(-1, Math.min(1, n.offset_ms / (tolerance * 3))); return h('i', {class: Math.abs(n.offset_ms) <= tolerance ? null : 'is-off', style: `${dye(n.midi)};--v:${v}`, title: `${nameOf(n.midi)} : ${word(n.offset_ms)}`}, nameOf(n.midi)); }))));
  };
  // Le premier son d'un enregistrement : évite de demander à quelqu'un de le chercher.
  DS.firstSound = async file => {
    const ctx = new AudioContext();
    try {
      const b = await ctx.decodeAudioData(await file.arrayBuffer()), x = b.getChannelData(0), step = Math.floor(b.sampleRate / 100), rms = [];
      for (let i = 0; i + step <= x.length; i += step) { let s = 0; for (let k = i; k < i + step; k++) s += x[k] * x[k]; rms.push(Math.sqrt(s / step)); }
      const top = [...rms].sort((a, c) => c - a)[Math.floor(rms.length * .05)] || 0, at = rms.findIndex((v, i) => v > top * .2 && rms[i + 3] > top * .2);
      return {start: Math.max(0, at) / 100, seconds: b.duration};
    } finally { ctx.close().catch(() => {}); }
  };
  DS.field = (id, label, control, hint) => h('div', {class: 'field'}, h('label', {for: id, text: label}), control, hint ? h('p', {class: 'hint', text: hint}) : null);
})(window.DS);
