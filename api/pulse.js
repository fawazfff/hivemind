// Live Hivemind: pull recent HN comments on any topic, read them all in ONE Savant request, check every quote.
const E = require('./_engine.js');
const MAX_TOKENS = 350000, PER_HOUR = 6, MAX_ACTIVE = 3;
const hits = new Map(); let active = 0;

module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.statusCode = 405; return res.end('POST only'); }
  let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b || '{}'); } catch (e) { b = {}; } } b = b || {};
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
  const fail = (msg, code = 400) => { res.statusCode = code; res.end(JSON.stringify({ error: msg }) + '\n'); };
  const topic = String(b.topic || '').replace(/\s+/g, ' ').trim();
  if (topic.length < 2 || topic.length > 40 || !/^[\p{L}\p{N} .+#'-]+$/u.test(topic)) return fail('Type a topic of 2 to 40 letters or numbers.');
  const days = [7, 30, 90].includes(+b.days) ? +b.days : 30;
  const own = typeof b.key === 'string' && /^sk-[\w-]{10,}$/.test(b.key.trim()) ? b.key.trim() : '';
  const ip = String(req.headers['x-forwarded-for'] || 'x').split(',')[0].trim();
  const now = Date.now(), list = (hits.get(ip) || []).filter(t => now - t < 3600e3);
  if (!own) {
    if (list.length >= PER_HOUR) return fail('Hourly limit reached for this visitor. Paste your own SubQ key under "Use your own key" to keep going.', 429);
    if (active >= MAX_ACTIVE) return fail('Savant is busy with other visitors. Try again in a minute, or open a saved report.', 429);
  }
  list.push(now); hits.set(ip, list); active++;
  const t0 = Date.now(), w = o => res.write(JSON.stringify(o) + '\n');
  const hb = setInterval(() => w({ wait: Math.round((Date.now() - t0) / 1000) }), 4000);
  try {
    w({ stage: 'fetching', days });
    const esc = topic.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ -]+/g, '[\\s-]*');
    const rx = new RegExp(`(^|[^\\p{L}\\p{N}])${esc}(?=$|[^\\p{L}\\p{N}])`, 'iu');
    const end = Math.floor(now / 1000), start = end - days * 86400;
    const all = await E.fetchHN(topic.includes(' ') ? `"${topic}"` : topic, rx, start, end, { maxMs: 35000 });
    if (all.length < 25) throw new Error(`Only ${all.length} comment${all.length === 1 ? '' : 's'} mentioned "${topic}" in the last ${days} days. Try a longer period or a more common topic.`);
    const comments = E.cap(all, MAX_TOKENS);
    const tokens = Math.round(comments.reduce((a, c) => a + E.block(c).length, 0) / 4);
    w({ start: true, matched: all.length, comments: comments.length, tokens });
    const r = await E.run(topic, comments, own || process.env.SUBQ_API_KEY);
    clearInterval(hb);
    w({ done: true, ...r, matched: all.length, seconds: Math.round((Date.now() - t0) / 1000), days, months: E.monthly(comments) });
  } catch (e) { clearInterval(hb); w({ error: String(e.message || e) }); }
  finally { active--; res.end(); }
};
