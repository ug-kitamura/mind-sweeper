const ja = {
  untitled: "（無題）",
  noChildren: "コード・引用・表のノードには子を足せません。",
  cannotPlace: "コード・引用・表は、見出しより後ろには置けません。",
  openAsMindmap: "マインドマップとして開く",
  openAsMarkdown: "Markdown として開く",
  toggleView: "マインドマップと Markdown を切り替える",
  fit: "全体を表示",
  expandAll: "すべて展開",
  collapseAll: "すべて折りたたむ",
  addChild: "子ノードを追加",
  addSibling: "兄弟ノードを追加",
  edit: "編集",
  fold: "折りたたむ",
  unfold: "展開する",
  remove: "削除",
  undo: "元に戻す",
  redo: "やり直す",
  renameExists: "同じ名前のファイルがすでにあります。",
  renameInvalid: "ファイル名に使えない文字が含まれています。",
  settingWidth: "ノードの最大幅 (px)",
  settingWidthDesc: "これより長い文字はノード内で折り返します。",
  settingBodyHeight: "コード・引用・表の最大表示高さ (px)",
  settingBodyHeightDesc: "これより長いコード・引用・表は途中まで表示します。0 にすると常に全体を表示します。",
  settingAnimate: "アニメーション",
  settingAnimateDesc: "ノードの追加や折りたたみのときに位置の変化をなめらかに表示します。",
};

export type StringKey = keyof typeof ja;

const en: Record<StringKey, string> = {
  untitled: "(untitled)",
  noChildren: "Code, quote and table nodes cannot have children.",
  cannotPlace: "Code, quote and table nodes cannot be placed after a heading.",
  openAsMindmap: "Open as mind map",
  openAsMarkdown: "Open as Markdown",
  toggleView: "Toggle between mind map and Markdown",
  fit: "Fit to view",
  expandAll: "Expand all",
  collapseAll: "Collapse all",
  addChild: "Add child node",
  addSibling: "Add sibling node",
  edit: "Edit",
  fold: "Fold",
  unfold: "Unfold",
  remove: "Delete",
  undo: "Undo",
  redo: "Redo",
  renameExists: "A file with that name already exists.",
  renameInvalid: "The name contains characters that cannot be used in a file name.",
  settingWidth: "Maximum node width (px)",
  settingWidthDesc: "Longer text wraps inside the node.",
  settingBodyHeight: "Maximum height of code, quotes and tables (px)",
  settingBodyHeightDesc: "Longer code, quotes and tables are cut off. Set 0 to always show them in full.",
  settingAnimate: "Animation",
  settingAnimateDesc: "Animate node positions when adding or folding nodes.",
};

export function translator(language: string): (key: StringKey) => string {
  const table = language.toLowerCase().startsWith("ja") ? ja : en;
  return (key) => table[key];
}
