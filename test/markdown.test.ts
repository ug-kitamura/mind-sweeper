import { strict as assert } from "node:assert";
import {
  hasMark,
  linePrefix,
  commentInner,
  isCommentOnly,
  matchHeading,
  normalizeBlock,
  nodeLines,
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
import { findEmbeds, findMedia, mediaKind, mediaName, stripMedia, youtubeVideo } from "../src/domain/media";
import { autolink, embedText, embedsToLinks, mapProseLines, namedLink, findYouTubeLinks } from "../src/domain/links";
import { buildPdf, pixelRatioFor } from "../src/ui/widgets/export-image";
import { EXPORT_TARGETS, exportFolder, exportName } from "../src/domain/names";
import { NODE_ICONS, hasIcon, splitIcon, toggleIcon } from "../src/domain/icons";
import { IndentUnit, MAX_LEVEL, MapDoc, MapNode, NodeKind, isBlock, levelOf, sameTree, walk } from "../src/domain/tree";
import { applyLine, insertChild, insertSibling, moveNode, pasteNodes, removeNode, reorder, settle, toggleCheck } from "../src/domain/operations";
import { displaced, parentIds } from "../src/domain/placement";

/**
 * The tests in this file are written for the shape with the "Default indentation" setting at 2 spaces (the first nested line in a note without indentation gets 2 spaces).
 * The default (tab) and the rule of following the note's indent are checked in the "indent of newly written lines" tests.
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
/** The same operation as rewriting one line by editing. */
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
/** Run after an operation. Also checks that the tree written out and re-parsed equals the tree after the operation. */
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

test("Recognizing headings", () => {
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

test("Reading the structure", () => {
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

test("How parent and child are decided", () => {
  const doc = parseMarkdown("###### 深い\n- a\n  - b\n    - c\n      文\n", "t");
  assert.equal(outline(doc.root), "H 深い\n  - a\n    - b\n      - c\n        T 文\n");
  // An under-indented continuation line is read as a child of the previous item
  const lazy = parseMarkdown("- a\n続き\n\n別の段落\n", "t");
  assert.equal(outline(lazy.root), "- a\n  T 続き\nT 別の段落\n");
  const tabs = parseMarkdown("* a\n\t* b\n\t\t1) c\n* d\n", "t");
  assert.equal(outline(tabs.root), "- a\n  - b\n    1) c\n- d\n");
  assert.equal(tabs.indent, "tab");
  // A task item is read as a bullet that has a checkbox state
  const task = parseMarkdown("- [ ] やること\n- [x] 済み\n", "t");
  assert.equal(outline(task.root), "-[ ] やること\n-[x] 済み\n");
  // A rule is a rule node. "#tag" is text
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

test("A comment is read as one node", () => {
  // One line and several lines. A "# ", "- " or code fence inside is not a heading, item or code
  let doc = parseMarkdown("# A\n<!-- メモ -->\n\n<!--\n# 下書き\n\n- 案\n```\n-->\n文\n", "t");
  assert.equal(outline(doc.root), ["H A", "  M <!-- メモ -->", "  M <!--", "  T 文", ""].join("\n"));
  assert.equal(find(doc, "<!--").text, "<!--\n# 下書き\n\n- 案\n```\n-->");
  assert.ok(isBlock(find(doc, "<!--")));

  // Obsidian comments, and comments written one after another
  doc = parseMarkdown("%% 非公開 %%\n%%\n# 中\n%%\n<!-- a --> <!-- b -->\n", "t");
  assert.equal(outline(doc.root), ["M %% 非公開 %%", "M %%", "M <!-- a --> <!-- b -->", ""].join("\n"));

  // An unclosed comment, and a line with text after it, are text as before. Later lines are read normally
  doc = parseMarkdown("<!-- 途中\n# 見出し\n<!-- メモ --> 続きの文\n%%\n", "t");
  assert.equal(outline(doc.root), ["T <!-- 途中", "H 見出し", "  T <!-- メモ --> 続きの文", "  T %%", ""].join("\n"));
  // When text follows on the closing line, it is not a comment either
  doc = parseMarkdown("<!-- a\nb --> c\n", "t");
  assert.equal(outline(doc.root), ["T <!-- a", "T b --> c", ""].join("\n"));

  // A comment under an item is that item's child. Even when under-indented, it is not a continuation of the previous item
  doc = parseMarkdown("- a\n  <!-- 子 -->\n- b\n<!-- 外 -->\n", "t");
  assert.equal(outline(doc.root), ["- a", "  M <!-- 子 -->", "- b", "M <!-- 外 -->", ""].join("\n"));
  // When an item's text is only a comment, it stays an item (only shown dimmed, as a comment)
  doc = parseMarkdown("- <!-- メモ -->\n# %% 見出し %%\n", "t");
  assert.equal(outline(doc.root), ["- <!-- メモ -->", "H %% 見出し %%", ""].join("\n"));
  assert.ok(isCommentOnly("<!-- メモ -->") && isCommentOnly("%% 見出し %%") && isCommentOnly("<!-- a --> %%b%%"));
  assert.ok(!isCommentOnly("文 <!-- メモ -->") && !isCommentOnly("<!-- メモ --> 文") && !isCommentOnly("<!-- メモ") && !isCommentOnly(""));

  // The content without markers and surrounding whitespace (the caret when editing starts, and the range selected by a long press)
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

test("A comment moves as a whole. When edited, it takes the re-parsed shape", () => {
  const src = "# A\n\n<!--\n  メモ\n-->\n\n- 項目\n  - 子\n";
  // Editing other nodes does not change the comment's lines or the blank lines around it
  let doc = parseMarkdown(src, "t");
  find(doc, "子").text = "子 2";
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), src.replace("子", "子 2"));

  // Moved under an item, it becomes an indented comment. It cannot have children
  assert.ok(moveNode(doc.root, find(doc, "<!--"), find(doc, "項目"), "child"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# A\n\n- 項目\n  - 子 2\n\n  <!--\n    メモ\n  -->\n");
  assert.equal(find(doc, "<!--").kind, "comment");
  assert.equal(insertChild(doc.root, find(doc, "<!--")), null);
  assert.ok(!moveNode(doc.root, find(doc, "子 2"), find(doc, "<!--"), "child"));

  // Deleting the closing marker makes it text. Writing a comment in text makes it a comment
  doc = parseMarkdown("# A\n\n<!-- メモ -->\n\n文\n", "t");
  find(doc, "<!-- メモ -->").text = "<!-- メモ";
  doc = settle(doc);
  assert.equal(outline(doc.root), ["H A", "  T <!-- メモ", "  T 文", ""].join("\n"));
  find(doc, "文").text = "%% 文 %%";
  doc = settle(doc);
  assert.equal(outline(doc.root), ["H A", "  T <!-- メモ", "  M %% 文 %%", ""].join("\n"));
});

test("Unchanged, it goes back to exactly the same text", () => {
  for (const text of ROUND_TRIP) {
    const doc = parseMarkdown(text, "t");
    assert.equal(serializeMarkdown(doc), text, JSON.stringify(text));
    // The same when written after cloning the re-parsed tree
    assert.equal(serializeMarkdown(settle(doc)), text, JSON.stringify(text));
  }
});

test("Changing one character changes just one line", () => {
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

test("The marker kind and the indent are kept", () => {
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

test("Indent of newly written lines: follows the note's indent (tab, 4 spaces, 2 spaces)", () => {
  /** Adds a child "新" to the childless item "別" and writes out. The setting's default is made different from the note's indent. */
  const addUnder = (src: string, unit: IndentUnit, parent = "別"): string => {
    let doc = parseMarkdown(src, "t", unit);
    fill(insertChild(doc.root, find(doc, parent)), "新");
    doc = commit(doc);
    return serializeMarkdown(doc);
  };
  // A 4-space note. Even with the setting at tab, the note is followed
  assert.equal(parseMarkdown("- 親\n    - 子\n- 別\n", "t", "tab").indent, "space4");
  assert.equal(addUnder("- 親\n    - 子\n- 別\n", "tab"), "- 親\n    - 子\n- 別\n    - 新\n");
  // A tab note
  assert.equal(addUnder("- 親\n\t- 子\n- 別\n", "space2"), "- 親\n\t- 子\n- 別\n\t- 新\n");
  // A 2-space note
  assert.equal(addUnder("- 親\n  - 子\n- 別\n", "tab"), "- 親\n  - 子\n- 別\n  - 新\n");
  // Deep down: one unit is added to the parent's indent
  assert.equal(addUnder("- 親\n    - 別\n", "tab"), "- 親\n    - 別\n        - 新\n");
  assert.equal(addUnder("- 親\n\t- 別\n", "space2"), "- 親\n\t- 別\n\t\t- 新\n");
  // Under a numbered item: even with the 2-space unit, it indents to the parent's content column (3 columns). 4 spaces and tab reach it as they are
  assert.equal(addUnder("- 親\n  - 子\n\n1. 別\n", "tab"), "- 親\n  - 子\n\n1. 別\n   - 新\n");
  assert.equal(addUnder("- 親\n    - 子\n\n1. 別\n", "tab"), "- 親\n    - 子\n\n1. 別\n    - 新\n");
  assert.equal(addUnder("- 親\n\t- 子\n\n1. 別\n", "space2"), "- 親\n\t- 子\n\n1. 別\n\t- 新\n");
  // Where there are siblings, their indent is followed (the unit is not used)
  assert.equal(
    addUnder("- 親\n\t- 子\n\t- 子 2\n- 別\n  - 兄\n", "tab", "別"),
    "- 親\n\t- 子\n\t- 子 2\n- 別\n  - 兄\n  - 新\n",
  );
  // A node moved under a childless item is written with the same indent too
  let doc = parseMarkdown("- 親\n    - 子\n- 別\n- 動く\n", "t", "tab");
  assert.ok(moveNode(doc.root, find(doc, "動く"), find(doc, "別"), "child"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "- 親\n    - 子\n- 別\n    - 動く\n");
});

test("How the note's indent is recognized: a majority vote of nested lines. If none, the setting's default", () => {
  const unitOf = (src: string): IndentUnit | null => parseMarkdown(src, "t", "tab").indent;
  // A note with no nested lines is undecided (the setting's default is used)
  assert.equal(unitOf(""), null);
  assert.equal(unitOf("# 章\n\n- a\n- b\n\n文\n"), null);
  for (const unit of ["tab", "space4", "space2"] as const) {
    let doc = parseMarkdown("- 項目\n", "t", unit);
    assert.equal(doc.defaultIndent, unit);
    fill(insertChild(doc.root, find(doc, "項目")), "新");
    doc = commit(doc);
    const step = { tab: "\t", space4: "    ", space2: "  " }[unit];
    assert.equal(serializeMarkdown(doc), "- 項目\n" + step + "- 新\n");
    // After writing out, it reads as that note's indent. The setting's value carries over too
    assert.equal(doc.indent, unit);
    assert.equal(doc.defaultIndent, unit);
  }
  // The default argument is tab
  assert.equal(parseWithDefault("- 項目\n", "t").defaultIndent, "tab");
  // 3 columns or fewer is 2 spaces, 4 or more is 4 spaces
  assert.equal(unitOf("- a\n  - b\n"), "space2");
  assert.equal(unitOf("- a\n   - b\n"), "space2");
  assert.equal(unitOf("- a\n    - b\n"), "space4");
  assert.equal(unitOf("- a\n      - b\n"), "space4");
  assert.equal(unitOf("1. a\n   - b\n"), "space2");
  assert.equal(unitOf("1. a\n    - b\n"), "space4");
  // Indented text following an item counts too
  assert.equal(unitOf("- a\n    続きの文\n"), "space4");
  // Exactly the width of the number and the space, when 4 columns or more, could be either, so it is not counted
  assert.equal(unitOf("10. a\n    - b\n"), null);
  assert.equal(unitOf("10. a\n    - b\n- c\n  - d\n"), "space2");
  assert.equal(unitOf("10. a\n\t- b\n"), "tab");
  // A mixed note takes the majority. On a tie, the one seen first
  assert.equal(unitOf("- a\n    - b\n    - c\n        - d\n- e\n\t- f\n"), "space4");
  assert.equal(unitOf("- a\n\t- b\n- c\n    - d\n    - e\n"), "space4");
  assert.equal(unitOf("- a\n\t- b\n- c\n    - d\n"), "tab");
  assert.equal(unitOf("- a\n  - b\n- c\n\t- d\n"), "space2");
  // Indented lines under a heading are not counted (they are not nested under an item)
  assert.equal(unitOf("# 章\n\n   文\n"), null);
  // Copied text is written with the note's indent too
  const doc = parseMarkdown("- 親\n\t- 子\n\t\t- 孫\n", "t", "space2");
  assert.equal(serializeNodes(doc, [find(doc, "子")]), "- 子\n\t- 孫");
});

test("Bullet markers and number delimiters: written back as they were; a new one borrows from the neighbor and the parent", () => {
  // `-` `*` `+` are all bullets; `.` and `)` are both numbered. Unchanged, they stay as they were
  const src = "- a\n* b\n+ c\n\n1. 一\n\n1) 壱\n";
  let doc = parseMarkdown(src, "t");
  assert.equal(outline(doc.root), "- a\n- b\n- c\n1. 一\n1) 壱\n");
  assert.equal(serializeMarkdown(doc), src);
  // Adding a sibling in a run of `*`: borrows from the sibling just above
  doc = parseMarkdown("* A\n* B\n", "t");
  fill(insertSibling(doc.root, find(doc, "A"), false), "新");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "* A\n* 新\n* B\n");
  // With no sibling above, borrows from the sibling just below
  doc = parseMarkdown("# 章\n\n+ A\n", "t");
  fill(insertSibling(doc.root, find(doc, "A"), true), "新");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n+ 新\n+ A\n");
  // With no sibling, borrows from the parent
  doc = parseMarkdown("* 親\n", "t");
  fill(insertChild(doc.root, find(doc, "親")), "新");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "* 親\n  * 新\n");
  // With nothing to match, `-`
  doc = parseMarkdown("# 章\n\n文\n", "t");
  fill(insertChild(doc.root, find(doc, "文")), "新");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n- 文\n  - 新\n");
  // The number delimiter is borrowed from the neighbor too. If none, `.`
  doc = parseMarkdown("1) 一\n2) 二\n", "t");
  fill(insertSibling(doc.root, find(doc, "一"), false), "新");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "1) 一\n2) 新\n3) 二\n");
});

test("A new node's kind matches its neighbor", () => {
  let doc = parseMarkdown("# A\n\n## 背景\n\n## 対策\n文 1\n文 2\n\n1. 一\n2. 二\n3. 三\n", "t");
  fill(insertSibling(doc.root, find(doc, "背景"), false), "課題");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# A\n\n## 背景\n\n## 課題\n\n## 対策\n文 1\n文 2\n\n1. 一\n2. 二\n3. 三\n");
  fill(insertSibling(doc.root, find(doc, "文 1"), false), "文 1.5");
  doc = commit(doc);
  assert.ok(serializeMarkdown(doc).includes("## 対策\n文 1\n文 1.5\n文 2\n"));
  fill(insertChild(doc.root, find(doc, "背景")), "理由");
  doc = commit(doc);
  // Under a heading with nothing to match, it becomes text
  assert.ok(serializeMarkdown(doc).includes("## 背景\n\n理由\n\n## 課題"), serializeMarkdown(doc));
  fill(insertSibling(doc.root, find(doc, "二"), false), "二の次");
  doc = commit(doc);
  assert.ok(serializeMarkdown(doc).endsWith("1. 一\n2. 二\n3. 二の次\n4. 三\n"), serializeMarkdown(doc));
  // Added as a child, it matches the last child
  fill(insertChild(doc.root, find(doc, "A")), "末尾");
  doc = commit(doc);
  assert.equal(find(doc, "末尾").kind, "heading");
  assert.ok(serializeMarkdown(doc).endsWith("4. 三\n\n## 末尾\n"), serializeMarkdown(doc));
  // Adding before
  fill(insertSibling(doc.root, find(doc, "一"), true), "零");
  doc = commit(doc);
  assert.ok(serializeMarkdown(doc).includes("1. 零\n2. 一\n3. 二\n4. 二の次\n5. 三\n"), serializeMarkdown(doc));
});

test("With nothing to match: text under the root and headings, bullet under items", () => {
  // The first child under an item is a bullet (indented text is read as a continuation of the parent in Markdown)
  let doc = parseMarkdown("# A\n\n- a\n\n1. 一\n", "t");
  fill(insertChild(doc.root, find(doc, "a")), "子");
  fill(insertChild(doc.root, find(doc, "一")), "孫");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# A\n\n- a\n  - 子\n\n1. 一\n   - 孫\n");
  // Adding a child to text makes the text a bullet, and the child a bullet too
  doc = parseMarkdown("# A\n\n文\n", "t");
  fill(insertChild(doc.root, find(doc, "文")), "子");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# A\n\n- 文\n  - 子\n");
  // Next to code or a table: text under a heading, bullet under an item
  doc = parseMarkdown("# A\n\n```\ncode\n```\n\n- a\n\n  ```\n  inner\n  ```\n", "t");
  const blocks: MapNode[] = [];
  walk(doc.root, (n) => void (isBlock(n) && blocks.push(n)));
  assert.equal(blocks.length, 2);
  fill(insertSibling(doc.root, blocks[0], true), "前");
  fill(insertSibling(doc.root, blocks[1], false), "後");
  doc = commit(doc);
  assert.equal(find(doc, "前").kind, "text");
  assert.equal(find(doc, "後").kind, "bullet");
  // If the root has only headings under it, it matches the headings
  doc = parseMarkdown("# A\n", "t");
  fill(insertChild(doc.root, doc.root), "B");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# A\n\n# B\n");
});

test("A whitespace-only line is not a node. Text with no text stays as '...'", () => {
  // An indent-only line left by another tool is read as a blank line and written back as it is
  const src = "# A\n\n文\n\t\n次\n \n- a\n  \n  - b\n";
  let doc = parseMarkdown(src, "t");
  assert.equal(outline(doc.root), "H A\n  T 文\n  T 次\n  - a\n    - b\n");
  assert.equal(serializeMarkdown(doc), src);
  // Text with no text cannot stay as a line, so it becomes the placeholder
  doc = parseMarkdown("# A\n\n文\n", "t");
  assert.ok(insertSibling(doc.root, find(doc, "文"), false));
  assert.equal(serializeMarkdown(doc), "# A\n\n文\n...\n");
});

test("Toggles bold, italic and highlight on the whole text", () => {
  assert.equal(toggleMark("文", "bold"), "**文**");
  assert.equal(toggleMark("**文**", "bold"), "文");
  assert.equal(toggleMark("文", "italic"), "*文*");
  assert.equal(toggleMark("文", "highlight"), "==文==");
  // They can be stacked. Only that mark is removed
  assert.equal(toggleMark("**文**", "italic"), "***文***");
  assert.equal(toggleMark("***文***", "highlight"), "==***文***==");
  assert.equal(toggleMark("==***文***==", "bold"), "==*文*==");
  assert.ok(hasMark("==***文***==", "bold") && hasMark("==***文***==", "italic") && hasMark("==***文***==", "highlight"));
  // A mark on only part is not a mark on the whole. Wrapping the whole removes the same markers inside
  assert.equal(hasMark("**a** と **b**", "bold"), false);
  assert.equal(toggleMark("**a** と **b**", "bold"), "**a と b**");
  assert.equal(toggleMark("==a== と b", "highlight"), "==a と b==");
  // Italic uses _ when the text contains *
  assert.equal(toggleMark("a *b* c", "italic"), "_a *b* c_");
  assert.equal(toggleMark("_a *b* c_", "italic"), "a *b* c");
  // Nothing happens when there is no text
  assert.equal(toggleMark("", "bold"), "");
});

test("Adds, removes and replaces the leading icon", () => {
  // 21 icons; every three are one row of the panel, and a row holds one category
  assert.equal(
    NODE_ICONS.map((icon) => icon.emoji.replace("\uFE0F", "")).join(" "),
    "💡 ⭐ \u2764 ❓ ❗ \u26A0 \u2714 ❌ \u270F 🚩 📌 🔍 👍 🙏 🔥 🙂 😃 😐 😞 🤖 👤",
  );
  // The drawings of ❗ and ❓ are the bare marks, without a circle
  for (const id of ["important", "question"]) assert.ok(!NODE_ICONS.find((icon) => icon.id === id)?.svg.includes("<circle"));
  // The person, the magnifying glass and the pencil (with or without the selector) are read as icons
  assert.equal(toggleIcon("司書に聞く", "person"), "👤 司書に聞く");
  assert.equal(splitIcon("🔍 調べる").icon?.id, "magnifier");
  assert.equal(toggleIcon("下書き", "pencil"), "\u270F\uFE0F 下書き");
  assert.equal(toggleIcon("\u270F 下書き", "pencil"), "下書き");
  // An emoji outside the list stays text (the right-pointing magnifying glass, a rocket)
  assert.equal(splitIcon("🔎 調べる").icon, null);
  assert.equal(toggleIcon("🚀 発進", "idea"), "💡 🚀 発進");
  assert.equal(toggleIcon("案", "idea"), "💡 案");
  assert.equal(toggleIcon("💡 案", "idea"), "案");
  assert.equal(toggleIcon("💡 案", "star"), "⭐ 案");
  assert.equal(toggleIcon("", "idea"), "💡");
  assert.equal(toggleIcon("💡", "idea"), "");
  // An emoji in the middle, and one directly followed by text, are not leading icons
  assert.equal(toggleIcon("案 💡 その 2", "idea"), "💡 案 💡 その 2");
  assert.equal(splitIcon("💡案").icon, null);
  assert.equal(toggleIcon("💡案", "idea"), "💡 💡案");
  // The variation selector (U+FE0F) is optional. It is written with the selector
  assert.equal(toggleIcon("\u26A0 注意", "warning"), "注意");
  assert.equal(toggleIcon("\u26A0\uFE0F 注意", "warning"), "注意");
  assert.equal(toggleIcon("注意", "warning"), "\u26A0\uFE0F 注意");
  assert.ok(hasIcon("\u26A0 注意", "warning") && !hasIcon("注意 \u26A0", "warning"));
  // Every icon can be added and read, and removing it restores the original
  for (const icon of NODE_ICONS) {
    const text = toggleIcon("文", icon.id);
    assert.equal(splitIcon(text).icon, icon);
    assert.equal(splitIcon(text).rest, "文");
    assert.equal(toggleIcon(text, icon.id), "文");
  }
  // In the file it stays as an emoji after the leading marker
  const doc = parseMarkdown("## 方針\n\n- [ ] 資料を読む\n-\n", "t");
  const [h] = doc.root.children;
  h.text = toggleIcon(h.text, "idea");
  h.children[0].text = toggleIcon(h.children[0].text, "star");
  h.children[1].text = toggleIcon(h.children[1].text, "idea");
  assert.equal(serializeMarkdown(settle(doc)), "## 💡 方針\n\n- [ ] ⭐ 資料を読む\n- 💡\n");
});

test("Marks on the whole text skip the leading icon", () => {
  assert.equal(toggleMark("💡 案", "bold"), "💡 **案**");
  assert.equal(toggleMark("💡 **案**", "bold"), "💡 案");
  assert.ok(hasMark("💡 **案**", "bold") && !hasMark("💡 案", "bold"));
  assert.equal(toggleMark("💡 **案**", "highlight"), "💡 ==**案**==");
  // A node with only an icon is not changed
  assert.equal(toggleMark("💡", "bold"), "💡");
  // Adding an icon to text that already has a mark puts it at the start, outside the mark
  assert.equal(toggleIcon("**案**", "idea"), "💡 **案**");
});

test("Toggles a mark on a range", () => {
  const run = (text: string, part: string, mark: Parameters<typeof toggleMarkRange>[3]) => {
    const at = text.indexOf(part);
    const r = toggleMarkRange(text, at, at + part.length, mark);
    return r && r.text + " | " + r.text.slice(r.start, r.end);
  };
  assert.equal(run("背景と目的", "目的", "bold"), "背景と**目的** | 目的");
  assert.equal(run("背景と**目的**", "目的", "bold"), "背景と目的 | 目的");
  assert.equal(run("背景と**目的**", "**目的**", "bold"), "背景と目的 | 目的");
  // Whitespace at the ends is moved outside the markers
  assert.equal(run("a b c", " b ", "bold"), "a **b** c | b");
  assert.equal(run("a   c", "  ", "bold"), null);
  assert.equal(toggleMarkRange("abc", 1, 1, "bold"), null);
  // For italic, a * that is part of the ** of bold is not seen as a marker
  assert.equal(run("**目的**", "目的", "italic"), "***目的*** | 目的");
  assert.equal(run("***目的***", "目的", "italic"), "**目的** | 目的");
  assert.equal(run("***目的***", "目的", "bold"), "*目的* | 目的");
  assert.equal(run("a *b* c", "b", "italic"), "a b c | b");
  assert.equal(run("a _b_ c", "b", "italic"), "a b c | b");
  assert.equal(run("a b c", "b", "highlight"), "a ==b== c | b");
  assert.equal(run("a ==b== c", "b", "highlight"), "a b c | b");
  assert.equal(run("npm run build を実行", "npm run build", "code"), "`npm run build` を実行 | npm run build");
  assert.equal(run("`npm` を実行", "npm", "code"), "npm を実行 | npm");
  // The same when selected backwards
  assert.deepEqual(toggleMarkRange("背景と目的", 5, 3, "bold"), { text: "背景と**目的**", start: 5, end: 7 });
});

test("Reads image and video embeds", () => {
  const read = (text: string) => findMedia(text).map((r) => r.kind + ":" + r.link);
  assert.deepEqual(read("構成の図 ![[構成図.png]]"), ["image:構成図.png"]);
  assert.deepEqual(read("![[img/a.JPG|200]] と ![[b.gif]] と ![[c.mp4#t=3]]"), ["image:img/a.JPG", "motion:b.gif", "video:c.mp4"]);
  assert.deepEqual(read("![横長](img/wide.jpg) ![](<a b.webm> \"題\") ![x](https://example.com/p.png?w=10)"), [
    "image:img/wide.jpg",
    "video:a b.webm",
    "image:https://example.com/p.png?w=10",
  ]);
  // Embeds that are neither images nor videos, ordinary links, and anything inside code are not read
  assert.deepEqual(read("![[メモ]] ![[資料.pdf]] [[構成図.png]] [図](a.png) `![[a.png]]` ``![](b.png)``"), []);
  assert.equal(mediaKind("a.PNG"), "image");
  assert.equal(mediaKind("a.png.txt"), null);
  assert.equal(mediaName("img/a%20b.png?x=1"), "a b.png");
  // The text without the syntax. Surrounding whitespace is collapsed to one space
  const text = "写真 ![横長](img/wide.jpg) と ![[構成図.png|200]]";
  assert.equal(stripMedia(text, findMedia(text)), "写真 と");
  assert.equal(stripMedia("![[a.png]]", findMedia("![[a.png]]")), "");
  assert.equal(stripMedia("a  b", []), "a  b");
  // What was not found is left
  assert.equal(stripMedia(text, findMedia(text).slice(1)), "写真 ![横長](img/wide.jpg) と");
  // Inside a table "|" is written as "\\|". The "\\" is not part of the path
  assert.deepEqual(read("| 表 | ![[構成図.png\\|80]] |"), ["image:構成図.png"]);
  // A path may hold a pair of parentheses, a title may be in any quotes, and a text may hold a pair of brackets
  assert.deepEqual(read("![](photo%20(1).png) ![](a(b)c(d).gif) (![x](b.png))"), ["image:photo%20(1).png", "motion:a(b)c(d).gif", "image:b.png"]);
  assert.deepEqual(read("![a](a.png 'x') ![a](b.png (x)) ![図 [1]](c.png)"), ["image:a.png", "image:b.png", "image:c.png"]);
  // What follows "#" is not part of the path in either form
  assert.deepEqual(read("![](c.mp4#t=3) ![](メモ.md#図.png)"), ["video:c.mp4"]);
  // An escaped "!" does not embed; an escaped backslash before it changes nothing
  assert.deepEqual(read("\\![[a.png]] \\![](b.png) \\\\![[c.png]]"), ["image:c.png"]);
});

test("YouTube videos: every form of the address gives the id and the start time", () => {
  const id = "a-B_defgh1k";
  const read = (address: string) => {
    const video = youtubeVideo(address);
    return video && `${video.id} ${video.start}`;
  };
  for (const address of [
    `https://www.youtube.com/watch?v=${id}`, `http://youtube.com/watch?v=${id}`, `https://m.youtube.com/watch?app=desktop&v=${id}&list=PL1`,
    `https://music.youtube.com/watch?v=${id}`, `HTTPS://WWW.YouTube.com/watch?v=${id}`, `https://www.youtube.com/watch/?v=${id}#x`,
    `https://youtu.be/${id}`, `https://youtu.be/${id}?si=abc`, `https://www.youtube.com/shorts/${id}`, `https://www.youtube.com/live/${id}?feature=share`,
    `https://www.youtube.com/embed/${id}/`, `https://www.youtube-nocookie.com/embed/${id}`, `https://youtube-nocookie.com/embed/${id}`,
  ]) assert.equal(read(address), id + " 0", address);
  for (const [time, seconds] of [
    ["?t=90", 90], ["?t=90s", 90], ["?t=1m30s", 90], ["?t=1h2m3s", 3723], ["?t=2m", 120], ["?start=45", 45], ["?si=x&t=7", 7], ["#t=90", 90], ["?t=0", 0],
    ["?t=", 0], ["?t=abc", 0], ["?t=-5", 0], ["?t=1e9", 0], ["?t=" + "9".repeat(400), 0], ["?t=5&autoplay=1%22", 5],
  ] as const) assert.equal(read(`https://youtu.be/${id}${time}`), `${id} ${seconds}`, time);
  for (const other of [
    // The id has 11 characters of its own alphabet
    "https://youtu.be/short", `https://youtu.be/${id}x`, "https://youtu.be/abc%22defghi", "https://www.youtube.com/watch?v=", "https://www.youtube.com/watch",
    // Playlists, channels, and the two words of 11 letters that stand where an id would
    "https://www.youtube.com/playlist?list=PL1234567890", "https://www.youtube.com/@channel", "https://www.youtube.com/channel/UCabcdefghi", "https://www.youtube.com/",
    "https://www.youtube.com/embed/videoseries?list=PL1", "https://www.youtube.com/embed/live_stream?channel=UC1", `https://www.youtube.com/user/${id}`, `https://youtu.be/a/${id}`,
    // Hosts that only look like it
    `https://youtube.com.example.org/watch?v=${id}`, `https://example.org/youtube.com/watch?v=${id}`, `https://notyoutube.com/watch?v=${id}`, `https://youtu.be.example.org/${id}`,
    `https://youtube.com@example.org/watch?v=${id}`, `https://@youtube.com/watch?v=${id}`, `https://youtube.com\\.example.org/watch?v=${id}`,
    `https://example.org/?u=https://youtu.be/${id}`, `https://example.org#https://youtu.be/${id}`, `ftp://youtu.be/${id}`, `youtu.be/${id}`, `javascript:https://youtu.be/${id}`,
  ]) assert.equal(youtubeVideo(other), null, other);
});

test("YouTube videos: an embed is read as media, a link and a pasted address are not", () => {
  const address = "https://www.youtube.com/watch?v=abcdefghijk&t=5";
  assert.deepEqual(findMedia(`話 ![](${address}) と ![講演](<${address}> "題")`).map((r) => [r.kind, r.link, r.alt]), [["youtube", address, ""], ["youtube", address, "講演"]]);
  assert.deepEqual(findMedia(`${address} [話](${address}) \`![](${address})\` \\![](${address}) ![](https://www.youtube.com/@channel)`), []);
  assert.equal(stripMedia(`話 ![](${address}) です`, findMedia(`話 ![](${address}) です`)), "話 です");
  assert.equal(embedsToLinks(`![](${address})`), `<${address}>`);
  // The text of an embed, without its size
  assert.deepEqual(["", "講演", "講演|300", "300", "講演\\|300", "a|b"].map(embedText), ["", "講演", "講演", "", "講演", "a|b"]);
});

test("YouTube videos: an embed is shown as a link, with its text or its address", () => {
  const address = "https://youtu.be/abcdefghijk?t=5";
  for (const [text, want] of [
    [`話 ![](${address}) 後`, `話 <${address}> 後`], [`![講演|300](<${address}> "題")`, `[講演](<${address}> "題")`], [`![講演\\|300](${address})`, `[講演](${address})`],
    [`![300](${address})`, `<${address}>`], [`![[${address}]]`, `<${address}>`], [`必見!![話](${address})`, `必見\\![話](${address})`],
    ["![](https://example.com/badge)", "![](https://example.com/badge)"], ["![](https://www.youtube.com/@channel)", "![](https://www.youtube.com/@channel)"],
  ]) assert.equal(embedsToLinks(text), want);
});

test("YouTube videos: the links to them, with their place and their text", () => {
  const id = "abcdefghijk";
  const address = `https://www.youtube.com/watch?v=${id}&t=5`;
  /** Where each link ends is marked with "^", followed by its name. */
  const marked = (text: string) => {
    let out = "";
    let at = 0;
    for (const { link, kind, start, end, alt } of findYouTubeLinks(text)) {
      assert.deepEqual([kind, start, !!youtubeVideo(link)], ["youtube", end, true]);
      out += text.slice(at, end) + "^" + (alt ?? "") + "^";
      at = end;
    }
    return (out + text.slice(at)).split(address).join("A");
  };
  const A = address;
  for (const [text, want] of [
    [A, "A^^"], [`話 ${A} の続き`, "話 A^^ の続き"], [`見る（${A}）と、${A}。`, "見る（A^^）と、A^^。"], [`**${A}**, (${A}).`, "**A^^**, (A^^)."],
    [`<${A}> と <br>${A}`, "<A>^^ と <br>A^^"], [`[講演](${A}) の後`, "[講演](A)^講演^ の後"], [`[**太字** の \\[題\\]](<${A}> "題")`, "[**太字** の \\[題\\]](<A> \"題\")^太字 の [題]^"],
    [`[a [b] c](${A})`, "[a [b] c](A)^a [b] c^"], [`[](${A})`, "[](A)^^"], [`[![絵](a.png)](${A})`, "[![絵](a.png)](A)^^"], [`[${A}](${A})`, "[A](A)^A^"],
    [`| [話](${A}) | ${A} |`, "| [話](A)^話^ | A^^ |"], [`\\![話](${A})`, "\\![話](A)^話^"], [`%%c%%${A}<!-- c -->`, "%%c%%A^^<!-- c -->"],
    [`[話](${A}) ![動画](${A}) ${A}`, "[話](A)^話^ ![動画](A) A^^"],
  ]) assert.equal(marked(text), want, text);
  // Not links, or not to a video
  for (const text of [
    `![](${A})`, `![[${A}]]`, `[[${A}]]`, `\`${A}\` \`\`[話](${A})\`\``, `%% ${A} %%`, `<!-- [話](${A}) -->`, `\\[話](${A})`, `x${A}`, `<iframe src="${A}"></iframe>`,
    `[a [b [c]]](${A})`, "https://www.youtube.com/@channel", "[リスト](https://www.youtube.com/playlist?list=PL1234567890)", `https://example.com/?u=${A}`, "https://example.com/youtube.png", "youtu.be/abcdefghijk",
  ]) assert.deepEqual(findYouTubeLinks(text), [], text);
  // The address is read as the link of the map reads it
  assert.equal(findYouTubeLinks(`(https://youtu.be/${id}?t=1m30s)。`)[0].link, `https://youtu.be/${id}?t=1m30s`);
});

test("Embeds: brackets, white space and inline code are read as Obsidian reads them", () => {
  const read = (text: string) => findEmbeds(text).map((r) => text.slice(r.start, r.end));
  // A single bracket may stand in the target and the text. The embed ends at the first "]]", and "[[" starts another one
  for (const one of ["![[メモ#[案] 計画]]", "![[メモ|[下書き] 計画]]", "![[メモ|a]b]]", "![[a[1].png|80]]"]) assert.deepEqual(read(`前 ${one} 後]]`), [one]);
  assert.deepEqual(read("![[a] と ![[b]]"), ["![[b]]"]);
  assert.deepEqual(read("![[a|x と ![[b.png]]"), ["![[b.png]]"]);
  // Full-width, no-break and narrow no-break spaces are part of a path; spaces, tabs and line breaks are not
  for (const space of ["\u3000", "\u00a0", "\u202f"]) assert.deepEqual(findMedia(`![](図${space}1.png)`).map((r) => r.link), [`図${space}1.png`]);
  assert.deepEqual(read("![](\ta.md\t'x' ) ![](a b.md)"), ["![](\ta.md\t'x' )"]);
  // The space before "#" is not part of the path
  assert.deepEqual(findMedia("![[構成図.png #x]]").map((r) => r.link), ["構成図.png"]);
  // Inline code ends at a run of backticks of the same length. An escaped backtick, or one without a partner, starts none
  for (const code of ["`![[a]]`", "``![](b.png)``", "`` ` ![[a]] ` ``", "```![[a]]```", "`` ![[a]] ` `` `b`", "\\`` ![[a]] `", "`a\\` ` ![[a]] `"]) assert.deepEqual(read(code), [], code);
  for (const stray of ["`` ![[a]] `", "` ![[a]] ``", "\\` ![[a]] `", "`b` ![[a]] `c`", "``` ![[a]] ``", "`c\\` ![[a]] `"]) assert.deepEqual(read(stray), ["![[a]]"], stray);
});

test("Code fences in tables and quotes end where Markdown ends them", () => {
  /** The lines that are taken for prose, by number. */
  const prose = (...lines: string[]) =>
    mapProseLines(lines.join("\n"), () => "prose")
      .split("\n")
      .flatMap((line, i) => (line === "prose" ? [i] : []))
      .join();
  assert.equal(prose("> a", "> ```js", "> b", "> ```", "> c"), "0,4");
  // A line that starts with inline code opens nothing
  assert.equal(prose("> ```x``` は次", "> a"), "0,1");
  // Closed only by the same character, at least as long, with nothing after it
  assert.equal(prose("> ````", "> ```", "> a", "> ````", "> b"), "4");
  assert.equal(prose("> ```", "> ```js", "> a", "> ~~~", "> `````", "> b"), "5");
  assert.equal(prose("> ~~~ `a`", "> b", "> ~~~", "> c"), "3");
  // The quote it stands in ends: so does the fence. A deeper quote inside it is code
  assert.equal(prose("> > ```", "> > a", "> b", "> c"), "2,3");
  assert.equal(prose("> ```", "> > ```", "> a", "> ```", "> b"), "4");
  assert.equal(prose("> > ```", "> ```", "> a", "> ```", "> b"), "4");
  // Four spaces make it no fence
  assert.equal(prose("> a", ">     ```", "> b"), "0,1,2");
  assert.equal(prose("> ```", ">     ```", "> a", ">    ```", "> b"), "4");
  // In a list item it starts at the item's text and ends with the item
  assert.equal(prose("> - ```", ">   a", "> ", ">   ```", "> b"), "4");
  assert.equal(prose("> - ```", ">   a", "> b", "> c"), "2,3");
  assert.equal(prose("> 10. a", ">     ```", ">     b", ">     ```", "> c"), "0,4");
  assert.equal(prose("> - a", ">   ```", ">   b", "> c"), "0,3");
  // After a deeper item ends, the outer one goes on
  assert.equal(prose("> - a", ">     - b", ">     ```sh", ">     c", ">     ```", ">   d", "> e"), "0,1,5,6");
  assert.equal(prose("> 1. a", ">    - b", ">      - c", ">      ```", ">      d", ">    e"), "0,1,2,5");
  assert.equal(mapProseLines("> ````\n> ```\n> https://example.com/a\n> ````\n> https://example.com/b", autolink), "> ````\n> ```\n> https://example.com/a\n> ````\n> <https://example.com/b>");
});

test("Embeds: long hostile text takes linear time", () => {
  const fill = (part: string) => part.repeat(Math.ceil(50000 / part.length));
  const texts = [
    "![[a", "![a](", "![", "![[a]", "[", "(", "![a](<", "![a](b \"", "![a](b(", "!", "\\", "`", "` ", "`a`![[b]]", "`` ` ", "![[a|1", "![[メモ]]", "![a]",
  ].map((part) => "![" + fill(part));
  texts.push("![[a" + "|1".repeat(25000) + "x]]", "![[a" + "|1".repeat(25000) + "]]", "![a" + "|1".repeat(25000) + "x](b)", "![a](b" + " ".repeat(50000), "![[a|" + " ".repeat(50000) + "x]]", "![[a|" + "1".repeat(50000) + "x]]");
  // Runs of backticks of all lengths
  texts.push("![[a]]" + Array.from({ length: 300 }, (_, i) => "`".repeat(i + 1)).join(" "));
  for (const text of texts) {
    const start = performance.now();
    embedsToLinks(text);
    mapProseLines("> " + text, (line) => line);
    const took = performance.now() - start;
    assert.ok(took < 500, `${text.slice(0, 20)}: ${Math.round(took)}ms`);
  }
});

test("Embeds other than images and videos become links for display only", () => {
  const cases: [string, string][] = [
    ["前 ![[メモ]] 後", "前 [[メモ]] 後"],
    ["![[メモ#見出し]] ![[メモ#^a1]] ![[#見出し]] ![[#^a1]]", "[[メモ#見出し]] [[メモ#^a1]] [[#見出し]] [[#^a1]]"],
    ["![[資料.pdf#page=3]] ![[話.mp3]] ![[板.canvas]] ![[表.base]] ![[録画.mkv]]", "[[資料.pdf#page=3]] [[話.mp3]] [[板.canvas]] [[表.base]] [[録画.mkv]]"],
    // A text stays, a size goes
    ["![[メモ|計画]]", "[[メモ|計画]]"],
    ["![[図.excalidraw|800]] ![[図.excalidraw|600x400]] ![[メモ|計画|800]]", "[[図.excalidraw]] [[図.excalidraw]] [[メモ|計画]]"],
    ["| ![[メモ\\|計画]] | ![[メモ\\|800]] | ![[メモ\\|計画\\|80]] |", "| [[メモ\\|計画]] | [[メモ]] | [[メモ\\|計画]] |"],
    ["![[2026]] ![[メモ|2026 年]]", "[[2026]] [[メモ|2026 年]]"],
    // The Markdown form
    ["![計画](notes/a.md) ![計画|300](a.md) ![計画\\|300](a.md)", "[計画](notes/a.md) [計画](a.md) [計画](a.md)"],
    ["![](notes/Plan%20memo.md) ![300](a.pdf) ![](a.md#見出し)", "[Plan memo](notes/Plan%20memo.md) [a.pdf](a.pdf) [a](a.md#見出し)"],
    ["![](#見出し%201) ![](#A/B) ![](#^a1)", "[見出し 1](#見出し%201) [A/B](#A/B) [\\^a1](#^a1)"],
    ["![](a_b%5B1%5D.md) ![](100%.md)", "[a\\_b\\[1\\]](a_b%5B1%5D.md) [100\\%](100%.md)"],
    ['![](<my notes/a b.md> "題") ![x](a.md \'題\') ![](報告%20(1).pdf)', '[a b](<my notes/a b.md> "題") [x](a.md \'題\') [報告 (1).pdf](報告%20(1).pdf)'],
    ["![図 [1]](a.md)", "[図 [1]](a.md)"],
    ["![[メモ#[案] 計画]] ![[メモ|[下書き] 計画|80]]", "[[メモ#[案] 計画]] [[メモ|[下書き] 計画]]"],
    ["![[メモ|80|x]] ![[メモ\\|80\\|x3]]", "[[メモ|80|x]] [[メモ\\|80\\|x3]]"],
    // Beside an image, and right after a "!", which must not make an embed again
    ["![[メモ]]![[a.png]]![[資料.pdf]]", "[[メモ]]![[a.png]][[資料.pdf]]"],
    ["必読!![[メモ]] \\!![[メモ]] !![x](a.md)", "必読\\![[メモ]] \\![[メモ]] \\![x](a.md)"],
    ["\\\\![[メモ]]", "\\\\[[メモ]]"],
  ];
  for (const [text, shown] of cases) {
    assert.equal(embedsToLinks(text), shown);
    // Nothing is left to rewrite
    assert.equal(embedsToLinks(shown), shown);
  }
  for (const same of [
    "![[a.png]] ![[a.PNG|200]] ![](photo%20(1).png) ![](b.mp4#t=3)",
    "![](https://example.com/badge) ![x](https://example.com/a.png) ![](data:image/png;base64,AA==) ![](mailto:a@example.com)",
    "`![[メモ]]` ``![](a.md)`` と書く",
    "\\![[メモ]] \\![x](a.md)",
    "![[]] ![]()",
    "[[メモ]] [計画](a.md) 必読! [[メモ]]",
    "ただの文!",
    "",
  ]) {
    assert.equal(embedsToLinks(same), same);
  }
});

test("A Markdown link to a file is never without a text", () => {
  assert.equal(namedLink("[](docs/paper.pdf)", "paper.pdf"), "[paper.pdf](docs/paper.pdf)");
  assert.equal(namedLink("[](<docs/my paper.pdf>)", "my paper.pdf"), "[my paper.pdf](<docs/my paper.pdf>)");
  // What would end or change the text of the link is escaped; "$" is nothing special
  assert.equal(namedLink("[](a.pdf)", "a [1]\\ $& $1.pdf"), "[a \\[1\\]\\\\ $& $1.pdf](a.pdf)");
  for (const link of ["[[paper.pdf]]", "[Paper](paper.pdf)", "[[paper.pdf|]]"]) assert.equal(namedLink(link, "paper.pdf"), link);
});

test("Bare addresses become autolinks for display only", () => {
  assert.equal(autolink("詳しくは https://example.com/a を見る"), "詳しくは <https://example.com/a> を見る");
  assert.equal(autolink("連絡は mailto:taro@example.com まで"), "連絡は <mailto:taro@example.com> まで");
  assert.equal(autolink("HTTP://EXAMPLE.COM/x"), "<HTTP://EXAMPLE.COM/x>");
  // It ends before a Japanese character. Trailing punctuation and unmatched closing brackets are not included
  assert.equal(autolink("https://example.com/bを見る。"), "<https://example.com/b>を見る。");
  assert.equal(autolink("(https://example.com/c_(d)) です, http://example.com/e."), "(<https://example.com/c_(d)>) です, <http://example.com/e>.");
  assert.equal(autolink("**https://example.com/f**"), "**<https://example.com/f>**");
  assert.equal(autolink("a?b=1&c=2 https://example.com/?q=1&r=2#x!"), "a?b=1&c=2 <https://example.com/?q=1&r=2#x>!");
  // Right after an alphanumeric character it is part of another word and is not linked. At the start of a line and right after a symbol or a Japanese character, it is
  assert.equal(autolink("xhttps://example.com/a と shttp://example.com/b"), "xhttps://example.com/a と shttp://example.com/b");
  assert.equal(autolink("https://example.com/a\nhttps://example.com/b"), "<https://example.com/a>\n<https://example.com/b>");
  assert.equal(autolink("先はhttps://example.com/a、(mailto:a@example.com)"), "先は<https://example.com/a>、(<mailto:a@example.com>)");
  assert.equal(autolink("https://example.com/a https://example.com/b"), "<https://example.com/a> <https://example.com/b>");
  // Existing links, code, [[…]] and things that are not addresses stay as they are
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
  // Brackets in a link do not end it
  assert.equal(autolink("[[a#[b] https://example.com/a]]"), "[[a#[b] https://example.com/a]]");
  // Tables and quotes are handled line by line. Nothing inside a code fence changes
  assert.equal(
    mapProseLines("> https://example.com/a\n> ```\n> https://example.com/b\n> ```\n> mailto:a@example.com", autolink),
    "> <https://example.com/a>\n> ```\n> https://example.com/b\n> ```\n> <mailto:a@example.com>",
  );
});

test("Marker-only empty nodes can be read and written", () => {
  const src = "#\n\n-\n- a\n  -\n  - [ ]\n\n1.\n2. 二\n\n##\n\n- [x]\n";
  let doc = parseMarkdown(src, "t");
  assert.equal(serializeMarkdown(doc), src);
  const kinds: string[] = [];
  walk(doc.root, (n) => void (n.parent && kinds.push(n.kind + ":" + n.text)));
  assert.deepEqual(kinds, ["heading:", "bullet:", "bullet:a", "bullet:", "bullet:", "ordered:", "ordered:二", "heading:", "bullet:"]);
  // Emptying the content
  doc = parseMarkdown("# A\n\n- a\n- b\n  - c\n\n1. 一\n2. 二\n\n## B\n\n- [x] 済み\n", "t");
  for (const [title, line] of [["a", "- "], ["c", "-"], ["一", "1. "], ["B", "##"], ["済み", "- [x] "]]) {
    assert.ok(applyLine(doc.root, find(doc, title), parseLine(line)), title);
    doc = commit(doc);
  }
  assert.equal(serializeMarkdown(doc), "# A\n\n-\n- b\n  -\n\n1.\n2. 二\n\n##\n\n- [x]\n");
  // Writing just "-" in text makes an empty bullet
  doc = parseMarkdown("# A\n\n文\n次\n", "t");
  assert.ok(applyLine(doc.root, find(doc, "文"), parseLine("-")));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# A\n\n-\n\n次\n");
  // Children can be added under an empty node too
  fill(insertChild(doc.root, find(doc, "")), "子");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# A\n\n-\n  - 子\n\n次\n");
});

test("Deeper than 6 levels", () => {
  let doc = parseMarkdown("# 1\n## 2\n### 3\n#### 4\n##### 5\n###### 6\n", "t");
  fill(insertChild(doc.root, find(doc, "6")), "七");
  doc = commit(doc);
  // Adding under a level-6 heading gives text, not a heading. Adding a child gives a bullet
  assert.equal(find(doc, "七").kind, "text");
  fill(insertChild(doc.root, find(doc, "七")), "八");
  fill(insertChild(doc.root, find(doc, "八")), "九");
  doc = commit(doc);
  assert.ok(serializeMarkdown(doc).endsWith("###### 6\n\n- 七\n  - 八\n    - 九\n"));
  // Moving a heading under a level-6 heading turns it and its children into bullets
  let deep = parseMarkdown("# 1\n## 2\n### 3\n#### 4\n##### 5\n###### 6\n# X\n## Y\n文\n", "t");
  assert.ok(moveNode(deep.root, find(deep, "X"), find(deep, "6"), "child"));
  deep = commit(deep);
  assert.ok(serializeMarkdown(deep).endsWith("###### 6\n\n- X\n  - Y\n    文\n"), serializeMarkdown(deep));
  walk(deep.root, (n) => n.kind === "heading" && assert.ok(levelOf(n) <= MAX_LEVEL));
});

test("A moved node keeps its kind. It changes only when the shape could not be written", () => {
  const src = "# 章\n\n- 理由\n- 別の理由\n\n## 背景\n\n文\n\n### 子 1\n\n### 子 2\n\n## 対策\n";
  // A heading under a list: it cannot stay a heading, so it becomes a bullet
  let doc = parseMarkdown(src, "t");
  assert.ok(moveNode(doc.root, find(doc, "背景"), find(doc, "理由"), "child"));
  doc = commit(doc);
  assert.equal(
    serializeMarkdown(doc),
    "# 章\n\n- 理由\n  - 背景\n    文\n\n    - 子 1\n    - 子 2\n- 別の理由\n\n## 対策\n",
  );
  // Re-parsing the original text, doing the same operation and undoing the tree gives an exact match
  const again = parseMarkdown(src, "t");
  assert.equal(serializeMarkdown(again), src);

  // A bullet into a run of headings
  doc = parseMarkdown("# 章\n\n- 課題\n  - 子\n\n## 背景\n\n## 対策\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "課題"), find(doc, "対策"), "before"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n## 背景\n\n## 課題\n\n- 子\n\n## 対策\n");

  // Moving a bullet to just above the first heading does not make it a heading
  doc = parseMarkdown("# 章\n\n- a\n\n## 背景\n\n- b\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "b"), find(doc, "背景"), "before"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n- a\n- b\n\n## 背景\n");

  // Moving a heading into a run of non-headings: it cannot stay a heading, so it takes its neighbor's kind
  doc = parseMarkdown("# 章\n\n1. a\n2. b\n\n## 背景\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "背景"), find(doc, "b"), "before"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n1. a\n2. 背景\n3. b\n");

  // Adding a child to text makes the parent a bullet
  doc = parseMarkdown("# 章\n文 1\n文 2\n", "t");
  fill(insertChild(doc.root, find(doc, "文 1")), "子");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n- 文 1\n  - 子\n\n文 2\n");

  // Under a heading, text moved into a run of bullets stays text, and a bullet moved into a run of text stays a bullet
  doc = parseMarkdown("# 章\n文 1\n文 2\n\n- a\n- b\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "文 2"), find(doc, "b"), "before"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n文 1\n\n- a\n\n文 2\n\n- b\n");
  assert.ok(moveNode(doc.root, find(doc, "b"), find(doc, "文 1"), "before"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n- b\n\n文 1\n\n- a\n\n文 2\n");

  // A numbered item made a child of a bullet stays numbered. Making a bullet a child of text makes the parent text a bullet
  doc = parseMarkdown("# 章\n\n文\n\n- a\n- b\n\n1. 一\n2. 二\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "a"), find(doc, "文"), "child"));
  doc = commit(doc);
  assert.ok(moveNode(doc.root, find(doc, "二"), find(doc, "b"), "child"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n- 文\n  - a\n- b\n  1. 二\n\n1. 一\n");
  // Text made a child of an item would be read as a continuation of the parent, so it becomes an item (the neighbor's kind if there is an item next to it, otherwise a bullet)
  doc = parseMarkdown("# 章\n\n文 1\n文 2\n\n- a\n- b\n  1. 一\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "文 1"), find(doc, "a"), "child"));
  doc = commit(doc);
  assert.ok(moveNode(doc.root, find(doc, "文 2"), find(doc, "b"), "child"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n- a\n  - 文 1\n- b\n  1. 一\n  2. 文 2\n");

  // A node added as a child always goes at the end of the children. A bullet that lands after child headings becomes a heading (the place comes before the kind)
  doc = parseMarkdown("# 章\n\n- a\n\n## 背景\n\n文\n\n### 子\n\n## 対策\n\n- x\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "x"), find(doc, "背景"), "child"));
  doc = commit(doc);
  assert.ok(moveNode(doc.root, find(doc, "a"), find(doc, "章"), "child"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n## 背景\n\n文\n\n### 子\n\n### x\n\n## 対策\n\n## a\n");
  // With no child headings, it goes at the end with its kind unchanged
  doc = parseMarkdown("# 章\n\n## 背景\n\n文\n\n## 対策\n\n- x\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "x"), find(doc, "背景"), "child"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n## 背景\n\n文\n\n- x\n\n## 対策\n");

  // A table cannot get children and cannot be placed after a heading
  doc = parseMarkdown("# 章\n\n| a |\n| - |\n\n## 背景\n\n## 対策\n", "t");
  const table = find(doc, "| a |");
  assert.ok(isBlock(table));
  assert.equal(insertChild(doc.root, table), null);
  assert.equal(moveNode(doc.root, find(doc, "背景"), table, "child"), false);
  doc = parseMarkdown(serializeMarkdown(doc), "t");
  assert.equal(moveNode(doc.root, find(doc, "| a |"), find(doc, "対策"), "before"), false);
  // It can be moved under a heading, before the headings
  doc = parseMarkdown("# 章\n\n| a |\n| - |\n\n## 背景\n\n- x\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "| a |"), find(doc, "x"), "after"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n## 背景\n\n- x\n\n| a |\n| - |\n");
});

test("Renumbering", () => {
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
  // Moving to another list renumbers both
  assert.ok(moveNode(doc.root, find(doc, "C"), find(doc, "y"), "after"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "1. B\n\n## 別\n\n1. x\n2. y\n3. C\n4. z\n");
  // A list that starts at 5 starts at 5
  doc = parseMarkdown("5. a\n6. b\n7. c\n", "t");
  assert.ok(reorder(doc.root, find(doc, "a"), 1));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "5. b\n6. a\n7. c\n");
  // When the number of digits changes, the children's indent is redone too
  doc = parseMarkdown("8. a\n9. b\n   - 子\n", "t");
  fill(insertSibling(doc.root, find(doc, "a"), false), "新");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "8. a\n9. 新\n10. b\n    - 子\n");
});

test("Task items", () => {
  const src = "- [ ] 資料を読む\n  - 子\n* [X] 返信する\n1. [ ] 下書き\n- [/] 途中\n- [ ]\n- [x]続き\n";
  let doc = parseMarkdown(src, "t");
  assert.equal(outline(doc.root), "-[ ] 資料を読む\n  - 子\n-[x] 返信する\n1.[ ] 下書き\n- [/] 途中\n-[ ] \n- [x]続き\n");
  assert.equal(serializeMarkdown(doc), src);
  // Changing only the state changes just one character of that line (even on lines that had the marker * and an uppercase X)
  assert.ok(toggleCheck(find(doc, "資料を読む")));
  assert.ok(toggleCheck(find(doc, "返信する")));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), src.replace("- [ ] 資料", "- [x] 資料").replace("* [X] 返信", "* [ ] 返信"));
  // A bullet without a checkbox becomes an unchecked task item. Nothing happens on headings and text
  doc = parseMarkdown("# 章\n\n文\n\n- a\n", "t");
  assert.ok(toggleCheck(find(doc, "a")));
  assert.ok(!toggleCheck(find(doc, "章")));
  assert.ok(!toggleCheck(find(doc, "文")));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n文\n\n- [ ] a\n");
  // A new node next to a task item becomes unchecked to match
  doc = parseMarkdown("- [x] a\n  - [x] 子\n- b\n", "t");
  fill(insertSibling(doc.root, find(doc, "a"), false), "新");
  fill(insertChild(doc.root, find(doc, "a")), "孫");
  fill(insertSibling(doc.root, find(doc, "b"), false), "c");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "- [x] a\n  - [x] 子\n  - [ ] 孫\n- [ ] 新\n- b\n- c\n");
  // When moved into a run of headings and turned into a heading, the checkbox is dropped
  doc = parseMarkdown("# 章\n\n- [x] a\n\n## 節\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "a"), find(doc, "節"), "after"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n## 節\n\n## a\n");
});

test("Reading one line of the input field", () => {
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
  // The marker shown in the input field reads back as the same kind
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

test("Rewriting the marker changes the kind and the place", () => {
  // Among bullets, numbered items and text, only the kind changes in place. Children come along
  let doc = parseMarkdown("# 章\n\n- a\n- b\n  - 子\n\n## 節\n", "t");
  assert.ok(rewrite(doc, "a", "1. a"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n1. a\n\n- b\n  - 子\n\n## 節\n");
  assert.ok(rewrite(doc, "b", "5. b2"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n1. a\n2. b2\n   - 子\n\n## 節\n");
  // Rewriting the number of an item that stays numbered keeps the order of the run
  assert.ok(rewrite(doc, "b2", "7. b2"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n1. a\n2. b2\n   - 子\n\n## 節\n");
  // When the first of a run stops being numbered, the rest of the run takes over the first number
  assert.ok(rewrite(doc, "a", "a"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\na\n\n1. b2\n   - 子\n\n## 節\n");
  // When no neighbor is numbered, it starts from the number typed
  doc = parseMarkdown("- a\n- b\n", "t");
  assert.ok(rewrite(doc, "b", "3. b"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "- a\n\n3. b\n");
  // Deleting the marker of a bullet that has children leaves it a bullet, since text cannot have children
  doc = parseMarkdown("- a\n  - 子\n", "t");
  assert.ok(rewrite(doc, "a", "a2"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "- a2\n  - 子\n");
  // Adding and removing a checkbox, and retyping the marker
  doc = parseMarkdown("- a\n- [ ] b\n", "t");
  assert.ok(rewrite(doc, "a", "* [x] a"));
  assert.ok(rewrite(doc, "b", "- b"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "* [x] a\n- b\n");

  // One more #: to the end of the children of the heading sibling just above (the same as moving a level down)
  const H = "# 章\n\n## 背景\n\n- 理由\n\n### 経緯\n\n## 課題\n\n### 詳細\n\n## 対策\n";
  doc = parseMarkdown(H, "t");
  assert.ok(rewrite(doc, "課題", "### 課題"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n## 背景\n\n- 理由\n\n### 経緯\n\n### 課題\n\n#### 詳細\n\n## 対策\n");
  // One fewer #: to the sibling right below the parent (the same as moving a level up)
  assert.ok(rewrite(doc, "課題", "## 課題"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), H);
  // Two more: becomes a child of the deepest heading in the branch above that is shallower than the level typed
  assert.ok(rewrite(doc, "課題", "#### 課題"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n## 背景\n\n- 理由\n\n### 経緯\n\n#### 課題\n\n##### 詳細\n\n## 対策\n");
  // Making it the shallowest: becomes a child of the root, placed right below its former branch
  assert.ok(rewrite(doc, "課題", "# 課題"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n## 背景\n\n- 理由\n\n### 経緯\n\n## 対策\n\n# 課題\n\n## 詳細\n");
  // With no heading sibling just above, only the level gets deeper in place (skipped levels)
  doc = parseMarkdown("# 章\n\n- a\n\n## 節\n\n## 次\n", "t");
  assert.ok(rewrite(doc, "節", "### 節"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n- a\n\n### 節\n\n## 次\n");

  // When headings with skipped levels follow, it is placed after them (the levels of other headings do not change)
  doc = parseMarkdown("## A\n\n### A1\n\n## B\n", "t");
  assert.ok(rewrite(doc, "A1", "# A1"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "## A\n\n## B\n\n# A1\n");

  // Turning a non-heading into a heading: only that node moves, and it is placed after the run of non-headings
  doc = parseMarkdown("# 目的\n\n- a\n- b\n  - 子\n- c\n\n## 節\n", "t");
  assert.ok(rewrite(doc, "b", "## b"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 目的\n\n- a\n- c\n\n## b\n\n- 子\n\n## 節\n");
  // Turning a nested bullet into a heading moves it out under the ancestor of the level typed
  doc = parseMarkdown("# 目的\n\n## 節\n\n- a\n  - b\n    - 孫\n- c\n\n## 次\n", "t");
  assert.ok(rewrite(doc, "b", "## b"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 目的\n\n## 節\n\n- a\n- c\n\n## b\n\n- 孫\n\n## 次\n");
  assert.ok(rewrite(doc, "c", "### c"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 目的\n\n## 節\n\n- a\n\n### c\n\n## b\n\n- 孫\n\n## 次\n");

  // Turning a heading into a non-heading: to the end of the branch of the sibling just above. Child headings become bullets too
  doc = parseMarkdown(H, "t");
  assert.ok(rewrite(doc, "課題", "- 課題"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n## 背景\n\n- 理由\n\n### 経緯\n\n- 課題\n  - 詳細\n\n## 対策\n");
  // With no heading just above, only the kind changes in place
  doc = parseMarkdown(H, "t");
  assert.ok(rewrite(doc, "背景", "背景"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# 章\n\n- 背景\n  - 理由\n  - 経緯\n\n## 課題\n\n### 詳細\n\n## 対策\n");
  // Rewriting only the text changes just one line
  doc = parseMarkdown(H, "t");
  assert.ok(rewrite(doc, "経緯", "### 経緯と背景"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), H.replace("### 経緯", "### 経緯と背景"));
});

test("Where blank lines go", () => {
  // Text after a list must be separated by a blank line, or it continues the previous item
  let doc = parseMarkdown("- a\n- b\n", "t");
  fill(insertSibling(doc.root, find(doc, "b"), false), "x");
  assert.ok(rewrite(doc, "x", "文"));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "- a\n- b\n\n文\n");
  // In a list separated by blank lines, an added item is separated too
  doc = parseMarkdown("- a\n\n- b\n\n- c\n", "t");
  fill(insertSibling(doc.root, find(doc, "a"), false), "新");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "- a\n\n- 新\n\n- b\n\n- c\n");
  // Swapping the last node keeps the final newline
  doc = parseMarkdown("# A\n- a\n# B\n- b\n", "t");
  assert.ok(reorder(doc.root, find(doc, "A"), 1));
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "# B\n- b\n\n# A\n- a\n");
  // Adding to an empty file
  doc = parseMarkdown("", "t");
  fill(insertChild(doc.root, doc.root), "最初");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "最初\n");
  doc = parseMarkdown("---\nx: 1\n---\n", "t");
  fill(insertChild(doc.root, doc.root), "最初");
  doc = commit(doc);
  assert.equal(serializeMarkdown(doc), "---\nx: 1\n---\n\n最初\n");
});

test("When the content of text can be read as other syntax, it takes the re-parsed shape", () => {
  let doc = parseMarkdown("文\n", "t");
  find(doc, "文").text = "- 項目になる";
  doc = settle(doc);
  assert.equal(outline(doc.root), "- 項目になる\n");
  assert.equal(serializeMarkdown(doc), "- 項目になる\n");
});


// ---- Copy and paste ----
/** The text when the node text is selected from src and copied. */
const copy = (doc: MapDoc, ...texts: string[]): string => serializeNodes(doc, texts.map((t) => find(doc, t)));
/** Pastes text as the last children of the node text. */
const paste = (doc: MapDoc, target: string, text: string): MapDoc => {
  assert.ok(pasteNodes(doc.root, target ? find(doc, target) : doc.root, parseClipboard(text)), "Cannot be pasted");
  return commit(doc);
};

test("The shape of copied text", () => {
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
  // Headings keep their number of #. The content below comes along
  assert.equal(copy(doc, "補足"), "### 補足\n\n文");
  assert.equal(copy(doc, "背景").split("\n")[0], "## 背景");
  assert.ok(copy(doc, "背景").includes("    * 案 A\n        * 詳細"), "Untouched descendants keep their original lines");
  // Indented items lose only the indent on the left. Markers stay as they were
  assert.equal(copy(doc, "案 A"), "* 案 A\n    * 詳細");
  assert.equal(copy(doc, "済み"), "- [x] 済み");
  // A numbered item that has a block
  assert.equal(copy(doc, "二"), "2. 二\n   ```js\n   code\n   ```");
  assert.equal(copy(doc, "```js"), "```js\ncode\n```");
  // Several nodes are in document order
  assert.equal(copy(doc, "案 A", "案 B"), "* 案 A\n    * 詳細\n* 案 B");
  assert.equal(copy(doc, "済み", "補足"), "- [x] 済み\n\n### 補足\n\n文");
  // Copying changes neither the original tree nor the text
  assert.equal(serializeMarkdown(doc), src);
  // A CRLF note is output with CRLF
  const crlf = parseMarkdown("- a\r\n  - b\r\n", "t");
  assert.equal(copy(crlf, "a"), "- a\r\n  - b");
});

test("Indent-only text becomes nested bullets", () => {
  assert.equal(outlineToMarkdown("企画\n    背景\n        理由\n    方針\n次"), "- 企画\n  - 背景\n    - 理由\n  - 方針\n- 次");
  assert.equal(outlineToMarkdown("a\r\n\tb\r\n\t\tc\r\n"), "- a\n  - b\n    - c");
  // No conversion when there is no indent, only one line, or a Markdown marker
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
  // A line with neither marker nor indent becomes a text node
  assert.deepEqual(parseClipboard("一行目\n二行目").map((n) => n.kind + ":" + n.text), ["text:一行目", "text:二行目"]);
});

test("Paste gives the same result as dropping on the right half", () => {
  const src = "# 企画\n\n## 案\n\n- 詳細\n\n### 検討\n\n- メモ\n\n## 表\n\n| a |\n| - |\n";
  // Pasting a heading under a heading makes it a heading one level below the target
  let doc = parseMarkdown(src, "t");
  doc = paste(doc, "検討", "## 貼る\n\n- 中身");
  assert.ok(serializeMarkdown(doc).includes("### 検討\n\n- メモ\n\n#### 貼る\n\n- 中身\n"), serializeMarkdown(doc));

  // Pasting a heading under a bullet turns it and its children into bullets
  doc = parseMarkdown(src, "t");
  doc = paste(doc, "メモ", "## 貼る\n\n- 中身\n\n### 下");
  assert.ok(serializeMarkdown(doc).includes("- メモ\n  - 貼る\n    - 中身\n    - 下\n"), serializeMarkdown(doc));

  // Pasting nested bullets into a heading that has child headings puts them at the end of the children. Being after headings it becomes a heading, and its children stay bullets
  doc = parseMarkdown(src, "t");
  doc = paste(doc, "案", "- A\n  - B");
  assert.equal(
    outline(find(doc, "案")),
    "- 詳細\nH 検討\n  - メモ\nH A\n  - B\n",
  );

  // Pasting 2 lines without markers under a childless heading gives 2 text nodes
  doc = parseMarkdown("# 空\n", "t");
  doc = paste(doc, "空", "一行目\n二行目");
  assert.equal(serializeMarkdown(doc), "# 空\n\n一行目\n二行目\n");

  // Pasting under a run of numbered items continues the numbers
  doc = parseMarkdown("- 親\n  1. 一\n  2. 二\n", "t");
  doc = paste(doc, "親", "5. 五\n6. 六");
  assert.equal(serializeMarkdown(doc), "- 親\n  1. 一\n  2. 二\n  3. 五\n  4. 六\n");

  // Pasting text under a run of bullets makes it a bullet
  doc = parseMarkdown("- 親\n  - 子\n", "t");
  doc = paste(doc, "親", "文字");
  assert.equal(serializeMarkdown(doc), "- 親\n  - 子\n  - 文字\n");

  // Pasting into the root
  doc = parseMarkdown("# A\n", "t");
  doc = paste(doc, "", "# B\n\n- b");
  assert.equal(serializeMarkdown(doc), "# A\n\n# B\n\n- b\n");

  // Nothing can be pasted under tables, code or quotes
  doc = parseMarkdown(src, "t");
  assert.equal(pasteNodes(doc.root, find(doc, "| a |"), parseClipboard("- x")), null);
  // Code cannot become a heading, so it cannot be pasted into a heading that has child headings
  doc = parseMarkdown(src, "t");
  assert.equal(pasteNodes(doc.root, find(doc, "企画"), parseClipboard("```\ncode\n```")), null);

  // Just above a node, in order: files dropped on its left half. They get the kind of that node
  const above = (src: string, target: string, text: string) => {
    const d = parseMarkdown(src, "t");
    return pasteNodes(d.root, find(d, target), parseClipboard(text), "before") && serializeMarkdown(commit(d));
  };
  assert.equal(above("- 親\n  - 子 1\n  - 子 2\n", "子 2", "![[a.png]]\n[[b]]"), "- 親\n  - 子 1\n  - ![[a.png]]\n  - [[b]]\n  - 子 2\n");
  assert.equal(above("# A\n\n- b\n", "b", "[[c]]"), "# A\n\n- [[c]]\n- b\n");
  assert.equal(above("- first\n- second\n- third\n", "second", "[[target]]"), "- first\n- [[target]]\n- second\n- third\n");
  assert.equal(above("* [ ] a\n", "a", "[[c]]"), "* [[c]]\n* [ ] a\n");
  assert.equal(above("1. a\n2. b\n", "b", "[[c]]\n[[d]]"), "1. a\n2. [[c]]\n3. [[d]]\n4. b\n");
  assert.equal(above("文\n\n# A\n", "文", "[[c]]"), "[[c]]\n文\n\n# A\n");
  assert.equal(above("文\n\n## A\n", "A", "[[c]]"), "文\n\n## [[c]]\n\n## A\n");
  assert.equal(above("# A\n\n# B\n", "B", "[[c]]"), "# A\n\n# [[c]]\n\n# B\n");
  assert.equal(above("| a |\n| --- |\n", "| a |", "[[c]]"), "[[c]]\n\n| a |\n| --- |\n");
  doc = parseMarkdown("- a\n", "t");
  assert.equal(pasteNodes(doc.root, doc.root, parseClipboard("[[c]]"), "before"), null);

  // Pasted nodes get new ids and do not carry over the original lines
  doc = parseMarkdown("- a\n  - b\n", "t");
  const source = [find(doc, "a")];
  const added = pasteNodes(doc.root, find(doc, "b"), source)!;
  assert.equal(added.length, 1);
  assert.notEqual(added[0].id, source[0].id);
  assert.equal(added[0].raw, null);
  assert.equal(serializeMarkdown(commit(doc)), "- a\n  - b\n    - a\n      - b\n");
});

test("Pasting copied text gives a branch of the same shape", () => {
  const src = "# 企画\n\n## 背景\n\n- 理由\n    * 案 A\n        * 詳細\n    * 案 B\n- [x] 済み\n\n1. 一\n2. 二\n\n## 先\n";
  for (const title of ["背景", "理由", "案 A", "済み", "二"]) {
    let doc = parseMarkdown(src, "t");
    const text = copy(doc, title);
    const shape = (n: MapNode): string => label(n).replace(/^\d+/, "") + " " + n.text + "\n" + outline(n, 1).replace(/^(\s*)\d+/gm, "$1");
    const before = shape(find(doc, title));
    doc = paste(doc, "先", text);
    const pasted = find(doc, "先").children[find(doc, "先").children.length - 1];
    // A heading goes one level below the target, so only the kind marks are compared
    assert.equal(shape(pasted), before, title);
  }
});

// ---- Rules ----

test("A rule is read at the same place as ordinary text (a child of the nearest open heading). It is not moved to another column", () => {
  const same = (src: string, expected: string) => {
    const doc = parseMarkdown(src, "t");
    assert.equal(outline(doc.root), expected, src);
    assert.equal(serializeMarkdown(doc), src);
    assert.equal(serializeMarkdown(settle(doc)), src);
    return doc;
  };
  // A rule between headings is the last thing inside the earlier heading. A rule followed by text also stays where it was written
  same("### A\n\na\n\n---\n\n### B\n\n#### B1\n\nb\n\n---\n\n締め\n", "H A\n  T a\n  R ---\nH B\n  H B1\n    T b\n    R ---\n    T 締め\n");
  same("# T\n\n## A\n\na\n\n---\n\n## B\n\nb\n\n---\n\n締め\n- x\n", "H T\n  H A\n    T a\n    R ---\n  H B\n    T b\n    R ---\n    T 締め\n    - x\n");
  // A rule under a deep heading is a child of that deep heading (it is not raised to the level of the next heading). The same without blank lines and with other markers
  same("# T\n## A\n### A1\na\n\n***\n## B\n### B1\n___\n### B2\n", "H T\n  H A\n    H A1\n      T a\n      R ***\n  H B\n    H B1\n      R ___\n    H B2\n");
  // Rules in a row stay, one by one, at the same place
  same("## A\n\n---\n* * *\n\n## B\n", "H A\n  R ---\n  R * * *\nH B\n");
  // A rule at the very end of the note is inside the last heading too
  same("## A\n\na\n\n---\n\n## B\n\nb\n\n---\n", "H A\n  T a\n  R ---\nH B\n  T b\n  R ---\n");
  same("# T\n\na\n\n---\n", "H T\n  T a\n  R ---\n");
  same("# T\n\n## A\n\na\n\n---\n***\n", "H T\n  H A\n    T a\n    R ---\n    R ***\n");
  // In a note without headings, and before the first heading, a rule is a child of the root
  same("- a\n- b\n\n---\n", "- a\n- b\nR ---\n");
  same("a\n\n---\n\nb\n", "T a\nR ---\nT b\n");
  same("a\n\n---\n\n# T\n", "T a\nR ---\nH T\n");
  // A rule between text lines is in the same column as that text
  same("# T\n\na\n\n---\n\nb\n", "H T\n  T a\n  R ---\n  T b\n");
  same("# T\n\na\n\n---\n\nb\n\n## U\n\n---\n\n## V\n", "H T\n  T a\n  R ---\n  T b\n  H U\n    R ---\n  H V\n");
  // A --- right below text is an underline that makes the text a heading in Markdown, so it is not a rule (it stays text). The same inside an item. With a blank line in between it is a rule
  same("文\n---\n\n- 項目\n  ---\n\n- 項目 2\n\n  ---\n", "T 文\nT ---\n- 項目\n  T ---\n- 項目 2\n  R ---\n");
  // A rule inside an item is that item's child. An unindented rule after a list ends the list
  same("## A\n\n- a\n\n  ---\n\n- b\n---\n\n## B\n", "H A\n  - a\n    R ---\n  - b\n  R ---\nH B\n");
  // A leading pair of --- is front matter, as before
  const front = same("---\ntags: [a]\n---\n\n# T\n\n---\n\n# U\n", "H T\n  R ---\nH U\n");
  assert.equal(front.frontMatter.length, 3);
});

test("Writing, moving and removing a rule: it cannot have children, becomes an indented rule under an item, and goes into the previous heading when placed after a heading", () => {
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
  // A --- in the input field is read as a rule (marker and text are held as written)
  assert.deepEqual(parseLine("---"), { kind: "rule", level: 0, marker: "", number: 1, checked: null, text: "---" });
  assert.equal(parseLine("* * *").kind, "rule");
  assert.equal(parseLine("- - -").kind, "rule");
  assert.equal(parseLine("--").kind, "text");
  assert.equal(parseLine("- --- x").kind, "bullet");

  // Writing --- in a node added after text makes a rule. It is separated by blank lines (so it is not read as an underline)
  let doc = parseMarkdown("## A\n\n- a1\n- a2\n\n## B\n\nb\n", "t", "space2");
  const fresh = insertSibling(doc.root, find(doc, "b"), false)!;
  assert.ok(applyLine(doc.root, fresh, parseLine("---")));
  const lineId = fresh.id;
  doc = land(doc);
  assert.equal(serializeMarkdown(doc), "## A\n\n- a1\n- a2\n\n## B\n\nb\n\n---\n");
  // It stays where it was added (after the text)
  assert.equal(outline(doc.root), "H A\n  - a1\n  - a2\nH B\n  T b\n  R ---\n");
  assert.equal(find(doc, "---").id, lineId);
  // Moved after a heading (between headings), it goes to the bottom inside the heading just before. The id carries over
  assert.ok(moveNode(doc.root, find(doc, "---"), find(doc, "A"), "after"));
  doc = land(doc);
  assert.equal(outline(doc.root), "H A\n  - a1\n  - a2\n  R ---\nH B\n  T b\n");
  assert.equal(find(doc, "---").id, lineId);
  // Moved to the very bottom of the run of headings, it also goes into the heading just before
  assert.ok(moveNode(doc.root, find(doc, "---"), find(doc, "B"), "after"));
  doc = land(doc);
  assert.equal(outline(doc.root), "H A\n  - a1\n  - a2\nH B\n  T b\n  R ---\n");
  assert.equal(find(doc, "---").id, lineId);
  // A rule placed before the headings (among the non-headings) stays where it was placed
  assert.ok(moveNode(doc.root, find(doc, "---"), find(doc, "a1"), "before"));
  doc = land(doc);
  assert.equal(outline(doc.root), "H A\n  R ---\n  - a1\n  - a2\nH B\n  T b\n");
  // Dropped as a child of an item, it becomes an indented rule (not the text "- ---")
  assert.ok(moveNode(doc.root, find(doc, "---"), find(doc, "a1"), "child"));
  doc = land(doc);
  assert.equal(outline(doc.root), "H A\n  - a1\n    R ---\n  - a2\nH B\n  T b\n");
  assert.equal(serializeMarkdown(doc), "## A\n\n- a1\n\n  ---\n\n- a2\n\n## B\n\nb\n");
  // A rule cannot have children
  assert.equal(moveNode(doc.root, find(doc, "a2"), find(doc, "---"), "child"), false);
  doc = parseMarkdown(serializeMarkdown(land(parseMarkdown("## A\n\n- a1\n\n  ---\n", "t"))), "t");
  assert.equal(insertChild(doc.root, find(doc, "---")), null);
  assert.equal(pasteNodes(doc.root, find(doc, "---"), parseClipboard("- x")), null);

  // A sibling added after a rule is text, inside the same heading (whether a heading or text follows the rule)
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
  // Removing a rule does not change the place of the text after it
  doc = parseMarkdown(NOTE, "t");
  removeNode(nth(doc, "---", 1));
  doc = land(doc);
  assert.equal(outline(doc.root), "H A\n  T a\n  R ---\nH B\n  T b\n  T 締め\n");
  // A sibling added after the last rule of the note is text too, inside the same heading
  doc = parseMarkdown("# T\n\na\n\n---\n", "t");
  fill(insertSibling(doc.root, find(doc, "---"), false), "追記");
  doc = land(doc);
  assert.equal(outline(doc.root), "H T\n  T a\n  R ---\n  T 追記\n");
  // Rewriting text before a rule into a heading moves the rewritten node behind the non-headings. The rule and the text after it do not move
  doc = parseMarkdown("a\n\n---\n\nb\n", "t");
  assert.ok(applyLine(doc.root, find(doc, "a"), parseLine("# a")));
  doc = land(doc);
  assert.equal(outline(doc.root), "R ---\nT b\nH a\n");

  // Moving a rule does not drag other nodes along (a distant rule and the items after it stay).
  // A rule placed right before a heading (between headings) goes into the earlier heading
  const DRAG = "# 見た目\n\n## 並べる物\n\n1. 一番目\n\n## ドラッグ\n\n---\n\n- 動かすノード\n\n---\n\n- 落とす先のノード\n  - aaaa\n";
  doc = parseMarkdown(DRAG, "t", "space2");
  assert.equal(outline(doc.root), "H 見た目\n  H 並べる物\n    1. 一番目\n  H ドラッグ\n    R ---\n    - 動かすノード\n    R ---\n    - 落とす先のノード\n      - aaaa\n");
  assert.ok(moveNode(doc.root, nth(doc, "---", 0), find(doc, "ドラッグ"), "before"));
  doc = land(doc);
  assert.equal(outline(doc.root), "H 見た目\n  H 並べる物\n    1. 一番目\n    R ---\n  H ドラッグ\n    - 動かすノード\n    R ---\n    - 落とす先のノード\n      - aaaa\n");
  // Moving it back does not move other nodes either
  assert.ok(moveNode(doc.root, nth(doc, "---", 0), find(doc, "動かすノード"), "before"));
  doc = land(doc);
  assert.equal(outline(doc.root), "H 見た目\n  H 並べる物\n    1. 一番目\n  H ドラッグ\n    R ---\n    - 動かすノード\n    R ---\n    - 落とす先のノード\n      - aaaa\n");
  // Moving a heading to right before a rule turns the moved heading into text (as a heading, the rule after it would go inside that heading)
  doc = parseMarkdown("# 題\n\n文\n\n---\n\n## A\n", "t");
  assert.ok(moveNode(doc.root, find(doc, "A"), find(doc, "---"), "before"));
  doc = land(doc);
  assert.equal(outline(doc.root), "H 題\n  T 文\n  T A\n  R ---\n");
  // Rewriting a rule's text makes it an ordinary node. Changing only the marker keeps it a rule
  doc = parseMarkdown(NOTE, "t");
  assert.ok(applyLine(doc.root, nth(doc, "---", 1), parseLine("***")));
  doc = land(doc);
  assert.equal(serializeMarkdown(doc), NOTE.replace("b\n\n---", "b\n\n***"));
  assert.ok(applyLine(doc.root, find(doc, "***"), parseLine("- まとめ")));
  doc = land(doc);
  assert.equal(outline(doc.root), "H A\n  T a\n  R ---\nH B\n  T b\n  - まとめ\n  T 締め\n");
  // Pasting a copied rule keeps it a rule
  doc = parseMarkdown("## A\n\n---\n\n## B\n\n- b\n", "t", "space2");
  assert.equal(serializeNodes(doc, [find(doc, "---")]), "---");
  assert.ok(pasteNodes(doc.root, find(doc, "b"), parseClipboard("---")));
  doc = land(doc);
  assert.equal(outline(doc.root), "H A\n  R ---\nH B\n  - b\n    R ---\n");
});

test("Writing never creates front matter: a blank line goes before a first rule that would open it", () => {
  const remove = (src: string, text: string): MapDoc => {
    const doc = parseMarkdown(src, "t");
    removeNode(find(doc, text));
    return doc;
  };
  /** What is written, and that reading it back gives this tree and the front matter from before. */
  const writes = (doc: MapDoc, expected: string, tree: string): MapDoc => {
    assert.equal(serializeMarkdown(doc), expected);
    const next = settle(doc);
    assert.deepEqual(next.frontMatter, doc.frontMatter);
    assert.equal(outline(next.root), tree);
    assert.equal(serializeMarkdown(next), expected);
    return next;
  };
  let doc = writes(remove("a\n\n---\n\nb\n\n---\n", "a"), "\n---\n\nb\n\n---\n", "R ---\nT b\nR ---\n");
  // The numbers of the lines count the blank line
  assert.deepEqual(nodeLines(doc).map(([, line]) => line), [1, 3, 5]);
  assert.deepEqual(nodeLines(remove("a\n\n---\n\nb\n\n---\n", "a")).map(([, line]) => line), [1, 3, 5]);
  // It goes away with the rule: another node becomes the first
  assert.ok(reorder(doc.root, doc.root.children[0], 1));
  doc = writes(doc, "b\n\n---\n\n---\n", "T b\nR ---\nR ---\n");
  // The closing line may be anything that is read as one: a rule with spaces after it, the underline of a text, a line in code
  writes(remove("a\n\n---  \n\nb\n\n--- \n", "a"), "\n---  \n\nb\n\n--- \n", "R ---\nT b\nR ---\n");
  writes(remove("a\n\n---\n\nb\n---\n", "a"), "\n---\n\nb\n---\n", "R ---\nT b\nT ---\n");
  writes(remove("a\n\n---\n\n```\n---\n```\n", "a"), "\n---\n\n```\n---\n```\n", "R ---\nC ```\n");
  // The line ending of the note is kept
  writes(remove("a\r\n\r\n---\r\n\r\nb\r\n\r\n---\r\n", "a"), "\r\n---\r\n\r\nb\r\n\r\n---\r\n", "R ---\nT b\nR ---\n");
  // Nothing would be read as front matter: no blank line
  writes(remove("a\n\n---\n\nb\n", "a"), "---\n\nb\n", "R ---\nT b\n");
  writes(remove("a\n\n***\n\nb\n\n---\n", "a"), "***\n\nb\n\n---\n", "R ***\nT b\nR ---\n");
  writes(remove("a\n\n---\n\nb\n\n***\n", "a"), "---\n\nb\n\n***\n", "R ---\nT b\nR ***\n");
  doc = parseMarkdown("---\n\nb\n", "t");
  assert.ok(rewrite(doc, "b", "c"));
  doc = writes(doc, "---\n\nc\n", "R ---\nT c\n");
  // The second rule is what makes it necessary
  assert.ok(pasteNodes(doc.root, doc.root, parseClipboard("---")));
  writes(doc, "\n---\n\nc\n\n---\n", "R ---\nT c\nR ---\n");
  // Front matter the note has stays as it is, with the one blank line any first node gets
  const front = "---\ntags: [a]\n---\n";
  doc = writes(remove(front + "\na\n\n---\n\nb\n\n---\n", "a"), front + "\n---\n\nb\n\n---\n", "R ---\nT b\nR ---\n");
  assert.equal(doc.frontMatter.length, 3);
  // Copied text is not a file: it gets no blank line
  doc = parseMarkdown("a\n\n---\n\nb\n\n---\n", "t");
  assert.equal(serializeNodes(doc, doc.root.children.slice(1)), "---\n\nb\n\n---");
});

test("Pasted text is not read as front matter", () => {
  const read = (text: string) => parseClipboard(text).map((n) => n.kind + ":" + n.text);
  assert.deepEqual(read("---\n\nx\n\n---"), ["rule:---", "text:x", "rule:---"]);
  assert.deepEqual(read("---\ntags: [a]\n---\n\n# T\n"), ["rule:---", "text:tags: [a]", "text:---", "heading:T"]);
  let doc = parseMarkdown("- a\n", "t");
  assert.ok(pasteNodes(doc.root, find(doc, "a"), parseClipboard("---\n\nx\n\n---")));
  doc = settle(doc);
  assert.equal(outline(doc.root), "- a\n  R ---\n  - x\n  R ---\n");
});

// ---- Random tests ----
let seed = 12345;
const rand = () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
};
const pick = <T>(xs: T[]): T => xs[Math.floor(rand() * xs.length)];

test("Random Markdown round-trips unchanged", () => {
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

/** rules is whether rule lines are mixed in. The first line may be one too (with a later `---` the source then has front matter). */
function randomSource(rules = false): string {
  const src: string[] = [];
  if (rules && rand() < 0.25) src.push(...pick([["---"], ["---", ""], ["", "---", ""], ["***", ""]]));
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
 * rules false: the tree after an operation equals, as it is, the tree written out and re-parsed.
 * rules true (rules mixed in): a rule placed after a heading goes into the previous heading on re-parsing, so the tree after an operation may change when re-parsed.
 * It checks that the written text does not change when re-parsed, and that the re-parsed tree no longer changes.
 *
 * Either way it checks that nothing is "dragged along":
 * - other than the operated node (and its descendants), no parent changes across the operation. Only rules may change
 * - a rule moves on re-parsing only into a heading (`displaced` others is 0)
 *
 * And that nothing vanishes into front matter: after every operation the front matter is that of the source, and re-parsing loses no node.
 */
function randomEdits(rules: boolean): void {
  let moves = 0;
  let rewrites = 0;
  let pastes = 0;
  /** How often a blank line had to be written before a first rule. */
  let kept = 0;
  const count = (root: MapNode): number => {
    let nodes = 0;
    walk(root, () => nodes++);
    return nodes;
  };
  const isUnder = (a: MapNode, x: MapNode): boolean => {
    for (let p = x.parent; p; p = p.parent) if (p === a) return true;
    return false;
  };
  for (let n = 0; n < 3000; n++) {
    let doc = parseMarkdown(randomSource(rules), "t");
    const front = doc.frontMatter;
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
        // Copies and pastes into another node: both re-parsing the text and pasting the tree as it is
        const sources = [node, pick(all)].filter((x, i, xs) => x.parent && xs.indexOf(x) === i);
        const tops = sources.filter((x) => !sources.some((y) => y !== x && isUnder(y, x)));
        const target = pick(all);
        if (!tops.length) ok = false;
        else {
          const copied = serializeNodes(doc, tops);
          assert.equal(serializeMarkdown(doc), snapshot, "copy changed the document");
          ok = pasteNodes(doc.root, target, rand() < 0.5 ? tops : parseClipboard(copied)) !== null;
          if (ok) pastes++;
        }
      }
      // After an operation that cannot be done, re-parse the original text and continue
      try {
        const placed = parentIds(doc.root);
        const nodes = count(doc.root);
        if (!ok) doc = parseMarkdown(snapshot, "t");
        else if (!rules) doc = commit(doc);
        else {
          const text = serializeMarkdown(doc);
          doc = settle(doc);
          assert.equal(serializeMarkdown(doc), text, "the text changes when re-parsed");
          const again = settle(doc);
          assert.ok(sameTree(doc.root, again.root), "読み直した木が、もう一度読み直すと変わる:\n" + text);
          // Re-parsing neither adds nor duplicates ids
          const ids = new Set<number>();
          walk(doc.root, (x) => {
            assert.ok(!ids.has(x.id), "duplicate ids");
            ids.add(x.id);
          });
        }
        assert.deepEqual(doc.frontMatter, front, "the front matter changed");
        if (ok) {
          assert.equal(count(doc.root), nodes, "the number of nodes changes when re-parsed");
          const text = serializeMarkdown(doc);
          if (text.startsWith("\n---") && !snapshot.startsWith("\n") && parseMarkdown(text.slice(1), "t").frontMatter.length) kept++;
          // A place changes on re-parsing only when a rule placed after a heading goes into the previous heading
          assert.equal(displaced(placed, doc.root).others, 0, "a node other than a rule after a heading changed place on re-parsing");
          // Other than the operated node, no parent changes (except rules)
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
  if (rules) assert.ok(kept > 20, "too few cases of a first rule that would open front matter: " + kept);
}

test("After random edits too, writing out and re-parsing gives the same tree", () => randomEdits(false));

test("Random edits with rules mixed in: the written text does not change when re-parsed, and the re-parsed tree no longer changes", () => randomEdits(true));

test("Export location: only the choice 'out' leaves the note's folder, for the folder out beside the note", () => {
  // The order is the order shown in the settings
  assert.deepEqual([...EXPORT_TARGETS], ["note", "out", "ask"]);
  assert.equal(exportFolder("メモ/検討", "note"), "メモ/検討");
  assert.equal(exportFolder("メモ/検討", "out"), "メモ/検討/out");
  // Without a dialog, "ask" saves beside the note
  assert.equal(exportFolder("メモ/検討", "ask"), "メモ/検討");
  // A note at the top of the vault
  assert.equal(exportFolder("", "out"), "out");
  assert.equal(exportFolder("", "note"), "");
});

test("Export names: the note's name for the whole map, 'note name - node text' for a branch", () => {
  assert.equal(exportName("検討メモ", null), "検討メモ");
  assert.equal(exportName("検討メモ", "操作"), "検討メモ - 操作");
  // Icons, mark markers, embeds and link syntax are removed
  assert.equal(exportName("検討メモ", "💡 **大事な** ==案== と `code`"), "検討メモ - 大事な 案 と code");
  assert.equal(exportName("検討メモ", "図 ![[構成図.png]] の説明"), "検討メモ - 図 の説明");
  assert.equal(exportName("検討メモ", "[[関連ノート|関連]] と [公式](https://example.com/a)"), "検討メモ - 関連 と 公式");
  // Characters that cannot be used in a file name become _, and long names are cut at 40 characters
  assert.equal(exportName("検討メモ", "a/b:c?d"), "検討メモ - a_b_c_d");
  assert.equal(exportName("検討メモ", "あ".repeat(60)), "検討メモ - " + "あ".repeat(40));
  // Multiple lines (code, quotes, tables) use the first line. If no text remains, just the note's name
  assert.equal(exportName("検討メモ", "> 引用\n> 2 行目"), "検討メモ - 引用");
  assert.equal(exportName("検討メモ", "![[構成図.png]]"), "検討メモ");
  // Any other embed reads as the link the map shows for it
  assert.equal(exportName("検討メモ", "まず ![[計画メモ]] を見る ![[構成図.png]]"), "検討メモ - まず 計画メモ を見る");
  assert.equal(exportName("検討メモ", "![[図.excalidraw|800]] と ![[計画メモ|計画]]"), "検討メモ - 図.excalidraw と 計画");
  assert.equal(exportName("検討メモ", "![[計画メモ|[案] 計画]] と [[計画メモ#[案] 費用]]"), "検討メモ - _案_ 計画 と 計画メモ__案_ 費用");
  assert.equal(exportName("検討メモ", "講演 ![題](https://youtu.be/abcdefghijk) の話"), "検討メモ - 講演 の話");
  assert.equal(exportName("検討メモ", "![計画](a.md) と ![](notes/plan_memo%20(1).md)"), "検討メモ - 計画 と plan_memo (1)");
});

test("Export resolution: normally 2x; a large map is fitted within the limits", () => {
  assert.equal(pixelRatioFor(400, 200), 2);
  assert.equal(pixelRatioFor(16000, 100), 1);
  assert.ok(pixelRatioFor(10000, 10000) * 10000 * pixelRatioFor(10000, 10000) * 10000 <= 50_000_000 + 1);
});

async function testPdf(): Promise<void> {
  // Makes 2 × 1 pixels (red, green) into one page of 96 × 48 px at 100% size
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
  // The xref positions point to the start of each obj
  const xref = Number(/startxref\n(\d+)\n/.exec(pdf)![1]);
  assert.equal(pdf.slice(xref, xref + 4), "xref");
  const rows = pdf.slice(xref).split("\n").slice(3, 8);
  rows.forEach((row, i) => assert.equal(pdf.slice(Number(row.slice(0, 10))).split("\n")[0], `${i + 1} 0 obj`));
  // Inflating the image content gives back the original RGB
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
