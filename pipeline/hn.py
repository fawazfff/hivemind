"""Fetch Hacker News comments that mention a topic, via the public HN Algolia API.
Strict whole-word filtering (so "rust" does not match "trust"), oldest to newest, capped by tokens."""
import re, html, time, json, datetime as dt, requests

API = 'https://hn.algolia.com/api/v1/search_by_date'

def clean(t):
    t = re.sub(r'<p>', '\n', t or ''); t = re.sub(r'<a [^>]*href="([^"]*)"[^>]*>[^<]*</a>', r'\1', t)
    t = re.sub(r'<[^>]+>', '', t); return html.unescape(t).strip()

def fetch(query, pattern, start, end, step_days=3, log=print):
    """query: Algolia search words. pattern: regex every kept comment must match (case-insensitive)."""
    rx = re.compile(pattern, re.I); out = {}; t = start; base = step_days
    while t < end:
        t2 = min(end, t + step_days * 86400); page = 0
        while True:
            for a in range(4):
                try:
                    r = requests.get(API, params={'query': query, 'tags': 'comment', 'typoTolerance': 'false', 'hitsPerPage': 1000, 'page': page,
                                                  'numericFilters': f'created_at_i>={t},created_at_i<{t2}'}, timeout=40)
                    if r.status_code == 200: break
                except Exception: pass
                time.sleep(3 * (a + 1))
            else: raise RuntimeError('Algolia unreachable')
            j = r.json()
            for h in j.get('hits', []):
                txt = clean(h.get('comment_text'))
                if len(txt) < 40 or not rx.search(txt): continue
                out[h['objectID']] = {'id': h['objectID'], 't': h['created_at_i'], 'story': h.get('story_title') or '', 'sid': h.get('story_id'), 'text': txt}
            page += 1
            if page >= j.get('nbPages', 0) or page >= 1: break  # 1000/page; windows are small enough
        if j.get('nbHits', 0) > 1000 and step_days > 0.25:  # window too big: re-split
            log(f'  window {dt.date.fromtimestamp(t)} had {j["nbHits"]} hits, splitting')
            for k in [k for k, v in out.items() if t <= v['t'] < t2]: del out[k]
            step_days /= 2; continue
        t = t2; step_days = min(step_days * 1.5, base)
    return sorted(out.values(), key=lambda c: c['t'])

def block(c):
    d = dt.datetime.utcfromtimestamp(c['t']).strftime('%Y-%m-%d')
    return f"[c{c['id']} | {d} | on: {c['story'][:90]}]\n{c['text']}\n"

def cap(comments, max_tokens):
    """Keep an even spread over time if over the cap (drop evenly, never just the oldest)."""
    total = sum(len(block(c)) for c in comments) / 4
    if total <= max_tokens: return comments
    keep = max_tokens / total; acc = 0.0; out = []
    for c in comments:
        acc += keep
        if acc >= 1: out.append(c); acc -= 1
    return out
