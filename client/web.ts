import { settingsRpc } from "@getpaseo/plugin";
import type { PluginClientContext } from "@getpaseo/plugin/client";
import { Platform } from "react-native";
import { z } from "zod";
import { preferences } from "../shared/search.ts";
import { DEFAULT_SHORTCUT, describeShortcut, matchesShortcut, parseShortcut, workspaceFromPath, type ShortcutEvent } from "../shared/shortcut.ts";
import type { SearchColors } from "./theme.ts";

type Rect = { left: number; top: number; right: number; bottom: number };
type WebElement = {
  textContent: string | null;
  firstElementChild: WebElement | null;
  parentElement: WebElement | null;
  style: Record<string, string>;
  getBoundingClientRect(): Rect;
  addEventListener(type: string, listener: (event: WebEvent) => void): void;
  removeEventListener(type: string, listener: (event: WebEvent) => void): void;
  matches(selector: string): boolean;
  closest(selector: string): WebElement | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  appendChild(element: WebElement): void;
  remove(): void;
  click(): void;
  focus(options?: { preventScroll: boolean }): void;
};
type WebEvent = ShortcutEvent & {
  type: string;
  clientX: number;
  clientY: number;
  defaultPrevented: boolean;
  repeat: boolean;
  composedPath(): unknown[];
  preventDefault(): void;
  stopPropagation(): void;
  stopImmediatePropagation(): void;
};
type WebStyleElement = WebElement & {
  sheet: { cssRules: ArrayLike<{ style?: { setProperty(name: string, value: string): void } }> } | null;
};
declare const HTMLElement: { new (): WebElement };
declare const Document: { prototype: object };
declare const document: {
  body: WebElement;
  head: WebElement;
  activeElement: WebElement | null;
  visibilityState: string;
  createElement(tag: "style"): WebStyleElement;
  createElement(tag: string): WebElement;
  querySelectorAll(selector: string): ArrayLike<WebElement>;
  addEventListener(type: string, listener: (event: WebEvent) => void, capture: boolean): void;
  removeEventListener(type: string, listener: (event: WebEvent) => void, capture: boolean): void;
};
const shortcutClaimKey = Symbol.for("paseo-ripgrep.shortcut");
type ShortcutClaim = (event: WebEvent) => boolean;
type ShortcutClaims = { active: Set<ShortcutClaim>; restore(): void };
declare const window: {
  [shortcutClaimKey]?: ShortcutClaims;
  event?: WebEvent;
  innerHeight: number;
  innerWidth: number;
  location: { pathname: string };
  localStorage: { getItem(key: string): string | null };
  navigator: { userAgentData?: { platform?: string }; platform?: string; userAgent?: string };
  requestAnimationFrame(callback: () => void): number;
  cancelAnimationFrame(frame: number): void;
  addEventListener(type: string, listener: (event: WebEvent) => void, capture: boolean): void;
  removeEventListener(type: string, listener: (event: WebEvent) => void, capture: boolean): void;
};

const APP_APPEARANCE_KEY = "@paseo:app-settings";
const UI_FONT = "var(--paseo-ui-font, system-ui, sans-serif)";
const FIELD_FONT_SIZE = "calc(var(--ripgrep-font-small, 12px) + 1px)";
const DEFAULT_CODE_FONT = "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";
const appearanceSchema = z.object({
  uiBaseFontSize: z.number().int().min(10).max(21).catch(14),
  codeFontSize: z.number().int().min(9).max(22).catch(12),
  monoFontFamily: z.string().trim().max(200).catch(""),
});

function readAppearance(raw: string | null) {
  try {
    const parsed = appearanceSchema.safeParse(JSON.parse(raw ?? "{}"));
    if (parsed.success) return parsed.data;
  } catch {
    // The device may be resetting its appearance preferences.
  }
  return appearanceSchema.parse({});
}

export function installSearchTypography() {
  if (Platform.OS !== "web" || typeof document === "undefined") return;
  const stylesheet = document.createElement("style");
  stylesheet.textContent = `
    :root {
      --ripgrep-font-base: 14px;
      --ripgrep-font-small: 12px;
      --ripgrep-font-code: 12px;
      --ripgrep-font-mono: ${DEFAULT_CODE_FONT};
    }
    :is(#root, #overlay-root) [data-ripgrep-font]:not([data-pmono]) {
      font-family: ${UI_FONT};
    }
    :is(#root, #overlay-root) [data-ripgrep-font="field"] {
      font-size: ${FIELD_FONT_SIZE};
    }
    :is(#root, #overlay-root) [data-ripgrep-font="body"] {
      font-size: var(--ripgrep-font-base);
    }
    :is(#root, #overlay-root) [data-ripgrep-font="label"] {
      font-size: var(--ripgrep-font-small);
      line-height: 1.4;
    }
    :is(#root, #overlay-root) [data-ripgrep-font="count"] {
      font-size: calc(var(--ripgrep-font-small) - 1px);
      line-height: 1.4;
    }
    :is(#root, #overlay-root) [data-ripgrep-font="code"],
    :is(#root, #overlay-root) [data-ripgrep-font="line-number"] {
      font-family: var(--ripgrep-font-mono);
      line-height: 1.3333;
    }
    :is(#root, #overlay-root) [data-ripgrep-font="code"] {
      font-size: var(--ripgrep-font-code);
    }
    :is(#root, #overlay-root) [data-ripgrep-font="line-number"] {
      font-size: calc(var(--ripgrep-font-code) - 1px);
    }
    [data-ripgrep-menu-shortcut] {
      margin-inline-start: auto;
      flex: none;
      padding: 2px 4px;
      border-radius: 6px;
      font-family: ${UI_FONT};
      font-size: var(--ripgrep-font-small);
      color: var(--colors-foreground-muted, inherit);
      background-color: color-mix(in srgb, var(--colors-surface3, currentColor) 50%, transparent);
      white-space: nowrap;
      pointer-events: none;
    }
  `;
  document.head.appendChild(stylesheet);
  const variables = stylesheet.sheet?.cssRules[0]?.style;
  let previous: string | null | undefined;

  function refresh() {
    if (document.visibilityState === "hidden") return;
    let raw: string | null;
    try {
      raw = window.localStorage.getItem(APP_APPEARANCE_KEY);
    } catch {
      return;
    }
    if (raw === previous) return;
    previous = raw;
    const { uiBaseFontSize, codeFontSize, monoFontFamily } = readAppearance(raw);
    variables?.setProperty("--ripgrep-font-base", `${uiBaseFontSize}px`);
    variables?.setProperty("--ripgrep-font-small", `${Math.round(uiBaseFontSize * 12 / 14)}px`);
    variables?.setProperty("--ripgrep-font-code", `${codeFontSize}px`);
    variables?.setProperty("--ripgrep-font-mono", monoFontFamily || DEFAULT_CODE_FONT);
  }

  refresh();
  // Writes to local storage in this window don't fire a storage event.
  const timer = setInterval(refresh, 1000);
  window.addEventListener("storage", refresh, false);
  return () => {
    clearInterval(timer);
    window.removeEventListener("storage", refresh, false);
    stylesheet.remove();
  };
}

export function bindTooltip(anchor: unknown, text: string, colors: SearchColors) {
  if (Platform.OS !== "web" || typeof HTMLElement === "undefined" || !(anchor instanceof HTMLElement)) return;

  let tooltip: WebElement | undefined;
  let delay: ReturnType<typeof setTimeout> | undefined;
  function hide() {
    clearTimeout(delay);
    tooltip?.remove();
    tooltip = undefined;
  }
  function show(element: WebElement) {
    if (tooltip) return;
    const tip = document.createElement("div");
    tip.setAttribute("role", "tooltip");
    tip.textContent = text;
    Object.assign(tip.style, {
      position: "fixed",
      pointerEvents: "none",
      zIndex: "10000",
      maxWidth: "min(235px, calc(100vw - 16px))",
      boxSizing: "border-box",
      border: `1px solid ${colors.popoverBorder}`,
      borderRadius: "8px",
      padding: "5px 8px",
      fontFamily: UI_FONT,
      fontSize: FIELD_FONT_SIZE,
      lineHeight: "1.31",
      color: colors.foreground,
      backgroundColor: colors.popover,
    });
    document.body.appendChild(tip);
    const button = element.getBoundingClientRect();
    const box = tip.getBoundingClientRect();
    const width = box.right - box.left;
    const height = box.bottom - box.top;
    const left = Math.max(8, Math.min((button.left + button.right - width) / 2, window.innerWidth - width - 8));
    const top = button.bottom + height + 12 < window.innerHeight ? button.bottom + 6 : button.top - height - 6;
    tip.style.left = `${left}px`;
    tip.style.top = `${Math.max(8, top)}px`;
    tooltip = tip;
  }
  const hover = () => { delay = setTimeout(() => show(anchor), 300); };
  const focus = () => { if (anchor.matches(":focus-visible")) show(anchor); };
  const key = (event: WebEvent) => { if (event.key === "Escape") hide(); };
  anchor.addEventListener("mouseenter", hover);
  anchor.addEventListener("mouseleave", hide);
  anchor.addEventListener("focus", focus);
  anchor.addEventListener("blur", hide);
  anchor.addEventListener("pointerdown", hide);
  anchor.addEventListener("keydown", key);
  return () => {
    hide();
    anchor.removeEventListener("mouseenter", hover);
    anchor.removeEventListener("mouseleave", hide);
    anchor.removeEventListener("focus", focus);
    anchor.removeEventListener("blur", hide);
    anchor.removeEventListener("pointerdown", hide);
    anchor.removeEventListener("keydown", key);
  };
}

function visibleControl(testId: "workspace-exit-focus-mode" | "ripgrep-query") {
  return Array.from(document.querySelectorAll(`[data-testid="${testId}"]`)).find((element) => {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    const center = (left + right) / 2;
    return right > left && bottom > top && center > 0 && center < window.innerWidth
      && bottom > 0 && top < window.innerHeight;
  });
}

let pendingFocus: (() => void) | undefined;

export function focusSearchWhenVisible() {
  if (Platform.OS !== "web" || typeof document === "undefined") return;
  pendingFocus?.();
  const path = window.location.pathname;
  const deadline = performance.now() + 750;
  let frame = 0;
  function cancel() {
    window.cancelAnimationFrame(frame);
    window.removeEventListener("pointerdown", cancel, true);
    if (pendingFocus === cancel) pendingFocus = undefined;
  }
  function focus() {
    if (window.location.pathname !== path || performance.now() > deadline) {
      cancel();
      return;
    }
    const input = visibleControl("ripgrep-query");
    input?.focus({ preventScroll: true });
    if (input && document.activeElement === input) cancel();
    else frame = window.requestAnimationFrame(focus);
  }
  pendingFocus = cancel;
  window.addEventListener("pointerdown", cancel, true);
  frame = window.requestAnimationFrame(focus);
  return cancel;
}

export function revealSearch(open: () => void) {
  if (Platform.OS === "web" && typeof document !== "undefined") visibleControl("workspace-exit-focus-mode")?.click();
  open();
  focusSearchWhenVisible();
}

// Paseo checks visibility before dispatching its capture-phase shortcuts. Skip its dispatcher only for a keydown claimed by Ripgrep.
function deferHostShortcut(claim: ShortcutClaim) {
  let claims = window[shortcutClaimKey];
  if (!claims) {
    const original = Object.getOwnPropertyDescriptor(document, "visibilityState");
    const previous = original ?? Object.getOwnPropertyDescriptor(Document.prototype, "visibilityState");
    const read = previous?.get;
    if (!read || original?.configurable === false) return;
    const active = new Set<ShortcutClaim>();
    const get = () => {
      const visibility: unknown = read.call(document);
      const event = window.event;
      if (visibility === "visible" && event?.type === "keydown" && !event.defaultPrevented) {
        for (const owns of active) if (owns(event)) return "hidden";
      }
      return visibility;
    };
    Object.defineProperty(document, "visibilityState", { configurable: true, get });
    claims = {
      active,
      restore() {
        if (Object.getOwnPropertyDescriptor(document, "visibilityState")?.get !== get) return;
        if (original) Object.defineProperty(document, "visibilityState", original);
        else Reflect.deleteProperty(document, "visibilityState");
      },
    };
    window[shortcutClaimKey] = claims;
  }
  const registration = claims;
  registration.active.add(claim);
  return () => {
    registration.active.delete(claim);
    if (registration.active.size) return;
    registration.restore();
    delete window[shortcutClaimKey];
  };
}

export function registerSearchShortcut(client: PluginClientContext) {
  if (Platform.OS !== "web" || typeof window === "undefined" || typeof document === "undefined") return;
  const platform = window.navigator.userAgentData?.platform || window.navigator.platform || window.navigator.userAgent || "";
  const mac = /mac|iphone|ipad|ipod/i.test(platform);
  let hostId: string | undefined;
  let binding = parseShortcut(DEFAULT_SHORTCUT);
  let disposed = false;
  let settingsRequest = 0;
  const readPreferences = settingsRpc(preferences.id).read;
  const menuHints = new Set<(hint: ReturnType<typeof describeShortcut> | null) => void>();

  function bindMenuHint(anchor: unknown) {
    if (disposed || !(anchor instanceof HTMLElement)) return;
    // Paseo renders the contributed icon within its own row on each launcher surface.
    const tabRow = anchor.closest('[data-testid^="workspace-new-tab-menu-plugin:"], [data-testid^="workspace-new-tab-plugin:"]');
    const commandRow = anchor.closest('[data-testid="command-center-results"] [role="button"]');
    const row = tabRow ?? commandRow;
    const container = tabRow ?? commandRow?.firstElementChild;
    if (!row || !container) return;
    const badge = document.createElement("span");
    badge.setAttribute("data-ripgrep-menu-shortcut", "");
    badge.setAttribute("aria-hidden", "true");

    const render = (hint: ReturnType<typeof describeShortcut> | null) => {
      if (!hint) {
        badge.remove();
        row.removeAttribute("aria-keyshortcuts");
        return;
      }
      badge.textContent = hint.label;
      row.setAttribute("aria-keyshortcuts", hint.aria);
      if (badge.parentElement !== container) container.appendChild(badge);
    };

    render(binding && describeShortcut(binding, mac));
    menuHints.add(render);
    return () => {
      render(null);
      menuHints.delete(render);
    };
  }

  async function loadShortcut() {
    const request = ++settingsRequest;
    try {
      const snapshot = await client.rpc(readPreferences, {});
      if (disposed || request !== settingsRequest || snapshot.status !== "ready") return;
      const parsed = preferences.schema.safeParse(snapshot.values);
      if (!parsed.success) return;
      binding = parseShortcut(parsed.data.shortcut);
      const hint = binding && describeShortcut(binding, mac);
      for (const render of menuHints) render(hint);
    } catch (error) {
      if (!disposed) console.warn("[Ripgrep] Could not load the search shortcut", error);
    }
  }

  const events = client.paseo.observeEvents(["status.plugin_settings_changed"]);
  const unsubscribe = events.subscribe({
    snapshot: () => {
      void client.paseo.hosts.list().then(({ self }) => {
        if (!disposed) hostId = self.serverId;
      }).catch((error: unknown) => {
        if (!disposed) console.warn("[Ripgrep] Could not identify the shortcut host", error);
      });
      void loadShortcut();
    },
    update: (event) => {
      if (event.type === "status" && event.payload.status === "plugin_settings_changed"
        && event.payload.pluginId === "paseo-ripgrep" && event.payload.settingsId === preferences.id) void loadShortcut();
    },
  });

  function target(event: WebEvent) {
    if (!hostId || !binding || event.defaultPrevented || !matchesShortcut(binding, event, mac)) return null;
    const workspace = workspaceFromPath(window.location.pathname);
    return workspace?.hostId === hostId ? workspace.workspaceId : null;
  }

  const stopDeferring = deferHostShortcut((event) => target(event) !== null);
  function keyDown(event: WebEvent) {
    const workspaceId = target(event);
    if (!workspaceId) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    try {
      revealSearch(() => client.openPanel("search", { workspaceId, location: "explorer" }));
    } catch (error) {
      console.warn("[Ripgrep] Could not open workspace search", error);
    }
  }
  window.addEventListener("keydown", keyDown, true);
  return {
    bindMenuHint,
    async dispose() {
      disposed = true;
      for (const render of menuHints) render(null);
      menuHints.clear();
      pendingFocus?.();
      window.removeEventListener("keydown", keyDown, true);
      stopDeferring?.();
      unsubscribe();
      await events.release();
    },
  };
}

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
