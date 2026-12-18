"""Fetch the comment sets behind the saved reports. Writes data/topics/<slug>.json."""
import json, os, sys, time, datetime as dt
sys.path.insert(0, os.path.dirname(__file__)); from hn import fetch, cap, block
from filters import public_comments
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
os.makedirs(os.path.join(R, 'data', 'topics'), exist_ok=True)
D = lambda s: int(dt.datetime.strptime(s, '%Y-%m-%d').replace(tzinfo=dt.timezone.utc).timestamp())
NOW = int(time.time())
TOPICS = {
  'vibe-coding': dict(title='Vibe coding', query='"vibe coding"', pattern=r'\bvibe[- ]?cod(e|ing|ed|er|ers)\b', start=D('2025-02-01'), cap=1500000),
  'claude-code': dict(title='Claude Code', query='"claude code"', pattern=r'\bclaude code\b', start=NOW - 150 * 86400, cap=1500000),
  'rust': dict(title='Rust', query='rust', pattern=r'\brust\b', start=NOW - 120 * 86400, cap=1500000),
  'kubernetes': dict(title='Kubernetes', query='kubernetes', pattern=r'\b(kubernetes|k8s)\b', start=NOW - 540 * 86400, cap=1500000),
  'self-hosting': dict(title='Self-hosting', query='self-hosting', pattern=r'\bself[- ]?host(ing|ed)?\b', start=NOW - 540 * 86400, cap=1500000),
  'remote-work': dict(title='Remote work and return to office', query='remote work', pattern=r'\b(remote work|working remotely|return to (the )?office|RTO)\b', start=NOW - 900 * 86400, cap=1500000),
}
for slug in (sys.argv[1:] or TOPICS):
    c = TOPICS[slug]; t0 = time.time()
    pat = c['pattern'] if c.get('case') else '(?i)' + c['pattern']
    import re; rx = re.compile(pat)
    com = fetch(c['query'], '.', c['start'], NOW, step_days=4, log=print)
    com = [x for x in com if rx.search(x['text'])]
    com = public_comments(com)
    full = len(com); com = cap(com, c['cap'])
    toks = round(sum(len(block(x)) for x in com) / 4)
    json.dump({'slug': slug, 'title': c['title'], 'query': c['query'], 'pattern': c['pattern'], 'start': c['start'], 'end': NOW, 'matched': full, 'comments': com},
              open(os.path.join(R, 'data', 'topics', slug + '.json'), 'w'))
    print(f'{slug}: {full} matched, kept {len(com)}, ~{toks//1000}K tokens, {round(time.time()-t0)}s', flush=True)
