// Unit tests for the rules of the pointer (src/ui/rules/pointer.ts), for the mouse and for touch.
// The expected results are the table of what the code did before the rules were taken out of the event handlers ("今の動き（確かめた表）"
// in the design of the change restructure-4-pointer), row by row.
import { strict as assert } from "node:assert";
import {
  NodePlace, POINTERS, PointerKind, ReleaseStep, menuSelects, onFirstMove, onHold, onMenuRequest, onNodePress, onPress, onRelease, carriesOn, pointerKind,
} from "../src/ui/rules/pointer";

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

const BOTH: PointerKind[] = ["mouse", "touch"];
const PLACES: NodePlace[] = ["node", "fold", "check", "media"];
const [LEFT, MIDDLE, RIGHT, BACK, FORWARD] = [0, 1, 2, 3, 4];

// ------------------------------------------------------------------ The kind of pointer

test("A finger and a pen are touch only where the device follows the rules of touch; a mouse never is", () => {
  assert.deepEqual(["mouse", "touch", "pen"].map((type) => pointerKind(type, true)), ["mouse", "touch", "touch"]);
  assert.deepEqual(["mouse", "touch", "pen"].map((type) => pointerKind(type, false)), ["mouse", "mouse", "mouse"]);
});

// ------------------------------------------------------------------ Press (the same for both kinds)

test("Back and forward are left to Obsidian, and blocked while presenting, wherever they are pressed", () => {
  for (const button of [BACK, FORWARD]) {
    for (const place of ["field", "node", "background"] as const) {
      assert.equal(onPress({ button, place, presenting: false }), "pass");
      assert.equal(onPress({ button, place, presenting: true }), "block");
    }
  }
});

test("The right button and a press on the input field do nothing", () => {
  for (const presenting of [false, true]) {
    for (const place of ["field", "node", "background"] as const) assert.equal(onPress({ button: RIGHT, place, presenting }), "nothing");
    for (const button of [LEFT, MIDDLE]) assert.equal(onPress({ button, place: "field", presenting }), "nothing");
  }
});

test("The left button on a node presses it; on the background, and with another button on a node too, the view is dragged", () => {
  for (const presenting of [false, true]) {
    assert.equal(onPress({ button: LEFT, place: "node", presenting }), "node");
    assert.equal(onPress({ button: LEFT, place: "background", presenting }), "pan");
    assert.equal(onPress({ button: MIDDLE, place: "node", presenting }), "pan");
    assert.equal(onPress({ button: MIDDLE, place: "background", presenting }), "pan");
  }
});

// ------------------------------------------------------------------ Press on a node

type Pressed = Parameters<typeof onNodePress>[0];
const pressed = (pointer: PointerKind, more: Partial<Pressed> = {}) =>
  onNodePress({ pointer, place: "node", onLink: false, shift: false, ctrl: false, presenting: false, root: false, group: false, ...more });

test("Shift selects the range and Ctrl adds or removes one, for both kinds, also on one of several and on the root; Shift goes first", () => {
  for (const pointer of BOTH) {
    for (const more of [{}, { group: true }, { root: true }, { place: "fold" }, { place: "check" }, { place: "media" }] satisfies Partial<Pressed>[]) {
      assert.deepEqual(pressed(pointer, { shift: true, ...more }), { do: "pickRange" });
      assert.deepEqual(pressed(pointer, { ctrl: true, ...more }), { do: "togglePick" });
      assert.deepEqual(pressed(pointer, { shift: true, ctrl: true, ...more }), { do: "pickRange" });
    }
  }
});

test("On a link and while presenting, Shift and Ctrl change nothing", () => {
  for (const pointer of BOTH) {
    for (const more of [{ onLink: true }, { presenting: true }]) {
      for (const keys of [{ shift: true }, { ctrl: true }]) assert.deepEqual(pressed(pointer, { ...more, ...keys }), pressed(pointer, more));
    }
  }
});

test("The mouse selects a node at once, touch does not; one of several selected nodes leaves the selection to both", () => {
  const selects = (pointer: PointerKind, more: Partial<Pressed> = {}) => {
    const answer = pressed(pointer, more);
    return answer.do === "press" && answer.selects;
  };
  for (const place of PLACES) {
    for (const presenting of [false, true]) {
      assert.equal(selects("mouse", { place, presenting }), true);
      assert.equal(selects("touch", { place, presenting }), false);
    }
  }
  for (const pointer of BOTH) assert.equal(selects(pointer, { group: true }), false);
});

test("While presenting, a link and a checkbox count as the plain node, the dot and a thumbnail as themselves", () => {
  for (const pointer of BOTH) {
    const counts = (more: Partial<Pressed>) => {
      const answer = pressed(pointer, more);
      return answer.do === "press" && [answer.place, answer.onLink];
    };
    for (const place of PLACES) assert.deepEqual(counts({ place, onLink: true }), [place, true]);
    assert.deepEqual(PLACES.map((place) => counts({ place, onLink: true, presenting: true })), [["node", false], ["fold", false], ["node", false], ["media", false]]);
  }
});

test("A press tells what a hold will do, by the rule of the hold", () => {
  const hold = (pointer: PointerKind, more: Partial<Pressed> = {}) => {
    const answer = pressed(pointer, more);
    return answer.do === "press" && answer.hold;
  };
  assert.deepEqual([hold("mouse"), hold("touch")], ["edit", "lift"]);
  assert.deepEqual([hold("mouse", { onLink: true }), hold("touch", { onLink: true })], ["edit", "lift"]);
  assert.deepEqual([hold("mouse", { root: true }), hold("touch", { root: true })], ["nothing", "lift"]);
  // A checkbox counts as the node while presenting, but then nothing is held
  for (const pointer of BOTH) for (const place of PLACES) assert.equal(hold(pointer, { place, presenting: true }), "nothing");
});

// ------------------------------------------------------------------ Hold

test("Held for half a second: the mouse edits, touch lifts; on a thumbnail too, and not on the dot or the checkbox", () => {
  const held = (pointer: PointerKind) => PLACES.map((place) => onHold({ pointer, place, root: false, presenting: false }));
  assert.deepEqual(held("mouse"), ["edit", "nothing", "nothing", "edit"]);
  assert.deepEqual(held("touch"), ["lift", "nothing", "nothing", "lift"]);
});

test("Held on the root: the mouse does nothing, touch lifts it. While presenting neither does anything", () => {
  assert.equal(onHold({ pointer: "mouse", place: "node", root: true, presenting: false }), "nothing");
  assert.equal(onHold({ pointer: "touch", place: "node", root: true, presenting: false }), "lift");
  for (const pointer of BOTH) for (const root of [false, true]) assert.equal(onHold({ pointer, place: "node", root, presenting: true }), "nothing");
});

// ------------------------------------------------------------------ First move

type Moved = Parameters<typeof onFirstMove>[0];
const moved = (pointer: PointerKind, more: Partial<Moved> = {}) =>
  onFirstMove({ pointer, onLink: false, root: false, presenting: false, lifted: false, ...more });

test("Moved from a node: the mouse carries it; touch pans, and carries it once it has been lifted", () => {
  assert.equal(moved("mouse"), "carry");
  assert.equal(moved("touch"), "pan");
  assert.equal(moved("touch", { lifted: true }), "carry");
});

test("Moved from a link: the mouse stops (on the root too); touch goes by the other rules", () => {
  assert.equal(moved("mouse", { onLink: true }), "stop");
  assert.equal(moved("mouse", { onLink: true, root: true }), "stop");
  assert.equal(moved("touch", { onLink: true }), "pan");
  assert.equal(moved("touch", { onLink: true, lifted: true }), "carry");
});

test("Moved from the root, and from any node while presenting: the view pans, lifted or not", () => {
  for (const pointer of BOTH) {
    for (const lifted of [false, true]) {
      assert.equal(moved(pointer, { root: true, lifted }), "pan");
      assert.equal(moved(pointer, { presenting: true, lifted }), "pan");
    }
  }
});

// ------------------------------------------------------------------ While carrying and panning

test("Carrying: the mouse chooses the place itself; by touch the label does, the view scrolls at an edge and the label goes back", () => {
  assert.deepEqual(POINTERS.mouse, { dropBy: "pointer", scrollsAtEdge: false, labelReturns: false });
  assert.deepEqual(POINTERS.touch, { dropBy: "label", scrollsAtEdge: true, labelReturns: true });
});

test("Momentum: only a finger carries the view on, and only where the device follows the rules of touch; never a pen or the mouse", () => {
  assert.deepEqual(["mouse", "touch", "pen"].map((type) => carriesOn(type, true)), [false, true, false]);
  assert.deepEqual(["mouse", "touch", "pen"].map((type) => carriesOn(type, false)), [false, false, false]);
});

// ------------------------------------------------------------------ Release

type Released = Parameters<typeof onRelease>[0];
const released = (pointer: PointerKind, more: Partial<Released> = {}): ReleaseStep[] =>
  onRelease({
    pointer, button: LEFT, place: "node", onLink: false, wasSelected: false, group: false, hasChildren: false, tall: false, presenting: false, root: false, lifted: false, ...more,
  });

test("Released on a selected node without children: the mouse edits, a finger does nothing but select", () => {
  assert.deepEqual(released("mouse", { wasSelected: true }), ["edit"]);
  assert.deepEqual(released("touch", { wasSelected: true }), ["select"]);
});

test("Released on a selected node with children (the root too): both toggle the fold", () => {
  for (const root of [false, true]) {
    assert.deepEqual(released("mouse", { wasSelected: true, hasChildren: true, root }), ["toggleFold"]);
    assert.deepEqual(released("touch", { wasSelected: true, hasChildren: true, root }), ["select", "toggleFold"]);
  }
});

test("Released on selected tall code, a quote or a table: while presenting both toggle it, otherwise as any node without children", () => {
  assert.deepEqual(released("mouse", { wasSelected: true, tall: true, presenting: true }), ["toggleFold"]);
  assert.deepEqual(released("touch", { wasSelected: true, tall: true, presenting: true }), ["select", "toggleFold"]);
  assert.deepEqual(released("mouse", { wasSelected: true, tall: true }), ["edit"]);
  assert.deepEqual(released("touch", { wasSelected: true, tall: true }), ["select"]);
  // Not tall: nothing to toggle (the editor refuses to edit while presenting)
  assert.deepEqual(released("mouse", { wasSelected: true, presenting: true }), ["edit"]);
  assert.deepEqual(released("touch", { wasSelected: true, presenting: true }), ["select"]);
  // Not selected yet, or one of several: it is only selected
  assert.deepEqual(released("mouse", { tall: true, presenting: true }), []);
  assert.deepEqual(released("touch", { tall: true, presenting: true }), ["select"]);
  for (const pointer of BOTH) assert.deepEqual(released(pointer, { group: true, tall: true, presenting: true }), ["select"]);
});

test("Released on the selected root without children: neither edits", () => {
  assert.deepEqual(released("mouse", { wasSelected: true, root: true }), []);
  assert.deepEqual(released("touch", { wasSelected: true, root: true }), ["select"]);
});

test("Released on a node that was not selected, or on a link: the mouse has selected it already, touch selects it now", () => {
  for (const hasChildren of [false, true]) {
    for (const more of [{}, { onLink: true }, { onLink: true, wasSelected: true }]) {
      assert.deepEqual(released("mouse", { hasChildren, ...more }), []);
      assert.deepEqual(released("touch", { hasChildren, ...more }), ["select"]);
    }
  }
});

test("Released on a thumbnail, the checkbox or the dot: what it is for, selected before or not", () => {
  const does = { media: "openViewer", check: "toggleCheck", fold: "toggleFold" } as const;
  for (const place of ["media", "check", "fold"] as const) {
    for (const wasSelected of [false, true]) {
      for (const onLink of [false, true]) {
        assert.deepEqual(released("mouse", { place, wasSelected, onLink, hasChildren: true }), [does[place]]);
        assert.deepEqual(released("touch", { place, wasSelected, onLink, hasChildren: true }), ["select", does[place]]);
      }
    }
  }
});

test("Released on one of several selected nodes: it becomes the only one, and neither folds nor edits; the buttons on it still work", () => {
  for (const pointer of BOTH) {
    assert.deepEqual(released(pointer, { group: true }), ["select"]);
    assert.deepEqual(released(pointer, { group: true, hasChildren: true }), ["select"]);
    assert.deepEqual(released(pointer, { group: true, place: "fold", hasChildren: true }), ["select", "toggleFold"]);
    assert.deepEqual(released(pointer, { group: true, place: "check" }), ["select", "toggleCheck"]);
    assert.deepEqual(released(pointer, { group: true, place: "media" }), ["select", "openViewer"]);
  }
});

test("Released after having been lifted: the menu of that node, and nothing else", () => {
  for (const more of [{}, { wasSelected: true, hasChildren: true }, { group: true }, { onLink: true }, { place: "media" }, { root: true }] satisfies Partial<Released>[]) {
    assert.deepEqual(released("touch", { lifted: true, ...more }), ["openNodeMenu"]);
  }
});

test("Released with another button than the left one: nothing", () => {
  for (const pointer of BOTH) {
    for (const button of [MIDDLE, RIGHT]) assert.deepEqual(released(pointer, { button, wasSelected: true, hasChildren: true, group: false }), []);
  }
});

// ------------------------------------------------------------------ A request for a menu

type Asked = Parameters<typeof onMenuRequest>[0];
const asked = (pointer: PointerKind, more: Partial<Asked> = {}) =>
  onMenuRequest({ pointer, button: pointer === "mouse" ? RIGHT : LEFT, place: "node", presenting: false, held: false, ...more });

test("While presenting no menu opens", () => {
  for (const pointer of BOTH) {
    for (const button of [LEFT, RIGHT]) {
      for (const place of ["field", "node", "background"] as const) assert.deepEqual(asked(pointer, { button, place, presenting: true }), { menu: "none" });
    }
  }
});

test("On a node its menu, on the background the menu of the map; by touch the press ends there", () => {
  assert.deepEqual(asked("mouse"), { menu: "node", endsPress: false });
  assert.deepEqual(asked("mouse", { place: "background" }), { menu: "map", endsPress: false });
  for (const button of [LEFT, RIGHT]) {
    assert.deepEqual(asked("touch", { button }), { menu: "node", endsPress: true });
    assert.deepEqual(asked("touch", { button, place: "background" }), { menu: "map", endsPress: true });
  }
});

test("On the input field the menu of the text, at the pointer for the right button and below the field otherwise", () => {
  for (const pointer of BOTH) {
    assert.deepEqual(asked(pointer, { place: "field", button: RIGHT }), { menu: "text", at: "pointer" });
    assert.deepEqual(asked(pointer, { place: "field", button: LEFT }), { menu: "text", at: "belowField" });
  }
});

test("Without a button and without a finger it is a key: the menu of the selected node, wherever it is reported", () => {
  for (const place of ["node", "background"] as const) assert.deepEqual(asked("mouse", { button: LEFT, place }), { menu: "selectedNode" });
});

test("While a node is lifted or carried: by touch no menu opens (it waits for the release), the mouse goes by the other rules", () => {
  for (const place of ["field", "node", "background"] as const) assert.deepEqual(asked("touch", { place, held: true }), { menu: "none" });
  assert.deepEqual(asked("mouse", { held: true }), asked("mouse"));
});

test("The menu of one of several selected nodes leaves the selection, that of another node selects it", () => {
  assert.equal(menuSelects({ group: true }), false);
  assert.equal(menuSelects({ group: false }), true);
});

console.log(`pointer: ${passed} tests passed`);
