# 小红书搜索线索（**不是样本，不能当数据**）

**采集时间**：2026-12-20（Asia/Shanghai）。来自 `web_search` 搜索摘要；没有一条成功打开正文/视频、没有一条拿到点赞/收藏/评论/播放。

## 本轮实际尝试访问（全部失败）

- `https://www.xiaohongshu.com/discovery/item/69b39752000000001b0003a3`
- `https://www.xiaohongshu.com/discovery/item/6455208e0000000011011253`
- `https://www.xiaohongshu.com/discovery/item/686f3d76000000000b02ddd8`
- `https://www.xiaohongshu.com/discovery/item/6a4a0b91000000000f03267a`

方法：curl/urllib 桌面与iPhone UA；`/discovery/item/<id>` 与 `/explore/<id>`；`web_fetch`；Playwright + headless Chrome；XHS搜索引擎页面。
结果：
- 直接 item/explore：HTTP 200 但 302/redirect 到 `/404?...error_code=300031&error_msg=当前笔记暂时无法浏览`（英文版页面类似）；桌面/移动一致。
- 站内搜索 `search_result?keyword=万宁 桨板&source=web_search_result_notes`：显示 **“登录后查看搜索结果”**，没有结果卡片/笔记链接。
- 未登录、未绕过登录或验证码。

## 搜索摘要里出现的 XHS 线索（**仅线索**）

| 标题/开头摘要 | 链接 | 摘要里可见的片段 | 不能用于 |
|---|---|---|---|
| 🌊 万宁荒野俱乐部桨板基地，闯入现实版亚马逊！ | https://www.xiaohongshu.com/discovery/item/69b39752000000001b0003a3 | “10分钟就能上手，不会游泳也能玩，教练全程护航”“全包体验：桨板+救生衣+跟拍+防晒防蚊”“气根垂落/水上秋千…” | 未看原笔记、未验证商家/数据；不能当事实/样本 |
| Travels｜万宁桨板SUP体验 划桨板去看海吧 | https://www.xiaohongshu.com/discovery/item/6455208e0000000011011253 | 美团找@大黑户外游俱乐部、日月湾村里、店旁是河道；两种桨板/教练指导 | 原帖 404；不能复核作者、日期、数据 |
| 🌿「日月湾雨林浆板｜在海风与古树间划水 | https://www.xiaohongshu.com/discovery/item/686f3d76000000000b02ddd8 | 6:30–8:30、行前清单、田新村码头→600m古河道→3个瀑布群→椰林浅滩、潮汐 | 不能当路线/时长承诺；未看全文 |
| 万宁 🏝️椰林桨板初体验！在热带雨林看日落 | https://www.xiaohongshu.com/discovery/item/6a4a0b91000000000f03267a | 2小时、教练指导/拍照、4:30那趟、18点夕阳 | 不能当普遍班次；未看原笔记 |
| 万宁不只有冲浪！野河划桨板更适合夏天 | https://www.xiaohongshu.com/discovery/item/69f853e50000000037037d81 | “总有新玩法过夏天”“水上运动”“海南旅游攻略” | 无数据/无观看 |
| 来万宁一定要体验的椰林桨板 | https://www.xiaohongshu.com/discovery/item/6a473175000000001102c4c8 | 教练讲基础/救生衣、来回5km、秋千 | 无数据/无观看 |
| 关掉电视丨在海南万宁我找到了比动画片更燃 | https://www.xiaohongshu.com/discovery/item/6a11b30c0000000038022652 | 海南/万宁溯溪/浆板/亲子游、教练手把手、组队竞速 | 无数据/无观看 |
| 大自然的减速带，深度放松的奇妙感受 | https://www.xiaohongshu.com/discovery/item/66f5587d000000002a037578 | 田新村集合、领取咖啡/保险、基础教学、雨林体验 | 无数据/无观看 |
| 别去沙滩，教练带娃万宁浆板溯溪 | https://www.xiaohongshu.com/discovery/item/6a64ab3d000000000100d046 | 椰影、亲子、坐着/趴着、水浅、救生衣鞋子 | 无数据/无观看 |
| 雨林桨板🏄🏻‍♀️，人生若有新体验 你别拒绝 | https://www.xiaohongshu.com/discovery/item/6a257cac000000001c026fec | 148/person、接送码头、安全讲解、天气很热、田新村河清、水上秋千 | 价格/套餐为帖子历史说法；未看原帖，不能作业务事实 |

## 能用来做什么

- **只能用来生成待验证的问题/搜索词**：如“不会游泳能玩吗”“要穿什么”“哪班次”“多少钱”“下雨能玩吗”。
- 不能用于计算互动、判断平台机制、选择“爆款方向”或当证据。
- 小红书平台机制/用户差异在本轮**无可验证样本** → 最终判断为 **BLOCKED（XHS）**，而非“已研究”。

## 二手背景（不是本轮样本）

- 海南日报 2026-10-04 S02（https://res.hndaily.cn/file/news/20261003/cid_153_688209.html）：万宁大黑户外俱乐部采访称“八九成岛外客”“大多由小红书、抖音预约引流”。这是单店受访者说法+记者稿件，只能证明“商家声称这两个平台有预约线索”，不能推断平台机制/转化率。
- 中国日报 2026-09-24 转述“小红书兴趣游趋势报告”：体验型旅游搜索环比+48%等（二手，未取得原报告方法）。只能当宏观命题，不能当本轮统计。
