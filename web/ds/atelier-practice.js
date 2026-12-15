'use strict';
/* Disposable audio and ungraded next steps. A profile change calls dispose(). */
window.AtelierPractice = (()=>{
  const {h}=window.DS;
  const p=s=>h('p',{class:'at-caption',text:s});
  const button=(label,action)=>h('button',{type:'button',class:'btn',onclick:action,text:label});
  const number=n=>Number(n).toLocaleString('fr-FR',{maximumFractionDigits:2});
  function guidance(r,media) {
    const panel=h('section',{class:'at-coach stack'},h('h3',{text:'Pour ta prochaine prise'}));
    const f=r.focus, c=r.comparison;
    if(c){
      if(c.state==='compared'){
        const change=c.after_ms-c.before_ms;
        panel.append(h('strong',{text:'Écart absolu médian · '+number(c.before_ms)+' → '+number(c.after_ms)+' ms'}),
          p('Sur '+c.common+' notes associées aux deux prises. '+(change===0?'Écart inchangé.':
            'Écart '+(change<0?'réduit':'accru')+' de '+number(Math.abs(change))+' ms.')),
          p('Notes associées sur '+c.expected+' attendues · '+c.before+' puis '+c.after+'. Ces deux prises ne suffisent pas à établir une tendance.'));
      }else panel.append(p(({duplicate:'Même source que la prise précédente. Enregistre un nouvel essai pour comparer.',
        example:'La piste URMP sert de démonstration. Enregistre deux prises personnelles pour mesurer une évolution.',
        limited:'Trop peu de notes communes pour comparer le placement.',
        length:'Les deux extraits couvrent des passages différents. Rejoue le même nombre de mesures.',
        removed:'La prise précédente a été supprimée.'})[c.state]||'Les sources ou les méthodes diffèrent. Les écarts ne sont pas comparés.'));
    }
    if(f?.kind==='repeat'){
      panel.append(h('strong',{text:'Rejoue les attaques de '+number(f.start)+' à '+number(f.last)+' s'}),
        p('Dans ce passage, '+f.matched+' notes sur '+f.expected+' sont associées. La moitié des écarts absolus sont au plus de '+number(f.absolute_ms)+' ms.'),
        p('Écoute ces attaques, marque la pulsation à la main, puis rejoue au tempo de départ. Vérifie d’abord que les notes détectées correspondent à ce que tu entends.'));
      if(media){
        const play=button('Réécouter en boucle',toggle);
        let looping=false;
        const start=Math.max(0,f.start-.35),end=Math.min(r.duration_s||15,f.last+.65);
        function toggle(){
          looping=!looping;
          play.textContent=looping?'Arrêter la boucle':'Réécouter en boucle';
          play.setAttribute('aria-pressed',String(looping));
          if(!looping){media.pause();return;}
          media.currentTime=start;
          media.play().catch(()=>{if(looping)toggle();});
        }
        media.addEventListener('timeupdate',()=>{if(looping&&media.currentTime>=end)media.currentTime=start;});
        panel.append(play);
      }
      panel.append(h('a',{href:'/web/pratiquer.html?famille=rythme',text:'Travailler la pulsation et le rythme'}));
    }else if(f)panel.append(p('Vérifie la partie, le tempo et la première attaque avant de conclure. Reprends un extrait lent et bien délimité.'));
    else if(r.notes)panel.append(p('Vérifie les attaques à l’oreille. Joins une partition indépendante au prochain essai pour mesurer les écarts de rythme.'));
    else if(r.guitar)panel.append(p('Tiens une seule forme, sans capodastre. Compare les repères sur tes doigts avec ta position réelle avant de déplacer la main.'));
    else if(r.posture)panel.append(p('Reprends la même installation, de profil si possible. Laisse la caméra voir les hanches et les genoux pendant la calibration.'));
    if(r.targets)panel.append(p('Garde cette prise pour réutiliser le passage. Seuls les instants et hauteurs attendus sont conservés avec tes observations.'));
    return panel;
  }

  // Preserve the actual capture clock. No compression, network stream or persistent blob.
  function wav(samples,rate){
    const bytes=new ArrayBuffer(44+samples.length*2),v=new DataView(bytes);
    const tag=(i,s)=>[...s].forEach((c,j)=>v.setUint8(i+j,c.charCodeAt(0)));
    tag(0,'RIFF');v.setUint32(4,bytes.byteLength-8,true);tag(8,'WAVEfmt ');
    v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
    v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);
    tag(36,'data');v.setUint32(40,samples.length*2,true);
    samples.forEach((x,i)=>v.setInt16(44+2*i,Math.round(Math.max(-1,Math.min(1,x))*32767),true));
    return new File([bytes],'prise.wav',{type:'audio/wav'});
  }

  function microphone(attach,locked,say){
    const control=button('Enregistrer au micro',()=>stream?finish():start());
    let stream,ctx,processor,input,buffer,size=0,clock,closed=false;
    function release(){
      clearInterval(clock);
      if(processor){processor.onaudioprocess=null;processor.disconnect();}
      input?.disconnect();stream?.getTracks().forEach(t=>t.stop());
      if(ctx&&ctx.state!=='closed')ctx.close().catch(()=>{});
      processor=input=ctx=stream=null;
    }
    function finish(){
      if(!ctx||closed)return;
      const rate=ctx.sampleRate;
      release();locked(false);
      control.textContent='Enregistrer au micro';
      if(size<rate*.25)return say('Prise trop courte. Recommence.',true);
      attach(wav(buffer.subarray(0,size),rate));buffer=null;
    }
    async function start(){
      locked(true);control.disabled=true;
      try{
        ctx=new AudioContext({sampleRate:44100});
        await ctx.resume();
        if(closed)return;
        const capture=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
        if(closed){capture.getTracks().forEach(t=>t.stop());return;}
        if(document.hidden){capture.getTracks().forEach(t=>t.stop());throw Error();}
        stream=capture;
        buffer=new Float32Array(ctx.sampleRate*30);size=0;
        input=ctx.createMediaStreamSource(stream);
        processor=ctx.createScriptProcessor(4096,1,1);
        processor.onaudioprocess=e=>{
          const block=e.inputBuffer.getChannelData(0).subarray(0,buffer.length-size);
          buffer.set(block,size);size+=block.length;
          if(size>=buffer.length)finish();
        };
        input.connect(processor);processor.connect(ctx.destination);
        stream.getAudioTracks()[0].onended=finish;
        control.disabled=false;
        control.textContent='Arrêter et écouter';
        clock=setInterval(()=>{if(ctx)say('Enregistrement · '+Math.floor(size/ctx.sampleRate)+' / 30 s');},300);
      }catch(e){
        release();
        if(!closed){control.disabled=false;locked(false);say('Micro indisponible ou accès refusé. Tu peux importer ton enregistrement.',true);}
      }
    }
    return {control,stop:finish,dispose(){closed=true;release();buffer=null;}};
  }
  return {guidance,microphone};
})();
