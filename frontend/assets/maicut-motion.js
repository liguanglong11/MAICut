/* ============================================================================
   MAICut Motion Kit · v1.3（2026-11-19，开发Agent02 / 派工单第二波 B 节）
   ----------------------------------------------------------------------------
   职责（只做三件事，全部可关）：
     1) 页面离开过渡：捕阶段拦「纯跳转」的点击，先淡出 120ms 再 location.href。
        —— 只拦「onclick 里只有一个 location.href 赋值」的元素，或 <a href="*.html">，
           复杂 onclick（带条件/带 toast）一律放行，交给原生行为，绝不改业务判断。
     2) 列表错峰：给 [data-mm-stagger] 的子项写 --mm-i（0..11）并打 .mm-stagger-item；
        容器可给选择器值（data-mm-stagger=".tlseg"）只挑部分子项。
     3) 降级：prefers-reduced-motion: reduce 时不做离开过渡、直接跳转（CSS 侧同时关动画）。
   不依赖任何后端接口、不读写 localStorage、不发请求、不监听滚动。
   回滚：删 <script> 标签即回到「无 JS」状态，页面照常跳转（只是没有淡出）。
   ============================================================================ */
(function () {
  'use strict';

  var VERSION = '1.3.0';
  var doc = document;
  var root = doc.documentElement;

  /* ---------- 降级判定（跟随系统设置，可运行时变化） ---------- */
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var reduced = !!(mq && mq.matches);
  if (mq) {
    var onMq = function (e) { reduced = !!e.matches; };
    if (mq.addEventListener) mq.addEventListener('change', onMq);
    else if (mq.addListener) mq.addListener(onMq);
  }

  /* ---------- 工具 ---------- */
  function dur(ms, fallback) {
    if (typeof ms !== 'number' || !isFinite(ms) || ms <= 0) return fallback;
    return ms;
  }

  function readOutDur() {
    try {
      var v = getComputedStyle(root).getPropertyValue('--mm-dur-page-out').trim();
      var n = parseFloat(v);
      if (!isFinite(n)) return 120;
      return dur(/ms$/.test(v) ? n : n * 1000, 120);
    } catch (e) { return 120; }
  }

  /* 纯跳转识别：onclick 里只有一个 location.href 赋值，且没有别的语句 */
  var PURE_NAV = /^\s*(?:window\.)?location\.href\s*=\s*['"]([^'"]+)['"]\s*;?\s*$/;

  function hrefOf(el) {
    if (!el || el.nodeType !== 1) return null;

    /* 1) 显式标记优先 */
    var marked = el.closest ? el.closest('[data-mm-nav]') : null;
    if (marked) return marked.getAttribute('data-mm-nav');

    /* 2) 普通链接 */
    var a = el.closest ? el.closest('a[href]') : null;
    if (a) {
      if (a.hasAttribute('download') || a.hasAttribute('data-mm-skip')) return null;
      if (a.target && a.target !== '_self') return null;
      var h = a.getAttribute('href') || '';
      if (!h || /^(#|javascript:|mailto:|tel:|https?:|\/\/)/i.test(h)) return null;
      if (!/\.html(\?|#|$)/i.test(h)) return null;
      return h;
    }

    /* 3) 内联 onclick 的纯跳转 */
    var n = el.closest ? el.closest('[onclick]') : null;
    if (n) {
      if (n.hasAttribute('data-mm-skip')) return null;
      var m = PURE_NAV.exec(n.getAttribute('onclick') || '');
      if (m && m[1] && !/^(#|javascript:|https?:)/i.test(m[1])) return m[1];
    }
    return null;
  }

  /* 一键总闸：给 <body> 加 mm-off，动效与跳转接管同时停（不删文件也能退） */
  function isOff() {
    return !!(doc.body && doc.body.classList.contains('mm-off'));
  }

  var leaving = false;

  function leaveTo(href) {
    if (!href) return;
    if (leaving) return;
    leaving = true;
    if (reduced) { window.location.href = href; return; }
    root.classList.add('mm-leave');
    window.setTimeout(function () { window.location.href = href; }, readOutDur());
  }

  /* ---------- 离开过渡：捕阶段拦截 ---------- */
  doc.addEventListener('click', function (e) {
    if (leaving || isOff()) return;
    if (e.defaultPrevented || e.button !== 0) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var href = hrefOf(e.target);
    if (!href) return;
    e.preventDefault();
    e.stopPropagation();       /* 拦住元素上的内联 onclick，避免二次跳转 */
    leaveTo(href);
  }, true);

  /* 返回/前进命中 bfcache 时，把残留的 mm-leave 清掉（否则回来是透明页） */
  window.addEventListener('pageshow', function (e) {
    if (e.persisted || leaving) {
      leaving = false;
      root.classList.remove('mm-leave');
    }
  });

  /* ---------- 列表错峰 ---------- */
  /* 列表错峰：容器写 data-mm-stagger，可选给一个子项选择器（如 data-mm-stagger=".tlseg"），
     不给就取全部直接子项。只给命中的子项写 --mm-i 并打 .mm-stagger-item 类——
     v1.3 加选择器是为了避开「子项里混着分隔条」的容器（storyboard 的 .tlbar 里 tlseg 与 tldot 交替，
     若按全部子项编号，6 段会拿到 0/2/4/6/8/10 的错位序号，节奏不匀）。 */
  var STAGGER_MAX = 12;
  function stagger(scope) {
    if (isOff()) return;
    var list = (scope || doc).querySelectorAll('[data-mm-stagger]');
    for (var i = 0; i < list.length; i++) {
      var host = list[i];
      var sel = (host.getAttribute('data-mm-stagger') || '').trim();
      var items;
      if (sel) {
        try { items = host.querySelectorAll(sel); } catch (e) { items = host.children; }
      } else {
        items = host.children;
      }
      for (var k = 0; k < items.length; k++) {
        items[k].classList.add('mm-stagger-item');
        items[k].style.setProperty('--mm-i', String(k > STAGGER_MAX - 1 ? STAGGER_MAX - 1 : k));
      }
    }
  }

  /* ---------- 对外 API（演示页与将来调试用） ---------- */
  var MM = window.MAICutMotion = {
    version: VERSION,
    isReduced: function () { return reduced; },
    nav: leaveTo,
    stagger: stagger,
    /* 重播某个元素上的 .mm-rise / .mm-fade 动画 */
    replay: function (el) {
      if (!el) return;
      var cls = el.classList.contains('mm-fade') ? 'mm-fade' : 'mm-rise';
      el.classList.remove(cls);
      void el.offsetWidth;     /* 强制重排，让动画重新开始 */
      el.classList.add(cls);
    }
  };

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', function () { stagger(); });
  } else {
    stagger();
  }
})();
