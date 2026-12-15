# 映画情報管理システム（三次開発）開発ガイド

HAL CINEMA の運営向け管理画面（`/admin`）を、グループで分担して作るためのルールと土台の使い方。
画面の仕様は「画面設計書」「画面一覧」「画面遷移図」（Excel）が正。このガイドは実装上の約束ごとだけを書く。

- 最終確認：**12/15 授業時間中**（グループ単位）
- 統合ブランチ：`admin-system`

---

## 1. ブランチの運用

```
admin-system                 ← 三次開発の統合ブランチ（土台はここに入っている）
 ├─ admin/movies-people       ← 担当ごとの作業ブランチ（admin-system から切る）
 ├─ admin/schedules-screens
 ├─ admin/members-sales
 └─ admin/news-settings
```

1. 作業を始めるとき：`git switch admin-system && git pull && git switch -c admin/〇〇`
2. 作業中もこまめに `admin-system` を取り込む：`git merge admin-system`
3. 終わった画面から `admin-system` へプルリクエストを出す。1画面ずつでよい
4. 12/14 までに `admin-system` を `develop` へマージし、最終確認はそこで行う

## 2. 担当の割り振り（案）

土台（DB・共通部品・01〜03）は作成済み。残りの20画面を次の4つに分けている。

| 作業ブランチ | 画面 | 主に使うテーブル | 担当 |
|---|---|---|---|
| `admin/movies-people` | 04 映画一覧 / 05 映画登録 / 06 映画編集 / 07 映画詳細 / 13 人物一覧 / 14 人物登録・編集 | movies, creators, movie_creators | |
| `admin/schedules-screens` | 08 上映スケジュール一覧 / 09 上映スケジュール登録 / 10 上映スケジュール編集 / 11 スクリーン一覧 / 12 スクリーン編集 | screenings, screens, screen_preview_areas | |
| `admin/members-sales` | 15 会員一覧 / 16 会員詳細 / 19 売上サマリー / 20 予約一覧 | users, bookings, booking_seats, seat_move_requests | |
| `admin/news-settings` | 17 お知らせ一覧 / 18 お知らせ作成・編集 / 21 料金設定 / 22 アカウント一覧 / 23 アカウント登録・編集 | member_announcements, user_notifications, price_settings, users | |
| （統合・テスト） | 遷移一覧での通し確認、予約サイト側との連携、不具合の取りまとめ | — | |

---

## 3. ぶつからないための約束

1. **`prisma/schema.prisma` とマイグレーションは触らない。** 23画面分の項目は土台で追加済み（`20261201100000_admin_movie_management`）。足りない項目があれば、自分で足さずにグループに相談し、1人がまとめて追加する。
2. **触るのは自分の担当画面のフォルダだけ。** `src/app/admin/(console)/movies/` など。担当画面専用の部品も、そのフォルダの中に置く。
3. **共通部品（`src/components/admin/`、`src/lib/admin/`、`admin.css`）を直したいときは相談する。** 全員の画面に影響する。
4. **画面間のリンクは `adminRoutes` を使う。** URL を直書きしない（`src/lib/admin/routes.ts`）。
5. **メッセージは `msg('E0001', '作品名')` で出す。** 文言を直書きしない（`src/lib/admin/messages.ts`）。

---

## 4. セットアップ

```bash
npm install
npx prisma migrate deploy   # 追加したテーブル・列を反映
npm run db:seed             # デモデータ（予約データは消えるので注意）
npm run dev
```

- パッケージ管理は **npm に統一**（`pnpm` や `yarn` は使わない。ロックファイルは `package-lock.json` だけ）
- プッシュ前の確認（GitHub Actions でも同じものが自動で走る）

```bash
npm run lint        # ESLint
npm run typecheck   # 型チェック
npm test            # 単体テスト（Vitest、DB は使わない）
npm run test:e2e    # 結合テスト（起動中のサーバーと DB に予約を作る。E2E_ALLOW_DB_WRITE=1 が必要）
```

- 管理画面：http://localhost:3000/admin
  - 予約サイトのどのページでも `Ctrl + Alt + A` で開ける（ログインしていなければログイン画面になる）
- デモアカウント（パスワードはどれも `demo1234`）

| メールアドレス | 権限 | 用途 |
|---|---|---|
| demo-admin@halcinema.test | 運営管理者（ADMIN） | すべての画面 |
| demo-staff@halcinema.test | 運営スタッフ（STAFF） | 権限の確認（管理者のみの画面は開けない） |
| demo-a@halcinema.test | 会員 | 管理画面にはログインできない |

- メール（パスワード再設定・お知らせ）は、`SMTP_USER`・`SMTP_PASS`（Gmail）も `RESEND_API_KEY`・`MAIL_FROM`（Resend）も `.env` になければ、送らずにサーバーのログに本文を出す。再設定リンクはログからコピーして開けばよい。

---

## 5. フォルダ構成

```
src/app/admin/
├─ admin.css                  管理画面の共通スタイル（クラス名は adm- で始める）
├─ layout.tsx                 管理画面全体の枠
├─ login/                     01 管理者ログイン
├─ password-reset/            02 パスワード再設定
└─ (console)/                 ログイン後の画面（ヘッダー＋サイドメニュー）
   ├─ layout.tsx              ログインチェック・権限・無操作30分で自動ログアウト
   ├─ page.tsx, Dashboard.tsx 03 ダッシュボード
   ├─ movies/ …               04〜07
   ├─ schedules/ …            08〜10、24
   ├─ screens/ …              11〜12
   ├─ people/ …               13〜14
   ├─ members/ …              15〜16
   ├─ news/ …                 17〜18
   ├─ site-news/ …            25〜26
   ├─ sales/, reservations/   19〜20
   ├─ concessions/            27
   ├─ pricing/                21
   ├─ accounts/ …             22〜23
   └─ audit-logs/             28

src/components/admin/          共通部品（下の表）
src/lib/admin/                 共通処理（下の表）
src/app/uploads/[...path]/     アップロード画像の配信（/uploads/...）
```

---

## 6. 共通部品・共通処理

### 部品（`src/components/admin/`）

| 部品 | 使いどころ |
|---|---|
| `PageHeader` | 全画面の先頭。パンくず・タイトル・右上のボタン |
| `Message` | 画面上部のメッセージ。`<Message id="E0022" />` |
| `FlashMessage` | 遷移後の結果表示。遷移先 URL に `?msg=I0001` を付けると出る（レイアウトに組み込み済み。使えるIDは I0001 / I0002 / I0102 / W0008 / E0010） |
| `useConfirm` | 確認メッセージ（W0007 / W0009 / W0023 など）。`if (await confirm(msg('W0009', '映画'), { danger: true })) …` |
| `Field` | ラベル・必須マーク・エラー表示つきの入力欄の枠 |
| `ImagePicker` | 画像の選択とプレビュー。形式・サイズ違反は `onInvalid` で受け取ってエラーを出す |
| `PasswordInput` | 目のアイコンつきのパスワード欄 |
| `Pager` | ページ番号（検索条件は URL に残す） |
| `useUnsavedGuard` / `CancelLink` | 入力途中の離脱確認（W0007）。使い方は下の「入力途中の離脱確認」 |

#### 入力途中の離脱確認（W0007）

フォームのある画面は、入力したら `setDirty(true)`、保存する前に `setDirty(false)` を呼ぶ。キャンセルは `CancelLink` を使う。サイドメニューとログアウトは共通部品が自動で確認する（画面側の作業は要らない）。

```tsx
const { setDirty } = useUnsavedGuard();
<form onChange={() => setDirty(true)} onSubmit={() => setDirty(false)}>
  …
  <CancelLink href={adminRoutes.movies()}>キャンセル</CancelLink>
</form>
```

- 入力途中でなければ確認は出ず、そのまま移動する。保存して移動するときも出ない（保存前に `setDirty(false)`）。
- `onChange` に載らない入力（人物の選択や画像の選択など）は、変えたところで `setDirty(true)` を呼ぶ。
- サーバーから入力エラーが返ってきて画面に留まるときは、`setDirty(true)` に戻す。
- 画面を離れたら（コンポーネントが消えたら）状態は自動で元に戻る。
- 無操作30分のタイムアウトは確認を出さずにログアウトする。ブラウザの戻る・タブを閉じるは対象外。
- 見本：`movies/MovieForm.tsx`、`people/PersonForm.tsx`

### 処理（`src/lib/admin/`）

| ファイル | 内容 |
|---|---|
| `routes.ts` | 全画面の URL（`adminRoutes.movieDetail(id)` など）とサイドメニュー |
| `messages.ts` | メッセージ一覧（E0001〜W0082）。`msg(id, ...引数)` |
| `session.ts` | 権限チェック。画面は `requireAdminPage({ adminOnly })`、サーバーアクションは `requireAdminAction({ adminOnly })` |
| `validation.ts` | 入力チェック。`validateMovie` / `validatePerson` は作成済み。他の画面のチェックもここに足す |
| `constants.ts` | ジャンル・年齢区分・人物の区分などの選択肢と表示名 |
| `dates.ts` | 日本時間の「今日」「今月」、日付の表示形式 |
| `uploads.ts` | 画像の保存 `saveImage(file, 'movies')` → `/uploads/movies/…` を返す |
| `mailer.ts` | メール送信 `sendMail({ to, subject, text })` |

### CSS クラス（`admin.css`）

ワイヤーフレームの見た目に合わせてある。新しく CSS を書く前に、ここにあるものを使う。

- レイアウト：`adm-form-grid`（3列）、`adm-two-col`、`adm-stack`、`adm-panel`、`adm-card`
- 一覧：`adm-search`、`adm-table-wrap` + `adm-table`、行クリックは `tr.is-link`、`adm-count`、`adm-empty`
- ボタン：`adm-btn`、`adm-btn--primary`、`adm-btn--danger`、`adm-link`、`adm-link--danger`
- 保存ボタンを下に固定：`adm-savebar`（削除は `adm-savebar` の中で左に置く）
- 状態バッジ：`adm-badge--blue`（公開・配信済み）、`--gray`（非公開）、`--lightblue`（下書き）、`--orange`（予約配信）、`--red`（中止・停止）、`--green`

---

## 7. 画面の作り方

ダッシュボード（`(console)/page.tsx`、`Dashboard.tsx`、`actions.ts`）が見本。

1. **`page.tsx`（サーバーコンポーネント）** でデータを読み、`PageHeader` と画面本体を返す。管理者のみの画面は先頭で `await requireAdminPage({ adminOnly: true })`
2. **入力やボタン操作があるところ** は `'use client'` のコンポーネントに分ける
3. **登録・更新・削除** は `actions.ts`（`'use server'`）に書く。先頭で必ず `await requireAdminAction()` を呼ぶ
4. **入力チェックはクライアントとサーバーの両方** で、`validation.ts` の同じ関数を使う
5. **保存後の遷移** は `redirect(`${adminRoutes.movieDetail(id)}?msg=I0001`)` のように結果メッセージを付ける
6. **BigInt に注意**：DB の id は BigInt。クライアントに渡すときは `id.toString()` にする（そのまま渡すとエラー）
7. **日付は日本時間**：「今日」「今月」は `dates.ts` の関数を使う。サーバーは UTC で動くことがある

```tsx
// 例：(console)/movies/[id]/page.tsx の骨組み
import { notFound } from 'next/navigation';
import PageHeader from '@/components/admin/PageHeader';
import { prisma } from '@/lib/prisma';
import { adminRoutes } from '@/lib/admin/routes';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const movie = await prisma.movie.findUnique({ where: { id: BigInt(id) } });
  if (!movie) notFound();
  return (
    <>
      <PageHeader title="映画詳細" crumbs={[{ label: '映画管理', href: adminRoutes.movies() }, { label: movie.titleJa }]} />
      {/* … */}
    </>
  );
}
```

---

## 8. 画面設計書の項目と DB の対応（土台で追加したもの）

| 画面設計書の項目 | テーブル.列 |
|---|---|
| 運営スタッフ権限 | users.role = `STAFF`（運営管理者は `ADMIN`、会員は `MEMBER`） |
| ログインのロック（5回失敗で15分） | users.failed_login_count, locked_until |
| 最終ログイン日時 | users.last_login_at（予約サイトのログインでも記録する） |
| 会員・アカウントの利用状態、停止理由 | users.status（`ACTIVE` / `SUSPENDED`）, suspended_reason, suspended_at |
| パスワード再設定 | password_reset_tokens |
| 映画のジャンル（複数）・年齢区分・予告編URL | movies.genres, age_rating, trailer_url（movies.genre は代表ジャンル＝genres の先頭を入れる） |
| 映画の公開状態 | movies.is_active（新規登録の初期値は非公開＝false） |
| 人物のふりがな・紹介文 | creators.name_kana, profile（区分は creators.role：`DIRECTOR` / `ACTOR` / `BOTH`） |
| 推し登録 | user_favorites |
| 上映の中止 | screenings.status = `CANCELLED`, cancelled_at |
| スクリーンの状態 | screens.status（`ACTIVE` / `SUSPENDED`） |
| 視点プレビュー | screen_preview_areas |
| 会員向けお知らせ | member_announcements（配信時に user_notifications を作り、announcement_id でひも付ける） |
| 料金設定 | price_settings（id = 1 の1行だけ） |
| 座席交換の追加料金・キャッシュバック（実績） | seat_move_requests.fee, cashback_amount |

---

## 9. 決まっていること（設計書と実装の違い）

土台を作る途中で見つかった、画面設計書と既存の予約サイトの食い違いは、次のとおり決めた。設計書は更新せず、違いは Issue「設計書との差分一覧」（#16）に残してある。

| 項目 | 決めたこと |
|---|---|
| スクリーンの座席数 | 設計書とシアター紹介の座席表に合わせる。Starry 200 席（10列×20席）×3／Abyss 120 席（10列×12席）×2／Cyber 70 席（7列×10席）×3（合計1,050席）。並びは `prisma/seatLayouts.js`。座席の少ない古い DB は `npm run db:sync-seats` で足りない席を足す（予約は消さない） |
| 料金設定の反映 | 新しい予約の料金計算に使う。劇場の基本料金は「一般」の料金とし、ほかの券種は一般との差額を保つ（例：基本料金2000円なら大学生等1800円）。座席交換の追加料金・キャッシュバックは、リクエストを送った時点の値を記録する。初期値は学校指定の料金と同じ |
| お知らせの予約配信 | 自動では動かさない。配信時刻を過ぎたあと、**最初に管理画面（ダッシュボード・お知らせ一覧・お知らせ編集）が開かれたとき** に配信する。二重配信は防ぐ |
| お知らせの種類 | 2つある。「会員への配信」（member_announcements）は会員のマイページの通知とメールに届ける。「サイトのお知らせ」（news、`/admin/site-news`。画面 25・26）は予約サイトの「お知らせ」ページとサイト上部のバナーに載せる。公開日時を先にすると、その時刻を過ぎてから出る（5分以内）。下書きは出ない。バナーに出すのは1件だけ。`npm run db:sync-news` は `news.json` のお知らせの取り込み用（同じタイトルがあれば入れない） |
| 画像の保存先 | サーバーの `uploads/` のまま。Vercel などファイルが残らない環境に置くときは、保存先の切り替えが必要 |
| 公開状態 | 非公開の映画は `/reserve` に出ない。予約済みの予約は有効なまま |
| 上映の自動編成 | 今日から7日分（管理画面のボタンでは2週間分）のうち、枠が1件もないスクリーンにだけ組む。映画の上映シアター・公開日・上映終了日・上映時間から、10:00〜24:00 に入れ替え15分をあけて詰め、公開直後の作品ほど多く組む。中止した枠も「ある」と数え、停止中のスクリーンには組まない。上映シアターが未設定の映画は組まない |
| 並べ替えモード | シアターごとの1日のタイムライン。ドラッグ（またはキーボードの矢印キー）で時刻を5分刻み・スクリーンを同じシアター内で変え、作品一覧から上映を追加する。保存はまとめて行い、サーバーで重なり（入れ替え15分を含む）・予約の有無・上映シアター・公開日を確かめ直す。1件でも問題があれば何も保存しない。過去の日付は閲覧のみ |
| 作品の公開状態（予約サイト） | 作品一覧・詳細・トップ・シアター紹介・検索は DB の作品（公開中のもの）を表示し、公開日で「上映中」「近日公開」を自動で切り替える。管理画面で作品・人物を保存するとすぐ反映される（それ以外は5分ごとに読み直す）。`npm run db:sync-movies` は `movies.json` の作品の取り込み用（追加と空の項目の補充だけ） |

通しテストの結果は [admin-test.md](./admin-test.md)、最終確認の手順は [admin-demo.md](./admin-demo.md)。

---

## 10. 最終確認（12/15）までのチェック

- 「画面遷移図.xlsx」の **遷移一覧シート（46件）** を上から順に操作して、すべて想定どおりに遷移すること
- 各画面の **項目チェックシート** のメッセージがすべて出ること
- 運営スタッフでログインして、管理者のみの画面がメニューに出ず、URL を直接開くとダッシュボードで E0010 が出ること
- 予約サイト（`/`）の表示と予約が今までどおり動くこと
