// Unit tests for the table of what differs between the devices, and for the help that is put together from it.
// Every value is written out again here, so that a value cannot change by accident: changing the table means changing this too.
import { strict as assert } from "node:assert";
import { DEVICES, type Device, type DeviceProfile } from "../src/ui/rules/device";
import { GESTURE_SECTIONS, HELP_SECTIONS, helpColumns, helpSections } from "../src/ui/rules/help";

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

const EXPECTED: Record<Device, DeviceProfile> = {
  desktop: {
    touch: false,
    stopsSystemDrag: false,
    acceptsDrops: "all",
    mapButtons: [],
    panel: "remembered",
    screenKeyboard: false,
    enterInMultiline: "commit",
    firstFitMin: 0.5,
    header: ["openSearch", "present", "expandAll", "collapseAll", "fit", "openAsMarkdown", "help"],
    headerZoom: true,
    paneMenu: ["undo", "redo", "openAsMarkdown"],
    offersExport: true,
    keepsSwipesOff: false,
    avoidsBottomBar: false,
    help: ["keys"],
    helpName: "helpTitle",
    drawsTextMarks: false,
    rootClasses: [],
    paneClasses: [],
  },
  tablet: {
    touch: true,
    stopsSystemDrag: true,
    acceptsDrops: "vault",
    mapButtons: [
      { className: "mind-sweeper-history", buttonClass: "mind-sweeper-history-button", commands: ["undo", "redo"] },
      { className: "mind-sweeper-edit-buttons", buttonClass: "mind-sweeper-edit-button", commands: ["edit"] },
    ],
    panel: "remembered",
    screenKeyboard: true,
    enterInMultiline: "newline",
    firstFitMin: 0.5,
    header: ["openSearch", "present", "expandAll", "collapseAll", "fit", "openAsMarkdown", "help"],
    headerZoom: true,
    paneMenu: ["undo", "redo", "openAsMarkdown"],
    offersExport: false,
    keepsSwipesOff: true,
    avoidsBottomBar: true,
    help: ["gestures", "keys"],
    helpName: "helpControls",
    drawsTextMarks: true,
    rootClasses: ["mind-sweeper-touch"],
    paneClasses: ["mind-sweeper-mobile"],
  },
  phone: {
    touch: true,
    stopsSystemDrag: true,
    acceptsDrops: "vault",
    mapButtons: [
      { className: "mind-sweeper-history", buttonClass: "mind-sweeper-history-button", commands: ["undo", "redo"] },
      { className: "mind-sweeper-edit-buttons", buttonClass: "mind-sweeper-edit-button", commands: ["edit"] },
    ],
    panel: "whileUsed",
    screenKeyboard: true,
    enterInMultiline: "newline",
    firstFitMin: 1,
    header: ["openSearch", "present", "fit", "openAsMarkdown"],
    headerZoom: false,
    paneMenu: ["undo", "redo", "presentStart", "expandAll", "collapseAll", "openAsMarkdown", "help", "openRightSidebar"],
    offersExport: false,
    keepsSwipesOff: true,
    avoidsBottomBar: true,
    help: ["gestures"],
    helpName: "helpControls",
    drawsTextMarks: true,
    rootClasses: ["mind-sweeper-touch"],
    paneClasses: ["mind-sweeper-phone", "mind-sweeper-mobile"],
  },
};

test("The table holds desktop, a tablet and a phone, and every device has every entry", () => {
  assert.deepEqual(Object.keys(DEVICES).sort(), ["desktop", "phone", "tablet"]);
  const entries = Object.keys(EXPECTED.desktop).sort();
  for (const [device, profile] of Object.entries(DEVICES)) {
    assert.deepEqual(Object.keys(profile).sort(), entries, device);
    for (const [entry, value] of Object.entries(profile)) assert.notEqual(value, undefined, `${device}: ${entry}`);
  }
});

for (const device of ["desktop", "tablet", "phone"] as const) {
  test(`The value of every entry on: ${device}`, () => {
    for (const entry of Object.keys(EXPECTED[device]) as (keyof DeviceProfile)[]) {
      assert.deepEqual(DEVICES[device][entry], EXPECTED[device][entry], `${device}: ${entry}`);
    }
  });
}

test("The help shows the keys on desktop, the finger operations on a phone, and both on a tablet, the finger operations first", () => {
  const keys = ["helpMove", "helpWrite", "helpArrange", "helpSelect", "helpFormat", "helpEditing"];
  const gestures = ["touchView", "touchWrite", "touchMove"];
  const titles = (device: Device) => helpSections(DEVICES[device].help).map((section) => section.title);
  assert.deepEqual(titles("desktop"), keys);
  assert.deepEqual(titles("tablet"), [...gestures, ...keys]);
  assert.deepEqual(titles("phone"), gestures);
  assert.deepEqual(helpSections(DEVICES.tablet.help), [...GESTURE_SECTIONS, ...HELP_SECTIONS]);
});

console.log(`device: ${passed} tests passed`);

test("The help splits its sections into two columns of about the same height, in order: 3 and 3 on desktop, 5 and 4 on a tablet", () => {
  for (const [device, left] of [["desktop", 3], ["tablet", 5], ["phone", 1]] as const) {
    const sections = helpSections(DEVICES[device].help);
    const columns = helpColumns(sections);
    assert.equal(columns[0].length, left, device);
    assert.deepEqual([...columns[0], ...columns[1]], sections, device + ": the order is kept");
  }
  // On a tie the left column gets more, and one section alone stays on the left
  const section = (rows: number) => ({ title: "helpMove" as const, rows: HELP_SECTIONS[0].rows.slice(0, rows) });
  assert.deepEqual(helpColumns([section(2), section(1), section(2)]).map((c) => c.length), [2, 1]);
  assert.deepEqual(helpColumns([section(3)]).map((c) => c.length), [1, 0]);
});
