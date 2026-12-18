// Share pages and preview cards: node pipeline/share.js
// For every saved report (and comparison) writes site/<slug>/index.html with its own link preview,
// and renders a 1200x630 card to site/og/<slug>.png. Needs Playwright.
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const R = path.join(__dirname, '..'), SITE = 'https://hivemind-savant.vercel.app';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtK = n => n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : Math.round(n / 1000) + 'K';
function rng(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
function cloud(seed, w, h) { const r = rng(seed); let shade = '', body = ''; const n = Math.round(w / 38);
  for (let i = 0; i < n; i++) { const t = i / (n - 1), cx = w * .12 + t * w * .76 + (r() - .5) * 30, top = Math.sin(Math.PI * t), rad = h * .16 + top * h * .2 + r() * h * .08, cy = h * .62 - top * h * .16 + (r() - .5) * 14;
    body += `<circle cx="${cx}" cy="${cy}" r="${rad}"/>`; shade += `<circle cx="${cx + 8}" cy="${cy + rad * .42}" r="${rad * .9}"/>`; }
  body += `<ellipse cx="${w / 2}" cy="${h * .74}" rx="${w * .4}" ry="${h * .14}"/>`;
  return `<svg viewBox="-80 -80 ${w + 160} ${h + 160}" width="${w + 160}" height="${h + 160}"><defs><filter id="f${seed}" x="-40%" y="-60%" width="180%" height="220%"><feTurbulence type="fractalNoise" baseFrequency="0.011" numOctaves="4" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="46" xChannelSelector="R" yChannelSelector="G" result="d"/><feGaussianBlur in="d" stdDeviation="2.2"/></filter></defs><g filter="url(#f${seed})"><g fill="#c9d8ea" opacity=".9" transform="translate(0,6)">${shade}</g><g fill="#fdfeff">${body}</g></g></svg>`; }
const short = (t, n) => { t = String(t); if (t.length <= n) return t; const cut = t.slice(0, n); const m = cut.match(/^(.*[,;:])\s/); return (m && m[1].length > n * .55 ? m[1].replace(/[,;:]$/, '') : cut.replace(/\s+\S*$/, '')) + '…'; };
function card({ head, verdict, quote, stats }) {
  verdict = short(verdict, head.length > 16 ? 110 : 150);
  const hs = head.length > 22 ? 70 : head.length > 16 ? 84 : 100;
  return `<!doctype html><html><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Anton&family=Gochi+Hand&family=Manrope:wght@500;600;700;800&display=swap" rel="stylesheet"><style>
*{box-sizing:border-box}body{margin:0;width:1200px;height:630px;overflow:hidden;font-family:Manrope,sans-serif;position:relative;
background:linear-gradient(180deg,#1f5aa8 0%,#3577c4 34%,#6aa6dc 64%,#a9d2ee 84%,#d6edc4 100%)}
.cl{position:absolute;right:-170px;bottom:-130px}.cl2{position:absolute;left:-200px;bottom:-150px;opacity:.9}
.brand{position:absolute;left:64px;top:52px;color:#fff;font-weight:800;font-size:28px;display:flex;align-items:center;gap:12px}
.brand i{width:16px;height:16px;border-radius:50%;background:#d9ff5e;display:block}
h1{position:absolute;left:64px;top:104px;width:640px;margin:0;font:400 ${hs}px/1 Anton,sans-serif;text-transform:uppercase;color:#d9ff5e;letter-spacing:.005em}
.v{position:absolute;left:64px;top:${104 + (head.length > 16 ? 2 : 1) * hs * 1.02 + 26}px;width:600px;margin:0;color:#fff;font-weight:600;font-size:28px;line-height:1.32;text-shadow:0 1px 12px rgba(20,50,110,.35);display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
.q{position:absolute;right:56px;top:96px;width:430px;background:#17191e;color:#fff;border-radius:26px;padding:30px 32px 26px;transform:rotate(2deg);box-shadow:0 30px 60px -30px rgba(0,0,0,.6)}
.q p{margin:0;font-size:24px;line-height:1.38;font-weight:600}.q p:before{content:"\\201C";color:#d9ff5e;font:400 70px/0 Anton;display:block;height:30px}
.q small{display:block;margin-top:16px;color:#c3c8d2;font-size:16px;font-family:"Gochi Hand";font-size:22px}
.st{position:absolute;left:64px;right:64px;bottom:44px;display:flex;gap:44px}
.st div{color:#121418}.st b{display:block;font:400 44px/1 Anton;color:#121418}.st span{font-size:17px;font-weight:700;color:#24324a}
</style></head><body><div class="cl2">${cloud(5, 700, 300)}</div><div class="cl">${cloud(11, 820, 360)}</div>
<div class="brand"><i></i>Hivemind</div><h1>${esc(head)}</h1><p class="v">${esc(verdict)}</p>
<div class="q"><p>${esc(quote.text)}</p><small>${esc(quote.by)}</small></div>
<div class="st">${stats.map(([b, s]) => `<div><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('')}</div></body></html>`;
}
function page({ slug, title, desc }) {
  const url = `${SITE}/${slug}`, img = `${SITE}/og/${slug}.png`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${url}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml" sizes="any"><meta name="theme-color" content="#17191e">
<meta property="og:type" content="website"><meta property="og:url" content="${url}"><meta property="og:site_name" content="Hivemind">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${img}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${img}">
<meta http-equiv="refresh" content="0; url=/#${slug}"><script>location.replace('/#${slug}')</script>
</head><body style="font-family:system-ui;padding:40px"><p><a href="/#${slug}">${esc(title)}: open the report</a></p></body></html>
`; }
const pickQuote = qs => qs.filter(q => q && q.quote.length > 40 && q.quote.length < 150).sort((a, b) => Math.abs(a.quote.length - 95) - Math.abs(b.quote.length - 95))[0] || qs[0];
(async () => {
  const jobs = [];
  const reps = fs.readdirSync(path.join(R, 'site/reports')).map(f => JSON.parse(fs.readFileSync(path.join(R, 'site/reports', f), 'utf8')));
  for (const r of reps) {
    const q = pickQuote(r.camps.flatMap(c => c.quotes));
    jobs.push({ slug: r.slug, title: `Hacker News on ${r.title}: read from ${r.comments.toLocaleString()} comments`, desc: r.verdict,
      card: { head: `HN on ${r.title}`, verdict: r.verdict, quote: { text: q.quote, by: `a commenter, ${q.date.slice(0, 7)}` }, stats: [[r.comments.toLocaleString(), 'comments read'], [fmtK(r.tokens), 'tokens, one request'], [`${r.checked.ok} of ${r.checked.ok + r.checked.dropped}`, 'quotes checked']] } });
  }
  const cdir = path.join(R, 'site/compare');
  for (const f of fs.existsSync(cdir) ? fs.readdirSync(cdir) : []) {
    const c = JSON.parse(fs.readFileSync(path.join(cdir, f), 'utf8'));
    const q = pickQuote(c.split.flatMap(s => [s.a, s.b]));
    jobs.push({ slug: c.slug, title: `${c.a.title} vs ${c.b.title}: what Hacker News says`, desc: c.verdict,
      card: { head: `${c.a.title} vs ${c.b.title}`, verdict: c.verdict, quote: { text: q.quote, by: `a commenter, ${q.date.slice(0, 7)}` }, stats: [[(c.a.comments + c.b.comments).toLocaleString(), 'comments read'], [fmtK(c.tokens), 'tokens, one request'], [`${c.checked.ok} of ${c.checked.ok + c.checked.dropped}`, 'quotes checked']] } });
  }
  const tot = reps.reduce((a, r) => ({ c: a.c + r.comments, t: a.t + r.tokens, ok: a.ok + r.checked.ok, n: a.n + r.checked.ok + r.checked.dropped }), { c: 0, t: 0, ok: 0, n: 0 });
  const vq = pickQuote(reps.find(r => r.slug === 'vibe-coding').camps.flatMap(c => c.quotes));
  const home = { head: 'What HN really thinks', verdict: 'Thousands of Hacker News comments, read by SubQ Savant in one request. Every quote checked.', quote: { text: vq.quote, by: 'on vibe coding' }, stats: [[tot.c.toLocaleString(), 'comments read'], [fmtK(tot.t), 'tokens across 6 reports'], [`${tot.ok} of ${tot.n}`, 'quotes checked']] };
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  const shot = async (c, file) => { await p.setContent(card(c), { waitUntil: 'load' }); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300); await p.screenshot({ path: file }); };
  await shot(home, path.join(R, 'site/og/home.png'));
  for (const j of jobs) {
    await shot(j.card, path.join(R, 'site/og', j.slug + '.png'));
    fs.mkdirSync(path.join(R, 'site', j.slug), { recursive: true });
    fs.writeFileSync(path.join(R, 'site', j.slug, 'index.html'), page(j));
    console.log('card', j.slug);
  }
  await b.close();
})();
