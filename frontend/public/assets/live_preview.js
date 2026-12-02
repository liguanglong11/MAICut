/* 实时预览：把当前分镜配置推给 player.html（@remotion/player），不渲染、不花钱、改完立刻看 */
(function () {
  if (window.__LP_INSTALLED__) return;
  window.__LP_INSTALLED__ = true;

  var CSS = ''
    + '#__lpBtn{position:fixed;right:18px;bottom:18px;z-index:9998;padding:11px 18px;border:0;border-radius:10px;'
    + 'background:linear-gradient(135deg,#e8a33d,#c97a1a);color:#0a0c10;font:700 14px/1 -apple-system,"PingFang SC",sans-serif;'
    + 'cursor:pointer;box-shadow:0 8px 28px rgba(232,163,61,.35);letter-spacing:.5px}'
    + '#__lpBtn:hover{filter:brightness(1.08)}'
    + '#__lpMask{position:fixed;inset:0;z-index:9999;background:rgba(4,6,9,.94);display:none;'
    + 'flex-direction:column;align-items:center;justify-content:center}'
    + '#__lpMask.on{display:flex}'
    + '#__lpBar{position:absolute;top:0;left:0;right:0;height:46px;display:flex;align-items:center;gap:10px;'
    + 'padding:0 14px;background:rgba(10,13,18,.9);border-bottom:1px solid #1b222c;'
    + 'font:600 13px/1 -apple-system,"PingFang SC",sans-serif;color:#c9d1d9}'
    + '#__lpBar .st{flex:1;color:#5d6672;font-weight:400;font-size:12px}'
    + '#__lpBar button{background:#1b222c;color:#c9d1d9;border:1px solid #2a3341;border-radius:7px;'
    + 'padding:7px 13px;font:600 12px/1 inherit;cursor:pointer}'
    + '#__lpBar button:hover{background:#242e3b;color:#fff}'
    + '#__lpStage{position:absolute;top:46px;bottom:0;left:0;right:0;display:flex;align-items:center;justify-content:center}'
    + '#__lpFrame{height:100%;aspect-ratio:720/1280;max-width:100%;border:0;border-radius:8px;background:#000;'
    + 'box-shadow:0 0 0 1px #1d2430,0 24px 70px rgba(0,0,0,.7)}';

  function injectCSS() {
    var st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  function readCfg() {
    try {
      if (typeof cfg === 'undefined' || !cfg || !cfg.shots) return null;
      var resolve = (typeof imgSrc === 'function') ? imgSrc : function (v) { return v; };
      var shots = cfg.shots.map(function (s) {
        var o = {};
        for (var k in s) o[k] = s[k];
        ['img', 'before', 'after'].forEach(function (f) {
          if (o[f]) { var u = resolve(o[f]); if (u) o[f] = u; }
        });
        return o;
      });
      return { project: cfg.project, global: cfg.global, shots: shots };
    } catch (e) { return null; }
  }

  var mask, frame, statusEl, timer = null, lastJson = '', ready = false;

  function push(force) {
    var c = readCfg();
    if (!c) { if (statusEl) statusEl.textContent = '读取分镜失败'; return; }
    var j = JSON.stringify(c);
    if (!force && j === lastJson) return;
    lastJson = j;
    if (ready && frame && frame.contentWindow) {
      frame.contentWindow.postMessage({ type: 'cfg', cfg: c }, '*');
      if (statusEl) statusEl.textContent = '已同步 · ' + c.shots.length + ' 个镜头 · ' + new Date().toLocaleTimeString();
    }
  }

  function open() {
    if (!mask) {
      mask = document.createElement('div');
      mask.id = '__lpMask';
      mask.innerHTML = '<div id="__lpBar"><b style="color:#e8a33d">实时预览</b>'
        + '<span class="st" id="__lpStatus">加载中…</span>'
        + '<button id="__lpSync">重新同步</button>'
        + '<button id="__lpClose">关闭</button></div>'
        + '<div id="__lpStage"><iframe id="__lpFrame" src="./player.html"></iframe></div>';
      document.body.appendChild(mask);
      frame = mask.querySelector('#__lpFrame');
      statusEl = mask.querySelector('#__lpStatus');
      mask.querySelector('#__lpClose').onclick = close;
      mask.querySelector('#__lpSync').onclick = function () { lastJson = ''; push(true); };
      window.addEventListener('message', function (e) {
        if (e.data && e.data.type === 'player-ready') { ready = true; push(true); }
      });
    }
    mask.classList.add('on');
    ready = false; lastJson = '';
    if (statusEl) statusEl.textContent = '加载中…';
    // 打开时轮询 cfg 变化，做到"改一下立刻看到"
    clearInterval(timer);
    timer = setInterval(function () { push(false); }, 1200);
  }

  function close() {
    if (mask) mask.classList.remove('on');
    clearInterval(timer);
  }

  injectCSS();
  var btn = document.createElement('button');
  btn.id = '__lpBtn';
  btn.textContent = '▶ 实时预览';
  btn.onclick = open;
  document.body.appendChild(btn);
  window.__livePreview = { open: open, close: close, sync: function () { lastJson = ''; push(true); } };
  if (/[?&]lp=1/.test(location.search)) setTimeout(open, 900);
})();
