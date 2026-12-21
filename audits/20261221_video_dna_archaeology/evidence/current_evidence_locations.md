# current MAICut evidence locations
1527:  var DEF = 'https://hfx7szty3b.coze.site';   /* 直连引擎：CORS 全开、无鉴权，v1 内测走这条 */
1529:     var DEF = '/api';
1546:  var enabled = !forced && (qs('live') === '1' || !local);
4244:      API.req('POST', '/api/recipes/adopt', { breakdownId:SUG_BD, suggestionId:d.id, scene:'library' })
4276:      API.req('POST', '/api/recipes/' + encodeURIComponent(d.recipeId) + '/retire', { breakdownId:SUG_BD })
4339:  API.req('POST', '/api/suggestions', { scene:'library', rows:rows, summary:sugSummaryOf(rows) })
4415:function fakePick(){
4420:function tear(){
4471:   后端三件已实证：POST /template/learn {media:{data,name},save:false} → template + basis.stats
4474:var M9 = (function(){
4661:      API.req('POST', '/template/learn', { media:{ data:data, name:cur.name }, save:false }, { timeout:TMO })
src/server/http.ts:380:      if (path === '/api/ingest/video' && req.method === 'POST') {
src/ingest/video.ts:164:export function assembleVideoDocument(sentences: Sentence[], opts: BuildVideoDocOptions): DocumentT {
src/ingest/video.ts:291:export function buildVideoDocument(words: Word[], opts: BuildVideoDocOptions): DocumentT {
src/ingest/video.ts:296:export function buildVideoDocumentFromAsr(groups: AsrSentence[], opts: BuildVideoDocOptions): DocumentT {
src/ingest/video.ts:355:export async function ingestVideo(input: IngestVideoInput, deps: IngestDeps = {}): Promise<IngestVideoResult> {
2: * 实时 ASR（paraformer-realtime-v2，WebSocket 流式）
10: * 重要：paraformer 的 word 时间会压缩停顿（实测 0.7s 停顿只报 0.24s），
24:export const ASR_MODEL = 'paraformer-realtime-v2';
29:  if (process.env.DASHSCOPE_API_KEY) return process.env.DASHSCOPE_API_KEY;
31:  const k = (s.match(/^API_KEY=(.+)$/m) ?? [])[1]?.trim();
32:  if (!k) throw new Error('未找到 API_KEY');
135:  const model = opts.model ?? ASR_MODEL;
