// Unit tests for the editor layer (the owner of the state and the flow of a command). Uses neither the screen nor Obsidian.
// The expected results are the rules in openspec/specs/ and the behavior before the move out of canvas.
import { strict as assert } from "node:assert";
import { Editor, EditorChange, PendingInput } from "../src/editor/editor";
import { isFoldStep, MapView, STEP_LIMIT, UNDO_LIMIT } from "../src/editor/history";
import { ActionName, INPUT_RULES } from "../src/editor/input-rules";
import { planLine } from "../src/editor/line-commit";
import { ReadonlyNode, walk } from "../src/domain/tree";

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

- b1

\`\`\`
code
\`\`\`
`;

/** Turns a notification into the list of names of the flags set (for example "tree+content"). */
const flags = (c: EditorChange): string =>
  Object.entries(c)
    .filter(([, v]) => (Array.isArray(v) ? v.length : v))
    .map(([k]) => k)
    .join("+");

function setup(text = SAMPLE) {
  const notes: string[] = [];
  const ed = new Editor((c) => notes.push(flags(c)));
  ed.setDefaultIndent("space2");
  ed.load(text, "Memo", { reset: true });
  notes.length = 0;
  const find = (t: string): ReadonlyNode => {
    let hit: ReadonlyNode | null = null;
    walk(ed.root, (n) => {
      if (!hit && n.text === t) hit = n;
    });
    if (!hit) throw new Error("ノードが無い: " + t);
    return hit;
  };
  const code = (): ReadonlyNode => {
    let hit: ReadonlyNode | null = null;
    walk(ed.root, (n) => {
      if (!hit && n.kind === "code") hit = n;
    });
    if (!hit) throw new Error("コードが無い");
    return hit;
  };
  /** Takes the notifications and empties them. */
  const take = (): string[] => notes.splice(0);
  const sel = (): string => ed.selected.text;
  const picked = (): string[] => ed.picked.map((id) => ed.node(id)?.text ?? "?");
  /** Adds a child and commits its title (the screen side's add → type → Enter). */
  const add = (parent: string, line: string): void => {
    const made = ed.addChild(find(parent));
    assert.notEqual(made.id, null);
    ed.finishLine(made.id as number, { shown: "- ", text: line, commit: true, explicit: true });
  };
  return { ed, find, code, take, sel, picked, add };
}

// ------------------------------------------------------------------ Loading

test("Loading selects the root and notifies once. Writing out gives back the original Markdown", () => {
  const notes: string[] = [];
  const ed = new Editor((c) => notes.push(flags(c)));
  ed.setDefaultIndent("space2");
  ed.load(SAMPLE, "Memo", { reset: true });
  assert.deepEqual(notes, ["tree"]);
  assert.equal(ed.selectedId, ed.root.id);
  assert.equal(ed.root.text, "Memo");
  assert.equal(ed.text(), SAMPLE);
});

test("Loading restores the previous folds and selection. If the selected node was inside a fold, the topmost folded ancestor is selected", () => {
  const ed = new Editor(() => {});
  ed.setDefaultIndent("space2");
  ed.load(SAMPLE, "Memo", { reset: true, folded: ["A"], selectedPath: [0, 0, 1] });
  assert.deepEqual(ed.foldedPaths(), ["A"]);
  assert.equal(ed.selected.text, "A");
});

test("A large note with nothing remembered is loaded folded below the second level; remembered folds, even none, are used as they are", () => {
  const lines: string[] = [];
  for (let i = 0; i < 10; i++) {
    lines.push("# C" + i, "");
    for (let j = 0; j < 10; j++) {
      lines.push("## S" + i + "-" + j, "");
      for (let k = 0; k < 10; k++) lines.push("- I" + i + "-" + j + "-" + k);
      lines.push("");
    }
  }
  const big = lines.join("\n") + "\n";
  const ed = new Editor(() => {});
  ed.setDefaultIndent("space2");
  // Opened for the first time. The node selected last time is deep, so its folded ancestor is selected
  assert.equal(ed.load(big, "Memo", { reset: true, selectedPath: [2, 3, 4] }), true);
  assert.equal(ed.foldedPaths().length, 100);
  assert.equal(ed.selected.text, "S2-3");
  assert.equal(ed.text(), big);
  // Remembered as fully unfolded
  assert.equal(ed.load(big, "Memo", { reset: true, folded: [] }), false);
  assert.deepEqual(ed.foldedPaths(), []);
  assert.equal(ed.load(big, "Memo", { reset: true, folded: ["C1"] }), false);
  assert.deepEqual(ed.foldedPaths(), ["C1"]);
  // A file changed outside while open is not folded
  assert.equal(ed.load(big + "\n# More\n", "Memo", { reset: false }), false);
  assert.deepEqual(ed.foldedPaths(), ["C1"]);
  // A small note opens fully unfolded
  assert.equal(ed.load(SAMPLE, "Memo", { reset: true }), false);
  assert.deepEqual(ed.foldedPaths(), []);
});

test("Reloading a file changed outside keeps node numbers, selection and folds, and empties the undo records", () => {
  const { ed, find, take, sel, add } = setup();
  add("A2", "- x");
  ed.toggleFold(find("A1"));
  ed.select([find("b1").id]);
  const id = find("A1").id;
  take();
  ed.load(ed.text().replace("a12", "a12x"), "Memo", { reset: false });
  assert.deepEqual(take(), ["tree"]);
  assert.equal(find("A1").id, id);
  assert.equal(sel(), "b1");
  assert.deepEqual(ed.foldedPaths(), ["A\tA1"]);
  const text = ed.text();
  ed.undo();
  assert.equal(ed.text(), text);
  assert.deepEqual(take(), []);
});

test("Syncing the root's name does not change the file content", () => {
  const { ed, take } = setup();
  ed.setRootTitle("Renamed");
  assert.equal(ed.root.text, "Renamed");
  assert.equal(ed.text(), SAMPLE);
  assert.deepEqual(take(), ["tree"]);
});

// ------------------------------------------------------------------ Adding (drafts) and committing one line of input

test("An added node is a draft. It is not written to the file until committed", () => {
  const { ed, find, take, sel } = setup();
  const made = ed.addChild(find("A1"));
  assert.equal(made.failure, null);
  assert.equal(ed.hasDraft, true);
  assert.equal(ed.selectedId, made.id);
  assert.equal(ed.node(made.id as number)?.kind, "bullet");
  assert.equal(ed.text(), SAMPLE);
  assert.deepEqual(take(), ["tree"]);

  const done = ed.finishLine(made.id as number, { shown: "- ", text: "- new", commit: true, explicit: true });
  assert.deepEqual(done, { rename: null, failure: null });
  assert.equal(ed.hasDraft, false);
  assert.equal(ed.text(), SAMPLE.replace("- a12\n", "- a12\n- new\n"));
  assert.equal(sel(), "new");
  assert.deepEqual(take(), ["tree+content"]);
});

test("A node added and committed disappears with one undo and comes back with redo", () => {
  const { ed, find, take, sel, add } = setup();
  ed.select([find("A1").id]);
  add("A1", "- new");
  const after = ed.text();
  take();
  ed.undo();
  assert.equal(ed.text(), SAMPLE);
  assert.equal(sel(), "A1");
  assert.deepEqual(take(), ["tree+content+restored"]);
  ed.redo();
  assert.equal(ed.text(), after);
  assert.equal(sel(), "new");
  assert.deepEqual(take(), ["tree+content+restored"]);
  ed.redo();
  assert.deepEqual(take(), []);
});

test("Cancelling a draft restores the tree and selection from before adding, and leaves nothing in the undo records", () => {
  const { ed, find, take, sel } = setup();
  ed.select([find("a11").id]);
  take();
  const made = ed.addSibling(find("a11"));
  ed.finishLine(made.id as number, { shown: "- ", text: "- 書きかけ", commit: false, explicit: false });
  assert.equal(ed.has(made.id as number), false);
  assert.equal(ed.hasDraft, false);
  assert.equal(ed.text(), SAMPLE);
  assert.equal(sel(), "a11");
  assert.deepEqual(take(), ["tree", "tree+restored"]);
  ed.undo();
  assert.deepEqual(take(), []);
});

test("A draft left empty stays as a marker-only line only when committed with Enter or Tab", () => {
  const { ed, find } = setup();
  const kept = ed.addSibling(find("a11"), true);
  ed.finishLine(kept.id as number, { shown: "- ", text: "- ", commit: true, explicit: true });
  assert.equal(ed.text(), SAMPLE.replace("- a11\n", "-\n- a11\n"));
  const before = ed.text();
  const gone = ed.addSibling(find("a12"));
  ed.finishLine(gone.id as number, { shown: "- ", text: "- ", commit: true, explicit: false });
  assert.equal(ed.has(gone.id as number), false);
  assert.equal(ed.text(), before);
});

test("Adding a sibling: a heading's sibling is a heading. The typed marker changes the kind. On the root, a child is added", () => {
  const { ed, find } = setup();
  const made = ed.addSibling(find("A1"));
  assert.equal(ed.node(made.id as number)?.kind, "heading");
  ed.finishLine(made.id as number, { shown: "## ", text: "- x", commit: true, explicit: true });
  assert.equal(ed.text(), SAMPLE.replace("- a12\n", "- a12\n- x\n"));
  const top = ed.addSibling(ed.root);
  assert.equal(ed.node(top.id as number)?.parent, ed.root);
});

test("A child cannot be added to code, quotes or tables (nothing happens)", () => {
  const { ed, code, take } = setup();
  assert.deepEqual(ed.addChild(code()), { id: null, failure: null });
  assert.equal(ed.hasDraft, false);
  assert.deepEqual(take(), []);
});

test("Input on an existing node: rewritten if changed, nothing if the same", () => {
  const { ed, find, take } = setup();
  ed.finishLine(find("a11").id, { shown: "- a11", text: "- a11", commit: true, explicit: true });
  assert.deepEqual(take(), []);
  ed.finishLine(find("a11").id, { shown: "- a11", text: "- [ ] 直した", commit: true, explicit: true });
  assert.equal(ed.text(), SAMPLE.replace("- a11\n", "- [ ] 直した\n"));
  assert.deepEqual(take(), ["tree+content"]);
  ed.finishLine(find("直した").id, { shown: "- [ ] 直した", text: "- 捨てる", commit: false, explicit: false });
  assert.equal(ed.text(), SAMPLE.replace("- a11\n", "- [ ] 直した\n"));
  assert.deepEqual(take(), []);
});

test("Emptying an existing node: a marker-only line on Enter or Tab, unchanged if focus was merely lost", () => {
  const { ed, find } = setup();
  ed.finishLine(find("a11").id, { shown: "- a11", text: "- ", commit: true, explicit: false });
  assert.equal(ed.text(), SAMPLE);
  ed.finishLine(find("a11").id, { shown: "- a11", text: "- ", commit: true, explicit: true });
  assert.equal(ed.text(), SAMPLE.replace("- a11\n", "-\n"));
});

test("Input on the root only asks the outside to rename. The tree does not change and nothing is notified", () => {
  const { ed, take } = setup();
  const same = ed.finishLine(ed.root.id, { shown: "Memo", text: "Memo", commit: true, explicit: true });
  assert.equal(same.rename, null);
  const cancelled = ed.finishLine(ed.root.id, { shown: "Memo", text: "Other", commit: false, explicit: false });
  assert.equal(cancelled.rename, null);
  const renamed = ed.finishLine(ed.root.id, { shown: "Memo", text: " Memo2 ", commit: true, explicit: true });
  assert.equal(renamed.rename, "Memo2");
  assert.equal(ed.root.text, "Memo");
  assert.deepEqual(take(), []);
});

test("Input on code, quotes and tables: surrounding blank lines are removed, and it is rewritten if non-empty and changed", () => {
  const { ed, code, take } = setup();
  const id = code().id;
  ed.finishBlock(id, { text: "\n" + code().text.replace("code", "new code") + "\n\n", commit: true });
  assert.equal(ed.text(), SAMPLE.replace("code", "new code"));
  assert.deepEqual(take(), ["tree+content"]);
  const now = ed.text();
  ed.finishBlock(code().id, { text: "  \n", commit: true });
  ed.finishBlock(code().id, { text: code().text, commit: true });
  ed.finishBlock(code().id, { text: "```\nzzz\n```", commit: false });
  assert.equal(ed.text(), now);
  assert.deepEqual(take(), []);
});

// ------------------------------------------------------------------ Deciding one line of input

test("planLine: a marker-only line counts as a line with content only when committed with Enter or Tab", () => {
  const explicit = planLine({ kind: "bullet", text: "a" }, "- a", "- ", true, false);
  assert.deepEqual([explicit.filled, explicit.changed, explicit.text], [true, true, ""]);
  const blur = planLine({ kind: "bullet", text: "a" }, "- a", "- ", false, false);
  assert.equal(blur.filled, false);
});

test("planLine: text committed empty becomes the placeholder (text cannot stay as an empty line)", () => {
  const plan = planLine({ kind: "text", text: "a" }, "a", "", true, false);
  assert.equal(plan.filled, true);
  assert.notEqual(plan.text, "");
  assert.equal(planLine({ kind: "text", text: "a" }, "a", "", false, false).filled, false);
});

test("planLine: when the marker changes, it reads as changed even if the text is the same", () => {
  assert.equal(planLine({ kind: "bullet", text: "a" }, "- a", "- a", true, false).changed, false);
  for (const input of ["1. a", "## a", "- [ ] a", "a"]) {
    const plan = planLine({ kind: "bullet", text: "a" }, "- a", input, true, false);
    assert.equal(plan.changed, true, input);
    assert.equal(plan.literal, false, input);
    assert.equal(plan.text, "a", input);
  }
});

test("planLine: when the content of a text node could be read as other syntax, it is not treated as a marker; only the text is fixed", () => {
  const plan = planLine({ kind: "text", text: "# x" }, "# x", "# y", true, false);
  assert.deepEqual([plan.literal, plan.text, plan.changed], [true, "# y", true]);
  // A node just added takes its kind from the typed marker
  const draft = planLine({ kind: "bullet", text: "" }, "- ", "1. b", true, true);
  assert.deepEqual([draft.literal, draft.line.kind, draft.text], [false, "ordered", "b"]);
});

// ------------------------------------------------------------------ Remove, copy, paste

test("After removal, the sibling below is selected, else the sibling above, else the parent. The root cannot be removed", () => {
  const { ed, find, take, sel } = setup();
  ed.select([find("a11").id]);
  take();
  assert.equal(ed.remove(), true);
  assert.equal(sel(), "a12");
  assert.deepEqual(take(), ["tree+content"]);
  ed.remove();
  assert.equal(sel(), "A1");
  assert.equal(ed.text(), SAMPLE.replace("- a11\n- a12\n\n", ""));
  ed.select([ed.root.id]);
  take();
  assert.equal(ed.remove(), false);
  assert.deepEqual(take(), []);
});

test("Removing several selected nodes: one undo restores both the nodes and the selection", () => {
  const { ed, find, picked } = setup();
  ed.select([find("a11").id, find("a12").id]);
  ed.remove();
  assert.equal(ed.text(), SAMPLE.replace("- a11\n- a12\n\n", ""));
  ed.undo();
  assert.equal(ed.text(), SAMPLE);
  assert.deepEqual(picked(), ["a11", "a12"]);
});

test("Copy turns nodes with their children into Markdown. For the root alone, all of its children. Nothing is notified", () => {
  const { ed, find, take } = setup();
  assert.equal(ed.copy([find("A1")]), "## A1\n\n- a11\n- a12");
  assert.equal(ed.copy([ed.root]), SAMPLE.trimEnd());
  ed.select([find("a12").id]);
  take();
  assert.equal(ed.copy(), "- a12");
  assert.deepEqual(take(), []);
});

test("Cut copies and removes. The root cannot be cut", () => {
  const { ed, find, take } = setup();
  assert.equal(ed.cut([find("a11")]), "- a11");
  assert.equal(ed.text(), SAMPLE.replace("- a11\n", ""));
  assert.deepEqual(take(), ["tree+content"]);
  assert.equal(ed.cut([ed.root]), "");
  assert.deepEqual(take(), []);
});

test("Paste adds as the last children, and unfolds and selects what was pasted", () => {
  const { ed, find, take, sel } = setup();
  ed.toggleFold(find("A2"));
  take();
  assert.equal(ed.paste("- p1\n  - p2\n", find("A2")), true);
  assert.equal(ed.text(), SAMPLE.replace("## A2\n", "## A2\n\n- p1\n  - p2\n"));
  assert.equal(sel(), "A2");
  assert.equal(find("A2").collapsed, false);
  assert.deepEqual(take(), ["tree+content"]);
  assert.equal(ed.paste("  \n", find("A2")), false);
  assert.deepEqual(take(), []);
});

test("Pasting something that cannot be placed pastes nothing and reverts", () => {
  // Code cannot be pasted into a heading that has child headings
  const { ed, find, take } = setup();
  assert.equal(ed.paste("```\nx\n```\n", find("A")), true);
  assert.equal(ed.text(), SAMPLE);
  assert.deepEqual(take(), ["tree+restored"]);
});

test("What was copied in this map is pasted as the tree was when copied", () => {
  // Two separate nodes (a heading and a bullet) would read as parent and child as text, but are pasted as siblings
  const { ed, find } = setup();
  const text = ed.copy([find("A2"), find("b1")]);
  ed.paste(text, find("A1"));
  const kids = find("A1").children.map((n) => n.text);
  assert.deepEqual(kids.slice(-2).sort(), ["A2", "b1"]);
});

// ------------------------------------------------------------------ Marks, icons, checkbox

test("Marks: removed if all have it, otherwise added to those without", () => {
  const { ed, find, take } = setup(SAMPLE.replace("- a11", "- **a11**"));
  ed.select([find("**a11**").id, find("a12").id]);
  take();
  ed.toggleFormat("bold");
  assert.equal(ed.text(), SAMPLE.replace("- a11\n- a12", "- **a11**\n- **a12**"));
  assert.deepEqual(take(), ["tree+content"]);
  ed.toggleFormat("bold");
  assert.equal(ed.text(), SAMPLE);
});

test("Marks and icons are not put on the root, code, quotes or tables", () => {
  const { ed, code, take } = setup();
  ed.toggleFormat("bold");
  ed.toggleIcon("star");
  ed.select([code().id]);
  take();
  ed.toggleFormat("bold");
  ed.toggleIcon("star");
  assert.equal(ed.text(), SAMPLE);
  assert.deepEqual(take(), []);
});

test("Marks and icons are not put on comments, or on items and headings whose text is only a comment", () => {
  const NOTE = "# 章\n\n<!-- メモ -->\n\n- <!-- 項目のメモ -->\n- 項目\n\n## %% 見出しのメモ %%\n";
  const { ed, find, take } = setup(NOTE);
  for (const title of ["<!-- メモ -->", "<!-- 項目のメモ -->", "%% 見出しのメモ %%"]) {
    ed.select([find(title).id]);
    take();
    ed.toggleFormat("bold");
    ed.toggleIcon("star");
    assert.equal(ed.text(), NOTE, title);
    assert.deepEqual(take(), [], title);
  }
  // With several selected, only ordinary items get them
  ed.select([find("<!-- 項目のメモ -->").id, find("項目").id]);
  ed.toggleFormat("bold");
  assert.equal(ed.text(), NOTE.replace("- 項目\n", "- **項目**\n"));
  // A child cannot be added to a comment. It can be added to an item whose text is only a comment (the kind stays an item)
  assert.equal(ed.addChild(find("<!-- メモ -->")).id, null);
  assert.notEqual(ed.addChild(find("<!-- 項目のメモ -->")).id, null);
});

test("Icons: removed if all have the same icon, otherwise all get that icon", () => {
  const { ed, find } = setup();
  ed.select([find("a11").id]);
  ed.toggleIcon("star");
  const starred = find("A1").children[0].text;
  assert.notEqual(starred, "a11");
  assert.ok(starred.endsWith(" a11"));
  ed.select([find(starred).id, find("a12").id]);
  ed.toggleIcon("star");
  assert.deepEqual(
    find("A1").children.map((n) => n.text),
    [starred, starred.replace("a11", "a12")],
  );
  ed.toggleIcon("star");
  assert.equal(ed.text(), SAMPLE);
});

test("Checkbox: a bullet without one becomes unchecked, and unchecked becomes checked. Headings do not get one", () => {
  const { ed, find, take } = setup();
  ed.toggleCheck(find("b1"));
  assert.equal(ed.text(), SAMPLE.replace("- b1", "- [ ] b1"));
  ed.toggleCheck(find("b1"));
  assert.equal(ed.text(), SAMPLE.replace("- b1", "- [x] b1"));
  take();
  ed.toggleCheck(find("A1"));
  assert.deepEqual(take(), []);
});

// ------------------------------------------------------------------ Move

test("Move: moves to the end of the children and unfolds the destination", () => {
  const { ed, find, take } = setup();
  ed.toggleFold(find("A1"));
  take();
  assert.equal(ed.move(find("b1"), find("A1"), "child"), "moved");
  assert.equal(ed.text(), SAMPLE.replace("- a12\n", "- a12\n- b1\n").replace("# B\n\n- b1\n\n", "# B\n\n"));
  assert.equal(find("A1").collapsed, false);
  assert.deepEqual(take(), ["tree+content"]);
});

test("Move: a move that does not meet the conditions does nothing (and notifies nothing)", () => {
  const { ed, find, code, take } = setup();
  assert.equal(ed.move(find("A"), find("a11"), "child"), "refused"); // Into its own descendants
  assert.equal(ed.move(ed.root, find("B"), "child"), "refused"); // Moving the root
  assert.equal(ed.move(find("b1"), ed.root, "before"), "refused"); // Before or after the root
  assert.equal(ed.move(find("b1"), code(), "child"), "refused"); // As a child of code
  assert.equal(ed.move(find("a11"), find("a12"), "before"), "refused"); // To the same place as now
  assert.equal(ed.text(), SAMPLE);
  assert.deepEqual(take(), []);
});

test("Move: a move that cannot be placed is reverted and returns failed", () => {
  // Code cannot be placed as a child of a heading that has child headings
  const { ed, find, code, take } = setup();
  assert.equal(ed.move(code(), find("A"), "child"), "failed");
  assert.equal(ed.text(), SAMPLE);
  assert.deepEqual(take(), ["tree+restored"]);
});

test("Moving several: they move in document order, and one undo reverts it", () => {
  const { ed, find, take } = setup();
  assert.equal(ed.moveAll([find("a11"), find("a12")], find("b1"), "before"), true);
  assert.equal(ed.text(), SAMPLE.replace("- a11\n- a12\n\n", "").replace("- b1\n", "- a11\n- a12\n- b1\n"));
  assert.deepEqual(take(), ["tree+content"]);
  ed.undo();
  assert.equal(ed.text(), SAMPLE);
});

test("Moving several: with only one, the moved node is selected. A move that leaves the same order is not kept as a change", () => {
  const { ed, find, take, sel } = setup();
  assert.equal(ed.moveAll([find("a11")], find("b1"), "before", find("a11").id), true);
  assert.equal(sel(), "a11");
  ed.undo();
  take();
  assert.equal(ed.moveAll([find("a11"), find("a12")], find("A1"), "child"), false);
  assert.equal(ed.text(), SAMPLE);
  assert.deepEqual(take(), ["tree+restored"]);
  ed.undo();
  assert.equal(ed.text(), SAMPLE);
  assert.deepEqual(take(), []);
});

test("Reorder: one up or down among siblings. At the ends it reverts and returns false", () => {
  const { ed, find, take } = setup();
  assert.equal(ed.reorder(find("a12"), -1), true);
  assert.equal(ed.text(), SAMPLE.replace("- a11\n- a12", "- a12\n- a11"));
  assert.deepEqual(take(), ["tree+content"]);
  assert.equal(ed.reorder(find("a12"), -1), false);
  assert.equal(ed.text(), SAMPLE.replace("- a11\n- a12", "- a12\n- a11"));
});

test("A rule that becomes the first node does not turn the note into front matter, and undo and redo give the exact text", () => {
  const FLAT = "a\n\n---\n\nb\n\n---\n";
  const FLAT_AFTER = "\n---\n\nb\n\n---\n";
  const DEEP = "# A\n\n- a\n\n---\n\n# B\n\n- b\n\n---\n";
  type Setup = ReturnType<typeof setup>;
  const cases: [name: string, source: string, run: (s: Setup) => unknown, after: string, nodes: string[]][] = [
    ["delete", FLAT, (s) => s.ed.remove([s.find("a")]), FLAT_AFTER, ["---", "b", "---"]],
    ["cut", FLAT, (s) => assert.equal(s.ed.cut([s.find("a")]), "a"), FLAT_AFTER, ["---", "b", "---"]],
    ["reorder", FLAT, (s) => assert.equal(s.ed.reorder(s.find("---"), -1), true), "\n---\n\na\nb\n\n---\n", ["---", "a", "b", "---"]],
    [
      "move",
      DEEP,
      (s) => assert.equal(s.ed.move(s.find("---"), s.find("A"), "before"), "moved"),
      "\n---\n\n# A\n\n- a\n\n# B\n\n- b\n\n---\n",
      ["---", "A", "a", "B", "b", "---"],
    ],
  ];
  for (const [name, source, run, after, nodes] of cases) {
    const s = setup(source);
    const texts = (): string[] => {
      const found: string[] = [];
      walk(s.ed.root, (n) => void (n.parent && found.push(n.text)));
      return found;
    };
    const before = texts();
    run(s);
    assert.equal(s.ed.text(), after, name);
    assert.deepEqual(texts(), nodes, name);
    s.ed.undo();
    assert.equal(s.ed.text(), source, name + ", undo");
    assert.deepEqual(texts(), before, name + ", undo");
    s.ed.redo();
    assert.equal(s.ed.text(), after, name + ", redo");
    assert.deepEqual(texts(), nodes, name + ", redo");
  }
});

test("The blank line before a first rule is counted in the lines, and goes away when the rule is moved back", () => {
  const { ed, find } = setup("a\n\n---\n\n# B\n\nb\n\n---\n");
  const before = ed.text();
  assert.equal(ed.reorder(find("---"), -1), true);
  assert.equal(ed.text(), "\n---\n\na\n\n# B\n\nb\n\n---\n");
  const lines = ed.text().split("\n");
  assert.equal(ed.nodeAtLine(0), null);
  assert.equal(ed.nodeAtLine(1), find("---"));
  assert.equal(ed.nodeAtLine(lines.indexOf("a")), find("a"));
  assert.equal(ed.nodeAtLine(lines.indexOf("b")), find("b"));
  assert.equal(ed.headingLine(find("b")), lines.indexOf("# B"));
  assert.deepEqual(ed.headingFolds().map((h) => h.line), [lines.indexOf("# B")]);
  assert.equal(ed.reorder(find("---"), 1), true);
  assert.equal(ed.text(), before);
  assert.equal(ed.headingLine(find("b")), before.split("\n").indexOf("# B"));
});

// ------------------------------------------------------------------ Undo

test("The undo records hold 100 steps", () => {
  const { ed, find } = setup();
  for (let i = 0; i < 105; i++) ed.toggleCheck(find("b1"));
  const states = new Set<string>();
  let last = "";
  for (let i = 0; i < 105; i++) {
    ed.undo();
    if (ed.text() === last) break;
    last = ed.text();
    states.add(i + last);
  }
  assert.equal(states.size, 100);
});

test("canUndo and canRedo tell whether undo and redo would change something", () => {
  const { ed, find } = setup();
  assert.deepEqual([ed.canUndo, ed.canRedo], [false, false]);
  ed.toggleCheck(find("b1"));
  assert.deepEqual([ed.canUndo, ed.canRedo], [true, false]);
  ed.undo();
  assert.deepEqual([ed.canUndo, ed.canRedo], [false, true]);
  ed.redo();
  assert.deepEqual([ed.canUndo, ed.canRedo], [true, false]);
  // In view-only mode nothing can be undone or redone
  ed.undo();
  ed.toggleCheck(find("a11"));
  ed.undo();
  ed.setReadOnly(true);
  assert.deepEqual([ed.canUndo, ed.canRedo], [false, false]);
  ed.setReadOnly(false);
  assert.deepEqual([ed.canUndo, ed.canRedo], [false, true]);
  // A reload empties the records
  ed.load(SAMPLE, "Memo", { reset: true });
  assert.deepEqual([ed.canUndo, ed.canRedo], [false, false]);
});

test("A new node waiting for its title can be undone, and undo removes only that node", () => {
  /** Imitates the screen side's input field on a new node, holding the text typed so far. */
  const type = (ed: Editor, id: number, text: string): void => {
    const input: PendingInput = {
      id,
      finish: (commit) => {
        ed.endInput(input);
        ed.finishLine(id, { shown: "- ", text, commit, explicit: false });
      },
    };
    ed.beginInput(input);
  };

  // Still empty: settling throws the new node away, and the change before it stays
  let { ed, find } = setup();
  ed.toggleCheck(find("b1"));
  const before = ed.text();
  let made = ed.addChild(find("A1"));
  assert.equal(ed.canUndo, true);
  type(ed, made.id as number, "- ");
  ed.undo();
  assert.equal(ed.has(made.id as number), false);
  assert.equal(ed.hasDraft, false);
  assert.equal(ed.text(), before);
  assert.equal(ed.canUndo, true);
  ed.undo();
  assert.equal(ed.text(), SAMPLE);

  // With a title typed: it is committed and that commit is undone, so again only the new node goes
  ({ ed, find } = setup());
  ed.toggleCheck(find("b1"));
  made = ed.addChild(find("A1"));
  type(ed, made.id as number, "- Memo");
  ed.undo();
  assert.equal(ed.text(), before);
  assert.equal(ed.canRedo, true);

  // The first change of a note is a new node: undo is offered, and it leaves the note as it was
  ({ ed, find } = setup());
  made = ed.addChild(find("A1"));
  assert.deepEqual([ed.canUndo, ed.canRedo], [true, false]);
  type(ed, made.id as number, "- ");
  ed.undo();
  assert.equal(ed.text(), SAMPLE);
  assert.deepEqual([ed.canUndo, ed.canRedo], [false, false]);
});

test("The kept undo records continue after the same text is loaded again, in a new editor too", () => {
  const { ed, find, take } = setup();
  assert.equal(ed.keepHistory(), null);
  ed.toggleCheck(find("b1"));
  ed.select([find("b1").id]);
  ed.remove();
  ed.undo();
  const kept = ed.keepHistory();
  const left = ed.text();
  assert.equal(kept?.text, left);
  // Another note is shown in between, then the first one again
  ed.load("# Other\n", "Other", { reset: true });
  ed.undo();
  assert.equal(ed.text(), "# Other\n");
  ed.load(left, "Memo", { reset: true, history: kept });
  take();
  ed.redo();
  assert.deepEqual(take(), ["tree+content+restored"]);
  assert.ok(!ed.text().includes("b1"));
  ed.undo();
  ed.undo();
  assert.equal(ed.text(), SAMPLE);
  // The selection comes back with the records, and commands go on working on the restored tree
  ed.toggleCheck(find("b1"));
  assert.ok(ed.text().includes("- [ ] b1"));
  // A new editor (the view was closed and opened again) takes them too
  const next = new Editor(() => {});
  next.setDefaultIndent("space2");
  next.load(left, "Memo", { reset: true, history: kept });
  next.undo();
  assert.equal(next.text(), SAMPLE);
});

test("A load with the kept undo records gives the nodes their numbers from before leaving, so undo does not renumber them", () => {
  const { ed, find } = setup();
  ed.toggleFold(find("A1"));
  assert.ok(ed.reorder(find("a12"), -1));
  const ids = (e: Editor): string => {
    const out: string[] = [];
    walk(e.root, (n) => void out.push(n.id + ":" + n.text));
    return out.sort().join("|");
  };
  const before = ids(ed);
  const kept = ed.keepHistory();
  const left = ed.text();
  ed.load("# Other\n", "Other", { reset: true });
  // A new editor, as when the view was closed and opened again. The folds come from the stored ones, not from the kept tree
  const next = new Editor(() => {});
  next.setDefaultIndent("space2");
  next.load(left, "Memo", { reset: true, history: kept, folded: [] });
  assert.equal(ids(next), before);
  assert.deepEqual(next.foldedPaths(), []);
  next.undo();
  assert.equal(ids(next), before);
  assert.equal(next.text(), SAMPLE);
  next.redo();
  assert.equal(ids(next), before);
  // Without the records, a load numbers the nodes anew
  const fresh = new Editor(() => {});
  fresh.setDefaultIndent("space2");
  fresh.load(left, "Memo", { reset: true });
  assert.notEqual(ids(fresh), before);
});

test("The kept undo records are dropped when the text differs, and are not used on a reload after an outside change", () => {
  const { ed, find, take } = setup();
  ed.toggleCheck(find("b1"));
  const kept = ed.keepHistory();
  const left = ed.text();
  const changed = left.replace("a12", "a12x");
  ed.load(changed, "Memo", { reset: true, history: kept });
  take();
  ed.undo();
  assert.deepEqual(take(), []);
  assert.equal(ed.text(), changed);
  ed.load(left, "Memo", { reset: false, history: kept });
  take();
  ed.undo();
  assert.deepEqual(take(), []);
  assert.equal(ed.text(), left);
});

test("After a new command, redo is gone", () => {
  const { ed, find, take } = setup();
  ed.toggleCheck(find("b1"));
  ed.undo();
  ed.toggleCheck(find("a11"));
  take();
  ed.redo();
  assert.deepEqual(take(), []);
  assert.equal(ed.text(), SAMPLE.replace("- a11", "- [ ] a11"));
});

// ------------------------------------------------------------------ Selection

test("Replacing the selection reports the node selected before. The tree does not change", () => {
  const { ed, find } = setup();
  const seen: EditorChange[] = [];
  const other = new Editor((c) => seen.push(c));
  other.setDefaultIndent("space2");
  other.load(SAMPLE, "Memo", { reset: true });
  seen.length = 0;
  const rootId = other.root.id;
  const first = other.root.children[0];
  other.select([first.id]);
  assert.deepEqual(seen, [
    { tree: false, content: false, folds: false, restored: false, fitted: false, view: null, selectionBefore: [rootId], converted: [], rulesMoved: 0, othersMoved: 0 },
  ]);
  ed.select([find("a11").id, find("a12").id]);
  assert.equal(ed.selected.text, "a12");
  assert.deepEqual(ed.selection().map((n) => n.text), ["a11", "a12"]);
});

test("Shift+↑↓: nodes passed are added to the selection, and going back the way it came removes them", () => {
  const { ed, find, picked, sel } = setup();
  ed.select([find("a11").id]);
  assert.equal(ed.extendSelection(false), find("a12").id);
  assert.deepEqual(picked(), ["a11", "a12"]);
  assert.equal(ed.extendSelection(true), find("a11").id);
  assert.deepEqual(picked(), []);
  assert.equal(sel(), "a11");
  ed.select([ed.root.id]);
  assert.equal(ed.extendSelection(false), null);
});

test("Ctrl+click and Shift+click: add, remove, select a range. The root is never part of a multiple selection", () => {
  const { ed, find, picked, sel } = setup();
  ed.select([find("a11").id]);
  ed.togglePick(find("b1"));
  assert.deepEqual(picked(), ["a11", "b1"]);
  ed.togglePick(find("b1"));
  assert.deepEqual(picked(), []);
  assert.equal(sel(), "a11");
  ed.pickRange(find("A2"));
  assert.deepEqual(picked(), ["a11", "a12", "A2"]);
  ed.togglePick(ed.root);
  assert.deepEqual(picked(), []);
  assert.equal(ed.selectedId, ed.root.id);
  ed.select([find("a11").id, find("a12").id]);
  ed.clearPicked();
  assert.deepEqual(picked(), []);
  assert.equal(sel(), "a12");
});

test("Operation targets drop descendants of other selected nodes and are in document order", () => {
  const { ed, find } = setup();
  ed.select([find("b1").id, find("a11").id, find("A1").id]);
  assert.deepEqual(ed.selection().map((n) => n.text), ["A1", "b1"]);
  assert.deepEqual(ed.markable().map((n) => n.text), ["b1", "a11", "A1"]);
});

test("When a selected node is gone, the multiple selection ends", () => {
  const { ed, find, picked } = setup();
  ed.select([find("a11").id, find("a12").id]);
  ed.remove([find("a11")]);
  assert.deepEqual(picked(), []);
});

// ------------------------------------------------------------------ Folding

test("Folding moves a selection inside to that node. The file content does not change", () => {
  const { ed, find, take, sel } = setup();
  ed.select([find("a11").id]);
  take();
  assert.equal(ed.toggleFold(find("A")), true);
  assert.equal(sel(), "A");
  assert.deepEqual(ed.foldedPaths(), ["A"]);
  assert.deepEqual(take(), ["tree+folds"]);
  assert.equal(ed.text(), SAMPLE);
  // It is a step of undo. It does not fit the view, and no save is asked
  ed.undo();
  assert.deepEqual([ed.foldedPaths(), sel()], [[], "a11"]);
  assert.deepEqual(take(), ["tree+folds+restored"]);
  ed.redo();
  assert.deepEqual([ed.foldedPaths(), sel()], [["A"], "A"]);
  assert.deepEqual(take(), ["tree+folds+restored"]);
});

test("Folding everything leaves the root open and moves the selection to the topmost ancestor. Unfolding everything leaves the selection", () => {
  const { ed, find, take, sel } = setup();
  ed.select([find("a11").id]);
  take();
  ed.setAllCollapsed(true);
  assert.equal(ed.root.collapsed, false);
  assert.deepEqual(ed.foldedPaths(), ["A", "A\tA1", "B"]);
  assert.equal(sel(), "A");
  assert.deepEqual(take(), ["tree+folds"]);
  ed.setAllCollapsed(false);
  assert.deepEqual(ed.foldedPaths(), []);
  assert.equal(sel(), "A");
});

// ------------------------------------------------------------------ Expand all and collapse all as steps of undo

test("Collapse all is a step of undo: the folds and the selection come back, no save is asked, and redo brings back the moment undo was asked", () => {
  const { ed, find, take, sel } = setup();
  ed.toggleFold(find("A1"));
  ed.select([find("b1").id]);
  ed.setAllCollapsed(true);
  assert.deepEqual([ed.canUndo, ed.canRedo], [true, false]);
  assert.deepEqual(ed.foldedPaths(), ["A", "A\tA1", "B"]);
  take();
  ed.undo();
  assert.deepEqual(take(), ["tree+folds+restored+fitted"]);
  assert.deepEqual(ed.foldedPaths(), ["A\tA1"]);
  assert.equal(sel(), "b1");
  assert.equal(ed.canRedo, true);
  ed.redo();
  assert.deepEqual(take(), ["tree+folds+restored+fitted"]);
  assert.deepEqual(ed.foldedPaths(), ["A", "A\tA1", "B"]);
  assert.equal(sel(), "B");
  // Nodes unfolded by hand after it go back one at a time, and only then "Collapse all"
  ed.toggleFold(find("A"));
  ed.toggleFold(find("A1"));
  take();
  ed.undo();
  assert.deepEqual(ed.foldedPaths(), ["A\tA1", "B"]);
  ed.undo();
  assert.deepEqual(ed.foldedPaths(), ["A", "A\tA1", "B"]);
  ed.undo();
  assert.deepEqual(ed.foldedPaths(), ["A\tA1"]);
  assert.equal(sel(), "b1");
  ed.redo();
  ed.redo();
  ed.redo();
  assert.deepEqual(ed.foldedPaths(), ["B"]);
  // Only "Collapse all" fits the view, in both directions
  const [one, bulk] = ["tree+folds+restored", "tree+folds+restored+fitted"];
  assert.deepEqual(take(), [one, one, bulk, bulk, one, one]);
  assert.equal(ed.text(), SAMPLE);
});

test("Expand all is a step of undo, and several selected nodes come back too", () => {
  const { ed, find, take, sel, picked } = setup();
  ed.toggleFold(find("A"));
  ed.setAllCollapsed(false);
  assert.deepEqual(ed.foldedPaths(), []);
  take();
  ed.undo();
  assert.deepEqual(ed.foldedPaths(), ["A"]);
  assert.deepEqual(take(), ["tree+folds+restored+fitted"]);
  ed.redo();
  assert.deepEqual(ed.foldedPaths(), []);
  ed.select([find("a12").id, find("a11").id]);
  ed.setAllCollapsed(true);
  assert.deepEqual([sel(), picked()], ["A", []]);
  ed.undo();
  assert.deepEqual([sel(), picked()], ["a11", ["a12", "a11"]]);
});

test("An expand all or collapse all that changes no fold is not a step and keeps redo, but still notifies", () => {
  const { ed, find, take } = setup();
  ed.toggleCheck(find("b1"));
  ed.undo();
  take();
  ed.setAllCollapsed(false);
  assert.deepEqual(take(), ["tree+folds"]);
  assert.deepEqual([ed.canUndo, ed.canRedo], [false, true]);
  ed.redo();
  assert.ok(ed.text().includes("- [ ] b1"));
  ed.setAllCollapsed(true);
  ed.undo();
  ed.redo();
  ed.setAllCollapsed(true);
  // One undo for the folding, one for the checkbox: the second press took none
  ed.undo();
  assert.deepEqual(ed.foldedPaths(), []);
  ed.undo();
  assert.equal(ed.text(), SAMPLE);
  assert.equal(ed.canUndo, false);
  // One that does change a fold is like any other new step: redo is gone
  ed.setAllCollapsed(true);
  assert.deepEqual([ed.canUndo, ed.canRedo], [true, false]);
  // A fold mark left on a node without children is not a fold
  const flat = setup("- one\n- two\n");
  flat.ed.toggleFold(flat.find("one"));
  flat.ed.setAllCollapsed(false);
  flat.ed.setAllCollapsed(true);
  assert.equal(flat.ed.canUndo, false);
});

test("The view of the moment is kept with a step of folds alone and handed back. The other steps hand nothing back", () => {
  const seen: (MapView | null)[] = [];
  const ed = new Editor((c) => seen.push(c.view));
  ed.load(SAMPLE, "Memo", { reset: true });
  const take = (): (MapView | null)[] => seen.splice(0);
  take();
  const at = (x: number): MapView => ({ scale: 1, x, y: 0 });
  ed.setAllCollapsed(true, at(1));
  assert.deepEqual(take(), [null]);
  ed.undo(at(2));
  ed.redo(at(3));
  ed.undo(at(4));
  ed.redo(at(5));
  assert.deepEqual(take(), [at(1), at(2), at(3), at(4)]);
  // Not known when the step was done
  ed.setAllCollapsed(false);
  ed.undo(at(6));
  ed.redo();
  ed.undo(at(7));
  assert.deepEqual(take(), [null, null, at(6), null]);
  // An edit, and a fold of one node
  ed.remove([ed.root.children[0]]);
  ed.undo(at(8));
  ed.redo(at(9));
  assert.deepEqual(take(), [null, null, null]);
  ed.toggleFold(ed.root.children[0]);
  ed.undo(at(10));
  ed.redo(at(11));
  assert.deepEqual(take(), [null, null, null]);
});

test("A step of folds alone between edits is undone in its turn, and its folds are not mixed with those of the edits", () => {
  const { ed, find, take, sel } = setup();
  ed.toggleFold(find("A1"));
  ed.select([find("b1").id]);
  ed.finishLine(find("b1").id, { shown: "- b1", text: "- b1 new", commit: true, explicit: true });
  const renamed = ed.text();
  ed.setAllCollapsed(true);
  ed.remove([find("A")]);
  take();
  ed.undo();
  assert.deepEqual(take(), ["tree+content+restored"]);
  assert.equal(ed.text(), renamed);
  assert.deepEqual(ed.foldedPaths(), ["A", "A\tA1", "B"]);
  ed.undo();
  assert.deepEqual(take(), ["tree+folds+restored+fitted"]);
  assert.equal(ed.text(), renamed);
  assert.deepEqual([ed.foldedPaths(), sel()], [["A\tA1"], "b1 new"]);
  ed.undo();
  assert.deepEqual(take(), ["tree+content+restored"]);
  assert.equal(ed.text(), SAMPLE);
  assert.deepEqual(ed.foldedPaths(), ["A\tA1"]);
  ed.redo();
  ed.redo();
  ed.redo();
  assert.deepEqual(take(), ["tree+content+restored", "tree+folds+restored+fitted", "tree+content+restored"]);
  assert.ok(!ed.text().includes("a11"));
});

test("Collapse all while a new node is being named commits it first: the folding and the new node are two steps", () => {
  const { ed, find } = setup();
  const made = ed.addChild(find("B"));
  const id = made.id as number;
  const input: PendingInput = {
    id,
    finish: (commit) => {
      ed.endInput(input);
      ed.finishLine(id, { shown: "- ", text: "- Memo", commit, explicit: false });
    },
  };
  ed.beginInput(input);
  ed.setAllCollapsed(true);
  const added = ed.text();
  assert.ok(added.includes("- Memo"));
  ed.undo();
  assert.equal(ed.text(), added);
  assert.deepEqual(ed.foldedPaths(), []);
  ed.undo();
  assert.equal(ed.text(), SAMPLE);
  // With a step of folds alone as the last one, undo on a new node still without a title removes only that node
  ed.setAllCollapsed(true);
  const empty = ed.addChild(find("A2")).id as number;
  const blank: PendingInput = {
    id: empty,
    finish: (commit) => {
      ed.endInput(blank);
      ed.finishLine(empty, { shown: "- ", text: "- ", commit, explicit: false });
    },
  };
  ed.beginInput(blank);
  ed.undo();
  assert.equal(ed.has(empty), false);
  assert.deepEqual(ed.foldedPaths(), ["A", "A\tA1", "B"]);
  assert.equal(ed.canUndo, true);
});

test("Expand all and collapse all in view-only mode are steps, undone after leaving it, and no comment stays hidden", () => {
  const { ed, find, take, sel } = setup("# 章\n\n<!-- メモ -->\n\n- 項目\n  - 子\n\n# 次\n\n- x\n");
  const hidden = (): number => {
    let count = 0;
    walk(ed.root, (n) => void (count += n.hidden ? 1 : 0));
    return count;
  };
  ed.toggleFold(find("章"));
  ed.select([find("x").id]);
  ed.setReadOnly(true);
  ed.setAllCollapsed(true);
  assert.equal(hidden(), 1);
  assert.deepEqual([ed.canUndo, ed.canRedo], [false, false]);
  take();
  ed.undo();
  assert.deepEqual(take(), []);
  assert.equal(sel(), "次");
  ed.setReadOnly(false);
  assert.equal(ed.canUndo, true);
  ed.undo();
  assert.equal(hidden(), 0);
  assert.deepEqual([ed.foldedPaths(), sel()], [["章"], "x"]);
  ed.redo();
  assert.equal(hidden(), 0);
  assert.deepEqual(ed.foldedPaths(), ["章", "章\t項目", "次"]);
});

test("A step of folds alone is kept with the other records when the note is left, and counts for the limit", () => {
  const { ed, find } = setup();
  ed.toggleFold(find("B"));
  ed.setAllCollapsed(true, { scale: 2, x: 1, y: 1 });
  const kept = ed.keepHistory();
  const folded = ed.foldedPaths();
  assert.equal(kept?.undo.length, 2);
  const seen: EditorChange[] = [];
  const next = new Editor((c) => seen.push(c));
  next.load(SAMPLE, "Memo", { reset: true, history: kept, folded });
  next.undo();
  assert.deepEqual(next.foldedPaths(), ["B"]);
  assert.deepEqual([seen[1].content, seen[1].view], [false, { scale: 2, x: 1, y: 1 }]);
  next.redo();
  assert.deepEqual(next.foldedPaths(), folded);

  // Steps beyond the limit drop the oldest
  for (let i = 0; i < STEP_LIMIT; i++) next.setAllCollapsed(i % 2 === 1);
  assert.equal(next.keepHistory()?.undo.length, STEP_LIMIT);
  let undone = 0;
  while (next.canUndo) {
    next.undo();
    undone++;
  }
  assert.equal(undone, STEP_LIMIT);
  assert.deepEqual(next.foldedPaths(), folded);
});

// ------------------------------------------------------------------ Every fold is a step of undo

test("A jump that unfolds and a fold by the line of a heading are steps; preparing to edit and a jump that unfolds nothing are not", () => {
  const { ed, find, take, sel } = setup();
  ed.toggleFold(find("A1"));
  ed.toggleFold(find("A"));
  ed.select([find("b1").id]);
  ed.revealAndSelect(find("a11"), true);
  assert.deepEqual([ed.foldedPaths(), sel()], [[], "a11"]);
  take();
  ed.undo();
  assert.deepEqual([ed.foldedPaths(), sel(), take()], [["A", "A\tA1"], "b1", ["tree+folds+restored"]]);
  ed.redo();
  assert.deepEqual([ed.foldedPaths(), sel()], [[], "a11"]);
  ed.undo();
  // Nothing to unfold: "Redo" is left alone
  ed.revealAndSelect(find("B"), true);
  assert.equal(ed.canRedo, true);
  // Preparing to edit unfolds, but is not a step
  assert.equal(ed.prepareEdit(find("a12")), true);
  assert.deepEqual([ed.foldedPaths(), ed.canRedo], [[], true]);

  // Two headings in one request of the outline are one step; a request that changes nothing is none
  const other = setup();
  const line = (t: string): number => SAMPLE.split("\n").indexOf(t);
  other.ed.select([other.find("a11").id]);
  other.ed.setHeadingFolds(new Map([[line("# A"), true], [line("# B"), true]]));
  assert.deepEqual([other.ed.foldedPaths(), other.sel()], [["A", "B"], "A"]);
  other.ed.undo();
  assert.deepEqual([other.ed.foldedPaths(), other.sel(), other.ed.canUndo], [[], "a11", false]);
  other.ed.setHeadingFolds(new Map([[line("# A"), false]]));
  assert.deepEqual([other.ed.canUndo, other.ed.canRedo], [false, true]);
  // A new fold throws "Redo" away
  other.ed.toggleFold(other.find("B"));
  assert.deepEqual([other.ed.canUndo, other.ed.canRedo], [true, false]);
});

test("Folds and edits in any order are undone and redone one by one, each showing the folds, the selection and the text of its moment", () => {
  // The record of a fold has no tree, so its node numbers must fit the tree that the record of the edit beside it brings back
  const { ed, find, sel, picked, add } = setup();
  const look = (): string => JSON.stringify([ed.text(), ed.foldedPaths(), sel(), picked()]);
  const moments = [look()];
  const did = (fn: () => void): void => {
    const steps = ed.keepHistory()?.undo.length ?? 0;
    fn();
    assert.equal(ed.keepHistory()?.undo.length, steps + 1);
    moments.push(look());
  };
  did(() => ed.toggleFold(find("A1")));
  did(() => add("A2", "- new"));
  did(() => ed.toggleFold(find("A2")));
  did(() => ed.remove([find("A1")]));
  did(() => ed.toggleFold(find("B")));
  did(() => ed.move(find("A2"), find("B"), "child"));
  did(() => ed.revealAndSelect(find("new"), true));
  did(() => ed.toggleFormat("bold"));
  did(() => ed.setAllCollapsed(true));
  did(() => ed.toggleFold(find("B")));
  for (let round = 0; round < 2; round++) {
    for (let i = moments.length - 2; i >= 0; i--) {
      ed.undo();
      assert.equal(look(), moments[i], `undo to ${i}`);
    }
    assert.equal(ed.canUndo, false);
    for (let i = 1; i < moments.length; i++) {
      ed.redo();
      assert.equal(look(), moments[i], `redo to ${i}`);
    }
    assert.equal(ed.canRedo, false);
  }
  // The same after leaving the note in the middle and coming back in a new editor
  const middle = 5;
  while ((ed.keepHistory()?.undo.length ?? 0) > middle) ed.undo();
  const next = new Editor(() => {});
  next.setDefaultIndent("space2");
  next.load(ed.text(), "Memo", { reset: true, history: ed.keepHistory(), folded: ed.foldedPaths() });
  next.select([ed.selectedId]);
  const seen = (): string =>
    JSON.stringify([next.text(), next.foldedPaths(), next.selected.text, next.picked.map((id) => next.node(id)?.text ?? "?")]);
  for (let i = middle - 1; i >= 0; i--) {
    next.undo();
    assert.equal(seen(), moments[i], `after coming back, undo to ${i}`);
  }
  for (let i = 1; i < moments.length; i++) {
    next.redo();
    assert.equal(seen(), moments[i], `after coming back, redo to ${i}`);
  }
});

test("The unfolding that is part of an edit belongs to that edit", () => {
  const { ed, find, add } = setup();
  ed.toggleFold(find("B"));
  add("B", "- child");
  assert.deepEqual(ed.foldedPaths(), []);
  ed.undo();
  assert.deepEqual([ed.foldedPaths(), ed.text()], [["B"], SAMPLE]);
});

test("Folds of single nodes in view-only mode are undone one by one after it", () => {
  const { ed, find } = setup();
  ed.toggleFold(find("A1"));
  ed.toggleFold(find("A"));
  ed.setReadOnly(true);
  ed.toggleFold(find("A"));
  ed.toggleFold(find("A1"));
  ed.undo();
  assert.deepEqual(ed.foldedPaths(), []);
  ed.setReadOnly(false);
  ed.undo();
  assert.deepEqual(ed.foldedPaths(), ["A\tA1"]);
  ed.undo();
  assert.deepEqual(ed.foldedPaths(), ["A", "A\tA1"]);
});

test("Limits: 100 changes of the note, 500 steps in all; the record of a fold holds no tree, on either side", () => {
  const { ed, find } = setup();
  ed.toggleCheck(find("b1"));
  const changed = ed.text();
  for (let i = 0; i < 400; i++) ed.toggleFold(find("A"));
  assert.equal(ed.keepHistory()?.undo.length, 401);
  for (let i = 0; i < 200; i++) ed.undo();
  const kept = ed.keepHistory();
  assert.deepEqual([kept?.undo.length, kept?.redo.length], [201, 200]);
  assert.deepEqual(kept?.undo.map(isFoldStep), [false, ...Array<boolean>(200).fill(true)]);
  for (const record of [...(kept?.undo.slice(1) ?? []), ...(kept?.redo ?? [])]) {
    assert.deepEqual(Object.keys(record).sort(), ["fitted", "folded", "picked", "selectedId", "view"]);
    assert.ok(!JSON.stringify(record).includes("a11"));
  }
  while (ed.canUndo) ed.undo();
  assert.equal(ed.text(), SAMPLE);

  // The change of the note is the oldest of 501 steps, so it can no longer be undone
  ed.toggleCheck(find("b1"));
  for (let i = 0; i < STEP_LIMIT; i++) ed.toggleFold(find("A"));
  while (ed.canUndo) ed.undo();
  assert.equal(ed.text(), changed);

  // 101 changes with folds between them: the first change is dropped, with nothing after it
  const { ed: many, find: at } = setup();
  for (let i = 0; i <= UNDO_LIMIT; i++) {
    many.toggleCheck(at("b1"));
    many.toggleFold(at("A"));
  }
  const records = many.keepHistory()?.undo ?? [];
  assert.equal(records.filter((r) => !isFoldStep(r)).length, UNDO_LIMIT);
});

test("Kept records whose tree is not the tree of the text are dropped, and a number that is not in the tree is skipped", () => {
  const { ed, find } = setup();
  ed.toggleFold(find("A"));
  const kept = ed.keepHistory();
  assert.ok(kept);
  const next = new Editor(() => {});
  next.load(SAMPLE, "Memo", { reset: true, history: { ...kept, root: { ...kept.root, children: [] } } });
  assert.equal(next.canUndo, false);
  const odd = { folded: [-5, find("B").id], selectedId: -5, picked: [], fitted: false, view: null };
  next.load(SAMPLE, "Memo", { reset: true, history: { ...kept, undo: [odd] } });
  next.undo();
  assert.deepEqual([next.foldedPaths(), next.selectedId], [["B"], next.root.id]);
});

test("The root keeps the file name it has now: undo and redo after a rename do not bring back the old name", () => {
  const { ed, find } = setup();
  ed.toggleCheck(find("b1"));
  ed.setAllCollapsed(true);
  ed.setRootTitle("New name");
  const title = (): string => ed.root.text;
  ed.undo();
  assert.deepEqual([title(), ed.foldedPaths()], ["New name", []]);
  ed.undo();
  assert.deepEqual([title(), ed.text()], ["New name", SAMPLE]);
  ed.redo();
  ed.redo();
  assert.equal(title(), "New name");
  // Renamed while the map showed something else: the kept records hold the old name
  const kept = ed.keepHistory();
  const left = ed.text();
  const next = new Editor(() => {});
  next.setDefaultIndent("space2");
  next.load(left, "Newer name", { reset: true, history: kept });
  next.undo();
  next.undo();
  assert.deepEqual([next.root.text, next.text()], ["Newer name", SAMPLE]);
  // A command that cannot be done goes back to its own record; so does a new node that is dropped
  next.redo();
  const made = next.addChild(next.root.children[0]).id as number;
  next.setRootTitle("Newest name");
  next.finishLine(made, { shown: "- ", text: "- ", commit: false, explicit: false });
  assert.deepEqual([next.has(made), next.root.text], [false, "Newest name"]);
});

test("Revealing and selecting a node inside a fold: the unfolding is remembered when jumping from search, not when starting to edit", () => {
  const { ed, find, take, sel } = setup();
  ed.toggleFold(find("A"));
  take();
  assert.equal(ed.revealAndSelect(find("a11"), true), true);
  assert.equal(sel(), "a11");
  assert.deepEqual(take(), ["tree+folds+selectionBefore"]);
  assert.equal(ed.revealAndSelect(find("a12"), true), false);
  assert.deepEqual(take(), ["tree+selectionBefore"]);
  ed.toggleFold(find("A"));
  take();
  assert.equal(ed.prepareEdit(find("a11")), true);
  assert.deepEqual(ed.foldedPaths(), []);
  assert.deepEqual(take(), ["tree+selectionBefore"]);
});

// ------------------------------------------------------------------ View-only mode

test("In view-only mode every command that changes the tree is refused. The file content does not change and nothing is notified", () => {
  const { ed, find, code, take, add } = setup();
  add("A2", "- x");
  ed.select([find("a11").id]);
  const text = ed.text();
  ed.setReadOnly(true);
  assert.equal(ed.readOnly, true);
  assert.deepEqual(take().slice(-1), ["tree"]);

  assert.equal(ed.addChild(find("A")).id, null);
  assert.equal(ed.addSibling(find("a11")).id, null);
  ed.remove();
  ed.remove([find("A")]);
  ed.cut([find("a12")]);
  ed.paste("- z\n", find("A2"));
  ed.toggleFormat("bold");
  ed.toggleIcon("star");
  ed.toggleCheck(find("b1"));
  ed.move(find("b1"), find("A2"), "child");
  ed.moveAll([find("a11"), find("a12")], find("b1"), "before");
  ed.reorder(find("a12"), -1);
  ed.finishLine(find("a11").id, { shown: "- a11", text: "- zzz", commit: true, explicit: true });
  ed.finishBlock(code().id, { text: "```\nzzz\n```", commit: true });
  ed.undo();
  ed.redo();
  assert.equal(ed.prepareEdit(find("a11")), false);
  assert.equal(ed.hasDraft, false);
  assert.equal(ed.text(), text);
  assert.deepEqual(take(), []);

  // Selection and folding work in view-only mode too
  ed.select([find("b1").id]);
  ed.toggleFold(find("A"));
  assert.deepEqual(take(), ["selectionBefore", "tree+folds"]);
  ed.setReadOnly(false);
  // The fold made there is a step of its own; the one before it is the added node
  ed.undo();
  assert.equal(find("A").collapsed, false);
  assert.equal(ed.text(), text);
  ed.undo();
  assert.equal(ed.text(), SAMPLE);
});

test("During view-only mode comment nodes are hidden. If one was selected, a visible ancestor is selected. They come back on leaving", () => {
  const NOTE = "# 章\n\n<!-- メモ -->\n\n- <!-- 項目のメモ -->\n  - <!-- 子のメモ -->\n- <!-- 親のメモ -->\n  - 子\n- 項目 <!-- 途中 -->\n";
  const { ed, find } = setup(NOTE);
  const hidden = () => {
    const out: string[] = [];
    walk(ed.root, (n) => void (n.hidden && out.push(n.text)));
    return out;
  };
  // Even when the text is only a comment, a node with a visible child stays ("親のメモ" and "子")
  ed.select([find("子").id]);
  ed.setReadOnly(true);
  assert.deepEqual(hidden(), ["<!-- メモ -->", "<!-- 項目のメモ -->", "<!-- 子のメモ -->"]);
  assert.equal(ed.selectedId, find("子").id);
  ed.setReadOnly(false);
  ed.select([find("<!-- 子のメモ -->").id]);
  ed.setReadOnly(true);
  assert.equal(ed.selectedId, find("章").id);
  // They stay hidden even after the file is changed outside and reloaded
  ed.load(NOTE + "\n%% 追記 %%\n", "Memo", { reset: false });
  assert.deepEqual(hidden(), ["<!-- メモ -->", "<!-- 項目のメモ -->", "<!-- 子のメモ -->", "%% 追記 %%"]);
  ed.setReadOnly(false);
  assert.deepEqual(hidden(), []);
  assert.equal(ed.text(), NOTE + "\n%% 追記 %%\n");
});

test("The undo of a fold brings back what was selected before the press that folds, one node or several", () => {
  const { ed, find } = setup();
  const [one, two] = [find("a11").id, find("a12").id];
  for (const before of [[two], [one, two]]) {
    ed.select(before);
    // The press of the fold dot selects its node first
    ed.select([find("A").id]);
    ed.toggleFold(find("A"), before);
    assert.equal(ed.selectedId, find("A").id);
    ed.undo();
    assert.equal(find("A").collapsed, false);
    assert.equal(ed.selectedId, two);
    assert.deepEqual([...ed.picked], before.length > 1 ? before : []);
    ed.redo();
    assert.equal(ed.selectedId, find("A").id);
    ed.undo();
  }
});

// ------------------------------------------------------------------ The read-only tree

test("The tree shown to the outside has read-only types. Writing to it is stopped by the type checker (the build)", () => {
  const { ed, find } = setup();
  const writes = [
    // @ts-expect-error A node's text cannot be rewritten from outside
    () => (ed.root.text = "x"),
    // @ts-expect-error Folds cannot be rewritten from outside
    () => (ed.selected.collapsed = true),
    // @ts-expect-error Children cannot be added from outside
    () => ed.root.children.push(find("a11")),
    // @ts-expect-error The parent cannot be reassigned from outside
    () => (find("a11").parent = ed.root),
    // @ts-expect-error The list of selected nodes cannot be rewritten either
    () => ed.picked.push(1),
  ];
  // Not run (only checks that the type checker stops it)
  assert.equal(writes.length, 5);
  assert.equal(ed.text(), SAMPLE);
});

// ------------------------------------------------------------------ One notification

test("A command that changes the tree notifies exactly once", () => {
  const commands: [string, (s: ReturnType<typeof setup>) => void][] = [
    ["remove", (s) => s.ed.remove([s.find("a11")])],
    ["cut", (s) => s.ed.cut([s.find("a11")])],
    ["paste", (s) => s.ed.paste("- p\n", s.find("A2"))],
    ["toggleFormat", (s) => (s.ed.select([s.find("a11").id]), s.take(), s.ed.toggleFormat("italic"))],
    ["toggleIcon", (s) => (s.ed.select([s.find("a11").id]), s.take(), s.ed.toggleIcon("star"))],
    ["toggleCheck", (s) => s.ed.toggleCheck(s.find("a11"))],
    ["move", (s) => s.ed.move(s.find("a11"), s.find("A2"), "child")],
    ["moveAll", (s) => s.ed.moveAll([s.find("a11"), s.find("a12")], s.find("A2"), "child")],
    ["moveAll 前へ", (s) => s.ed.moveAll([s.find("a11"), s.find("a12")], s.find("b1"), "before")],
    ["reorder", (s) => s.ed.reorder(s.find("a11"), 1)],
    ["finishLine", (s) => s.ed.finishLine(s.find("a11").id, { shown: "- a11", text: "- q", commit: true, explicit: true })],
    ["finishBlock", (s) => s.ed.finishBlock(s.code().id, { text: "```\nq\n```", commit: true })],
  ];
  for (const [name, run] of commands) {
    const s = setup();
    run(s);
    assert.deepEqual(s.take(), ["tree+content"], name);
    assert.notEqual(s.ed.text(), SAMPLE, name);
    s.ed.undo();
    assert.deepEqual(s.take(), ["tree+content+restored"], name);
    assert.equal(s.ed.text(), SAMPLE, name);
  }
});

// ------------------------------------------------------------------ Settling the open input field

test("The open input field is settled as the table says (commit, discard, keep)", () => {
  const ed = new Editor(() => {});
  ed.setDefaultIndent("space2");
  for (const action of Object.keys(INPUT_RULES) as ActionName[]) {
    const calls: boolean[] = [];
    const input: PendingInput = { id: ed.root.id, finish: (commit) => calls.push(commit) };
    ed.beginInput(input);
    ed.settleInput(action);
    const rule = INPUT_RULES[action];
    assert.deepEqual(calls, rule === "keep" ? [] : [rule === "commit"], action);
    ed.endInput(input);
  }
  // After input ends there is nothing to settle
  const calls: boolean[] = [];
  const input: PendingInput = { id: ed.root.id, finish: (commit) => calls.push(commit) };
  ed.beginInput(input);
  ed.endInput(input);
  ed.settleInput("delete");
  assert.deepEqual(calls, []);
});

test("A command settles the open input field first, then changes the tree", () => {
  const { ed, find, sel } = setup();
  // Imitating the screen side's input field: in the middle of rewriting a11 to "直した"
  const begin = (id: number, shown: string, text: string): string[] => {
    const log: string[] = [];
    const input: PendingInput = {
      id,
      finish: (commit) => {
        ed.endInput(input);
        log.push(commit ? "commit" : "discard");
        ed.finishLine(id, { shown, text, commit, explicit: false });
      },
    };
    ed.beginInput(input);
    return log;
  };
  let log = begin(find("a11").id, "- a11", "- 直した");
  ed.toggleCheck(find("b1"));
  assert.deepEqual(log, ["commit"]);
  assert.equal(ed.text(), SAMPLE.replace("- a11", "- 直した").replace("- b1", "- [ ] b1"));
  // The commit and the command can be undone separately
  ed.undo();
  assert.equal(ed.text(), SAMPLE.replace("- a11", "- 直した"));
  ed.undo();
  assert.equal(ed.text(), SAMPLE);

  // Loading discards the input
  log = begin(find("a11").id, "- a11", "- 捨てる");
  ed.load(SAMPLE, "Memo", { reset: false });
  assert.deepEqual(log, ["discard"]);
  assert.equal(ed.text(), SAMPLE);

  // A move command does not touch the input
  log = begin(find("a11").id, "- a11", "- そのまま");
  ed.reorder(find("a12"), -1);
  assert.deepEqual(log, []);

  // When a draft was committed empty and disappeared, the icon command does nothing
  const s = setup();
  s.ed.select([s.find("a11").id]);
  const made = s.ed.addSibling(s.find("a11"));
  const input: PendingInput = {
    id: made.id as number,
    finish: (commit) => {
      s.ed.endInput(input);
      s.ed.finishLine(made.id as number, { shown: "- ", text: "- ", commit, explicit: false });
    },
  };
  s.ed.beginInput(input);
  s.ed.toggleIcon("star");
  assert.equal(s.ed.text(), SAMPLE);
  assert.equal(s.sel(), "a11");
  void sel;
});

// ------------------------------------------------------------------ Default indentation (setting)

test("Default indentation: a note without nesting is written with the setting's value. Changing the setting while open takes effect from the next line added", () => {
  const ed = new Editor(() => {});
  const find = (t: string): ReadonlyNode => {
    let hit: ReadonlyNode | null = null;
    walk(ed.root, (n) => {
      if (!hit && n.text === t) hit = n;
    });
    if (!hit) throw new Error("ノードが無い: " + t);
    return hit;
  };
  const add = (parent: string, line: string): void => {
    const made = ed.addChild(find(parent));
    ed.finishLine(made.id as number, { shown: "- ", text: line, commit: true, explicit: true });
  };
  // Tab when nothing is passed
  ed.load("- a\n- b\n", "Memo", { reset: true });
  add("a", "- 子");
  assert.equal(ed.text(), "- a\n\t- 子\n- b\n");
  // Undo removes the nesting. Adding after changing the setting writes with that value
  ed.undo();
  assert.equal(ed.text(), "- a\n- b\n");
  ed.setDefaultIndent("space4");
  add("a", "- 子");
  assert.equal(ed.text(), "- a\n    - 子\n- b\n");
  // In a note with nesting, the note's indent is kept even when the setting changes
  ed.setDefaultIndent("space2");
  add("b", "- 孫");
  assert.equal(ed.text(), "- a\n    - 子\n- b\n    - 孫\n");
  // The setting carries over to reloading a file changed outside and to loading another note
  ed.load("- x\n", "Memo", { reset: false });
  add("x", "- y");
  assert.equal(ed.text(), "- x\n  - y\n");
  ed.load("- p\n", "Other", { reset: true });
  add("p", "- q");
  assert.equal(ed.text(), "- p\n  - q\n");
});

console.log(`editor: ${passed} tests passed`);

test("When a kind changes to fit the place, the count per kind of change is reported. Nodes the user rewrote are not counted", () => {
  const seen: EditorChange[] = [];
  const ed = new Editor((c) => void seen.push(c));
  const find = (text: string): ReadonlyNode => {
    let hit: ReadonlyNode | null = null;
    walk(ed.root, (n) => void (n.parent && n.text === text && !hit && (hit = n)));
    assert.ok(hit, text);
    return hit as ReadonlyNode;
  };
  const last = () => seen[seen.length - 1];
  ed.load("# A\n\n## A1\n\n## A2\n\n- x\n  - y\n\n# B\n\n文 1\n\n文 2\n", "t", { reset: true });
  // Moving a heading to be a child of an item makes it a bullet
  assert.equal(ed.move(find("A1"), find("x"), "child"), "moved");
  assert.deepEqual(last().converted, [{ from: "heading", to: "bullet", count: 1 }]);
  assert.equal(last().rulesMoved, 0);
  // Moving two text nodes together to be children of an item counts as 2
  assert.ok(ed.moveAll([find("文 1"), find("文 2")], find("y"), "child"));
  assert.deepEqual(last().converted, [{ from: "text", to: "bullet", count: 2 }]);
  // Moves that do not change the kind, undo and redo report nothing
  assert.equal(ed.move(find("y"), find("x"), "before"), "moved");
  assert.deepEqual(last().converted, []);
  ed.undo();
  ed.undo();
  assert.deepEqual(last().converted, []);
  ed.redo();
  assert.deepEqual(last().converted, []);
  // A kind the user changed by rewriting the line is not counted
  const x = find("x");
  ed.finishLine(x.id, { shown: "- x", text: "1. x", commit: true, explicit: true });
  assert.equal(find("x").kind, "ordered");
  assert.deepEqual(last().converted, []);

  // Paste: a node cut or copied in a map is compared with the kind it had then
  ed.load("# A\n\n## A1\n\n### A11\n\n## A2\n\n- x\n- y\n", "t", { reset: true });
  const cutText = ed.cut([find("A1")]);
  ed.paste(cutText, find("x"));
  assert.equal(find("A1").kind, "bullet");
  assert.deepEqual(last().converted, [{ from: "heading", to: "bullet", count: 2 }]);
  ed.undo();
  assert.deepEqual(last().converted, []);
  ed.redo();
  assert.deepEqual(last().converted, []);
  const copyText = ed.copy([find("A2")]);
  ed.paste(copyText, find("y"));
  assert.deepEqual(last().converted, [{ from: "heading", to: "bullet", count: 1 }]);
  // A paste that keeps the kind reports nothing
  ed.paste(ed.cut([find("y")]), find("x"));
  assert.equal(find("y").kind, "bullet");
  assert.deepEqual(last().converted, []);
  // Text from another app is not reported, even when it becomes another kind
  ed.paste("plain line", find("x"));
  assert.equal(find("plain line").kind, "bullet");
  assert.deepEqual(last().converted, []);

  // Rules: a rule placed inside a heading stays where it was placed and nothing is reported
  ed.load("# A\n\na\n\n---\n\n# B\n\nb\n", "t", { reset: true });
  assert.equal(ed.move(find("---"), find("B"), "child"), "moved");
  assert.equal(last().rulesMoved, 0);
  assert.equal(find("---").parent, find("B"));
  // A rule placed after a heading (between headings) goes into the heading just before, and that is reported
  assert.equal(ed.move(find("---"), find("A"), "after"), "moved");
  assert.equal(last().rulesMoved, 1);
  assert.equal(find("---").parent, find("A"));
  assert.equal(ed.move(find("---"), find("a"), "before"), "moved");
  assert.equal(last().rulesMoved, 0);
  assert.equal(ed.move(find("---"), find("B"), "after"), "moved");
  assert.deepEqual([last().rulesMoved, last().othersMoved], [1, 0]);
  assert.equal(find("---").parent, find("B"));
  // A rule placed after a folded heading goes into that heading. The heading is unfolded so it is not hidden
  assert.equal(ed.move(find("---"), find("a"), "before"), "moved");
  ed.toggleFold(find("B"));
  assert.equal(find("B").collapsed, true);
  assert.equal(ed.move(find("---"), find("B"), "after"), "moved");
  assert.deepEqual([find("---").parent, find("B").collapsed, last().folds], [find("B"), false, true]);
  // Moving a rule does not drag other nodes along (a distant rule and the items after it stay)
  ed.load("# 見た目\n\n## 並べる物\n\n1. 一番目\n\n## ドラッグ\n\n---\n\n- 動かすノード\n\n---\n\n- 落とす先のノード\n  - aaaa\n", "t", { reset: true });
  assert.equal(ed.move(find("---"), find("ドラッグ"), "before"), "moved");
  assert.deepEqual([last().rulesMoved, last().othersMoved, last().converted], [1, 0, []]);
  assert.equal(find("---").parent, find("並べる物"));
  assert.equal(find("動かすノード").parent, find("ドラッグ"));
  assert.equal(find("落とす先のノード").parent, find("ドラッグ"));
  assert.equal(find("ドラッグ").children.filter((c) => c.kind === "rule").length, 1);
});
