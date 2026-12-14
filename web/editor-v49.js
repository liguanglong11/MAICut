/* v49 分镜控台桥接：保留 app.js 的 API，只把真实数据映射到源设计结构 */
(function(){
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  if (typeof state === 'undefined' || typeof shots === 'undefined') return;

  const KIND_LABEL = { talking:'口播', broll:'B-roll', pip:'画中画', bigword:'大字', title:'标题', kinetic:'动态字', bignews:'新闻', reveal:'揭示', slide:'清单', timeline:'时间线', datacard:'数据卡', chart:'图表', stat:'数字', formula:'公式', compare:'对比', diagram:'结构', fontspec:'字体', wavespec:'波形', rhythm:'节奏', still_kenburns:'静帧' };
  const captionAt = (s) => {
    const cap = (state.doc?.items ?? []).find((i) => i.type === 'caption' && i.from === s.from);
    return cap ?? null;
  };
  const capText = (s) => {
    const cap = captionAt(s);
    return (cap?.cues ?? []).map((c) => c.text).join(' ').trim();
  };
  const fmtTime = (frames) => {
    const f = state.doc?.project?.fps || 30;
    const t = frames / f;
    const m = Math.floor(t / 60);
    const ss = (t % 60).toFixed(2).padStart(5, '0');
    return `${String(m).padStart(2,'0')}:${ss}`;
  };

  function openDrawer(focus) {
    $('#vDrawer').hidden = false;
    $('#vMask').hidden = false;
    if (focus === 'list') $('#shots')?.scrollIntoView({ block:'start' });
    if (focus === 'tools') $('#inspector')?.scrollIntoView({ block:'start' });
  }
  function closeDrawer() {
    $('#vDrawer').hidden = true;
    $('#vMask').hidden = true;
  }
  function setTab(name) {
    $$('.mttab[data-vtab]').forEach((b) => b.classList.toggle('on', b.dataset.vtab === name));
    $('#paneShot').hidden = name !== 'shot';
    $('#paneTools').hidden = name !== 'tools';
  }

  function renderV49Timeline() {
    const box = $('#vTl');
    if (!box) return;
    const list = shots();
    const total = Math.max(1, list.reduce((a, s) => a + s.durationInFrames, 0));
    box.innerHTML = '';
    for (const s of list) {
      const b = document.createElement('div');
      b.className = 'tlseg' + (state.selectedIds?.has(s.id) ? ' on' : '');
      b.textContent = String(list.indexOf(s) + 1).padStart(2, '0');
      b.title = `${s.id} · ${(s.durationInFrames / (state.doc.project.fps || 30)).toFixed(2)}s`;
      b.style.flex = `${Math.max(1, Math.round(s.durationInFrames / 12))} 1 0`;
      b.addEventListener('click', () => { selectShot(s); seek(s.from); });
      box.appendChild(b);
      if (list.length <= 24 && s !== list[list.length - 1]) {
        const dot = document.createElement('span');
        dot.className = 'tldot';
        dot.title = `${String(list.indexOf(s)+1).padStart(2,'0')}–${String(list.indexOf(s)+2).padStart(2,'0')} 改转场`;
        dot.addEventListener('click', (e) => openTransPop(e.currentTarget, list[list.indexOf(s) + 1]));
        box.appendChild(dot);
      }
    }
    $('#vTlCount').textContent = `${list.length} 镜 · ${(total / (state.doc.project.fps || 30)).toFixed(1)} 秒`;
    const tags = $('#vTlTags');
    tags.innerHTML = '';
    if (list.length <= 20) {
      for (let i = 0; i < list.length - 1; i++) {
        const t = list[i + 1].transitionIn;
        const span = document.createElement('span');
        span.className = 'tag';
        span.textContent = `${String(i + 1).padStart(2,'0')}–${String(i + 2).padStart(2,'0')} ${t?.type || '硬切'}`;
        tags.appendChild(span);
      }
    } else {
      tags.innerHTML = `<span class="tag">${list.length} 镜 · 横向滚动选择 · 点底部「镜头列表」可搜索</span>`;
    }
    $('#vTlMut').textContent = list.length > 20 ? '可按时间线滚动 · 点镜头切换' : `镜间转场点 ${Math.max(0, list.length - 1)} 处`;
    drawVAll();
    if ($('#vFoot')) $('#vFoot').textContent = `MAICut · 分镜控台 · 第 ${state.selected ? list.indexOf(state.selected) + 1 : 1} / ${list.length} 镜 · ${(total / (state.doc.project.fps || 30)).toFixed(1)}s`;
  }


  let vPeaks = null;
  let vWaveDoc = null;
  let vTracksOn = true;
  let vZoom = 1;
  const vTotal = () => Math.max(1, (state.doc?.items ?? []).reduce((a, it) => Math.max(a, (it.from || 0) + (it.durationInFrames || 0)), 0));

  async function loadV49Wave() {
    if (!state.doc || vWaveDoc === state.id) return;
    vWaveDoc = state.id;
    vPeaks = null;
    try {
      const r = await fetch(`/api/doc/${state.id}/waveform?buckets=480`);
      if (r.ok) { const j = await r.json(); vPeaks = j.peaks ?? null; }
    } catch { /* 波形失败不影响编辑 */ }
    drawV49Wave();
  }
  function drawV49Wave() {
    const c = $('#vWave'); if (!c) return;
    const w = c.clientWidth || c.parentElement?.clientWidth || 600;
    const h = c.clientHeight || 32;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.max(1, Math.round(w * dpr)); c.height = Math.max(1, Math.round(h * dpr));
    const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    const peaks = vPeaks ?? state.peaks;
    if (!peaks?.length) return;
    const bw = Math.max(1, w / peaks.length);
    ctx.fillStyle = 'rgba(61,255,124,.38)';
    for (let i = 0; i < peaks.length; i++) {
      const bh = Math.max(1, Math.min(1, peaks[i] * 1.4) * (h - 4));
      ctx.fillRect(i * bw, (h - bh) / 2, Math.max(1, bw - 1), bh);
    }
  }
  function renderV49Ruler() {
    const box = $('#vRuler'); if (!box) return;
    const total = vTotal(); const fps = state.doc?.project?.fps || 30;
    box.innerHTML = '';
    const n = 5;
    for (let i = 0; i <= n; i++) {
      const t = (total / fps) * (i / n);
      const sp = document.createElement('span');
      sp.style.left = `${(i / n) * 100}%`;
      sp.textContent = `${String(Math.floor(t / 60)).padStart(2,'0')}:${String(Math.round(t % 60)).padStart(2,'0')}`;
      box.appendChild(sp);
    }
  }
  function renderV49Tracks() {
    const box = $('#vTracks'); if (!box) return;
    box.innerHTML = '';
    if (!vTracksOn || !state.doc) { box.hidden = true; return; }
    box.hidden = false;
    const total = vTotal();
    const tracks = [['t_voice','配音','voice'],['t_music','音乐','music'],['t_sfx','音效','sfx'],['t_sub','字幕','sub']];
    for (const [track,label,cls] of tracks) {
      const items = (state.doc.items ?? []).filter((i) => i.track === track && i.type !== 'caption' || (track === 't_sub' && i.type === 'caption'));
      if (!items.length) continue;
      const row = document.createElement('div'); row.className = 'v-track';
      const vl = document.createElement('span'); vl.className = 'vl'; vl.textContent = label;
      const vc = document.createElement('span'); vc.className = 'vc';
      for (const it of items) {
        const b = document.createElement('span'); b.className = `vi ${cls}`;
        b.style.left = `${((it.from || 0) / total) * 100}%`;
        b.style.width = `${Math.max(1.5, ((it.durationInFrames || 0) / total) * 100)}%`;
        b.title = `${label} · ${(it.durationInFrames / (state.doc.project.fps || 30)).toFixed(2)}s`;
        b.addEventListener('click', (e) => { e.stopPropagation(); seek(it.from || 0); });
        vc.appendChild(b);
      }
      row.append(vl, vc); box.appendChild(row);
    }
    if (!box.children.length) box.innerHTML = '<div class="v-empty">暂无音轨</div>';
  }
  function updateVPh() {
    const ph = $('#vPh'); if (!ph) return;
    const total = vTotal();
    ph.style.left = `${Math.max(0, Math.min(1, (state.playhead || 0) / total)) * 100}%`;
  }
  function drawVAll() { drawV49Wave(); renderV49Ruler(); renderV49Tracks(); updateVPh(); }

  let transTarget = null;
  function hideTransPop() { const p = $('#vTransPop'); if (p) p.hidden = true; transTarget = null; }
  function openTransPop(anchorEl, nextShot) {
    if (!nextShot) return;
    transTarget = nextShot;
    const pop = $('#vTransPop');
    if (!pop) return;
    const sel = $('#vTransType'); sel.innerHTML = '';
    for (const t of TRANSITIONS) {
      const o = document.createElement('option'); o.value = t; o.textContent = t; sel.appendChild(o);
    }
    sel.value = nextShot.transitionIn?.type ?? 'none';
    $('#vTransDur').value = nextShot.transitionIn?.dur ?? 0.4;
    const r = anchorEl.getBoundingClientRect();
    pop.hidden = false;
    const w = 190;
    pop.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, r.left - w / 2))}px`;
    pop.style.top = `${Math.min(window.innerHeight - 150, r.bottom + 6)}px`;
  }

  const LOOK_PRESETS = {
    clean: { exposure: 0.06, contrast: 1.04, saturation: 1.02 },
    cinematic: { exposure: -0.10, contrast: 1.14, saturation: 0.82 },
    warm: { exposure: 0.04, contrast: 1.06, saturation: 1.10 },
    cool: { exposure: -0.02, contrast: 1.08, saturation: 0.92 },
    film: { exposure: -0.06, contrast: 1.20, saturation: 0.72 },
  };
  const LOOK_TINT = { clean: 'saturate(1.02)', cinematic: 'sepia(0.12) contrast(1.04)', warm: 'sepia(0.18) saturate(1.06)', cool: 'hue-rotate(8deg) saturate(0.95)', film: 'sepia(0.2) contrast(1.06) saturate(0.85)' };
  function lookCss(look) {
    if (!look) return '';
    const parts = [];
    const ev = Number(look.exposure ?? 0); if (Math.abs(ev) > 1e-6) parts.push(`brightness(${(2 ** ev).toFixed(3)})`);
    const c = Number(look.contrast ?? 1); if (Math.abs(c - 1) > 1e-6) parts.push(`contrast(${c.toFixed(3)})`);
    const sat = Number(look.saturation ?? 1); if (Math.abs(sat - 1) > 1e-6) parts.push(`saturate(${sat.toFixed(3)})`);
    const tint = LOOK_TINT[look.lut]; if (tint) parts.push(tint);
    return parts.join(' ');
  }
  const MOTIONS = { none: [1, 1], push: [1, 1.04], pull: [1.04, 1], slow: [1, 1.08] };
  async function applyMotion(all) {
    const mode = document.querySelector('#vMotion')?.value || 'none';
    const [zoomFrom, zoomTo] = MOTIONS[mode] ?? MOTIONS.none;
    const targets = all
      ? state.doc.items.filter((i) => i.type === 'composite' && (i.kind === 'talking' || i.kind === 'broll'))
      : (state.selected && (state.selected.kind === 'talking' || state.selected.kind === 'broll') ? [state.selected] : []);
    if (!targets.length) return toast('先选 talking / broll 镜');
    const ops = targets.map((it) => ({ op: 'set', path: `/items/${state.doc.items.indexOf(it)}/params`, value: { ...(it.params ?? {}), zoomFrom, zoomTo } }));
    await vPatch(ops);
    document.querySelector('#vMotionStatus').textContent = `已应用 ${targets.length} 镜`;
  }
  document.querySelector('#vMotionCurrent')?.addEventListener('click', () => applyMotion(false));
  document.querySelector('#vMotionAll')?.addEventListener('click', () => applyMotion(true));

  document.querySelector('#silenceCutBtn')?.addEventListener('click', async () => {
    if (!confirm('将删除检测到的静音并重排时间轴，是否继续？')) return;
    const btn = document.querySelector('#silenceCutBtn'); if (btn) { btn.disabled = true; btn.textContent = '重排中…'; }
    try {
      const r = await fetch(`/api/doc/${state.id}/remove-silence`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ thresholdDb: -25, minDuration: 0.2 }) });
      const b = await r.json(); if (!r.ok) throw new Error(b.error || `HTTP ${r.status}`);
      await loadDoc(state.id); toast(b.removedSec ? `已去气口 ${Number(b.removedSec).toFixed(1)}s / ${b.changed} 段` : '没有可切除静音');
    } catch (e) { toast(`去气口失败：${e.message}`); }
    finally { if (btn) { btn.disabled = false; btn.textContent = '去气口'; } }
  });

  document.querySelector('#silenceBtn')?.addEventListener('click', async () => {
    const btn = document.querySelector('#silenceBtn'); if (btn) { btn.disabled = true; btn.textContent = '检测中…'; }
    try {
      const r = await fetch(`/api/doc/${state.id}/silence-plan`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const b = await r.json(); if (!r.ok) throw new Error(b.error || `HTTP ${r.status}`);
      const s = b.summary ?? {};
      toast(`气口 ${s.count ?? 0} 段 / ${Number(s.total ?? 0).toFixed(1)}s（最长 ${Number(s.longest ?? 0).toFixed(2)}s）`);
    } catch (e) { toast(`气口检测失败：${e.message}`); }
    finally { if (btn) { btn.disabled = false; btn.textContent = '气口检测'; } }
  });

  document.querySelector('#capNormBtn')?.addEventListener('click', async () => {
    const btn = document.querySelector('#capNormBtn'); if (btn) { btn.disabled = true; btn.textContent = '切字幕中…'; }
    try {
      const r = await fetch(`/api/doc/${state.id}/normalize-captions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ maxChars: 12 }) });
      const b = await r.json(); if (!r.ok) throw new Error(b.error || `HTTP ${r.status}`);
      await loadDoc(state.id); toast(`字幕已单行化：${b.changed} 句 / ${b.cues} 行`);
    } catch (e) { toast(`字幕单行化失败：${e.message}`); }
    finally { if (btn) { btn.disabled = false; btn.textContent = '字幕单行化'; } }
  });

  document.querySelector('#autoTransitionBtn')?.addEventListener('click', async () => {
    const btn = document.querySelector('#autoTransitionBtn'); if (btn) { btn.disabled = true; btn.textContent = '转场中…'; }
    try {
      const r = await fetch(`/api/doc/${state.id}/auto-transition`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ style: 'soft', max: 8 }) });
      const b = await r.json(); if (!r.ok) throw new Error(b.error || `HTTP ${r.status}`);
      await loadDoc(state.id); toast(`已加 ${b.proposals?.length ?? 0} 个自动转场`);
    } catch (e) { toast(`自动转场失败：${e.message}`); }
    finally { if (btn) { btn.disabled = false; btn.textContent = '自动转场'; } }
  });

  document.querySelector('#bgmDuckBtn')?.addEventListener('click', async () => {
    const btn = document.querySelector('#bgmDuckBtn'); if (btn) { btn.disabled = true; btn.textContent = '避让中…'; }
    try {
      const r = await fetch(`/api/doc/${state.id}/bgm-duck`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ low: 0.04, high: 0.1 }) });
      const b = await r.json(); if (!r.ok) throw new Error(b.error || `HTTP ${r.status}`);
      await loadDoc(state.id); toast(`BGM 已分段避让：${b.segments} 段`);
    } catch (e) { toast(`避让失败：${e.message}`); }
    finally { if (btn) { btn.disabled = false; btn.textContent = '人声避让'; } }
  });

  document.querySelector('#autoAudioBtn')?.addEventListener('click', async () => {
    const btn = document.querySelector('#autoAudioBtn'); if (btn) { btn.disabled = true; btn.textContent = '编排中…'; }
    try {
      const r = await fetch(`/api/doc/${state.id}/auto-audio`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ volume: 0.1 }) });
      const b = await r.json(); if (!r.ok) throw new Error(b.error || `HTTP ${r.status}`);
      await loadDoc(state.id); toast(`已自动配乐：${b.title}，${b.cuts} 个切点音效`);
    } catch (e) { toast(`自动音频失败：${e.message}`); }
    finally { if (btn) { btn.disabled = false; btn.textContent = '自动音频编排'; } }
  });

  document.querySelector('#vCardFontApply')?.addEventListener('click', async () => {
    const s = state.selected;
    if (!s || s.type !== 'composite' || s.kind === 'talking') return toast('先选一张卡片镜');
    const font = document.querySelector('#vCardFont')?.value;
    if (!font) return;
    const idx = state.doc.items.findIndex((i) => i.id === s.id);
    const fontScale = Number(document.querySelector('#vCardScale')?.value || 1);
    const fontWeight = Number(document.querySelector('#vCardWeight')?.value || 0);
    const color = document.querySelector('#vCardColor')?.value || '';
    const offsetX = Number(document.querySelector('#vCardX')?.value ?? 0);
    const offsetY = Number(document.querySelector('#vCardY')?.value ?? 0);
    const align = document.querySelector('#vCardAlign')?.value || '';
    const params = { ...(s.params ?? {}), font, fontScale, offsetX, offsetY };
    if (fontWeight) params.fontWeight = fontWeight; else delete params.fontWeight;
    if (color) params.color = color;
    if (align) params.align = align; else delete params.align;
    await vPatch([{ op: 'set', path: `/items/${idx}/params`, value: params }]);
    document.querySelector('#vCardFontStatus').textContent = `已应用：${font} / ×${fontScale}`;
  });

  function maskCss(mask) {
    if (!mask) return null;
    const { shape = 'rect', x = 0, y = 0, w = 1, h = 1, featherPct = 0, invert = false } = mask;
    const f = Math.max(0, Math.min(0.5, Number(featherPct) || 0));
    const cx = (x + w / 2) * 100, cy = (y + h / 2) * 100;
    if (!f && !invert) {
      return { clipPath: shape === 'ellipse' ? `ellipse(${w * 50}% ${h * 50}% at ${cx}% ${cy}%)` : `inset(${y * 100}% ${(1 - x - w) * 100}% ${(1 - y - h) * 100}% ${x * 100}%)` };
    }
    if (shape === 'ellipse') {
      const g = invert ? `radial-gradient(ellipse ${w * 50}% ${h * 50}% at ${cx}% ${cy}%, transparent ${(1 - f) * 100}%, #000 100%)` : `radial-gradient(ellipse ${w * 50}% ${h * 50}% at ${cx}% ${cy}%, #000 ${(1 - f) * 100}%, transparent 100%)`;
      return { maskImage: g, WebkitMaskImage: g, maskRepeat: 'no-repeat', WebkitMaskRepeat: 'no-repeat' };
    }
    return { clipPath: `inset(${y * 100}% ${(1 - x - w) * 100}% ${(1 - y - h) * 100}% ${x * 100}%)` };
  }
  function applyLookPreview() {
    const look = state.selected?.filter ?? state.doc?.project?.look;
    const f = lookCss(look);
    for (const sel of ['#realFrame', '#bg']) { const el = document.querySelector(sel); if (el) el.style.filter = f; }
    const m = maskCss(state.selected?.mask);
    for (const sel of ['#realFrame', '#bg']) {
      const el = document.querySelector(sel); if (!el) continue;
      el.style.clipPath = m?.clipPath || ''; el.style.maskImage = m?.maskImage || ''; el.style.webkitMaskImage = m?.WebkitMaskImage || '';
    }
  }
  function syncLook() {
    const look = state.doc?.project?.look ?? {};
    const setv = (id, v) => { const el = document.querySelector(id); if (el) el.value = v; };
    setv('#vLookExp', Number(look.exposure ?? 0)); setv('#vLookContrast', Number(look.contrast ?? 1)); setv('#vLookSat', Number(look.saturation ?? 1)); setv('#vLookPreset', look.lut ?? '');
    const m = state.selected?.mask ?? {};
    const setm = (id, v) => { const el = document.querySelector(id); if (el) el.value = v; };
    setm('#vMaskX', Number(m.x ?? 0)); setm('#vMaskY', Number(m.y ?? 0)); setm('#vMaskW', Number(m.w ?? 1)); setm('#vMaskH', Number(m.h ?? 1)); setm('#vMaskFeather', Number(m.featherPct ?? 0));
    const shape = document.querySelector('#vMaskShape'); if (shape) shape.value = m.shape ?? 'rect';
    const inv = document.querySelector('#vMaskInvert'); if (inv) inv.checked = !!m.invert;
    const hint = document.querySelector('#lookHint'); if (hint) hint.textContent = state.doc?.project?.look ? '全片素材镜生效' : '未设置全片 Look';
    const mh = document.querySelector('#vMaskHint'); if (mh) mh.textContent = state.selected ? (state.selected.mask ? '当前镜已设置' : '仅当前镜') : '先选镜头';
    applyLookPreview();
  }
  async function vPatch(ops) {
    const r = await fetch(`/api/doc/${state.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ baseVersion: state.version, ops }) });
    const b = await r.json().catch(() => ({}));
    if (r.status === 409) { await loadDoc(state.id); return; }
    if (!r.ok) { toast(b.error || `HTTP ${r.status}`); return; }
    await loadDoc(state.id);
  }


  function syncCaptionStyle() {
    const s = state.selected; const cap = s ? (state.doc?.items ?? []).find((i) => i.type === 'caption' && i.from === s.from) : null;
    const st = cap?.cues?.[0]?.style ?? {};
    const font = document.querySelector('#vFont'); if (font) font.value = st.font ?? 'CnBlack';
    const size = Number(st.sizePct ?? 0.095);
    const sp = document.querySelector('#vSizePct'); if (sp) sp.value = String(size);
    const wt = document.querySelector('#vWeight'); if (wt) wt.value = String(st.fontWeight ?? 700);
    const co = document.querySelector('#vColor'); if (co) co.value = st.color ?? '#FFFFFF';
  }
  async function applyCueStyle(patch) {
    const s = state.selected; if (!s) return toast('先选一个镜头');
    const items = state.doc.items;
    const capIdx = items.findIndex((i) => i.type === 'caption' && i.from === s.from);
    if (capIdx < 0) return toast('这个镜头没有字幕');
    const cur = items[capIdx].cues?.[0]?.style ?? {};
    await vPatch([{ op: 'set', path: `/items/${capIdx}/cues/0/style`, value: { ...cur, ...patch } }]);
  }


  const escHud = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function syncHud() {
    const h = state.doc?.project?.hud ?? {};
    const on = !!h.on;
    const set = (id, v, prop = 'value') => { const el = document.querySelector(id); if (el) el[prop] = v; };
    set('#vHudOn', on, 'checked'); set('#vHudBrand', h.brand ?? 'MAICut'); set('#vHudAuthor', h.author ?? 'Martin');
    set('#vHudChapter', h.chapter ?? ''); set('#vHudTag', h.tag ?? ''); set('#vHudProgress', h.progress !== false, 'checked');
    const el = document.querySelector('#previewHud');
    if (!el) return;
    if (!on) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    const total = vTotal(); const pct = Math.max(0, Math.min(100, ((state.playhead || 0) / total) * 100));
    el.innerHTML = `<div class="ph-tl">${h.brand ? `<div>${escHud(h.brand)}</div>` : ''}${h.chapter ? `<div>// ${escHud(h.chapter)}</div>` : ''}</div><div class="ph-tr">${h.author ? `<div>${escHud(h.author)}</div>` : ''}<div>MOTION</div></div><div class="ph-bl">TC 00:00:00:00</div>${h.tag ? `<div class="ph-br">${escHud(h.tag)}</div>` : ''}${h.progress !== false ? `<div class="ph-bar" style="width:${pct}%"></div>` : ''}`;
  }
  async function applyDataShot(type) {
    const s = state.selected; if (!s) return;
    const rows = (document.querySelector('#vDataRows')?.value ?? '').split('\n').map((line) => {
      const m = line.trim().match(/^(.+?)\s+(-?\d+(?:\.\d+)?)\s*(.*)$/);
      return m ? { label: m[1].trim(), value: Number(m[2]), unit: m[3].trim() } : null;
    }).filter(Boolean);
    if (rows.length < 2) { document.querySelector('#vDataStatus').textContent = '至少填两行：标签 数值 单位'; return; }
    try {
      const r = await fetch(`/api/doc/${state.id}/data-shot`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ shotId: s.id, type, title: document.querySelector('#vDataTitle')?.value.trim() || '数据', rows }) });
      const b = await r.json(); if (!r.ok) throw new Error(b.error || `HTTP ${r.status}`);
      await loadDoc(state.id); toast(type === 'chart' ? '已设为图表' : '已设为数据卡');
    } catch (e) { document.querySelector('#vDataStatus').textContent = `失败：${e.message}`; }
  }
  document.querySelector('#vDataChart')?.addEventListener('click', () => applyDataShot('chart'));
  document.querySelector('#vDataCard')?.addEventListener('click', () => applyDataShot('datacard'));

  document.querySelector('#vPlanShots')?.addEventListener('click', async () => {
    const st = document.querySelector('#vPlanStatus');
    if (st) st.textContent = '排镜中…';
    try {
      const r = await fetch(`/api/doc/${state.id}/plan-shots`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) });
      const b = await r.json();
      if (!r.ok) throw new Error(b.error || `HTTP ${r.status}`);
      if (!b.changes?.length) { if (st) st.textContent = '没有命中规则'; return; }
      await loadDoc(state.id);
      toast(`已排 ${b.changes.length} 镜：${b.changes.map((x) => x.kind).join(' / ')}`);
    } catch (e) { if (st) st.textContent = `失败：${e.message}`; }
  });

  const CARD_KINDS = ['bigword', 'title', 'slide', 'stat', 'compare', 'datacard', 'reveal', 'timeline', 'kinetic', 'bignews'];
  function syncCardMotion() {
    const motion = document.querySelector('#vCardMotion');
    const layout = document.querySelector('#vCardLayout');
    const s = state.selected;
    const isCard = s && CARD_KINDS.includes(s.kind);
    if (motion) { motion.disabled = !isCard; motion.value = String(s?.card?.motion ?? 'fade_up'); }
    if (layout) {
      layout.disabled = !isCard;
      const model = s ? previewCardModel(s) : null;
      layout.value = String(s?.card?.layout ?? model?.layout ?? 'big_dark');
    }
  }
  async function applyCardLayout(layout) {
    const s = state.selected; if (!s || !CARD_KINDS.includes(s.kind)) return;
    const idx = state.doc.items.findIndex((i) => i.id === s.id); if (idx < 0) return;
    const model = previewCardModel(s) ?? {};
    await vPatch([{ op: 'set', path: `/items/${idx}/card`, value: { ...model, layout, motion: s.card?.motion ?? 'fade_up' } }]);
  }
  async function applyCardMotion(motion) {
    const s = state.selected; if (!s || !CARD_KINDS.includes(s.kind)) return;
    const idx = state.doc.items.findIndex((i) => i.id === s.id); if (idx < 0) return;
    const model = previewCardModel(s) ?? {};
    const layout = s.card?.layout ?? model.layout ?? 'big_dark';
    await vPatch([{ op: 'set', path: `/items/${idx}/card`, value: { ...model, ...(s.card ?? {}), layout, motion } }]);
  }

  let pendingBroll = null;
  let pendingBrollMode = '';
  async function applyBrollCandidate(c, btn, mode = '') {
    if (!pendingBroll && c) pendingBroll = c;
    try {
      if (btn) { btn.disabled = true; btn.textContent = '插入中…'; }
      const ar = await fetch(`/api/doc/${state.id}/broll/apply`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ shotId: state.selected.id, candidateId: c.id, mode: mode || pendingBrollMode }) });
      const ab = await ar.json();
      if (!ar.ok) throw new Error(ab.error || `HTTP ${ar.status}`);
      document.querySelector('#brollModal').hidden = true;
      await loadDoc(state.id);
      toast(ab.mode === 'pip' ? '已转为画中画' : ab.mode === 'still' ? '已转为静图推拉' : ab.mode === 'cutaway' ? '已插入 B-roll 切镜' : 'B-roll 已插入背景层');
      pendingBroll = null; pendingBrollMode = '';
    } catch (e) {
      toast(`插入失败：${e.message}`);
      if (btn) { btn.disabled = false; btn.textContent = '用这个'; }
    }
  }
  async function previewBrollComposite(c, mode = '') {
    pendingBroll = c; pendingBrollMode = mode;
    const m = document.querySelector('#brollModal'); const body = document.querySelector('#brollModalBody');
    const st = document.querySelector('#brollModalStatus'); const apply = document.querySelector('#brollModalApply');
    body.innerHTML = '<div class="hint" style="padding:20px">生成合成帧…</div>'; st.textContent = ''; apply.disabled = true; m.hidden = false;
    try {
      const r = await fetch(`/api/doc/${state.id}/broll/preview`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ shotId: state.selected.id, candidateId: c.id, mode: mode || pendingBrollMode }) });
      if (!r.ok) { const b = await r.json().catch(() => ({})); throw new Error(b.error || `HTTP ${r.status}`); }
      const blob = await r.blob(); const url = URL.createObjectURL(blob);
      body.innerHTML = `<img src="${url}" alt="">`; apply.disabled = false; st.textContent = mode === 'pip' ? '确认后转为画中画' : mode === 'still' ? '确认后转为静图推拉' : '确认后写入';
    } catch (e) {
      const errBox = document.createElement('div'); errBox.className = 'hint'; errBox.style.padding = '20px'; errBox.textContent = `预览失败：${e.message}`; body.replaceChildren(errBox); st.textContent = '';
    }
  }
  document.querySelector('#brollModalClose')?.addEventListener('click', () => { document.querySelector('#brollModal').hidden = true; pendingBroll = null; pendingBrollMode = ''; });
  document.querySelector('#brollModalCancel')?.addEventListener('click', () => { document.querySelector('#brollModal').hidden = true; pendingBroll = null; pendingBrollMode = ''; });
  document.querySelector('#brollModalApply')?.addEventListener('click', () => { if (pendingBroll) applyBrollCandidate(pendingBroll, null, pendingBrollMode); });

  let autoProposals = [];
  async function findAutoBroll() {
    const st = document.querySelector('#vAutoBrollStatus'); const box = document.querySelector('#vAutoBrollList');
    if (st) st.textContent = '分析切点…'; if (box) box.innerHTML = '';
    try {
      const r = await fetch(`/api/doc/${state.id}/auto-broll-plan`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const b = await r.json(); if (!r.ok) throw new Error(b.error || `HTTP ${r.status}`);
      autoProposals = b.proposals ?? [];
      if (st) st.textContent = autoProposals.length ? `${autoProposals.length} 个切点建议` : '没有足够确定的切点';
      for (const p of autoProposals) {
        const row = document.createElement('label'); row.className = 'broll-cand';
        const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = p.confidence !== 'low';
        const vid = document.createElement('video'); vid.className = 'bc-vid'; vid.src = p.preview; vid.poster = p.thumb; vid.muted = true; vid.playsInline = true; vid.controls = true; vid.preload = 'metadata';
        const main = document.createElement('div'); main.className = 'bc-main';
        const b1 = document.createElement('b'); b1.textContent = `${p.confidence === 'high' ? '高' : p.confidence === 'medium' ? '中' : '低'} · ${(p.topics ?? []).slice(0, 3).join(' / ')}`;
        const sm = document.createElement('small'); sm.textContent = p.text.slice(0, 28);
        main.append(b1, sm); row.append(cb, vid, main); row.dataset.shot = p.shotId; row.dataset.cand = p.candidateId; box?.appendChild(row);
      }
      if (autoProposals.length && box) {
        const btn = document.createElement('button'); btn.className = 'btn pri sm'; btn.textContent = '应用选中切点';
        btn.onclick = async () => {
          const selected = [...box.querySelectorAll('label.broll-cand')].filter((el) => el.querySelector('input')?.checked).map((el) => ({ shotId: el.dataset.shot, candidateId: el.dataset.cand }));
          if (!selected.length) return;
          btn.disabled = true; btn.textContent = '写入中…';
          try {
            const ar = await fetch(`/api/doc/${state.id}/auto-broll-apply`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ proposals: selected }) });
            const ab = await ar.json(); if (!ar.ok) throw new Error(ab.error || `HTTP ${ar.status}`);
            await loadDoc(state.id); toast(`已应用 ${ab.applied} 个 B-roll 切点`);
          } catch (e) { toast(`应用失败：${e.message}`); btn.disabled = false; btn.textContent = '应用选中切点'; }
        };
        box.appendChild(btn);
      }
    } catch (e) { if (st) st.textContent = `失败：${e.message}`; }
  }
  document.querySelector('#vAutoBrollPlan')?.addEventListener('click', findAutoBroll);

  async function findBrollCandidates() {
    const s = state.selected;
    if (!s) return;
    const st = document.querySelector('#vBrollStatus'); const box = document.querySelector('#vBrollList');
    if (st) st.textContent = '匹配中…';
    if (box) box.innerHTML = '';
    try {
      const r = await fetch(`/api/doc/${state.id}/broll/candidates`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ shotId: s.id, query: document.querySelector('#vBrollQuery')?.value.trim() || '' }) });
      const b = await r.json();
      if (!r.ok) throw new Error(b.error || `HTTP ${r.status}`);
      const cs = b.candidates ?? [];
      const conf = b.confidence === 'high' ? '高' : b.confidence === 'medium' ? '中' : '低';
      if (st) st.textContent = cs.length ? `${cs.length} 个候选 · 置信度${conf}` : '没有足够确定的候选';
      for (const c of cs) {
        const row = document.createElement('div'); row.className = 'broll-cand';
        const vid = document.createElement('video'); vid.className = 'bc-vid'; vid.src = c.preview; vid.poster = c.thumb; vid.controls = true; vid.muted = true; vid.playsInline = true; vid.preload = 'metadata';
        const main = document.createElement('div'); main.className = 'bc-main';
        const b1 = document.createElement('b'); b1.textContent = (c.topics ?? []).slice(0, 3).join(' / ');
        const sm = document.createElement('small'); sm.textContent = `${c.description || c.id}${b.confidence === 'low' ? ' · 匹配偏弱' : ''}`;
        const btn = document.createElement('button'); btn.className = 'btn pri sm'; btn.textContent = '用这个';
        btn.onclick = () => applyBrollCandidate(c, btn);
        const pv = document.createElement('button'); pv.className = 'btn gh sm'; pv.textContent = '合成预览';
        pv.onclick = () => previewBrollComposite(c);
        const pip = document.createElement('button'); pip.className = 'btn gh sm'; pip.textContent = '画中画';
        pip.onclick = () => previewBrollComposite(c, 'pip');
        const still = document.createElement('button'); still.className = 'btn gh sm'; still.textContent = '静图';
        still.onclick = () => previewBrollComposite(c, 'still');
        main.append(b1, sm); row.append(vid, main, pv, pip, still, btn); box?.appendChild(row);
      }
    } catch (e) {
      if (st) st.textContent = `失败：${e.message}`;
    }
  }
  document.querySelector('#vBrollFind')?.addEventListener('click', findBrollCandidates);

  function syncV49() {
    if (!state.doc) return;
    const list = shots();
    const s = state.selected;
    const q = state.doc.project;
    if ($('#meta')) $('#meta').textContent = `${q.width}×${q.height} · ${q.fps}fps · ${list.length} 镜`;
    const idx = s ? list.indexOf(s) + 1 : 0;
    $('#sbmut').textContent = s ? `第 ${idx} 镜 · ${q.aspect || '9:16'} · ${q.height}p` : '未选中镜头';
    if ($('#sbmut') && s) $('#sbmut').innerHTML = `第 ${idx} 镜 · ${q.aspect || '9:16'} · ${q.height}p <span id="previewHint"></span>`;
    $('#shotMeta').textContent = s ? `第 ${idx} 镜 · ${capText(s) || KIND_LABEL[s.kind] || s.kind} · ${(s.durationInFrames / q.fps).toFixed(2)}s` : '';
    loadV49Wave();
    syncLook();
    syncCaptionStyle();
    syncHud();
    syncCardMotion();
    const cv = document.querySelector('.cv');
    if (cv) cv.style.aspectRatio = `${q.width}/${q.height}`;
    if (!s) return;

    // 素材
    const mat = s.params?.src || s.params?.sourceAssetId || '';
    const materialKind = s.kind === 'talking' || s.kind === 'pip' || s.kind === 'broll';
    const pick = $('#vMatPick');
    if (pick) { pick.style.display = materialKind ? 'inline-flex' : 'none'; pick.href = `/materials.html?pick=1&doc=${encodeURIComponent(state.id)}&shot=${encodeURIComponent(s.id)}`; }
    $('#vMat').textContent = mat ? String(mat).split('/').pop() : (s.kind === 'talking' ? '口播原片' : '卡片内容');
    const mt = $('#vMatThumb');
    if (mt) { mt.style.display = 'block'; mt.src = `/api/doc/${state.id}/thumb?t=${state.version}`; }

    // 镜型
    const k = $('#vKind');
    if (k.dataset.kind !== s.kind) {
      k.innerHTML = '';
      for (const kind of KINDS) {
        const o = document.createElement('option');
        o.value = kind; o.textContent = `${KIND_LABEL[kind] || kind} · ${kind}`;
        k.appendChild(o);
      }
      k.dataset.kind = s.kind;
    }
    k.value = s.kind;
    $('#vKindHint').textContent = `只改这一镜 · 当前 ${KIND_LABEL[s.kind] || s.kind}`;

    // 字幕文案
    const cap = captionAt(s);
    $('#vSub').value = cap ? (cap.cues?.[0]?.text ?? '') : (s.params?.lines?.[0]?.text ?? s.params?.title ?? '');
    $('#vSub').placeholder = cap ? '修改这一句字幕' : '选中口播镜后可改字幕';

    // cues
    const cues = $('#vCues');
    cues.innerHTML = '';
    if (cap?.cues?.length) {
      for (const c of cap.cues) {
        const row = document.createElement('div');
        row.className = 'cue';
        const t = document.createElement('b');
        t.textContent = `${fmtTime(c.from)} – ${fmtTime(c.to)}`;
        const tx = document.createElement('span');
        tx.textContent = c.text;
        row.append(t, tx); cues.appendChild(row);
      }
      $('#vCueMut').textContent = `按语音逐句对齐 · 已对齐 ${cap.cues.length} 句 · ${cap.cues.length} 条 cue`;
    } else {
      $('#vCueMut').textContent = '这个镜头没有字幕 cue';
    }
    renderV49Timeline();
  }

  // app.js 的渲染/选择后同步到 v49 界面
  const _renderShots = renderShots;
  renderShots = function(){ _renderShots(); syncV49(); };
  const _selectShot = selectShot;
  selectShot = function(...args){ const r = _selectShot(...args); syncV49(); return r; };

  // 控件
  $('#vKind')?.addEventListener('change', (e) => {
    const s = state.selected;
    if (!s) return;
    timelineCmd('set-kind', { itemId: s.id, kind: e.target.value }, { requireSelection: false });
  });
  $('#vSub')?.addEventListener('change', (e) => {
    const s = state.selected;
    if (!s) return;
    if (s.kind === 'talking' || s.kind === 'pip') {
      timelineCmd('update-transcript-text', { shotId: s.id, text: e.target.value }, { requireSelection: false });
    } else {
      editCard(s, e.target.value);
    }
  });
  async function applyPendingPick() {
    const Qp = new URLSearchParams(location.search);
    const url = Qp.get('pickAsset'); const shotId = Qp.get('shot');
    if (!url || !state.doc) return;
    history.replaceState(null, '', `?doc=${encodeURIComponent(state.id)}`);
    const s = shots().find((x) => x.id === shotId);
    if (!s) return;
    if (!(s.kind === 'talking' || s.kind === 'pip' || s.kind === 'broll')) { toast('这个镜型暂不支持替换素材'); return; }
    await saveParams(s, 'src', decodeURIComponent(url));
    selectShot(s);
    toast('已替换当前镜素材');
  }
  setTimeout(applyPendingPick, 900);

  let prefs = {};
  try { prefs = JSON.parse(localStorage.getItem('maicut.prefs') || '{}'); } catch {}
  if (prefs.quality) { const q = $('#renderQuality'); if (q) q.value = prefs.quality; }
  if (prefs.zoom) { vZoom = Math.max(0.75, Math.min(3, Number(prefs.zoom) || 1)); }
  $('#vLookPreset')?.addEventListener('change', () => {
    const name = $('#vLookPreset').value; const p = LOOK_PRESETS[name];
    if (!p) return;
    $('#vLookExp').value = String(p.exposure); $('#vLookContrast').value = String(p.contrast); $('#vLookSat').value = String(p.saturation);
    $('#vLookStatus').textContent = `预设：${name}（未应用）`;
  });
  $('#vLookApply')?.addEventListener('click', async () => {
    const preset = $('#vLookPreset').value;
    const look = { exposure: Number($('#vLookExp').value), contrast: Number($('#vLookContrast').value), saturation: Number($('#vLookSat').value), ...(preset ? { lut: preset } : {}) };
    const same = !preset && look.exposure === 0 && look.contrast === 1 && look.saturation === 1;
    const has = !!state.doc?.project?.look;
    await vPatch(same ? (has ? [{ op: 'remove', path: '/project/look' }] : []) : [{ op: 'set', path: '/project/look', value: look }]);
    $('#vLookStatus').textContent = same ? '已清除' : '已应用';
  });
  $('#vLookReset')?.addEventListener('click', () => { syncLook(); $('#vLookStatus').textContent = '未保存'; });
  $('#vMaskApply')?.addEventListener('click', async () => {
    const s = state.selected; if (!s) return toast('先选一个镜头');
    const idx = state.doc.items.findIndex((i) => i.id === s.id); if (idx < 0) return;
    const mask = { shape: $('#vMaskShape').value, x: Number($('#vMaskX').value), y: Number($('#vMaskY').value), w: Number($('#vMaskW').value), h: Number($('#vMaskH').value), featherPct: Number($('#vMaskFeather').value), invert: $('#vMaskInvert').checked };
    await vPatch([{ op: 'set', path: `/items/${idx}/mask`, value: mask }]);
    $('#vMaskStatus').textContent = '已应用';
  });
  $('#vMaskClear')?.addEventListener('click', async () => {
    const s = state.selected; if (!s?.mask) return;
    const idx = state.doc.items.findIndex((i) => i.id === s.id);
    await vPatch([{ op: 'remove', path: `/items/${idx}/mask` }]);
    $('#vMaskStatus').textContent = '已清除';
  });

  $('#vHudApply')?.addEventListener('click', async () => {
    const hud = { on: $('#vHudOn').checked, brand: $('#vHudBrand').value.trim(), author: $('#vHudAuthor').value.trim(), chapter: $('#vHudChapter').value.trim(), tag: $('#vHudTag').value.trim(), progress: $('#vHudProgress').checked };
    if (!hud.on) { if (state.doc?.project?.hud) await vPatch([{ op: 'remove', path: '/project/hud' }]); }
    else await vPatch([{ op: 'set', path: '/project/hud', value: hud }]);
    $('#vHudStatus').textContent = hud.on ? '已启用' : '已关闭';
  });
  $('#vHudClear')?.addEventListener('click', async () => {
    if (state.doc?.project?.hud) await vPatch([{ op: 'remove', path: '/project/hud' }]);
    $('#vHudStatus').textContent = '已关闭';
  });
  $('#vCardMotion')?.addEventListener('change', (e) => applyCardMotion(e.target.value));
  $('#vCardLayout')?.addEventListener('change', (e) => applyCardLayout(e.target.value));
  $('#vFont')?.addEventListener('change', (e) => applyCueStyle({ font: e.target.value }));
  $('#vSizePct')?.addEventListener('change', (e) => applyCueStyle({ sizePct: Number(e.target.value) }));
  $('#vWeight')?.addEventListener('change', (e) => applyCueStyle({ fontWeight: Number(e.target.value) }));
  $('#vColor')?.addEventListener('change', (e) => applyCueStyle({ color: e.target.value }));
  $$('.v-size').forEach((b) => b.addEventListener('click', () => { $$('.v-size').forEach((x) => x.classList.remove('on')); b.classList.add('on'); applyCueStyle({ sizePct: Number(b.dataset.size) }); }));

  let previewMode = false;
  $('#vPreview')?.addEventListener('click', () => {
    const q = $('#renderQuality'); if (q) q.value = '720p';
    previewMode = true;
    $('#renderBtn')?.click();
    setTimeout(() => { previewMode = false; if (q) q.value = '1080p'; }, 1200);
  });
  $('#renderBtn')?.addEventListener('click', (e) => {
    if (!state.id) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const q = previewMode ? '720p' : ($('#renderQuality')?.value === '720p' ? '720p' : '1080p');
    const nc = $('#noCap')?.checked ? '&nocap=1' : '';
    location.href = `/render.html?doc=${encodeURIComponent(state.id)}&quality=${q}${nc}`;
  }, true);
  $('#vNavAvatar')?.addEventListener('click', (e) => { e.preventDefault(); openDrawer(); $('#avatarAssetId')?.scrollIntoView({ block:'center' }); });
  $('#vOpenTools')?.addEventListener('click', () => openDrawer('tools'));
  $('#vOpenTools2')?.addEventListener('click', () => openDrawer('tools'));
  $('#vOpenList')?.addEventListener('click', () => openDrawer('list'));
  $('#vDrawerClose')?.addEventListener('click', closeDrawer);
  $('#vMask')?.addEventListener('click', closeDrawer);
  $('#vWaveWrap')?.addEventListener('click', (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * vTotal();
    seek(f);
    updateVPh();
  });
  $('#vTracksToggle')?.addEventListener('click', () => { vTracksOn = !vTracksOn; renderV49Tracks(); });
  $('#vTimelineMore')?.addEventListener('click', () => openDrawer('tools'));
  $('#newBtn')?.addEventListener('click', (e) => { e.preventDefault(); e.stopImmediatePropagation(); location.href = '/new.html'; }, true);
  $('#vBack')?.addEventListener('click', () => { location.href = '/'; });
  $$('.v-chip').forEach((b) => b.addEventListener('click', () => {
    const group = b.dataset.g;
    $$(`.v-chip[data-g="${group}"]`).forEach((x) => x.classList.remove('on'));
    b.classList.add('on');
    toast('字号/位置即将支持');
  }));
  $('#vTransCancel')?.addEventListener('click', hideTransPop);
  $('#vTransApply')?.addEventListener('click', async () => {
    if (!transTarget) return;
    const type = $('#vTransType').value;
    const dur = Number($('#vTransDur').value) || 0.4;
    hideTransPop();
    await timelineCmd('set-transition', { itemId: transTarget.id, type, dur }, { requireSelection: false });
  });
  document.addEventListener('pointerdown', (e) => {
    const pop = $('#vTransPop');
    if (pop && !pop.hidden && !pop.contains(e.target) && !e.target.closest('.tldot')) hideTransPop();
  });
  $('#vZoomOut')?.addEventListener('click', () => { vZoom = Math.max(0.75, vZoom - 0.25); $('#vZoomLabel').textContent = `${Math.round(vZoom * 100)}%`; $('#vTl').style.width = `${vZoom * 100}%`; });
  $('#vZoomIn')?.addEventListener('click', () => { vZoom = Math.min(3, vZoom + 0.25); $('#vZoomLabel').textContent = `${Math.round(vZoom * 100)}%`; $('#vTl').style.width = `${vZoom * 100}%`; });
  const _seek = seek;
  seek = function(f){ const r = _seek(f); updateVPh(); return r; };
  window.addEventListener('resize', () => { drawV49Wave(); });
  $$('.mttab[data-vtab]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.vtab)));

  // 初次进入 & 文档切换时同步
  const _loadDoc = loadDoc;
  loadDoc = async function(id){ const r = await _loadDoc(id); syncV49(); return r; };
  setTimeout(() => { syncV49(); if (state.selected && $('#realFrame')?.style.display === 'none') renderRealFrame(); }, 1200);
})();
