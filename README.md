# はじめての JavaScript（インタラクティブチュートリアル）

GitHub Pages で公開する、ブラウザ内隔離実行サンドボックス付きの JavaScript チュートリアルサイトです。

公開URL: https://yoshiha3.github.io/js-tutorial/

## 特徴

- **記事埋め込み型サンドボックス (`<Playground />`)**：全10章（基本文法・DOM・イベント・Canvas・ミニアプリ）の記事内で、動作するお手本コードをそのまま実行・改造でき、「リセット」でいつでも元に戻せます。
- **隔離された安全な実行環境**：
  - `<iframe sandbox="allow-scripts">`（opaque origin）により親ページの DOM・ストレージから完全隔離
  - 厳格な CSP（`connect-src 'none'` 等）で外部通信を全面遮断
  - `acorn` + `magic-string` による AST ループガードで無限ループを安全に中断
- **Astro + Starlight + MDX + CodeMirror 6 + Preact (`client:visible`)**：静的HTML配信＋遅延ハイドレーションによる軽快な動作。

## ローカル開発

```bash
npm install
npm run dev
```

開発サーバー起動後、ブラウザで `http://localhost:4321/js-tutorial/` を開いてください。

## テスト・ビルド

```bash
npm run check     # Astro / TypeScript 型チェック
npm test          # サンドボックスエンジンの単体テスト (Vitest)
npm run build     # 本番ビルド (dist/ に出力)
npm run test:e2e  # ブラウザ隔離・UI結合テスト (Playwright)
```

## GitHub Pages への公開

1. GitHub リポジトリの **Settings → Pages → Source** を **GitHub Actions** に設定します。
2. `main` ブランチへ push すると `.github/workflows/deploy.yml` が自動でテスト・ビルド・デプロイを行います。
