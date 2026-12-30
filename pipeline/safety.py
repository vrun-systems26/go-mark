"""What does running safe cost? Uses data/championship_relays.csv. Writes data/safety.json."""
import csv, json, math
from collections import defaultdict, Counter
R = [dict(r, t=float(r['time_s']) if r['time_s'] else None) for r in csv.DictReader(open('data/championship_relays.csv', encoding='utf8'))]
E = defaultdict(list)
for r in R: E[r['year'], r['meet'], r['sex']].append(r)
full = {k: v for k, v in E.items() if sum(r['round'] == 'heats' and r['status'] != 'DNS' for r in v) >= 13 and sum(r['round'] == 'final' for r in v) >= 7}
runs = [r for v in full.values() for r in v if r['status'] != 'DNS']
bad = [r for r in runs if r['status'] != 'OK']; n = len(runs); p = len(bad) / n
z = 1.96; c = (p + z*z/2/n) / (1 + z*z/n); h = z*math.sqrt(p*(1-p)/n + z*z/4/n/n) / (1 + z*z/n)
dq = Counter(r['reason'] for r in bad if r['status'] == 'DQ')
teams = defaultdict(list)
for r in runs: teams[r['year'], r['meet'], r['sex'], r['nation']].append(r['status'] != 'OK')
print(len(full), 'events', n, 'runs', len(bad), f'failed {p:.1%} ({c-h:.1%}-{c+h:.1%})', Counter(r['status'] for r in bad), dict(dq))
print('team campaigns', len(teams), 'ended by failure', sum(any(v) for v in teams.values()))
for g in 'MW': x = [r for r in runs if r['sex'] == g]; print(g, len(x), round(sum(r['status'] != 'OK' for r in x)/len(x), 3))
for q in ('heats', 'semis', 'final'): x = [r for r in runs if r['round'] == q]; print(q, len(x), sum(r['status'] != 'OK' for r in x))
# Slow one team by s seconds, leave everyone else alone, and see whether it still gets through (top N per heat plus q fastest) or still medals.
res = {}
for s in (.05, .1, .15, .2, .3, .5):
    a = b = m = l = used = 0
    for k, v in full.items():
        H = [r for r in v if r['round'] == 'heats' and r['t']]; Q = Counter(r['heat'] for r in H if r['qualified'] == 'Q'); nq = sum(r['qualified'] == 'q' for r in H)
        if Q and len(set(Q.values())) == 1 and '' not in Q and sum(Q.values()) + nq in (8, 16):
            N = max(Q.values()); used += 1
            def through(ts):
                by = defaultdict(list)
                for i, (r, t) in enumerate(zip(H, ts)): by[r['heat']].append((t, i))
                top = {i for x in by.values() for _, i in sorted(x)[:N]}
                rest = sorted((t, i) for i, t in enumerate(ts) if i not in top)
                return top | {i for _, i in rest[:nq]}
            base = [r['t'] for r in H]; ok = through(base)
            for i in ok: ts = list(base); ts[i] += s; a += 1; b += i not in through(ts)
        F = sorted(r['t'] for r in v if r['round'] == 'final' and r['t'])
        for i in range(min(3, len(F))): m += 1; l += sum(t < F[i] + s for j, t in enumerate(F) if j != i) >= 3
    res[s] = dict(qualifiers=a, out=b, medalists=m, lost=l); print(s, 'events', used, f'qualifiers out {b}/{a} = {b/a:.1%}   medals lost {l}/{m} = {l/m:.1%}')
json.dump(dict(events=len(full), runs=n, failed=len(bad), low=c-h, high=c+h, dq=dq, dnf=sum(r['status']=='DNF' for r in bad), slower=res), open('data/safety.json', 'w'), indent=1)
