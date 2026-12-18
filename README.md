# 大富豪 Online Ver.1.14
Node.js 22+ / WebSocket対応のオンライン対戦プロジェクトです。

## 今回の追加
- WebSocketのメッセージ頻度制限（10秒あたり60件、チャットは8件）
- 不正なJSON・メッセージ形状・カード指定の検証
- 静的ファイル配信のパス検証とMIME/セキュリティヘッダー
- 稼働確認用 `/health` エンドポイント
- 5スキップ：出した5の枚数分、次の手番を飛ばす
- 7渡し：手札から1枚を次の未終了プレイヤーへ渡す
- 10捨て：出した10の枚数分、手札から捨てる
- ラウンド終了後の次ラウンド開始処理と順位交換用カード選択API
- 交換カードは全員の選択完了後に一括交換
- ルールエンジンの自動テスト（17項目）
- オンライン対局画面から7渡し・10捨てのカード選択
- 順位交換カードの選択・送信
- ホスト向け「次の対局へ」ボタン
- 自分の席表示、直近のプレイ履歴、ラウンド表示
- 再接続後の準備状態を画面に復元

## 起動
```bash
npm install
npm test
npm start
```
ブラウザで `http://localhost:8080` を開きます。別端末から試す場合は同じLAN内のサーバーIPを使ってください。インターネット公開にはHTTPS/WSS、ホスティング、セキュリティ設定が必要です。

## クライアント連携メッセージ
- 通常プレイ：`{type:"gameAction", action:"play", cards:["S3"], transferCardId:"...", discardCardIds:["..."]}`
- パス：`{type:"gameAction", action:"pass"}`
- 順位交換：`{type:"exchangeCards", cardIds:["..."]}`
- 次ラウンド：`{type:"nextRound"}`（ホストのみ）

## 現状の制約
- レート制限は接続単位の簡易対策であり、本番運用向けの認証・IP単位制限・監視の代替ではありません。
この版ではオンライン対局画面に7渡し・10捨て・順位交換のカード選択UIを接続しました。既存の画面のオンライン統合と複数端末での実通信確認は次工程です。部屋・対局状態はメモリ内保存です。


## 注意
- 対局エンジンと画面の接続は実装済みですが、実際の別端末間通信・長時間接続・全ルールの実戦確認は未実施です。
- 3人部屋は順位交換なしで次ラウンドへ進みます。
- ルールの細部（ジョーカー複数枚、ジョーカー複数枚など）は今後の拡張対象です。


## Ver.38 更新
- 通常参加時に既存プレイヤーIDを指定して切断席を奪えないよう修正。
- 通常参加時に他人の切断席IDを指定できないよう修正（再接続時のみ既存IDを使用）。
- プレイヤー名・ルーム名・チャットの入力を制御文字除去付きで正規化。
- 対局開始後の準備状態変更を拒否。
- 4枚以上の階段でも革命が発生するルールに統一。
- 5スキップ、8切り、7渡し、10捨て、順位交換の追加テスト。


## Ver.38 更新
- WebSocket Ping/Pong監視を追加し、応答しない接続を切断。
- ブラウザ側に20秒間隔のアプリケーションPingを追加。
- 再接続用の席が期限切れ・消失した場合、古いセッションを破棄してロビー一覧へ復帰。
- 接続中の二重connectを抑制。
- HTTPのGET/HEAD以外を拒否し、CSP・Referrer-Policyを追加。
- SIGTERM/SIGINT時のサーバー終了処理を追加。
- WebSocketプロトコル番号を3へ更新。

## Ver.38 更新：対局データの保存と復旧
- ルーム・参加者・チャット・対局状態をJSONスナップショットへ保存。
- Map / Set を含むゲーム状態を復元できる形式で保存。
- サーバー再起動後、参加者は切断状態として復元され、保存済みの席IDで再接続可能。
- 一時ファイルへの書き込み後にrenameする方式でスナップショットを更新。
- 再接続期限を過ぎた切断プレイヤーを定期的に整理。
- 保存先は `DATA_DIR` 環境変数で変更可能（既定は `./data/rooms.json`）。
- 本番運用では `DATA_DIR` を永続ボリュームに設定すること。

## Ver.38.1 更新
- スナップショットのMap/Set往復・原子的保存・未作成時の読込を自動テスト。


## Ver.39 更新：再接続トークン認証
- ルームコードとプレイヤーIDだけでは再接続できないよう変更。
- 新規参加時に暗号学的乱数の再接続トークンを発行。
- サーバーにはSHA-256ハッシュのみ保存し、タイミングセーフ比較で検証。
- ブラウザ側はセッションストレージにトークンを保持して再接続時に提示。
- 旧セッション形式は安全のため引き継がず、新規参加が必要。
- トークン発行・照合の自動テストを追加。

## Ver.39.0：公開サーバー準備
- Dockerfileを追加（Node.js 22 / production依存のみ）。
- Render Blueprint（render.yaml）を追加。ヘルスチェックと永続ディスクを設定。
- `.dockerignore` を追加。
- 公開後はHTTPS/WSSのURLを使い、ブラウザの接続先を `wss://公開ドメイン` に設定する。
- Render等の外部サービスへのデプロイ自体は、このパッケージ作成だけでは実行されない。利用者のアカウント接続・公開操作が必要。
- `ws` パッケージは `npm install` 時に導入。現在の検証環境には未導入のため、実WebSocket接続テストは未実施。

## Ver.40 更新：参考画像ベースのオンライン卓UI
- オンライン対局画面を全画面の木枠・緑フェルト基調に変更。
- 上部ナビゲーション帯、四辺のプレイヤーパネル、中央カードエリア、下部チャット・ランキングを配置。
- 既存の4人分アバター画像をオンライン卓へ追加。
- プレイヤーごとの残り枚数、順位、手番表示をパネルに集約。
- スマホ幅ではアバター・ランキングを縮小して卓の見やすさを確保。
- ゲームエンジンやオンライン通信プロトコルは維持。

## Ver.41 更新：カード表示・操作パネル
- 手札と場札を白地のトランプ風カードUIに変更（赤黒スート、角のランク、中央スート）。
- 選択カードは浮き上がる視覚フィードバック。
- 右下に楕円形のカード操作コンソールを追加。
- スマホ幅ではカード寸法と操作パネルを縮小。
- ゲームのカードID・サーバー送信データ形式は変更せず、表示のみ刷新。

## Ver.42 更新：順位プレート・重ね手札・時計・対局チャット
- 手札を横スクロール可能な重ね並べ表示に変更。
- 右下操作パネルに15秒カウントダウンを追加。
- 自動パスON/OFFを追加し、設定をブラウザに保存。
- オンライン共通チャットを対局画面下部にも表示。
- 対局画面からチャット送信可能。
- 順位情報が確定したプレイヤーは順位に応じたプレート表記へ切り替え。

## Ver.43 更新：カード演出・効果音
- 場に出たカードに短い登場アニメーションを追加。
- 手番中のプレイヤーパネルを柔らかく発光。
- カード選択時の浮き上がり演出を調整。
- Web Audio APIによるカード選択・プレイ・パス・手番の効果音を追加。
- 効果音ON/OFFを設定保存。
- 動きを抑えるOS設定（prefers-reduced-motion）に対応。
- 効果音は最初のユーザー操作後にブラウザ制限の範囲で再生。

## Ver.45 更新：順位プレート・イベント演出・結果画面
- 順位確定時に大富豪・富豪・貧民・大貧民のプレートへ切り替え。
- 革命・8切り・対局終了を中央のイベントバナーで表示。
- 対局結果を金縁のランキングパネルで表示。
- 1位を金色で強調し、順位を見やすく整理。


## Ver.45 更新点
- 配札直後に手札が順番に配られる演出を追加（動きを抑えるOS設定にも配慮）。
- 革命・8切り・対局終了時の効果音を追加。
- 対局開始時に演出状態をリセット。


## Ver.46
- Updated the table aspect ratio and UI geometry to closely follow the supplied Yahoo! Mobage reference screenshot.
- Rebalanced seat panels, card piles, central play field, action console, hand area, and bottom chat/ranking footer for a wide 1170:825 layout.
- Kept the existing online protocol and game-engine behavior unchanged.


## Ver.47
- Fixed turn advancement when the player who last controlled the field has already finished and all remaining players pass.
- Fixed 8-cut turn assignment when the player who plays the 8 has finished their hand.
- Added regression tests for both end-of-hand turn edge cases.


## Ver.48
- Added explicit room lifecycle helpers for disconnect, host handoff, and disconnect-expiry handling.
- A disconnected host is handed off to the lowest-seat connected player.
- Stale disconnect timers cannot remove a reconnected or subsequently re-disconnected player.
- Empty rooms are persisted as removed after disconnect expiry.
- Added six lifecycle regression tests.


## Ver.49
- Unified periodic disconnect-expiry cleanup with the room lifecycle module.
- Fixed host handoff when a host leaves voluntarily or their reconnect grace period expires during periodic cleanup.
- Expired disconnected seats are removed in batches; empty rooms are deleted immediately.
- Added three lifecycle sweep regression tests.


## Ver.50
- Reworked the primary table screen to follow the user's final Yahoo! Mobage reference composition at a 1170:825 aspect ratio.
- Repositioned all four player panels, card-back stacks, central field, action console, hand, and chat/ranking footer.
- Hid prototype-only controls from the primary table view while retaining their underlying functionality and dialogs.
- Refined wood-and-gold framing, green felt, card area, and responsive scaling.


## Ver.51
- Reworked browser WebSocket reconnect behavior with capped exponential backoff and jitter.
- Reconnect retries pause while the browser is offline and resume on the online event.
- Added connection-state events and visible status updates in the online lobby.
- Cleans up heartbeat/retry timers on disconnect and prevents duplicate retry timers.
- Removed duplicate room-list requests during initial connection handshake.


## Ver.52
- Final visual finish pass against the supplied 1170×825 reference: layered wood/gold bevels, player panel trim, card shadows, felt play area, and oval action console.
- Removed prototype-only hand tool/status overlays from the primary match view to preserve the clean reference composition.
- Added a game-engine guard that blocks card actions until the next-round rank exchange is fully completed.
- Added regression tests for three-player dealing and rank-exchange action gating.


## Ver.53
- Prevents voluntary room exit during an active game so a player's seat cannot disappear from the live game engine and stall turn progression.
- Players can leave normally while waiting or after the round is over.
- Added room lifecycle tests for leave eligibility.
- Keeps the final reference-screen styling and online reconnect improvements from previous versions.


## Ver.54
- Fixed duplicate room-list requests during WebSocket reconnect: the client itself now chooses list vs authenticated reconnect, and the UI no longer sends an extra list on every socket open.
- Added snapshot regression coverage proving active game hands, field, turn, pass state, and per-player hand visibility survive encode/decode.


## Ver.55
- During a live match, a disconnected player's current turn is automatically skipped to the next connected, unfinished player.
- If multiple consecutive players are disconnected, each unavailable turn is skipped in sequence.
- If every player is disconnected, the engine preserves the current turn so a returning player can resume.
- After any game action, disconnected upcoming turns are skipped before broadcasting updated state.
- Added regression tests for single/multiple disconnects and all-players-offline behavior.


## Ver.56
- Prevents duplicate start messages from restarting and resetting an already-running match.
- Centralized start eligibility: room must be waiting, exactly the configured number of players must be connected, and every player must be ready.
- Prevents a player from replacing rank-exchange cards after submitting their selection.
- Added five regression tests for start gating and exchange submission locking.


## Ver.57
- Added a real-process WebSocket integration test that launches the Node server on an isolated port and temporary data directory.
- The test connects four independent WebSocket clients, creates/joins a room, marks all players ready, starts the match, and verifies four individualized game states, 54 dealt cards total, and exactly one active turn.
- This exercises the actual server protocol when the declared `ws` dependency is installed (`npm install`).

- The default `npm test` remains dependency-light and runs unit/regression suites. Run `npm install` followed by `npm run test:integration` to execute the real WebSocket integration test.


## Ver.58
- Expanded the four-client WebSocket integration test to verify host-only start permissions, rejection when players are not all ready, rejection of duplicate starts, and rejection of an out-of-turn action.
- Kept the integration test separate from the dependency-light unit suite; it still requires installing the declared `ws` dependency before execution.

## Ver.59

- 対局中の切断・再接続を想定したWebSocket統合テストを追加。
- 切断したプレイヤーが元のプレイヤーIDと認証トークンで復帰できることを確認するテストを追加。
- 復帰後に同じ席と手札が維持されることを検証。
- WebSocket統合テストは `npm install` 後に `npm run test:integration` で実行。


## Ver.60
- Added a restart-recovery snapshot regression test using a realistic four-player active-room structure.
- Verifies that the playing status, player IDs, hashed reconnect credentials, disconnected-seat state, hands, field cards, and turn index survive snapshot encode/decode and room-map reconstruction.
- This is a persistence-format regression test; it does not claim a live server restart/WebSocket test has been executed.


## Ver.61 更新
- サーバー終了シグナル受信時、WebSocket切断処理に依存せず終了前に最新ルーム状態を同期保存。
- スナップショットを fsync 後に原子的に置換し、対応環境では保存先ディレクトリも同期。
- 既存スナップショットの上書きと一時ファイル残留防止のテストを追加。

## Ver.62 更新
- ユーザー提供の1170×825最終参考画像を、画面レイアウトの受け入れ基準として文書化（`docs/visual-reference.md`）。
- 4席の配置、木枠・金縁・緑フェルト、楕円操作盤、チャット／ランキング、固定アバターを明文化。
- 画面仕様と実機検証済み事項を混同しないよう、ビジュアル合格条件と通信合格条件を分離。


## Ver.63 更新
- オンライン対局画面の上部メニューを、参考画像と同じ4つの実ボタンに変更。
- 「ロビーに戻る」「招待する（部屋番号コピー）」「アバター設定」を実操作に接続。
- 対局中の「ゲーム開始」は誤操作による再開始を防ぐため、状態表示として無効化。
- 4ボタン構成・金色ボタン・固定アバター参照を検査するビジュアル回帰テストを追加。


## Ver.64 更新
- 画面全体を基準画像の1170×825比率に合わせ、上部メニュー／テーブル／手札／チャット・ランキングの高さ配分を固定。
- 4席の位置に応じて牙・ビート・ゆうみ・ますかずのアバターを固定割当。自分がどの席番号でも画面上の役割と画像がずれないよう修正。
- プレイ場、カード、楕円操作盤、スマートフォン幅・低い画面への配置を調整。
- アバター位置と画面構成の回帰テストを追加。


## Ver.65 更新
- 右下の楕円操作盤を参考画像どおり「カードを出す／残り秒／自動パス／パス」の4要素に整理。
- 手札の並べ替えと効果音設定は手札タイトル横の補助操作へ移動。
- 操作盤の重複見出しを削除し、カードを出すボタンを最上段に配置。
- 操作盤の構成を確認するビジュアル回帰テストを追加。


## Ver.66 更新
- 手札カードに読み上げ用ラベル、選択状態（aria-pressed）、カード名のツールチップを追加。
- 手札の並べ替えを数字順＋マーク順に改善し、完了メッセージを表示。
- 選択カードの浮き上がり、ホバー、フォーカス表示を調整。
- プレイヤーパネルの金縁・内枠・アクティブ席の発光を強化。
- 上記を確認するビジュアル回帰テストを追加。


## Ver.67 更新
- 基準画像にある「公開 ▼／音あり／設定を確認」のサブメニューを追加。
- 音ありボタンを効果音のON/OFFと連動。
- 公開設定ボタンはロビーで変更する旨と部屋番号を案内し、対局中に見かけだけの切替を行わない仕様にした。
- 設定確認パネルに部屋番号、接続状態、効果音、自動パス、プレイヤー名を表示。
- サブメニューの表示・設定連動を検査するテストを追加。


## Ver.68 更新
- 相手プレイヤーの残り枚数に応じて、カード裏面の束を席の横に描画。
- 赤い幾何学模様と白い縁取りのカードバックをCSSで追加。スマホ幅では束を縮小。
- 中央の場札を白いカード面として重ねて表示し、カード角・スートのサイズを調整。
- カード裏面と場札レイアウトのビジュアル回帰テストを追加。


## Ver.69 更新
- 下部ランキングをプレイヤー名・順位・残り枚数の3列表示に変更。表示値はサーバーから受け取る実データのみを使用。
- 自分の行を強調表示し、長い名前は省略表示。
- チャット欄にロビー番号・テーブル番号・参加人数の見出しを追加。
- チャット入力と送信欄を下部コンソールに収め、スマホ幅でもランキングを維持。
- ランキングとチャットヘッダーの回帰テストを追加。


## Ver.70 更新
- 参考画像に合わせた順位ポイントを追加：1位+2、2位+1、3位0、4位-1。
- ラウンド終了後、次ラウンド開始時に累計ポイントへ一度だけ加算。ゲーム状態のMapとして保存対象に含める。
- プレイヤーパネルに今回ポイントと累計ポイントを表示。
- 下部ランキングは残り枚数から累計ポイント表示へ変更。
- 1ラウンド目・複数ラウンドの累積を検証するテストを追加。


## Ver.71 更新
- 画面レイアウトを添付された1170×825参考画像に合わせて再構成。
- 4人のプレイヤーパネルを左右対称グリッドから、参考画像どおりの非対称配置へ変更。
- 中央のプレイ場を中央よりやや左に固定。
- 自分の手札を全幅の帯からフェルト上の左下へ移動。
- 右下の楕円操作盤と最下部のチャット／ランキングを固定配置。
- スマートフォン幅では各要素を縮小して重なりを抑制。
- 参考画像の主要座標を検査する回帰テストを追加。


## Ver.72 更新
- 手札カードごとに角度を付け、扇状の並びを実装。選択・ホバー時も個別角度を維持。
- 手札・場札の縁取り、内枠、陰影を強化。
- 相手カード裏面に二重模様と内側の装飾枠を追加。
- プレイヤーパネルの金属風リボン、立体的な金縁を強化。
- 右下の操作盤を金色の楕円形に調整し、内周の装飾線を追加。
- 下部チャット・ランキングを木枠＋金縁のコンソールに調整。
- 上記の視覚仕様を回帰テストに追加。


## Ver.73 更新
- 1170×825の最終参考画像に合わせて上部4ボタンの高さ・均等幅・木金縁を再調整し、重複する疑似文字を除去。
- 中央フェルトを角丸長方形へ変更し、内側の薄い装飾枠を追加。
- 4席のパネルとアバターの寸法を個別調整。
- 相手カード裏面を席ごとに横束／縦束へ変更し、カード間隔と模様を再調整。
- 右下操作盤の内部順を「カードを出す→残り秒数→自動パス→パス」に固定。見出しの重複も除去。
- 下部チャット／ランキングの高さ、文字、枠線を参考画像に合わせて調整。
- 画面構成の回帰テストを追加。


## Ver.74 更新
- 外周の木枠に二重の金縁と内側シャドウを追加。
- テーブル設定ボタンを金属風に統一。
- 中央場札の寸法と空場表示を調整。
- 順位リボンに装飾、手番プレイヤーに控えめな発光枠を追加。
- 手札のフォーカス表示、スクロールバー、ボタン無効状態を調整。
- チャット欄とランキングのスクロール・自分行の視認性を改善。
- 上記を検証するUI回帰テストを追加。


## Ver.75 更新
- 順位交換の実処理を追加検証：大貧民→大富豪2枚、貧民→富豪1枚。
- 両者の提出が揃うまではカードを移動せず、揃った時点で一括交換することをテスト。
- 交換前後の手札枚数とデッキ総数54枚を検証。
- 指定枚数不足・重複カードの拒否を検証。
- 3人対局では順位交換が発生しないことを検証。
- 順位交換UIとホスト限定の次ラウンドボタンを回帰テストに追加。


## Ver.76 更新
- WebSocket統合テストに不正な再接続トークン拒否の検証を追加。
- 非ホストによる次ラウンド開始要求が拒否されることを統合テストに追加。
- 順位交換の提出途中状態、累計ポイント、今回ポイントがスナップショット復元後も維持される回帰テストを追加。
- 切断プレイヤーの手番スキップ後、接続中かつ未終了のプレイヤーへ手番が移ることを検証。
- 統合テストはws依存のため別コマンドで実行。依存を導入できない環境では未実行として扱う。


## Ver.77 更新
- 7渡しで次席がすでに上がっている場合、次の未終了プレイヤーへ渡す挙動を検証。
- 7渡しの不正カード指定が手札・場・手番を変更しないことを検証。
- 10捨ての重複指定および10本体指定を拒否し、状態を維持することを検証。
- 全員パス後に場・パス・スート縛り・Jバックを解除し、最後に場を出したプレイヤーへ戻すことを検証。
- 累計ポイントと今回ポイントがUI向け状態に別々に公開されることを検証。


## Ver.79 更新
- 4人対局の自動進行シミュレーションを追加（40試合）。
- ダイヤの3から開始し、単札の合法手・パス・5スキップ・7渡し・10捨て等を経由して試合終了まで検証。
- 各操作後の手札総数、4人全員の順位確定、重複順位なし、最大手数以内の終了を検査。


## Ver.79 追加修正
- 7渡し・10捨ての効果札だけを最後の1枚として出す場合、渡す／捨てる対象が存在しないため効果処理を省略し、正常に上がれるよう修正。
- 10捨てで残り手札が必要枚数未満の場合は、状態変更前に明示的に拒否。
- 最後の1枚が7または10でも上がれる回帰テストを追加。


## Ver.80 更新
- 4ラウンド連続進行テストで、順位交換後も54枚のカードIDが重複・消失なく維持されることを検証。
- 4人配札を30回繰り返し、54枚すべての配布と各プレイヤーの配札枚数差（最大1枚）を確認。


## Ver.81
- 8系列×3ラウンドの自動対局テストを追加。
- 各ラウンドの4順位確定、累計ポイント加算、順位交換完了、54枚のカード構成維持を検証。
- 自動テストは96件。
- WebSocket統合テストは `ws` 依存パッケージのインストール後に `npm run test:integration` で実行可能。

## Ver.82
- WebSocketのカスタムpongを監視し、45秒応答がない半開き接続を閉じて自動再接続する処理を追加。
- heartbeat timeoutの回帰テストを追加。
- 自動テスト97件。

## Ver.83
- WebSocketメッセージのレート制限を独立モジュール化し、ソケット単位・チャット個別上限・期間リセットを単体検証。
- 10秒あたり全操作60件、チャット8件の制限値は維持。
- 自動テスト101件。

## Ver.84
- 対局操作と順位交換のメッセージ検証を独立モジュール化。
- 空プレイ・カード付きパス・重複交換・不正な補助カード指定などをサーバー入口で拒否。
- 自動テスト106件。

## Ver.85
- プレイカード・10捨てカードのID重複をサーバー入口で拒否。
- 不正な同一カードの複数指定を回帰テストに追加。
- 自動テスト107件。


## Ver.86 更新：操作データの意味検証
- パス操作に7渡し・10捨ての補助データを混在させないよう検証。
- 7渡し指定はプレイ札に7が含まれる場合のみ、10捨て指定は10が含まれる場合のみ受け付ける。
- プレイ札IDを実際のデッキ形式（S/H/D/CのカードID、JOKER1/2）に限定し、存在しないカードIDを入口で拒否。
- 正常な7渡し・10捨て・ジョーカーを含む既存操作を維持する回帰テストを追加。


## Ver.87 更新：HTTP配信の分離・実動作テスト
- 静的ファイル配信と `/health` を `http-handler.js` に分離し、WebSocket依存なしでHTTP層を直接テスト可能に変更。
- JPEG/PNG/WebP/SVG/フォント等のMIMEタイプを明示。アバター画像は `image/jpeg` で配信。
- GET/HEAD以外の拒否、HEAD本文なし、パストラバーサル拒否、404、CSP・nosniff・Referrer-Policyを実HTTPサーバー経由で検証。
- HTTP層の自動テスト6件を追加。


## Ver.93 更新：シンボリックリンク経由の公開範囲逸脱を防止
- 公開ディレクトリ内のシンボリックリンクが外部ファイルを指すケースを検出し、公開範囲外へのアクセスを拒否。
- パス文字列の検査に加え、実ファイルのrealpathを使って公開ルート内か確認してから配信。
- シンボリックリンクを使ったHTTP回帰テストを追加。


## Ver.93
- 部屋スナップショットの保存・復元処理を `room-snapshot.js` に分離。
- 再起動後は全プレイヤーを切断状態として復元し、再接続認証情報と対局状態を維持。
- 不正な部屋データを個別に除外し、正常な部屋の復元を継続。


## Ver.93
- 再接続認証に失敗した場合、古いセッションを破棄しつつ以前の部屋番号を保持。
- ロビーに戻って手動参加できる案内を追加し、再接続失敗後の迷子状態を防止。
- クライアント再接続フローの回帰テストを追加。


## Ver.93
- 各プレイヤー向け状態配信で本人以外の手札が漏れないことを検証。
- 公開状態に手札・認証ハッシュが含まれないことを検証。
- クライアント側で手札データを変更してもサーバー側ゲーム状態に影響しないことを検証。
- 4人配札の54枚・重複なし・14/14/13/13枚の配分を検証。


## Ver.93
- 固定乱数100系列で4人対局を自動進行させるストレステストを追加。
- 対局中のカード重複、手番範囲、順位の重複、全員の順位確定、次ラウンドの54枚復元を検証。


## Ver.93
- オンライン接続先をページのホスト・ポートから自動設定。HTTPSではWSS、HTTPではWSを選択。
- localhost固定によるスマートフォン別端末からの誤接続を防止。必要な場合は接続先を手動変更可能。


## Ver.94：公開環境の起動・運用チェック
- Dockerイメージに `/health` を使ったHEALTHCHECKを追加。
- Renderのインスタンス数を1に固定。現在のルーム管理はプロセス内メモリのため、複数インスタンスでは部屋一覧・対局状態が分断される。
- 永続ディスク `/var/data` にスナップショットを保存する構成を維持。
- 公開後は Render の `https://...` を開き、画面が自動選択する `wss://...` で接続する。
- 現時点ではデプロイ操作・外部公開・実機4台の通信試験は未実施。公開前に `npm install` と `npm run test:integration` を実行すること。


## Ver.95：起動前セルフチェック
- `npm run preflight` を追加。Node.jsのバージョン、WebSocket依存パッケージ、画面・アバター画像、スナップショット保存先の書き込み可否、PORTを起動前に確認。
- 不足項目はFAILと具体的な対処を表示し、起動前に原因を切り分けられるようにした。
- チェック処理の自動テストを追加。
- `npm test` による自動テストを実行し、`npm run preflight` で実環境の起動条件を確認する。


## Ver.96：継続的インテグレーション（CI）
- GitHub Actions の `.github/workflows/ci.yml` を追加。
- GitHubへのpush／Pull Request時にNode.js 22で依存関係をインストールし、起動前チェック、138件のユニット・セキュリティテスト、実WebSocket統合テストを順番に実行する。
- `npm run test:all` でローカルでも同じ3段階の確認を実行できる。
- この実行環境ではnpmレジストリのDNS解決が `EAI_AGAIN` となり、`ws` の取得と実通信テストは未実施。CIはネットワーク利用可能なGitHub Actions上で依存関係を取得して実WebSocketテストまで確認するための設定であり、まだGitHub上で実行・成功したものではない。


## Ver.97：CI設定の修正
- package-lock.json がまだない状態で `setup-node` のnpmキャッシュを有効にすると、GitHub Actionsがキャッシュ用lockfileを見つけられず失敗する可能性があるため、キャッシュ設定を外した。
- CIの処理順は依存関係インストール → 起動前チェック → 138件の自動テスト → 実WebSocket統合テスト。
- GitHub上でのCI実行は、リポジトリへのpush後に初めて確認できる。現時点では未実行。


## Ver.98：実サーバーの対局完走テストを追加
- WebSocket統合テストに、4クライアントでの部屋作成・参加・準備・開始だけでなく、合法手を選びながら1ラウンドを完走するシナリオを追加。
- 4人の順位確定、次ラウンド開始、貧民・大貧民のカード交換提出、交換完了後の状態配信までを実WebSocket経由で検証する。
- この統合テストは `ws` のインストールと実行環境のネットワーク利用が必要。現在の作業環境ではnpmレジストリに到達できないため、テストコードの構文確認と既存138件のテストまでを実行し、実WebSocketシナリオ自体は未実行。


## Ver.99：統合テストの合法手判定を本体エンジンと統一
- 4人対局完走テストの手札選択が、場札の枚数・組み合わせ種別を考慮せず強さだけで判定してしまう問題を修正。
- テスト側でもゲーム本体の `Game.beats()` を使い、1枚出しが合法な場合だけプレイし、出せない場合はパスするように変更。
- これにより、ペアや階段の場に単札を誤って出してテストが停止する誤判定を防ぐ。
- 実WebSocket統合テストは `ws` の依存取得が必要。npmレジストリDNSエラーのため未実行。


## Ver.1.00：実通信テストの依存チェック
- `npm run test:integration` の最初に `ws` の有無を検査する専用プリフライトを追加。
- 依存がない場合、WebSocket統合テストのスタックトレースではなく、`npm install` が必要であることを明示して停止する。
- 依存あり／なし双方の判定を2件の自動テストで確認。
- この環境では `ws` が未導入でnpmレジストリにも到達できないため、実通信テストは引き続き未実行。


## Ver.1.01：特殊ルールの追加検証
- スート縛り中の異スート階段拒否と、同スート階段の許可をテスト。
- Jバックの発動と場が流れた際の解除をテスト。
- ジョーカーの単札での強さと、セットに出せない制約をテスト。
- 複数の10を同時に出した際、同枚数の捨て札を要求することをテスト。


## Ver.1.02：再接続・認証・再起動復旧の追加検証
- 再接続トークンの改変、他ユーザーのハッシュ、空・長すぎる値、不正ハッシュを拒否するテストを追加。
- 43文字のURL安全トークン形式を確認。
- 180秒の再接続期限境界、古いWebSocket参照の破棄、切断席の掃除を検証。
- 進行中の場札・手番・革命状態・履歴をスナップショットから復元するテストを追加。
- 重複ルームコードの後続データで正常な保存状態を上書きしないことを検証。


## Ver.1.03：Node.js標準機能によるWebSocket通信経路
- npmレジストリから `ws` を取得できない環境でも起動・通信検証できるよう、Node.js標準モジュールだけで動く小型WebSocketサーバー実装を追加。
- `ws` が導入済みなら従来どおり `ws` を優先し、未導入なら `websocket-native.js` にフォールバック。
- 統合テストのクライアントをNode.js 22標準のWebSocket APIへ変更。実通信テストから `ws` 依存を除去。
- テキスト送受信、ping/pong、closeの実ソケットテストを追加。
- Node.js要件を22以上に変更（テストクライアントの標準WebSocket APIを使用）。


## Ver.1.04〜1.05：WebSocketプロトコル堅牢化と再起動復旧
- WebSocketの分割テキストフレームを再構成し、分割中のping/pongにも対応。
- 不正UTF-8、予期しないcontinuation、制御フレーム長、close codeを検証。
- ハンドシェイクでUpgrade/Connection/version/keyを検証。
- サーバー再起動後に保存済みルームとプレイヤー認証情報を使って再接続できる実サーバー統合テストを追加。


## Ver.1.07：対局中のサーバー再起動・4人復帰テスト
- 4人が参加して対局を開始した状態でサーバーを停止・再起動。
- 4人全員が個別の認証トークンで復帰できることを確認。
- 各プレイヤーの手札・席・手番状態が維持されることを実サーバー統合テストで検証。


## Ver.1.08：複数テーブル同時運用テスト
- 3つの独立したテーブルに計12クライアントを同時接続。
- テーブルごとのチャットが他の部屋へ漏れないことを確認。
- 公開ルーム一覧に3部屋が正しく掲載されることを実サーバー統合テストで検証。


## Ver.1.09：スマートフォン操作性
- iPhone Safariのタップ時の誤ズーム・タップハイライトを抑える設定を追加。
- ノッチ／ホームインジケーター等のセーフエリアを考慮。
- 横向き・低い画面高の端末向けに手札、プレイヤー枠、操作盤、チャット欄を再調整。
- チャット入力はiOSの入力ズームを避ける16pxを確保。
- 実機Safariでの最終確認は未実施。CSS回帰テストで仕様を確認。


## Ver.1.10：招待URLからの参加
- 招待コピーを部屋番号だけでなく、公開ページURL＋roomパラメータに変更。
- 招待URLを開くと、部屋番号を入力欄へ反映し、ページと同じサーバーへ自動接続して参加要求を送信。
- `?code=XXXXXX` 形式も後方互換として受け付ける。
- 実際のURL共有・外部公開ドメインでの動作は、公開サーバー配置後に確認する。


## Ver.1.11：WebSocket Origin保護
- ブラウザーからのWebSocket接続でOriginを検証し、Hostが異なる別サイトからの接続を拒否。
- 同一サイトのHTTP/HTTPS Originを許可し、Originを送らないNode.js等の非ブラウザクライアントは互換性のため許可。
- `ws` 実装とNode標準WebSocket実装の両方で同じ検証関数を利用。
- 外部Origin拒否・同一Origin許可を実HTTP/WebSocketハンドシェイクで統合テスト。


## Ver.1.12：公開後のHTTPスモークテスト
- 公開URLに対して `/health`、トップページ、オンラインクライアントJS、アバター画像を確認する `npm run smoke -- https://公開URL` を追加。
- HTTPステータス、Content-Type、最低限のページ／アセット内容を検査し、失敗時は終了コード1を返す。
- 公開後の初期確認を自動化。WebSocketの実機4台テストを代替するものではない。


## Ver.1.13：公開後WebSocketスモークテスト
- Ver.1.12のHTTP確認に加えて、公開URLと同じホストのWebSocketへ接続する検査を追加。
- サーバーの `hello` を受信後、アプリケーションレベルの `ping` を送信し、`pong` が返ることまで確認。
- HTTPSの公開URLではWSS、HTTPのURLではWSを自動選択。
- `npm run smoke -- https://公開URL` でHTTPとWebSocketの両方をまとめて確認。
- ローカルHTTP＋WebSocketの実サーバーを起動し、スモークテスト全項目のPASSを確認。
- 公開サーバーでの実行とiPhone 4台の実機対戦は、公開後に別途確認が必要。


## Ver.1.14 公開準備
- GitHubへの登録からRender Blueprint適用、公開後の確認、4台のiPhoneでの試験までを `DEPLOYMENT.md` に整理。
- `npm run release-check` で公開ファイル、Docker/Render/CI設定、単一インスタンス、永続ディスク設定を確認。
- 公開前の自動確認コマンドを追加。

## 公開手順
`DEPLOYMENT.md` を参照してください。GitHub/Renderへのログイン・push・デプロイは利用者のアカウント操作が必要なため、この版では未実行です。
