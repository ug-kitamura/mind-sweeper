// Unit tests for the rules that do not touch the screen (navigation, selection, search, folds).
// The expected results are the rules in openspec/specs/ and the behavior before these were extracted.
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
import { LINK_TARGETS, matchingTargets, nearestTargets, targetName } from "../src/domain/link-targets";
import { hidesWhenPresenting, markComments } from "../src/domain/comments";
import { LARGE_NOTE_NODES, applyFolds, foldForFirstOpening, foldKey, foldedPaths } from "../src/domain/folds";
import {
  hasBadNameChars,
  importFolder,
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

// ---------------------------------------------------------------- Comments

test("Comments inside a line: closed comments are replaced with placeholders. Inside inline code they stay", () => {
  const mark = (text: string) => {
    const found: string[] = [];
    return [markComments(text, found), ...found];
  };
  assert.deepEqual(mark("文 <!-- メモ --> 続き"), ["文 \uE0020\uE003 続き", "<!-- メモ -->"]);
  assert.deepEqual(mark("<!-- a --> 文 %% b %%"), ["\uE0020\uE003 文 \uE0021\uE003", "<!-- a -->", "%% b %%"]);
  assert.deepEqual(mark("`<!-- コード -->` と <!-- メモ -->"), ["`<!-- コード -->` と \uE0020\uE003", "<!-- メモ -->"]);
  // Unclosed comments and text without comments stay as they are
  assert.deepEqual(mark("文 <!-- 途中"), ["文 <!-- 途中"]);
  assert.deepEqual(mark("100% と 50%"), ["100% と 50%"]);
  assert.deepEqual(mark("ふつうの文"), ["ふつうの文"]);
});

test("Nodes hidden while presenting: comments, and items whose text is only a comment with no visible child. Hidden nodes show up in neither navigation nor search", () => {
  const doc = load(
    "# A\n\n<!-- メモ -->\n\n- a1 <!-- 途中 -->\n- <!-- 項目のメモ -->\n- <!-- 親のメモ -->\n  - 子\n- <!-- 中もメモ -->\n  - %% 孫のメモ %%\n- a2\n\n## %% 見出しのメモ %%\n",
  );
  const hide = docOrder(doc.root).filter(hidesWhenPresenting);
  // Even when the text is only a comment, a node with a visible child ("子") is not hidden. If the children are only comments, all are hidden together
  assert.deepEqual(names(hide), ["<!-- メモ -->", "<!-- 項目のメモ -->", "<!-- 中もメモ -->", "%% 孫のメモ %%", "%% 見出しのメモ %%"]);
  assert.equal(hidesWhenPresenting(doc.root), false);
  for (const n of hide) n.hidden = true;
  assert.deepEqual(names(visibleKids(find(doc, "A"))), ["a1 <!-- 途中 -->", "<!-- 親のメモ -->", "a2"]);
  assert.deepEqual(names(visibleOrder(doc.root)), ["A", "a1 <!-- 途中 -->", "<!-- 親のメモ -->", "子", "a2"]);
  assert.equal(lastVisible(doc.root).text, "a2");
  assert.equal(verticalNeighbour(find(doc, "a1 <!-- 途中 -->"), false)?.text, "<!-- 親のメモ -->");
  assert.equal(verticalNeighbour(find(doc, "a2"), true)?.text, "<!-- 親のメモ -->");
  // Hidden nodes do not match the search. Kept nodes, their children and comments inside a line do
  assert.deepEqual(texts(doc, findMatches(doc.root, "メモ")), ["<!-- 親のメモ -->"]);
  assert.deepEqual(texts(doc, findMatches(doc.root, "子")), ["子"]);
  assert.deepEqual(texts(doc, findMatches(doc.root, "途中")), ["a1 <!-- 途中 -->"]);
  for (const n of hide) n.hidden = false;
  assert.equal(findMatches(doc.root, "メモ").length, 6);
});

// ---------------------------------------------------------------- Navigation

test("Up and down: moves to the neighbor at the same depth, even across different parents", () => {
  const doc = load();
  assert.equal(verticalNeighbour(find(doc, "A1"), false)!.text, "A2");
  assert.equal(verticalNeighbour(find(doc, "A2"), false)!.text, "B1");
  assert.equal(verticalNeighbour(find(doc, "B1"), true)!.text, "A2");
  // Going up follows the bottom row of the neighboring branch
  assert.equal(verticalNeighbour(find(doc, "B1"), true)!.text, "A2");
});

test("Up and down: nowhere to go at the ends", () => {
  const doc = load();
  assert.equal(verticalNeighbour(find(doc, "A"), true), null);
  assert.equal(verticalNeighbour(find(doc, "A1"), true), null);
  assert.equal(verticalNeighbour(find(doc, "a11"), true), null);
  assert.equal(verticalNeighbour(find(doc, "B2"), false), null);
  assert.equal(verticalNeighbour(doc.root, false), null);
});

test("Up and down: when the neighboring branch has no visible node at the same depth, the deepest visible node in it", () => {
  const doc = load();
  // Below a12: the neighbor A2 has no children, so it stops at A2
  assert.equal(verticalNeighbour(find(doc, "a12"), false)!.text, "A2");
  assert.equal(verticalNeighbour(find(doc, "b21"), true)!.text, "B1");
  // It does not go into a folded branch
  find(doc, "B").collapsed = true;
  assert.equal(verticalNeighbour(find(doc, "A2"), false)!.text, "B");
  find(doc, "B").collapsed = false;
  find(doc, "A").collapsed = true;
  assert.equal(verticalNeighbour(find(doc, "B1"), true)!.text, "A");
});

test("Right: among the visible children, the vertically closest one", () => {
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
  // With no positions yet, the first child
  assert.equal(nearestChild(a, new Map())!.text, "A1");
  // No children, or folded
  assert.equal(nearestChild(find(doc, "A2"), pos), null);
  a.collapsed = true;
  assert.equal(nearestChild(a, pos), null);
});

test("Visible children, the last node, document order", () => {
  const doc = load();
  assert.equal(lastVisible(doc.root).text, "b21");
  find(doc, "B2").collapsed = true;
  assert.deepEqual(names(visibleKids(find(doc, "B2"))), []);
  assert.equal(lastVisible(doc.root).text, "B2");
  find(doc, "B").collapsed = true;
  assert.equal(lastVisible(doc.root).text, "B");
  // Document order includes what is inside folds, and the root
  assert.deepEqual(names(docOrder(doc.root)), ["Memo", "A", "A1", "a11", "a12", "A2", "B", "B1", "B2", "b21"]);
  // Visible order does not include the root or what is inside folds
  assert.deepEqual(names(visibleOrder(doc.root)), ["A", "A1", "a11", "a12", "A2", "B"]);
});

test("Path: the list of child indexes from the root round-trips", () => {
  const doc = load();
  assert.deepEqual(pathOf(doc.root), []);
  assert.deepEqual(pathOf(find(doc, "a12")), [0, 0, 1]);
  assert.equal(nodeAt(doc.root, [0, 0, 1])!.text, "a12");
  assert.equal(nodeAt(doc.root, [])!, doc.root);
  assert.equal(nodeAt(doc.root, [5]), null);
  assert.equal(nodeAt(doc.root, [0, 9, 0]), null);
  for (const n of docOrder(doc.root)) assert.equal(nodeAt(doc.root, pathOf(n)), n);
});

test("Moves that leave the node where it is", () => {
  const doc = load();
  const [a1, a2, a11, a12] = ["A1", "A2", "a11", "a12"].map((t) => find(doc, t));
  assert.equal(isSamePlace(a1, a2, "before"), true);
  assert.equal(isSamePlace(a2, a1, "after"), true);
  assert.equal(isSamePlace(a1, a2, "after"), false);
  assert.equal(isSamePlace(a12, a1, "child"), true);
  assert.equal(isSamePlace(a11, a1, "child"), false);
  // With a different parent, even a neighbor is a change of place
  assert.equal(isSamePlace(a12, a2, "before"), false);
});

// ---------------------------------------------------------------- Selection

test("Extending the selection: nodes passed are added. Going back the way it came removes them", () => {
  assert.deepEqual(extendSelection([], 1, 2), [1, 2]);
  assert.deepEqual(extendSelection([1, 2], 2, 3), [1, 2, 3]);
  assert.deepEqual(extendSelection([1, 2, 3], 3, 2), [1, 2]);
  assert.deepEqual(extendSelection([1, 2], 2, 1), [1]);
  // Returning to an earlier selected node by another route moves it to the end
  assert.deepEqual(extendSelection([1, 2, 3], 3, 1), [2, 3, 1]);
});

test("Ctrl+click: adds and removes. The last one is not removed. The root is not included", () => {
  const root = 9;
  assert.deepEqual(toggleSelection([], 1, root, 2), [1, 2]);
  assert.deepEqual(toggleSelection([1, 2], 2, root, 3), [1, 2, 3]);
  assert.deepEqual(toggleSelection([1, 2, 3], 3, root, 2), [1, 3]);
  assert.deepEqual(toggleSelection([], 1, root, 1), [1]);
  // Adding while the root is selected drops the root
  assert.deepEqual(toggleSelection([], root, root, 2), [2]);
});

test("Shift+click: selects the visible nodes from the first selected node, in document order", () => {
  const doc = load();
  const [a1, a11, a12, a2, b] = ids(doc, "A1", "a11", "a12", "A2", "B");
  assert.deepEqual(rangeSelection(doc.root, [], a1, a2), [a1, a11, a12, a2]);
  // Backwards, in the order selected (the last is the node selected last)
  assert.deepEqual(rangeSelection(doc.root, [], a2, a1), [a2, a12, a11, a1]);
  // With several selected, from the first selected node
  assert.deepEqual(rangeSelection(doc.root, [a12, a2], a2, b), [a12, a2, b]);
  // Nothing inside a fold is selected
  find(doc, "A1").collapsed = true;
  assert.deepEqual(rangeSelection(doc.root, [], a1, a2), [a1, a2]);
  // The root cannot be part of a range
  assert.equal(rangeSelection(doc.root, [], a1, doc.root.id), null);
  assert.equal(rangeSelection(doc.root, [], doc.root.id, a1), null);
});

test("Operation targets: descendants of selected nodes are dropped and the rest are in document order", () => {
  const doc = load();
  const b1 = find(doc, "B1");
  assert.deepEqual(names(selectedTops(doc.root, [], b1)), ["B1"]);
  assert.deepEqual(names(selectedTops(doc.root, [b1.id], b1)), ["B1"]);
  const picked = ids(doc, "B1", "a11", "A1", "A2");
  assert.deepEqual(names(selectedTops(doc.root, picked, find(doc, "A2"))), ["A1", "A2", "B1"]);
});

test("The node selected after removal: the sibling below, else the sibling above, else the parent", () => {
  const doc = load();
  const n = (t: string) => find(doc, t);
  assert.equal(selectionAfterRemoval([n("A1")]).text, "A2");
  assert.equal(selectionAfterRemoval([n("A2")]).text, "A1");
  assert.equal(selectionAfterRemoval([n("b21")]).text, "B2");
  // A node being removed is not chosen
  assert.equal(selectionAfterRemoval([n("A2"), n("A1")]).text, "A");
  assert.equal(selectionAfterRemoval([n("a11"), n("B1")]).text, "B2");
  assert.equal(selectionAfterRemoval([n("B2"), n("B1")]).text, "B");
});

test("A multiple selection is kept only when all its nodes remain and the last is the current selection", () => {
  const all = () => true;
  assert.deepEqual(keptSelection([1, 2, 3], 3, all), [1, 2, 3]);
  assert.deepEqual(keptSelection([1, 2, 3], 2, all), []);
  assert.deepEqual(keptSelection([1, 2, 3], 3, (id) => id !== 2), [1, 3]);
  assert.deepEqual(keptSelection([1, 2], 2, (id) => id !== 1), []);
  assert.deepEqual(keptSelection([1, 2, 3], 3, (id) => id !== 3), []);
});

// ---------------------------------------------------------------- Search

test("Search: case-insensitive, in document order, also inside folds. An empty text matches nothing", () => {
  const doc = load("# Apple\n\n## pineapple\n\n# Banana\n\n- APPLE pie\n");
  find(doc, "Banana").collapsed = true;
  assert.deepEqual(texts(doc, findMatches(doc.root, "apple")), ["Apple", "pineapple", "APPLE pie"]);
  assert.deepEqual(findMatches(doc.root, ""), []);
  assert.deepEqual(findMatches(doc.root, "zzz"), []);
  // The root (the file name) is searched too
  assert.deepEqual(texts(doc, findMatches(doc.root, "memo")), ["Memo"]);
});

test("Search: typing goes to the first match from the current node on; next and previous wrap around", () => {
  const doc = load("# x1\n\n# y\n\n# x2\n\n# z\n\n# x3\n");
  const hits = findMatches(doc.root, "x");
  const [x1, y, x2, z, x3] = ids(doc, "x1", "y", "x2", "z", "x3");
  assert.deepEqual(hits, [x1, x2, x3]);
  // On typing (0): itself if it matches, otherwise the first after it, otherwise the first of all
  assert.equal(nextMatch(doc.root, hits, x2, 0), x2);
  assert.equal(nextMatch(doc.root, hits, y, 0), x2);
  assert.equal(nextMatch(doc.root, [x1, x2], z, 0), x1);
  assert.equal(nextMatch(doc.root, hits, doc.root.id, 0), x1);
  // Next (1) and previous (-1)
  assert.equal(nextMatch(doc.root, hits, x1, 1), x2);
  assert.equal(nextMatch(doc.root, hits, x3, 1), x1);
  assert.equal(nextMatch(doc.root, hits, x1, -1), x3);
  assert.equal(nextMatch(doc.root, hits, x2, -1), x1);
  // From a node that is not a match, to the match after or before it
  assert.equal(nextMatch(doc.root, hits, y, 1), x2);
  assert.equal(nextMatch(doc.root, hits, z, -1), x2);
  assert.equal(nextMatch(doc.root, [x1, x2], z, 1), x1);
  assert.equal(nextMatch(doc.root, [x2, x3], doc.root.id, -1), x3);
});

// ---------------------------------------------------------------- Folds

test("Folds: remembered by the texts from the root. Nodes without children are not remembered", () => {
  const doc = load();
  assert.equal(foldKey(find(doc, "a12")), "A\tA1\ta12");
  assert.equal(foldKey(doc.root), "\u0000");
  assert.deepEqual(foldedPaths(doc.root), []);
  find(doc, "A1").collapsed = true;
  find(doc, "B").collapsed = true;
  // The fold flag of a node without children is not remembered
  find(doc, "A2").collapsed = true;
  assert.deepEqual(foldedPaths(doc.root), ["A\tA1", "B"]);
});

test("Folds: nodes with the remembered names are folded when reopened", () => {
  const doc = load();
  applyFolds(doc.root, ["A\tA1", "B", "A\tA2", "無い"]);
  const folded = docOrder(doc.root)
    .filter((n) => n.collapsed)
    .map((n) => n.text);
  // A2 has no children, so it is not folded
  assert.deepEqual(folded, ["A1", "B"]);
  assert.deepEqual(foldedPaths(doc.root), ["A\tA1", "B"]);
  const again = load();
  applyFolds(again.root, []);
  assert.deepEqual(foldedPaths(again.root), []);
});

/** A note of chapters (level 1), sections (level 2), items (level 3) and one note under the first item of each section (level 4). */
const sized = (chapters: number, sections: number, items: number): string => {
  const lines: string[] = [];
  for (let i = 0; i < chapters; i++) {
    lines.push("# C" + i, "");
    for (let j = 0; j < sections; j++) {
      lines.push("## S" + i + "-" + j, "");
      for (let k = 0; k < items; k++) lines.push("- I" + i + "-" + j + "-" + k);
      lines.push("  - N" + i + "-" + j, "");
    }
  }
  return lines.join("\n") + "\n";
};
const countNodes = (doc: MapDoc): number => docOrder(doc.root).length - 1;

test("Folds: a large note opened for the first time is unfolded down to the second level only", () => {
  // 10 chapters x (1 + 10 sections x (1 + 9 items + 1 note)) = 1110 nodes
  const doc = load(sized(10, 10, 9));
  assert.equal(countNodes(doc), 1110);
  assert.equal(foldForFirstOpening(doc.root), true);
  assert.equal(doc.root.collapsed, false);
  // Chapters stay unfolded, so the sections show. Sections and every deeper node with children are folded
  assert.equal(find(doc, "C3").collapsed, false);
  assert.equal(find(doc, "S3-4").collapsed, true);
  assert.equal(find(doc, "I3-4-8").collapsed, true, "the item that has the note under it");
  assert.equal(find(doc, "I3-4-0").collapsed, false, "no children, no fold");
  assert.equal(foldedPaths(doc.root).length, 200);
});

test("Folds: the threshold is more than 1000 nodes, the root not counted", () => {
  assert.equal(LARGE_NOTE_NODES, 1000);
  // 10 x (1 + 9 x 11) = 1000 nodes: not large
  const at = load(sized(10, 9, 9));
  assert.equal(countNodes(at), 1000);
  assert.equal(foldForFirstOpening(at.root), false);
  assert.deepEqual(foldedPaths(at.root), []);
  const over = load(sized(10, 9, 9) + "\n# One more\n");
  assert.equal(countNodes(over), 1001);
  assert.equal(foldForFirstOpening(over.root), true);
});

test("Folds: a large note with only two levels has nothing to fold", () => {
  const lines: string[] = [];
  for (let i = 0; i < 1100; i++) lines.push("- item " + i);
  const doc = load(lines.join("\n") + "\n");
  assert.equal(foldForFirstOpening(doc.root), false);
});

test("File names: characters that cannot be used", () => {
  for (const ch of ["\\", "/", ":", "*", "?", '"', "<", ">", "|", "#", "^", "[", "]"]) {
    assert.equal(hasBadNameChars(`a${ch}b`), true, ch);
    assert.equal(replaceBadNameChars(`a${ch}b${ch}`), "a_b_", ch);
  }
  assert.equal(hasBadNameChars("検討メモ 2026-12 (案).v2"), false);
  // Calling it repeatedly does not continue searching from the previous call
  assert.equal(hasBadNameChars("a#"), true);
  assert.equal(hasBadNameChars("a#"), true);
  assert.equal(replaceBadNameChars("そのまま"), "そのまま");
});

test("File names: joining with a folder", () => {
  assert.equal(joinPath("", "図.png"), "図.png");
  assert.equal(joinPath("案件", "図.png"), "案件/図.png");
  assert.equal(joinPath("案件/2026", "図.png"), "案件/2026/図.png");
});

test("File names: extension and number", () => {
  assert.deepEqual(splitExtension("図.png"), { base: "図", ext: ".png" });
  assert.deepEqual(splitExtension("a.b.tar.gz"), { base: "a.b.tar", ext: ".gz" });
  assert.deepEqual(splitExtension("README"), { base: "README", ext: "" });
  assert.deepEqual(splitExtension(".gitignore"), { base: ".gitignore", ext: "" });
  assert.equal(numberedName("図", ".png", 1), "図 1.png");
  assert.equal(numberedName("README", "", 12), "README 12");
});

test("File names: imported files", () => {
  const now = new Date(2026, 11, 23, 12, 50, 0);
  assert.equal(timestamp(now), "20261223125000");
  assert.equal(timestamp(new Date(2027, 0, 2, 3, 4, 5)), "20270102030405");
  assert.deepEqual(importName("写真.jpg", false, now), { base: "写真", ext: ".jpg" });
  assert.deepEqual(importName("a#b[1].pdf", false, now), { base: "a_b_1_", ext: ".pdf" });
  // Something with no name becomes image.png. Only a pasted image (named image) gets the same name as in Obsidian
  assert.deepEqual(importName("", false, now), { base: "image", ext: ".png" });
  assert.deepEqual(importName("", true, now), { base: "Pasted image 20261223125000", ext: ".png" });
  assert.deepEqual(importName("IMAGE.PNG", true, now), { base: "Pasted image 20261223125000", ext: ".PNG" });
  assert.deepEqual(importName("image.png", false, now), { base: "image", ext: ".png" });
  assert.deepEqual(importName("写真.jpg", true, now), { base: "写真", ext: ".jpg" });
});

test("Where an imported file is copied: only images and videos follow the setting", () => {
  // The default: everything beside the note (an empty string is the top of the vault)
  assert.equal(importFolder("Maps", true, "note"), "Maps");
  assert.equal(importFolder("", true, "note"), "");
  // The assets folder beside the note
  assert.equal(importFolder("Maps", true, "assets"), "Maps/assets");
  assert.equal(importFolder("", true, "assets"), "assets");
  // null: Obsidian's setting for new attachments decides
  assert.equal(importFolder("Maps", true, "obsidian"), null);
  // Other files stay beside the note whatever the setting
  assert.equal(importFolder("Maps", false, "assets"), "Maps");
  assert.equal(importFolder("Maps", false, "obsidian"), "Maps");
});

/** A file of a vault. */
function vaultFile(path: string) {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  return { path, name, basename: name.slice(0, dot), extension: name.slice(dot + 1) };
}
const paths = (files: { path: string }[]) => files.map((f) => f.path);
/** The open note and what was used recently. */
const around = (open: string, recent: string[] = []) => ({ open, recent });

test("Link targets with nothing typed: the open note, its folder, below it, recent, the rest", () => {
  const inOrder = [
    "Maps/Plan.md",
    // The same folder, notes and other files together
    "Maps/Agenda.md",
    "Maps/figure.png",
    "Maps/Zebra.md",
    // Any depth below it, by the name and not by the folder
    "Maps/z/deep/apple.md",
    "Maps/assets/demo.mp4",
    // Recent, the last used first
    "Old/zoo.md",
    "Maps2/near.md",
    "Old/bee.png",
    // The rest. A folder whose name only starts the same is not the folder of the note
    "Maps2/alpha.md",
    "Map.md",
    "Old/moss.md",
    "top.md",
  ];
  // A file of an earlier group has its place there, also when it is recent
  const recent = ["Maps/Zebra.md", "Old/zoo.md", "gone.md", "Maps2/near.md", "Maps/Plan.md", "Old/bee.png"];
  const files = [...inOrder].reverse().map(vaultFile);
  assert.deepEqual(paths(nearestTargets(files, around("Maps/Plan.md", recent))), inOrder);
  // The given list is left as it is
  assert.deepEqual(paths(files), [...inOrder].reverse());
  assert.deepEqual(nearestTargets([], around("a.md")), []);
});

test("Link targets with nothing typed: for a note at the top of the vault no folder counts as below", () => {
  const files = ["a/b.md", "a/c.md", "z.md", "note.md", "d/e.md"].map(vaultFile);
  assert.deepEqual(paths(nearestTargets(files, around("note.md", ["d/e.md"]))), ["note.md", "z.md", "d/e.md", "a/b.md", "a/c.md"]);
});

test("Link targets: numbers in names by their value, and equal names by the path", () => {
  const files = ["x/part 10.md", "x/part 2.md", "y/part 2.png", "y/part 2.md", "x/Part 1.md"].map(vaultFile);
  assert.deepEqual(paths(nearestTargets(files, around("n.md"))), ["x/Part 1.md", "x/part 2.md", "y/part 2.md", "y/part 2.png", "x/part 10.md"]);
});

test("Link targets: at most 200, the first ones of the whole vault", () => {
  const all = Array.from({ length: 1000 }, (_, i) => `far/n${i}.md`);
  // In a mixed order: 7 has no factor in common with 1000
  const mixed = all.map((_, i) => vaultFile(all[(i * 7) % 1000]));
  const listed = nearestTargets([...mixed, vaultFile("near/b.md"), vaultFile("near/a.md")], around("near/a.md", ["far/n999.md"]));
  assert.equal(LINK_TARGETS, 200);
  assert.deepEqual(paths(listed), ["near/a.md", "near/b.md", "far/n999.md", ...all.slice(0, 197)]);
  assert.deepEqual(paths(matchingTargets(mixed, "n", () => ({ score: 0, matches: [] }), around("near/a.md")).map((t) => t.file)), all.slice(0, 200));
});

test("Link targets for a typed text: one ranking, and what is compared", () => {
  /** An earlier match scores higher. */
  const find = (files: string[], query: string, near = around("note.md")) =>
    paths(matchingTargets(files.map(vaultFile), query, (text) => (text.includes(query) ? { score: -text.indexOf(query), matches: [] } : null), near).map((t) => t.file));
  // The better match first, whatever the kind of file and however far
  assert.deepEqual(find(["my photo.md", "other.md", "far/photo.png"], "photo"), ["far/photo.png", "my photo.md"]);
  // For the same score the nearer file, whatever its length, then the shorter name, then the alphabet
  assert.deepEqual(
    find(
      ["o/photo.md", "r/photo 1.md", "M/x/photo.md", "q/photo 1.md", "M/photo.png", "M/photo b.md", "M/photo a.md", "M/photo.md", "M/photo of the day.md"],
      "photo",
      around("M/photo of the day.md", ["r/photo 1.md", "q/photo 1.md"]),
    ),
    ["M/photo of the day.md", "M/photo.md", "M/photo a.md", "M/photo b.md", "M/photo.png", "M/x/photo.md", "r/photo 1.md", "q/photo 1.md", "o/photo.md"],
  );
  // The extension counts, but not that of a note
  assert.deepEqual(find(["a.png", "b.pdf", "c.md"], "png"), ["a.png"]);
  assert.deepEqual(find(["a.png", "c.md"], "md"), []);
  // With a "/" the whole path is compared, otherwise the name alone
  const inFolders = ["img/a.png", "img/b.md", "doc/a.png"];
  assert.deepEqual(find(inFolders, "img/"), ["img/b.md", "img/a.png"]);
  assert.deepEqual(find(inFolders, "img"), []);
  assert.equal(targetName(vaultFile("img/a.png")), "a.png");
  assert.equal(targetName(vaultFile("img/b.md")), "b");
});

test("Link targets for a typed text: the matching parts of the name, without the folder and the extension", () => {
  /** The name with [ ] around each matching part. The match function finds every character of the query in turn, one range each. */
  const marked = (path: string, query: string, ranges?: [number, number][]) => {
    const byCharacter = (text: string) => {
      let at = -1;
      const matches = [...query].map((c): [number, number] => ((at = text.indexOf(c, at + 1)), [at, at + 1]));
      return { score: 0, matches: ranges ?? matches };
    };
    const [{ file, matches }] = matchingTargets([vaultFile(path)], query, byCharacter, around("n.md"));
    return matches.reduceRight((name, [from, to]) => `${name.slice(0, from)}[${name.slice(from, to)}]${name.slice(to)}`, file.basename);
  };
  // Characters next to each other are one part, the others are parts of their own
  assert.equal(marked("Plans/Roadmap.md", "oad"), "R[oad]map");
  assert.equal(marked("Plans/Roadmap.md", "Rmp"), "[R]oad[m]a[p]");
  // The extension is no part of the name that is shown
  assert.equal(marked("photo.png", "o.p"), "ph[o]to");
  assert.equal(marked("photo.png", ".png"), "photo");
  // With a "/" the path is compared, and only what lies in the name is left
  assert.equal(marked("Plans/Roadmap.md", "ns/Roa"), "[Roa]dmap");
  assert.equal(marked("img/photo.png", "img/"), "photo");
  assert.equal(marked("img/photo.png", "/oo.png"), "ph[o]t[o]");
  assert.equal(marked("top.md", "/", [[0, 2]]), "[to]p");
  // In any order, overlapping, and across the edges of the name
  assert.equal(marked("a/Roadmap.md", "/", [[6, 12], [0, 3], [3, 4], [2, 4]]), "[Ro]ad[map]");
});

console.log(`domain: ${passed} tests passed`);
