/**
 * 命令や画面の動きの前に、入力中の欄をどう片付けるかの表。
 * commit は確定してから進む、discard は捨ててから進む、keep は触らない。
 * 片付けは `Editor.settleInput` の 1 か所で行い、命令はここに書いた名前で頼む。
 */
export type InputRule = "commit" | "discard" | "keep";

export const INPUT_RULES = {
  // 木を変える命令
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
  // 入力中には届かない命令（キーは入力欄が受け、ドラッグは押した時点で確定している）
  move: "keep",
  reorder: "keep",
  // 入力の確定そのもの（片付けたあとに呼ばれる）
  finishLine: "keep",
  finishBlock: "keep",
  // 選択と折りたたみ
  select: "keep",
  toggleFold: "commit",
  foldAll: "commit",
  // ほかのノードの入力を確定してから、編集に入る
  edit: "commit",
  // 読み込みとモード
  load: "discard",
  present: "commit",
  close: "commit",
  // 画面だけの動き
  showWholeBlock: "commit",
  openViewer: "commit",
  exportImage: "commit",
  openSearch: "commit",
  openHelp: "commit",
  search: "commit",
  pressNode: "commit",
  pressCanvas: "commit",
  nodeMenu: "commit",
} as const satisfies Record<string, InputRule>;

export type ActionName = keyof typeof INPUT_RULES;
