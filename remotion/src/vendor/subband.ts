/* v463 subband：类型壳。
   真源在 ../subband.js（CommonJS）——渲染侧和出片报告侧（node 算 sub_dropped）必须吃同一份，
   抄两份必然漂移（v461 设计稿 §2 根因③）。这里只做类型声明，零逻辑。 */
// @ts-ignore
import * as SB from '../subband.js';

export type SubGeom = {
  size0: number; wrap: boolean; vpad: number; bottom: number; bottomPx: number;
  availW: number; perLine: number; maxLines: number; shrinkOn: boolean;
};
export type SubBand = {
  hasSub: boolean; lines: number; size: number;
  blockH: number; bandTop: number; bottomPx: number; geom: SubGeom;
};
export type SubShift = {dy: number; subFs: number; dropSub: boolean};

export const subGeom = SB.subGeom as (shot: any, sub: any, W: number, H: number) => SubGeom;
export const cueFit = SB.cueFit as (raw: string, g: SubGeom) => {lines: number; size: number; eff: number; blockH: number};
export const measureSub = SB.measureSub as (shot: any, sub: any, W: number, H: number) => SubBand;
export const subInkBottom = SB.subInkBottom as (y: number, fs: number) => number;
export const cardShift = SB.cardShift as (bandTop: number, H: number, subY0: number, subFs: number) => SubShift;
export const ZERO_SHIFT: SubShift = SB.ZERO;

/* v463 收口①：卡路由判据（与 ShotCards 路由同源）。cards2/Card2 入口只用这两个。 */
export const isCardRoute = SB.isCardRoute as (cards: any, card?: any) => boolean;
export const cardOf = SB.cardOf as (shot: any) => any;
/* v463 收口②：副行几何单一真源。Drawer 读表，不写字面值。
   support 三态：supported / layout_unsupported / 无副行版式不在表里。 */
export type LayoutSub = {y0: number | null; fs: number | null; support: string};
export const LAYOUT_SUB = SB.LAYOUT_SUB as Record<string, LayoutSub>;
