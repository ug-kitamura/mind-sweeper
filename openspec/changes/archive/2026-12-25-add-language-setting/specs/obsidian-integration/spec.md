## MODIFIED Requirements

### Requirement: 文言の言語
メニュー、ボタン、コマンド、設定、通知の文言の言語は、設定「言語」で選べる MUST。選べるのは「Obsidian に合わせる」「English」「日本語」の 3 つで、既定は「Obsidian に合わせる」 MUST。「Obsidian に合わせる」では、Obsidian の言語が日本語のときは日本語、それ以外のときは英語で出す MUST。「English」「日本語」では、Obsidian の言語にかかわらず、その言語で出す MUST。選択肢の「English」「日本語」は、どの言語のときも、その言語の名前のまま出す MUST。設定を変えると、設定の画面、メニュー、右下のメッセージ、新しく開くマップは、すぐに選んだ言語になる MUST。コマンドの名前、リボンのボタン、すでに開いているマップのボタンは、Obsidian を読み込み直したあとに変わればよく、そのことを設定の説明に書く MUST。`data.json` に言語の設定が無いとき、知らない値のときは、「Obsidian に合わせる」として扱う MUST。

#### Scenario: 英語
- **WHEN** Obsidian の言語を英語にし、設定「言語」は既定のままでマップを開き、ノードを右クリックする
- **THEN** メニューの項目が英語で出る

#### Scenario: Obsidian は日本語、設定は English
- **WHEN** Obsidian の言語が日本語のとき、設定「言語」を「English」にして、ノードを右クリックする
- **THEN** メニューの項目が英語で出る

#### Scenario: Obsidian は英語、設定は日本語
- **WHEN** Obsidian の言語が英語のとき、設定「言語」を「日本語」にして、ノードを右クリックする
- **THEN** メニューの項目が日本語で出る

#### Scenario: 前の版の data.json
- **WHEN** 言語の設定が無い `data.json` を持つ保管庫で、プラグインを読み込む
- **THEN** 文言は Obsidian の言語に合わせて出る
