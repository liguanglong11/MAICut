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
  }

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
    const cv = document.querySelector('.cv');
    if (cv) cv.style.aspectRatio = `${q.width}/${q.height}`;
    if (!s) return;

    // 素材
    const mat = s.params?.src || s.params?.sourceAssetId || '';
    $('#vMat').textContent = mat ? String(mat).split('/').pop() : (s.kind === 'talking' ? '口播原片' : '卡片内容');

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
  let previewMode = false;
  $('#vPreview')?.addEventListener('click', () => {
    const q = $('#renderQuality'); if (q) q.value = '720p';
    previewMode = true;
    $('#renderBtn')?.click();
    setTimeout(() => { previewMode = false; if (q) q.value = '1080p'; }, 1200);
  });
  $('#renderBtn')?.addEventListener('click', () => {
    if (!previewMode) { const q = $('#renderQuality'); if (q) q.value = '1080p'; }
  }, true);
  $('#vMore')?.addEventListener('click', () => openDrawer());
  $('#vNavAvatar')?.addEventListener('click', (e) => { e.preventDefault(); openDrawer(); $('#avatarAssetId')?.scrollIntoView({ block:'center' }); });
  $('#vOpenTools')?.addEventListener('click', () => openDrawer('tools'));
  $('#vOpenTools2')?.addEventListener('click', () => openDrawer('tools'));
  $('#vOpenList')?.addEventListener('click', () => openDrawer('list'));
  $('#vDrawerClose')?.addEventListener('click', closeDrawer);
  $('#vMask')?.addEventListener('click', closeDrawer);
  $$('.mttab[data-vtab]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.vtab)));

  // 初次进入 & 文档切换时同步
  const _loadDoc = loadDoc;
  loadDoc = async function(id){ const r = await _loadDoc(id); syncV49(); return r; };
  setTimeout(() => { syncV49(); if (state.selected && $('#realFrame')?.style.display === 'none') renderRealFrame(); }, 1200);
})();
