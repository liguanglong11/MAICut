# G1-VAL-01 / G1-VAL-02 — public-scope check (anonymous read-only)

- Date: 2026-12-15 (Asia/Shanghai), HTTP Date header: Tue, 15 Dec 2026 11:05 GMT.
- URL from `docs/PROJECT.md:595`: `https://fnos-nas-1-2.tail2b10a6.ts.net/` (Tailscale Funnel → 127.0.0.1:8902).
- Command shape: `curl -sS --max-time 20 https://.../<path>` with **no Authorization header, no cookie, no token**, normal public TLS; record headers and status. Only GET/HEAD of read-only endpoints `/`, `/health`, `/api/docs`; no mutating endpoint was called.

## Raw results

| Path | HTTP | bytes | content-type | notes |
|---|---:|---:|---|---|
| `/` | **200** | 6057 | `text/html; charset=utf-8` | HTML `<title>MAICut · 创作视频</title>`; response headers archived in `root-headers.txt` |
| `/health` | **200** | 11 | `application/json; charset=utf-8` | body `{"ok":true}`; headers archived in `health-headers.txt` |
| `/api/docs` | **200** | 4903 | `application/json; charset=utf-8` | JSON contains a `docs` array of document records; **the response body is NOT copied here** because it contains project metadata. Its SHA-256 is recorded below for integrity only. `api_docs-headers.txt` has headers. |

Response-body SHA-256 (not included): root `4eea07e9d72c7f9ae23851eb2de315042bd8dcf7c59bbfacfce7e3a49e526994`, health `4062edaf750fb8074e7e83e0c9028c94e32468a8b6f1614774328ef045150f93`, api-docs `b4f06baa40d8cc9d3a83063e036f2404ded584a4588494872d7d2614c432df1e`.

The headers show HTTP/2 200, `access-control-allow-origin: *` on `/` and `/health`; `/api/docs` also has AC allow-methods etc. (see files). No credentials were used.

## Contradiction with the HDR scope facts (verbatim sources)

- `docs/PROJECT.md:595`: 公网地址：`https://fnos-nas-1-2.tail2b10a6.ts.net/`（Tailscale Funnel 443 根路径 → `127.0.0.1:8902`）.
- `docs/PROJECT.md:618`: 公网 `/health`、`/api/docs` 正常；Tailscale Funnel 未改。
- `docs/PROJECT.md:620`: 公网无鉴权，任何人可触发百炼付费调用；后续加口令或改 Tailscale 内访问。
- `docs/安全与健壮性审计-20261214.md:22`: 「公网/隧道访问仍无鉴权」；要恢复 Tailscale Funnel 访问必须 `MAICUT_ALLOWED_HOSTS=<host>`。该 audit also notes "别在没 token 的情况下开公网".
- The current anonymous probe returned 200 from all three paths. Thus, the assertion in HDR D-01 (and related D-02 use boundary) that current use is internal-only / not hosted is **not supported**; a currently reachable public endpoint serving the MAICut UI and docs index exists.
- This is a **factual scope finding**, not a legal opinion about Remotion or FFmpeg licensing. Whether the site is "hosting" in a license-relevant sense and who authorized the Funnel must be decided by Human (possibly legal). No configuration/endpoint was changed by this validation.

## Expected consequence

- G1-VAL-01: **FAIL** on the approved "内部使用、不分发、不托管" scope condition; the headcount/no-external-participant facts themselves remain as Human stated in HDR.
- G1-VAL-02: build/version/license evidence can be confirmed, but its "only internal, no distribution" condition meets the same unresolved scope conflict → **BLOCKED**.
- Do not open a claim that the public endpoint meets those conditions; do not fix by editing docs or closing the Funnel without separate authorization.
