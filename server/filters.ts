import { Minimatch } from "minimatch";

// Commas within brace alternatives and character classes belong to the glob.
export function splitGlobs(input: string): string[] {
  const globs: string[] = [];
  let start = 0;
  let braces = 0;
  let inClass = false;
  for (let index = 0; index <= input.length; index++) {
    const character = input[index];
    if (character === "\\" && index + 1 < input.length) {
      index++;
      continue;
    }
    if (character === "[" && !inClass) inClass = true;
    else if (character === "]" && inClass) inClass = false;
    else if (!inClass && character === "{") braces++;
    else if (!inClass && character === "}") braces = Math.max(0, braces - 1);
    if (index === input.length || character === "\n" || (character === "," && !braces && !inClass)) {
      const glob = input.slice(start, index).trim().replace(/^\.\//, "");
      if (glob) globs.push(glob);
      start = index + 1;
      braces = 0;
      inClass = false;
    }
  }
  if (globs.length > 64) throw new Error("Use at most 64 globs in each file filter.");
  return globs;
}

export function includeFilter(globs: string[]) {
  // File type filters run in ripgrep without overriding ignore rules as a positive --glob would.
  if (globs.every((glob) => /^[^/\\:!]+$/.test(glob))) {
    const args = globs.map((glob) => `--type-add=paseoinclude:${glob}`);
    if (args.length) args.push("--type=paseoinclude");
    return { args, matches: () => true };
  }

  const matchers = globs.map((glob) => {
    const directory = glob.endsWith("/") ? `${glob}**` : glob;
    const pattern = directory.startsWith("/") ? directory.slice(1) : directory;
    return new Minimatch(pattern, {
      dot: true,
      matchBase: !directory.startsWith("/"),
      nonegate: true,
      nocomment: true,
      platform: "linux",
      braceExpandMax: 256,
    });
  });
  return { args: [], matches: (path: string) => matchers.some((matcher) => matcher.match(path)) };
}
