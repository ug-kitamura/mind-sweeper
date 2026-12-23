## ADDED Requirements

### Requirement: 検索のキー
`Ctrl+F` は検索の欄を出す MUST。検索の欄が出ているとき、`F3` は次の一致へ、`Shift+F3` は前の一致へ飛び、マップの上の `Esc` は検索の欄を閉じる MUST（複数のノードを選んでいるときの `Esc` は、先に選択を 1 つに戻す）。Obsidian の同じキーの割り当てより優先する MUST。macOS では `Cmd+F`。

#### Scenario: Ctrl+F
- **WHEN** マップでノードを選んで `Ctrl+F` を押す
- **THEN** Obsidian の検索ではなく、マップの検索の欄が出る

#### Scenario: マップの上で F3
- **WHEN** 検索で 1 つ目の一致へ飛んだあと、マップをクリックしてから `F3` を押す
- **THEN** 次の一致へ飛ぶ
