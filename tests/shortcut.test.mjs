import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_SHORTCUT, matchesShortcut, parseShortcut, workspaceFromPath } from "../shared/shortcut.ts";

const keydown = { key: "F", code: "KeyF", shiftKey: true, altKey: false, ctrlKey: false, metaKey: false, isComposing: false };

test("the default shortcut uses Command on macOS and Control elsewhere", () => {
  const shortcut = parseShortcut(DEFAULT_SHORTCUT);
  assert.ok(shortcut);
  assert.equal(matchesShortcut(shortcut, { ...keydown, metaKey: true }, true), true);
  assert.equal(matchesShortcut(shortcut, { ...keydown, ctrlKey: true }, false), true);
  assert.equal(matchesShortcut(shortcut, { ...keydown, ctrlKey: true }, true), false);
  assert.equal(matchesShortcut(shortcut, { ...keydown, metaKey: true }, false), false);
  assert.equal(matchesShortcut(shortcut, { ...keydown, ctrlKey: true, altKey: true }, false), false);
  assert.equal(matchesShortcut(shortcut, { ...keydown, ctrlKey: true, isComposing: true }, false), false);
});

test("a saved shortcut supports Alt-produced characters and an empty binding disables search", () => {
  const shortcut = parseShortcut("Mod + Option + F");
  assert.ok(shortcut);
  assert.equal(matchesShortcut(shortcut, { ...keydown, key: "ƒ", metaKey: true, altKey: true, shiftKey: false }, true), true);
  assert.equal(parseShortcut(""), null);
  assert.equal(parseShortcut("Shift+F"), null);
  assert.equal(parseShortcut("Ctrl+Control+F"), null);
});

test("only a valid host workspace route can open workspace search", () => {
  assert.deepEqual(workspaceFromPath("/h/srv_one/workspace/wks_one/"), { hostId: "srv_one", workspaceId: "wks_one" });
  assert.equal(workspaceFromPath("/h/srv_one/workspace/%2F"), null);
  assert.equal(workspaceFromPath("/h/srv_one/workspace/%xx"), null);
  assert.equal(workspaceFromPath("/settings/hosts/srv_one/plugins/paseo-ripgrep"), null);
});
