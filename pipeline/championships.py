"""Build data/championship_relays.csv from Wikipedia's Olympic and World Championship 4x100 m pages (CC BY-SA 4.0).
Nations only, no athlete names. Usage: python pipeline/championships.py [cached_pages.json]"""
import csv, json, re, sys, urllib.parse, urllib.request
D, X = '\u2013', '\u00d7'
def titles():
    for y in range(2000, 2025, 4):
        for g in ('Men', 'Women'): yield f"Athletics at the {y} Summer Olympics {D} {g}'s 4 {X} 100 metres relay"
    for y in (2001, 2003, 2005, 2007, 2009, 2011, 2013, 2015, 2017, 2019, 2022, 2023, 2025):
        n = 'World Athletics Championships' if y >= 2019 else 'World Championships in Athletics'
        for g in ('Men', 'Women'): yield f"{y} {n} {D} {g}'s 4 {X} 100 metres relay"
def fetch():
    T, P = list(titles()), {}
    for i in range(0, len(T), 20):
        q = urllib.parse.urlencode(dict(action='query', prop='revisions', rvprop='content', rvslots='main', format='json', formatversion=2, redirects=1, titles='|'.join(T[i:i+20])))
        r = json.loads(urllib.request.urlopen(urllib.request.Request('https://en.wikipedia.org/w/api.php?' + q, headers={'User-Agent': 'go-mark/1.0 (research script)'}), timeout=30).read())
        for p in r['query']['pages']:
            if 'revisions' in p: P[p['title']] = p['revisions'][0]['slots']['main']['content']
    return P
FLAG = re.compile(r'\{\{\s*(?:flag[a-z ]*|[A-Z]{3})\s*(?:\|\s*([^|}\n]+))?', re.I)
TIME = re.compile(r'(?<![\d.:])(3[6-9]|4[0-9]|5[0-5])[.:](\d\d)(?!\d)')
BAD = re.compile(r'\b(DNF|DSQ|DQ|DNS)\b|\b(disqualified|did not finish|did not start)\b', re.I)
def rows(page):
    """Yield (round, heat, nation, time, status, qualified, note) for each result row."""
    rnd, heat = None, ''
    for block in re.split(r'\n(?=\{\||=+[^=\n]+=+|\'\'\'|;)', page):
        first = block.split('\n')[0]; h = first.strip("=;' \t").lower()
        if first.startswith(('=', ';', "'''")):
            if first.startswith('==') and not first.startswith('==='): rnd, heat = None, ''
            if re.match(r'(heats?|round 1|first round|qualification|preliminary)\b', h) and 'standard' not in h: rnd = 'heats' if rnd != 'semis' or 'round' in h or first.startswith('=') else rnd
            if re.match(r'semi', h): rnd = 'semis'
            if re.match(r'finals?\b', h): rnd, heat = 'final', ''
            m = re.search(r'(?:heat|semi-?final)\s*(\d)', h); heat = m[1] if m else heat
            if re.match(r'(record|medal|qualif.*standard|qualification s|participat|.*top list|schedule|summary|reference|team roster|preview|background|splits)', h): rnd = None
        if rnd is None or '{|' not in block: continue
        t = block[block.index('{|'):]
        heads = [re.sub(r"[^a-z]", '', c.split('|')[-1].lower()) for c in re.split(r'!!|\n!', '\n' + t.split('\n|-\n')[0] + '\n' + (re.search(r'(\n!.*)+', t) or [''])[0]) if c.strip()]
        hi = [i for i, c in enumerate(dict.fromkeys(heads)) if c == 'heat']
        for r in re.split(r'\n\|-', t)[1:]:
            f = FLAG.search(r)
            if not f: continue
            nation = (f[1] or f[0].strip('{ ')).strip()
            body = re.sub(r'<ref.*?(</ref>|/>)', '', r, flags=re.S)
            tm, bad = TIME.search(body), BAD.search(body)
            if not tm and not bad: continue
            w = (bad[1] or bad[2]).lower() if bad else 'ok'
            st = 'OK' if not bad else 'DNF' if w in ('dnf', 'did not finish') else 'DNS' if w in ('dns', 'did not start') else 'DQ'
            cells = [c.split('|')[-1].strip() for c in re.split(r'\|\||\n\|', body.split('\n', 1)[-1] if '\n' in body else body)]
            hh = heat
            if hi and len(cells) > 2:
                hc = [c for c in cells[:4] if re.fullmatch(r'\d', c)]
                c = [x for x in cells if x][hi[0] - (0 if re.match(r'^\{\{|^\d|^$', cells[0]) else 0)] if hi[0] < len([x for x in cells if x]) else ''
                hh = c if re.fullmatch(r'\d', c) else (hc[0] if st != 'OK' and hc else hh)
            q = 'Q' if re.search(r"(?<![A-Za-z])Q(?![A-Za-z])", body) else 'q' if re.search(r"(?<![A-Za-z])q(?![A-Za-z])", body) else ''
            why = ''
            if st == 'DQ':
                why = ('doping' if re.search(r'doping|drug|41\.1', body, re.I) or (nation, rnd) in {('RUS', 'heats'), ('JAM', 'heats')} and '2008' in body
                       else 'zone' if re.search(r'170\.7|24\.7|out of zone|illegal handover|outside', body, re.I)
                       else 'lane' if re.search(r'163\.3|17\.2|lane inf', body, re.I)
                       else 'false start' if re.search(r'162\.7|\|\s*FS\b|false start', body, re.I)
                       else 'obstruction' if 'bstruction' in body else 'not given')
                if why == 'doping': st = 'OK'  # the baton got round; the result was removed later
            yield rnd, hh, nation, (float(f'{tm[1]}.{tm[2]}') if tm and st == 'OK' else ''), st, q, why
if __name__ == '__main__':
    P = json.load(open(sys.argv[1])) if len(sys.argv) > 1 else fetch()
    out, seen = [], set()
    for t in sorted(P):
        y = int(re.search(r'\d{4}', t)[0]); meet = 'Olympics' if 'Olympic' in t else 'Worlds'; g = 'W' if 'Women' in t else 'M'
        for r in rows(P[t]):
            k = (y, meet, g, r[0], r[2])
            if k in seen: continue
            seen.add(k); out.append((y, meet, g) + r)
    with open('data/championship_relays.csv', 'w', newline='', encoding='utf8') as f:
        w = csv.writer(f); w.writerow('year meet sex round heat nation time_s status qualified reason'.split()); w.writerows(out)
    from collections import Counter
    C = Counter(((o[0], o[1], o[2]), o[3], o[7]) for o in out)
    for e in sorted({(o[0], o[1], o[2]) for o in out}): print(e, {r: {s: C[e, r, s] for s in ('OK', 'DQ', 'DNF', 'DNS') if C[e, r, s]} for r in ('heats', 'semis', 'final')})
    print(len(out), Counter(o[7] for o in out), Counter(o[9] for o in out if o[7] == 'DQ'))
