#!/usr/bin/env python3
"""Verify every file in the Batch B archive against SHA256SUMS.csv (manifest itself excluded)."""
import csv, hashlib, pathlib, sys

root = pathlib.Path(__file__).resolve().parent.parent
manifest = root / 'evidence' / 'SHA256SUMS.csv'
rows = list(csv.DictReader(manifest.open(encoding='utf-8')))
bad = []
for row in rows:
    p = root / row['relative_path']
    if not p.is_file():
        bad.append((row['relative_path'], 'MISSING'))
        continue
    b = p.read_bytes()
    h = hashlib.sha256(b).hexdigest()
    if h != row['sha256'] or len(b) != int(row['bytes']):
        bad.append((row['relative_path'], 'HASH_OR_SIZE_MISMATCH'))
print(f'files_checked={len(rows)} failures={len(bad)}')
for x in bad:
    print('BAD', *x)
sys.exit(1 if bad else 0)
