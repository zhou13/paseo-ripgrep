import type { PluginClientContext, PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { Icon, type PluginIconProps } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef } from "react";
import { View } from "react-native";
import { SearchPanel } from "./client/search-panel.tsx";
import { SearchSettings } from "./client/settings.tsx";
import { installSearchTypography, registerSearchShortcut, revealSearch } from "./client/web.ts";

export default function contribute(client: PluginClientContext) {
  const removeTypography = installSearchTypography();
  const shortcut = registerSearchShortcut(client);
  function SearchIcon(props: PluginIconProps) {
    const icon = useRef<View>(null);
    useEffect(() => shortcut?.bindMenuHint(icon.current), []);
    return (
      <View ref={icon} style={{ display: "contents" }}>
        <Icon name="Search" {...props} />
      </View>
    );
  }

  function Panel(props: PluginWorkspacePanelProps) {
    return <SearchPanel {...props} getLayout={() => client.workspaceLayout?.(props.workspaceId)} />;
  }

  const removePanel = client.addWorkspacePanel({
    id: "search",
    title: "Ripgrep",
    icon: shortcut ? SearchIcon : "Search",
    locations: ["explorer"],
    Component: Panel,
  });
  const removeCommand = client.addCommandCenterItem({
    id: "search",
    title: "Search workspace with ripgrep",
    icon: shortcut ? SearchIcon : "Search",
    context: "workspace",
    keywords: ["rg", "grep", "find in files", "text", "content"],
    onSelect({ openPanel }) {
      revealSearch(() => openPanel("search", { location: "explorer" }));
    },
  });
  const removeSettings = client.addSettingsScreen({
    id: "preferences",
    title: "Search defaults",
    icon: "Search",
    Component: SearchSettings,
  });

  return async () => {
    removeTypography?.();
    await shortcut?.dispose();
    removeSettings();
    removeCommand();
    removePanel();
  };
}
