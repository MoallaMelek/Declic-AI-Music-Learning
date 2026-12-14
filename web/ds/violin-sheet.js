'use strict';
// Compact, offline preview of our own MusicXML. Never insert user markup into the page.
window.violinSheet = function (url) {
  const {h,svg} = window.DS;
  const sheet=h('div',{class:'at-score',text:'Préparation de la partition…'});
  const label=h('span',{'aria-live':'polite'});
  const previous=h('button',{type:'button',class:'btn',text:'Précédentes'});
  const next=h('button',{type:'button',class:'btn',text:'Suivantes'});
  const nav=h('div',{class:'cluster',hidden:true},previous,label,next);
  const root=h('div',{class:'stack'},sheet,nav);

  function draw(bar, meter) {
    const [beats,unit]=meter, size=16*beats/unit;
    const width=86+size*22;
    const staff=svg('svg',{viewBox:'0 0 '+width+' 184',role:'img','aria-label':'Mesure '+bar.getAttribute('number')});
    const add=(tag,attrs)=>{const e=svg(tag,attrs);staff.append(e);return e;};
    function path(d,w=1) {add('path',{d,stroke:'currentColor','stroke-width':w,fill:'none','stroke-linecap':'round'});}
    function print(x,y,s,font=16) {
      add('text',{x,y,fill:'currentColor','font-size':font,'font-family':'Georgia, serif','font-weight':'bold'}).textContent=s;
    }
    for(let y=82;y<=122;y+=10)path('M5 '+y+'H'+(width-6),.8);
    path('M5 82v40M'+(width-6)+' 82v40',1.5);
    print(7,20,bar.getAttribute('number'),13);
    path('M20 118 C8 110 25 99 31 109 C42 128 5 131 10 108 C12 97 37 84 25 67 C13 78 29 113 28 132 Q28 144 18 137',2.8);
    add('circle',{cx:18,cy:136,r:3.6,fill:'currentColor'});
    print(39,100,beats,21);print(39,120,unit,21);
    let tick=0,last=0;
    const accidentals=new Map();
    for(const e of bar.children) {
      const val=tag=>e.querySelector(tag)?.textContent;
      const duration=Number(val('duration'));
      if(e.tagName==='backup'){tick-=duration;continue;}
      if(e.tagName!=='note')continue;
      if(!e.querySelector('chord')){last=tick;tick+=duration;}
      const x=72+22*last, voice=Number(val('voice')), kind=val('type');
      const flags=kind==='16th'?2:kind==='eighth'?1:0;
      let y=102+(voice-1)*14;
      if(e.querySelector('rest')){
        if(kind==='whole'||kind==='half')add('rect',{x:x-5,y:y-(kind==='whole'?10:5),width:11,height:5,fill:'currentColor'});
        else if(flags){
          path('M'+(x+4)+' '+(y-7)+'l-6 17',1.6);
          for(let i=0;i<flags;i++)path('M'+(x+4-i*3)+' '+(y-7+i*7)+'q-6 5 -8 0',3);
        }else path('M'+(x-3)+' '+(y-12)+'l6 8 -6 7 6 5 q-11 -4 -5 5',2.8);
      }else{
        const step='CDEFGAB'.indexOf(val('step'))+7*(Number(val('octave'))-4);
        y=132-step*5;
        for(let line=72;line>=y;line-=10)path('M'+(x-9)+' '+line+'h18');
        for(let line=132;line<=y;line+=10)path('M'+(x-9)+' '+line+'h18');
        const alter=Number(val('alter')||0);
        if(alter!==(accidentals.get(step)||0))print(x-17,y+5,alter===0?'♮':alter>0?'♯':'♭',16);
        accidentals.set(step,alter);
        const hollow=kind==='whole'||kind==='half';
        add('ellipse',{cx:x,cy:y,rx:5.6,ry:3.7,transform:'rotate(-22 '+x+' '+y+')',
          fill:hollow?'#fffdf6':'currentColor',stroke:'currentColor','stroke-width':hollow?2:1});
        const dir=y<102?1:-1;
        if(kind!=='whole'){
          const stem=x-5*dir;
          path('M'+stem+' '+y+'v'+(dir*30),1.5);
          for(let i=0;i<flags;i++)path('M'+stem+' '+(y+dir*(30-i*6))+'q11 '+(-6*dir)+' 8 '+(-15*dir),2);
        }
        if(e.querySelector('tie[type="start"]')){
          const span=Math.min(22*duration-6,width-10-x);
          path('M'+(x+2)+' '+(y-dir*6)+'q'+(span/2)+' '+(-12*dir)+' '+span+' 0',1.5);
        }
      }
      if(e.querySelector('dot'))add('circle',{cx:x+10,cy:y-3,r:1.6,fill:'currentColor'});
    }
    return staff;
  }
  fetch(url,{cache:'no-store'}).then(res=>{
    if(!res.ok)throw Error();
    return res.text();
  }).then(xml=>{
    const doc=new DOMParser().parseFromString(xml,'application/xml');
    const bars=[...doc.querySelectorAll('part > measure')];
    const meter=['beats','beat-type'].map(tag=>Number(doc.querySelector('time > '+tag).textContent));
    let first=0;
    function render(){
      sheet.replaceChildren(...bars.slice(first,first+4).map(bar=>draw(bar,meter)));
      label.textContent=(first+1)+' – '+Math.min(first+4,bars.length)+' / '+bars.length;
      nav.hidden=bars.length<=4;
      previous.disabled=first===0;next.disabled=first+4>=bars.length;
    }
    previous.onclick=()=>{first-=4;render();};
    next.onclick=()=>{first+=4;render();};
    render();
  }).catch(()=>{sheet.textContent='Aperçu indisponible. Essaie de rouvrir la prise.';});
  return root;
};
