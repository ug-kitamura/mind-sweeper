import { strict as assert } from "node:assert";
import { matchHeading, normalizeBlock, normalizeTitle, parseMarkdown, serializeMarkdown } from "../src/core/markdown";
import { MAX_LEVEL, MapDoc, MapNode, NodeKind, isBlock, levelOf, sameTree, walk } from "../src/core/model";
import { changeKind, insertChild, insertSibling, moveNode, nextKind, removeNode, reorder, settle } from "../src/core/ops";

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
  } catch (e) {
    console.error("FAIL: " + name);
    throw e;
  }
}

const SHORT: Record<NodeKind, string> = {
  heading: "H",
  bullet: "-",
  ordered: "N",
  text: "T",
  code: "C",
  quote: "Q",
  table: "B",
};
const label = (c: MapNode) => (c.kind === "ordered" ? String(c.number) + c.marker : SHORT[c.kind]);
const outline = (n: MapNode, depth = 0): string =>
  n.children
    .map((c) => "  ".repeat(depth) + label(c) + " " + c.text.split("\n")[0] + "\n" + outline(c, depth + 1))
    .join("");
const find = (doc: MapDoc, text: string): MapNode => {
  let hit: MapNode | null = null;
  walk(doc.root, (n) => {
    if (!hit && n.parent && n.text.split("\n")[0] === text) hit = n;
  });
  assert.ok(hit, "ノードが見つからない: " + text);
  return hit!;
};
/** 操作のあとに通す。書き出して読み直した木が、操作後の木と同じであることも確かめる。 */
const commit = (doc: MapDoc): MapDoc => {
  const text = serializeMarkdown(doc);
  const next = settle(doc);
  assert.ok(sameTree(doc.root, next.root), "読み直すと木が変わる:\n" + text + "\n---\n" + outline(doc.root) + "---\n" + outline(next.root));
  assert.equal(serializeMarkdown(next), text);
  return next;
};
const fill = (node: MapNode | null, text: string): MapNode => {
  assert.ok(node);
  node!.text = text;
  return node!;
};

test("見出しの判定", () => {
  assert.deepEqual(matchHeading("# A"), { level: 1, title: "A" });
  assert.deepEqual(matchHeading("###### 深い"), { level: 6, title: "深い" });
  assert.equal(matchHeading("####### 7 個"), null);
  assert.equal(matchHeading("#タグ"), null);
  assert.equal(matchHeading("    # コード"), null);
  assert.equal(matchHeading("- # リスト内"), null);
  assert.deepEqual(matchHeading("## 閉じ記号 ##"), { level: 2, title: "閉じ記号" });
  assert.deepEqual(matchHeading("## C#"), { level: 2, title: "C#" });
  assert.deepEqual(matchHeading("## #tag で始まる"), { level: 2, title: "#tag で始まる" });
  assert.deepEqual(matchHeading("##"), { level: 2, title: "" });
  assert.equal(normalizeTitle("  改行\n入り  "), "改行 入り");
  assert.equal(normalizeTitle("末尾 ##"), "末尾");
  assert.equal(normalizeTitle("末尾 ##", "bullet"), "末尾 ##");
  assert.equal(normalizeBlock("\n\n| a |\n| - |  \n\n"), "| a |\n| - |");
});

const SAMPLE = `---
tags: [a, b]
---

前書きの段落。
2 行目。

# プロジェクト

## 目的

- コスト削減
- 品質向上
  - 入れ子
    続きの文

## 課題
### 技術面
1. 既存システムとの連携
2. 性能

\`\`\`sh
# これはコメントで、見出しではない
- これも項目ではない
\`\`\`

| 列 A | 列 B |
| --- | --- |
| 1 | 2 |

> 引用の 1 行目
> 引用の 2 行目

#### 飛び階層の下
本文

## まとめ ##
`;

test("構造の読み取り", () => {
  const doc = parseMarkdown(SAMPLE, "sample");
  assert.equal(
    outline(doc.root),
    [
      "T 前書きの段落。",
      "T 2 行目。",
      "H プロジェクト",
      "  H 目的",
      "    - コスト削減",
      "    - 品質向上",
      "      - 入れ子",
      "        T 続きの文",
      "  H 課題",
      "    H 技術面",
      "      1. 既存システムとの連携",
      "      2. 性能",
      "      C ```sh",
      "      B | 列 A | 列 B |",
      "      Q > 引用の 1 行目",
      "      H 飛び階層の下",
      "        T 本文",
      "  H まとめ",
      "",
    ].join("\n"),
  );
  assert.equal(doc.frontMatter.length, 3);
  assert.equal(find(doc, "```sh").text, "```sh\n# これはコメントで、見出しではない\n- これも項目ではない\n```");
  assert.equal(find(doc, "| 列 A | 列 B |").text.split("\n").length, 3);
  assert.equal(find(doc, "飛び階層の下").skip, 0);
});

test("親子の決まり方", () => {
  const doc = parseMarkdown("###### 深い\n- a\n  - b\n    - c\n      文\n", "t");
  assert.equal(outline(doc.root), "H 深い\n  - a\n    - b\n      - c\n        T 文\n");
  // 字下げの足りない続きの行は、直前の項目の子として読む
  const lazy = parseMarkdown("- a\n続き\n\n別の段落\n", "t");
  assert.equal(outline(lazy.root), "- a\n  T 続き\nT 別の段落\n");
  const tabs = parseMarkdown("* a\n\t* b\n\t\t1) c\n* d\n", "t");
  assert.equal(outline(tabs.root), "- a\n  - b\n    1) c\n- d\n");
  assert.equal(tabs.useTab, true);
  // チェックボックスはこの段階ではバレットとして読む
  const task = parseMarkdown("- [ ] やること\n- [x] 済み\n", "t");
  assert.equal(outline(task.root), "- [ ] やること\n- [x] 済み\n");
  // 区切り線と「#タグ」は文
  const misc = parseMarkdown("---\n#tag\n* * *\n-ではない\n", "t");
  assert.equal(outline(misc.root), "T ---\nT #tag\nT * * *\nT -ではない\n");
});

const ROUND_TRIP = [
  SAMPLE,
  "",
  "\n",
  "本文だけ",
  "本文だけ\n",
  "# A",
  "# A\n",
  "\n\n# A\n\n\n## B\n\n\n",
  "## 2 から始まる\n# 次は 1\n#### 飛ぶ\n### 戻る\n",
  "# A\r\n\r\n- x\r\n\r\n## B\r\n",
  "---\nx: 1\n---\n# A\n",
  "---\n閉じていない front matter\n# A\n",
  "~~~\n# fence\n~~~~\n# Real\n```` a\n```\n# still code\n````\n## Real2\n",
  "# 閉じ ##   \n##   余分な空白\n   ### 字下げ\n",
  "# A\n```\n閉じていないコード\n# 見出しではない\n",
  "* a\n\t* b  \n\t\t+ c\n\n\t文\n*   広い\n    - 子\n",
  "1. a\n1. b\n1. c\n\n10) x\n11) y\n",
  "- a\n\n- b\n\n  段落\n\n      コード\n- c\n",
  "- a\n  ```\n  code\n  ```\n  | t | u |\n  | - | - |\n  > q\n",
  "文\n  字下げした文\n\t\tタブ\n    - 項目ではなく字下げ\n",
  "- a\n続き\n  - b\nさらに続き\n",
  "-\n- \n1.\n",
  "| a | b |\n|---|---|\n| 1 | 2 |\n後ろの文\n",
  "a | b\n---\n",
  "> a\n> b\n\n> c\n- > d\n  > e\n",
  "  \n\t\n# A\n \n",
];

test("無変更なら完全に同じテキストに戻る", () => {
  for (const text of ROUND_TRIP) {
    const doc = parseMarkdown(text, "t");
    assert.equal(serializeMarkdown(doc), text, JSON.stringify(text));
    // 読み直した木を複製してから書いても同じ
    assert.equal(serializeMarkdown(settle(doc)), text, JSON.stringify(text));
  }
});

test("文字を 1 つ変えると 1 行だけ変わる", () => {
  const cases: [string, string, string][] = [
    ["目的", "ねらい", "## ねらい"],
    ["コスト削減", "費用を下げる", "- 費用を下げる"],
    ["入れ子", "入れ子を直す", "  - 入れ子を直す"],
    ["続きの文", "続き", "    続き"],
    ["性能", "速さ", "2. 速さ"],
    ["2 行目。", "二行目。", "二行目。"],
    ["まとめ", "結び", "## 結び"],
  ];
  for (const [from, to, line] of cases) {
    const doc = parseMarkdown(SAMPLE, "sample");
    find(doc, from).text = to;
    const before = SAMPLE.split("\n");
    const after = serializeMarkdown(doc).split("\n");
    assert.equal(after.length, before.length);
    assert.deepEqual(
      after.filter((l, i) => l !== before[i]),
      [line],
    );
    commit(doc);
  }
});

test("記号の種類と字下げを保つ", () => {
  const src = "* a\n\t* b\n\t* c\n";
  let doc = parseMarkdown(src, "t");
  find(doc, "b").text = "B";
  assert.equal(serializeMarkdown(doc), "* a\n\t* B\n\t* c\n");
  doc = commit(doc);
  fill(insertSibling(doc.root, find(doc, "B"), false), "新");
  assert.equal(serializeMarkdown(doc), "* a\n\t* B\n\t* 新\n\t* c\n");
  doc = commit(doc);
  fill(insertChild(doc.root, find(doc, "新")), "孫");
  assert.equal(serializeMarkdown(doc), "* a\n\t* B\n\t* 新\n\t\t* 孫\n\t* c\n");
  commit(doc);
});

test("新しいノードの種類は隣に合わせる", () => {
  let doc = parseMarkdown("# A\n\n## 背景\n\n## 対策\n文 1\n文 2\n\n1. 一\n2. 二\n3. 三\n", "t");
  fill(insertSibling(doc.root, find(doc, "背景"), false), "課題");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# A\n\n## 背景\n\n## 課題\n\n## 対策\n文 1\n文 2\n\n1. 一\n2. 二\n3. 三\n");
  fill(insertSibling(doc.root, find(doc, "文 1"), false), "文 1.5");
  doc = commit(doc);
  assert.ok(serializeMarkdown(doc).includes("## 対策\n文 1\n文 1.5\n文 2\n"));
  fill(insertChild(doc.root, find(doc, "背景")), "理由");
  doc = commit(doc);
  assert.ok(serializeMarkdown(doc).includes("## 背景\n\n- 理由\n\n## 課題"), serializeMarkdown(doc));
  fill(insertSibling(doc.root, find(doc, "二"), false), "二の次");
  doc = commit(doc);
  assert.ok(serializeMarkdown(doc).endsWith("1. 一\n2. 二\n3. 二の次\n4. 三\n"), serializeMarkdown(doc));
  // 子として足すときは末尾の子に合わせる
  fill(insertChild(doc.root, find(doc, "A")), "末尾");
  doc = commit(doc);
  assert.equal(find(doc, "末尾").kind, "heading");
  assert.ok(serializeMarkdown(doc).endsWith("4. 三\n\n## 末尾\n"), serializeMarkdown(doc));
  // 前に足す
  fill(insertSibling(doc.root, find(doc, "一"), true), "零");
  doc = commit(doc);
  assert.ok(serializeMarkdown(doc).includes("1. 零\n2. 一\n3. 二\n4. 二の次\n5. 三\n"), serializeMarkdown(doc));
});

test("6 段を超える深さ", () => {
  let doc = parseMarkdown("# 1\n## 2\n### 3\n#### 4\n##### 5\n###### 6\n", "t");
  fill(insertChild(doc.root, find(doc, "6")), "七");
  doc = commit(doc);
  assert.equal(find(doc, "七").kind, "bullet");
  fill(insertChild(doc.root, find(doc, "七")), "八");
  fill(insertChild(doc.root, find(doc, "八")), "九");
  doc = commit(doc);
  assert.ok(serializeMarkdown(doc).endsWith("###### 6\n\n- 七\n  - 八\n    - 九\n"));
  // 見出しを 6 段目の見出しの下へ動かすと、子ごとバレットになる
  let deep = parseMarkdown("# 1\n## 2\n### 3\n#### 4\n##### 5\n###### 6\n# X\n## Y\n文\n", "t");
  assert.ok(moveNode(deep.root, find(deep, "X"), find(deep, "6"), "child"));
  deep = commit(deep);
  assert.ok(serializeMarkdown(deep).endsWith("###### 6\n\n- X\n  - Y\n    文\n"), serializeMarkdown(deep));
  walk(deep.root, (n) => n.kind === "heading" && assert.ok(levelOf(n) <= MAX_LEVEL));
});

test("置き場所と合わない種類は自動で変換する", () => {
  const src = "# 章\n\n- 理由\n- 別の理由\n\n## 背景\n\n文\n\n### 子 1\n\n### 子 2\n\n## 対策\n";
  // 見出しを箇条書きの下へ
  let doc = parseMarkdown(src, "t");
  assert.ok(moveNode(doc.root, find(doc, "背景"), find(doc, "理由"), "child"));
  doc = commit(doc);
  assert.equal(
    serializeMarkdown(doc),
    "# 章\n\n- 理由\n  - 背景\n    文\n\n    - 子 1\n    - 子 2\n- 別の理由\n\n## 対策\n",
  );
  // 元のテキストから読み直して同じ操作をし、木を元に戻すと完全に一致する
  const again = parseMarkdown(src, "t");
  assert.equal(serializeMarkdown(again), src);

  // バレットを見出しの並びへ
  doc = parseMarkdown("# 章\n\n- 課題\n  - 子\n\n## 背景\n\n## 対策\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "課題"), find(doc, "対策"), "before"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n## 背景\n\n## 課題\n\n- 子\n\n## 対策\n");

  // バレットを最初の見出しのすぐ上へ動かしても、見出しにはならない
  doc = parseMarkdown("# 章\n\n- a\n\n## 背景\n\n- b\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "b"), find(doc, "背景"), "before"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n- a\n- b\n\n## 背景\n");

  // 見出しを、見出し以外の並びの中へ
  doc = parseMarkdown("# 章\n\n1. a\n2. b\n\n## 背景\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "背景"), find(doc, "b"), "before"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n1. a\n2. 背景\n3. b\n");

  // 文に子を足す
  doc = parseMarkdown("# 章\n文 1\n文 2\n", "t");
  fill(insertChild(doc.root, find(doc, "文 1")), "子");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n- 文 1\n  - 子\n\n文 2\n");

  // 文をバレットの並びへ動かすとバレットに、バレットを文の並びへ動かすと文になる
  doc = parseMarkdown("# 章\n文 1\n文 2\n\n- a\n- b\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "文 2"), find(doc, "b"), "before"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n文 1\n\n- a\n- 文 2\n- b\n");
  assert.ok(moveNode(doc.root, find(doc, "b"), find(doc, "文 1"), "before"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\nb\n文 1\n\n- a\n- 文 2\n");

  // 表には子を足せず、見出しの後ろにも置けない
  doc = parseMarkdown("# 章\n\n| a |\n| - |\n\n## 背景\n\n## 対策\n", "t");
  const table = find(doc, "| a |");
  assert.ok(isBlock(table));
  assert.equal(insertChild(doc.root, table), null);
  assert.equal(moveNode(doc.root, find(doc, "背景"), table, "child"), false);
  doc = parseMarkdown(serializeMarkdown(doc), "t");
  assert.equal(moveNode(doc.root, find(doc, "| a |"), find(doc, "対策"), "before"), false);
  // 見出しの下の、見出しより前へは動かせる
  doc = parseMarkdown("# 章\n\n| a |\n| - |\n\n## 背景\n\n- x\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "| a |"), find(doc, "x"), "after"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n## 背景\n\n- x\n\n| a |\n| - |\n");
});

test("番号の振り直し", () => {
  let doc = parseMarkdown("1. A\n2. B\n3. C\n\n## 別\n\n1. x\n1. y\n1. z\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "C"), find(doc, "A"), "before"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "1. C\n2. A\n3. B\n\n## 別\n\n1. x\n1. y\n1. z\n");
  assert.ok(reorder(doc.root, find(doc, "C"), 1));
  doc = commit(doc);
  assert.ok(serializeMarkdown(doc).startsWith("1. A\n2. C\n3. B\n"));
  removeNode(find(doc, "A"));
  doc = commit(doc);
  assert.ok(serializeMarkdown(doc).startsWith("1. C\n2. B\n\n## 別"), serializeMarkdown(doc));
  // 別のリストへ動かすと、両方が振り直される
  assert.ok(moveNode(doc.root, find(doc, "C"), find(doc, "y"), "after"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "1. B\n\n## 別\n\n1. x\n2. y\n3. C\n4. z\n");
  // 5 から始まるリストは 5 から
  doc = parseMarkdown("5. a\n6. b\n7. c\n", "t");
  assert.ok(reorder(doc.root, find(doc, "a"), 1));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "5. b\n6. a\n7. c\n");
  // 桁が変わると、子の字下げも付け直す
  doc = parseMarkdown("8. a\n9. b\n   - 子\n", "t");
  fill(insertSibling(doc.root, find(doc, "a"), false), "新");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "8. a\n9. 新\n10. b\n    - 子\n");
});

test("種類の切り替え", () => {
  let doc = parseMarkdown("# 章\n\n- a\n- b\n  - 子\n\n## 節\n", "t");
  const a = find(doc, "a");
  assert.equal(nextKind(a, 1), "ordered");
  assert.ok(changeKind(doc.root, a, "ordered"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n1. a\n\n- b\n  - 子\n\n## 節\n");
  // 文は子を持てないので、子のいるノードでは飛ばす。見出しは後ろが見出しだけのときに取れる
  assert.equal(nextKind(find(doc, "b"), 1), "ordered");
  assert.equal(nextKind(find(doc, "b"), -1), "heading");
  assert.equal(nextKind(find(doc, "a"), 1), "text");
  assert.equal(nextKind(find(doc, "子"), 1), "ordered");
  assert.equal(nextKind(find(doc, "子"), -1), "text");
  assert.ok(changeKind(doc.root, find(doc, "b"), "heading"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n1. a\n\n## b\n\n- 子\n\n## 節\n");
  // 見出しをやめると、子の見出しもバレットになる
  doc = parseMarkdown("# 章\n\n## 節\n\n### 小節\n\n## 次\n", "t");
  assert.equal(nextKind(find(doc, "次"), 1), null);
  assert.ok(changeKind(doc.root, find(doc, "節"), "bullet"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n- 節\n  - 小節\n\n## 次\n");
});

test("空行の入れ方", () => {
  // 箇条書きの後ろの文は、空行で区切らないと直前の項目の続きになる
  let doc = parseMarkdown("- a\n- b\n", "t");
  const t = fill(insertSibling(doc.root, find(doc, "b"), false), "文");
  assert.ok(changeKind(doc.root, t, "text"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "- a\n- b\n\n文\n");
  // 空行で区切られたリストでは、足した項目も区切る
  doc = parseMarkdown("- a\n\n- b\n\n- c\n", "t");
  fill(insertSibling(doc.root, find(doc, "a"), false), "新");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "- a\n\n- 新\n\n- b\n\n- c\n");
  // 末尾のノードを入れ替えても最後の改行は残る
  doc = parseMarkdown("# A\n- a\n# B\n- b\n", "t");
  assert.ok(reorder(doc.root, find(doc, "A"), 1));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# B\n- b\n\n# A\n- a\n");
  // 空のファイルに足す
  doc = parseMarkdown("", "t");
  fill(insertChild(doc.root, doc.root), "最初");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "- 最初\n");
  doc = parseMarkdown("---\nx: 1\n---\n", "t");
  fill(insertChild(doc.root, doc.root), "最初");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "---\nx: 1\n---\n\n- 最初\n");
});

test("文の中身が別の記法として読めるときは、読み直した形になる", () => {
  let doc = parseMarkdown("文\n", "t");
  find(doc, "文").text = "- 項目になる";
  doc = settle(doc);
  assert.equal(outline(doc.root), "- 項目になる\n");
  assert.equal(serializeMarkdown(doc), "- 項目になる\n");
});

// ---- ランダムテスト ----
let seed = 12345;
const rand = () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
};
const pick = <T>(xs: T[]): T => xs[Math.floor(rand() * xs.length)];

test("ランダムな Markdown は無変更で元に戻る", () => {
  const pieces = [
    "# A", "## B", "### C", "#### D", "##### E", "###### F", "####### G", "#tag", "- item", "  - nested",
    "", "", "text", "```", "~~~", "```js", "    # indented", "> # quote", "## T ##", "#", "##  ", "---",
    "1. one", "| a | b |", "| - | - |", "$$", "%% c %%", "\t- tab", "    - four", "  text2", "* star", "2) two",
    "   - three", "      deep", "-", "> q2", " ",
  ];
  for (let n = 0; n < 4000; n++) {
    const lines: string[] = [];
    const count = Math.floor(rand() * 25);
    for (let i = 0; i < count; i++) lines.push(pick(pieces));
    const text = lines.join("\n");
    const doc = parseMarkdown(text, "t");
    assert.equal(serializeMarkdown(doc), text, JSON.stringify(text));
    assert.equal(serializeMarkdown(settle(doc)), text, JSON.stringify(text));
  }
});

function randomSource(): string {
  const src: string[] = [];
  const count = 1 + Math.floor(rand() * 14);
  let depth = 0;
  const style = Math.floor(rand() * 3);
  const loose = rand() < 0.15;
  for (let i = 0; i < count; i++) {
    const r = rand();
    if (r < 0.3) {
      src.push("#".repeat(1 + Math.floor(rand() * 6)) + " h" + i);
      depth = 0;
    } else if (r < 0.6) {
      depth = Math.min(depth + (rand() < 0.4 ? 1 : 0), 3);
      if (rand() < 0.3) depth = Math.max(0, depth - 1);
      const unit = style === 0 ? "  " : style === 1 ? "\t" : "    ";
      src.push(unit.repeat(depth) + (style === 2 ? "* b" : "- b") + i);
      if (rand() < 0.15) src.push(unit.repeat(depth) + "  cont" + i);
      if (rand() < 0.1) src.push("lazy" + i);
      if (loose) src.push("");
    } else if (r < 0.75) {
      src.push("1. n" + i);
      depth = 0;
    } else if (r < 0.9) {
      src.push("", "t" + i);
      depth = 0;
    } else if (r < 0.95) {
      src.push("", "```", "code" + i, "```", "");
      depth = 0;
    } else {
      src.push("", "| a" + i + " |", "| - |", "");
      depth = 0;
    }
    if (rand() < 0.2) src.push("");
  }
  return src.join("\n") + "\n";
}

test("ランダムな編集後も、書き出して読み直すと同じ木になる", () => {
  let moves = 0;
  for (let n = 0; n < 3000; n++) {
    let doc = parseMarkdown(randomSource(), "t");
    for (let step = 0; step < 8; step++) {
      const all: MapNode[] = [];
      walk(doc.root, (x) => all.push(x));
      const node = pick(all);
      const op = Math.floor(rand() * 6);
      const snapshot = serializeMarkdown(doc);
      let ok = true;
      if (op === 0) {
        const fresh = insertChild(doc.root, node);
        if (fresh) fresh.text = "new" + step;
        else ok = false;
      } else if (op === 1) {
        const fresh = insertSibling(doc.root, node, rand() < 0.5);
        if (fresh) fresh.text = "sib" + step;
        else ok = false;
      } else if (op === 2 && node.parent) {
        removeNode(node);
      } else if (op === 3 && node.parent) {
        const target = pick(all);
        ok = moveNode(doc.root, node, target, pick(["before", "after", "child"] as const));
        if (ok) moves++;
      } else if (op === 4 && node.parent) {
        const kind = nextKind(node, rand() < 0.5 ? 1 : -1);
        ok = kind !== null && changeKind(doc.root, node, kind);
      } else if (op === 5 && node.parent) {
        ok = reorder(doc.root, node, rand() < 0.5 ? 1 : -1);
      }
      // できない操作のあとは、元のテキストから読み直して続ける
      try {
        doc = ok ? commit(doc) : parseMarkdown(snapshot, "t");
      } catch (e) {
        console.error("op", op, "node", node.text, "before:\n" + snapshot);
        throw e;
      }
      walk(doc.root, (x) => {
        if (x.kind === "heading" && x.parent) assert.ok(levelOf(x) <= MAX_LEVEL);
        if (x.children.length) assert.ok(!isBlock(x) && (x.kind !== "text" || !x.parent));
      });
    }
  }
  assert.ok(moves > 1000, "移動が十分に試されていない: " + moves);
});

console.log(`markdown: ${passed} tests passed`);
