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

console.log(`lines: ${passed} tests passed`);
