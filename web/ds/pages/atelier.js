'use strict';
/* L'atelier : scanner une page, écrire ce que je joue, mes mains au piano, mon accord de guitare, ma posture.
   Une activité par écran, un geste à faire, une réponse en images et en mots simples. */
(function (DS) {
  const {h, icon, fmt} = DS, {nameOf, piano: keys, melody} = DS.notes, R = DS.recorder;
  const modes = {
    scan: ['Scanner une partition', 'Prends une page en photo. DÉCLIC la lit, te la fait écouter, et elle devient un morceau à apprendre.'],
    audio: ['Transcrire ce que tu joues', 'Enregistre-toi, ou choisis un son. DÉCLIC reconnaît les notes et les écrit.'],
    piano: ['Tes mains au piano', 'Filme le clavier vu de dessus. DÉCLIC te dit quel doigt a joué quelle note.'],
    guitar: ['Ton accord de guitare', 'Filme ta main sur le manche. DÉCLIC regarde où se posent tes doigts. C’est un essai : la caméra se trompe parfois d’une case.'],
    posture: ['Ta posture', 'Place-toi de profil, à deux mètres de la caméra. DÉCLIC te conseille pour jouer sans tension.']
  };
  const text = (s, c = 'muted') => h('p', {class: c, text: s});
  const button = (s, fn, c = 'btn') => h('button', {type: 'button', class: c, text: s, onclick: fn});
  const field = (s, input) => h('label', {class: 'at-field'}, s, input);
  const panel = (...kids) => h('section', {class: 'at-panel panel stack'}, ...kids);
  const cluster = (...kids) => h('div', {class: 'cluster'}, ...kids);
  const some = (v, one, many) => `${v} ${v > 1 ? many : one}`;
  async function request(path, options = {}) {
    // Un envoi insiste si DÉCLIC est occupé ; une lecture isolée supporte une petite coupure.
    let r = null;
    if (options.patient) { const {patient, ...rest} = options; r = await R.send(path, {cache: 'no-store', ...rest}, patient); if (!r) return {}; }
    else for (let lost = 0; !r;) { try { r = await fetch(path, {cache: 'no-store', ...options}); } catch (e) { if (options.method || ++lost > 5) throw Error('La connexion est coupée. Vérifie-la, puis réessaie.'); await new Promise(ok => setTimeout(ok, 1500)); } }
    const data = await r.json().catch(() => ({}));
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
    const names=guitar?['la barre au bout du manche, là où est la tête, sur la grosse corde','la même barre, sur la petite corde','la 12ᵉ ligne de métal, à côté des deux points blancs, sur la grosse corde','la même ligne, sur la petite corde']:
      ['le fond du clavier, tout à gauche','le fond du clavier, tout à droite','le bord du clavier, tout à droite','le bord du clavier, tout à gauche'];
    const guide=text(''), grid=h('canvas',{'aria-label':'Calibrage sur la vidéo'});
    const frame=h('div',{class:'at-frame'},video,grid);
    const seek=h('input',{type:'range',min:0,max:60,value:0,step:.04,'aria-label':'Image de calibration'});
    seek.oninput=()=>{video.pause();video.currentTime=+seek.value;};
    video.onloadedmetadata=()=>{seek.max=Math.min(60,video.duration);draw();};
    video.ontimeupdate=()=>{seek.value=video.currentTime;draw();};
    const controls=cluster(button('Lecture / pause',()=>video.paused?video.play():video.pause()),
      button('Annuler le dernier',()=>{points.pop();draw();}),button('Recommencer',()=>{points.length=0;draw();}));
    const coords=[0,1].map(()=>h('input',{type:'number',min:0,max:100,step:'any'}));
    const manual=h('details',{},h('summary',{text:'Sans souris : taper la position des repères'}),
      cluster(field('De gauche à droite, en %',coords[0]),field('De haut en bas, en %',coords[1]),button('Ajouter',()=>{
        if(coords.every(x=>x.value!==''&&x.checkValidity())&&points.length<4) {
          points.push(coords.map(x=>+x.value/100));draw();
        }
      })));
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
    }
    grid.onclick=e=>{
      if(points.length>=4)return;
      video.pause();
      const r=grid.getBoundingClientRect();
      points.push([(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]);draw();
    };
    draw();
    const view=h('div',{class:'stack'},guide,frame,seek,controls,manual);
    // Après l'analyse la vidéo passe dans le résultat ; on peut la reprendre pour replacer les repères.
    return {points,view,back:()=>{video.pause();video.controls=false;const box=video.closest('.pose-box');frame.replaceChildren(video,grid);view.insertBefore(frame,seek);if(box)box.remove();view.hidden=false;draw();view.scrollIntoView({block:'center'});}};
  }


  // ------------------------------------------------------------ résultats, en images et en mots simples
  const CHORD = {C: 'Do', G: 'Sol', D: 'Ré', A: 'La', E: 'Mi', Am: 'La mineur', Em: 'Mi mineur', Dm: 'Ré mineur', E7: 'Mi 7', A7: 'La 7', D7: 'Ré 7', G7: 'Sol 7', Cmaj7: 'Do majeur 7', Fmaj7: 'Fa majeur 7', Cadd9: 'Do add 9'};
  const FINGER = {1: 'pouce', 2: 'index', 3: 'majeur', 4: 'annulaire', 5: 'petit doigt', index: 'index', middle: 'majeur', ring: 'annulaire', pinky: 'petit doigt'};
  // Les noms du détecteur, de la corde la plus grave à la plus aiguë.
  const STRINGS = ['E6 (low E)', 'A5', 'D4', 'G3', 'B2', 'e1 (high e)'], STRING = {'E6 (low E)': 'grosse corde de Mi', A5: 'corde de La', D4: 'corde de Ré', G3: 'corde de Sol', B2: 'corde de Si', 'e1 (high e)': 'petite corde de Mi'};
  const ACCENTS = {tete: 'tête', Tete: 'Tête', reference: 'référence', epaule: 'épaule', Epaule: 'Épaule', epaules: 'épaules', Epaules: 'Épaules', cote: 'côté', repartis: 'répartis', arriere: 'arrière', releve: 'relève', Leve: 'Lève', leve: 'lève', legerement: 'légèrement', mentonniere: 'mentonnière', determine: 'déterminé', mesure: 'mesuré', bouge: 'bougé', Verifie: 'Vérifie', camera: 'caméra', placee: 'placée', etapes: 'étapes', Presque: 'Presque',  Ramene: 'Ramène', ramene: 'ramène', machoire: 'mâchoire', Relache: 'Relâche', relache: 'relâche', hauteur: 'hauteur', siege: 'siège', ecrase: 'écrase', baisse: 'baisse', cotes: 'côtes', a: 'a'};
  /* Les conseils du détecteur de posture, un par un : un titre court, puis la phrase. */
  const POSE = [[/^Redresse le dos/, 'Redresse le dos', 'Grandis-toi, sans te pencher vers le clavier.'], [/^Grandis-toi/, 'Grandis-toi', 'Répartis ton poids sur les deux pieds et ne te penche pas vers le violon.'], [/^Remonte la guitare/, 'Remonte la guitare', 'Rapproche-la de ton buste au lieu de te pencher dessus.'],
    [/^Redresse le buste/, 'Redresse le buste', 'Monte un peu le siège si besoin.'], [/^Redresse ton dos/, 'Redresse le dos', ''], [/^Ton dos penche/, 'Reviens au centre', 'Ton dos penche sur le côté. Garde les épaules bien au-dessus des hanches.'], [/^Tu t'affaisses/, 'Ne t’appuie pas en arrière', 'Reviens au centre, sans te reposer sur le dossier.'],
    [/^Ton dos a bouge/, 'Reprends ta position du début', 'Ton dos a bougé en cours de route.'], [/^Ta tete avance : rentre/, 'Rentre le menton', 'Ta tête avance. Monte la partition à hauteur des yeux.'], [/^Ta tete avance : repose/, 'Ramène la tête', 'Repose la mâchoire sur la mentonnière, sans pousser le cou.'], [/^Leve les yeux/, 'Lève les yeux', 'Ne baisse pas la tête vers le manche.'],
    [/^Garde la tete/, 'Garde la tête haute', 'Au-dessus des épaules, le regard devant toi.'], [/^Ramene la tete/, 'Ramène la tête', 'Au-dessus des épaules.'], [/^Menton trop haut/, 'Baisse un peu le menton', ''], [/^Ta tete a bouge/, 'Ramène la tête', 'Elle a bougé en cours de route. Remets-la au-dessus des épaules.'],
    [/^Relache l'epaule/, 'Relâche l’épaule', 'N’écrase pas la mentonnière en la montant.'], [/^Relache les epaules/, 'Relâche les épaules', 'Laisse-les descendre et respire.'], [/^Tes coudes sont trop hauts/, 'Baisse les coudes', 'Relâche les épaules, les coudes à hauteur du clavier.'], [/^Tes avant-bras montent/, 'Redescends les mains', 'Au niveau du clavier, avant-bras presque horizontaux.'],
    [/^Tes avant-bras descendent/, 'Remonte les mains', 'Au niveau du clavier, avant-bras presque horizontaux.'], [/^Tes mains sont tres hautes/, 'Baisse les mains', 'Elles sont près des épaules. Ramène-les au niveau du clavier.'], [/^Tes bras sont leves/, 'Baisse les bras', 'Avant-bras presque horizontaux, devant le clavier.'], [/^Tes mains sont lachees/, 'Lève les avant-bras', 'À l’horizontale, coudes pliés.'],
    [/^Tes bras sont trop tendus/, 'Plie un peu les coudes', 'Ramène les mains près du clavier.'], [/^Tes coudes sont tres plies/, 'Ouvre un peu les bras', 'Les mains vers le clavier.'], [/^Une main est/, 'Mets tes mains à la même hauteur', 'L’une est beaucoup plus haute que l’autre.'], [/^Ton coude est tres ferme/, 'Ouvre un peu le coude', 'Remonte le manche pour ne pas plier le poignet.'],
    [/^Ton bras est trop tendu/, 'Rapproche la guitare', 'Ton bras est trop tendu. Garde le coude plié.'], [/^Tes bras pendent/, 'Prends ta position de jeu', 'Avant-bras devant le ventre, coudes pliés.'], [/^Tes mains sont trop hautes/, 'Baisse les avant-bras', 'Devant le ventre, coudes pliés.'], [/^Tes bras sont trop ouverts/, 'Rapproche tes mains', 'Avant-bras devant le ventre.'],
    [/^Ton bras s'ecarte/, 'Rapproche le coude du corps', 'Pose l’avant-bras sur le bord de la guitare, sans monter l’épaule.'], [/^Tes bras sont croises/, 'Décroise les bras', 'Pose les mains sur le clavier.'], [/^Siege trop bas/, 'Monte ton siège', 'Tes genoux sont plus hauts que ton bassin.'], [/^Tabouret trop bas/, 'Monte ton tabouret', 'Tes avant-bras resteront horizontaux.'],
    [/^Siege trop haut/, 'Baisse ton siège', 'Pour poser les pieds à plat.'], [/^Tu es debout/, 'Assieds-toi', 'Cet instrument se joue assis, et je te verrai mieux.'], [/^Position debout/, 'Tu es debout', '']];
  // Ce que la caméra n'a pas pu voir n'est ni un défaut ni un compliment : c'est dit à part.
  const UNSEEN = [[/DOS n'est pas mesure|montrer (tes|ta) (hanches|tete)|voir tes hanches/i, 'ton dos : recule pour montrer tes hanches'], [/montre tes genoux|Genoux hors cadre/i, 'si tu es assis ou debout : montre tes genoux'], [/Vue de face/i, 'ton dos : place-toi de profil']], FINE = /^(Bonne posture|Dos, tete et epaules OK|Rien d'anormal)/;
  const accent = s => { const p = POSE.find(([re]) => re.test(s)); return p ? `${p[1]}.${p[2] ? ` ${p[2]}` : ''}` : plainPose(s); };
  const plainPose = s => FINE.test(s) ? 'Bonne posture, continue comme ça !' : String(s).replace(/[A-Za-zÀ-ÿ]+/g, w => ACCENTS[w] || w).replace(/ a (la|l['’]|hauteur|ta) ?/g, (m, x) => ` à ${x}${x.endsWith("'") || x.endsWith('’') ? '' : ' '}`).replace("s'affaisses", 's’affaisses');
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
  /* Le doigté, comme un professeur : ce qui est bon, ce qu'il faut changer, à quel moment, et quel doigt prendre à la place.
     Rouge : une règle de doigté n'est pas suivie. Ambre : le réseau, qui a appris les doigtés habituels, en attend un autre. */
  const THE = {1: 'le pouce', 2: 'l’index', 3: 'le majeur', 4: 'l’annulaire', 5: 'le petit doigt'}, WITH = d => `${THE[d]} (${d})`, sec = t => `${t.toLocaleString('fr-FR', {minimumFractionDigits: 1, maximumFractionDigits: 1})} s`;
  const WHY = {same: n => `Ce doigt ${n.with.start < n.start ? 'vient de jouer' : 'doit jouer juste après'} ${nameOf(n.with.pitch)}. Pour passer d’une touche à l’autre sans couper le son, change de doigt.`, crossed: () => 'Tes doigts se croisent. Au piano, seul le pouce passe sous les autres.', thumb_five: () => 'Le pouce passe mal sous le petit doigt. Passe-le plus tôt, après le majeur ou l’annulaire.',
    wide: () => 'L’écart est très grand pour ces deux doigts : la main se crispe.', thumb_black: () => 'Le pouce est court : sur une touche noire, il fait reculer toute la main.'};
  const RULES = [['Un doigt par touche', 'Deux touches différentes à la suite, deux doigts différents.'], ['Pas de doigts croisés', 'Seul le pouce passe sous les autres, ou les autres au-dessus de lui.'], ['Le pouce passe tôt', 'Après l’index, le majeur ou l’annulaire. Jamais après le petit doigt.'], ['Pouce sur les touches blanches', 'Quand un autre doigt peut prendre la touche noire.'], ['Pas d’écart forcé', 'La main reste ouverte sans tirer.']];
  const kindOf = n => n.rule ? 'bad' : n.usual_fingers ? 'soft' : n.sound ? 'ok' : null;
  const CHAINS = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [0, 9, 10, 11, 12], [0, 13, 14, 15, 16], [0, 17, 18, 19, 20]];
  function hand(pen, W, H, pts, playing) {
    const at = i => [pts[i][0] * W, pts[i][1] * H], unit = Math.max(2, W / 420), path = (list, color, w) => { for (const [c, k] of [['rgba(10,8,12,.6)', w + unit], [color, w]]) { pen.strokeStyle = c; pen.lineWidth = k; pen.lineCap = pen.lineJoin = 'round'; pen.beginPath(); list.forEach((i, n) => n ? pen.lineTo(...at(i)) : pen.moveTo(...at(i))); pen.stroke(); } };
    path([5, 9, 13, 17], 'rgba(255,255,255,.75)', unit); CHAINS.forEach((c, f) => { if (!playing[f + 1]) path(c, 'rgba(255,255,255,.75)', unit); });
    CHAINS.forEach((c, f) => { const k = playing[f + 1]; if (!k) return; const color = TINT[k] || '#fff'; path(c, color, unit * 3); const [x, y] = at(c[4]), R = unit * 6.5; pen.beginPath(); pen.arc(x, y, R, 0, 7); pen.fillStyle = color; pen.fill(); pen.lineWidth = unit; pen.strokeStyle = '#141014'; pen.stroke(); pen.fillStyle = '#141014'; pen.font = `700 ${R * 1.35}px sans-serif`; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillText(String(f + 1), x, y + R * .06); });
  }
  // Ce que DÉCLIC a repéré tout seul, posé très légèrement sur la vidéo : on voit d'un coup d'œil s'il a bien compris.
  function found(pen, W, H, q, places) {
    if (!q) return; const at = (x, y) => { const [a, b] = project(q, x, y); return [a * W, b * H]; }, line = (a, b, c, w) => { pen.strokeStyle = c; pen.lineWidth = w; pen.beginPath(); pen.moveTo(...a); pen.lineTo(...b); pen.stroke(); }, unit = Math.max(1, W / 900);
    for (const x of places) { line(at(x, 0), at(x, 1), 'rgba(12,8,12,.45)', unit * 2.6); line(at(x, 0), at(x, 1), 'rgba(110,248,227,.75)', unit * 1.2); }
    for (const y of [0, 1]) line(at(places[0], y), at(places[places.length - 1], y), 'rgba(110,248,227,.75)', unit * 1.2);
  }
  const KEY_LINES = [0, ...Array.from({length: 8}, (_, o) => 2 + 7 * o), 52].map(u => u / 52), FRETS = Array.from({length: 13}, (_, i) => 2 * (1 - 2 ** (-i / 12)));
  function hands(r, media) {
    const seen = r.notes.filter(n => /^[LR][1-5]$/.test(n.finger || '') && n.detector >= .5), T = r.piano.technique, judged = seen.filter(kindOf), good = judged.filter(n => kindOf(n) === 'ok').length, red = judged.filter(n => n.rule), soft = judged.filter(n => !n.rule && n.usual_fingers);
    if (!seen.length) return [h('p', {class: 'big-fact', text: 'Je n’ai pas bien vu tes doigts'}), text('Vérifie la lumière, et garde le clavier et les deux mains dans l’image. Seule la première minute est regardée : commence à jouer tout de suite.')];
    const instead = n => n.better ? `Prends plutôt ${WITH(+n.better[1])}` : n.rule === 'crossed' ? 'Garde tes doigts dans l’ordre des touches' : 'Prends un autre doigt';
    const f = n => +n.finger[1], list = r.piano.overlay || [], view = media && list.length ? onVideo(media, [['ok', 'bon doigt'], ['bad', 'à corriger'], ['soft', 'un autre doigt est plus courant'], ['none', 'ne joue pas, ou pas sûr']], (pen, W, H, t) => {
      if (r.found) found(pen, W, H, r.points, KEY_LINES);
      const on = seen.filter(n => t >= n.start - .06 && t <= Math.max(n.end, n.start + .38)), pos = between(list, t, x => [...(x[1] || Array(21).fill(null)), ...(x[2] || Array(21).fill(null))], .3);
      if (pos) for (const [k, side] of [[0, 'L'], [21, 'R']]) { const pts = pos.pts.slice(k, k + 21); if (pts.every(Boolean)) hand(pen, W, H, pts, Object.fromEntries(on.filter(n => n.finger[0] === side).map(n => [f(n), kindOf(n) || 'none']))); }
      const n = on.find(x => x.rule) || on.find(x => x.usual_fingers) || on.find(x => x.sound) || on[0]; if (!n) return [null, 'Aucune note en ce moment'];
      return [kindOf(n), `${nameOf(n.pitch)} avec ${THE[f(n)]}`, n.rule ? instead(n) : n.usual_fingers ? `Plus courant ici : ${n.usual_fingers.map(x => WITH(+x[1])).join(' ou ')}` : n.sound ? 'Bon doigt' : 'Je ne suis pas sûr d’avoir bien vu'];
    }) : null;
    const see = n => view ? button('Voir ce moment', () => view.go(n.start + .06)) : null;
    const way = n => n.try && n.try.length > 2 ? h('p', {class: 'way'}, h('span', {text: 'Ce passage, doigt par doigt : '}), n.try.map(([m, d]) => h('span', {class: `way-note${m === n.pitch ? ' is-it' : ''}`}, nameOf(m), h('b', {text: String(d)})))) : null;
    const card = n => h('li', {class: n.rule ? 'is-bad' : 'is-soft'}, h('span', {class: 'when', text: `À ${sec(n.start)}`}), h('div', {class: 'stack', style: 'gap:8px'}, h('p', {}, 'Tu as joué ', h('b', {text: nameOf(n.pitch)}), ` avec ${WITH(f(n))}, main ${n.finger[0] === 'L' ? 'gauche' : 'droite'}. `,
      h('strong', {text: n.rule ? `${instead(n)}.` : `Les pianistes prennent plutôt ${n.usual_fingers.map(x => WITH(+x[1])).join(' ou ')}.`})), n.rule ? text(WHY[n.rule](n)) : null, n.rule ? way(n) : null, see(n)));
    const more = (items, label) => items.length ? h('details', {}, h('summary', {text: label}), h('ul', {class: 'finger-tips'}, items.map(card))) : null, share = judged.length ? good / judged.length : 0;
    const title = !judged.length ? 'Je vois tes doigts, mais pas assez nettement pour les juger' : !red.length && !soft.length ? 'Tes doigts suivent les règles !' : share >= .9 ? 'Très bons doigtés.' : share >= .7 ? 'Bons doigtés, avec quelques points à revoir.' : 'Ton doigté est à retravailler.';
    const side = (k, label) => { const own = seen.filter(n => n.finger[0] === k); return h('div', {class: 'stack'}, h('h3', {text: label}), own.length ? h('ol', {class: 'finger-list'}, own.slice(0, 80).map(n => h('li', {class: {bad: 'is-bad', soft: 'is-soft', ok: 'is-ok'}[kindOf(n)] || 'is-unsure'}, nameOf(n.pitch), h('small', {text: `${FINGER[f(n)]} ${f(n)}`})))) : text('Je ne l’ai pas vue jouer.')); };
    return [h('p', {class: 'big-fact', text: title}), judged.length ? h('p', {class: 'lead', text: `${good} bon${good > 1 ? 's' : ''} doigt${good > 1 ? 's' : ''} sur ${judged.length} notes${judged.length < r.notes.length ? ' bien vues' : ''}.${red.length ? ` ${some(red.length, 'note à corriger', 'notes à corriger')}.` : ''}`}) : null,
      red.length ? h('section', {class: 'stack'}, h('h3', {text: 'À corriger'}), h('ul', {class: 'finger-tips'}, red.slice(0, 4).map(card)), more(red.slice(4), `Voir les ${red.length - 4} autres`)) : null,
      soft.length ? more(soft, red.length || soft.length > 3 ? `Pour aller plus loin : ${some(soft.length, 'note où un autre doigt est plus courant', 'notes où un autre doigt est plus courant')}` : `${some(soft.length, 'note où un autre doigt est plus courant', 'notes où un autre doigt est plus courant')}`) : null,
      h('details', {}, h('summary', {text: 'Toutes les notes, doigt par doigt'}), h('div', {class: 'stack'}, text('1 est le pouce, 5 le petit doigt. Vert : bon doigt. Rouge : à corriger. Ambre : un autre est plus courant. Pointillé : pas assez bien vu pour juger.'), h('div', {class: 'hands'}, side('L', 'Main gauche'), side('R', 'Main droite')))),
      h('details', {}, h('summary', {text: 'Les règles que je regarde'}), h('ol', {class: 'lesson'}, RULES.map(([a, b]) => h('li', {}, h('div', {}, h('h3', {text: a}), h('p', {text: b}))))), text('Un doigté peut être différent et rester bon : ta main et ton professeur ont le dernier mot. Vus d’au-dessus, tes poignets et l’arrondi de tes doigts ne se jugent pas.', 'fine'))];
  }
  // Le manche vu de face, comme dans une méthode : grosse corde à gauche. Plein : ton doigt. Cercle vide : la place à prendre.
  const GF = {1: 'l’index', 2: 'le majeur', 3: 'l’annulaire', 4: 'le petit doigt'}, onString = s => `la ${STRING[STRINGS[s]]}`, spot = (s, f) => `${onString(s)}, case ${f}`, Cap = t => t[0].toUpperCase() + t.slice(1);
  function neck(dots) {
    if (!dots.length) return null;
    const first = Math.max(1, Math.min(...dots.map(d => d.f)) - 1), rows = Math.max(4, Math.max(...dots.map(d => d.f)) - first + 1), W = 236, X = i => 62 + i * 30, Y = f => 34 + (f - first) * 40, {svg, svgText} = DS, say = {ok: 'bien placé', bad: 'à déplacer', goal: 'place à prendre', free: 'hors de l’accord', plain: ''};
    return svg('svg', {viewBox: `0 0 ${W} ${Y(first + rows) + 14}`, width: W, class: 'neck', role: 'img', 'aria-label': dots.map(d => `${GF[d.n]} : ${spot(d.s, d.f)}${say[d.k] ? `, ${say[d.k]}` : ''}`).join(' ; ')},
      ...Array.from({length: rows + 1}, (_, i) => svg('path', {d: `M${X(0)} ${Y(first + i)}H${X(5)}`, class: first + i === 1 ? 'neck-nut' : 'neck-line'})), ...STRINGS.map((_, i) => svg('path', {d: `M${X(i)} ${Y(first)}V${Y(first + rows)}`, class: 'neck-line', 'stroke-width': 2.6 - i * .32})),
      ...['Mi', 'La', 'Ré', 'Sol', 'Si', 'Mi'].map((t, i) => svgText(X(i), 20, t, {'text-anchor': 'middle', class: 'neck-name'})), ...Array.from({length: rows}, (_, i) => svgText(X(0) - 22, Y(first + i) + 26, String(first + i), {'text-anchor': 'end', class: 'neck-name'})),
      ...dots.flatMap(d => [svg('circle', {cx: X(d.s), cy: Y(d.f) + 20, r: 12, class: `neck-dot is-${d.k}`}), svgText(X(d.s), Y(d.f) + 25, String(d.n), {'text-anchor': 'middle', class: `neck-num is-${d.k}`})]));
  }
  /* L'accord, position tenue par position tenue : bien placé, pas sûr, à corriger, avec chaque doigt et sa case.
     Sans accord choisi, rien n'est jugé : la page montre où sont les doigts, et le verdict arrive dès qu'un accord est choisi.
     Un doigt caché ou en l'air n'est jamais une faute : la caméra ne voit pas s'il appuie. */
  function guitar(g, media) {
    if (!g.positions.length || !g.geometry_ok) return [h('p', {class: 'big-fact', text: 'Je n’ai pas bien vu ta main'}), text('Montre tout le manche, de la tête à la caisse, et tiens l’accord sans bouger.')];
    const NAMES = ['index', 'middle', 'ring', 'pinky'], WORD = {right: ['ok', 'Bien placé'], unsure: ['soft', 'Pas sûr'], wrong: ['bad', 'À corriger']}, label = c => CHORD[c] || c, long = p => p.end - p.start, box = h('div', {class: 'stack'});
    const all = g.positions.map(p => ({...p, shape: p.shape || p.fingers.map(f => ({finger: NAMES.indexOf(f.finger) + 1, string: STRINGS.indexOf(f.string), fret: f.fret}))})), judged = () => (g.judge || {})[g.chord] || null;
    const view = media && (g.overlay || []).length ? onVideo(media, [['ok', 'bien placé'], ['bad', 'à déplacer'], ['none', 'pas jugé']], (pen, W, H, t) => {
      const at = between(g.overlay, t, x => x[1]), k = all.findIndex(x => t >= x.start - .05 && t <= x.end + .12), J = judged(), a = J && k >= 0 ? J.at[k] : null; if (!at) return [null, 'Hors de la partie regardée'];
      const n4 = (g.neck || []).length ? g.neck.reduce((a, b) => Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a)[1] : null; if (n4) found(pen, W, H, [n4[0], n4[2], n4[3], n4[1]], FRETS);
      const unit = Math.max(2, W / 420), of = state => new Set((a?.rows || []).filter(x => x.state === state).map(x => x.finger)), ok = of('right'), bad = of('move');
      at.pts.forEach((q, i) => { const color = TINT[ok.has(i + 1) ? 'ok' : bad.has(i + 1) ? 'bad' : 'none'], R = unit * 6.5; pen.beginPath(); pen.arc(q[0] * W, q[1] * H, R, 0, 7); pen.fillStyle = color; pen.fill(); pen.lineWidth = unit * 1.4; pen.strokeStyle = '#141014'; pen.stroke(); pen.fillStyle = '#141014'; pen.font = `700 ${R * 1.35}px sans-serif`; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillText(String(i + 1), q[0] * W, q[1] * H + R * .06); });
      if (k < 0) return [null, 'Tes doigts bougent']; if (!a) return [null, 'Aucun accord choisi', 'Choisis-en un pour avoir un avis'];
      return [WORD[a.verdict][0], WORD[a.verdict][1], `${label(g.chord)}, ${a.right} doigt${a.right > 1 ? 's' : ''} sur ${a.total}`];
    }) : null;
    const see = p => view ? button('Voir ce moment', () => view.go(p.start + Math.min(.3, long(p) / 2))) : null, when = p => `De ${p.start.toLocaleString('fr-FR', {maximumFractionDigits: 1})} à ${sec(p.end)}`;
    const line = x => x.state === 'move' ? h('li', {}, `${Cap(GF[x.finger])} est sur ${spot(...x.at)}. `, h('strong', {text: x.finger === x.want ? `Mets-le plutôt sur ${spot(x.string, x.fret)}.` : `Mets plutôt ${GF[x.want]} sur ${spot(x.string, x.fret)}.`}))
      : x.state === 'missing' ? h('li', {}, `Je ne vois pas de doigt sur ${spot(x.string, x.fret)}. `, h('strong', {text: `C’est la place de ${GF[x.want].replace(/^le /, 'ton ').replace(/^l’/, 'ton ')}.`}))
        : h('li', {}, `${Cap(GF[x.finger])} sur ${spot(x.string, x.fret)} : bien.`, x.finger === x.want ? '' : h('strong', {text: ` ${Cap(GF[x.want])} y est plus à l’aise.`}), x.back != null && x.back < .15 ? ' Avance-le un peu vers la barrette de métal, côté caisse : le son sera plus net.' : '');
    const lift = d => h('li', {}, `${Cap(GF[d.finger])} est tout près de ${onString(d.string)} et peut la gêner. `, h('strong', {text: 'Lève-le s’il la touche.'}));
    const rank = {move: 0, missing: 1, right: 2}, list = kids => h('ul', {class: 'plain-list'}, kids);
    function card(k, a) {
      const p = all[k];
      if (!a) return h('li', {}, h('span', {class: 'when', text: when(p)}), h('div', {class: 'neck-box'}, neck(p.shape.map(d => ({s: d.string, f: d.fret, n: d.finger, k: 'free'}))), h('div', {class: 'stack'}, list(p.shape.map(d => h('li', {text: `${Cap(GF[d.finger])} sur ${spot(d.string, d.fret)}.`}))), see(p))));
      const other = a.verdict === 'wrong' && p.looks && p.looks !== g.chord, dots = [...a.spare.map(d => ({s: d.string, f: d.fret, n: d.finger, k: 'free'})), ...a.rows.flatMap(x => x.state === 'right' ? [{s: x.string, f: x.fret, n: x.finger, k: 'ok'}] : [{s: x.string, f: x.fret, n: x.want, k: 'goal'}, ...(x.state === 'move' ? [{s: x.at[0], f: x.at[1], n: x.finger, k: 'bad'}] : [])])];
      return h('li', {class: `is-${WORD[a.verdict][0]}`}, h('span', {class: 'when'}, h('b', {text: WORD[a.verdict][1]}), when(p)), h('div', {class: 'neck-box'}, neck(dots), h('div', {class: 'stack'}, other ? h('p', {text: `Tes doigts forment plutôt un ${label(p.looks)}. Pour un ${label(g.chord)} :`}) : null, list([...[...a.rows].sort((x, y) => rank[x.state] - rank[y.state] || x.want - y.want).map(line), ...(a.right ? a.touch.map(lift) : [])]), see(p))));
    }
    function pick(c, scroll) { g.chord = c; render(); view?.redraw(); if (scroll) box.scrollIntoView({block: 'start'}); }
    function render() {
      const J = judged(), names = Object.keys(g.judge || {}), name = label(g.chord), n = {right: 0, unsure: 0, wrong: 0}, order = {wrong: 0, unsure: 1, right: 1}; if (J) for (const a of J.at) n[a.verdict]++;
      const keys = all.map((_, k) => k), first = new Set([...keys].sort((a, b) => (J ? order[J.at[a].verdict] - order[J.at[b].verdict] : 0) || long(all[b]) - long(all[a])).slice(0, 4)), cards = ks => h('ul', {class: 'finger-tips'}, ks.map(k => card(k, J && J.at[k]))), rest = keys.filter(k => !first.has(k));
      const choose = names.length > 1 ? h('div', {class: 'stack'}, h('h3', {text: J ? 'Vérifier un autre accord' : 'Quel accord voulais-tu jouer ?'}), h('div', {class: 'chips', role: 'group', 'aria-label': 'Accord à vérifier'}, names.map(c => h('button', {type: 'button', class: 'chip', 'aria-pressed': String(c === g.chord), text: label(c), onclick: () => pick(c, true)})))) : null;
      const title = !J ? 'Aucun accord choisi : je ne peux pas encore juger ton jeu.' : J.overall === 'right' ? `Ton ${name} est bien placé !` : J.overall === 'wrong' ? `Ton ${name} n’est pas encore en place.` : n.right ? `Ton ${name} est bien placé par moments.` : `Je ne suis pas sûr de ton ${name}.`;
      const count = [n.right ? some(n.right, 'bien placée', 'bien placées') : '', n.unsure ? some(n.unsure, 'pas sûre', 'pas sûres') : '', n.wrong ? `${n.wrong} à corriger` : ''].filter(Boolean).join(', ');
      box.replaceChildren(...[h('p', {class: 'big-fact', role: 'status', text: title}),
        J ? h('p', {class: 'lead', text: `${some(all.length, 'position tenue', 'positions tenues')} : ${count}.`}) : h('p', {class: 'lead', text: names.length ? 'Voici où sont tes doigts. Choisis un accord pour avoir un avis.' : 'Voici où étaient tes doigts.'}),
        !J && g.looks && names.length ? h('div', {class: 'cluster'}, h('p', {text: `Ça ressemble à un ${label(g.looks)}.`}), button(`Vérifier ce ${label(g.looks)}`, () => pick(g.looks, true), 'btn btn-primary')) : null, J ? null : choose,
        J && J.shift ? text(`Je compte un capodastre case ${J.shift}. Sans capodastre, c’est la même forme, ${some(J.shift, 'case', 'cases')} plus loin : l’accord porte alors un autre nom.`) : null,
        cards(keys.filter(k => first.has(k))), rest.length ? h('details', {}, h('summary', {text: rest.length > 1 ? `Voir les ${rest.length} autres positions` : 'Voir l’autre position'}), cards(rest)) : null,
        J ? h('div', {class: 'legend neck-key'}, ...[['is-ok', 'bien placé'], ['is-bad', 'à déplacer'], ['is-goal', 'place à prendre'], ['is-free', 'hors de l’accord']].map(([c, t]) => h('span', {}, h('i', {class: c}), t))) : null,
        text('1 est l’index, 2 le majeur, 3 l’annulaire, 4 le petit doigt.', 'fine'), J ? choose : null, text('C’est un essai : la caméra se trompe parfois d’une case ou d’une corde. Vérifie à l’oreille, corde par corde : chacune doit sonner clair.', 'fine')].filter(Boolean));
    }
    render(); return [box];
  }
  /* Le squelette posé sur la vidéo : vert quand la posture est bonne, rouge dès que le coach corrige quelque chose, blanc tant
     qu'il ne juge pas. La partie en cause est plus épaisse, et le conseil est écrit dessous : la couleur n'est jamais seule. */
  const BONES = [[5, 7, 'arms'], [7, 9, 'arms'], [6, 8, 'arms'], [8, 10, 'arms'], [5, 6, 'sh'], [11, 12, 'back'], [5, 11, 'back'], [6, 12, 'back'], [11, 13, 'pos'], [13, 15, 'pos'], [12, 14, 'pos'], [14, 16, 'pos']];
  const TINT = {ok: '#2fe07f', bad: '#ff2f45', soft: '#ffb52e', none: '#ffffff'};
  function bones(pen, W, H, pts, state, parts) {
    pen.clearRect(0, 0, W, H); if (!pts) return;
    const at = i => pts[i] && [pts[i][0] * W, pts[i][1] * H], mid = (a, b) => a && b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : a || b, color = TINT[state || 'none'], unit = Math.max(3, W / 210);
    const line = (a, b, part) => { if (!a || !b) return; const hot = state === 'bad' && parts.includes(part), w = unit * (hot ? 2 : 1.15);
      for (const [c, k] of [['rgba(10,8,12,.72)', w + unit * .9], [color, w]]) { pen.strokeStyle = c; pen.lineWidth = k; pen.lineCap = 'round'; pen.beginPath(); pen.moveTo(...a); pen.lineTo(...b); pen.stroke(); } };
    const face = [0, 1, 2, 3, 4].map(at).filter(Boolean), neck = mid(at(5), at(6)), hips = mid(at(11), at(12)), head = face.length ? [face.reduce((s, p) => s + p[0], 0) / face.length, face.reduce((s, p) => s + p[1], 0) / face.length] : null;
    // De profil, les deux côtés se superposent : la colonne suffit.
    const side = at(5) && at(6) && neck && hips && Math.hypot(at(5)[0] - at(6)[0], at(5)[1] - at(6)[1]) < .3 * Math.hypot(neck[0] - hips[0], neck[1] - hips[1]);
    for (const [a, b, part] of BONES) if (!(side && (a === 5 && b === 11 || a === 6 && b === 12))) line(at(a), at(b), part);
    line(neck, hips, 'back');
    if (head && neck) { const far = Math.hypot(head[0] - neck[0], head[1] - neck[1]), r = far * .5, k = Math.max(0, 1 - r / Math.max(far, 1)); line(neck, [neck[0] + (head[0] - neck[0]) * k, neck[1] + (head[1] - neck[1]) * k], 'head');
      const hot = state === 'bad' && parts.includes('head'); for (const [c, w] of [['rgba(10,8,12,.72)', unit * (hot ? 2.9 : 2)], [color, unit * (hot ? 2 : 1.15)]]) { pen.strokeStyle = c; pen.lineWidth = w; pen.beginPath(); pen.arc(...head, r, 0, 2 * Math.PI); pen.stroke(); } }
    for (let i = 5; i < 17; i++) { const p = at(i); if (!p) continue; pen.beginPath(); pen.arc(...p, unit * 1.7, 0, 2 * Math.PI); pen.fillStyle = '#fff'; pen.fill(); pen.lineWidth = unit * .9; pen.strokeStyle = color; pen.stroke(); }
  }
  /* La vidéo analysée, un dessin par-dessus et une phrase dessous. paint(pen, W, H, t) rend [état, mot, précision]. */
  function onVideo(media, legend, paint) {
    const canvas = h('canvas', {'aria-hidden': 'true', style: 'pointer-events:none'}), word = h('strong'), tip = h('span'), badge = h('p', {class: 'pose-say'}, word, tip), old = media.closest('.at-frame'), frame = h('div', {class: 'at-frame'}), box = h('div', {class: 'stack pose-box'}, frame, badge,
      h('div', {class: 'legend pose-key'}, legend.map(([k, t]) => h('span', {}, h('i', {style: `background:${TINT[k]}`, 'aria-hidden': 'true'}), t))));
    (old ? old.closest('.pose-box') || old : media).replaceWith(box); frame.append(media, canvas); media.controls = true; media.setAttribute('controlslist', 'nofullscreen');
    let last = '';
    function draw() {
      if (media.videoWidth) frame.style.maxWidth = `calc(66vh * ${media.videoWidth / media.videoHeight})`;
      const W = canvas.width = Math.min(1280, media.videoWidth || 1280), H = canvas.height = Math.round(W * (media.videoHeight || 9) / (media.videoWidth || 16)), pen = canvas.getContext('2d'); pen.clearRect(0, 0, W, H);
      const [state, a, b = ''] = paint(pen, W, H, media.currentTime), key = `${state}|${a}|${b}`; if (key === last) return; last = key; badge.dataset.state = state || 'none'; word.textContent = a; tip.textContent = b;
    }
    const follow = () => { if (!canvas.isConnected) return; draw(); if (!media.paused && !media.ended) (media.requestVideoFrameCallback ? media.requestVideoFrameCallback(follow) : requestAnimationFrame(follow)); };
    for (const e of ['play', 'pause', 'seeked', 'loadeddata', 'timeupdate']) media.addEventListener(e, () => { if (canvas.isConnected) e === 'play' ? follow() : draw(); });
    draw();
    return {box, redraw: draw, go(t) { media.pause(); media.currentTime = t; box.scrollIntoView({block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}); }};
  }
  // Les points relevés à l'instant t, glissés d'une image à l'autre ; null hors de la partie regardée.
  function between(list, t, get, far = .35) {
    if (!list.length) return null; let k = 0; while (k + 1 < list.length && list[k + 1][0] <= t + .02) k++;
    const a = list[k], b = list[k + 1]; if (Math.abs(a[0] - t) > far) return null;
    const gap = b ? b[0] - a[0] : 0, u = b && gap < .3 ? Math.max(0, Math.min(1, (t - a[0]) / gap)) : 0, P = get(a), Q = b && u ? get(b) : null;
    return {row: a, pts: P && P.map((q, i) => q && Q && Q[i] ? [q[0] + (Q[i][0] - q[0]) * u, q[1] + (Q[i][1] - q[1]) * u] : q)};
  }
  function skeleton(p, media) {
    const list = p.overlay || []; if (!media || !list.some(x => x[1].some(Boolean))) return null;
    const view = onVideo(media, [['ok', 'bonne posture'], ['bad', 'à corriger'], ['none', 'pas encore jugé']], (pen, W, H, t) => {
      const at = between(list, t, x => x[1]); if (!at) return [null, 'Hors de la partie regardée'];
      const a = at.row, hit = a[2] === 'bad' && POSE.find(([re]) => re.test(p.rules[a[4]] || '')); bones(pen, W, H, at.pts, a[2], a[3]);
      return a[2] === 'ok' ? ['ok', 'Bonne posture'] : a[2] === 'bad' ? ['bad', hit ? hit[1] : 'À corriger', hit && hit[2] ? hit[2] : ''] : [null, 'Pas encore jugé'];
    });
    // Un instant où ce conseil s'applique vraiment : le début du plus long passage, juste après qu'il a commencé.
    return {go(re) {
      let best = null, run = null; for (const x of list) { if (x[2] === 'bad' && re.test(p.rules[x[4]] || '')) { run = run ? {from: run.from, to: x[0]} : {from: x[0], to: x[0]}; if (!best || run.to - run.from > best.to - best.from) best = run; } else run = null; }
      if (!best) return false; view.go(Math.min(best.to, best.from + .12)); return true;
    }};
  }
  /* Un seul conseil principal, le plus fréquent ; les autres dessous. Ce qui va bien et ce qui n'a pas été vu sont dits à part. */
  const GUIDE = [[/^Rapproche-toi/, 'Rapproche-toi un peu : tu es trop petit dans l’image.'], [/^Eloigne-toi/, 'Recule un peu : je dois voir ta tête, tes épaules et tes hanches.'], [/^Montre tes genoux/, 'La vidéo est trop courte. Il me faut une dizaine de secondes, en restant immobile au début.'], [/^Assieds-toi/, 'Je te vois debout. Cet instrument se joue assis : vérifie l’instrument choisi.']];
  const guideOf = s => (GUIDE.find(([re]) => re.test(s || '')) || [0, 'Il me faut une dizaine de secondes de profil, en restant immobile au début : je m’en sers comme point de départ.'])[1];
  function posture(p, media) {
    if (!p.samples.length && p.coverage >= .6) return [h('p', {class: 'big-fact', text: 'Je te vois, mais pas assez pour te conseiller'}), text(guideOf(p.guide))];
    if (!p.samples.length || p.coverage < .3) return [h('p', {class: 'big-fact', text: 'Je ne t’ai pas bien vu'}), text('Recule un peu : la tête, le dos et les genoux doivent être dans l’image. Reste immobile les six premières secondes.')];
    const body = skeleton(p, media), tips = new Map(), unseen = new Set(); let fine = 0, judged = 0;
    for (const s of p.samples) {
      const hit = POSE.find(([re]) => re.test(s.rule)); for (const [re, t] of UNSEEN) if (re.test(s.rule)) unseen.add(t);
      if (hit) { judged++; if (!tips.has(hit[1])) tips.set(hit[1], {title: hit[1], say: hit[2], n: 0, at: s.start, re: hit[0]}); tips.get(hit[1]).n++; } else if (FINE.test(s.rule)) { judged++; fine++; }
    }
    if (!judged) return [h('p', {class: 'big-fact', text: 'Je ne peux pas encore te conseiller'}), text(`Je n’ai pas pu voir ${[...unseen].join(', ni ') || 'ton corps en entier'}.`)];
    const list = [...tips.values()].sort((a, b) => b.n - a.n), often = x => x.n >= .8 * judged ? 'presque tout le temps' : x.n >= .4 * judged ? 'une bonne partie du temps' : 'par moments', see = x => media ? button('Voir ce moment', () => { if (!body || !body.go(x.re)) { media.currentTime = x.at; media.play(); } }, 'link-button') : null;
    const [first, ...rest] = list, good = fine / judged;
    return [h('p', {class: 'big-fact', text: !first || good >= .9 ? 'Tu te tiens bien !' : good >= .5 ? 'Bien, dans l’ensemble.' : `${first.title}.`}),
      first && good < .9 ? h('div', {class: 'stack'}, h('p', {class: 'lead', text: `${good >= .5 ? `Un point à surveiller : ${first.title[0].toLowerCase()}${first.title.slice(1)}. ` : ''}${first.say ? `${first.say} ` : ''}C’était le cas ${often(first)}.`}), see(first)) : text('Dos, tête et épaules sont bien placés. Continue comme ça.', 'lead'),
      good > .15 && first && good < .5 ? h('ul', {class: 'advice'}, h('li', {class: 'is-good'}, icon('check'), h('p', {text: 'Par moments, ta posture est déjà bonne : retrouve cette position.'}))) : null,
      rest.length && good < .9 ? h('details', {}, h('summary', {text: rest.length > 1 ? 'D’autres détails, quand le premier sera réglé' : 'Un autre détail, quand le premier sera réglé'}), h('ul', {class: 'advice'}, rest.slice(0, 3).map(x => h('li', {}, icon('user'), h('div', {}, h('p', {text: `${x.title}.${x.say ? ` ${x.say}` : ''}`}), see(x)))))) : null,
      p.general_rules ? text('Vidéo trop courte pour mesurer ta position de départ : j’ai utilisé les règles générales. Avec quinze secondes, immobile au début, je serai plus précis.', 'fine') : null,
      p.seated_assumed ? text('Je n’ai pas bien vu tes genoux : j’ai considéré que tu étais assis.', 'fine') : null,
      !p.seated_assumed && unseen.size ? text(`Je n’ai pas toujours pu voir ${[...unseen].join(', ni ')}.`, 'fine') : null, text('C’est un conseil de musicien, pas un avis médical. Si tu as mal, arrête et parles-en à quelqu’un.', 'fine')];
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
    if (r.coordination) rows.push(['Attaques évaluées', r.coordination.summary.notes], ['Décalage médian de ces attaques', ms(r.coordination.summary.median_offset_ms)], [`Attaques à moins de ${r.coordination.summary.tolerance_ms} ms`, pc(r.coordination.summary.within_tolerance)]);
    if (r.notation) rows.push(['Tempo écrit', `${Math.round(r.notation.bpm)} à la noire`], ['Mesure', r.notation.meter]);
    if (r.piano) rows.push(['Notes avec main visible', pc(r.piano.coverage)], ['Doigtés retenus', r.piano.confident]);
    if (r.guitar) rows.push(['Images analysées', r.guitar.frames], ['Positions stables', r.guitar.positions.length]);
    if (r.posture) rows.push(['Corps détecté', pc(r.posture.coverage)], ['Calibration', r.posture.calibrated ? 'faite' : 'incomplète']);
    if (r.posture?.samples.some(s => s.neural)) rows.push(['Second avis, indicatif', [...new Set(r.posture.samples.filter(s => s.neural).map(s => s.neural))].slice(0, 3).join(', ')]);
    if (r.elapsed_s) rows.push(['Temps de calcul', `${Math.round(r.elapsed_s)} s`]);
    const labels = {not_visible: 'main masquée', uncertain: 'incertain', likely_appropriate: 'usuel', review_recommended: 'moins courant (avis indicatif, souvent trop sévère)'};
    const table = r.notes?.length ? h('div', {class: 'at-scroll', tabindex: '0', style: 'max-height:340px;overflow:auto', role: 'group', 'aria-label': 'Note par note'}, h('table', {}, h('thead', {}, h('tr', {}, ['Début', 'Note', 'Durée', r.alignment ? 'Écart' : null, r.piano ? 'Doigt' : null, r.piano ? 'Confiance' : null].filter(Boolean).map(x => h('th', {scope: 'col', text: x})))),
      h('tbody', {}, r.notes.slice(0, 400).map(n => h('tr', {}, h('td', {text: `${n.start.toFixed(2)} s`}), h('td', {text: `${nameOf(n.pitch)}${Math.floor(n.pitch / 12) - 1}`}), h('td', {text: `${(n.end - n.start).toFixed(2)} s`}), r.alignment ? h('td', {text: n.delta_ms == null ? 'en plus' : ms(n.delta_ms)}) : null, r.piano ? h('td', {text: n.detector >= .5 ? `${n.finger.replace('L', 'G').replace('R', 'D')}, ${labels[n.verdict] || ''}` : 'non vu'}) : null, r.piano ? h('td', {text: n.detector == null ? '' : pc(n.detector)}) : null))))) : null;
    const extra = (r.missing || []).filter(m => !/Confiance|partition de référence/.test(m));
    return h('details', {}, h('summary', {text: 'Détails pour musiciens'}), h('div', {class: 'stack'}, h('table', {}, h('tbody', {}, rows.map(([k, v]) => h('tr', {}, h('th', {scope: 'row', text: k}), h('td', {text: String(v)}))))), ...extra.map(m => text(m, 'fine')), table));
  }
  function report(r, url, media, save, remove) {
    const item = panel(h('h2', {text: r.title}));
    if (r.piano) item.append(...hands(r, media).filter(Boolean));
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
    const title = h('h1'), lead = h('p'), sketch = h('div'), content = h('div', {class: 'at-main'}), out = h('div', {class: 'at-result', 'aria-live': 'polite', tabindex: -1}), msg = h('div', {class: 'at-message', role: 'status'}), hold = h('div', {class: 'at-hold'});
    // L'attente : une barre qui suit le vrai travail, et un petit jeu. L'envoi compte peu ici, davantage quand la vidéo passe par Internet.
    let waiting = null; const SENT = /^(localhost|127\.|\[::1\])/.test(location.hostname) ? 2 : 15;
    function beginWait(word, options = {}) { waiting?.stop(); waiting = DS.waiting({word, ...options}); hold.replaceChildren(waiting.node); waiting.part(0, SENT); return waiting; }
    function dropWait() { waiting?.stop(); waiting = null; }
    const past = h('section', {class: 'block', hidden: true, 'aria-labelledby': 'past'});
    const say = (s, error = false) => { msg.setAttribute('role', error ? 'alert' : 'status'); msg.replaceChildren(s); };
    const queue = why => { say(why === 'busy' ? 'DÉCLIC est occupé avec quelqu’un d’autre. Ton tour arrive, ne ferme pas la page.' : 'La connexion a sauté. Je réessaie, rien n’est perdu.'); }; const held = why => waiting ? waiting.word(why === 'busy' ? 'DÉCLIC est occupé avec quelqu’un d’autre. Ton tour arrive.' : 'La connexion a sauté. Je réessaie, rien n’est perdu.') : queue(why);
    function stopCamera() { stream?.getTracks().forEach(x => x.stop()); stream = null; }
    function reset() {
      gen++; take?.cancel(); take = null; stopCamera(); keys.stop();
      if (job) fetch(job, {method: 'DELETE', keepalive: true}).catch(() => {});
      job = null; media?.pause(); media = null; if (blob) URL.revokeObjectURL(blob); blob = null;
      closeReader?.(); closeReader = null; dropWait(); out.replaceChildren(); say('');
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
      const bitmap=/pdf/i.test(file.type+file.name)?null:await createImageBitmap(file,{imageOrientation:'from-image'}).catch(()=>null);
      // PDF, HEIC, TIFF : le navigateur ne sait pas les ouvrir, DÉCLIC si.
      if(!bitmap){if(file.size>48e6)throw Error('Ce fichier dépasse 48 Mo. Envoie une seule page.');return file;}
      const ratio=Math.min(1,2600/Math.max(bitmap.width,bitmap.height));
      const canvas=h('canvas',{width:Math.round(bitmap.width*ratio),height:Math.round(bitmap.height*ratio)});
      const pen=canvas.getContext('2d');pen.fillStyle='white';pen.fillRect(0,0,canvas.width,canvas.height);
      pen.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
      return new Promise((ok,no)=>canvas.toBlob(x=>x?ok(x):no(Error('Image illisible.')),'image/jpeg',.92));
    }
    function original(r) {
      return h('div', {class: 'stack'}, text('Voici les symboles repérés sur ta page, en second regard. La partition au-dessus ne vient pas d’eux.'), h('img', {class: 'at-scan', src: 'data:image/jpeg;base64,' + r.preview, alt: 'Symboles repérés sur la page'}));
    }
    function scanPage(current){
      const input=h('input',{type:'file',accept:R.LISTS.page,'aria-label':'Page de musique'});
      const busy=on=>{input.disabled=sample.disabled=on;cancel.hidden=!on;};
      let page=null,reader=null;
      async function run(body,detail,number){
        if(job)await request(job,{method:'DELETE'}).catch(()=>{});
        if(ctx.stale()||current!==gen)return null;
        const {token}=await request(base+'/scan?detail='+!!detail+(number?'&page='+number:''),{method:'POST',body,patient:{alive:()=>current===gen&&!ctx.stale(),onWait:held,onUpload:p=>waiting?.set(p)}});
        if(!token)return null;
        waiting?.part(SENT,100);waiting?.word('Je lis ta partition…');
        const path=base+'/jobs/'+token;
        if(ctx.stale()||current!==gen){fetch(path,{method:'DELETE'}).catch(()=>{});return null;}
        job=path;
        for(let wait=250;;wait=Math.min(900,wait+60)){
          const result=await request(path);
          if(current!==gen||ctx.stale())return null;
          if(result.state==='failed')throw Error(result.message);
          if(result.state==='ready')return result.result;
          waiting?.set(result.progress?.percent);
          await new Promise(resolve=>setTimeout(resolve,wait));
        }
      }
      async function inspect(file,number){
        busy(true);out.replaceChildren();say('');beginWait('Je prépare ton image…',{onCancel:()=>choose('scan')});waiting.node.scrollIntoView({block:'center'});
        try{
          page=await lighten(file);
          const result=await run(page,false,number);
          if(!result)return;
          await waiting?.done();if(current!==gen||ctx.stale())return;
          const path=job;
          reader?.dispose();
          reader=window.ScoreReader.open(result.reading,{
            send:body=>request(path+'/review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),
            usePractice:async(xml,bpm)=>{const song=await DS.addSong(ctx.id,xml,xml.name.replace(/\.musicxml$/,''),bpm);location.assign('/web/jouer.html#'+song.id);},
            again:()=>choose('scan'),
            detail:async e=>{
              const b=e.currentTarget;b.disabled=true;b.textContent='Un instant…';
              try{waiting?.stop();waiting=DS.waiting({word:'Un second regard sur ta page…',games:false});b.closest('details').append(waiting.node);const second=await run(page,true,number||result.reading.page);if(!second)return;await waiting.done();b.closest('details').append(original(second.review));say('');}
              catch(x){dropWait();say(x.message,true);}
              finally{b.hidden=true;}
            }});
          closeReader=()=>reader.dispose();
          const {page:at,pages}=result.reading,turn=(n,label)=>n>=1&&n<=pages?button(label,()=>inspect(file,n)):null;
          const leaf=pages>1?[h('div',{class:'notice stack'},h('strong',{text:`Page ${at} sur ${pages}`}),!number&&at>1?text('Les pages d’avant ne contiennent pas de musique : je les ai passées.'):null,cluster(...[turn(at-1,'Page précédente'),turn(at+1,'Page suivante')].filter(Boolean)))]:[];
          out.replaceChildren(panel(...leaf,...(result.reading.turned?[h('p',{class:'notice',text:'Ta photo était de travers : je l’ai remise droite avant de lire.'})]:[]),reader.view));say('');out.focus();
          out.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
        }catch(e){if(current===gen)dropWait();if(current===gen)say(e.name==='InvalidStateError'?'Cette image ne peut pas être ouverte. Refais une photo ou une capture d’écran.':e.message,true);}
        finally{busy(false);}
      }
      const sample=button('Essayer avec l’Hymne à la joie',async()=>{
        try{inspect(await (await fetch('/web/assets/omr/exemple.jpg')).blob());}catch(e){say('Exemple indisponible.',true);}
      });
      const cancel=button('Annuler',()=>choose('scan'));cancel.hidden=true;
      input.addEventListener('change',()=>{if(input.files[0])inspect(input.files[0]);});
      content.replaceChildren(panel(h('label',{class:'at-drop'},icon('staff'),h('strong',{text:'Prendre une photo, choisir une image ou un PDF'}),h('small',{text:'Une partition imprimée, bien à plat, bien éclairée, sans ombre. Photos d’iPhone comprises.'}),input),
        cluster(sample,cancel)));
    }
    const STAGE = [[/repérage du clavier/i, 'Je repère ton clavier…'], [/repérage du manche/i, 'Je repère le manche de ta guitare…'], [/prépar/i, 'Je me prépare…'], [/vidéo/i, 'Je regarde ta vidéo, image par image…'], [/audio|note|onset|transcri|musc|écoute/i, 'J’écoute les notes…'], [/main/i, 'Je regarde tes mains…'], [/partition|écriture/i, 'J’écris la partition…'], [/posture|corps/i, 'Je regarde ta posture…']];
    const stage = p => (STAGE.find(([re]) => re.test(p?.stage || '')) || [0, 'Un instant…'])[1];
    async function wait(path, current) {
      for (;;) {
        const state = await request(path); if (current !== gen || ctx.stale()) return null;
        if (state.state === 'failed') throw Object.assign(Error(state.message), {need: state.need}); if (state.state === 'ready') return state.result;
        waiting?.word(stage(state.progress)); waiting?.set(state.progress?.percent); await new Promise(ok => setTimeout(ok, 300));
      }
    }
    const keep = (path, mode, r) => async e => { const b = e.currentTarget; b.disabled = true;
      try { await request(path + '/archive' + (r?.guitar ? '?chord=' + encodeURIComponent(r.guitar.chord) : ''), {method: 'POST'}); b.textContent = 'Gardé dans tes progrès'; await refresh(mode); } catch (err) { b.disabled = false; say(err.message, true); } };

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
      const MOST = violin ? 59.5 : R.LONGEST, minutes = violin ? 'la première minute' : 'les trois premières minutes';
      let chord = 'observe', who = 'piano', file = null, cal = null, sent = null;
      // Le clavier et le manche se repèrent tout seuls. Les quatre points à la main ne servent que si l'image ne suffit pas.
      const marks = why => { if (!file || cal) return; out.replaceChildren(); media.controls = false; cal = calibration(media, mode); const keep = [file, sent], back = button('Laisser DÉCLIC chercher', () => show(...keep)); preview.replaceChildren(...[why ? h('p', {class: 'notice', role: 'alert', text: why}) : null, cal.view, cluster(back)].filter(Boolean)); if (media.readyState) media.onloadedmetadata(); say(''); preview.scrollIntoView({block: 'nearest'}); };
      const written = h('input', {type: 'checkbox'}), number = (min, max, value) => h('input', {type: 'number', min, max, step: 'any', value: value ?? null});
      const adv = {ref: h('input', {type: 'file', accept: '.mid,.midi,.xml,.musicxml,.mxl'}), perf: h('input', {type: 'file', accept: '.mid,.midi'}), part: h('input', {maxlength: 80}), bpm: number(20, 320), first: number(0, 180, previous ? previous.alignment?.first_s ?? 0 : 0),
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
      const clip = h('input', {type: 'file', accept: audio ? R.LISTS.sound : R.LISTS.video, 'aria-label': audio ? 'Enregistrement' : 'Vidéo', onchange: () => attach(clip.files[0])});
      const drop = h('label', {class: 'at-drop'}, icon(audio ? 'rhythm' : 'play'), h('strong', {text: audio ? 'Choisir un enregistrement' : 'Choisir une vidéo'}), h('small', {text: audio ? `Un son ou une vidéo, dans n’importe quel format. J’écoute ${minutes}.` : 'N’importe quel format, caméra immobile. Je regarde la première minute.'}), clip);
      async function attach(f) {
        if (!f || current !== gen) return; say('');
        if (!audio) return show(f);
        try { say('Je prépare le son…'); const got = await R.fromFile(f, MOST, hooks('Je convertis ton fichier…')); if (current !== gen || !got) return; dropWait(); say(got.cut ? `Ton enregistrement est plus long : je garde ${minutes}.` : ''); show(got.file); }
        catch (e) { if (current === gen) { dropWait(); say(e.message, true); } }
      }
      // Ce que montre l'attente pendant qu'un gros fichier part et se convertit.
      const hooks = word => { const start = () => waiting || (say(''), beginWait(word, {onCancel: () => choose(mode)})); return {alive: () => current === gen && !ctx.stale(), onWait: w => { start(); held(w); }, onUpload: p => { start(); waiting.part(0, 60); waiting.set(p); }, onStage: p => { start(); waiting.part(60, 100); waiting.set(p?.percent); }}; };
      // Le navigateur ne sait pas montrer ce format : DÉCLIC en fait un MP4 pour l'écran, et analyse toujours l'original.
      async function translate(f) {
        go.hidden = true; preview.hidden = true;
        try { const got = await R.convert(ctx.id, f, 'video', 60, hooks('Je convertis ta vidéo…')); if (!got || current !== gen) return; await waiting?.done(); dropWait(); show(got.file, got.sent, got.whole); }
        catch (e) { if (current === gen) { dropWait(); say(e.message, true); } }
      }
      function show(f, already = null, whole = 0) {
        sent = already; const mine = f, note = text('', 'fine'); note.hidden = true;
        out.replaceChildren(); media?.pause(); if (blob) URL.revokeObjectURL(blob);
        file = f; blob = URL.createObjectURL(f); media = h(audio ? 'audio' : 'video', {controls: true, preload: 'metadata', playsinline: true, src: blob});
        if (!audio) {
          media.onerror = () => { if (gen !== current || file !== mine) return; if (already) say('Je n’arrive pas à montrer cette vidéo. Exporte-la en MP4, puis réessaie.', true); else translate(mine); };
          // Certains navigateurs jouent le son d'une vidéo sans savoir en montrer l'image.
          media.addEventListener('loadedmetadata', () => { if (gen !== current || file !== mine) return; if (!media.videoWidth && !already) return translate(mine); const s = Math.max(whole, isFinite(media.duration) ? media.duration : 0); if (s > 61) { note.textContent = `Ta vidéo dure ${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, '0')} : je regarde la première minute.`; note.hidden = false; } });
        }
        cal = null; preview.hidden = go.hidden = false; preview.replaceChildren(media, note); preview.scrollIntoView({block: 'nearest'});
      }
      if (audio) {
        const level = R.meter(), clock = text('Je t’écoute.'), live = h('div', {class: 'listening on-stage stagebox', hidden: true}, h('strong', {text: 'Joue maintenant'}), level.node, clock, button('J’ai fini', () => end(), 'btn btn-primary btn-big'));
        const start = button('M’enregistrer', async () => {
          say(''); try { take = await R.record({longest: MOST, onLevel: (v, t) => { level.set(v); clock.textContent = `${Math.floor(t)} secondes`; }, onFull: () => end()}); } catch (e) { return say(e.message, true); }
          if (current !== gen) { take.cancel(); take = null; return; } live.hidden = false; start.hidden = drop.hidden = preview.hidden = go.hidden = true;
        }, 'btn btn-primary btn-big');
        async function end() { const t = take; take = null; if (!t) return; const made = await t.stop(); if (current !== gen) return; live.hidden = true; start.hidden = drop.hidden = false; start.textContent = 'Recommencer';
          if (made.seconds < 1) return say('C’est trop court. Recommence.', true); if (made.peak < .006) say('Je n’entends presque rien. Rapproche-toi du micro et recommence.', true); show(made.file); }
        card.append(cluster(start), live);
      }
      if (pose && navigator.mediaDevices) card.append(cluster(camera()), text('La caméra s’allume seulement quand tu appuies. Rien n’est enregistré.', 'fine'));
      if (hand) card.append(h('ol', {class: 'start-list'}, ['Pose le téléphone au-dessus du clavier, sans le bouger.', 'Montre toutes les touches, bien éclairées. Je repère le clavier tout seul.', 'Joue un passage, jusqu’à une minute.'].map((t, i) => h('li', {}, h('strong', {text: String(i + 1)}), h('span', {text: t})))));
      if (gtr) card.append(text('Montre tout le manche, de la tête à la caisse. Je repère les cases et les cordes tout seul.', 'fine'));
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
            const hint=h('p',{class:'big-fact',text:'Je me prépare. Reste immobile.'}),soon=DS.waiting({word:'Je prépare le coach…',games:false});
            const overlay=h('canvas',{width:640,height:480,style:'pointer-events:none'});
            const pen=overlay.getContext('2d');
            preview.hidden=false;preview.replaceChildren(h('div',{class:'at-frame'},live,overlay),hint,soon.node);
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
                out.replaceChildren(report(state.result,path,null,keep(path,mode,state.result)));
                break;
              }
              const p=state.progress||{};
              if(!['Prêt','Direct'].includes(p.stage))soon.set(p.percent);else if(soon.node.isConnected)soon.done();
              hint.textContent=p.feedback?.message?accent(p.feedback.message):['Prêt','Direct'].includes(p.stage)?'Reste immobile quelques secondes…':'Je me prépare. Reste immobile.';
              if(!stream&&state.state==='working')await request(path+'/finish',{method:'POST'}).catch(()=>{});
              if(stream&&['Prêt','Direct'].includes(p.stage)){
                paint.drawImage(live,0,0,640,480);
                const jpeg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.78));
                if(ctx.stale()||gen!==current)break;
                if(!stream)continue;
                await fetch(path+'/frame',{method:'PUT',body:jpeg});
                pen.clearRect(0,0,640,480);
                if(p.feedback?.points)bones(pen,640,480,p.feedback.points,p.feedback.state,p.feedback.parts||[]);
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
        const data = new FormData(), wire = {alive: () => gen === current && !ctx.stale(), onWait: held}; if (adv.ref.files.length) data.append('reference', adv.ref.files[0]); if (adv.perf.files.length) data.append('performance', adv.perf.files[0]);
        if (job) fetch(job, {method: 'DELETE'}).catch(() => {});
        out.replaceChildren(); say(''); go.disabled = true; beginWait('J’envoie ta prise…', {onCancel: () => choose(mode)}).node.scrollIntoView({block: 'center'}); if (cal) cal.view.inert = true;
        try {
          if (!sent && file.size > 40e6) { sent = await R.parcel(ctx.id, file, {...wire, onUpload: p => waiting?.set(p)}); if (!sent) return; }
          data.append('options', JSON.stringify({...options, sent})); if (!sent) data.append('clip', file);
          const {token} = await request(base + '/jobs', {method: 'POST', body: data, patient: {alive: wire.alive, onWait: held, onUpload: p => sent || waiting?.set(p)}}), path = base + '/jobs/' + token; if (!token) return; waiting?.part(SENT, 100);
          if (ctx.stale() || current !== gen) { fetch(path, {method: 'DELETE'}).catch(() => {}); return; }
          job = path; const r = await wait(path, current); if (!r) return; await waiting?.done(); if (ctx.stale() || current !== gen) return; say('');
          out.replaceChildren(report(r, path, media, keep(path, mode, r)));
          const seen = media.closest('.pose-box');
          if (cal && seen) { const again = button('Replacer les quatre repères', () => { again.remove(); cal.back(); }); preview.append(seen, again); cal.view.hidden = true; }
          else if ((hand || gtr) && seen) out.firstElementChild.append(h('details', {}, h('summary', {text: 'Les lignes ne suivent pas ' + (hand ? 'les touches' : 'les cases') + ' ?'}), text(`J’ai cherché ${hand ? 'le clavier' : 'le manche'} tout seul${r.found && !r.found.sure ? ', sans en être tout à fait sûr' : ''}. Si les lignes sont décalées, montre-le-moi en quatre clics.`), button('Montrer moi-même', () => marks()))); out.focus({preventScroll: true}); out.scrollIntoView({block: 'start'});
        } catch (e) { if (gen === current) { dropWait(); if (/expiré/.test(e.message)) sent = null; if (e.need === 'points') marks(e.message); else say(e.message, true); } }
        finally { go.disabled = false; if (current === gen && cal) cal.view.inert = false; cancel.hidden = true; }
      }
    }
    const uid = query.get('prise'), wanted = query.get('mode');
    if (uid) await open(uid); else choose(modes[wanted] ? wanted : query.get('instrument') === 'violon' ? 'audio' : 'scan');
    return h('div', {class: 'page'}, h('a', {class: 'back', href: '/web/atelier.html'}, icon('back'), 'L’atelier'), h('header', {class: 'page-head tool-head'}, h('div', {class: 'stack'}, title, lead), sketch), h('div', {class: 'at-main'}, content, msg, hold, out), past);
  }
})(window.DS);
