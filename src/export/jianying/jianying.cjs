'use strict';
/* 分镜台 cfg → 剪映专业版草稿（纯 JS，零外部依赖）
 *
 * 与 cfg2jianying.py 等价，但不需要 Python / Pillow / pyJianYingDraft：
 *   - 草稿 JSON 直接构造（模板来自 pyJianYingDraft 的 draft_content_template.json）
 *   - 卡片底板 / 标注形状用自带的极简 PNG 光栅器生成
 *   - 打包用自带的 zip 编码器
 *
 * 用法：
 *   const { build } = require('./jianying');
 *   const { files, draftId, total } = await build(cfg, { assets, baseDir });
 *   files 是 [{ name, data:Buffer }]，name 形如 '<draftId>/draft_info.json'
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Canvas, rgb } = require('./jy_png.cjs');
const { zip } = require('./jy_zip.cjs');
const IDS = require('./jy_ids.cjs');

const SEC = 1e6;
const SIZE_K = 292.0;      // 剪映字号 ≈ 画布像素 / 画布高 * K
const TPL = JSON.parse(fs.readFileSync(path.join(__dirname, 'jy_draft_tpl.json'), 'utf8'));
const META_TPL = JSON.parse(fs.readFileSync(path.join(__dirname, 'jy_meta_tpl.json'), 'utf8'));

// ---------------------------------------------------------------- 映射表
const TRANS = {
  fade: '叠化', dissolve: '色彩溶解',
  slideLeft: '向左', slideRight: '向右', slideUp: '向上', slideDown: '向下',
  wipeLeft: '向左擦除', wipeRight: '向右擦除', wipeUp: '向上擦除', wipeDown: '向下擦除',
  flip: '翻页', clockWipe: '圆形扫描', iris: '圆形遮罩', pushCut: '向左拉屏',
  crossZoom: '快速缩放', zoomInOut: '推近', zoomBlur: '模糊放大',
  dreamyZoom: '模糊放大', filmBurn: '燃烧', linearBlur: '横向模糊',
  bookFlip: '翻书转场', ripple: '水波卷动', crosswarp: '扭曲溶解',
  swap: '叠加', blurSlide: '滑块拼贴',
};

const INTRO = {
  pop: '动感放大', rise: '向上滑动', slideLeft: '向左滑动', slideRight: '向右滑动',
  scale: '放大', fade: '渐显',
};

const TEXT_INTRO = {
  pop: '弹入', rise: '向上滑动', slideUp: '向上滑动',
  slideLeft: '向左滑动', slideRight: '向右滑动',
  scale: '放大', fade: '渐显', typewriter: '打字机_I',
};

const MOOD_SFX = {
  hook: 'whoosh', problem: 'record-scratch', reveal: 'shutter-modern',
  proof: 'ding', compare: 'page-turn', result: 'ding', cta: 'whip', ambient: null,
};

// ---------------------------------------------------------------- 工具
const rid = () => crypto.randomBytes(16).toString('hex');

function hexRgb(h, dflt = [1, 1, 1]) {
  const s = String(h || '').trim().replace(/^#/, '');
  const t = s.length === 3 ? s.split('').map((c) => c + c).join('') : s;
  if (!/^[0-9a-fA-F]{6}$/.test(t)) return dflt;
  return [parseInt(t.slice(0, 2), 16) / 255, parseInt(t.slice(2, 4), 16) / 255,
    parseInt(t.slice(4, 6), 16) / 255];
}

const px2size = (px, H) => Math.max(1, Math.round((Number(px) || 0) / H * SIZE_K * 100) / 100);

/** 粗估文本像素宽：中文 1em，ASCII 0.56em */
function textW(t, size) {
  let w = 0;
  for (const ch of String(t)) w += size * (ch.codePointAt(0) > 0x2e7f ? 1 : 0.56);
  return w;
}

function guessMood(text, i, total) {
  const t = String(text || '');
  if (i === 0) return 'hook';
  if (i === total - 1 && /关注|私信|评论|链接|咨询|联系|扫码/.test(t)) return 'cta';
  if (/翻倍|增长|提升|赚|收益|回报|省下|多卖/.test(t)) return 'result';
  if (/\d+\s*%|百分之|万元|亿元|\d+\s*倍|面积|平米|套|户/.test(t)) return 'proof';
  if (/改造后|焕新|翻新|变成|之后/.test(t)) return 'reveal';
  if (/对比|之前|以前|原来|vs|区别/.test(t)) return 'compare';
  if (/老化|破旧|脏|乱|问题|难|痛点|亏损|空置|漏水|裂缝/.test(t)) return 'problem';
  return 'ambient';
}

/** 读图片宽高（JPEG / PNG） */
function imageSize(buf) {
  try {
    if (buf[0] === 0x89 && buf[1] === 0x50) {              // PNG
      return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
    }
    if (buf[0] === 0xff && buf[1] === 0xd8) {              // JPEG
      let i = 2;
      while (i < buf.length - 9) {
        if (buf[i] !== 0xff) { i++; continue; }
        const mk = buf[i + 1];
        const len = buf.readUInt16BE(i + 2);
        if (mk >= 0xc0 && mk <= 0xcf && mk !== 0xc4 && mk !== 0xc8 && mk !== 0xcc) {
          return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
        }
        i += 2 + len;
      }
    }
    const webp = webpSize(buf);                            // WebP
    if (webp) return webp;
  } catch (e) { /* fallthrough to throw */ }
  /* 0.3 大扫除：删 1080x1920 静默兜底——图读不出尺寸导出的草稿比例就是错的，直接报 */
  throw new Error('jianying: 素材图无法解析尺寸（仅支持 PNG/JPEG/WebP）');
}

/** WebP 尺寸：VP8X(扩展)/VP8(有损)/VP8L(无损) 三种头 */
function webpSize(buf) {
  if (buf.length < 30 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return null;
  const fourcc = buf.toString('ascii', 12, 16);
  if (fourcc === 'VP8X') {
    const w = 1 + (buf.readUIntLE(24) | (buf.readUInt8(26) << 8) | (buf.readUInt8(27) << 16));
    const h = 1 + (buf.readUIntLE(28) | (buf.readUInt8(30) << 8) | (buf.readUInt8(31) << 16));
    return { w, h };
  }
  if (fourcc === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
  if (fourcc === 'VP8L') {
    const b = buf.readUInt32LE(21);
    return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 };
  }
  return null;
}

/** 读 wav 时长（秒），失败给默认值 */
function audioDur(buf, dflt = 8) {
  try {
    if (buf.toString('ascii', 0, 4) === 'RIFF') {
      let i = 12;
      let byteRate = 0;
      let dataLen = 0;
      while (i + 8 <= buf.length) {
        const id = buf.toString('ascii', i, i + 4);
        const sz = buf.readUInt32LE(i + 4);
        if (id === 'fmt ') byteRate = buf.readUInt32LE(i + 16);
        if (id === 'data') { dataLen = sz; break; }
        i += 8 + sz + (sz & 1);
      }
      if (byteRate > 0 && dataLen > 0) return dataLen / byteRate;
    }
  } catch (e) { /* ignore */ }
  return dflt;
}

// ---------------------------------------------------------------- 素材
async function fetchAsset(ref, assets) {
  if (!ref) return null;
  let val = assets && assets[ref];
  if (!val) {
    // cfg 里可能直接给了 URL / data:
    if (/^(https?:|data:)/.test(ref)) val = ref;
  }
  if (!val) return null;
  const name = path.basename(String(ref).split('?')[0]) || ('asset_' + rid().slice(0, 6));
  if (Buffer.isBuffer(val)) return { name, buf: val };
  if (val.startsWith('data:')) {
    const b64 = val.slice(val.indexOf(',') + 1);
    return { name, buf: Buffer.from(b64, 'base64') };
  }
  if (/^https?:\/\//.test(val)) {
    const r = await fetch(val);
    if (!r.ok) throw new Error('下载素材失败 ' + r.status + ' ' + name);
    return { name, buf: Buffer.from(await r.arrayBuffer()) };
  }
  return null;
}

// ---------------------------------------------------------------- 主流程
async function build(cfg, opts = {}) {
  const assets = opts.assets || {};
  const baseDir = (opts.baseDir || '').replace(/\/+$/, '');
  const name = opts.name || 'AI导演草稿';
  const draftId = (opts.draftId || crypto.randomBytes(16).toString('hex')).toUpperCase();

  const proj = cfg.project || {};
  /* 0.3 大扫除：删 720x1280 静默默认。画布只认两处：
     1) cfg.project.width/height（server 已按 look.canvas 填好）
     2) 没填时从 look 解析（cfg._look 优先，其次 global.lookId）
     都取不到 = 配置缺失，throw。 */
  let W = Number(proj.width) || 0;
  let H = Number(proj.height) || 0;
  if (!W || !H) {
    const look = (cfg._look) || (() => {
      const lookId = (cfg.global && cfg.global.lookId) || null;
      if (!lookId) return null;
      try { return require('../config/config-loader').resolveLook(lookId); } catch (e) { return null; }
    })();
    const canvas = look && look.canvas;
    if (!canvas || !Number(canvas.width) || !Number(canvas.height)) {
      throw new Error('jianying: 画布尺寸缺失——cfg.project.width/height 未填且 look.canvas 解析不到（global.lookId=' + ((cfg.global && cfg.global.lookId) || '无') + '）');
    }
    W = Number(canvas.width); H = Number(canvas.height);
  }
  const FPS = Number(proj.fps) || 30;
  const g = cfg.global || {};
  const accent = g.accent || '#e8a33d';
  const gt = g.transition || {};
  const gtrans = gt.type || 'fade';
  const gtransDur = Number(gt.dur) || 0.4;
  const subStyle = g.subtitle || {};
  const shots = cfg.shots || [];
  const warn = [];

  // 时间轴
  const starts = [];
  let t = 0;
  for (const s of shots) { starts.push(t); t += Number(s.dur) || 3; }
  const total = t;

  // 素材落盘（同名去重）
  const files = [];                     // [{name, data}] 相对 draftId/
  const media = new Map();              // 原始 ref → { name, buf }
  const byName = new Map();             // 落盘文件名 → 记录

  async function getMedia(ref) {
    if (!ref) return null;
    if (media.has(ref)) return media.get(ref);
    const got = await fetchAsset(ref, assets);
    if (!got) { warn.push('找不到素材 ' + ref); media.set(ref, null); return null; }
    const rec = byName.get(got.name);
    if (rec) { media.set(ref, rec); return rec; }
    const out = { name: got.name, buf: got.buf };
    byName.set(got.name, out);
    files.push({ name: 'Resources/local/' + got.name, data: got.buf });
    media.set(ref, out);
    return out;
  }

  function putMedia(name, buf) {
    if (byName.has(name)) return byName.get(name);
    const rec = { name, buf };
    byName.set(name, rec);
    files.push({ name: 'Resources/local/' + name, data: buf });
    return rec;
  }

  // ---- 草稿骨架
  const doc = JSON.parse(JSON.stringify(TPL));
  doc.id = draftId;
  doc.name = name;
  doc.duration = Math.round(total * SEC);
  doc.fps = FPS;
  doc.canvas_config = { width: W, height: H, ratio: 'original' };
  doc.create_time = Date.now() * 1000;
  doc.update_time = doc.create_time;
  const M = doc.materials;
  // 模板里没有 common_mask（pyJianYingDraft 运行时补的），这里补齐
  for (const k of ['videos', 'audios', 'speeds', 'material_animations', 'texts',
    'transitions', 'common_mask']) {
    if (!Array.isArray(M[k])) M[k] = [];
  }
  doc.tracks = [];

  // ---- 轨道（顺序 = 层级，后加的在上）
  let trackIdx = 0;
  function addTrack(type, nm) {
    const tr = {
      attribute: 0, flag: 0, id: rid(), is_default_name: false,
      name: nm, segments: [], type,
    };
    doc.tracks.push(tr);
    tr._ri = trackIdx++;
    return tr;
  }
  const tv = addTrack('video', '主轨');
  const tov = addTrack('video', '叠加');
  const tbg = addTrack('video', '卡片底板');
  const annTracks = new Map();
  const annTTracks = new Map();
  const annTrack = (k) => {
    if (!annTracks.has(k)) annTracks.set(k, addTrack('video', '标注形状-' + (k + 1)));
    return annTracks.get(k);
  };
  const annTTrack = (k) => {
    if (!annTTracks.has(k)) annTTracks.set(k, addTrack('text', '标注文字-' + (k + 1)));
    return annTTracks.get(k);
  };
  const tt = addTrack('text', '字幕');
  const cardTracks = new Map();
  const cardTrack = (i) => {
    if (!cardTracks.has(i)) cardTracks.set(i, addTrack('text', '卡片-' + (i + 1)));
    return cardTracks.get(i);
  };
  const tperRing = addTrack('video', '人物圆环');
  const tper = addTrack('video', '人物');
  const ta = addTrack('audio', '音效');
  const tbgm = addTrack('audio', 'BGM');
  const tvo = addTrack('audio', '口播配音');

  // ---- 素材注册（同文件只建一条）
  const matByFile = new Map();

  function videoMat(rec) {
    if (matByFile.has('v:' + rec.name)) return matByFile.get('v:' + rec.name);
    const { w, h } = imageSize(rec.buf);
    const m = {
      audio_fade: null, category_id: '', category_name: 'local',
      check_flag: 63487,
      crop: {
        upper_left_x: 0.0, upper_left_y: 0.0, upper_right_x: 1.0, upper_right_y: 0.0,
        lower_left_x: 0.0, lower_left_y: 1.0, lower_right_x: 1.0, lower_right_y: 1.0,
      },
      crop_ratio: 'free', crop_scale: 1.0,
      duration: 10800000000,
      height: h,
      id: rid(),
      local_material_id: crypto.randomBytes(16).toString('hex').toUpperCase(),
      material_id: '',
      material_name: rec.name,
      media_path: '',
      path: rec.name,
      type: 'photo',
      width: w,
    };
    m.material_id = m.id;
    M.videos.push(m);
    matByFile.set('v:' + rec.name, m);
    return m;
  }

  function audioMat(rec, durSec) {
    if (matByFile.has('a:' + rec.name)) return matByFile.get('a:' + rec.name);
    const m = {
      app_id: 0, category_id: '', category_name: 'local', check_flag: 3,
      copyright_limit_type: 'none',
      duration: Math.round(durSec * SEC),
      effect_id: '', formula_id: '',
      id: rid(),
      local_material_id: '',
      music_id: '',
      name: rec.name,
      path: rec.name,
      source_platform: 0,
      type: 'extract_music',
      wave_points: [],
    };
    m.local_material_id = m.id;
    m.music_id = m.id;
    M.audios.push(m);
    matByFile.set('a:' + rec.name, m);
    return m;
  }

  function speedMat() {
    const m = { curve_speed: null, id: rid(), mode: 0, speed: 1.0, type: 'speed' };
    M.speeds.push(m);
    return m;
  }

  function animMat(anim, durUs, materialType) {
    const m = {
      id: rid(), type: 'sticker_animation', multi_language_current: 'none',
      animations: [{
        anim_adjust_params: null, platform: 'all', panel: '',
        material_type: materialType,
        name: anim.name, id: anim.e, type: 'in',
        resource_id: anim.r, start: 0, duration: Math.round(durUs),
      }],
    };
    M.material_animations.push(m);
    return m;
  }

  function textMat(text, sizeJy, color, bold, align, bg, stroke, runs) {
    const styles = [];
    if (Array.isArray(runs) && runs.length) {
      let at = 0;
      for (const r of runs) {
        const t = String(r.text ?? '');
        if (!t) continue;
        const col = hexRgb(r.color || '#ffffff');
        styles.push({
          fill: { alpha: 1.0, content: { render_type: 'solid', solid: { alpha: 1.0, color: [col[0], col[1], col[2]] } } },
          range: [at, at + t.length],
          size: sizeJy, bold: !!r.bold || !!bold, italic: false, underline: false,
          strokes: stroke && stroke.width > 0
            ? [{ content: { render_type: 'solid', solid: { alpha: 1.0, color: stroke.color } }, width: stroke.width }]
            : [],
        });
        at += t.length;
      }
    }
    if (!styles.length) {
      styles.push({
        fill: {
          alpha: 1.0,
          content: { render_type: 'solid', solid: { alpha: 1.0, color: [color[0], color[1], color[2]] } },
        },
        range: [0, String(text).length],
        size: sizeJy, bold: !!bold, italic: false, underline: false,
        strokes: stroke && stroke.width > 0
          ? [{ content: { render_type: 'solid', solid: { alpha: 1.0, color: stroke.color } }, width: stroke.width }]
          : [],
      });
    }
    const c = {
      styles,
      text: String(text),
    };
    const m = {
      id: rid(), content: JSON.stringify(c),
      typesetting: 0, alignment: align, letter_spacing: 0.0, line_spacing: 0.02,
      line_feed: 1, line_max_width: 0.82, force_apply_line_max_width: false,
      check_flag: bg ? 23 : 7, type: 'text', global_alpha: 1.0,
    };
    if (bg) {
      m.background_style = 1;
      m.background_color = bg.color;
      m.background_alpha = bg.alpha;
      m.background_round_radius = bg.radius;
      m.background_height = bg.height;
      m.background_width = bg.width;
      m.background_horizontal_offset = 0.0;
      m.background_vertical_offset = 0.0;
    }
    M.texts.push(m);
    return m;
  }

  function baseSeg(track, mat, stUs, durUs) {
    return {
      enable_adjust: true, enable_color_correct_adjust: false, enable_color_curves: true,
      enable_color_match_adjust: false, enable_color_wheels: true, enable_lut: true,
      enable_smart_color_adjust: false, last_nonzero_volume: 1.0, reverse: false,
      track_attribute: 0, track_render_index: 0, visible: true,
      id: rid(), material_id: mat.id,
      target_timerange: { start: Math.round(stUs), duration: Math.round(durUs) },
      common_keyframes: [], keyframe_refs: [], source_timerange: null,
      speed: 1.0, volume: 1.0, extra_material_refs: [],
      is_tone_modify: false,
      render_index: track._ri,
    };
  }

  // ---- 镜头
  const mainSegs = [];   // [{shot, seg}]
  const photoMatBySeg = new Map();

  /** 纯色底图（数据卡这类没有实拍图的镜头用） */
  function solidRec(color = '#0b0f13') {
    const key = 'solid_' + W + 'x' + H + '_' + String(color).replace('#', '') + '.png';
    if (byName.has(key)) return byName.get(key);
    const cv = new Canvas(W, H);
    cv.roundRect(0, 0, W, H, 0, { fill: rgb(color, 1) });
    return putMedia(key, cv.toPNG());
  }

  function videoMatFile(rec, durSec, w, h) {
    const key = 'vv:' + rec.name;
    if (matByFile.has(key)) return matByFile.get(key);
    const m = {
      audio_fade: null, category_id: '', category_name: 'local', check_flag: 63487,
      crop: {
        upper_left_x: 0.0, upper_left_y: 0.0, upper_right_x: 1.0, upper_right_y: 0.0,
        lower_left_x: 0.0, lower_left_y: 1.0, lower_right_x: 1.0, lower_right_y: 1.0,
      },
      crop_ratio: 'free', crop_scale: 1.0,
      duration: Math.round(durSec * SEC),
      height: Math.max(1, Math.round(h)), width: Math.max(1, Math.round(w)),
      id: rid(), local_material_id: crypto.randomBytes(16).toString('hex').toUpperCase(),
      material_id: '', material_name: rec.name, media_path: '', path: rec.name, type: 'video',
    };
    m.material_id = m.id;
    M.videos.push(m);
    matByFile.set(key, m);
    return m;
  }

  async function addVideo(ref, st, dur, { track, w, h, inSec = 0, volume = 1.0, sourceDurSec } = {}) {
    const rec = await getMedia(ref);
    if (!rec || dur <= 0.05) return null;
    // 素材时长应为原始文件时长（不是片段时长），否则 source_timerange 入点可能越界
    const m = videoMatFile(rec, sourceDurSec || dur, w || W, h || H);
    const tk = track || tv;
    const seg = baseSeg(tk, m, st * SEC, dur * SEC);
    seg.source_timerange = { start: Math.round((Number(inSec) || 0) * SEC), duration: Math.round(dur * SEC) };
    seg.clip = { alpha: 1.0, flip: { horizontal: false, vertical: false }, rotation: 0.0, scale: { x: 1.0, y: 1.0 }, transform: { x: 0.0, y: 0.0 } };
    seg.volume = Number(volume);
    seg.extra_material_refs.push(speedMat().id);
    tk.segments.push(seg);
    return seg;
  }

  async function addPhoto(ref, st, dur, { track, intro, zoom, clip } = {}) {
    let rec = await getMedia(ref);
    if (!rec) rec = solidRec();
    if (!rec || dur <= 0.05) return null;
    const m = videoMat(rec);
    const tk = track || tv;
    const seg = baseSeg(tk, m, st * SEC, dur * SEC);
    seg.source_timerange = { start: 0, duration: Math.round(dur * SEC) };
    seg.clip = {
      alpha: 1.0,
      flip: { horizontal: false, vertical: false },
      rotation: 0.0,
      scale: { x: 1.0, y: 1.0 },
      transform: { x: (clip && clip.x) || 0.0, y: (clip && clip.y) || 0.0 },
    };
    seg.extra_material_refs.push(speedMat().id);
    if (intro) {
      const a = IDS.anim[INTRO[intro] || '渐显'];
      if (a) seg.extra_material_refs.push(animMat({ name: INTRO[intro] || '渐显', e: a.e, r: a.r }, 600000, 'sticker').id);
    }
    if (zoom && Math.abs(Number(zoom[1]) - Number(zoom[0])) > 0.002) {
      seg.common_keyframes = [{
        id: rid(),
        keyframe_list: [
          { curveType: 'Line', graphID: '', left_control: { x: 0, y: 0 }, right_control: { x: 0, y: 0 }, id: rid(), time_offset: 0, values: [Number(zoom[0])] },
          { curveType: 'Line', graphID: '', left_control: { x: 0, y: 0 }, right_control: { x: 0, y: 0 }, id: rid(), time_offset: Math.round(dur * SEC), values: [Number(zoom[1])] },
        ],
        material_id: '',
        property_type: 'KFTypeScaleX',
      }];
    }
    tk.segments.push(seg);
    photoMatBySeg.set(seg, m);
    return seg;
  }

  // ---- 人物圈（口播数字人）：头像走剪映圆形蒙版，金环用全屏透明 PNG 定位
  function circleMask(seg, size) {
    const m = {
      config: {
        aspectRatio: 1.0, centerX: 0, centerY: 0, feather: 0, height: size,
        invert: false, rotation: 0, roundCorner: 0, width: size, expansion: 0.0,
      },
      id: rid(), name: '圆形', platform: 'all', position_info: '',
      resource_type: 'circle', resource_id: '636075', type: 'mask',
      category: 'video', category_id: 'jichu', category_name: '基础',
      is_old_version: false, loader_work_space: '', panel: '', source_platform: 0,
      track_segment: '',
      text_config: {
        align_type: 15, bold_width: 0.0, char_spacing: 0.0, content: '',
        font_name: '', font_path: '', font_resource_id: '', font_size: 15.0,
        has_underline: false, italic_degree: 0, line_gap: 0.0, scale: 1.0,
      },
    };
    M.common_mask.push(m);
    seg.extra_material_refs.push(m.id);
    return m;
  }

  function ringRec(cx, cy, r, color, wd) {
    const key = 'ring_' + Math.round(cx * W) + '_' + Math.round(cy * H) + '_' +
      Math.round(r) + '_' + Math.round(wd) + '_' + String(color).replace('#', '') + '.png';
    if (byName.has(key)) return byName.get(key);
    const cv = new Canvas(W, H);
    const c = hexRgb(color);
    cv.ellipse(cx * W, cy * H, r, r, {
      stroke: [c[0] * 255, c[1] * 255, c[2] * 255, 1], strokeWidth: wd,
    });
    return putMedia(key, cv.toPNG());
  }

  async function addPerson(p, st, dur) {
    const rec = await getMedia(p.img);
    if (!rec) { warn.push('人物头像缺失：' + p.img); return; }
    const px = Number(p.x), py = Number(p.y);
    const cx = isFinite(px) ? px : 0.855;
    const cy = isFinite(py) ? py : 0.844;
    const r = Math.max(8, Number(p.r) || 92);
    const { w: mw, h: mh } = imageSize(rec.buf);
    const coverH = Math.max(H, (W * mh) / mw);
    const sc = (r * 2) / coverH;
    const m = videoMat(rec);
    const seg = baseSeg(tper, m, st * SEC, dur * SEC);
    seg.source_timerange = { start: 0, duration: Math.round(dur * SEC) };
    seg.clip = {
      alpha: 1.0,
      flip: { horizontal: false, vertical: false },
      rotation: 0.0,
      scale: { x: sc, y: sc },
      transform: { x: 2 * cx - 1, y: 1 - 2 * cy },
    };
    seg.extra_material_refs.push(speedMat().id);
    circleMask(seg, 0.99);
    const inNm = INTRO[p.in] || '放大';
    const ia = IDS.anim[inNm];
    if (ia) {
      seg.extra_material_refs.push(animMat(
        { name: inNm, e: ia.e, r: ia.r },
        Math.round(Math.max(0.05, Number(p.inDur) || 0.5) * SEC), 'sticker').id);
    }
    tper.segments.push(seg);

    const rw = Math.max(0, Number(p.ringWidth) || 0);
    if (rw > 0) {
      const ring = ringRec(cx, cy, r + rw / 2, p.ringColor || accent, rw);
      if (ring) {
        const rs = baseSeg(tperRing, videoMat(ring), st * SEC, dur * SEC);
        rs.source_timerange = { start: 0, duration: Math.round(dur * SEC) };
        rs.clip = {
          alpha: 1.0, flip: { horizontal: false, vertical: false }, rotation: 0.0,
          scale: { x: 1.0, y: 1.0 }, transform: { x: 0.0, y: 0.0 },
        };
        rs.extra_material_refs.push(speedMat().id);
        tperRing.segments.push(rs);
      }
    }
  }

  function addTransition(seg, name, dur) {
    const a = IDS.trans[name] || IDS.trans['叠化'];
    if (!a) return;
    const m = {
      category_id: '', category_name: '', duration: Math.round(dur * SEC),
      effect_id: a.e, id: rid(), is_overlap: true, name, platform: 'all',
      resource_id: a.r, type: 'transition',
    };
    M.transitions.push(m);
    seg.extra_material_refs.push(m.id);
  }

  function addText(track, text, st, dur, { size, color, bold, align, x, y, intro, bg, stroke, runs, outro }) {
    if (!text || dur <= 0.05) return null;
    const m = textMat(text, px2size(size, H), color, bold, align, bg, stroke, runs);
    const seg = baseSeg(track, m, st * SEC, dur * SEC);
    seg.clip = {
      alpha: 1.0, flip: { horizontal: false, vertical: false }, rotation: 0.0,
      scale: { x: 1.0, y: 1.0 },
      transform: { x: Math.max(-1, Math.min(1, x || 0)), y: Math.max(-1, Math.min(1, y || 0)) },
    };
    if (intro) {
      const nm = TEXT_INTRO[intro] || '渐显';
      const a = IDS.text[nm];
      if (a) seg.extra_material_refs.push(animMat({ name: nm, e: a.e, r: a.r }, 350000, 'text').id);
    }
    if (outro === 'fade') {
      // 剪映没有现成的文字退场资源：用透明度关键帧做淡出（最后 0.35s）
      const total = Math.round(dur * SEC);
      const fade = Math.min(350000, Math.round(total * 0.4));
      seg.common_keyframes.push({
        id: rid(),
        keyframe_list: [
          { curveType: 'Line', graphID: '', left_control: { x: 0, y: 0 }, right_control: { x: 0, y: 0 }, id: rid(), time_offset: Math.max(0, total - fade), values: [1] },
          { curveType: 'Line', graphID: '', left_control: { x: 0, y: 0 }, right_control: { x: 0, y: 0 }, id: rid(), time_offset: total, values: [0] },
        ],
        material_id: '', property_type: 'KFTypeAlpha',
      });
    }
    track.segments.push(seg);
    return seg;
  }

  function addAudio(track, rec, st, dur, volume, inSec = 0) {
    if (!rec || dur <= 0.05) return null;
    const m = audioMat(rec, audioDur(rec.buf));
    const seg = baseSeg(track, m, st * SEC, dur * SEC);
    // 原声按 item.trimIn 从素材中段起播（口播导入的整段 wav 必须用）
    seg.source_timerange = { start: Math.round((Number(inSec) || 0) * SEC), duration: Math.round(dur * SEC) };
    seg.volume = volume;
    seg.extra_material_refs.push(speedMat().id);
    track.segments.push(seg);
    return seg;
  }

  // ---- 逐镜生成
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i];
    const kind = s.kind || 'still_kenburns';
    const dur = Number(s.dur) || 3;
    const st = starts[i];
    const cards = s.cards || [];
    const intro = (cards[0] && cards[0].in) || 'fade';

    if (s.video) {
      const seg = await addVideo(s.video, st, dur, {
        w: Number(s.videoW) || W, h: Number(s.videoH) || H,
        inSec: Number(s.videoInSec) || 0,
        volume: s.volume == null ? 1.0 : Number(s.volume),
        sourceDurSec: Number(s.sourceDurSec) || undefined,
      });
      if (seg) mainSegs.push({ shot: s, seg });
    } else if (kind === 'reveal') {
      const at = Number(s.at) || 0.6;
      let td = Number(s.transDur) || 1.6;
      td = Math.min(td, Math.max(0.3, (dur - at) / 2));
      td = Math.min(td, Math.max(0.3, dur * 0.5));
      const pre = Math.min(dur - 0.3, at + td);
      const post = dur - pre;
      const segA = await addPhoto(s.before || 'before.jpg', st, pre);
      if (segA) mainSegs.push({ shot: s, seg: segA });
      const segB = await addPhoto(s.after || 'after.jpg', st + pre, post);
      if (segB) mainSegs.push({ shot: s, seg: segB });
    } else if (kind === 'compare') {
      const segA = await addPhoto(s.after || 'after.jpg', st, dur);
      if (segA) mainSegs.push({ shot: s, seg: segA });
      const recB = await getMedia(s.before || 'before.jpg');
      if (recB) {
        const segB = await addPhoto(s.before || 'before.jpg', st, dur, { track: tov });
        if (segB) {
          // before 只露左半：矩形蒙版
          const mk = {
            config: {
              aspectRatio: 1.0, centerX: -0.5, centerY: 0.0, feather: 0.0,
              height: 1.0, invert: false, rotation: 0.0, roundCorner: 0.0,
              width: 0.5, expansion: 0.0,
            },
            id: rid(), name: '矩形', platform: 'all', position_info: '',
            resource_type: 'rectangle', resource_id: '6791700809454195207',
            type: 'mask', category: 'video', category_id: 'jichu', category_name: '基础',
            is_old_version: false, loader_work_space: '', panel: '',
            source_platform: 0, track_segment: '',
            text_config: {
              align_type: 15, bold_width: 0.0, char_spacing: 0.0, content: '',
              font_name: '', font_path: '', font_resource_id: '', font_size: 15.0,
              has_underline: false, italic_degree: 0, line_gap: 0.0, scale: 1.0,
            },
          };
          M.common_mask.push(mk);
          segB.extra_material_refs.push(mk.id);
        }
      }
    } else {
      const ref = s.img || s.before;
      const z0 = Number(s.zoom0) || 1.0;
      const z1 = s.zoom1 === undefined ? z0 : Number(s.zoom1);
      const seg = await addPhoto(ref, st, dur, { intro: cards.length ? intro : null, zoom: [z0, z1] });
      if (seg) mainSegs.push({ shot: s, seg });
    }

    // ---- 字幕
    const nar = String(s.narration || '').trim();
    const narEn = String(s.narrationEn || '').trim();
    if (nar || narEn) {
      const bn = Math.max(0.10, Number(subStyle.bottomNorm) || 0.06);
      const size = Number(s.subSize) || Number(subStyle.size) || 34;
      const color = hexRgb(s.subColor || subStyle.color || '#ffffff');
      const align = s.subAlign === 'left' ? 0 : s.subAlign === 'right' ? 2 : 1;
      const y = -(1 - 2 * bn);
      const stroke = Number(s.subStroke) > 0
        ? { width: Number(s.subStroke) / Math.max(1, size), color: hexRgb(s.subStrokeColor || '#000000') }
        : null;
      const karaokeWords = Array.isArray(s.words) && s.words.length > 1 ? s.words : null;
      if (nar && karaokeWords) {
        // 白色底句
        addText(tt, nar, st, dur, {
          size, color, bold: subStyle.bold !== false, align, x: 0, y,
          intro: null, outro: s.subOut, stroke,
          bg: (s.subBg || subStyle.bg) ? (s.subBg || { color: subStyle.bgColor || '#000000', alpha: 0.55, radius: 0.06, height: 0.30, width: 0.30 }) : null,
        });
        // 逐词彩色覆盖（从该词开始到句尾）
        const totalW = textW(nar, size);
        let acc = 0;
        for (const w of karaokeWords) {
          const ww = textW(w.w, size);
          const x = (acc + ww / 2 - totalW / 2) / (W / 2.0);
          addText(tt, String(w.w), st + Number(w.from || 0), Math.max(0.1, dur - Number(w.from || 0)), {
            size, color: hexRgb(accent), bold: true, align, x: Math.max(-1, Math.min(1, x)), y,
            intro: null, outro: s.subOut, stroke, bg: null,
          });
          acc += ww;
        }
      } else if (nar) addText(tt, nar, st, dur, {
        size,
        color,
        bold: subStyle.bold !== false,
        align,
        x: 0, y,
        intro: subStyle.in || 'slideUp',
        outro: s.subOut,
        stroke,
        runs: s.narrationRuns,
        bg: (s.subBg || subStyle.bg)
          ? (s.subBg || {
            color: subStyle.bgColor || '#000000',
            alpha: Number(subStyle.bgOpacity) === undefined ? 0.55 : Number(subStyle.bgOpacity || 0.55),
            radius: 0.06, height: 0.30, width: 0.30,
          })
          : null,
      });
      if (narEn) {
        const dy = (size * 0.72 + 10) / (H / 2.0);
        addText(tt, narEn, st, dur, {
          size: size * 0.7,
          color: hexRgb(s.subColorEn || '#E6E6E0'),
          bold: false,
          align,
          x: 0, y: y - dy,
          intro: s.subIn || subStyle.in || 'slideUp',
          outro: s.subOut,
          bg: null,
          stroke,
        });
      }
    }

    // ---- 卡片
    for (let ci = 0; ci < cards.length; ci++) {
      const c = cards[ci];
      const cx = Number(c.x) || 0.5;
      const cy = Number(c.y) || 0.5;
      const at = Number(c.at) || 0.4;
      const cst = st + at;
      const cdur = Math.max(0.6, dur - at - (Number(c.outDur) || 0.3));
      const tx = 2 * cx - 1;
      const ty = 1 - 2 * cy;        // 剪映 y 正值向上
      const vSize = Number(c.valueSize) || 48;
      const tSize = Number(c.titleSize) || 28;
      const sSize = Number(c.subSize) || 24;
      const half = H / 2.0;
      const rows = [];
      if (c.title) {
        const dy = ((c.value ? vSize * 0.5 : 0) + tSize * 0.55 + 8) / half;
        rows.push({ text: c.title, size: tSize, color: c.titleColor || accent, bold: !!c.titleBold, dy });
      }
      if (c.value) {
        rows.push({ text: String(c.value), size: vSize, color: c.valueColor || '#ffffff', bold: c.valueBold !== false, dy: 0 });
      }
      if (c.sub) {
        const dy = -((c.value ? vSize * 0.5 : tSize * 0.5) + sSize * 0.55 + 8) / half;
        rows.push({ text: c.sub, size: sSize, color: c.subColor || '#c9d1d9', bold: !!c.subBold, dy });
      }
      if (!rows.length) continue;

      // 深色圆角底板
      const bw = Number(c.width) || (Math.max(...rows.map((r) => textW(r.text, r.size))) + 68);
      const bh = Number(c.height) || (rows.reduce((a, r) => a + r.size, 0) + 16 * (rows.length - 1) + 52);
      const rad = Number(c.radius) || 14;
      const bop = Number(c.bgOpacity) || 0.9;
      const cv = new Canvas(W, H);
      cv.roundRect(cx * W - bw / 2, cy * H - bh / 2, bw, bh, rad, {
        fill: rgb(c.bg || '#0c1014', bop),
        stroke: rgb(accent, 0.22),
        strokeWidth: 2,
      });
      const bgRec = putMedia('cardbg_' + (s.id || i) + '_' + ci + '.png', cv.toPNG());
      const bgMat = videoMat(bgRec);
      const bseg = baseSeg(tbg, bgMat, cst * SEC, cdur * SEC);
      bseg.source_timerange = { start: 0, duration: Math.round(cdur * SEC) };
      bseg.clip = {
        alpha: 1.0, flip: { horizontal: false, vertical: false }, rotation: 0.0,
        scale: { x: 1.0, y: 1.0 }, transform: { x: 0.0, y: 0.0 },
      };
      bseg.extra_material_refs.push(speedMat().id);
      const bin = IDS.anim[INTRO[c.in || 'pop'] || '动感放大'];
      if (bin) {
        bseg.extra_material_refs.push(animMat({ name: INTRO[c.in || 'pop'] || '动感放大', e: bin.e, r: bin.r },
          (Number(c.inDur) || 0.5) * SEC, 'sticker').id);
      }
      tbg.segments.push(bseg);

      for (let ri = 0; ri < rows.length; ri++) {
        const r = rows[ri];
        addText(cardTrack(ri), r.text, cst, cdur, {
          size: r.size, color: hexRgb(r.color), bold: r.bold, align: 2,
          x: tx, y: ty + r.dy,
          intro: c.in || 'pop',
        });
      }
    }

    // ---- 人物圈（口播数字人）
    if (s.person && s.person.img) await addPerson(s.person, st, dur);

    // ---- 全屏叠加图（前端合成好的图层，如人物圈；位置已烘焙进图里，不依赖剪映缩放语义）
    for (const ov of (s.overlays || [])) {
      if (!ov || !ov.img) continue;
      const ovAt = Math.max(0, Number(ov.at) || 0);
      const ovDur = Math.min(Number(ov.dur) || dur, Math.max(0.1, dur - ovAt));
      if (ovDur <= 0.1) continue;
      await addPhoto(ov.img, st + ovAt, ovDur, { track: tov });
    }

    // ---- 音效
    const mood = s.mood || guessMood(nar, i, shots.length);
    const sfx = s.sfx || MOOD_SFX[mood];
    if (sfx) {
      const cand = assets[sfx + '.wav'] || assets['sfx/' + sfx + '.wav'];
      if (cand) {
        const rec = await getMedia(sfx + '.wav');
        if (rec) addAudio(ta, rec, st + 0.04, Math.min(audioDur(rec.buf), 1.2), Number(s.sfxVolume) || 0.5);
      }
    }

    // ---- 标注
    const anns = s.annotations || [];
    for (let ai = 0; ai < anns.length; ai++) {
      const a = anns[ai];
      const aat = Number(a.at) || 0.4;
      const adur = Math.max(0.5, dur - aat - (Number(a.outDur) || 0.3));
      if (adur <= 0.2) continue;
      const ast = st + aat;
      const shape = a.shape || 'ellipse';
      const col = hexRgb(a.color || '#ff5a4e');
      const stroke = [col[0] * 255, col[1] * 255, col[2] * 255, 1];
      const wd = Math.max(1, Number(a.width) || 5);
      const cv = new Canvas(W, H);
      if (shape === 'ellipse') {
        const ex = (Number(a.x) || 0.5) * W, ey = (Number(a.y) || 0.5) * H;
        const erx = (Number(a.rx) || 0.1) * W, ery = (Number(a.ry) || 0.1) * H;
        let fill = null;
        if (a.fill) {
          const fc = hexRgb(a.fill);
          fill = [fc[0] * 255, fc[1] * 255, fc[2] * 255, Number(a.fillOpacity) || 0.12];
        }
        cv.ellipse(ex, ey, erx, ery, { fill, stroke, strokeWidth: wd });
      } else if (shape === 'rect') {
        const ex = (Number(a.x) || 0.5) * W, ey = (Number(a.y) || 0.5) * H;
        const ew = (Number(a.w) || 0.2) * W, eh = (Number(a.h) || 0.1) * H;
        cv.rect(ex - ew / 2, ey - eh / 2, ew, eh, { stroke, strokeWidth: wd });
      } else if (shape === 'arrow') {
        const x1 = (Number(a.fromX) || 0.5) * W, y1 = (Number(a.fromY) || 0.5) * H;
        const x2 = (Number(a.toX) || 0.5) * W, y2 = (Number(a.toY) || 0.5) * H;
        cv.line(x1, y1, x2, y2, wd, stroke);
        const ang = Math.atan2(y2 - y1, x2 - x1);
        const hl = Math.max(8, Number(a.head) || 24);
        cv.triangle(
          [x2, y2],
          [x2 - hl * Math.cos(ang - 0.42), y2 - hl * Math.sin(ang - 0.42)],
          [x2 - hl * Math.cos(ang + 0.42), y2 - hl * Math.sin(ang + 0.42)],
          stroke,
        );
      } else {
        continue;
      }
      const arec = putMedia('ann_' + (s.id || i) + '_' + ai + '.png', cv.toPNG());
      const amat = videoMat(arec);
      const aseg = baseSeg(annTrack(ai), amat, ast * SEC, adur * SEC);
      aseg.source_timerange = { start: 0, duration: Math.round(adur * SEC) };
      aseg.clip = {
        alpha: 1.0, flip: { horizontal: false, vertical: false }, rotation: 0.0,
        scale: { x: 1.0, y: 1.0 }, transform: { x: 0.0, y: 0.0 },
      };
      aseg.extra_material_refs.push(speedMat().id);
      const ain = IDS.anim[INTRO[a.in || 'fade'] || '渐显'];
      if (ain) {
        aseg.extra_material_refs.push(animMat({ name: INTRO[a.in || 'fade'] || '渐显', e: ain.e, r: ain.r },
          (Number(a.inDur) || 0.4) * SEC, 'sticker').id);
      }
      annTrack(ai).segments.push(aseg);

      const lb = String(a.label || '').trim();
      if (lb) {
        const lx = a.labelX !== undefined ? Number(a.labelX) : (Number(a.x) || 0.5);
        const ly = a.labelY !== undefined ? Number(a.labelY) : (Number(a.y) || 0.5);
        addText(annTTrack(ai), lb, ast, adur, {
          size: Number(a.labelSize) || 26, color: col, bold: true, align: 0,
          x: 2 * lx - 1, y: 1 - 2 * ly, intro: 'fade',
          bg: { color: '#000000', alpha: 0.55, radius: 0.12, height: 0.26, width: 0.26 },
        });
      }
    }
  }

  // ---- 转场（相邻主轨片段之间）
  for (let k = 0; k < mainSegs.length - 1; k++) {
    const { shot, seg } = mainSegs[k];
    let tname = (shot.transIn && shot.transIn.type) || gtrans;
    let tdur = Number((shot.transIn && shot.transIn.dur) || gtransDur);
    const same = mainSegs[k + 1].shot === shot;
    if (same) {
      tname = (shot.dir || 'ltr') === 'ltr' ? 'wipeLeft' : 'wipeRight';
      const a = seg.target_timerange.duration / SEC;
      const b = mainSegs[k + 1].seg.target_timerange.duration / SEC;
      tdur = Math.max(0.3, Math.min(Number(shot.transDur) || 1.6, a, b));
    }
    addTransition(seg, TRANS[tname] || '叠化', tdur);
  }

  // ---- BGM
  const au = g.audio || {};
  const bgmRaw = au.bgm || au.music;
  const bgm = bgmRaw && (typeof bgmRaw === 'string' ? bgmRaw : (bgmRaw.file || bgmRaw.name));
  if (bgm) {
    const rec = await getMedia(bgm);
    if (rec) addAudio(tbgm, rec, 0, Math.min(audioDur(rec.buf, total), total), Number(au.bgmVolume) || 0.25);
  }

  // ---- 口播配音（绝对秒数钉在时间轴上，不跟镜头走）
  const audioMeta = opts.audioMeta || {};
  const vos = Array.isArray(au.voiceover) ? au.voiceover : [];
  for (let vi = 0; vi < vos.length; vi++) {
    const v = vos[vi];
    const f = typeof v === 'string' ? v : (v && v.file);
    if (!f) continue;
    const rec = await getMedia(f);
    if (!rec) { warn.push('配音文件缺失：' + f); continue; }
    const from = Math.max(0, Number(v.fromSec) || 0);
    const d = Number(v.dur) || Number(audioMeta[f]) || audioDur(rec.buf, 0);
    if (!d) { warn.push('配音时长未知（请在分镜台重新导出）：' + f); continue; }
    const dur = Math.min(d, Math.max(0.1, total - from));
    if (from >= total) { warn.push('配音起点超出片长：' + f); continue; }
    addAudio(tvo, rec, from, dur, Number(v.volume) || 1, Number(v.inSec) || 0);
  }

  // ---- 收尾：路径改写 / 清空轨 / 元信息
  doc.tracks = doc.tracks.filter((x) => x.segments.length);
  for (const tr of doc.tracks) {
    delete tr._ri;
    for (const sg of tr.segments) {
      if (sg.source_timerange === null && tr.type === 'text') sg.source_timerange = null;
    }
  }

  // 素材路径 → 绝对路径（剪映 Mac 6.x 不解析 ##_draftpath_placeholder_##）
  const prefix = baseDir ? (baseDir + '/' + draftId) : ('##_draftpath_placeholder_' + draftId + '##');
  for (const m of M.videos) m.path = prefix + '/Resources/local/' + m.material_name;
  for (const m of M.audios) m.path = prefix + '/Resources/local/' + m.name;

  const info = JSON.stringify(doc, null, 2);
  files.unshift(
    { name: 'draft_info.json', data: Buffer.from(info, 'utf8') },
    { name: 'draft_content.json', data: Buffer.from(info, 'utf8') },
  );

  const meta = JSON.parse(JSON.stringify(META_TPL));
  Object.assign(meta, {
    draft_id: draftId,
    draft_name: name,
    draft_fold_path: baseDir ? (baseDir + '/' + draftId) : '',
    draft_root_path: baseDir || '',
    draft_timeline_materials_size: 0,
    tm_duration: Math.round(total * SEC),
    tm_draft_create: Date.now() * 1000,
    tm_draft_modified: Date.now() * 1000,
  });
  files.push({ name: 'draft_meta_info.json', data: Buffer.from(JSON.stringify(meta, null, 2), 'utf8') });

  // 全部挂到 <draftId>/ 下
  const outFiles = files.map((f) => ({ name: draftId + '/' + f.name, data: f.data }));

  return {
    draftId,
    total,
    files: outFiles,
    warn,
    stats: {
      tracks: doc.tracks.length,
      segments: doc.tracks.reduce((a, x) => a + x.segments.length, 0),
      videos: M.videos.length,
      texts: M.texts.length,
      audios: M.audios.length,
      transitions: M.transitions.length,
      keyframes: doc.tracks.reduce((a, x) => a + x.segments.filter((s) => s.common_keyframes.length).length, 0),
    },
  };
}

function packZip(result, zipName) {
  return {
    name: zipName || (result.draftId + '.zip'),
    data: zip(result.files),
  };
}

module.exports = { build, packZip, SIZE_K };
