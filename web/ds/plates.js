'use strict';
/* Les planches : un petit dessin gravé sur la laque pour chaque exercice et chaque outil. Celles des exercices se touchent :
   elles jouent un exemple, et la note que l'on entend s'allume. Ce sont des illustrations, jamais des résultats. */
(function (DS) {
  const {h, icon} = DS, W = 320, H = 180;
  const n = (x, y, i, c = '', r = 1) => `<ellipse class="pn ${c}"${i == null ? '' : ` data-i="${i}"`} cx="${x}" cy="${y}" rx="${10 * r}" ry="${7 * r}" transform="rotate(-20 ${x} ${y})"/>`;
  const line = (x1, y1, x2, y2, c = 'pl') => `<path class="${c}" d="M${x1} ${y1}L${x2} ${y2}"/>`;
  const staff = (x1, x2, top, gap = 12) => [0, 1, 2, 3, 4].map(k => line(x1, top + k * gap, x2, top + k * gap)).join('');
  const tail = (x, y, w, c = '') => `<path class="pt ${c}" d="M${x + 4} ${y}h${w}"/>`;
  const word = (x, y, s, c = '') => `<text class="pw ${c}" x="${x}" y="${y}" text-anchor="middle">${s}</text>`;
  const keyboard = (x, y, w, h2, count, lit = {}) => { const k = w / count; let s = ''; for (let i = 0; i < count; i++) s += `<rect class="pk-w"${lit[i] != null ? ` data-i="${lit[i]}"` : ''} x="${x + i * k + .7}" y="${y}" width="${k - 1.4}" height="${h2}" rx="2"/>`; for (let i = 0; i < count - 1; i++) if (![2, 6].includes(i % 7)) s += `<rect class="pk-b" x="${x + (i + 1) * k - k * .29}" y="${y}" width="${k * .58}" height="${h2 * .6}" rx="1.5"/>`; return s; };

  // Chaque exemple : ce que l'on voit, et ce que l'on entend ([temps, durée, hauteur]) ; data-i relie les deux.
  const EXAMPLES = {
    'hauteur-comparaison': [`${line(30, 124, 290, 124)}${line(30, 60, 290, 60)}${tail(96, 120, 74)}${n(96, 120, 0, '', 1.5)}<path class="pa" d="M128 104Q164 62 200 62" marker-end="none"/>${tail(214, 60, 60)}${n(214, 60, 1, '', 1.5)}`, [[0, 1.4, 60], [1.6, 1.6, 67]], 96, 'une note, puis une autre plus aiguë'],
    'hauteur-seuil': [`${[[44, 40, 140], [114, 58, 122], [184, 74, 106], [254, 84, 96]].map(([x, a, b], i) => n(x, b, i * 2, '', 1.1) + n(x + 26, a, i * 2 + 1, '', 1.1)).join('')}${line(30, 90, 296, 90, 'pd')}`, [[0, .5, 60], [.5, .8, 67], [1.6, .5, 60], [2.1, .8, 64], [3.2, .5, 60], [3.7, .8, 62], [4.8, .5, 60], [5.3, 1, 61]], 110, 'des paires de notes de plus en plus proches'],
    intervalles: [`${staff(30, 290, 62)}${n(110, 122, 0, '', 1.2)}${line(92, 122, 128, 122)}${n(210, 86, 1, '', 1.2)}<path class="pa" d="M110 150V160H210V108"/>${word(160, 153, '?', 'big')}`, [[0, 1.2, 60], [1.3, 1.8, 67]], 96, 'Do puis Sol'],
    accords: [`${staff(30, 290, 56)}${n(110, 104, 0, '', 1.15)}${n(110, 92, 0, '', 1.15)}${n(110, 80, 0, '', 1.15)}${word(110, 152, 'joyeux')}${n(212, 104, 1, '', 1.15)}${n(212, 92, 1, 'g', 1.15)}${n(212, 80, 1, '', 1.15)}${word(212, 152, 'triste')}`, [[0, 1.8, 64, 0], [0, 1.8, 67, 0], [0, 1.8, 71, 0], [2.2, 2, 64, 1], [2.2, 2, 67, 1], [2.2, 2, 72, 1]], 80, 'un accord joyeux, puis un accord triste'],
    melodies: [`${line(24, 64, 296, 64)}${[[56, 70], [116, 52], [176, 40], [236, 58]].map(([x, y], i) => tail(x, y, 34) + n(x, y, i)).join('')}${line(24, 138, 296, 138)}${[[56, 144], [116, 126], [176, 150], [236, 132]].map(([x, y], i) => tail(x, y, 34, i === 2 ? 'g' : '') + n(x, y, i + 4, i === 2 ? 'g' : '')).join('')}`, [[0, .9, 60], [1, .9, 64], [2, .9, 67], [3, 1.2, 62], [5, .9, 60], [6, .9, 64], [7, .9, 59], [8, 1.4, 62]], 132, 'deux mélodies, la troisième note change'],
    echo: [`${[[70, 52], [120, 36], [170, 20], [220, 44]].map(([x, y], i) => tail(x, y + 8, 26) + n(x, y + 8, i)).join('')}${keyboard(34, 92, 252, 74, 7, {0: 0, 2: 1, 4: 2, 1: 3})}`, [[0, .9, 60], [1, .9, 64], [2, .9, 67], [3, 1.4, 62]], 112, 'quatre notes à rejouer'],
    pulsation: [`${[44, 102, 160, 218, 276].map((x, i) => line(x, 58, x, 122, 'pd') + n(x, 90, i, i > 2 ? 'o' : '', 1.35)).join('')}${word(102, 154, 'avec les clics')}${word(247, 154, 'tout seul')}`, [[0, .3, 79], [1, .3, 79], [2, .3, 79], [3, .3, 72], [4, .3, 72]], 92, 'cinq battements réguliers'],
    rythmes: [`${line(24, 60, 296, 60)}${[40, 104, 136, 168, 232].map((x, i) => n(x, 60, i, '', 1.1)).join('')}${line(24, 128, 296, 128)}${[40, 104, 168, 200, 232].map((x, i) => n(x, 128, i + 5, i === 3 ? 'g' : '', 1.1)).join('')}`, [[0, .4, 72], [1, .4, 72], [1.5, .4, 72], [2, .4, 72], [3, .7, 72], [5, .4, 72], [6, .4, 72], [7, .4, 72], [7.5, .4, 72], [8, .7, 72]], 116, 'deux rythmes presque pareils'],
    'rythme-echo': [`${line(24, 62, 296, 62)}${[40, 120, 160, 200, 268].map((x, i) => n(x, 62, i, '', 1.2)).join('')}<rect class="pp" x="96" y="104" width="128" height="50" rx="5"/><rect class="pf" x="96" y="149" width="128" height="5"/>`, [[0, .4, 72], [1, .4, 72], [1.5, .4, 72], [2, .4, 72], [2.9, .8, 72]], 100, 'un rythme à taper'],
    lecture: [`${staff(30, 290, 54, 14)}@clef@${n(196, 82, 0, '', 1.35)}<path class="ps" d="M210 78V30"/>`, [[0, 2, 71]], 80, 'un Si écrit sur la portée'],
    degres: [`${[0, 1, 2, 3, 4, 5, 6].map(i => `<path class="pl" d="M${36 + i * 37} ${146 - i * 17}h30"/>` + n(51 + i * 37, 134 - i * 17, i, i === 4 ? 'g' : '')).join('')}`, [[0, .5, 60], [.5, .5, 62], [1, .5, 64], [1.5, .5, 65], [2, 1.2, 67], [3.2, .5, 69], [3.7, 1.2, 71]], 116, 'la gamme, marche par marche'],
    cadences: [`${staff(30, 252, 58)}${[[62, 100], [108, 88], [154, 76], [200, 88]].map(([x, y], i) => n(x, y, i, '', 1.1)).join('')}<path class="pl" d="M270 52V112"/><path class="ps" d="M280 52V112"/>${word(275, 150, '?', 'big')}`, [[0, .9, 64], [1, .9, 67], [2, .9, 71], [3, 2, 67], [3, 2, 59, 3], [3, 2, 55, 3]], 100, 'une phrase qui reste en suspens']};

  const svg = body => document.importNode(new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false">${body.replace('@clef@', window.MusicGlyphs ? `<path class="pc" d="${window.MusicGlyphs.clef_G}" transform="translate(52 96) scale(.056 -.056)"/>` : '')}</svg>`, 'image/svg+xml').documentElement, true);
  let stopLast = null;
  function example(id) {
    const [body, notes, bpm, say] = EXAMPLES[id] || []; if (!body) return null;
    const box = h('button', {type: 'button', class: 'plate', 'aria-label': `Écouter un exemple : ${say}`}); box.append(svg(body), h('span', {class: 'plate-play'}, icon('play'), 'Écouter un exemple'));
    const light = i => box.querySelectorAll('[data-i]').forEach(e => e.classList.toggle('is-lit', Number(e.dataset.i) === i));
    const end = () => { light(-1); box.classList.remove('is-playing'); if (stopLast === end) stopLast = null; };
    box.addEventListener('click', () => {
      const again = box.classList.contains('is-playing'); if (stopLast) stopLast(); DS.notes.piano.stop(); if (again) return;
      box.classList.add('is-playing'); stopLast = end; DS.notes.piano.play(notes, bpm, {onNote: i => { if (stopLast === end) light(notes[i][3] ?? i); }, onEnd: end});
    });
    return box;
  }

  // Les outils : ce que l'on montre à gauche, ce que l'on reçoit à droite.
  const wave = [8, 20, 34, 22, 46, 60, 38, 24, 50, 66, 44, 26, 14, 30, 18, 8];
  const TOOL = {
    camera: `<g transform="rotate(-5 160 92)"><rect class="pw-page" x="92" y="20" width="136" height="148" rx="3"/>${[38, 76, 114].map(y => [0, 1, 2, 3, 4].map(k => `<path class="pi" d="M106 ${y + k * 5}H214"/>`).join('') + [120, 142, 164, 186, 204].map((x, i) => `<ellipse class="pi-n" cx="${x}" cy="${y + [15, 10, 5, 12, 8][(i + y) % 5]}" rx="4.400" ry="3.100" transform="rotate(-20 ${x} ${y + 10})"/>`).join('')).join('')}</g><path class="pg" d="M62 44V18H90M230 18H258V44M258 136V162H230M90 162H62V136"/><path class="pg scan-beam" d="M70 92H250"/>`,
    pen: `${wave.map((v, i) => `<path class="pv" d="M${24 + i * 8} ${90 - v / 2}v${v}"/>`).join('')}<path class="pa" d="M166 90H186M179 83l8 7l-8 7"/>${[56, 68, 80, 92, 104].map(y => line(206, y, 300, y)).join('')}${n(222, 104)}${n(248, 92)}${n(274, 80)}${['Do', 'Mi', 'Sol'].map((s, i) => word(222 + i * 26, 140, s)).join('')}`,
    user: `<circle class="ps" cx="142" cy="40" r="15"/><path class="ps" d="M140 56Q132 86 138 116M138 116L186 120L184 158M140 68L164 92L200 88"/><path class="pg dash" d="M118 26V152"/>${[[140, 60], [138, 116], [164, 92], [200, 88], [186, 120]].map(([x, y]) => `<circle class="pb" cx="${x}" cy="${y}" r="5"/>`).join('')}<path class="pl2" d="M116 122H158V160M120 122V160M204 96H262V160M204 96V104H262"/>`,
    hand: `${keyboard(20, 60, 280, 100, 8)}${[[73, 132, 1], [108, 128, 2], [143, 126, 3], [178, 128, 4], [213, 134, 5]].map(([x, y, f]) => `<circle class="pdot" cx="${x}" cy="${y}" r="13"/><text class="pfn" x="${x}" y="${y + 5}" text-anchor="middle">${f}</text>`).join('')}<path class="ps" d="M73 114Q78 40 142 26Q208 34 213 116M108 112Q112 58 130 42M143 110V38M178 112Q174 58 158 42"/>`,
    guitar: `${[0, 1, 2, 3, 4, 5].map(i => `<path class="ps" style="stroke-width:${3 - i * .4}" d="M40 ${40 + i * 21}H292"/>`).join('')}<path class="pz" d="M40 36V149"/>${[100, 164, 228].map(x => line(x, 40, x, 145, 'pl2')).join('')}${[[70, 61, 1], [134, 103, 2], [134, 124, 3]].map(([x, y, f]) => `<circle class="pdot" cx="${x}" cy="${y}" r="13"/><text class="pfn" x="${x}" y="${y + 5}" text-anchor="middle">${f}</text>`).join('')}`,
    rhythm: `<path class="band" d="M20 72H300V108H20Z"/>${[40, 82, 124, 166, 208, 250, 288].map((x, i) => n(x, [90, 86, 92, 136, 89, 93, 90][i], null, i === 3 ? 'g o' : '')).join('')}${word(166, 168, 'trop tard', 'g')}`,
    group: `${[46, 92, 138].map((y, k) => line(24, y, 296, y) + [48, 104, 160, 216, 272].map((x, i) => n(k === 1 && i === 3 ? x + 17 : x, y, null, k === 1 && i === 3 ? 'g o' : '')).join('')).join('')}${[48, 104, 160, 216, 272].map(x => line(x, 26, x, 158, 'pd')).join('')}`};
  function tool(id) { return h('span', {class: 'plate is-still', 'aria-hidden': 'true'}, svg(TOOL[id] || '')); }
  DS.plates = {example, tool};
})(window.DS);
