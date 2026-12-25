import { strict as assert } from "node:assert";
import {
  hasMark,
  linePrefix,
  commentInner,
  isCommentOnly,
  matchHeading,
  normalizeBlock,
  normalizeTitle,
  outlineToMarkdown,
  parseClipboard,
  parseLine,
  parseMarkdown as parseWithDefault,
  serializeMarkdown,
  serializeNodes,
  toggleMark,
  toggleMarkRange,
} from "../src/domain/markdown";
import { findMedia, mediaKind, mediaName, stripMedia } from "../src/domain/media";
import { autolink, mapProseLines } from "../src/domain/links";
import { buildPdf, pixelRatioFor } from "../src/ui/export-image";
import { exportName } from "../src/domain/names";
import { NODE_ICONS, hasIcon, splitIcon, toggleIcon } from "../src/domain/icons";
import { IndentUnit, MAX_LEVEL, MapDoc, MapNode, NodeKind, isBlock, levelOf, sameTree, walk } from "../src/domain/tree";
import { applyLine, insertChild, insertSibling, moveNode, pasteNodes, removeNode, reorder, settle, toggleCheck } from "../src/domain/operations";
import { displaced, parentIds } from "../src/domain/placement";

/**
 * このファイルのテストは、設定「既定の字下げ」が空白 2 つのときの形で書いてある（字下げの無いノートに、初めて入れ子を書くと空白 2 つ）。
 * 既定（タブ）と、ノートの字下げに合わせる決まりは、「新しく書く行の字下げ」のテストで見る。
 */
const parseMarkdown = (text: string, rootTitle: string, unit: IndentUnit = "space2"): MapDoc => parseWithDefault(text, rootTitle, unit);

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
  comment: "M",
  rule: "R",
};
const label = (c: MapNode) =>
  (c.kind === "ordered" ? String(c.number) + c.marker : SHORT[c.kind]) + (c.checked === null ? "" : c.checked ? "[x]" : "[ ]");
/** 編集で 1 行を書き換えたのと同じ操作。 */
const rewrite = (doc: MapDoc, text: string, line: string): boolean => applyLine(doc.root, find(doc, text), parseLine(line));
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
  assert.equal(tabs.indent, "tab");
  // チェックつきの項目は、チェックの状態を持つバレットとして読む
  const task = parseMarkdown("- [ ] やること\n- [x] 済み\n", "t");
  assert.equal(outline(task.root), "-[ ] やること\n-[x] 済み\n");
  // 区切り線は、区切り線のノード。「#タグ」は文
  const misc = parseMarkdown("---\n#tag\n* * *\n-ではない\n", "t");
  assert.equal(outline(misc.root), "R ---\nT #tag\nR * * *\nT -ではない\n");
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
  "# A\n<!-- メモ -->\n\n<!--\n# 見出しではない\n\n- 項目ではない\n```\n-->\n文\n",
  "- a\n  <!-- 項目の下 -->\n\t<!--\nはみ出した行\n\t  -->  \n- b\n<!-- 閉じていない\n# 見出し\n",
  "%% Obsidian %%\n%%\n# 中\n%%\n<!-- a --> 後ろの文\n<!-- a --> <!-- b -->\n%%\n",
];

test("コメントは 1 つのノードとして読む", () => {
  // 1 行と複数行。中の「# 」「- 」やコードの囲みは、見出し・項目・コードにしない
  let doc = parseMarkdown("# A\n<!-- メモ -->\n\n<!--\n# 下書き\n\n- 案\n```\n-->\n文\n", "t");
  assert.equal(outline(doc.root), ["H A", "  M <!-- メモ -->", "  M <!--", "  T 文", ""].join("\n"));
  assert.equal(find(doc, "<!--").text, "<!--\n# 下書き\n\n- 案\n```\n-->");
  assert.ok(isBlock(find(doc, "<!--")));

  // Obsidian のコメント、続けて書いたコメント
  doc = parseMarkdown("%% 非公開 %%\n%%\n# 中\n%%\n<!-- a --> <!-- b -->\n", "t");
  assert.equal(outline(doc.root), ["M %% 非公開 %%", "M %%", "M <!-- a --> <!-- b -->", ""].join("\n"));

  // 閉じていないコメントと、後ろに文字が続く行は、今までどおり文。後ろの行はふつうに読む
  doc = parseMarkdown("<!-- 途中\n# 見出し\n<!-- メモ --> 続きの文\n%%\n", "t");
  assert.equal(outline(doc.root), ["T <!-- 途中", "H 見出し", "  T <!-- メモ --> 続きの文", "  T %%", ""].join("\n"));
  // 閉じた行の後ろに文字が続くときも、コメントにしない
  doc = parseMarkdown("<!-- a\nb --> c\n", "t");
  assert.equal(outline(doc.root), ["T <!-- a", "T b --> c", ""].join("\n"));

  // 項目の下のコメントは、その項目の子。字下げが足りなくても、直前の項目の続きにはしない
  doc = parseMarkdown("- a\n  <!-- 子 -->\n- b\n<!-- 外 -->\n", "t");
  assert.equal(outline(doc.root), ["- a", "  M <!-- 子 -->", "- b", "M <!-- 外 -->", ""].join("\n"));
  // 項目の文字がコメントだけのときは、項目のまま（見た目だけ、コメントとして薄く見せる）
  doc = parseMarkdown("- <!-- メモ -->\n# %% 見出し %%\n", "t");
  assert.equal(outline(doc.root), ["- <!-- メモ -->", "H %% 見出し %%", ""].join("\n"));
  assert.ok(isCommentOnly("<!-- メモ -->") && isCommentOnly("%% 見出し %%") && isCommentOnly("<!-- a --> %%b%%"));
  assert.ok(!isCommentOnly("文 <!-- メモ -->") && !isCommentOnly("<!-- メモ --> 文") && !isCommentOnly("<!-- メモ") && !isCommentOnly(""));

  // 記号と前後の空白を除いた中身（編集に入ったときのカーソルと、長押しで選ぶ範囲）
  const inner = (text: string) => {
    const r = commentInner(text);
    return r && text.slice(r.start, r.end);
  };
  assert.equal(inner("<!-- メモ -->"), "メモ");
  assert.equal(inner("%%メモ %%"), "メモ");
  assert.equal(inner("<!--\n  1 行目\n2 行目\n-->"), "1 行目\n2 行目");
  assert.equal(inner("<!-- a --> <!-- b -->"), "a --> <!-- b");
  assert.deepEqual(commentInner("<!---->"), { start: 4, end: 4 });
  assert.deepEqual(commentInner("%%%%"), { start: 2, end: 2 });
  assert.deepEqual(commentInner("<!--   -->"), { start: 7, end: 7 });
  assert.equal(commentInner("文 <!-- メモ -->"), null);
});

test("コメントは、まとめて動かせる。直すと、読み直した形になる", () => {
  const src = "# A\n\n<!--\n  メモ\n-->\n\n- 項目\n  - 子\n";
  // ほかのノードを直しても、コメントの行と前後の空行は変わらない
  let doc = parseMarkdown(src, "t");
  find(doc, "子").text = "子 2";
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), src.replace("子", "子 2"));

  // 項目の下へ動かすと、字下げされたコメントになる。子は持てない
  assert.ok(moveNode(doc.root, find(doc, "<!--"), find(doc, "項目"), "child"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# A\n\n- 項目\n  - 子 2\n\n  <!--\n    メモ\n  -->\n");
  assert.equal(find(doc, "<!--").kind, "comment");
  assert.equal(insertChild(doc.root, find(doc, "<!--")), null);
  assert.ok(!moveNode(doc.root, find(doc, "子 2"), find(doc, "<!--"), "child"));

  // 閉じる記号を消すと、文になる。文にコメントを書くと、コメントになる
  doc = parseMarkdown("# A\n\n<!-- メモ -->\n\n文\n", "t");
  find(doc, "<!-- メモ -->").text = "<!-- メモ";
  doc = settle(doc);
  assert.equal(outline(doc.root), ["H A", "  T <!-- メモ", "  T 文", ""].join("\n"));
  find(doc, "文").text = "%% 文 %%";
  doc = settle(doc);
  assert.equal(outline(doc.root), ["H A", "  T <!-- メモ", "  M %% 文 %%", ""].join("\n"));
});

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

test("新しく書く行の字下げ: ノートの字下げ（タブ、空白 4 つ、空白 2 つ）に合わせる", () => {
  /** 子の無い項目「別」に、子「新」を足して書き出す。設定の既定は、ノートの字下げと違う物にしておく。 */
  const addUnder = (src: string, unit: IndentUnit, parent = "別"): string => {
    let doc = parseMarkdown(src, "t", unit);
    fill(insertChild(doc.root, find(doc, parent)), "新");
    doc = commit(doc);
    return serializeMarkdown(doc);
  };
  // 空白 4 つのノート。設定がタブでも、ノートに合わせる
  assert.equal(parseMarkdown("- 親\n    - 子\n- 別\n", "t", "tab").indent, "space4");
  assert.equal(addUnder("- 親\n    - 子\n- 別\n", "tab"), "- 親\n    - 子\n- 別\n    - 新\n");
  // タブのノート
  assert.equal(addUnder("- 親\n\t- 子\n- 別\n", "space2"), "- 親\n\t- 子\n- 別\n\t- 新\n");
  // 空白 2 つのノート
  assert.equal(addUnder("- 親\n  - 子\n- 別\n", "tab"), "- 親\n  - 子\n- 別\n  - 新\n");
  // 深い所: 親の字下げに、単位を 1 つ足す
  assert.equal(addUnder("- 親\n    - 別\n", "tab"), "- 親\n    - 別\n        - 新\n");
  assert.equal(addUnder("- 親\n\t- 別\n", "space2"), "- 親\n\t- 別\n\t\t- 新\n");
  // 番号つきの下: 空白 2 つの単位でも、親の中身の桁（3 桁）まで字下げする。空白 4 つとタブは、そのまま届く
  assert.equal(addUnder("- 親\n  - 子\n\n1. 別\n", "tab"), "- 親\n  - 子\n\n1. 別\n   - 新\n");
  assert.equal(addUnder("- 親\n    - 子\n\n1. 別\n", "tab"), "- 親\n    - 子\n\n1. 別\n    - 新\n");
  assert.equal(addUnder("- 親\n\t- 子\n\n1. 別\n", "space2"), "- 親\n\t- 子\n\n1. 別\n\t- 新\n");
  // 兄弟のいる所は、兄弟の字下げに合わせる（単位は使わない）
  assert.equal(
    addUnder("- 親\n\t- 子\n\t- 子 2\n- 別\n  - 兄\n", "tab", "別"),
    "- 親\n\t- 子\n\t- 子 2\n- 別\n  - 兄\n  - 新\n",
  );
  // 子の無い項目の下へ動かしたノードも、同じ字下げで書く
  let doc = parseMarkdown("- 親\n    - 子\n- 別\n- 動く\n", "t", "tab");
  assert.ok(moveNode(doc.root, find(doc, "動く"), find(doc, "別"), "child"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "- 親\n    - 子\n- 別\n    - 動く\n");
});

test("ノートの字下げの見分け方: 入れ子の行の多数決。無ければ、設定の既定", () => {
  const unitOf = (src: string): IndentUnit | null => parseMarkdown(src, "t", "tab").indent;
  // 入れ子の行が無いノートは、決まらない（設定の既定を使う）
  assert.equal(unitOf(""), null);
  assert.equal(unitOf("# 章\n\n- a\n- b\n\n文\n"), null);
  for (const unit of ["tab", "space4", "space2"] as const) {
    let doc = parseMarkdown("- 項目\n", "t", unit);
    assert.equal(doc.defaultIndent, unit);
    fill(insertChild(doc.root, find(doc, "項目")), "新");
    doc = commit(doc);
    const step = { tab: "\t", space4: "    ", space2: "  " }[unit];
    assert.equal(serializeMarkdown(doc), "- 項目\n" + step + "- 新\n");
    // 書き出したあとは、そのノートの字下げとして読める。設定の値も引き継ぐ
    assert.equal(doc.indent, unit);
    assert.equal(doc.defaultIndent, unit);
  }
  // 既定の引数はタブ
  assert.equal(parseWithDefault("- 項目\n", "t").defaultIndent, "tab");
  // 3 桁以下は空白 2 つ、4 桁以上は空白 4 つ
  assert.equal(unitOf("- a\n  - b\n"), "space2");
  assert.equal(unitOf("- a\n   - b\n"), "space2");
  assert.equal(unitOf("- a\n    - b\n"), "space4");
  assert.equal(unitOf("- a\n      - b\n"), "space4");
  assert.equal(unitOf("1. a\n   - b\n"), "space2");
  assert.equal(unitOf("1. a\n    - b\n"), "space4");
  // 項目に続く、字下げした文も数える
  assert.equal(unitOf("- a\n    続きの文\n"), "space4");
  // 番号と空白の幅とちょうど同じ 4 桁以上は、どちらとも言えないので数えない
  assert.equal(unitOf("10. a\n    - b\n"), null);
  assert.equal(unitOf("10. a\n    - b\n- c\n  - d\n"), "space2");
  assert.equal(unitOf("10. a\n\t- b\n"), "tab");
  // 混ざったノートは、多いほう。同じ数なら、先に出たほう
  assert.equal(unitOf("- a\n    - b\n    - c\n        - d\n- e\n\t- f\n"), "space4");
  assert.equal(unitOf("- a\n\t- b\n- c\n    - d\n    - e\n"), "space4");
  assert.equal(unitOf("- a\n\t- b\n- c\n    - d\n"), "tab");
  assert.equal(unitOf("- a\n  - b\n- c\n\t- d\n"), "space2");
  // 見出しの下の、字下げした行は数えない（項目の下の入れ子ではない）
  assert.equal(unitOf("# 章\n\n   文\n"), null);
  // コピーした文字も、ノートの字下げで書く
  const doc = parseMarkdown("- 親\n\t- 子\n\t\t- 孫\n", "t", "space2");
  assert.equal(serializeNodes(doc, [find(doc, "子")]), "- 子\n\t- 孫");
});

test("バレットの記号と番号の区切り: 元のまま書き戻し、足すときは隣と親から借りる", () => {
  // `-` `*` `+` はどれもバレット、`.` と `)` はどちらも番号つき。変えなければ元のまま
  const src = "- a\n* b\n+ c\n\n1. 一\n\n1) 壱\n";
  let doc = parseMarkdown(src, "t");
  assert.equal(outline(doc.root), "- a\n- b\n- c\n1. 一\n1) 壱\n");
  assert.equal(serializeMarkdown(doc), src);
  // `*` の並びに兄弟を足す: すぐ上の兄弟から借りる
  doc = parseMarkdown("* A\n* B\n", "t");
  fill(insertSibling(doc.root, find(doc, "A"), false), "新");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "* A\n* 新\n* B\n");
  // 上に兄弟がいなければ、すぐ下の兄弟から借りる
  doc = parseMarkdown("# 章\n\n+ A\n", "t");
  fill(insertSibling(doc.root, find(doc, "A"), true), "新");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n+ 新\n+ A\n");
  // 兄弟がいなければ、親から借りる
  doc = parseMarkdown("* 親\n", "t");
  fill(insertChild(doc.root, find(doc, "親")), "新");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "* 親\n  * 新\n");
  // 合わせる相手がいなければ `-`
  doc = parseMarkdown("# 章\n\n文\n", "t");
  fill(insertChild(doc.root, find(doc, "文")), "新");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n- 文\n  - 新\n");
  // 番号の区切りも、隣から借りる。無ければ `.`
  doc = parseMarkdown("1) 一\n2) 二\n", "t");
  fill(insertSibling(doc.root, find(doc, "一"), false), "新");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "1) 一\n2) 新\n3) 二\n");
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
  // 見出しの下に合わせる相手がいなければ、文になる
  assert.ok(serializeMarkdown(doc).includes("## 背景\n\n理由\n\n## 課題"), serializeMarkdown(doc));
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

test("合わせる相手がいないときは、ルートと見出しの下では文、項目の下ではバレット", () => {
  // 項目の下の最初の子はバレット（字下げした文は、Markdown では親の文の続きとして読まれるため）
  let doc = parseMarkdown("# A\n\n- a\n\n1. 一\n", "t");
  fill(insertChild(doc.root, find(doc, "a")), "子");
  fill(insertChild(doc.root, find(doc, "一")), "孫");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# A\n\n- a\n  - 子\n\n1. 一\n   - 孫\n");
  // 文に子を足すと、文はバレットになり、子もバレット
  doc = parseMarkdown("# A\n\n文\n", "t");
  fill(insertChild(doc.root, find(doc, "文")), "子");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# A\n\n- 文\n  - 子\n");
  // コード・表の隣: 見出しの下なら文、項目の下ならバレット
  doc = parseMarkdown("# A\n\n```\ncode\n```\n\n- a\n\n  ```\n  inner\n  ```\n", "t");
  const blocks: MapNode[] = [];
  walk(doc.root, (n) => void (isBlock(n) && blocks.push(n)));
  assert.equal(blocks.length, 2);
  fill(insertSibling(doc.root, blocks[0], true), "前");
  fill(insertSibling(doc.root, blocks[1], false), "後");
  doc = commit(doc);
  assert.equal(find(doc, "前").kind, "text");
  assert.equal(find(doc, "後").kind, "bullet");
  // ルートの下に見出ししか無ければ、見出しに合わせる
  doc = parseMarkdown("# A\n", "t");
  fill(insertChild(doc.root, doc.root), "B");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# A\n\n# B\n");
});

test("空白だけの行はノードにしない。文字の無い文は「...」で残す", () => {
  // ほかの道具が残した字下げだけの行は、空行として読み、そのまま書き戻す
  const src = "# A\n\n文\n\t\n次\n \n- a\n  \n  - b\n";
  let doc = parseMarkdown(src, "t");
  assert.equal(outline(doc.root), "H A\n  T 文\n  T 次\n  - a\n    - b\n");
  assert.equal(serializeMarkdown(doc), src);
  // 文字の無い文は行として残せないので、仮の文字にする
  doc = parseMarkdown("# A\n\n文\n", "t");
  assert.ok(insertSibling(doc.root, find(doc, "文"), false));
  assert.equal(serializeMarkdown(doc), "# A\n\n文\n...\n");
});

test("文字全体の太字・斜体・ハイライトを切り替える", () => {
  assert.equal(toggleMark("文", "bold"), "**文**");
  assert.equal(toggleMark("**文**", "bold"), "文");
  assert.equal(toggleMark("文", "italic"), "*文*");
  assert.equal(toggleMark("文", "highlight"), "==文==");
  // 重ねられる。外すのは、その書式だけ
  assert.equal(toggleMark("**文**", "italic"), "***文***");
  assert.equal(toggleMark("***文***", "highlight"), "==***文***==");
  assert.equal(toggleMark("==***文***==", "bold"), "==*文*==");
  assert.ok(hasMark("==***文***==", "bold") && hasMark("==***文***==", "italic") && hasMark("==***文***==", "highlight"));
  // 一部だけの書式は、全体の書式とは数えない。全体を囲むときは、中の同じ記号を取り除く
  assert.equal(hasMark("**a** と **b**", "bold"), false);
  assert.equal(toggleMark("**a** と **b**", "bold"), "**a と b**");
  assert.equal(toggleMark("==a== と b", "highlight"), "==a と b==");
  // 中に * があるときの斜体は _ で囲む
  assert.equal(toggleMark("a *b* c", "italic"), "_a *b* c_");
  assert.equal(toggleMark("_a *b* c_", "italic"), "a *b* c");
  // 文字が無ければ何もしない
  assert.equal(toggleMark("", "bold"), "");
});

test("行頭のアイコンを付ける・外す・入れ替える", () => {
  assert.equal(NODE_ICONS.length, 18);
  assert.equal(toggleIcon("案", "idea"), "💡 案");
  assert.equal(toggleIcon("💡 案", "idea"), "案");
  assert.equal(toggleIcon("💡 案", "star"), "⭐ 案");
  assert.equal(toggleIcon("", "idea"), "💡");
  assert.equal(toggleIcon("💡", "idea"), "");
  // 途中の絵文字と、すぐ後ろに文字が続く絵文字は、行頭のアイコンではない
  assert.equal(toggleIcon("案 💡 その 2", "idea"), "💡 案 💡 その 2");
  assert.equal(splitIcon("💡案").icon, null);
  assert.equal(toggleIcon("💡案", "idea"), "💡 💡案");
  // 異体字セレクタ（U+FE0F）の有無は問わない。書くときはセレクタつき
  assert.equal(toggleIcon("\u26A0 注意", "warning"), "注意");
  assert.equal(toggleIcon("\u26A0\uFE0F 注意", "warning"), "注意");
  assert.equal(toggleIcon("注意", "warning"), "\u26A0\uFE0F 注意");
  assert.ok(hasIcon("\u26A0 注意", "warning") && !hasIcon("注意 \u26A0", "warning"));
  // どのアイコンも、付けて読めて、外すと元に戻る
  for (const icon of NODE_ICONS) {
    const text = toggleIcon("文", icon.id);
    assert.equal(splitIcon(text).icon, icon);
    assert.equal(splitIcon(text).rest, "文");
    assert.equal(toggleIcon(text, icon.id), "文");
  }
  // ファイルでは、行頭の記号の後ろの絵文字として残る
  const doc = parseMarkdown("## 方針\n\n- [ ] 資料を読む\n-\n", "t");
  const [h] = doc.root.children;
  h.text = toggleIcon(h.text, "idea");
  h.children[0].text = toggleIcon(h.children[0].text, "star");
  h.children[1].text = toggleIcon(h.children[1].text, "idea");
  assert.equal(serializeMarkdown(settle(doc)), "## 💡 方針\n\n- [ ] ⭐ 資料を読む\n- 💡\n");
});

test("文字全体の書式は、行頭のアイコンをよける", () => {
  assert.equal(toggleMark("💡 案", "bold"), "💡 **案**");
  assert.equal(toggleMark("💡 **案**", "bold"), "💡 案");
  assert.ok(hasMark("💡 **案**", "bold") && !hasMark("💡 案", "bold"));
  assert.equal(toggleMark("💡 **案**", "highlight"), "💡 ==**案**==");
  // アイコンだけのノードは変えない
  assert.equal(toggleMark("💡", "bold"), "💡");
  // 書式が先に付いている文字にアイコンを足すと、書式の外側の先頭に入る
  assert.equal(toggleIcon("**案**", "idea"), "💡 **案**");
});

test("範囲の書式を切り替える", () => {
  const run = (text: string, part: string, mark: Parameters<typeof toggleMarkRange>[3]) => {
    const at = text.indexOf(part);
    const r = toggleMarkRange(text, at, at + part.length, mark);
    return r && r.text + " | " + r.text.slice(r.start, r.end);
  };
  assert.equal(run("背景と目的", "目的", "bold"), "背景と**目的** | 目的");
  assert.equal(run("背景と**目的**", "目的", "bold"), "背景と目的 | 目的");
  assert.equal(run("背景と**目的**", "**目的**", "bold"), "背景と目的 | 目的");
  // 端の空白は記号の外に出す
  assert.equal(run("a b c", " b ", "bold"), "a **b** c | b");
  assert.equal(run("a   c", "  ", "bold"), null);
  assert.equal(toggleMarkRange("abc", 1, 1, "bold"), null);
  // 斜体は、太字の ** の一部である * を記号と見ない
  assert.equal(run("**目的**", "目的", "italic"), "***目的*** | 目的");
  assert.equal(run("***目的***", "目的", "italic"), "**目的** | 目的");
  assert.equal(run("***目的***", "目的", "bold"), "*目的* | 目的");
  assert.equal(run("a *b* c", "b", "italic"), "a b c | b");
  assert.equal(run("a _b_ c", "b", "italic"), "a b c | b");
  assert.equal(run("a b c", "b", "highlight"), "a ==b== c | b");
  assert.equal(run("a ==b== c", "b", "highlight"), "a b c | b");
  assert.equal(run("npm run build を実行", "npm run build", "code"), "`npm run build` を実行 | npm run build");
  assert.equal(run("`npm` を実行", "npm", "code"), "npm を実行 | npm");
  // 逆向きに選んでも同じ
  assert.deepEqual(toggleMarkRange("背景と目的", 5, 3, "bold"), { text: "背景と**目的**", start: 5, end: 7 });
});

test("画像と動画の埋め込みを読む", () => {
  const read = (text: string) => findMedia(text).map((r) => r.kind + ":" + r.link);
  assert.deepEqual(read("構成の図 ![[構成図.png]]"), ["image:構成図.png"]);
  assert.deepEqual(read("![[img/a.JPG|200]] と ![[b.gif]] と ![[c.mp4#t=3]]"), ["image:img/a.JPG", "motion:b.gif", "video:c.mp4"]);
  assert.deepEqual(read("![横長](img/wide.jpg) ![](<a b.webm> \"題\") ![x](https://example.com/p.png?w=10)"), [
    "image:img/wide.jpg",
    "video:a b.webm",
    "image:https://example.com/p.png?w=10",
  ]);
  // 画像でも動画でもない埋め込み、ふつうのリンク、コードの中は読まない
  assert.deepEqual(read("![[メモ]] ![[資料.pdf]] [[構成図.png]] [図](a.png) `![[a.png]]` ``![](b.png)``"), []);
  assert.equal(mediaKind("a.PNG"), "image");
  assert.equal(mediaKind("a.png.txt"), null);
  assert.equal(mediaName("img/a%20b.png?x=1"), "a b.png");
  // 記法を除いた文字。前後の空白は 1 つにまとめる
  const text = "写真 ![横長](img/wide.jpg) と ![[構成図.png|200]]";
  assert.equal(stripMedia(text, findMedia(text)), "写真 と");
  assert.equal(stripMedia("![[a.png]]", findMedia("![[a.png]]")), "");
  assert.equal(stripMedia("a  b", []), "a  b");
  // 見つからなかった物は残す
  assert.equal(stripMedia(text, findMedia(text).slice(1)), "写真 ![横長](img/wide.jpg) と");
  // 表の中では「|」を「\\|」と書く。「\\」はパスに含めない
  assert.deepEqual(read("| 表 | ![[構成図.png\\|80]] |"), ["image:構成図.png"]);
});

test("裸のアドレスを、表示のときだけ自動リンクにする", () => {
  assert.equal(autolink("詳しくは https://example.com/a を見る"), "詳しくは <https://example.com/a> を見る");
  assert.equal(autolink("連絡は mailto:taro@example.com まで"), "連絡は <mailto:taro@example.com> まで");
  assert.equal(autolink("HTTP://EXAMPLE.COM/x"), "<HTTP://EXAMPLE.COM/x>");
  // 日本語の文字の手前で終わる。末尾の句読点と、対になっていない閉じ括弧は含めない
  assert.equal(autolink("https://example.com/bを見る。"), "<https://example.com/b>を見る。");
  assert.equal(autolink("(https://example.com/c_(d)) です, http://example.com/e."), "(<https://example.com/c_(d)>) です, <http://example.com/e>.");
  assert.equal(autolink("**https://example.com/f**"), "**<https://example.com/f>**");
  assert.equal(autolink("a?b=1&c=2 https://example.com/?q=1&r=2#x!"), "a?b=1&c=2 <https://example.com/?q=1&r=2#x>!");
  // 直前が英数字なら、ほかの語の一部なので、リンクにしない。行の頭、記号や日本語の文字の直後は、リンクにする
  assert.equal(autolink("xhttps://example.com/a と shttp://example.com/b"), "xhttps://example.com/a と shttp://example.com/b");
  assert.equal(autolink("https://example.com/a\nhttps://example.com/b"), "<https://example.com/a>\n<https://example.com/b>");
  assert.equal(autolink("先はhttps://example.com/a、(mailto:a@example.com)"), "先は<https://example.com/a>、(<mailto:a@example.com>)");
  assert.equal(autolink("https://example.com/a https://example.com/b"), "<https://example.com/a> <https://example.com/b>");
  // すでにリンクの物、コードの中、[[…]]、アドレスの形でない物は、そのまま
  for (const same of [
    "`https://example.com/a` と書く",
    "[公式](https://example.com/a) と <https://example.com/b>",
    "![図](https://example.com/a.png)",
    "[[https://example.com/a]] ![[a.png]]",
    '<a href="https://example.com/a">x</a>',
    "https:// だけ、mailto: だけ",
    "xhttps://example.com shttp://example.com",
    "ただの文",
  ]) {
    assert.equal(autolink(same), same);
  }
  assert.equal(autolink("[公式](https://example.com/a) と https://example.com/b"), "[公式](https://example.com/a) と <https://example.com/b>");
  // 表と引用は、行ごとに。コードの囲みの中は変えない
  assert.equal(
    mapProseLines("> https://example.com/a\n> ```\n> https://example.com/b\n> ```\n> mailto:a@example.com", autolink),
    "> <https://example.com/a>\n> ```\n> https://example.com/b\n> ```\n> <mailto:a@example.com>",
  );
});

test("記号だけの空のノードを読み書きできる", () => {
  const src = "#\n\n-\n- a\n  -\n  - [ ]\n\n1.\n2. 二\n\n##\n\n- [x]\n";
  let doc = parseMarkdown(src, "t");
  assert.equal(serializeMarkdown(doc), src);
  const kinds: string[] = [];
  walk(doc.root, (n) => void (n.parent && kinds.push(n.kind + ":" + n.text)));
  assert.deepEqual(kinds, ["heading:", "bullet:", "bullet:a", "bullet:", "bullet:", "ordered:", "ordered:二", "heading:", "bullet:"]);
  // 中身を消して空にする
  doc = parseMarkdown("# A\n\n- a\n- b\n  - c\n\n1. 一\n2. 二\n\n## B\n\n- [x] 済み\n", "t");
  for (const [title, line] of [["a", "- "], ["c", "-"], ["一", "1. "], ["B", "##"], ["済み", "- [x] "]]) {
    assert.ok(applyLine(doc.root, find(doc, title), parseLine(line)), title);
    doc = commit(doc);
  }
  assert.equal(serializeMarkdown(doc), "# A\n\n-\n- b\n  -\n\n1.\n2. 二\n\n##\n\n- [x]\n");
  // 文に「-」だけを書くと、空のバレットになる
  doc = parseMarkdown("# A\n\n文\n次\n", "t");
  assert.ok(applyLine(doc.root, find(doc, "文"), parseLine("-")));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# A\n\n-\n\n次\n");
  // 空のノードの下にも足せる
  fill(insertChild(doc.root, find(doc, "")), "子");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# A\n\n-\n  - 子\n\n次\n");
});

test("6 段を超える深さ", () => {
  let doc = parseMarkdown("# 1\n## 2\n### 3\n#### 4\n##### 5\n###### 6\n", "t");
  fill(insertChild(doc.root, find(doc, "6")), "七");
  doc = commit(doc);
  // 6 段目の見出しの下に足すと、見出しにはならず文になる。子を足すとバレットになる
  assert.equal(find(doc, "七").kind, "text");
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

test("動かしたノードの種類は保つ。書けない形になるときだけ変える", () => {
  const src = "# 章\n\n- 理由\n- 別の理由\n\n## 背景\n\n文\n\n### 子 1\n\n### 子 2\n\n## 対策\n";
  // 見出しを箇条書きの下へ。見出しのままではいられないので、バレットになる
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

  // 見出しを、見出し以外の並びの中へ動かすと、見出しのままではいられないので、隣の種類になる
  doc = parseMarkdown("# 章\n\n1. a\n2. b\n\n## 背景\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "背景"), find(doc, "b"), "before"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n1. a\n2. 背景\n3. b\n");

  // 文に子を足すと、親はバレットになる
  doc = parseMarkdown("# 章\n文 1\n文 2\n", "t");
  fill(insertChild(doc.root, find(doc, "文 1")), "子");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n- 文 1\n  - 子\n\n文 2\n");

  // 見出しの下では、文をバレットの並びへ動かしても文のまま、バレットを文の並びへ動かしてもバレットのまま
  doc = parseMarkdown("# 章\n文 1\n文 2\n\n- a\n- b\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "文 2"), find(doc, "b"), "before"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n文 1\n\n- a\n\n文 2\n\n- b\n");
  assert.ok(moveNode(doc.root, find(doc, "b"), find(doc, "文 1"), "before"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n- b\n\n文 1\n\n- a\n\n文 2\n");

  // 番号をバレットの子にしても番号のまま。バレットを文の子にすると、親の文がバレットになる
  doc = parseMarkdown("# 章\n\n文\n\n- a\n- b\n\n1. 一\n2. 二\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "a"), find(doc, "文"), "child"));
  doc = commit(doc);
  assert.ok(moveNode(doc.root, find(doc, "二"), find(doc, "b"), "child"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n- 文\n  - a\n- b\n  1. 二\n\n1. 一\n");
  // 文を項目の子にすると、文のままでは親の続きとして読まれるので、項目になる（隣に項目があればその種類、無ければバレット）
  doc = parseMarkdown("# 章\n\n文 1\n文 2\n\n- a\n- b\n  1. 一\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "文 1"), find(doc, "a"), "child"));
  doc = commit(doc);
  assert.ok(moveNode(doc.root, find(doc, "文 2"), find(doc, "b"), "child"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n- a\n  - 文 1\n- b\n  1. 一\n  2. 文 2\n");

  // 子として足すノードは、必ず子の末尾に置く。子の見出しの後ろに来たバレットは、見出しになる（置く場所が種類より先）
  doc = parseMarkdown("# 章\n\n- a\n\n## 背景\n\n文\n\n### 子\n\n## 対策\n\n- x\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "x"), find(doc, "背景"), "child"));
  doc = commit(doc);
  assert.ok(moveNode(doc.root, find(doc, "a"), find(doc, "章"), "child"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n## 背景\n\n文\n\n### 子\n\n### x\n\n## 対策\n\n## a\n");
  // 子の見出しが無ければ、種類はそのまま末尾に入る
  doc = parseMarkdown("# 章\n\n## 背景\n\n文\n\n## 対策\n\n- x\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "x"), find(doc, "背景"), "child"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n## 背景\n\n文\n\n- x\n\n## 対策\n");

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

test("チェックつきの項目", () => {
  const src = "- [ ] 資料を読む\n  - 子\n* [X] 返信する\n1. [ ] 下書き\n- [/] 途中\n- [ ]\n- [x]続き\n";
  let doc = parseMarkdown(src, "t");
  assert.equal(outline(doc.root), "-[ ] 資料を読む\n  - 子\n-[x] 返信する\n1.[ ] 下書き\n- [/] 途中\n-[ ] \n- [x]続き\n");
  assert.equal(serializeMarkdown(doc), src);
  // 状態だけを変えると、その行の 1 文字だけが変わる（記号 * と大文字の X があった行でも）
  assert.ok(toggleCheck(find(doc, "資料を読む")));
  assert.ok(toggleCheck(find(doc, "返信する")));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), src.replace("- [ ] 資料", "- [x] 資料").replace("* [X] 返信", "* [ ] 返信"));
  // チェックの無いバレットは未チェックのチェックつきになる。見出しと文では何もしない
  doc = parseMarkdown("# 章\n\n文\n\n- a\n", "t");
  assert.ok(toggleCheck(find(doc, "a")));
  assert.ok(!toggleCheck(find(doc, "章")));
  assert.ok(!toggleCheck(find(doc, "文")));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n文\n\n- [ ] a\n");
  // 新しいノードは、チェックつきの隣に合わせて未チェックになる
  doc = parseMarkdown("- [x] a\n  - [x] 子\n- b\n", "t");
  fill(insertSibling(doc.root, find(doc, "a"), false), "新");
  fill(insertChild(doc.root, find(doc, "a")), "孫");
  fill(insertSibling(doc.root, find(doc, "b"), false), "c");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "- [x] a\n  - [x] 子\n  - [ ] 孫\n- [ ] 新\n- b\n- c\n");
  // 見出しの並びへ動かして見出しになったら、チェックは外れる
  doc = parseMarkdown("# 章\n\n- [x] a\n\n## 節\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "a"), find(doc, "節"), "after"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n## 節\n\n## a\n");
});

test("入力欄の 1 行の読み分け", () => {
  assert.deepEqual(parseLine("## 背景"), { kind: "heading", level: 2, marker: "", number: 1, checked: null, text: "背景" });
  assert.deepEqual(parseLine("* 項目 "), { kind: "bullet", level: 0, marker: "*", number: 1, checked: null, text: "項目" });
  assert.deepEqual(parseLine("3) 手順"), { kind: "ordered", level: 0, marker: ")", number: 3, checked: null, text: "手順" });
  assert.deepEqual(parseLine("- [x] 済み"), { kind: "bullet", level: 0, marker: "-", number: 1, checked: true, text: "済み" });
  assert.deepEqual(parseLine("1. [ ] 下書き"), { kind: "ordered", level: 0, marker: ".", number: 1, checked: false, text: "下書き" });
  assert.deepEqual(parseLine("ただの文"), { kind: "text", level: 0, marker: "", number: 1, checked: null, text: "ただの文" });
  assert.equal(parseLine("- ").text, "");
  assert.equal(parseLine("## ").text, "");
  assert.equal(parseLine("- [ ] ").text, "");
  assert.equal(parseLine("#タグ").kind, "text");
  assert.equal(parseLine("####### 7 個").kind, "text");
  // 入力欄に出す記号は、読み直すと同じ種類になる
  const doc = parseMarkdown("# 章\n\n### 飛び\n\n- a\n* [x] b\n\n7. c\n\n文\n", "t");
  const shown = (text: string) => linePrefix(find(doc, text)) + text;
  assert.equal(shown("章"), "# 章");
  assert.equal(shown("飛び"), "### 飛び");
  assert.equal(shown("a"), "- a");
  assert.equal(shown("b"), "* [x] b");
  assert.equal(shown("c"), "7. c");
  assert.equal(shown("文"), "文");
  assert.equal(linePrefix(doc.root), "");
});

test("記号の書き換えで種類と置き場所が変わる", () => {
  // バレット・番号・文どうしは、その場で種類だけが変わる。子は付いてくる
  let doc = parseMarkdown("# 章\n\n- a\n- b\n  - 子\n\n## 節\n", "t");
  assert.ok(rewrite(doc, "a", "1. a"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n1. a\n\n- b\n  - 子\n\n## 節\n");
  assert.ok(rewrite(doc, "b", "5. b2"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n1. a\n2. b2\n   - 子\n\n## 節\n");
  // 同じ番号つきのまま番号を書き換えても、並びの順のまま
  assert.ok(rewrite(doc, "b2", "7. b2"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n1. a\n2. b2\n   - 子\n\n## 節\n");
  // 並びの先頭が番号つきをやめると、後ろの並びが先頭の番号を引き継ぐ
  assert.ok(rewrite(doc, "a", "a"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\na\n\n1. b2\n   - 子\n\n## 節\n");
  // 隣に番号つきが無ければ、打った番号から始める
  doc = parseMarkdown("- a\n- b\n", "t");
  assert.ok(rewrite(doc, "b", "3. b"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "- a\n\n3. b\n");
  // 子のいるバレットの記号を消しても、文は子を持てないのでバレットのまま
  doc = parseMarkdown("- a\n  - 子\n", "t");
  assert.ok(rewrite(doc, "a", "a2"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "- a2\n  - 子\n");
  // チェックの付け外しと、記号の打ち替え
  doc = parseMarkdown("- a\n- [ ] b\n", "t");
  assert.ok(rewrite(doc, "a", "* [x] a"));
  assert.ok(rewrite(doc, "b", "- b"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "* [x] a\n- b\n");

  // # を 1 つ増やす: すぐ上の兄弟の見出しの子の末尾へ（チャンクダウンと同じ）
  const H = "# 章\n\n## 背景\n\n- 理由\n\n### 経緯\n\n## 課題\n\n### 詳細\n\n## 対策\n";
  doc = parseMarkdown(H, "t");
  assert.ok(rewrite(doc, "課題", "### 課題"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n## 背景\n\n- 理由\n\n### 経緯\n\n### 課題\n\n#### 詳細\n\n## 対策\n");
  // # を 1 つ減らす: 親のすぐ下の兄弟へ（チャンクアップと同じ）
  assert.ok(rewrite(doc, "課題", "## 課題"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), H);
  // 2 つ増やす: 上の枝の、打ったレベルより浅いいちばん深い見出しの子になる
  assert.ok(rewrite(doc, "課題", "#### 課題"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n## 背景\n\n- 理由\n\n### 経緯\n\n#### 課題\n\n##### 詳細\n\n## 対策\n");
  // いちばん浅くする: ルートの子になり、元の枝のすぐ下に置かれる
  assert.ok(rewrite(doc, "課題", "# 課題"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n## 背景\n\n- 理由\n\n### 経緯\n\n## 対策\n\n# 課題\n\n## 詳細\n");
  // すぐ上に見出しの兄弟がいなければ、その場でレベルだけが深くなる（飛び階層）
  doc = parseMarkdown("# 章\n\n- a\n\n## 節\n\n## 次\n", "t");
  assert.ok(rewrite(doc, "節", "### 節"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n- a\n\n### 節\n\n## 次\n");

  // 後ろに飛び階層の見出しが続くときは、その後ろに置く（ほかの見出しのレベルを変えない）
  doc = parseMarkdown("## A\n\n### A1\n\n## B\n", "t");
  assert.ok(rewrite(doc, "A1", "# A1"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "## A\n\n## B\n\n# A1\n");

  // 見出し以外を見出しにする: 動くのはそのノードだけで、見出し以外の並びの後ろに置かれる
  doc = parseMarkdown("# 目的\n\n- a\n- b\n  - 子\n- c\n\n## 節\n", "t");
  assert.ok(rewrite(doc, "b", "## b"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 目的\n\n- a\n- c\n\n## b\n\n- 子\n\n## 節\n");
  // 入れ子の中のバレットを見出しにすると、打ったレベルの先祖の下へ出る
  doc = parseMarkdown("# 目的\n\n## 節\n\n- a\n  - b\n    - 孫\n- c\n\n## 次\n", "t");
  assert.ok(rewrite(doc, "b", "## b"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 目的\n\n## 節\n\n- a\n- c\n\n## b\n\n- 孫\n\n## 次\n");
  assert.ok(rewrite(doc, "c", "### c"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 目的\n\n## 節\n\n- a\n\n### c\n\n## b\n\n- 孫\n\n## 次\n");

  // 見出しを見出し以外にする: すぐ上の兄弟の枝の末尾へ。子の見出しもバレットになる
  doc = parseMarkdown(H, "t");
  assert.ok(rewrite(doc, "課題", "- 課題"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n## 背景\n\n- 理由\n\n### 経緯\n\n- 課題\n  - 詳細\n\n## 対策\n");
  // すぐ上に見出しがいなければ、その場で種類だけが変わる
  doc = parseMarkdown(H, "t");
  assert.ok(rewrite(doc, "背景", "背景"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n- 背景\n  - 理由\n  - 経緯\n\n## 課題\n\n### 詳細\n\n## 対策\n");
  // 文字だけの書き換えは 1 行だけ変わる
  doc = parseMarkdown(H, "t");
  assert.ok(rewrite(doc, "経緯", "### 経緯と背景"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), H.replace("### 経緯", "### 経緯と背景"));
});

test("空行の入れ方", () => {
  // 箇条書きの後ろの文は、空行で区切らないと直前の項目の続きになる
  let doc = parseMarkdown("- a\n- b\n", "t");
  fill(insertSibling(doc.root, find(doc, "b"), false), "x");
  assert.ok(rewrite(doc, "x", "文"));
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
  assert.equal(serializeMarkdown(doc), "最初\n");
  doc = parseMarkdown("---\nx: 1\n---\n", "t");
  fill(insertChild(doc.root, doc.root), "最初");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "---\nx: 1\n---\n\n最初\n");
});

test("文の中身が別の記法として読めるときは、読み直した形になる", () => {
  let doc = parseMarkdown("文\n", "t");
  find(doc, "文").text = "- 項目になる";
  doc = settle(doc);
  assert.equal(outline(doc.root), "- 項目になる\n");
  assert.equal(serializeMarkdown(doc), "- 項目になる\n");
});


// ---- コピーと貼り付け ----
/** text のノードを src から選んでコピーしたときの文字。 */
const copy = (doc: MapDoc, ...texts: string[]): string => serializeNodes(doc, texts.map((t) => find(doc, t)));
/** 文字を、text のノードの子の末尾に貼り付ける。 */
const paste = (doc: MapDoc, target: string, text: string): MapDoc => {
  assert.ok(pasteNodes(doc.root, target ? find(doc, target) : doc.root, parseClipboard(text)), "貼り付けられない");
  return commit(doc);
};

test("コピーした文字の形", () => {
  const src = [
    "# 企画",
    "",
    "## 背景",
    "",
    "- 理由",
    "    * 案 A",
    "        * 詳細",
    "    * 案 B",
    "- [x] 済み",
    "",
    "1. 一",
    "2. 二",
    "   ```js",
    "   code",
    "   ```",
    "",
    "### 補足",
    "",
    "文",
    "",
  ].join("\n");
  const doc = parseMarkdown(src, "t");
  // 見出しは # の数のまま。下の中身も付いてくる
  assert.equal(copy(doc, "補足"), "### 補足\n\n文");
  assert.equal(copy(doc, "背景").split("\n")[0], "## 背景");
  assert.ok(copy(doc, "背景").includes("    * 案 A\n        * 詳細"), "触っていない子孫は元の行のまま");
  // 字下げされた項目は、左の字下げだけ詰める。記号は元のまま
  assert.equal(copy(doc, "案 A"), "* 案 A\n    * 詳細");
  assert.equal(copy(doc, "済み"), "- [x] 済み");
  // ブロックを持つ番号つき
  assert.equal(copy(doc, "二"), "2. 二\n   ```js\n   code\n   ```");
  assert.equal(copy(doc, "```js"), "```js\ncode\n```");
  // 複数のノードは文書の順に並べる
  assert.equal(copy(doc, "案 A", "案 B"), "* 案 A\n    * 詳細\n* 案 B");
  assert.equal(copy(doc, "済み", "補足"), "- [x] 済み\n\n### 補足\n\n文");
  // コピーしても元の木と文字は変わらない
  assert.equal(serializeMarkdown(doc), src);
  // CRLF のノートは CRLF で出す
  const crlf = parseMarkdown("- a\r\n  - b\r\n", "t");
  assert.equal(copy(crlf, "a"), "- a\r\n  - b");
});

test("字下げだけの文字はバレットの入れ子にする", () => {
  assert.equal(outlineToMarkdown("企画\n    背景\n        理由\n    方針\n次"), "- 企画\n  - 背景\n    - 理由\n  - 方針\n- 次");
  assert.equal(outlineToMarkdown("a\r\n\tb\r\n\t\tc\r\n"), "- a\n  - b\n    - c");
  // 字下げが無い、1 行だけ、Markdown の記号がある、というときは変換しない
  assert.equal(outlineToMarkdown("a\nb"), null);
  assert.equal(outlineToMarkdown("  a"), null);
  assert.equal(outlineToMarkdown("a\n  - b"), null);
  assert.equal(outlineToMarkdown("# a\n  b"), null);
  assert.equal(outlineToMarkdown("a\n  > b"), null);
  assert.equal(outlineToMarkdown("a\n  1. b"), null);
  assert.equal(outline(parseMarkdown("", "t").root), "");
  const nodes = parseClipboard("企画\n    背景\n        理由");
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].children[0].children[0].text, "理由");
  // 記号も字下げも無い行は、文のノードになる
  assert.deepEqual(parseClipboard("一行目\n二行目").map((n) => n.kind + ":" + n.text), ["text:一行目", "text:二行目"]);
});

test("貼り付けは右半分に落としたときと同じ結果になる", () => {
  const src = "# 企画\n\n## 案\n\n- 詳細\n\n### 検討\n\n- メモ\n\n## 表\n\n| a |\n| - |\n";
  // 見出しの下に見出しを貼ると、相手の 1 段下の見出しになる
  let doc = parseMarkdown(src, "t");
  doc = paste(doc, "検討", "## 貼る\n\n- 中身");
  assert.ok(serializeMarkdown(doc).includes("### 検討\n\n- メモ\n\n#### 貼る\n\n- 中身\n"), serializeMarkdown(doc));

  // バレットの下に見出しを貼ると、子ごとバレットになる
  doc = parseMarkdown(src, "t");
  doc = paste(doc, "メモ", "## 貼る\n\n- 中身\n\n### 下");
  assert.ok(serializeMarkdown(doc).includes("- メモ\n  - 貼る\n    - 中身\n    - 下\n"), serializeMarkdown(doc));

  // 入れ子のバレットを、子の見出しを持つ見出しに貼ると、子の末尾に入る。見出しの後ろなので見出しになり、その子はバレットのまま
  doc = parseMarkdown(src, "t");
  doc = paste(doc, "案", "- A\n  - B");
  assert.equal(
    outline(find(doc, "案")),
    "- 詳細\nH 検討\n  - メモ\nH A\n  - B\n",
  );

  // 子の無い見出しの下に、記号の無い 2 行を貼ると文のノードが 2 つ
  doc = parseMarkdown("# 空\n", "t");
  doc = paste(doc, "空", "一行目\n二行目");
  assert.equal(serializeMarkdown(doc), "# 空\n\n一行目\n二行目\n");

  // 番号つきの並びの下に貼ると、続きの番号になる
  doc = parseMarkdown("- 親\n  1. 一\n  2. 二\n", "t");
  doc = paste(doc, "親", "5. 五\n6. 六");
  assert.equal(serializeMarkdown(doc), "- 親\n  1. 一\n  2. 二\n  3. 五\n  4. 六\n");

  // バレットの並びの下に文を貼ると、バレットになる
  doc = parseMarkdown("- 親\n  - 子\n", "t");
  doc = paste(doc, "親", "文字");
  assert.equal(serializeMarkdown(doc), "- 親\n  - 子\n  - 文字\n");

  // ルートに貼る
  doc = parseMarkdown("# A\n", "t");
  doc = paste(doc, "", "# B\n\n- b");
  assert.equal(serializeMarkdown(doc), "# A\n\n# B\n\n- b\n");

  // 表・コード・引用の下には貼れない
  doc = parseMarkdown(src, "t");
  assert.equal(pasteNodes(doc.root, find(doc, "| a |"), parseClipboard("- x")), null);
  // コードは見出しにできないので、子の見出しを持つ見出しには貼れない
  doc = parseMarkdown(src, "t");
  assert.equal(pasteNodes(doc.root, find(doc, "企画"), parseClipboard("```\ncode\n```")), null);

  // 貼り付けたノードは新しい id になり、元の行は引き継がない
  doc = parseMarkdown("- a\n  - b\n", "t");
  const source = [find(doc, "a")];
  const added = pasteNodes(doc.root, find(doc, "b"), source)!;
  assert.equal(added.length, 1);
  assert.notEqual(added[0].id, source[0].id);
  assert.equal(added[0].raw, null);
  assert.equal(serializeMarkdown(commit(doc)), "- a\n  - b\n    - a\n      - b\n");
});

test("コピーした文字を貼ると、同じ形の枝になる", () => {
  const src = "# 企画\n\n## 背景\n\n- 理由\n    * 案 A\n        * 詳細\n    * 案 B\n- [x] 済み\n\n1. 一\n2. 二\n\n## 先\n";
  for (const title of ["背景", "理由", "案 A", "済み", "二"]) {
    let doc = parseMarkdown(src, "t");
    const text = copy(doc, title);
    const shape = (n: MapNode): string => label(n).replace(/^\d+/, "") + " " + n.text + "\n" + outline(n, 1).replace(/^(\s*)\d+/gm, "$1");
    const before = shape(find(doc, title));
    doc = paste(doc, "先", text);
    const pasted = find(doc, "先").children[find(doc, "先").children.length - 1];
    // 見出しは相手の下の段になるので、種類の印だけ比べる
    assert.equal(shape(pasted), before, title);
  }
});

// ---- 区切り線 ----

test("区切り線は、ふつうの文と同じ場所に読む（いちばん近くに開いている見出しの子）。別の並びへは動かさない", () => {
  const same = (src: string, expected: string) => {
    const doc = parseMarkdown(src, "t");
    assert.equal(outline(doc.root), expected, src);
    assert.equal(serializeMarkdown(doc), src);
    assert.equal(serializeMarkdown(settle(doc)), src);
    return doc;
  };
  // 見出しの間の線は、前の見出しの中のいちばん下。後ろに文が続く線も、書かれた場所のまま
  same("### A\n\na\n\n---\n\n### B\n\n#### B1\n\nb\n\n---\n\n締め\n", "H A\n  T a\n  R ---\nH B\n  H B1\n    T b\n    R ---\n    T 締め\n");
  same("# T\n\n## A\n\na\n\n---\n\n## B\n\nb\n\n---\n\n締め\n- x\n", "H T\n  H A\n    T a\n    R ---\n  H B\n    T b\n    R ---\n    T 締め\n    - x\n");
  // 深い見出しの下の線は、その深い見出しの子（次の見出しの階層へは上げない）。空行が無くても、記号が違っても同じ
  same("# T\n## A\n### A1\na\n\n***\n## B\n### B1\n___\n### B2\n", "H T\n  H A\n    H A1\n      T a\n      R ***\n  H B\n    H B1\n      R ___\n    H B2\n");
  // 続けて並んだ線も、1 本ずつ、同じ場所
  same("## A\n\n---\n* * *\n\n## B\n", "H A\n  R ---\n  R * * *\nH B\n");
  // ノートのいちばん最後の線も、最後の見出しの中
  same("## A\n\na\n\n---\n\n## B\n\nb\n\n---\n", "H A\n  T a\n  R ---\nH B\n  T b\n  R ---\n");
  same("# T\n\na\n\n---\n", "H T\n  T a\n  R ---\n");
  same("# T\n\n## A\n\na\n\n---\n***\n", "H T\n  H A\n    T a\n    R ---\n    R ***\n");
  // 見出しの無いノート、最初の見出しより前の線は、ルートの子
  same("- a\n- b\n\n---\n", "- a\n- b\nR ---\n");
  same("a\n\n---\n\nb\n", "T a\nR ---\nT b\n");
  same("a\n\n---\n\n# T\n", "T a\nR ---\nH T\n");
  // 文と文の間の線は、その文と同じ並び
  same("# T\n\na\n\n---\n\nb\n", "H T\n  T a\n  R ---\n  T b\n");
  same("# T\n\na\n\n---\n\nb\n\n## U\n\n---\n\n## V\n", "H T\n  T a\n  R ---\n  T b\n  H U\n    R ---\n  H V\n");
  // 文のすぐ下の --- は、Markdown では文を見出しにする下線なので、線にしない（文のまま）。項目の中も同じ。空行をはさめば線
  same("文\n---\n\n- 項目\n  ---\n\n- 項目 2\n\n  ---\n", "T 文\nT ---\n- 項目\n  T ---\n- 項目 2\n  R ---\n");
  // 項目の中の線は、その項目の子。リストのあとの、字下げの無い線は、リストを終える
  same("## A\n\n- a\n\n  ---\n\n- b\n---\n\n## B\n", "H A\n  - a\n    R ---\n  - b\n  R ---\nH B\n");
  // 先頭の --- の組は、今までどおりフロントマター
  const front = same("---\ntags: [a]\n---\n\n# T\n\n---\n\n# U\n", "H T\n  R ---\nH U\n");
  assert.equal(front.frontMatter.length, 3);
});

test("区切り線を書く・動かす・消す: 子は持てず、項目の下では字下げした線になり、見出しの後ろに置くと前の見出しの中に入る", () => {
  const land = (doc: MapDoc): MapDoc => {
    const text = serializeMarkdown(doc);
    const next = settle(doc);
    assert.equal(serializeMarkdown(next), text);
    assert.ok(sameTree(next.root, settle(next).root));
    return next;
  };
  const nth = (doc: MapDoc, text: string, at: number): MapNode => {
    const hits: MapNode[] = [];
    walk(doc.root, (n) => void (n.parent && n.text === text && hits.push(n)));
    assert.ok(hits[at], text);
    return hits[at];
  };
  // 入力欄の --- は、区切り線として読む（記号も文字も、書いたとおりに持つ）
  assert.deepEqual(parseLine("---"), { kind: "rule", level: 0, marker: "", number: 1, checked: null, text: "---" });
  assert.equal(parseLine("* * *").kind, "rule");
  assert.equal(parseLine("- - -").kind, "rule");
  assert.equal(parseLine("--").kind, "text");
  assert.equal(parseLine("- --- x").kind, "bullet");

  // 文の後ろに足したノードに --- と書くと、線になる。前後は空行で区切る（下線として読まれない）
  let doc = parseMarkdown("## A\n\n- a1\n- a2\n\n## B\n\nb\n", "t", "space2");
  const fresh = insertSibling(doc.root, find(doc, "b"), false)!;
  assert.ok(applyLine(doc.root, fresh, parseLine("---")));
  const lineId = fresh.id;
  doc = land(doc);
  assert.equal(serializeMarkdown(doc), "## A\n\n- a1\n- a2\n\n## B\n\nb\n\n---\n");
  // 足した場所（文の後ろ）のまま
  assert.equal(outline(doc.root), "H A\n  - a1\n  - a2\nH B\n  T b\n  R ---\n");
  assert.equal(find(doc, "---").id, lineId);
  // 見出しの後ろ（見出しどうしの間）へ動かすと、すぐ前の見出しの中のいちばん下に入る。id は引き継ぐ
  assert.ok(moveNode(doc.root, find(doc, "---"), find(doc, "A"), "after"));
  doc = land(doc);
  assert.equal(outline(doc.root), "H A\n  - a1\n  - a2\n  R ---\nH B\n  T b\n");
  assert.equal(find(doc, "---").id, lineId);
  // 見出しの並びのいちばん下へ動かしても、すぐ前の見出しの中に入る
  assert.ok(moveNode(doc.root, find(doc, "---"), find(doc, "B"), "after"));
  doc = land(doc);
  assert.equal(outline(doc.root), "H A\n  - a1\n  - a2\nH B\n  T b\n  R ---\n");
  assert.equal(find(doc, "---").id, lineId);
  // 見出しより前（見出し以外の並び）に置いた線は、置いた場所のまま
  assert.ok(moveNode(doc.root, find(doc, "---"), find(doc, "a1"), "before"));
  doc = land(doc);
  assert.equal(outline(doc.root), "H A\n  R ---\n  - a1\n  - a2\nH B\n  T b\n");
  // 項目の子に落とすと、字下げした線になる（「- ---」という文にはならない）
  assert.ok(moveNode(doc.root, find(doc, "---"), find(doc, "a1"), "child"));
  doc = land(doc);
  assert.equal(outline(doc.root), "H A\n  - a1\n    R ---\n  - a2\nH B\n  T b\n");
  assert.equal(serializeMarkdown(doc), "## A\n\n- a1\n\n  ---\n\n- a2\n\n## B\n\nb\n");
  // 線は子を持てない
  assert.equal(moveNode(doc.root, find(doc, "a2"), find(doc, "---"), "child"), false);
  doc = parseMarkdown(serializeMarkdown(land(parseMarkdown("## A\n\n- a1\n\n  ---\n", "t"))), "t");
  assert.equal(insertChild(doc.root, find(doc, "---")), null);
  assert.equal(pasteNodes(doc.root, find(doc, "---"), parseClipboard("- x")), null);

  // 線の後ろに足した兄弟は、文で、同じ見出しの中（後ろに見出しが続く線でも、文が続く線でも同じ）
  const NOTE = "## A\n\na\n\n---\n\n## B\n\nb\n\n---\n\n締め\n";
  doc = parseMarkdown(NOTE, "t");
  fill(insertSibling(doc.root, nth(doc, "---", 0), false), "新");
  doc = land(doc);
  assert.equal(serializeMarkdown(doc), NOTE.replace("## B", "新\n\n## B"));
  assert.equal(outline(doc.root), "H A\n  T a\n  R ---\n  T 新\nH B\n  T b\n  R ---\n  T 締め\n");
  doc = parseMarkdown(NOTE, "t");
  fill(insertSibling(doc.root, nth(doc, "---", 1), false), "追記");
  doc = land(doc);
  assert.equal(outline(doc.root), "H A\n  T a\n  R ---\nH B\n  T b\n  R ---\n  T 追記\n  T 締め\n");
  // 線を消しても、後ろの文の場所は変わらない
  doc = parseMarkdown(NOTE, "t");
  removeNode(nth(doc, "---", 1));
  doc = land(doc);
  assert.equal(outline(doc.root), "H A\n  T a\n  R ---\nH B\n  T b\n  T 締め\n");
  // ノートの最後の線の後ろに足した兄弟も、文で、同じ見出しの中
  doc = parseMarkdown("# T\n\na\n\n---\n", "t");
  fill(insertSibling(doc.root, find(doc, "---"), false), "追記");
  doc = land(doc);
  assert.equal(outline(doc.root), "H T\n  T a\n  R ---\n  T 追記\n");
  // 線より前の文を見出しに書き直すと、書き直したノードが、見出し以外の後ろへ回る。線と後ろの文は動かない
  doc = parseMarkdown("a\n\n---\n\nb\n", "t");
  assert.ok(applyLine(doc.root, find(doc, "a"), parseLine("# a")));
  doc = land(doc);
  assert.equal(outline(doc.root), "R ---\nT b\nH a\n");

  // 線を動かしても、ほかのノードはつられて動かない（離れた線と、その後ろの項目は、そのまま）。
  // 見出しのすぐ前（見出しどうしの間）に置いた線は、前の見出しの中に入る
  const DRAG = "# 見た目\n\n## 並べる物\n\n1. 一番目\n\n## ドラッグ\n\n---\n\n- 動かすノード\n\n---\n\n- 落とす先のノード\n  - aaaa\n";
  doc = parseMarkdown(DRAG, "t", "space2");
  assert.equal(outline(doc.root), "H 見た目\n  H 並べる物\n    1. 一番目\n  H ドラッグ\n    R ---\n    - 動かすノード\n    R ---\n    - 落とす先のノード\n      - aaaa\n");
  assert.ok(moveNode(doc.root, nth(doc, "---", 0), find(doc, "ドラッグ"), "before"));
  doc = land(doc);
  assert.equal(outline(doc.root), "H 見た目\n  H 並べる物\n    1. 一番目\n    R ---\n  H ドラッグ\n    - 動かすノード\n    R ---\n    - 落とす先のノード\n      - aaaa\n");
  // 元の場所へ戻しても、ほかのノードは動かない
  assert.ok(moveNode(doc.root, nth(doc, "---", 0), find(doc, "動かすノード"), "before"));
  doc = land(doc);
  assert.equal(outline(doc.root), "H 見た目\n  H 並べる物\n    1. 一番目\n  H ドラッグ\n    R ---\n    - 動かすノード\n    R ---\n    - 落とす先のノード\n      - aaaa\n");
  // 見出しを、線のすぐ前へ動かすと、動かした見出しが文になる（見出しのままだと、後ろの線が、その見出しの中に入ってしまう）
  doc = parseMarkdown("# 題\n\n文\n\n---\n\n## A\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "A"), find(doc, "---"), "before"));
  doc = land(doc);
  assert.equal(outline(doc.root), "H 題\n  T 文\n  T A\n  R ---\n");
  // 線の文字を書き直すと、ふつうのノードになる。記号だけを変えれば、線のまま
  doc = parseMarkdown(NOTE, "t");
  assert.ok(applyLine(doc.root, nth(doc, "---", 1), parseLine("***")));
  doc = land(doc);
  assert.equal(serializeMarkdown(doc), NOTE.replace("b\n\n---", "b\n\n***"));
  assert.ok(applyLine(doc.root, find(doc, "***"), parseLine("- まとめ")));
  doc = land(doc);
  assert.equal(outline(doc.root), "H A\n  T a\n  R ---\nH B\n  T b\n  - まとめ\n  T 締め\n");
  // コピーした線を貼ると、線のまま
  doc = parseMarkdown("## A\n\n---\n\n## B\n\n- b\n", "t", "space2");
  assert.equal(serializeNodes(doc, [find(doc, "---")]), "---");
  assert.ok(pasteNodes(doc.root, find(doc, "b"), parseClipboard("---")));
  doc = land(doc);
  assert.equal(outline(doc.root), "H A\n  R ---\nH B\n  - b\n    R ---\n");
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
    "   - three", "      deep", "-", "> q2", " ", "<!-- c -->", "<!--", "-->", "  <!-- d", "e --> f", "%%",
    "***", "- - -", "  ---", "___", "",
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

/** rules は、区切り線の行を混ぜるか。 */
function randomSource(rules = false): string {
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
    } else if (r < 0.93) {
      src.push("", "```", "code" + i, "```", "");
      depth = 0;
    } else if (r < 0.96) {
      src.push(...(rand() < 0.5 ? ["<!-- c" + i + " -->"] : ["", "<!--", "# c" + i, "-->", ""]));
      depth = 0;
    } else {
      src.push("", "| a" + i + " |", "| - |", "");
      depth = 0;
    }
    if (rules && rand() < 0.25) src.push(...(rand() < 0.7 ? ["", pick(["---", "***", "- - -"]), ""] : [pick(["---", "  ---"])]));
    if (rand() < 0.2) src.push("");
  }
  return src.join("\n") + "\n";
}

/**
 * rules が false: 操作のあとの木が、そのまま、書き出して読み直した木と同じ。
 * rules が true（区切り線を混ぜる）: 見出しの後ろに置いた区切り線は、読み直すと前の見出しの中に入るので、操作のあとの木は読み直すと変わってよい。
 * 書き出した文字が読み直しても変わらないことと、読み直した木がもう変わらないことを確かめる。
 *
 * どちらでも、「つられて動かない」ことを確かめる:
 * - 操作したノード（と、その子孫）のほかは、操作の前と後で親が変わらない。変わってよいのは、区切り線だけ
 * - 区切り線が読み直しで動く先は、見出しの中だけ（`displaced` の others が 0）
 */
function randomEdits(rules: boolean): void {
  let moves = 0;
  let rewrites = 0;
  let pastes = 0;
  const isUnder = (a: MapNode, x: MapNode): boolean => {
    for (let p = x.parent; p; p = p.parent) if (p === a) return true;
    return false;
  };
  for (let n = 0; n < 3000; n++) {
    let doc = parseMarkdown(randomSource(rules), "t");
    for (let step = 0; step < 8; step++) {
      const all: MapNode[] = [];
      walk(doc.root, (x) => all.push(x));
      const node = pick(all);
      const op = Math.floor(rand() * 7);
      const snapshot = serializeMarkdown(doc);
      const parentsBefore = parentIds(doc.root);
      const kindsBefore = new Map<number, string>();
      walk(doc.root, (x) => void kindsBefore.set(x.id, x.kind));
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
        if (isBlock(node)) ok = false;
        else if (rand() < 0.2) ok = toggleCheck(node);
        else {
          const prefix = pick(["", "- ", "* [ ] ", "1. ", "4) [x] ", "# ", "## ", "### ", "#### ", "###### "]);
          ok = applyLine(doc.root, node, parseLine(rules && rand() < 0.2 ? pick(["---", "***"]) : prefix + "re" + step));
          if (ok) rewrites++;
        }
      } else if (op === 5 && node.parent) {
        ok = reorder(doc.root, node, rand() < 0.5 ? 1 : -1);
      } else if (op === 6) {
        // コピーして別のノードに貼る。文字を読み直して貼る場合と、木のまま貼る場合の両方
        const sources = [node, pick(all)].filter((x, i, xs) => x.parent && xs.indexOf(x) === i);
        const tops = sources.filter((x) => !sources.some((y) => y !== x && isUnder(y, x)));
        const target = pick(all);
        if (!tops.length) ok = false;
        else {
          const copied = serializeNodes(doc, tops);
          assert.equal(serializeMarkdown(doc), snapshot, "コピーで文書が変わった");
          ok = pasteNodes(doc.root, target, rand() < 0.5 ? tops : parseClipboard(copied)) !== null;
          if (ok) pastes++;
        }
      }
      // できない操作のあとは、元のテキストから読み直して続ける
      try {
        const placed = parentIds(doc.root);
        if (!ok) doc = parseMarkdown(snapshot, "t");
        else if (!rules) doc = commit(doc);
        else {
          const text = serializeMarkdown(doc);
          doc = settle(doc);
          assert.equal(serializeMarkdown(doc), text, "読み直すと文字が変わる");
          const again = settle(doc);
          assert.ok(sameTree(doc.root, again.root), "読み直した木が、もう一度読み直すと変わる:\n" + text);
          // 読み直しで id が増えたり重なったりしない
          const ids = new Set<number>();
          walk(doc.root, (x) => {
            assert.ok(!ids.has(x.id), "id が重なった");
            ids.add(x.id);
          });
        }
        if (ok) {
          // 読み直しで場所が変わるのは、見出しの後ろに置かれた区切り線が、前の見出しの中に入るときだけ
          assert.equal(displaced(placed, doc.root).others, 0, "見出しの後ろの区切り線のほかで、読み直しでノードの場所が変わった");
          // 操作したノードのほかは、親が変わらない（区切り線を除く）
          walk(doc.root, (x) => {
            const was = parentsBefore.get(x.id);
            if (!x.parent || was === undefined || x.id === node.id) return;
            assert.equal(x.parent.id, was, `操作していないノード「${x.text}」の親が変わった`);
          });
        }
      } catch (e) {
        console.error("op", op, "node", node.text, "before:\n" + snapshot + "\nafter:\n" + serializeMarkdown(doc));
        throw e;
      }
      walk(doc.root, (x) => {
        if (x.kind === "heading" && x.parent) assert.ok(levelOf(x) <= MAX_LEVEL);
        if (x.children.length) assert.ok(!isBlock(x) && (x.kind !== "text" || !x.parent));
      });
    }
  }
  assert.ok(moves > 1000, "移動が十分に試されていない: " + moves);
  assert.ok(rewrites > 1000, "記号の書き換えが十分に試されていない: " + rewrites);
  assert.ok(pastes > 1000, "貼り付けが十分に試されていない: " + pastes);
}

test("ランダムな編集後も、書き出して読み直すと同じ木になる", () => randomEdits(false));

test("区切り線を混ぜたランダムな編集: 書き出した文字は読み直しても変わらず、読み直した木はもう変わらない", () => randomEdits(true));

test("エクスポートの名前: 全体はノートの名前、枝は「ノートの名前 - ノードの文字」", () => {
  assert.equal(exportName("検討メモ", null), "検討メモ");
  assert.equal(exportName("検討メモ", "操作"), "検討メモ - 操作");
  // アイコン、書式の記号、埋め込み、リンクの記法は除く
  assert.equal(exportName("検討メモ", "💡 **大事な** ==案== と `code`"), "検討メモ - 大事な 案 と code");
  assert.equal(exportName("検討メモ", "図 ![[構成図.png]] の説明"), "検討メモ - 図 の説明");
  assert.equal(exportName("検討メモ", "[[関連ノート|関連]] と [公式](https://example.com/a)"), "検討メモ - 関連 と 公式");
  // ファイル名に使えない文字は _ に、長い物は 40 文字で切る
  assert.equal(exportName("検討メモ", "a/b:c?d"), "検討メモ - a_b_c_d");
  assert.equal(exportName("検討メモ", "あ".repeat(60)), "検討メモ - " + "あ".repeat(40));
  // 複数行（コード・引用・表）は 1 行目。文字が残らなければノートの名前だけ
  assert.equal(exportName("検討メモ", "> 引用\n> 2 行目"), "検討メモ - 引用");
  assert.equal(exportName("検討メモ", "![[構成図.png]]"), "検討メモ");
});

test("エクスポートの解像度: ふつうは 2 倍、大きなマップは上限に収める", () => {
  assert.equal(pixelRatioFor(400, 200), 2);
  assert.equal(pixelRatioFor(16000, 100), 1);
  assert.ok(pixelRatioFor(10000, 10000) * 10000 * pixelRatioFor(10000, 10000) * 10000 <= 50_000_000 + 1);
});

async function testPdf(): Promise<void> {
  // 2 × 1 画素（赤、緑）を、100% の大きさ 96 × 48 px の 1 ページにする
  const bytes = new Uint8Array(await buildPdf(new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255]), 2, 1, 96, 48));
  const textOf = (b: Uint8Array) => Array.from(b, (c) => String.fromCharCode(c)).join("");
  const pdf = textOf(bytes);
  assert.ok(pdf.startsWith("%PDF-1.4\n"));
  assert.ok(pdf.endsWith("%%EOF\n"));
  assert.ok(pdf.includes("/Type /Pages /Kids [3 0 R] /Count 1"));
  // 96px = 72pt
  assert.ok(pdf.includes("/MediaBox [0 0 72 36]"));
  assert.ok(pdf.includes("/Width 2 /Height 1 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode"));
  assert.ok(pdf.includes("q 72 0 0 36 0 0 cm /Im0 Do Q"));
  // xref の位置が、それぞれの obj の先頭を指している
  const xref = Number(/startxref\n(\d+)\n/.exec(pdf)![1]);
  assert.equal(pdf.slice(xref, xref + 4), "xref");
  const rows = pdf.slice(xref).split("\n").slice(3, 8);
  rows.forEach((row, i) => assert.equal(pdf.slice(Number(row.slice(0, 10))).split("\n")[0], `${i + 1} 0 obj`));
  // 絵の中身を伸ばすと、元の RGB に戻る
  const length = Number(/\/Length (\d+) >>\nstream\n/.exec(pdf)![1]);
  const start = pdf.indexOf("stream\n") + 7;
  const stream = new Blob([bytes.slice(start, start + length)]).stream().pipeThrough(new DecompressionStream("deflate"));
  assert.deepEqual(Array.from(new Uint8Array(await new Response(stream).arrayBuffer())), [255, 0, 0, 0, 255, 0]);
  passed++;
}

testPdf().then(
  () => console.log(`markdown: ${passed} tests passed`),
  (e) => {
    console.error("FAIL: PDF は、絵 1 枚を 1 ページに置く");
    console.error(e);
    process.exit(1);
  },
);
