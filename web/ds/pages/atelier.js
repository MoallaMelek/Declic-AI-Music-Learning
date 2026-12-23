'use strict';
/* L'atelier : scanner une page, écrire ce que je joue, mes mains au piano, mon accord de guitare, ma posture.
   Une activité par écran, un geste à faire, une réponse en images et en mots simples. */
(function (DS) {
  const {h, icon, fmt} = DS, {nameOf, piano: keys, melody} = DS.notes, R = DS.recorder;
  const modes = {
    scan: ['Scanner une partition', 'Prends une page en photo. DÉCLIC la lit, te la fait écouter, et elle devient un morceau à apprendre.'],
    audio: ['Transcrire ce que tu joues', 'Enregistre-toi une demi-minute. DÉCLIC reconnaît les notes et les écrit.'],
    piano: ['Tes mains au piano', 'Filme le clavier vu de dessus. DÉCLIC te dit quel doigt joue quelle note, et lequel changer.'],
    guitar: ['Ton accord de guitare', 'Filme ta main sur le manche. DÉCLIC regarde où se posent tes doigts.'],
    posture: ['Ta posture', 'Place-toi de profil, à deux mètres de la caméra. DÉCLIC te conseille pour jouer sans tension.']
  };
  const text = (s, c = 'muted') => h('p', {class: c, text: s});
  const button = (s, fn, c = 'btn') => h('button', {type: 'button', class: c, text: s, onclick: fn});
  const field = (s, input) => h('label', {class: 'at-field'}, s, input);
  const panel = (...kids) => h('section', {class: 'at-panel panel stack'}, ...kids);
  const cluster = (...kids) => h('div', {class: 'cluster'}, ...kids);
  const some = (v, one, many) => `${v} ${v > 1 ? many : one}`;
  async function request(path, options = {}) {
    const r = await fetch(path, {cache: 'no-store', ...options}), data = await r.json();
    if (!r.ok) throw Error(typeof data.detail === 'string' ? data.detail : 'Ce fichier ne convient pas.');
    return data;
  }

  // Project the rectangle onto the selected quadrilateral, including perspective.
  function project(q,u,v) {
    const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=q;
    const a=x1-x2,b=x3-x2,c=y1-y2,d=y3-y2,e=x0-x1+x2-x3,f=y0-y1+y2-y3;
    const g=(e*d-f*b)/(a*d-b*c), j=(a*f-c*e)/(a*d-b*c), w=1+g*u+j*v;
    return [((x1-x0+g*x1)*u+(x3-x0+j*x3)*v+x0)/w,((y1-y0+g*y1)*u+(y3-y0+j*y3)*v+y0)/w];
  }
  function calibration(video,mode) {
    const guitar=mode==='guitar', points=[];
    const names=guitar?['le haut du manche, côté grosse corde','le haut du manche, côté petite corde','la 12ᵉ case, côté grosse corde','la 12ᵉ case, côté petite corde']:
      ['le fond du clavier, tout à gauche','le fond du clavier, tout à droite','le bord du clavier, tout à droite','le bord du clavier, tout à gauche'];
    const guide=text(''), grid=h('canvas',{'aria-label':'Calibrage sur la vidéo'});
    const frame=h('div',{class:'at-frame'},video,grid);
    const seek=h('input',{type:'range',min:0,max:15,value:0,step:.04,'aria-label':'Image de calibration'});
    seek.oninput=()=>{video.pause();video.currentTime=+seek.value;};
    video.onloadedmetadata=()=>{seek.max=Math.min(15,video.duration);draw();};
    video.ontimeupdate=()=>{seek.value=video.currentTime;draw();};
    const controls=cluster(button('Lecture / pause',()=>video.paused?video.play():video.pause()),
      button('Annuler le dernier',()=>{points.pop();draw();}),button('Recommencer',()=>{points.length=0;draw();}));
    const coords=[0,1].map(()=>h('input',{type:'number',min:0,max:100,step:'any'}));
    const manual=h('details',{},h('summary',{text:'Placer les repères au clavier'}),
      cluster(field('X en %',coords[0]),field('Y en %',coords[1]),button('Ajouter',()=>{
        if(coords.every(x=>x.value!==''&&x.checkValidity())&&points.length<4) {
          points.push(coords.map(x=>+x.value/100));draw();
        }
      })));
    let overlay=[];
    function draw() {
      const W=grid.width=1200,H=grid.height=Math.round(W*(video.videoHeight||9)/(video.videoWidth||16));
      const c=grid.getContext('2d');
      guide.textContent=points.length<4?'Repère '+(points.length+1)+' sur 4 : touche '+names[points.length]+'.':
        'Parfait si la grille suit '+(guitar?'les cordes et les cases.':'les touches blanches.')+' Sinon, recommence.';
      function line(a,b) {
        c.beginPath();c.moveTo(a[0]*W,a[1]*H);c.lineTo(b[0]*W,b[1]*H);
        c.strokeStyle='#001c25';c.lineWidth=4;c.stroke();c.strokeStyle='#50f5d6';c.lineWidth=2;c.stroke();
      }
      function dot([x,y],n,color) {
        c.beginPath();c.arc(x*W,y*H,16,0,2*Math.PI);c.fillStyle=color;c.fill();
        c.fillStyle='#12161a';c.font='bold 21px sans-serif';c.textAlign='center';c.fillText(n,x*W,y*H+7);
      }
      if(points.length===4) {
        const q=guitar?[points[0],points[2],points[3],points[1]]:points;
        const turns=q.map(([x,y],i)=>{
          const [u,v]=q[(i+1)%4],[a,b]=q[(i+2)%4];return (u-x)*(b-v)-(v-y)*(a-u);
        });
        if(!turns.every(v=>v>.001)&&!turns.every(v=>v<-.001)){
          guide.textContent='Ces repères se croisent. Appuie sur Recommencer.';return;
        }
        const at=(x,y)=>project(q,x,y);
        const count=guitar?12:52;
        for(let i=0;i<=count;i++) {
          const u=guitar?2*(1-2**(-i/12)):i/count;
          line(at(u,0),at(u,1));
        }
        const k=guitar?5:1;
        for(let i=0;i<=k;i++)line(at(0,i/k),at(1,i/k));
      }
      points.forEach((pt,i)=>dot(pt,i+1,'#6df8e3'));
      const sample=overlay.find(x=>Math.abs(x[0]-video.currentTime)<.065);
      if(sample)sample[1].forEach((pt,i)=>dot(pt,i+1,'#ffc15a'));
    }
    grid.onclick=e=>{
      if(points.length>=4)return;
      video.pause();
      const r=grid.getBoundingClientRect();
      points.push([(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]);draw();
    };
    draw();
    return {points,view:h('div',{class:'stack'},guide,frame,seek,controls,manual),overlay:o=>{overlay=o;draw();}};
  }


  // ------------------------------------------------------------ résultats, en images et en mots simples
  const CHORD = {C: 'Do', G: 'Sol', D: 'Ré', A: 'La', E: 'Mi', Am: 'La mineur', Em: 'Mi mineur', Dm: 'Ré mineur', E7: 'Mi 7', A7: 'La 7', D7: 'Ré 7', G7: 'Sol 7', Cmaj7: 'Do majeur 7'};
  const FINGER = {1: 'pouce', 2: 'index', 3: 'majeur', 4: 'annulaire', 5: 'petit doigt', index: 'index', middle: 'majeur', ring: 'annulaire', pinky: 'petit doigt'};
  const STRING = {'low E': 'grosse corde de Mi', A: 'corde de La', D: 'corde de Ré', G: 'corde de Sol', B: 'corde de Si', 'high e': 'petite corde de Mi'};
  const ACCENTS = {tete: 'tête', Tete: 'Tête', reference: 'référence', epaule: 'épaule', Epaule: 'Épaule', epaules: 'épaules', Epaules: 'Épaules', cote: 'côté', repartis: 'répartis', arriere: 'arrière', releve: 'relève', Leve: 'Lève', leve: 'lève', legerement: 'légèrement', Ramene: 'Ramène', ramene: 'ramène', machoire: 'mâchoire', Relache: 'Relâche', relache: 'relâche', hauteur: 'hauteur', siege: 'siège', ecrase: 'écrase', baisse: 'baisse', cotes: 'côtes', a: 'a'};
  const accent = s => String(s).replace(/[A-Za-zÀ-ÿ]+/g, w => ACCENTS[w] || w).replace(/ a (la|l['’]|hauteur|ta) ?/g, (m, x) => ` à ${x}${x.endsWith("'") || x.endsWith('’') ? '' : ' '}`).replace("s'affaisses", 's’affaisses');
  // Au piano, la mélodie seule d'abord quand la prise en est une ; tout ce qui a été détecté reste à un geste.
  function heardNotes(r, media) {
    const one = DS.notes.single(r.notes), can = r.instrument !== 'violon' && one.notes.length < r.notes.length && one.notes.length > 2, slot = h('div'), count = h('p', {class: 'big-fact', 'aria-live': 'polite'}); let stop = () => {};
    const choices = [['Une note à la fois', one.notes, 'Je garde la note la plus nette à chaque attaque.'], ['Toutes les notes', r.notes, 'Tout ce que j’ai détecté, accords et résonances compris.']], say = h('p', {class: 'fine'});
    const bar = h('div', {class: 'chips', role: 'group', 'aria-label': 'Ce que tu as joué'}, choices.map(([t], i) => h('button', {type: 'button', class: 'chip', text: t, onclick: () => show(i)})));
    function show(i) { stop(); keys.stop(); const [, list, why] = choices[i]; [...bar.children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))); count.textContent = `J’ai entendu ${some(list.length, 'note', 'notes')}`; say.textContent = can ? why : ''; const v = lineOf({...r, notes: list}, media); stop = v.stop; slot.replaceChildren(v.node); }
    show(can && one.likely ? 0 : 1);
    return [count, can ? bar : null, can ? say : null, slot].filter(Boolean);
  }
  function lineOf(r, media) {
    // Le temps joué, sans inventer de mesure : une seconde vaut deux temps.
    const from = Math.min(...r.notes.map(n => n.start)), song = {title: r.title, meter: 4, notes: r.notes.map(n => [(n.start - from) * 2, Math.max(.25, Math.min(8, (n.end - n.start) * 2)), n.pitch])};
    const view = melody(song, {label: `${r.notes.length} notes entendues`, onPick: i => { if (media) { media.currentTime = Math.max(0, r.notes[i].start - .05); media.play(); } else keys.note(r.notes[i].pitch, .8); }});
    let on = false;
    const listen = button('Écouter les notes', () => { if (on) { keys.stop(); on = false; view.now(-1); listen.textContent = 'Écouter les notes'; return; } on = true; listen.textContent = 'Arrêter'; media?.pause();
      keys.play(song.notes, 120, {onNote: i => view.now(i), onEnd: () => { on = false; view.now(-1); listen.textContent = 'Écouter les notes'; }}); }, 'btn btn-primary');
    return {stop: () => { on = false; }, node: h('section', {class: 'stagebox on-stage stack'}, r.notes.length > 60 ? h('div', {class: 'line-scroll', style: 'max-height:420px', tabindex: '0', role: 'group', 'aria-label': 'Notes entendues'}, view.node) : view.node, cluster(listen, media ? button('Écouter ma prise', () => { keys.stop(); media.paused ? (media.currentTime = 0, media.play()) : media.pause(); }) : null))};
  }
  function hands(r) {
    const seen = r.notes.filter(n => n.detector >= .5 && /^[LR][1-5]$/.test(n.finger || '')), odd = seen.filter(n => n.check || n.verdict === 'review_recommended');
    if (!seen.length) return [h('p', {class: 'big-fact', text: 'Je n’ai pas bien vu tes doigts'}), text('Vérifie la lumière et les quatre repères, et garde les deux mains dans l’image.')];
    const side = (k, label) => { const list = seen.filter(n => n.finger[0] === k); return h('div', {class: 'stack'}, h('h3', {text: label}), list.length ? h('ol', {class: 'finger-list'}, list.slice(0, 60).map(n => h('li', {class: odd.includes(n) ? 'is-check' : null}, nameOf(n.pitch), h('small', {text: FINGER[n.finger[1]]})))) : text('Elle n’a pas joué.')); };
    return [h('p', {class: 'big-fact', text: odd.length ? `${some(odd.length, 'doigt à revoir', 'doigts à revoir')} sur ${seen.length} notes` : 'Tes doigts sont bien placés'}),
      text(odd.length ? 'Les notes en pointillé se jouent d’habitude avec un autre doigt. Ce n’est pas interdit : essaie, et garde ce qui est confortable.' : `Sur les ${seen.length} notes que j’ai pu voir, tes doigts suivent les habitudes des pianistes.`),
      h('div', {class: 'hands'}, side('L', 'Main gauche'), side('R', 'Main droite')), odd.length ? h('ul', {class: 'fixes'}, odd.slice(0, 5).map(n => h('li', {}, h('span', {text: `à ${Math.floor(n.start)} s`}), h('p', {}, 'Le ', h('b', {text: nameOf(n.pitch)}), ` joué avec ${n.finger[1] === '1' ? 'le pouce' : `l’${FINGER[n.finger[1]]}`.replace('l’majeur', 'le majeur').replace('l’petit', 'le petit')} : ${({same_finger: 'ce doigt vient de jouer une autre touche, la main doit sauter.', reach: 'l’écart est grand pour ce doigt.', crossed: 'les doigts se croisent.'})[n.check] || 'un autre doigt demanderait moins d’effort.'}`)))) : null, seen.length < r.notes.length ? text(`${some(r.notes.length - seen.length, 'note jouée hors de ma vue', 'notes jouées hors de ma vue')}.`, 'fine') : null];
  }
  function guitar(g, media) {
    if (!g.positions.length || !g.geometry_ok) return [h('p', {class: 'big-fact', text: 'Je n’ai pas bien vu ta main'}), text('Garde le manche bien à plat dans l’image, tiens l’accord sans bouger, puis replace les quatre repères.')];
    const hints = g.positions.map(p => p.hint), observe = g.chord === 'observe', chord = CHORD[g.chord] || g.chord;
    const title = observe ? 'Voilà où sont tes doigts' : hints.includes('WRONG') ? `Un doigt semble à côté pour l’accord ${chord}` : hints.includes('CORRECT') ? `Ton accord ${chord} a l’air juste` : `Je ne suis pas sûr pour l’accord ${chord}`;
    return [h('p', {class: 'big-fact', text: title}), h('ul', {class: 'log'}, g.positions.slice(0, 6).map(p => h('li', {}, h('div', {}, h('p', {text: p.fingers.map(f => `${FINGER[f.finger] || f.finger} : ${STRING[f.string] || f.string}, case ${f.fret}`).join(' ; ')}), media ? button('Revoir ce moment', () => { media.currentTime = p.start; media.play(); }) : null)))),
      text('La caméra peut se tromper d’une case. Fie-toi aussi à ton oreille : l’accord sonne clair ?', 'fine')];
  }
  function posture(p, media) {
    if (!p.samples.length || p.coverage < .3) return [h('p', {class: 'big-fact', text: 'Je ne t’ai pas bien vu'}), text('Recule un peu : la tête, le dos et les genoux doivent être dans l’image. Reste immobile les six premières secondes.')];
    const seen = new Map(); for (const s of p.samples) { const k = accent(s.rule); if (!seen.has(k)) seen.set(k, {n: 0, at: s.start}); seen.get(k).n++; }
    const good = /^(Bonne|Bien|Parfait|Posture|OK|Tres|Très|Continue|Garde cette)/i, list = [...seen.entries()].sort((a, b) => b[1].n - a[1].n), advice = list.filter(([k]) => !good.test(k)), ok = p.samples.length - advice.reduce((a, x) => a + x[1].n, 0);
    return [h('p', {class: 'big-fact', text: !advice.length ? 'Tu te tiens bien !' : ok > p.samples.length / 2 ? 'Presque parfait' : 'Un petit ajustement'}),
      h('ul', {class: 'advice'}, (advice.length ? advice : list).slice(0, 3).map(([k, v]) => h('li', {}, icon(advice.length ? 'user' : 'check'), h('div', {}, h('p', {text: k}), media ? button('Voir ce moment', () => { media.currentTime = v.at; media.play(); }, 'link-button') : null)))), text('C’est un conseil de musicien, pas un avis médical. Si tu as mal, arrête et parles-en à quelqu’un.', 'fine')];
  }
  // Avec une partition de référence : ce qui a été retrouvé, et l'évolution depuis la prise précédente.
  function comparison(r) {
    const a = r.alignment, c = r.comparison, out = [];
    if (a) out.push(h('h3', {text: a.coverage < .5 ? 'Je n’arrive pas à suivre la partition' : `${a.matched} notes de la partition retrouvées sur ${a.expected}`}), text(a.coverage < .5 ? 'La vitesse ou le départ ne correspondent sans doute pas. Pour un morceau entier, utilise plutôt « Jouer en entier » : DÉCLIC s’y adapte à ta vitesse.' : a.missing.length ? `Pas retrouvées : ${[...new Set(a.missing.slice(0, 8).map(n => nameOf(n.pitch)))].join(', ')}.` : 'Toutes les notes y sont.'));
    if (c?.state === 'compared') out.push(text(c.after_ms < c.before_ms - 5 ? 'Tu es plus proche du tempo que la dernière fois.' : c.after_ms > c.before_ms + 5 ? 'La dernière fois, tu étais un peu plus dans le tempo.' : 'Aussi précis que la dernière fois.'));
    return out;
  }
  // Les chiffres, pour qui sait les lire. Fermé au départ.
  function musician(r) {
    const pc = x => Math.round(x * 100) + ' %', ms = x => x == null ? 'non mesuré' : Math.round(x) + ' ms', rows = [];
    if (r.alignment) rows.push(['Décalage médian', ms(r.alignment.median_ms)], ['Dispersion médiane', ms(r.alignment.mad_ms)], ['Notes en plus', r.alignment.extra.length]);
    if (r.comparison?.state === 'compared') rows.push(['Écart médian, avant puis maintenant', `${ms(r.comparison.before_ms)}, ${ms(r.comparison.after_ms)}`]);
    if (r.coordination) rows.push(['Attaques évaluées par GraphNet', r.coordination.summary.notes], ['Décalage médian GraphNet', ms(r.coordination.summary.median_offset_ms)], [`Attaques à moins de ${r.coordination.summary.tolerance_ms} ms`, pc(r.coordination.summary.within_tolerance)]);
    if (r.notation) rows.push(['Tempo écrit', `${Math.round(r.notation.bpm)} à la noire`], ['Mesure', r.notation.meter]);
    if (r.piano) rows.push(['Notes avec main visible', pc(r.piano.coverage)], ['Doigtés retenus', r.piano.confident]);
    if (r.guitar) rows.push(['Images analysées', r.guitar.frames], ['Positions stables', r.guitar.positions.length]);
    if (r.posture) rows.push(['Corps détecté', pc(r.posture.coverage)], ['Calibration', r.posture.calibrated ? 'faite' : 'incomplète']);
    if (r.posture?.samples.some(s => s.neural)) rows.push(['Avis du réseau, indicatif', [...new Set(r.posture.samples.filter(s => s.neural).map(s => s.neural))].slice(0, 3).join(', ')]);
    if (r.elapsed_s) rows.push(['Temps de calcul', `${Math.round(r.elapsed_s)} s`]);
    if (r.models) rows.push(['Modèles', Object.values(r.models).join(', ')]);
    const labels = {not_visible: 'main masquée', uncertain: 'incertain', likely_appropriate: 'usuel', review_recommended: 'peu courant'};
    const table = r.notes?.length ? h('div', {class: 'at-scroll', tabindex: '0', style: 'max-height:340px;overflow:auto', role: 'group', 'aria-label': 'Note par note'}, h('table', {}, h('thead', {}, h('tr', {}, ['Début', 'Note', 'Durée', r.alignment ? 'Écart' : null, r.piano ? 'Doigt' : null, r.piano ? 'Confiance' : null].filter(Boolean).map(x => h('th', {scope: 'col', text: x})))),
      h('tbody', {}, r.notes.slice(0, 400).map(n => h('tr', {}, h('td', {text: `${n.start.toFixed(2)} s`}), h('td', {text: `${nameOf(n.pitch)}${Math.floor(n.pitch / 12) - 1}`}), h('td', {text: `${(n.end - n.start).toFixed(2)} s`}), r.alignment ? h('td', {text: n.delta_ms == null ? 'en plus' : ms(n.delta_ms)}) : null, r.piano ? h('td', {text: n.detector >= .5 ? `${n.finger.replace('L', 'G').replace('R', 'D')}, ${labels[n.verdict] || ''}` : 'non vu'}) : null, r.piano ? h('td', {text: n.detector == null ? '' : pc(n.detector)}) : null))))) : null;
    const extra = (r.missing || []).filter(m => !/Confiance|partition de référence/.test(m));
    return h('details', {}, h('summary', {text: 'Détails pour musiciens'}), h('div', {class: 'stack'}, h('table', {}, h('tbody', {}, rows.map(([k, v]) => h('tr', {}, h('th', {scope: 'row', text: k}), h('td', {text: String(v)}))))), ...extra.map(m => text(m, 'fine')), table));
  }
  function report(r, url, media, save, remove) {
    const item = panel(h('h2', {text: r.title}));
    if (r.piano) item.append(...hands(r).filter(Boolean));
    if (r.guitar) item.append(...guitar(r.guitar, media).filter(Boolean));
    if (r.posture) item.append(...posture(r.posture, media).filter(Boolean));
    if (r.notes) {
      if (!r.piano && !r.notes.length) item.append(h('p', {class: 'big-fact', text: 'Je n’ai entendu aucune note'}));
      if (r.notes.length) item.append(...(r.piano ? [lineOf(r, media).node] : heardNotes(r, media)), text('Écoute et compare : je peux oublier une note ou en confondre deux.', 'fine'));
      if (r.notation) item.append(h('h3', {text: 'Ta partition'}), window.violinSheet(url + '/export/musicxml'));
      else if (r.engraving?.preview) item.append(h('h3', {text: 'Ta partition'}), h('img', {class: 'at-scan', src: 'data:image/svg+xml;base64,' + r.engraving.preview, alt: 'Partition proposée, première page'}));
      const file = (ext, label) => h('a', {class: 'btn', download: 'declic.' + ext, href: url + '/export/' + ext, text: label});
      if (r.notes.length) item.append(h('details', {}, h('summary', {text: 'Télécharger pour un logiciel de musique'}), cluster(file('mid', 'Fichier MIDI'), file('musicxml', 'Partition MusicXML'))));
    }
    item.append(...comparison(r), musician(r));
    item.append(save ? cluster(button('Garder dans mes progrès', save, 'btn btn-primary')) : cluster(button('Supprimer', remove)));
    return item;
  }

  let dispose = () => {};
  window.addEventListener('pagehide', () => dispose());
  DS.boot({page: 'workshop', title: 'Atelier', needsProfile: true, load});
  async function load(ctx) {
    dispose();
    const base = '/api/atelier/' + encodeURIComponent(ctx.id), query = new URLSearchParams(location.search);
    const config = await request('/api/atelier/status?warm=true');
    if (ctx.stale()) return null;
    if (!query.get('mode') && !query.get('prise') && !query.get('instrument')) {
      const rows = await request(base + '/history').catch(() => []);
      return h('div', {class: 'page'}, h('header', {class: 'page-head'}, h('h1', {text: 'L’atelier'}), h('p', {text: 'Montre ou fais écouter ce que tu joues. DÉCLIC regarde, écoute, et te dit quoi améliorer.'})),
        h('a', {class: 'on-stage tool-lead', href: '/web/atelier.html?mode=scan'}, DS.plates.tool('camera'), h('span', {}, h('strong', {text: 'Scanner une partition'}), h('small', {text: 'Pose la page à plat et prends-la en photo. DÉCLIC lit les notes, te les fait écouter, et la page devient un morceau à apprendre.'}), h('span', {class: 'btn btn-primary btn-big', text: 'Scanner une page'}))), DS.toolList(9, 1),
        rows.length ? h('section', {class: 'block'}, h('h2', {text: 'Tes prises gardées'}), h('ul', {class: 'log'}, rows.slice(0, 10).map(r => h('li', {}, h('a', {href: '/web/atelier.html?prise=' + r.id}, h('h3', {text: r.title}), h('span', {class: 'fine', text: fmt.dateShort(r.created_at)})))))) : null);
    }
    let gen = 0, job = null, blob = null, stream = null, media = null, take = null, closeReader = null, instrumentName = query.get('instrument') === 'violon' ? 'violon' : 'piano';
    const title = h('h1'), lead = h('p'), sketch = h('div'), content = h('div', {class: 'at-main'}), out = h('div', {class: 'at-result', 'aria-live': 'polite', tabindex: -1}), msg = h('div', {class: 'at-message', role: 'status'});
    const past = h('section', {class: 'block', hidden: true, 'aria-labelledby': 'past'});
    const say = (s, error = false) => { msg.setAttribute('role', error ? 'alert' : 'status'); msg.replaceChildren(s); };
    function stopCamera() { stream?.getTracks().forEach(x => x.stop()); stream = null; }
    function reset() {
      gen++; take?.cancel(); take = null; stopCamera(); keys.stop();
      if (job) fetch(job, {method: 'DELETE', keepalive: true}).catch(() => {});
      job = null; media?.pause(); media = null; if (blob) URL.revokeObjectURL(blob); blob = null;
      closeReader?.(); closeReader = null; out.replaceChildren(); say('');
    }
    const lifetime = new AbortController();
    dispose = () => { lifetime.abort(); reset(); };
    window.addEventListener('storage', e => { if (e.key === 'declic-learner' && e.newValue !== ctx.id) reset(); }, {signal: lifetime.signal});
    document.addEventListener('visibilitychange', () => { if (document.hidden && stream && !ctx.stale()) stopCamera(); }, {signal: lifetime.signal});
    async function refresh(mode) {
      const rows = (await request(base + '/history')).filter(r => r.mode === mode); if (ctx.stale()) return;
      past.hidden = !rows.length;
      past.replaceChildren(h('h2', {id: 'past', text: 'Tes prises gardées'}), h('ul', {class: 'log'}, rows.slice(0, 8).map(r => h('li', {}, h('a', {href: '/web/atelier.html?prise=' + r.id, onclick: e => { e.preventDefault(); open(r.id); }}, h('h3', {text: r.title}), h('span', {class: 'fine', text: fmt.dateShort(r.created_at)}))))));
    }
    function face(mode) { title.textContent = modes[mode][0]; lead.textContent = modes[mode][1]; sketch.replaceChildren(DS.plates.tool({scan: 'camera', audio: 'pen', piano: 'hand', guitar: 'guitar', posture: 'user'}[mode])); document.title = modes[mode][0] + ' · DÉCLIC'; }
    async function open(id) {
      reset(); const url = base + '/history/' + encodeURIComponent(id), current = gen;
      try {
        const r = await request(url); if (ctx.stale() || gen !== current) return;
        face(r.mode); content.replaceChildren(cluster(button('Nouvelle prise', () => choose(r.mode), 'btn btn-primary'), r.targets ? button('Rejouer le même passage', () => choose(r.mode, r)) : null));
        out.replaceChildren(report(r, url, null, null, async () => {
          if (!await DS.confirmDialog({title: 'Supprimer cette prise ?', body: 'Tes autres progrès ne changent pas.', confirm: 'Supprimer', danger: true})) return;
          try { await request(url, {method: 'DELETE'}); choose(r.mode); } catch (e) { say(e.message, true); }
        }));
        out.focus(); await refresh(r.mode);
      } catch (e) { say(e.message, true); }
    }
    // Une photo de téléphone pèse plusieurs Mo : 2600 pixels suffisent largement au lecteur.
    async function lighten(file) {
      if(file.size<1500000&&/^image\/(png|jpeg)$/.test(file.type))return file;
      const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});
      const ratio=Math.min(1,2600/Math.max(bitmap.width,bitmap.height));
      const canvas=h('canvas',{width:Math.round(bitmap.width*ratio),height:Math.round(bitmap.height*ratio)});
      const pen=canvas.getContext('2d');pen.fillStyle='white';pen.fillRect(0,0,canvas.width,canvas.height);
      pen.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
      return new Promise((ok,no)=>canvas.toBlob(x=>x?ok(x):no(Error('Image illisible.')),'image/jpeg',.92));
    }
    function original(r) {
      return h('div', {class: 'stack'}, text('Voici ce qu’a repéré le réseau de neurones de l’équipe. Il sert de second regard : la partition au-dessus ne vient pas de lui.'), h('img', {class: 'at-scan', src: 'data:image/jpeg;base64,' + r.preview, alt: 'Symboles repérés par le réseau'}));
    }
    function scanPage(current){
      const input=h('input',{type:'file',accept:'image/png,image/jpeg,image/webp','aria-label':'Page de musique'});
      const busy=on=>{input.disabled=sample.disabled=on;cancel.hidden=!on;};
      let page=null,reader=null;
      async function run(body,detail){
        if(job)await request(job,{method:'DELETE'}).catch(()=>{});
        if(ctx.stale()||current!==gen)return null;
        const {token}=await request(base+'/scan'+(detail?'?detail=true':''),{method:'POST',body});
        const path=base+'/jobs/'+token;
        if(ctx.stale()||current!==gen){fetch(path,{method:'DELETE'}).catch(()=>{});return null;}
        job=path;
        for(let wait=250;;wait=Math.min(900,wait+60)){
          const result=await request(path);
          if(current!==gen||ctx.stale())return null;
          if(result.state==='failed')throw Error(result.message);
          if(result.state==='ready')return result.result;
          say('Je lis ta partition…');
          msg.append(h('progress',{'aria-label':'Lecture de la partition'}));
          await new Promise(resolve=>setTimeout(resolve,wait));
        }
      }
      async function inspect(file){
        busy(true);out.replaceChildren();say('Préparation de l’image…');
        try{
          page=await lighten(file);
          const result=await run(page,false);
          if(!result)return;
          const path=job;
          reader?.dispose();
          reader=window.ScoreReader.open(result.reading,{
            send:body=>request(path+'/review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),
            usePractice:async(xml,bpm)=>{const song=await DS.addSong(ctx.id,xml,xml.name.replace(/\.musicxml$/,''),bpm);location.assign('/web/jouer.html#'+song.id);},
            again:()=>choose('scan'),
            detail:async e=>{
              const b=e.currentTarget;b.disabled=true;b.textContent='Un instant…';
              try{const second=await run(page,true);if(second)b.closest('details').append(original(second.review));say('');}
              catch(x){say(x.message,true);}
              finally{b.hidden=true;}
            }});
          closeReader=()=>reader.dispose();
          out.replaceChildren(panel(reader.view));say('');out.focus();
          out.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
        }catch(e){if(current===gen)say(e.name==='InvalidStateError'?'Cette image ne peut pas être ouverte. Choisis un fichier PNG ou JPEG.':e.message,true);}
        finally{busy(false);}
      }
      const sample=button('Essayer avec l’Hymne à la joie',async()=>{
        try{inspect(await (await fetch('/web/assets/omr/exemple.jpg')).blob());}catch(e){say('Exemple indisponible.',true);}
      });
      const cancel=button('Annuler',()=>choose('scan'));cancel.hidden=true;
      input.addEventListener('change',()=>{if(input.files[0])inspect(input.files[0]);});
      content.replaceChildren(panel(h('label',{class:'at-drop'},icon('staff'),h('strong',{text:'Prendre une photo ou choisir une image'}),h('small',{text:'Une partition imprimée, bien à plat, bien éclairée, sans ombre.'}),input),
        cluster(sample,cancel)));
    }
    const STAGE = [[/audio|note|onset|transcri|musc|écoute/i, 'J’écoute les notes…'], [/main/i, 'Je regarde tes mains…'], [/partition|écriture/i, 'J’écris la partition…'], [/posture|corps/i, 'Je regarde ta posture…']];
    const stage = p => (STAGE.find(([re]) => re.test(p?.stage || '')) || [0, 'Un instant…'])[1];
    async function wait(path, current) {
      for (;;) {
        const state = await request(path); if (current !== gen || ctx.stale()) return null;
        if (state.state === 'failed') throw Error(state.message); if (state.state === 'ready') return state.result;
        say(stage(state.progress)); msg.append(h('progress', {'aria-label': 'Analyse en cours'})); await new Promise(ok => setTimeout(ok, 600));
      }
    }
    const keep = (path, mode) => async e => { const b = e.currentTarget; b.disabled = true;
      try { await request(path + '/archive', {method: 'POST'}); b.textContent = 'Gardé dans tes progrès'; await refresh(mode); } catch (err) { b.disabled = false; say(err.message, true); } };

    function choose(mode, previous = null) {
      reset(); face(mode); if (previous) instrumentName = previous.instrument; const current = gen;
      history.replaceState(null, '', location.pathname + '?mode=' + mode + (mode === 'audio' && instrumentName === 'violon' ? '&instrument=violon' : ''));
      refresh(mode).catch(() => {});
      if (mode === 'scan') return scanPage(current);
      const audio = mode === 'audio', pose = mode === 'posture', gtr = mode === 'guitar', hand = mode === 'piano', violin = audio && instrumentName === 'violon';
      const missing = config.missing[violin ? 'violin' : mode];
      if (missing.length) { content.replaceChildren(panel(h('h2', {text: 'Pas disponible sur cet ordinateur'}), text('Il manque une ressource pour cette activité. Les autres fonctionnent normalement.'), h('a', {class: 'btn', href: '/web/atelier.html', text: 'Revenir'}))); return; }
      const card = panel(), preview = h('div', {class: 'stack', hidden: true}), go = button(audio ? 'Écrire les notes' : 'Regarder ma vidéo', run, 'btn btn-primary btn-big'), cancel = button('Annuler', () => choose(mode)); go.hidden = cancel.hidden = true;
      const chips = (values, get, set, label) => { const box = h('div', {class: 'chips', role: 'group', 'aria-label': label}, values.map(([v, t]) => h('button', {type: 'button', class: 'chip', 'aria-pressed': String(get() === v), text: t, onclick: e => { set(v); [...box.children].forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); }}))); return box; };
      let chord = 'observe', who = 'piano', file = null, cal = null;
      const written = h('input', {type: 'checkbox'}), number = (min, max, value) => h('input', {type: 'number', min, max, step: 'any', value: value ?? null});
      const adv = {ref: h('input', {type: 'file', accept: '.mid,.midi,.xml,.musicxml,.mxl'}), perf: h('input', {type: 'file', accept: '.mid,.midi'}), part: h('input', {maxlength: 80}), bpm: number(20, 320), first: number(0, 30, previous ? previous.alignment?.first_s ?? 0 : 0),
        tempo: number(20, 320, previous?.notation?.bpm), meter: h('select', {}, ['4/4', '3/4', '2/4', '6/8'].map(v => h('option', {value: v, text: v, selected: previous?.notation?.meter === v}))), graph: h('input', {type: 'checkbox', checked: !!previous?.coordination}), pose: h('input', {type: 'checkbox'})};
      const advanced = () => pose ? null : h('details', {open: !!previous}, h('summary', {text: 'Réglages pour musiciens'}), h('div', {class: 'stack', style: 'padding-bottom:12px'},
        previous ? text(`Même passage que « ${previous.title} » : ${previous.targets.length} notes.`) : null,
        (audio || hand) && !previous ? h('div', {class: 'at-fields'}, field('Partition à comparer (MusicXML ou MIDI)', adv.ref), field('Partie, s’il y en a plusieurs', adv.part), field('Vitesse, en noires par minute', adv.bpm)) : null,
        audio || hand ? field('Première note attendue à (secondes)', adv.first) : null,
        violin ? h('div', {class: 'at-fields'}, field('Tempo à écrire', adv.tempo), field('Mesure à écrire', adv.meter)) : null, violin ? h('label', {}, adv.graph, ' Mesurer aussi les avances et les retards') : null,
        hand ? field('MIDI enregistré en même temps que la vidéo', adv.perf) : null, (hand || gtr) && !config.missing.posture.length ? h('label', {}, adv.pose, ' Regarder aussi la posture') : null));
      if (audio) card.append(h('h2', {text: 'Tu joues de quoi ?'}), chips([['piano', 'Piano'], ['violon', 'Violon']], () => instrumentName, v => { instrumentName = v; choose('audio'); }, 'Instrument'));
      if (gtr) card.append(h('h2', {text: 'Quel accord tiens-tu ?'}), chips([['observe', 'Je ne sais pas'], ...config.chords.map(c => [c, CHORD[c] || c])], () => chord, v => { chord = v; }, 'Accord'));
      if (pose) card.append(h('h2', {text: 'Quel est ton instrument ?'}), chips([['piano', 'Piano'], ['guitare', 'Guitare'], ['violon', 'Violon'], ['batterie', 'Batterie']], () => who, v => { who = v; }, 'Instrument'));
      const clip = h('input', {type: 'file', accept: audio ? 'audio/*,video/*' : 'video/mp4,.mp4', 'aria-label': audio ? 'Enregistrement' : 'Vidéo', onchange: () => attach(clip.files[0])});
      const drop = h('label', {class: 'at-drop'}, icon(audio ? 'rhythm' : 'play'), h('strong', {text: audio ? 'Choisir un enregistrement' : 'Choisir une vidéo'}), h('small', {text: audio ? 'Les 30 premières secondes sont écoutées.' : 'Une vidéo MP4 de 15 secondes, caméra immobile.'}), clip);
      async function attach(f) {
        if (!f || current !== gen) return; say('');
        try { if (audio) { say('Je prépare le son…'); f = (await R.fromFile(f, 29.5)).file; if (current !== gen) return; say(''); } else if (f.size > 48000000) throw Error('Cette vidéo est trop lourde. Quinze secondes suffisent.'); }
        catch (e) { return say(e.message, true); }
        show(f);
      }
      function show(f) {
        out.replaceChildren(); media?.pause(); if (blob) URL.revokeObjectURL(blob);
        file = f; blob = URL.createObjectURL(f); media = h(audio ? 'audio' : 'video', {controls: audio || pose, preload: 'metadata', playsinline: true, src: blob});
        media.onerror = () => { if (gen === current) say('Je ne peux pas lire cette vidéo. Essaie un fichier MP4 filmé avec un téléphone.', true); };
        cal = audio || pose ? null : calibration(media, mode); preview.hidden = go.hidden = false; preview.replaceChildren(cal ? cal.view : media); preview.scrollIntoView({block: 'nearest'});
      }
      if (audio) {
        const level = R.meter(), clock = text('Je t’écoute.'), live = h('div', {class: 'listening on-stage stagebox', hidden: true}, h('strong', {text: 'Joue maintenant'}), level.node, clock, button('J’ai fini', () => end(), 'btn btn-primary btn-big'));
        const start = button('M’enregistrer', async () => {
          say(''); try { take = await R.record({longest: 29.5, onLevel: (v, t) => { level.set(v); clock.textContent = `${Math.floor(t)} secondes sur 30`; }, onFull: () => end()}); } catch (e) { return say(e.message, true); }
          if (current !== gen) { take.cancel(); take = null; return; } live.hidden = false; start.hidden = drop.hidden = preview.hidden = go.hidden = true;
        }, 'btn btn-primary btn-big');
        async function end() { const t = take; take = null; if (!t) return; const made = await t.stop(); if (current !== gen) return; live.hidden = true; start.hidden = drop.hidden = false; start.textContent = 'Recommencer';
          if (made.seconds < 1) return say('C’est trop court. Recommence.', true); if (made.peak < .006) say('Je n’entends presque rien. Rapproche-toi du micro et recommence.', true); show(made.file); }
        card.append(cluster(start), live);
      }
      if (pose && navigator.mediaDevices) card.append(cluster(camera()), text('La caméra s’allume seulement quand tu appuies. Rien n’est enregistré.', 'fine'));
      if (hand) card.append(h('ol', {class: 'start-list'}, ['Pose le téléphone au-dessus du clavier, sans le bouger.', 'Les notes graves sont à gauche de l’image.', 'Joue un petit passage de quinze secondes.'].map((t, i) => h('li', {}, h('strong', {text: String(i + 1)}), h('span', {text: t})))));
      card.append(drop, preview);
      if (audio && !violin && config.engraving) card.append(h('label', {class: 'fine'}, written, ' Dessiner aussi la partition (un peu plus long)'));
      card.append(...[advanced(), cluster(go, cancel)].filter(Boolean)); content.replaceChildren(card);

      function camera() {
        const camera = button('Allumer la caméra', async () => {
          if (stream) { stopCamera(); if (job) request(job + '/finish', {method: 'POST'}).catch(() => {}); return; }
          camera.disabled = true;
          try {
            const capture = await navigator.mediaDevices.getUserMedia({audio: false, video: {width: 640, height: 480}});
            if (ctx.stale() || current !== gen) { capture.getTracks().forEach(x => x.stop()); return; }
            stream = capture;
            const live=h('video',{autoplay:true,muted:true,playsinline:true});
            const canvas=h('canvas',{width:640,height:480});
            const paint=canvas.getContext('2d');
            live.srcObject=stream;await live.play();
            if(ctx.stale()||current!==gen)return;
            const hint=h('p',{class:'big-fact',text:'Reste immobile quelques secondes…'});
            const overlay=h('canvas',{width:640,height:480,style:'pointer-events:none'});
            const pen=overlay.getContext('2d');
            preview.hidden=false;preview.replaceChildren(h('div',{class:'at-frame'},live,overlay),hint);
            const options={mode,title:'Ma posture, '+new Date().toLocaleDateString('fr-FR',{day:'numeric',month:'long'}),instrument:who};
            if(job)fetch(job,{method:'DELETE'}).catch(()=>{});
            const {token}=await request(base+'/live',{method:'POST',body:JSON.stringify(options),headers:{'Content-Type':'application/json'}});
            const path=base+'/jobs/'+token;
            if(ctx.stale()||current!==gen){fetch(path,{method:'DELETE'}).catch(()=>{});return;}
            job=path;out.replaceChildren();file=null;
            clip.disabled=true;
            camera.disabled=false;camera.textContent='J’ai fini';
            while(current===gen&&!ctx.stale()) {
              const state=await request(path);
              if(current!==gen||ctx.stale())return;
              if(state.state==='failed')throw Error(state.message);
              if(state.state==='ready') {
                say('');
                out.replaceChildren(report(state.result,path,null,keep(path,mode)));
                break;
              }
              const p=state.progress||{};
              hint.textContent=p.feedback?.message?accent(p.feedback.message):'Reste immobile quelques secondes…';
              if(!stream&&state.state==='working')await request(path+'/finish',{method:'POST'}).catch(()=>{});
              if(stream&&['Prêt','Direct'].includes(p.stage)){
                paint.drawImage(live,0,0,640,480);
                const jpeg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.78));
                if(ctx.stale()||gen!==current)break;
                if(!stream)continue;
                await fetch(path+'/frame',{method:'PUT',body:jpeg});
                pen.clearRect(0,0,640,480);
                for(const [x,y] of p.feedback?.points||[]) {
                  pen.fillStyle='#76f7cf';pen.beginPath();pen.arc(x*640,y*480,5,0,Math.PI*2);pen.fill();
                }
              }
              await new Promise(resolve=>setTimeout(resolve,110));
            }
          } catch (e) { if (gen === current) say(({NotAllowedError: 'La caméra n’est pas autorisée. Touche le cadenas à côté de l’adresse de la page, autorise-la, puis réessaie.', NotFoundError: 'Je ne trouve pas de caméra sur cet appareil. Tu peux choisir une vidéo.', NotReadableError: 'La caméra est déjà utilisée par une autre application. Ferme-la, puis réessaie.'})[e.name] || (/fetch|network/i.test(e.message) ? 'La connexion s’est coupée. Réessaie.' : e.message), true); }
          finally { if (gen === current) { stopCamera(); camera.disabled = clip.disabled = false; camera.textContent = 'Allumer la caméra'; preview.replaceChildren(); preview.hidden = true; } }
        }, 'btn btn-primary btn-big');
        return camera;
      }
      async function run() {
        if (!file || stream) return say(audio ? 'Enregistre-toi d’abord.' : 'Choisis d’abord une vidéo.', true);
        if (cal && cal.points.length !== 4) return say('Place les quatre repères sur l’image.', true);
        const name = ({audio: 'Ta mélodie du ', piano: 'Tes mains, le ', guitar: 'Ton accord, le ', posture: 'Ta posture, le '})[mode] + new Date().toLocaleDateString('fr-FR', {day: 'numeric', month: 'long'});
        const options = {title: name, mode, written: written.checked, instrument: audio ? instrumentName : pose ? who : gtr ? 'guitare' : 'piano', points: cal?.points || [], chord: gtr ? chord : null, repeat_id: previous?.id || null, reference_part: adv.part.value.trim() || null, bpm: adv.bpm.value ? +adv.bpm.value : null, first: +adv.first.value || 0,
          notation_bpm: adv.tempo.value ? +adv.tempo.value : null, meter: adv.meter.value, with_coordination: violin && adv.graph.checked, with_pose: adv.pose.checked};
        if (options.with_coordination && !previous && !adv.ref.files.length) return say('Pour mesurer les avances et les retards, ajoute la partition.', true);
        const data = new FormData(); data.append('options', JSON.stringify(options)); data.append('clip', file); if (adv.ref.files.length) data.append('reference', adv.ref.files[0]); if (adv.perf.files.length) data.append('performance', adv.perf.files[0]);
        if (job) fetch(job, {method: 'DELETE'}).catch(() => {});
        out.replaceChildren(); say('J’envoie ta prise…'); go.disabled = true; cancel.hidden = false; if (cal) cal.view.inert = true;
        try {
          const {token} = await request(base + '/jobs', {method: 'POST', body: data}), path = base + '/jobs/' + token;
          if (ctx.stale() || current !== gen) { fetch(path, {method: 'DELETE'}).catch(() => {}); return; }
          job = path; const r = await wait(path, current); if (!r) return; say('');
          if (r.guitar) cal.overlay(r.guitar.overlay);
          out.replaceChildren(report(r, path, media, keep(path, mode))); out.focus({preventScroll: true}); out.scrollIntoView({block: 'start'});
        } catch (e) { if (gen === current) say(e.message, true); }
        finally { go.disabled = false; if (current === gen && cal) cal.view.inert = false; cancel.hidden = true; }
      }
    }
    const uid = query.get('prise'), wanted = query.get('mode');
    if (uid) await open(uid); else choose(modes[wanted] ? wanted : query.get('instrument') === 'violon' ? 'audio' : 'scan');
    return h('div', {class: 'page'}, h('a', {class: 'back', href: '/web/atelier.html'}, icon('back'), 'L’atelier'), h('header', {class: 'page-head tool-head'}, h('div', {class: 'stack'}, title, lead), sketch), h('div', {class: 'at-main'}, content, msg, out), past);
  }
})(window.DS);
