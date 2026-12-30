"""What is a tenth of a second worth at high school state meets? Uses data/high_school_relays.csv, adds to data/safety.json."""
import csv, json, math
from collections import defaultdict
R = [r for r in csv.DictReader(open('data/high_school_relays.csv', encoding='utf8')) if r['status'] not in ('DNS', 'SCR')]
bad = [r for r in R if r['status'] != 'OK' and r['status'] != 'NT']; n = len(R); p = len(bad)/n; z = 1.96; c = (p + z*z/2/n)/(1 + z*z/n); h = z*math.sqrt(p*(1 - p)/n + z*z/4/n/n)/(1 + z*z/n)
print(n, 'runs', len(bad), f'failed {p:.1%} ({c-h:.1%}-{c+h:.1%})')
G = defaultdict(list)
for r in R:
    if r['time_s'] and r['status'] == 'OK': G[r['state'], r['year'], r['meet'], r['round'], r['gender'], r['division']].append(float(r['time_s']))
out = {}
for s in (.05, .1, .2, .3, .5):
    a = l = g = 0
    for t in G.values():
        t = sorted(t)
        for i, x in enumerate(t[:-1]): a += 1; l += any(y < x + s - 1e-9 for y in t[i+1:])   # a slower team would now beat it
        for i, x in enumerate(t[1:], 1): g += any(y > x - s + 1e-9 for y in t[:i])           # or: run this much faster and it passes someone
    out[s] = dict(teams=a, lose=l, gain=g); print(s, len(G), 'races', f'lose a place {l/a:.0%}  gain a place {g/a:.0%}')
J = json.load(open('data/safety.json')); J['highSchool'] = dict(runs=n, failed=len(bad), low=c-h, high=c+h, races=len(G), faster=out); json.dump(J, open('data/safety.json', 'w'), indent=1)
