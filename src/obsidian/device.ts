import { Platform } from "obsidian";
import type { Device } from "../ui/rules/device";

// What Obsidian says about where it runs. The only file that reads `Platform` (`npm run check:structure`). What differs between the
// devices is in the table `DEVICES` (ui/rules/device.ts). The answers are read on every call, not kept.

/** The kind of device. */
export function currentDevice(): Device {
  return Platform.isPhone ? "phone" : Platform.isMobile ? "tablet" : "desktop";
}

/** Whether keys are written the Mac way (⌘ instead of Ctrl). */
export function isMac(): boolean {
  return Platform.isMacOS;
}

/** Whether Electron and Node can be used (the desktop app). */
export function hasElectron(): boolean {
  return Platform.isDesktopApp;
}
