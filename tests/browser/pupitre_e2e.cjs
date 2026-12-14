// Actual Pupitre routes, fresh temporary DB only. No real learner required.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {spawn} = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(),'declic-browser-'));
const python = process.env.DECLIC_PYTHON || 'python';
const server = spawn(python,['-I','-B','-X','utf8','scripts/launch_final.py','--port','8923'],{
  cwd:root, windowsHide:true,env:{...process.env,DECLIC_EVENTS_DB:path.join(temp,'events.sqlite'),DECLIC_LEARNING_DB:path.join(temp,'test.sqlite')}});
let browser;
server.stderr.on('data',x=>process.stderr.write(x));
(async()=>{
  const base=await new Promise((resolve,reject)=>{
    let buffer='';
    const timeout=setTimeout(()=>reject(Error('startup timeout')),100000);
    server.stdout.on('data',b=>{
      buffer+=b;
      for (const line of buffer.split('\n')) {
        if (!line.startsWith('{') || !line.includes('"ready"')) continue;
        const info=JSON.parse(line);
        assert.equal(info.profiles,0);
        clearTimeout(timeout);
        resolve(info.url);
      }
    });
    server.on('exit',()=>{clearTimeout(timeout);reject(Error('server stopped'));});
  });
  browser=await chromium.launch({headless:true,executablePath:process.env.DECLIC_BROWSER_EXECUTABLE||undefined,
    args:['--mute-audio','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']});
  const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(15000);
  const go=async route=>{await page.goto(base+'/web/'+route);await page.locator('h1').first().waitFor();};
  const click=name=>page.getByRole('button',{name,exact:true}).first().click();
  await go('aujourdhui.html');
  await click('Créer mon profil');
  await page.locator('#np-name').fill('Essai Pupitre');
  await click('Créer et commencer');
  await page.getByRole('button',{name:/Profil actif : Essai Pupitre/}).waitFor();
  console.log('PASS create profile');
  await go('seance.html?exercise=hauteur-comparaison&level=1');
  await click('Commencer cet exercice');
  let completed=false,count=0;
  for(let i=0;i<20;i++) {
    await page.locator('.options .opt').first().waitFor();
    if (i===1) {
      const pending=await page.evaluate(async()=>{
        const uid=localStorage.getItem('declic-learner');
        const learner=await (await fetch('/api/learn/learners/'+uid)).json();
        const session=await (await fetch('/api/learn/sessions/'+learner.active_session.id)).json();
        return session.current_item.id;
      });
      await page.goto(base+'/web/seance.html?resume=1');
      await page.locator('.options .opt').first().waitFor();
      assert.equal(pending,await page.evaluate(async()=>{
        const uid=localStorage.getItem('declic-learner');
        const learner=await (await fetch('/api/learn/learners/'+uid)).json();
        const session=await (await fetch('/api/learn/sessions/'+learner.active_session.id)).json();
        return session.current_item.id;
      }));
    }
    await page.locator('.options .opt').first().click();
    await page.locator('.feedback-text').waitFor();
    count++;
    completed=await page.getByText('Voir le bilan',{exact:true}).isVisible();
    await page.locator('.next button').click();
    if(completed)break;
  }
  assert.ok(completed);
  await page.locator('.summary-score').waitFor();
  const attempts=await page.evaluate(async()=>{
    const id=localStorage.getItem('declic-learner');
    return (await (await fetch('/api/learn/learners/'+id+'/timeline')).json()).attempts.length;
  });
  assert.equal(attempts,count);
  console.log('PASS resume, complete, summary and timeline',count);
  await go('partition.html');
  await page.getByRole('link',{name:'Ouvrir l’atelier'}).click();
  await page.getByText('Analyser la prise').waitFor();
  await click('Analyser la prise');
  await page.getByRole('alert').filter({hasText:/enregistrement/}).waitFor();
  await click('Guitare');
  await page.getByText('Observer un accord').waitFor();
  await click('Posture');
  await page.getByText('Observer sa posture').waitFor();
  await click('Transcrire');
  if(process.env.DECLIC_TEST_SCAN){
    await click('Scanner');
    await page.getByLabel(/Page PNG ou JPEG/).setInputFiles(process.env.DECLIC_TEST_SCAN);
    await click('Lire la page');
    await page.locator('img.at-scan').waitFor({timeout:190000});
    assert.ok(await page.locator('img.at-scan').evaluate(i=>i.decode().then(()=>i.naturalWidth>0)));
    await click('Revenir à la transcription');
    console.log('PASS optical review');
  }
  if(process.env.DECLIC_TEST_VIOLIN) {
    await click('Enregistrer au micro');
    await page.getByText(/Enregistrement · /).first().waitFor();
    await click('Arrêter et écouter');
    await page.locator('audio[src^="blob:"]').first().waitFor({state:'attached'});
    console.log('PASS microphone transport (Chromium test input only)');
    await page.getByLabel('Instrument à transcrire').selectOption('violon');
    await click('Charger l’exemple de violon');
    await page.getByText(/Exemple URMP chargé/).waitFor();
    assert.equal(await page.getByLabel('Partie si plusieurs instruments').inputValue(),'P1');
    await page.getByLabel('Instrument à transcrire').selectOption('piano');
    await page.getByLabel('Instrument à transcrire').selectOption('violon');
    await page.getByLabel('Enregistrement',{exact:true}).setInputFiles(path.resolve(process.env.DECLIC_TEST_VIOLIN));
    await page.getByText('Écriture de la partition',{exact:true}).click();
    await page.getByLabel('Tempo écrit, en noires par minute').fill('115.9');
    await page.getByRole('combobox',{name:/^Mesure/}).selectOption('3/4');
    await page.getByText('Comparer avec une partition').click();
    await page.getByLabel(/Référence · MIDI/).setInputFiles(path.join(root,'runtime/demo-ensemble/Sco_13_Hark_vn_vn_va.mid'));
    await page.getByLabel('Partie si plusieurs instruments').fill('P1');
    await page.getByLabel('Tempo en BPM').fill('115.9');
    await page.getByLabel(/Première attaque attendue/).fill('3.11');
    await page.getByLabel(/Comparer aussi avec GraphNet/).check();
    await click('Analyser la prise');
    await page.locator('.at-score svg').first().waitFor({timeout:200000});
    await page.getByText('Bilan croisé · partie P1').waitFor();
    for(const name of ['MIDI','MusicXML','Données JSON']){
      const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name,exact:true}).click()]);
      const bytes=fs.readFileSync(await download.path());
      if(name==='MIDI')assert.equal(bytes.toString('ascii',0,4),'MThd');
      if(name==='MusicXML')assert.match(bytes.toString(),/<beats>3<\/beats>/);
      if(name==='Données JSON')assert.equal(JSON.parse(bytes).notation.meter,'3/4');
    }
    if(process.env.DECLIC_SCORE_CAPTURE)await page.locator('.at-score').screenshot({path:process.env.DECLIC_SCORE_CAPTURE});
    if(await page.getByRole('button',{name:'Suivantes',exact:true}).isVisible()){
      await click('Suivantes');await click('Précédentes');
    }
    await page.setViewportSize({width:390,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.setViewportSize({width:1280,height:900});
    await click('Garder dans ma progression');
    await page.locator('.at-history button').waitFor();
    await go('progression.html');
    await page.getByRole('link',{name:/violon · .* notes estimées/}).first().click();
    await page.locator('.at-score svg').first().waitFor();
    await click('Rejouer le même passage');
    await page.getByLabel('Enregistrement',{exact:true}).setInputFiles(path.resolve(process.env.DECLIC_TEST_VIOLIN));
    await click('Analyser la prise');
    await page.getByText(/Même source que la prise précédente/).waitFor({timeout:200000});
    console.log('PASS repeat, duplicate refused for comparison');
    await click('Transcrire');
    await page.getByLabel('Instrument à transcrire').selectOption('piano');
    console.log('PASS violin, sheet, reference, GraphNet and saved observation');
  }
  if(process.env.DECLIC_TEST_WAV) {
    if(process.env.DECLIC_TEST_WRITTEN)await page.getByLabel(/Écrire une partition pour piano/).check();
    await page.getByLabel('Enregistrement',{exact:true}).setInputFiles(path.resolve(process.env.DECLIC_TEST_WAV));
    await click('Analyser la prise');
    await page.getByText('Garder dans ma progression').waitFor({timeout:310000});
    if(process.env.DECLIC_TEST_WRITTEN){
      await page.getByText(/Partition pour piano · .* mesures/).waitFor();
      assert.ok(await page.locator('img.at-scan').evaluate(i=>i.decode().then(()=>i.naturalWidth>0)));
      if(process.env.DECLIC_TEST_CAPTURE)await page.locator('img.at-scan').screenshot({path:path.join(process.env.DECLIC_TEST_CAPTURE,'page-preview.png')});
      console.log('PASS written piano preview');
    }
    for(const name of ['MIDI','MusicXML','Données JSON']){
      const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name,exact:true}).click()]);
      assert.ok(fs.statSync(await download.path()).size>40);
    }
    await click('Garder dans ma progression');
    await page.locator('.at-history button').first().waitFor();
    await go('progression.html');
    await page.getByText('Toutes mes prises').waitFor();
    await page.locator('a[href*="atelier.html?prise"]').first().click();
    await page.getByText('Supprimer cette prise').waitFor();
    await page.getByRole('button',{name:/Profil actif/}).click();
    await click('Créer un profil');
    await page.locator('#np-name').fill('Autre profil');
    await click('Créer et commencer');
    await page.getByRole('button',{name:/Profil actif : Autre profil/}).waitFor();
    await go('atelier.html');
    await page.getByText(/Tes prises apparaîtront/).waitFor();
    assert.equal(await page.locator('.at-history button').count(),0);
    console.log('PASS real upload, downloads, archive, profile isolation');
  }
  if(process.env.DECLIC_TEST_NEGATIVE_MP4) {
    for(const mode of ['piano','guitar']){
      await page.locator('[data-mode='+mode+']').click();
      await page.getByLabel('Enregistrement',{exact:true}).setInputFiles(path.resolve(process.env.DECLIC_TEST_NEGATIVE_MP4));
      const canvas=page.locator('.at-frame canvas');
      await canvas.waitFor();
      await page.waitForFunction(()=>document.querySelector('video')?.videoWidth>0);
      const box=await canvas.boundingBox();
      const points=mode==='piano'?[[.05,.05],[.95,.05],[.95,.95],[.05,.95]]:[[.1,.25],[.1,.6],[.9,.25],[.9,.6]];
      for(const [x,y] of points)await canvas.click({position:{x:x*box.width,y:y*box.height}});
      await page.getByText(/Vérifie que la grille/).waitFor();
      await click('Analyser la prise');
      await page.getByText('Garder dans ma progression').waitFor({timeout:120000});
      const report=await page.locator('.at-result').innerText();
      assert.match(report,mode==='piano'?/Aucune main exploitable/:/Aucune position exploitable/);
      assert.equal(await page.locator('.at-history button').count(),0);
    }
    console.log('PASS piano and guitar video calibration, abstention, opt-in history');
  }
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>window.DSTheme.set('dark'));
  for(const name of ['atelier','partition','progression','coordination','ensemble','aujourdhui','historique',
    'profil','pratiquer','competences','labo','modeles','multimodal','living','simulation','temporal','o08','research']){
    await go(name+'.html');
    if(name==='labo'){
      const sections=page.locator('.evidence details');
      assert.equal(await sections.count(),6);
      await sections.evaluateAll(rows=>rows.forEach(row=>row.open=true));
      if(process.env.DECLIC_TEST_CAPTURE)await page.locator('.evidence-chart').screenshot({path:path.join(process.env.DECLIC_TEST_CAPTURE,'lab-mobile.png')});
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS 18 mobile routes and laboratory');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
  await browser?.close();
  server.kill();
});
