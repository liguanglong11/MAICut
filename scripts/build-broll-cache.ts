/** 重建当前 B-roll catalog 的语义向量缓存（build/broll-embedding.json）。 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadCatalog } from '../src/assets/catalog.js';
import { buildEmbeddings } from '../src/assets/semantic.js';

const cat = await loadCatalog();
const cache = await buildEmbeddings(cat.items);
mkdirSync(resolve('build'), { recursive: true });
writeFileSync(resolve('build/broll-embedding.json'), JSON.stringify(cache));
console.log(JSON.stringify({ model: cache.model, dim: cache.dim, count: Object.keys(cache.items).length, catalog: cat.items.length }));
