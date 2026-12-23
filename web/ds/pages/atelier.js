'use strict';
(function (DS) {
  const {h, icon, fmt} = DS;
  const modes = {
    audio: ['Transcrire', 'staff', 'Du piano ou du violon à la partition', 'Repère les notes jouées dans ton enregistrement et compare-les à une partition si tu en as une.'],
    piano: ['Piano', 'keys', 'Quel doigt joue la note ?', 'Filme les 88 touches de dessus, graves à gauche, avec une caméra fixe. Le son de la vidéo sert à repérer les notes.'],
    guitar: ['Guitare', 'guitar', 'Observer un accord', 'Garde le manche horizontal et tiens un seul accord. Montre le sillet et la douzième frette. Les positions estimées restent incertaines.'],
    scan: ['Scanner','staff','Lire une page',''],
    posture: ['Posture', 'user', 'Observer sa posture', 'Place la caméra à environ deux mètres, de profil, tête et genoux visibles. Reste stable les six premières secondes pour la calibration.']
  };
  const text = (s,cls='at-caption') => h('p',{class:cls,text:s});
  const button = (s,fn,cls='btn') => h('button',{type:'button',class:cls,text:s,onclick:fn});
  const field = (s,input) => h('label',{class:'at-field'},s,input);
  const panel = (...kids) => h('section',{class:'at-panel panel stack'},...kids);
  const cluster = (...kids) => h('div',{class:'cluster'},...kids);
  const select = values => h('select',{},values.map(v=>h('option',{value:v,text:v})));
  const note = p => ['Do','Do♯','Ré','Mi♭','Mi','Fa','Fa♯','Sol','Sol♯','La','Si♭','Si'][p%12]+(Math.floor(p/12)-1);
  const pct = x => Math.round(x*100)+' %';
  const num = x => (+x).toLocaleString('fr-FR',{maximumFractionDigits:3});
  const stats = (...items) => h('div',{class:'at-readout'},items.map(([v,s])=>h('div',{},h('strong',{text:v}),h('span',{text:s}))));
  const wave = () => DS.svg('svg',{viewBox:'0 0 300 70',class:'at-wave','aria-hidden':true},
    Array.from({length:60},(_,i)=>{
      const a=2+Math.abs(Math.sin(i*.41)*Math.cos(i*.135))*28;
      return DS.svg('path',{d:'M'+(i*5+2)+' '+(35-a)+'v'+(a*2),stroke:'currentColor','stroke-width':3,'stroke-linecap':'round',opacity:.28+.7*a/30});
    }));
  async function request(path,options={}) {
    const r=await fetch(path,{cache:'no-store',...options});
    const data=await r.json();
    if (!r.ok) throw Error(typeof data.detail==='string'?data.detail:'Entrée invalide. Vérifie les fichiers.');
    return data;
  }
  function table(headers,rows) {
    return h('div',{class:'at-scroll',tabindex:0},h('table',{},
      h('thead',{},h('tr',{},headers.map(x=>h('th',{scope:'col',text:x})))),
      h('tbody',{},rows.map(row=>h('tr',{},row.map(x=>h('td',{},x)))))));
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
    const names=guitar?['sillet, mi grave','sillet, mi aigu','12ᵉ frette, mi grave','12ᵉ frette, mi aigu']:
      ['arrière gauche','arrière droit','avant droit','avant gauche'];
    const guide=text(''), grid=h('canvas',{'aria-label':'Calibrage sur la vidéo'});
    const frame=h('div',{class:'at-frame'},video,grid);
    const seek=h('input',{type:'range',min:0,max:15,value:0,step:.04,'aria-label':'Image de calibration'});
    seek.oninput=()=>{video.pause();video.currentTime=+seek.value;};
    video.onloadedmetadata=()=>{seek.max=Math.min(15,video.duration);draw();};
    video.ontimeupdate=()=>{seek.value=video.currentTime;draw();};
    const controls=cluster(button('Lecture / pause',()=>video.paused?video.play():video.pause()),
      button('Annuler le point',()=>{points.pop();draw();}),button('Recommencer',()=>{points.length=0;draw();}));
    const coords=[0,1].map(()=>h('input',{type:'number',min:0,max:100,step:'any'}));
    const manual=h('details',{},h('summary',{text:'Saisir les coordonnées au clavier'}),
      cluster(field('X en %',coords[0]),field('Y en %',coords[1]),button('Ajouter',()=>{
        if(coords.every(x=>x.value!==''&&x.checkValidity())&&points.length<4) {
          points.push(coords.map(x=>+x.value/100));draw();
        }
      })));
    let overlay=[];
    function draw() {
      const W=grid.width=1200,H=grid.height=Math.round(W*(video.videoHeight||9)/(video.videoWidth||16));
      const c=grid.getContext('2d');
      guide.textContent=points.length<4?'Point '+(points.length+1)+' sur 4 · '+names[points.length]+' — touche l’image.':
        'Vérifie que la grille suit '+(guitar?'les cordes et les frettes.':'les touches blanches.');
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
          guide.textContent='Repères croisés ou trop proches. Reprends les points dans l’ordre.';return;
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

  function roll(notes,media) {
    const W=1000,H=210;
    const pitches=notes.map(n=>n.pitch),lo=Math.min(...pitches)-1,hi=Math.max(...pitches)+1;
    const duration=Math.max(...notes.map(n=>n.end));
    const chart=DS.svg('svg',{class:'at-roll',viewBox:'0 0 1000 210',role:'img','aria-label':'Notes dans le temps, graves en bas. Détail dans le tableau.'});
    for(let p=lo;p<=hi;p++)if(p%12===0) chart.append(DS.svg('path',{d:'M0 '+(hi-p)*H/(hi-lo)+'h1000',stroke:'var(--line)',opacity:.34}));
    for(const n of notes)chart.append(DS.svg('rect',{x:n.start/duration*W,y:(hi-n.pitch)*H/(hi-lo),
      width:Math.max(3,(n.end-n.start)*W/duration),height:Math.min(11,H/(hi-lo)),rx:2,fill:(n.check||n.verdict==='review_recommended')?'var(--data-rythme)':'var(--accent)'}));
    if(media) {
      const cursor=DS.svg('path',{d:'M0 0V210',stroke:'var(--action)','stroke-width':3});
      chart.append(cursor);
      media.addEventListener('timeupdate',()=>cursor.setAttribute('transform','translate('+media.currentTime*W/duration+' 0)'));
      chart.onclick=e=>{media.currentTime=(e.clientX-chart.getBoundingClientRect().left)*duration/chart.clientWidth;media.play();};
    }
    return chart;
  }

  function report(r,url,media,save,remove) {
    const item=panel(h('h2',{text:r.title}),text(fmt.dateTime(r.created_at)+' · '+r.instrument+' · '+num(r.elapsed_s)+' s de traitement'));
    if(r.demonstration)item.append(text('Interprétation du corpus URMP. Tu peux reprendre sa partition. Les écarts de cet exemple restent exclus des comparaisons personnelles.'));
    const seek=t=>media?button(num(t)+' s',()=>{media.currentTime=t;media.play();},''):num(t)+' s';
    if(r.notes) {
      const notes=r.notes;
      item.append(h('h3',{text:r.note_source==='audio'?'Notes estimées dans l’enregistrement':'Notes de ton MIDI'}),
        stats([notes.length,'notes'],[note(Math.min(...notes.map(n=>n.pitch)))+' – '+note(Math.max(...notes.map(n=>n.pitch))),'étendue'],
          [num(Math.max(...notes.map(n=>n.end)))+' s','fin de la dernière note']),
        roll(notes,media),text(media?'Clique sur le relevé pour réécouter un passage.':'Lecture de gauche à droite, du grave en bas à l’aigu en haut.'));
      if(r.notation){
        const g=r.notation, how={estimated:'estimé',configured:'choisi',fallback:'par défaut'}[g.source];
        item.append(h('h3',{text:'Partition de violon'}),
          text(g.meter+' · '+num(g.bpm)+' BPM ('+how+') · première attaque à '+num(g.origin_s)+' s.'),
          window.violinSheet(url+'/export/musicxml'),
          text('Aperçu simplifié du MusicXML, arrondi à la double croche. Déplacement médian des débuts et fins de notes de '+num(g.median_shift_ms)+' ms. Le MIDI conserve le jeu original.'),
          text('Notes estimées, à vérifier à l’oreille. Certaines attaques peuvent manquer ou être confondues.'));
        if(r.reference_after_end)item.append(text(r.reference_after_end+' notes de la référence hors extrait, exclues de la comparaison.'));
        if(r.coordination){
          const s=r.coordination.summary;
          item.append(h('h3',{text:'Bilan croisé · partie '+r.reference_part}),
            stats([s.notes,'attaques attendues'],[num(s.median_offset_ms)+' ms','médiane GraphNet'],
              [r.alignment.median_ms==null?'—':num(r.alignment.median_ms)+' ms','médiane MUSC']),
            text('GraphNet estime le décalage des attaques attendues. MUSC utilise uniquement les notes associées. Une valeur négative indique une avance.'),
            text(s.alignment_suspect||r.alignment.coverage<.5?'Vérifie la partie, le tempo et le départ avant de conclure.':
              pct(s.within_tolerance)+' des attaques évaluées par GraphNet sont à ±'+s.tolerance_ms+' ms.'));
        }
      }else if(r.engraving){
        const g=r.engraving;
        item.append(h('h3',{text:'Partition pour piano · '+g.measures+' mesures'}),
          text('Proposition à relire. '+g.pitches+' têtes de notes écrites pour '+r.notes.length+' attaques estimées. Les liaisons et le découpage peuvent modifier ce nombre. La comparaison et le MIDI gardent le temps joué.'));
        if(g.preview)item.append(h('img',{class:'at-scan',src:'data:image/svg+xml;base64,'+g.preview,alt:'Première page de la proposition pour piano'}));
      }else if(r.note_source==='audio')item.append(text('Des attaques peuvent manquer ou être confondues. Le MusicXML conserve les temps sans inventer de mesures ni de rythme écrit.'));
      if(r.alignment) {
        const a=r.alignment;
        item.append(h('h3',{text:'Comparaison avec la partition'}),stats([a.matched+' / '+a.expected,'notes associées'],[a.missing.length,'non retrouvées'],[a.extra.length,'supplémentaires']),
          text('Même hauteur, à ±250 ms. Première note à '+num(a.first_s)+' s, sans correction des variations de tempo. '+
            (a.coverage<.5?'Peu de correspondances. Vérifie le tempo et le départ avant toute interprétation.':
              'Décalage médian '+num(a.median_ms)+' ms.'+(a.mad_ms!=null?' Dispersion médiane '+num(a.mad_ms)+' ms.':''))));
        if(a.missing.length)item.append(h('details',{},h('summary',{text:'Notes attendues non retrouvées'}),text(a.missing.map(n=>note(n.pitch)+' à '+num(n.start)+' s').join(' · '))));
      }
      if(r.piano) {
        item.append(h('h3',{text:'Doigté au piano'}),stats([pct(r.piano.coverage),'main visible'],[r.piano.confident,'doigtés retenus']),
          text('G ou D pour la main, de 1 (pouce) à 5 (auriculaire). Un choix rare peut convenir. La confiance concerne le doigt détecté, pas la qualité du geste.'),
          text(r.note_source==='audio'?'Décalage initial du son pris en compte : '+r.av_offset_ms+' ms. La détection des notes reste estimée.':'Le MIDI doit partager le départ de la vidéo.'));
      }
      const labels={not_visible:'Main masquée',uncertain:'Incertain',likely_appropriate:'Usuel',review_recommended:'Peu courant'};
      item.append(h('details',{open:!!r.piano},h('summary',{text:'Note par note'}),
        table(['Début','Note','Durée',...(r.alignment?['Écart']:[]),...(r.piano?['Doigt','Confiance','Usage']:[])],
          notes.map(n=>[seek(n.start),note(n.pitch),num(n.end-n.start)+' s',...(r.alignment?[n.delta_ms==null?'En plus':n.delta_ms+' ms']:[]),
            ...(r.piano?[n.detector>=.5?n.finger.replace('L','G').replace('R','D'):'—',n.detector!=null?pct(n.detector):'—',({same_finger:'Même doigt sur deux touches ?',reach:'Écart inhabituel',crossed:'Croisement à vérifier'})[n.check]||labels[n.verdict]]:[])]))));
    }
    if(r.guitar) {
      const g=r.guitar;
      item.append(h('h3',{text:g.chord==='observe'?'Positions repérées · expérimental':'Accord de '+g.chord+' · expérimental'}),stats([g.frames,'images analysées'],[g.positions.length,'positions stables']),
        text('Confiance non étalonnée. Vérifie les points jaunes sur la vidéo. Les cases et les cordes sont des hypothèses, sans effet sur ta maîtrise.','at-message'));
      if(!g.geometry_ok)item.append(text('Reprends la calibration avec le manche plus proche et horizontal.'));
      if(!g.positions.length)item.append(text('Aucune position exploitable. Garde la main visible et immobile sur un accord.'));
      for(const p of g.positions)item.append(cluster(seek(p.start),text(p.fingers.map(f=>({middle:'majeur',ring:'annulaire',pinky:'auriculaire',index:'index'})[f.finger]+' · '+f.string.replace('low E','mi grave').replace('high e','mi aigu')+' · case '+f.fret).join(' / '))),
        text(!g.geometry_ok?'Calibration à revoir':g.chord==='observe'?'Observation seule':({WRONG:'Écart possible avec la forme de référence',CORRECT:'Position compatible avec la forme de référence',UNCERTAIN:'Lecture incertaine'})[p.hint]));
    }
    if(r.posture) {
      const p=r.posture;
      item.append(h('h3',{text:'Posture et repères'}),stats([pct(p.coverage),'corps détecté'],[p.calibrated?'Oui':'Non','calibration']),
        text('Les conseils viennent des règles. L’avis neuronal est indicatif. Aucune conclusion médicale.'));
      if(!p.samples.length)item.append(text('Pas assez de repères après calibration. Recule la caméra et garde les hanches visibles.'));
      for(const s of p.samples.filter((x,i,arr)=>!i||arr[i-1].rule!==x.rule||arr[i-1].neural!==x.neural))
        item.append(cluster(seek(s.start),text(s.rule),text(s.neural?'Avis du modèle · '+s.neural+' ('+pct(s.confidence)+')':'Avis neuronal indisponible')));
    }
    if(!r.notation&&r.reference_after_end)item.append(text(r.reference_after_end+' notes hors extrait, exclues de la comparaison.'));
    item.append(AtelierPractice.guidance(r,media));
    for(const msg of r.missing)item.append(text(msg));
    item.append(h('details',{},h('summary',{text:'Origine des observations'}),
      text(Object.values(r.models).join(' · ')),text('Prise indépendante · '+r.id.slice(0,8)+' · versions et unités dans le fichier JSON.')));
    const download=(ext,label)=>h('a',{class:'btn',download:'declic.'+ext,href:url+'/export/'+ext,text:label});
    item.append(cluster(...(r.notes?[download('mid','MIDI'),download('musicxml','MusicXML')]:[]),download('json','Données JSON')),
      text('Cette prise ne modifie ni tes niveaux ni ta prochaine séance.'),
      save?button('Garder dans ma progression',save,'btn btn-primary'):button('Supprimer cette prise',remove));
    return item;
  }

  let dispose=()=>{};
  window.addEventListener('pagehide',()=>dispose());
  DS.boot({page:'score',title:'Atelier instrumental',needsProfile:true,load});
  async function load(ctx) {
    dispose();
    const base='/api/atelier/'+encodeURIComponent(ctx.id);
    const config=await request('/api/atelier/status');
    if(ctx.stale())return null;
    let audioInstrument=new URLSearchParams(location.search).get('instrument')==='violon'?'violon':'piano';
    let mic=null;
    let gen=0,job=null,blob=null,stream=null,media=null,cal=null;
    const tabs=h('div',{class:'at-tabs',role:'group','aria-label':'Activité'});
    const content=h('div',{class:'at-main'}),out=h('div',{class:'at-result','aria-live':'polite',tabindex:-1});
    const list=h('ul',{class:'at-history'});
    const msg=h('div',{class:'at-message',role:'status'});
    const say=(s,error=false)=>{msg.setAttribute('role',error?'alert':'status');msg.replaceChildren(s);};
    function stopCamera() {

      stream?.getTracks().forEach(x=>x.stop());stream=null;
    }
    function reset() {
      gen++;mic?.dispose();mic=null;
      stopCamera();
      if(job)fetch(job,{method:'DELETE',keepalive:true}).catch(()=>{});
      job=null;
      media?.pause();media=cal=null;
      if(blob)URL.revokeObjectURL(blob);
      blob=null;out.replaceChildren();say('');
    }
    const lifetime=new AbortController();
    dispose=()=>{lifetime.abort();reset();};
    window.addEventListener('storage',event=>{
      if(event.key==='declic-learner' && event.newValue!==ctx.id)reset();
    },{signal:lifetime.signal});
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden)mic?.stop();
      if(document.hidden&&stream&&!ctx.stale()) stopCamera();
    },{signal:lifetime.signal});
    async function refresh() {
      const rows=await request(base+'/history');
      if(ctx.stale())return;
      list.replaceChildren(...rows.map(row=>h('li',{},h('button',{type:'button',onclick:()=>open(row.id)},
        h('strong',{text:row.title}),h('small',{text:(row.instrument||modes[row.mode][0])+' · '+fmt.dateTime(row.created_at)})))));
      if(!rows.length)list.append(h('li',{},wave(),text('Tes prises apparaîtront ici quand tu choisiras de les garder.')));
    }
    async function open(id) {
      reset();
      const url=base+'/history/'+encodeURIComponent(id),current=gen;
      try {
        const r=await request(url);
        if(ctx.stale()||gen!==current)return;
        if(r.mode==='audio')audioInstrument=r.instrument;
        content.replaceChildren(button('Nouvelle prise',()=>choose(r.mode)));
        for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.mode===r.mode));
        out.replaceChildren(report(r,url,null,null,async()=>{
          if(!confirm('Supprimer uniquement cette observation de ton historique ?'))return;
          try {await request(url,{method:'DELETE'});choose(r.mode);await refresh();}
          catch(e){say(e.message,true);}
        }));
        if(r.targets)content.append(button('Rejouer le même passage',()=>choose(r.mode,r),'btn btn-primary'));
        out.focus();
      }catch(e){say(e.message,true);}
    }
    function scanPage(current){
      const input=h('input',{type:'file',accept:'image/png,image/jpeg'});
      const inspect=button('Lire la page',async()=>{
        const file=input.files[0];
        if(!file||file.size>8000000)return say('Choisis une image PNG ou JPEG de 8 Mo maximum.',true);
        inspect.disabled=input.disabled=true;cancel.hidden=false;
        out.replaceChildren();say('Envoi de la page au moteur local…');
        try{
          if(job)await request(job,{method:'DELETE'}).catch(()=>{});
          if(ctx.stale()||current!==gen)return;
          const {token}=await request(base+'/scan',{method:'POST',body:file});
          const path=base+'/jobs/'+token;
          if(ctx.stale()||current!==gen){fetch(path,{method:'DELETE'}).catch(()=>{});return;}
          job=path;
          while(current===gen&&!ctx.stale()){
            const result=await request(path);
            if(current!==gen||ctx.stale())return;
            if(result.state==='failed')throw Error(result.message);
            if(result.state==='ready'){
              const r=result.result.review;
              const block=panel(h('h2',{text:r.xml?'Partition provisoire':'Page à vérifier'}),
                stats([r.staves,'portées'],[r.symbols,'symboles proposés'],[r.accepted+' / '+r.regions,'régions retenues']),
                text(r.xml?'Ouvre le brouillon dans un éditeur et vérifie chaque mesure avant de le réutiliser.':
                  'La lecture ne permet pas de fournir des notes fiables. Recadre une portée bien éclairée ou importe une partition MIDI ou MusicXML.'),
                h('img',{class:'at-scan',src:'data:image/jpeg;base64,'+r.preview,alt:'Repères détectés sur ta page'}),
                text('Segmentation · '+(r.models.segmentation==='loaded'?'active':'indisponible')+
                  ' · Décodeur · '+(r.models.multimodal==='loaded'?'actif':'indisponible')+
                  ' · Lecture du texte · '+(r.models.ocr==='available'?r.texts+' zones':'indisponible')));
              const info=r.inspection;
              if(info?.low_confidence)block.append(text('Confiance insuffisante pour '+info.low_confidence+' portée(s). Les symboles repérés ne suffisent pas à valider la mélodie.'));
              if(r.staves===1 && info && !r.xml){
                const line=h('textarea',{class:'input',rows:4,maxlength:4096,spellcheck:false});
                line.value=info.pitches.join(' ');
                const meter=select(['4/4','3/4','2/4','6/8','3/8','9/8','12/8','2/2']);
                const ok=h('input',{type:'checkbox'});
                const feedback=h('p',{'aria-live':'polite'});
                const resetReview=()=>{ok.checked=false;feedback.textContent='';};
                line.addEventListener('input',resetReview);
                meter.addEventListener('change',resetReview);
                const save=button('Exporter ma relecture en MusicXML',async()=>{
                  if(!ok.checked){feedback.textContent='Relis puis confirme ta saisie.';return;}
                  const [beats,unit]=meter.value.split('/').map(Number);
                  save.disabled=true;
                  try{
                    const answer=await request(path+'/review',{method:'POST',headers:{'Content-Type':'application/json'},
                      body:JSON.stringify({measures:line.value,beats,unit,confirmed:true})});
                    if(ctx.stale()||current!==gen||!ok.checked)return;
                    const url=URL.createObjectURL(new Blob([answer.xml],{type:'application/xml'}));
                    h('a',{href:url,download:'melodie-relue.musicxml'}).click();
                    setTimeout(()=>URL.revokeObjectURL(url),3000);
                    feedback.textContent='Fichier créé. Vérifie-le dans ton éditeur avant de l’utiliser comme référence.';
                  }catch(e){feedback.textContent=e.message;}
                  finally{save.disabled=false;}
                });
                block.append(panel(h('h3',{text:'Relecture guidée · clé de sol, une seule voix'}),
                  text(info.pitches.length?'Hauteurs proposées sans armure, altérations ni rythme. Corrige les notes et ajoute les durées.':'Aucune hauteur exploitable. Tu peux saisir la mélodie à la main.'),
                  text('C4 = do central. C4/4 = noire, F#4/8 = croche, Bb4/2 = blanche, R/4 = soupir. Ajoute un point pour prolonger la durée. Sépare les mesures par |. Répète chaque altération.'),
                  text('Exemple en 3/4 : G4/2 D5/4 | B4/4. A4/8 G4/4. La première et la dernière mesure peuvent être incomplètes.'),
                  field('Mesure',meter),field('Mélodie à corriger',line),
                  h('label',{},ok,' J’ai vérifié la clé, les hauteurs, les silences et le rythme sur la partition.'),save,feedback));
              }
              if(r.xml)block.append(button('Télécharger le brouillon MusicXML',()=>{
                const url=URL.createObjectURL(new Blob([r.xml],{type:'application/xml'}));
                h('a',{href:url,download:'partition-a-verifier.musicxml'}).click();
                setTimeout(()=>URL.revokeObjectURL(url),3000);
              }));
              block.append(button('Revenir à la transcription',()=>choose('audio')));
              out.replaceChildren(block);say('');out.focus();return;
            }
            say(result.progress?.stage||'En attente');
            msg.append(h('progress',{'aria-label':'Lecture de la partition'}));
            await new Promise(resolve=>setTimeout(resolve,650));
          }
        }catch(e){if(current===gen)say(e.message,true);}
        finally{inspect.disabled=input.disabled=false;cancel.hidden=true;}
      },'btn btn-primary');
      const cancel=button('Annuler',()=>choose('scan'));cancel.hidden=true;
      const block=panel(h('h2',{text:'Lire une page de musique'}),
        text('Pour la relecture guidée, recadre une seule portée imprimée en clé de sol, sans accords. L’image reste temporaire. Chaque proposition doit être relue.'));
      if(config.optical_missing?.length)block.append(text('Lecteur optique à installer · '+config.optical_missing.join(', ')));
      else block.append(field('Page PNG ou JPEG · 8 Mo maximum',input),cluster(inspect,cancel));
      content.replaceChildren(block);
    }
    function choose(mode,previous=null) {
      reset();
      const current=gen, audio=mode==='audio', posture=mode==='posture', guitar=mode==='guitar', piano=mode==='piano';
      for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
      if(mode==='scan')return scanPage(current);
      const title=h('input',{required:true,maxlength:80,placeholder:'Ex. Nocturne, mesures 1 à 4',value:modes[mode][0]+' · '+new Date().toLocaleDateString('fr-FR')});
      if(previous&&audio)audioInstrument=previous.instrument;
      const violin=audio&&audioInstrument==='violon';
      const source=select(['piano','violon']);
      source.value=audioInstrument;
      source.onchange=()=>{audioInstrument=source.value;choose('audio');};
      const gridTempo=h('input',{type:'number',min:20,max:320,step:.1,placeholder:'Estimation automatique'});
      const meter=select(['4/4','3/4','2/4','6/8']);
      const part=h('input',{maxlength:80,placeholder:'Ex. P1'});
      const graph=h('input',{type:'checkbox'});
      if(previous)title.value=previous.title.replace(/ · reprise$/,'').slice(0,69)+' · reprise';
      const chord=select(['Observer sans évaluer',...config.chords]), instrument=select(['piano','guitare','violon','batterie']);
      const clip=h('input',{type:'file',accept:violin?'.wav,.flac,.mp3':audio?'.wav,.flac':'.mp4','aria-label':'Enregistrement'});
      const ref=h('input',{type:'file',accept:'.mid,.midi,.xml,.musicxml,.mxl'});
      const perf=h('input',{type:'file',accept:'.mid,.midi'});
      const bpm=h('input',{type:'number',min:20,max:320,step:.1,placeholder:'Celui de la partition'});
      const first=h('input',{type:'number',min:0,max:30,step:.01,value:0});
      const withPose=h('input',{type:'checkbox'});
      const preview=h('div',{class:'stack',hidden:true});
      const label=h('strong',{text:audio?'Choisir un enregistrement':'Choisir une vidéo'});
      const submit=button('Analyser la prise',run,'btn btn-primary');
      const cancel=button('Annuler',()=>{choose(mode,previous);say('Traitement annulé.');});
      cancel.hidden=true;
      const missing=config.missing[violin?'violin':mode];
      const card=panel(h('h2',{text:modes[mode][2]}),text(modes[mode][3]),
        h('div',{class:'at-fields'},field('Nom de la prise',title),audio?field('Instrument à transcrire',source):guitar?field('Accord tenu',chord):posture?field('Instrument',instrument):null));
      if(guitar)card.append(text('Pour une comparaison, choisis un seul accord tenu, sans capodastre. Pour un enchaînement, garde le mode observation.'));
      const written=h('input',{type:'checkbox'});
      if((audio&&!violin)||piano){
        if(config.engraving)card.append(h('label',{},written,' Écrire une partition pour piano'),
          text('Option expérimentale · ajoute du temps de calcul. Le MusicXML propose des mesures à relire. Le MIDI conserve les temps joués.'));
        else card.append(text('Notation mesurée non installée. Export en temps joué disponible.'));
      }
      if(violin)card.append(text('Violon seul · MUSC avec les trois têtes URMP. Sur CPU, l’analyse peut durer plus longtemps que la prise.'),
        h('details',{},h('summary',{text:'Écriture de la partition'}),
          h('div',{class:'at-fields'},field('Tempo écrit, en noires par minute',gridTempo),field('Mesure',meter)),
          text('Ces réglages changent uniquement la partition. Le MIDI et la comparaison gardent les instants joués.')));
      if(missing.length) {
        card.append(text('Analyse indisponible sur cet ordinateur. Ressource à installer : '+missing.join(', ')+'.','at-message'));
        if (posture || piano) card.append(text('Installe les détecteurs avec « Installer les reperes.cmd », puis recharge cette page. Aucun accès à la caméra avant ton accord.'));
        card.append(button('Vérifier les ressources',()=>DS.reload()));
        content.replaceChildren(card);return;
      }
      let file=null;
      function attach(f) {
        if(!f||current!==gen)return;
        if(f.size>48000000){file=null;preview.hidden=true;label.textContent="Choisir un autre extrait";say('Choisis un fichier de moins de 48 Mo.',true);return;}
        if(job) {fetch(job,{method:'DELETE'}).catch(()=>{});job=null;}
        out.replaceChildren();say('');
        media?.pause();if(blob)URL.revokeObjectURL(blob);
        file=f;label.textContent=f.name;blob=URL.createObjectURL(f);
        media=h(audio?'audio':'video',{controls:audio||posture,preload:'metadata',playsinline:true,src:blob});
        media.onerror=()=>{if(gen===current)say('Aperçu indisponible. Vérifie le format de ta prise.',true);};
        cal=audio||posture?null:calibration(media,mode);
        preview.hidden=false;preview.replaceChildren(cal?cal.view:media);
      }
      clip.onchange=()=>attach(clip.files[0]);
      card.append(h('label',{class:'at-drop'},icon(audio?'rhythm':'play'),label,
        h('small',{text:(violin?'WAV, FLAC ou MP3 · 30 premières secondes':audio?'WAV ou FLAC · 30 premières secondes':'MP4 · 15 premières secondes · 1080p max')+' · 48 Mo max'}),clip),preview);
      if(audio&&navigator.mediaDevices?.getUserMedia&&window.AudioContext){
        mic=AtelierPractice.microphone(attach,locked=>{
          clip.disabled=submit.disabled=source.disabled=locked;
          if(locked)media?.pause();
        },say);
        card.append(cluster(mic.control,text('30 s maximum · écoute avant de lancer l’analyse')));
      }
      if(posture&&navigator.mediaDevices) {
        const camera=button('Activer la caméra',async()=>{
          if(stream) {
            stopCamera();
            if(job)request(job+'/finish',{method:'POST'}).catch(()=>{});
            return;
          }
          camera.disabled=true;
          try {
            const capture=await navigator.mediaDevices.getUserMedia({audio:false,video:{width:640,height:480}});
            if(ctx.stale()||current!==gen){capture.getTracks().forEach(x=>x.stop());return;}
            stream=capture;
            const live=h('video',{autoplay:true,muted:true,playsinline:true});
            const canvas=h('canvas',{width:640,height:480});
            const paint=canvas.getContext('2d');
            live.srcObject=stream;await live.play();
            if(ctx.stale()||current!==gen)return;
            const hint=text('Attends la calibration avant de commencer.');
            const overlay=h('canvas',{width:640,height:480,style:'pointer-events:none'});
            const pen=overlay.getContext('2d');
            preview.hidden=false;preview.replaceChildren(h('div',{class:'at-frame'},live,overlay),hint);
            const options={mode,title:title.value.trim(),instrument:instrument.value};
            if(job)fetch(job,{method:'DELETE'}).catch(()=>{});
            const {token}=await request(base+'/live',{method:'POST',body:JSON.stringify(options),headers:{'Content-Type':'application/json'}});
            const path=base+'/jobs/'+token;
            if(ctx.stale()||current!==gen){fetch(path,{method:'DELETE'}).catch(()=>{});return;}
            job=path;out.replaceChildren();file=null;
            submit.disabled=clip.disabled=title.disabled=instrument.disabled=true;
            camera.disabled=false;camera.textContent='Terminer la prise';
            while(current===gen&&!ctx.stale()) {
              const state=await request(path);
              if(current!==gen||ctx.stale())return;
              if(state.state==='failed')throw Error(state.message);
              if(state.state==='ready') {
                say('');
                out.replaceChildren(report(state.result,path,null,async e=>{
                  const b=e.currentTarget;
                  try {await request(path+'/archive',{method:'POST'});b.disabled=true;b.textContent='Prise enregistrée';await refresh();}
                  catch(err){say(err.message,true);}
                }));
                break;
              }
              const p=state.progress||{};
              hint.textContent=p.feedback?.message||p.stage||'En attente du détecteur…';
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
          } catch(e) {
            if(gen===current)say('Direct interrompu. Vérifie les permissions et le cadrage. '+e.message,true);
          } finally {
            if(gen===current) {
              stopCamera();camera.disabled=submit.disabled=clip.disabled=title.disabled=instrument.disabled=false;
              camera.textContent='Activer la caméra';preview.replaceChildren();preview.hidden=true;
            }
          }
        });
        card.append(camera,text('Sans micro. Les images sont traitées sur cet ordinateur pendant une minute maximum. Termine la prise pour voir le bilan.'));
      }
      if(piano)card.append(h('details',{},h('summary',{text:'J’ai déjà le MIDI de cette prise'}),field('MIDI joué, synchronisé au début de la vidéo',perf),text('Il remplace la détection audio. N’utilise pas ici la partition attendue.')));
      if(previous){
        first.value=previous.alignment.first_s;graph.checked=!!previous.coordination;
        if(previous.notation){meter.value=previous.notation.meter;gridTempo.value=previous.notation.bpm;}
        card.append(h('section',{class:'at-coach stack'},h('strong',{text:'Reprise · '+previous.title}),
          text(previous.reference_part+' · '+previous.targets.length+' notes · '+(previous.tempo_bpm?previous.tempo_bpm+' BPM':'tempo de la partition')),
          field('Première attaque attendue (s)',first),
          violin?h('label',{},graph,' Comparer aussi avec GraphNet'):null,
          text('Rejoue le même extrait, au même tempo. Ajuste le départ à ton nouvel enregistrement.'),
          button('Changer de référence',()=>choose(mode))));
      }else if(audio||piano)card.append(h('details',{},h('summary',{text:'Comparer avec une partition'}),h('div',{class:'stack'},
        field('Référence · MIDI ou MusicXML (.xml, .musicxml, .mxl), 500 ko max',ref),
        field('Partie si plusieurs instruments',part),
        violin?h('label',{},graph,' Comparer aussi avec GraphNet (prise monodique WAV ou FLAC, 4 à 30 s, 12 Mo max)'):null,
        h('div',{class:'at-fields'},field('Tempo en BPM',bpm),field('Première attaque attendue (s)',first)),
        text('Choisis exactement le même passage. Le tempo reste fixe sauf si la partition contient ses propres changements et que tu laisses le tempo vide.'))));
      if(violin&&!previous){
        const example=button('Charger l’exemple de violon',async()=>{
          example.disabled=true;say('Chargement des pistes locales…');
          try{
            const d=await request('/api/ensemble/demo');
            if(current!==gen||ctx.stale())return;
            const m=d.members[0], decode=b=>Uint8Array.from(atob(b),ch=>ch.charCodeAt(0));
            attach(new File([decode(m.audio_b64)],m.audio_name,{type:'audio/wav'}));
            const dt=new DataTransfer();dt.items.add(new File([decode(d.reference_b64)],d.reference_name));
            ref.files=dt.files;part.value=m.part;bpm.value=gridTempo.value=d.tempo_bpm;first.value=d.start_s;
            graph.checked=true;ref.closest('details').open=true;title.value='Hark the Herald · violon 1';
            say('Exemple URMP chargé. Il s’agit d’un interprète du corpus. Utilise un profil de démonstration.');
          }catch(e){if(current===gen)say('Exemple indisponible. Vérifie le dossier local demo-ensemble.',true);}
          finally{example.disabled=false;}
        });
        card.append(cluster(example,text('URMP · 30 s avec partition et GraphNet')));
      }
      if((piano||guitar)&&!config.missing.posture.length)card.append(h('label',{},withPose,' Inclure la posture si le corps est visible'));
      card.append(cluster(submit,cancel),text('Traitement sur cet ordinateur. Le fichier temporaire est supprimé après analyse. Seules les observations que tu gardes rejoignent ton profil.'));
      content.replaceChildren(card);
      async function run() {
        if(!file||stream)return say('Choisis un enregistrement terminé.',true);
        if(!title.value.trim())return say('Donne un nom à la prise.',true);
        if(cal&&cal.points.length!==4)return say('Place les quatre repères sur la vidéo.',true);
        if(graph.checked&&!previous&&!ref.files.length)return say('Ajoute la partition attendue pour GraphNet.',true);
        if(!gridTempo.checkValidity()||!first.checkValidity()||!bpm.checkValidity())return say('Vérifie le tempo et le départ.',true);
        const options={title:title.value.trim(),mode,written:written.checked,repeat_id:previous?.id||null,reference_part:part.value.trim()||null,
          notation_bpm:gridTempo.value?+gridTempo.value:null,meter:meter.value,with_coordination:graph.checked,
          instrument:audio?source.value:posture?instrument.value:guitar?'guitare':'piano',
          points:cal?.points||[],chord:guitar?(chord.selectedIndex?chord.value:'observe'):null,bpm:bpm.value?+bpm.value:null,first:+first.value,with_pose:withPose.checked};
        const data=new FormData();data.append('options',JSON.stringify(options));data.append('clip',file);
        if(ref.files.length)data.append('reference',ref.files[0]);
        if(perf.files.length)data.append('performance',perf.files[0]);
        if(job)fetch(job,{method:'DELETE'}).catch(()=>{});
        out.replaceChildren();say('Préparation…');cancel.hidden=false;
        const fields=[...card.querySelectorAll('input,select,button')].filter(x=>x!==cancel);
        fields.forEach(x=>x.disabled=true);
        if(cal)cal.view.inert=true;
        let path;
        try {
          const {token}=await request(base+'/jobs',{method:'POST',body:data});
          path=base+'/jobs/'+token;
          if(ctx.stale()||current!==gen){fetch(path,{method:'DELETE'}).catch(()=>{});return;}
          job=path;
          while(current===gen&&!ctx.stale()) {
            const state=await request(path);
            if(current!==gen||ctx.stale())return;
            if(state.state==='failed')throw Error(state.message);
            if(state.state==='ready') {
              say('');
              if(state.result.guitar)cal.overlay(state.result.guitar.overlay);
              out.replaceChildren(report(state.result,path,media,async e=>{
                const b=e.currentTarget;b.disabled=true;
                try {await request(path+'/archive',{method:'POST'});b.textContent='Enregistrée dans ma progression';
                  if(state.result.targets)b.after(button('Rejouer le même passage',()=>choose(mode,state.result),'btn btn-primary'));
                  await refresh();}
                catch(err){b.disabled=false;say(err.message,true);}
              }));
              out.focus({preventScroll:true});out.scrollIntoView({block:'start'});return;
            }
            const p=state.progress||{};
            say((p.stage||'En attente')+(p.seconds!=null?' · '+num(p.seconds)+' s':''));
            msg.append(h('progress',{'aria-label':'Traitement local'}));
            await new Promise(resolve=>setTimeout(resolve,600));
          }
        } catch(e){if(gen===current)say(e.message,true);}
        finally {fields.forEach(x=>x.disabled=false);if(current===gen&&cal)cal.view.inert=false;cancel.hidden=true;}
      }
    }
    for(const [mode,[name,ic]] of Object.entries(modes))tabs.append(h('button',{type:'button','data-mode':mode,onclick:()=>choose(mode)},icon(ic),name));
    choose(new URLSearchParams(location.search).get('mode')==='scan'?'scan':'audio');
    await refresh();
    const uid=new URLSearchParams(location.search).get('prise');
    if(uid&&!ctx.stale())await open(uid);
    return h('div',{class:'page atelier'},h('header',{class:'page-head'},
      h('a',{href:'/web/partition.html',text:'‹  Partition'}),h('h1',{text:'Atelier instrumental'}),
      text('Travaille un passage et retrouve tes observations dans Progression.')),
      h('div',{class:'at-layout'},h('div',{class:'at-main'},tabs,content,msg,out),
        h('aside',{class:'at-main'},panel(h('h2',{text:'Mes prises'}),list,h('a',{href:'/web/progression.html',text:'Voir ma progression'})),
          panel(h('h3',{text:'Le rythme avec la partition'}),text('Pour mesurer les avances et les retards sur une mélodie ou entre plusieurs pistes.'),
            h('a',{href:'/web/coordination.html',text:'Jouer seul'}),h('a',{href:'/web/ensemble.html',text:'Jouer ensemble'})))));
  }
})(window.DS);
