# ゼンレスゾーンゼロ 自動ディスクセットツール

手持ちのディスクを登録し、条件に合う最良の6枚を提案するWebツールです。

- 画面: React + Vite(TypeScript)
- ログインと保存先: Neon(Neon Auth + Data API)

## 初回の準備

Neonの画面の表記は変わることがあります。

### 1. Neonのプロジェクトを作る

[Neon](https://console.neon.tech) にログインし、新しいプロジェクトを作ります。
Postgresは18以下、クラウドはAWSを選びます(19とAzureでは、使う機能が未対応です)。

### 2. Data APIとログイン機能を有効にする

「Postgres database」→「Data API」を開き、「Use Neon Auth」にチェックを入れて「Enable Data API」を押します。

### 3. テーブルを作る

「SQL Editor」を開き、`db/create_discs.sql` の中身をすべて貼り付けて1回だけ実行します。
**必ず手順2のあとに実行してください。**

実行したら「Data API」の画面に戻り、「Refresh schema cache」を押します。押さないと、作ったテーブルが見つからずエラーになります。

### 4. 接続設定を書く

`.env.example` を `.env.local` という名前でコピーし、2つのURLを書き換えます。

| 項目 | Neonでの場所 |
|---|---|
| `VITE_NEON_DATA_API_URL` | 「Data API」の画面の「API URL」 |
| `VITE_NEON_AUTH_URL` | 「Auth」の設定画面のURL |

**`postgresql://` で始まる接続文字列は書かないでください。** データベースのパスワードが入っています。
`VITE_` で始まる値は、公開した画面から誰でも見られます。誤って書いた場合は、起動とビルドが止まります。
2つのURLは見られても問題ありません。データはログインと行単位の権限で守られます。

### 5. 起動する

```powershell
npm install
```

```powershell
npm run dev
```

表示されたURL(通常は http://localhost:5173 )を開き、「初めての方は新規登録」から登録します。

## Webに公開する(Cloudflare)

`main` ブランチに送ると、Cloudflareがテストとビルドをして自動で公開します。公開の設定は `wrangler.jsonc` にあります。

最初に1回だけ、次の設定をします。画面の表記は変わることがあります。

1. [Cloudflare](https://dash.cloudflare.com) の「Workers & Pages」で、GitHubのこのリポジトリを取り込む
2. ビルドの設定を次のようにする

   | 項目 | 値 |
   |---|---|
   | Build command | `npm test && npm run build` |
   | Deploy command | `npx wrangler deploy` |

3. ビルド用の変数に、`.env.local` と同じ2つの値を同じ名前で登録する
4. Neonの「Auth」→「Configuration」→「Domains」に、公開先のURLを追加する(末尾の `/` は付けない)

手順4をしないと、公開先ではログインできません。

## コマンド

| コマンド | 内容 |
|---|---|
| `npm run dev` | 開発用に起動する |
| `npm test` | 自動セットの計算をテストする |
| `npm run build` | 公開用のファイルを `dist` に作る |

## データの扱い

- 同じメールアドレスでログインすれば、PCとスマホで同じディスクを使えます。
- 他の利用者のディスクは、見ることも消すこともできません。
- パスワードを忘れたときの再設定画面は、まだありません。

## ファイル構成

| 場所 | 内容 |
|---|---|
| `src/data/master.ts` | ディスク名、ステータス、数値 |
| `src/lib/optimize.ts` | 自動セットの計算 |
| `src/lib/readDisc.ts` / `discText.ts` | ディスクの画像の読み取り(ブラウザの中で処理し、画像は送信しない) |
| `src/lib/neon.ts` / `auth.ts` | Neonとの接続、ログイン |
| `src/lib/discs.ts` / `useDiscs.ts` | ディスクの読み書き |
| `src/components/` | ログイン画面、3つのタブ、共通の部品 |
| `db/create_discs.sql` | テーブルと権限を作るSQL |
| `db/add_pen_ratio.sql` | 作成済みのテーブルに「貫通率」を追加するSQL(新しく作る場合は不要) |
| `mock/index.html` | 画面構成を決めたときのサンプル |

メインステータスやサブステータスの種類を変えるときは、`master.ts` とデータベースの制約の両方を直してください。
ディスク名の追加は `master.ts` だけで済みます。
