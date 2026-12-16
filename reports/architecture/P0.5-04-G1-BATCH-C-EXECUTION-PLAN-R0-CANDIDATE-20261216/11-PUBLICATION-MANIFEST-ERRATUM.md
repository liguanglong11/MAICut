# 11 — Publication Manifest Scope Erratum (2026-12-16)

**Applies only to wording in `09-REVISION-AND-INTEGRITY-REPORT.md` §5; it does not change the Batch C R0 candidate plan, any file content, SHA, file identity or review status.**

`09` §5 says the external manifest “lists all 10 documents plus itself”. That phrase is inaccurate. The actual [10-PUBLICATION-MANIFEST.csv](10-PUBLICATION-MANIFEST.csv) lists exactly the **10 Batch C candidate documents** (`00`–`09`) with bytes, lines, SHA-256, immutable commit, GitHub and Raw URLs; it does **not** list the manifest itself, and it cannot contain its own SHA/commit. Its own identity is:

| Manifest identity | Value |
|---|---|
| File | `10-PUBLICATION-MANIFEST.csv` |
| Bytes | 7,145 |
| Lines | 11 (header + 10 rows) |
| SHA-256 | `0e1bece408da6875d02a1f9a56070d3b63553205440f4597ddb23ccc568c971b` |
| Immutable commit | `67c736b995b8fabb70606c718966034f62bc7f07` |

This erratum (file 11) is also not in the manifest. No document content/candidates/decisions are otherwise changed. This archive is published on the isolated review branch `review-p0.5-04-g1-batch-c-execution-plan-r0-candidate-20261216`; main remains `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5`.

**Status unchanged: BATCH C EXECUTION PLAN R0 CANDIDATE — NOT APPROVED / NOT AUTHORIZED / NOT RUN.**
