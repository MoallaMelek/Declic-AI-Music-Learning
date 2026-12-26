'use strict';
// Runs web/ds/review.js in Node: every chord and interval must be written with the right note names.
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const LETTER = ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si'], WHITE = [0, 2, 4, 5, 7, 9, 11];
const h = (tag, attrs, ...kids) => ({tag, attrs: attrs || {}, kids: kids.flat(9)}), window = {DS: {h, tu: s => s, notes: {nameOf: m => 'x' + m, cls: m => m % 12}}};
vm.runInNewContext(fs.readFileSync(process.argv[2], 'utf8'), {window, console});
const read = n => { const m = /^(Do|Ré|Mi|Fa|Sol|La|Si)(♯*|♭*)$/.exec(n); assert(m, n); return [LETTER.indexOf(m[1]), (WHITE[LETTER.indexOf(m[1])] + (m[2][0] === '♭' ? -m[2].length : m[2].length) + 12) % 12]; };
const names = tree => { const out = []; (function walk(x) { if (x && x.tag === 'li') out.push(x.kids[0]); else (x && x.kids || []).forEach(walk); })(tree); return out; };
const CHORD = {maj: [0, 4, 7], min: [0, 3, 7], dim: [0, 3, 6], aug: [0, 4, 8], maj7: [0, 4, 7, 11], dom7: [0, 4, 7, 10], min7: [0, 3, 7, 10], hdim7: [0, 3, 6, 10], dim7: [0, 3, 6, 9]};
let n = 0;
for (const [q, shape] of Object.entries(CHORD)) for (let root = 50; root <= 60; root++) for (let inv = 0; inv < shape.length; inv++) {
  let notes = shape.map(i => root + i); for (let k = 0; k < inv; k++) notes = [...notes.slice(1), notes[0] + 12];
  const got = names(window.DS.review({exercise: 'accords', response_type: 'choice', level: 1, served: {audio: notes.map(midi => ({midi}))}}, {correct: true, details: {expected: q, inversion: inv}}));
  assert.equal(got.length, notes.length); got.forEach((name, i) => assert.equal(read(name)[1], notes[i] % 12, `${q} ${root} ${got}`));
  const base = got[(shape.length - inv) % shape.length], letters = got.map(x => (read(x)[0] - read(base)[0] + 7) % 7).sort(); assert.equal(letters.join(), shape.length === 3 ? '0,2,4' : '0,2,4,6', `${q} ${root} ${got}`); n++;
}
const STEP = [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6, 0];
for (let size = 1; size <= 12; size++) for (let low = 55; low <= 67; low++) for (const down of [false, true]) {
  const pair = down ? [low + size, low] : [low, low + size];
  const got = names(window.DS.review({exercise: 'intervalles', response_type: 'choice', level: down ? 4 : 3, served: {audio: pair.map((midi, i) => ({midi, t: i}))}}, {correct: true, details: {expected: String(size)}}));
  const a = read(got[down ? 1 : 0]), b = read(got[down ? 0 : 1]); assert.equal(a[1], low % 12); assert.equal(b[1], (low + size) % 12); assert.equal((b[0] - a[0] + 7) % 7, STEP[size], `${size} ${low} ${got}`); n++;
}
console.log(n, 'spellings right');
