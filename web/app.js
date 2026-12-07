/* MAICut 分镜台（v1）：直接吃 document，不引入第二套模型 */
'use strict';

const Q0 = new URLSearchParams(location.search);

const TRANSITIONS = ['none','fade','slideUp','slideDown','slideLeft','slideRight','wipeLeft','wipeRight','wipeUp','wipeDown','flip','clockWipe','iris','zoomIn','zoomOut','zoomBlur','glitch','pixelize','circleWipe','pinwheel','burn','ripple','bookFlip','crossWarp','swap'];

const KINDS = ['bigword','title','kinetic','bignews','reveal','slide','timeline','datacard','chart','stat','formula','compare','diagram','fontspec','wavespec','rhythm','still_kenburns','talking','pip','broll'];

const state = { docs: [], id: null, version: 0, doc: null, selected: null, selectedIds: new Set(), anchorId: null, jobTimer: null, rendering: false, playhead: 0, playing: false, raf: null, lastTs: 0, zoom: 1, peaks: null, selectedAudio: null, avatarTimer: null, enhanceTimer: null, enhanceJobId: null, chat: { messages: [], pending: null } };

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 2200);
}

async function api(path, opts) {
  const r = await fetch(path, opts);
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, body: j };
}

const shots = () => (state.doc?.items ?? []).filter((i) => i.type === 'composite').sort((a, b) => a.from - b.from);
const KIND_SHORT = { bigword: '大字', datacard: '数据', slide: '清单', chart: '图表', timeline: '时间', formula: '公式', broll: 'B-roll', talking: '口播', pip: '画中画', still_kenburns: '静帧', cover: '封面' };
const fps = () => state.doc?.project?.fps ?? 30;
const cardText = (s) => s?.params?.lines?.[0]?.text ?? s?.params?.title ?? '';
const durSec = (s) => +((s?.durationInFrames ?? 0) / fps()).toFixed(2);

/* ---------- 文档 ---------- */

async function loadDocs() {
  const { body } = await api('/api/docs');
  state.docs = body.docs ?? [];
  const sel = $('#docSelect');
  sel.innerHTML = '';
  if (!state.docs.length) {
    sel.appendChild(el('option', null, '（还没有文档）'));
    $('#shots').innerHTML = '<div class="hint">先用 CLI 生成一份文档：`tsx scripts/plan-document.ts --words … --post http://127.0.0.1:8902`</div>';
    return;
  }
  for (const d of state.docs) {
    const o = el('option', null, `${d.name || d.id} · v${d.version} · ${d.updatedAt?.slice(5, 16).replace('T', ' ')}`);
    o.value = d.id;
    sel.appendChild(o);
  }
  const q = new URLSearchParams(location.search).get('doc');
  const pick = state.docs.find((d) => d.id === q) ?? state.docs[0];
  sel.value = pick.id;
  await loadDoc(pick.id);
}

async function loadDoc(id) {
  const { ok, body } = await api(`/api/doc/${id}`);
  if (!ok) return toast(body.error ?? '文档加载失败');
  state.id = id;
  state.version = body.version;
  state.doc = body.doc;
  state.playhead = 0;
  if (state.avatarTimer) { clearInterval(state.avatarTimer); state.avatarTimer = null; }
  if (state.enhanceTimer) { clearInterval(state.enhanceTimer); state.enhanceTimer = null; }
  setPlaying(false);
  const zq = Number(Q0.get('zoom'));
  if (Number.isFinite(zq) && zq > 0) state.zoom = Math.max(1, Math.min(12, zq));
  state.showTracks = Q0.get('tracks') === '1';
  loadWaveform();
  const q = state.doc.project;
  $('#meta').textContent = `${q.width}×${q.height} · ${q.fps}fps · ${shots().length} 镜`;
  renderShots();
  selectShot(state.selected && shots().find((s) => s.id === state.selected.id) ? state.selected : shots()[0]);
  loadCompliance();
  loadChat();
  loadAvatarPanel();
  history.replaceState(null, '', `?doc=${id}`);
  // 首次打开自动出当前帧；之后仍由「真实帧/自动」控制，避免切镜频繁重渲染
  state.previewAutoLoaded = false;
  setTimeout(() => {
    if (state.previewAutoLoaded || state.playing || !state.selected) return;
    state.previewAutoLoaded = true;
    renderRealFrame();
  }, 600);
}

/* ---------- 镜头列表 ---------- */

function totalFrames() {
  return shots().reduce((a, s) => Math.max(a, s.from + s.durationInFrames), 0);
}

function fmt(t) {
  const m = Math.floor(t / 60);
  const s = (t % 60).toFixed(2).padStart(5, '0');
  return `${String(m).padStart(2, '0')}:${s}`;
}

/* ---------- 时间轴 ---------- */

async function loadWaveform() {
  try {
    const r = await api(`/api/doc/${state.id}/waveform?buckets=480`);
    if (r.ok) {
      state.peaks = r.body.peaks;
      drawWave();
      requestAnimationFrame(() => drawWave());
    }
  } catch {
    /* 波形不可用不影响编辑 */
  }
}

function bindWave() {
  const c = $('#wave');
  if (!c) return;
  let dragging = false;
  const move = (e) => {
    const r = c.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    seek(ratio * totalFrames());
  };
  c.addEventListener('pointerdown', (e) => {
    dragging = true;
    c.setPointerCapture(e.pointerId);
    move(e);
  });
  c.addEventListener('pointermove', (e) => {
    if (dragging) move(e);
  });
  c.addEventListener('pointerup', () => {
    dragging = false;
  });
}

function drawWave() {
  const c = $('#wave');
  if (!c || !state.peaks) return;
  const dpr = window.devicePixelRatio || 1;
  const w = $('#tlInner')?.clientWidth || c.clientWidth || 800;
  const h = c.clientHeight || 46;
  c.width = w * dpr;
  c.height = h * dpr;
  const ctx = c.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const n = state.peaks.length;
  const bw = Math.max(1, w / n);
  ctx.fillStyle = 'rgba(61,255,124,.34)';
  for (let i = 0; i < n; i++) {
    const v = Math.min(1, state.peaks[i] * 1.6);
    const bh = Math.max(1, v * (h - 6));
    ctx.fillRect(i * bw, (h - bh) / 2, Math.max(1, bw - 1), bh);
  }
}

window.addEventListener('resize', () => { drawWave(); });

function renderTimeline() {
  const total = Math.max(1, totalFrames());
  const box = $('#tlBlocks');
  const inner = $('#tlInner');
  const scroll = $('#tlScroll');
  const containerW = scroll ? scroll.clientWidth : 900;
  inner.style.width = `${state.zoom * 100}%`;
  const innerW = containerW * state.zoom;
  box.innerHTML = '';
  for (const s of shots()) {
    const b = el('div', 'tl-blk');
    if (state.selectedIds.has(s.id)) b.classList.add('active');
    b.style.left = `${(s.from / total) * innerW}px`;
    b.style.width = `${(s.durationInFrames / total) * innerW}px`;
    b.textContent = cardText(s);
    b.title = `${s.id} · ${durSec(s)}s`;
    b.draggable = true;
    b.addEventListener('dragstart', (e) => {
      state.dragId = s.id;
      e.dataTransfer.effectAllowed = 'move';
    });
    b.addEventListener('dragover', (e) => e.preventDefault());
    b.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!state.dragId || state.dragId === s.id) return;
      timelineCmd('reorder', { itemId: state.dragId, toIndex: shots().indexOf(s) });
      state.dragId = null;
    });
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      selectShot(s, { toggle: e.metaKey || e.ctrlKey, range: e.shiftKey });
      seek(s.from + Math.floor(s.durationInFrames / 2));
    });
    box.appendChild(b);
  }

  shots().forEach((s) => {
    if (!s.transitionIn) return;
    const dia = el('div', 'tl-diamond');
    dia.style.left = `${(s.from / total) * innerW}px`;
    dia.title = `${s.transitionIn.type} · ${s.transitionIn.dur}s`;
    dia.addEventListener('click', (e) => {
      e.stopPropagation();
      selectShot(s);
      seek(s.from);
    });
    box.appendChild(dia);
  });

  const t = Math.min(state.playhead, total - 1);
  $('#ph').style.left = `${(t / total) * innerW}px`;
  $('#tlInfo').textContent = `${fmt(t / fps())} / ${fmt(total / fps())}`;
  if ($('#zoomLabel')) $('#zoomLabel').textContent = `${Math.round(state.zoom * 100)}%`;
  drawWave();
  renderTracks(innerW, total);
}

function renderTracks(innerW, total) {
  const box = $('#tracks');
  if (!box) return;
  box.innerHTML = '';
  if (!state.showTracks) return;
  const tracks = [
    ['t_sub', '字幕', ''],
    ['t_voice', '配音', ''],
    ['t_music', '音乐', 'music'],
    ['t_sfx', '音效', 'sfx'],
  ];
  for (const [id, label, cls] of tracks) {
    const items = (state.doc.items ?? []).filter((i) => i.track === id);
    if (!items.length) continue;
    const row = el('div', 'track');
    row.appendChild(el('span', 'track-label', label));
    for (const it of items) {
      const b = el('div', `track-item ${cls}`);
      if (state.selectedAudio === it.id) b.classList.add('active');
      b.style.left = `${(it.from / total) * innerW}px`;
      b.style.width = `${Math.max(14, (it.durationInFrames / total) * innerW)}px`;
      const text = it.type === 'caption' ? (it.cues?.[0]?.text ?? '字幕') : (it.src ?? '').split('/').pop() ?? it.type;
      b.textContent = text.slice(0, 24);
      b.title = `${it.id} · ${(it.durationInFrames / fps()).toFixed(2)}s（可拖动）`;
      const baseLeft = (it.from / total) * innerW;
      let drag = false;
      let moved = false;
      let startX = 0;
      let curFrame = it.from;
      const snapTargets = [];
      for (const sh of shots()) { snapTargets.push(sh.from, sh.from + sh.durationInFrames); }
      const SNAP_PX = 7;
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        drag = true;
        moved = false;
        startX = e.clientX;
        b.setPointerCapture(e.pointerId);
        guide = document.createElement('div');
        guide.className = 'snap-guide';
        guide.hidden = true;
        $('#tlInner').appendChild(guide);
      });
      let guide = null;
      const applySnap = (rawFrame) => {
        const tolerance = Math.max(1, Math.round((SNAP_PX / innerW) * total));
        let best = rawFrame;
        let bestD = tolerance + 1;
        for (const t of snapTargets) {
          const d = Math.abs(t - rawFrame);
          if (d <= tolerance && d < bestD) { bestD = d; best = t; }
        }
        return { frame: Math.max(0, best), snapped: best !== rawFrame, target: best };
      };
      b.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const dx = e.clientX - startX;
        if (Math.abs(dx) > 3) moved = true;
        const raw = Math.round(((baseLeft + dx) / innerW) * total);
        const s = applySnap(raw);
        curFrame = s.frame;
        b.style.left = `${(s.frame / total) * innerW}px`;
        if (guide) {
          if (s.snapped) {
            guide.hidden = false;
            guide.style.left = `${(s.target / total) * innerW}px`;
          } else {
            guide.hidden = true;
          }
        }
      });
      b.addEventListener('pointerup', (e) => {
        if (!drag) return;
        drag = false;
        if (guide) { guide.remove(); guide = null; }
        const dx = e.clientX - startX;
        if (!moved) {
          seek(it.from);
          state.selectedAudio = it.id;
          renderTimeline();
          return;
        }
        timelineCmd('move-item', { itemId: it.id, from: curFrame }, { requireSelection: false });
      });
      row.appendChild(b);
    }
    box.appendChild(row);
  }
}

function seek(frame) {
  const total = Math.max(1, totalFrames());
  state.playhead = Math.max(0, Math.min(total - 1, Math.round(frame)));
  const shot = shots().find((s) => state.playhead >= s.from && state.playhead < s.from + s.durationInFrames);
  if (shot && shot.id !== state.selected?.id) selectShot(shot);
  else renderTimeline();
}

function bindTimelineDrag() {
  const tl = $('#tl');
  let dragging = false;
  const move = (e) => {
    const r = tl.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    seek(ratio * totalFrames());
  };
  tl.addEventListener('pointerdown', (e) => {
    dragging = true;
    tl.setPointerCapture(e.pointerId);
    move(e);
  });
  tl.addEventListener('pointermove', (e) => {
    if (dragging) move(e);
  });
  tl.addEventListener('pointerup', () => {
    dragging = false;
  });
}

function shotDisplayText(s) {
  if (s.kind === 'talking' || s.kind === 'pip' || s.kind === 'broll') {
    const cap = (state.doc?.items ?? []).find((i) => i.type === 'caption' && i.from === s.from);
    const text = (cap?.cues ?? []).map((c) => c.text).join(' ').trim();
    if (text) return text.length > 32 ? text.slice(0, 32) + '…' : text;
    return s.kind === 'broll' ? 'B-roll 画面' : '口播画面';
  }
  return cardText(s);
}

function renderShots() {

  const box = $('#shots');
  box.innerHTML = '';
  const list = shots();
  $('#shotCount').textContent = `${list.length} 镜 · ${list.reduce((a, s) => a + durSec(s), 0).toFixed(1)}s`;
  list.forEach((s, i) => {
    const row = el('div', 'shot');
    if (state.selectedIds.has(s.id)) row.classList.add('active');
    row.dataset.id = s.id;

    row.appendChild(el('div', 'no', String(i + 1)));
    const thumb = el('div', 'shot-thumb', KIND_SHORT[s.kind] ?? String(s.kind).slice(0, 2));
    thumb.dataset.kind = s.kind;
    thumb.title = s.kind;
    row.appendChild(thumb);
    const mid = el('div', 'shot-main');
    if (s.kind === 'talking' || s.kind === 'pip' || s.kind === 'broll') {
      const text = el('div', 'shot-title', shotDisplayText(s));
      text.title = shotDisplayText(s);
      mid.appendChild(text);
    } else {
      const input = el('input', 'card-in');
      input.value = cardText(s);
      input.placeholder = '卡文（≤8 字）';
      input.addEventListener('focus', () => selectShot(s));
      input.addEventListener('change', () => editCard(s, input.value));
      mid.appendChild(input);
    }
    const ksel = el('select', 'kind-sel');
    for (const k of KINDS) {
      const o = el('option', null, k);
      o.value = k;
      ksel.appendChild(o);
    }
    ksel.value = s.kind;
    ksel.addEventListener('change', async (e) => {
      selectShot(s);
      await timelineCmd('set-kind', { itemId: s.id, kind: e.target.value }, { requireSelection: false });
    });
    mid.appendChild(ksel);
    row.appendChild(mid);
    const dur = el('div', 'dur', `${durSec(s)}s`);
    if (s.transitionIn) dur.appendChild(el('div', 'kind', `◆ ${s.transitionIn.type}`));
    row.appendChild(dur);

    row.addEventListener('click', (e) => {
      state.selectedAudio = null;
      selectShot(s, { toggle: e.metaKey || e.ctrlKey, range: e.shiftKey });
    });
    box.appendChild(row);
  });
  renderTimeline();
}

/* ---------- 转写编辑 ---------- */

function transcriptOf(shot) {
  if (!shot || !state.doc) return null;
  const cap = (state.doc.items ?? []).find((i) => i.type === 'caption' && i.from === shot.from);
  if (!cap || !cap.cues?.length) return null;
  const words = [];
  cap.cues.forEach((cue, ci) => (cue.words ?? []).forEach((w, wi) => words.push({ ...w, ci, wi, cue })));
  return { cap, cue: cap.cues[0], words };
}

function renderTranscript(shot) {
  const box = $('#transcript');
  const hint = $('#trHint');
  if (!box) return;
  box.innerHTML = '';
  const t = transcriptOf(shot);
  if (!t) {
    hint.textContent = '';
    box.innerHTML = '<div class="hint">该镜没有转写字幕（口播导入或口播版式才有）</div>';
    return;
  }
  hint.textContent = `${t.words.length} 词 · ${(t.cue.text ?? '').length} 字`;
  const ta = el('textarea', 'tr-text');
  ta.value = t.cue.text ?? '';
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save.click(); }
  });
  box.appendChild(ta);

  const actions = el('div', 'tr-actions');
  const save = el('button', 'tbtn', '保存改字');
  save.addEventListener('click', () => {
    const v = ta.value.trim();
    if (!v) return toast('字幕不能为空');
    return timelineCmd('update-transcript-text', { shotId: shot.id, text: v }, { requireSelection: false });
  });
  actions.appendChild(save);
  const del = el('button', 'tbtn danger', '删除整句');
  del.addEventListener('click', () => {
    if (!confirm('删除整句？画面、原声、字幕会一起删，后面内容左移（可撤销）')) return;
    return timelineCmd('delete-sentence', { shotId: shot.id }, { requireSelection: false });
  });
  actions.appendChild(del);
  box.appendChild(actions);

  const canWordCut = typeof shot.params?.startFromSec === 'number' && t.words.length > 0;
  if (canWordCut) {
    const words = el('div', 'words');
    t.words.forEach((w, i) => {
      const chip = el('span', 'word');
      chip.appendChild(document.createTextNode(w.w));
      const x = el('button', null, '×');
      x.title = '删掉这个词（画面/原声一起剪）';
      x.addEventListener('click', () => {
        if (!confirm(`删除「${w.w}」？会剪掉该词对应的画面与原声（可撤销）`)) return;
        return timelineCmd('delete-word', { shotId: shot.id, wordIndex: i }, { requireSelection: false });
      });
      chip.appendChild(x);
      words.appendChild(chip);
    });
    box.appendChild(words);
    box.appendChild(el('div', 'hint', '删词 = 按词边界跳剪；改字只改字幕，不动原声'));
  } else if (t.words.length) {
    box.appendChild(el('div', 'hint', '删词仅支持口播镜头（talking/pip）'));
  }
}

/* ---------- 素材增强（P8） ---------- */

function openEnhance(show = true) {
  const m = $('#enhanceModal');
  m.hidden = show === undefined ? !m.hidden : !show;
  if (!show) return;
  const ids = new Set();
  const sel = state.selected;
  if (sel) {
    const p = sel.params ?? {};
    if (p.generatedAssetId) ids.add(p.generatedAssetId);
    if (p.sourceAssetId) ids.add(p.sourceAssetId);
    if (p.src) for (const [id, a] of Object.entries(state.doc?.assets ?? {})) if (a.url === p.src) ids.add(id);
  }
  const audio = selectedAudioItem();
  if (audio?.assetId) ids.add(audio.assetId);
  const box = $('#enhanceAssets');
  box.innerHTML = '';
  const assets = Object.values(state.doc?.assets ?? {}).filter((a) => a.type === 'video' || a.type === 'audio');
  if (!assets.length) { box.appendChild(el('div', 'hint', '文档里没有视频/音频资产')); return; }
  for (const a of assets) {
    const row = el('label', 'enh-item');
    const cb = el('input');
    cb.type = 'checkbox';
    cb.value = a.id;
    cb.checked = ids.has(a.id);
    const txt = el('span', null, `${a.type === 'audio' ? '音频' : '视频'} · ${a.id}`);
    const meta = el('span', 'enh-meta', `${Number(a.durationSec ?? 0).toFixed(1)}s`);
    row.appendChild(cb); row.appendChild(txt); row.appendChild(meta);
    box.appendChild(row);
  }
  $('#enhanceStatus').textContent = ids.size ? `已预选 ${ids.size} 个资产` : '勾选要增强的资产';
  if (!state.enhanceTimer) { $('#enhanceGo').disabled = false; $('#enhanceCancel').hidden = true; }
}

async function runEnhanceBatch() {
  const selected = [...document.querySelectorAll('#enhanceAssets input[type=checkbox]:checked')].map((x) => x.value);
  if (!selected.length) return toast('先勾选要增强的资产');
  const ops = [
    $('#enhDenoise').checked ? 'denoise' : '', $('#enhLoudnorm').checked ? 'loudnorm' : '',
    $('#enhStabilize').checked ? 'stabilize' : '', $('#enhSharpen').checked ? 'sharpen' : '',
    $('#enhGate').checked ? 'gate' : '', $('#enhDeesser').checked ? 'deesser' : '', $('#enhEq').checked ? 'eq' : '',
  ].filter(Boolean);
  if (!ops.length) return toast('至少选一个操作');
  const replace = $('#enhanceMode').value === 'replace';
  const status = $('#enhanceStatus');
  const go = $('#enhanceGo');
  const cancelBtn = $('#enhanceCancel');
  go.disabled = true;
  status.textContent = '提交后台任务…';
  const { ok, status: code, body } = await api('/api/enhance/batch', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ docId: state.id, assetIds: selected, ops, replace, baseVersion: state.version }),
  });
  if (code === 409) { go.disabled = false; toast('版本冲突，重新加载'); await loadDoc(state.id); return; }
  if (!ok) { go.disabled = false; status.textContent = body.error ?? '提交失败'; return toast(body.error ?? '提交失败'); }
  state.enhanceJobId = body.job.id;
  cancelBtn.hidden = false;
  const poll = async () => {
    const r = await api(`/api/enhance/jobs/${state.enhanceJobId}`);
    if (!r.ok) return;
    const j = r.body;
    status.textContent = `后台处理中 ${j.done + j.failed}/${j.total}${j.current ? ` · ${j.current}` : ''}`;
    for (const res of j.results ?? []) {
      const row = [...document.querySelectorAll('.enh-item')].find((x) => x.querySelector('input')?.value === res.assetId);
      if (!row) continue;
      const meta = res.ok
        ? `${replace ? '已替换' : 'A/B'}${res.metrics?.videoSsim != null ? ` · SSIM ${res.metrics.videoSsim}` : ''}${res.metrics?.noiseFloorDeltaDb != null ? ` · 噪声底 Δ${res.metrics.noiseFloorDeltaDb}dB` : ''}${res.warnings?.length ? ` · ${res.warnings.length} 提示` : ''}`
        : `失败：${res.error ?? ''}`;
      row.querySelector('.enh-meta').textContent = meta;
    }
    if (j.status === 'done' || j.status === 'failed' || j.status === 'canceled') {
      clearInterval(state.enhanceTimer); state.enhanceTimer = null; state.enhanceJobId = null;
      cancelBtn.hidden = true; go.disabled = false;
      status.textContent = j.status === 'canceled' ? `已取消（完成 ${j.done} / 失败 ${j.failed}）` : j.status === 'failed' ? `失败：${j.error ?? ''}` : `完成：${j.done} 成功 / ${j.failed} 失败`;
      await loadDoc(state.id);
      toast(j.status === 'canceled' ? '增强任务已取消' : `增强完成：${j.done} 成功${j.failed ? `，${j.failed} 失败` : ''}`);
    }
  };
  await poll();
  if (state.enhanceJobId) state.enhanceTimer = setInterval(poll, 2500);
}

/* ---------- 数字人模板 ---------- */

function loadAvatarPanel() {
  const cfg = state.doc?.project?.avatar;
  const asset = $('#avatarAssetId');
  const consent = $('#avatarConsent');
  const max = $('#avatarMaxSec');
  const hint = $('#avatarHint');
  const status = $('#avatarStatus');
  if (!asset) return;
  const list = $('#avatarAssets');
  list.innerHTML = '';
  for (const [id, a] of Object.entries(state.doc?.assets ?? {})) {
    if (a.type !== 'video' && a.type !== 'image') continue;
    const o = el('option'); o.value = id; list.appendChild(o);
  }
  if (cfg) {
    asset.value = cfg.assetId ?? '';
    consent.value = cfg.consentId ?? '';
    if (cfg.policy?.maxLipSyncSec) max.value = String(cfg.policy.maxLipSyncSec);
    hint.textContent = `${cfg.provider ?? 'videoretalk'} · ${cfg.policy?.mode ?? 'head-tail'}`;
  } else {
    hint.textContent = '未配置';
  }
  const count = (state.doc?.items ?? []).filter((i) => i.type === 'composite' && i.params?.lipSync === true).length;
  status.textContent = count ? `已标记 ${count} 镜（生成后可检查）` : '先规划片头/片尾，再生成';
}

async function avatarPlan() {
  const assetId = $('#avatarAssetId').value.trim();
  const consentId = $('#avatarConsent').value.trim();
  const maxSec = Number($('#avatarMaxSec').value) || 45;
  if (!assetId) return toast('填人像资产 id');
  if (!consentId) return toast('填授权 consentId');
  const status = $('#avatarStatus');
  status.textContent = '规划中…';
  const { ok, status: code, body } = await api(`/api/doc/${state.id}/avatar/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ baseVersion: state.version, assetId, consentId, mode: 'head-tail', headCount: 1, tailCount: 1, maxLipSyncSec: maxSec, provider: 'videoretalk' }),
  });
  if (code === 409) { toast('版本冲突，已重新加载'); await loadDoc(state.id); return; }
  if (!ok) { status.textContent = body.error ?? '规划失败'; return toast(body.error ?? '规划失败'); }
  await loadDoc(state.id);
  const secs = Number(body.totalSec ?? 0);
  status.textContent = `已标记 ${body.changed?.length ?? 0} 镜 · ${secs}s · 预估 $${Number(body.estimateCostUsd ?? 0).toFixed(3)} / ${Math.round(Number(body.estimateSec ?? 0) / 60)}min`;
  toast(`已规划 ${body.changed?.length ?? 0} 镜口型（${secs}s）`);
}

async function avatarGenerate() {
  const status = $('#avatarStatus');
  const btn = $('#avatarGenBtn');
  btn.disabled = true;
  status.textContent = '提交生成…';
  try {
    const { ok, status: code, body } = await api(`/api/doc/${state.id}/avatar/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ baseVersion: state.version }),
    });
    if (code === 409) { toast('版本冲突，已重新加载'); await loadDoc(state.id); return; }
    if (!ok) { status.textContent = body.error ?? '提交失败'; return toast(body.error ?? '提交失败'); }
    const jobId = body.job?.id;
    status.textContent = `生成中… ${jobId}`;
    const poll = async () => {
      const r = await api(`/api/avatar/jobs/${jobId}`);
      if (!r.ok) return;
      const j = r.body;
      status.textContent = `生成中 ${Math.round(Number(j.progress ?? 0) * 100)}% · 已生成 ${j.generated ?? 0} · 失败 ${j.failed ?? 0}`;
      if (j.status === 'done') {
        clearInterval(state.avatarTimer); state.avatarTimer = null;
        await loadDoc(state.id);
        status.textContent = `完成 · ${j.generated} 镜 · $${Number(j.costUsd ?? 0).toFixed(3)}`;
        toast(j.warnings?.length ? `口型完成，${j.warnings.length} 条提示` : '口型生成完成');
        btn.disabled = false;
      } else if (j.status === 'failed' || j.status === 'canceled') {
        clearInterval(state.avatarTimer); state.avatarTimer = null;
        status.textContent = `失败：${j.error ?? j.status}`;
        btn.disabled = false;
      }
    };
    await poll();
    state.avatarTimer = setInterval(poll, 4000);
  } catch (e) {
    status.textContent = `失败：${e.message}`;
    btn.disabled = false;
  }
}

/* ---------- 对话式编辑 ---------- */

const CHAT_EXAMPLES = ['删除第 2 镜', '把第 1 镜改成标题', '全片开双语', '数字高亮', '加片头', '撤销'];

function chatKey() { return `maicut.chat.${state.id}`; }

function loadChat() {
  state.chat = { messages: [], pending: null };
  const hint = $('#chatHint');
  if (hint) hint.textContent = '';
  try {
    const raw = JSON.parse(localStorage.getItem(chatKey()) || '[]');
    if (Array.isArray(raw)) state.chat.messages = raw.slice(-40);
  } catch { /* ignore */ }
  renderChat();
}

function saveChat() {
  try { localStorage.setItem(chatKey(), JSON.stringify(state.chat.messages.slice(-40))); } catch { /* ignore */ }
}

function chatPush(role, text) {
  state.chat.messages.push({ role, text: String(text), ts: Date.now() });
  saveChat();
}

function renderChat() {
  const log = $('#chatLog');
  if (!log) return;
  log.innerHTML = '';
  if (!state.chat.messages.length) log.appendChild(el('div', 'hint', '用一句话改片；先预览，确认后才落盘。'));
  for (const m of state.chat.messages) {
    const d = el('div', `chat-msg ${m.role}`, m.text);
    if (m.role === 'user') {
      d.style.cursor = 'pointer';
      d.title = '点击复用这条指令';
      d.addEventListener('click', () => { $('#chatInput').value = m.text; $('#chatInput').focus(); });
    }
    log.appendChild(d);
  }
  log.scrollTop = log.scrollHeight;

  const box = $('#chatPreview');
  const p = state.chat.pending;
  if (p) {
    box.innerHTML = '';
    box.appendChild(el('div', null, `将执行：${p.preview?.summary ?? '变更'}`));
    const ranges = (p.preview?.ranges ?? []).map((r) => `${(r.from / fps()).toFixed(2)}–${((r.to + 1) / fps()).toFixed(2)}s`).join('，');
    if (ranges) box.appendChild(el('div', 'hint', `影响区间：${ranges}`));
    if (p.preview?.changed?.length) box.appendChild(el('div', 'hint', `变更 item：${p.preview.changed.slice(0, 8).join(', ')}`));
    if (p.preview?.sideEffect) box.appendChild(el('div', 'hint', '确认后会下载素材/执行副作用。'));
    const acts = el('div', 'chat-actions');
    const okBtn = el('button', 'tbtn', '确认应用');
    okBtn.addEventListener('click', applyChat);
    const cancel = el('button', 'tbtn ghost', '取消');
    cancel.addEventListener('click', cancelChat);
    acts.appendChild(okBtn);
    acts.appendChild(cancel);
    box.appendChild(acts);
    box.hidden = false;
  } else {
    box.hidden = true;
  }

  const ex = $('#chatExamples');
  ex.innerHTML = '';
  for (const t of CHAT_EXAMPLES) {
    const b = el('button', 'chat-ex', t);
    b.addEventListener('click', () => { $('#chatInput').value = t; $('#chatInput').focus(); });
    ex.appendChild(b);
  }
}

async function sendChat() {
  const input = $('#chatInput');
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  chatPush('user', text);
  renderChat();
  const btn = $('#chatSend');
  btn.disabled = true;
  try {
    const { ok, status, body } = await api(`/api/doc/${state.id}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text, baseVersion: state.version, currentShotId: state.selected?.id }),
    });
    if (status === 409) {
      chatPush('system', '版本已变化，已重新加载，请重新发送这条指令');
      await loadDoc(state.id);
      return;
    }
    if (!ok) {
      chatPush('system', `没执行：${body.error ?? '失败'}`);
      return;
    }
    chatPush('assistant', body.reply);
    $('#chatHint').textContent = body.clarify ? '需要补充' : `${body.source === 'rule' ? '规则' : 'LLM'} · ${Math.round(Number(body.confidence ?? 0) * 100)}%`;
    state.chat.pending = body.needsConfirm ? { intent: body.intent, baseVersion: body.baseVersion, preview: body.preview } : null;
  } catch (e) {
    chatPush('system', `失败：${e.message}`);
  } finally {
    btn.disabled = false;
    renderChat();
  }
}

async function applyChat() {
  const p = state.chat.pending;
  if (!p) return;
  try {
    const { ok, status, body } = await api(`/api/doc/${state.id}/chat/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ baseVersion: state.version, intent: p.intent }),
    });
    if (status === 409) {
      chatPush('system', '版本已变化，已重新加载，请重新预览');
      state.chat.pending = null;
      await loadDoc(state.id);
      return;
    }
    if (!ok) {
      chatPush('system', `应用失败：${body.error ?? '失败'}`);
      return;
    }
    state.chat.pending = null;
    chatPush('system', body.jobId ? `已开始出片：${body.jobId}` : `已应用（v${body.version}）`);
    await loadDoc(state.id);
  } catch (e) {
    chatPush('system', `应用失败：${e.message}`);
  } finally {
    renderChat();
  }
}

function cancelChat() {
  state.chat.pending = null;
  renderChat();
}

/* ---------- 预览 ---------- */

function selectedShots() {
  return shots().filter((s) => state.selectedIds.has(s.id));
}

function selectedAudioItem() {
  return (state.doc?.items ?? []).find((i) => i.id === state.selectedAudio && i.type === 'audio');
}

function previewCardModel(s) {
  if (!s) return null;
  if (s.card?.layout) {
    const c = s.card;
    if (c.layout === 'vs_split' && (!String(c.left ?? '').trim() || !String(c.right ?? '').trim())) return { ...c, layout: 'big_dark', title: String(c.title || c.left || c.right || ''), sub: String(c.sub || '') };
    if (c.layout === 'gauge' && !String(c.value ?? '').trim() && c.pct == null) return { ...c, layout: 'big_dark', title: String(c.title ?? '') };
    if (c.layout === 'paper_note' && (!Array.isArray(c.items) || c.items.length < 2)) return { ...c, layout: 'big_dark', title: String(c.title ?? ''), value: String(c.value ?? ''), sub: String(c.sub ?? '') };
    return c;
  }
  const p = s.params ?? {};
  if (s.kind === 'bigword' || s.kind === 'kinetic') {
    const lines = (Array.isArray(p.lines) ? p.lines : []).map((l) => String(l?.text ?? '')).filter(Boolean);
    if (lines.length > 1) return { layout: 'list_line', title: lines[0], items: lines.slice(1) };
    return { layout: 'big_dark', title: lines[0] ?? String(p.title ?? '') };
  }
  if (s.kind === 'title') return { layout: 'big_dark', title: String(p.title ?? ''), sub: String(p.kicker ?? '') };
  if (s.kind === 'slide') return { layout: 'list_line', title: String(p.title ?? ''), items: (Array.isArray(p.items) ? p.items : []).map((it) => String(it?.title ?? it?.text ?? it ?? '')).filter(Boolean) };
  if (s.kind === 'stat') return { layout: 'big_dark', title: String(p.title ?? ''), value: String(p.value ?? ''), sub: String(p.suffix ?? '') };
  if (s.kind === 'compare') return { layout: 'vs_split', title: String(p.title ?? ''), leftLabel: String(p.left?.label ?? 'A'), left: String(p.left?.text ?? ''), rightLabel: String(p.right?.label ?? 'B'), right: String(p.right?.text ?? '') };
  if (s.kind === 'datacard') return { layout: 'list_line', title: String(p.title ?? ''), items: (Array.isArray(p.items) ? p.items : []).map((it) => [it?.label, it?.value, it?.unit].filter(Boolean).join(' ')).filter(Boolean) };
  if (s.kind === 'reveal') return { layout: 'list_line', title: String(p.title ?? ''), items: (Array.isArray(p.items) ? p.items : []).map((x) => String(x)).filter(Boolean) };
  if (s.kind === 'timeline') return { layout: 'list_line', title: String(p.title ?? ''), items: (Array.isArray(p.items) ? p.items : []).map((it) => [it?.time, it?.label].filter(Boolean).join(' ')).filter(Boolean) };
  if (s.kind === 'bignews') return { layout: 'paper_big', title: String(p.title ?? ''), value: String(p.time ?? ''), sub: String(p.kicker ?? '') };
  return null;
}

function renderCard2Preview(s) {
  const card = previewCardModel(s);
  const el = $('#card');
  if (!card) return false;
  el.className = `card card2 ${card.layout === 'list_line' ? 'list' : 'dark'} layout-${card.layout}`;
  const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const items = Array.isArray(card.items) ? card.items.filter(Boolean) : [];
  el.innerHTML = `<div class="c2-inner">${card.kicker ? `<div class="c2-kicker">${esc(card.kicker)}</div>` : ''}${card.title ? `<div class="c2-title">${esc(card.title)}</div>` : ''}${card.value ? `<div class="c2-value">${esc(card.value)}</div>` : ''}${card.left || card.right ? `<div class="c2-split"><div><small>${esc(card.leftLabel || 'A')}</small><b>${esc(card.left || '')}</b></div><div><small>${esc(card.rightLabel || 'B')}</small><b>${esc(card.right || '')}</b></div></div>` : ''}${card.sub ? `<div class="c2-sub">${esc(card.sub)}</div>` : ''}${items.length ? `<div class="c2-items">${items.map((x, i) => `<div class="c2-item"><i>${String(i + 1).padStart(2, '0')}</i><span>${esc(x)}</span></div>`).join('')}</div>` : ''}</div>`;
  el.style.fontSize = '';
  el.style.color = '';
  return true;
}

function selectShot(s, opts = {}) {
  const rf = $('#realFrame');
  if (rf) rf.style.display = 'none';
  $('#stage')?.classList.remove('real-on');
  const list = shots();
  if (!s) {
    state.selected = null;
    state.selectedIds = new Set();
    state.anchorId = null;
  } else {
    const idx = list.indexOf(s);
    if (opts.range && state.anchorId) {
      const a = list.findIndex((x) => x.id === state.anchorId);
      const [lo, hi] = a < idx ? [a, idx] : [idx, a];
      state.selectedIds = new Set(list.slice(lo, hi + 1).map((x) => x.id));
    } else if (opts.toggle) {
      if (state.selectedIds.has(s.id)) state.selectedIds.delete(s.id);
      else state.selectedIds.add(s.id);
      state.anchorId = s.id;
    } else {
      state.selectedIds = new Set([s.id]);
      state.anchorId = s.id;
    }
    state.selected = s;
  }
  state.selectedAudio = null;
  updateSelectionUI();
  document.querySelectorAll('.shot').forEach((r) => r.classList.toggle('active', state.selectedIds.has(r.dataset.id)));
  const stage = $('#stage');
  const p = state.doc.project;
  stage.style.aspectRatio = `${p.width}/${p.height}`;

  if (!s) {
    $('#card').textContent = '';
    $('#sub').textContent = '';
    $('#shotMeta').textContent = '';
    renderInspector(null);
    renderTranscript(null);
    return;
  }

  const cardEl = $('#card');
  cardEl.className = 'card';
  cardEl.innerHTML = '';
  if (!renderCard2Preview(s)) {
    const text = cardText(s);
    const lines = text ? 1 : 0;
    const S = Math.min(p.width, p.height);
    const land = p.width > p.height;
    const sizePx = lines === 0 ? 0 : S * (land ? 0.155 : 0.13) * (stage.clientWidth / p.width);
    cardEl.textContent = text;
    cardEl.style.fontSize = `${sizePx * 0.92}px`;
    cardEl.style.color = s.params?.lines?.[1]?.color === 'accent' ? '#3DFF7C' : '#F5F5F3';
  }

  // 预览背景：优先用同镜的 B-roll 静帧
  const bgItem = (state.doc.items ?? []).find((i) => (i.type === 'image' || i.type === 'video') && i.from === s.from && i.src);
  const bgEl = $('#bg');
  if (bgItem?.src?.startsWith('still/')) {
    const img = new Image();
    img.onload = () => {
      bgEl.style.backgroundImage = `url(/${bgItem.src})`;
      bgEl.style.backgroundSize = 'cover';
      bgEl.style.backgroundPosition = 'center';
      bgEl.style.filter = 'brightness(.55)';
    };
    img.onerror = () => { bgEl.style.backgroundImage = 'linear-gradient(180deg,#20302a,#0b0b0b)'; };
    img.src = `/${bgItem.src}`;
  } else {
    bgEl.style.backgroundImage = 'linear-gradient(180deg,#20302a,#0b0b0b)';
  }

  const cap = (state.doc.items ?? []).find((i) => i.type === 'caption' && i.from === s.from);
  $('#sub').textContent = cap?.cues?.[0]?.text ?? '';
  $('#previewHint').textContent = `${s.id} · ${s.kind}`;
  $('#shotMeta').textContent = `第 ${shots().indexOf(s) + 1} 镜 · ${durSec(s)}s · 角色 ${String(s.reason ?? '').split('：')[0]}`;
  if (state.doc) renderTimeline();
  renderInspector(s);
  renderTranscript(s);
  updateSelectionUI();
}

function updateSelectionUI() {
  const n = selectedShots().length;
  const del = $('#delBtn');
  const dup = $('#dupBtn');
  if (!del || !dup) return;
  del.textContent = n > 1 ? `删除选中（${n}）` : '删除这一镜';
  dup.textContent = n > 1 ? `复制选中（${n}）` : '复制这一镜';
}

/* ---------- 改卡文（ops） ---------- */

async function editCard(shot, value) {
  const items = state.doc.items;
  const idx = items.findIndex((i) => i.id === shot.id);
  if (idx < 0) return;
  const path = shot.params?.lines?.length ? `/items/${idx}/params/lines/0/text` : `/items/${idx}/params/title`;

  setSaveState('保存中…');
  const { ok, status, body } = await api(`/api/doc/${state.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ baseVersion: state.version, ops: [{ op: 'replace', path, value }] }),
  });

  if (status === 409) {
    toast('版本冲突，已重新加载');
    await loadDoc(state.id);
    return;
  }
  if (!ok) { setSaveState('保存失败', false); return toast(body.error ?? '保存失败'); }
  setSaveState(`已保存 v${body.version}`);

  state.version = body.version;
  if (shot.params?.lines?.length) shot.params.lines[0].text = value;
  else shot.params = { ...(shot.params ?? {}), title: value };
  if (body.compliance) renderCompliance(body.compliance);
  selectShot(shot);
  toast(`已保存 v${body.version}（影响 ${body.changedItems?.join(',')}）`);
  scheduleRealFrame();
}


/* ---------- 真实帧 ---------- */

function scheduleRealFrame(delay = 900) {
  if (!state.autoReal || state.playing) return;
  clearTimeout(state.stillTimer);
  state.stillTimer = setTimeout(() => renderRealFrame(true), delay);
}

async function renderRealFrame(auto = false) {
  if (auto && !state.autoReal) return;
  if (state.stillBusy) {
    state.stillPending = true;
    return;
  }
  if (auto && state.lastStillVersion === state.version) return;
  const shot = state.selected;
  if (!shot) return toast('先选一个镜头');
  const btn = $('#realBtn');
  /* 预览取镜首后 0.5s，避开入场动画第 0 帧的全透明状态；时间轴拖动仍按 playhead。 */
  const previewFrame = state.playhead <= shot.from
    ? Math.min(shot.from + Math.min(Math.round(fps() * 0.5), shot.durationInFrames - 1), totalFrames() - 1)
    : state.playhead;
  state.stillBusy = true;
  const versionAtStart = state.version;
  btn.disabled = true;
  btn.textContent = '渲染中…';
  try {
    const r = await fetch(`/api/doc/${state.id}/still`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ frame: previewFrame, scale: 0.5 }),
    });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      throw new Error(j.error ?? `HTTP ${r.status}`);
    }
    const blob = await r.blob();
    const img = $('#realFrame');
    if (img.dataset.url) URL.revokeObjectURL(img.dataset.url);
    const url = URL.createObjectURL(blob);
    img.dataset.url = url;
    img.src = url;
    img.style.display = 'block';
    $('#stage')?.classList.add('real-on');
    btn.textContent = '真实帧 ✓';
    state.lastStillVersion = versionAtStart;
  } catch (e) {
    toast(`出帧失败：${e.message}`);
    btn.textContent = '真实帧';
  } finally {
    state.stillBusy = false;
    btn.disabled = false;
    const stale = state.stillPending || state.version !== versionAtStart;
    state.stillPending = false;
    if (auto && stale) scheduleRealFrame(300);
  }
}

/* ---------- 参数检查器 ---------- */

const getPath = (o, path) => path.split('.').reduce((x, k) => (x == null ? x : x[k]), o);
const setPath = (o, path, v) => {
  const ks = path.split('.');
  let x = o;
  for (let i = 0; i < ks.length - 1; i++) {
    if (x[ks[i]] == null) x[ks[i]] = {};
    x = x[ks[i]];
  }
  x[ks[ks.length - 1]] = v;
};

const FORMS = {
  bigword: { lines: { list: { text: 'text' } } },
  kinetic: { lines: { list: { text: 'text' } } },
  title: { kicker: 'text', title: 'text', variant: { select: ['bar', 'center', 'minimal'] }, bg: 'text', overlay: 'number' },
  bignews: { kicker: 'text', title: 'text', time: 'text' },
  stat: { title: 'text', value: 'text', suffix: 'text' },
  chart: { title: 'text', type: { select: ['bar', 'line'] }, unit: 'text', series: { list: { label: 'text', value: 'number' } } },
  datacard: { title: 'text', items: { list: { label: 'text', value: 'text', unit: 'text' } } },
  compare: { 'left.label': 'text', 'left.text': 'text', 'right.label': 'text', 'right.text': 'text' },
  reveal: { title: 'text', items: { strings: true } },
  slide: { title: 'text', items: { list: { no: 'text', title: 'text', desc: 'text' } } },
  timeline: { title: 'text', items: { list: { time: 'text', label: 'text' } } },
  formula: { title: 'text', expression: 'text', terms: { strings: true } },
  diagram: { title: 'text', center: 'text', nodes: { list: { label: 'text', desc: 'text' } } },
  fontspec: { title: 'text', sample: 'text', families: { strings: true } },
  wavespec: { title: 'text', bars: 'number' },
  rhythm: { title: 'text', rows: { list: { label: 'text', beats: 'number' } } },
  still_kenburns: { zoomFrom: 'number', zoomTo: 'number' },
  talking: { src: 'text', fit: { select: ['cover', 'contain'] }, dim: 'number', round: 'number', startFromSec: 'number', zoomFrom: 'number', zoomTo: 'number' },
  broll: { src: 'text', fit: { select: ['cover', 'contain'] }, dim: 'number', startFromSec: 'number', speed: 'number', clipDurSec: 'number', loop: { select: ['true', 'false'] }, zoomFrom: 'number', zoomTo: 'number' },
  pip: { bg: 'text', src: 'text', corner: { select: ['br', 'bl', 'tr', 'tl'] }, size: 'number', radius: 'number', dim: 'number', startFromSec: 'number' },
};

const FIELD_LABELS = {
  src: '素材路径', fit: '适配方式', dim: '压暗', round: '圆角', startFromSec: '入点（秒）', lines: '文案内容',
  speed: '倍速', clipDurSec: '素材时长（秒）', loop: '循环', bg: '背景', corner: '画中画位置',
  size: '尺寸', radius: '圆角', zoomFrom: '起始缩放', zoomTo: '结束缩放',
  kicker: '眉题', title: '标题', variant: '样式', overlay: '遮罩', time: '时间',
  value: '数值', suffix: '后缀', type: '图表类型', unit: '单位', series: '数据系列',
  items: '条目', label: '标签', text: '正文', desc: '说明', no: '序号',
  expression: '表达式', terms: '项', center: '中心', nodes: '节点', families: '字体',
  sample: '示例', bars: '柱数', rows: '行', beats: '拍数', left: '左', right: '右',
};
const GROUP_MAP = {
  bigword: { lines: '文案' }, kinetic: { lines: '文案' },
  title: { kicker: '文案', title: '文案', variant: '样式', bg: '样式', overlay: '样式' },
  bignews: { kicker: '文案', title: '文案', time: '样式' },
  stat: { title: '文案', value: '文案', suffix: '文案' },
  chart: { title: '文案', type: '数据', unit: '数据', series: '数据' },
  datacard: { title: '文案', items: '数据' },
  compare: { left: '对比', right: '对比' },
  reveal: { title: '文案', items: '内容' },
  slide: { title: '文案', items: '内容' },
  timeline: { title: '文案', items: '时间线' },
  formula: { title: '文案', expression: '内容', terms: '内容' },
  diagram: { title: '文案', center: '结构', nodes: '结构' },
  fontspec: { title: '文案', sample: '字体', families: '字体' },
  wavespec: { title: '文案', bars: '样式' },
  rhythm: { title: '文案', rows: '节奏' },
  still_kenburns: { zoomFrom: '画面', zoomTo: '画面' },
  talking: { src: '画面', fit: '画面', dim: '画面', round: '画面', startFromSec: '时间' },
  broll: { src: '画面', fit: '画面', dim: '画面', startFromSec: '时间', speed: '时间', clipDurSec: '时间', loop: '时间' },
  pip: { bg: '画面', src: '画面', corner: '画面', size: '画面', radius: '画面', dim: '画面', startFromSec: '时间' },
};
function inspGroup(kind, path) {
  const m = GROUP_MAP[kind] ?? {};
  for (const [k, g] of Object.entries(m)) if (path === k || path.startsWith(k + '.')) return g;
  return '参数';
}
function fieldEl(kind, shot, path, type, onSave) {
  const wrap = el('div', 'insp-field');
  const short = path.split('.').pop();
  wrap.appendChild(el('label', null, FIELD_LABELS[short] ?? short));
  let input;
  if (type && type.select) {
    input = el('select');
    for (const o of type.select) {
      const opt = el('option', null, o);
      opt.value = o;
      input.appendChild(opt);
    }
  } else {
    input = el('input');
    input.type = type === 'number' ? 'number' : 'text';
    input.step = 'any';
  }
  input.value = getPath(shot.params, path) ?? '';
  input.addEventListener('change', () => {
    const v = type === 'number' ? Number(input.value) : input.value;
    onSave(path, v);
  });
  wrap.appendChild(input);
  return wrap;
}

function renderInspector(shot) {
  const box = $('#inspector');
  box.innerHTML = '';
  $('#inspKind').textContent = shot ? shot.kind : '';
  if (!shot) return;
  const form = FORMS[shot.kind];
  if (!form) {
    box.appendChild(el('div', 'hint', '这个镜型暂无可编辑参数'));
    return;
  }

  const save = (path, value) => saveParams(shot, path, value);
  let lastGroup = null;
  const addGroup = (g) => {
    if (!g || g === lastGroup) return;
    lastGroup = g;
    box.appendChild(el('div', 'insp-group', g));
  };

  // 入场转场
  addGroup('转场');
  {
    const tw = el('div', 'insp-field');
    tw.appendChild(el('label', null, '入场转场'));
    const line = el('div', 'insp-row');
    const sel = el('select');
    for (const t of TRANSITIONS) {
      const o = el('option', null, t);
      o.value = t;
      sel.appendChild(o);
    }
    sel.value = shot.transitionIn?.type ?? 'none';
    const dur = el('input');
    dur.type = 'number';
    dur.step = '0.1';
    dur.title = '秒';
    dur.value = shot.transitionIn?.dur ?? 0.4;
    const commit = () =>
      timelineCmd('set-transition', { itemId: shot.id, type: sel.value, dur: Number(dur.value) || 0.4 }, { requireSelection: false });
    sel.addEventListener('change', commit);
    dur.addEventListener('change', commit);
    line.appendChild(sel);
    line.appendChild(dur);
    tw.appendChild(line);
    box.appendChild(tw);
  }

  for (const [path, type] of Object.entries(form)) {
    addGroup(inspGroup(shot.kind, path));
    if (type && type.list) {
      const wrap = el('div', 'insp-field');
      wrap.appendChild(el('label', null, path));
      const arr = getPath(shot.params, path) ?? [];
      arr.forEach((row, i) => {
        const line = el('div', 'insp-row');
        for (const [f, ft] of Object.entries(type.list)) {
          const inp = el('input');
          inp.placeholder = f;
          inp.value = row?.[f] ?? '';
          inp.addEventListener('change', () => {
            const next = JSON.parse(JSON.stringify(getPath(shot.params, path) ?? []));
            next[i][f] = ft === 'number' ? Number(inp.value) : inp.value;
            saveParams(shot, path, next);
          });
          line.appendChild(inp);
        }
        const del = el('button', 'insp-del', '×');
        del.addEventListener('click', () => {
          const next = JSON.parse(JSON.stringify(getPath(shot.params, path) ?? []));
          next.splice(i, 1);
          saveParams(shot, path, next);
        });
        line.appendChild(del);
        wrap.appendChild(line);
      });
      const add = el('button', 'insp-add', '+ 添加一行');
      add.addEventListener('click', () => {
        const next = JSON.parse(JSON.stringify(getPath(shot.params, path) ?? []));
        const blank = {};
        for (const f of Object.keys(type.list)) blank[f] = f === 'value' || f === 'beats' ? 0 : '';
        next.push(blank);
        saveParams(shot, path, next);
      });
      wrap.appendChild(add);
      box.appendChild(wrap);
    } else if (type && type.strings) {
      const wrap = el('div', 'insp-field');
      wrap.appendChild(el('label', null, path));
      const arr = getPath(shot.params, path) ?? [];
      arr.forEach((v, i) => {
        const line = el('div', 'insp-row');
        const inp = el('input');
        inp.value = v ?? '';
        inp.addEventListener('change', () => {
          const next = JSON.parse(JSON.stringify(getPath(shot.params, path) ?? []));
          next[i] = inp.value;
          saveParams(shot, path, next);
        });
        line.appendChild(inp);
        const del = el('button', 'insp-del', '×');
        del.addEventListener('click', () => {
          const next = JSON.parse(JSON.stringify(getPath(shot.params, path) ?? []));
          next.splice(i, 1);
          saveParams(shot, path, next);
        });
        line.appendChild(del);
        wrap.appendChild(line);
      });
      const add = el('button', 'insp-add', '+ 添加一条');
      add.addEventListener('click', () => {
        const next = JSON.parse(JSON.stringify(getPath(shot.params, path) ?? []));
        next.push('');
        saveParams(shot, path, next);
      });
      wrap.appendChild(add);
      box.appendChild(wrap);
    } else {
      box.appendChild(fieldEl(shot.kind, shot, path, type, save));
    }
  }
}

async function saveParams(shot, path, value) {
  const params = JSON.parse(JSON.stringify(shot.params ?? {}));
  setPath(params, path, value);
  const idx = state.doc.items.findIndex((i) => i.id === shot.id);
  setSaveState('保存中…');
  const { ok, status, body } = await api(`/api/doc/${state.id}/set-kind`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ baseVersion: state.version, itemId: shot.id, kind: shot.kind, params }),
  });
  if (status === 409) {
    toast('版本冲突，已重新加载');
    await loadDoc(state.id);
    return;
  }
  if (!ok) { setSaveState('保存失败', false); return toast(body.error ?? '保存失败'); }
  setSaveState(`已保存 v${body.version}`);
  state.version = body.version;
  shot.params = params;
  renderInspector(shot);
  renderShots();
  selectShot(shot);
  if (body.compliance) renderCompliance(body.compliance);
  toast(`已保存 v${body.version}`);
  scheduleRealFrame();
}

/* ---------- 保存状态 / 版本 ---------- */

function setSaveState(text, ok = true) {
  const elx = $('#saveState');
  if (!elx) return;
  elx.textContent = text;
  elx.style.color = ok ? 'var(--tx3)' : 'var(--risk)';
}

async function openVersions() {
  try {
  const { ok, body } = await api(`/api/doc/${state.id}/versions`);
  if (!ok) return toast(body.error ?? '版本列表失败');
  const box = $('#verList');
  box.innerHTML = '';
  const versions = (body.versions ?? []).slice().reverse();
  for (const v of versions) {
    const row = el('div', 'verrow');
    row.appendChild(el('span', 'v', `v${v}`));
    const diff = el('span', 'diff', v === state.version ? '当前版本' : '');
    row.appendChild(diff);
    if (v !== state.version) {
      const cmp = el('button', 'tbtn', '对比');
      cmp.style.padding = '2px 8px';
      cmp.addEventListener('click', async () => {
        diff.textContent = '对比中…';
        const a = await api(`/api/doc/${state.id}/version/${v}`);
        if (!a.ok) { diff.textContent = '读取失败'; return; }
        diff.textContent = summarizeDiff(a.body.doc, state.doc);
      });
      const res = el('button', 'tbtn', '恢复');
      res.style.padding = '2px 8px';
      res.addEventListener('click', async () => {
        if (!confirm(`恢复到 v${v}？当前内容会成为新版本，可再撤销`)) return;
        const r = await api(`/api/doc/${state.id}/restore`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ baseVersion: state.version, version: v }),
        });
        if (!r.ok) return toast(r.body.error ?? '恢复失败');
        $('#verModal').hidden = true;
        await loadDoc(state.id);
        toast(`已恢复到 v${v}（新版本 v${r.body.version}）`);
      });
      row.appendChild(cmp);
      row.appendChild(res);
    }
    box.appendChild(row);
  }
  $('#verModal').hidden = false;
  } catch (e) {
    toast(`版本加载失败：${e.message}`);
  }
}

function summarizeDiff(oldDoc, curDoc) {
  const oldItems = oldDoc.items ?? [];
  const curItems = curDoc.items ?? [];
  const key = (i) => `${i.type}:${i.id}`;
  const oldMap = new Map(oldItems.map((i) => [key(i), i]));
  const curMap = new Map(curItems.map((i) => [key(i), i]));
  const added = [...curMap.keys()].filter((k) => !oldMap.has(k));
  const removed = [...oldMap.keys()].filter((k) => !curMap.has(k));
  const changed = [...curMap.keys()].filter((k) => oldMap.has(k) && JSON.stringify(oldMap.get(k)) !== JSON.stringify(curMap.get(k)));
  const dur = (d) => ((d.items ?? []).reduce((a, i) => Math.max(a, i.from + i.durationInFrames), 0) / (d.project?.fps ?? 30)).toFixed(1);
  const shots = (d) => (d.items ?? []).filter((i) => i.type === 'composite').length;
  return `镜 ${shots(oldDoc)}→${shots(curDoc)}，${dur(oldDoc)}s→${dur(curDoc)}s` +
    (added.length ? `；新增 ${added.slice(0, 3).join(',')}` : '') +
    (removed.length ? `；删除 ${removed.slice(0, 3).join(',')}` : '') +
    (changed.length ? `；改动 ${changed.slice(0, 3).join(',')}` : '') +
    (!added.length && !removed.length && !changed.length ? '；无差异' : '');
}

/* ---------- 合规 ---------- */

async function loadCompliance() {
  const { ok, body } = await api(`/api/doc/${state.id}/compliance`);
  if (!ok) return;
  renderCompliance(body);
}

function renderCompliance(c) {
  const box = $('#compliance');
  box.innerHTML = '';
  const badge = el('span', `badge ${c.blocked ? 'bad' : 'ok'}`, c.blocked ? `违规 ${c.blockCount} 处` : '合规');
  box.appendChild(badge);
  if (c.warnCount) box.appendChild(el('span', 'hint', ` · 提醒 ${c.warnCount}`));
  if (c.hits?.length) {
    const ul = el('ul', 'hits');
    for (const h of c.hits.slice(0, 8)) {
      ul.appendChild(el('li', null, `${h.severity === 'block' ? '拦' : '警'} ${h.word}（${h.itemId}）${h.suggest ? ' → ' + h.suggest : ''}`));
    }
    box.appendChild(ul);
  }
}

/* ---------- 播放 ---------- */

function setPlaying(on) {
  state.playing = on;
  const btn = $('#playBtn');
  if (btn) btn.textContent = on ? '⏸ 暂停' : '▶ 播放';
  if (!on) {
    if (state.raf) cancelAnimationFrame(state.raf);
    state.raf = null;
    return;
  }
  state.lastTs = performance.now();
  const tick = (ts) => {
    if (!state.playing) return;
    const dt = Math.min(120, ts - state.lastTs);
    state.lastTs = ts;
    const total = totalFrames();
    let next = state.playhead + (dt / 1000) * fps();
    if (next >= total - 1) {
      next = total - 1;
      setPlaying(false);
    }
    const shot = shots().find((s) => next >= s.from && next < s.from + s.durationInFrames);
    state.playhead = next;
    $('#ph').style.left = `${(next / Math.max(1, total)) * 100}%`;
    $('#tlInfo').textContent = `${fmt(next / fps())} / ${fmt(total / fps())}`;
    if (shot && shot.id !== state.selected?.id) selectShot(shot);
    state.raf = requestAnimationFrame(tick);
  };
  state.raf = requestAnimationFrame(tick);
}

/* ---------- 快捷键 ---------- */

function bindKeys() {
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    const meta = e.metaKey || e.ctrlKey;
    if (e.code === 'Space') {
      // 焦点在按钮上时交给按钮自身（避免 keydown+keyup 双触发）
      if (t && t.tagName === 'BUTTON') return;
      e.preventDefault();
      setPlaying(!state.playing);
      return;
    }
    if (meta && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      return timelineCmd('undo', {});
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      const sel = selectedShots();
      if (!sel.length) return;
      e.preventDefault();
      return timelineCmd('batch-delete', { ranges: sel.map((s) => ({ from: s.from, to: s.from + s.durationInFrames })) });
    }
    if (e.key.toLowerCase() === 's') {
      const s = state.selected;
      if (!s) return;
      const local = state.playhead - s.from;
      if (local <= 0 || local >= s.durationInFrames) return toast('把播放头放到这一镜内部再切');
      return timelineCmd('split', { itemId: s.id, localFrame: local });
    }
    if (e.key.toLowerCase() === 'd') {
      const sel = selectedShots();
      if (!sel.length) return;
      return timelineCmd('batch-duplicate', { itemIds: sel.map((s) => s.id) });
    }
    if (e.key === 'Escape') {
      if (!$('#helpModal').hidden) return openHelp(false);
      if (!$('#verModal').hidden) return ($('#verModal').hidden = true);
      setPlaying(false);
      return;
    }
    if (e.key === '?') {
      e.preventDefault();
      return openHelp();
    }
  });
}

/* ---------- 时间轴命令 ---------- */

async function timelineCmd(cmd, payload, opts = {}) {
  setSaveState('保存中…');
  if (opts.requireSelection !== false && !state.selected) return toast('先选一个镜头');
  const { ok, status, body } = await api(`/api/doc/${state.id}/${cmd}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, baseVersion: state.version }),
  });
  if (status === 409) {
    toast('版本冲突，已重新加载');
    await loadDoc(state.id);
    return false;
  }
  if (!ok) return toast(body.error ?? '操作失败'), false;
  await loadDoc(state.id);
  setSaveState(`已保存 v${body.version}`);
  toast(`已应用（v${body.version}）`);
  scheduleRealFrame();
  return true;
}

function bindTimeline() {
  $('#splitBtn').addEventListener('click', () => {
    const audio = selectedAudioItem();
    if (audio) {
      const local = state.playhead - audio.from;
      if (local <= 0 || local >= audio.durationInFrames) return toast('把播放头放到音频块内部（不要贴边）再切');
      return timelineCmd('split', { itemId: audio.id, localFrame: local }, { requireSelection: false });
    }
    const s = state.selected;
    if (!s) return toast('先选一个镜头或音频块');
    const local = state.playhead - s.from;
    if (local <= 0 || local >= s.durationInFrames) return toast('把播放头放到这一镜内部（不要贴边）再切');
    return timelineCmd('split', { itemId: s.id, localFrame: local });
  });
  $('#audioSplitBtn').addEventListener('click', () => {
    const audio = selectedAudioItem();
    if (!audio) return toast('先点一个音频块');
    const local = state.playhead - audio.from;
    if (local <= 0 || local >= audio.durationInFrames) return toast('把播放头放到音频块内部再切');
    return timelineCmd('split', { itemId: audio.id, localFrame: local }, { requireSelection: false });
  });
  $('#audioDelBtn').addEventListener('click', () => {
    const audio = selectedAudioItem();
    if (!audio) return toast('先点一个音频块');
    if (!confirm(`删除音频 ${audio.id}？本轨后面内容会左移`)) return;
    state.selectedAudio = null;
    return timelineCmd('delete-audio', { itemId: audio.id }, { requireSelection: false });
  });
  $('#audioDupBtn').addEventListener('click', () => {
    const audio = selectedAudioItem();
    if (!audio) return toast('先点一个音频块');
    return timelineCmd('duplicate-audio', { itemId: audio.id }, { requireSelection: false });
  });
  $('#lcutBtn').addEventListener('click', () => timelineCmd('apply-lcut', { lcut: 0.3 }, { requireSelection: false }));
  $('#delBtn').addEventListener('click', () => {
    const sel = selectedShots();
    if (!sel.length) return toast('先选镜头');
    if (!confirm(`删除 ${sel.length} 个镜头？后面的内容会左移`)) return;
    if (sel.length === 1) {
      const s = sel[0];
      return timelineCmd('ripple-delete', { from: s.from, to: s.from + s.durationInFrames });
    }
    return timelineCmd('batch-delete', { ranges: sel.map((s) => ({ from: s.from, to: s.from + s.durationInFrames })) });
  });
  $('#insBtn').addEventListener('click', () => {
    const s = state.selected;
    if (!s) return toast('先选一个镜头');
    return timelineCmd('insert', {
      atFrame: s.from + s.durationInFrames,
      item: { type: 'composite', track: 't_video', from: 0, durationInFrames: 60, kind: 'bigword', params: { lines: [{ text: '新卡片' }] } },
    });
  });
  $('#dupBtn').addEventListener('click', () => {
    const sel = selectedShots();
    if (!sel.length) return toast('先选镜头');
    if (sel.length === 1) return timelineCmd('duplicate', { itemId: sel[0].id });
    return timelineCmd('batch-duplicate', { itemIds: sel.map((s) => s.id) });
  });
  $('#headBtn').addEventListener('click', () => {
    const id = $('#tplHead').value;
    if (!id) return toast('先选一个片头模板');
    return timelineCmd('apply-template', { templateId: id }, { requireSelection: false });
  });
  $('#tailBtn').addEventListener('click', () => {
    const id = $('#tplTail').value;
    if (!id) return toast('先选一个片尾模板');
    return timelineCmd('apply-template', { templateId: id }, { requireSelection: false });
  });
  $('#sfxBtn').addEventListener('click', () => timelineCmd('add-transition-sfx', {}, { requireSelection: false }));
$('#jcutBtn').addEventListener('click', () => timelineCmd('apply-jcut', { jcut: 0.3 }, { requireSelection: false }));
$('#animBtn').addEventListener('click', () => timelineCmd('apply-caption-animation', { inAnim: 'fade', outAnim: 'fade' }, { requireSelection: false }));
$('#karaokeBtn').addEventListener('click', () => timelineCmd('toggle-karaoke', { on: true }, { requireSelection: false }));
$('#numHlBtn').addEventListener('click', () => timelineCmd('apply-highlights', { mode: 'numbers' }, { requireSelection: false }));
$('#styleBtn').addEventListener('click', () => timelineCmd('apply-sentence-styles', { preset: 'title-accent' }, { requireSelection: false }));
$('#biBatchBtn').addEventListener('click', () => timelineCmd('set-bilingual-batch', { mode: $('#biMode').value }, { requireSelection: false }));
$('#biBtn').addEventListener('click', () => {
  const id = state.selected;
  if (!id) return toast('先选一个镜头');
  return timelineCmd('toggle-bilingual', { shotId: id }, { requireSelection: false });
});
  $('#bgmBtn').addEventListener('click', () => {
    const id = $('#bgmSel').value;
    if (!id) return toast('先选一首配乐');
    return timelineCmd('add-bgm', { trackId: id }, { requireSelection: false });
  });
  $('#undoBtn').addEventListener('click', () => timelineCmd('undo', {}));
}

/* ---------- 出片 ---------- */

async function doRender() {
  if (state.rendering) return;
  state.rendering = true;
  $('#renderBtn').disabled = true;
  const box = $('#jobBox');
  box.innerHTML = '<div class="hint">已提交渲染…</div>';

  const { ok, status, body } = await api('/api/render', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ docId: state.id, voDir: 'build/vo', withoutCaptions: $('#noCap')?.checked === true, quality: $('#renderQuality')?.value ?? '1080p' }),
  });

  if (status === 422) {
    state.rendering = false;
    $('#renderBtn').disabled = false;
    box.innerHTML = `<div class="badge bad">被合规拦下</div><ul class="hits"></ul>`;
    const ul = box.querySelector('.hits');
    for (const h of body.hits ?? []) ul.appendChild(el('li', null, `${h.word}（${h.itemId}）`));
    return;
  }
  if (!ok) {
    state.rendering = false;
    $('#renderBtn').disabled = false;
    return toast(body.error ?? '渲染提交失败');
  }

  pollJob(body.jobId);
}

function pollJob(jobId) {
  const box = $('#jobBox');
  box.innerHTML = '<div class="hint">渲染中…</div><div class="bar"><i></i></div><div class="hint stage">排队</div>';
  clearInterval(state.jobTimer);
  state.jobTimer = setInterval(async () => {
    const { ok, body } = await api(`/api/jobs/${jobId}`);
    if (!ok) return;
    const pct = Math.round((body.progress ?? 0) * 100);
    box.querySelector('.bar i').style.width = `${pct}%`;
    const stage = (body.stages ?? []).find((s) => s.state === 'running');
    box.querySelector('.stage').textContent = `${body.status} ${pct}%${stage?.detail ? ' · ' + stage.detail : ''}`;

    if (body.status === 'done' || body.status === 'failed') {
      clearInterval(state.jobTimer);
      state.rendering = false;
      $('#renderBtn').disabled = false;
      if (body.status === 'failed') {
        box.querySelector('.stage').textContent = `失败：${body.error ?? ''}`;
        return;
      }
      const video = el('video');
      video.controls = true;
      video.src = `/api/jobs/${jobId}/file?t=${Date.now()}`;
      box.appendChild(video);
      const dl = $('#download');
      dl.href = `/api/jobs/${jobId}/file`;
      dl.style.display = 'block';
      toast('成片已就绪');
    }
  }, 1500);
}

async function loadMusic() {
  try {
    const { ok, body } = await api('/api/music');
    if (!ok) return;
    const box = $('#bgmSel');
    box.innerHTML = '';
    for (const t of body.tracks ?? []) {
      const o = el('option', null, `${t.title}${t.mood ? ' · ' + t.mood : ''}`);
      o.value = t.id;
      box.appendChild(o);
    }
  } catch {
    /* 音乐不可用不影响编辑 */
  }
}

async function loadTemplates() {
  try {
    const { ok, body } = await api('/api/templates');
    if (!ok) return;
    const fill = (sel, position) => {
      const box = $(sel);
      box.innerHTML = '';
      for (const t of body.templates.filter((x) => x.position === position)) {
        const o = el('option', null, t.label);
        o.value = t.id;
        box.appendChild(o);
      }
    };
    fill('#tplHead', 'head');
    fill('#tplTail', 'tail');
  } catch {
    /* 模板不可用不影响编辑 */
  }
}

/* ---------- 启动 ---------- */

$('#docSelect').addEventListener('change', (e) => loadDoc(e.target.value));
$('#renderBtn').addEventListener('click', doRender);
bindTimeline();
state.autoReal = localStorage.getItem('maicut.autoReal') === '1' || Q0.get('auto') === '1';
$('#autoRealBtn').classList.toggle('ghost', !state.autoReal);
loadMusic();
loadTemplates();
bindWave();
$('#zoomInBtn').addEventListener('click', () => {
  state.zoom = Math.min(12, +(state.zoom * 1.5).toFixed(2));
  renderTimeline();
  const scroll = $('#tlScroll');
  const total = Math.max(1, totalFrames());
  scroll.scrollLeft = (state.playhead / total) * scroll.scrollWidth - scroll.clientWidth / 2;
});
$('#tracksBtn').addEventListener('click', () => {
  state.showTracks = !state.showTracks;
  $('#tracksBtn').classList.toggle('ghost', !state.showTracks);
  renderTimeline();
});
$('#zoomOutBtn').addEventListener('click', () => {
  state.zoom = Math.max(1, +(state.zoom / 1.5).toFixed(2));
  renderTimeline();
});
bindTimelineDrag();
bindKeys();
async function loadAvatarAssets(keep) {
  const sel = $('#newAvatarSrc');
  if (!sel) return;
  const cur = keep ?? sel.value;
  const { ok, body } = await api('/api/assets?kind=image,video');
  if (!ok) return;
  sel.innerHTML = '<option value="">选择素材库中的人像图/视频…</option>';
  for (const a of body.assets ?? []) {
    const o = el('option');
    o.value = a.url;
    o.textContent = `${a.type === 'image' ? '图片' : '视频'} · ${a.folder}/${a.name}`;
    sel.appendChild(o);
  }
  if (cur && [...sel.options].some((o) => o.value === cur)) sel.value = cur;
}

async function uploadAvatarAsset(file) {
  const status = $('#newStatus');
  status.textContent = `上传 ${file.name}…`;
  try {
    const q = new URLSearchParams({ filename: file.name, kind: file.type.startsWith('image/') ? 'image' : 'video' });
    const r = await fetch(`/api/assets?${q}`, { method: 'POST', body: file });
    const b = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(b.error ?? `HTTP ${r.status}`);
    await loadAvatarAssets(b.url);
    status.textContent = `已上传：${b.url}`;
    toast('人像素材已入库');
  } catch (e) {
    status.textContent = `上传失败：${e.message}`;
    toast(`上传失败：${e.message}`);
  }
}

function openNew(show) {
  const m = $('#newModal');
  m.hidden = show === undefined ? !m.hidden : !show;
  if (show) { $('#newScript').focus(); void loadAvatarAssets(); }
}

/** 口播视频上传：XHR 才能拿上传进度；服务端处理阶段单独提示 */
function uploadVideo(file, title, onProgressTemplate, enhance = {}) {
  return new Promise((resolve, reject) => {
    const q = new URLSearchParams({ filename: file.name });
    if (title) q.set('title', title);
    const e = [enhance.audio ? 'audio' : '', enhance.stabilize ? 'stabilize' : ''].filter(Boolean).join(',');
    if (e) q.set('enhance', e);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/ingest/video?${q.toString()}`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgressTemplate(e.loaded / e.total);
    };
    xhr.upload.onload = () => onProgressTemplate(1);
    xhr.onload = () => {
      let body = {};
      try { body = JSON.parse(xhr.responseText); } catch { /* 非 JSON */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body);
      else reject(new Error(body.error ?? `HTTP ${xhr.status}`));
    };
    xhr.onerror = () => reject(new Error('网络错误'));
    xhr.onabort = () => reject(new Error('已取消'));
    xhr.send(file);
  });
}

async function importVideoProject() {
  const input = $('#newVideoFile');
  const file = input?.files?.[0];
  if (!file) return toast('先选择一个口播视频');
  const go = $('#newVideoGo');
  const status = $('#newVideoStatus');
  go.disabled = true;
  const show = (ratio) => {
    status.textContent = ratio < 1 ? `上传中 ${Math.round(ratio * 100)}%…` : '已上传，正在抽音 + 识别（长视频约 1–2 分钟）…';
  };
  show(0);
  try {
    const body = await uploadVideo(file, $('#newVideoTitle').value.trim(), show, { audio: $('#newEnhanceAudio')?.checked === true, stabilize: $('#newEnhanceStabilize')?.checked === true });
    const enh = body.enhancements?.length ? ` · 已增强 ${body.enhancements.join('/')}` : '';
    status.textContent = `识别完成：${body.sentences} 句 / ${Number(body.durationSec).toFixed(1)}s${enh}，加载中…`;
    openNew(false);
    await loadDocs();
    await loadDoc(body.id);
    setSaveState(`已保存 v${state.version}`);
    toast(`口播视频已导入 ${body.id}（${body.sentences} 句）`);
    status.textContent = '';
    input.value = '';
  } catch (e) {
    status.textContent = `导入失败：${e.message}`;
    toast(`导入失败：${e.message}`);
  } finally {
    go.disabled = false;
  }
}

function toggleNewAvatarFields() {
  const isAvatar = $('#newStyle').value === 'avatar';
  $('#newAvatarFields').hidden = !isAvatar;
}
$('#newStyle').addEventListener('change', toggleNewAvatarFields);

async function createNewProject() {  const script = $('#newScript').value.trim();
  if (!script) return toast('先粘贴文案');
  const status = $('#newStatus');
  const go = $('#newGo');
  go.disabled = true;
  status.textContent = '生成中：逐句配音 + 排镜…';
  try {
    const { ok, body } = await api('/api/new-project', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ aspect: $('#newAspect').value, voice: $('#newVoice').value, style: $('#newStyle').value, broll: $('#newBroll').checked, brollInterval: Number($('#newBrollInterval').value), jcutSec: $('#newJcut').checked ? 0.3 : 0, script, ...($('#newStyle').value === 'avatar' ? { avatarSrc: $('#newAvatarSrc').value.trim(), avatarConsentId: $('#newAvatarConsent').value.trim(), avatarMaxSec: Number($('#newAvatarMax').value) || 45 } : {}) }),
    });
    if (!ok) throw new Error(body.error ?? '生成失败');
    const warn = body.warnings?.length ? `；${body.warnings.join('；')}` : '';
    status.textContent = `已生成 ${body.sentences} 句${warn}，加载中…`;
    openNew(false);
    await loadDocs();
    await loadDoc(body.id);
    setSaveState(`已保存 v${state.version}`);
    toast(`新项目 ${body.id} 已生成${body.warnings?.length ? `（${body.warnings.length} 条提示）` : ''}`);
  } catch (e) {
    status.textContent = e.message;
    toast(`生成失败：${e.message}`);
  } finally {
    go.disabled = false;
  }
}

function openHelp(show) {
  const m = $('#helpModal');
  m.hidden = show === undefined ? !m.hidden : !show;
}
$('#newBtn').addEventListener('click', () => openNew(true));
$('#newClose').addEventListener('click', () => openNew(false));
$('#newModal').addEventListener('click', (e) => { if (e.target.id === 'newModal') openNew(false); });
$('#newGo').addEventListener('click', createNewProject);
$('#newVideoGo').addEventListener('click', importVideoProject);
$('#newAvatarFile').addEventListener('change', (e) => { const f = e.target.files?.[0]; if (f) void uploadAvatarAsset(f); });
$('#newVideoFile').addEventListener('change', (e) => {
  const f = e.target.files?.[0];
  const title = $('#newVideoTitle');
  if (f && !title.value.trim()) title.value = f.name.replace(/\.[^.]+$/, '');
});
$('#helpBtn').addEventListener('click', () => openHelp(true));
$('#helpClose').addEventListener('click', () => openHelp(false));
$('#helpModal').addEventListener('click', (e) => { if (e.target.id === 'helpModal') openHelp(false); });
$('#fcpBtn').addEventListener('click', async () => {
  const btn = $('#fcpBtn');
  btn.disabled = true;
  toast('正在生成 FCP7 XML…');
  try {
    const r = await fetch(`/api/doc/${state.id}/export/fcp7`, { method: 'POST' });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `HTTP ${r.status}`);
    const blob = await r.blob();
    let warns = [];
    try { warns = JSON.parse(decodeURIComponent(r.headers.get('X-Export-Warnings') ?? '[]')); } catch { /* ignore */ }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${state.id}-fcp7.xml`;
    a.click();
    URL.revokeObjectURL(a.href);
    if (warns.length) {
      console.warn('[fcp7] 导出提示', warns);
      toast(`FCP7 XML 已下载，但有 ${warns.length} 条提示：${String(warns[0]).slice(0, 60)}`);
    } else {
      toast('FCP7 XML 已下载（Premiere / DaVinci 可导入）');
    }
  } catch (e) {
    toast(`导出失败：${e.message}`);
  } finally {
    btn.disabled = false;
  }
});
$('#jyBtn').addEventListener('click', async () => {
  const btn = $('#jyBtn');
  btn.disabled = true;
  toast('正在生成剪映草稿…');
  try {
    const r = await fetch(`/api/doc/${state.id}/export/jianying`, { method: 'POST' });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `HTTP ${r.status}`);
    const blob = await r.blob();
    let warns = [];
    try { warns = JSON.parse(decodeURIComponent(r.headers.get('X-Draft-Warnings') ?? '[]')); } catch { /* ignore */ }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${state.id}-jianying.zip`;
    a.click();
    URL.revokeObjectURL(a.href);
    if (warns.length) {
      console.warn('[jianying] 导出提示', warns);
      toast(`剪映草稿已下载，但有 ${warns.length} 条提示：${String(warns[0]).slice(0, 60)}`);
    } else {
      toast('剪映草稿已下载（解压后放入剪映草稿目录）');
    }
  } catch (e) {
    toast(`导出失败：${e.message}`);
  } finally {
    btn.disabled = false;
  }
});
$('#srtBtn').addEventListener('click', () => {
  const a = document.createElement('a');
  const lang = $('#srtLang')?.value ?? 'zh';
  a.href = `/api/doc/${state.id}/subtitles.srt?lang=${lang}`;
  a.download = `${state.id}.srt`;
  a.click();
});
$('#transBtn').addEventListener('click', async () => {
  const btn = $('#transBtn');
  btn.disabled = true;
  toast('正在翻译字幕…');
  try {
    const r = await api(`/api/doc/${state.id}/translate-captions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ baseVersion: state.version }),
    });
    if (!r.ok) throw new Error(r.body.error ?? '翻译失败');
    await loadDoc(state.id);
    toast(`已翻译 ${r.body.count} 条字幕（v${r.body.version}）`);
  } catch (e) {
    toast(`翻译失败：${e.message}`);
  } finally {
    btn.disabled = false;
  }
});
$('#renameProjBtn').addEventListener('click', async () => {
  const cur = state.docs.find((d) => d.id === state.id);
  const name = prompt('项目名（最多 40 字）', cur?.name || state.id);
  if (name == null) return;
  const r = await api(`/api/doc/${state.id}/meta`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!r.ok) return toast(r.body.error ?? '重命名失败');
  await loadDocs();
  await loadDoc(state.id);
  toast(`已重命名为「${r.body.name}」`);
});
$('#delProjBtn').addEventListener('click', async () => {
  if (!confirm(`删除项目「${state.id}」？含全部版本历史，不可恢复`)) return;
  const r = await api(`/api/doc/${state.id}`, { method: 'DELETE' });
  if (!r.ok) return toast(r.body.error ?? '删除失败');
  toast('已删除');
  await loadDocs();
});
$('#verBtn').addEventListener('click', openVersions);
$('#verClose').addEventListener('click', () => ($('#verModal').hidden = true));
$('#verModal').addEventListener('click', (e) => { if (e.target.id === 'verModal') $('#verModal').hidden = true; });
$('#realBtn').addEventListener('click', () => renderRealFrame());
$('#autoRealBtn').addEventListener('click', () => {
  state.autoReal = !state.autoReal;
  localStorage.setItem('maicut.autoReal', state.autoReal ? '1' : '0');
  $('#autoRealBtn').classList.toggle('ghost', !state.autoReal);
  if (state.autoReal) scheduleRealFrame(200);
});
$('#playBtn').addEventListener('click', () => setPlaying(!state.playing));
$('#chatSend').addEventListener('click', sendChat);
$('#enhanceBtn').addEventListener('click', () => openEnhance(true));
$('#enhanceClose').addEventListener('click', () => openEnhance(false));
$('#enhanceModal').addEventListener('click', (e) => { if (e.target.id === 'enhanceModal') openEnhance(false); });
$('#enhanceGo').addEventListener('click', runEnhanceBatch);
$('#enhanceCancel').addEventListener('click', async () => {
  if (!state.enhanceJobId) return;
  const { ok, body } = await api(`/api/enhance/jobs/${state.enhanceJobId}`, { method: 'DELETE' });
  if (ok) toast('取消中，已完成项会保留'); else toast(body.error ?? '取消失败');
});
$('#avatarPlanBtn').addEventListener('click', avatarPlan);
$('#avatarGenBtn').addEventListener('click', avatarGenerate);
$('#chatInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); sendChat(); } });

/* P0：右栏 Tabs */
function setupSideTabs() {
  const tabs = [...document.querySelectorAll('.side-tab')];
  const panes = [...document.querySelectorAll('.tab-pane')];
  const activate = (name) => {
    for (const t of tabs) {
      const on = t.dataset.tab === name;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    }
    for (const p of panes) p.classList.toggle('active', p.dataset.pane === name);
  };
  for (const t of tabs) t.addEventListener('click', () => activate(t.dataset.tab));
  if (tabs.length) activate(tabs[0].dataset.tab);
}
setupSideTabs();

const qt = new URLSearchParams(location.search).get('t');
loadDocs()
  .then(async () => {
    if (qt != null) seek(Number(qt) || 0);
    if (Q0.get('versions') === '1') setTimeout(() => openVersions(), 600);
    if (Q0.get('help') === '1') openHelp(true);
    if (Q0.get('new') === '1') openNew(true);
  })
  .catch((e) => toast(`加载失败：${e.message}`));
