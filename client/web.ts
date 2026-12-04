import { Platform } from "react-native";

type Rect = { left: number; top: number; right: number; bottom: number };
type WebElement = {
  getBoundingClientRect(): Rect;
  addEventListener(type: string, listener: (event: WebEvent) => void): void;
  removeEventListener(type: string, listener: (event: WebEvent) => void): void;
};
type WebEvent = {
  clientX: number;
  clientY: number;
  key: string;
  shiftKey: boolean;
  composedPath(): unknown[];
  preventDefault(): void;
  stopPropagation(): void;
};
declare const HTMLElement: { new (): WebElement };
declare const document: {
  addEventListener(type: string, listener: (event: WebEvent) => void, capture: boolean): void;
  removeEventListener(type: string, listener: (event: WebEvent) => void, capture: boolean): void;
};

export const MENU_WIDTH = 172;
export const MENU_HEIGHT = 66;
export type MenuPosition = { left: number; top: number };

export function bindContextMenu(row: unknown, container: () => unknown, open: (position: MenuPosition) => void) {
  if (Platform.OS !== "web" || typeof HTMLElement === "undefined" || !(row instanceof HTMLElement)) return;
  function show(clientX: number, clientY: number) {
    const root = container();
    if (!(root instanceof HTMLElement)) return;
    const bounds = root.getBoundingClientRect();
    open({
      left: Math.max(0, Math.min(clientX - bounds.left, bounds.right - bounds.left - MENU_WIDTH)),
      top: Math.max(0, Math.min(clientY - bounds.top, bounds.bottom - bounds.top - MENU_HEIGHT)),
    });
  }
  const context = (event: WebEvent) => {
    event.preventDefault();
    event.stopPropagation();
    show(event.clientX, event.clientY);
  };
  const keyboard = (event: WebEvent) => {
    if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
    event.preventDefault();
    event.stopPropagation();
    const bounds = row.getBoundingClientRect();
    show(bounds.left, bounds.bottom);
  };
  row.addEventListener("contextmenu", context);
  row.addEventListener("keydown", keyboard);
  return () => {
    row.removeEventListener("contextmenu", context);
    row.removeEventListener("keydown", keyboard);
  };
}

export function bindMenuDismiss(menu: unknown, dismiss: () => void) {
  if (Platform.OS !== "web" || typeof document === "undefined") return;
  const pointer = (event: WebEvent) => {
    if (!event.composedPath().includes(menu)) dismiss();
  };
  const keyboard = (event: WebEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    dismiss();
  };
  document.addEventListener("pointerdown", pointer, true);
  document.addEventListener("keydown", keyboard, true);
  return () => {
    document.removeEventListener("pointerdown", pointer, true);
    document.removeEventListener("keydown", keyboard, true);
  };
}

function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined;
}

// The web pane can focus a particular file in Changes. The public layout API opens the Changes tab without a path.
export function openFromWebPane({ anchor, workspaceId, serverId, path, line, kind }: {
  anchor: unknown;
  workspaceId: string;
  serverId: string;
  path: string;
  line: number;
  kind: "file" | "diff";
}): boolean {
  if (Platform.OS !== "web" || typeof HTMLElement === "undefined" || !(anchor instanceof HTMLElement)) return false;
  const key = Object.keys(anchor).find((name) => name.startsWith("__reactFiber$"));
  if (!key) return false;
  for (let owner = field(anchor, key); owner; owner = field(owner, "return")) {
    const pane = field(field(owner, "memoizedProps"), "value");
    if (field(pane, "workspaceId") !== workspaceId || field(pane, "serverId") !== serverId) continue;
    const open = field(pane, "openPreferredTarget");
    if (typeof open !== "function") continue;
    if (kind === "file") open({ kind: "file", path, lineStart: line, lineEnd: line }, "explorerFiles");
    else open({ kind: "working_diff", focusPath: path, focusRequestId: Date.now() }, "diffs");
    return true;
  }
  return false;
}
