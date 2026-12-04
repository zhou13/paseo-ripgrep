import { useSettings, useTabState, type PluginWorkspaceLayout, type PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { Icon, TextInput, useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View, type TextInput as NativeTextInput } from "react-native";
import { FILTER_LENGTH, QUERY_LENGTH, defaultOptions, panelState, preferences, type Match } from "../shared/search.ts";
import { SearchResults, type Destination } from "./search-results.tsx";
import { openFromWebPane } from "./web.ts";

type Colors = PluginWorkspacePanelProps["theme"]["colors"];

export function SearchPanel({ host, workspaceId, theme, layout, tab, revision, getLayout }: PluginWorkspacePanelProps & {
  getLayout: () => PluginWorkspaceLayout | undefined;
}) {
  const colors = theme.colors;
  const settings = useSettings(preferences);
  const defaults = settings.status === "ready" ? settings.values : defaultOptions;
  const [state, setState] = useTabState(tab, panelState, {
    ...defaults, query: "", showFilters: Boolean(defaults.include || defaults.exclude),
  });
  const { query, showFilters, ...options } = state;
  const input = { workspaceId, query, ...options };
  const signature = JSON.stringify(input);
  const [launch, setLaunch] = useState<{ signature: string; sequence: number }>();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const queryField = useRef<NativeTextInput>(null);
  const toast = useToast();
  const buttonHeight = layout.compact ? 34 : 28;

  useEffect(() => {
    if (!query) return;
    const id = setTimeout(() => {
      setLaunch((previous) => ({ signature, sequence: (previous?.sequence ?? 0) + 1 }));
    }, 150);
    timer.current = id;
    return () => clearTimeout(id);
  }, [query, signature]);

  useEffect(() => {
    if (layout.platform === "web") queryField.current?.focus();
  }, [layout.platform, revision]);

  function submit() {
    clearTimeout(timer.current);
    if (query) setLaunch((previous) => ({ signature, sequence: (previous?.sequence ?? 0) + 1 }));
  }

  function navigate(kind: Destination, hit: Match, anchor: unknown) {
    try {
      const workspaceLayout = getLayout();
      const { path, line } = hit;
      if (workspaceLayout && kind === "file") {
        workspaceLayout.open({ panelId: "paseo/file", params: { path, lineStart: line, lineEnd: line } });
        return;
      }
      if (openFromWebPane({ anchor, workspaceId, serverId: host.id, path, line, kind })) return;
      if (workspaceLayout) {
        workspaceLayout.open({ panelId: "paseo/diff" });
        return;
      }
      toast.error("Opening workspace tabs on this client requires Paseo 0.19 or later.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The workspace tab could not be opened.");
    }
  }

  const fieldStyle = {
    ...styles.field,
    minHeight: buttonHeight,
    color: colors.foreground,
    backgroundColor: colors.surface1,
    borderColor: colors.border,
  };
  return (
    <View style={[styles.panel, { backgroundColor: colors.surface0 }]} testID="ripgrep-panel">
      <View style={[styles.toolbar, { borderColor: colors.border }]}>
        <View style={styles.controls}>
          <TextInput
            ref={queryField}
            testID="ripgrep-query"
            accessibilityLabel="Search workspace files"
            placeholder="Search workspace"
            placeholderTextColor={colors.foregroundMuted}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={QUERY_LENGTH}
            value={query}
            onChangeText={(value) => setState({ ...state, query: value })}
            onSubmitEditing={submit}
            submitBehavior="submit"
            returnKeyType="search"
            style={[fieldStyle, styles.query]}
          />
          <Toggle
            colors={colors} height={buttonHeight}
            label="Match case" text="Aa" checked={state.caseMode === "sensitive"}
            onPress={() => setState({ ...state, caseMode: state.caseMode === "sensitive" ? "insensitive" : "sensitive" })}
          />
          <Toggle
            colors={colors} height={buttonHeight}
            label="Match whole word" text="ab" checked={state.wholeWord}
            onPress={() => setState({ ...state, wholeWord: !state.wholeWord })}
          />
          <Toggle
            colors={colors} height={buttonHeight}
            label="Use regular expression" text=".*" checked={state.regex}
            onPress={() => setState({ ...state, regex: !state.regex })}
          />
          <Toggle
            colors={colors} height={buttonHeight}
            label="File filters and search options" icon="SlidersHorizontal" checked={showFilters}
            onPress={() => setState({ ...state, showFilters: !showFilters })}
          />
        </View>
        {showFilters && <>
          <TextInput
            accessibilityLabel="Files to include"
            placeholder="Include files (e.g. src/**, *.md)"
            placeholderTextColor={colors.foregroundMuted}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={FILTER_LENGTH}
            onChangeText={(include) => setState({ ...state, include })}
            onSubmitEditing={submit}
            value={state.include}
            style={fieldStyle}
          />
          <TextInput
            accessibilityLabel="Files to exclude"
            placeholder="Exclude files (e.g. *.test.ts)"
            placeholderTextColor={colors.foregroundMuted}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={FILTER_LENGTH}
            onChangeText={(exclude) => setState({ ...state, exclude })}
            onSubmitEditing={submit}
            value={state.exclude}
            style={fieldStyle}
          />
          <View style={[styles.controls, styles.wrap]}>
            <Toggle
              colors={colors} height={buttonHeight}
              label="Smart case" text="Smart case" checked={state.caseMode === "smart"}
              onPress={() => setState({ ...state, caseMode: state.caseMode === "smart" ? "insensitive" : "smart" })}
            />
            <Toggle
              colors={colors} height={buttonHeight}
              label="Search hidden files" text="Hidden" checked={state.hidden}
              onPress={() => setState({ ...state, hidden: !state.hidden })}
            />
            <Toggle
              colors={colors} height={buttonHeight}
              label="Respect .gitignore, .ignore, and .rgignore" text="Ignore rules" checked={state.respectIgnore}
              onPress={() => setState({ ...state, respectIgnore: !state.respectIgnore })}
            />
            <Toggle
              colors={colors} height={buttonHeight}
              label="Follow symbolic links" text="Follow links" checked={state.follow}
              onPress={() => setState({ ...state, follow: !state.follow })}
            />
          </View>
        </>}
      </View>
      {query && launch?.signature === signature && (
        <SearchResults key={launch.sequence} input={input} colors={colors} compact={layout.compact} onNavigate={navigate} onRetry={submit} />
      )}
    </View>
  );
}

function Toggle({ colors, height, label, checked, onPress, ...content }: {
  colors: Colors;
  height: number;
  label: string;
  checked: boolean;
  onPress(): void;
} & ({ text: string } | { icon: string })) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.toggle,
        { minHeight: height, minWidth: height - 2, borderColor: checked ? colors.accent : colors.border, backgroundColor: checked || pressed ? colors.surface2 : colors.surface0 },
      ]}
    >
      {"text" in content
        ? <Text style={{ color: checked ? colors.accent : colors.foregroundMuted, fontSize: 12, fontWeight: "600" }}>{content.text}</Text>
        : <Icon name={content.icon} size={14} color={checked ? colors.accent : colors.foregroundMuted} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1, minHeight: 0 },
  toolbar: { borderBottomWidth: StyleSheet.hairlineWidth, padding: 7, gap: 5 },
  controls: { flexDirection: "row", alignItems: "center", gap: 4 },
  wrap: { flexWrap: "wrap" },
  field: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 5, borderWidth: 1, fontSize: 12, minWidth: 0 },
  query: { flex: 1 },
  toggle: { borderRadius: 5, borderWidth: 1, paddingHorizontal: 5, alignItems: "center", justifyContent: "center" },
});
