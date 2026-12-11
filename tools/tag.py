"""Tag questions into the nine Vitol categories -> docs/bank/tags.json

  python3 tools/tag.py            # add rule-based tags for any question that has none; refresh "seen"
  python3 tools/tag.py --check    # report untagged questions and counts, change nothing

tags.json holds, for every question id, one of the nine categories (TRD MKT SHP PRD CRF GLP FIN CTM UHG),
a "low" list (low-priority questions: unit engineering, US-domestic detail, site safety, pop culture) and a
"seen" list (questions the GitHub trial already played, from tools/served-trial.txt), which the schedule
uses last. The first pass (11 Dec 2026) was rule-based from the old 14 writer codes plus a hand review of
about 1,100 questions whose old code spans several new categories; those decisions are simply the tags in
the file. This script never changes an existing tag. Run it only BEFORE Day 1 (to tag batches the old
writer added in the meantime): after Day 1 the new writer puts the category in each question, and changing
a tag would change sets already played.
"""
import json, os, re, subprocess, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
TAGS = os.path.join(ROOT, "docs", "bank", "tags.json")
CATS = ["TRD", "MKT", "SHP", "PRD", "CRF", "GLP", "FIN", "CTM", "UHG"]

def split(p):
    out, d, cur = [], 0, ""
    for ch in p:
        if ch == "(": d += 1
        if ch == ")": d -= 1
        if ch == "|" and d == 0: out.append(cur); cur = ""
        else: cur += ch
    out.append(cur); return out
def comp(p):
    # alternatives written with a capital letter are matched case-sensitively (acronyms, names)
    cs = [re.compile(a, 0 if re.search(r"[A-Z]", re.sub(r"\\[a-zA-Z]", "", a)) else re.I) for a in split(p)]
    return lambda t: any(c.search(t) for c in cs)

FIN = comp(r"letters? of credit|\bL/C\b|\bLCs?\b|\bUCP\b|\bSBLC\b|standby|guarantee|\bPCG\b|open account|borrowing base|receivable|\brepo\b|prepay|pre-pay|pre-export|trade financ|credit (risk|limit|insurance|line|rating|support|check|exposure|facility|department|team|officer)|creditworth|sanction|\bOFAC\b|price cap|\bAML\b|money launder|\bKYC\b|brib|corrupt|\bFCPA\b|shadow fleet|dark fleet|\bREMIT\b|\bMiFID|market abuse|market manipulation|spoofing|wash trad|insider|compliance|restricted list|information barrier|front[- ]running|politically exposed|due diligence|factoring|\busance\b|documentary|confirming bank|issuing bank|advising bank|invoice|invoicing|payment term|\bSWIFT\b|reconcil|back office|four[- ]eyes|segregation of duties|whistle|conflict of interest|facilitation payment|beneficial owner|\bFATF\b|export control|dual[- ]use|\bIFRS\b|working capital|revolving credit|treasury|\bFX\b|foreign exchange|\bSOFR\b|\bLIBOR\b")
TRD = comp(r"Incoterm|\bFOB\b|\bCIF\b|\bCFR\b|\bDAP\b|\bDES\b|\bDDP\b|\bGT&Cs?\b|general terms|title (and|or|to|passes|transfers)|risk (passes|transfers)|pricing period|pricing clause|\bnominat|\btender|term (contract|deal|supply)|spot (cargo|deal|sale|purchase)|operational tolerance|book-?out|\blaycan|\bOSPs?\b|official selling price|destination (clause|restriction)|\barb\b|arbitrage|netback|Vitol|Trafigura|Glencore|Gunvor|Mercuria|trading house|Marc Rich|Phibro|ADNOC Trading|Aramco Trading|\bUnipec\b|force majeure|buyer's option|seller's option|provisional (price|invoice)|\bdifferential|\bofftake|equity crude|\bwet barrel|evergreen|English law|arbitration|time bar")
SHP = comp(r"charter|laytime|demurrage|Worldscale|notice of readiness|deadfreight|\bBIMCO\b|voyage|vessel|tanker|\bVLCC|Suezmax|Aframax|\bdwt\b|\bcanal\b|\bstrait|\bbunker|inspect|outturn|ullage|loss control|ship-to-ship|\bSTS\b|vetting|\bport\b|\bberth|\bterminal|storage|\bpipeline|bill of lading|\bB/L\b|letter of indemnity|\bfreight|\bballast|\bIMO\b|MARPOL")
PWR = comp(r"\bpower (market|plant|price|trading|station|purchase|generation|grid|sector|demand|system|exchange)|electricit|\bMWh\b|\bGWh?\b|spark spread|dark spread|baseload|\bgrid\b|capacity market|\bPPAs?\b|interconnector|merit order|\bCCGT\b|nuclear")
MET = comp(r"copper|alumin|iron ore|bauxite|\bLME\b|nickel|\bzinc\b|cobalt|lithium|thermal coal|\bcoal (price|market|benchmark|trad)")
MKT = comp(r"futures|\bswaps?\b|\boptions?\b|hedg|\bmargin(ing)?\b|clearing|backwardation|contango|\bspreads?\b|\bVaR\b|\bBrent\b|\bWTI\b|Platts|Argus|benchmark|price assess|\bcurve\b|mark[- ]to[- ]market|\bP&L\b|\bETRM\b|exposure|position limit|volatil|\bbasis\b|\bEIA\b|\bIEA\b|\bOPEC\b|inventor|\bbalance|forecast|rig count")
UPS = comp(r"drill|reservoir|\bwells?\b|seismic|shale|upstream|\bFPSO\b|\brig\b|\breserves\b|exploration|oilfield|\bbasin\b|offshore")
PRD = comp(r"gasoline|petrol\b|octane|\bRVP\b|diesel|gasoil|cetane|\bjet\b|aviation|kerosene|fuel oil|\bVLSFO\b|\bHSFO\b|naphtha|ethylene|propylene|aromatic|benzene|petrochem|\bLPG\b|propane|butane|bitumen|asphalt|base oil|lubric|methanol|\bEN ?(228|590)\b|heating oil|retail|service station")
CTMK = comp(r"carbon (market|credit|price|tax|offset|allowance|capture|border|trading)|\bEUAs?\b|\bETS\b|emission|hydrogen|\bwind\b|solar|renewable|biofuel|climate")
CRUK = comp(r"\bAPI gravity|\bsour\b|\bsweet\b|\bassay\b|crude grade|\bcrude\b|condensate|refiner|distillation")
ENG = comp(r"\bFCC\b|hydrocrack|reformer|\bcoker\b|coking|alkylation|catalyst|\bCDU\b|\bVDU\b|visbreak|isomeri|hydrotreat|fractionat|\bbar\b|°C|\bpsi\b|test method|\bASTM\b|\bD\d{2,4}\b|steam tracing|hydrotest|heat exchanger|\bfurnace|\bcolumn\b|\btray|\breboiler|relief valve|\bHAZOP\b|raffinate")
LOWK = comp(r"\bPADD\b|\bRBOB\b|\bRINs?\b|\bRFS\b|Jones Act|\bCARB\b|\bCARBOB\b|Colonial Pipeline|US Northeast|\bEPA\b|New York Harbor|Bakken|Eagle Ford|\bTexas\b|Louisiana|Oklahoma|\bAlaska\b|California|North Dakota|Pennsylvania|US (state|president|law|Congress|Senate)|\bSPR\b|Strategic Petroleum Reserve|\b(film|movie|TV|novel|song|drama|starring|actor|series|documentary|board game)\b")
SAFE = re.compile(r"safety|\bPPE\b|fire (watch|triangle|class)|muster|harness|hot work|lockout|permit[- ]to[- ]work|toolbox|near miss|\bSCBA\b|\bALARP\b|\bJSA\b|\bTRIR\b|\bLTI\b|windsock|extinguish|safety sign|stop work|Swiss cheese|bow-tie|escaping through", re.I)
FALL8 = {"IND": "d:IND", "MKT": "DAT", "GAS": "GAS", "REF": "REF", "GEO": "GEN", "UPS": "UPS", "SHP": "FRT", "ENT": "ENT"}

def guess(r):
    """Rule-based category from the old writer code (or the built-in daily category) and key words."""
    t = " ".join([r["q"], r["a"], r["e"] or ""]); o = r["o"] or FALL8.get(r["dc"], "GEN")
    if o in CATS: return o
    if o in ("BLD", "DIS", "NGL", "FO"): c = "PRD"
    elif o == "REF": c = "PRD" if (PRD(t) and not ENG(t) and not re.search(r"refiner|\bunit\b|crude", t, re.I)) else "CRF"
    elif o == "CRU": c = "CRF"
    elif o == "GAS": c = "GLP"
    elif o == "UPS": c = "UHG"
    elif o == "ENT": c = "GLP" if (PWR(t) and not CTMK(t)) else "CTM"
    elif o == "DAT": c = "FIN" if re.search(r"sanction|spoofing|compliance", t, re.I) else "MKT"
    elif o == "FRT": c = "FIN" if (FIN(t) and not SHP(t)) else "TRD" if (TRD(t) and not SHP(t)) else "SHP"
    elif o == "BEN": c = "FIN" if FIN(t) else "TRD" if TRD(t) else "MKT"
    elif o == "DER": c = "FIN" if FIN(t) else "TRD" if (TRD(t) and not MKT(t)) else "MKT"
    elif o == "GEN": c = "FIN" if FIN(t) else "TRD" if TRD(t) else "GLP" if PWR(t) else "CTM" if MET(t) else "SHP" if (SHP(t) and not UPS(t)) else "UHG"
    else: c = "CRF" if CRUK(t) else "MKT" if MKT(t) else "UHG"
    if c in ("UHG", "CRF", "PRD", "MKT") and MET(t) and o in ("GEN", "DER", "DAT", "BEN"): c = "CTM"
    return c
def is_low(r, c):
    t = " ".join([r["q"], r["a"], r["e"] or ""])
    return bool(LOWK(t)) or (c == "CRF" and ENG(t) and r["d"] in (3, 0)) or (c == "UHG" and bool(SAFE.search(t)))

def main():
    rows = json.loads(subprocess.run(["node", os.path.join(ROOT, "tools", "existing.js"), "--json"], capture_output=True, text=True, check=True).stdout)
    cur = json.load(open(TAGS, encoding="utf-8")) if os.path.exists(TAGS) else {"tags": {}, "low": [], "seen": []}
    by = {i: c for c, ids in cur.get("tags", {}).items() for i in ids}
    low = set(cur.get("low", []))
    new = [r for r in rows if r["id"] not in by]
    for r in new:
        c = guess(r); by[r["id"]] = c
        if is_low(r, c): low.add(r["id"])
    seen = []
    st = os.path.join(ROOT, "tools", "served-trial.txt")
    if os.path.exists(st):
        for line in open(st):
            p = line.split()
            if len(p) == 2: seen += [x for x in p[1].split(",") if x]
    seen = sorted(set(seen) | set(cur.get("seen", [])))
    out = {"note": "Vitol build categories. See tools/tag.py. Do not change a question's tag after Day 1.",
           "tags": {c: sorted(i for i, x in by.items() if x == c) for c in CATS}, "low": sorted(low), "seen": seen}
    print("questions %d · newly tagged %d · low priority %d · seen in trial %d" % (len(rows), len(new), len(low), len(seen)))
    print(" ".join("%s %d" % (c, len(out["tags"][c])) for c in CATS))
    if "--check" in sys.argv:
        for r in new[:40]: print("  untagged:", r["id"], "->", by[r["id"]], "|", r["q"][:90])
        return
    with open(TAGS, "w", encoding="utf-8") as f: f.write(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n")
if __name__ == "__main__": main()
