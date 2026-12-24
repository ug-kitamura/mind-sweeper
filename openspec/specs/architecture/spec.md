# architecture Specification

## Purpose

ソースの構成の決まり（層と依存の向き、外の物に触れる場所、ファイルの大きさ、ノートを変える道、キーの表、名前）を定め、自動の確かめで保つ。機能を足し続けても、どこに何を書くかが崩れないようにする。

## Requirements

### Requirement: 4 つの層に分ける
`src/` のソースは、4 つの層のフォルダに分けて置く MUST: `domain`（Markdown と木の決まり）、`editor`（開いているノートの状態と、それを変える命令）、`ui`（画面と操作）、`obsidian`（Obsidian とのつなぎ）。層の外に置けるのは、ビルドの入り口の `src/main.ts` だけにする MUST。

#### Scenario: 層の外にファイルを置く
- **WHEN** `src/` の直下に、`main.ts` 以外のソースを足して PR を出す
- **THEN** 構成の確かめが失敗し、そのファイルの名前が出る

### Requirement: 依存は上から下へだけ
import の向きは、`obsidian` → `ui` → `editor` → `domain` だけにする MUST。下の層は、上の層を読まない MUST（同じ層の中を読むこと、下の層を飛ばして読むことは、よい）。型だけの import も、この向きに従う MUST。値の import が輪になってはならない MUST。

#### Scenario: 下の層から上の層を読む
- **WHEN** `domain` のファイルから `ui` のファイルを import して PR を出す
- **THEN** 構成の確かめが失敗し、ファイルの名前、行、合わない決まりが出る

#### Scenario: import の輪
- **WHEN** 同じ層の 2 つのファイルが、互いに値を import し合う
- **THEN** 構成の確かめが失敗し、輪になっているファイルの並びが出る

### Requirement: 画面の部品は互いを読まない
`ui` の層のうち、マップの状態を持つ部品は `src/ui/parts/` に置く MUST。部品は、ほかの部品と、部品をつなぐまとめ役（`src/ui/mind-map.ts`）を import しない MUST（型だけの import も含む）。部品どうしのやりとりは、まとめ役が渡す窓口（`src/ui/ports.ts` の型）を通す MUST。部品を作ってつなぐのは、まとめ役だけにする MUST。

#### Scenario: 部品から、ほかの部品を読む
- **WHEN** `src/ui/parts/` のファイルから、`src/ui/parts/` の別のファイルを import して PR を出す
- **THEN** 構成の確かめが失敗し、ファイルの名前、行、合わない決まりが出る

#### Scenario: 部品を単独で読む
- **WHEN** 部品のファイルを 1 つ開く
- **THEN** 冒頭に、その部品が使う相手と、その中の使う口だけが書いてあり、ほかの部品のファイルを開かずに、何に頼っているかが分かる

### Requirement: 外の物に触れる場所を限る
`obsidian` と `electron` を import できるのは、`obsidian` の層だけにする MUST。配る物に入れる外のライブラリを import できるのは、`ui` の層だけにする MUST。`domain` と `editor` の層は、画面の物（DOM）を使わない MUST。これは、DOM の型を読み込まない型検査で確かめる MUST。

#### Scenario: 画面の層で Obsidian を読む
- **WHEN** `ui` のファイルで `obsidian` を import して PR を出す
- **THEN** 構成の確かめが失敗する

#### Scenario: 状態の層で DOM を使う
- **WHEN** `editor` のファイルに `document` を使うコードを書く
- **THEN** `npm run build` の型検査が失敗する

### Requirement: ファイルの大きさ
`src/` の TypeScript のファイルは、1 つ 500 行までにする MUST。`styles.css` とテストのファイルは、この上限の対象にしない MUST（Obsidian のプラグインは、見た目を 1 つの `styles.css` で配るため）。

#### Scenario: 500 行を超えた
- **WHEN** `src/` のファイルが 501 行になる変更で PR を出す
- **THEN** 構成の確かめが失敗し、ファイルの名前と行数が出る

### Requirement: ノートを変える道は 1 つ
ノートの中身（木）、選択、折りたたみ、元に戻す記録を変えるのは、`editor` の層の命令だけにする MUST。`ui` と `obsidian` の層は、木を直接書き換えない MUST（木を変える関数を import できず、木は読み取り専用の形で受け取る）。命令は、いつも同じ順で進む MUST: 見るだけのモード（プレゼン中）なら断る、木を変える、Markdown と合わせる、元に戻す記録を取る、知らせる。

#### Scenario: 画面の層から木を直接書き換える
- **WHEN** `ui` のファイルに、ノードの文字を直接書き換えるコードを書く
- **THEN** `npm run build` の型検査が失敗する

#### Scenario: 見るだけのモード
- **WHEN** プレゼン中に、キー、マウス、貼り付け、ファイルのドロップ、メニューのどれかから、ノートを変える操作をする
- **THEN** どの入り口から来ても同じ 1 か所で断られ、ファイルは変わらない

#### Scenario: 1 回の操作は 1 回で戻る
- **WHEN** ノートを変える操作を 1 回して、「元に戻す」を 1 回する
- **THEN** ノートの中身と選択が、操作の前に戻る

### Requirement: キーの表は 1 つ
マップが受け取るキーと、モード（ふつう、プレゼン中）ごとの働きは、1 つの表に書く MUST。Obsidian のホットキーより優先させるためのキーの登録は、その表から作る MUST（手で別の一覧を持たない）。

#### Scenario: キーを足す
- **WHEN** 表に新しいキーを 1 行足す
- **THEN** そのキーは、Obsidian への登録にも入り、Obsidian の同じキーのホットキーより優先される

#### Scenario: プレゼン中に止めるキー
- **WHEN** プレゼン中の働きを、表で「止めるだけ」にしたキーを押す
- **THEN** 何も起きず、Obsidian の同じキーのホットキーも働かない

### Requirement: 決まりは画面なしで試せる
`domain` と `editor` の層の決まり（Markdown の読み書き、木の操作、種類の決まり、移動先の計算、選択、検索の一致、入力の確定、元に戻す）は、ブラウザも Obsidian も使わない単体テスト（`npm run test:unit`）で確かめられる MUST。これらの決まりを足す・変える変更では、同じ変更の中で単体テストを足す MUST。

#### Scenario: 命令を試す
- **WHEN** `npm run test:unit` を流す
- **THEN** ブラウザを立ち上げずに、`editor` の命令（足す、消す、動かす、貼る、元に戻す）のあとの Markdown と選択が確かめられる

### Requirement: 構成の確かめを自動で流す
層の置き場所、依存の向き、外の物に触れる場所、木を変える関数を読める場所、画面の部品どうしの import、ファイルの大きさを、`npm run check:structure` で確かめられる MUST。PR と main への push のたびに GitHub Actions で流し、合わない所が 1 つでもあれば、ワークフローを失敗にする MUST。リリースのタグでも流し、失敗したらリリースを作らない MUST。失敗のときは、どのファイルの、どの行が、どの決まりに合わないかを出す MUST。例外にするファイルの一覧を持たない MUST。

#### Scenario: すべて合っている
- **WHEN** main のコードで `npm run check:structure` を流す
- **THEN** 成功で終わる

#### Scenario: 合わない PR
- **WHEN** 決まりに合わない import を足して PR を出す
- **THEN** GitHub Actions のワークフローが失敗する

#### Scenario: タグ
- **WHEN** 構成の確かめに失敗するコードに、リリースのタグを付ける
- **THEN** ワークフローが失敗し、リリースはできない

### Requirement: 名前の接頭辞
このプラグインが付ける CSS のクラスと変数は、`mind-sweeper-` で始める MUST（状態を表す `is-` `has-` のクラスを除く）。前の名前の接頭辞 `hmm-` は使わない MUST。`hmm-` が `src/` と `styles.css` に残っていないことを、構成の確かめで見る MUST。

#### Scenario: 前の接頭辞を使う
- **WHEN** `hmm-` で始まるクラスをソースか `styles.css` に足して PR を出す
- **THEN** 構成の確かめが失敗する

### Requirement: 構成を文書に書く
層の役割と、仕様（機能）ごとに受け持つファイルの対応を、`docs/design-notes.md` の「ソースの構成」に書く MUST。ファイルを足す・移す・分ける変更では、同じ変更の中でこの節を直す MUST。

#### Scenario: 直す所を探す
- **WHEN** 検索の決まりを直したい人が「ソースの構成」を読む
- **THEN** 検索の一致の決まり、検索の欄、キーの受け持ちのファイルが、ソースを探し回らずに分かる
