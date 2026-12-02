/* 统一上传：所有「用户选了个文件要传上去」的地方都走这里，别再用 FileReader 转 base64。
 *
 * 为什么不用 base64：体积涨 33%，一个 20MB 的图变成 27MB 请求体，
 * 平台网关 16MB 硬上限直接 413 —— 而且报错位置不固定，用户看到的就是「传不上去」。
 *
 * 这套怎么传：切成 4MB 一片，同时发几片（CONCURRENCY），单片失败重试 2 次（1s / 2s 退避），
 * 一片连着失败 3 次就整批停下报错 —— 不静默跳过，否则会合出一个缺内容的文件。
 * 开传前先 GET 问一句「已经收到哪几片」，跳过它们，所以断网 / 关页面后重新进来能接着传。
 *
 * 后端分片落 /tmp，依赖单实例（max_instance=1）；重启或换实例分片就没了，
 * 合并会报「第 N 片没收到」，那时只能整份重传。这是已知隐患，还没修。
 * 服务端最多 3 个上传同时进行，第 4 个排队等（不拒绝），所以并发 4 片是同一会话内的事，不冲突。
 *
 * 关掉页面也能接着传：uploadId 按「文件名+大小+修改时间」存进 localStorage，
 * 下次选同一个文件会拿到同一个 uploadId，服务端那边已有的片直接跳过。
 * （不做 Background Fetch —— 只有 Chrome 支持，不值得为它写两套。）
 *
 * 用法：
 *   await uploadByChunks(file)                                  // 素材，默认打 /api/avatars/upload
 *   await uploadByChunks(file, { endpoint:'/library/add', kind:'image' })
 *   await uploadByChunks(file, { headers:{'x-user-id':uid}, onProgress:(done,total)=>...,
 *                                onPhase:(ph,msg)=>... })      // ph: start|merging|done|error
 */
(function (global) {
  var CHUNK = 4 * 1024 * 1024;   // 单片 4MB（对象存储分片下限是 5MB，但实测 4MB 也能过，先保持小片好续传）
  var CONCURRENCY = 4;           // 同时几片在飞。弱网/小机器调小，机房带宽大调大
  var MAX_ATTEMPT = 3;           // 单片最多试 3 次（首次 + 重试 2 次）
  var BACKOFF = [1000, 2000];    // 第 1、2 次重试前等多久
  /* 分片直接进对象存储之后，本地不再落盘，上限跟对象存储走（S3 单对象 5TB）。
     这里不设业务上限了，只留一个硬挡，防止有人把 100TB 的文件拖进来。 */
  var MAX = 5 * 1024 * 1024 * 1024 * 1024;
  var MAX_PARTS = 9000;          // S3 单次分片上传最多 10000 片，留 1000 片余量
  var HINT = '可以关掉这个页面，下次进来会从断点继续传';
  var MERGE_TIP = '正在合并文件，请稍候（大文件约需 20 秒）';

  /* 页面底部固定一条提示：只在传的过程中显示，传完/出错自己消失。
     用户最怕的是「不知道能不能走开」，所以这句话要一直在，而不是弹个 toast 就没了。 */
  function banner(text) {
    if (typeof document === 'undefined' || !document.body) return null;
    var el = document.getElementById('__upBanner');
    if (!text) { if (el && el.parentNode) el.parentNode.removeChild(el); return null; }
    if (!el) {
      el = document.createElement('div');
      el.id = '__upBanner';
      el.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:99999;' +
        'background:rgba(17,17,17,.92);color:#fff;font-size:13px;line-height:1.5;padding:9px 16px;' +
        'border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.28);max-width:88vw;text-align:center;' +
        'pointer-events:none;font-family:inherit;';
      document.body.appendChild(el);
    }
    el.textContent = text;
    return el;
  }

  /* 同一个文件（名字+大小+修改时间）永远映射到同一个 uploadId，跨页面/跨刷新都认。
     传成功后清掉，免得下次选同一个文件又去捡上次的空壳。 */
  function keyOf(file) {
    return 'upchunk:' + (file.name || '') + ':' + file.size + ':' + (file.lastModified || 0);
  }
  function savedId(file) {
    try { return localStorage.getItem(keyOf(file)) || ''; } catch (_) { return ''; }
  }
  function saveId(file, id) {
    try { localStorage.setItem(keyOf(file), id); } catch (_) {}
  }
  function clearId(file) {
    try { localStorage.removeItem(keyOf(file)); } catch (_) {}
  }

  function uploadByChunks(file, opts) {
    opts = opts || {};
    if (!file) return Promise.reject(new Error('没选文件'));
    if (file.size > MAX) return Promise.reject(new Error('文件超过 5TB，没法传'));
    var mime = opts.mime || file.type || 'application/octet-stream';
    var name = opts.name || file.name || 'file';
    /* 片大小自适应：4MB 只适合几 GB 以内的文件；超大文件如果还用 4MB，
       片数会超过 10000 上限（4MB × 10000 = 40GB），所以按文件大小把片撑大。
       40GB 以下永远是 4MB，行为不变。 */
    var chunkSize = Math.max(CHUNK, Math.ceil(file.size / MAX_PARTS / 1048576) * 1048576);
    var total = Math.max(1, Math.ceil(file.size / chunkSize));
    var uploadId = opts.uploadId || savedId(file) || ('u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
    saveId(file, uploadId);
    var headers = opts.headers || {};
    var endpoint = opts.endpoint || '/api/avatars/upload';
    var prog = typeof opts.onProgress === 'function' ? opts.onProgress : function () {};
    var phase = typeof opts.onPhase === 'function' ? opts.onPhase : function () {};
    var conc = Math.max(1, Math.min(8, opts.concurrency || CONCURRENCY));

    // 开传前先问服务器 /tmp 够不够：需要「文件大小 ×2 + 200MB」，
    // 不够就直接报「空间不足」，别等传到 99% 才崩。服务端返 507。
    function precheck() {
      return fetch('/api/upload/precheck?bytes=' + file.size, { headers: headers })
        .then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (j) {
            if (r.status === 507) throw new Error(j.error || '服务器临时空间不足，请稍后再试或换个更小的文件');
            return j;   // 其他状态一律放行：预检只是拦路提醒，不能因为预检挂了就不让人传
          });
        })
        .catch(function (e) {
          if (e && /临时空间不足/.test(e.message || '')) throw e;
          return {};
        });
    }

    // 续传：开传前问一句服务器手上已有哪几片
    function haveAlready() {
      return fetch('/api/avatars/video/chunk?uploadId=' + encodeURIComponent(uploadId), { headers: headers })
        .then(function (r) { return r.ok ? r.json() : { parts: [] }; })
        .then(function (j) {
          var m = {};
          (j.parts || []).forEach(function (p) { m[p.index] = 1; });
          return m;
        })
        .catch(function () { return {}; });
    }

    function putOne(i) {
      var part = file.slice(i * chunkSize, Math.min(file.size, (i + 1) * chunkSize));
      /* mime 一起带上去：服务端第一次见到这个 uploadId 时要拿它定对象的后缀和 Content-Type */
      var url = '/api/avatars/video/chunk?uploadId=' + encodeURIComponent(uploadId) + '&index=' + i +
        '&mime=' + encodeURIComponent(mime);
      var attempt = 0;
      function once() {
        return fetch(url, {
          method: 'POST',
          headers: Object.assign({ 'Content-Type': 'application/octet-stream' }, headers),
          body: part,
        }).then(function (r) {
          if (!r.ok) throw new Error('第 ' + (i + 1) + ' 片 HTTP ' + r.status);
          return true;
        });
      }
      function again() {
        if (attempt >= MAX_ATTEMPT - 1) {
          return Promise.reject(new Error('第 ' + (i + 1) + '/' + total + ' 片连试 ' + MAX_ATTEMPT + ' 次都没成功，已停下（别担心，重进页面会从这一片接着传）'));
        }
        var wait = BACKOFF[Math.min(attempt, BACKOFF.length - 1)];
        attempt++;
        return new Promise(function (ok) { setTimeout(ok, wait); }).then(once).catch(again);
      }
      return once().catch(again);
    }

    // 片数池：同时最多 conc 片在飞；跳过已传的片；任何一片彻底失败就整批停
    function runPool(have) {
      return new Promise(function (resolve, reject) {
        var next = 0;
        var active = 0;
        var done = 0;
        var dead = false;
        function tick() {
          if (dead) return;
          while (active < conc && next < total) {
            var i = next++;
            if (have[i]) {           // 服务器已经有这片，跳过，也算进度
              done++;
              prog(done, total);
              continue;
            }
            active++;
            (function (idx) {
              putOne(idx).then(function () {
                active--;
                done++;
                prog(done, total);
                if (done >= total) resolve();
                else tick();
              }).catch(function (e) {
                dead = true;
                reject(e);
              });
            })(i);
          }
          if (done >= total) resolve();
        }
        tick();
      });
    }

    phase('start');
    banner('正在上传：' + HINT);
    return precheck().then(haveAlready).then(runPool).then(function () {
      /* 合并 + 落地：/api/avatars/upload 和 /library/add 都认这组参数。
         1GB 合并+落地实测约 20 秒，这段时间必须给话，否则用户以为卡死就刷新重传。 */
      phase('merging', MERGE_TIP);
      banner('正在合并文件，请稍候…（这一步不能关页面）');
      var payload = { uploadId: uploadId, total: total, mime: mime, name: name };
      if (opts.kind) payload.kind = opts.kind;
      return fetch(endpoint, {
        method: 'POST',
        headers: Object.assign({ 'Content-Type': 'application/json' }, headers),
        body: JSON.stringify(payload),
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok) throw new Error(j.error || ('上传失败 HTTP ' + r.status));
          clearId(file);
          phase('done');
          banner('');
          return j;
        });
      });
    }).catch(function (e) {
      banner('');
      phase('error', String((e && e.message) || e));
      throw e;
    });
  }

  global.uploadByChunks = uploadByChunks;
})(window);
