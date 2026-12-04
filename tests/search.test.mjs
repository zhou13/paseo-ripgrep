import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { runSearch } from "../server/ripgrep.ts";
import { outputRecords } from "../server/ripgrep-output.ts";
import { searchInput, RESULT_LIMIT } from "../shared/search.ts";

async function fixture(t, files) {
  const directory = await mkdtemp(path.join(tmpdir(), "paseo-ripgrep-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(directory, name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);
  }
  return directory;
}

async function search(directory, overrides = {}) {
  const input = searchInput.parse({ workspaceId: "fixture", query: "needle", ...overrides });
  const found = [];
  let complete;
  await runSearch({
    directory,
    input,
    signal: new AbortController().signal,
    async push(event) {
      if (event.type === "matches") found.push(...event.matches);
      else complete = event;
    },
  });
  assert.ok(complete);
  return { found, complete, files: [...new Set(found.map(({ path }) => path))].sort() };
}

test("include and exclude glob lists respect ignore files", async (t) => {
  const directory = await fixture(t, {
    ".gitignore": "git-hidden.ts\n",
    ".ignore": "dot-ignored.ts\n",
    ".rgignore": "rg-hidden.ts\nblocked/\n",
    "git-hidden.ts": "needle",
    "dot-ignored.ts": "needle",
    "src/rg-hidden.ts": "needle",
    "blocked/other.ts": "needle",
    "src/keep.ts": "needle",
    "src/keep.tsx": "needle",
    "src/skip.test.ts": "needle",
    "src/note.md": "needle",
    "other/keep.ts": "needle",
  });
  const paths = await search(directory, { include: "src/**/*.{ts,tsx}", exclude: "*.test.ts" });
  assert.deepEqual(paths.files, ["src/keep.ts", "src/keep.tsx"]);
  const extensions = await search(directory, { include: "*.{ts,tsx}", exclude: "*.test.ts, other/**" });
  assert.deepEqual(extensions.files, ["src/keep.ts", "src/keep.tsx"]);
  const all = await search(directory, { include: "*.ts", respectIgnore: false });
  assert.deepEqual(all.files, [
    "blocked/other.ts", "dot-ignored.ts", "git-hidden.ts", "other/keep.ts", "src/keep.ts", "src/rg-hidden.ts", "src/skip.test.ts",
  ]);
});

test("literal text, capitalization, whole words, and UTF-8 highlights", async (t) => {
  const directory = await fixture(t, {
    "words.txt": "你好😀 needle needles NEEDLE\r\nnext.A\nnextxA\n-unsafe\n",
    ".hidden.txt": "needle",
  });
  const words = await search(directory, { wholeWord: true, caseMode: "smart" });
  assert.deepEqual(words.found, [{
    path: "words.txt",
    line: 1,
    segments: [
      { text: "你好😀 ", highlighted: false },
      { text: "needle", highlighted: true },
      { text: " needles ", highlighted: false },
      { text: "NEEDLE", highlighted: true },
    ],
  }]);
  assert.equal((await search(directory, { caseMode: "smart", query: "NEEDLE" })).found.length, 1);
  assert.equal((await search(directory, { caseMode: "sensitive", query: "Needle" })).found.length, 0);
  assert.equal((await search(directory, { query: "next.A" })).found.length, 1);
  assert.equal((await search(directory, { query: "next.A", regex: true })).found.length, 2);
  assert.equal((await search(directory, { query: "-unsafe" })).found[0].line, 4);
  assert.deepEqual((await search(directory, { hidden: true })).files, [".hidden.txt", "words.txt"]);
  await assert.rejects(search(directory, { query: "[", regex: true }), /regex parse error/);
});

test("symbolic links are searched when requested", { skip: process.platform === "win32" }, async (t) => {
  const directory = await fixture(t, { "real.txt": "needle" });
  await symlink("real.txt", path.join(directory, "linked.txt"));
  assert.deepEqual((await search(directory)).files, ["real.txt"]);
  assert.deepEqual((await search(directory, { follow: true })).files, ["linked.txt", "real.txt"]);
});

test("result cap and cancellation stop an active ripgrep process", async (t) => {
  const directory = await fixture(t, { "many.txt": "needle\n".repeat(RESULT_LIMIT + 100) });
  const result = await search(directory);
  assert.equal(result.found.length, RESULT_LIMIT);
  assert.deepEqual(result.complete, { type: "complete", capped: true, oversized: false });
  const controller = new AbortController();
  let chunks = 0;
  await runSearch({
    directory,
    input: searchInput.parse({ workspaceId: "fixture", query: "needle" }),
    signal: controller.signal,
    async push(event) {
      assert.equal(event.type, "matches");
      chunks++;
      controller.abort();
    },
  });
  assert.equal(chunks, 1);
});

test("an oversized record is skipped and the next record is read", async () => {
  const records = [];
  for await (const record of outputRecords(["first\n", "x".repeat(1024 ** 2), "y".repeat(1024 ** 2 + 1), "\nlast"])) {
    records.push(record);
  }
  assert.deepEqual(records, ["first", null, "last"]);
});
