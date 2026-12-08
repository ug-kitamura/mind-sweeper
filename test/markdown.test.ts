import { strict as assert } from "node:assert";
import { matchHeading, normalizeTitle, parseMarkdown, sameTree, serializeMarkdown } from "../src/core/markdown";
import { MAX_LEVEL, MapNode, createNode, levelOf, maxLevel, normalizeSkips, relink, walk } from "../src/core/model";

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

const outline = (n: MapNode, depth = 0): string =>
  n.children.map((c) => "  ".repeat(depth) + c.title + "\n" + outline(c, depth + 1)).join("");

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
});

const SAMPLE = `---
tags: [a, b]
---

前書きの段落。

# プロジェクト

## 目的

- コスト削減
- 品質向上

## 課題
### 技術面
- 既存システムとの連携

\`\`\`sh
# これはコメントで、見出しではない
echo hi
\`\`\`

#### 飛び階層の下
本文

## まとめ ##
`;

test("構造の読み取り", () => {
  const doc = parseMarkdown(SAMPLE, "sample");
  assert.equal(
    outline(doc.root),
    "プロジェクト\n  目的\n  課題\n    技術面\n      飛び階層の下\n  まとめ\n",
  );
  assert.equal(doc.root.body, "前書きの段落。");
  const purpose = doc.root.children[0].children[0];
  assert.equal(purpose.body, "- コスト削減\n- 品質向上");
  const tech = doc.root.children[0].children[1].children[0];
  assert.ok(tech.body.includes("# これはコメントで、見出しではない"));
  assert.equal(doc.frontMatter.length, 3);
});

test("無変更なら完全に同じテキストに戻る", () => {
  const cases = [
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
  ];
  for (const text of cases) {
    const doc = parseMarkdown(text, "t");
    assert.equal(serializeMarkdown(doc), text, JSON.stringify(text));
  }
});

test("タイトルを 1 つ変えると 1 行だけ変わる", () => {
  const doc = parseMarkdown(SAMPLE, "sample");
  doc.root.children[0].children[0].title = "ねらい";
  const before = SAMPLE.split("\n");
  const after = serializeMarkdown(doc).split("\n");
  assert.equal(after.length, before.length);
  const changed = after.filter((line, i) => line !== before[i]);
  assert.deepEqual(changed, ["## ねらい"]);
});

test("移動すると見出しレベルが付け直される", () => {
  const doc = parseMarkdown("# A\n## B\n- b\n# C\n", "t");
  const [a, c] = doc.root.children;
  const b = a.children.pop()!;
  c.children.push(b);
  b.children.push(createNode("新規"));
  relink(doc.root);
  assert.equal(serializeMarkdown(doc), "# A\n# C\n\n## B\n- b\n### 新規\n");
});

test("末尾のノードを入れ替えても最後の改行は残る", () => {
  const doc = parseMarkdown("# A\n- a\n# B\n- b\n", "t");
  doc.root.children.reverse();
  assert.equal(serializeMarkdown(doc), "# B\n- b\n\n# A\n- a\n");
});

test("空のファイルに追加", () => {
  const doc = parseMarkdown("", "t");
  doc.root.children.push(createNode("最初"));
  relink(doc.root);
  assert.equal(serializeMarkdown(doc), "# 最初\n");
  doc.root.children[0].body = "- a\n- b";
  assert.equal(serializeMarkdown(doc), "# 最初\n\n- a\n- b\n");
  doc.root.body = "前書き";
  assert.equal(serializeMarkdown(doc), "前書き\n\n# 最初\n\n- a\n- b\n");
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
    "1. one", "| a | b |", "$$", "%% c %%",
  ];
  for (let n = 0; n < 3000; n++) {
    const lines: string[] = [];
    const count = Math.floor(rand() * 25);
    for (let i = 0; i < count; i++) lines.push(pick(pieces));
    const text = lines.join("\n");
    assert.equal(serializeMarkdown(parseMarkdown(text, "t")), text, JSON.stringify(text));
  }
});

test("ランダムな編集後も、書き出して読み直すと同じツリーになる", () => {
  for (let n = 0; n < 2000; n++) {
    const src: string[] = [];
    const count = 1 + Math.floor(rand() * 15);
    for (let i = 0; i < count; i++) {
      src.push("#".repeat(1 + Math.floor(rand() * 5)) + " n" + i);
      if (rand() < 0.5) src.push("- body " + i);
      if (rand() < 0.3) src.push("");
    }
    const doc = parseMarkdown(src.join("\n") + "\n", "t");
    for (let step = 0; step < 6; step++) {
      const all: MapNode[] = [];
      walk(doc.root, (x) => all.push(x));
      const node = pick(all);
      const op = Math.floor(rand() * 5);
      if (op === 0) {
        const fresh = createNode("new" + step);
        node.children.splice(Math.floor(rand() * (node.children.length + 1)), 0, fresh);
      } else if (op === 1 && node.parent) {
        node.parent.children.splice(node.parent.children.indexOf(node), 1);
      } else if (op === 2 && node.parent) {
        // 別の親へ移動（自分の子孫以外）
        const targets = all.filter((t) => {
          for (let p: MapNode | null = t; p; p = p.parent) if (p === node) return false;
          return true;
        });
        const target = pick(targets);
        node.parent.children.splice(node.parent.children.indexOf(node), 1);
        target.children.splice(Math.floor(rand() * (target.children.length + 1)), 0, node);
        node.skip = 0;
      } else if (op === 3) {
        node.body = rand() < 0.5 ? "" : "- edited\n\n  text";
      } else if (op === 4 && node.parent) {
        const sibs = node.parent.children;
        const i = sibs.indexOf(node);
        if (i > 0) [sibs[i - 1], sibs[i]] = [sibs[i], sibs[i - 1]];
      }
      relink(doc.root);
      normalizeSkips(doc.root);
    }
    if (maxLevel(doc.root) > MAX_LEVEL) continue;
    const text = serializeMarkdown(doc);
    const again = parseMarkdown(text, "t");
    assert.ok(sameTree(doc.root, again.root), text);
    assert.equal(serializeMarkdown(again), text);
    walk(again.root, (x) => assert.ok(levelOf(x) <= MAX_LEVEL));
  }
});

console.log(`markdown: ${passed} tests passed`);
