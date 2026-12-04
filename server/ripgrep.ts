import { spawn } from "node:child_process";
import { constants } from "node:fs";
import { access, stat } from "node:fs/promises";
import path from "node:path";
import { RESULT_LIMIT, type Match, type SearchEvent, type SearchInput } from "../shared/search.ts";
import { includeFilter, splitGlobs } from "./filters.ts";
import { matchFromRecord, outputRecords } from "./ripgrep-output.ts";

const MAX_DURATION_MS = 20_000;
const BATCH_SIZE = 40;
const BATCH_INTERVAL_MS = 40;

const caseFlag: Record<SearchInput["caseMode"], string> = {
  insensitive: "--ignore-case",
  sensitive: "--case-sensitive",
  smart: "--smart-case",
};

let ripgrepPath: string | undefined;

async function resolveRipgrep() {
  if (ripgrepPath) return ripgrepPath;
  const filename = process.platform === "win32" ? "rg.exe" : "rg";
  for (const directory of (process.env.PATH ?? "").split(path.delimiter)) {
    if (!path.isAbsolute(directory)) continue;
    const candidate = path.join(directory, filename);
    try {
      await access(candidate, constants.X_OK);
      if ((await stat(candidate)).isFile()) {
        ripgrepPath = candidate;
        return candidate;
      }
    } catch {
      continue;
    }
  }
  throw new Error("Ripgrep (rg) is missing from the Paseo daemon's PATH.");
}

export async function runSearch({ directory, input, signal, push }: {
  directory: string;
  input: SearchInput;
  signal: AbortSignal;
  push(event: SearchEvent): Promise<void>;
}): Promise<void> {
  if (signal.aborted) return;
  const include = includeFilter(splitGlobs(input.include));
  const exclude = splitGlobs(input.exclude).map((glob) => `--glob=!${glob}`);
  const executable = await resolveRipgrep();
  if (signal.aborted) return;
  const args = [
    "--no-config",
    "--json",
    "--line-buffered",
    "--path-separator=/",
    "--no-require-git",
    caseFlag[input.caseMode],
    input.regex ? "--engine=auto" : "--fixed-strings",
    ...(input.wholeWord ? ["--word-regexp"] : []),
    ...(input.hidden ? ["--hidden"] : []),
    ...(input.respectIgnore ? [] : ["--no-ignore"]),
    ...(input.follow ? ["--follow"] : []),
    ...include.args,
    ...exclude,
    "--glob=!**/.git",
    `--regexp=${input.query}`,
    "--",
    ".",
  ];

  const controller = new AbortController();
  const cancel = () => controller.abort();
  const child = spawn(executable, args, {
    cwd: directory,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
    signal: controller.signal,
    killSignal: "SIGKILL",
  });

  let spawnError: Error | undefined;
  child.on("error", (error) => { spawnError = error; });
  const closed = new Promise<number | null>((resolve) => child.once("close", resolve));
  signal.addEventListener("abort", cancel, { once: true });
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    cancel();
  }, MAX_DURATION_MS);
  let stderr = "";
  child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
    stderr = (stderr + chunk).slice(0, 4096);
  });

  let batch: Match[] = [];
  let lastPush = -Infinity;
  let total = 0;
  let capped = false;
  let oversized = false;
  async function flush() {
    if (!batch.length) return;
    await push({ type: "matches", matches: batch });
    batch = [];
    lastPush = performance.now();
  }

  try {
    for await (const record of outputRecords(child.stdout.setEncoding("utf8"))) {
      if (controller.signal.aborted) break;
      if (record === null) {
        oversized = true;
        continue;
      }
      const match = matchFromRecord(record, include.matches);
      if (!match) continue;
      batch.push(match);
      total++;
      if (batch.length >= BATCH_SIZE || performance.now() - lastPush >= BATCH_INTERVAL_MS) await flush();
      if (total >= RESULT_LIMIT) {
        capped = true;
        child.kill("SIGKILL");
        break;
      }
    }
    const code = await closed;
    if (signal.aborted) return;
    await flush();
    if (!capped) {
      if (spawnError) {
        if ("code" in spawnError && spawnError.code === "ENOENT") ripgrepPath = undefined;
        throw spawnError;
      }
      if (code !== 0 && code !== 1) throw new Error(stderr.trim() || `Ripgrep exited with status ${code}.`);
    }
    await push({ type: "complete", capped, oversized });
  } catch (error) {
    if (signal.aborted) return;
    if (timedOut) throw new Error("Search stopped after 20 seconds. Narrow the query or file filters.");
    throw error;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", cancel);
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    await closed;
  }
}
