## ADDED Requirements

### Requirement: アドレスの文字のリンク
ノードの文字の中の、`http://` `https://` `mailto:` で始まる文字は、マップの上でリンクとして見せ、クリックで開けるようにする MUST（既定のブラウザやメールのアプリで開く）。ファイルの文字は書き換えない MUST。編集中の入力欄には、元の文字をそのまま見せる MUST。対象は、見出し・バレット・番号・文と、表・引用 MUST。コードブロックと、行内のコード（`` `…` ``）の中は、リンクにしない MUST。すでにリンクとして書いてある物（`[文字](先)`、`<…>`、`[[…]]`）は、そのまま MUST。アドレスは、空白か日本語の文字の手前で終わり、末尾の句読点（`.` `,` など）と、対になっていない閉じ括弧は含めない MUST。リンクのクリックでは、ノードの開閉も編集も起きない MUST。

#### Scenario: URL
- **WHEN** `- 詳しくは https://example.com/a を見る` のノードを表示する
- **THEN** `https://example.com/a` がリンクとして見え、ファイルのその行は変わらない

#### Scenario: メール
- **WHEN** `- 連絡は mailto:taro@example.com まで` のノードを表示する
- **THEN** `mailto:taro@example.com` がリンクとして見える

#### Scenario: 日本語が続く
- **WHEN** `- https://example.com/aを見る。` のノードを表示する
- **THEN** リンクになるのは `https://example.com/a` だけ

#### Scenario: 行内のコード
- **WHEN** `` - `https://example.com` と書く `` のノードを表示する
- **THEN** リンクにならず、コードのまま見える

#### Scenario: 編集に入る
- **WHEN** `- 詳しくは https://example.com/a を見る` のノードを選んで `F2` を押す
- **THEN** 入力欄は `- 詳しくは https://example.com/a を見る` のまま
