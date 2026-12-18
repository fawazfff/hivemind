// Hivemind engine: every comment goes to SubQ Savant in ONE request; every quote is re-checked against the comment it is credited to.
const API = 'https://api.subq.ai/v1/responses', MODEL = 'subq-savant-1.4';
const ALGOLIA = 'https://hn.algolia.com/api/v1/search_by_date';
const EMAIL_RE = /(?<![\w.+-])[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}(?![\w.-])/gi;
const JOB_THREAD_RE = /^\s*(?:ask hn:\s*)?who (?:is hiring|wants to be hired)\b/i;

const norm = s => String(s).replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/[*_#>|`]/g, '').replace(/\s+/g, ' ').toLowerCase().trim();
const day = t => new Date(t * 1000).toISOString().slice(0, 10);
const block = c => `[c${c.id} | ${day(c.t)} | on: ${String(c.story || '').slice(0, 90)}]\n${c.text}\n`;
const unhtml = t => String(t || '').replace(/<p>/g, '\n').replace(/<a [^>]*href="([^"]*)"[^>]*>[^<]*<\/a>/g, '$1').replace(/<[^>]+>/g, '')
  .replace(/&#x2F;/g, '/').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16))).replace(/&amp;/g, '&').trim();

async function fetchHN(query, rx, start, end, { maxMs = 40000 } = {}) {
  // walks newest to oldest, so a time-out keeps the most recent comments
  const out = new Map(), t0 = Date.now(); let t2 = end, step = 4 * 86400;
  while (t2 > start) {
    if (Date.now() - t0 > maxMs) break;
    const t = Math.max(start, t2 - step);
    const u = `${ALGOLIA}?query=${encodeURIComponent(query)}&tags=comment&typoTolerance=false&hitsPerPage=1000&numericFilters=${encodeURIComponent(`created_at_i>=${t},created_at_i<${t2}`)}`;
    let j = null;
    for (let a = 0; a < 3 && !j; a++) { try { const r = await fetch(u); if (r.ok) j = await r.json(); } catch (e) { } if (!j) await new Promise(r => setTimeout(r, 1500)); }
    if (!j) throw new Error('Could not reach Hacker News search. Try again in a minute.');
    if (j.nbHits > 1000 && step > 6 * 3600) { step /= 2; continue; }
    for (const h of j.hits) {
      const story = h.story_title || '';
      if (JOB_THREAD_RE.test(story)) continue;
      const text = unhtml(h.comment_text).replace(EMAIL_RE, '[email redacted]');
      if (text.length < 40 || !rx.test(text)) continue;
      out.set(h.objectID, { id: h.objectID, t: h.created_at_i, story, text });
    }
    t2 = t; step = Math.min(step * 1.5, 4 * 86400);
  }
  const comments = [...out.values()].sort((a, b) => a.t - b.t);
  const complete = t2 <= start;
  return {
    comments,
    coverage: {
      complete,
      requested_from: day(start),
      requested_to: day(end),
      searched_from: day(t2),
      searched_to: day(end),
      reason: complete ? null : 'time_budget'
    }
  };
}

function cap(comments, maxTokens) {
  const total = comments.reduce((a, c) => a + block(c).length, 0) / 4;
  if (total <= maxTokens) return comments;
  const keep = maxTokens / total; let acc = 0; const out = [];
  for (const c of comments) { acc += keep; if (acc >= 1) { out.push(c); acc -= 1; } }
  return out;
}

function prompt(title, comments) {
  const from = day(comments[0].t), to = day(comments[comments.length - 1].t);
  return comments.map(block).join('\n') + `

Above are ${comments.length} Hacker News comments that mention "${title}", from ${from} to ${to}, oldest first. Each starts with [c<id> | <date> | on: <story title>].
Using ONLY these comments, map what Hacker News thinks about ${title}.
1. "verdict": one plain sentence on where the crowd stands overall.
2. "camps": the 5 main camps of opinion. For each: a short name (2-5 words), a one-sentence summary, a rough share of the comments ("large", "medium" or "small"), and 2 quotes from different comments.
3. "shifts": 3 ways the conversation changed over the period. For each: what changed in one sentence, one quote from earlier and one from later.
4. "problems": the 4 most common concrete problems or complaints people report from real use, each with one quote.
QUOTE RULES: copy every quote word for word from a single comment (under 30 words, no ellipses, no edits) and give that comment's id like "c123". Prefer quotes that are vivid and stand alone. Never invent ids.
Return ONLY JSON: {"verdict":"...","camps":[{"name":"...","summary":"...","share":"large|medium|small","quotes":[{"id":"c1","quote":"..."}]}],"shifts":[{"shift":"...","early":{"id":"c1","quote":"..."},"late":{"id":"c2","quote":"..."}}],"problems":[{"problem":"...","id":"c3","quote":"..."}]}`;
}

async function savant(input, key, { maxOut = 24000 } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (key) headers.Authorization = 'Bearer ' + key;
  let last = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch(API, { method: 'POST', headers, body: JSON.stringify({ model: MODEL, input, reasoning: { effort: 'low' }, max_output_tokens: maxOut * (attempt + 1), stream: true }) });
    if (r.status === 429) { last = 'Savant is rate limited right now.'; await new Promise(s => setTimeout(s, 15000)); continue; }
    if (r.status === 401 || r.status === 403) throw new Error('Savant did not accept the server key.');
    if (!r.ok) { last = `Savant returned HTTP ${r.status}.`; continue; }
    const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '', out = '';
    for (; ;) {
      const { value, done } = await rd.read(); if (done) break;
      buf += dec.decode(value, { stream: true }); let k;
      while ((k = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, k).trim(); buf = buf.slice(k + 1);
        if (!line.startsWith('data:')) continue;
        try { const e = JSON.parse(line.slice(5)); if (e.type === 'response.output_text.delta') out += e.delta; } catch (e) { }
      }
    }
    if (out.includes('{')) return out;
    last = 'Savant returned an empty answer.';
  }
  throw new Error(last || 'Savant did not answer.');
}

function verify(j, comments) {
  const byId = new Map(comments.map(c => [String(c.id), c]));
  const normed = new Map();
  let ok = 0, bad = 0;
  const check = q => {
    if (!q || !q.quote) { bad++; return null; }
    const id = String(q.id || '').replace(/^c/i, ''); const c = byId.get(id);
    const nq = norm(q.quote).replace(/^["']|["']$/g, '');
    if (c && nq.length >= 8) {
      if (!normed.has(id)) normed.set(id, norm(c.text));
      if (normed.get(id).includes(nq)) { ok++; return { id, quote: q.quote, date: day(c.t), story: c.story }; }
    }
    bad++; return null;
  };
  const camps = (j.camps || []).map(c => ({ name: c.name, summary: c.summary, share: c.share, quotes: (c.quotes || []).map(check).filter(Boolean) })).filter(c => c.quotes.length);
  const shifts = (j.shifts || []).map(s => ({ shift: s.shift, early: check(s.early), late: check(s.late) })).filter(s => s.early && s.late);
  const problems = (j.problems || []).map(p => ({ problem: p.problem, q: check(p) })).filter(p => p.q).map(p => ({ problem: p.problem, ...p.q }));
  return { verdict: j.verdict || '', camps, shifts, problems, checked: { ok, dropped: bad } };
}

function monthly(comments) {
  const m = {};
  for (const c of comments) { const k = day(c.t).slice(0, 7); m[k] = (m[k] || 0) + 1; }
  return Object.entries(m).sort();
}

async function run(title, comments, key) {
  if (!Array.isArray(comments) || comments.length === 0) throw new Error('No comments were available to analyze. Try a broader topic or date range.');
  const input = prompt(title, comments);
  const tokens = Math.round(input.length / 4), t0 = Date.now();
  const out = await savant(input, key);
  const m = out.match(/\{[\s\S]*\}/); if (!m) throw new Error('Savant did not return a report. Try again.');
  let j; try { j = JSON.parse(m[0]); } catch (e) { throw new Error('Savant returned a report we could not read. Try again.'); }
  return { title, tokens, seconds: Math.round((Date.now() - t0) / 1000), comments: comments.length, from: day(comments[0].t), to: day(comments[comments.length - 1].t), ...verify(j, comments) };
}

function comparePrompt(ta, a, tb, b) {
  const sec = (t, cs, L) => `##### SET ${L.toUpperCase()}: COMMENTS ABOUT ${t.toUpperCase()} (${cs.length} comments, ${day(cs[0].t)} to ${day(cs[cs.length - 1].t)}) #####\n\n` + cs.map(c => block(c).replace(/^\[c/, '[' + L)).join('\n');
  return sec(ta, a, 'a') + '\n\n' + sec(tb, b, 'b') + `

Above are two sets of Hacker News comments: set A mentions "${ta}", set B mentions "${tb}". Each comment in set A starts with [a<id> | <date> | on: <story title>], each in set B with [b<id> | ...].
Using ONLY these comments, compare how Hacker News talks about ${ta} versus ${tb}.
1. "verdict": one plain sentence comparing the two crowds.
2. "a_mood" and "b_mood": one short sentence each on the overall mood of set A and of set B.
3. "agree": 3 things both crowds say. For each: the point in one sentence, one quote from set A and one from set B.
4. "split": 4 places the crowds see things differently. For each: a short title (2-5 words), what A says, what B says, one quote from set A and one from set B.
5. "only_a" and "only_b": 2 concerns each that come up a lot in one set and barely in the other, each with one quote from that set.
In all text you write, call each set by its topic name (${ta} or ${tb}), never "A", "B", "set A" or "set B".
QUOTE RULES: every "a" quote must come from a set A comment (id starts with a), every "b" quote from a set B comment (id starts with b). Copy it word for word from that single comment (under 30 words, no ellipses, no edits) and give the id exactly as written, like "a123" or "b456". Prefer quotes that are vivid and stand alone. Never invent ids.
Return ONLY JSON: {"verdict":"...","a_mood":"...","b_mood":"...","agree":[{"point":"...","a":{"id":"a1","quote":"..."},"b":{"id":"b2","quote":"..."}}],"split":[{"title":"...","a_says":"...","b_says":"...","a":{"id":"a1","quote":"..."},"b":{"id":"b2","quote":"..."}}],"only_a":[{"point":"...","id":"a1","quote":"..."}],"only_b":[{"point":"...","id":"b2","quote":"..."}]}`;
}

function verifyCompare(j, a, b) {
  let ok = 0, bad = 0;
  const mk = cs => { const by = new Map(cs.map(c => [String(c.id), c])), nm = new Map(); return q => {
    if (!q || !q.quote) { bad++; return null; }
    const id = String(q.id || '').replace(/^[abc]/i, ''), c = by.get(id), nq = norm(q.quote).replace(/^["']|["']$/g, '');
    if (c && nq.length >= 8) { if (!nm.has(id)) nm.set(id, norm(c.text)); if (nm.get(id).includes(nq)) { ok++; return { id, quote: q.quote, date: day(c.t), story: c.story }; } }
    bad++; return null; }; };
  const A = mk(a), B = mk(b);
  const agree = (j.agree || []).map(x => ({ point: x.point, a: A(x.a), b: B(x.b) })).filter(x => x.a && x.b);
  const split = (j.split || []).map(x => ({ title: x.title, a_says: x.a_says, b_says: x.b_says, a: A(x.a), b: B(x.b) })).filter(x => x.a && x.b);
  const only = (arr, F) => (arr || []).map(x => ({ point: x.point, q: F(x) })).filter(x => x.q).map(x => ({ point: x.point, ...x.q }));
  return { verdict: j.verdict || '', a_mood: j.a_mood || '', b_mood: j.b_mood || '', agree, split, only_a: only(j.only_a, A), only_b: only(j.only_b, B), checked: { ok, dropped: bad } };
}

async function compare(ta, a, tb, b, key) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || b.length === 0) {
    throw new Error('Both topics need comments before a comparison can run. Try broader topics or a longer date range.');
  }
  const input = comparePrompt(ta, a, tb, b);
  const tokens = Math.round(input.length / 4), t0 = Date.now();
  const out = await savant(input, key);
  const m = out.match(/\{[\s\S]*\}/); if (!m) throw new Error('Savant did not return a comparison. Try again.');
  let j; try { j = JSON.parse(m[0]); } catch (e) { throw new Error('Savant returned a comparison we could not read. Try again.'); }
  const side = (t, cs) => ({ title: t, comments: cs.length, from: day(cs[0].t), to: day(cs[cs.length - 1].t) });
  return { a: side(ta, a), b: side(tb, b), tokens, seconds: Math.round((Date.now() - t0) / 1000), ...verifyCompare(j, a, b), raw: j };
}

module.exports = { fetchHN, cap, block, prompt, savant, verify, monthly, run, day, comparePrompt, verifyCompare, compare };
