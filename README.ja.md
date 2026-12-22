# Novels&Toons

[한국어](README.md) · [English](README.en.md) · [中文](README.zh-CN.md) · **日本語**

**自分で書いてすぐ連載できる静的 AI ウェブ小説・ウェブトゥーン書庫**

ブラウザ内蔵の**執筆室**で原稿を書き、**作家スタジオ**で誤字・表記を整えてワンクリックで公開できる個人向けウェブ小説・ウェブトゥーンプラットフォームです。専用サーバーやデータベースは不要ですべての画面が静的ファイルとして動作し、アカウントや連載データはユーザーのブラウザ内に安全に保存されます。

[サイトを開く](https://crisious.github.io/novels_toons/) · [執筆から連載まで](#執筆から連載まで) · [画面構成](#画面構成) · [ローカルビルドと表紙生成](#ローカルビルドと表紙生成)

![Novels&Toons のトップ画面。上部のジャンルフィルターと代表連載作のバナーカードが並んでいます。](docs/images/site-overview.png)

## 執筆から連載まで

1. **執筆室（`/writer/`）で原稿を執筆します。** エピソードと作品 Wiki をまとめて管理しながら執筆でき、5秒ごとにブラウザストレージへ自動保存されます。デスクトップ版執筆室のプロジェクト出力ファイル（`.json`）をドラッグ＆ドロップで読み込むこともできます。
2. **作家スタジオ（`/studio/`）でエピソードと表記を確認します。** 執筆済み原稿の話数、文字数、進捗状態、校正チェック箇所を一覧で確認し、表紙画像を縦 2:3 比率で登録します。AI と共同執筆した作品には「AI 協業」バッジを付与できます。
3. **連載公開とアップデートで即座に反映します。** 作家用メモブロックやメモ回は自動的に除外され、区切り線は `* * *` に整形されてトップ画面・作品ページ・ビューアへ反映されます。公開済みの話を修正して**アップデート**しても、既存の閲覧数や公開日は維持されます。

### 内蔵韓国語スペルチェッカー

誤りやすい韓国語の表記や分かち書き約60パターンを、ブラウザ内のルールベース処理で検出・修正します。原稿本文が外部サーバーへ送信されることはなく、文脈によって意味が変わる表現は勝手に変更されません。

> 몇일 → **며칠** · 안되요 → **안 돼요** · 갈께요 → **갈게요** · 할수있다 → **할 수 있다** · 금새 → **금세** · 설겆이 → **설거지**

## 画面構成

| 画面 | パス | 主な機能 |
| --- | --- | --- |
| トップ画面 | `/` | リアルタイム人気 TOP 10、ジャンル別おすすめ書棚、キーワード検索、ダークモード切替 |
| 作品詳細 | `/novel/…`、`/work/?id=…` | 表紙バナー、あらすじ、エピソード一覧、お気に入り、続きを読む |
| ビューア | `/read/?n=…&e=…` | Nanum Myeongjo・Pretendard フォント切替、文字サイズ調整、前後エピソード移動 |
| 作家スタジオ | `/studio/` | 執筆室原稿の連携、連載公開・更新、作品情報・表紙編集、JSON バックアップ・復元 |
| スペルチェッカー | `/spell/` | 貼り付けた原稿の表記・分かち書きを即時校正 |
| 執筆室 | `/writer/` | エピソード・設定 Wiki 統合型のウェブ執筆環境 |
| アカウント · ポリシー | `/login/`、`/policy/` | ローカル作家アカウント切替および運営ポリシー案内 |

## ローカルビルドと表紙生成

Node.js 20 以上で Next.js 16 の静的エクスポートとしてビルドします。`main` ブランチへプッシュすると [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) が自動で GitHub Pages へデプロイします。

```sh
npm install
npm run build      # out/ フォルダに静的サイトを生成（flatten-rsc.mjs を含む）
npx serve out      # ローカル静的サーバーでプレビュー
```

GitHub Pages のようにサブパス配下でホストする場合は、`NEXT_PUBLIC_BASE_PATH` を指定してビルドします。

```sh
NEXT_PUBLIC_BASE_PATH=/novels_toons npm run build
```

<details>
<summary>ComfyUI による表紙一括生成とコード構成</summary>

サンプル作品の表紙はローカルの ComfyUI（Z-Image Turbo）と [`scripts/cover-prompts.json`](scripts/cover-prompts.json) のプロンプトで生成します。

```sh
python scripts/gen_covers.py                       # 未生成の表紙のみ作成
python scripts/gen_covers.py --force               # すべての表紙を再生成
python scripts/gen_covers.py --only 3fc6 --force   # 指定作品のみ再生成
```

- [`src/app/`](src/app/) · [`src/components/`](src/components/)：Next.js App Router ページおよびヘッダー・表紙・検索・スペルチェック UI コンポーネント
- [`src/lib/manuscript.js`](src/lib/manuscript.js)：執筆室原稿 → 読者向け連載エピソード変換器
- [`src/lib/spell.js`](src/lib/spell.js)：韓国語の表記・分かち書きルールベース校正エンジン
- [`src/lib/store.js`](src/lib/store.js) · [`src/lib/novels.js`](src/lib/novels.js)：ブラウザ `localStorage` 永続化および初期サンプル作品データ
- [`public/writer/`](public/writer/) · [`public/covers/`](public/covers/)：内蔵ウェブ執筆室および作品表紙アセット
- [`scripts/flatten-rsc.mjs`](scripts/flatten-rsc.mjs)：静的ホスティング互換のための RSC 出力パス補正スクリプト

</details>

## 注意事項

- 作家アカウントと連載作品は**現在使用中のブラウザのみ**に保存されます。別端末や別ブラウザへ移行する場合は、作家スタジオの**バックアップ作成／復元**機能をご利用ください。
- トップ画面の初期サンプル作品はレイアウト確認用であり、スタジオ設定から非表示にできます。
