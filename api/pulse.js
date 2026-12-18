// Live Hivemind: pull recent HN comments on any topic, read them all in ONE Savant request, check every quote.
const E = require('./_engine.js');
const MAX_TOKENS = 350000, PER_HOUR = 6, MAX_ACTIVE = 3;
const hits = new Map(); let active = 0;

function grab(topic, start, end, maxMs) {
  const esc = topic.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ -]+/g, '[\\s-]*');
  const rx = new RegExp(`(^|[^\\p{L}\\p{N}])${esc}(?=$|[^\\p{L}\\p{N}])`, 'iu');
  return E.fetchHN(topic.includes(' ') ? `"${topic}"` : topic, rx, start, end, { maxMs });
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.statusCode = 405; return res.end('POST only'); }
  let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b || '{}'); } catch (e) { b = {}; } } b = b || {};
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
  const fail = (msg, code = 400) => { res.statusCode = code; res.end(JSON.stringify({ error: msg }) + '\n'); };
  const clean = t => String(t || '').replace(/\s+/g, ' ').trim();
  const okTopic = t => t.length >= 2 && t.length <= 40 && /^[\p{L}\p{N} .+#'-]+$/u.test(t);
  const pair = Array.isArray(b.compare) ? b.compare.slice(0, 2).map(clean) : null;
  const topic = pair ? pair.join(' vs ') : clean(b.topic);
  if (pair) { if (pair.length !== 2 || !pair.every(okTopic)) return fail('Type two topics of 2 to 40 letters or numbers.'); if (pair[0].toLowerCase() === pair[1].toLowerCase()) return fail('Pick two different topics.'); }
  else if (!okTopic(topic)) return fail('Type a topic of 2 to 40 letters or numbers.');
  const days = [7, 30, 90].includes(+b.days) ? +b.days : 30;
  const ip = String(req.headers['x-forwarded-for'] || 'x').split(',')[0].trim();
  const now = Date.now(), list = (hits.get(ip) || []).filter(t => now - t < 3600e3);
  if (list.length >= PER_HOUR) return fail('You have used your live runs for this hour. The saved reports above are still open, or try again later.', 429);
  if (active >= MAX_ACTIVE) return fail('Savant is busy with other visitors. Try again in a minute, or open a saved report.', 429);
  list.push(now); hits.set(ip, list); active++;
  const t0 = Date.now(), w = o => res.write(JSON.stringify(o) + '\n');
  const hb = setInterval(() => w({ wait: Math.round((Date.now() - t0) / 1000) }), 4000);
  try {
    w({ stage: 'fetching', days });
    const end = Math.floor(now / 1000), start = end - days * 86400;
    if (pair) {
      const fetched = await Promise.all(pair.map(t => grab(t, start, end, 30000)));
      const sets = fetched.map(x => x.comments), coverage = fetched.map(x => x.coverage);
      sets.forEach((all, i) => {
        if (all.length < 25) {
          const c = coverage[i];
          throw new Error(c.complete
            ? `Only ${all.length} comments mentioned "${pair[i]}" in the last ${days} days. Try a longer period or a more common topic.`
            : `The search timed out. Found ${all.length} comments for "${pair[i]}" only from ${c.searched_from} to ${c.searched_to} of the requested ${c.requested_from} to ${c.requested_to} window. Try a shorter period.`);
        }
      });
      const ids = new Set(sets[0].map(c => c.id));
      const a = E.cap(sets[0], MAX_TOKENS / 2), bb = E.cap(sets[1].filter(c => !ids.has(c.id)), MAX_TOKENS / 2);
      const tokens = Math.round([...a, ...bb].reduce((x, c) => x + E.block(c).length, 0) / 4);
      w({ start: true, compare: true, comments: a.length + bb.length, tokens, coverage });
      const { raw, ...r } = await E.compare(pair[0], a, pair[1], bb, process.env.SUBQ_API_KEY);
      clearInterval(hb);
      return w({ done: true, compare: true, ...r, coverage, seconds: Math.round((Date.now() - t0) / 1000), days });
    }
    const esc = topic.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ -]+/g, '[\\s-]*');
    const rx = new RegExp(`(^|[^\\p{L}\\p{N}])${esc}(?=$|[^\\p{L}\\p{N}])`, 'iu');
    const fetched = await E.fetchHN(topic.includes(' ') ? `"${topic}"` : topic, rx, start, end, { maxMs: 35000 });
    const all = fetched.comments, coverage = fetched.coverage;
    if (all.length < 25) {
      throw new Error(coverage.complete
        ? `Only ${all.length} comments mentioned "${topic}" in the last ${days} days. Try a longer period or a more common topic.`
        : `The search timed out. Found ${all.length} comments only from ${coverage.searched_from} to ${coverage.searched_to} of the requested ${coverage.requested_from} to ${coverage.requested_to} window. Try a shorter period.`);
    }
    const comments = E.cap(all, MAX_TOKENS);
    const tokens = Math.round(comments.reduce((a, c) => a + E.block(c).length, 0) / 4);
    w({ start: true, matched: all.length, comments: comments.length, tokens, coverage });
    const r = await E.run(topic, comments, process.env.SUBQ_API_KEY);
    clearInterval(hb);
    w({ done: true, ...r, matched: all.length, coverage, seconds: Math.round((Date.now() - t0) / 1000), days, months: E.monthly(comments) });
  } catch (e) { clearInterval(hb); w({ error: String(e.message || e) }); }
  finally { active--; res.end(); }
};
