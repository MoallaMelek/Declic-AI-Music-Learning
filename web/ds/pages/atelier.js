'use strict';
/* L'atelier : scanner une page, écrire ce que je joue, mes mains au piano, mon accord de guitare, ma posture.
   Une activité par écran, un geste à faire, une réponse en images et en mots simples. */
(function (DS) {
  const {h, icon, fmt} = DS, {dye, nameOf, piano: keys, melody} = DS.notes, R = DS.recorder;
  const modes = {
    scan: ['Scanner une partition', 'Prends une page en photo. DÉCLIC la lit et te la fait écouter.'],
    audio: ['Écrire ce que je joue', 'Enregistre-toi une demi-minute. DÉCLIC reconnaît les notes et les écrit.'],
    piano: ['Mes mains au piano', 'Filme le clavier vu de dessus. DÉCLIC te dit quel doigt joue quelle note.'],
    guitar: ['Mon accord de guitare', 'Filme ta main sur le manche. DÉCLIC regarde où se posent tes doigts.'],
    posture: ['Ma posture', 'Place-toi de profil, à deux mètres de la caméra. DÉCLIC te dit comment mieux te tenir.']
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
  function heardNotes(r, media) {
    // Le temps joué, sans inventer de mesure : une seconde vaut deux temps.
    const from = Math.min(...r.notes.map(n => n.start)), song = {title: r.title, meter: 4, notes: r.notes.map(n => [(n.start - from) * 2, Math.max(.25, Math.min(8, (n.end - n.start) * 2)), n.pitch])};
    const view = melody(song, {label: `${r.notes.length} notes entendues`, onPick: i => { if (media) { media.currentTime = Math.max(0, r.notes[i].start - .05); media.play(); } else keys.note(r.notes[i].pitch, .8); }});
    let on = false;
    const listen = button('Écouter les notes', () => { if (on) { keys.stop(); on = false; view.now(-1); listen.textContent = 'Écouter les notes'; return; } on = true; listen.textContent = 'Arrêter'; media?.pause();
      keys.play(song.notes, 120, {onNote: i => view.now(i), onEnd: () => { on = false; view.now(-1); listen.textContent = 'Écouter les notes'; }}); }, 'btn btn-primary');
    return h('section', {class: 'stagebox on-stage stack'}, view.node, cluster(listen, media ? button('Écouter ma prise', () => { keys.stop(); media.paused ? (media.currentTime = 0, media.play()) : media.pause(); }) : null));
  }
  function hands(r) {
    const seen = r.notes.filter(n => n.detector >= .5 && /^[LR][1-5]$/.test(n.finger || '')), odd = seen.filter(n => n.check || n.verdict === 'review_recommended');
    if (!seen.length) return [h('p', {class: 'big-fact', text: 'Je n’ai pas bien vu tes doigts'}), text('Vérifie la lumière et les quatre repères, et garde les deux mains dans l’image.')];
    const side = (k, label) => { const list = seen.filter(n => n.finger[0] === k); return h('div', {class: 'stack'}, h('h3', {text: label}), list.length ? h('ol', {class: 'finger-list'}, list.slice(0, 60).map(n => h('li', {class: odd.includes(n) ? 'is-check' : null, style: dye(n.pitch)}, nameOf(n.pitch), h('small', {text: FINGER[n.finger[1]]})))) : text('Elle n’a pas joué.')); };
    return [h('p', {class: 'big-fact', text: odd.length ? `${some(odd.length, 'doigt à revoir', 'doigts à revoir')} sur ${seen.length} notes` : 'Tes doigts sont bien placés'}),
      text(odd.length ? 'Les notes entourées se jouent d’habitude avec un autre doigt. Ce n’est pas interdit : essaie, et garde ce qui est confortable.' : `Sur les ${seen.length} notes que j’ai pu voir, tes doigts suivent les habitudes des pianistes.`),
      h('div', {class: 'hands'}, side('L', 'Main gauche'), side('R', 'Main droite')), seen.length < r.notes.length ? text(`${some(r.notes.length - seen.length, 'note jouée hors de ma vue', 'notes jouées hors de ma vue')}.`, 'fine') : null];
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
  function report(r, url, media, save, remove) {
    const item = panel(h('h2', {text: r.title}));
    if (r.piano) item.append(...hands(r).filter(Boolean));
    if (r.guitar) item.append(...guitar(r.guitar, media).filter(Boolean));
    if (r.posture) item.append(...posture(r.posture, media).filter(Boolean));
    if (r.notes) {
      if (!r.piano) item.append(h('p', {class: 'big-fact', text: r.notes.length ? `J’ai entendu ${some(r.notes.length, 'note', 'notes')}` : 'Je n’ai entendu aucune note'}));
      if (r.notes.length) item.append(heardNotes(r, media), text('Écoute et compare : je peux oublier une note ou en confondre deux.', 'fine'));
      if (r.notation) item.append(h('h3', {text: 'Ta partition'}), window.violinSheet(url + '/export/musicxml'));
      else if (r.engraving?.preview) item.append(h('h3', {text: 'Ta partition'}), h('img', {class: 'at-scan', src: 'data:image/svg+xml;base64,' + r.engraving.preview, alt: 'Partition proposée, première page'}));
      const file = (ext, label) => h('a', {class: 'btn', download: 'declic.' + ext, href: url + '/export/' + ext, text: label});
      if (r.notes.length) item.append(h('details', {}, h('summary', {text: 'Télécharger pour un logiciel de musique'}), cluster(file('mid', 'Fichier MIDI'), file('musicxml', 'Partition MusicXML'))));
    }
    item.append(save ? cluster(button('Garder dans mes progrès', save, 'btn btn-primary')) : cluster(button('Supprimer', remove)));
    return item;
  }

  let dispose = () => {};
  window.addEventListener('pagehide', () => dispose());
  DS.boot({page: 'play', title: 'Atelier', needsProfile: true, load});
  async function load(ctx) {
    dispose();
    const base = '/api/atelier/' + encodeURIComponent(ctx.id), query = new URLSearchParams(location.search);
    const config = await request('/api/atelier/status?warm=true');
    if (ctx.stale()) return null;
    let gen = 0, job = null, blob = null, stream = null, media = null, take = null, closeReader = null, instrumentName = query.get('instrument') === 'violon' ? 'violon' : 'piano';
    const title = h('h1'), lead = h('p'), content = h('div', {class: 'at-main'}), out = h('div', {class: 'at-result', 'aria-live': 'polite', tabindex: -1}), msg = h('div', {class: 'at-message', role: 'status'});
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
    function face(mode) { title.textContent = modes[mode][0]; lead.textContent = modes[mode][1]; document.title = modes[mode][0] + ' · DÉCLIC'; }
    async function open(id) {
      reset(); const url = base + '/history/' + encodeURIComponent(id), current = gen;
      try {
        const r = await request(url); if (ctx.stale() || gen !== current) return;
        face(r.mode); content.replaceChildren(cluster(button('Nouvelle prise', () => choose(r.mode), 'btn btn-primary')));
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

    function choose(mode) {
      reset(); face(mode); const current = gen;
      history.replaceState(null, '', location.pathname + '?mode=' + mode + (mode === 'audio' && instrumentName === 'violon' ? '&instrument=violon' : ''));
      refresh(mode).catch(() => {});
      if (mode === 'scan') return scanPage(current);
      const audio = mode === 'audio', pose = mode === 'posture', gtr = mode === 'guitar', hand = mode === 'piano', violin = audio && instrumentName === 'violon';
      const missing = config.missing[violin ? 'violin' : mode];
      if (missing.length) { content.replaceChildren(panel(h('h2', {text: 'Pas disponible sur cet ordinateur'}), text('Il manque une ressource pour cette activité. Les autres fonctionnent normalement.'), h('a', {class: 'btn', href: '/web/jouer.html', text: 'Revenir'}))); return; }
      const card = panel(), preview = h('div', {class: 'stack', hidden: true}), go = button(audio ? 'Écrire les notes' : 'Regarder ma vidéo', run, 'btn btn-primary btn-big'), cancel = button('Annuler', () => choose(mode)); go.hidden = cancel.hidden = true;
      const chips = (values, get, set, label) => { const box = h('div', {class: 'chips', role: 'group', 'aria-label': label}, values.map(([v, t]) => h('button', {type: 'button', class: 'chip', 'aria-pressed': String(get() === v), text: t, onclick: e => { set(v); [...box.children].forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); }}))); return box; };
      let chord = 'observe', who = 'piano', file = null, cal = null;
      const written = h('input', {type: 'checkbox'});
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
      if (hand) card.append(h('ul', {class: 'start-list'}, ['Pose le téléphone au-dessus du clavier, sans le bouger.', 'Les notes graves sont à gauche de l’image.', 'Joue un petit passage de quinze secondes.'].map((t, i) => h('li', {}, h('strong', {text: String(i + 1)}), h('span', {text: t})))));
      card.append(drop, preview);
      if (audio && !violin && config.engraving) card.append(h('label', {class: 'fine'}, written, ' Dessiner aussi la partition (un peu plus long)'));
      card.append(cluster(go, cancel)); content.replaceChildren(card);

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
          } catch (e) { if (gen === current) say('La caméra s’est arrêtée. Vérifie qu’elle est autorisée, puis réessaie.', true); }
          finally { if (gen === current) { stopCamera(); camera.disabled = clip.disabled = false; camera.textContent = 'Allumer la caméra'; preview.replaceChildren(); preview.hidden = true; } }
        }, 'btn btn-primary btn-big');
        return camera;
      }
      async function run() {
        if (!file || stream) return say(audio ? 'Enregistre-toi d’abord.' : 'Choisis d’abord une vidéo.', true);
        if (cal && cal.points.length !== 4) return say('Place les quatre repères sur l’image.', true);
        const name = modes[mode][0] + ', ' + new Date().toLocaleDateString('fr-FR', {day: 'numeric', month: 'long'});
        const options = {title: name, mode, written: written.checked, instrument: audio ? instrumentName : pose ? who : gtr ? 'guitare' : 'piano', points: cal?.points || [], chord: gtr ? chord : null};
        const data = new FormData(); data.append('options', JSON.stringify(options)); data.append('clip', file);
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
    return h('div', {class: 'page', style: '--tone:var(--n-sol)'}, h('p', {style: 'margin-bottom:18px'}, h('a', {class: 'fine', href: '/web/jouer.html', text: 'Retour à Jouer'})), h('header', {class: 'page-head'}, title, lead), h('div', {class: 'at-main'}, content, msg, out), past);
  }
})(window.DS);
