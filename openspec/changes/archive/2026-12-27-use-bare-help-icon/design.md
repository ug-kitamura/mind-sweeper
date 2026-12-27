## Context

- ヘルプのボタンは、マップのビューが `addAction` で足している（`obsidian/view.ts`）。絵は Obsidian が持つ lucide の絵を名前で呼ぶ。丸付きの「？」は lucide が名前を変えてきた（`help-circle` → `circle-help` → `circle-question-mark`）ので、`helpIcon` が `getIcon` で今の Obsidian にある名前を探している。
- 丸なしの `question-mark` は lucide に新しく入った絵で、古い Obsidian は持っていない（lucide 0.446.0 には無い。1.96.0 にはある。`lucide-static` で確かめた）。プラグインの `minAppVersion` は 1.8.7。
- ノードの ❓ の絵（`domain/icons.ts` の `question`）は、lucide `question-mark` と同じ形。

## Goals / Non-Goals

- Goals: 「？」が大きく、ひと目でヘルプと分かる。ノードの ❗ ❓ と見た目の流儀がそろう。どの版の Obsidian でも同じ絵。
- Non-Goals: ボタンの場所、名前、働きを変えること。ほかのヘッダーのボタンの絵を変えること。

## Decisions

1. **絵は丸なしの「？」（lucide `question-mark` の形）。** 作者の決定（2026-12-27）。
2. **プラグインが自分の絵として登録する（`addIcon`、id は `mind-sweeper-help-icon`）。Obsidian の絵の名前は呼ばない。** 古い Obsidian は `question-mark` を持たないので、名前で呼ぶと、版によって丸付きに戻る（か、絵が出ない）。自分の絵なら、どの版でも同じ。名前を探す `helpIcon` も要らなくなる。プラグインを無効にするときは `removeIcon` で片付ける。
3. **絵の中身は、ノードの ❓ の絵（`domain/icons.ts`）をそのまま使う。** 同じ形を 2 か所に書かない。`obsidian` の層は `domain` を読める（向きは決まりどおり）。
4. **`addIcon` の絵は 100×100 の枠に描く決まりなので、24×24 の線画を `<g transform="scale(100/24)">` で包む。** 線の色、端の丸みは `<g>` に書く。線の太さは書かず、Obsidian の `.svg-icon` の決まり（`--icon-stroke`）を受け継ぐ。こうすると、隣の lucide の絵と同じ太さになり、テーマが太さを変えても一緒に変わる。
5. **絵の id は、`styles.css` が使うクラスと同じ名前にしない。** Obsidian は、登録した絵の id を、描いた `<svg>` のクラスにも付ける。はじめの id `mind-sweeper-help` は、表のまわりの薄い背景のクラスと同じで（`position: fixed`）、「？」がボタンの中でなくウィンドウの隅に描かれ、ボタンが空に見えた（作者が実物で見つけた、2026-12-27）。テストの代用品も、登録した絵を Obsidian と同じ形で描くようにして、絵がボタンの中に収まることを操作テストで見る。
6. **ノードの ❓ と同じ形になるのは、そのままにする。** 置き場所が違う（ヘッダーとパネル）ので紛れにくい、とコーディネーターが作者に伝え、作者はそのうえで決めた。

## Risks / Trade-offs

- 自分で登録した絵の大きさと線の太さが、隣のボタンとそろって見えるかは、実物の Obsidian でしか分からない。`docs/verification.md` に足して確かめる。
- lucide がこの絵の形を変えても、ついていかない（ノードの絵と同じ扱い）。
