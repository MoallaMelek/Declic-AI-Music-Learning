// L'interface actuelle, avec le vrai serveur et des bases neuves : un profil, un exercice joué, puis toutes les pages.
const {chromium} = require(process.env.DECLIC_PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {spawn} = require('node:child_process');
const root = path.resolve(__dirname, '../..'), port = 8931, base = `http://127.0.0.1:${port}`;
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'declic-pages-')), out = path.join(root, 'runtime/e2e-pages');
const PAGES = ['aujourdhui', 'pratiquer', 'seance', 'jouer', 'atelier', 'atelier?mode=scan', 'atelier?mode=audio', 'atelier?mode=piano', 'atelier?mode=guitar', 'atelier?mode=posture',
  'coordination', 'ensemble', 'prediction', 'progression', 'progression#savoir', 'profil', 'guide'];
const url = p => { const [, name, rest] = p.match(/^([a-z]+)(.*)$/); return `${base}/web/${name}.html${rest}`; };
const server = spawn(process.env.DECLIC_PYTHON || 'python', ['-B', '-X', 'utf8', '-m', 'uvicorn', 'axis7.server:app', '--port', String(port), '--log-level', 'warning'], {cwd: root, windowsHide: true,
  env: {...process.env, DECLIC_LANGUE: 'fr', DECLIC_SURFACE: 'app', DECLIC_LEARNING_DB: path.join(temp, 'learning.sqlite'), DECLIC_EVENTS_DB: path.join(temp, 'events.sqlite')}});
server.stderr.on('data', x => process.stderr.write(x));
let browser, ended = false;
server.on('exit', code => { ended = code ?? true; });

(async () => {
  for (let i = 0; ; i++) {
    if (ended !== false) throw Error('le serveur s’est arrêté');
    if (i > 240) throw Error('le serveur ne répond pas');
    if (await fetch(base + '/api/health').then(r => r.ok, () => false)) break;
    await new Promise(r => setTimeout(r, 500));
  }
  fs.mkdirSync(out, {recursive: true});
  browser = await chromium.launch({headless: true, executablePath: process.env.DECLIC_BROWSER_EXECUTABLE || undefined, args: ['--no-sandbox', '--mute-audio', '--autoplay-policy=no-user-gesture-required']});
  const problems = [];
  const open = async (width, height, colorScheme) => {
    const context = await browser.newContext({viewport: {width, height}, colorScheme, reducedMotion: 'reduce'}), page = await context.newPage();
    page.setDefaultTimeout(20000);
    page.on('pageerror', e => problems.push(`${page.url()} : ${e.message}`));
    page.on('response', r => { if (r.status() >= 400) problems.push(`${page.url()} : ${r.status()} ${r.url()}`); });
    return {context, page};
  };

  // 1. Une personne arrive, crée son profil dans la page et le retrouve.
  const first = await open(1280, 860, 'light'), page = first.page;
  await page.goto(url('aujourdhui'));
  await page.locator('main h1').first().waitFor();
  const create = page.getByRole('button', {name: 'Créer mon profil'});
  if (!await create.count()) await page.locator('#profile-btn').click();
  await page.getByText(/^(Créer mon profil|Nouveau profil|Créer un profil)$/).first().click();
  await page.locator('#np-name').fill('Essai');
  await page.locator('#np-yes').check();
  await page.getByRole('button', {name: 'Créer et commencer'}).click();
  await page.waitForFunction(() => !document.querySelector('dialog') && document.querySelector('#pname')?.textContent === 'Essai');
  const learner = await page.evaluate(() => localStorage.getItem('declic-learner'));
  console.log('OK profil créé');

  // 2. Un exercice, avec de vraies réponses enregistrées par le serveur.
  await page.goto(url('seance') + '?exercise=intervalles&level=1');
  await page.locator('main .btn-primary').first().click();
  for (let n = 0; n < 3; n++) {
    const choice = page.locator('main button').filter({hasText: /quinte|tierce|octave|seconde/i}).nth(n);
    await choice.waitFor();
    const saved = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/answer'));
    await choice.click();
    const confirm = page.getByText('Valider ma réponse');
    if (await confirm.count() && await confirm.isEnabled()) await confirm.click();
    assert.equal((await saved).status(), 200);
    await page.locator('.feedback .next .btn-primary').click();
  }
  console.log('OK trois réponses enregistrées');
  await first.context.close();

  // 3. Toutes les pages, sur ordinateur et téléphone, en clair et en sombre.
  for (const [width, height, theme] of [[1360, 860, 'light'], [1360, 860, 'dark'], [390, 844, 'light'], [390, 844, 'dark']]) {
    const {context, page: p} = await open(width, height, theme);
    await context.addInitScript(id => localStorage.setItem('declic-learner', id), learner);
    for (const name of PAGES) {
      await p.goto(url(name));
      await p.locator('main h1, main h2').first().waitFor();
      await p.waitForLoadState('networkidle');
      const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (wide > 0) problems.push(`${name} déborde de ${wide} px (${width}, ${theme})`);
    }
    await p.goto(url('aujourdhui'));
    await p.waitForLoadState('networkidle');
    await p.screenshot({path: path.join(out, `accueil-${width}-${theme}.png`)});
    await context.close();
    console.log(`OK ${PAGES.length} pages en ${width} px, thème ${theme}`);
  }
  // 4. Les mêmes pages en anglais : aucun mot français à l'écran, ni dans ce que lit un lecteur d'écran.
  const table = require(path.join(root, 'scripts/anglais/pages.json')), words = t => t.toLowerCase().match(/[a-zà-ÿœ]{4,}/g) || [];
  const said = new Set([...Object.values(table.all), ...Object.values(table.files).flatMap(Object.values)].flatMap(words)), french = new Set(Object.keys(table.all).filter(t => t.includes(' ')).flatMap(words).filter(w => !said.has(w)));
  const own = /Essai|Frère Jacques|Au clair de la lune|Sur le pont d’Avignon|J’ai du bon tabac|Français|DÉCLIC/g;
  for (const [width, height] of [[1360, 860], [390, 844]]) {
    const {context, page: p} = await open(width, height, 'light');
    await context.addInitScript(id => localStorage.setItem('declic-learner', id), learner);
    await context.addCookies([{name: 'declic_langue', value: 'en', url: new URL('/', url('aujourdhui')).href}]);
    for (const name of PAGES) {
      await p.goto(url(name));
      await p.locator('main h1, main h2').first().waitFor();
      await p.waitForLoadState('networkidle');
      assert.equal(await p.locator('html').getAttribute('lang'), 'en');
      const {texts, wide} = await p.evaluate(() => { const out = [document.title], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (w.nextNode()) if (!/^(SCRIPT|STYLE|NOSCRIPT)$/.test(w.currentNode.parentElement.tagName)) out.push(w.currentNode.data);
        for (const e of document.querySelectorAll('[aria-label],[title],[placeholder]')) for (const a of ['aria-label', 'title', 'placeholder']) out.push(e.getAttribute(a) || ''); return {texts: out, wide: document.documentElement.scrollWidth - innerWidth}; });
      for (const t of texts) if (words(t.replace(own, '')).some(w => french.has(w))) problems.push(`${name} : du français dans la page anglaise : ${t.trim().slice(0, 90)}`);
      if (wide > 0) problems.push(`${name} en anglais déborde de ${wide} px (${width})`);
    }
    await context.close();
    console.log(`OK ${PAGES.length} pages en anglais en ${width} px`);
  }
  assert.deepEqual([...new Set(problems)], []);
  console.log('Interface vérifiée : aucune erreur.');
})().then(() => 0, e => { console.error(e); return 1; }).then(async code => { await browser?.close(); server.kill(); process.exit(code); });
