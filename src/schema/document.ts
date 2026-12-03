/**
 * document schema v0（P0-2 起点，WIP）
 *
 * 设计约束（见 docs/PROJECT.md 决策锁 D8）：
 *   - tracks / items / assets 三层
 *   - items 双层：composite（AI 语义单元）⇄ 可展开为 primitive（人可编辑）
 *   - 字段必须过「六问」：谁读 / 怎么画 / 值域 / 默认 / 耦合 / 怎么验
 *
 * 未完成部分用 TODO 标注，不假装完整。
 *
 * 单位约定（全项目统一，不要各写各的）：
 *   - 时间轴位置/长度：**帧**（from / durationInFrames / trimInFrames）
 *   - 素材内部时间、字幕 cue、关键帧：**秒**（相对片段起点）
 *   - 视觉尺寸：**短边比例 S**（见 docs/画幅预设与多画幅版式.md），不写 px
 *   - 归一化坐标：0~1，与画幅无关
 */
import { z } from 'zod';

/* ---------- 基础 ---------- */

export const ASPECTS = ['9:16', '16:9', '1:1', '4:5'] as const;
export const Aspect = z.enum(ASPECTS);

/** 18 种镜型（渲染端 kind-render.tsx 的 case 集合） */
export const SHOT_KINDS = [
  'title', 'still_kenburns', 'reveal', 'datacard', 'compare', 'talking', 'broll',
  'bigword', 'slide', 'stat', 'chart', 'timeline', 'diagram', 'kinetic', 'bignews',
  'pip', 'formula', 'fontspec', 'wavespec', 'rhythm',
] as const;

export const ItemType = z.enum([
  'composite', // 语义单元：一张卡 / 一个大字 / 一个图表
  'video', 'image', 'text', 'caption', 'audio',
]);

/** 归一化坐标（0~1），与画幅无关 */
const Norm = z.number().min(-1).max(2);
const NormPair = z.tuple([Norm, Norm]);

export const Transform = z.object({
  x: Norm.default(0.5),
  y: Norm.default(0.5),
  scale: z.number().positive().default(1),
  rotate: z.number().default(0),
  anchor: z.enum(['center', 'top-left', 'bottom-center']).default('center'),
});

export const Keyframe = z.object({
  at: z.number().min(0), // 片段内相对秒
  value: z.union([z.number(), z.string()]),
  easing: z.enum(['linear', 'ease-in', 'ease-out', 'ease-in-out', 'spring']).default('linear'),
});

export const Transition = z.object({
  type: z.enum([
    'none', 'fade', 'slideUp', 'slideDown', 'slideLeft', 'slideRight',
    'wipeLeft', 'wipeRight', 'wipeUp', 'wipeDown', 'flip', 'clockWipe',
    'iris', 'zoomIn', 'zoomOut', 'zoomBlur', 'glitch', 'pixelize', 'circleWipe',
  ]),
  dur: z.number().min(0).max(1.5).default(0.4),
});

/* ---------- 项目与画幅 ---------- */

export const SafeArea = z.object({
  top: z.number().min(0).max(0.3),
  bottom: z.number().min(0).max(0.3),
  left: z.number().min(0).max(0.3),
  right: z.number().min(0).max(0.3),
});

/** 9:16 底部留 14%（平台 UI），16:9 只留 8% —— 见 docs/画幅预设与多画幅版式.md */
export const DEFAULT_SAFE_AREA: Record<(typeof ASPECTS)[number], z.infer<typeof SafeArea>> = {
  '9:16': { top: 0.08, bottom: 0.14, left: 0.06, right: 0.06 },
  '16:9': { top: 0.06, bottom: 0.08, left: 0.05, right: 0.05 },
  '1:1': { top: 0.06, bottom: 0.10, left: 0.06, right: 0.06 },
  '4:5': { top: 0.06, bottom: 0.12, left: 0.06, right: 0.06 },
};

export const Project = z
  .object({
    aspect: Aspect,
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    fps: z.number().positive().default(30),
    background: z.string().default('#000000'),
    colorSpace: z.literal('bt709').default('bt709'),
    safeArea: SafeArea.optional(),
  })
  .superRefine((p, ctx) => {
    const portrait = p.aspect === '9:16' || p.aspect === '4:5';
    if (portrait && p.width >= p.height) {
      ctx.addIssue({ code: 'custom', message: `画幅 ${p.aspect} 应为竖版，但收到 ${p.width}x${p.height}` });
    }
    if (p.aspect === '16:9' && p.width <= p.height) {
      ctx.addIssue({ code: 'custom', message: `画幅 16:9 应为横版，但收到 ${p.width}x${p.height}` });
    }
  });

/* ---------- 轨道 ---------- */

export const Source = z.object({
  type: z.enum(['talking', 'audio', 'script', 'video', 'avatar']),
  refId: z.string().optional(), // 原始素材/数字人/音频 id
});

export const Track = z.object({
  id: z.string().min(1),
  type: z.enum(['video', 'caption', 'audio', 'graphic']),
  z: z.number().int().default(0),
  hidden: z.boolean().default(false),
  muted: z.boolean().default(false),
});

/* ---------- 素材 ---------- */

export const Asset = z.object({
  id: z.string().min(1),
  hash: z.string().min(8), // 内容寻址，缓存键的一部分
  type: z.enum(['video', 'image', 'audio', 'font', 'svg', 'lottie']),
  /** 远程地址（素材服务/对象存储）；有它就不必落本地 */
  url: z.string().optional(),
  durationSec: z.number().nonnegative().optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  fps: z.number().positive().optional(),
  orientation: z.enum(['portrait', 'landscape', 'square']).optional(),
  focus: NormPair.optional(), // 主体焦点，裁切用
  provenance: z
    .object({
      source: z.enum(['upload', 'ai-gen', 'library', 'avatar']),
      aiGenerated: z.boolean().default(false),
      model: z.string().optional(),
      seed: z.number().optional(),
      createdAt: z.string().optional(),
    })
    .optional(),
});

/* ---------- items ---------- */

const ItemBase = z.object({
  id: z.string().min(1),
  track: z.string().min(1),
  from: z.number().int().min(0), // 整片绝对帧
  durationInFrames: z.number().int().min(1),
  trimIn: z.number().min(0).default(0), // 素材内入点（秒）
  opacity: z.number().min(0).max(1).default(1),
  transform: Transform.optional(),
  blend: z.enum(['normal', 'screen', 'overlay', 'multiply']).default('normal'),
  transitionIn: Transition.optional(),
  keyframes: z.record(z.array(Keyframe)).optional(),
  reason: z.string().max(200).optional(), // 编排留痕：为什么这么排
});

const CompositeItem = ItemBase.extend({
  type: z.literal('composite'),
  kind: z.enum(SHOT_KINDS),
  params: z.record(z.unknown()).default({}),
  /** 手工编辑产生的覆盖值；折叠时写回，不破坏语义 */
  overrides: z.record(z.unknown()).optional(),
});

const VideoItem = ItemBase.extend({
  type: z.literal('video'),
  assetId: z.string().min(1),
  /** 远程/local 地址（素材服务或 public 相对路径）；有它渲染器直接取 */
  src: z.string().optional(),
  trimIn: z.number().min(0).default(0),
  fit: z.enum(['cover', 'contain']).default('cover'),
  focus: NormPair.optional(),
  muted: z.boolean().default(true), // 默认静音：避免与 VO 打架
});

const ImageItem = ItemBase.extend({
  type: z.literal('image'),
  assetId: z.string().min(1),
  /** 图片地址（public 相对路径或远程 URL） */
  src: z.string().optional(),
  fit: z.enum(['cover', 'contain']).default('cover'),
  focus: NormPair.optional(),
});

const TextStyle = z.object({
  font: z.string().default('CnBlack'),
  sizePct: z.number().min(0.01).max(0.3).default(0.09), // 相对短边 S
  color: z.string().default('#FFFFFF'),
  align: z.enum(['left', 'center', 'right']).default('center'),
  maxLines: z.number().int().min(1).max(4).default(2),
  /** 描边宽度（相对短边，0 = 无） */
  strokePct: z.number().min(0).max(0.02).default(0),
  strokeColor: z.string().default('#000000'),
  /** 阴影开关 */
  shadow: z.boolean().default(true),
  /** 背景条：颜色 / 不透明度（0 = 无）/ 圆角（相对短边） */
  bgColor: z.string().default('#000000'),
  bgOpacity: z.number().min(0).max(0.9).default(0),
  bgRadius: z.number().min(0).max(0.4).default(0.2),
});

const TextItem = ItemBase.extend({
  type: z.literal('text'),
  text: z.string(),
  style: TextStyle.default({}),
});

const Cue = z
  .object({
    from: z.number().min(0),
    to: z.number().min(0),
    text: z.string(),
    /** 英文字幕（双语导出用） */
    textEn: z.string().optional(),
    /** 这一句是否显示英文（默认显示） */
    bilingual: z.boolean().default(true),
    /** 高亮词（整句里这些词变色） */
    highlights: z.array(z.string().min(1).max(20)).max(10).optional(),
    /** 逐句样式覆盖（字号/颜色/描边/背景等） */
    style: z
      .object({
        font: z.string().optional(),
        sizePct: z.number().min(0.01).max(0.3).optional(),
        color: z.string().optional(),
        align: z.enum(['left', 'center', 'right']).optional(),
        maxLines: z.number().int().min(1).max(4).optional(),
        strokePct: z.number().min(0).max(0.02).optional(),
        strokeColor: z.string().optional(),
        shadow: z.boolean().optional(),
        bgColor: z.string().optional(),
        bgOpacity: z.number().min(0).max(0.9).optional(),
        bgRadius: z.number().min(0).max(0.4).optional(),
      })
      .optional(),
    words: z
      .array(
        z.object({
          w: z.string(),
          from: z.number().min(0),
          to: z.number().min(0),
        }),
      )
      .optional(),
  })
  .refine((c) => c.to > c.from, { message: 'cue.to 必须大于 cue.from' });

const CaptionItem = ItemBase.extend({
  type: z.literal('caption'),
  cues: z.array(Cue).min(1),
  karaoke: z.boolean().default(false),
  /** 有 textEn 时是否双语同屏（默认是） */
  bilingual: z.boolean().default(true),
  /** 入场/退场动画 */
  inAnim: z.enum(['none', 'fade', 'slideUp', 'slideDown', 'pop']).default('none'),
  outAnim: z.enum(['none', 'fade']).default('none'),
  style: TextStyle.optional(), // 字幕可独立设字号/字重/行数
});

const AudioItem = ItemBase.extend({
  type: z.literal('audio'),
  assetId: z.string().min(1),
  /** 音频地址（public 相对路径或远程 URL） */
  src: z.string().optional(),
  volume: z.number().min(0).max(2).default(1),
  fadeInSec: z.number().min(0).max(5).default(0),
  fadeOutSec: z.number().min(0).max(5).default(0),
});

/** 已知镜型的 params 结构；未列出的 kind 继续走开放 record，但要在 schema-v1.md 里登记 TODO */
export const KIND_PARAMS: Record<string, z.ZodTypeAny> = {
  bigword: z.object({
    kicker: z.string().optional(),
    lines: z.array(z.object({ text: z.string(), color: z.enum(['white', 'accent']).optional() })).min(1).max(3),
    sub: z.string().optional(),
  }),
  compare: z.object({
    left: z.object({ label: z.string().optional(), text: z.string() }),
    right: z.object({ label: z.string().optional(), text: z.string() }),
    vs: z.string().optional(),
  }),
  reveal: z.object({
    title: z.string().optional(),
    items: z.array(z.string().min(1)).min(2).max(6),
    staggerSec: z.number().min(0.1).max(3).default(0.5),
  }),
  kinetic: z.object({
    lines: z.array(z.object({ text: z.string(), color: z.enum(['white', 'accent']).optional() })).min(1).max(3),
    staggerSec: z.number().min(0.01).max(1).default(0.06),
  }),
  bignews: z.object({
    kicker: z.string().optional(),
    title: z.string().min(1),
    time: z.string().optional(),
  }),
  diagram: z.object({
    title: z.string().optional(),
    center: z.string().min(1),
    nodes: z.array(z.object({ label: z.string(), desc: z.string().optional() })).min(2).max(4),
  }),
  fontspec: z.object({
    title: z.string().optional(),
    sample: z.string().default('永字八法 Aa 123'),
    families: z.array(z.string()).min(1).max(4).default(['PingFang SC']),
  }),
  wavespec: z.object({
    title: z.string().optional(),
    bars: z.number().int().min(8).max(80).default(40),
  }),
  rhythm: z.object({
    title: z.string().optional(),
    rows: z.array(z.object({ label: z.string(), beats: z.number().int().min(2).max(24) })).min(2).max(3),
  }),
  datacard: z.object({
    title: z.string().optional(),
    items: z.array(z.object({ label: z.string(), value: z.union([z.string(), z.number()]), unit: z.string().optional() })).min(2).max(4),
  }),
  timeline: z.object({
    title: z.string().optional(),
    items: z.array(z.object({ time: z.string(), label: z.string() })).min(2).max(5),
  }),
  formula: z.object({
    title: z.string().optional(),
    expression: z.string().min(1),
    terms: z.array(z.string()).max(6).optional(),
  }),
  chart: z.object({
    title: z.string().optional(),
    type: z.enum(['bar', 'line']).default('bar'),
    series: z.array(z.object({ label: z.string(), value: z.number() })).min(1).max(8),
    unit: z.string().optional(),
  }),
  broll: z.object({
    src: z.string().optional(),
    fit: z.enum(['cover', 'contain']).default('cover'),
    dim: z.number().min(0).max(0.7).default(0.3),
    startFromSec: z.number().min(0).default(0),
    /** 播放倍速：素材比句子短时放慢铺满（0.25–2） */
    speed: z.number().min(0.25).max(2).default(1),
    /** 素材时长（秒）：配合 loop 使用 */
    clipDurSec: z.number().min(0).default(0),
    /** 短素材循环播放（替代放慢） */
    loop: z.boolean().default(false),
  }),
  talking: z.object({
    src: z.string().optional(),
    fit: z.enum(['cover', 'contain']).default('cover'),
    dim: z.number().min(0).max(0.7).default(0.12),
    round: z.number().min(0).max(120).default(0),
    /** 素材内入点（秒）：多句共用同一机位时连续播放 */
    startFromSec: z.number().min(0).default(0),
  }),
  pip: z.object({
    bg: z.string().optional(),
    src: z.string().optional(),
    corner: z.enum(['br', 'bl', 'tr', 'tl']).default('br'),
    size: z.number().min(0.15).max(0.6).default(0.3),
    radius: z.number().min(0).max(999).default(999),
    dim: z.number().min(0).max(0.7).default(0.25),
    startFromSec: z.number().min(0).default(0),
  }),
  still_kenburns: z.object({
    src: z.string().min(1),
    zoomFrom: z.number().min(1).max(2).default(1),
    zoomTo: z.number().min(1).max(2).default(1.08),
  }),
  slide: z.object({
    title: z.string(),
    items: z.array(z.object({ no: z.string(), title: z.string(), desc: z.string().optional() })).min(2).max(4),
  }),
  stat: z.object({
    kicker: z.string().optional(),
    title: z.string(),
    value: z.string(),
    suffix: z.string().optional(),
    format: z.enum(['number', 'percent']).optional(),
  }),
};

export const Item = z.discriminatedUnion('type', [
  CompositeItem,
  VideoItem,
  ImageItem,
  TextItem,
  CaptionItem,
  AudioItem,
]);

/* ---------- Document ---------- */

export const Document = z
  .object({
    version: z.literal('1.0'),
    source: Source,
    project: Project,
    tracks: z.array(Track).min(1),
    items: z.array(Item).min(1),
    assets: z.record(Asset),
  })
  .superRefine((doc, ctx) => {
    const trackIds = new Set(doc.tracks.map((t) => t.id));
    const itemIds = new Set<string>();

    for (const it of doc.items as any[]) {
      if (!trackIds.has(it.track)) {
        ctx.addIssue({ code: 'custom', message: `item ${it.id} 引用了不存在的 track ${it.track}` });
      }
      if (itemIds.has(it.id)) {
        ctx.addIssue({ code: 'custom', message: `item id 重复：${it.id}` });
      }
      itemIds.add(it.id);
      if (it.assetId && !doc.assets[it.assetId]) {
        ctx.addIssue({ code: 'custom', message: `item ${it.id} 引用了不存在的 asset ${it.assetId}` });
      }
    }

    // 已知 kind 的 params 结构校验
    for (const it of doc.items as any[]) {
      if (it.type === 'composite' && KIND_PARAMS[it.kind]) {
        const r = KIND_PARAMS[it.kind].safeParse(it.params ?? {});
        if (!r.success) {
          for (const iss of r.error.issues) {
            ctx.addIssue({ code: 'custom', message: `item ${it.id} 的 params(${it.kind}).${iss.path.join('.')}: ${iss.message}` });
          }
        }
      }
    }

    // 转场时长不得超过较短一侧的 50%（与渲染端 buildTimeline 的夹取规则一致）
    // 注意：必须按轨道内相邻比较，不能全局排序（跨轨相邻不代表转场相邻）
    const fps = doc.project.fps;
    const perTrack = new Map<string, any[]>();
    for (const it of doc.items as any[]) {
      const arr = perTrack.get(it.track) ?? [];
      arr.push(it);
      perTrack.set(it.track, arr);
    }
    for (const arr of perTrack.values()) {
      arr.sort((a, b) => a.from - b.from);
      for (let i = 1; i < arr.length; i++) {
        const cur = arr[i];
        const prev = arr[i - 1];
        if (!cur.transitionIn) continue;
        const want = cur.transitionIn.dur;
        const cap = (Math.min(prev.durationInFrames, cur.durationInFrames) / fps) * 0.5;
        if (want > cap + 1e-6) {
          ctx.addIssue({ code: 'custom', message: `item ${cur.id} 的 transitionIn.dur=${want}s 超过上限 ${cap.toFixed(2)}s（较短镜的 50%）` });
        }
      }
    }

    // 同轨重叠检查（D5：时间轴模型下同轨 item 不得重叠）
    const byTrack = new Map<string, Array<{ id: string; from: number; to: number; item: any }>>();
    for (const it of doc.items as any[]) {
      const arr = byTrack.get(it.track) ?? [];
      arr.push({ id: it.id, from: it.from, to: it.from + it.durationInFrames, item: it });
      byTrack.set(it.track, arr);
    }
    const audioTracks = new Set((doc.tracks ?? []).filter((t: any) => t.type === 'audio').map((t: any) => t.id));
    for (const [track, arr] of byTrack) {
      // 音频轨允许重叠（交叉转场时两段配音会自然叠一点）
      if (audioTracks.has(track)) continue;
      arr.sort((a, b) => a.from - b.from);
      const trackType = (doc.tracks ?? []).find((t: any) => t.id === track)?.type;
      for (let i = 1; i < arr.length; i++) {
        const overlap = arr[i - 1].to - arr[i].from;
        if (overlap <= 0) continue;
        // 视频轨允许「转场时长内」的重叠（交叉转场）
        const allowed =
          trackType === 'video' && arr[i].item.transitionIn
            ? Math.round(Number(arr[i].item.transitionIn.dur ?? 0) * fps)
            : 0;
        if (overlap > allowed + 1e-6) {
          ctx.addIssue({
            code: 'custom',
            message: `track ${track} 上 ${arr[i - 1].id} 与 ${arr[i].id} 重叠`,
          });
        }
      }
    }
  });

export type DocumentT = z.infer<typeof Document>;
export type ItemT = z.infer<typeof Item>;

/** 校验入口：抛错时带可读路径 */
export function validateDocument(input: unknown): DocumentT {
  const r = Document.safeParse(input);
  if (!r.success) {
    const lines = r.error.issues.map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`);
    throw new Error(`document 校验失败：\n${lines.join('\n')}`);
  }
  return r.data;
}
