import { Platform } from "obsidian";

/**
 * Takes the APIs available only on desktop (Electron), typed for just the parts used.
 * Returns null on mobile and wherever they cannot be obtained. On null the caller takes another route (the vault API, for example).
 */

/** Just the parts of the Electron window that are used. */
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

/** Node's require for that window (or the main window if there is none). null if unavailable. */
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

/** The Electron window of that window (popouts too). Used to toggle fullscreen. */
export function desktopWindow(win: Window | null): DesktopWindow | null {
  if (!Platform.isDesktopApp) return null;
  const own = (win as { electronWindow?: DesktopWindow } | null)?.electronWindow;
  const target = own ?? electronRemote(win)?.getCurrentWindow?.();
  return typeof target?.setFullScreen === "function" ? target : null;
}

/**
 * A function that shows a save dialog and writes the file to the chosen place. null where it cannot be used.
 * The returned function returns where it wrote. null when cancelled.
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

/** The original location on the computer of a dropped file. An empty string if unknown. */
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
    /** On desktop Obsidian, Electron provides Node's require. */
    require?: NodeRequire;
  }
}
