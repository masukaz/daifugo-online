# 公開手順（GitHub + Render）

このリポジトリは、GitHubにソースを置き、RenderのWeb ServiceとしてDockerデプロイする構成です。公開操作には利用者本人のGitHub/Renderアカウントが必要です。このパッケージからアカウントへログインしたり、公開ボタンを押したりはできません。

## 1. GitHubへ登録

1. GitHubの既存Repository `masukaz/daifugo-online` を使う場合は、現在の内容を確認してから最新版へ置き換える。古い作業フォルダへそのまま追加しない。
2. このZIPを展開し、展開先フォルダ内のファイル一式をリポジトリのルートへ配置（ZIPファイル自体をリポジトリへ置くだけではデプロイできません）。
3. GitHubへ反映する前に `package.json` の version が `1.16.7` であることを確認。ターミナルでそのフォルダを開き、次を実行。

```bash
git init
git add .
git commit -m "Release Daifugo Online v1.16.7"
git branch -M main
git remote add origin https://github.com/＜GitHubユーザー名＞/daifugo-online.git
git push -u origin main
```

4. GitHubのActionsタブで `Daifugo CI` が成功することを確認。失敗時はログを確認し、公開前に解消。

## 2. Renderへデプロイ

1. Renderにログインし、New → Blueprintを選択。
2. GitHubを接続し、`daifugo-online` リポジトリを選ぶ。
3. リポジトリ内の `render.yaml` を読み込ませ、Blueprintを適用。
4. Web Serviceのデプロイ完了を待つ。サービスのHealth Checkが `/health` で成功することを確認。
5. Renderが発行した `https://....onrender.com` のURLを開く。

### データ保存について

`render.yaml` は `/var/data` に1GBの永続ディスクを要求します。Renderのプラン・料金・ディスク利用条件は契約時点のRender画面で確認してください。永続ディスクを利用できないプランでは、この設定のままではデプロイできない場合があります。対局中のルーム状態を再起動後も復元する設計のため、永続ディスクを外して運用しないでください。

## 3. 公開後の通信テスト

公開URLを使って、プロジェクトフォルダで実行します。

```bash
npm run smoke -- https://＜Renderの公開URL＞
```

HTTPのヘルスチェック・画面・クライアントJS・アバター画像に加え、WebSocket接続と `ping` / `pong` 応答を確認します。

## 4. 4台のiPhoneで最終確認

1. 4台それぞれで公開URLをSafariで開く。
2. 1台で部屋を作成し、招待URLを共有。
3. 残り3台は招待URLから同じ部屋へ参加。
4. 全員が準備完了にし、ホストが開始。
5. 通常のカード出し、パス、7渡し、10捨て、8切り、革命、順位確定、カード交換、次ラウンドを確認。
6. 1台を一時的にオフラインにして復帰し、同じ席・手札に戻ることを確認。

## 重要な制約

- 公開URL発行・GitHubへのpush・Renderへのデプロイは、アカウント認証が必要なため未実行です。
- ローカルの自動テスト合格は、公開環境や4台のiPhoneでの動作保証ではありません。
- 本構成は単一インスタンス前提です。Render側でインスタンス数を増やさないでください。
- 公開前に、利用者名・チャットの扱い、運営ルール、問い合わせ先、プライバシー表示も整備してください。
