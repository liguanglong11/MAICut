/**
 * 违规词检测（广告法 / 行业违禁 / 平台敏感）
 *
 * 合规场景必须「词典 + 正则」为主：可解释、可审计、召回确定。
 * LLM 只做二次消歧（见 adjudicate.ts），不替代规则。
 */
export type Severity = 'block' | 'warn';
export type Category = 'adlaw' | 'industry' | 'platform';

export type Rule = {
  id: string;
  category: Category;
  severity: Severity;
  re: RegExp;
  hint: string;
  /** 命中后若上下文匹配 except，则不算（用于序数消歧等） */
  except?: RegExp;
  /** 更精确的上下文例外判定（拿到整句原文与命中位置） */
  isException?: (text: string, start: number, end: number) => boolean;
  suggest?: string;
};

export type Hit = {
  ruleId: string;
  category: Category;
  severity: Severity;
  word: string;
  start: number;
  end: number;
  context: string;
  hint: string;
  suggest?: string;
};

/** 「第一」是序数还是绝对化：句首/标点后 + 后接标点或量词 → 序数 */
export function ordinalFirst(text: string, start: number, end: number): boolean {
  const atClauseStart = start === 0 || /[，。；！？\n、]/.test(text[start - 1] ?? '');
  const after = text.slice(end, end + 3);
  const enumerated =
    /^[，、。：:\s]/.test(after) ||
    /^(步|次|条|个|节|章|部|天|年|月|周|季|名|位|层|页|阶段|部分|点|句|段|课|招|条|先|再|看|讲|说|要|需|把|从|用|做|加|减|时|轮|遍)/.test(after);
  return atClauseStart && enumerated;
}

/** 广告法极限词：只收复合词，裸「最」误报太多 */
const ADLAW: Rule[] = [
  { id: 'adlaw-best', category: 'adlaw', severity: 'block', re: /(最好|最佳|最优|最强|最大|最高|最低|最便宜|最先进|最受欢迎|最权威|最专业|最顶级)/g, hint: '广告法禁止绝对化用语', suggest: '较好/更优' },
  { id: 'adlaw-first', category: 'adlaw', severity: 'block', re: /(第一|唯一|独家|首创|首个|首家|首屈一指)/g, hint: '「第一/唯一」属绝对化用语', except: /第[一1](步|次|条|个|节|章|部|天|年|月|周|季|名|位|层|页|阶段|部分|点)/, isException: (t, s, e) => /^(第一|第1)$/.test(t.slice(s, e)) && ordinalFirst(t, s, e), suggest: '领先/首批' },
  { id: 'adlaw-top', category: 'adlaw', severity: 'block', re: /(顶级|顶尖|国家级|世界级|全球级|殿堂级|天花板级)/g, hint: '「顶级/国家级」需资质证明，通常不可用', suggest: '优质/高水平' },
  { id: 'adlaw-absolute', category: 'adlaw', severity: 'block', re: /(100%|百分百|绝对|永久|万能|包治|根治|无副作用|零风险|稳赚|必赚|一本万利|立竿见影|保证有效|包回本)/g, hint: '绝对化/承诺性表述，禁止', suggest: '多数情况下/通常' },
  { id: 'adlaw-urgency', category: 'adlaw', severity: 'warn', re: /(限时抢购|仅此一天|最后一天|错过不再|史无前例|空前绝后)/g, hint: '虚假紧迫感，易被判违规' },
  { id: 'adlaw-price', category: 'adlaw', severity: 'warn', re: /(全网最低|史上最低|亏本清仓|跳楼价|白菜价)/g, hint: '价格类绝对化表述' },
];

/** 行业违禁：医疗/金融/教育/招商/房产 */
const INDUSTRY: Rule[] = [
  { id: 'ind-medical', category: 'industry', severity: 'block', re: /(治疗|治愈|药到病除|祖传秘方|疗效|包治百病|抗癌|降血压|降血糖|排毒)/g, hint: '医疗效果宣称需资质，普通内容不可用', suggest: '改善/辅助' },
  { id: 'ind-finance', category: 'industry', severity: 'block', re: /(保本|保收益|稳赚不赔|日赚|躺赚|零风险高回报|内幕消息|带你炒股)/g, hint: '金融收益承诺，属违禁', suggest: '存在风险' },
  { id: 'ind-education', category: 'industry', severity: 'block', re: /(包过|保过|押题|内部名额|保录取|包就业)/g, hint: '教育培训承诺，属违禁', suggest: '提升通过率' },
  { id: 'ind-franchise', category: 'industry', severity: 'block', re: /(零加盟费|包回本|加盟稳赚|三个月回本|半年回本)/g, hint: '招商加盟收益承诺，属违禁', suggest: '回本周期因店而异' },
  { id: 'ind-realestate', category: 'industry', severity: 'warn', re: /(学区房|稳涨|必涨|升值空间巨大)/g, hint: '房产升值承诺，风险高' },
];

/** 平台敏感：站外导流 */
const PLATFORM: Rule[] = [
  { id: 'plat-offsite', category: 'platform', severity: 'warn', re: /(加微信|加v|加V|微信号|私信我|点击链接|扫码|二维码|站外)/g, hint: '站外导流，多数平台限流或判违规', suggest: '站内私信' },
  { id: 'plat-contact', category: 'platform', severity: 'warn', re: /(电话咨询|联系电话|门店地址)/g, hint: '联系方式可能被判广告' },
];

export const RULES: Rule[] = [...ADLAW, ...INDUSTRY, ...PLATFORM];

export type ScanResult = { hits: Hit[]; blocked: boolean; warned: boolean };

/** 扫描文本，返回命中（重叠时保留更长的） */
export function scanBanned(text: string): ScanResult {
  const raw: Hit[] = [];
  for (const rule of RULES) {
    rule.re.lastIndex = 0;
    for (const m of text.matchAll(rule.re)) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      const ctx = text.slice(Math.max(0, start - 6), Math.min(text.length, end + 6));
      if (rule.except && rule.except.test(ctx)) continue;
      if (rule.isException?.(text, start, end)) continue;
      raw.push({
        ruleId: rule.id,
        category: rule.category,
        severity: rule.severity,
        word: m[0],
        start,
        end,
        context: ctx,
        hint: rule.hint,
        suggest: rule.suggest,
      });
    }
  }

  // 去重：同一区间保留更长的命中
  raw.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  const hits: Hit[] = [];
  for (const h of raw) {
    if (hits.some((k) => h.start >= k.start && h.end <= k.end)) continue;
    hits.push(h);
  }

  return {
    hits,
    blocked: hits.some((h) => h.severity === 'block'),
    warned: hits.some((h) => h.severity === 'warn'),
  };
}

/** 逐句扫描（caption/文案用） */
export function scanLines(lines: string[]): Array<{ line: string; index: number; result: ScanResult }> {
  return lines.map((line, index) => ({ line, index, result: scanBanned(line) }));
}
