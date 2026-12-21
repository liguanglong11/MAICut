/**
 * E14 product integration candidate: Node port of E10's R8 "persistent-change ratio" shot detector.
 * Input: video file (ffmpeg must be available). Output: shot boundaries with start/end sec.
 * Method: 12 fps 64x64 RGB frames -> cross-boundary dissimilarity / within-segment dissimilarity
 * (window W=6 frames = 0.5s) -> robust peak threshold (median + k*1.4826*MAD over lower 75%) ->
 * NMS 0.5s -> ratio>=1.5 -> merge detections closer than 0.6s.
 * E10 external-validation reference: E09 8 real-labelled videos F1 .821 (±0.7s).
 * This is a HARD candidate: frames and confidence are heuristic; no claim of full generalization.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const FFMPEG = process.env.FFMPEG ?? (existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg');
export const SHOT_METHOD = 'r8-ratio-v1+k6+min_ratio1.5+min_gap0.6';

export type ShotBoundary = {
  id: string; startSec: number; endSec: number; method: string; confidence: number;
};

function median(a: number[]): number { const s=[...a].sort((x,y)=>x-y); const m=s.length>>1; return s.length%2? s[m] : (s[m-1]+s[m])/2; }
function percentile(a: number[], p: number): number { const s=[...a].sort((x,y)=>x-y); const i=Math.min(s.length-1,Math.max(0,Math.floor((s.length-1)*p))); return s[i]; }

/** Pure helper: frame mean-abs L1 sequence -> selected peak times (seconds). Exposed for tests. */
export function detectFromFrames(frames: Uint8Array, frameCount: number, durationSec?: number): number[] {
  const N=64, FS=N*N*3;
  if (frameCount < 28) return [];
  const D=12, W=6, K=6;
  const dif=(i:number,j:number)=>{let s=0; for(let k=0;k<FS;k++) s+=Math.abs(frames[i*FS+k]-frames[j*FS+k]); return s/FS/255;};
  const ratio:number[]=[];
  for(let i=0;i<frameCount-1;i++){
    const pre0=Math.max(0,i-W+1), pre1=i+1, post0=i+1, post1=Math.min(frameCount,i+1+W);
    if(pre1-pre0<2||post1-post0<2){ratio.push(1);continue;}
    let wp=0,wo=0; for(let a=pre0;a<pre1-1;a++) wp+=dif(a,a+1); wp/=pre1-pre0-1;
    for(let a=post0;a<post1-1;a++) wo+=dif(a,a+1); wo/=post1-post0-1;
    const ip=[pre0,Math.floor((pre0+pre1-1)/2),pre1-1]; const iq=[post0,Math.floor((post0+post1-1)/2),post1-1];
    let cr=0,n=0; for(const a of ip) for(const b of iq){cr+=dif(a,b);n++;} cr/=n;
    ratio.push(cr/(0.5*(wp+wo)+1e-4));
  }
  const low=ratio.filter(x=>x<=percentile(ratio,0.75));
  const med=median(low.length?low:ratio), mad=median((low.length?low:ratio).map(x=>Math.abs(x-med)))+1e-9;
  const thr=med+K*1.4826*mad;
  const out:number[]=[];
  for(let i=1;i<ratio.length-1;i++){
    const t=(i+1)/D; if(t<0.3) continue;
    if(ratio[i]>=thr && ratio[i]>=ratio[i-1] && ratio[i]>=ratio[i+1] && (out.length===0||t-out[out.length-1]>=0.5) && ratio[i]>=1.5) out.push(+t.toFixed(3));
  }
  const merged:number[]=[]; for(const t of out){ if(merged.length===0||t-merged[merged.length-1]>=0.6) merged.push(t); }
  return merged;
}

export function detectShotBoundaries(file: string, durationSec: number): ShotBoundary[] {
  const W=64, FPS=12;
  const raw = execFileSync(FFMPEG, ['-v','error','-i',file,'-vf',`fps=${FPS},scale=${W}:${W}`,'-f','rawvideo','-pix_fmt','rgb24','-'], {maxBuffer: 512*1024*1024});
  const n=Math.floor(raw.length/(W*W*3));
  const cuts=detectFromFrames(new Uint8Array(raw.buffer,raw.byteOffset,raw.byteLength),n,durationSec);
  const bounds=[0,...cuts,durationSec].filter((v,i,a)=>i===0||v>a[i-1]+0.1);
  const shots:ShotBoundary[]=[];
  for(let i=0;i<bounds.length-1;i++){ shots.push({id:`shot_${String(i+1).padStart(2,'0')}`,startSec:+bounds[i].toFixed(3),endSec:+bounds[i+1].toFixed(3),method:SHOT_METHOD,confidence:0.5}); }
  return shots;
}
