// Build saved reports: node pipeline/reports.js [slug...]  -> site/reports/<slug>.json
const fs = require('fs'), path = require('path'), E = require('../api/_engine.js');
const R = path.join(__dirname, '..');
const slugs = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(path.join(R, 'data/topics')).map(f => f.replace('.json', ''));
(async () => {
  for (const slug of slugs) {
    const d = JSON.parse(fs.readFileSync(path.join(R, 'data/topics', slug + '.json'), 'utf8'));
    for (let a = 0; a < 2; a++) {
      try {
        const r = await E.run(d.title, d.comments, process.env.SUBQ_API_KEY);
        const out = { slug, ...r, matched: d.matched, months: E.monthly(d.comments) };
        fs.writeFileSync(path.join(R, 'site/reports', slug + '.json'), JSON.stringify(out));
        console.log(slug, r.seconds + 's', Math.round(r.tokens / 1000) + 'K', 'camps', r.camps.length, 'shifts', r.shifts.length, 'problems', r.problems.length, 'quotes ok', r.checked.ok, 'dropped', r.checked.dropped);
        if (r.checked.ok >= 14) break;
      } catch (e) { console.log(slug, 'ERR', e.message); }
    }
  }
})();
