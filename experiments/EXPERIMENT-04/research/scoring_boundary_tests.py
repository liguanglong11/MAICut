#!/usr/bin/env python3
"""EXPERIMENT-04 F-01 boundary tests for the mutually exclusive decision rule.

This is a DESIGN test, not a video/render capability claim.
It runs entirely on the 8-dimension rubric scores; no network/payment.

Weights are unchanged from 03_EVALUATION_RUBRIC.md:
15,15,15,10,10,10,10,15 (sum 100).
"""

from itertools import product
from collections import Counter

WEIGHTS = (15, 15, 15, 10, 10, 10, 10, 15)  # hundredths; sum=100
ALL_SCORES = tuple(product(range(5), repeat=8))  # 5^8 = 390,625 integer vectors


def weighted_100(d):
    """Weighted score in hundredths of a point (0..400)."""
    return sum(w * x for w, x in zip(WEIGHTS, d))


def normalized(d):
    return round(weighted_100(d) / 100.0, 2)


def classify(gate, d):
    """The ordered decision tree (F-01 revision).

    gate: True = all gates adjudicated and passed; False = at least one gate
          failed; None = gate assessment incomplete.
    d: tuple of 8 integer dimension scores 0..4; use None for a missing score.

    Ordered precedence is itself the proof of mutual exclusivity and coverage
    for complete inputs: exactly one branch is reached and returns immediately.
    """
    if gate is False:
        return "FAIL"
    if gate is not True:
        return "UNRESOLVED"
    if len(d) != 8 or any(x is None or x < 0 or x > 4 for x in d):
        return "UNRESOLVED"
    if any(x <= 1 for x in d):
        return "FAIL"
    w = weighted_100(d)
    if w < 250:
        return "FAIL"
    if w < 300:
        return "PARTIAL"
    return "PASS"


def independent_predicate_hits(gate, d):
    """Independent overlap check: do not reuse the ordered classifier.

    For complete inputs, count how many outcome predicates are true.
    Exactly one must be true (no overlap/no gap).  For gate=False all FAIL;
    for missing data UNRESOLVED is the only outcome.
    """
    if gate is False:
        return {"FAIL": 1}
    if gate is not True or any(x is None for x in d):
        return {"UNRESOLVED": 1}
    w = weighted_100(d)
    hits = {
        "PASS": int(min(d) >= 2 and w >= 300),
        "PARTIAL": int(min(d) >= 2 and 250 <= w < 300),
        "FAIL": int(min(d) <= 1 or w < 250),
    }
    return {k: v for k, v in hits.items() if v}


def run():
    print("# Scoring boundary test results (F-01)")
    print("")
    print("Source rule: 03_EVALUATION_RUBRIC.md §3 (F-01 revision). Weights unchanged.")
    print("Exhaustive complete vectors: 5^8 = %d" % len(ALL_SCORES))
    print("")
    # 1) Complete gate=True: all 390,625 combinations must have exactly one hit.
    counts = Counter()
    overlap = 0
    gaps = 0
    for d in ALL_SCORES:
        outcome = classify(True, d)
        hits = independent_predicate_hits(True, d)
        counts[outcome] += 1
        if not hits:
            gaps += 1
        elif sum(hits.values()) > 1:
            overlap += 1
        if hits != {outcome: 1}:
            raise AssertionError((d, outcome, hits))
    print("## Gate=True, all 390,625 complete integer vectors")
    print("PASS=%d PARTIAL=%d FAIL=%d" % (counts["PASS"], counts["PARTIAL"], counts["FAIL"]))
    print("Overlap=%d Gap=%d" % (overlap, gaps))
    assert overlap == 0 and gaps == 0
    print("Result: PASS/FAIL/PARTIAL partitions are mutually exclusive and exhaustive (no other outcome exists for complete inputs).")
    print("")
    # 1b) Gate=False over every integer score vector must always be FAIL.
    gate_false = Counter(classify(False, d) for d in ALL_SCORES)
    print("## Gate=False, all 390,625 complete integer vectors")
    print("FAIL=%d (only outcome); overlap=0; gap=0" % gate_false["FAIL"])
    assert gate_false == Counter({"FAIL": len(ALL_SCORES)})
    print("")
    # 2) Empty-score / gate-unknown cases: UNRESOLVED only.
    unresolved_cases = [
        (True, (None, 3, 3, 3, 3, 3, 3, 3)),
        (True, (3, 3, 3)),
        (None, (4, 4, 4, 4, 4, 4, 4, 4)),
    ]
    print("## Incomplete input / gate not adjudicated")
    for g, d in unresolved_cases:
        print("gate=%r d=%r -> %s" % (g, d, classify(g, d)))
        assert classify(g, d) == "UNRESOLVED"
    print("")
    # 3) Gate fail overrides any scores; a high score cannot rescue a gate fail.
    for d in [(4,)*8, (0,)*8, (3,3,3,3,3,3,3,3)]:
        print("gate=False d=%r W=%.2f -> %s" % (d, normalized(d), classify(False, d)))
        assert classify(False, d) == "FAIL"
    print("")
    # 4) Concrete boundary rows.
    boundary = [
        ("all fours, gate pass", True, (4,)*8, "PASS", "top score, W=4.00"),
        ("all 3s, W=3.00", True, (3,)*8, "PASS", "PASS uses >=, not >"),
        ("W=3.00, all>=2", True, (2,2,2,3,4,4,4,4), "PASS", "exact PASS threshold"),
        ("W=2.95, all>=2", True, (2,2,2,4,4,4,4,3), "PARTIAL", "just below PASS"),
        ("W=2.50 exactly", True, (2,2,2,2,2,2,4,4), "PARTIAL", "PARTIAL uses >= 2.50"),
        ("W=2.45", True, (2,2,2,2,2,3,4,3), "FAIL", "just below PARTIAL"),
        ("all 2s, W=2.00", True, (2,)*8, "FAIL", "all>=2 but W<2.50"),
        ("dimension floor but high W", True, (0,3,4,4,4,4,4,4), "FAIL", "D1=0 overrides W=3.25"),
        ("D1=1 but high W", True, (1,4,4,4,4,4,4,4), "FAIL", "D1=1 overrides W=3.55"),
        ("gate fail, all 4s", False, (4,)*8, "FAIL", "gate fail overrides any score"),
        ("missing D8", True, (3,3,3,3,3,3,3,None), "UNRESOLVED", "missing evidence cannot be PASS/PARTIAL/FAIL"),
        ("gate not adjudicated", None, (4,)*8, "UNRESOLVED", "gate unknown"),
    ]
    print("## Boundary cases")
    print("|case|gate|D1..D8|W|expected|actual|note|")
    print("|---|---|---|---:|---|---|---|")
    for name, gate, d, exp, note in boundary:
        got = classify(gate, d)
        w = "n/a" if any(x is None for x in d) else "%.2f" % normalized(d)
        print("|%s|%s|%s|%s|%s|%s|%s|" % (name, gate, list(d), w, exp, got, note))
        assert got == exp, (name, got, exp)
    print("")
    # 5) Find and show the exact threshold neighborhoods available on the integer grid.
    print("## Exact threshold neighborhoods on the integer grid (gate pass, all dimension scores 2..4)")
    targets = {}
    for d in product(range(2, 5), repeat=8):
        w = weighted_100(d)
        if w in (245, 250, 295, 300) and w not in targets:
            targets[w] = d
    for w in (245, 250, 295, 300):
        print("W=%.2f example=%r -> %s" % (w/100, targets[w], classify(True, targets[w])))
    print("")
    print("ALL ASSERTIONS PASSED")


if __name__ == "__main__":
    run()
