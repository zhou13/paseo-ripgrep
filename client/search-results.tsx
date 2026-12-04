import { useSubscription } from "@getpaseo/plugin/client";
import { FlatList, Icon, Modal } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { search, type Match, type SearchEvent, type SearchInput } from "../shared/search.ts";
import { nativeCodeFont, searchFonts, type SearchColors } from "./theme.ts";
import { bindContextMenu, bindMenuDismiss, MENU_WIDTH, type MenuPosition } from "./web.ts";

type Row =
  | { kind: "file"; hit: Match; count: number; collapsed: boolean }
  | { kind: "match"; hit: Match };
type Menu = { hit: Match; position?: MenuPosition };
export type Destination = "file" | "diff";

export function SearchResults({ input, colors, compact, onNavigate, onRetry }: {
  input: SearchInput;
  colors: SearchColors;
  compact: boolean;
  onNavigate(kind: Destination, hit: Match, anchor: unknown): void;
  onRetry(): void;
}) {
  const root = useRef<View>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [complete, setComplete] = useState<Extract<SearchEvent, { type: "complete" }>>();
  const [collapsed, setCollapsed] = useState(new Set<string>());
  const [menu, setMenu] = useState<Menu | null>(null);
  const dismissMenu = useCallback(() => setMenu(null), []);
  const connection = useSubscription(search, input, (event) => {
    switch (event.type) {
      case "started":
        setMatches([]);
        setComplete(undefined);
        setMenu(null);
        break;
      case "matches":
        setMatches((previous) => previous.concat(event.matches));
        break;
      case "complete":
        setComplete(event);
        break;
    }
  });
  const { rows, fileCount } = useMemo(() => {
    const files = new Map<string, Match[]>();
    for (const match of matches) {
      const file = files.get(match.path);
      if (file) file.push(match);
      else files.set(match.path, [match]);
    }
    const rows: Row[] = [];
    for (const [file, hits] of files) {
      const folded = collapsed.has(file);
      rows.push({ kind: "file", hit: hits[0], count: hits.length, collapsed: folded });
      if (!folded) {
        for (const hit of hits) rows.push({ kind: "match", hit });
      }
    }
    return { rows, fileCount: files.size };
  }, [matches, collapsed]);

  const error = connection.status === "error" ? connection.error.message
    : connection.status === "closed" && !complete ? "Search ended unexpectedly."
    : null;
  const count = `${matches.length} ${matches.length === 1 ? "line" : "lines"} in ${fileCount} ${fileCount === 1 ? "file" : "files"}`;
  const status = complete
    ? [matches.length ? count : "No matches", complete.capped ? "Result limit reached" : "", complete.oversized ? "Large matches omitted" : ""].filter(Boolean).join(" · ")
    : matches.length ? `${count} · Searching…` : "Searching…";

  function open(kind: Destination, hit: Match) {
    setMenu(null);
    onNavigate(kind, hit, root.current);
  }

  function activate(row: Row) {
    if (row.kind === "match") open("file", row.hit);
    else setCollapsed((previous) => {
      const next = new Set(previous);
      if (next.has(row.hit.path)) next.delete(row.hit.path);
      else next.add(row.hit.path);
      return next;
    });
  }

  return (
    <View ref={root} style={styles.results} testID="ripgrep-results">
      {error && <View style={styles.status}>
        <Text {...searchFonts.label} accessibilityRole="alert" selectable style={{ color: colors.statusDanger, fontSize: 13 }}>{error}</Text>
        <Pressable accessibilityRole="button" onPress={onRetry}>
          <Text {...searchFonts.label} style={{ color: colors.foreground, fontSize: 13, textDecorationLine: "underline" }}>Retry</Text>
        </Pressable>
      </View>}
      {(!error || matches.length > 0) && <Text {...searchFonts.label} accessibilityLiveRegion="polite" style={[styles.status, { color: colors.foregroundMuted }]} testID="ripgrep-status">
        {error ? count : status}
      </Text>}
      <FlatList
        style={styles.list}
        data={rows}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(row) => row.kind === "file" ? `file:${row.hit.path}` : `match:${row.hit.path}:${row.hit.line}`}
        renderItem={({ item }) => (
          <ResultRow
            row={item}
            root={root}
            colors={colors}
            compact={compact}
            onActivate={() => activate(item)}
            onMenu={(position) => setMenu({ hit: item.hit, position })}
          />
        )}
      />
      {menu && <ResultMenu menu={menu} colors={colors} onDismiss={dismissMenu} onOpen={(kind) => open(kind, menu.hit)} />}
    </View>
  );
}

function ResultRow({ row, root, colors, compact, onActivate, onMenu }: {
  row: Row;
  root: { current: View | null };
  colors: SearchColors;
  compact: boolean;
  onActivate(): void;
  onMenu(position?: MenuPosition): void;
}) {
  const element = useRef<View>(null);
  const [hovered, setHovered] = useState(false);
  useEffect(() => bindContextMenu(element.current, () => root.current, onMenu), [root, onMenu]);
  const { hit } = row;
  return (
    <Pressable
      ref={element}
      accessibilityRole="button"
      accessibilityLabel={row.kind === "file" ? hit.path : `Open ${hit.path} at line ${hit.line}`}
      aria-expanded={row.kind === "file" ? !row.collapsed : undefined}
      onPress={onActivate}
      onLongPress={() => onMenu()}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      testID={row.kind === "file" ? "ripgrep-file-group" : "ripgrep-match"}
      style={({ pressed }) => [
        styles.row,
        {
          minHeight: compact ? 32 : row.kind === "file" ? 24 : 21,
          backgroundColor: pressed ? colors.selected : hovered ? colors.hover : "transparent",
          outlineColor: colors.foregroundMuted,
        },
      ]}
    >
      {row.kind === "file" ? <>
        <Icon name={row.collapsed ? "ChevronRight" : "ChevronDown"} size={13} color={colors.foregroundMuted} />
        <Text {...searchFonts.label} numberOfLines={1} style={[styles.filename, { color: colors.foreground }]}>{hit.path}</Text>
        <Text {...searchFonts.count} style={[styles.number, { color: colors.foregroundMuted }]}>{row.count}</Text>
      </> : <>
        <Text {...searchFonts.lineNumber} style={[styles.lineNumber, { color: colors.foregroundMuted }]}>{hit.line}</Text>
        <Text {...searchFonts.code} numberOfLines={1} style={[styles.code, { color: colors.foreground }]}>
          {hit.segments.map((segment, index) => segment.highlighted
            ? <Text key={index} style={{ backgroundColor: colors.match, color: colors.foreground }}>{segment.text}</Text>
            : segment.text)}
        </Text>
      </>}
    </Pressable>
  );
}

function ResultMenu({ menu, colors, onDismiss, onOpen }: {
  menu: Menu;
  colors: SearchColors;
  onDismiss(): void;
  onOpen(kind: Destination): void;
}) {
  const container = useRef<View>(null);
  const first = useRef<View>(null);
  useEffect(() => {
    if (!menu.position) return;
    first.current?.focus();
    return bindMenuDismiss(container.current, onDismiss);
  }, [menu, onDismiss]);
  const actions = (
    <>
      <Pressable ref={first} accessibilityRole="button" onPress={() => onOpen("file")} style={({ pressed }) => [styles.action, pressed && { backgroundColor: colors.hover }]}>
        <Icon name="File" size={15} color={colors.foregroundMuted} />
        <Text {...searchFonts.body} style={{ color: colors.foreground }}>Open file</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => onOpen("diff")} style={({ pressed }) => [styles.action, pressed && { backgroundColor: colors.hover }]}>
        <Icon name="GitCompare" size={15} color={colors.foregroundMuted} />
        <Text {...searchFonts.body} style={{ color: colors.foreground }}>Open in Changes</Text>
      </Pressable>
    </>
  );
  return menu.position
    ? <View ref={container} testID="ripgrep-context-menu" style={[styles.menu, menu.position, { backgroundColor: colors.popover, borderColor: colors.popoverBorder }]}>{actions}</View>
    : <Modal title={menu.hit.path} open onOpenChange={(open) => { if (!open) onDismiss(); }}>
      <Modal.Content>{actions}</Modal.Content>
    </Modal>;
}

const styles = StyleSheet.create({
  results: { flex: 1, minHeight: 0, position: "relative" },
  list: { flex: 1 },
  status: { paddingHorizontal: 9, paddingVertical: 4, fontSize: 12 },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8, gap: 6, minWidth: 0 },
  filename: { flex: 1, fontWeight: "600", fontSize: 12, lineHeight: 17 },
  number: { fontSize: 11, lineHeight: 16 },
  lineNumber: { fontSize: 11, lineHeight: 16, fontFamily: nativeCodeFont, minWidth: 30, textAlign: "right" },
  code: { flex: 1, fontSize: 12, lineHeight: 16, fontFamily: nativeCodeFont },
  menu: { position: "absolute", width: MENU_WIDTH, padding: 3, zIndex: 10, borderWidth: 1, borderRadius: 6 },
  action: { flexDirection: "row", alignItems: "center", paddingHorizontal: 7, minHeight: 29, gap: 7 },
});
