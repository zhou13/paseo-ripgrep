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

const shortcutModifiers = [
  { key: "ctrl", symbol: "⌃", label: "Ctrl", aria: "Control" },
  { key: "alt", symbol: "⌥", label: "Alt", aria: "Alt" },
  { key: "shift", symbol: "⇧", label: "Shift", aria: "Shift" },
  { key: "meta", symbol: "⌘", label: "Win", aria: "Meta" },
] as const;

function hasModifier(shortcut: Shortcut, key: typeof shortcutModifiers[number]["key"], mac: boolean) {
  return shortcut.modifiers.has(key) || (key === (mac ? "meta" : "ctrl") && shortcut.modifiers.has("mod"));
}

export function describeShortcut(shortcut: Shortcut, mac: boolean) {
  const modifiers = shortcutModifiers.filter(({ key }) => hasModifier(shortcut, key, mac));
  const key = shortcut.key.toUpperCase();
  return {
    label: [...modifiers.map(({ symbol, label }) => mac ? symbol : label), key].join(mac ? "" : "+"),
    aria: [...modifiers.map(({ aria }) => aria), key].join("+"),
  };
}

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
  const { key } = shortcut;
  if (event.ctrlKey !== hasModifier(shortcut, "ctrl", mac)) return false;
  if (event.metaKey !== hasModifier(shortcut, "meta", mac)) return false;
  if (event.altKey !== hasModifier(shortcut, "alt", mac) || event.shiftKey !== hasModifier(shortcut, "shift", mac)) return false;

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
