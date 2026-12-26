# Novels&Toons

[한국어](README.md) · [English](README.en.md) · **中文** · [日本語](README.ja.md)

**边写边连载的纯静态 AI 网络小说与网漫书库**

一款内置浏览器**写作室**与**作者工作室**的个人网络小说/网漫平台：在写作室中撰写文稿，在工作室进行章节管理、拼写校对或调用 AI 写作代理，并一键发布连载。无需后端服务器或数据库，所有页面均以静态文件运行，账号与连载数据安全保存在用户浏览器本地。

[打开网站](https://crisious.github.io/novels_toons/) · [从写作到连载](#从写作到连载) · [页面结构](#页面结构) · [本地构建与测试](#本地构建与测试)

![Novels&Toons 首页界面。顶部为题材筛选栏，下方并排展示主打连载作品的封面横幅卡片。](docs/images/site-overview.png)

## 从写作到连载

1. **在写作室（`/writer/`）或工作室撰写文稿。** 同时管理章节与作品设定维基，写作内容每 5 秒自动保存到浏览器本地存储。支持拖放导入桌面端项目文件（`.json`），也可将 Markdown（`.md`・`.txt`）文稿转换为写作室 JSON 格式并直接连载。
2. **在作者工作室（`/studio/`）管理章节与校对拼写。** 一览草稿的章节数、字数、写作状态与拼写提示，支持新增、修改、排序与下架章节，并按竖版 2:3 比例上传封面。与 AI 协同创作的作品可标注“AI 协作”标识。
3. **使用 AI 写作代理生成章节草稿与网漫分镜。** 可先对 Claude（Anthropic）或 OpenAI 兼容接口（OpenAI、Ollama、LM Studio 等）进行连接测试，再按**策划 → 撰写 → 润色 → 拼写校对 → 摘要** 5 阶段生成章节草稿并暂存本地，同时支持生成多话网漫分镜 JSON。
4. **一键连载与即时更新。** 作者备注块与备忘章节会自动剔除，分隔线统一规整为 `* * *`，同步呈现在首页、作品详情页与阅读页中。修改已发布章节并**更新**时，原有阅读量与连载日期将完整保留。

### 内置韩语拼写校对

在浏览器本地基于规则检测并修正 60 余种常见韩语拼写与分词错误。正文不会上传至外部服务器，因语境不同而含义各异的表达也不会被擅自替换。

> 몇일 → **며칠** · 안되요 → **안 돼요** · 갈께요 → **갈게요** · 할수있다 → **할 수 있다** · 금새 → **금세** · 설겆이 → **설거지**

### 网漫制作与连载

3 部示例网漫（各 10 话・50 格）采用“分镜 JSON → 本地 ComfyUI 生成画面 → 韩语气泡与旁白合成”流程制作。作者工作室的 **AI 写作代理**可代为编写分镜脚本，完成后的单话画面或整套章节文件夹均可在**上传网漫**中直接连载。上传的分镜图会缩放至 720px 宽并保存在浏览器 `IndexedDB` 中，第一格会自动裁剪为作品封面。

```sh
python scripts/gen_webtoon.py                   # 仅根据 scripts/webtoons/*.json 生成缺失画面
python scripts/gen_webtoon.py --only cat-night  # 仅处理指定作品
python scripts/gen_webtoon.py --letter-only     # 保留原图，仅重新合成对话气泡与旁白
```

## 页面结构

| 页面 | 路径 | 主要功能 |
| --- | --- | --- |
| 首页 | `/` | 实时人气 TOP 10、分题材推荐书架、最近阅读快捷继续阅读、隐藏 19+ 作品筛选、关键词搜索、深色模式切换 |
| 我的书架 | `/library/` | 最近阅读记录继续阅读（单条/全部清除、拒绝存储同意时的提示与 `/policy/` 链接）、收藏作品列表与取消收藏、隐藏 19+ 筛选 |
| 作品详情 | `/novel/…`、`/work/?id=…` | 封面横幅、简介、章节列表、收藏、继续阅读、19+ 成人内容确认门禁 |
| 阅读器 | `/read/?n=…&e=…` | 小说支持 Nanum Myeongjo / Pretendard 字体切换与字号调节，网漫支持竖屏条漫连续浏览与上下话切换，19+ 会话确认保护 |
| 作者工作室 | `/studio/` | 写作室文稿同步、Markdown（`.md`・`.txt`）转换连载、直接新建小说、章节管理（草稿自动暂存・防误离开保护・网漫分镜说明编辑）、网漫上传、按账号隔离的 AI 写作代理（API 密钥与草稿独立隔离）、作品标题/信息/封面/完结编辑、含写作室书库/收藏/阅读记录的 v2 JSON 备份恢复、公开出版包导出 |
| 拼写检查器 | `/spell/` | 对粘贴的文稿即时进行拼写与分词校对 |
| 写作室 | `/writer/` | 集章节与设定维基于一体的网页写作环境 |
| 账号 · 政策 | `/login/`、`/policy/` | 含笔名、密码确认与政策同意的本地注册、加盐 PBKDF2 登录、修改密码与注销账号、按账号隔离作品管理、运营政策说明及阅读记录存储同意设置 |

## 本地构建与测试

在 Node.js 20+（CI 环境为 Node.js 22）下通过 Next.js 16 静态导出进行构建。推送至 `main` 分支后，[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) 会先执行检查再自动部署到 GitHub Pages。

```sh
npm install
npm run dev        # 启动本地开发服务器
npm run lint       # 运行 ESLint 9 静态代码检查
npm test           # 运行 Node 单元测试（tests/*.test.mjs）
npm run build      # 在 out/ 目录生成静态站点（含 flatten-rsc.mjs）
npm run test:e2e   # 依次运行 4 项核心 E2E 测试（基于 out/）
npx serve out      # 使用本地静态服务器预览
```

在 GitHub Pages 等子路径下托管时，请在构建时指定 `NEXT_PUBLIC_BASE_PATH`：

```sh
NEXT_PUBLIC_BASE_PATH=/novels_toons npm run build
```

### 将公开出版包导入仓库

在作者工作室（`/studio/`）将单部或全部连载作品导出为 `novels-toons-publish-bundle.json` 后，可通过以下命令校验并无重复写入静态资源（`public/novels/`、`public/toons/`、`public/covers/`）及种子元数据（`src/lib/novels.js`、`src/lib/novels-episodes.json`、`src/lib/toons.json`）：

```sh
npm run publish:import -- novels-toons-publish-bundle.json --dry-run  # 预检数据结构与目标路径
npm run publish:import -- novels-toons-publish-bundle.json            # 正式写入静态资源与元数据
```

端到端测试基于 headless Chrome（CDP），兼容 macOS、Linux 与 Windows，并会在测试内部自动启停静态服务器与模拟 AI 服务器。如 Chrome 位于自定义路径，可通过 `CHROME_PATH` 环境变量指定。

```sh
npm run test:e2e                               # 顺序运行以下 4 项 E2E 测试
node scripts/e2e/studio-e2e.mjs local          # 登录・连载・网漫上传・AI 代理・备份（基于 out/）
node scripts/e2e/studio-manage-e2e.mjs         # 章节管理・网漫分镜编辑・含图备份恢复
node scripts/e2e/account-e2e.mjs               # 注册・PBKDF2 登录・改密・注销・账号作品隔离
node scripts/e2e/md-import-e2e.mjs             # MD 文稿转写作室 JSON・直接连载・重传更新・发送到写作室
node scripts/e2e/studio-e2e.mjs https://crisious.github.io/novels_toons   # 针对线上站点运行
```

<details>
<summary>ComfyUI 封面批量生成与代码结构</summary>

示例作品封面通过本地 ComfyUI（Z-Image Turbo）及 [`scripts/cover-prompts.json`](scripts/cover-prompts.json) 提示词生成。

```sh
python scripts/gen_covers.py                       # 仅生成缺失封面
python scripts/gen_covers.py --force               # 重新生成全部封面
python scripts/gen_covers.py --only 3fc6 --force   # 仅重新生成指定作品封面
```

- [`src/app/`](src/app/) · [`src/components/`](src/components/)：Next.js App Router 页面及顶部栏、封面、搜索、拼写检查、账号与章节管理 UI 组件
- [`src/lib/manuscript.js`](src/lib/manuscript.js) · [`src/lib/markdown.js`](src/lib/markdown.js)：写作室原稿与 Markdown（`.md`・`.txt`）→ 读者端连载章节转换器
- [`src/lib/agent.js`](src/lib/agent.js)：策划→撰写→润色→拼写校对→摘要 5 阶段 AI 写作代理与网漫分镜生成器
- [`src/lib/imagestore.js`](src/lib/imagestore.js)：作者上传网漫分镜图的浏览器 `IndexedDB` 存储模块
- [`src/lib/account.js`](src/lib/account.js)：基于加盐 PBKDF2 的本地账号认证与管理
- [`scripts/gen_webtoon.py`](scripts/gen_webtoon.py) · [`scripts/webtoons/`](scripts/webtoons/)：分镜 → 出图 → 气泡合成 → 章节文件夹生成工具与示例分镜
- [`src/lib/spell.js`](src/lib/spell.js)：基于规则的韩语拼写与分词校对引擎
- [`src/lib/store.js`](src/lib/store.js) · [`src/lib/novels.js`](src/lib/novels.js)：浏览器 `localStorage` 存储、同意状态管理及内置示例作品数据
- [`public/writer/`](public/writer/) · [`public/covers/`](public/covers/) · [`public/toons/`](public/toons/)：内置网页写作室、作品封面与网漫分镜资源
- [`scripts/flatten-rsc.mjs`](scripts/flatten-rsc.mjs)：用于静态托管兼容的 RSC 产物路径扁平化脚本

</details>

## 注意事项

- 作者账号与连载作品仅保存在**当前浏览器**中。即使在同一浏览器切换多个账号，连载作品、AI 写作设置（含 API 密钥）与 AI 草稿也会按账号严格隔离；迁移设备时请使用包含写作室书库、收藏与阅读记录的 v2 **创建/恢复备份文件**功能。
- JSON 备份文件也会将 `IndexedDB` 中保存的网漫分镜图以 Base64 数据格式一并备份和恢复。由于上传时会按 720px 宽度缩放并进行 JPEG 压缩以适配浏览器存储，建议另外妥善保留高分辨率原始图稿。
- AI 写作代理仅在用户主动填写 API 密钥或服务地址并触发执行时，才会将输入的简介与章节上下文直接发送至用户选择的外部 LLM API。
- 首页默认展示的示例作品仅用于布局预览，可在工作室设置中隐藏。
