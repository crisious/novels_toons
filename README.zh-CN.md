# Novels&Toons

[한국어](README.md) · [English](README.en.md) · **中文** · [日本語](README.ja.md)

**边写边连载的纯静态 AI 网络小说与网漫书库**

一款内置浏览器**写作室**与**作者工作室**的个人网络小说/网漫平台：在写作室中撰写文稿，在工作室进行章节管理、拼写校对或调用 AI 写作代理，并一键发布连载。无需后端服务器或数据库，所有页面均以静态文件运行，账号与连载数据安全保存在用户浏览器本地。

[打开网站](https://crisious.github.io/novels_toons/) · [从写作到连载](#从写作到连载) · [页面结构](#页面结构) · [本地构建与测试](#本地构建与测试)

![Novels&Toons 首页界面。顶部为题材筛选栏，下方并排展示主打连载作品的封面横幅卡片。](docs/images/site-overview.png)

## 从写作到连载

1. **在写作室（`/writer/`）或工作室撰写文稿。** 同时管理章节与作品设定维基，写作内容每 5 秒自动保存到浏览器本地存储。支持拖放导入桌面端项目文件（`.json`），也可将 Markdown（`.md`・`.txt`）文稿转换为写作室 JSON 格式并直接连载。
2. **在作者工作室（`/studio/`）管理章节与校对拼写。** 一览草稿的章节数、字数、写作状态与拼写提示，支持新增、修改、排序与下架章节，并按竖版 2:3 比例上传封面。与 AI 协同创作的作品可标注“AI 协作”标识。
3. **使用 AI 写作代理生成章节草稿与网漫分镜。** 支持 Claude（Anthropic）、Google Gemini 及 OpenAI 兼容接口（OpenAI、Ollama、LM Studio 等），提供推荐模型快捷标签与自由输入模型名，并以实时 SSE 流式预览（自动兼容 JSON 回退）与写作室维基自动注入完成**策划 → 撰写 → 润色 → 拼写校对 → 摘要** 5 阶段写作。
4. **即时连载或定时预约发布。** 作者备注块与备忘章节自动剔除、分隔线规整为 `* * *`。支持章节预约发布时间（`publishAt`：立即、24 小时或 7 天间隔），未到公开时间的章节不会在读者端露出，作者可在工作室查看预约标记或一键立即公开。

### 内置韩语拼写校对

在浏览器本地基于规则检测并修正 60 余种常见韩语拼写与分词错误，内置 `물때`、`밀물때`、`썰물때`、`제때`、`한때` 等复合名词例外词典与 `구지` 边界语境保护，避免误报。正文不会上传至外部服务器。

> 몇일 → **며칠** · 안되요 → **안 돼요** · 갈께요 → **갈게요** · 할수있다 → **할 수 있다** · 금새 → **금세** · 설겆이 → **설거지**

### 网漫制作与连载

在作者工作室的**网漫分镜工作室**中，可通过韩语维基百科素材检索、AI 分镜生成、竖线（`|`）脚本或 `scripts/webtoons/*.json` 导入编辑最多 10 话（每话 2~12 格）分镜，并直接在浏览器 Canvas 中合成 `720×960` JPEG 气泡与旁白画面，一键即时或预约连载。本地 ComfyUI 脚本（`scripts/gen_webtoon.py`）支持 `WEBTOON_FONT` 并自动识别 macOS、Linux 与 Windows 韩文字体。

```sh
python scripts/gen_webtoon.py                   # 仅根据 scripts/webtoons/*.json 生成缺失画面
python scripts/gen_webtoon.py --only goblin-laundry  # 仅处理指定作品
python scripts/gen_webtoon.py --letter-only     # 保留原图，仅重新合成对话气泡与旁白
```

## 页面结构

| 页面 | 路径 | 主要功能 |
| --- | --- | --- |
| 首页 | `/` | 编辑推荐作品、本浏览器中我常读的作品、全题材筛选（含悬疑、轻小说、游戏、体育、架空历史、短篇）、最近阅读快捷继续阅读、隐藏 19+ 作品筛选、全局搜索快捷键（`⌘K`/`Ctrl+K`、`/`）与简介匹配摘要及方向键跳转、深色模式切换 |
| 我的书架 | `/library/` | 最近阅读记录继续阅读（单条/全部清除、拒绝存储同意时的提示与 `/policy/` 链接）、收藏作品列表与取消收藏、隐藏 19+ 筛选 |
| 作品详情 | `/novel/…`、`/work/?id=…` | 封面横幅、简介、章节列表、收藏、继续阅读、19+ 成人内容确认门禁、作品独立 OpenGraph/Twitter/Canonical SEO 元标签 |
| 阅读器 | `/read/?n=…&e=…` | 顶部阅读进度条、分章节滚动位置保存与恢复、键盘方向键（`←`/`→`）切话、侧滑章节目录抽屉（`Esc` 关闭）、字体/字号/行距/正文宽度/背景主题（默认/护眼纸色/柔和夜间）定制、同会话防重复计数、竖屏条漫浏览、19+ 会话确认保护 |
| 作者工作室 | `/studio/` | 写作室同步（检测已打开写作室标签页）、Markdown 转换连载、直接新建小说、章节管理（草稿暂存・预约发布/立即公开・分镜说明编辑）、网漫上传、**网漫分镜工作室**（维基百科素材检索・多话分镜表编辑・Canvas 气泡合成一键连载）、按账号隔离的 AI 写作代理（SSE 流式预览・写作室维基注入・Claude/Gemini/OpenAI 兼容与自定义模型输入）、v2 JSON 备份恢复、公开出版包导出 |
| 拼写检查器 | `/spell/` | 对粘贴的文稿即时进行拼写与分词校对（含复合名词与边界防误报规则） |
| 写作室 | `/writer/` | 集章节与设定维基于一体的网页写作环境（15MB WASM 首次加载进度遮罩、基于 `BroadcastChannel`、`storage` 与心跳锁的跨标签页防覆盖保护，详见 [`docs/writer-wasm-architecture.md`](docs/writer-wasm-architecture.md)） |
| 账号 · 政策 · SEO | `/login/`、`/policy/`、`/robots.txt`、`/sitemap.xml` | 含笔名、密码确认与政策同意的本地注册、加盐 PBKDF2 登录、修改密码与注销账号、按账号隔离作品管理、运营政策说明及阅读记录存储同意设置、静态 `robots.txt` 与 `sitemap.xml` 及每页单一 `<h1>` 无障碍结构 |

## 本地构建与测试

在 Node.js 20+（CI 环境为 Node.js 22）下通过 Next.js 16 静态导出进行构建。推送至 `main` 分支后，[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) 会先执行检查再自动部署到 GitHub Pages。

```sh
npm install
npm run dev        # 启动本地开发服务器
npm run lint       # 运行 ESLint 9 静态代码检查
npm test           # 运行 Node 单元测试（tests/*.test.mjs）
npm run build      # 在 out/ 目录生成静态站点（含 flatten-rsc.mjs）
npm run test:e2e   # 依次运行 7 项核心 E2E 测试（基于 out/）
npx serve out      # 使用本地静态服务器预览
```

在 GitHub Pages 等子路径下托管时，请在构建时指定 `NEXT_PUBLIC_BASE_PATH`：

```sh
NEXT_PUBLIC_BASE_PATH=/novels_toons npm run build
```

### 将公开出版包导入仓库

在作者工作室（`/studio/`）将单部或全部连载作品导出为 `novels-toons-publish-bundle.json` 后，可通过以下命令校验并无重复写入静态资源（`public/novels/`、`public/toons/`、`public/covers/`）及官方连载作品元数据（`src/lib/novels.js`、`src/lib/novels-episodes.json`、`src/lib/toons.json`）：

```sh
npm run publish:import -- novels-toons-publish-bundle.json --dry-run  # 预检数据结构与目标路径
npm run publish:import -- novels-toons-publish-bundle.json            # 正式写入静态资源与元数据
```

### 官方目录质量校验

全面检查作品元数据与话数连续性、小说正文篇幅、重复段落与 AI 工作汇报语句、网漫画格与替代文本以及封面文件。

```sh
npm run validate:catalog                            # 严格模式（缺少正文或图片即失败）
npm run validate:catalog -- --allow-pending-assets  # 制作中：仅将缺失文件计为待处理
npm run sync:novels                                 # 根据小说正文更新话数列表（标题、摘要、字数）（-- --check：仅预览）
```

如需公开准备中的作品，在 [`src/lib/catalog.json`](src/lib/catalog.json) 中将该作品的 `published` 改为 `true`，它便会同时出现在首页、搜索、详情页和 sitemap 中。未公开作品只检查数据与分镜，缺少图片仅作警告。

端到端测试基于 headless Chrome（CDP），兼容 macOS、Linux 与 Windows，并会在测试内部自动启停静态服务器与模拟 AI 服务器。如 Chrome 位于自定义路径，可通过 `CHROME_PATH` 环境变量指定。

```sh
npm run test:e2e                               # 顺序运行以下 7 项 E2E 测试
node scripts/e2e/studio-e2e.mjs local          # 登录・连载・网漫上传・AI 代理・备份（基于 out/）
node scripts/e2e/studio-manage-e2e.mjs         # 章节管理・网漫分镜编辑・含图备份恢复
node scripts/e2e/account-e2e.mjs               # 注册・PBKDF2 登录・改密・注销・账号作品隔离
node scripts/e2e/md-import-e2e.mjs             # MD 文稿转写作室 JSON・直接连载・重传更新・发送到写作室
node scripts/e2e/phase2-e2e.mjs                # 第 2 阶段集成（标题修改・alt 保留・隔离・出版包・书架・19+ 门禁）
node scripts/e2e/phase3-e2e.mjs                # 第 3 阶段集成（Canvas 分镜连载・预约发布・AI 流式/维基・写作室冲突防护）
node scripts/e2e/phase4-e2e.mjs                # 第 4 阶段集成（阅读器进度/目录/主题/方向键/防重计数・搜索快捷键/简介・SEO・单一 h1）
node scripts/e2e/studio-e2e.mjs https://crisious.github.io/novels_toons   # 针对线上站点运行
```

<details>
<summary>ComfyUI 封面批量生成与代码结构</summary>

官方连载作品封面通过本地 ComfyUI（Z-Image Turbo）及 [`scripts/cover-prompts.json`](scripts/cover-prompts.json) 提示词生成。

```sh
python scripts/gen_covers.py                       # 仅生成缺失封面
python scripts/gen_covers.py --force               # 重新生成全部封面
python scripts/gen_covers.py --only archive-of-ash-crown --force   # 仅重新生成指定作品封面
```

目前公开的小说封面是用无头 Chrome 绘制的临时封面（`npm run covers:temp`），以相同文件名替换后运行 `npm run covers:temp -- --og-only`，即可同时更新链接预览图（`public/og/`）。

- [`src/app/`](src/app/) · [`src/components/`](src/components/)：Next.js App Router 页面及顶部栏、封面、搜索、拼写检查、账号与章节管理 UI 组件
- [`src/lib/manuscript.js`](src/lib/manuscript.js) · [`src/lib/markdown.js`](src/lib/markdown.js)：写作室原稿与 Markdown（`.md`・`.txt`）→ 读者端连载章节转换器
- [`src/lib/agent.js`](src/lib/agent.js)：策划→撰写→润色→拼写校对→摘要 5 阶段 AI 写作代理与网漫分镜生成器
- [`src/lib/imagestore.js`](src/lib/imagestore.js)：作者上传网漫分镜图的浏览器 `IndexedDB` 存储模块
- [`src/lib/account.js`](src/lib/account.js)：基于加盐 PBKDF2 的本地账号认证与管理
- [`scripts/gen_webtoon.py`](scripts/gen_webtoon.py) · [`scripts/webtoons/`](scripts/webtoons/)：分镜 → 出图 → 气泡合成 → 章节文件夹生成工具与 4 部网漫分镜及规格（已公开 1 部 50 话 + 筹备中 3 部 30 话）
- [`src/lib/spell.js`](src/lib/spell.js)：基于规则的韩语拼写与分词校对引擎
- [`src/lib/store.js`](src/lib/store.js) · [`src/lib/novels.js`](src/lib/novels.js)：浏览器 `localStorage` 存储、同意状态管理及官方连载作品目录（[`catalog.json`](src/lib/catalog.json)）
- [`docs/bibles/`](docs/bibles/)：48 部官方网络小说的设定集（人物口吻与称呼、世界观、逐话剧情），与 4 部网漫分镜及规格共同构成全部 52 部作品
- [`public/writer/`](public/writer/) · [`public/covers/`](public/covers/) · [`public/toons/`](public/toons/)：内置网页写作室、作品封面与网漫分镜资源
- [`scripts/flatten-rsc.mjs`](scripts/flatten-rsc.mjs)：用于静态托管兼容的 RSC 产物路径扁平化脚本

</details>

## 注意事项

- 作者账号与连载作品仅保存在**当前浏览器**中。即使在同一浏览器切换多个账号，连载作品、AI 写作设置（含 API 密钥）与 AI 草稿也会按账号严格隔离；迁移设备时请使用包含写作室书库、收藏与阅读记录的 v2 **创建/恢复备份文件**功能。
- JSON 备份文件也会将 `IndexedDB` 中保存的网漫分镜图以 Base64 数据格式一并备份和恢复。由于上传时会按 720px 宽度缩放并进行 JPEG 压缩以适配浏览器存储，建议另外妥善保留高分辨率原始图稿。
- AI 写作代理仅在用户主动填写 API 密钥或服务地址并触发执行时，才会将输入的简介与章节上下文直接发送至用户选择的外部 LLM API。
- 首页展示本站策划的原创官方连载作品（已公开 49 部：网络小说 48 部 490 话 + 网漫 1 部《玻璃塔最后的钟表匠》50 话 = 共 540 话）。全部 52 部作品（小说设定集 48 部 + 网漫分镜及规格 4 部）中，另有 3 部筹备中的网漫暂未公开。阅读量只统计本浏览器中的阅读次数，为 0 时不显示。推荐作品按 `src/lib/catalog.json` 中的顺序排列，并非排名。在工作室设置中关闭 **공식 연재작 함께 표시**（同时显示官方连载作品）后，仅显示自己的作品。

<details>
<summary>已公开官方连载作品 49 部一览（网络小说 48 部 490 话 + 网漫 1 部 50 话 = 共 540 话）</summary>

| 作品名 | 作者 | 题材 | 话数 |
| --- | --- | --- | --- |
| 十点前的绿灯（열 시 전에 초록불） | 片书允 | 网络小说 · 悬疑 | 10 话 完结 |
| 书脊（책등） | 徐智谈 | 悬疑 | 10 话 完结 |
| 玻璃塔最后的钟表匠（유리탑의 마지막 시계공，网漫） | 尹时月 | 奇幻 · 悬疑 · 言情 | 50 话 完结 |
| 最后一次点击（마지막 클릭） | 文嘉温 | 网络小说 | 10 话 完结 |
| 水口（물꼬） | 卓智宥 | 悬疑 · 科幻 | 10 话 完结 |
| 灰冠记录官（잿빛 왕관의 기록관） | 徐允河 | 奇幻 · 悬疑 | 12 话 连载中 |
| 背影（뒷모습） | 赵书莞 | 网络小说 | 10 话 完结 |
| 无原件（원본 없음） | 河承妍 | 悬疑 · 科幻 | 10 话 完结 |
| 呼吸声（숨소리） | 韩宥潭 | 网络小说 · 悬疑 | 10 话 完结 |
| 传到外面的句子（밖으로 나간 문장） | 崔承雅 | 悬疑 | 10 话 完结 |
| 衣领（옷깃） | 权宥夏 | 网络小说 | 10 话 完结 |
| 一行（한 줄） | 尹夏民 | 游戏 · 网络小说 | 10 话 完结 |
| 手痕（손자국） | 林素贤 | 悬疑 | 10 话 完结 |
| 正常范围（정상 범위） | 郑海潭 | 悬疑 · 科幻 | 10 话 完结 |
| 安装前（설치 전） | 薛雅琳 | 网络小说 | 10 话 完结 |
| 土豆煎饼（감자적） | 姜娜露 | 网络小说 · 悬疑 | 10 话 完结 |
| 终南山尽头的茶馆主人（종남산 끝자락의 찻집 주인） | 墨香斋 | 武侠 · 奇幻 | 12 话 完结 |
| 停滞机械臂的许可证（멈춘 팔의 허가증） | 太润成 | 悬疑 · 科幻 | 10 话 完结 |
| 其余24（나머지 24） | 都河俊 | 网络小说 · 悬疑 | 10 话 完结 |
| 修片（수정） | 延瑞珍 | 网络小说 | 10 话 完结 |
| 折叠的手（개키는 손） | 严多情 | 网络小说 · 科幻 | 10 话 完结 |
| 被弃公爵夫人的会计账簿（폐기된 공작부인의 회계장부） | 克莱尔·韩 | 言情奇幻 · 言情 | 12 话 连载中 |
| 休班（오프） | 裴恩率 | 网络小说 | 10 话 完结 |
| 刻度（눈금） | 河振宇 | 网络小说 | 10 话 完结 |
| 自言自语（혼잣말） | 柳彩元 | 悬疑 | 10 话 完结 |
| 不离开（가지 않는다） | 闵瑞夏 | 游戏 · 奇幻 | 10 话 完结 |
| 无客之日（손 없는 날） | 具泰允 | 网络小说 · 悬疑 | 10 话 完结 |
| 蓝色文字为推定（파란 글자는 추정） | 卢裕真 | 悬疑 · 科幻 | 10 话 完结 |
| 腌渍（절임） | 申素淡 | 网络小说 | 10 话 完结 |
| 咔哒（딸깍） | 尹多温 | 网络小说 · 悬疑 | 10 话 完结 |
| 7号（7번） | 陈泰河 | 悬疑 · 科幻 | 10 话 完结 |
| 口口相传（입에서 입으로） | 宋妍宇 | 网络小说 | 10 话 完结 |
| 并无鳄鱼（악어 없음） | 张宝利 | 网络小说 · 悬疑 | 10 话 完结 |
| 划掉的行（지운 줄） | 朴诗贤 | 网络小说 | 10 话 完结 |
| 剩下的一次（남은 한 번） | 南时宇 | 悬疑 | 10 话 完结 |
| 碎片整理（조각 모음） | 白道妍 | 网络小说 · 悬疑 | 10 话 完结 |
| 多余字节（남는 바이트） | 郑宇振 | 游戏 · 网络小说 | 10 话 完结 |
| 趁热（식기 전에） | 车东建 | 网络小说 | 10 话 完结 |
| 生存确认（생존 확인） | 尹世珍 | 悬疑 · 科幻 | 10 话 完结 |
| 一切安好（별일 없으십니다） | 赵海元 | 网络小说 · 悬疑 | 10 话 完结 |
| 风先到达的港口（바람이 먼저 도착한 항구） | 权海率 | 悬疑 · 科幻 | 10 话 完结 |
| 守仓人（창고지기） | 文夏岚 | 游戏 · 网络小说 | 10 话 完结 |
| 复原师（복원사） | 柳伊安 | 科幻 · 悬疑 | 10 话 完结 |
| 首尔深渊救助队0号出动班（서울 심연구조대 0번 출동반） | 姜泰俊 | 现代奇幻 · 游戏 | 12 话 连载中 |
| 第二头狮子（두 번째 사자） | 吴黎明 | 网络小说 · 悬疑 | 10 话 完结 |
| 两铲（두 삽） | 韩瑞梨 | 悬疑 | 10 话 完结 |
| 拉格朗日L2的灯塔守望者（라그랑주 L2의 등대지기） | 尹轨道 | 科幻 · 悬疑 | 12 话 完结 |
| 京城蒸汽机车与备边司密书（경성 증기기관차와 비변사 밀서） | 李道景 | 架空历史 · 悬疑 · 轻小说 | 10 话 连载中 |
| 午夜天鹅绒工坊（자정의 벨벳 아틀리에，19+） | 采琳 | 言情 · 短篇 | 10 话 完结 |

</details>
