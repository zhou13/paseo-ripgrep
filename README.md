# Paseo Ripgrep

Search the current workspace with ripgrep from a compact panel in Paseo's Explorer.

![Ripgrep path filters and matches grouped by file beside the Paseo editor](assets/workspace-search.png)

## Install

Use Paseo 0.18.2 or later. Install [ripgrep](https://github.com/BurntSushi/ripgrep#installation) on the machine that runs the Paseo daemon and make sure `rg` is on the daemon's PATH. Install the plugin on that host.

```sh
paseo plugin add git:zhou13/paseo-ripgrep
```

## Search a workspace

1. Press **Cmd+Shift+F** on macOS or **Ctrl+Shift+F** on Windows or Linux in a workspace. You can also open **Search workspace with ripgrep** in the Command Center.
2. Type a query. Hover over a search button to see its label, or use the keyboard to focus it.
3. Click a match to open the built-in file tab at that line. Right-click a match and choose **Open in Changes** to jump to its file in the working diff. On a touch screen, long-press for the same menu.

Use **File filters and search options** to search hidden files, follow symbolic links, switch to smart case, or override ignore rules. Smart case uses case-sensitive matching when the query contains uppercase letters. Include and exclude filters accept comma-separated globs, such as `src/**/*.{ts,tsx}` and `*.test.ts, **/generated/**`. Ripgrep uses `.gitignore`, `.ignore`, and `.rgignore` by default, including when you use an include filter.

Set defaults for new search tabs under **Settings → Plugins → Ripgrep → Search defaults**. Change **Search shortcut** there, or clear it to let Paseo handle its own Focus Mode shortcut again.

Desktop and web clients support file and Changes navigation on Paseo 0.18.2 or later. Native mobile clients need Paseo 0.19 or later to open files and the workspace diff. File-specific Changes navigation is available on desktop and web.

### Open in Changes

![Search result menu with Open file and Open in Changes actions](assets/open-in-changes.png)

![Working diff for the matched file beside the Ripgrep results](assets/working-diff.png)

## Check the source

Run the type checker and tests with Node.js 22.18 or later and ripgrep on your PATH.

```sh
npm ci
npm run typecheck
npm test
```
