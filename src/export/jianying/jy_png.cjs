'use strict';
/* 极简 PNG 生成器：只依赖 node 内置 zlib。
   用途：给剪映草稿生成「卡片底板」「标注形状」这类透明叠层图。
   不做文字渲染（文字全部交给剪映原生文本）。 */

const zlib = require('zlib');

// ---------------------------------------------------------------- CRC32
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

/** RGBA buffer (Uint8Array, 非预乘) → PNG Buffer */
function encodePNG(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0; // filter: none
    Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4)
      .copy(raw, y * (w * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;   // bit depth
  ihdr[9] = 6;   // color type RGBA
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- 画布
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

class Canvas {
  constructor(w, h) {
    this.w = w; this.h = h;
    this.px = new Uint8Array(w * h * 4); // 全透明
  }

  /** 源覆盖式混合一个像素（非预乘 alpha） */
  _blend(x, y, r, g, b, a) {
    if (a <= 0) return;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    const p = this.px;
    const da = p[i + 3] / 255;
    const sa = a;
    const oa = sa + da * (1 - sa);
    if (oa <= 0) return;
    p[i] = Math.round((r * sa + p[i] * da * (1 - sa)) / oa);
    p[i + 1] = Math.round((g * sa + p[i + 1] * da * (1 - sa)) / oa);
    p[i + 2] = Math.round((b * sa + p[i + 2] * da * (1 - sa)) / oa);
    p[i + 3] = Math.round(oa * 255);
  }

  /** 按 SDF 距离场填充/描边。sdf(px,py) 返回「到边界的带符号距离（像素）」 */
  _raster(bbox, sdf, { fill, stroke, strokeWidth = 0 }) {
    const [x0, y0, x1, y1] = bbox;
    const sx = Math.max(0, Math.floor(x0 - strokeWidth - 2));
    const sy = Math.max(0, Math.floor(y0 - strokeWidth - 2));
    const ex = Math.min(this.w - 1, Math.ceil(x1 + strokeWidth + 2));
    const ey = Math.min(this.h - 1, Math.ceil(y1 + strokeWidth + 2));
    const hw = strokeWidth / 2;
    for (let y = sy; y <= ey; y++) {
      for (let x = sx; x <= ex; x++) {
        const d = sdf(x + 0.5, y + 0.5);
        if (fill) {
          const a = clamp01(0.5 - d);
          if (a > 0) this._blend(x, y, fill[0], fill[1], fill[2], a * fill[3]);
        }
        if (stroke && strokeWidth > 0) {
          const a = clamp01(0.5 - (Math.abs(d) - hw));
          if (a > 0) this._blend(x, y, stroke[0], stroke[1], stroke[2], a * stroke[3]);
        }
      }
    }
  }

  roundRect(x, y, w, h, r, { fill, stroke, strokeWidth = 2 }) {
    const cx = x + w / 2, cy = y + h / 2, hw = w / 2, hh = h / 2;
    const rr = Math.max(0, Math.min(r, Math.min(hw, hh)));
    const sdf = (px, py) => {
      const qx = Math.abs(px - cx) - (hw - rr);
      const qy = Math.abs(py - cy) - (hh - rr);
      const ax = Math.max(qx, 0), ay = Math.max(qy, 0);
      return Math.hypot(ax, ay) + Math.min(Math.max(qx, qy), 0) - rr;
    };
    this._raster([x, y, x + w, y + h], sdf, { fill, stroke, strokeWidth });
  }

  ellipse(cx, cy, rx, ry, { fill, stroke, strokeWidth = 4 }) {
    const k = Math.min(rx, ry);
    const sdf = (px, py) => {
      const dx = (px - cx) / rx, dy = (py - cy) / ry;
      return (Math.hypot(dx, dy) - 1) * k;
    };
    this._raster([cx - rx, cy - ry, cx + rx, cy + ry], sdf, { fill, stroke, strokeWidth });
  }

  rect(x, y, w, h, { fill, stroke, strokeWidth = 2 }) {
    this.roundRect(x, y, w, h, 0, { fill, stroke, strokeWidth });
  }

  line(x1, y1, x2, y2, width, color) {
    const dx = x2 - x1, dy = y2 - y1;
    const len2 = dx * dx + dy * dy || 1;
    const sdf = (px, py) => {
      let t = ((px - x1) * dx + (py - y1) * dy) / len2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = x1 + t * dx, ey = y1 + t * dy;
      return Math.hypot(px - ex, py - ey) - width / 2;
    };
    this._raster([Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)],
      sdf, { fill: color });
  }

  /** 三角形（箭头头部）——用半平面判定，边缘做 1px 软化 */
  triangle(p1, p2, p3, color) {
    const [ax, ay] = p1, [bx, by] = p2, [cx, cy] = p3;
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(area) < 1e-6) return;
    const s = Math.sign(area);
    const sdf = (px, py) => {
      const d1 = ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / Math.hypot(bx - ax, by - ay);
      const d2 = ((cx - bx) * (py - by) - (cy - by) * (px - bx)) / Math.hypot(cx - bx, cy - by);
      const d3 = ((ax - cx) * (py - cy) - (ay - cy) * (px - cx)) / Math.hypot(ax - cx, ay - cy);
      return -Math.min(d1 * s, d2 * s, d3 * s);
    };
    this._raster([Math.min(ax, bx, cx), Math.min(ay, by, cy), Math.max(ax, bx, cx), Math.max(ay, by, cy)],
      sdf, { fill: color });
  }

  toPNG() { return encodePNG(this.w, this.h, this.px); }
}

// ---------------------------------------------------------------- 颜色
/** '#rrggbb' → [r,g,b,255] */
function rgb(hex, alpha = 1) {
  let s = String(hex || '#ffffff').trim().replace(/^#/, '');
  if (s.length === 3) s = s.split('').map((c) => c + c).join('');
  if (s.length !== 6) s = 'ffffff';
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16),
    Math.max(0, Math.min(1, alpha))];
}

module.exports = { Canvas, encodePNG, rgb, crc32 };
