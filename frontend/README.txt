========================================================
MAICut · 黑绿主题前端源码
版本：v49
日期：2026-11-25
文件数：38
解压后：5.95 MB
========================================================

一、这是什么

MAICut（AI 导演剪辑工具）的可点击原型前端，深色黑绿主题。
18 个页面，纯静态，没有构建步骤 —— 双击 html 就能在浏览器打开。

技术栈：原生 HTML / CSS / JavaScript，无框架、无打包、无依赖。
每个页面是一个独立 HTML 文件，样式和脚本全部内联。

配色一句话：黑底（#191919）+ 亮绿（#3DFF7C），按钮、强调、状态全是这个绿。

二、18 个页面

主流程（从进入到达成）：

  choice.html        怎么开始        入口，选「文案 / 口播视频 / 录音」三条路
  input-copy.html    创建文案生成视频   输入一段文案
  input-video.html   我有口播视频      上传已有的口播视频
  input-audio.html   上传口播录音      上传录音
  script.html        AI 编排视频      脚本 + 分句 + 配音，出初稿
  design.html        视频全局设计      画幅、字幕、配乐、风格，全局参数
  digital.html       数字人           选形象、选音色
  materials.html     我的素材         上传 / 管理素材
  library.html       拆片助手         把长视频拆成镜头片段
  mix.html           视频混剪         多段拼接
  storyboard.html    分镜控台         核心页面：逐镜改画面、换卡、调排布
  render-wait.html   正在出片         渲染进度
  done.html          出好了           成片预览 + 下载

辅助：

  index.html         创作视频         工作台首页
  works.html         我的作品         作品列表
  admin-works.html   成片管理         管理后台
  admin-jobs.html    我的作品         任务记录
  admin-materials.html 我的作品       素材台账

三、主题机制（要改颜色看这里）

两套配色写在同一个 <style> 里，靠 body 的 class 切换：

  <body class="dark">    黑绿（18 个页面全部默认这个）
  <body class="light">   白底绿

黑绿这套的完整色值（storyboard.html 第 768 字符附近，18 个页面完全一致）：

  --bg:#191919          页面底色（近黑）
  --panel:#212121       面板
  --raised:#292929      浮起层
  --hover:#262626       悬停
  --line:#2E2E2E        分割线
  --line2:#3C3C3C       强分割线
  --tx:#F5F5F3          主文字（近白）
  --tx2:#A8A8A4         次文字
  --tx3:#6B6B67         弱文字
  --grn:#3DFF7C         主绿（强调、状态、图标）
  --grn-t:#3DFF7C       绿字
  --grn-btn:#3DFF7C     按钮底
  --grn-btn-h:#6BFF9C   按钮悬停
  --grn-line:rgba(61,255,124,.42)   绿描边
  --grn-soft:rgba(61,255,124,.09)   绿底纹
  --btn:#3DFF7C         主按钮
  --btntx:#0A0A0A       按钮上的字（黑）
  --ok:#3DFF7C          成功态
  --risk:#C4553F        警示
  --blue:#529CCA        链接

白底那套（body.light）主绿是 #12B764，深一档。

改主题只要改这一段变量，页面结构一行不用动。

四、怎么打开

最简单：双击任意 html，浏览器直接打开。页面之间互相跳转（都是相对路径）。

要起服务也行，任意静态服务器指到这一层目录即可，没有路由要求。

注意：页面里调后端接口的部分（上传、出片、保存）在这个包里没有后端，会报接口不存在；
界面和交互都能走，只是数据是演示数据。

五、assets 里是什么

  maicut-motion.css    8.0 KB   动效包（页面进出淡出、列表错峰入场）
  maicut-motion.js     6.4 KB   动效包的 JS 部分（可整包删除，删了就回到无动效）
  favicon.svg          256 B    站点图标
  works_seed.json      3.4 KB   作品列表的演示数据
  broll/manifest.json  2.0 KB   B-roll 素材索引（演示）
  broll/thumbs.json    630 B    B-roll 缩略图索引（演示）
  *.jpg × 14           1.3 MB   演示图片（before/after 对比图、ar_* 风格示意）

六、本包不含什么

  - 后端：接口服务、出片渲染、配方库
  - 素材库：真实 B-roll（本包只有 14 张演示图）
  - 字体：页面用系统字体（PingFang SC / 微软雅黑），不需要额外字体文件
  - 旧版备份：v49 目录里的 backups/（各页面的 .bak 文件）没有放进来

七、页面规模说明

18 个页面每个 130–350 KB，看起来大，是因为样式和脚本全部内联在一个文件里。
读的时候按 <style> / <body> / <script> 三段切，会快很多。

========================================================
