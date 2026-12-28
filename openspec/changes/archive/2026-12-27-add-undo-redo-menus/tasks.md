## 1. エディタ（editor）

- [x] 1.1 `editor/history.ts`: `canUndo`、`canRedo`、記録の数
- [x] 1.2 `editor/state.ts`: `canUndo`、`canRedo`。`undo()` は、打っている途中の新しいノードを捨てただけなら、そこで止める
- [x] 1.3 `editor/input-rules.ts`: `mapMenu: "commit"`
- [x] 1.4 単体テスト: 戻せるか・やり直せるか（開いた直後、変更のあと、undo のあと、見るだけのモード、draft）、draft の途中の undo（空のまま、名前あり）

## 2. 背景の右クリックメニュー

- [x] 2.1 `ui/ports.ts`: `MenuPort.showMapMenu`
- [x] 2.2 `ui/parts/pointer.ts`: 背景の右クリックで、入力を確定してメニューを出す。選択は変えない
- [x] 2.3 `ui/mind-map.ts`: `canUndo`、`canRedo`、`undo()`、`redo()`
- [x] 2.4 `obsidian/menus.ts`、`obsidian/view.ts`: `showMapMenu`（8 項目、戻す物が無い行は選べない）

## 3. スマホとタブレットのボタン

- [x] 3.1 `ui/icon-svg.ts`: `undo`、`redo` の線画
- [x] 3.2 `ui/parts/history-buttons.ts`（新しい部品）、`ui/ports.ts`、`ui/mind-map.ts`: 左下の 2 つのボタン。エディタの知らせで薄い・濃いを直す
- [x] 3.3 `styles.css`: 置き場所、大きさ、薄い色、プレゼン中は隠す

## 4. ペインのメニュー

- [x] 4.1 `obsidian/view.ts`: `onPaneMenu` に「元に戻す」「やり直す」（どの端末でも）
- [x] 4.2 仕様 `obsidian-integration` の「Menu of the map on a phone」のシナリオ「The menu on desktop」を直す（MODIFIED）

## 5. テスト（操作）

- [x] 5.1 背景の右クリック: 項目と並び、開いた直後は 2 行とも選べない、削除のあと「元に戻す」で戻り「やり直す」でまた消える、選択が変わらない、ほかの項目の働き、プレゼン中は出ない、ノードのメニューに 2 行が無い
- [x] 5.2 ボタン: スマホとタブレットで左下にある、PC には無い、開いた直後は薄い、変更で色が付く、押すと戻る・やり直す、押してもマップが動かず選択が変わらない、プレゼン中は見えない
- [x] 5.3 ペインのメニュー: PC・タブレット・スマホで 2 行がある、働く、戻す物が無いと選べない

## 6. 文書と確かめ

- [x] 6.1 `README.md`、`README.ja.md`: 背景の右クリックと「…」メニュー
- [x] 6.2 `docs/design-notes.md`、`docs/verification.md`、`docs/backlog.md`
- [x] 6.3 `npm run lint`、`npm run build`、`npm run check:structure`、`npm run check:privacy`、`npm run test:unit`、`npm run test:e2e`
- [x] 6.4 `openspec validate add-undo-redo-menus --strict`
- [x] 6.5 作者の確かめのあと、archive（2026-12-27: 作者が PC で確かめた。iPhone のボタンの置き場所は別の変更で見直す。iPad は `docs/verification.md` の 32 番に残す）
- [x] 6.6 背景のメニューの並びをヘッダーのボタンの順にそろえる（作者、2026-12-27 20:38。archive の直後、マージの前に、コード・仕様・テスト・文書を同じ PR で直した）
