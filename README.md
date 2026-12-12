# HAL CINEMA

架空の映画館「HAL CINEMA」の公式サイトと、運営向けの管理画面です。
作品の紹介から座席予約・決済・マイページ、上映後の2本目割引や館内フード注文、運営側の作品・上映・売上管理までを1つの Next.js アプリで動かしています。

---

## 主な機能

### お客様向け

| 機能 | URL | 内容 |
|---|---|---|
| トップ | `/` | ヒーロー、3D カルーセル、お知らせ |
| 作品一覧・詳細 | `/movies` `/movies/[id]` | 上映中・公開予定、予告編、キャスト |
| 上映スケジュール | `/schedule` | 劇場ごとの横スクロールのタイムライン |
| 座席予約 | `/reserve` | 上映回 → 座席 → 券種 → 決済。会員・ゲストどちらでも購入可。15分間の座席確保 |
| 座席交換リクエスト | `/reserve` `/mypage/seat-move` | 他の人が確保済みの席に交換を依頼し、相手が承諾すると席が移る。依頼・結果は通知とメールで届く |
| マイページ | `/mypage` | 予約履歴・キャンセル、フード注文履歴、通知と通知メールの設定、氏名・パスワードの変更、ゲスト予約の照会 |
| 2本目割引・館内フード | `/mypage/history/[id]/after` `/mypage/history/[id]/food` | 上映後のアンケートに答えると2本目が割引。フードは上映前・上映後にスマホで注文し、受取カウンターで受け取る |
| 会員登録・ログイン | `/signup` `/login` | 登録時のメールアドレス確認、パスワードの再設定（どちらもメールでリンクを送る） |
| 劇場・料金・アクセスなど | `/theaters` `/menu` `/access` `/news` `/faq` | 3つの劇場の紹介、料金表、地図 |

### 運営向け（`/admin`）

ダッシュボード、作品・人物、上映スケジュール、スクリーン、予約、売上、会員、お知らせ（会員への配信・サイトのお知らせ）、館内フードの売り切れ、料金設定、管理者アカウントの管理、操作履歴。

- 予約一覧は、検索条件に合う予約を CSV で出力できる（売上サマリーの作品別売上も CSV 出力可）
- 売上サマリーは、日別（期間が長いときは週別）・作品別・シアター別の売上をグラフで見られる
- 上映スケジュールの並べ替えモードでは、上映ごとの埋まり具合と、作品ごとの直近14日の埋まり具合を表示する。自動編成は、よく埋まる作品の回を多めに組む
- 並べ替えモードから、1日分の上映（シアター単位か全シアター）を別の日へまるごとコピーできる
- 上映の登録・変更・中止、自動編成、並べ替えの保存、1日分のコピーは、操作した人と日時を操作履歴（`/admin/audit-logs`）に残す
権限は運営管理者（ADMIN）と運営スタッフ（STAFF）の2つで、スタッフは一部の画面を開けません。

---

## 使っている技術

| 分類 | 技術 |
|---|---|
| フレームワーク | Next.js 15（App Router）、React 19、TypeScript |
| データベース | PostgreSQL（Neon）、Prisma |
| 認証 | Auth.js（next-auth v5）、bcrypt |
| メール | nodemailer（Gmail）または Resend |
| テスト・品質 | Vitest、ESLint、GitHub Actions |
| パッケージ管理 | npm（`pnpm` や `yarn` は使わない） |

---

## セキュリティ対策

| 対策 | 内容 |
|---|---|
| パスワード | bcrypt でハッシュ化して保存。英字と数字を含む8文字以上 |
| メールアドレスの確認 | 登録後、確認メールのリンクを開くまでログインできない（他人のアドレスでの登録を防ぐ） |
| パスワード変更後 | ほかの端末のログインは1分以内に切れる |
| ログインのロック | 5回続けて間違えると15分ロック（会員・管理者とも） |
| 回数制限 | ログイン、会員登録、パスワード再設定、ゲスト予約の照会に、接続元ごとの上限を設定 |
| 予約の本人確認 | 会員は本人のみ、ゲストは予約番号とメールアドレスが両方合ったときだけ操作可 |
| 利用停止 | 停止した会員は、ログイン中でも1分以内にログアウトさせる |
| 管理画面の権限 | 画面と API の両方で役割を確認。操作は監査ログに記録 |
| HTTP ヘッダー | CSP、X-Frame-Options、X-Content-Type-Options、Referrer-Policy、HSTS（本番のみ） |
| パスワード再設定 | リンクは1回限り・期限付き。トークンはハッシュで保存し、登録の有無が分からない応答にする |
| 開発用の機能 | デモ用の画面や時間短縮は、開発環境のデモアカウントでしか使えない |

回数制限はサーバーのメモリで数えています。サーバーが複数台になる本番環境では、Redis などの共有の保存先に置き換える想定です。

---

## はじめ方

Node.js 20.9 以上が必要です。

```bash
npm install
cp .env.example .env        # DATABASE_URL などを書き換える
npx prisma migrate deploy   # テーブルを作る
npm run db:seed             # デモデータ（予約データは消えるので注意）
npm run db:sync-news        # サイトのお知らせの初期データ
npm run dev                 # http://localhost:3000
```

作品は管理画面（`/admin/movies`）で登録・変更します。作品一覧・トップ・シアター紹介・検索も DB の作品を表示し、公開日を過ぎると自動で「上映中」になり、上映シアターのスクリーンに上映回が自動で組まれます。`npm run db:sync-movies` は `src/data/movies.json` の作品を DB に取り込むコマンドで、DB にない作品の追加と空の項目の補充だけを行います（管理画面での変更は上書きしません）。

サイトの「お知らせ」ページと上部のバナーも、管理画面（`/admin/site-news`）で作成・編集します。

### 環境変数

| 変数名 | 必須 | 用途 |
|---|---|---|
| `DATABASE_URL` | 必須 | PostgreSQL の接続文字列 |
| `NEXTAUTH_SECRET` | 必須 | ログイン情報の暗号化キー（`npx auth secret` で作れる）。入場用 QR の署名にも使う |
| `NEXTAUTH_URL` | 本番で必須 | サイトの URL。メール内のリンクに使う |
| `SMTP_USER` `SMTP_PASS` | 任意 | Gmail で送るときのアドレスとアプリパスワード |
| `RESEND_API_KEY` `MAIL_FROM` | 任意 | Resend で送るとき |
| `CRON_SECRET` | 本番で必須 | 定期実行の通知 API（`/api/cron/notify`）を呼ぶときの合言葉 |
| `ENABLE_DEV_TOOLS` | 任意 | `true` にすると本番ビルドでも開発ラボ（`/dev`）とデモアカウントを使える。公開する環境では設定しない |

メールの設定がないときは、送らずにサーバーのログへ文面を出します。

### 通知の定期実行

上映前日のリマインド（日本時間18時以降に送る）と、空き待ちへの空席のお知らせは、`/api/cron/notify` を定期的に呼ぶと送られます。`.github/workflows/notify.yml` が15分ごとに呼ぶので、GitHub のリポジトリ設定で次の2つを登録してください（未登録の間は何もしません）。

- Variables: `APP_URL`（公開しているサイトの URL）
- Secrets: `CRON_SECRET`（サーバーの `CRON_SECRET` と同じ値）

GitHub の定期実行は既定のブランチ（main）にマージされてから動きます。開発環境で `CRON_SECRET` を設定していなければ、ブラウザで `/api/cron/notify` を開くと手動で送れます。

### デモアカウント

パスワードはどれも `demo1234` です。パスワードを公開しているので、開発環境（`npm run dev`、または `ENABLE_DEV_TOOLS=true`）でだけログインできます。

| メールアドレス | 種類 |
|---|---|
| demo-admin@halcinema.test | 運営管理者 |
| demo-staff@halcinema.test | 運営スタッフ |
| demo-a@halcinema.test | 会員 |
| demo-b@halcinema.test | 会員 |

---

## 開発で使うコマンド

```bash
npm run dev         # 開発サーバー
npm run build       # 本番用ビルド（npm start で起動）
npm run lint        # ESLint
npm run typecheck   # 型チェック
npm test            # 単体テスト（DB は使わない）
npm run test:e2e    # 結合テスト（起動中のサーバーと DB に予約を作る。E2E_ALLOW_DB_WRITE=1 が必要）
```

プッシュとプルリクエストのたびに、GitHub Actions で lint・型チェック・単体テスト・脆弱性チェックが走ります（`.github/workflows/ci.yml`）。

---

## ディレクトリ構成

```
HALcinema/
├── prisma/                 # DB のスキーマ、マイグレーション、デモデータ
├── public/images/          # 作品ポスター、劇場、メニューの画像
├── src/
│   ├── app/                # 画面（App Router）
│   │   ├── admin/          #   管理画面
│   │   ├── api/            #   API（予約、決済、座席交換など）
│   │   ├── mypage/         #   マイページ
│   │   └── reserve/        #   座席予約
│   ├── components/         # 画面の部品
│   ├── lib/                # 料金計算、認証、メール送信などの共通処理
│   └── data/               # 劇場紹介などの固定データ
├── tests/unit/             # 単体テスト
├── scripts/e2e/            # 結合テスト
└── docs/                   # 仕様書、管理画面の開発ガイド
```

---

## ドキュメント

| ファイル | 内容 |
|---|---|
| [docs/admin-guide.md](docs/admin-guide.md) | 管理画面の開発ガイド |
| [docs/admin-demo.md](docs/admin-demo.md) | 発表のデモ手順 |
| [docs/seat-move-request.md](docs/seat-move-request.md) | 座席交換リクエストの仕様 |
| [docs/second-movie-prototype.md](docs/second-movie-prototype.md) | 2本目割引と館内フード注文 |
