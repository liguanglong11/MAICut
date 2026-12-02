========================================================
AI 导演剪辑工具 · 前端源码
打包时间：2026-12-03
文件数：17
解压后：2.55 MB
========================================================

一、这是什么

一套纯静态前端，没有构建步骤。浏览器直接打开就能看界面。
除了两个 .js 是打包产物，其余都是单文件 HTML —— CSS 和 JS 全部内联在 HTML 里。

技术栈：原生 HTML / CSS / JavaScript。没有 React、没有 Vue、没有框架。
页面之间靠 fetch 调后端接口，不靠前端路由。

一个特点需要提前说：页面文件很大（最大的 168 KB），因为样式和逻辑全写在一个文件里。
读的时候按 <style> / <body> / <script> 三段切，会快很多。

二、目录

public/
  home.html            20 KB   「我的项目」项目列表、新建、回收站
  intake.html         145 KB   上传素材 → 生成脚本（四类输入：文案 / 图片 / 口播视频 / 配音）
  index.html          168 KB   可视化分镜台 v272（核心页面：左项目树、中画布、右参数）
  templates.html       52 KB   模板库（存 / 取 / 学 镜头配方）
  library.html         14 KB   素材池（B-roll 索引、画幅、可用性标注）
  split.html           19 KB   拆片工位（把长视频拆成镜头片段）
  cmp.html            3.8 KB   对比页（两版成片并排）
  _cmp/cmp.html       3.2 KB   对比页（子目录版，同功能）
  player.html         1.0 KB   实时预览的壳（只做挂载）
  player.js           743 KB   预览器运行时代码（esbuild 产物，勿手改）
  player.bundle.js    809 KB   分镜台预览器（出片同源组件 + @remotion/player，esbuild 产物，勿手改）
  upload-chunks.js     10 KB   大文件分片上传
  assets/live_preview.js  4.6 KB   实时预览的薄封装
  assets/default_cfg.js   2.7 KB   默认参数（画幅、字号、时长等）
  fonts/fonts.css     667 KB   字体声明（@font-face + unicode-range 分片，由 build_player.mjs 生成，勿手改）
  sfx-plan-map.json   6.4 KB   音效方案映射
  sfx-map.json        641 B    音效名映射

三、怎么起

前端不编译。后端是原生 Node http（没用 express），手写路由，静态文件从 public/ 目录读。
后端监听端口取环境变量 PORT，默认 5000。

把 public/ 放到任意静态服务器根目录，或者用后端起。访问路径与文件对应关系：

  /                 →  home.html
  /home.html        →  home.html
  /intake           →  intake.html
  /editor           →  index.html
  /templates        →  templates.html
  /split            →  split.html
  /index.html       →  index.html
  /library.html     →  library.html
  /player.html      →  player.html
  /cmp.html         →  cmp.html

四、页面之间怎么走

  home（项目列表）
    → intake（新建，上传素材，选配方）
      → index（分镜台：改镜头 / 换卡 / 调排布 / 重排）
        → 出片
          → cmp（两版并排比）

五、接口依赖（前端要能用，后端必须提供这些）

  GET    /api/projects              项目列表
  POST   /api/projects              新建项目
  DELETE /api/projects/recycle/...  回收站
  GET    /api/avatars               数字人形象
  POST   /api/avatars/video/chunk   形象视频分片上传
  POST   /api/avatars/select        选形象
  GET    /api/voices                音色列表
  POST   /api/upload/precheck       上传前预检（去重 / 大小）
  GET    /split                     拆片列表
  POST   /split/learn               学习拆片结果
  GET    /split/clips               片段
  GET    /template/list             模板列表
  POST   /template/save             存模板
  POST   /template/learn            学模板
  POST   /template/delete           删模板
  GET    /recipe/list               配方列表
  POST   /build                     出片（核心，在 server.js 里，本包不含）
  GET    /public/assets/...         静态素材

六、本包不含什么（有意排除）

  - 后端：server.js（819 KB，Node 服务，含 /build 出片逻辑）、lib/（渲染逻辑）、config/（配方库）
  - 素材：public/assets/ 251 MB（B-roll 图与视频）、public/fonts/ 20 MB（字体分片）、
          public/bgm/ 13 MB（配乐）、public/broll_preset/ 12 MB、public/sfx/ 720 KB
  - 预览器源码：02_线上服务/remotion_app/src（React 组件，player.bundle.js 的源）
  - 依赖：node_modules
  - 密钥：所有 .env、带 token 的配置

七、读代码的三个入口

  1. 想知道「界面长什么样、有哪些操作」
     直接读 index.html 的 <body> 部分，HTML 结构就是界面结构

  2. 想知道「某个按钮点了干什么」
     在 index.html 里搜按钮文案或同名函数，一般紧跟一个 fetch

  3. 想知道「预览画面怎么画出来的」
     player.bundle.js 是打包产物，源在 02_线上服务/remotion_app/src

八、已知问题（这份代码现在的状态）

  - 手机端窄屏下，表格右列会被切掉（已知，未修）
  - index.html / intake.html 里部分中文以 UTF-8 转义形式存储，直接用 cat 看是乱码，用编辑器打开正常

========================================================
