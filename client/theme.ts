import type { PluginTheme } from "@getpaseo/plugin";
import { Platform } from "react-native";

function themeColor(token: string, fallback: string) {
  return Platform.OS === "web" ? `var(--colors-${token}, ${fallback})` : fallback;
}

export function searchColors(colors: PluginTheme["colors"]) {
  return {
    background: themeColor("surface-sidebar", colors.surface0),
    control: colors.surface1,
    hover: themeColor("surface-sidebar-hover", colors.surface2),
    selected: themeColor("surface-sidebar-selected", colors.border),
    match: themeColor("surface3", colors.border),
    popover: themeColor("popover", colors.surface2),
    popoverBorder: themeColor("border-accent", colors.border),
    border: colors.border,
    foreground: colors.foreground,
    foregroundMuted: colors.foregroundMuted,
    statusDanger: colors.statusDanger,
  };
}

export type SearchColors = ReturnType<typeof searchColors>;

type FontRole = "field" | "label" | "count" | "body" | "code" | "line-number";

function fontProps(role: FontRole) {
  if (Platform.OS !== "web") return {};
  return {
    dataSet: {
      ripgrepFont: role,
      ...(role === "code" || role === "line-number" ? { pmono: "" } : {}),
    },
  };
}

export const searchFonts = {
  field: fontProps("field"),
  label: fontProps("label"),
  count: fontProps("count"),
  body: fontProps("body"),
  code: fontProps("code"),
  lineNumber: fontProps("line-number"),
};

export const nativeCodeFont = Platform.OS === "ios" ? "ui-monospace" : "monospace";
