import type { PluginServerContext } from "@getpaseo/plugin/server";
import { runSearch } from "./server/ripgrep.ts";
import { preferences, search } from "./shared/search.ts";

export default function contribute(server: PluginServerContext) {
  server.registerSettings(preferences);
  server.handle(search, async (input, { paseo, push, signal }) => {
    await push({ type: "started" });
    const workspace = await paseo.workspaces.ref(input.workspaceId).refresh();
    if (signal.aborted) return;
    if (!workspace?.workspaceDirectory) throw new Error("The workspace directory is unavailable.");
    await runSearch({ directory: workspace.workspaceDirectory, input, signal, push });
  });
  return () => {};
}
