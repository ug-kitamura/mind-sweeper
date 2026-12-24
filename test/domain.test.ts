// 画面に触らない決まり（移動先、選択、検索、折りたたみ）の単体テスト。
// 期待する結果は、openspec/specs/ の決まりと、切り出す前の動き。
import { strict as assert } from "node:assert";
import { parseMarkdown } from "../src/domain/markdown";
import { MapDoc, MapNode, walk } from "../src/domain/tree";
import {
  docOrder,
  isSamePlace,
  lastVisible,
  nearestChild,
  nodeAt,
  pathOf,
  verticalNeighbour,
  visibleKids,
  visibleOrder,
} from "../src/domain/navigation";
import {
  extendSelection,
  keptSelection,
  rangeSelection,
  selectedTops,
  selectionAfterRemoval,
  toggleSelection,
} from "../src/domain/selection";
import { findMatches, nextMatch } from "../src/domain/search";
import { hidesWhenPresenting, markComments } from "../src/domain/comments";
import { applyFolds, foldKey, foldedPaths } from "../src/domain/folds";
import {
  hasBadNameChars,
  importName,
  joinPath,
  numberedName,
  replaceBadNameChars,
  splitExtension,
  timestamp,
} from "../src/domain/names";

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

const SAMPLE = `# A

## A1

- a11
- a12

## A2

# B

## B1

## B2

- b21
`;
const load = (text = SAMPLE): MapDoc => parseMarkdown(text, "Memo", "space2");
const find = (doc: MapDoc, text: string): MapNode => {
  let hit: MapNode | null = null;
  walk(doc.root, (n) => {
    if (!hit && n.text === text) hit = n;
  });
  assert.ok(hit, "ノードが見つからない: " + text);
  return hit!;
};
const names = (nodes: readonly (MapNode | null)[]) => nodes.map((n) => n?.text ?? null);
const ids = (doc: MapDoc, ...texts: string[]) => texts.map((t) => find(doc, t).id);
const texts = (doc: MapDoc, list: number[]) => list.map((id) => docOrder(doc.root).find((n) => n.id === id)!.text);

// ---------------------------------------------------------------- コメント

test("文の途中のコメント: 閉じているコメントを目印に置き換える。行内のコードの中は、そのまま", () => {
  const mark = (text: string) => {
    const found: string[] = [];
    return [markComments(text, found), ...found];
  };
  assert.deepEqual(mark("文 <!-- メモ --> 続き"), ["文 \uE0020\uE003 続き", "<!-- メモ -->"]);
  assert.deepEqual(mark("<!-- a --> 文 %% b %%"), ["\uE0020\uE003 文 \uE0021\uE003", "<!-- a -->", "%% b %%"]);
  assert.deepEqual(mark("`<!-- コード -->` と <!-- メモ -->"), ["`<!-- コード -->` と \uE0020\uE003", "<!-- メモ -->"]);
  // 閉じていないコメントと、コメントの無い文字は、そのまま
  assert.deepEqual(mark("文 <!-- 途中"), ["文 <!-- 途中"]);
  assert.deepEqual(mark("100% と 50%"), ["100% と 50%"]);
  assert.deepEqual(mark("ふつうの文"), ["ふつうの文"]);
});

test("プレゼン中に隠すノード: コメントと、文字がコメントだけで見せる子の無い項目。隠したノードは、移動先にも検索にも出ない", () => {
  const doc = load(
    "# A\n\n<!-- メモ -->\n\n- a1 <!-- 途中 -->\n- <!-- 項目のメモ -->\n- <!-- 親のメモ -->\n  - 子\n- <!-- 中もメモ -->\n  - %% 孫のメモ %%\n- a2\n\n## %% 見出しのメモ %%\n",
  );
  const hide = docOrder(doc.root).filter(hidesWhenPresenting);
  // 文字がコメントだけでも、見せる子（「子」）があれば隠さない。子がコメントだけなら、まとめて隠す
  assert.deepEqual(names(hide), ["<!-- メモ -->", "<!-- 項目のメモ -->", "<!-- 中もメモ -->", "%% 孫のメモ %%", "%% 見出しのメモ %%"]);
  assert.equal(hidesWhenPresenting(doc.root), false);
  for (const n of hide) n.hidden = true;
  assert.deepEqual(names(visibleKids(find(doc, "A"))), ["a1 <!-- 途中 -->", "<!-- 親のメモ -->", "a2"]);
  assert.deepEqual(names(visibleOrder(doc.root)), ["A", "a1 <!-- 途中 -->", "<!-- 親のメモ -->", "子", "a2"]);
  assert.equal(lastVisible(doc.root).text, "a2");
  assert.equal(verticalNeighbour(find(doc, "a1 <!-- 途中 -->"), false)?.text, "<!-- 親のメモ -->");
  assert.equal(verticalNeighbour(find(doc, "a2"), true)?.text, "<!-- 親のメモ -->");
  // 隠したノードは、検索に当たらない。残したノード、その子、文の途中のコメントは当たる
  assert.deepEqual(texts(doc, findMatches(doc.root, "メモ")), ["<!-- 親のメモ -->"]);
  assert.deepEqual(texts(doc, findMatches(doc.root, "子")), ["子"]);
  assert.deepEqual(texts(doc, findMatches(doc.root, "途中")), ["a1 <!-- 途中 -->"]);
  for (const n of hide) n.hidden = false;
  assert.equal(findMatches(doc.root, "メモ").length, 6);
});

// ---------------------------------------------------------------- 移動先

test("上下: 同じ階層の隣へ移る。親が違っていても移る", () => {
  const doc = load();
  assert.equal(verticalNeighbour(find(doc, "A1"), false)!.text, "A2");
  assert.equal(verticalNeighbour(find(doc, "A2"), false)!.text, "B1");
  assert.equal(verticalNeighbour(find(doc, "B1"), true)!.text, "A2");
  // 上へは、隣の枝のいちばん下の並びをたどる
  assert.equal(verticalNeighbour(find(doc, "B1"), true)!.text, "A2");
});

test("上下: 端では移る先が無い", () => {
  const doc = load();
  assert.equal(verticalNeighbour(find(doc, "A"), true), null);
  assert.equal(verticalNeighbour(find(doc, "A1"), true), null);
  assert.equal(verticalNeighbour(find(doc, "a11"), true), null);
  assert.equal(verticalNeighbour(find(doc, "B2"), false), null);
  assert.equal(verticalNeighbour(doc.root, false), null);
});

test("上下: 隣の枝に同じ階層が見えていなければ、見えている中のいちばん深いノード", () => {
  const doc = load();
  // a12 の下: 隣の A2 には子が無いので、A2 で止まる
  assert.equal(verticalNeighbour(find(doc, "a12"), false)!.text, "A2");
  assert.equal(verticalNeighbour(find(doc, "b21"), true)!.text, "B1");
  // たたんだ枝の中へは入らない
  find(doc, "B").collapsed = true;
  assert.equal(verticalNeighbour(find(doc, "A2"), false)!.text, "B");
  find(doc, "B").collapsed = false;
  find(doc, "A").collapsed = true;
  assert.equal(verticalNeighbour(find(doc, "B1"), true)!.text, "A");
});

test("右: 見えている子のうち、縦の距離がいちばん近い子", () => {
  const doc = load();
  const a = find(doc, "A");
  const [a1, a2] = ids(doc, "A1", "A2");
  const pos = new Map([
    [a.id, { y: 100, h: 20 }],
    [a1, { y: 0, h: 20 }],
    [a2, { y: 90, h: 20 }],
  ]);
  assert.equal(nearestChild(a, pos)!.text, "A2");
  pos.set(a1, { y: 100, h: 20 });
  assert.equal(nearestChild(a, pos)!.text, "A1");
  // 位置がまだ無いときは、最初の子
  assert.equal(nearestChild(a, new Map())!.text, "A1");
  // 子が無い、たたんである
  assert.equal(nearestChild(find(doc, "A2"), pos), null);
  a.collapsed = true;
  assert.equal(nearestChild(a, pos), null);
});

test("見えている子、最後のノード、文書の順", () => {
  const doc = load();
  assert.equal(lastVisible(doc.root).text, "b21");
  find(doc, "B2").collapsed = true;
  assert.deepEqual(names(visibleKids(find(doc, "B2"))), []);
  assert.equal(lastVisible(doc.root).text, "B2");
  find(doc, "B").collapsed = true;
  assert.equal(lastVisible(doc.root).text, "B");
  // 文書の順は、たたんだ中も、ルートも含む
  assert.deepEqual(names(docOrder(doc.root)), ["Memo", "A", "A1", "a11", "a12", "A2", "B", "B1", "B2", "b21"]);
  // 見えている順は、ルートと、たたんだ中を含まない
  assert.deepEqual(names(visibleOrder(doc.root)), ["A", "A1", "a11", "a12", "A2", "B"]);
});

test("道筋: ルートからの子の番号の並びで、行き来できる", () => {
  const doc = load();
  assert.deepEqual(pathOf(doc.root), []);
  assert.deepEqual(pathOf(find(doc, "a12")), [0, 0, 1]);
  assert.equal(nodeAt(doc.root, [0, 0, 1])!.text, "a12");
  assert.equal(nodeAt(doc.root, [])!, doc.root);
  assert.equal(nodeAt(doc.root, [5]), null);
  assert.equal(nodeAt(doc.root, [0, 9, 0]), null);
  for (const n of docOrder(doc.root)) assert.equal(nodeAt(doc.root, pathOf(n)), n);
});

test("動かしても場所が変わらない移動", () => {
  const doc = load();
  const [a1, a2, a11, a12] = ["A1", "A2", "a11", "a12"].map((t) => find(doc, t));
  assert.equal(isSamePlace(a1, a2, "before"), true);
  assert.equal(isSamePlace(a2, a1, "after"), true);
  assert.equal(isSamePlace(a1, a2, "after"), false);
  assert.equal(isSamePlace(a12, a1, "child"), true);
  assert.equal(isSamePlace(a11, a1, "child"), false);
  // 親が違えば、隣でも場所は変わる
  assert.equal(isSamePlace(a12, a2, "before"), false);
});

// ---------------------------------------------------------------- 選択

test("選択を広げる: 通ったノードを足す。来た方向へ戻ると外れる", () => {
  assert.deepEqual(extendSelection([], 1, 2), [1, 2]);
  assert.deepEqual(extendSelection([1, 2], 2, 3), [1, 2, 3]);
  assert.deepEqual(extendSelection([1, 2, 3], 3, 2), [1, 2]);
  assert.deepEqual(extendSelection([1, 2], 2, 1), [1]);
  // 前に選んだノードへ、別の道で戻ったときは、末尾へ移す
  assert.deepEqual(extendSelection([1, 2, 3], 3, 1), [2, 3, 1]);
});

test("Ctrl+クリック: 足す、外す。最後の 1 つは外さない。ルートは入れない", () => {
  const root = 9;
  assert.deepEqual(toggleSelection([], 1, root, 2), [1, 2]);
  assert.deepEqual(toggleSelection([1, 2], 2, root, 3), [1, 2, 3]);
  assert.deepEqual(toggleSelection([1, 2, 3], 3, root, 2), [1, 3]);
  assert.deepEqual(toggleSelection([], 1, root, 1), [1]);
  // ルートを選んでいるときに足すと、ルートは外れる
  assert.deepEqual(toggleSelection([], root, root, 2), [2]);
});

test("Shift+クリック: 最初に選んだノードから、見えているノードを文書の順でまとめて選ぶ", () => {
  const doc = load();
  const [a1, a11, a12, a2, b] = ids(doc, "A1", "a11", "a12", "A2", "B");
  assert.deepEqual(rangeSelection(doc.root, [], a1, a2), [a1, a11, a12, a2]);
  // 逆向きは、選んだ順（末尾が最後に選んだノード）
  assert.deepEqual(rangeSelection(doc.root, [], a2, a1), [a2, a12, a11, a1]);
  // 複数選んでいるときは、最初に選んだノードから
  assert.deepEqual(rangeSelection(doc.root, [a12, a2], a2, b), [a12, a2, b]);
  // たたんだ中は選ばない
  find(doc, "A1").collapsed = true;
  assert.deepEqual(rangeSelection(doc.root, [], a1, a2), [a1, a2]);
  // ルートは範囲にできない
  assert.equal(rangeSelection(doc.root, [], a1, doc.root.id), null);
  assert.equal(rangeSelection(doc.root, [], doc.root.id, a1), null);
});

test("操作の相手: 選んだノードの子孫は除き、文書の順に並べる", () => {
  const doc = load();
  const b1 = find(doc, "B1");
  assert.deepEqual(names(selectedTops(doc.root, [], b1)), ["B1"]);
  assert.deepEqual(names(selectedTops(doc.root, [b1.id], b1)), ["B1"]);
  const picked = ids(doc, "B1", "a11", "A1", "A2");
  assert.deepEqual(names(selectedTops(doc.root, picked, find(doc, "A2"))), ["A1", "A2", "B1"]);
});

test("取り除いたあとに選ぶノード: 下の兄弟、無ければ上の兄弟、無ければ親", () => {
  const doc = load();
  const n = (t: string) => find(doc, t);
  assert.equal(selectionAfterRemoval([n("A1")]).text, "A2");
  assert.equal(selectionAfterRemoval([n("A2")]).text, "A1");
  assert.equal(selectionAfterRemoval([n("b21")]).text, "B2");
  // 取り除くノードは、選ぶ先にしない
  assert.equal(selectionAfterRemoval([n("A2"), n("A1")]).text, "A");
  assert.equal(selectionAfterRemoval([n("a11"), n("B1")]).text, "B2");
  assert.equal(selectionAfterRemoval([n("B2"), n("B1")]).text, "B");
});

test("複数の選択を残すのは、全部のノードが残り、末尾が今の選択のときだけ", () => {
  const all = () => true;
  assert.deepEqual(keptSelection([1, 2, 3], 3, all), [1, 2, 3]);
  assert.deepEqual(keptSelection([1, 2, 3], 2, all), []);
  assert.deepEqual(keptSelection([1, 2, 3], 3, (id) => id !== 2), [1, 3]);
  assert.deepEqual(keptSelection([1, 2], 2, (id) => id !== 1), []);
  assert.deepEqual(keptSelection([1, 2, 3], 3, (id) => id !== 3), []);
});

// ---------------------------------------------------------------- 検索

test("検索: 大文字と小文字を区別しない。文書の順。たたんだ中も探す。空の文字は一致なし", () => {
  const doc = load("# Apple\n\n## pineapple\n\n# Banana\n\n- APPLE pie\n");
  find(doc, "Banana").collapsed = true;
  assert.deepEqual(texts(doc, findMatches(doc.root, "apple")), ["Apple", "pineapple", "APPLE pie"]);
  assert.deepEqual(findMatches(doc.root, ""), []);
  assert.deepEqual(findMatches(doc.root, "zzz"), []);
  // ルート（ファイルの名前）も探す
  assert.deepEqual(texts(doc, findMatches(doc.root, "memo")), ["Memo"]);
});

test("検索: 打ったときは今のノード以降の最初の一致、次と前は循環する", () => {
  const doc = load("# x1\n\n# y\n\n# x2\n\n# z\n\n# x3\n");
  const hits = findMatches(doc.root, "x");
  const [x1, y, x2, z, x3] = ids(doc, "x1", "y", "x2", "z", "x3");
  assert.deepEqual(hits, [x1, x2, x3]);
  // 打ったとき（0）: 自分が一致なら自分、そうでなければ後ろの最初、無ければ先頭
  assert.equal(nextMatch(doc.root, hits, x2, 0), x2);
  assert.equal(nextMatch(doc.root, hits, y, 0), x2);
  assert.equal(nextMatch(doc.root, [x1, x2], z, 0), x1);
  assert.equal(nextMatch(doc.root, hits, doc.root.id, 0), x1);
  // 次（1）と前（-1）
  assert.equal(nextMatch(doc.root, hits, x1, 1), x2);
  assert.equal(nextMatch(doc.root, hits, x3, 1), x1);
  assert.equal(nextMatch(doc.root, hits, x1, -1), x3);
  assert.equal(nextMatch(doc.root, hits, x2, -1), x1);
  // 一致でないノードからは、その後ろ・前の一致へ
  assert.equal(nextMatch(doc.root, hits, y, 1), x2);
  assert.equal(nextMatch(doc.root, hits, z, -1), x2);
  assert.equal(nextMatch(doc.root, [x1, x2], z, 1), x1);
  assert.equal(nextMatch(doc.root, [x2, x3], doc.root.id, -1), x3);
});

// ---------------------------------------------------------------- 折りたたみ

test("折りたたみ: ルートからの文字の並びで覚える。子の無いノードは覚えない", () => {
  const doc = load();
  assert.equal(foldKey(find(doc, "a12")), "A\tA1\ta12");
  assert.equal(foldKey(doc.root), "\u0000");
  assert.deepEqual(foldedPaths(doc.root), []);
  find(doc, "A1").collapsed = true;
  find(doc, "B").collapsed = true;
  // 子の無いノードの印は、覚えない
  find(doc, "A2").collapsed = true;
  assert.deepEqual(foldedPaths(doc.root), ["A\tA1", "B"]);
});

test("折りたたみ: 覚えた名前のノードを、開き直したときにたたむ", () => {
  const doc = load();
  applyFolds(doc.root, ["A\tA1", "B", "A\tA2", "無い"]);
  const folded = docOrder(doc.root)
    .filter((n) => n.collapsed)
    .map((n) => n.text);
  // A2 は子が無いので、たたまない
  assert.deepEqual(folded, ["A1", "B"]);
  assert.deepEqual(foldedPaths(doc.root), ["A\tA1", "B"]);
  const again = load();
  applyFolds(again.root, []);
  assert.deepEqual(foldedPaths(again.root), []);
});

test("ファイルの名前: 使えない文字", () => {
  for (const ch of ["\\", "/", ":", "*", "?", '"', "<", ">", "|", "#", "^", "[", "]"]) {
    assert.equal(hasBadNameChars(`a${ch}b`), true, ch);
    assert.equal(replaceBadNameChars(`a${ch}b${ch}`), "a_b_", ch);
  }
  assert.equal(hasBadNameChars("検討メモ 2026-12 (案).v2"), false);
  // 続けて呼んでも、前の呼び出しの続きから探さない
  assert.equal(hasBadNameChars("a#"), true);
  assert.equal(hasBadNameChars("a#"), true);
  assert.equal(replaceBadNameChars("そのまま"), "そのまま");
});

test("ファイルの名前: フォルダとつなぐ", () => {
  assert.equal(joinPath("", "図.png"), "図.png");
  assert.equal(joinPath("案件", "図.png"), "案件/図.png");
  assert.equal(joinPath("案件/2026", "図.png"), "案件/2026/図.png");
});

test("ファイルの名前: 拡張子と番号", () => {
  assert.deepEqual(splitExtension("図.png"), { base: "図", ext: ".png" });
  assert.deepEqual(splitExtension("a.b.tar.gz"), { base: "a.b.tar", ext: ".gz" });
  assert.deepEqual(splitExtension("README"), { base: "README", ext: "" });
  assert.deepEqual(splitExtension(".gitignore"), { base: ".gitignore", ext: "" });
  assert.equal(numberedName("図", ".png", 1), "図 1.png");
  assert.equal(numberedName("README", "", 12), "README 12");
});

test("ファイルの名前: 持ち込んだファイル", () => {
  const now = new Date(2026, 11, 23, 12, 50, 0);
  assert.equal(timestamp(now), "20261223125000");
  assert.equal(timestamp(new Date(2027, 0, 2, 3, 4, 5)), "20270102030405");
  assert.deepEqual(importName("写真.jpg", false, now), { base: "写真", ext: ".jpg" });
  assert.deepEqual(importName("a#b[1].pdf", false, now), { base: "a_b_1_", ext: ".pdf" });
  // 名前の無い物は image.png。貼り付けた画像（名前が image）だけ、Obsidian と同じ名前にする
  assert.deepEqual(importName("", false, now), { base: "image", ext: ".png" });
  assert.deepEqual(importName("", true, now), { base: "Pasted image 20261223125000", ext: ".png" });
  assert.deepEqual(importName("IMAGE.PNG", true, now), { base: "Pasted image 20261223125000", ext: ".PNG" });
  assert.deepEqual(importName("image.png", false, now), { base: "image", ext: ".png" });
  assert.deepEqual(importName("写真.jpg", true, now), { base: "写真", ext: ".jpg" });
});

console.log(`domain: ${passed} tests passed`);
