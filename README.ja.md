# Novels&Toons

[한국어](README.md) · [English](README.en.md) · [中文](README.zh-CN.md) · **日本語**

**自分で書いてすぐ連載できる静的 AI ウェブ小説・ウェブトゥーン書庫**

ブラウザ内蔵の**執筆室**で原稿を書き、**作家スタジオ**でエピソード管理・校正・AI 執筆を行ってワンクリックで公開できる個人向けウェブ小説・ウェブトゥーンプラットフォームです。専用サーバーやデータベースは不要ですべての画面が静的ファイルとして動作し、アカウントや連載データはユーザーのブラウザ内に安全に保存されます。

[サイトを開く](https://crisious.github.io/novels_toons/) · [執筆から連載まで](#執筆から連載まで) · [画面構成](#画面構成) · [ローカルビルドとテスト](#ローカルビルドとテスト)

![Novels&Toons のトップ画面。上部のジャンルフィルターと代表連載作のバナーカードが並んでいます。](docs/images/site-overview.png)

## 執筆から連載まで

1. **執筆室（`/writer/`）またはスタジオで原稿を執筆します。** エピソードと作品 Wiki をまとめて管理しながら執筆でき、5秒ごとにブラウザストレージへ自動保存されます。デスクトップ版プロジェクト出力ファイル（`.json`）の読み込みに加え、Markdown（`.md`・`.txt`）原稿を執筆室 JSON へ変換してそのまま公開することもできます。
2. **作家スタジオ（`/studio/`）でエピソードと表記を整えます。** 話数・文字数・進捗状態・校正チェック箇所を一覧で確認し、エピソードの追加・編集・並び替え・非公開化や縦 2:3 比率の表紙登録を行います。AI と共同執筆した作品には「AI 協業」バッジを付与できます。
3. **AI 執筆エージェントで原稿の下書きやウェブトゥーンのコンテを作成します。** Claude（Anthropic）、Google Gemini、OpenAI 互換 API（OpenAI・Ollama・LM Studio など）におすすめモデルチップまたはモデル名自由入力で接続し、リアルタイム SSE ストリーミング（JSON 自動フォールバック対応）と執筆室 Wiki 自動注入により 5 段階（**企画 → 執筆 → 推敲 → スペルチェック → 要約**）で生成できます。
4. **即時公開または予約連載で公開します。** 作家用メモブロックやメモ回は自動除外され、区切り線は `* * *` に整形されます。エピソードごとの公開予定日時（`publishAt`：即時・24 時間・7 日間隔）を設定すると、読者画面には公開済みの話のみが表示され、スタジオから予約バッジ確認や即時公開への切替が可能です。

### 内蔵韓国語スペルチェッカー

誤りやすい韓国語の表記や分かち書き約 60 パターンを、ブラウザ内のルールベース処理で検出・修正します。`물때`・`밀물때`・`썰물때`・`제때`・`한때` などの複合名詞や `구지` の境界誤検出を防ぐ例外辞書・文脈ガードを備え、原稿本文は外部サーバーへ送信されません。

> 몇일 → **며칠** · 안되요 → **안 돼요** · 갈께요 → **갈게요** · 할수있다 → **할 수 있다** · 금새 → **금세** · 설겆이 → **설거지**

### ウェブトゥーン制作と連載

**ウェブトゥーンコンテスタジオ**では、韓国語 Wikipedia 素材調査、AI コンテ生成、パイプ（`|`）区切り台本や `scripts/webtoons/*.json` の読み込みで最大 10 話（各 2〜12 コマ）を編集し、ブラウザ Canvas で吹き出し・ナレーションを合成（`720×960` JPEG）してそのまま即時・予約公開できます。ローカル ComfyUI スクリプト（`scripts/gen_webtoon.py`）は `WEBTOON_FONT` と macOS・Linux・Windows の韓国語フォントを自動検出します。

```sh
python scripts/gen_webtoon.py                   # コンテ（scripts/webtoons/*.json）から未生成のコマのみ作成
python scripts/gen_webtoon.py --only goblin-laundry  # 特定作品のみ
python scripts/gen_webtoon.py --letter-only     # 絵はそのまま吹き出しのみ再合成
```

## 画面構成

| 画面 | パス | 主な機能 |
| --- | --- | --- |
| トップ画面 | `/` | 編集者のおすすめ作品、このブラウザでよく読んだ作品、全ジャンルフィルター（ミステリー・ライトノベル・ゲーム・スポーツ・代替歴史・短編を含む）、続きを読むクイック導線、19禁作品非表示フィルター、グローバル検索ショートカット（`⌘K`/`Ctrl+K`・`/`）・あらすじスニペット・矢印キー選択検索、ダークモード切替 |
| マイ書庫 | `/library/` | 最近読んだ作品の続きを読む（個別・全件削除、保存拒否時の案内と `/policy/` リンク）、お気に入り一覧・解除、19禁非表示フィルター |
| 作品詳細 | `/novel/…`、`/work/?id=…` | 表紙バナー、あらすじ、エピソード一覧、お気に入り、続きを読む、19禁成人向け閲覧確認ゲート、作品別 OpenGraph・Twitter・Canonical SEO メタタグ |
| ビューア | `/read/?n=…&e=…` | 上部読書進捗バー、話別スクロール位置の保存・復元、キーボード矢印（`←`/`→`）話移動、スライド目次ドロワー（`Esc` 閉じ）、フォント・文字サイズ・行間・本文幅・背景テーマ（標準／セピア／穏やかな夜間）調整、同一セッション重複閲覧数防止、ウェブトゥーン縦スクロール、19禁閲覧確認保護 |
| 作家スタジオ | `/studio/` | 執筆室連携（タブ開放検知）、Markdown 変換、新規小説作成、エピソード管理（自動下書き・予約連載/即時公開・コマ説明編集）、ウェブトゥーン投稿、**ウェブトゥーンコンテスタジオ**（Wikipedia 素材調査・多話表編集・Canvas 吹き出し合成即時連載）、アカウント別隔離 AI 執筆エージェント（SSE ストリーミング・執筆室 Wiki 連携・Claude/Gemini/OpenAI 互換・モデル自由入力）、v2 JSON バックアップ、公開出版バンドル出力 |
| スペルチェッカー | `/spell/` | 貼り付けた原稿の表記・分かち書きを即時校正（複合名詞・境界誤検出ガード付き） |
| 執筆室 | `/writer/` | エピソード・設定 Wiki 統合型のウェブ執筆環境（15MB WASM 初期読み込み進捗オーバーレイ、`BroadcastChannel`・`storage`・ハートビートによるタブ間上書き防止ガード、[`docs/writer-wasm-architecture.md`](docs/writer-wasm-architecture.md)） |
| アカウント · ポリシー · SEO | `/login/`、`/policy/`、`/robots.txt`、`/sitemap.xml` | ペンネーム・パスワード確認・ポリシー同意を伴うアカウント作成、ソルト付き PBKDF2 ログイン、パスワード変更・アカウント削除、アカウント別作品管理、運営ポリシー案内および閲覧履歴の同意設定、静的 `robots.txt`・`sitemap.xml` および 1 ページ単一 `<h1>` アクセシビリティ構造 |

## ローカルビルドとテスト

Node.js 20 以上（CI 環境は Node.js 22）で Next.js 16 の静的エクスポートとしてビルドします。`main` ブランチへプッシュすると [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) が検証を実行し、自動で GitHub Pages へデプロイします。

```sh
npm install
npm run dev        # ローカル開発サーバーを起動
npm run lint       # ESLint 9 による静的チェック
npm test           # Node 単体テストを実行（tests/*.test.mjs）
npm run build      # out/ フォルダに静的サイトを生成（flatten-rsc.mjs を含む）
npm run test:e2e   # 7 つの主要 E2E テストを一括実行（out/ 基準）
npx serve out      # ローカル静的サーバーでプレビュー
```

GitHub Pages のようにサブパス配下でホストする場合は、`NEXT_PUBLIC_BASE_PATH` を指定してビルドします。

```sh
NEXT_PUBLIC_BASE_PATH=/novels_toons npm run build
```

### 公開出版バンドルのリポジトリ反映

作家スタジオ（`/studio/`）から個別または全体の連載作品を `novels-toons-publish-bundle.json` として書き出した後、以下のコマンドで静的ファイル（`public/novels/`、`public/toons/`、`public/covers/`）および公式連載作品メタ（`src/lib/novels.js`、`src/lib/novels-episodes.json`、`src/lib/toons.json`）へ重複なく反映できます。

```sh
npm run publish:import -- novels-toons-publish-bundle.json --dry-run  # スキーマ・整合性の事前チェック
npm run publish:import -- novels-toons-publish-bundle.json            # 静的アセットとメタを反映
```

### 公式連載作品の品質検証

作品メタと話数の連続性、小説本文の分量・重複・AI の作業報告文、ウェブトゥーンのコマと代替テキスト、表紙ファイルをすべて検査します。

```sh
npm run validate:catalog                            # 厳格モード（本文・画像の不足も失敗）
npm run validate:catalog -- --allow-pending-assets  # 制作中：不足ファイルのみ保留として集計
npm run sync:novels                                 # 小説本文から話一覧（題名・要約・文字数）を更新（-- --check：確認のみ）
```

準備中の作品は [`src/lib/catalog.json`](src/lib/catalog.json) でその作品の `published` を `true` にすると、トップ画面・検索・詳細ページ・sitemap にまとめて表示されます。非公開作品はデータとコンテだけを検査し、画像の不足は警告として表示します。

E2E テストは macOS・Linux・Windows の headless Chrome（CDP）で動作し、テスト内で静的サーバーとモック AI サーバーを自動起動・終了します。Chrome の実行パスを明示したい場合は `CHROME_PATH` 環境変数を指定してください。

```sh
npm run test:e2e                               # 以下の 7 つの E2E を順次実行
node scripts/e2e/studio-e2e.mjs local          # ログイン・連載・ウェブトゥーン・AI エージェント・バックアップ（out/ 基準）
node scripts/e2e/studio-manage-e2e.mjs         # エピソード管理・ウェブトゥーンコマ編集・画像込みバックアップ
node scripts/e2e/account-e2e.mjs               # アカウント作成・PBKDF2 ログイン・パスワード変更・削除・アカウント別作品
node scripts/e2e/md-import-e2e.mjs             # MD 原稿 → 執筆室 JSON 変換・即時連載・再アップロード更新・執筆室へ送信
node scripts/e2e/phase2-e2e.mjs                # 第 2 段階統合（タイトル編集・alt 保持・分離・出版バンドル・マイ書庫・19 禁ゲート）
node scripts/e2e/phase3-e2e.mjs                # 第 3 段階統合（Canvas コンテ即時連載・予約公開・AI SSE/Wiki・執筆室衝突防止）
node scripts/e2e/phase4-e2e.mjs                # 第 4 段階統合（ビューア進捗/目次/テーマ/矢印/重複閲覧防止・検索ショートカット/あらすじ・SEO・単一 h1）
node scripts/e2e/studio-e2e.mjs https://crisious.github.io/novels_toons   # 公開サイト向け
```

<details>
<summary>ComfyUI による表紙一括生成とコード構成</summary>

公式連載作品の表紙はローカルの ComfyUI（Z-Image Turbo）と [`scripts/cover-prompts.json`](scripts/cover-prompts.json) のプロンプトで生成します。

```sh
python scripts/gen_covers.py                       # 未生成の表紙のみ作成
python scripts/gen_covers.py --force               # すべての表紙を再生成
python scripts/gen_covers.py --only archive-of-ash-crown --force   # 指定作品のみ再生成
```

現在公開中の小説の表紙は、ヘッドレス Chrome で描いた仮の表紙です（`npm run covers:temp`）。同じファイル名で置き換えてから `npm run covers:temp -- --og-only` を実行すると、リンクプレビュー画像（`public/og/`）も更新されます。

- [`src/app/`](src/app/) · [`src/components/`](src/components/)：Next.js App Router ページおよびヘッダー・表紙・検索・スペルチェック・アカウント・エピソード管理 UI コンポーネント
- [`src/lib/manuscript.js`](src/lib/manuscript.js) · [`src/lib/markdown.js`](src/lib/markdown.js)：執筆室原稿および Markdown（`.md`・`.txt`）→ 読者向け連載エピソード変換器
- [`src/lib/agent.js`](src/lib/agent.js)：企画→執筆→推敲→スペルチェック→要約の 5 段階 AI 執筆エージェントおよびウェブトゥーンコンテ生成
- [`src/lib/imagestore.js`](src/lib/imagestore.js)：作家がアップロードしたウェブトゥーンコマの `IndexedDB` ストレージ
- [`src/lib/account.js`](src/lib/account.js)：ソルト付き PBKDF2 によるローカルアカウント認証・管理
- [`scripts/gen_webtoon.py`](scripts/gen_webtoon.py) · [`scripts/webtoons/`](scripts/webtoons/)：コンテ → コマ生成 → 吹き出し合成 → 話数フォルダ出力ツールとウェブトゥーン3作品30話分のコンテ
- [`src/lib/spell.js`](src/lib/spell.js)：韓国語の表記・分かち書きルールベース校正エンジン
- [`src/lib/store.js`](src/lib/store.js) · [`src/lib/novels.js`](src/lib/novels.js)：ブラウザ `localStorage` 永続化・同意状態管理および公式連載作品カタログ（[`catalog.json`](src/lib/catalog.json)）
- [`docs/bibles/`](docs/bibles/)：公式連載31作品の設定集（口調・呼称、世界観、話ごとのプロット）
- [`public/writer/`](public/writer/) · [`public/covers/`](public/covers/) · [`public/toons/`](public/toons/)：内蔵ウェブ執筆室・作品表紙・ウェブトゥーンコマアセット
- [`scripts/flatten-rsc.mjs`](scripts/flatten-rsc.mjs)：静的ホスティング互換のための RSC 出力パス補正スクリプト

</details>

## 注意事項

- 作家アカウントと連載作品は**現在使用中のブラウザのみ**に保存されます。同一ブラウザで複数アカウントを切り替えても連載作品・AI 執筆設定（API キー）・AI 下書きはアカウントごとに隔離されます。別端末へ移行する際は、執筆室書庫・お気に入り・閲覧履歴も含む v2 **バックアップ作成／復元**をご利用ください。
- JSON バックアップファイルには、`IndexedDB` に保存されたウェブトゥーンのコマ画像も Base64 データ URL として含まれ、一緒に復元されます。ただしブラウザ保存用に横幅 720px へのリサイズおよび JPEG 圧縮が適用されるため、高解像度の元画像は別途保管することをおすすめします。
- AI 執筆エージェントは、ユーザーが自ら API キーやサーバー URL を入力して実行した場合にのみ、入力されたあらすじやエピソード文脈を選択した外部 LLM API へ直接送信します。
- トップ画面には、このサイトが企画したオリジナル公式連載作品（ウェブ小説28作品・全290話）が並びます。ウェブトゥーン3作品は作画の準備中のため、まだ公開していません。閲覧数はこのブラウザで読んだ回数だけを数え、0のときは表示しません。おすすめ作品は `src/lib/catalog.json` の記載順で、ランキングではありません。スタジオ設定の **공식 연재작 함께 표시**（公式連載作品を一緒に表示）をオフにすると自分の作品だけを表示できます。

<details>
<summary>公開中の公式ウェブ小説28作品一覧（全290話）</summary>

| 作品名 | 著者 | ジャンル | 話数 |
| --- | --- | --- | --- |
| 目盛り（눈금） | ハ・ジヌ | ウェブ小説 | 全10話 完結 |
| 客のない日（손 없는 날） | ク・テユン | ウェブ小説・ミステリー | 全10話 完結 |
| 灰色の王冠の記録官（잿빛 왕관의 기록관） | ソ・ユナ | ファンタジー・ミステリー | 12話 連載中 |
| 青い文字は推定（파란 글자는 추정） | ノ・ユジン | ミステリー・SF | 全10話 完結 |
| 置いていかない（가지 않는다） | ミン・ソハ | ゲーム・ファンタジー | 全10話 完結 |
| 塩漬け（절임） | シン・ソダム | ウェブ小説 | 全10話 完結 |
| 終南山の端の茶屋主人（종남산 끝자락의 찻집 주인） | 墨香斎 | 武侠・ファンタジー | 全12話 完結 |
| カチッ（딸깍） | ユン・ダオン | ウェブ小説・ミステリー | 全10話 完結 |
| 廃棄された公爵夫人の会計帳簿（폐기된 공작부인의 회계장부） | クレア・ハン | ロマンスファンタジー・ロマンス | 12話 連載中 |
| 口から口へ（입에서 입으로） | ソン・ヨヌ | ウェブ小説 | 全10話 完結 |
| 7番（7번） | ジン・テハ | ミステリー・SF | 全10話 完結 |
| ワニはいません（악어 없음） | チャン・ボリ | ウェブ小説・ミステリー | 全10話 完結 |
| 消した行（지운 줄） | パク・シヒョン | ウェブ小説 | 全10話 完結 |
| 残る一度（남은 한 번） | ナム・シウ | ミステリー | 全10話 完結 |
| かけら集め（조각 모음） | ペク・ドヨン | ウェブ小説・ミステリー | 全10話 完結 |
| 余ったバイト（남는 바이트） | チョン・ウジン | ゲーム・ウェブ小説 | 全10話 完結 |
| 冷める前に（식기 전에） | チャ・ドンゴン | ウェブ小説 | 全10話 完結 |
| 生存確認（생존 확인） | ユン・セジン | ミステリー・SF | 全10話 完結 |
| お変わりありません（별일 없으십니다） | チョ・ヘウォン | ウェブ小説・ミステリー | 全10話 完結 |
| 風が先に着いた港（바람이 먼저 도착한 항구） | クォン・ヘソル | ミステリー・SF | 全10話 完結 |
| 倉庫番（창고지기） | ムン・ハラム | ゲーム・ウェブ小説 | 全10話 完結 |
| 復元士（복원사） | リュ・イアン | SF・ミステリー | 全10話 完結 |
| ソウル深淵救助隊0番出動班（서울 심연구조대 0번 출동반） | カン・テジュン | 現代ファンタジー・ゲーム | 12話 連載中 |
| 二頭目のライオン（두 번째 사자） | オ・セビョク | ウェブ小説・ミステリー | 全10話 完結 |
| 二スコップ（두 삽） | ハン・ソリ | ミステリー | 全10話 完結 |
| ラグランジュL2の灯台守（라그랑주 L2의 등대지기） | ユン・グェド | SF・ミステリー | 全12話 完結 |
| 京城蒸気機関車と備辺司の密書（경성 증기기관차와 비변사 밀서） | イ・ドギョン | 代替歴史・ミステリー・ライトノベル | 10話 連載中 |
| 真夜中のベルベットアトリエ（자정의 벨벳 아틀리에、19禁） | チェリン | ロマンス・短編 | 全10話 完結 |

</details>
