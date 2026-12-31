/**
 * A table of how to settle the open input field before a command or a screen action.
 * commit commits and proceeds, discard throws it away and proceeds, keep leaves it alone.
 * Settling happens in one place, `Editor.settleInput`, and commands ask for it by the names written here.
 */
export type InputRule = "commit" | "discard" | "keep";

export const INPUT_RULES = {
  // Commands that change the tree
  addChild: "commit",
  addSibling: "commit",
  delete: "commit",
  cut: "commit",
  paste: "commit",
  toggleFormat: "commit",
  toggleIcon: "commit",
  toggleCheck: "commit",
  undo: "commit",
  redo: "commit",
  // Commands that do not arrive during input (keys go to the input field, and a drag has already committed on press)
  move: "keep",
  reorder: "keep",
  // Committing the input itself (called after settling)
  finishLine: "keep",
  finishBlock: "keep",
  // Selection and folding
  select: "keep",
  toggleFold: "commit",
  foldAll: "commit",
  // Commit the input of another node, then start editing
  edit: "commit",
  // Loading and modes
  load: "discard",
  present: "commit",
  close: "commit",
  leaveForNote: "commit",
  // Screen-only actions
  showWholeBlock: "commit",
  openViewer: "commit",
  exportImage: "commit",
  openSearch: "commit",
  openHelp: "commit",
  search: "commit",
  showPlace: "commit",
  pressNode: "commit",
  pressCanvas: "commit",
  nodeMenu: "commit",
  mapMenu: "commit",
} as const satisfies Record<string, InputRule>;

export type ActionName = keyof typeof INPUT_RULES;
