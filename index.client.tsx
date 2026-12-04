import type { PluginClientContext, PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { SearchPanel } from "./client/search-panel.tsx";
import { SearchSettings } from "./client/settings.tsx";
import { installSearchTypography, registerSearchShortcut, revealSearch } from "./client/web.ts";

export default function contribute(client: PluginClientContext) {
  const removeTypography = installSearchTypography();
  const removeShortcut = registerSearchShortcut(client);
  function Panel(props: PluginWorkspacePanelProps) {
    return <SearchPanel {...props} getLayout={() => client.workspaceLayout?.(props.workspaceId)} />;
  }

  const removePanel = client.addWorkspacePanel({
    id: "search",
    title: "Ripgrep",
    icon: "Search",
    locations: ["explorer"],
    Component: Panel,
  });
  const removeCommand = client.addCommandCenterItem({
    id: "search",
    title: "Search workspace with ripgrep",
    icon: "Search",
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
    await removeShortcut?.();
    removeSettings();
    removeCommand();
    removePanel();
  };
}
