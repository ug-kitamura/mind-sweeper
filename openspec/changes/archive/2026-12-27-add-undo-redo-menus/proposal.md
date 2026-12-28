## Why

「元に戻す」「やり直す」は、今はキー（`Ctrl+Z`、`Ctrl+Shift+Z`、`Ctrl+Y`）でしか使えない。スマホとタブレットにはそのキーが無く、うっかり変えてしまったときに戻す手段が無い。PC でも、キーを知らない人はメニューから探す。

作者と決めた形（2026-12-27）:

- undo / redo は特定のノードへの操作ではないので、ノードの右クリックメニューには入れない
- PC は、背景の右クリックに「マップ全体の操作」のメニューを新しく作り、そこに入れる
- スマホとタブレットは、マップの左下に 2 つのボタンをいつも出す
- PC のヘッダー（ボタンが 7 個ある）には足さない。ペインの「…」メニューには、どの端末でも入れる

## What Changes

- **背景の右クリックメニュー**（新しい）: マップの背景を右クリックすると、元に戻す、やり直す、検索、プレゼンモードを開始、すべて展開、すべて折りたたむ、全体を表示、Markdown として開く、のメニューが出る（ヘッダーのボタンの順）。戻す物・やり直す物が無いときは、その行を薄く（選べなく）する。プレゼン中は今までどおり何も出ない。
- **スマホとタブレットのボタン**（新しい）: マップの左下に「元に戻す」「やり直す」の 2 つのボタンをいつも出す。戻す物が無い間は薄い色で、変更が入ると色が付く。プレゼン中は出さない。PC には出さない。
- **ペインの「…」メニュー**: 「元に戻す」「やり直す」を、どの端末でも足す。
- **新しいノードの名前を打っている途中の「元に戻す」**: ボタンから押せるようになるので、決まりを足す。打っている途中の新しいノードだけを取り消し、その前の変更までは戻さない。
- ノードの右クリックメニュー、ヘッダーのボタン、キーの動きは変えない。

この変更に入れない物:

- 指で変えた直後に、右下の知らせに「元に戻す」を出すこと（`docs/backlog.md` に書く）
- PC にもボタンを出すこと（使ってみて欲しくなったら、ヘッダーではなく同じ左下に出す）
- README の「スマホ・タブレットで使う」の節（0.2.0 の直前に、スマホ対応の変更とまとめて書く）

## Capabilities

### New Capabilities

（なし）

### Modified Capabilities

- `pointer-operations`: 背景の右クリックメニューを足す。
- `obsidian-integration`: ペインのメニューの「元に戻す」「やり直す」、スマホとタブレットの 2 つのボタンを足す。

## Impact

- スマホ対応の最初の段（`add-touch-viewing`、PR 42）で入った端末の種類（`Device`、`MapHost.device`）を使う。その仕様「Menu of the map on a phone」のシナリオ「The menu on desktop」（マップの項目は Open as Markdown だけ）を、この変更に合わせて直す
- `src/editor/history.ts`、`src/editor/state.ts`、`src/editor/input-rules.ts`（戻せるか・やり直せるか、打っている途中の扱い、`mapMenu`）
- `src/ui/parts/history-buttons.ts`（新しい部品）、`src/ui/mind-map.ts`、`src/ui/ports.ts`、`src/ui/icon-svg.ts`、`src/ui/parts/pointer.ts`
- `src/obsidian/menus.ts`、`src/obsidian/view.ts`
- `styles.css`
- `test/editor.test.ts`、`test/e2e.cjs`、`test/harness.ts`、`test/obsidian-mock.ts`
- `README.md`、`README.ja.md`、`docs/design-notes.md`、`docs/verification.md`、`docs/backlog.md`
- 文言は既にある `undo`「元に戻す」、`redo`「やり直す」を使う。配る物の依存は増えない（線画は今も使っている lucide の物）
