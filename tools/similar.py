"""Flag near-duplicate questions (pure Python, no packages needed).

  python3 tools/similar.py /tmp/existing.txt candidates.txt

Both files hold one question per line: "id | question | correct answer".
Compares every candidate with every existing question and with the other candidates, using TF-IDF
cosine similarity on words. Prints every pair with cosine >= 0.30, and every pair with the same
correct answer and cosine >= 0.12. Read the whole output; judge each pair by hand.
"""
import math, re, sys
from collections import Counter

STOP = set("""a an the of to in on for by with and or is are was were be been what which who whom whose when where why how
does do did its it this that these those as at from into than then their there per most main usually typically called known
term name named mean means refer refers used use uses""".split())

def rows(path):
    out = []
    for line in open(path, encoding="utf-8"):
        p = [x.strip() for x in line.rstrip("\n").split(" | ")]
        if len(p) >= 3 and p[0]: out.append((p[0], p[1], p[2]))
    return out

def toks(s): return [w for w in re.findall(r"[a-z0-9]+", s.lower()) if w not in STOP and len(w) > 1]

def main():
    old, new = rows(sys.argv[1]), rows(sys.argv[2])
    new_ids = {r[0] for r in new}
    old = [r for r in old if r[0] not in new_ids]
    allr = old + new
    docs = [Counter(toks(q + " " + a)) for _, q, a in allr]
    df = Counter(w for d in docs for w in d)
    N = len(docs)
    vecs = []
    for d in docs:
        v = {w: (1 + math.log(c)) * math.log((1 + N) / (1 + df[w])) for w, c in d.items()}
        n = math.sqrt(sum(x * x for x in v.values())) or 1
        vecs.append({w: x / n for w, x in v.items()})
    ans = [re.sub(r"\W+", " ", a.lower()).strip() for _, _, a in allr]
    start, hits = len(old), []
    for i in range(start, N):
        for j in range(N):
            if j >= i and j >= start: continue
            vi, vj = vecs[i], vecs[j]
            if len(vi) > len(vj): vi, vj = vj, vi
            c = sum(x * vj.get(w, 0) for w, x in vi.items())
            same = ans[i] == ans[j] and ans[i] != ""
            if c >= 0.30 or (same and c >= 0.12):
                hits.append((c, same, allr[i], allr[j]))
    hits.sort(key=lambda h: -h[0])
    for c, same, a, b in hits:
        print(f"{c:.2f}{' SAME-ANSWER' if same else ''}\n  NEW {a[0]}: {a[1]} -> {a[2]}\n  vs  {b[0]}: {b[1]} -> {b[2]}")
    print(f"\n{len(hits)} pairs flagged across {len(new)} candidates")

main()
