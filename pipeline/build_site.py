"""Build site/index.html, embedding the list of saved reports (in a fixed order)."""
import json, os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
ORDER = ['vibe-coding', 'claude-code', 'rust', 'kubernetes', 'self-hosting', 'remote-work']
rep = []
for s in ORDER:
    p = os.path.join(R, 'site', 'reports', s + '.json')
    if os.path.exists(p):
        j = json.load(open(p)); rep.append({'slug': s, 'title': j['title'], 'comments': j['comments'], 'tokens': j['tokens'], 'seconds': j['seconds'], 'ok': j['checked']['ok'], 'dropped': j['checked']['dropped']})
t = open(os.path.join(R, 'site', 'template.html')).read().replace('__REPORTS__', json.dumps(rep))
open(os.path.join(R, 'site', 'index.html'), 'w').write(t); print('built', [r['slug'] for r in rep])
