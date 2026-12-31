// Unit tests for the line each node is written on, and for looking a node up by a line (what Obsidian's outline and links pass).
import { strict as assert } from "node:assert";
import { nodeLines, parseMarkdown, serializeMarkdown } from "../src/domain/markdown";
import { MapNode, ReadonlyNode, walk } from "../src/domain/tree";
import { Editor } from "../src/editor/editor";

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

const NOTE = `---
tags: [a]
---

# Plan

Some text
that goes on

## Notes

- one
  - nested

\`\`\`js
const a = 1;

const b = 2;
\`\`\`

## Notes

1. first
2. second

| a | b |
| - | - |
| 1 | 2 |

# Later
`;

const byId = (root: MapNode): Map<number, MapNode> => {
  const map = new Map<number, MapNode>();
  walk(root, (n) => void map.set(n.id, n));
  return map;
};

test("every node starts on the line where its own first line is written", () => {
  const doc = parseMarkdown(NOTE, "t", "space2");
  const lines = serializeMarkdown(doc).split("\n");
  const nodes = byId(doc.root);
  const starts = nodeLines(doc);
  // Every node but the root, in document order
  assert.equal(starts.length, nodes.size - 1);
  for (let i = 1; i < starts.length; i++) assert.ok(starts[i][1] > starts[i - 1][1]);
  for (const [id, line] of starts) {
    const node = nodes.get(id)!;
    assert.equal(lines[line], node.raw!.lines[0], node.text);
  }
  const at = (text: string) => starts.filter(([id]) => nodes.get(id)!.text === text).map(([, line]) => line);
  // The front matter counts. Two headings with the same text have their own lines
  assert.deepEqual(at("Plan"), [4]);
  assert.deepEqual(at("Notes"), [9, 20]);
  assert.deepEqual(at("Later"), [29]);
});

function open(text: string): { ed: Editor; find: (text: string, nth?: number) => ReadonlyNode } {
  const ed = new Editor(() => {});
  ed.setDefaultIndent("space2");
  ed.load(text, "Memo", { reset: true });
  const find = (wanted: string, nth = 0) => {
    const all: ReadonlyNode[] = [];
    walk(ed.root, (n) => void (n.text === wanted && n.parent && all.push(n)));
    return all[nth];
  };
  return { ed, find };
}

test("the lines follow the tree after a change, without the file being read again", () => {
  const { ed, find } = open("# A\n\n- a\n\n# B\n\n- b\n");
  assert.equal(ed.move(find("B"), find("A"), "before"), "moved");
  assert.deepEqual(ed.text().split("\n"), ["# B", "", "- b", "", "# A", "", "- a", ""]);
  assert.deepEqual(["B", "b", "A", "a"].map((t) => ed.headingLine(find(t))), [0, 0, 4, 4]);
  assert.deepEqual([0, 2, 4, 6].map((line) => ed.nodeAtLine(line)?.text), ["B", "b", "A", "a"]);
});

test("the line of a node, and null for the root, which is not written", () => {
  const { ed, find } = open(NOTE);
  assert.deepEqual([find("Plan"), find("Notes"), find("Notes", 1), find("Later")].map((n) => ed.lineOf(n)), [4, 9, 20, 29]);
  assert.equal(ed.lineOf(ed.root), null);
});

test("the node that stands for a line: nothing is unfolded, so inside a fold it is the topmost folded ancestor", () => {
  const { ed, find } = open("# A\n\n## B\n\n- b\n  - c\n\n# D\n\n- d\n");
  ed.select([find("d").id]);
  const at = (line: number) => ed.shownNodeAtLine(line).text;
  assert.deepEqual([0, 2, 4, 5, 6, 7, 9].map(at), ["A", "B", "b", "c", "c", "D", "d"]);
  ed.toggleFold(find("b"));
  assert.deepEqual([4, 5].map(at), ["b", "b"]);
  ed.toggleFold(find("A"));
  assert.deepEqual([0, 2, 4, 5, 7].map(at), ["A", "A", "A", "A", "D"]);
  assert.deepEqual([find("A").collapsed, find("B").collapsed, find("b").collapsed], [true, false, true]);
  // Folding selects nothing: d was selected all along
  assert.equal(ed.selected.text, "d");
});

test("the node that stands for a line: a selected root stays while no node starts above the line", () => {
  const plain = open("# A\n\n- a\n");
  assert.equal(plain.ed.shownNodeAtLine(0), plain.ed.root);
  assert.equal(plain.ed.shownNodeAtLine(1), plain.find("A"));
  plain.ed.select([plain.find("a").id]);
  assert.equal(plain.ed.shownNodeAtLine(0), plain.find("A"));
  // With front matter: its lines, the blank line below it, and the first node
  const { ed, find } = open("---\nk: v\n---\n\n# A\n\n- a\n");
  assert.deepEqual([0, 2, 3, 4].map((line) => ed.shownNodeAtLine(line)), [ed.root, ed.root, ed.root, ed.root]);
  assert.equal(ed.shownNodeAtLine(5), find("A"));
  ed.select([find("a").id]);
  assert.deepEqual([0, 3, 4].map((line) => ed.shownNodeAtLine(line)), [ed.root, ed.root, find("A")]);
  const empty = open("");
  assert.equal(empty.ed.shownNodeAtLine(0), empty.ed.root);
});

test("the node for a line: the last node that starts at or before it, none in the front matter", () => {
  const { ed, find } = open(NOTE);
  assert.equal(ed.nodeAtLine(0), null);
  assert.equal(ed.nodeAtLine(3), null);
  assert.equal(ed.nodeAtLine(4), find("Plan"));
  // A blank line belongs to the node before it. The second line of a paragraph is its own node
  assert.equal(ed.nodeAtLine(5), find("Plan"));
  assert.equal(ed.nodeAtLine(7), find("that goes on"));
  assert.equal(ed.nodeAtLine(9), find("Notes", 0));
  assert.equal(ed.nodeAtLine(20), find("Notes", 1));
  // Inside a block
  assert.equal(ed.nodeAtLine(16)?.kind, "code");
  assert.equal(ed.nodeAtLine(26)?.kind, "table");
  // Past the end: the last node
  assert.equal(ed.nodeAtLine(999), find("Later"));
  assert.equal(ed.nodeAtLine(-1), null);
});

test("the heading a node is under: its own line for a heading, the nearest heading above for the rest, none above the first", () => {
  const { ed, find } = open("intro\n\n# A\n\n- a\n  - deep\n\n## A1\n\ntext\n");
  assert.equal(ed.headingLine(find("intro")), null);
  assert.equal(ed.headingLine(ed.root), null);
  assert.equal(ed.headingLine(find("A")), 2);
  assert.equal(ed.headingLine(find("deep")), 2);
  assert.equal(ed.headingLine(find("A1")), 7);
  assert.equal(ed.headingLine(find("text")), 7);
});

test("looking up a line changes nothing and notifies nobody", () => {
  let notes = 0;
  const ed = new Editor(() => notes++);
  ed.load(NOTE, "Memo", { reset: true });
  notes = 0;
  const before = ed.selectedId;
  ed.nodeAtLine(9);
  ed.headingLine(ed.selected);
  assert.deepEqual([notes, ed.selectedId, ed.text()], [0, before, NOTE]);
});

const FOLDS = "intro\n\n# A\n\n- a\n  - deep\n\n## A1\n\ntext\n\n## A2\n\n# B\n";

test("the headings with their lines and folds, in document order; a heading without children is never folded", () => {
  const { ed, find } = open(FOLDS);
  const lines = () => ed.headingFolds().map((h) => [h.line, h.folded, h.hasChildren]);
  assert.deepEqual(lines(), [[2, false, true], [7, false, true], [11, false, false], [13, false, false]]);
  ed.toggleFold(find("A"));
  assert.deepEqual(lines(), [[2, true, true], [7, false, true], [11, false, false], [13, false, false]]);
});

test("folding headings by line: only the lines asked, one notification, the selection moves out of a folded heading", () => {
  let notes: { tree?: boolean; folds?: boolean }[] = [];
  const ed = new Editor((change) => notes.push(change));
  ed.load(FOLDS, "Memo", { reset: true });
  const find = (text: string): ReadonlyNode => {
    let found: ReadonlyNode | null = null;
    walk(ed.root as MapNode, (n) => void (n.text === text && (found ??= n)));
    return found!;
  };
  ed.select([find("text").id]);
  notes = [];
  // Line 4 is a list item, 11 a heading without children, 99 nothing: all skipped
  assert.equal(ed.setHeadingFolds(new Map([[2, true], [4, true], [11, true], [99, true]])), find("A").id);
  assert.deepEqual([find("A").collapsed, find("A1").collapsed, find("A2").collapsed, find("a").collapsed], [true, false, false, false]);
  assert.equal(ed.selectedId, find("A").id);
  assert.equal(notes.length, 1);
  assert.deepEqual([notes[0].tree, notes[0].folds], [true, true]);
  assert.equal(ed.text(), FOLDS);
  // Already as asked: nothing changes and nobody is told
  notes = [];
  assert.equal(ed.setHeadingFolds(new Map([[2, true]])), null);
  assert.equal(notes.length, 0);
  // Several at once; the first that changed is returned
  assert.equal(ed.setHeadingFolds(new Map([[7, true], [2, false]])), find("A").id);
  assert.deepEqual([find("A").collapsed, find("A1").collapsed], [false, true]);
});

console.log(`lines: ${passed} tests passed`);
