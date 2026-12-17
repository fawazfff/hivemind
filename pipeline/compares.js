// Build saved comparisons: node pipeline/compares.js a:b ...  -> site/compare/<a>-vs-<b>.json
const fs = require('fs'), path = require('path'), E = require('../api/_engine.js');
const R = path.join(__dirname, '..'); fs.mkdirSync(path.join(R, 'site/compare'), { recursive: true });
const load = s => JSON.parse(fs.readFileSync(path.join(R, 'data/topics', s + '.json'), 'utf8'));
(async () => {
  for (const pair of process.argv.slice(2)) {
    const [sa, sb] = pair.split(':'), da = load(sa), db = load(sb);
    const ids = new Set(da.comments.map(c => c.id));
    const a = E.cap(da.comments, 600000), b = E.cap(db.comments.filter(c => !ids.has(c.id)), 600000);
    for (let t = 0; t < 2; t++) {
      try {
        const r = await E.compare(da.title, a, db.title, b, process.env.SUBQ_API_KEY);
        const { raw, ...rest } = r; const out = { slug: `${sa}-vs-${sb}`, sa, sb, ...rest };
        fs.writeFileSync(path.join(R, 'data', out.slug + '.raw.json'), JSON.stringify({ raw, a: a.map(c => c.id), b: b.map(c => c.id) }));
        fs.writeFileSync(path.join(R, 'site/compare', out.slug + '.json'), JSON.stringify(out));
        console.log(out.slug, r.seconds + 's', Math.round(r.tokens / 1000) + 'K', 'agree', r.agree.length, 'split', r.split.length, 'ok', r.checked.ok, 'dropped', r.checked.dropped);
        if (r.checked.ok >= 14) break;
      } catch (e) { console.log(pair, 'ERR', e.message); }
    }
  }
})();
