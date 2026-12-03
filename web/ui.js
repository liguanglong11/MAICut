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
    const items = [
      ['/', '分镜台'],
      ['/works.html', '作品'],
      ['/jobs.html', '任务'],
      ['/materials.html', '素材'],
    ];
    const h = document.createElement('header');
    h.className = 'top';
    h.innerHTML = `<div class="brand">MAICut <span>工具台</span></div>`;
    for (const [href, label] of items) {
      const a = document.createElement('a');
      a.href = href;
      a.className = 'navlink' + (label === active ? ' on' : '');
      a.textContent = label;
      h.appendChild(a);
    }
    const sp = document.createElement('div');
    sp.className = 'spacer';
    h.appendChild(sp);
    document.body.prepend(h);
  };

  return { api, fmtDate, nav };
})();
