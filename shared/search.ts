import { defineSettings, defineSubscription } from "@getpaseo/plugin";
import { z } from "zod";
import { DEFAULT_SHORTCUT, parseShortcut } from "./shortcut.ts";

export const caseModes = ["insensitive", "sensitive", "smart"] as const;
export const caseLabels = {
  insensitive: "Ignore case",
  sensitive: "Match case",
  smart: "Smart case",
};
export const QUERY_LENGTH = 8192;
export const FILTER_LENGTH = 2048;
export const RESULT_LIMIT = 1500;

export const searchOptions = z.object({
  caseMode: z.enum(caseModes).default("insensitive"),
  wholeWord: z.boolean().default(false),
  regex: z.boolean().default(false),
  hidden: z.boolean().default(false),
  respectIgnore: z.boolean().default(true),
  follow: z.boolean().default(false),
  include: z.string().max(FILTER_LENGTH).default(""),
  exclude: z.string().max(FILTER_LENGTH).default(""),
});

export const defaultOptions = searchOptions.parse({});
export const shortcutSetting = z.string().trim().max(64)
  .refine((value) => !value || parseShortcut(value) !== null, "Use a shortcut such as Mod+Shift+F.");
const preferencesSchema = searchOptions.extend({
  shortcut: shortcutSetting.default(DEFAULT_SHORTCUT),
});
export const defaultPreferences = preferencesSchema.parse({});
export const preferences = defineSettings({
  id: "preferences",
  scope: "host",
  version: 1,
  schema: preferencesSchema.default(defaultPreferences),
});

export const panelState = searchOptions.extend({
  query: z.string().max(QUERY_LENGTH),
  showFilters: z.boolean(),
});

const match = z.object({
  path: z.string(),
  line: z.number().int().positive(),
  segments: z.array(z.object({ text: z.string(), highlighted: z.boolean() })),
});

export const searchInput = searchOptions.extend({
  workspaceId: z.string().min(1),
  query: z.string().min(1).max(QUERY_LENGTH),
});

export const searchEvent = z.discriminatedUnion("type", [
  z.object({ type: z.literal("started") }),
  z.object({ type: z.literal("matches"), matches: z.array(match) }),
  z.object({ type: z.literal("complete"), capped: z.boolean(), oversized: z.boolean() }),
]);

export const search = defineSubscription({
  name: "ripgrep.search",
  input: searchInput,
  event: searchEvent,
});

export type SearchOptions = z.infer<typeof searchOptions>;
export type SearchPreferences = z.infer<typeof preferencesSchema>;
export type SearchInput = z.infer<typeof searchInput>;
export type SearchEvent = z.infer<typeof searchEvent>;
export type Match = z.infer<typeof match>;
