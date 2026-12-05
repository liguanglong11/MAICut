/* 辅助页共用：导航 + 请求 + 格式化 */
'use strict';

window.MC = (function () {
  const api = async (p) => {
    const r = await fetch(p);
    const j = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, body: j };
  };

  const fmtDate = (iso) => {
    if (!iso) return '-';
    const d = new Date(iso);
    return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  const nav = (active) => {
    document.body.classList.add('v49-page');
    const items = [
      ['/', '主页', 'Home', 'i-home', '主页'],
      ['/works.html', '我的作品', 'My Works', 'i-film', '作品'],
      ['/jobs.html', '任务', 'Tasks', 'i-clock', '任务'],
      ['/materials.html', '我的素材', 'My Assets', 'i-folder', '素材'],
    ];
    const icon = (id) => id === 'i-home'
      ? '<svg class="ic" viewBox="0 0 24 24"><path d="M3.5 10.6 12 3.6l8.5 7v9.1a1.3 1.3 0 0 1-1.3 1.3h-4.4v-6.2H9.2v6.2H4.8a1.3 1.3 0 0 1-1.3-1.3z"/></svg>'
      : id === 'i-film'
      ? '<svg class="ic" viewBox="0 0 24 24"><rect x="2.8" y="4.6" width="18.4" height="14.8" rx="2.2"/><path d="M7.6 4.6v14.8M16.4 4.6v14.8M2.8 9.4h4.8M2.8 14.6h4.8M16.4 9.4h4.8M16.4 14.6h4.8"/></svg>'
      : id === 'i-clock'
      ? '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.6"/><path d="M12 7.4V12l3.2 2"/></svg>'
      : '<svg class="ic" viewBox="0 0 24 24"><path d="M3.4 7.4a2 2 0 0 1 2-2h3.4l2.1 2.6h7.7a2 2 0 0 1 2 2v7.6a2 2 0 0 1-2 2H5.4a2 2 0 0 1-2-2z"/></svg>';
    const h = document.createElement('header');
    h.className = 'top';
    h.innerHTML = `<div class="topin">
      <a class="logo" href="/"><span>MAI</span><span class="cut">Cut</span></a>
      <nav>${items.map(([href, cn, en, ic, key], i) => `${i ? '<span class="nsep">|</span>' : ''}<a class="ni${key === active ? ' on' : ''}" href="${href}">${icon(ic)}<span>${cn}<span class="eng">/ ${en}</span></span></a>`).join('')}</nav>
      <div class="topr"><a class="ni" href="/settings.html">设置<span class="eng">/ Settings</span></a><a class="ni" href="/editor-v49.html">分镜台<span class="eng">/ Console</span></a><span class="user"><span class="av">M</span>Martin</span></div>
    </div>`;
    document.body.prepend(h);
  };

  return { api, fmtDate, nav };
})();
