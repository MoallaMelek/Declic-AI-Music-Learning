'use strict';
/* L'atelier : scanner une page, écrire ce que je joue, mes mains au piano, mon accord de guitare, ma posture.
   Une activité par écran, un geste à faire, une réponse en images et en mots simples. */
(function (DS) {
  const {h, icon, fmt} = DS, {nameOf, piano: keys, melody} = DS.notes, R = DS.recorder;
  const modes = {
    scan: ['Scan a score', 'Take a photo of a page. DÉCLIC reads it, plays it to you, and it becomes a piece to learn.'],
    audio: ['Transcribe what you play', 'Record yourself, or choose a sound. DÉCLIC recognizes the notes and writes them down.'],
    piano: ['Your hands at the piano', 'Film the keyboard from above. DÉCLIC tells you which finger played which note.'],
    guitar: ['Your guitar chord', 'Film your hand on the neck. DÉCLIC looks at where your fingers land. This is experimental: the camera is sometimes off by one fret.'],
    posture: ['Your posture', 'Stand side-on, two meters from the camera. DÉCLIC gives you tips for playing without tension.']
  };
  const text = (s, c = 'muted') => h('p', {class: c, text: s});
  const button = (s, fn, c = 'btn') => h('button', {type: 'button', class: c, text: s, onclick: fn});
  const field = (s, input) => h('label', {class: 'at-field'}, s, input);
  const panel = (...kids) => h('section', {class: 'at-panel panel stack'}, ...kids);
  const cluster = (...kids) => h('div', {class: 'cluster'}, ...kids);
  const some = (v, one, many) => `${v} ${v === 1 ? one : many}`;
  async function request(path, options = {}) {
    // Un envoi insiste si DÉCLIC est occupé ; une lecture isolée supporte une petite coupure.
    let r = null;
    if (options.patient) { const {patient, ...rest} = options; r = await R.send(path, {cache: 'no-store', ...rest}, patient); if (!r) return {}; }
    else for (let lost = 0; !r;) { try { r = await fetch(path, {cache: 'no-store', ...options}); } catch (e) { if (options.method || ++lost > 5) throw Error('The connection is down. Check it, then try again.'); await new Promise(ok => setTimeout(ok, 1500)); } }
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Error(typeof data.detail === 'string' ? data.detail : 'This file isn’t suitable.');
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
    const names=guitar?['the bar at the end of the neck, by the headstock, on the thickest string','the same bar, on the thinnest string','the 12th metal line, next to the two white dots, on the thickest string','the same line, on the thinnest string']:
      ['the back of the keyboard, far left','the back of the keyboard, far right','the front edge of the keyboard, far right','the front edge of the keyboard, far left'];
    const guide=text(''), grid=h('canvas',{'aria-label':'Marking on the video'});
    const frame=h('div',{class:'at-frame'},video,grid);
    const seek=h('input',{type:'range',min:0,max:60,value:0,step:.04,'aria-label':'Frame used for marking'});
    seek.oninput=()=>{video.pause();video.currentTime=+seek.value;};
    video.onloadedmetadata=()=>{seek.max=Math.min(60,video.duration);draw();};
    video.ontimeupdate=()=>{seek.value=video.currentTime;draw();};
    const controls=cluster(button('Play / pause',()=>video.paused?video.play():video.pause()),
      button('Undo the last one',()=>{points.pop();draw();}),button('Start again',()=>{points.length=0;draw();}));
    const coords=[0,1].map(()=>h('input',{type:'number',min:0,max:100,step:'any'}));
    const manual=h('details',{},h('summary',{text:'Without a mouse: type the position of the marks'}),
      cluster(field('From left to right, in %',coords[0]),field('From top to bottom, in %',coords[1]),button('Add',()=>{
        if(coords.every(x=>x.value!==''&&x.checkValidity())&&points.length<4) {
          points.push(coords.map(x=>+x.value/100));draw();
        }
      })));
    function draw() {
      const W=grid.width=1200,H=grid.height=Math.round(W*(video.videoHeight||9)/(video.videoWidth||16));
      const c=grid.getContext('2d');
      guide.textContent=points.length<4?'Mark '+(points.length+1)+' of 4: touch '+names[points.length]+'.':
        'Perfect if the grid follows '+(guitar?'the strings and frets.':'the white keys.')+' Otherwise, start again.';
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
          guide.textContent='These marks cross each other. Press Start again.';return;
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
  const CHORD = {C: 'C', G: 'G', D: 'D', A: 'A', E: 'E', Am: 'A minor', Em: 'E minor', Dm: 'D minor', E7: 'E7', A7: 'A7', D7: 'D7', G7: 'G7', Cmaj7: 'C major 7', Fmaj7: 'F major 7', Cadd9: 'C add 9'};
  const FINGER = {1: 'thumb', 2: 'index', 3: 'middle', 4: 'ring', 5: 'little finger', index: 'index', middle: 'middle', ring: 'ring', pinky: 'little finger'};
  // Les noms du détecteur, de la corde la plus grave à la plus aiguë.
  const STRINGS = ['E6 (low E)', 'A5', 'D4', 'G3', 'B2', 'e1 (high e)'], STRING = {'E6 (low E)': 'low E string', A5: 'A string', D4: 'D string', G3: 'G string', B2: 'B string', 'e1 (high e)': 'high E string'};
  const ACCENTS = {tete: 'tête', Tete: 'Tête', reference: 'référence', epaule: 'épaule', Epaule: 'Épaule', epaules: 'épaules', Epaules: 'Épaules', cote: 'côté', repartis: 'répartis', arriere: 'arrière', releve: 'relève', Leve: 'Lève', leve: 'lève', legerement: 'légèrement', mentonniere: 'mentonnière', determine: 'déterminé', mesure: 'mesuré', bouge: 'bougé', Verifie: 'Vérifie', camera: 'caméra', placee: 'placée', etapes: 'steps', Presque: 'Presque',  Ramene: 'Ramène', ramene: 'ramène', machoire: 'mâchoire', Relache: 'Relâche', relache: 'relâche', hauteur: 'hauteur', siege: 'siège', ecrase: 'écrase', baisse: 'baisse', cotes: 'côtes', a: 'a'};
  /* Les conseils du détecteur de posture, un par un : un titre court, puis la phrase. */
  const POSE = [[/^Redresse le dos/, 'Straighten your back', 'Sit tall, without leaning towards the keyboard.'], [/^Grandis-toi/, 'Grandis-toi', 'Spread your weight over both feet and don’t lean towards the violin.'], [/^Remonte la guitare/, 'Raise the guitar', 'Bring it closer to your chest instead of leaning over it.'],
    [/^Redresse le buste/, 'Straighten your upper body', 'Raise the seat a little if needed.'], [/^Redresse ton dos/, 'Straighten your back', ''], [/^Ton dos penche/, 'Come back to the center', 'Your back is leaning to one side. Keep your shoulders right above your hips.'], [/^Tu t'affaisses/, 'Don’t lean back', 'Come back to the center, without resting on the backrest.'],
    [/^Ton dos a bouge/, 'Go back to your starting position', 'Your back moved along the way.'], [/^Ta tete avance : rentre/, 'Tuck your chin in', 'Your head is drifting forward. Raise the score to eye level.'], [/^Ta tete avance : repose/, 'Bring your head back', 'Rest your jaw on the chinrest, without pushing your neck.'], [/^Leve les yeux/, 'Look up', 'Don’t drop your head towards the neck of the guitar.'],
    [/^Garde la tete/, 'Keep your head up', 'Above your shoulders, looking ahead.'], [/^Ramene la tete/, 'Bring your head back', 'Above your shoulders.'], [/^Menton trop haut/, 'Lower your chin a little', ''], [/^Ta tete a bouge/, 'Bring your head back', 'It moved along the way. Put it back above your shoulders.'],
    [/^Relache l'epaule/, 'Relax your shoulder', 'Don’t squeeze the chinrest by raising it.'], [/^Relache les epaules/, 'Relax your shoulders', 'Let them drop, and breathe.'], [/^Tes coudes sont trop hauts/, 'Lower your elbows', 'Relax your shoulders, elbows level with the keyboard.'], [/^Tes avant-bras montent/, 'Bring your hands down', 'Level with the keyboard, forearms almost horizontal.'],
    [/^Tes avant-bras descendent/, 'Bring your hands up', 'Level with the keyboard, forearms almost horizontal.'], [/^Tes mains sont tres hautes/, 'Lower your hands', 'They’re close to your shoulders. Bring them down to the keyboard.'], [/^Tes bras sont leves/, 'Lower your arms', 'Forearms almost horizontal, in front of the keyboard.'], [/^Tes mains sont lachees/, 'Raise your forearms', 'Horizontal, elbows bent.'],
    [/^Tes bras sont trop tendus/, 'Bend your elbows a little', 'Bring your hands closer to the keyboard.'], [/^Tes coudes sont tres plies/, 'Open your arms a little', 'Hands towards the keyboard.'], [/^Une main est/, 'Keep your hands at the same height', 'One is much higher than the other.'], [/^Ton coude est tres ferme/, 'Open your elbow a little', 'Raise the neck so your wrist doesn’t bend.'],
    [/^Ton bras est trop tendu/, 'Bring the guitar closer', 'Your arm is too stretched. Keep your elbow bent.'], [/^Tes bras pendent/, 'Get into playing position', 'Forearms in front of your stomach, elbows bent.'], [/^Tes mains sont trop hautes/, 'Lower your forearms', 'In front of your stomach, elbows bent.'], [/^Tes bras sont trop ouverts/, 'Bring your hands closer together', 'Forearms in front of your stomach.'],
    [/^Ton bras s'ecarte/, 'Bring your elbow closer to your body', 'Rest your forearm on the edge of the guitar, without raising your shoulder.'], [/^Tes bras sont croises/, 'Uncross your arms', 'Put your hands on the keyboard.'], [/^Siege trop bas/, 'Raise your seat', 'Your knees are higher than your hips.'], [/^Tabouret trop bas/, 'Raise your stool', 'Your forearms will stay horizontal.'],
    [/^Siege trop haut/, 'Lower your seat', 'So your feet rest flat.'], [/^Tu es debout/, 'Assieds-toi', 'This instrument is played sitting down, and I’ll see you better.'], [/^Position debout/, 'You’re standing', '']];
  // Ce que la caméra n'a pas pu voir n'est ni un défaut ni un compliment : c'est dit à part.
  const UNSEEN = [[/DOS n'est pas mesure|montrer (tes|ta) (hanches|tete)|voir tes hanches/i, 'your back: step back to show your hips'], [/montre tes genoux|Genoux hors cadre/i, 'whether you’re sitting or standing: show your knees'], [/Vue de face/i, 'your back: turn side-on']], FINE = /^(Bonne posture|Dos, tete et epaules OK|Rien d'anormal)/;
  const accent = s => { const p = POSE.find(([re]) => re.test(s)); return p ? `${p[1]}.${p[2] ? ` ${p[2]}` : ''}` : plainPose(s); };
  // The coach speaks French on the server. A sentence that POSE does not know is said by body part, never left in French.
  const REGION = [[/reste immobile|je mesure ta reference|calibration/i, 'Hold still, I’m measuring your position.'], [/tu as bouge/i, 'You moved. Hold still for a moment, I’m starting again.'], [/aucune personne|devant la camera|eloigne-toi|recule|coupee|hors image|non visibles/i, 'Step back about two meters: I need to see your head, shoulders and hips.'], [/rapproche-toi/i, 'Come a little closer to the camera.'], [/profil|trois-quarts/i, 'Turn side-on to the camera, so I can see your back.'], [/couchee|assieds-toi (bien )?droite/i, 'Sit up straight, facing the camera.'],
    [/position de jeu/i, 'Get into playing position.'], [/bras croises|decroise|croisés/i, 'Uncross your arms and put your hands on the keyboard.'], [/tete|tête|menton|cou |regard|visage/i, 'Keep your head above your shoulders, eyes in front of you.'], [/epaule|épaule/i, 'Relax your shoulders, both at the same height.'], [/coude/i, 'Relax your elbows, level with the keyboard.'], [/main|poignet|bras/i, 'Bring your hands level with the keyboard, wrists loose.'], [/siege|siège|tabouret/i, 'Adjust the height of your seat.'], [/dos|buste|tronc|colonne|penche|affaisse/i, 'Sit tall, back straight.'], [/correcte|bonne/i, 'Good posture, keep it up!']];
  const plainPose = s => FINE.test(s) ? 'Good posture, keep it up!' : (REGION.find(([re]) => re.test(s)) || [0, 'Hold still for a few seconds.'])[1];
  // Au piano, la mélodie seule d'abord quand la prise en est une ; tout ce qui a été détecté reste à un geste.
  function heardNotes(r, media) {
    const one = DS.notes.single(r.notes), can = r.instrument !== 'violon' && one.notes.length < r.notes.length && one.notes.length > 2, slot = h('div'), count = h('p', {class: 'big-fact', 'aria-live': 'polite'}); let stop = () => {};
    const choices = [['One note at a time', one.notes, 'I keep the clearest note at each attack.'], ['All the notes', r.notes, 'Everything I detected, chords and resonance included.']], say = h('p', {class: 'fine'});
    const bar = h('div', {class: 'chips', role: 'group', 'aria-label': 'What you played'}, choices.map(([t], i) => h('button', {type: 'button', class: 'chip', text: t, onclick: () => show(i)})));
    function show(i) { stop(); keys.stop(); const [, list, why] = choices[i]; [...bar.children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))); count.textContent = `I heard ${some(list.length, 'note', 'notes')}`; say.textContent = can ? why : ''; const v = lineOf({...r, notes: list}, media); stop = v.stop; slot.replaceChildren(v.node); }
    show(can && one.likely ? 0 : 1);
    return [count, can ? bar : null, can ? say : null, slot].filter(Boolean);
  }
  function lineOf(r, media) {
    // Le temps joué, sans inventer de mesure : une seconde vaut deux temps.
    const from = Math.min(...r.notes.map(n => n.start)), song = {title: r.title, meter: 4, notes: r.notes.map(n => [(n.start - from) * 2, Math.max(.25, Math.min(8, (n.end - n.start) * 2)), n.pitch])};
    const view = melody(song, {label: `${r.notes.length} notes heard`, onPick: i => { if (media) { media.currentTime = Math.max(0, r.notes[i].start - .05); media.play(); } else keys.note(r.notes[i].pitch, .8); }});
    let on = false;
    const listen = button('Hear the notes', () => { if (on) { keys.stop(); on = false; view.now(-1); listen.textContent = 'Hear the notes'; return; } on = true; listen.textContent = 'Stop'; media?.pause();
      keys.play(song.notes, 120, {onNote: i => view.now(i), onEnd: () => { on = false; view.now(-1); listen.textContent = 'Hear the notes'; }}); }, 'btn btn-primary');
    return {stop: () => { on = false; }, node: h('section', {class: 'stagebox on-stage stack'}, r.notes.length > 60 ? h('div', {class: 'line-scroll', style: 'max-height:420px', tabindex: '0', role: 'group', 'aria-label': 'Notes heard'}, view.node) : view.node, cluster(listen, media ? button('Hear my take', () => { keys.stop(); media.paused ? (media.currentTime = 0, media.play()) : media.pause(); }) : null))};
  }
  /* Le doigté, comme un professeur : ce qui est bon, ce qu'il faut changer, à quel moment, et quel doigt prendre à la place.
     Rouge : une règle de doigté n'est pas suivie. Ambre : le réseau, qui a appris les doigtés habituels, en attend un autre. */
  const THE = {1: 'the thumb', 2: 'the index finger', 3: 'the middle finger', 4: 'the ring finger', 5: 'the little finger'}, WITH = d => `${THE[d]} (${d})`, sec = t => `${t.toLocaleString('en-US', {minimumFractionDigits: 1, maximumFractionDigits: 1})} s`;
  const WHY = {same: n => `This finger ${n.with.start < n.start ? 'has just played' : 'is about to play'} ${nameOf(n.with.pitch)}. To move from one key to the next without cutting the sound, change fingers.`, crossed: () => 'Your fingers are crossing. At the piano, only the thumb passes under the others.', thumb_five: () => 'The thumb doesn’t pass well under the little finger. Pass it earlier, after the middle or ring finger.',
    wide: () => 'That’s a very wide stretch for these two fingers: the hand tenses up.', thumb_black: () => 'The thumb is short: on a black key, it pulls the whole hand back.'};
  const RULES = [['One finger per key', 'Two different keys in a row, two different fingers.'], ['No crossed fingers', 'Only the thumb passes under the others, or the others over it.'], ['The thumb passes early', 'After the index, middle or ring finger. Never after the little finger.'], ['Thumb on the white keys', 'When another finger can take the black key.'], ['No forced stretch', 'The hand stays open without pulling.']];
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
    if (!seen.length) return [h('p', {class: 'big-fact', text: 'I couldn’t see your fingers well'}), text('Check the light, and keep the keyboard and both hands in the picture. Only the first minute is watched: start playing right away.')];
    const instead = n => n.better ? `Use ${WITH(+n.better[1])} instead` : n.rule === 'crossed' ? 'Keep your fingers in the order of the keys' : 'Use another finger';
    const f = n => +n.finger[1], list = r.piano.overlay || [], view = media && list.length ? onVideo(media, [['ok', 'good finger'], ['bad', 'to correct'], ['soft', 'another finger is more common'], ['none', 'not playing, or not sure']], (pen, W, H, t) => {
      if (r.found) found(pen, W, H, r.points, KEY_LINES);
      const on = seen.filter(n => t >= n.start - .06 && t <= Math.max(n.end, n.start + .38)), pos = between(list, t, x => [...(x[1] || Array(21).fill(null)), ...(x[2] || Array(21).fill(null))], .3);
      if (pos) for (const [k, side] of [[0, 'L'], [21, 'R']]) { const pts = pos.pts.slice(k, k + 21); if (pts.every(Boolean)) hand(pen, W, H, pts, Object.fromEntries(on.filter(n => n.finger[0] === side).map(n => [f(n), kindOf(n) || 'none']))); }
      const n = on.find(x => x.rule) || on.find(x => x.usual_fingers) || on.find(x => x.sound) || on[0]; if (!n) return [null, 'No note right now'];
      return [kindOf(n), `${nameOf(n.pitch)} with ${THE[f(n)]}`, n.rule ? instead(n) : n.usual_fingers ? `More common here: ${n.usual_fingers.map(x => WITH(+x[1])).join(' or ')}` : n.sound ? 'Good finger' : 'I’m not sure I saw that well'];
    }) : null;
    const see = n => view ? button('See this moment', () => view.go(n.start + .06)) : null;
    const way = n => n.try && n.try.length > 2 ? h('p', {class: 'way'}, h('span', {text: 'This passage, finger by finger: '}), n.try.map(([m, d]) => h('span', {class: `way-note${m === n.pitch ? ' is-it' : ''}`}, nameOf(m), h('b', {text: String(d)})))) : null;
    const card = n => h('li', {class: n.rule ? 'is-bad' : 'is-soft'}, h('span', {class: 'when', text: `At ${sec(n.start)}`}), h('div', {class: 'stack', style: 'gap:8px'}, h('p', {}, 'You played ', h('b', {text: nameOf(n.pitch)}), ` with ${WITH(f(n))}, ${n.finger[0] === 'L' ? 'left' : 'right'} hand. `,
      h('strong', {text: n.rule ? `${instead(n)}.` : `Pianists usually use ${n.usual_fingers.map(x => WITH(+x[1])).join(' or ')}.`})), n.rule ? text(WHY[n.rule](n)) : null, n.rule ? way(n) : null, see(n)));
    const more = (items, label) => items.length ? h('details', {}, h('summary', {text: label}), h('ul', {class: 'finger-tips'}, items.map(card))) : null, share = judged.length ? good / judged.length : 0;
    const title = !judged.length ? 'I can see your fingers, but not clearly enough to judge them' : !red.length && !soft.length ? 'Your fingers follow the rules!' : share >= .9 ? 'Very good fingering.' : share >= .7 ? 'Good fingering, with a few things to review.' : 'Your fingering needs some work.';
    const side = (k, label) => { const own = seen.filter(n => n.finger[0] === k); return h('div', {class: 'stack'}, h('h3', {text: label}), own.length ? h('ol', {class: 'finger-list'}, own.slice(0, 80).map(n => h('li', {class: {bad: 'is-bad', soft: 'is-soft', ok: 'is-ok'}[kindOf(n)] || 'is-unsure'}, nameOf(n.pitch), h('small', {text: `${FINGER[f(n)]} ${f(n)}`})))) : text('I didn’t see it play.')); };
    return [h('p', {class: 'big-fact', text: title}), judged.length ? h('p', {class: 'lead', text: `${good} good finger${good === 1 ? '' : 's'} out of ${judged.length} notes${judged.length < r.notes.length ? ' seen clearly' : ''}.${red.length ? ` ${some(red.length, 'note to correct', 'notes to correct')}.` : ''}`}) : null,
      red.length ? h('section', {class: 'stack'}, h('h3', {text: 'To correct'}), h('ul', {class: 'finger-tips'}, red.slice(0, 4).map(card)), more(red.slice(4), `See the ${red.length - 4} others`)) : null,
      soft.length ? more(soft, red.length || soft.length > 3 ? `To go further: ${some(soft.length, 'note where another finger is more common', 'notes where another finger is more common')}` : `${some(soft.length, 'note where another finger is more common', 'notes where another finger is more common')}`) : null,
      h('details', {}, h('summary', {text: 'All the notes, finger by finger'}), h('div', {class: 'stack'}, text('1 is the thumb, 5 the little finger. Green: good finger. Red: to correct. Amber: another one is more common. Dotted: not seen clearly enough to judge.'), h('div', {class: 'hands'}, side('L', 'Left hand'), side('R', 'Right hand')))),
      h('details', {}, h('summary', {text: 'The rules I look at'}), h('ol', {class: 'lesson'}, RULES.map(([a, b]) => h('li', {}, h('div', {}, h('h3', {text: a}), h('p', {text: b}))))), text('A fingering can be different and still be good: your hand and your teacher have the last word. Seen from above, your wrists and the curve of your fingers can’t be judged.', 'fine'))];
  }
  // Le manche vu de face, comme dans une méthode : grosse corde à gauche. Plein : ton doigt. Cercle vide : la place à prendre.
  const GF = {1: 'the index finger', 2: 'the middle finger', 3: 'the ring finger', 4: 'the little finger'}, onString = s => `the ${STRING[STRINGS[s]]}`, spot = (s, f) => `${onString(s)}, fret ${f}`, Cap = t => t[0].toUpperCase() + t.slice(1);
  function neck(dots) {
    if (!dots.length) return null;
    const first = Math.max(1, Math.min(...dots.map(d => d.f)) - 1), rows = Math.max(4, Math.max(...dots.map(d => d.f)) - first + 1), W = 236, X = i => 62 + i * 30, Y = f => 34 + (f - first) * 40, {svg, svgText} = DS, say = {ok: 'well placed', bad: 'to move', goal: 'place to take', free: 'outside the chord', plain: ''};
    return svg('svg', {viewBox: `0 0 ${W} ${Y(first + rows) + 14}`, width: W, class: 'neck', role: 'img', 'aria-label': dots.map(d => `${GF[d.n]}: ${spot(d.s, d.f)}${say[d.k] ? `, ${say[d.k]}` : ''}`).join('; ')},
      ...Array.from({length: rows + 1}, (_, i) => svg('path', {d: `M${X(0)} ${Y(first + i)}H${X(5)}`, class: first + i === 1 ? 'neck-nut' : 'neck-line'})), ...STRINGS.map((_, i) => svg('path', {d: `M${X(i)} ${Y(first)}V${Y(first + rows)}`, class: 'neck-line', 'stroke-width': 2.6 - i * .32})),
      ...['E', 'A', 'D', 'G', 'B', 'E'].map((t, i) => svgText(X(i), 20, t, {'text-anchor': 'middle', class: 'neck-name'})), ...Array.from({length: rows}, (_, i) => svgText(X(0) - 22, Y(first + i) + 26, String(first + i), {'text-anchor': 'end', class: 'neck-name'})),
      ...dots.flatMap(d => [svg('circle', {cx: X(d.s), cy: Y(d.f) + 20, r: 12, class: `neck-dot is-${d.k}`}), svgText(X(d.s), Y(d.f) + 25, String(d.n), {'text-anchor': 'middle', class: `neck-num is-${d.k}`})]));
  }
  /* L'accord, position tenue par position tenue : bien placé, pas sûr, à corriger, avec chaque doigt et sa case.
     Sans accord choisi, rien n'est jugé : la page montre où sont les doigts, et le verdict arrive dès qu'un accord est choisi.
     Un doigt caché ou en l'air n'est jamais une faute : la caméra ne voit pas s'il appuie. */
  function guitar(g, media) {
    if (!g.positions.length || !g.geometry_ok) return [h('p', {class: 'big-fact', text: 'I couldn’t see your hand well'}), text('Show the whole neck, from the headstock to the body, and hold the chord still.')];
    const NAMES = ['index', 'middle', 'ring', 'pinky'], WORD = {right: ['ok', 'Well placed'], unsure: ['soft', 'Not sure'], wrong: ['bad', 'To correct']}, label = c => CHORD[c] || c, long = p => p.end - p.start, box = h('div', {class: 'stack'});
    const all = g.positions.map(p => ({...p, shape: p.shape || p.fingers.map(f => ({finger: NAMES.indexOf(f.finger) + 1, string: STRINGS.indexOf(f.string), fret: f.fret}))})), judged = () => (g.judge || {})[g.chord] || null;
    const view = media && (g.overlay || []).length ? onVideo(media, [['ok', 'well placed'], ['bad', 'to move'], ['none', 'not judged']], (pen, W, H, t) => {
      const at = between(g.overlay, t, x => x[1]), k = all.findIndex(x => t >= x.start - .05 && t <= x.end + .12), J = judged(), a = J && k >= 0 ? J.at[k] : null; if (!at) return [null, 'Outside the part that was watched'];
      const n4 = (g.neck || []).length ? g.neck.reduce((a, b) => Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a)[1] : null; if (n4) found(pen, W, H, [n4[0], n4[2], n4[3], n4[1]], FRETS);
      const unit = Math.max(2, W / 420), of = state => new Set((a?.rows || []).filter(x => x.state === state).map(x => x.finger)), ok = of('right'), bad = of('move');
      at.pts.forEach((q, i) => { const color = TINT[ok.has(i + 1) ? 'ok' : bad.has(i + 1) ? 'bad' : 'none'], R = unit * 6.5; pen.beginPath(); pen.arc(q[0] * W, q[1] * H, R, 0, 7); pen.fillStyle = color; pen.fill(); pen.lineWidth = unit * 1.4; pen.strokeStyle = '#141014'; pen.stroke(); pen.fillStyle = '#141014'; pen.font = `700 ${R * 1.35}px sans-serif`; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillText(String(i + 1), q[0] * W, q[1] * H + R * .06); });
      if (k < 0) return [null, 'Your fingers are moving']; if (!a) return [null, 'No chord chosen', 'Choose one to get an opinion'];
      return [WORD[a.verdict][0], WORD[a.verdict][1], `${label(g.chord)}, ${a.right} of ${a.total} fingers`];
    }) : null;
    const see = p => view ? button('See this moment', () => view.go(p.start + Math.min(.3, long(p) / 2))) : null, when = p => `From ${p.start.toLocaleString('en-US', {maximumFractionDigits: 1})} to ${sec(p.end)}`;
    const line = x => x.state === 'move' ? h('li', {}, `${Cap(GF[x.finger])} is on ${spot(...x.at)}. `, h('strong', {text: x.finger === x.want ? `Put it on ${spot(x.string, x.fret)} instead.` : `Put ${GF[x.want]} on ${spot(x.string, x.fret)} instead.`}))
      : x.state === 'missing' ? h('li', {}, `I can’t see a finger on ${spot(x.string, x.fret)}. `, h('strong', {text: `That’s the place for ${GF[x.want].replace(/^the /, 'your ')}.`}))
        : h('li', {}, `${Cap(GF[x.finger])} on ${spot(x.string, x.fret)}: good.`, x.finger === x.want ? '' : h('strong', {text: ` ${Cap(GF[x.want])} is more comfortable there.`}), x.back != null && x.back < .15 ? ' Move it slightly towards the metal bar, on the body side: the sound will be cleaner.' : '');
    const lift = d => h('li', {}, `${Cap(GF[d.finger])} is right next to ${onString(d.string)} and may be muting it. `, h('strong', {text: 'Lift it if it touches.'}));
    const rank = {move: 0, missing: 1, right: 2}, list = kids => h('ul', {class: 'plain-list'}, kids);
    function card(k, a) {
      const p = all[k];
      if (!a) return h('li', {}, h('span', {class: 'when', text: when(p)}), h('div', {class: 'neck-box'}, neck(p.shape.map(d => ({s: d.string, f: d.fret, n: d.finger, k: 'free'}))), h('div', {class: 'stack'}, list(p.shape.map(d => h('li', {text: `${Cap(GF[d.finger])} on ${spot(d.string, d.fret)}.`}))), see(p))));
      const other = a.verdict === 'wrong' && p.looks && p.looks !== g.chord, dots = [...a.spare.map(d => ({s: d.string, f: d.fret, n: d.finger, k: 'free'})), ...a.rows.flatMap(x => x.state === 'right' ? [{s: x.string, f: x.fret, n: x.finger, k: 'ok'}] : [{s: x.string, f: x.fret, n: x.want, k: 'goal'}, ...(x.state === 'move' ? [{s: x.at[0], f: x.at[1], n: x.finger, k: 'bad'}] : [])])];
      return h('li', {class: `is-${WORD[a.verdict][0]}`}, h('span', {class: 'when'}, h('b', {text: WORD[a.verdict][1]}), when(p)), h('div', {class: 'neck-box'}, neck(dots), h('div', {class: 'stack'}, other ? h('p', {text: `Your fingers are shaped more like ${label(p.looks)}. For ${label(g.chord)}:`}) : null, list([...[...a.rows].sort((x, y) => rank[x.state] - rank[y.state] || x.want - y.want).map(line), ...(a.right ? a.touch.map(lift) : [])]), see(p))));
    }
    function pick(c, scroll) { g.chord = c; render(); view?.redraw(); if (scroll) box.scrollIntoView({block: 'start'}); }
    function render() {
      const J = judged(), names = Object.keys(g.judge || {}), name = label(g.chord), n = {right: 0, unsure: 0, wrong: 0}, order = {wrong: 0, unsure: 1, right: 1}; if (J) for (const a of J.at) n[a.verdict]++;
      const keys = all.map((_, k) => k), first = new Set([...keys].sort((a, b) => (J ? order[J.at[a].verdict] - order[J.at[b].verdict] : 0) || long(all[b]) - long(all[a])).slice(0, 4)), cards = ks => h('ul', {class: 'finger-tips'}, ks.map(k => card(k, J && J.at[k]))), rest = keys.filter(k => !first.has(k));
      const choose = names.length > 1 ? h('div', {class: 'stack'}, h('h3', {text: J ? 'Check another chord' : 'Which chord were you trying to play?'}), h('div', {class: 'chips', role: 'group', 'aria-label': 'Chord to check'}, names.map(c => h('button', {type: 'button', class: 'chip', 'aria-pressed': String(c === g.chord), text: label(c), onclick: () => pick(c, true)})))) : null;
      const title = !J ? 'No chord chosen: I can’t judge your playing yet.' : J.overall === 'right' ? `Your ${name} is well placed!` : J.overall === 'wrong' ? `Your ${name} isn’t in place yet.` : n.right ? `Your ${name} is well placed at times.` : `I’m not sure about your ${name}.`;
      const count = [n.right ? some(n.right, 'well placed', 'well placed') : '', n.unsure ? some(n.unsure, 'not sure', 'not sure') : '', n.wrong ? `${n.wrong} to correct` : ''].filter(Boolean).join(', ');
      box.replaceChildren(...[h('p', {class: 'big-fact', role: 'status', text: title}),
        J ? h('p', {class: 'lead', text: `${some(all.length, 'position held', 'positions held')}: ${count}.`}) : h('p', {class: 'lead', text: names.length ? 'Here’s where your fingers are. Choose a chord to get an opinion.' : 'Here’s where your fingers were.'}),
        !J && g.looks && names.length ? h('div', {class: 'cluster'}, h('p', {text: `It looks like ${label(g.looks)}.`}), button(`Check this ${label(g.looks)}`, () => pick(g.looks, true), 'btn btn-primary')) : null, J ? null : choose,
        J && J.shift ? text(`I’m assuming a capo on fret ${J.shift}. Without a capo, it’s the same shape, ${some(J.shift, 'fret', 'frets')} further along: the chord then has another name.`) : null,
        cards(keys.filter(k => first.has(k))), rest.length ? h('details', {}, h('summary', {text: rest.length > 1 ? `See the ${rest.length} other positions` : 'See the other position'}), cards(rest)) : null,
        J ? h('div', {class: 'legend neck-key'}, ...[['is-ok', 'well placed'], ['is-bad', 'to move'], ['is-goal', 'place to take'], ['is-free', 'outside the chord']].map(([c, t]) => h('span', {}, h('i', {class: c}), t))) : null,
        text('1 is the index finger, 2 the middle, 3 the ring, 4 the little finger.', 'fine'), J ? choose : null, text('This is experimental: the camera is sometimes off by a fret or a string. Check by ear, string by string: each one should ring clearly.', 'fine')].filter(Boolean));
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
    const view = onVideo(media, [['ok', 'good posture'], ['bad', 'to correct'], ['none', 'not judged yet']], (pen, W, H, t) => {
      const at = between(list, t, x => x[1]); if (!at) return [null, 'Outside the part that was watched'];
      const a = at.row, hit = a[2] === 'bad' && POSE.find(([re]) => re.test(p.rules[a[4]] || '')); bones(pen, W, H, at.pts, a[2], a[3]);
      return a[2] === 'ok' ? ['ok', 'Good posture'] : a[2] === 'bad' ? ['bad', hit ? hit[1] : 'To correct', hit && hit[2] ? hit[2] : ''] : [null, 'Not judged yet'];
    });
    // Un instant où ce conseil s'applique vraiment : le début du plus long passage, juste après qu'il a commencé.
    return {go(re) {
      let best = null, run = null; for (const x of list) { if (x[2] === 'bad' && re.test(p.rules[x[4]] || '')) { run = run ? {from: run.from, to: x[0]} : {from: x[0], to: x[0]}; if (!best || run.to - run.from > best.to - best.from) best = run; } else run = null; }
      if (!best) return false; view.go(Math.min(best.to, best.from + .12)); return true;
    }};
  }
  /* Un seul conseil principal, le plus fréquent ; les autres dessous. Ce qui va bien et ce qui n'a pas été vu sont dits à part. */
  const GUIDE = [[/^Rapproche-toi/, 'Come a little closer: you’re too small in the picture.'], [/^Eloigne-toi/, 'Step back a little: I need to see your head, shoulders and hips.'], [/^Montre tes genoux/, 'The video is too short. I need about ten seconds, holding still at the start.'], [/^Assieds-toi/, 'I see you standing. This instrument is played sitting down: check the instrument you chose.']];
  const guideOf = s => (GUIDE.find(([re]) => re.test(s || '')) || [0, 'I need about ten seconds side-on, holding still at the start: I use it as a reference.'])[1];
  function posture(p, media) {
    if (!p.samples.length && p.coverage >= .6) return [h('p', {class: 'big-fact', text: 'I can see you, but not enough to advise you'}), text(guideOf(p.guide))];
    if (!p.samples.length || p.coverage < .3) return [h('p', {class: 'big-fact', text: 'I couldn’t see you well'}), text('Step back a little: your head, back and knees must be in the picture. Hold still for the first six seconds.')];
    const body = skeleton(p, media), tips = new Map(), unseen = new Set(); let fine = 0, judged = 0;
    for (const s of p.samples) {
      const hit = POSE.find(([re]) => re.test(s.rule)); for (const [re, t] of UNSEEN) if (re.test(s.rule)) unseen.add(t);
      if (hit) { judged++; if (!tips.has(hit[1])) tips.set(hit[1], {title: hit[1], say: hit[2], n: 0, at: s.start, re: hit[0]}); tips.get(hit[1]).n++; } else if (FINE.test(s.rule)) { judged++; fine++; }
    }
    if (!judged) return [h('p', {class: 'big-fact', text: 'I can’t advise you yet'}), text(`I couldn’t see ${[...unseen].join(', or ') || 'your whole body'}.`)];
    const list = [...tips.values()].sort((a, b) => b.n - a.n), often = x => x.n >= .8 * judged ? 'almost all the time' : x.n >= .4 * judged ? 'a good part of the time' : 'at times', see = x => media ? button('See this moment', () => { if (!body || !body.go(x.re)) { media.currentTime = x.at; media.play(); } }, 'link-button') : null;
    const [first, ...rest] = list, good = fine / judged;
    return [h('p', {class: 'big-fact', text: !first || good >= .9 ? 'You’re holding yourself well!' : good >= .5 ? 'Good, overall.' : `${first.title}.`}),
      first && good < .9 ? h('div', {class: 'stack'}, h('p', {class: 'lead', text: `${good >= .5 ? `One thing to watch: ${first.title[0].toLowerCase()}${first.title.slice(1)}. ` : ''}${first.say ? `${first.say} ` : ''}That was the case ${often(first)}.`}), see(first)) : text('Back, head and shoulders are well placed. Keep it up.', 'lead'),
      good > .15 && first && good < .5 ? h('ul', {class: 'advice'}, h('li', {class: 'is-good'}, icon('check'), h('p', {text: 'At times your posture is already good: find that position again.'}))) : null,
      rest.length && good < .9 ? h('details', {}, h('summary', {text: rest.length > 1 ? 'More details, once the first one is sorted' : 'One more detail, once the first one is sorted'}), h('ul', {class: 'advice'}, rest.slice(0, 3).map(x => h('li', {}, icon('user'), h('div', {}, h('p', {text: `${x.title}.${x.say ? ` ${x.say}` : ''}`}), see(x)))))) : null,
      p.general_rules ? text('The video is too short to measure your starting position: I used general rules. With fifteen seconds, still at the start, I’ll be more precise.', 'fine') : null,
      p.seated_assumed ? text('I couldn’t see your knees well: I assumed you were sitting.', 'fine') : null,
      !p.seated_assumed && unseen.size ? text(`I couldn’t always see ${[...unseen].join(', or ')}.`, 'fine') : null, text('This is a musician’s advice, not medical advice. If it hurts, stop and talk to someone.', 'fine')];
  }
  // Avec une partition de référence : ce qui a été retrouvé, et l'évolution depuis la prise précédente.
  function comparison(r) {
    const a = r.alignment, c = r.comparison, out = [];
    if (a) out.push(h('h3', {text: a.coverage < .5 ? 'I can’t follow the score' : `${a.matched} of ${a.expected} notes from the score found`}), text(a.coverage < .5 ? 'The speed or the start probably don’t match. For a whole piece, use “Play it all” instead: DÉCLIC adapts to your speed.' : a.missing.length ? `Not found: ${[...new Set(a.missing.slice(0, 8).map(n => nameOf(n.pitch)))].join(', ')}.` : 'All the notes are there.'));
    if (c?.state === 'compared') out.push(text(c.after_ms < c.before_ms - 5 ? 'You’re closer to the tempo than last time.' : c.after_ms > c.before_ms + 5 ? 'Last time you were a little more in time.' : 'As precise as last time.'));
    return out;
  }
  // Les chiffres, pour qui sait les lire. Fermé au départ.
  function musician(r) {
    const pc = x => Math.round(x * 100) + '%', ms = x => x == null ? 'not measured' : Math.round(x) + ' ms', rows = [];
    if (r.alignment) rows.push(['Median offset', ms(r.alignment.median_ms)], ['Median spread', ms(r.alignment.mad_ms)], ['Extra notes', r.alignment.extra.length]);
    if (r.comparison?.state === 'compared') rows.push(['Median gap, before then now', `${ms(r.comparison.before_ms)}, ${ms(r.comparison.after_ms)}`]);
    if (r.coordination) rows.push(['Attacks assessed', r.coordination.summary.notes], ['Median offset of these attacks', ms(r.coordination.summary.median_offset_ms)], [`Attacks within ${r.coordination.summary.tolerance_ms} ms`, pc(r.coordination.summary.within_tolerance)]);
    if (r.notation) rows.push(['Written tempo', `${Math.round(r.notation.bpm)} quarter notes a minute`], ['Time signature', r.notation.meter]);
    if (r.piano) rows.push(['Notes with a visible hand', pc(r.piano.coverage)], ['Fingerings kept', r.piano.confident]);
    if (r.guitar) rows.push(['Frames analyzed', r.guitar.frames], ['Stable positions', r.guitar.positions.length]);
    if (r.posture) rows.push(['Body detected', pc(r.posture.coverage)], ['Reference position', r.posture.calibrated ? 'done' : 'incomplete']);
    if (r.posture?.samples.some(s => s.neural)) rows.push(['Second opinion, for guidance', [...new Set(r.posture.samples.filter(s => s.neural).map(s => s.neural))].slice(0, 3).join(', ')]);
    if (r.elapsed_s) rows.push(['Computing time', `${Math.round(r.elapsed_s)} s`]);
    const labels = {not_visible: 'hand hidden', uncertain: 'unsure', likely_appropriate: 'common', review_recommended: 'less common (for guidance, often too strict)'};
    const table = r.notes?.length ? h('div', {class: 'at-scroll', tabindex: '0', style: 'max-height:340px;overflow:auto', role: 'group', 'aria-label': 'Note by note'}, h('table', {}, h('thead', {}, h('tr', {}, ['Start', 'Note', 'Length', r.alignment ? 'Gap' : null, r.piano ? 'Finger' : null, r.piano ? 'Confidence' : null].filter(Boolean).map(x => h('th', {scope: 'col', text: x})))),
      h('tbody', {}, r.notes.slice(0, 400).map(n => h('tr', {}, h('td', {text: `${n.start.toFixed(2)} s`}), h('td', {text: `${nameOf(n.pitch)}${Math.floor(n.pitch / 12) - 1}`}), h('td', {text: `${(n.end - n.start).toFixed(2)} s`}), r.alignment ? h('td', {text: n.delta_ms == null ? 'extra' : ms(n.delta_ms)}) : null, r.piano ? h('td', {text: n.detector >= .5 ? `${n.finger.replace('L', 'G').replace('R', 'D')}, ${labels[n.verdict] || ''}` : 'non vu'}) : null, r.piano ? h('td', {text: n.detector == null ? '' : pc(n.detector)}) : null))))) : null;
    const extra = (r.missing || []).filter(m => !/confidence|score to compare/.test(m));
    return h('details', {}, h('summary', {text: 'Details for musicians'}), h('div', {class: 'stack'}, h('table', {}, h('tbody', {}, rows.map(([k, v]) => h('tr', {}, h('th', {scope: 'row', text: k}), h('td', {text: String(v)}))))), ...extra.map(m => text(m, 'fine')), table));
  }
  function report(r, url, media, save, remove) {
    const item = panel(h('h2', {text: r.title}));
    if (r.piano) item.append(...hands(r, media).filter(Boolean));
    if (r.guitar) item.append(...guitar(r.guitar, media).filter(Boolean));
    if (r.posture) item.append(...posture(r.posture, media).filter(Boolean));
    if (r.notes) {
      if (!r.piano && !r.notes.length) item.append(h('p', {class: 'big-fact', text: 'I didn’t hear any notes'}));
      if (r.notes.length) item.append(...(r.piano ? [lineOf(r, media).node] : heardNotes(r, media)), text('Listen and compare: I may miss a note or mix two up.', 'fine'));
      if (r.notation) item.append(h('h3', {text: 'Your score'}), window.violinSheet(url + '/export/musicxml'));
      else if (r.engraving?.preview) item.append(h('h3', {text: 'Your score'}), h('img', {class: 'at-scan', src: 'data:image/svg+xml;base64,' + r.engraving.preview, alt: 'Suggested score, first page'}));
      const file = (ext, label) => h('a', {class: 'btn', download: 'declic.' + ext, href: url + '/export/' + ext, text: label});
      if (r.notes.length) item.append(h('details', {}, h('summary', {text: 'Download for music software'}), cluster(file('mid', 'MIDI file'), file('musicxml', 'MusicXML score'))));
    }
    item.append(...comparison(r), musician(r));
    item.append(save ? cluster(button('Keep in my progress', save, 'btn btn-primary')) : cluster(button('Delete', remove)));
    return item;
  }

  let dispose = () => {};
  window.addEventListener('pagehide', () => dispose());
  DS.boot({page: 'workshop', title: 'Studio', needsProfile: true, load});
  async function load(ctx) {
    dispose();
    const base = '/api/atelier/' + encodeURIComponent(ctx.id), query = new URLSearchParams(location.search);
    const config = await request('/api/atelier/status?warm=true');
    if (ctx.stale()) return null;
    if (!query.get('mode') && !query.get('prise') && !query.get('instrument')) {
      const rows = await request(base + '/history').catch(() => []);
      return h('div', {class: 'page'}, h('header', {class: 'page-head'}, h('h1', {text: 'The studio'}), h('p', {text: 'Show or play what you’re working on. DÉCLIC watches, listens, and tells you what to improve.'})),
        h('a', {class: 'on-stage tool-lead', href: '/web/atelier.html?mode=scan'}, DS.plates.tool('camera'), h('span', {}, h('strong', {text: 'Scan a score'}), h('small', {text: 'Lay the page flat and take a photo. DÉCLIC reads the notes, plays them to you, and the page becomes a piece to learn.'}), h('span', {class: 'btn btn-primary btn-big', text: 'Scan a page'}))), DS.toolList(9, 1),
        rows.length ? h('section', {class: 'block'}, h('h2', {text: 'Your saved takes'}), h('ul', {class: 'log'}, rows.slice(0, 10).map(r => h('li', {}, h('a', {href: '/web/atelier.html?prise=' + r.id}, h('h3', {text: r.title}), h('span', {class: 'fine', text: fmt.dateShort(r.created_at)})))))) : null);
    }
    let gen = 0, job = null, blob = null, stream = null, media = null, take = null, closeReader = null, instrumentName = query.get('instrument') === 'violon' ? 'violon' : 'piano';
    const title = h('h1'), lead = h('p'), sketch = h('div'), content = h('div', {class: 'at-main'}), out = h('div', {class: 'at-result', 'aria-live': 'polite', tabindex: -1}), msg = h('div', {class: 'at-message', role: 'status'}), hold = h('div', {class: 'at-hold'});
    // L'attente : une barre qui suit le vrai travail, et un petit jeu. L'envoi compte peu ici, davantage quand la vidéo passe par Internet.
    let waiting = null; const SENT = /^(localhost|127\.|\[::1\])/.test(location.hostname) ? 2 : 15;
    function beginWait(word, options = {}) { waiting?.stop(); waiting = DS.waiting({word, ...options}); hold.replaceChildren(waiting.node); waiting.part(0, SENT); return waiting; }
    function dropWait() { waiting?.stop(); waiting = null; }
    const past = h('section', {class: 'block', hidden: true, 'aria-labelledby': 'past'});
    const say = (s, error = false) => { msg.setAttribute('role', error ? 'alert' : 'status'); msg.replaceChildren(s); };
    const queue = why => { say(why === 'busy' ? 'DÉCLIC is busy with someone else. Your turn is coming, don’t close the page.' : 'The connection dropped. I’m trying again, nothing is lost.'); }; const held = why => waiting ? waiting.word(why === 'busy' ? 'DÉCLIC is busy with someone else. Your turn is coming.' : 'The connection dropped. I’m trying again, nothing is lost.') : queue(why);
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
      past.replaceChildren(h('h2', {id: 'past', text: 'Your saved takes'}), h('ul', {class: 'log'}, rows.slice(0, 8).map(r => h('li', {}, h('a', {href: '/web/atelier.html?prise=' + r.id, onclick: e => { e.preventDefault(); open(r.id); }}, h('h3', {text: r.title}), h('span', {class: 'fine', text: fmt.dateShort(r.created_at)}))))));
    }
    function face(mode) { title.textContent = modes[mode][0]; lead.textContent = modes[mode][1]; sketch.replaceChildren(DS.plates.tool({scan: 'camera', audio: 'pen', piano: 'hand', guitar: 'guitar', posture: 'user'}[mode])); document.title = modes[mode][0] + ' · DÉCLIC'; }
    async function open(id) {
      reset(); const url = base + '/history/' + encodeURIComponent(id), current = gen;
      try {
        const r = await request(url); if (ctx.stale() || gen !== current) return;
        face(r.mode); content.replaceChildren(cluster(button('New take', () => choose(r.mode), 'btn btn-primary'), r.targets ? button('Play the same passage again', () => choose(r.mode, r)) : null));
        out.replaceChildren(report(r, url, null, null, async () => {
          if (!await DS.confirmDialog({title: 'Delete this take?', body: 'The rest of your progress doesn’t change.', confirm: 'Delete', danger: true})) return;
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
      if(!bitmap){if(file.size>48e6)throw Error('This file is over 48 MB. Send a single page.');return file;}
      const ratio=Math.min(1,2600/Math.max(bitmap.width,bitmap.height));
      const canvas=h('canvas',{width:Math.round(bitmap.width*ratio),height:Math.round(bitmap.height*ratio)});
      const pen=canvas.getContext('2d');pen.fillStyle='white';pen.fillRect(0,0,canvas.width,canvas.height);
      pen.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
      return new Promise((ok,no)=>canvas.toBlob(x=>x?ok(x):no(Error('Unreadable image.')),'image/jpeg',.92));
    }
    function original(r) {
      return h('div', {class: 'stack'}, text('Here are the symbols found on your page, as a second look. The score above doesn’t come from them.'), h('img', {class: 'at-scan', src: 'data:image/jpeg;base64,' + r.preview, alt: 'Symbols found on the page'}));
    }
    function scanPage(current){
      const input=h('input',{type:'file',accept:R.LISTS.page,'aria-label':'Page of music'});
      const busy=on=>{input.disabled=sample.disabled=on;cancel.hidden=!on;};
      let page=null,reader=null;
      async function run(body,detail,number){
        if(job)await request(job,{method:'DELETE'}).catch(()=>{});
        if(ctx.stale()||current!==gen)return null;
        const {token}=await request(base+'/scan?detail='+!!detail+(number?'&page='+number:''),{method:'POST',body,patient:{alive:()=>current===gen&&!ctx.stale(),onWait:held,onUpload:p=>waiting?.set(p)}});
        if(!token)return null;
        waiting?.part(SENT,100);waiting?.word('I’m reading your score…');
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
        busy(true);out.replaceChildren();say('');beginWait('I’m preparing your picture…',{onCancel:()=>choose('scan')});waiting.node.scrollIntoView({block:'center'});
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
              const b=e.currentTarget;b.disabled=true;b.textContent='One moment…';
              try{waiting?.stop();waiting=DS.waiting({word:'A second look at your page…',games:false});b.closest('details').append(waiting.node);const second=await run(page,true,number||result.reading.page);if(!second)return;await waiting.done();b.closest('details').append(original(second.review));say('');}
              catch(x){dropWait();say(x.message,true);}
              finally{b.hidden=true;}
            }});
          closeReader=()=>reader.dispose();
          const {page:at,pages}=result.reading,turn=(n,label)=>n>=1&&n<=pages?button(label,()=>inspect(file,n)):null;
          const leaf=pages>1?[h('div',{class:'notice stack'},h('strong',{text:`Page ${at} of ${pages}`}),!number&&at>1?text('The pages before it contain no music: I skipped them.'):null,cluster(...[turn(at-1,'Previous page'),turn(at+1,'Next page')].filter(Boolean)))]:[];
          out.replaceChildren(panel(...leaf,...(result.reading.turned?[h('p',{class:'notice',text:'Your photo was tilted: I straightened it before reading.'})]:[]),reader.view));say('');out.focus();
          out.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
        }catch(e){if(current===gen)dropWait();if(current===gen)say(e.name==='InvalidStateError'?'This picture can’t be opened. Take the photo again, or a screenshot.':e.message,true);}
        finally{busy(false);}
      }
      const sample=button('Try with Ode to Joy',async()=>{
        try{inspect(await (await fetch('/web/assets/omr/example.jpg')).blob());}catch(e){say('Example unavailable.',true);}
      });
      const cancel=button('Cancel',()=>choose('scan'));cancel.hidden=true;
      input.addEventListener('change',()=>{if(input.files[0])inspect(input.files[0]);});
      content.replaceChildren(panel(h('label',{class:'at-drop'},icon('staff'),h('strong',{text:'Take a photo, or choose a picture or a PDF'}),h('small',{text:'A printed score, flat, well lit, without shadows. iPhone photos included.'}),input),
        cluster(sample,cancel)));
    }
    const STAGE = [[/repérage du clavier/i, 'I’m finding your keyboard…'], [/repérage du manche/i, 'I’m finding the neck of your guitar…'], [/prépar/i, 'Getting ready…'], [/vidéo/i, 'I’m watching your video, frame by frame…'], [/audio|note|onset|transcri|musc|écoute/i, 'I’m listening to the notes…'], [/main/i, 'I’m watching your hands…'], [/partition|écriture/i, 'I’m writing the score…'], [/posture|corps/i, 'I’m looking at your posture…']];
    const stage = p => (STAGE.find(([re]) => re.test(p?.stage || '')) || [0, 'One moment…'])[1];
    async function wait(path, current) {
      for (;;) {
        const state = await request(path); if (current !== gen || ctx.stale()) return null;
        if (state.state === 'failed') throw Object.assign(Error(state.message), {need: state.need}); if (state.state === 'ready') return state.result;
        waiting?.word(stage(state.progress)); waiting?.set(state.progress?.percent); await new Promise(ok => setTimeout(ok, 300));
      }
    }
    const keep = (path, mode, r) => async e => { const b = e.currentTarget; b.disabled = true;
      try { await request(path + '/archive' + (r?.guitar ? '?chord=' + encodeURIComponent(r.guitar.chord) : ''), {method: 'POST'}); b.textContent = 'Kept in your progress'; await refresh(mode); } catch (err) { b.disabled = false; say(err.message, true); } };

    function choose(mode, previous = null) {
      reset(); face(mode); if (previous) instrumentName = previous.instrument; const current = gen;
      history.replaceState(null, '', location.pathname + '?mode=' + mode + (mode === 'audio' && instrumentName === 'violon' ? '&instrument=violon' : ''));
      refresh(mode).catch(() => {});
      if (mode === 'scan') return scanPage(current);
      const audio = mode === 'audio', pose = mode === 'posture', gtr = mode === 'guitar', hand = mode === 'piano', violin = audio && instrumentName === 'violon';
      const missing = config.missing[violin ? 'violin' : mode];
      if (missing.length) { content.replaceChildren(panel(h('h2', {text: 'Not available on this computer'}), text('Something is missing for this activity. The others work normally.'), h('a', {class: 'btn', href: '/web/atelier.html', text: 'Go back'}))); return; }
      const card = panel(), preview = h('div', {class: 'stack', hidden: true}), go = button(audio ? 'Write the notes' : 'Watch my video', run, 'btn btn-primary btn-big'), cancel = button('Cancel', () => choose(mode)); go.hidden = cancel.hidden = true;
      const chips = (values, get, set, label) => { const box = h('div', {class: 'chips', role: 'group', 'aria-label': label}, values.map(([v, t]) => h('button', {type: 'button', class: 'chip', 'aria-pressed': String(get() === v), text: t, onclick: e => { set(v); [...box.children].forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); }}))); return box; };
      const MOST = violin ? 59.5 : R.LONGEST, minutes = violin ? 'the first minute' : 'the first three minutes';
      let chord = 'observe', who = 'piano', file = null, cal = null, sent = null;
      // Le clavier et le manche se repèrent tout seuls. Les quatre points à la main ne servent que si l'image ne suffit pas.
      const marks = why => { if (!file || cal) return; out.replaceChildren(); media.controls = false; cal = calibration(media, mode); const keep = [file, sent], back = button('Let DÉCLIC find it', () => show(...keep)); preview.replaceChildren(...[why ? h('p', {class: 'notice', role: 'alert', text: why}) : null, cal.view, cluster(back)].filter(Boolean)); if (media.readyState) media.onloadedmetadata(); say(''); preview.scrollIntoView({block: 'nearest'}); };
      const written = h('input', {type: 'checkbox'}), number = (min, max, value) => h('input', {type: 'number', min, max, step: 'any', value: value ?? null});
      const adv = {ref: h('input', {type: 'file', accept: '.mid,.midi,.xml,.musicxml,.mxl'}), perf: h('input', {type: 'file', accept: '.mid,.midi'}), part: h('input', {maxlength: 80}), bpm: number(20, 320), first: number(0, 180, previous ? previous.alignment?.first_s ?? 0 : 0),
        tempo: number(20, 320, previous?.notation?.bpm), meter: h('select', {}, ['4/4', '3/4', '2/4', '6/8'].map(v => h('option', {value: v, text: v, selected: previous?.notation?.meter === v}))), graph: h('input', {type: 'checkbox', checked: !!previous?.coordination}), pose: h('input', {type: 'checkbox'})};
      const advanced = () => pose ? null : h('details', {open: !!previous}, h('summary', {text: 'Settings for musicians'}), h('div', {class: 'stack', style: 'padding-bottom:12px'},
        previous ? text(`Same passage as “${previous.title}”: ${previous.targets.length} notes.`) : null,
        (audio || hand) && !previous ? h('div', {class: 'at-fields'}, field('Score to compare with (MusicXML or MIDI)', adv.ref), field('Part, if there are several', adv.part), field('Speed, in quarter notes per minute', adv.bpm)) : null,
        audio || hand ? field('First note expected at (seconds)', adv.first) : null,
        violin ? h('div', {class: 'at-fields'}, field('Tempo to write', adv.tempo), field('Time signature to write', adv.meter)) : null, violin ? h('label', {}, adv.graph, ' Also measure what’s early and late') : null,
        hand ? field('MIDI recorded at the same time as the video', adv.perf) : null, (hand || gtr) && !config.missing.posture.length ? h('label', {}, adv.pose, ' Also look at my posture') : null));
      if (audio) card.append(h('h2', {text: 'What do you play?'}), chips([['piano', 'Piano'], ['violon', 'Violin']], () => instrumentName, v => { instrumentName = v; choose('audio'); }, 'Instrument'));
      if (gtr) card.append(h('h2', {text: 'Which chord are you holding?'}), chips([['observe', 'I don’t know'], ...config.chords.map(c => [c, CHORD[c] || c])], () => chord, v => { chord = v; }, 'Chord'));
      if (pose) card.append(h('h2', {text: 'What’s your instrument?'}), chips([['piano', 'Piano'], ['guitare', 'Guitar'], ['violon', 'Violin'], ['batterie', 'Drums']], () => who, v => { who = v; }, 'Instrument'));
      const clip = h('input', {type: 'file', accept: audio ? R.LISTS.sound : R.LISTS.video, 'aria-label': audio ? 'Recording' : 'Video', onchange: () => attach(clip.files[0])});
      const drop = h('label', {class: 'at-drop'}, icon(audio ? 'rhythm' : 'play'), h('strong', {text: audio ? 'Choose a recording' : 'Choose a video'}), h('small', {text: audio ? `A sound or a video, in any format. I listen to ${minutes}.` : 'Any format, camera held still. I watch the first minute.'}), clip);
      async function attach(f) {
        if (!f || current !== gen) return; say('');
        if (!audio) return show(f);
        try { say('I’m preparing the sound…'); const got = await R.fromFile(f, MOST, hooks('I’m converting your file…')); if (current !== gen || !got) return; dropWait(); say(got.cut ? `Your recording is longer: I’m keeping ${minutes}.` : ''); show(got.file); }
        catch (e) { if (current === gen) { dropWait(); say(e.message, true); } }
      }
      // Ce que montre l'attente pendant qu'un gros fichier part et se convertit.
      const hooks = word => { const start = () => waiting || (say(''), beginWait(word, {onCancel: () => choose(mode)})); return {alive: () => current === gen && !ctx.stale(), onWait: w => { start(); held(w); }, onUpload: p => { start(); waiting.part(0, 60); waiting.set(p); }, onStage: p => { start(); waiting.part(60, 100); waiting.set(p?.percent); }}; };
      // Le navigateur ne sait pas montrer ce format : DÉCLIC en fait un MP4 pour l'écran, et analyse toujours l'original.
      async function translate(f) {
        go.hidden = true; preview.hidden = true;
        try { const got = await R.convert(ctx.id, f, 'video', 60, hooks('I’m converting your video…')); if (!got || current !== gen) return; await waiting?.done(); dropWait(); show(got.file, got.sent, got.whole); }
        catch (e) { if (current === gen) { dropWait(); say(e.message, true); } }
      }
      function show(f, already = null, whole = 0) {
        sent = already; const mine = f, note = text('', 'fine'); note.hidden = true;
        out.replaceChildren(); media?.pause(); if (blob) URL.revokeObjectURL(blob);
        file = f; blob = URL.createObjectURL(f); media = h(audio ? 'audio' : 'video', {controls: true, preload: 'metadata', playsinline: true, src: blob});
        if (!audio) {
          media.onerror = () => { if (gen !== current || file !== mine) return; if (already) say('I can’t show this video. Export it as MP4, then try again.', true); else translate(mine); };
          // Certains navigateurs jouent le son d'une vidéo sans savoir en montrer l'image.
          media.addEventListener('loadedmetadata', () => { if (gen !== current || file !== mine) return; if (!media.videoWidth && !already) return translate(mine); const s = Math.max(whole, isFinite(media.duration) ? media.duration : 0); if (s > 61) { note.textContent = `Your video is ${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, '0')} long: I’m watching the first minute.`; note.hidden = false; } });
        }
        cal = null; preview.hidden = go.hidden = false; preview.replaceChildren(media, note); preview.scrollIntoView({block: 'nearest'});
      }
      if (audio) {
        const level = R.meter(), clock = text('I’m listening.'), live = h('div', {class: 'listening on-stage stagebox', hidden: true}, h('strong', {text: 'Play now'}), level.node, clock, button('I’m done', () => end(), 'btn btn-primary btn-big'));
        const start = button('Record myself', async () => {
          say(''); try { take = await R.record({longest: MOST, onLevel: (v, t) => { level.set(v); clock.textContent = `${Math.floor(t)} seconds`; }, onFull: () => end()}); } catch (e) { return say(e.message, true); }
          if (current !== gen) { take.cancel(); take = null; return; } live.hidden = false; start.hidden = drop.hidden = preview.hidden = go.hidden = true;
        }, 'btn btn-primary btn-big');
        async function end() { const t = take; take = null; if (!t) return; const made = await t.stop(); if (current !== gen) return; live.hidden = true; start.hidden = drop.hidden = false; start.textContent = 'Start again';
          if (made.seconds < 1) return say('That’s too short. Start again.', true); if (made.peak < .006) say('I can barely hear anything. Move closer to the microphone and start again.', true); show(made.file); }
        card.append(cluster(start), live);
      }
      if (pose && navigator.mediaDevices) card.append(cluster(camera()), text('The camera only turns on when you press the button. Nothing is recorded.', 'fine'));
      if (hand) card.append(h('ol', {class: 'start-list'}, ['Place the phone above the keyboard and keep it still.', 'Show all the keys, well lit. I find the keyboard on my own.', 'Play a passage, up to one minute.'].map((t, i) => h('li', {}, h('strong', {text: String(i + 1)}), h('span', {text: t})))));
      if (gtr) card.append(text('Show the whole neck, from the headstock to the body. I find the frets and strings on my own.', 'fine'));
      card.append(drop, preview);
      if (audio && !violin && config.engraving) card.append(h('label', {class: 'fine'}, written, ' Draw the score as well (takes a little longer)'));
      card.append(...[advanced(), cluster(go, cancel)].filter(Boolean)); content.replaceChildren(card);

      function camera() {
        const camera = button('Turn on the camera', async () => {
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
            const hint=h('p',{class:'big-fact',text:'Getting ready. Hold still.'}),soon=DS.waiting({word:'I’m getting the coach ready…',games:false});
            const overlay=h('canvas',{width:640,height:480,style:'pointer-events:none'});
            const pen=overlay.getContext('2d');
            preview.hidden=false;preview.replaceChildren(h('div',{class:'at-frame'},live,overlay),hint,soon.node);
            const options={mode,title:'My posture, '+new Date().toLocaleDateString('en-US',{day:'numeric',month:'long'}),instrument:who};
            if(job)fetch(job,{method:'DELETE'}).catch(()=>{});
            const {token}=await request(base+'/live',{method:'POST',body:JSON.stringify(options),headers:{'Content-Type':'application/json'}});
            const path=base+'/jobs/'+token;
            if(ctx.stale()||current!==gen){fetch(path,{method:'DELETE'}).catch(()=>{});return;}
            job=path;out.replaceChildren();file=null;
            clip.disabled=true;
            camera.disabled=false;camera.textContent='I’m done';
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
              hint.textContent=p.feedback?.message?accent(p.feedback.message):['Prêt','Direct'].includes(p.stage)?'Hold still for a few seconds…':'Getting ready. Hold still.';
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
          } catch (e) { if (gen === current) say(({NotAllowedError: 'The camera isn’t allowed. Touch the padlock next to the page address, allow it, then try again.', NotFoundError: 'I can’t find a camera on this device. You can choose a video instead.', NotReadableError: 'The camera is already used by another application. Close it, then try again.'})[e.name] || (/fetch|network/i.test(e.message) ? 'The connection was cut. Try again.' : e.message), true); }
          finally { if (gen === current) { stopCamera(); camera.disabled = clip.disabled = false; camera.textContent = 'Turn on the camera'; preview.replaceChildren(); preview.hidden = true; } }
        }, 'btn btn-primary btn-big');
        return camera;
      }
      async function run() {
        if (!file || stream) return say(audio ? 'Record yourself first.' : 'Choose a video first.', true);
        if (cal && cal.points.length !== 4) return say('Place the four marks on the picture.', true);
        const name = ({audio: 'Your melody, ', piano: 'Your hands, ', guitar: 'Your chord, ', posture: 'Your posture, '})[mode] + new Date().toLocaleDateString('en-US', {day: 'numeric', month: 'long'});
        const options = {title: name, mode, written: written.checked, instrument: audio ? instrumentName : pose ? who : gtr ? 'guitare' : 'piano', points: cal?.points || [], chord: gtr ? chord : null, repeat_id: previous?.id || null, reference_part: adv.part.value.trim() || null, bpm: adv.bpm.value ? +adv.bpm.value : null, first: +adv.first.value || 0,
          notation_bpm: adv.tempo.value ? +adv.tempo.value : null, meter: adv.meter.value, with_coordination: violin && adv.graph.checked, with_pose: adv.pose.checked};
        if (options.with_coordination && !previous && !adv.ref.files.length) return say('To measure what’s early and late, add the score.', true);
        const data = new FormData(), wire = {alive: () => gen === current && !ctx.stale(), onWait: held}; if (adv.ref.files.length) data.append('reference', adv.ref.files[0]); if (adv.perf.files.length) data.append('performance', adv.perf.files[0]);
        if (job) fetch(job, {method: 'DELETE'}).catch(() => {});
        out.replaceChildren(); say(''); go.disabled = true; beginWait('I’m sending your take…', {onCancel: () => choose(mode)}).node.scrollIntoView({block: 'center'}); if (cal) cal.view.inert = true;
        try {
          if (!sent && file.size > 40e6) { sent = await R.parcel(ctx.id, file, {...wire, onUpload: p => waiting?.set(p)}); if (!sent) return; }
          data.append('options', JSON.stringify({...options, sent})); if (!sent) data.append('clip', file);
          const {token} = await request(base + '/jobs', {method: 'POST', body: data, patient: {alive: wire.alive, onWait: held, onUpload: p => sent || waiting?.set(p)}}), path = base + '/jobs/' + token; if (!token) return; waiting?.part(SENT, 100);
          if (ctx.stale() || current !== gen) { fetch(path, {method: 'DELETE'}).catch(() => {}); return; }
          job = path; const r = await wait(path, current); if (!r) return; await waiting?.done(); if (ctx.stale() || current !== gen) return; say('');
          out.replaceChildren(report(r, path, media, keep(path, mode, r)));
          const seen = media.closest('.pose-box');
          if (cal && seen) { const again = button('Place the four marks again', () => { again.remove(); cal.back(); }); preview.append(seen, again); cal.view.hidden = true; }
          else if ((hand || gtr) && seen) out.firstElementChild.append(h('details', {}, h('summary', {text: 'The lines don’t follow ' + (hand ? 'the keys' : 'the frets') + '?'}), text(`I looked for ${hand ? 'the keyboard' : 'the neck'} on my own${r.found && !r.found.sure ? ', without being completely sure' : ''}. If the lines are off, show me in four clicks.`), button('Show it myself', () => marks()))); out.focus({preventScroll: true}); out.scrollIntoView({block: 'start'});
        } catch (e) { if (gen === current) { dropWait(); if (/expired/.test(e.message)) sent = null; if (e.need === 'points') marks(e.message); else say(e.message, true); } }
        finally { go.disabled = false; if (current === gen && cal) cal.view.inert = false; cancel.hidden = true; }
      }
    }
    const uid = query.get('prise'), wanted = query.get('mode');
    if (uid) await open(uid); else choose(modes[wanted] ? wanted : query.get('instrument') === 'violon' ? 'audio' : 'scan');
    return h('div', {class: 'page'}, h('a', {class: 'back', href: '/web/atelier.html'}, icon('back'), 'The studio'), h('header', {class: 'page-head tool-head'}, h('div', {class: 'stack'}, title, lead), sketch), h('div', {class: 'at-main'}, content, msg, hold, out), past);
  }
})(window.DS);
