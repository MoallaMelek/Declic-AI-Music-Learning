/* Builds web/en from web: the same code, with every French sentence replaced by its translation (pages.json).
   node scripts/anglais/traduire.cjs           writes web/en
   node scripts/anglais/traduire.cjs --check   fails when a French sentence has no translation or when web/en is out of date
   Needs acorn (npm install acorn), only to rebuild: the result is part of the repository. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '../..'), acorn = (() => { for (const p of [...(process.env.ACORN || '').split(':').filter(Boolean), 'acorn']) { try { return require(p); } catch (e) { /* next */ } } throw Error('npm install acorn'); })();
const T = JSON.parse(fs.readFileSync(path.join(__dirname, 'pages.json'), 'utf8')), check = process.argv.includes('--check');
const PAGES = ['index', 'aujourdhui', 'pratiquer', 'jouer', 'progression', 'prediction', 'profil', 'seance', 'atelier', 'coordination', 'ensemble', 'guide', 'competences', 'historique', 'partition'];
const list = dir => fs.readdirSync(path.join(ROOT, dir)).filter(f => f.endsWith('.js')).map(f => `${dir}/${f}`);
const FILES = [...list('web/ds'), ...list('web/ds/pages'), 'web/learn/core.js', 'web/learn/audio.js', 'web/learn/widgets.js'].filter(f => !/(lab-note|modeles|conseil)\.js$/.test(f));
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n'), used = new Set(), left = [];
const FRENCH = /[à-ÿÀ-ß«»œ]|(^|[\s’'])(le|la|les|des|une|du|est|sont|pour|avec|dans|sur|pas|ton|tes|ta|cette|qui|que|plus|tu|sans|et|ou|ne|je|trop|bien|juste|mesure|doigts?|mains?)([\s’',.:!?]|$)/i;
// Any word used in the French sentences and never in the English ones gives a forgotten sentence away.
const words = t => t.toLowerCase().match(/[a-zà-ÿœ]{4,}/g) || [], said = new Set([...Object.values(T.all), ...Object.values(T.files).flatMap(Object.values)].flatMap(words));
const VOCABULARY = new Set(Object.keys(T.all).filter(t => t.includes(' ')).flatMap(words).filter(w => !said.has(w)));
const french = t => FRENCH.test(t) || (/^[^<>=;{}#_/]* [^<>=;{}#_/]*$/.test(t) && words(t).some(w => VOCABULARY.has(w)) && !/(^| )(btn|stagebox|is)\b|-/.test(t));
const esc = s => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');

// French puts a space before : ; ? ! %, English does not.
const point = t => { const v = t.replace(/ (?=[:;?!%])/g, ''); return v !== t && !/[a-zà-ÿ]/i.test(t.replace(/\{\d+\}/g, '')) ? v : undefined; };
function script(file) {
  let src = read(file);
  for (const [f, from, to] of T.code) if (f === file) { if (!src.includes(from)) throw Error(`${file}: code to adapt not found: ${from}`); src = src.split(from).join(to); }
  // English counts zero as a plural: "0 days".
  src = src.replaceAll(" > 1 ? 's' : ''", " === 1 ? '' : 's'").replaceAll(' > 1 ? many : one', ' === 1 ? one : many');
  const own = T.files[file] || {}, keep = new Set(T.keep), look = t => { const v = Object.hasOwn(own, t) ? own[t] : Object.hasOwn(T.all, t) ? T.all[t] : undefined; if (v !== undefined) used.add(t); return v ?? point(t); };
  const miss = t => { if (!keep.has(t) && french(t.replace(/\{\d+\}/g, ' ')) && !/^(--|\.|#|M\d)/.test(t)) left.push(`${file}: ${t}`); };
  const collect = (n, out) => { visit(n, null, out); return out.sort((a, b) => a[0] - b[0]); };
  const apply = (edits, from, to) => { let out = '', at = from; for (const [s, e, x] of edits) { out += src.slice(at, s) + x; at = e; } return out + src.slice(at, to); };
  function visit(n, parent, out) {
    if (n.type === 'Literal' && typeof n.value === 'string') {
      if (parent && parent.type === 'Property' && parent.key === n && !parent.computed) return;
      const own = n.value.match(/^\/(web\/(?:ds|learn)\/[\w./-]+\.js)$/);      // a script loaded on demand has its English copy too
      if (own && FILES.includes(own[1])) { out.push([n.start, n.end, `'/web/en/${own[1].slice(4)}'`]); return; }
      const v = look(n.value); if (v === undefined) return miss(n.value);
      if (v !== n.value) out.push([n.start, n.end, `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`]); return;
    }
    if (n.type === 'TemplateLiteral') {
      const key = n.quasis.map((q, i) => q.value.cooked + (i < n.expressions.length ? `{${i}}` : '')).join(''), v = look(key);
      if (v !== undefined) { out.push([n.start, n.end, '`' + v.split(/\{(\d+)\}/).map((x, i) => i % 2 ? '${' + apply(collect(n.expressions[+x], []), n.expressions[+x].start, n.expressions[+x].end) + '}' : esc(x)).join('') + '`']); return; }
      miss(key); n.expressions.forEach(e => visit(e, n, out)); return;
    }
    for (const k in n) { const v = n[k]; if (Array.isArray(v)) v.forEach(x => x && typeof x.type === 'string' && visit(x, n, out)); else if (v && typeof v.type === 'string') visit(v, n, out); }
  }
  const out = apply(collect(acorn.parse(src, {ecmaVersion: 'latest', sourceType: 'script'}), []), 0, src.length);
  acorn.parse(out, {ecmaVersion: 'latest', sourceType: 'script'}); return out;
}
function page(name) {
  let s = read(`web/${name}.html`).replace('<html lang="fr"', '<html lang="en"');
  for (const [fr, en] of Object.entries(T.html)) s = s.split(fr).join(en);
  s = s.replace(/\/web\/((?:ds|learn)\/[\w./-]+\.js)/g, (m, f) => FILES.includes(`web/${f}`) ? `/web/en/${f}` : m);
  for (const t of s.replace(/<style[\s\S]*?<\/style>/g, '').match(/(?<=>)[^<>{}]+(?=<)|(?<=(?:content|title|textContent)\s?=\s?["'])[^"']+/g) || []) if (FRENCH.test(t.replaceAll('DÉCLIC', ''))) left.push(`${name}.html: ${t.trim()}`);
  return s;
}
const built = {}; for (const f of FILES) built[f.replace('web/', 'web/en/')] = script(f); for (const p of PAGES) built[`web/en/${p}.html`] = page(p);
for (const l of [...new Set(left)]) console.log('NOT TRANSLATED', l);
for (const t of Object.keys(T.all)) if (!used.has(t)) console.log('UNUSED', t);
let stale = 0;
for (const [f, text] of Object.entries(built)) { const at = path.join(ROOT, f), old = fs.existsSync(at) ? fs.readFileSync(at, 'utf8').replace(/\r\n/g, '\n') : null; if (old === text) continue; stale++; if (check) console.log('OUT OF DATE', f); else { fs.mkdirSync(path.dirname(at), {recursive: true}); fs.writeFileSync(at, text); } }
// What the copies were built from: the Python tests compare it with web/, without needing node.
const sums = JSON.stringify(Object.fromEntries([...FILES, ...PAGES.map(p => `web/${p}.html`), 'scripts/anglais/pages.json'].map(f => [f, crypto.createHash('sha256').update(read(f)).digest('hex')])), null, 1) + '\n';
if (!check) fs.writeFileSync(path.join(__dirname, 'sources.json'), sums);
console.log(`${Object.keys(built).length} files, ${stale} ${check ? 'out of date' : 'written'}, ${new Set(left).size} sentences left in French`);
process.exitCode = check && (stale || left.length) ? 1 : 0;
