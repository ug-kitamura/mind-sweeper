import { App, TFile, prepareFuzzySearch } from "obsidian";
import type { LinkSuggestion } from "../ui/ports";
import { folderOfFile } from "./vault-paths";

/** 一度に出す候補の数。 */
const LIMIT = 20;

/**
 * 「[[」の候補。ノートの名前を、打った文字に合う順に返す。何も打っていなければ、最近開いた順。
 * source は、今のノートのパス（候補から外し、リンクの書き方を決めるのに使う）。
 */
export function suggestLinks(app: App, source: string, query: string): LinkSuggestion[] {
  const files = app.vault.getMarkdownFiles();
  let hits: TFile[];
  const text = query.trim();
  if (!text) {
    const recent = app.workspace.getLastOpenFiles();
    const order = new Map(recent.map((path, i) => [path, i]));
    hits = files
      .filter((f) => f.path !== source)
      .sort((a, b) => (order.get(a.path) ?? Infinity) - (order.get(b.path) ?? Infinity) || b.stat.mtime - a.stat.mtime)
      .slice(0, LIMIT);
  } else {
    const search = prepareFuzzySearch(text);
    // フォルダを含めて打ったとき（「/」がある）は、パス全体と比べる
    const byPath = text.includes("/");
    const scored: { file: TFile; score: number }[] = [];
    for (const file of files) {
      const hit = search(byPath ? file.path : file.basename);
      if (hit) scored.push({ file, score: hit.score });
    }
    hits = scored
      .sort((a, b) => b.score - a.score || a.file.basename.length - b.file.basename.length)
      .slice(0, LIMIT)
      .map((s) => s.file);
  }
  return hits.map((file) => ({
    title: file.basename,
    note: folderOfFile(file),
    // リンクの書き方（[[名前]] か [名前](パス)）は、Obsidian の設定に従う
    insert: app.fileManager.generateMarkdownLink(file, source),
  }));
}
