# VAL-21 — 普通本地回环访问证据（A-R，2026-12-15）

**无 Tailscale 操作；无 Funnel/Serve/NAS/网络配置修改；无云部署。**

## 启动与监听

- 观察时间：2026-12-15 22:04:55 CST。
- 初始状态：`lsof -nP -iTCP:8902 -sTCP:LISTEN` 无结果（服务未运行）。
- 用 `mktemp -d /tmp/maicut-ar-val21.XXXXXX` 创建临时 `MAICUT_DATA` = `/tmp/maicut-ar-val21.EowkZs`；**没有使用生产 data**。
- 启动命令（等价 `package.json` 的 `serve:api`；仅该子进程，不写配置文件）：
  ```
  env -u MAICUT_TOKEN -u MAICUT_ALLOWED_HOSTS \
    MAICUT_DATA=/tmp/maicut-ar-val21.EowkZs \
    PATH="$HOME/.local/node/bin:$PATH" \
    ./node_modules/.bin/tsx src/server/http.ts --port 8902
  ```
- 服务输出：`api listening on http://127.0.0.1:8902`
- `lsof -nP -iTCP:8902 -sTCP:LISTEN`：`node 64733 ... TCP 127.0.0.1:8902 (LISTEN)`。
- 源代码以 `src/server/http.ts:1647` `server.listen(port, '127.0.0.1', ...)` 绑定本地回环。

## 结果

### /health

- `curl -sS --max-time 10 -D ... -o ... http://127.0.0.1:8902/health`
- HTTP 200；Content-Type `application/json; charset=utf-8`；Content-Length 11；body `{"ok":true}`
- headers SHA-256 `5e000c930fd7b6ec76b7c356797181cf45c0f1242fb3ce9082aca3a768209274`；body SHA-256 `4062edaf750fb8074e7e83e0c9028c94e32468a8b6f1614774328ef045150f93`。
- raw 文件：`raw/maicut_ar_health_headers.txt` / `raw/maicut_ar_health_body.txt`

### /api/docs

- 同一普通 127.0.0.1 回环请求。
- HTTP 200；Content-Type `application/json; charset=utf-8`；Content-Length 11；body `{"docs":[]}`（空临时数据）。
- headers SHA-256 `5e000c930fd7b6ec76b7c356797181cf45c0f1242fb3ce9082aca3a768209274`；body SHA-256 `823a021adf2382ccb48da659c458e46956d65b7953a39e1dd8d065af608aee8b`。
- raw 文件：`raw/maicut_ar_apidocs_headers.txt` / `raw/maicut_ar_apidocs_body.txt`

## 收尾

- 启动服务后以 job_kill/SIGTERM 停止；最终 `lsof -nP -iTCP:8902 -sTCP:LISTEN` 无返回（端口未监听），`raw/lsof-after-stop.txt` 为空。
- 临时 MAICUT_DATA 仅生成 `batches/ docs/ enhance-jobs/` 空目录；未使用真实数据/凭据；未写生产目录。
- 整个 VAL-21 期间未执行 `tailscale` CLI、Funnel、Serve、NAS 或网络配置命令；未访问云、未调用 Provider。
