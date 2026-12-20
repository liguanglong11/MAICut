# Scoring boundary test results (F-01)

Source rule: 03_EVALUATION_RUBRIC.md §3 (F-01 revision). Weights unchanged.
Exhaustive complete vectors: 5^8 = 390625

## Gate=True, all 390,625 complete integer vectors
PASS=3501 PARTIAL=2820 FAIL=384304
Overlap=0 Gap=0
Result: PASS/FAIL/PARTIAL partitions are mutually exclusive and exhaustive (no other outcome exists for complete inputs).

## Gate=False, all 390,625 complete integer vectors
FAIL=390625 (only outcome); overlap=0; gap=0

## Incomplete input / gate not adjudicated
gate=True d=(None, 3, 3, 3, 3, 3, 3, 3) -> UNRESOLVED
gate=True d=(3, 3, 3) -> UNRESOLVED
gate=None d=(4, 4, 4, 4, 4, 4, 4, 4) -> UNRESOLVED

gate=False d=(4, 4, 4, 4, 4, 4, 4, 4) W=4.00 -> FAIL
gate=False d=(0, 0, 0, 0, 0, 0, 0, 0) W=0.00 -> FAIL
gate=False d=(3, 3, 3, 3, 3, 3, 3, 3) W=3.00 -> FAIL

## Boundary cases
|case|gate|D1..D8|W|expected|actual|note|
|---|---|---|---:|---|---|---|
|all fours, gate pass|True|[4, 4, 4, 4, 4, 4, 4, 4]|4.00|PASS|PASS|top score, W=4.00|
|all 3s, W=3.00|True|[3, 3, 3, 3, 3, 3, 3, 3]|3.00|PASS|PASS|PASS uses >=, not >|
|W=3.00, all>=2|True|[2, 2, 2, 3, 4, 4, 4, 4]|3.00|PASS|PASS|exact PASS threshold|
|W=2.95, all>=2|True|[2, 2, 2, 4, 4, 4, 4, 3]|2.95|PARTIAL|PARTIAL|just below PASS|
|W=2.50 exactly|True|[2, 2, 2, 2, 2, 2, 4, 4]|2.50|PARTIAL|PARTIAL|PARTIAL uses >= 2.50|
|W=2.45|True|[2, 2, 2, 2, 2, 3, 4, 3]|2.45|FAIL|FAIL|just below PARTIAL|
|all 2s, W=2.00|True|[2, 2, 2, 2, 2, 2, 2, 2]|2.00|FAIL|FAIL|all>=2 but W<2.50|
|dimension floor but high W|True|[0, 3, 4, 4, 4, 4, 4, 4]|3.25|FAIL|FAIL|D1=0 overrides W=3.25|
|D1=1 but high W|True|[1, 4, 4, 4, 4, 4, 4, 4]|3.55|FAIL|FAIL|D1=1 overrides W=3.55|
|gate fail, all 4s|False|[4, 4, 4, 4, 4, 4, 4, 4]|4.00|FAIL|FAIL|gate fail overrides any score|
|missing D8|True|[3, 3, 3, 3, 3, 3, 3, None]|n/a|UNRESOLVED|UNRESOLVED|missing evidence cannot be PASS/PARTIAL/FAIL|
|gate not adjudicated|None|[4, 4, 4, 4, 4, 4, 4, 4]|4.00|UNRESOLVED|UNRESOLVED|gate unknown|

## Exact threshold neighborhoods on the integer grid (gate pass, all dimension scores 2..4)
W=2.45 example=(2, 2, 2, 2, 2, 3, 4, 3) -> FAIL
W=2.50 example=(2, 2, 2, 2, 2, 2, 4, 4) -> PARTIAL
W=2.95 example=(2, 2, 2, 4, 4, 4, 4, 3) -> PARTIAL
W=3.00 example=(2, 2, 2, 3, 4, 4, 4, 4) -> PASS

ALL ASSERTIONS PASSED
