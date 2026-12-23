import { Platform } from "obsidian";

/**
 * デスクトップ（Electron）でだけ使える API を、使う分だけ型を付けて取り出す。
 * モバイルや、取り出せない環境では null を返す。呼ぶ側は、null なら別の道（保管庫の API など）を使う。
 */

/** Electron のウィンドウのうち、使う分だけ。 */
export interface DesktopWindow {
  isFullScreen?(): boolean;
  setFullScreen(on: boolean): void;
}

export interface SaveDialogOptions {
  defaultPath: string;
  filters: { name: string; extensions: string[] }[];
}

interface SaveDialogResult {
  canceled: boolean;
  filePath?: string;
}

interface ElectronDialog {
  showSaveDialog(options: SaveDialogOptions): Promise<SaveDialogResult>;
  showSaveDialog(owner: DesktopWindow, options: SaveDialogOptions): Promise<SaveDialogResult>;
}

interface ElectronRemote {
  getCurrentWindow?(): DesktopWindow;
  dialog?: ElectronDialog;
}

interface ElectronModule {
  remote?: ElectronRemote;
  webUtils?: { getPathForFile(file: File): string };
}

interface FsModule {
  promises: { writeFile(path: string, data: Uint8Array): Promise<void> };
}

type NodeRequire = (name: string) => unknown;

/** そのウィンドウ（無ければ、もとのウィンドウ）の Node の require。無ければ null。 */
function nodeRequire(win: Window | null): NodeRequire | null {
  for (const owner of [win, window]) {
    const found = (owner as { require?: unknown } | null)?.require;
    if (typeof found === "function") return found as NodeRequire;
  }
  return null;
}

function electronModule(win: Window | null): ElectronModule | null {
  if (!Platform.isDesktopApp) return null;
  try {
    return (nodeRequire(win)?.("electron") as ElectronModule | undefined) ?? null;
  } catch {
    return null;
  }
}

function electronRemote(win: Window | null): ElectronRemote | null {
  if (!Platform.isDesktopApp) return null;
  try {
    const require = nodeRequire(win);
    return electronModule(win)?.remote ?? (require?.("@electron/remote") as ElectronRemote | undefined) ?? null;
  } catch {
    return null;
  }
}

/** そのウィンドウ（ポップアウトでも）の Electron のウィンドウ。全画面の切り替えに使う。 */
export function desktopWindow(win: Window | null): DesktopWindow | null {
  if (!Platform.isDesktopApp) return null;
  const own = (win as { electronWindow?: DesktopWindow } | null)?.electronWindow;
  const target = own ?? electronRemote(win)?.getCurrentWindow?.();
  return typeof target?.setFullScreen === "function" ? target : null;
}

/**
 * 保存先を選ぶダイアログを出して、選んだ場所にファイルを書く関数。使えない環境では null。
 * 返した関数は、書いた場所を返す。取り消したときは null。
 */
export function saveWithDialog(): ((options: SaveDialogOptions, bytes: ArrayBuffer) => Promise<string | null>) | null {
  if (!Platform.isDesktopApp) return null;
  try {
    const remote = electronRemote(window);
    const dialog = remote?.dialog;
    const fs = window.require?.("fs") as FsModule | undefined;
    if (typeof dialog?.showSaveDialog !== "function" || typeof fs?.promises?.writeFile !== "function") return null;
    return async (options, bytes) => {
      const owner = remote?.getCurrentWindow?.();
      const result = owner ? await dialog.showSaveDialog(owner, options) : await dialog.showSaveDialog(options);
      if (result.canceled || !result.filePath) return null;
      await fs.promises.writeFile(result.filePath, new Uint8Array(bytes));
      return result.filePath;
    };
  } catch {
    return null;
  }
}

/** 落としたファイルの、PC の上の元の場所。分からなければ空の文字。 */
export function droppedFilePath(file: File): string {
  const legacy = (file as { path?: string }).path;
  if (legacy) return legacy;
  try {
    return electronModule(window)?.webUtils?.getPathForFile(file) || "";
  } catch {
    return "";
  }
}

declare global {
  interface Window {
    /** デスクトップの Obsidian では、Electron が Node の require を置く。 */
    require?: NodeRequire;
  }
}
