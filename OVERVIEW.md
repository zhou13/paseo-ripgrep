# Ripgrep

Find text across the current workspace from Paseo's Explorer. Press **Cmd+Shift+F** on macOS or **Ctrl+Shift+F** on Windows and Linux to open the search. Results stream into a compact list grouped by file. Click a match to open Paseo's file tab at that line, or right-click and choose **Open in Changes** to reveal the file in the working diff on desktop and web.

Ripgrep runs on the daemon host. Make `rg` available on that host's PATH and use Paseo 0.18.2 or later. Native mobile clients need Paseo 0.19 or later to open files or the workspace diff.

Search with literal text or a regular expression. You can match whole words, control case matching, filter paths with globs, search hidden files, and follow symbolic links. The plugin respects `.gitignore`, `.ignore`, and `.rgignore` by default. Save new-tab defaults in the plugin's settings.

The daemon reads workspace files and streams matching lines to your Paseo client. The panel displays up to 1,500 matching lines per query. A search stops after 20 seconds if ripgrep is still running.
