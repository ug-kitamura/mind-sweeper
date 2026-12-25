// editor の層（状態の持ち主と命令の流れ）の単体テスト。画面も Obsidian も使わない。
// 期待する結果は、openspec/specs/ の決まりと、canvas から移す前の動き。
import { strict as assert } from "node:assert";
import { Editor, EditorChange, PendingInput } from "../src/editor/editor";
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

/** 知らせを、立っている印の名前の並びにする（例: "tree+content"）。 */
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
  /** 知らせを取り出して、空にする。 */
  const take = (): string[] => notes.splice(0);
  const sel = (): string => ed.selected.text;
  const picked = (): string[] => ed.picked.map((id) => ed.node(id)?.text ?? "?");
  /** 子を足して、題を確定する（画面の側の、足す → 入力 → Enter にあたる）。 */
  const add = (parent: string, line: string): void => {
    const made = ed.addChild(find(parent));
    assert.notEqual(made.id, null);
    ed.finishLine(made.id as number, { shown: "- ", text: line, commit: true, explicit: true });
  };
  return { ed, find, code, take, sel, picked, add };
}

// ------------------------------------------------------------------ 読み込み

test("読み込むと、ルートを選び、知らせは 1 回。書き出すと元の Markdown に戻る", () => {
  const notes: string[] = [];
  const ed = new Editor((c) => notes.push(flags(c)));
  ed.setDefaultIndent("space2");
  ed.load(SAMPLE, "Memo", { reset: true });
  assert.deepEqual(notes, ["tree"]);
  assert.equal(ed.selectedId, ed.root.id);
  assert.equal(ed.root.text, "Memo");
  assert.equal(ed.text(), SAMPLE);
});

test("読み込みで、前回の折りたたみと選択を戻す。選んでいたノードが折りたたみの中なら、いちばん上の折りたたんだ先祖を選ぶ", () => {
  const ed = new Editor(() => {});
  ed.setDefaultIndent("space2");
  ed.load(SAMPLE, "Memo", { reset: true, folded: ["A"], selectedPath: [0, 0, 1] });
  assert.deepEqual(ed.foldedPaths(), ["A"]);
  assert.equal(ed.selected.text, "A");
});

test("外で書き換えられたファイルの読み直しは、ノードの番号・選択・折りたたみを保ち、元に戻す記録を空にする", () => {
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

test("ルートの名前を合わせても、ファイルの中身は変わらない", () => {
  const { ed, take } = setup();
  ed.setRootTitle("Renamed");
  assert.equal(ed.root.text, "Renamed");
  assert.equal(ed.text(), SAMPLE);
  assert.deepEqual(take(), ["tree"]);
});

// ------------------------------------------------------------------ 足す（下書き）と 1 行の入力の確定

test("足したノードは下書き。確定するまで、ファイルには書き出さない", () => {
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

test("足して確定したノードは、1 回の「元に戻す」で消え、「やり直す」で戻る", () => {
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

test("下書きを取り消すと、足す前の木と選択に戻り、元に戻す記録には残らない", () => {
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

test("空のままの下書きは、Enter か Tab で確定したときだけ、記号だけの行として残る", () => {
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

test("兄弟を足す: 見出しの兄弟は見出し。入力した記号で種類が変わる。ルートでは子を足す", () => {
  const { ed, find } = setup();
  const made = ed.addSibling(find("A1"));
  assert.equal(ed.node(made.id as number)?.kind, "heading");
  ed.finishLine(made.id as number, { shown: "## ", text: "- x", commit: true, explicit: true });
  assert.equal(ed.text(), SAMPLE.replace("- a12\n", "- a12\n- x\n"));
  const top = ed.addSibling(ed.root);
  assert.equal(ed.node(top.id as number)?.parent, ed.root);
});

test("コード・引用・表には、子を足せない（何もしない）", () => {
  const { ed, code, take } = setup();
  assert.deepEqual(ed.addChild(code()), { id: null, failure: null });
  assert.equal(ed.hasDraft, false);
  assert.deepEqual(take(), []);
});

test("今あるノードの入力: 変わっていれば書き換え、同じなら何もしない", () => {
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

test("今あるノードを空にする: Enter か Tab なら記号だけの行、フォーカスが外れただけなら元のまま", () => {
  const { ed, find } = setup();
  ed.finishLine(find("a11").id, { shown: "- a11", text: "- ", commit: true, explicit: false });
  assert.equal(ed.text(), SAMPLE);
  ed.finishLine(find("a11").id, { shown: "- a11", text: "- ", commit: true, explicit: true });
  assert.equal(ed.text(), SAMPLE.replace("- a11\n", "-\n"));
});

test("ルートの入力は、名前の変更を外側に頼むだけ。木は変えず、知らせも出さない", () => {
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

test("コード・引用・表の入力: 前後の空行を除き、空でなく、変わっていれば書き換える", () => {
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

// ------------------------------------------------------------------ 1 行の入力の判断

test("planLine: 記号だけの行は、Enter か Tab で確定したときだけ、中身のある行として扱う", () => {
  const explicit = planLine({ kind: "bullet", text: "a" }, "- a", "- ", true, false);
  assert.deepEqual([explicit.filled, explicit.changed, explicit.text], [true, true, ""]);
  const blur = planLine({ kind: "bullet", text: "a" }, "- a", "- ", false, false);
  assert.equal(blur.filled, false);
});

test("planLine: 空のまま確定した文は、仮の文字にする（文は空の行として残せない）", () => {
  const plan = planLine({ kind: "text", text: "a" }, "a", "", true, false);
  assert.equal(plan.filled, true);
  assert.notEqual(plan.text, "");
  assert.equal(planLine({ kind: "text", text: "a" }, "a", "", false, false).filled, false);
});

test("planLine: 記号が変わると、文字が同じでも、変わったと読む", () => {
  assert.equal(planLine({ kind: "bullet", text: "a" }, "- a", "- a", true, false).changed, false);
  for (const input of ["1. a", "## a", "- [ ] a", "a"]) {
    const plan = planLine({ kind: "bullet", text: "a" }, "- a", input, true, false);
    assert.equal(plan.changed, true, input);
    assert.equal(plan.literal, false, input);
    assert.equal(plan.text, "a", input);
  }
});

test("planLine: 文のノードの中身が別の記法に読めるときは、記号として扱わず、文字だけを直す", () => {
  const plan = planLine({ kind: "text", text: "# x" }, "# x", "# y", true, false);
  assert.deepEqual([plan.literal, plan.text, plan.changed], [true, "# y", true]);
  // 足したばかりのノードは、入力した記号で種類を決める
  const draft = planLine({ kind: "bullet", text: "" }, "- ", "1. b", true, true);
  assert.deepEqual([draft.literal, draft.line.kind, draft.text], [false, "ordered", "b"]);
});

// ------------------------------------------------------------------ 消す・コピー・貼る

test("消したあとは、下の兄弟、無ければ上の兄弟、無ければ親を選ぶ。ルートは消せない", () => {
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

test("複数選んで消すと、1 回の「元に戻す」で、ノードも選択も戻る", () => {
  const { ed, find, picked } = setup();
  ed.select([find("a11").id, find("a12").id]);
  ed.remove();
  assert.equal(ed.text(), SAMPLE.replace("- a11\n- a12\n\n", ""));
  ed.undo();
  assert.equal(ed.text(), SAMPLE);
  assert.deepEqual(picked(), ["a11", "a12"]);
});

test("コピーは子ごと Markdown にする。ルートだけなら、その子の全部。知らせは出さない", () => {
  const { ed, find, take } = setup();
  assert.equal(ed.copy([find("A1")]), "## A1\n\n- a11\n- a12");
  assert.equal(ed.copy([ed.root]), SAMPLE.trimEnd());
  ed.select([find("a12").id]);
  take();
  assert.equal(ed.copy(), "- a12");
  assert.deepEqual(take(), []);
});

test("切り取りは、コピーして取り除く。ルートは切り取れない", () => {
  const { ed, find, take } = setup();
  assert.equal(ed.cut([find("a11")]), "- a11");
  assert.equal(ed.text(), SAMPLE.replace("- a11\n", ""));
  assert.deepEqual(take(), ["tree+content"]);
  assert.equal(ed.cut([ed.root]), "");
  assert.deepEqual(take(), []);
});

test("貼り付けは、子の末尾に足し、貼った先を開いて選ぶ", () => {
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

test("置けない物の貼り付けは、何も貼らずに元へ戻す", () => {
  // 子に見出しを持つ見出しには、コードを貼れない
  const { ed, find, take } = setup();
  assert.equal(ed.paste("```\nx\n```\n", find("A")), true);
  assert.equal(ed.text(), SAMPLE);
  assert.deepEqual(take(), ["tree+restored"]);
});

test("このマップでコピーした物は、コピーした時の木のまま貼る", () => {
  // 離れた 2 つのノード（見出しとバレット）は、文字にすると親子に読めるが、兄弟のまま貼る
  const { ed, find } = setup();
  const text = ed.copy([find("A2"), find("b1")]);
  ed.paste(text, find("A1"));
  const kids = find("A1").children.map((n) => n.text);
  assert.deepEqual(kids.slice(-2).sort(), ["A2", "b1"]);
});

// ------------------------------------------------------------------ 書式・アイコン・チェック

test("書式: 全部に付いていれば外し、そうでなければ付いていないノードに付ける", () => {
  const { ed, find, take } = setup(SAMPLE.replace("- a11", "- **a11**"));
  ed.select([find("**a11**").id, find("a12").id]);
  take();
  ed.toggleFormat("bold");
  assert.equal(ed.text(), SAMPLE.replace("- a11\n- a12", "- **a11**\n- **a12**"));
  assert.deepEqual(take(), ["tree+content"]);
  ed.toggleFormat("bold");
  assert.equal(ed.text(), SAMPLE);
});

test("書式とアイコンは、ルートと、コード・引用・表には付けない", () => {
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

test("書式とアイコンは、コメントと、文字がコメントだけの項目・見出しには付けない", () => {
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
  // まとめて選んだときは、ふつうの項目にだけ付く
  ed.select([find("<!-- 項目のメモ -->").id, find("項目").id]);
  ed.toggleFormat("bold");
  assert.equal(ed.text(), NOTE.replace("- 項目\n", "- **項目**\n"));
  // コメントに子は足せない。文字がコメントだけの項目には足せる（種類は項目のまま）
  assert.equal(ed.addChild(find("<!-- メモ -->")).id, null);
  assert.notEqual(ed.addChild(find("<!-- 項目のメモ -->")).id, null);
});

test("アイコン: 全部に同じアイコンが付いていれば外し、そうでなければ全部をそのアイコンにする", () => {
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

test("チェック: チェックの無いバレットは未チェックに、未チェックはチェック済みにする。見出しには付けない", () => {
  const { ed, find, take } = setup();
  ed.toggleCheck(find("b1"));
  assert.equal(ed.text(), SAMPLE.replace("- b1", "- [ ] b1"));
  ed.toggleCheck(find("b1"));
  assert.equal(ed.text(), SAMPLE.replace("- b1", "- [x] b1"));
  take();
  ed.toggleCheck(find("A1"));
  assert.deepEqual(take(), []);
});

// ------------------------------------------------------------------ 動かす

test("動かす: 子の末尾へ移し、移した先を開く", () => {
  const { ed, find, take } = setup();
  ed.toggleFold(find("A1"));
  take();
  assert.equal(ed.move(find("b1"), find("A1"), "child"), "moved");
  assert.equal(ed.text(), SAMPLE.replace("- a12\n", "- a12\n- b1\n").replace("# B\n\n- b1\n\n", "# B\n\n"));
  assert.equal(find("A1").collapsed, false);
  assert.deepEqual(take(), ["tree+content"]);
});

test("動かす: 条件に合わない移動は、何もしない（知らせも出さない）", () => {
  const { ed, find, code, take } = setup();
  assert.equal(ed.move(find("A"), find("a11"), "child"), "refused"); // 自分の子孫の中へ
  assert.equal(ed.move(ed.root, find("B"), "child"), "refused"); // ルートを動かす
  assert.equal(ed.move(find("b1"), ed.root, "before"), "refused"); // ルートの前後へ
  assert.equal(ed.move(find("b1"), code(), "child"), "refused"); // コードの子へ
  assert.equal(ed.move(find("a11"), find("a12"), "before"), "refused"); // 今と同じ場所へ
  assert.equal(ed.text(), SAMPLE);
  assert.deepEqual(take(), []);
});

test("動かす: 置けない移動は、元に戻して failed を返す", () => {
  // 子に見出しを持つ見出しの子には、コードを置けない
  const { ed, find, code, take } = setup();
  assert.equal(ed.move(code(), find("A"), "child"), "failed");
  assert.equal(ed.text(), SAMPLE);
  assert.deepEqual(take(), ["tree+restored"]);
});

test("まとめて動かす: 文書の順のまま移り、1 回の「元に戻す」で戻る", () => {
  const { ed, find, take } = setup();
  assert.equal(ed.moveAll([find("a11"), find("a12")], find("b1"), "before"), true);
  assert.equal(ed.text(), SAMPLE.replace("- a11\n- a12\n\n", "").replace("- b1\n", "- a11\n- a12\n- b1\n"));
  assert.deepEqual(take(), ["tree+content"]);
  ed.undo();
  assert.equal(ed.text(), SAMPLE);
});

test("まとめて動かす: 1 つだけなら、動かしたノードを選ぶ。同じ並びになる移動は、変更として残さない", () => {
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

test("並べ替え: 兄弟の中で 1 つ上か下へ。端では元に戻して false", () => {
  const { ed, find, take } = setup();
  assert.equal(ed.reorder(find("a12"), -1), true);
  assert.equal(ed.text(), SAMPLE.replace("- a11\n- a12", "- a12\n- a11"));
  assert.deepEqual(take(), ["tree+content"]);
  assert.equal(ed.reorder(find("a12"), -1), false);
  assert.equal(ed.text(), SAMPLE.replace("- a11\n- a12", "- a12\n- a11"));
});

// ------------------------------------------------------------------ 元に戻す

test("元に戻す記録は 100 回ぶん", () => {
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

test("新しい命令のあとは、「やり直す」が消える", () => {
  const { ed, find, take } = setup();
  ed.toggleCheck(find("b1"));
  ed.undo();
  ed.toggleCheck(find("a11"));
  take();
  ed.redo();
  assert.deepEqual(take(), []);
  assert.equal(ed.text(), SAMPLE.replace("- a11", "- [ ] a11"));
});

// ------------------------------------------------------------------ 選択

test("選択の置き換えは、前に選んでいたノードを知らせる。木は変わらない", () => {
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
    { tree: false, content: false, folds: false, restored: false, selectionBefore: [rootId], converted: [], rulesMoved: 0, othersMoved: 0 },
  ]);
  ed.select([find("a11").id, find("a12").id]);
  assert.equal(ed.selected.text, "a12");
  assert.deepEqual(ed.selection().map((n) => n.text), ["a11", "a12"]);
});

test("Shift+↑↓: 通ったノードを選択に足し、来た方向へ戻ると外れる", () => {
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

test("Ctrl+クリックと Shift+クリック: 足す・外す・範囲で選ぶ。ルートは複数の選択に入れない", () => {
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

test("操作の相手は、ほかの選んだノードの子孫を除いて、文書の順に並べる", () => {
  const { ed, find } = setup();
  ed.select([find("b1").id, find("a11").id, find("A1").id]);
  assert.deepEqual(ed.selection().map((n) => n.text), ["A1", "b1"]);
  assert.deepEqual(ed.markable().map((n) => n.text), ["b1", "a11", "A1"]);
});

test("選んでいたノードが無くなると、複数の選択をやめる", () => {
  const { ed, find, picked } = setup();
  ed.select([find("a11").id, find("a12").id]);
  ed.remove([find("a11")]);
  assert.deepEqual(picked(), []);
});

// ------------------------------------------------------------------ 折りたたみ

test("折りたたむと、中にあった選択は、そのノードへ移る。ファイルの中身は変わらない", () => {
  const { ed, find, take, sel } = setup();
  ed.select([find("a11").id]);
  take();
  assert.equal(ed.toggleFold(find("A")), true);
  assert.equal(sel(), "A");
  assert.deepEqual(ed.foldedPaths(), ["A"]);
  assert.deepEqual(take(), ["tree+folds"]);
  assert.equal(ed.text(), SAMPLE);
  ed.undo();
  assert.deepEqual(ed.foldedPaths(), ["A"]);
});

test("全部を折りたたむと、ルートは開いたまま、選択はいちばん上の先祖へ移る。全部を開くと選択は変えない", () => {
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

test("折りたたまれた中のノードを見せて選ぶ: 検索で飛ぶときは開いたことを覚え、編集に入るときは覚えない", () => {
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

// ------------------------------------------------------------------ 見るだけのモード

test("見るだけのモードでは、木を変える命令をどれも断る。ファイルの中身は変わらず、知らせも出さない", () => {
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

  // 選択と折りたたみは、見るだけのモードでも動く
  ed.select([find("b1").id]);
  ed.toggleFold(find("A"));
  assert.deepEqual(take(), ["selectionBefore", "tree+folds"]);
  ed.setReadOnly(false);
  ed.undo();
  assert.equal(ed.text(), SAMPLE);
});

test("見るだけのモードの間は、コメントのノードを隠す。選んでいたら、見えている先祖を選ぶ。出ると戻る", () => {
  const NOTE = "# 章\n\n<!-- メモ -->\n\n- <!-- 項目のメモ -->\n  - <!-- 子のメモ -->\n- <!-- 親のメモ -->\n  - 子\n- 項目 <!-- 途中 -->\n";
  const { ed, find } = setup(NOTE);
  const hidden = () => {
    const out: string[] = [];
    walk(ed.root, (n) => void (n.hidden && out.push(n.text)));
    return out;
  };
  // 文字がコメントだけでも、見せる子があれば残す（「親のメモ」と「子」）
  ed.select([find("子").id]);
  ed.setReadOnly(true);
  assert.deepEqual(hidden(), ["<!-- メモ -->", "<!-- 項目のメモ -->", "<!-- 子のメモ -->"]);
  assert.equal(ed.selectedId, find("子").id);
  ed.setReadOnly(false);
  ed.select([find("<!-- 子のメモ -->").id]);
  ed.setReadOnly(true);
  assert.equal(ed.selectedId, find("章").id);
  // 外でファイルが書き換わって読み直しても、隠したまま
  ed.load(NOTE + "\n%% 追記 %%\n", "Memo", { reset: false });
  assert.deepEqual(hidden(), ["<!-- メモ -->", "<!-- 項目のメモ -->", "<!-- 子のメモ -->", "%% 追記 %%"]);
  ed.setReadOnly(false);
  assert.deepEqual(hidden(), []);
  assert.equal(ed.text(), NOTE + "\n%% 追記 %%\n");
});

// ------------------------------------------------------------------ 読み取り専用の木

test("外へ見せる木は、書き換えられない型。書くと、型検査（ビルド）で止まる", () => {
  const { ed, find } = setup();
  const writes = [
    // @ts-expect-error 外からは、ノードの文字を書き換えられない
    () => (ed.root.text = "x"),
    // @ts-expect-error 外からは、折りたたみを書き換えられない
    () => (ed.selected.collapsed = true),
    // @ts-expect-error 外からは、子を足せない
    () => ed.root.children.push(find("a11")),
    // @ts-expect-error 外からは、親を付け替えられない
    () => (find("a11").parent = ed.root),
    // @ts-expect-error 選んでいるノードの並びも、書き換えられない
    () => ed.picked.push(1),
  ];
  // 動かさない（型検査で止まることだけを見る）
  assert.equal(writes.length, 5);
  assert.equal(ed.text(), SAMPLE);
});

// ------------------------------------------------------------------ 知らせは 1 回

test("木を変える命令は、1 つにつき 1 回だけ知らせる", () => {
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

// ------------------------------------------------------------------ 入力中の欄の片付け

test("入力中の欄は、表のとおりに片付ける（確定する・捨てる・そのまま）", () => {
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
  // 入力を終えたあとは、片付ける物が無い
  const calls: boolean[] = [];
  const input: PendingInput = { id: ed.root.id, finish: (commit) => calls.push(commit) };
  ed.beginInput(input);
  ed.endInput(input);
  ed.settleInput("delete");
  assert.deepEqual(calls, []);
});

test("命令は、最初に入力中の欄を片付けてから、木を変える", () => {
  const { ed, find, sel } = setup();
  // 画面の側の入力欄のまね: a11 を「直した」に書き換えている途中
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
  // 確定と命令は、別々に元へ戻せる
  ed.undo();
  assert.equal(ed.text(), SAMPLE.replace("- a11", "- 直した"));
  ed.undo();
  assert.equal(ed.text(), SAMPLE);

  // 読み込みは、入力を捨てる
  log = begin(find("a11").id, "- a11", "- 捨てる");
  ed.load(SAMPLE, "Memo", { reset: false });
  assert.deepEqual(log, ["discard"]);
  assert.equal(ed.text(), SAMPLE);

  // 動かす命令は、入力に触らない
  log = begin(find("a11").id, "- a11", "- そのまま");
  ed.reorder(find("a12"), -1);
  assert.deepEqual(log, []);

  // 下書きを空のまま確定して消えたときは、アイコンの命令は何もしない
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

// ------------------------------------------------------------------ 既定の字下げ（設定）

test("既定の字下げ: 入れ子の無いノートでは設定の値で書く。開いたまま設定を変えると、次に足す行から効く", () => {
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
  // 何も渡さなければタブ
  ed.load("- a\n- b\n", "Memo", { reset: true });
  add("a", "- 子");
  assert.equal(ed.text(), "- a\n\t- 子\n- b\n");
  // 元に戻すと、入れ子が無くなる。設定を変えてから足すと、その値で書く
  ed.undo();
  assert.equal(ed.text(), "- a\n- b\n");
  ed.setDefaultIndent("space4");
  add("a", "- 子");
  assert.equal(ed.text(), "- a\n    - 子\n- b\n");
  // 入れ子のあるノートでは、設定を変えても、ノートの字下げのまま
  ed.setDefaultIndent("space2");
  add("b", "- 孫");
  assert.equal(ed.text(), "- a\n    - 子\n- b\n    - 孫\n");
  // 設定は、外で書き換えられたファイルの読み直しと、別のノートの読み込みにも引き継ぐ
  ed.load("- x\n", "Memo", { reset: false });
  add("x", "- y");
  assert.equal(ed.text(), "- x\n  - y\n");
  ed.load("- p\n", "Other", { reset: true });
  add("p", "- q");
  assert.equal(ed.text(), "- p\n  - q\n");
});

console.log(`editor: ${passed} tests passed`);

test("置いた場所に合わせて種類が変わると、変わり方ごとの数を知らせる。本人が書き直したノードは数えない", () => {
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
  // 見出しを項目の子に動かすと、バレットになる
  assert.equal(ed.move(find("A1"), find("x"), "child"), "moved");
  assert.deepEqual(last().converted, [{ from: "heading", to: "bullet", count: 1 }]);
  assert.equal(last().rulesMoved, 0);
  // 文を 2 つまとめて項目の子に動かすと、2 個と数える
  assert.ok(ed.moveAll([find("文 1"), find("文 2")], find("y"), "child"));
  assert.deepEqual(last().converted, [{ from: "text", to: "bullet", count: 2 }]);
  // 種類が変わらない移動、元に戻す、やり直すは、知らせない
  assert.equal(ed.move(find("y"), find("x"), "before"), "moved");
  assert.deepEqual(last().converted, []);
  ed.undo();
  ed.undo();
  assert.deepEqual(last().converted, []);
  ed.redo();
  assert.deepEqual(last().converted, []);
  // 本人が行を書き直して変えた種類は、数えない
  const x = find("x");
  ed.finishLine(x.id, { shown: "- x", text: "1. x", commit: true, explicit: true });
  assert.equal(find("x").kind, "ordered");
  assert.deepEqual(last().converted, []);

  // 区切り線: 見出しの中に置いた線は、置いたとおりの場所に残り、知らせない
  ed.load("# A\n\na\n\n---\n\n# B\n\nb\n", "t", { reset: true });
  assert.equal(ed.move(find("---"), find("B"), "child"), "moved");
  assert.equal(last().rulesMoved, 0);
  assert.equal(find("---").parent, find("B"));
  // 見出しの後ろ（見出しどうしの間）に置いた線は、すぐ前の見出しの中に入り、そう知らせる
  assert.equal(ed.move(find("---"), find("A"), "after"), "moved");
  assert.equal(last().rulesMoved, 1);
  assert.equal(find("---").parent, find("A"));
  assert.equal(ed.move(find("---"), find("a"), "before"), "moved");
  assert.equal(last().rulesMoved, 0);
  assert.equal(ed.move(find("---"), find("B"), "after"), "moved");
  assert.deepEqual([last().rulesMoved, last().othersMoved], [1, 0]);
  assert.equal(find("---").parent, find("B"));
  // たたんだ見出しの後ろに置いた線は、その見出しの中に入る。隠れないように、見出しを開く
  assert.equal(ed.move(find("---"), find("a"), "before"), "moved");
  ed.toggleFold(find("B"));
  assert.equal(find("B").collapsed, true);
  assert.equal(ed.move(find("---"), find("B"), "after"), "moved");
  assert.deepEqual([find("---").parent, find("B").collapsed, last().folds], [find("B"), false, true]);
  // 線を動かしても、ほかのノードはつられて動かない（離れた線と、その後ろの項目は、そのまま）
  ed.load("# 見た目\n\n## 並べる物\n\n1. 一番目\n\n## ドラッグ\n\n---\n\n- 動かすノード\n\n---\n\n- 落とす先のノード\n  - aaaa\n", "t", { reset: true });
  assert.equal(ed.move(find("---"), find("ドラッグ"), "before"), "moved");
  assert.deepEqual([last().rulesMoved, last().othersMoved, last().converted], [1, 0, []]);
  assert.equal(find("---").parent, find("並べる物"));
  assert.equal(find("動かすノード").parent, find("ドラッグ"));
  assert.equal(find("落とす先のノード").parent, find("ドラッグ"));
  assert.equal(find("ドラッグ").children.filter((c) => c.kind === "rule").length, 1);
});
