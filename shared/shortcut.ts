export const DEFAULT_SHORTCUT = "Mod+Shift+F";

const modifierNames = new Map([
  ["mod", "mod"],
  ["ctrl", "ctrl"],
  ["control", "ctrl"],
  ["cmd", "meta"],
  ["command", "meta"],
  ["meta", "meta"],
  ["alt", "alt"],
  ["option", "alt"],
  ["shift", "shift"],
]);
const functionKey = /^f(?:[1-9]|1\d|2[0-4])$/;

export function parseShortcut(text: string) {
  const parts = text.toLowerCase().split("+").map((part) => part.trim());
  const key = parts.pop();
  if (!key || (!/^[a-z0-9]$/.test(key) && !functionKey.test(key))) return null;
  const modifiers = new Set<string>();
  for (const part of parts) {
    const modifier = modifierNames.get(part);
    if (!modifier || modifiers.has(modifier)) return null;
    modifiers.add(modifier);
  }
  if (!functionKey.test(key) && !["mod", "ctrl", "meta", "alt"].some((modifier) => modifiers.has(modifier))) return null;
  return { key, modifiers };
}

export type Shortcut = NonNullable<ReturnType<typeof parseShortcut>>;

export interface ShortcutEvent {
  key: string;
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  isComposing: boolean;
  keyCode?: number;
  getModifierState?(modifier: string): boolean;
}

export function matchesShortcut(shortcut: Shortcut, event: ShortcutEvent, mac: boolean) {
  if (event.isComposing || event.keyCode === 229 || event.getModifierState?.("AltGraph")) return false;
  const { key, modifiers } = shortcut;
  const mod = modifiers.has("mod");
  if (event.ctrlKey !== (modifiers.has("ctrl") || (mod && !mac))) return false;
  if (event.metaKey !== (modifiers.has("meta") || (mod && mac))) return false;
  if (event.altKey !== modifiers.has("alt") || event.shiftKey !== modifiers.has("shift")) return false;

  const actual = event.key.toLowerCase();
  if (actual === key) return true;
  if (!event.altKey && /^[a-z0-9]$/.test(actual)) return false;
  return event.code.toLowerCase() === (/^\d$/.test(key) ? `digit${key}` : `key${key}`);
}

export function workspaceFromPath(path: string) {
  const match = /^\/h\/([^/]+)\/workspace\/([^/]+)\/?$/.exec(path);
  if (!match) return null;
  try {
    const hostId = decodeURIComponent(match[1]);
    const workspaceId = decodeURIComponent(match[2]);
    if (!hostId || !workspaceId || /[/\\?#\x00-\x1f\x7f]/.test(hostId + workspaceId)) return null;
    return { hostId, workspaceId };
  } catch {
    return null;
  }
}
