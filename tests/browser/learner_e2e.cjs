// Phase 10 acceptance journey in real Chromium against a real server (fresh local database):
// profile → "Commencer une séance" → initial assessment answered through the interface (buttons,
// on-screen keyboard, space-bar tapping, staff) → interruption and resume → summary → parcours
// and O08 section → library → advanced level → error states and boot guard.
// The answers are read from the test database to play a scripted learner: a pipeline test only,
// never evidence about learning or about the reference model.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const {spawn, spawnSync} = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), net = require('node:net'), os = require('node:os');
const ROOT = path.resolve(__dirname, '../..');
const OUT = path.resolve(process.env.DECLIC_E2E_OUTPUT || path.join(ROOT, 'runtime/e2e-learner'));
fs.mkdirSync(OUT, {recursive: true});
const python = process.env.DECLIC_PYTHON || 'python';
const DB = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'declic-learner-')), 'learning.sqlite');
const results = [], logs = [];
let server, browser, base;
const delay = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, label, ms = 30000) { const end = Date.now() + ms; let last; while (Date.now() < end) { try { if (await fn()) return; } catch (e) { last = e; } await delay(75); } throw new Error(`${label}: ${last || 'timeout'}`); }
async function test(name, fn) { await fn(); results.push({name, passed: true}); console.log(`PASS ${name}`); }
async function freePort() { return new Promise(r => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); }); }

function stored(itemId) {
  const code = 'import sqlite3,sys,json;c=sqlite3.connect(sys.argv[1]);r=c.execute("SELECT exercise,level,answer,served FROM items WHERE id=?",(sys.argv[2],)).fetchone();print(json.dumps({"exercise":r[0],"level":r[1],"answer":json.loads(r[2]),"served":json.loads(r[3])}))';
  const run = spawnSync(python, ['-c', code, DB, itemId], {encoding: 'utf8'});
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}
async function currentItemId(page) {
  return page.evaluate(async () => {
    const id = localStorage.getItem('declic-learner');
    const l = await (await fetch(`/api/learn/learners/${id}`)).json();
    const s = await (await fetch(`/api/learn/sessions/${l.active_session.id}`)).json();
    return s.current_item && s.current_item.id;
  });
}

// Answer the item on screen through the interface. `correct` decides the scripted answer.
async function answer(page, correct) {
  await page.waitForSelector('#q');
  const id = await currentItemId(page);
  const {exercise, answer: a, served} = stored(id);
  if (await page.locator('.kb-keys').count()) {
    const notes = correct ? a.notes : a.notes.map((n, i) => i === a.notes.length - 1 ? n + 1 : n);
    for (const n of notes) await page.locator(`.kb-key[data-midi="${n}"]`).dispatchEvent('pointerdown');
    await page.getByRole('button', {name: 'Valider ma réponse'}).click();
  } else if (exercise === 'pulsation') {
    await page.getByRole('button', {name: 'Démarrer'}).click();
    await delay(120);
    const ioi = a.ioi * 1000 * (correct ? 1 : 0.8);
    for (let k = 0; k < a.sync + a.cont; k++) { await page.keyboard.press('Space'); await delay(ioi); }
  } else if (exercise === 'rythme-echo') {
    await until(() => page.getByRole('button', {name: 'À moi de taper'}).isEnabled(), 'listening done', 20000);
    await page.getByRole('button', {name: 'À moi de taper'}).click();
    const onsets = correct ? a.onsets : a.onsets.slice(0, -1);
    let prev = 0;
    for (const o of onsets) { await delay((o - prev) * 600); prev = o; await page.keyboard.press('Space'); }
    await page.getByRole('button', {name: 'Valider mon rythme'}).click();
  } else if (exercise === 'lecture') {
    if (served.accidentals) await page.locator(`[data-acc="${a.accidental}"]`).click();
    const value = correct ? a.value : ['do', 'ré', 'mi', 'fa', 'sol', 'la', 'si'].find(l => l !== a.value);
    await page.locator('.options .opt').nth(served.options.findIndex(o=>o.value===value)).click();
  } else {
    const values = served.options.map(o => o.value);
    const value = correct ? a.value : values.find(v => v !== a.value);
    const label = served.options.find(o => o.value === value).label;
    await page.locator('.options .opt').nth(values.indexOf(value)).click();
  }
  await page.waitForSelector('.feedback-text', {timeout: 30000});
  return exercise;
}
async function next(page) { await page.locator('.next button').click(); await page.waitForSelector('.feedback-text', {state: 'detached'}); }

(async () => {
  const env = {...process.env, DECLIC_LEARNING_DB: DB, PYTHONPATH: ROOT, PYTHONUTF8: '1', OMP_NUM_THREADS: '1'};
  base = 'http://127.0.0.1:' + await freePort();
  server = spawn(python, ['-I','-B','-X','utf8','scripts/launch_final.py','--port', base.split(':').pop()], {cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe']});
  server.stdout.on('data', b => logs.push(b.toString())); server.stderr.on('data', b => logs.push(b.toString()));
  await until(async () => (await fetch(base + '/api/learn/catalog')).ok, 'server', 60000);
  browser = await chromium.launch({headless: true, args: ['--autoplay-policy=no-user-gesture-required'],
    ...(process.env.DECLIC_BROWSER_EXECUTABLE ? {executablePath: process.env.DECLIC_BROWSER_EXECUTABLE} : {})});
  const context = await browser.newContext({viewport: {width: 1280, height: 900}, reducedMotion: 'reduce'});
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));

  const click = name => page.getByRole('button',{name,exact:true}).first().click();
  const start = async (exercise,level) => {
    await page.goto(base+'/web/seance.html?exercise='+exercise+'&level='+level);
    await click('Commencer cet exercice');
    await page.locator('dialog[open], #q').first().waitFor();
    if(await page.locator('dialog[open]').count())await click('Interrompre et commencer');
    await page.locator('#q').waitFor();
  };
  await test('new learner and first assessment through Pupitre',async()=>{
    await page.goto(base+'/');
    await click('Créer mon profil');
    await page.locator('#np-name').fill('Test du parcours');
    await click('Créer et commencer');
    await page.getByRole('link',{name:'Commencer le premier bilan'}).click();
    await click('Commencer le bilan');
    await page.locator('#q').waitFor();
    assert.equal(await page.locator('.session-count').innerText(),'1 / 30');
  });
  const kinds=new Set();
  async function step(i){
    const correct=i%4!==3;
    const ex=await answer(page,correct);
    kinds.add(ex);
    if(ex==='hauteur-seuil') {
      assert.equal(await page.locator('h1.prompt').innerText(),'Réponse enregistrée');
      assert.equal(await page.locator('.estimate').count(),0);
    } else if(!['pulsation','rythme-echo'].includes(ex)) {
      assert.equal(await page.locator('.verdict h1').innerText(),correct?'Juste !':'Pas encore',ex);
    }
    await next(page);
  }
  await test('assessment answers and threshold measurement',async()=>{
    for(let i=0;i<10;i++)await step(i);
  });
  await test('resume on the same pending item',async()=>{
    await page.locator('#q').waitFor();
    const pending=await currentItemId(page);
    await page.goto(base+'/web/seance.html');
    await page.getByRole('button',{name:/Reprendre la séance/}).click();
    await page.locator('#q').waitFor();
    assert.equal(await currentItemId(page),pending);
    assert.equal(await page.locator('.session-count').innerText(),'11 / 30');
  });
  await test('remaining assessment including keyboard, tapping, sight reading and summary',async()=>{
    for(let i=10;i<30;i++)await step(i);
    for(const ex of ['hauteur-seuil','melodies','intervalles','rythmes','pulsation','lecture','echo'])assert.ok(kinds.has(ex),ex);
    await page.locator('.summary-score').waitFor();
    await page.screenshot({path:path.join(OUT,'03-summary.png')});
  });
  await test('skills, predictions, progression and history',async()=>{
    const id=await page.evaluate(()=>localStorage.getItem('declic-learner'));
    for(const name of ['competences','progression','historique']){
      await page.goto(base+'/web/'+name+'.html');
      await page.locator('main h1').first().waitFor();
      assert.equal(await page.locator('.problem').count(),0);
    }
    const data=await (await page.request.get(base+'/api/learn/learners/'+id+'/export')).json();
    assert.equal(data.attempts.length,30);
    assert.ok(data.attempts.every(a=>a.prediction));
  });
  await test('adaptive practice, explanation and early completion',async()=>{
    await page.goto(base+'/web/seance.html?go=1');
    await page.locator('#q').waitFor();
    for(let i=0;i<3;i++){await answer(page,true);await next(page);}
    await page.locator('.stage-help summary').click();
    assert.match(await page.locator('.stage-help').innerText(),/Pourquoi cet exercice/);
    await click('Terminer la séance maintenant');
    await click('Terminer et voir le bilan');
    await page.locator('.summary-score').waitFor();
    assert.match(await page.locator('.summary-score').innerText(),/sur 3/);
  });
  await test('exercise sheets retain references and advanced levels',async()=>{
    await page.goto(base+'/web/pratiquer.html');
    await until(async()=>await page.locator('#list .ex').count()===12,'catalogue');
    await page.locator('#list .ex').filter({has:page.locator('a[href*="exercise=intervalles"]')}).getByRole('button').click();
    await page.locator('dialog a[href*="exercices.html"]').waitFor();
    await page.locator('dialog a[href*="level=5"]').click();
    await click('Commencer cet exercice');
    await page.locator('#q').waitFor();
    assert.equal(await page.locator('.options .opt').count(),12);
    await answer(page,true);
    assert.equal(await page.locator('.verdict h1').innerText(),'Juste !');
  });
  await test('advanced and expert levels of every family are playable',async()=>{
    for(const [exercise,level] of [['accords',5],['melodies',5],['echo',5],['rythme-echo',4],['lecture',5],['degres',4],['cadences',4],['hauteur-comparaison',6],['rythmes',4]]){
      await start(exercise,level);
      assert.match(await page.locator('.meta-text').innerText(),new RegExp('niveau '+level));
      await answer(page,true);
      assert.equal(await page.locator('.verdict h1').innerText(),'Juste !',exercise);
    }
  });
  await test('invalid tapping is refused without grading',async()=>{
    await start('pulsation',1);
    const id=await currentItemId(page);
    await click('Démarrer');
    await until(()=>page.locator('.form-error').innerText().then(t=>/Aucune frappe/.test(t)),'invalid tapping',20000);
    assert.ok(await page.getByRole('button',{name:'Recommencer'}).isEnabled());
    assert.equal(await currentItemId(page),id);
  });

  await test('server down: a French message and a retry, never a fake result', async () => {
    await page.route('**/api/learn/**', r => r.abort());
    await page.goto(base + '/web/progression.html');
    await until(() => page.getByRole('heading', {name: 'DÉCLIC ne répond pas'}).isVisible(), 'down message');
    await page.screenshot({path: path.join(OUT, '06-server-down.png')});
    await page.unroute('**/api/learn/**');
    await page.getByRole('button', {name: 'Réessayer'}).click();
    await until(() => page.getByRole('heading', {name: 'Progression'}).isVisible(), 'recovered');
  });

  await test('boot guard: scripts that never run produce a recovery message', async () => {
    const p2 = await context.newPage();
    await p2.route('**/web/ds/app.js*', r=>r.abort());
    await p2.goto(base+'/web/seance.html');
    await until(()=>p2.getByRole('alert').isVisible(),'boot guard',15000);
    assert.match(await p2.getByRole('alert').innerText(),/Relance|recharge/i);
    await p2.route('**/web/living/*.js*', r => r.abort());
    await p2.goto(base + '/web/living.html');
    await until(() => p2.locator('#recovery').isVisible(), 'living guard', 15000);
    assert.match(await p2.locator('#recovery-message').innerText(), /scripts de la page/);
    // A blocked file is named, with the ad-blocker hint (uBlock blocked a file called fingerprint.js in Edge).
    assert.match(await p2.locator('#recovery-message').innerText(), /n’a pas pu être chargé \(adapters\.js\).*bloqueur/);
    assert.match(await p2.locator('#diagnostic').textContent(), /fichier non chargé · adapters\.js/);
    await p2.close();
  });

  await test('one navigation across the learner pages, mobile layout without overflow', async () => {
    const pages=[['/web/aujourdhui.html','Aujourd’hui'],['/web/pratiquer.html','Pratiquer'],['/web/competences.html','Compétences'],['/web/progression.html','Progression'],['/web/partition.html','Partition'],['/web/historique.html','Historique']];
    for(const [url,name] of pages){
      await page.goto(base+url);
      const nav=page.locator('.main-nav');
      await nav.waitFor();
      assert.deepEqual(await nav.getByRole('link').allInnerTexts(),pages.map(p=>p[1]));
      assert.equal(await nav.locator('[aria-current=page]').innerText(),name);
    }
    const mobile = await browser.newContext({viewport: {width: 390, height: 844}});
    const m = await mobile.newPage();
    await m.addInitScript(id => localStorage.setItem('declic-learner', id), await page.evaluate(() => localStorage.getItem('declic-learner')));
    for (const url of ['/', '/web/seance.html', '/web/progression.html', '/web/exercices.html']) {
      await m.goto(base + url); await delay(700);
      assert.ok(await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `no horizontal overflow on ${url}`);
    }
    await m.goto(base + '/web/progression.html'); await delay(700);
    await m.screenshot({path: path.join(OUT, '07-mobile-parcours.png')});
    await mobile.close();
  });

  assert.deepEqual(errors, [], 'no uncaught page error');
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({scope: 'scripted learner on a fresh local database: pipeline evidence only', results}, null, 2));
  console.log(`learner journey: ${results.length} scenarios passed`);
})().catch(e => { console.error(e); fs.writeFileSync(path.join(OUT, 'server.log'), logs.join('')); process.exitCode = 1; })
  .finally(async () => { if (browser) await browser.close(); if (server) server.kill('SIGTERM'); });
