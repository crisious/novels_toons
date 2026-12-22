# Novels&Toons

[한국어](README.md) · [English](README.en.md) · **中文** · [日本語](README.ja.md)

**边写边连载的纯静态 AI 网络小说与网漫书库**

一款内置浏览器**写作室**与**作者工作室**的个人网络小说/网漫平台：在写作室中撰写文稿，在工作室校对拼写并一键发布连载。无需后端服务器或数据库，所有页面均以静态文件运行，账号与连载数据安全保存在用户浏览器本地。

[打开网站](https://crisious.github.io/novels_toons/) · [从写作到连载](#从写作到连载) · [页面结构](#页面结构) · [本地构建与封面生成](#本地构建与封面生成)

![Novels&Toons 首页界面。顶部为题材筛选栏，下方并排展示主打连载作品的封面横幅卡片。](docs/images/site-overview.png)

## 从写作到连载

1. **在写作室（`/writer/`）撰写文稿。** 同时管理章节与作品设定维基，写作内容每 5 秒自动保存到浏览器本地存储。也可直接拖放桌面端写作室导出的项目文件（`.json`）导入。
2. **在作者工作室（`/studio/`）检查章节与拼写。** 一览草稿的章节数、字数、写作状态与拼写检查提示，并按竖版 2:3 比例上传作品封面。与 AI 协同创作的作品可标注“AI 协作”标识。
3. **一键连载与即时更新。** 作者备注块与备忘章节会自动剔除，分隔线统一规整为 `* * *`，同步呈现在首页、作品详情页与阅读页中。修改已发布章节并**更新**时，原有阅读量与连载日期将完整保留。

### 内置韩语拼写校对

在浏览器本地基于规则检测并修正 60 余种常见韩语拼写与分词错误。正文不会上传至外部服务器，因语境不同而含义各异的表达也不会被擅自替换。

> 몇일 → **며칠** · 안되요 → **안 돼요** · 갈께요 → **갈게요** · 할수있다 → **할 수 있다** · 금새 → **금세** · 설겆이 → **설거지**

## 页面结构

| 页面 | 路径 | 主要功能 |
| --- | --- | --- |
| 首页 | `/` | 实时人气 TOP 10、分题材推荐书架、关键词搜索、深色模式切换 |
| 作品详情 | `/novel/…`、`/work/?id=…` | 封面横幅、简介、章节列表、收藏、继续阅读 |
| 阅读器 | `/read/?n=…&e=…` | Nanum Myeongjo / Pretendard 字体切换、字号调节、上一章/下一章切换 |
| 作者工作室 | `/studio/` | 写作室文稿同步、发布/更新、作品信息与封面编辑、JSON 备份与恢复 |
| 拼写检查器 | `/spell/` | 对粘贴的文稿即时进行拼写与分词校对 |
| 写作室 | `/writer/` | 集章节与设定维基于一体的网页写作环境 |
| 账号 · 政策 | `/login/`、`/policy/` | 本地作者账号切换及运营政策说明 |

## 本地构建与封面生成

在 Node.js 20+ 环境下通过 Next.js 16 静态导出进行构建。推送至 `main` 分支后，[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) 会自动部署到 GitHub Pages。

```sh
npm install
npm run build      # 在 out/ 目录生成静态站点（含 flatten-rsc.mjs）
npx serve out      # 使用本地静态服务器预览
```

在 GitHub Pages 等子路径下托管时，请在构建时指定 `NEXT_PUBLIC_BASE_PATH`：

```sh
NEXT_PUBLIC_BASE_PATH=/novels_toons npm run build
```

<details>
<summary>ComfyUI 封面批量生成与代码结构</summary>

示例作品封面通过本地 ComfyUI（Z-Image Turbo）及 [`scripts/cover-prompts.json`](scripts/cover-prompts.json) 提示词生成。

```sh
python scripts/gen_covers.py                       # 仅生成缺失封面
python scripts/gen_covers.py --force               # 重新生成全部封面
python scripts/gen_covers.py --only 3fc6 --force   # 仅重新生成指定作品封面
```

- [`src/app/`](src/app/) · [`src/components/`](src/components/)：Next.js App Router 页面及顶部栏、封面、搜索、拼写检查 UI 组件
- [`src/lib/manuscript.js`](src/lib/manuscript.js)：写作室原稿 → 读者端连载章节转换器
- [`src/lib/spell.js`](src/lib/spell.js)：基于规则的韩语拼写与分词校对引擎
- [`src/lib/store.js`](src/lib/store.js) · [`src/lib/novels.js`](src/lib/novels.js)：浏览器 `localStorage` 存储与内置示例作品数据
- [`public/writer/`](public/writer/) · [`public/covers/`](public/covers/)：内置网页写作室及作品封面资源
- [`scripts/flatten-rsc.mjs`](scripts/flatten-rsc.mjs)：用于静态托管兼容的 RSC 产物路径扁平化脚本

</details>

## 注意事项

- 作者账号与连载作品仅保存在**当前浏览器**中。迁移到其他设备或浏览器时，请使用作者工作室中的**创建/恢复备份文件**功能。
- 首页默认展示的示例作品仅用于布局预览，可在工作室设置中隐藏。
